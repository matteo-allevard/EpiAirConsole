/** True for an address that only works on the computer itself (localhost, 127.0.0.1). */
export function isLocalUrl(url: string): boolean {
  return /^[a-z]+:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url.trim());
}

/**
 * Base URL of the real-time server for the console and the controller.
 *
 * - A real address (the deployed server) is used as is.
 * - Empty or local (`http://localhost:3000`): returns "" so that requests go to the page's own
 *   origin, and the Vite dev server forwards `/api` and `/socket.io` to the real-time server.
 *   This is what lets a phone on the local network reach the server: for the phone, "localhost"
 *   is the phone itself.
 */
export function serverBaseUrl(envUrl: string | undefined): string {
  if (!envUrl || envUrl.trim() === "" || isLocalUrl(envUrl)) return "";
  return envUrl.trim().replace(/\/+$/, "");
}
