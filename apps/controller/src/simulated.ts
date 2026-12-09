import { AVATARS } from "@byoc/protocol";

/**
 * A controller opened by the console's simulator (developer mode) carries `sim=<n>` in its URL,
 * and optionally `pseudo` and `avatar`. It joins the room at once, without the form.
 * Returns null for a normal phone.
 */
export function simulatedPlayer(
  params: URLSearchParams
): { pseudo: string; avatar: string } | null {
  const sim = params.get("sim");
  if (sim === null) return null;
  const index = Math.max(1, Number.parseInt(sim, 10) || 1);
  return {
    pseudo: params.get("pseudo") || `Bot ${index}`,
    avatar: params.get("avatar") || AVATARS[(index - 1) % AVATARS.length]!,
  };
}

/** True when the page runs inside an iframe (a simulated controller). */
export const isEmbedded = (): boolean => {
  try {
    return window.self !== window.top;
  } catch {
    return true; // cross-origin parent: we are embedded
  }
};
