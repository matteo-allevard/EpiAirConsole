import { useEffect, useRef, useState } from "react";
import { AVATARS, MAX_PLAYERS } from "@byoc/protocol";
import { connect, onPlayerInput, ping } from "../api/socket";
import { useControllerBase } from "../api/controller-url";
import {
  LATENCY_TARGET_MS,
  addSample,
  latencyStats,
  nextFreeIndex,
  pushLog,
  simulatorUrl,
  summarize,
  type LatencyStats,
  type LogEntry,
} from "./simulator";

const PING_INTERVAL_MS = 2000;

function formatMs(value: number | null): string {
  return value === null ? "—" : `${value} ms`;
}

function LatencyCard({ title, hint, stats }: { title: string; hint: string; stats: LatencyStats }) {
  const status =
    stats.onTarget === null ? "no data yet" : stats.onTarget ? "on target" : "over target";
  return (
    <div
      className="dev-latency"
      role="group"
      aria-label={`${title}: ${formatMs(stats.average)} average, ${status}`}
    >
      <h3>{title}</h3>
      <p className="dev-latency__value">
        {formatMs(stats.average)}
        <span className={`dev-badge dev-badge--${stats.onTarget === false ? "bad" : "ok"}`}>
          {stats.onTarget === null
            ? "–"
            : stats.onTarget
              ? `< ${LATENCY_TARGET_MS} ms`
              : `≥ ${LATENCY_TARGET_MS} ms`}
        </span>
      </p>
      <p className="dev-latency__detail">
        last {formatMs(stats.last)} · max {formatMs(stats.max)}
      </p>
      <p className="dev-latency__detail">{hint}</p>
    </div>
  );
}

/**
 * Developer mode (E7-01): play with several simulated controllers in this browser, see every
 * message exchanged with the server, and measure the latency.
 */
