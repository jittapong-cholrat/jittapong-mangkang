import { useEffect, useMemo, useState, type FormEvent } from "react"
import { FileSpreadsheet, Plus, Send, X } from "lucide-react"

import { TabSectionLayout } from "@/components/layout/TabSectionLayout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { getCustomers, type CustomerRecord } from "@/data/customers"
import {
  addAudit,
  createDocumentId,
  issueQuotationNumber,
  snapshotProduct,
  type DocumentLine,
  type DocumentStore,
  type QuotationRecord,
  type QuotationStatus,
} from "@/data/documents"
import { getProducts } from "@/data/products"
import { useDocumentStore } from "@/hooks/useDocumentStore"
import type { UserAccount } from "@/lib/auth"

const VAT_RATE = 0.07
const localDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
const today = () => localDate(new Date())
const defaultExpiry = () => {
  const date = new Date()
  date.setDate(date.getDate() + 30)
  return localDate(date)
}

interface QuotationPageProps {
  user: UserAccount
}

export function QuotationPage({ user }: QuotationPageProps) {
  const [store, persist] = useDocumentStore()
  const [customers, setCustomers] = useState<CustomerRecord[]>(getCustomers)
  useEffect(() => {
    const refresh = () => setCustomers(getCustomers())
    window.addEventListener("backend-data-loaded", refresh)
    return () => window.removeEventListener("backend-data-loaded", refresh)
  }, [])
  const [products] = useState(getProducts)
  const [isOpen, setIsOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [selectedCustomerId, setSelectedCustomerId] = useState("")
  const [expiresAt, setExpiresAt] = useState(defaultExpiry)
  const [deliveryAt, setDeliveryAt] = useState("")
  const [paymentTerms, setPaymentTerms] = useState("")
  const [notes, setNotes] = useState("")
  const [items, setItems] = useState<DocumentLine[]>([])
  const [error, setError] = useState("")
  const isSeller = user.role === "sale"
  const visibleQuotations = store.quotations
    .filter(
      (quote) =>
        user.role === "admin" ||
        user.role === "account" ||
        quote.sellerUsername === user.username
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const selectedSubtotal = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0),
    [items]
  )
  const selectedTax = Math.round(selectedSubtotal * VAT_RATE * 100) / 100

  const isFullyDelivered = (quote: QuotationRecord) => {
    const required = new Map<string, number>()
    const sent = new Map<string, number>()
    quote.items.forEach((item) =>
      required.set(item.productId, (required.get(item.productId) ?? 0) + item.quantity)
    )
    store.deliveries
      .filter((delivery) => delivery.quotationId === quote.id && delivery.status === "delivered")
      .forEach((delivery) =>
        delivery.items.forEach((item) =>
          sent.set(item.productId, (sent.get(item.productId) ?? 0) + item.quantity)
        )
      )
    return Array.from(required).every(
      ([productId, quantity]) => (sent.get(productId) ?? 0) >= quantity
    )
  }

  const openNew = () => {
    setEditingId(null)
    setSelectedCustomerId(customers[0]?.id ?? "")
    setExpiresAt(defaultExpiry())
    setDeliveryAt("")
    setPaymentTerms("")
    setNotes("")
    setItems(products[0] ? [snapshotProduct(products[0], 1)] : [])
    setError("")
    setIsOpen(true)
  }

  const openEdit = (quote: QuotationRecord) => {
    setEditingId(quote.id)
    setSelectedCustomerId(quote.customer.id)
    setExpiresAt(quote.expiresAt)
    setDeliveryAt(quote.deliveryAt ?? "")
    setPaymentTerms(["ชำระเมื่อวางบิล", "ชำระภายใน 30 วัน"].includes(quote.paymentTerms ?? "") ? quote.paymentTerms! : "")
    setNotes(quote.notes ?? "")
    setItems(quote.items.map((item) => ({ ...item })))
    setError("")
    setIsOpen(true)
  }

  const updateItem = (index: number, productId: string, quantity: number) => {
    const product = products.find((item) => item.id === productId)
    if (!product) return
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index ? snapshotProduct(product, quantity) : item
      )
    )
  }

  const saveQuote = (event: FormEvent<HTMLFormElement>, sendNow: boolean) => {
    event.preventDefault()
    if (!isSeller) return
    const customer = customers.find((item) => item.id === selectedCustomerId)
    if (!customer || !items.length || items.some((item) => item.quantity <= 0)) {
      setError("เลือกลูกค้าและเพิ่มสินค้าอย่างน้อยหนึ่งรายการ")
      return
    }
    if (expiresAt < today()) {
      setError("วันหมดอายุต้องไม่เป็นวันที่ผ่านมาแล้ว")
      return
    }
    if (!deliveryAt) {
      setError("กำหนดวันที่จัดส่งก่อนบันทึกใบเสนอราคา")
      return
    }

    const existing = store.quotations.find((item) => item.id === editingId)
    if (existing && existing.status === "approved") {
      setError("ใบเสนอราคาที่ลูกค้าอนุมัติแล้วแก้ไขไม่ได้")
      return
    }
    const id = existing?.id ?? createDocumentId()
    const status: QuotationStatus = sendNow ? "sent" : existing?.status ?? "draft"
    const quotation: QuotationRecord = {
      id,
      number: existing?.number ?? (sendNow ? issueQuotationNumber(store) : null),
      sellerUsername: existing?.sellerUsername ?? user.username,
      customer: { ...customer },
      items: items.map((item) => ({ ...item })),
      status,
      expiresAt,
      deliveryAt,
      paymentTerms: paymentTerms.trim(),
      notes: notes.trim(),
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      history: addAudit(
        existing?.history ?? [],
        user,
        existing ? "แก้ไขใบเสนอราคา" : sendNow ? "สร้างและส่งใบเสนอราคา" : "สร้างร่างใบเสนอราคา",
        sendNow ? "ส่งให้ลูกค้าเพื่อรออนุมัติ" : undefined
      ),
    }
    const next: DocumentStore = {
      ...store,
      quotations: existing
        ? store.quotations.map((item) => (item.id === id ? quotation : item))
        : [...store.quotations, quotation],
    }
    persist(next)
    setIsOpen(false)
  }

  const printQuotation = (quote: QuotationRecord) => {
    const popup = window.open("", "_blank")
    if (!popup) {
      window.alert("เบราว์เซอร์บล็อกหน้าต่างพิมพ์ กรุณาอนุญาตป๊อปอัปแล้วลองอีกครั้ง")
      return
    }
    const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[char] ?? char)
    const money = (value: number) => value.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    const subtotal = quote.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
    const tax = Math.round(subtotal * VAT_RATE * 100) / 100
    const customer = quote.customer
    popup.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><title>ใบเสนอราคา ${escape(quote.number ?? "ร่าง")}</title><style>
      @page{size:A4;margin:18mm}*{box-sizing:border-box}body{font-family:Tahoma,"Noto Sans Thai",sans-serif;color:#222;font-size:13px;line-height:1.55}h1{font-size:24px;margin:0}h2{font-size:17px;margin:24px 0 8px}.top{display:flex;justify-content:space-between;border-bottom:2px solid #9a6a12;padding-bottom:14px}.muted{color:#666}.grid{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin:20px 0}.meta{text-align:right}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #bbb;padding:8px;text-align:left}th{background:#f2eee6}.num{text-align:right}.totals{width:280px;margin:14px 0 0 auto}.totals div{display:flex;justify-content:space-between;padding:3px 0}.grand{border-top:1px solid #555;margin-top:5px;padding-top:8px;font-weight:bold;font-size:16px}.sign{display:flex;justify-content:space-around;margin-top:64px}.sign div{border-top:1px solid #777;width:36%;text-align:center;padding-top:8px}.notes{white-space:pre-wrap;margin-top:18px}@media print{body{print-color-adjust:exact}}
      </style></head><body><div class="top"><div><h1>ใบเสนอราคา</h1><div class="muted">QUOTATION</div></div><div class="meta"><strong>${escape(quote.number ?? "ร่าง (ยังไม่ส่ง)")}</strong><br>วันที่: ${escape(new Date(quote.createdAt).toLocaleDateString("th-TH"))}<br>ใช้ได้ถึง: ${escape(quote.expiresAt)}<br>ผู้เสนอราคา: ${escape(quote.sellerUsername)}</div></div>
      <div class="grid"><div><h2>ลูกค้า</h2><strong>${escape(customer.name)}</strong><br>${customer.type === "corporate" ? `เลขประจำตัวผู้เสียภาษี: ${escape(customer.taxId || "-")}<br>` : ""}${customer.contactName ? `ผู้ติดต่อ: ${escape(customer.contactName)}<br>` : ""}${customer.phone ? `โทร: ${escape(customer.phone)}<br>` : ""}${customer.email ? `อีเมล: ${escape(customer.email)}<br>` : ""}${customer.billingAddress ? `ที่อยู่: ${escape(customer.billingAddress)}` : ""}</div><div><h2>ข้อมูลการเสนอราคา</h2>เงื่อนไขชำระเงิน: ${escape(quote.paymentTerms || "-")}<br>กำหนดจัดส่งสินค้า: ${escape(quote.deliveryAt || "-")}</div></div>
      <table><thead><tr><th>ลำดับ</th><th>รหัสสินค้า</th><th>รายการ</th><th>จำนวน</th><th>หน่วย</th><th class="num">ราคาต่อหน่วย</th><th class="num">รวม</th></tr></thead><tbody>${quote.items.map((item, index) => `<tr><td>${index + 1}</td><td>${escape(item.sku)}</td><td>${escape(item.name)}</td><td class="num">${item.quantity}</td><td>${escape(item.unit)}</td><td class="num">${money(item.unitPrice)}</td><td class="num">${money(item.quantity * item.unitPrice)}</td></tr>`).join("")}</tbody></table>
      <div class="totals"><div><span>รวมก่อนภาษี</span><span>${money(subtotal)} บาท</span></div><div><span>ภาษีมูลค่าเพิ่ม 7%</span><span>${money(tax)} บาท</span></div><div class="grand"><span>ยอดรวมสุทธิ</span><span>${money(subtotal + tax)} บาท</span></div></div>${quote.notes ? `<div class="notes"><strong>หมายเหตุ</strong><br>${escape(quote.notes)}</div>` : ""}<div class="sign"><div>ผู้เสนอราคา<br>วันที่ _____ / _____ / _____</div><div>ผู้อนุมัติ / ลูกค้า<br>วันที่ _____ / _____ / _____</div></div><script>window.onload=()=>{window.print()}</script></body></html>`)
    popup.document.close()
  }

  const updateStatus = (quote: QuotationRecord, status: "approved" | "rejected") => {
    if (!isSeller || quote.sellerUsername !== user.username || quote.status !== "sent") return
    const nextQuote = {
      ...quote,
      status,
      history: addAudit(quote.history, user, `เปลี่ยนสถานะเป็น${status === "approved" ? "อนุมัติ" : "ปฏิเสธ"}`),
    }
    persist({
      ...store,
      quotations: store.quotations.map((item) =>
        item.id === quote.id ? nextQuote : item
      ),
    })
  }

  const cancelQuote = (quote: QuotationRecord) => {
    if (!isSeller || quote.sellerUsername !== user.username || quote.status === "approved") return
    const reason = window.prompt("ระบุเหตุผลที่ยกเลิกใบเสนอราคา")?.trim()
    if (!reason) return
    const hasActiveDelivery = store.deliveries.some(
      (delivery) => delivery.quotationId === quote.id && delivery.status !== "cancelled"
    )
    if (hasActiveDelivery) {
      window.alert("ยกเลิกไม่ได้ เพราะมีใบส่งของที่ยังใช้งานอยู่")
      return
    }
    const nextQuote = {
      ...quote,
      status: "cancelled" as const,
      cancelReason: reason,
      history: addAudit(quote.history, user, "ยกเลิกใบเสนอราคา", reason),
    }
    persist({
      ...store,
      quotations: store.quotations.map((item) =>
        item.id === quote.id ? nextQuote : item
      ),
    })
  }

  const statusLabel: Record<QuotationStatus, string> = {
    draft: "ร่าง",
    sent: "กำลังรออนุมัติ",
    approved: "อนุมัติ",
    rejected: "ปฏิเสธ",
    expired: "หมดอายุ",
    cancelled: "ยกเลิก",
  }

  return (
    <TabSectionLayout
      parentLabel="เอกสาร"
      title="ใบเสนอราคา"
      description="สร้างและติดตาม QT ของตนเอง เซลล์บันทึกผลตอบรับจากลูกค้า"
      icon={FileSpreadsheet}
      user={user}
    >
      <div className="space-y-4 pb-20 sm:pb-0">
        {isSeller && (
          <Button type="button" variant="gold" onClick={openNew} disabled={!customers.length || !products.length}>
            <Plus className="size-4" /> สร้างใบเสนอราคา
          </Button>
        )}
        {isSeller && !customers.length && (
          <p className="text-sm text-neutral-400">ยังไม่มีข้อมูลลูกค้า กรุณาให้แอดมินเพิ่มข้อมูลลูกค้าก่อน</p>
        )}
        <div className="overflow-x-auto rounded-2xl border border-amber-500/15 bg-[#0a0a0c]">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-[#0f0f13] text-xs text-amber-200/90">
              <tr>
                <th className="px-4 py-3">เลขที่ QT</th><th className="px-4 py-3">ลูกค้า</th><th className="px-4 py-3">กำหนดจัดส่ง</th><th className="px-4 py-3">วันที่หมดอายุ</th><th className="px-4 py-3">ยอดประมาณการ</th><th className="px-4 py-3">สถานะ</th><th className="px-4 py-3">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-amber-500/10">
              {visibleQuotations.length ? visibleQuotations.map((quote) => {
                const subtotal = quote.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
                const total = subtotal + Math.round(subtotal * VAT_RATE * 100) / 100
                const closed = quote.status === "approved" && isFullyDelivered(quote)
                const canEdit = isSeller && quote.sellerUsername === user.username && quote.status !== "approved" && quote.status !== "cancelled"
                return (
                  <tr key={quote.id} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-amber-300">{quote.number ?? "ร่างยังไม่มีเลข"}</td>
                    <td className="px-4 py-3 text-neutral-200">{quote.customer.name}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-neutral-300">{quote.deliveryAt ?? "—"}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-neutral-300">{quote.expiresAt}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-neutral-200">฿{total.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-neutral-300">{closed ? "ปิดแล้ว · ส่งครบ" : statusLabel[quote.status]}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => printQuotation(quote)} className="text-xs text-sky-300 underline">พิมพ์ / บันทึก PDF</button>
                        {canEdit && <button type="button" onClick={() => openEdit(quote)} className="text-xs text-amber-200 underline">แก้ไข</button>}
                        {isSeller && quote.sellerUsername === user.username && quote.status === "sent" && <>
                          <button type="button" onClick={() => updateStatus(quote, "approved")} className="text-xs text-emerald-300 underline">บันทึกอนุมัติ</button>
                          <button type="button" onClick={() => updateStatus(quote, "rejected")} className="text-xs text-rose-300 underline">บันทึกปฏิเสธ</button>
                        </>}
                        {isSeller && quote.sellerUsername === user.username && quote.status !== "approved" && quote.status !== "cancelled" && <button type="button" onClick={() => cancelQuote(quote)} className="text-xs text-rose-300 underline">ยกเลิก</button>}
                      </div>
                    </td>
                  </tr>
                )
              }) : <tr><td colSpan={7} className="px-4 py-12 text-center text-neutral-500">ยังไม่มีใบเสนอราคา</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {isOpen && isSeller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsOpen(false) }}>
          <section role="dialog" aria-modal="true" aria-labelledby="quotation-form-title" className="my-auto w-full max-w-3xl rounded-2xl border border-amber-500/25 bg-[#0a0a0c] p-4 shadow-2xl sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div><h2 id="quotation-form-title" className="text-lg font-semibold text-amber-100">{editingId ? "แก้ไขใบเสนอราคา" : "สร้างใบเสนอราคา"}</h2><p className="mt-1 text-xs text-neutral-400">เลข QT จะออกเมื่อส่งให้ลูกค้า</p></div>
              <button type="button" aria-label="ปิด" onClick={() => setIsOpen(false)} className="rounded-lg p-2 text-neutral-400 hover:bg-neutral-800"><X className="size-4" /></button>
            </div>
            <form
              className="space-y-4"
              onSubmit={(event) =>
                saveQuote(
                  event,
                  (event.nativeEvent as SubmitEvent).submitter?.getAttribute("data-action") === "send"
                )
              }
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-sm text-neutral-300">ลูกค้า
                  <select required value={selectedCustomerId} onChange={(event) => setSelectedCustomerId(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-sm text-neutral-100">
                    <option value="">เลือกลูกค้า</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-sm text-neutral-300">วันที่ใบเสนอราคาหมดอายุ
                  <Input required type="date" min={today()} value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} className="mt-1" />
                </label>
              </div>
              <label className="block space-y-1 text-sm text-neutral-300">วันที่จัดส่งที่ต้องการ
                <Input required type="date" value={deliveryAt} onChange={(event) => setDeliveryAt(event.target.value)} className="mt-1" />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-sm text-neutral-300">เงื่อนไขการชำระเงิน
                  <select required value={paymentTerms} onChange={(event) => setPaymentTerms(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-sm text-neutral-100">
                    <option value="">เลือกเงื่อนไขการชำระเงิน</option>
                    <option value="ชำระเมื่อวางบิล">ชำระเมื่อวางบิล</option>
                    <option value="ชำระภายใน 30 วัน">ชำระภายใน 30 วัน</option>
                  </select>
                </label>
                <label className="space-y-1 text-sm text-neutral-300">หมายเหตุ
                  <Input value={notes} maxLength={240} onChange={(event) => setNotes(event.target.value)} placeholder="หมายเหตุเพิ่มเติม (ถ้ามี)" className="mt-1" />
                </label>
              </div>
              <div className="space-y-2">
                {items.map((item, index) => (
                  <div key={`${index}-${item.productId}`} className="grid grid-cols-1 gap-2 rounded-lg border border-amber-500/10 p-3 sm:grid-cols-[minmax(0,1fr)_110px_auto] sm:items-center">
                    <select aria-label={`สินค้า ${index + 1}`} value={item.productId} onChange={(event) => updateItem(index, event.target.value, item.quantity)} className="h-10 min-w-0 rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-sm text-neutral-100">
                      {products.map((product) => <option key={product.id} value={product.id}>{product.sku} — {product.name} · ฿{product.price}</option>)}
                    </select>
                    <Input aria-label={`จำนวน ${index + 1}`} type="number" min="1" step="1" value={item.quantity} onChange={(event) => updateItem(index, item.productId, Number(event.target.value))} />
                    <button type="button" onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))} disabled={items.length <= 1} className="text-left text-xs text-rose-300 disabled:opacity-40 sm:text-center">ลบรายการ</button>
                  </div>
                ))}
                <button type="button" onClick={() => products[0] && setItems((current) => [...current, snapshotProduct(products[0], 1)])} className="text-sm text-amber-200 underline">+ เพิ่มรายการสินค้า</button>
              </div>
              <div className="rounded-lg bg-[#111115] p-3 text-right text-sm text-neutral-300">
                <p>รวมก่อนภาษี ฿{selectedSubtotal.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</p>
                <p>ภาษีมูลค่าเพิ่ม 7% ฿{selectedTax.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</p>
                <p className="mt-1 font-semibold text-amber-100">รวมประมาณการ ฿{(selectedSubtotal + selectedTax).toLocaleString("th-TH", { minimumFractionDigits: 2 })}</p>
              </div>
              {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
              <div className="flex flex-wrap justify-end gap-2 border-t border-amber-500/10 pt-4">
                <Button type="button" variant="outline" onClick={() => setIsOpen(false)}>ยกเลิก</Button>
                <Button type="submit" data-action="draft" variant="outline">บันทึกร่าง</Button>
                {!editingId && <Button type="submit" data-action="send" variant="gold"><Send className="size-4" /> ส่งให้ลูกค้า</Button>}
              </div>
            </form>
          </section>
        </div>
      )}
    </TabSectionLayout>
  )
}
