import { useState } from "react"
import { FileText, Plus, Printer } from "lucide-react"

import { TabSectionLayout } from "@/components/layout/TabSectionLayout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  addAudit,
  calculateReturnCreditAmount,
  getCreditNoteTotal,
  getInvoiceBalance,
  getInvoiceStatus,
  getReceiptTotal,
  issueInvoiceNumber,
  issueCreditNoteNumber,
  type CreditNoteRecord,
  type CreditNoteReason,
  type InvoiceRecord,
} from "@/data/documents"
import type { UserAccount } from "@/lib/auth"
import { useDocumentStore } from "@/hooks/useDocumentStore"

const VAT_RATE = 0.07

interface TaxInvoicePageProps {
  user: UserAccount
}

export function TaxInvoicePage({ user }: TaxInvoicePageProps) {
  const [store, persist] = useDocumentStore()
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [selectedDeliveryId, setSelectedDeliveryId] = useState("")
  const [dueAt, setDueAt] = useState("")
  const [error, setError] = useState("")
  const [creditInvoiceId, setCreditInvoiceId] = useState<string | null>(null)
  const [creditAmount, setCreditAmount] = useState("")
  const [creditReason, setCreditReason] = useState<CreditNoteReason>("return")
  const [creditDetails, setCreditDetails] = useState("")
  const [returnItems, setReturnItems] = useState<Record<string, number>>({})
  const [creditError, setCreditError] = useState("")
  const canIssue = user.role === "account"
  const creditInvoice = store.invoices.find((invoice) => invoice.id === creditInvoiceId)
  const returnCredit = creditInvoice
    ? calculateReturnCreditAmount(creditInvoice, returnItems)
    : { subtotal: 0, tax: 0, total: 0 }

  const availableDeliveries = store.deliveries.filter(
    (delivery) =>
      delivery.status === "delivered" &&
      !store.invoices.some(
        (invoice) => invoice.deliveryId === delivery.id && !invoice.cancelledAt
      )
  )

  const selectedDelivery = availableDeliveries.find(
    (delivery) => delivery.id === selectedDeliveryId
  )
  const subtotal = selectedDelivery?.items.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0
  ) ?? 0
  const taxAmount = Math.round(subtotal * VAT_RATE * 100) / 100

  const openCreate = () => {
    const firstDelivery = availableDeliveries[0]
    setSelectedDeliveryId(firstDelivery?.id ?? "")
    setDueAt("")
    setError("")
    setIsCreateOpen(true)
  }

  const issueInvoice = () => {
    if (!canIssue) return
    const delivery = availableDeliveries.find((item) => item.id === selectedDeliveryId)
    if (!delivery || !dueAt) {
      setError("เลือกรายการส่งมอบแล้วและกำหนดวันครบกำหนด")
      return
    }
    const invoiceSubtotal = delivery.items.reduce(
      (sum, item) => sum + item.quantity * item.unitPrice,
      0
    )
    const roundedTax = Math.round(invoiceSubtotal * VAT_RATE * 100) / 100
    const invoice: InvoiceRecord = {
      id: crypto.randomUUID(),
      number: issueInvoiceNumber(store),
      deliveryId: delivery.id,
      customer: { ...delivery.customer },
      items: delivery.items.map((item) => ({ ...item })),
      subtotal: invoiceSubtotal,
      taxRate: VAT_RATE,
      taxAmount: roundedTax,
      total: invoiceSubtotal + roundedTax,
      dueAt,
      status: "waiting",
      createdAt: new Date().toISOString(),
      history: addAudit([], user, "ออกใบแจ้งหนี้/ใบกำกับภาษี", `อ้างอิง ${delivery.number}`),
    }
    persist({ ...store, invoices: [...store.invoices, invoice] })
    setIsCreateOpen(false)
  }

  const openCreditNote = (invoice: InvoiceRecord) => {
    setCreditInvoiceId(invoice.id)
    setCreditAmount("")
    setCreditReason("return")
    setCreditDetails("")
    setReturnItems(Object.fromEntries(invoice.items.map((item) => [item.productId, 0])))
    setCreditError("")
  }

  const issueCreditNote = () => {
    if (!canIssue || !creditInvoiceId) return
    const invoice = store.invoices.find((item) => item.id === creditInvoiceId)
    if (!invoice || invoice.cancelledAt) return
    if (creditReason === "return" && !Object.values(returnItems).some((quantity) => quantity > 0)) {
      setCreditError("ระบุจำนวนสินค้าที่ขอคืนอย่างน้อยหนึ่งรายการ")
      return
    }
    const amount = creditReason === "return" ? returnCredit.total : Number(creditAmount)
    const maximum = Math.max(0, invoice.total - getCreditNoteTotal(store, invoice.id))
    if (!Number.isFinite(amount) || amount <= 0 || amount > maximum) {
      setCreditError(`ยอดใบลดหนี้ต้องมากกว่า 0 และไม่เกิน ฿${maximum.toLocaleString("th-TH", { minimumFractionDigits: 2 })}`)
      return
    }
    if (creditReason === "other" && !creditDetails.trim()) {
      setCreditError("กรุณาระบุรายละเอียดสำหรับเหตุผลอื่น ๆ")
      return
    }
    const requestedReturns = invoice.items
      .filter((item) => creditReason === "return" && (returnItems[item.productId] ?? 0) > 0)
      .map((item) => ({
        productId: item.productId,
        name: item.name,
        unit: item.unit,
        quantity: returnItems[item.productId] ?? 0,
      }))
    if (creditReason === "return" && !requestedReturns.length) {
      setCreditError("ระบุจำนวนสินค้าที่ขอคืนอย่างน้อยหนึ่งรายการ")
      return
    }
    if (requestedReturns.some((item) => !Number.isInteger(item.quantity) || item.quantity > Math.max(0,
      (invoice.items.find((line) => line.productId === item.productId)?.quantity ?? 0) -
      store.creditNotes.filter((note) => note.invoiceId === invoice.id && note.status === "issued" && note.reason === "return")
        .reduce((sum, note) => sum + (note.returnConfirmedAt
          ? note.returnedQuantities?.[item.productId] ?? 0
          : note.returnItems.find((returned) => returned.productId === item.productId)?.quantity ?? 0), 0)
    ))) {
      setCreditError("จำนวนคืนต้องเป็นจำนวนเต็มและไม่เกินยอดที่ยังไม่เคลมในใบแจ้งหนี้")
      return
    }
    const note: CreditNoteRecord = {
      id: crypto.randomUUID(),
      number: issueCreditNoteNumber(store),
      invoiceId: invoice.id,
      deliveryId: invoice.deliveryId,
      amount,
      reason: creditReason,
      details: creditDetails.trim(),
      returnItems: requestedReturns,
      status: "issued",
      createdAt: new Date().toISOString(),
      history: addAudit([], user, "ออกใบลดหนี้", `${creditReason}; ฿${amount.toFixed(2)}`),
    }
    persist({ ...store, creditNotes: [...store.creditNotes, note] })
    setCreditInvoiceId(null)
  }

  const cancelCreditNote = (note: CreditNoteRecord) => {
    if (!canIssue || note.status !== "issued") return
    const reason = window.prompt("ระบุเหตุผลที่ยกเลิกใบลดหนี้")?.trim()
    if (!reason) return
    const nextNote = {
      ...note,
      status: "cancelled" as const,
      cancelReason: reason,
      history: addAudit(note.history, user, "ยกเลิกใบลดหนี้", reason),
    }
    persist({
      ...store,
      creditNotes: store.creditNotes.map((item) =>
        item.id === note.id ? nextNote : item
      ),
    })
  }

  const cancelInvoice = (invoice: InvoiceRecord) => {
    if (!canIssue || invoice.cancelledAt) return
    if (
      store.receipts.some((receipt) => receipt.invoiceId === invoice.id && receipt.status === "issued") ||
      store.creditNotes.some((note) => note.invoiceId === invoice.id && note.status === "issued")
    ) {
      window.alert("ต้องยกเลิกใบเสร็จและใบลดหนี้ที่ยังใช้งานอยู่ก่อน")
      return
    }
    const reason = window.prompt("ระบุเหตุผลที่ยกเลิกใบแจ้งหนี้")?.trim()
    if (!reason) return
    const nextInvoice = {
      ...invoice,
      cancelledAt: new Date().toISOString(),
      cancelReason: reason,
      history: addAudit(invoice.history, user, "ยกเลิกใบแจ้งหนี้/ใบกำกับภาษี", reason),
    }
    persist({
      ...store,
      invoices: store.invoices.map((item) =>
        item.id === invoice.id ? nextInvoice : item
      ),
    })
  }

  const printInvoice = (invoice: InvoiceRecord) => {
    const popup = window.open("", "_blank")
    if (!popup) return window.alert("กรุณาอนุญาตป๊อปอัปเพื่อพิมพ์หรือบันทึก PDF")
    const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char)
    const money = (value: number) => value.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    const delivery = store.deliveries.find((item) => item.id === invoice.deliveryId)
    const rows = invoice.items.map((item, index) => `<tr><td>${index + 1}</td><td>${escape(item.sku)}</td><td>${escape(item.name)}</td><td class="num">${item.quantity}</td><td>${escape(item.unit)}</td><td class="num">${money(item.unitPrice)}</td><td class="num">${money(item.quantity * item.unitPrice)}</td></tr>`).join("")
    popup.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><title>ใบแจ้งหนี้ ${escape(invoice.number ?? "ร่าง")}</title><style>@page{size:A4;margin:18mm}body{font-family:Tahoma,"Noto Sans Thai",sans-serif;color:#222;font-size:13px;line-height:1.5}h1{font-size:22px;margin:0}.head{display:flex;justify-content:space-between;border-bottom:2px solid #9a6a12;padding-bottom:12px}.meta{text-align:right}.block{margin:18px 0}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #aaa;padding:8px;text-align:left}th{background:#eee}.num{text-align:right}.totals{width:290px;margin:15px 0 0 auto}.totals div{display:flex;justify-content:space-between;padding:3px 0}.grand{border-top:1px solid #555;font-weight:bold;font-size:16px;padding-top:8px!important}.sign{margin-top:62px;display:flex;justify-content:space-around}.sign div{width:38%;border-top:1px solid #777;text-align:center;padding-top:8px}@media print{body{print-color-adjust:exact}}</style></head><body><div class="head"><div><h1>ใบแจ้งหนี้ / ใบกำกับภาษี</h1><div>INVOICE / TAX INVOICE</div></div><div class="meta"><strong>${escape(invoice.number ?? "ร่าง")}</strong><br>วันที่ ${new Date(invoice.createdAt).toLocaleDateString("th-TH")}<br>ครบกำหนด ${escape(invoice.dueAt)}<br>กำหนดจัดส่ง ${escape(delivery?.deliveryAt ?? "—")}<br>อ้างอิง DN ${escape(delivery?.number ?? "—")}</div></div><div class="block"><strong>ลูกค้า:</strong> ${escape(invoice.customer.name)}<br>${invoice.customer.taxId ? `<strong>เลขประจำตัวผู้เสียภาษี:</strong> ${escape(invoice.customer.taxId)}<br>` : ""}<strong>ที่อยู่:</strong> ${escape(invoice.customer.billingAddress || "—")}</div><table><thead><tr><th>ลำดับ</th><th>รหัส</th><th>รายการ</th><th>จำนวน</th><th>หน่วย</th><th>ราคาต่อหน่วย</th><th>รวม</th></tr></thead><tbody>${rows}</tbody></table><div class="totals"><div><span>รวมก่อนภาษี</span><span>${money(invoice.subtotal)} บาท</span></div><div><span>ภาษีมูลค่าเพิ่ม ${invoice.taxRate * 100}%</span><span>${money(invoice.taxAmount)} บาท</span></div><div class="grand"><span>ยอดรวมสุทธิ</span><span>${money(invoice.total)} บาท</span></div></div><div class="sign"><div>ผู้รับเงิน / ผู้มีอำนาจลงนาม<br>วันที่ ____ / ____ / ____</div><div>ผู้รับสินค้า / ลูกค้า<br>วันที่ ____ / ____ / ____</div></div><script>window.onload=()=>window.print()</script></body></html>`)
    popup.document.close()
  }

  const printCreditNote = (note: CreditNoteRecord) => {
    const popup = window.open("", "_blank")
    if (!popup) return window.alert("กรุณาอนุญาตป๊อปอัปเพื่อพิมพ์หรือบันทึก PDF")
    const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char)
    const invoice = store.invoices.find((item) => item.id === note.invoiceId)
    const reason = { return: "คืนสินค้า", discount: "ส่วนลด", wrong_price: "ราคาผิด", other: "อื่น ๆ" }[note.reason]
    const returnRows = note.returnItems.map((item) => `<tr><td>${escape(item.name)}</td><td>${item.quantity} ${escape(item.unit)}</td></tr>`).join("")
    popup.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><title>ใบลดหนี้ ${escape(note.number)}</title><style>@page{size:A4;margin:18mm}body{font-family:Tahoma,"Noto Sans Thai",sans-serif;color:#222;font-size:13px;line-height:1.55}h1{font-size:22px}.head{display:flex;justify-content:space-between;border-bottom:2px solid #9a6a12;padding-bottom:12px}.meta{text-align:right}.block{margin:20px 0}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #aaa;padding:8px;text-align:left}th{background:#eee}.amount{font-size:18px;font-weight:bold;margin-top:18px}.sign{margin-top:64px;display:flex;justify-content:space-around}.sign div{width:38%;border-top:1px solid #777;text-align:center;padding-top:8px}</style></head><body><div class="head"><div><h1>ใบลดหนี้</h1><div>CREDIT NOTE</div></div><div class="meta"><strong>${escape(note.number)}</strong><br>วันที่ ${new Date(note.createdAt).toLocaleDateString("th-TH")}<br>อ้างอิง INV ${escape(invoice?.number ?? "—")}</div></div><div class="block"><strong>ลูกค้า:</strong> ${escape(invoice?.customer.name ?? "—")}<br><strong>เหตุผล:</strong> ${reason}<br><strong>รายละเอียด:</strong> ${escape(note.details || "—")}</div>${returnRows ? `<table><thead><tr><th>สินค้ารับคืน</th><th>จำนวน</th></tr></thead><tbody>${returnRows}</tbody></table><p>สถานะรับคืน: ${note.returnConfirmedAt ? "คลังยืนยันรับคืนแล้ว" : "รอคลังยืนยันรับคืน"}</p>` : ""}<p class="amount">ยอดใบลดหนี้: ฿${note.amount.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</p><div class="sign"><div>ผู้จัดทำ / ผู้มีอำนาจ<br>วันที่ ____ / ____ / ____</div><div>ลูกค้า<br>วันที่ ____ / ____ / ____</div></div><script>window.onload=()=>window.print()</script></body></html>`)
    popup.document.close()
  }

  const statusStyle = (status: string) => {
    if (status === "ชำระแล้ว") return "text-emerald-300"
    if (status === "เกินกำหนด") return "text-rose-300"
    if (status === "ชำระบางส่วน") return "text-amber-200"
    return "text-neutral-300"
  }

  return (
    <TabSectionLayout parentLabel="เอกสาร" title="ใบแจ้งหนี้ / ใบกำกับภาษี" description="บัญชีออกจาก DN ที่ส่งมอบแล้วเท่านั้น; สถานะชำระคำนวณจากใบเสร็จและวันครบกำหนด" icon={FileText} user={user}>
      <div className="space-y-4 pb-20 sm:pb-0">
        {canIssue && <Button type="button" variant="gold" onClick={openCreate} disabled={!availableDeliveries.length}><Plus className="size-4" />ออกใบแจ้งหนี้</Button>}
        {canIssue && !availableDeliveries.length && <p className="text-sm text-neutral-400">ไม่มี DN ที่ส่งมอบแล้วและยังไม่มีใบแจ้งหนี้</p>}
        <div className="overflow-x-auto rounded-2xl border border-amber-500/15 bg-[#0a0a0c]">
          <table className="w-full min-w-[1020px] text-left text-sm">
            <thead className="bg-[#0f0f13] text-xs text-amber-200/90"><tr><th className="px-4 py-3">เลขที่ INV</th><th className="px-4 py-3">อ้างอิง DN</th><th className="px-4 py-3">ลูกค้า</th><th className="px-4 py-3">กำหนดจัดส่ง</th><th className="px-4 py-3">ยอดรวมภาษี</th><th className="px-4 py-3">ยอด CN</th><th className="px-4 py-3">คงเหลือ</th><th className="px-4 py-3">คืนเงิน/เครดิต</th><th className="px-4 py-3">ครบกำหนด</th><th className="px-4 py-3">สถานะ</th><th className="px-4 py-3">จัดการ</th></tr></thead>
            <tbody className="divide-y divide-amber-500/10">
              {store.invoices.length ? [...store.invoices].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((invoice) => {
                const delivery = store.deliveries.find((item) => item.id === invoice.deliveryId)
                const status = getInvoiceStatus(store, invoice)
                return <tr key={invoice.id} className="align-top">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-amber-300">{invoice.number}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-neutral-300">{delivery?.number ?? "—"}</td>
                  <td className="px-4 py-3 text-neutral-200">{invoice.customer.name}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-neutral-300">{delivery?.deliveryAt ?? "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-neutral-200">฿{invoice.total.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-neutral-200">฿{getCreditNoteTotal(store, invoice.id).toLocaleString("th-TH", { minimumFractionDigits: 2 })}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-neutral-200">฿{getInvoiceBalance(store, invoice).toLocaleString("th-TH", { minimumFractionDigits: 2 })}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-neutral-200">฿{Math.max(0, getReceiptTotal(store, invoice.id) + getCreditNoteTotal(store, invoice.id) - invoice.total).toLocaleString("th-TH", { minimumFractionDigits: 2 })}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-neutral-300">{invoice.dueAt}</td>
                  <td className={`whitespace-nowrap px-4 py-3 ${statusStyle(status)}`}>{status}</td>
                  <td className="px-4 py-3"><div className="flex flex-wrap gap-2"><button type="button" onClick={() => printInvoice(invoice)} className="inline-flex items-center gap-1 text-xs text-sky-300 underline"><Printer className="size-3.5" />PDF INV</button>{canIssue && !invoice.cancelledAt && <button type="button" onClick={() => openCreditNote(invoice)} className="text-xs text-amber-200 underline">ออก CN</button>}{canIssue && !invoice.cancelledAt ? <button type="button" onClick={() => cancelInvoice(invoice)} className="text-xs text-rose-300 underline">ยกเลิก INV</button> : <span className="text-xs text-neutral-500">ดูอย่างเดียว</span>}</div></td>
                </tr>
              }) : <tr><td colSpan={11} className="px-4 py-12 text-center text-neutral-500">ยังไม่มีใบแจ้งหนี้</td></tr>}
            </tbody>
          </table>
        </div>
        {store.creditNotes.length > 0 && <div className="overflow-x-auto rounded-2xl border border-amber-500/15 bg-[#0a0a0c]"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-[#0f0f13] text-xs text-amber-200/90"><tr><th className="px-4 py-3">เลขที่ CN</th><th className="px-4 py-3">อ้างอิง INV</th><th className="px-4 py-3">เหตุผล</th><th className="px-4 py-3">ยอด</th><th className="px-4 py-3">รับคืนสินค้า</th><th className="px-4 py-3">จัดการ</th></tr></thead><tbody className="divide-y divide-amber-500/10">{store.creditNotes.map((note) => { const invoice = store.invoices.find((item) => item.id === note.invoiceId); const reason = { return: "คืนสินค้า", discount: "ส่วนลด", wrong_price: "ราคาผิด", other: "อื่น ๆ" }[note.reason]; return <tr key={note.id}><td className="whitespace-nowrap px-4 py-3 font-mono text-amber-300">{note.number}</td><td className="px-4 py-3 text-neutral-300">{invoice?.number}</td><td className="px-4 py-3 text-neutral-300">{reason}{note.details && <span className="block text-xs text-neutral-500">{note.details}</span>}</td><td className="px-4 py-3 text-neutral-200">฿{note.amount.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</td><td className="px-4 py-3 text-neutral-300">{note.reason !== "return" ? "—" : note.returnConfirmedAt ? "คลังยืนยันแล้ว" : "รอคลังยืนยัน"}</td><td className="px-4 py-3"><div className="flex flex-wrap gap-2"><button type="button" onClick={() => printCreditNote(note)} className="inline-flex items-center gap-1 text-xs text-sky-300 underline"><Printer className="size-3.5" />PDF CN</button>{canIssue && note.status === "issued" && <button type="button" onClick={() => cancelCreditNote(note)} className="text-xs text-rose-300 underline">ยกเลิก CN</button>}</div></td></tr>})}</tbody></table></div>}
      </div>

      {isCreateOpen && canIssue && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-3" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsCreateOpen(false) }}>
        <section role="dialog" aria-modal="true" aria-labelledby="invoice-dialog-title" className="my-auto w-full max-w-2xl rounded-2xl border border-amber-500/25 bg-[#0a0a0c] p-4 sm:p-6">
          <h2 id="invoice-dialog-title" className="text-lg font-semibold text-amber-100">ออกใบแจ้งหนี้ / ใบกำกับภาษี</h2>
          <p className="mb-4 mt-1 text-xs text-neutral-400">ข้อมูลลูกค้าและสินค้าอ้างอิงจาก DN ที่คลังยืนยันส่งมอบแล้ว</p>
          <div className="space-y-4">
            <label className="block text-sm text-neutral-300">ใบส่งของ
              <select value={selectedDeliveryId} onChange={(event) => setSelectedDeliveryId(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-neutral-100">{availableDeliveries.map((delivery) => <option key={delivery.id} value={delivery.id}>{delivery.number} — {delivery.customer.name}</option>)}</select>
            </label>
            <div className="rounded-lg border border-amber-500/10 bg-[#111115] p-3 text-sm text-neutral-300">
              {selectedDelivery?.items.map((item) => <p key={item.productId}>{item.name} × {item.quantity} {item.unit} — ฿{(item.quantity * item.unitPrice).toLocaleString("th-TH", { minimumFractionDigits: 2 })}</p>)}
              <div className="mt-3 border-t border-amber-500/10 pt-3 text-right"><p>รวมก่อนภาษี ฿{subtotal.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</p><p>VAT 7% ฿{taxAmount.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</p><p className="font-semibold text-amber-100">ยอดรวม ฿{(subtotal + taxAmount).toLocaleString("th-TH", { minimumFractionDigits: 2 })}</p></div>
            </div>
            <label className="block text-sm text-neutral-300">วันครบกำหนดชำระ<Input required type="date" value={dueAt} onChange={(event) => setDueAt(event.target.value)} className="mt-1" /></label>
            {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
            <div className="flex justify-end gap-2 border-t border-amber-500/10 pt-4"><Button variant="outline" onClick={() => setIsCreateOpen(false)}>ยกเลิก</Button><Button variant="gold" onClick={issueInvoice}>ออกเอกสาร</Button></div>
          </div>
        </section>
      </div>}

      {creditInvoiceId && canIssue && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-3" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreditInvoiceId(null) }}><section role="dialog" aria-modal="true" aria-labelledby="credit-note-title" className="my-auto w-full max-w-xl rounded-2xl border border-amber-500/25 bg-[#0a0a0c] p-4 sm:p-6"><h2 id="credit-note-title" className="text-lg font-semibold text-amber-100">ออกใบลดหนี้ (CN)</h2><p className="mb-4 mt-1 text-xs text-neutral-400">ยอดใบลดหนี้รวมของ INV ต้องไม่เกินยอด INV</p><div className="space-y-4"><label className="block text-sm text-neutral-300">เหตุผล<select value={creditReason} onChange={(event) => { setCreditReason(event.target.value as CreditNoteReason); setCreditError("") }} className="mt-1 h-11 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-neutral-100"><option value="return">คืนสินค้า</option><option value="discount">ส่วนลด</option><option value="wrong_price">ราคาผิด</option><option value="other">อื่น ๆ</option></select></label>{creditReason === "return" && <div className="space-y-2 rounded-lg border border-amber-500/10 p-3"><p className="text-xs text-neutral-400">เลือกจำนวนคืน ระบบคำนวณยอดจากราคาตาม INV พร้อม VAT; คลังจะปรับยอดอีกครั้งตามจำนวนที่รับคืนจริง</p>{creditInvoice?.items.map((item) => <label key={item.productId} className="grid grid-cols-1 gap-2 text-sm text-neutral-200 sm:grid-cols-[1fr_100px] sm:items-center">{item.name} (ไม่เกิน {item.quantity})<Input type="number" min="0" max={item.quantity} step="1" value={returnItems[item.productId] ?? 0} onChange={(event) => { setReturnItems((current) => ({ ...current, [item.productId]: Number(event.target.value) })); setCreditError("") }} /></label>)}</div>}{creditReason === "return" && <div className="rounded-lg bg-[#111115] p-3 text-sm text-neutral-300"><p>มูลค่าสินค้า: ฿{returnCredit.subtotal.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</p><p>VAT {((creditInvoice?.taxRate ?? 0) * 100).toLocaleString("th-TH")}%: ฿{returnCredit.tax.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</p></div>}<label className="block text-sm text-neutral-300">ยอดใบลดหนี้<Input required type="number" min="0.01" step="0.01" readOnly={creditReason === "return"} value={creditReason === "return" ? returnCredit.total.toFixed(2) : creditAmount} onChange={(event) => setCreditAmount(event.target.value)} className={`mt-1 ${creditReason === "return" ? "cursor-not-allowed opacity-80" : ""}`} /></label><label className="block text-sm text-neutral-300">รายละเอียด{creditReason === "other" ? " *" : " (ถ้ามี)"}<textarea rows={2} value={creditDetails} onChange={(event) => setCreditDetails(event.target.value)} className="mt-1 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3 py-2 text-neutral-100" /></label>{creditError && <p role="alert" className="text-sm text-rose-300">{creditError}</p>}<div className="flex justify-end gap-2 border-t border-amber-500/10 pt-4"><Button variant="outline" onClick={() => setCreditInvoiceId(null)}>ยกเลิก</Button><Button variant="gold" onClick={issueCreditNote}>ออก CN</Button></div></div></section></div>}
    </TabSectionLayout>
  )
}
