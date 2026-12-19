const API_ORIGIN = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "")
const API_BASE = `${API_ORIGIN}/api`

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  })
  if (!response.ok) {
    const body = await response.text()
    let detail = body
    try { detail = JSON.parse(body).detail ?? body } catch { /* response was plain text */ }
    throw new Error(detail || `API request failed (${response.status})`)
  }
  return response.json() as Promise<T>
}

export function notifyBackendDataLoaded() {
  window.dispatchEvent(new Event("backend-data-loaded"))
}
