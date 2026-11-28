/**
 * Identity per room (R5): only the secret token is kept in localStorage, never the name or the
 * vote. Storage can be unavailable (private mode, quota); the app then works for this visit only.
 */
const keyFor = (roomId: string): string => `planning-poker:token:${roomId}`;

export function getToken(roomId: string): string | undefined {
  try {
    return window.localStorage.getItem(keyFor(roomId)) ?? undefined;
  } catch {
    return undefined;
  }
}

export function saveToken(roomId: string, token: string): void {
  try {
    window.localStorage.setItem(keyFor(roomId), token);
  } catch {
    // Without storage the person is recognized only while this page stays open.
  }
}

export function clearToken(roomId: string): void {
  try {
    window.localStorage.removeItem(keyFor(roomId));
  } catch {
    // Nothing to clear.
  }
}
