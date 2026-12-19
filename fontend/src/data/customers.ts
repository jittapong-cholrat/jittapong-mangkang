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

export async function loadCustomers(): Promise<CustomerRecord[]> {
  const { api } = await import("@/data/api")
  let customers = await api<CustomerRecord[]>("/customers")
  if (!customers.length) {
    const cached = getCustomers()
    if (cached.length) customers = await api<CustomerRecord[]>("/customers", { method: "PUT", body: JSON.stringify({ customers: cached }) })
  }
  window.localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(customers))
  return customers
}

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
  void import("@/data/api").then(({ api }) => api<CustomerRecord[]>("/customers", {
    method: "PUT", body: JSON.stringify({ customers }),
  })).then((saved) => {
    window.localStorage.setItem(CUSTOMER_STORAGE_KEY, JSON.stringify(saved))
    window.dispatchEvent(new Event("backend-data-loaded"))
  }).catch((error: unknown) => console.error("Unable to save customers to API", error))
}