export function DevPanel({ code, playerCount }: { code: string; playerCount: number }) {
  const base = useControllerBase("local");
  const [controllers, setControllers] = useState<number[]>([]);
  const [log, setLog] = useState<LogEntry[]>([]);
  const nextLogId = useRef(1);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  const [inputSamples, setInputSamples] = useState<number[]>([]);
  const [rttSamples, setRttSamples] = useState<number[]>([]);

  // Message log: everything the console sends and receives on its connection.
  useEffect(() => {
    const s = connect();
    const add = (direction: LogEntry["direction"]) => (event: string, payload?: unknown) => {
      if (pausedRef.current || event === "dev:ping") return;
      const entry: LogEntry = {
        id: nextLogId.current++,
        at: Date.now(),
        direction,
        event,
        payload: summarize(payload),
      };
      setLog((current) => pushLog(current, entry));
    };
    const onIn = add("in");
    const onOut = add("out");
    s.onAny(onIn);
    s.onAnyOutgoing(onOut);
    return () => {
      s.offAny(onIn);
      s.offAnyOutgoing(onOut);
    };
  }, []);

  // Latency from the press on a controller to its arrival on the console.
  useEffect(
    () =>
      onPlayerInput((input) => {
        if (typeof input.sentAt === "number") {
          const value = Date.now() - input.sentAt;
          setInputSamples((current) => addSample(current, value));
        }
      }),
    []
  );

  // Round trip console ↔ server, every 2 seconds.
  useEffect(() => {
    const timer = setInterval(() => {
      ping()
        .then((rtt) => setRttSamples((current) => addSample(current, rtt)))
        .catch(() => {});
    }, PING_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  const canAdd = base !== "" && playerCount < MAX_PLAYERS && controllers.length < MAX_PLAYERS;

  return (
    <section className="dev-panel" aria-labelledby="dev-title">
      <style>{DEV_STYLES}</style>
      <header className="dev-panel__header">
        <h2 id="dev-title">Developer mode</h2>
        <div className="dev-panel__actions">
          <button
            type="button"
            className="dev-button"
            disabled={!canAdd}
            // Computed outside the state updater: React may call an updater twice in development.
            onClick={() => setControllers([...controllers, nextFreeIndex(controllers)])}
          >
            Add a simulated controller
          </button>
          <button
            type="button"
            className="dev-button"
            disabled={controllers.length === 0}
            onClick={() => setControllers([])}
          >
            Remove all
          </button>
        </div>
      </header>

      <div className="dev-latencies">
        <LatencyCard
          title="Press → console"
          hint="Measured on every input. Exact for simulated controllers (same clock)."
          stats={latencyStats(inputSamples)}
        />
        <LatencyCard
          title="Console ↔ server"
          hint="Round trip, measured every 2 s."
          stats={latencyStats(rttSamples)}
        />
      </div>

      {controllers.length > 0 && (
        <ul className="dev-phones" aria-label="Simulated controllers">
          {controllers.map((index) => (
            <li key={index} className="dev-phone">
              <div className="dev-phone__bar">
                <span>
                  {AVATARS[(index - 1) % AVATARS.length]} Bot {index}
                </span>
                <button
                  type="button"
                  className="dev-button dev-button--small"
                  aria-label={`Remove Bot ${index}`}
                  onClick={() => setControllers((list) => list.filter((i) => i !== index))}
                >
                  ✕
                </button>
              </div>
              <iframe
                title={`Simulated controller: Bot ${index}`}
                src={simulatorUrl(base, code, index)}
              />
            </li>
          ))}
        </ul>
      )}

      <div className="dev-log">
        <div className="dev-log__header">
          <h3>Messages ({log.length})</h3>
          <div className="dev-panel__actions">
            <button
              type="button"
              className="dev-button dev-button--small"
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? "Resume" : "Pause"}
            </button>
            <button
              type="button"
              className="dev-button dev-button--small"
              onClick={() => setLog([])}
            >
              Clear
            </button>
          </div>
        </div>
        <ol className="dev-log__list" aria-label="Messages between the console and the server">
          {log.map((entry) => (
            <li key={entry.id}>
              <time>{new Date(entry.at).toLocaleTimeString()}</time>
              <span className={`dev-log__dir dev-log__dir--${entry.direction}`}>
                {entry.direction === "in" ? "← in" : "→ out"}
              </span>
              <strong>{entry.event}</strong> <code>{entry.payload}</code>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const DEV_STYLES = `
.dev-panel { width: 100%; max-width: 1200px; margin-top: 48px; padding: 24px; text-align: left;
  border: 2px dashed var(--byoc-lilac); border-radius: var(--byoc-radius-card, 16px);
  background: var(--byoc-night-2); }
.dev-panel h2 { margin: 0; font-size: 22px; }
.dev-panel h3 { margin: 0 0 8px; font-size: 16px; color: var(--byoc-lilac); font-weight: 500; }
.dev-panel__header, .dev-log__header { display: flex; justify-content: space-between; align-items: center;
  gap: 16px; flex-wrap: wrap; }
.dev-panel__actions { display: flex; gap: 8px; flex-wrap: wrap; }
.dev-button { min-height: 44px; padding: 0 16px; border-radius: var(--byoc-radius-button, 12px);
  border: 2px solid var(--byoc-lilac); background: transparent; color: var(--byoc-mist);
  font: inherit; cursor: pointer; }
.dev-button:disabled { opacity: 0.5; cursor: not-allowed; }
.dev-button:focus-visible { outline: 3px solid var(--byoc-sun); outline-offset: 2px; }
.dev-button--small { min-height: 44px; min-width: 44px; padding: 0 12px; }
.dev-latencies { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px;
  margin-top: 24px; }
.dev-latency { padding: 16px; border-radius: 12px; background: var(--byoc-night); }
.dev-latency__value { margin: 0; font-size: 28px; font-weight: 700; display: flex; align-items: center; gap: 12px; }
.dev-latency__detail { margin: 4px 0 0; font-size: 14px; color: var(--byoc-mist-2); }
.dev-badge { font-size: 14px; padding: 2px 10px; border-radius: 999px; font-weight: 600; }
.dev-badge--ok { background: var(--byoc-success); color: var(--byoc-night); }
.dev-badge--bad { background: var(--byoc-error); color: var(--byoc-night); }
.dev-phones { list-style: none; display: flex; gap: 16px; overflow-x: auto; padding: 0; margin: 24px 0 0; }
.dev-phone { flex: 0 0 auto; }
.dev-phone__bar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.dev-phone iframe { width: 300px; height: 560px; border: 2px solid var(--byoc-night-3);
  border-radius: 24px; background: var(--byoc-night); }
.dev-log { margin-top: 24px; }
.dev-log__list { list-style: none; margin: 8px 0 0; padding: 12px; max-height: 320px; overflow-y: auto;
  border-radius: 12px; background: var(--byoc-night); font-family: var(--byoc-font-mono, monospace);
  font-size: 13px; }
.dev-log__list li { padding: 2px 0; word-break: break-all; }
.dev-log__list time { color: var(--byoc-mist-2); margin-right: 8px; }
.dev-log__dir { display: inline-block; min-width: 56px; margin-right: 8px; }
.dev-log__dir--in { color: var(--byoc-info); }
.dev-log__dir--out { color: var(--byoc-sun); }
.dev-log__list code { color: var(--byoc-mist-2); }
`;
