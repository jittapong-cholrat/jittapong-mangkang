import type { CustomerRecord } from "@/data/customers"
import type { ProductItem } from "@/data/products"
import type { UserAccount } from "@/lib/auth"

export type QuotationStatus =
  | "draft"
  | "sent"
  | "approved"
  | "rejected"
  | "expired"
  | "cancelled"

export type DeliveryStatus =
  | "draft"
  | "awaiting_warehouse"
  | "delivered"
  | "return_pending"
  | "cancelled"

export type ReceiptStatus = "issued" | "cancelled"
export type CreditNoteReason = "return" | "discount" | "wrong_price" | "other"
export type InvoiceStatusCode = "waiting" | "partial" | "paid" | "overdue" | "cancelled"

export interface DocumentLine {
  productId: string
  sku: string
  name: string
  unit: string
  quantity: number
  unitPrice: number
  unitCost?: number
}

export interface AuditEntry {
  actor: string
  action: string
  at: string
  details?: string
}

export interface QuotationRecord {
  id: string
  number: string | null
  sellerUsername: string
  customer: CustomerRecord
  items: DocumentLine[]
  status: QuotationStatus
  expiresAt: string
  paymentTerms?: string
  notes?: string
  createdAt: string
  history: AuditEntry[]
  cancelReason?: string
}

export interface DeliveryRecord {
  id: string
  number: string | null
  quotationId: string
  sellerUsername: string
  customer: CustomerRecord
  items: DocumentLine[]
  status: DeliveryStatus
  createdAt: string
  deliveredAt?: string
  history: AuditEntry[]
  cancelReason?: string
  stockAlert?: { message: string; actor: string; at: string }
  returnedQuantities?: Record<string, number>
}

export interface InvoiceRecord {
  id: string
  number: string | null
  deliveryId: string
  customer: CustomerRecord
  items: DocumentLine[]
  subtotal: number
  taxRate: number
  taxAmount: number
  total: number
  dueAt: string
  status: InvoiceStatusCode
  createdAt: string
  history: AuditEntry[]
  cancelledAt?: string
  cancelReason?: string
}

export interface ReceiptRecord {
  id: string
  number: string | null
  invoiceId: string
  issuedByName?: string
  amount: number
  receivedAt: string
  status: ReceiptStatus
  createdAt: string
  history: AuditEntry[]
  cancelReason?: string
}

export interface CreditNoteRecord {
  id: string
  number: string
  invoiceId: string
  deliveryId: string
  amount: number
  reason: CreditNoteReason
  details: string
  returnItems: Array<{ productId: string; name: string; unit: string; quantity: number }>
  status: "issued" | "cancelled"
  returnConfirmedAt?: string
  returnedQuantities?: Record<string, number>
  createdAt: string
  history: AuditEntry[]
  cancelReason?: string
}

export interface DocumentStore {
  quotations: QuotationRecord[]
  deliveries: DeliveryRecord[]
  invoices: InvoiceRecord[]
  receipts: ReceiptRecord[]
  creditNotes: CreditNoteRecord[]
}

const DOCUMENT_STORAGE_KEY = "charoensap_documents"

export function createDocumentId() {
  return crypto.randomUUID()
}

export function getDocumentStore(): DocumentStore {
  try {
    const raw = window.localStorage.getItem(DOCUMENT_STORAGE_KEY)
    if (!raw) return { quotations: [], deliveries: [], invoices: [], receipts: [], creditNotes: [] }
    const parsed = JSON.parse(raw) as Partial<DocumentStore>
    return {
      quotations: Array.isArray(parsed.quotations) ? parsed.quotations : [],
      deliveries: Array.isArray(parsed.deliveries) ? parsed.deliveries : [],
      invoices: Array.isArray(parsed.invoices) ? parsed.invoices : [],
      receipts: Array.isArray(parsed.receipts) ? parsed.receipts : [],
      creditNotes: Array.isArray(parsed.creditNotes) ? parsed.creditNotes : [],
    }
  } catch {
    return { quotations: [], deliveries: [], invoices: [], receipts: [], creditNotes: [] }
  }
}

export function saveDocumentStore(store: DocumentStore) {
  try {
    window.localStorage.setItem(DOCUMENT_STORAGE_KEY, JSON.stringify(store))
  } catch {
    // Keep the UI usable when browser storage is unavailable.
  }
}

