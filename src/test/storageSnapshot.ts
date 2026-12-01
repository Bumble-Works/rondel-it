/** Read actual storage values, including with the Map-backed test Storage. */
export function storageSnapshot(): Record<string, string | null> {
  return Object.fromEntries(Array.from({ length: localStorage.length }, (_, index) => {
    const key = localStorage.key(index)!
    return [key, localStorage.getItem(key)]
  }))
}
