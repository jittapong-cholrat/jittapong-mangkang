export type StockMovementType = "inbound" | "sale" | "damaged" | "adjustment_in" | "adjustment_out"

export interface StockMovement {
  id: string
  productId: string
  sku: string
  productName: string
  unit: string
  quantity: number
  type: StockMovementType
  source: string
  actor: string
  at: string
}

const STORAGE_KEY = "charoensap_stock_movements"

export function getStockMovements(): StockMovement[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    const value: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(value) ? value as StockMovement[] : []
  } catch {
    return []
  }
}

export function recordStockMovement(
  movement: Omit<StockMovement, "id" | "at">
) {
  const next: StockMovement[] = [
    ...getStockMovements(),
    { ...movement, id: crypto.randomUUID(), at: new Date().toISOString() },
  ]
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Leave stock operations usable if browser storage is unavailable.
  }
  void import("@/data/api").then(({ api }) => api("/stock-movements", {
    method: "POST", body: JSON.stringify(movement),
  })).catch((error: unknown) => console.error("Unable to save stock movement to API", error))
}

export async function loadStockMovements(): Promise<StockMovement[]> {
  const { api } = await import("@/data/api")
  const movements = await api<StockMovement[]>("/stock-movements")
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(movements))
  return movements
}

export async function submitStockCount(actor: string, note: string, items: Array<{ productId: string; countedStock: number }>) {
  const { api } = await import("@/data/api")
  return api<unknown>("/stock-counts", {
    method: "POST",
    body: JSON.stringify({ actor, note, items }),
  })
}
