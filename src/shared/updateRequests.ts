// The menu-bar icon lives outside React, so it asks the app for an update check
// with a window event; App opens Settings → Updates and runs the shared flow.
const EVENT = 'rondel:check-for-updates'

export function requestUpdateCheck(): void {
  window.dispatchEvent(new Event(EVENT))
}

/** Calls `handler` on each request; returns the unsubscribe function. */
export function onUpdateCheckRequested(handler: () => void): () => void {
  window.addEventListener(EVENT, handler)
  return () => window.removeEventListener(EVENT, handler)
}