export function expirePendingQuotations(store: DocumentStore): DocumentStore {
  const currentDate = new Date()
  const today = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, "0")}-${String(currentDate.getDate()).padStart(2, "0")}`
  let changed = false
  const quotations = store.quotations.map((quotation) => {
    if (quotation.status !== "sent" || quotation.expiresAt >= today) return quotation
    changed = true
    return {
      ...quotation,
      status: "expired" as const,
      history: [
        ...quotation.history,
        {
          actor: "system",
          action: "เปลี่ยนสถานะเป็นหมดอายุอัตโนมัติ",
          at: currentDate.toISOString(),
        },
      ],
    }
  })
  return changed ? { ...store, quotations } : store
}

export function addAudit(
  history: AuditEntry[],
  user: UserAccount,
  action: string,
  details?: string
): AuditEntry[] {
  return [
    ...history,
    {
      actor: user.username,
      action,
      at: new Date().toISOString(),
      details,
    },
  ]
}

export function snapshotProduct(product: ProductItem, quantity: number): DocumentLine {
  return {
    productId: product.id,
    sku: product.sku,
    name: product.name,
    unit: product.unit,
    quantity,
    unitPrice: product.price,
  }
}

function nextNumber<T extends { number: string | null }>(
  prefix: string,
  records: T[]
) {
  const lastNumber = records.reduce((max, record) => {
    const match = record.number?.match(new RegExp(`^${prefix}-(\\d+)$`))
    return match ? Math.max(max, Number(match[1])) : max
  }, 0)
  return `${prefix}-${String(lastNumber + 1).padStart(6, "0")}`
}

export function issueQuotationNumber(store: DocumentStore) {
  return nextNumber("QT-001", store.quotations)
}

export function issueDeliveryNumber(store: DocumentStore) {
  return nextNumber("DN", store.deliveries)
}

export function issueInvoiceNumber(store: DocumentStore) {
  return nextNumber("INV", store.invoices)
}

export function issueReceiptNumber(store: DocumentStore) {
  return nextNumber("RC", store.receipts)
}

export function issueCreditNoteNumber(store: DocumentStore) {
  return nextNumber("CN", store.creditNotes)
}

export function getReceiptTotal(store: DocumentStore, invoiceId: string) {
  return store.receipts
    .filter((receipt) => receipt.invoiceId === invoiceId && receipt.status === "issued")
    .reduce((total, receipt) => total + receipt.amount, 0)
}

export function getCreditNoteTotal(store: DocumentStore, invoiceId: string) {
  return store.creditNotes
    .filter((note) => note.invoiceId === invoiceId && note.status === "issued")
    .reduce((total, note) => total + note.amount, 0)
}

export function getInvoiceBalance(store: DocumentStore, invoice: InvoiceRecord) {
  if (invoice.cancelledAt) return 0
  return Math.max(
    0,
    invoice.total - getReceiptTotal(store, invoice.id) - getCreditNoteTotal(store, invoice.id)
  )
}

export function getInvoiceStatus(
  store: DocumentStore,
  invoice: InvoiceRecord,
  currentDate = new Date()
) {
  const status = getInvoiceStatusCode(store, invoice, currentDate)
  return {
    waiting: "รอชำระ",
    partial: "ชำระบางส่วน",
    paid: "ชำระแล้ว",
    overdue: "เกินกำหนด",
    cancelled: "ยกเลิก",
  }[status]
}

export function getInvoiceStatusCode(
  store: DocumentStore,
  invoice: InvoiceRecord,
  currentDate = new Date()
): InvoiceStatusCode {
  if (invoice.cancelledAt) return "cancelled"
  const balance = getInvoiceBalance(store, invoice)
  if (balance <= 0) return "paid"
  const dueDate = new Date(`${invoice.dueAt}T23:59:59`)
  if (dueDate < currentDate) return "overdue"
  if (getReceiptTotal(store, invoice.id) > 0) return "partial"
  return "waiting"
}

export function refreshInvoiceStatuses(store: DocumentStore): DocumentStore {
  let changed = false
  const invoices = store.invoices.map((invoice) => {
    const nextStatus = getInvoiceStatusCode(store, invoice)
    if (invoice.status === nextStatus) return invoice
    changed = true
    const priorStatus = invoice.status
      ? {
          waiting: "รอชำระ",
          partial: "ชำระบางส่วน",
          paid: "ชำระแล้ว",
          overdue: "เกินกำหนด",
          cancelled: "ยกเลิก",
        }[invoice.status]
      : "ยังไม่ระบุ"
    const nextLabel = {
      waiting: "รอชำระ",
      partial: "ชำระบางส่วน",
      paid: "ชำระแล้ว",
      overdue: "เกินกำหนด",
      cancelled: "ยกเลิก",
    }[nextStatus]
    return {
      ...invoice,
      status: nextStatus,
      history: invoice.status
        ? [
            ...invoice.history,
            {
              actor: "system",
              action: `เปลี่ยนสถานะ INV จาก ${priorStatus} เป็น ${nextLabel}`,
              at: new Date().toISOString(),
            },
          ]
        : invoice.history,
    }
  })
  return changed ? { ...store, invoices } : store
}

export function getCustomerSnapshot(customer: CustomerRecord): CustomerRecord {
  return { ...customer }
}
