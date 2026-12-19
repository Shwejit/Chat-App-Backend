export function readPreference<T>(name: string, fallback: T): T {
  try {
    const item = localStorage.getItem(`samewave:${name}`)
    return item === null ? fallback : JSON.parse(item) as T
  } catch {
    return fallback
  }
}

export function savePreference<T>(name: string, value: T) {
  try {
    localStorage.setItem(`samewave:${name}`, JSON.stringify(value))
  } catch {
    // Private browsing or full storage should not prevent chatting.
  }
}

export function inviteRoom() {
  const value = new URLSearchParams(location.search).get('room')
  return value && /^[1-9]\d{0,15}$/.test(value) && Number.isSafeInteger(Number(value)) ? value : ''
}
