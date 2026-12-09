import { useEffect, useRef, useState } from "react";
import { AVATARS, PSEUDO_MIN, PSEUDO_MAX } from "@byoc/protocol";
import { AvatarPicker } from "../components/AvatarPicker";
import { joinRoom } from "../api/socket";

type Status = "idle" | "loading" | "error";

/** The player as the server accepted them. */
export interface JoinedPlayer {
  pseudo: string;
  avatar: string;
  isHost: boolean;
}

interface Props {
  code: string;
  onJoined: (player: JoinedPlayer) => void;
  /** Join at once with this pseudo and avatar (simulated controllers in developer mode). */
  autoJoin?: { pseudo: string; avatar: string };
}

export function JoinRoom({ code, onJoined, autoJoin }: Props) {
  const [pseudo, setPseudo] = useState(autoJoin?.pseudo ?? "");
  const [avatar, setAvatar] = useState<string>(autoJoin?.avatar ?? AVATARS[0]);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  async function join(asPseudo: string, asAvatar: string) {
    setStatus("loading");
    setError(null);
    const res = await joinRoom(code, asPseudo, asAvatar);
    if (res.ok) {
      onJoined({ pseudo: asPseudo, avatar: asAvatar, isHost: res.isHost });
    } else {
      setError(res.error);
      setStatus("error");
    }
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (status === "loading") return;
    await join(pseudo, avatar);
  }

  const autoJoined = useRef(false);
  useEffect(() => {
    if (!autoJoin || autoJoined.current) return;
    autoJoined.current = true;
    void join(autoJoin.pseudo, autoJoin.avatar);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- join once, on mount
  }, []);

  return (
    <main style={{ padding: 32, maxWidth: 480, margin: "0 auto" }}>
      <h1 style={{ fontSize: 32 }}>Join room {code}</h1>

      <form onSubmit={handleJoin} style={{ marginTop: 24 }}>
        <label htmlFor="pseudo" style={{ display: "block", marginBottom: 8 }}>
          Pseudo ({PSEUDO_MIN}–{PSEUDO_MAX} characters)
        </label>
        <input
          id="pseudo"
          type="text"
          value={pseudo}
          onChange={(e) => setPseudo(e.target.value)}
          minLength={PSEUDO_MIN}
          maxLength={PSEUDO_MAX}
          required
          autoComplete="off"
          autoCapitalize="words"
          style={{
            width: "100%",
            padding: 14,
            fontSize: 18,
            borderRadius: "var(--radius-button)",
            border: "2px solid var(--byoc-night-3)",
            background: "var(--byoc-night-2)",
            color: "var(--byoc-mist)",
          }}
        />

        <p style={{ marginTop: 24, marginBottom: 0 }}>Pick an avatar</p>
        <AvatarPicker value={avatar} onChange={setAvatar} />

        <button
          type="submit"
          className="btn-primary"
          disabled={status === "loading" || pseudo.trim().length < PSEUDO_MIN}
          style={{ width: "100%", marginTop: 32 }}
        >
          {status === "loading" ? "Joining…" : "Join the room"}
        </button>

        {error && (
          <p role="alert" style={{ marginTop: 16, color: "var(--byoc-error)", fontSize: 16 }}>
            {error}
          </p>
        )}
      </form>
    </main>
  );
}
