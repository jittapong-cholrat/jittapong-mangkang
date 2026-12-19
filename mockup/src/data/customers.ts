export type CustomerType = "general" | "corporate"

export interface CustomerRecord {
  id: string
  customerCode: string
  type: CustomerType
  name: string
  taxId: string
  contactName: string
  phone: string
  email: string
  billingAddress: string
  shippingAddress: string
}

const CUSTOMER_STORAGE_KEY = "charoensap_customers"

export function getCustomers(): CustomerRecord[] {
  try {
    const raw = window.localStorage.getItem(CUSTOMER_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as CustomerRecord[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveCustomers(customers: CustomerRecord[]) {
  try {
    window.localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(customers))
  } catch {
    // Keep the UI usable when browser storage is unavailable.
  }
}
