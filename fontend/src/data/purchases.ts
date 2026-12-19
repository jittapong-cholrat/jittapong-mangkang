export interface PurchaseOrderItem {
  id: string
  productId: string
  sku: string
  name: string
  unit: string
  quantity: number
  unitCost: number
  receivedQuantity: number
}

export interface PurchaseReceiptItem {
  purchaseOrderItemId: string
  productId: string
  sku: string
  name: string
  unit: string
  quantity: number
  unitCost: number
}

export interface PurchaseReceipt {
  id: string
  receivedAt: string
  receivedBy: string
  items: PurchaseReceiptItem[]
  note?: string
}

export type PurchaseOrderStatus = "ordered" | "partially_received" | "received" | "cancelled"

export interface PurchaseOrder {
  id: string
  number: string
  supplierName: string
  orderedAt: string
  expectedAt?: string
  status: PurchaseOrderStatus
  createdBy: string
  items: PurchaseOrderItem[]
  receipts: PurchaseReceipt[]
}

const STORAGE_KEY = "charoensap_purchase_orders"

export async function loadPurchaseOrders(): Promise<PurchaseOrder[]> {
  const { api } = await import("@/data/api")
  const orders = await api<PurchaseOrder[]>("/purchase-orders")
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(orders))
  return orders
}

export async function createPurchaseOrder(order: Pick<PurchaseOrder, "number" | "supplierName" | "expectedAt" | "createdBy" | "items">): Promise<PurchaseOrder> {
  const { api } = await import("@/data/api")
  return api<PurchaseOrder>("/purchase-orders", { method: "POST", body: JSON.stringify(order) })
}

export async function receivePurchaseOrder(orderId: string, receivedBy: string, note: string | undefined, items: { purchaseOrderItemId: string; quantity: number }[]): Promise<PurchaseOrder> {
  const { api } = await import("@/data/api")
  return api<PurchaseOrder>(`/purchase-orders/${orderId}/receipts`, { method: "POST", body: JSON.stringify({ receivedBy, note, items }) })
}

export function getPurchaseOrders(): PurchaseOrder[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed as PurchaseOrder[] : []
  } catch {
    return []
  }
}

export function savePurchaseOrders(orders: PurchaseOrder[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(orders))
  } catch {
    // Keep the inventory workflow usable if browser storage is unavailable.
  }
}
