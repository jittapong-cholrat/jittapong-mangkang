import { useState } from "react"
import { AlertTriangle, Plus, Printer, Truck } from "lucide-react"

import { TabSectionLayout } from "@/components/layout/TabSectionLayout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  addAudit,
  calculateReturnCreditAmount,
  createDocumentId,
  type CreditNoteRecord,
  issueDeliveryNumber,
  type DeliveryRecord,
  type DocumentLine,
  type DocumentStore,
  type QuotationRecord,
} from "@/data/documents"
import { getProducts, saveProducts } from "@/data/products"
import { recordStockMovement } from "@/data/stockMovements"
import { useDocumentStore } from "@/hooks/useDocumentStore"
import type { UserAccount } from "@/lib/auth"

interface DeliveryNotePageProps {
  user: UserAccount
}

function getUnsentQuantities(
  quote: QuotationRecord,
  store: DocumentStore,
  excludeDeliveryId?: string
) {
  const used = new Map<string, number>()
  for (const delivery of store.deliveries) {
    if (
      delivery.quotationId !== quote.id ||
      delivery.status === "cancelled" ||
      delivery.id === excludeDeliveryId
    ) continue
    for (const line of delivery.items) {
      used.set(line.productId, (used.get(line.productId) ?? 0) + line.quantity)
    }
  }
  const byProduct = new Map<string, DocumentLine>()
  for (const line of quote.items) {
    const existing = byProduct.get(line.productId)
    byProduct.set(line.productId, {
      ...line,
      quantity: (existing?.quantity ?? 0) + line.quantity,
    })
  }
  return Array.from(byProduct.values()).map((line) => ({
    ...line,
    remaining: Math.max(0, line.quantity - (used.get(line.productId) ?? 0)),
  }))
}

