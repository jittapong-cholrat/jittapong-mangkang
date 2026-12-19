import { useState } from "react"
import { Plus, Printer, ReceiptText } from "lucide-react"

import { TabSectionLayout } from "@/components/layout/TabSectionLayout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  addAudit,
  getInvoiceBalance,
  issueReceiptNumber,
  type ReceiptRecord,
} from "@/data/documents"
import type { UserAccount } from "@/lib/auth"
import { useDocumentStore } from "@/hooks/useDocumentStore"

interface ReceiptPageProps {
  user: UserAccount
}

export function ReceiptPage({ user }: ReceiptPageProps) {
  const [store, persist] = useDocumentStore()
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [selectedInvoiceId, setSelectedInvoiceId] = useState("")
  const [amount, setAmount] = useState("")
  const [receivedAt, setReceivedAt] = useState(new Date().toISOString().slice(0, 10))
  const [receivedConfirmed, setReceivedConfirmed] = useState(false)
  const [error, setError] = useState("")
  const canIssue = user.role === "account"
  const availableInvoices = store.invoices.filter(
    (invoice) => !invoice.cancelledAt && getInvoiceBalance(store, invoice) > 0
  )
  const selectedInvoice = store.invoices.find((invoice) => invoice.id === selectedInvoiceId)

  const openCreate = () => {
    setSelectedInvoiceId(availableInvoices[0]?.id ?? "")
    setAmount("")
    setReceivedAt(new Date().toISOString().slice(0, 10))
    setReceivedConfirmed(false)
    setError("")
    setIsCreateOpen(true)
  }

  const issueReceipt = () => {
    if (!canIssue) return
    const invoice = availableInvoices.find((item) => item.id === selectedInvoiceId)
    const receiptAmount = Number(amount)
    if (!invoice || !Number.isFinite(receiptAmount) || receiptAmount <= 0 || !receivedAt) {
      setError("เลือกใบแจ้งหนี้ ระบุยอดรับชำระและวันที่รับเงินจริง")
      return
    }
    if (!receivedConfirmed) {
      setError("ยืนยันก่อนว่าได้รับเงินจริงแล้ว")
      return
    }
    if (receiptAmount > getInvoiceBalance(store, invoice)) {
      setError("ยอดใบเสร็จเกินยอดคงเหลือของใบแจ้งหนี้")
      return
    }
    const receipt: ReceiptRecord = {
      id: crypto.randomUUID(),
      number: issueReceiptNumber(store),
      invoiceId: invoice.id,
      issuedByName: user.displayName,
      amount: receiptAmount,
      receivedAt,
      status: "issued",
      createdAt: new Date().toISOString(),
      history: addAudit([], user, "ออกใบเสร็จรับเงิน", `รับเงินจริง ฿${receiptAmount.toFixed(2)}`),
    }
    persist({ ...store, receipts: [...store.receipts, receipt] })
    setIsCreateOpen(false)
  }

  const cancelReceipt = (receipt: ReceiptRecord) => {
    if (!canIssue || receipt.status !== "issued") return
    const reason = window.prompt("ระบุเหตุผลที่ยกเลิกใบเสร็จรับเงิน")?.trim()
    if (!reason) return
    const nextReceipt = {
      ...receipt,
      status: "cancelled" as const,
      cancelReason: reason,
      history: addAudit(receipt.history, user, "ยกเลิกใบเสร็จรับเงิน", reason),
    }
    persist({
      ...store,
      receipts: store.receipts.map((item) =>
        item.id === receipt.id ? nextReceipt : item
      ),
    })
  }

  const printReceipt = (receipt: ReceiptRecord) => {
    const popup = window.open("", "_blank")
    if (!popup) return window.alert("กรุณาอนุญาตป๊อปอัปเพื่อพิมพ์หรือบันทึก PDF")
    const invoice = store.invoices.find((item) => item.id === receipt.invoiceId)
    const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char)
    const issuerActor = receipt.history.find((entry) => entry.action === "ออกใบเสร็จรับเงิน")?.actor
    const issuedByName = receipt.issuedByName ?? issuerActor ?? "—"
    const money = (value: number) => value.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    const itemRows = invoice?.items.map((item, index) => `<tr><td>${index + 1}</td><td>${escape(item.sku)}</td><td>${escape(item.name)}</td><td class="num">${item.quantity}</td><td>${escape(item.unit)}</td><td class="num">฿${money(item.unitPrice)}</td><td class="num">฿${money(item.quantity * item.unitPrice)}</td></tr>`).join("") ?? ""
    popup.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><title>ใบเสร็จรับเงิน ${escape(receipt.number ?? "")}</title><style>@page{size:A4;margin:18mm}body{font-family:Tahoma,"Noto Sans Thai",sans-serif;color:#222;font-size:13px;line-height:1.55}h1{font-size:24px;margin:0}.head{display:flex;justify-content:space-between;border-bottom:2px solid #9a6a12;padding-bottom:14px}.meta{text-align:right}.block{margin:20px 0}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #aaa;padding:7px;text-align:left}th{background:#eee}.num{text-align:right}.invoice-total{text-align:right;margin-top:12px}.amount{margin:24px 0;padding:16px;border:1px solid #aaa;font-size:19px;font-weight:bold}.sign{display:flex;justify-content:space-around;margin-top:68px}.sign div{width:38%;border-top:1px solid #777;text-align:center;padding-top:8px}.cancel{color:#a00;font-weight:bold}.note{font-size:11px;color:#555}</style></head><body><div class="head"><div><h1>ใบเสร็จรับเงิน</h1><div>RECEIPT</div></div><div class="meta"><strong>${escape(receipt.number ?? "")}</strong><br>วันที่รับเงินจริง ${escape(receipt.receivedAt)}<br>สถานะ ${receipt.status === "issued" ? "ออกแล้ว" : "ยกเลิก"}</div></div>${receipt.status === "cancelled" ? `<p class="cancel">เอกสารนี้ถูกยกเลิก · เหตุผล: ${escape(receipt.cancelReason ?? "ไม่ได้ระบุ")}</p>` : ""}<div class="block"><strong>ได้รับเงินจาก:</strong> ${escape(invoice?.customer.name ?? "—")}<br>${invoice?.customer.taxId ? `<strong>เลขประจำตัวผู้เสียภาษี:</strong> ${escape(invoice.customer.taxId)}<br>` : ""}<strong>อ้างอิงใบแจ้งหนี้:</strong> ${escape(invoice?.number ?? "—")}<br><strong>วันที่ออกใบเสร็จ:</strong> ${new Date(receipt.createdAt).toLocaleDateString("th-TH")}<br><strong>ออกโดย (ฝ่ายบัญชี):</strong> ${escape(issuedByName)}</div>${invoice ? `<h2>รายการสินค้าตามใบแจ้งหนี้</h2><table><thead><tr><th>ลำดับ</th><th>รหัสสินค้า</th><th>รายการสินค้า</th><th>จำนวน</th><th>หน่วย</th><th>ราคาต่อหน่วย</th><th>รวม</th></tr></thead><tbody>${itemRows}</tbody></table><div class="invoice-total">ยอดรวมใบแจ้งหนี้: ฿${money(invoice.total)}</div><p class="note">รายการสินค้าแสดงตาม INV ที่อ้างอิง; ยอดรับเงินจริงด้านล่างเป็นยอดชำระของใบเสร็จฉบับนี้</p>` : ""}<div class="amount">จำนวนเงินที่ได้รับในใบเสร็จฉบับนี้: ฿${money(receipt.amount)}</div><div class="sign"><div>ผู้รับเงิน / ผู้มีอำนาจลงนาม<br>วันที่ ____ / ____ / ____</div><div>ผู้ชำระเงิน<br>วันที่ ____ / ____ / ____</div></div><script>window.onload=()=>window.print()</script></body></html>`)
    popup.document.close()
  }

  return (
    <TabSectionLayout parentLabel="เอกสาร" title="ใบเสร็จรับเงิน" description="ออกเมื่อบัญชียืนยันว่าได้รับเงินจริงแล้ว; ออกได้หลายใบต่อ INV ตามยอดคงเหลือ" icon={ReceiptText} user={user}>
      <div className="space-y-4 pb-20 sm:pb-0">
        {canIssue && <Button type="button" variant="gold" onClick={openCreate} disabled={!availableInvoices.length}><Plus className="size-4" />ชำระเงิน / ออกใบเสร็จ</Button>}
        {!canIssue && <p className="text-sm text-neutral-400">การบันทึกรับเงินจริงและออกใบเสร็จดำเนินการโดยบทบาทบัญชีเท่านั้น</p>}
        {canIssue && !availableInvoices.length && <p className="text-sm text-neutral-400">ไม่มี INV ที่มียอดคงเหลือให้รับชำระ</p>}
        <div className="overflow-x-auto rounded-2xl border border-amber-500/15 bg-[#0a0a0c]">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-[#0f0f13] text-xs text-amber-200/90"><tr><th className="px-4 py-3">เลขที่ RC</th><th className="px-4 py-3">อ้างอิง INV</th><th className="px-4 py-3">ลูกค้า</th><th className="px-4 py-3">วันที่รับเงิน</th><th className="px-4 py-3">ยอดรับชำระ</th><th className="px-4 py-3">สถานะ</th><th className="px-4 py-3">จัดการ</th></tr></thead>
            <tbody className="divide-y divide-amber-500/10">
              {store.receipts.length ? [...store.receipts].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((receipt) => {
                const invoice = store.invoices.find((item) => item.id === receipt.invoiceId)
                return <tr key={receipt.id}>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-amber-300">{receipt.number}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-neutral-300">{invoice?.number ?? "—"}</td>
                  <td className="px-4 py-3 text-neutral-200">{invoice?.customer.name ?? "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-neutral-300">{receipt.receivedAt}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-neutral-200">฿{receipt.amount.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</td>
                  <td className={`px-4 py-3 ${receipt.status === "issued" ? "text-emerald-300" : "text-neutral-500"}`}>{receipt.status === "issued" ? "ออกแล้ว" : "ยกเลิก"}</td>
                  <td className="px-4 py-3"><div className="flex flex-wrap gap-2"><button type="button" onClick={() => printReceipt(receipt)} className="inline-flex items-center gap-1 text-xs text-sky-300 underline"><Printer className="size-3.5" />PDF</button>{canIssue && receipt.status === "issued" && <button type="button" onClick={() => cancelReceipt(receipt)} className="text-xs text-rose-300 underline">ยกเลิก</button>}</div></td>
                </tr>
              }) : <tr><td colSpan={7} className="px-4 py-12 text-center text-neutral-500">ยังไม่มีใบเสร็จรับเงิน</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {isCreateOpen && canIssue && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-3" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setIsCreateOpen(false) }}>
        <section role="dialog" aria-modal="true" aria-labelledby="receipt-dialog-title" className="my-auto w-full max-w-lg rounded-2xl border border-amber-500/25 bg-[#0a0a0c] p-4 sm:p-6">
          <h2 id="receipt-dialog-title" className="text-lg font-semibold text-amber-100">บันทึกการชำระเงินและออกใบเสร็จ</h2>
          <p className="mb-4 mt-1 text-xs text-neutral-400">ระบุยอดและวันที่รับเงินจริง ระบบออกเลข RC หลังยืนยันเท่านั้น</p>
          <div className="space-y-4">
            <label className="block text-sm text-neutral-300">ใบแจ้งหนี้
              <select value={selectedInvoiceId} onChange={(event) => setSelectedInvoiceId(event.target.value)} className="mt-1 h-11 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-neutral-100">{availableInvoices.map((invoice) => <option key={invoice.id} value={invoice.id}>{invoice.number} — {invoice.customer.name} (คงเหลือ ฿{getInvoiceBalance(store, invoice).toLocaleString("th-TH", { minimumFractionDigits: 2 })})</option>)}</select>
            </label>
            {selectedInvoice && <p className="text-sm text-neutral-400">ยอดคงเหลือ INV: ฿{getInvoiceBalance(store, selectedInvoice).toLocaleString("th-TH", { minimumFractionDigits: 2 })}</p>}
            <label className="block text-sm text-neutral-300">ยอดรับเงินจริง<Input required type="number" min="0.01" step="0.01" max={selectedInvoice ? getInvoiceBalance(store, selectedInvoice) : undefined} value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" className="mt-1" /></label>
            <label className="block text-sm text-neutral-300">วันที่รับเงินจริง<Input required type="date" value={receivedAt} onChange={(event) => setReceivedAt(event.target.value)} className="mt-1" /></label>
            <label className="flex items-start gap-2 text-sm text-neutral-300"><input type="checkbox" checked={receivedConfirmed} onChange={(event) => setReceivedConfirmed(event.target.checked)} className="mt-1 accent-amber-400" /><span>ยืนยันว่าได้รับเงินจริงตามยอดและวันที่ระบุแล้ว</span></label>
            {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
            <div className="flex justify-end gap-2 border-t border-amber-500/10 pt-4"><Button variant="outline" onClick={() => setIsCreateOpen(false)}>ยกเลิก</Button><Button variant="gold" onClick={issueReceipt}>ยืนยันรับเงินจริงและออกใบเสร็จ</Button></div>
          </div>
        </section>
      </div>}
    </TabSectionLayout>
  )
}
