/**
 * Uniform handling for unexpected API-route errors: details go to the server
 * log only. Clients get a fixed message — an internal error can carry paths,
 * query text or stack fragments that must not reach the browser.
 */
export function logAndMessage(scope: string, e: unknown, fallback: string): string {
  console.error(`[api] ${scope}:`, e)
  return fallback
}