export function DeliveryNotePage({ user }: DeliveryNotePageProps) {
  const [store, persist] = useDocumentStore()
  const [products, setProducts] = useState(getProducts)
  const [selectedQuoteId, setSelectedQuoteId] = useState("")
  const [deliveryItems, setDeliveryItems] = useState<DocumentLine[]>([])
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [editingDeliveryId, setEditingDeliveryId] = useState<string | null>(null)
  const [returningDelivery, setReturningDelivery] = useState<DeliveryRecord | null>(null)
  const [confirmingDelivery, setConfirmingDelivery] = useState<DeliveryRecord | null>(null)
  const [shipQuantities, setShipQuantities] = useState<Record<string, number>>({})
  const [shipError, setShipError] = useState("")
  const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({})
  const [returningCreditNote, setReturningCreditNote] = useState<CreditNoteRecord | null>(null)
  const [creditReturnQuantities, setCreditReturnQuantities] = useState<Record<string, number>>({})
  const [error, setError] = useState("")

  const isSeller = user.role === "sale"
  const isWarehouse = user.role === "stock"
  const eligibleQuotes = store.quotations.filter(
    (quote) =>
      quote.status === "approved" &&
      (user.role === "admin" || quote.sellerUsername === user.username) &&
      getUnsentQuantities(quote, store).some((item) => item.remaining > 0)
  )
  const visibleDeliveries = store.deliveries
    .filter((delivery) => {
      if (isWarehouse) {
        return ["awaiting_warehouse", "return_pending"].includes(delivery.status)
      }
      return user.role === "admin" || delivery.sellerUsername === user.username || user.role === "account"
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const pendingCreditReturns = isWarehouse
    ? store.creditNotes.filter(
        (note) =>
          note.status === "issued" &&
          note.reason === "return" &&
          note.returnItems.length > 0 &&
          !note.returnConfirmedAt
      )
    : []

  const openCreate = (quote?: QuotationRecord) => {
    const selected = quote ?? eligibleQuotes[0]
    if (!selected) return
    setSelectedQuoteId(selected.id)
    setEditingDeliveryId(null)
    setDeliveryItems(
      getUnsentQuantities(selected, store)
        .filter((item) => item.remaining > 0)
        .map((item) => ({ ...item, quantity: item.remaining }))
    )
    setError("")
    setIsCreateOpen(true)
  }

  const openEditDraft = (delivery: DeliveryRecord) => {
    if (delivery.status !== "draft" || delivery.sellerUsername !== user.username) return
    setEditingDeliveryId(delivery.id)
    setSelectedQuoteId(delivery.quotationId)
    const quote = store.quotations.find((item) => item.id === delivery.quotationId)
    if (!quote) return
    setDeliveryItems(
      getUnsentQuantities(quote, store, delivery.id)
        .filter((item) => item.remaining > 0)
        .map((item) => ({
          ...item,
          quantity:
            delivery.items.find((line) => line.productId === item.productId)?.quantity ??
            item.remaining,
        }))
    )
    setError("")
    setIsCreateOpen(true)
  }

  const updateDeliveryItem = (productId: string, quantity: number) => {
    setDeliveryItems((items) =>
      items.map((item) => (item.productId === productId ? { ...item, quantity } : item))
    )
  }

  const saveDelivery = (send: boolean) => {
    const quote = store.quotations.find((item) => item.id === selectedQuoteId)
    if (!quote || !deliveryItems.length || deliveryItems.some((item) => item.quantity <= 0)) {
      setError("เลือกรายการและจำนวนที่จะส่งให้ครบ")
      return
    }
    if (quote.status !== "approved") {
      setError("สร้างใบส่งของได้จาก QT ที่อนุมัติแล้วเท่านั้น")
      return
    }
    const remaining = new Map(
      getUnsentQuantities(quote, store, editingDeliveryId ?? undefined).map((item) => [item.productId, item.remaining])
    )
    const requestedByProduct = new Map<string, number>()
    for (const item of deliveryItems) {
      requestedByProduct.set(
        item.productId,
        (requestedByProduct.get(item.productId) ?? 0) + item.quantity
      )
    }
    if (Array.from(requestedByProduct).some(([productId, quantity]) => quantity > (remaining.get(productId) ?? 0))) {
      setError("จำนวนรวมในใบส่งของเกินจำนวนที่เหลือในใบเสนอราคา")
      return
    }
    const existing = store.deliveries.find((item) => item.id === editingDeliveryId)
    const id = existing?.id ?? createDocumentId()
    const delivery: DeliveryRecord = {
      id,
      number: existing?.number ?? (send ? issueDeliveryNumber(store) : null),
      quotationId: quote.id,
      sellerUsername: user.username,
      customer: { ...quote.customer },
      deliveryAt: quote.deliveryAt,
      items: deliveryItems.map((item) => {
        const currentProduct = products.find((product) => product.id === item.productId)
        return {
          ...item,
          ...(send ? { unitCost: currentProduct?.costPrice } : {}),
        }
      }),
      status: send ? "awaiting_warehouse" : "draft",
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      history: addAudit(
        existing?.history ?? [],
        user,
        existing
          ? send
            ? "แก้ไขและส่งใบส่งของให้คลัง"
            : "แก้ไขร่างใบส่งของ"
          : send
            ? "สร้างและส่งใบส่งของให้คลัง"
            : "สร้างร่างใบส่งของ"
      ),
    }
    persist({
      ...store,
      deliveries: existing
        ? store.deliveries.map((item) => (item.id === id ? delivery : item))
        : [...store.deliveries, delivery],
    })
    setEditingDeliveryId(null)
    setIsCreateOpen(false)
  }

  const sendDraft = (delivery: DeliveryRecord) => {
    if (!isSeller || delivery.sellerUsername !== user.username || delivery.status !== "draft") return
    const quote = store.quotations.find((item) => item.id === delivery.quotationId)
    if (!quote || quote.status !== "approved") {
      window.alert("ส่ง DN ได้จาก QT ที่อนุมัติแล้วเท่านั้น")
      return
    }
    const remaining = new Map(
      getUnsentQuantities(quote, store, delivery.id).map((item) => [item.productId, item.remaining])
    )
    if (delivery.items.some((item) => item.quantity > (remaining.get(item.productId) ?? 0))) {
      window.alert("ส่งไม่ได้ เพราะยอดรวม DN เกินจำนวนที่เหลือใน QT")
      return
    }
    const nextDelivery = {
      ...delivery,
      number: issueDeliveryNumber(store),
      deliveryAt: quote.deliveryAt,
      items: delivery.items.map((item) => ({
        ...item,
        unitCost: products.find((product) => product.id === item.productId)?.costPrice,
      })),
      status: "awaiting_warehouse" as const,
      history: addAudit(delivery.history, user, "ส่งใบส่งของให้คลังตรวจ"),
    }
    persist({
      ...store,
      deliveries: store.deliveries.map((item) =>
        item.id === delivery.id ? nextDelivery : item
      ),
    })
  }

  const cancelBeforeDelivery = (delivery: DeliveryRecord) => {
    if (!isSeller || delivery.sellerUsername !== user.username || !["draft", "awaiting_warehouse"].includes(delivery.status)) return
    const reason = window.prompt("ระบุเหตุผลที่ยกเลิกใบส่งของ")?.trim()
    if (!reason) return
    const nextDelivery = {
      ...delivery,
      status: "cancelled" as const,
      cancelReason: reason,
      history: addAudit(delivery.history, user, "ยกเลิกใบส่งของก่อนส่งมอบ", reason),
    }
    persist({
      ...store,
      deliveries: store.deliveries.map((item) =>
        item.id === delivery.id ? nextDelivery : item
      ),
    })
  }

  const requestReturn = (delivery: DeliveryRecord) => {
    if (!isSeller || delivery.sellerUsername !== user.username || delivery.status !== "delivered") return
    const hasActiveInvoice = store.invoices.some(
      (invoice) => invoice.deliveryId === delivery.id && !invoice.cancelledAt
    )
    if (hasActiveInvoice) {
      window.alert("ต้องยกเลิกใบแจ้งหนี้และใบเสร็จที่เกี่ยวข้องก่อน")
      return
    }
    const reason = window.prompt("ระบุเหตุผลที่ขอยกเลิกใบส่งของ / รับคืนสินค้า")?.trim()
    if (!reason) return
    const nextDelivery = {
      ...delivery,
      status: "return_pending" as const,
      cancelReason: reason,
      history: addAudit(delivery.history, user, "ขอยกเลิกใบส่งของและรอคลังยืนยันรับคืน", reason),
    }
    persist({
      ...store,
      deliveries: store.deliveries.map((item) =>
        item.id === delivery.id ? nextDelivery : item
      ),
    })
  }

  const openDeliveryConfirmation = (delivery: DeliveryRecord) => {
    if (!isWarehouse || delivery.status !== "awaiting_warehouse") return
    setConfirmingDelivery(delivery)
    setShipQuantities(Object.fromEntries(delivery.items.map((line) => {
      const available = products.find((item) => item.id === line.productId)?.stock ?? 0
      return [line.productId, Math.min(line.quantity, available)]
    })))
    setShipError("")
  }

  const confirmDelivered = () => {
    const delivery = confirmingDelivery
    if (!isWarehouse || !delivery || delivery.status !== "awaiting_warehouse") return
    const shippedItems = delivery.items.map((line) => ({
      ...line,
      quantity: shipQuantities[line.productId] ?? 0,
    })).filter((line) => line.quantity > 0)
    if (!shippedItems.length) {
      setShipError("ระบุจำนวนส่งจริงอย่างน้อย 1 รายการ หากยังส่งอะไรไม่ได้ให้แจ้งเซลล์ก่อน")
      return
    }
    if (delivery.items.some((line) => {
      const quantity = shipQuantities[line.productId] ?? 0
      return !Number.isInteger(quantity) || quantity < 0 || quantity > line.quantity
    })) {
      setShipError("จำนวนส่งจริงต้องอยู่ระหว่าง 0 ถึงจำนวนในใบส่งของ")
      return
    }
    const insufficientProducts = shippedItems.filter((line) => {
      const product = products.find((item) => item.id === line.productId)
      return !product || product.stock < line.quantity
    })
    if (insufficientProducts.length) {
      setShipError(`สต็อกไม่พอสำหรับ: ${insufficientProducts.map((item) => item.name).join(", ")}`)
      return
    }
    const updatedProducts = products.map((product) => {
      const shipped = shippedItems
        .filter((item) => item.productId === product.id)
        .reduce((sum, item) => sum + item.quantity, 0)
      return shipped ? { ...product, stock: product.stock - shipped } : product
    })
    const backorderItems = delivery.items.flatMap((item) => {
      const remaining = item.quantity - (shipQuantities[item.productId] ?? 0)
      return remaining > 0 ? [{ ...item, quantity: remaining }] : []
    })
    const deliveredAt = new Date().toISOString()
    const deliveryHistory = addAudit(delivery.history, user, backorderItems.length
      ? "คลังยืนยันส่งมอบบางส่วน; บันทึกยอดค้างส่งกลับไปยัง QT"
      : "คลังยืนยันส่งมอบครบตาม DN")
    deliveryHistory[deliveryHistory.length - 1] = { ...deliveryHistory[deliveryHistory.length - 1], at: deliveredAt }
    const nextDelivery = {
      ...delivery,
      status: "delivered" as const,
      deliveredAt,
      requestedItems: delivery.items,
      items: shippedItems,
      backorderItems,
      history: deliveryHistory,
    }
    const nextStore = {
      ...store,
      deliveries: store.deliveries.map((item) =>
        item.id === delivery.id ? nextDelivery : item
      ),
    }
    setProducts(updatedProducts)
    saveProducts(updatedProducts)
    for (const line of shippedItems) {
      recordStockMovement({ productId: line.productId, sku: line.sku, productName: line.name, unit: line.unit, quantity: line.quantity, type: "sale", source: `ส่งมอบ ${delivery.number ?? "DN"}`, actor: user.username })
    }
    persist(nextStore)
    setConfirmingDelivery(null)
  }

  const notifySellerOfDeliveryPlan = () => {
    const delivery = confirmingDelivery
    if (!isWarehouse || !delivery || delivery.status !== "awaiting_warehouse") return
    const canShip = delivery.items.flatMap((item) => {
      const quantity = shipQuantities[item.productId] ?? 0
      return quantity > 0 ? [`${item.name} ${quantity} ${item.unit}`] : []
    })
    const backorder = delivery.items.flatMap((item) => {
      const quantity = item.quantity - (shipQuantities[item.productId] ?? 0)
      return quantity > 0 ? [`${item.name} ${quantity} ${item.unit}`] : []
    })
    const message = `แผนส่งรอบนี้: ${canShip.join(", ") || "ยังส่งไม่ได้"} · ค้างส่ง: ${backorder.join(", ") || "ไม่มี"}`
    persist({
      ...store,
      deliveries: store.deliveries.map((item) => item.id === delivery.id ? {
        ...delivery,
        stockAlert: { message, actor: user.username, at: new Date().toISOString() },
        history: addAudit(delivery.history, user, "แจ้งเซลล์เรื่องจำนวนส่งได้และยอดค้างส่ง", message),
      } : item),
    })
    setConfirmingDelivery(null)
  }

  const openReturnConfirmation = (delivery: DeliveryRecord) => {
    setReturningDelivery(delivery)
    setReturnQuantities(
      Object.fromEntries(delivery.items.map((item) => {
        const alreadyReturned = store.creditNotes
          .filter((note) => note.deliveryId === delivery.id && note.returnConfirmedAt)
          .reduce(
            (sum, note) => sum + (note.returnedQuantities?.[item.productId] ?? 0),
            0
          )
        return [item.productId, Math.max(0, item.quantity - alreadyReturned)]
      }))
    )
    setError("")
  }

  const confirmReturn = () => {
    if (!isWarehouse || !returningDelivery || returningDelivery.status !== "return_pending") return
    if (returningDelivery.items.some((item) => {
      const quantity = returnQuantities[item.productId] ?? 0
      const alreadyReturned = store.creditNotes
        .filter((note) => note.deliveryId === returningDelivery.id && note.returnConfirmedAt)
        .reduce(
          (sum, note) => sum + (note.returnedQuantities?.[item.productId] ?? 0),
          0
        )
      return quantity < 0 || quantity > Math.max(0, item.quantity - alreadyReturned)
    })) {
      setError("จำนวนรับคืนต้องอยู่ระหว่าง 0 ถึงจำนวนที่ส่งมอบ")
      return
    }
    const updatedProducts = products.map((product) => {
      const returned = returnQuantities[product.id] ?? 0
      return returned ? { ...product, stock: product.stock + returned } : product
    })
    const nextDelivery = {
      ...returningDelivery,
      status: "cancelled" as const,
      returnedQuantities: { ...returnQuantities },
      history: addAudit(returningDelivery.history, user, "คลังยืนยันจำนวนรับคืนและคืนสต็อก", JSON.stringify(returnQuantities)),
    }
    setProducts(updatedProducts)
    saveProducts(updatedProducts)
    for (const item of returningDelivery.items) {
      const quantity = returnQuantities[item.productId] ?? 0
      if (quantity > 0) recordStockMovement({ productId: item.productId, sku: item.sku, productName: item.name, unit: item.unit, quantity, type: "return_in", referenceType: "delivery", source: `รับคืน ${returningDelivery.number ?? "DN"}`, actor: user.username })
    }
    persist({
      ...store,
      deliveries: store.deliveries.map((item) =>
        item.id === nextDelivery.id ? nextDelivery : item
      ),
    })
    setReturningDelivery(null)
  }

  const openCreditReturn = (note: CreditNoteRecord) => {
    setReturningCreditNote(note)
    setCreditReturnQuantities(
      Object.fromEntries(note.returnItems.map((item) => [item.productId, item.quantity]))
    )
    setError("")
  }

  const confirmCreditReturn = () => {
    if (!isWarehouse || !returningCreditNote || returningCreditNote.returnConfirmedAt) return
    if (returningCreditNote.returnItems.some((item) => {
      const quantity = creditReturnQuantities[item.productId] ?? 0
      return quantity < 0 || quantity > item.quantity
    })) {
      setError("จำนวนรับคืนต้องอยู่ระหว่าง 0 ถึงจำนวนที่ขอคืน")
      return
    }
    if (!Object.values(creditReturnQuantities).some((quantity) => quantity > 0)) {
      setError("ยืนยันรับคืนอย่างน้อยหนึ่งชิ้น")
      return
    }
    const updatedProducts = products.map((product) => {
      const returned = creditReturnQuantities[product.id] ?? 0
      return returned ? { ...product, stock: product.stock + returned } : product
    })
    const invoice = store.invoices.find((item) => item.id === returningCreditNote.invoiceId)
    const actualAmount = invoice
      ? calculateReturnCreditAmount(invoice, creditReturnQuantities).total
      : returningCreditNote.amount
    const nextNote = {
      ...returningCreditNote,
      amount: actualAmount,
      returnConfirmedAt: new Date().toISOString(),
      returnedQuantities: { ...creditReturnQuantities },
      history: addAudit(
        returningCreditNote.history,
        user,
        "คลังยืนยันจำนวนสินค้ารับคืนจาก CN; ปรับยอด CN ตามจำนวนจริงและคืนสต็อก",
        `จำนวนคืน ${JSON.stringify(creditReturnQuantities)}; ยอด CN ฿${actualAmount.toFixed(2)}`
      ),
    }
    setProducts(updatedProducts)
    saveProducts(updatedProducts)
    for (const item of returningCreditNote.returnItems) {
      const quantity = creditReturnQuantities[item.productId] ?? 0
      if (quantity > 0) recordStockMovement({ productId: item.productId, sku: products.find((product) => product.id === item.productId)?.sku ?? "", productName: item.name, unit: item.unit, quantity, type: "return_in", referenceType: "credit_note", source: `รับคืน ${returningCreditNote.number}`, actor: user.username })
    }
    persist({
      ...store,
      creditNotes: store.creditNotes.map((item) =>
        item.id === nextNote.id ? nextNote : item
      ),
    })
    setReturningCreditNote(null)
  }

  const printDelivery = (delivery: DeliveryRecord) => {
    if (isWarehouse && !["awaiting_warehouse", "return_pending"].includes(delivery.status)) return
    const popup = window.open("", "_blank")
    if (!popup) {
      window.alert("เบราว์เซอร์บล็อกหน้าต่างพิมพ์ กรุณาอนุญาตป๊อปอัปแล้วลองอีกครั้ง")
      return
    }
    const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[char] ?? char)
    const quote = store.quotations.find((item) => item.id === delivery.quotationId)
    const includePrices = !isWarehouse
    const rows = delivery.items.map((item, index) => `<tr><td>${index + 1}</td><td>${escape(item.sku)}</td><td>${escape(item.name)}</td><td class="num">${item.quantity}</td><td>${escape(item.unit)}</td>${includePrices ? `<td class="num">฿${item.unitPrice.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</td><td class="num">฿${(item.quantity * item.unitPrice).toLocaleString("th-TH", { minimumFractionDigits: 2 })}</td>` : ""}<td class="check">____________</td></tr>`).join("")
    const subtotal = delivery.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
    popup.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><title>ใบส่งของ ${escape(delivery.number ?? "")}</title><style>@page{size:A4;margin:18mm}body{font-family:Tahoma,"Noto Sans Thai",sans-serif;color:#222;font-size:13px;line-height:1.5}h1{font-size:22px;margin:0}.head{display:flex;justify-content:space-between;border-bottom:2px solid #9a6a12;padding-bottom:12px}.meta{text-align:right}.block{margin:18px 0}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #aaa;padding:8px;text-align:left}th{background:#eee}.num{text-align:right}.check{width:125px}.totals{text-align:right;margin-top:14px;font-weight:bold}.sign{display:flex;justify-content:space-around;margin-top:60px}.sign div{width:38%;border-top:1px solid #777;text-align:center;padding-top:8px}@media print{body{print-color-adjust:exact}}</style></head><body><div class="head"><div><h1>ใบส่งของ${isWarehouse ? " · สำเนาสำหรับคลัง" : ""}</h1><div>${isWarehouse ? "ตรวจนับสินค้า" : "DELIVERY NOTE"}</div></div><div class="meta"><strong>${escape(delivery.number ?? "ยังไม่มีเลขเอกสาร")}</strong><br>วันที่ ${new Date(delivery.createdAt).toLocaleDateString("th-TH")}<br>กำหนดจัดส่ง ${escape(delivery.deliveryAt ?? quote?.deliveryAt ?? "—")}<br>อ้างอิง QT ${escape(quote?.number ?? "—")}</div></div><div class="block"><strong>ลูกค้า:</strong> ${escape(delivery.customer.name)}<br><strong>ที่อยู่จัดส่ง:</strong> ${escape(delivery.customer.shippingAddress || delivery.customer.billingAddress || "—")}<br><strong>ผู้จัดทำ:</strong> ${escape(delivery.sellerUsername)}</div><table><thead><tr><th>ลำดับ</th><th>รหัสสินค้า</th><th>รายการสินค้า</th><th>จำนวน</th><th>หน่วย</th>${includePrices ? "<th>ราคาต่อหน่วย</th><th>รวม</th>" : ""}<th>${isWarehouse ? "จำนวนตรวจรับจริง" : "หมายเหตุ"}</th></tr></thead><tbody>${rows}</tbody></table>${includePrices ? `<p class="totals">รวมมูลค่าสินค้า ฿${subtotal.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</p>` : ""}<div class="sign"><div>ผู้ตรวจนับสินค้า<br>วันที่ ____ / ____ / ____</div><div>ผู้ส่งมอบสินค้า<br>วันที่ ____ / ____ / ____</div></div><script>window.onload=()=>window.print()</script></body></html>`)
    popup.document.close()
  }

  return (
    <TabSectionLayout parentLabel="เอกสาร" title="ใบส่งของ" description="ส่ง DN ให้คลังตรวจ และตัดสต็อกเมื่อคลังยืนยันส่งมอบ" icon={Truck} user={user}>
      <div className="space-y-4 pb-20 sm:pb-0">
        {isSeller && <Button type="button" variant="gold" onClick={() => openCreate()} disabled={!eligibleQuotes.length}><Plus className="size-4" />สร้างจาก QT ที่อนุมัติ</Button>}
        {isSeller && eligibleQuotes.length === 0 && <p className="text-sm text-neutral-400">ยังไม่มี QT ที่อนุมัติและมีจำนวนสินค้าคงเหลือให้ส่ง</p>}
        {isWarehouse && pendingCreditReturns.length > 0 && <section className="rounded-2xl border border-amber-500/20 bg-[#0a0a0c] p-4"><h3 className="mb-3 text-sm font-semibold text-amber-100">สินค้ารับคืนที่รอคลังยืนยัน</h3><div className="space-y-2">{pendingCreditReturns.map((note) => { const delivery = store.deliveries.find((item) => item.id === note.deliveryId); return <div key={note.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/10 bg-[#111115] px-3 py-2.5"><div className="text-sm text-neutral-200"><p>ใบส่งของ {delivery?.number ?? "—"}</p>{note.returnItems.map((item) => <p key={item.productId} className="text-xs text-neutral-400">{item.name} · ขอคืน {item.quantity} {item.unit}</p>)}</div><Button type="button" variant="outline" onClick={() => openCreditReturn(note)}>ตรวจรับคืน</Button></div>})}</div></section>}
        <div className="overflow-x-auto rounded-2xl border border-amber-500/15 bg-[#0a0a0c]">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-[#0f0f13] text-xs text-amber-200/90"><tr><th className="px-4 py-3">เลขที่ DN</th><th className="px-4 py-3">อ้างอิง QT</th><th className="px-4 py-3">ลูกค้า</th><th className="px-4 py-3">กำหนดจัดส่ง</th><th className="px-4 py-3">รายการสินค้า</th><th className="px-4 py-3">สถานะ</th><th className="px-4 py-3">จัดการ</th></tr></thead>
            <tbody className="divide-y divide-amber-500/10">
              {visibleDeliveries.length ? visibleDeliveries.map((delivery) => {
                const quote = store.quotations.find((item) => item.id === delivery.quotationId)
                const statusText = { draft: "ร่าง", awaiting_warehouse: "รอคลังตรวจ", delivered: "ส่งมอบแล้ว", return_pending: "รอคลังยืนยันรับคืน", cancelled: "ยกเลิก" }[delivery.status]
                return <tr key={delivery.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-amber-300">{delivery.number ?? "ร่างยังไม่มีเลข"}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-neutral-300">{quote?.number ?? "—"}</td>
                  <td className="px-4 py-3 text-neutral-200">{delivery.customer.name}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-neutral-300">{delivery.deliveryAt ?? quote?.deliveryAt ?? "—"}</td>
                  <td className="px-4 py-3 text-neutral-300">{delivery.items.map((item) => <div key={item.productId}>{item.name} × {item.quantity} {item.unit}</div>)}
                    {delivery.backorderItems?.length ? <div className="mt-2 rounded-md border border-amber-400/15 bg-amber-400/5 p-2 text-xs text-amber-200">ค้างส่งจาก QT: {delivery.backorderItems.map((item) => `${item.name} × ${item.quantity} ${item.unit}`).join(" · ")}</div> : null}
                    {delivery.stockAlert && !isWarehouse && <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-300"><AlertTriangle className="mt-0.5 size-3.5 shrink-0" />คลังแจ้ง: {delivery.stockAlert.message}</p>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-neutral-300">{statusText}</td>
                  <td className="px-4 py-3"><div className="flex flex-wrap gap-2">
                    {isSeller && delivery.sellerUsername === user.username && delivery.status === "draft" && <button type="button" onClick={() => sendDraft(delivery)} className="text-xs text-amber-200 underline">ส่งให้คลัง</button>}
                    {isSeller && delivery.sellerUsername === user.username && delivery.status === "draft" && <button type="button" onClick={() => openEditDraft(delivery)} className="text-xs text-amber-200 underline">แก้ไขร่าง</button>}
                    {isSeller && delivery.sellerUsername === user.username && ["draft", "awaiting_warehouse"].includes(delivery.status) && <button type="button" onClick={() => cancelBeforeDelivery(delivery)} className="text-xs text-rose-300 underline">ยกเลิก</button>}
                    {isSeller && delivery.sellerUsername === user.username && delivery.status === "delivered" && <button type="button" onClick={() => requestReturn(delivery)} className="text-xs text-rose-300 underline">ขอยกเลิก/รับคืน</button>}
                    {isWarehouse && delivery.status === "awaiting_warehouse" && <button type="button" onClick={() => openDeliveryConfirmation(delivery)} className="text-xs text-amber-200 underline">แจ้งเซลล์ / เลือกจำนวนส่ง</button>}
                    {isWarehouse && delivery.status === "return_pending" && <button type="button" onClick={() => openReturnConfirmation(delivery)} className="text-xs text-amber-200 underline">ยืนยันจำนวนรับคืน</button>}
                    <button type="button" onClick={() => printDelivery(delivery)} className="inline-flex items-center gap-1 text-xs text-sky-300 underline"><Printer className="size-3.5" />PDF</button>
                    {!isSeller && !isWarehouse && <span className="text-xs text-neutral-500">ดูอย่างเดียว</span>}
                  </div></td>
                </tr>
              }) : <tr><td colSpan={7} className="px-4 py-12 text-center text-neutral-500">{isWarehouse ? "ไม่มีใบส่งของที่รอคลังตรวจ" : "ยังไม่มีใบส่งของ"}</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {isCreateOpen && isSeller && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-3" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsCreateOpen(false) }}>
        <section role="dialog" aria-modal="true" aria-labelledby="dn-dialog-title" className="my-auto w-full max-w-2xl rounded-2xl border border-amber-500/25 bg-[#0a0a0c] p-4 sm:p-6">
          <div className="mb-4 flex items-start justify-between"><div><h2 id="dn-dialog-title" className="text-lg font-semibold text-amber-100">{editingDeliveryId ? "แก้ไขร่างใบส่งของ" : "สร้างใบส่งของ"}</h2><p className="text-xs text-neutral-400">สร้างได้จาก QT ที่อนุมัติแล้วเท่านั้น</p></div><button type="button" onClick={() => setIsCreateOpen(false)} aria-label="ปิด" className="p-2 text-neutral-400">×</button></div>
          <div className="space-y-4">
            <label className="block text-sm text-neutral-300">ใบเสนอราคา
              <select disabled={Boolean(editingDeliveryId)} value={selectedQuoteId} onChange={(event) => {
                const quote = eligibleQuotes.find((item) => item.id === event.target.value)
                if (quote) openCreate(quote)
              }} className="mt-1 h-11 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-neutral-100">{eligibleQuotes.map((quote) => <option key={quote.id} value={quote.id}>{quote.number} — {quote.customer.name}</option>)}</select>
            </label>
            {deliveryItems.map((item) => {
              const quote = store.quotations.find((candidate) => candidate.id === selectedQuoteId)
              const max = quote ? getUnsentQuantities(quote, store).find((line) => line.productId === item.productId)?.remaining ?? item.quantity : item.quantity
              return <div key={item.productId} className="grid grid-cols-1 gap-2 rounded-lg border border-amber-500/10 p-3 sm:grid-cols-[1fr_120px] sm:items-center"><span className="text-sm text-neutral-200">{item.name} (เหลือ {max} {item.unit})</span><Input type="number" min="1" max={max} step="1" value={item.quantity} onChange={(event) => updateDeliveryItem(item.productId, Number(event.target.value))} /></div>
            })}
            {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2 border-t border-amber-500/10 pt-4"><Button variant="outline" onClick={() => setIsCreateOpen(false)}>ยกเลิก</Button><Button variant="outline" onClick={() => saveDelivery(false)}>บันทึกร่าง</Button><Button variant="gold" onClick={() => saveDelivery(true)}>ส่งให้คลังตรวจ</Button></div>
          </div>
        </section>
      </div>}

      {confirmingDelivery && isWarehouse && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-3" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setConfirmingDelivery(null) }}>
        <section role="dialog" aria-modal="true" aria-labelledby="confirm-delivery-title" className="my-auto w-full max-w-2xl rounded-2xl border border-amber-500/25 bg-[#0a0a0c] p-4 sm:p-6">
          <h2 id="confirm-delivery-title" className="text-lg font-semibold text-amber-100">เลือกจำนวนที่จัดส่งได้จริง</h2>
          <p className="mb-4 mt-1 text-sm text-neutral-400">จำนวนที่ส่งได้จะตัดสต็อก ส่วนที่เหลือจะค้างใน QT เพื่อให้ฝ่ายขายออก DN ส่งตามภายหลัง</p>
          <div className="space-y-3">{confirmingDelivery.items.map((line) => {
            const available = products.find((item) => item.id === line.productId)?.stock ?? 0
            const shipped = shipQuantities[line.productId] ?? 0
            return <div key={line.productId} className="grid grid-cols-1 gap-2 rounded-lg border border-amber-500/10 p-3 sm:grid-cols-[1fr_130px_130px] sm:items-center">
              <span className="text-sm text-neutral-200">{line.sku} · {line.name}<span className="mt-1 block text-xs text-neutral-500">ใน DN {line.quantity} {line.unit} · คลังมี {available} {line.unit}</span></span>
              <label className="text-xs text-neutral-400">ส่งรอบนี้<Input aria-label={`จำนวนส่ง ${line.name}`} type="number" min="0" max={Math.min(line.quantity, available)} step="1" value={shipped} onChange={(event) => setShipQuantities((current) => ({ ...current, [line.productId]: Number(event.target.value) }))} /></label>
              <span className="text-xs text-amber-200">ค้างส่ง {Math.max(0, line.quantity - shipped)} {line.unit}</span>
            </div>
          })}</div>
          {shipError && <p role="alert" className="mt-3 text-sm text-rose-300">{shipError}</p>}
          <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-amber-500/10 pt-4"><Button type="button" variant="outline" onClick={() => setConfirmingDelivery(null)}>กลับไปตรวจ</Button><Button type="button" variant="outline" onClick={notifySellerOfDeliveryPlan}>แจ้งแผนนี้ให้เซลล์</Button><Button type="button" variant="gold" onClick={confirmDelivered}>ยืนยันจำนวนส่งจริง</Button></div>
        </section>
      </div>}

      {returningDelivery && isWarehouse && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-3" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setReturningDelivery(null) }}>
        <section role="dialog" aria-modal="true" aria-labelledby="return-dialog-title" className="my-auto w-full max-w-xl rounded-2xl border border-amber-500/25 bg-[#0a0a0c] p-4 sm:p-6">
          <h2 id="return-dialog-title" className="mb-2 text-lg font-semibold text-amber-100">ยืนยันสินค้าที่รับคืนจริง</h2><p className="mb-4 text-sm text-neutral-400">กรอกจำนวนที่คลังได้รับคืน ระบบจะเพิ่มสต็อกตามจำนวนที่ยืนยันเท่านั้น</p>
          <div className="space-y-3">{returningDelivery.items.map((item) => { const alreadyReturned = store.creditNotes.filter((note) => note.deliveryId === returningDelivery.id && note.returnConfirmedAt).reduce((sum, note) => sum + (note.returnedQuantities?.[item.productId] ?? 0), 0); const remainingToReturn = Math.max(0, item.quantity - alreadyReturned); return <label key={item.productId} className="grid grid-cols-1 gap-2 text-sm text-neutral-200 sm:grid-cols-[1fr_120px] sm:items-center">{item.name} (ส่ง {item.quantity}; รับคืนได้อีก {remainingToReturn} {item.unit})<Input type="number" min="0" max={remainingToReturn} step="1" value={returnQuantities[item.productId] ?? 0} onChange={(event) => setReturnQuantities((current) => ({ ...current, [item.productId]: Number(event.target.value) }))} /></label>})}</div>
          {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
          <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={() => setReturningDelivery(null)}>ยกเลิก</Button><Button variant="gold" onClick={confirmReturn}>ยืนยันรับคืน</Button></div>
        </section>
      </div>}

      {returningCreditNote && isWarehouse && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-3" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setReturningCreditNote(null) }}><section role="dialog" aria-modal="true" aria-labelledby="credit-return-dialog-title" className="my-auto w-full max-w-xl rounded-2xl border border-amber-500/25 bg-[#0a0a0c] p-4 sm:p-6"><h2 id="credit-return-dialog-title" className="mb-2 text-lg font-semibold text-amber-100">ตรวจรับสินค้าคืน</h2><p className="mb-4 text-sm text-neutral-400">ยืนยันจำนวนที่คลังได้รับจริง ระบบจะคืนสต็อกตามจำนวนนี้</p><div className="space-y-3">{returningCreditNote.returnItems.map((item) => <label key={item.productId} className="grid grid-cols-1 gap-2 text-sm text-neutral-200 sm:grid-cols-[1fr_120px] sm:items-center">{item.name} (ขอคืน {item.quantity} {item.unit})<Input type="number" min="0" max={item.quantity} step="1" value={creditReturnQuantities[item.productId] ?? 0} onChange={(event) => setCreditReturnQuantities((current) => ({ ...current, [item.productId]: Number(event.target.value) }))} /></label>)}</div>{error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}<div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={() => setReturningCreditNote(null)}>ยกเลิก</Button><Button variant="gold" onClick={confirmCreditReturn}>ยืนยันรับคืน</Button></div></section></div>}
    </TabSectionLayout>
  )
}
