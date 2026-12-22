// Pure helpers of the developer mode (E7-01): simulated controllers, message log, latency.

import type { FeedbackSpec } from "@byoc/protocol";

/** Latency target from a press on the phone to the reaction on screen, on a local network (E3-03). */
export const LATENCY_TARGET_MS = 100;

/** Number of entries kept in the message log. */
export const MAX_LOG_ENTRIES = 200;

/** Number of latency samples kept for the average. */
export const MAX_LATENCY_SAMPLES = 50;

/** Developer mode is on in development builds, or online with `?dev` in the console URL. */
export function isDevMode(search: string, isDevBuild: boolean): boolean {
  return isDevBuild || new URLSearchParams(search).has("dev");
}

/** Smallest bot number (from 1) not used by a simulated controller still open. */
export function nextFreeIndex(used: readonly number[]): number {
  let index = 1;
  while (used.includes(index)) index++;
  return index;
}

/** URL of the n-th simulated controller (n starts at 1). */
export function simulatorUrl(base: string, code: string, index: number): string {
  const params = new URLSearchParams({ room: code, sim: String(index) });
  return `${base.replace(/\/+$/, "")}/controller?${params.toString()}`;
}

export interface LatencyStats {
  last: number | null;
  average: number | null;
  max: number | null;
  /** True when the average is under the target. Null without samples. */
  onTarget: boolean | null;
}

/** Statistics over the latest latency samples, in milliseconds, rounded. */
export function latencyStats(samples: readonly number[]): LatencyStats {
  if (samples.length === 0) return { last: null, average: null, max: null, onTarget: null };
  const average = Math.round(samples.reduce((sum, s) => sum + s, 0) / samples.length);
  return {
    last: Math.round(samples[samples.length - 1]!),
    average,
    max: Math.round(Math.max(...samples)),
    onTarget: average < LATENCY_TARGET_MS,
  };
}

/** Adds a sample and keeps only the latest ones. Negative values (clock skew) are dropped. */
export function addSample(samples: readonly number[], value: number): number[] {
  if (!Number.isFinite(value) || value < 0) return [...samples];
  return [...samples, value].slice(-MAX_LATENCY_SAMPLES);
}

export interface LogEntry {
  id: number;
  at: number;
  direction: "in" | "out";
  event: string;
  payload: string;
}

/** Short, single-line text of a message payload for the log. */
export function summarize(payload: unknown, maxLength = 140): string {
  let text: string;
  try {
    text = payload === undefined ? "" : JSON.stringify(payload);
  } catch {
    text = String(payload);
  }
  return text.length > maxLength ? `${text.slice(0, maxLength - 1)}…` : text;
}

/** Adds an entry at the top of the log and keeps only the latest ones. */
export function pushLog(log: readonly LogEntry[], entry: LogEntry): LogEntry[] {
  return [entry, ...log].slice(0, MAX_LOG_ENTRIES);
}

/** What a feedback would do on the phones, in a few words for the preview page log (E7-06). */
export function describeFeedback(feedback: FeedbackSpec): string {
  const parts: string[] = [];
  if (feedback.vibrate) parts.push(`vibration ${feedback.vibrate.join(", ")} ms`);
  if (feedback.sound)
    parts.push(`${feedback.sound.waveform} sound ${feedback.sound.durationMs} ms`);
  if (feedback.qte) parts.push(`QTE tone ${feedback.qte.state}`);
  return parts.join(" + ") || "nothing";
}
