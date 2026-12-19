import { useMemo } from "react"
import { ChartNoAxesColumnIncreasing, Wallet } from "lucide-react"

import { TabSectionLayout } from "@/components/layout/TabSectionLayout"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getInvoiceBalance } from "@/data/documents"
import { useDocumentStore } from "@/hooks/useDocumentStore"
import type { UserAccount } from "@/lib/auth"

const money = (amount: number) => `฿${amount.toLocaleString("th-TH", { maximumFractionDigits: 0 })}`

export function BusinessDashboardPage({ user }: { user: UserAccount }) {
  const [store] = useDocumentStore()
  const yearSales = useMemo(() => {
    const year = new Date().getFullYear()
    const rows = [year - 2, year - 1, year].map((value) => ({ year: value, sales: 0 }))
    for (const delivery of store.deliveries) {
      const deliveredAt = delivery.deliveredAt ?? delivery.history.find((entry) => entry.action.includes("ยืนยันส่งมอบแล้ว"))?.at
      if (!deliveredAt) continue
      const row = rows.find((item) => item.year === new Date(deliveredAt).getFullYear())
      if (!row) continue
      for (const line of delivery.items) {
        const returnedByCredit = store.creditNotes.filter((note) => note.deliveryId === delivery.id && note.returnConfirmedAt)
          .reduce((total, note) => total + (note.returnedQuantities?.[line.productId] ?? 0), 0)
        const returnedByDelivery = delivery.status === "cancelled" ? delivery.returnedQuantities?.[line.productId] ?? 0 : 0
        row.sales += Math.max(0, line.quantity - returnedByCredit - returnedByDelivery) * line.unitPrice
      }
    }
    return rows
  }, [store.deliveries, store.creditNotes])
  const receivableMonths = useMemo(() => {
    const current = new Date()
    const rows = Array.from({ length: 12 }, (_, index) => {
      const date = new Date(current.getFullYear(), current.getMonth() - 11 + index, 1)
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
      return { key, label: date.toLocaleDateString("th-TH", { month: "short", year: "2-digit" }), total: 0, overdue: 0 }
    })
    for (const invoice of store.invoices) {
      if (invoice.cancelledAt || !invoice.dueAt) continue
      const balance = getInvoiceBalance(store, invoice)
      if (balance <= 0) continue
      const row = rows.find((item) => item.key === invoice.dueAt.slice(0, 7))
      if (!row) continue
      row.total += balance
      if (invoice.dueAt < new Date().toISOString().slice(0, 10)) row.overdue += balance
    }
    return rows
  }, [store.invoices, store.receipts, store.creditNotes])
  const totalReceivable = store.invoices.reduce((sum, invoice) => sum + getInvoiceBalance(store, invoice), 0)
  const overdueReceivable = store.invoices.reduce((sum, invoice) => sum + (!invoice.cancelledAt && invoice.dueAt < new Date().toISOString().slice(0, 10) ? getInvoiceBalance(store, invoice) : 0), 0)
  const maxSales = Math.max(1, ...yearSales.map((item) => item.sales))

  return <TabSectionLayout parentLabel="รายงาน" title="แดชบอร์ดธุรกิจ" description="เปรียบเทียบยอดขาย 3 ปีล่าสุดและติดตามลูกหนี้คงค้างตามเดือนครบกำหนด" icon={ChartNoAxesColumnIncreasing} user={user}>
    <div className="grid gap-3 sm:grid-cols-2"><Card className="border-amber-500/15 bg-[#0a0a0c] py-4"><CardHeader className="flex flex-row items-center justify-between px-4 py-0"><div><CardDescription>ลูกหนี้คงค้างทั้งหมด</CardDescription><CardTitle className="mt-2 text-2xl text-amber-100">{money(totalReceivable)}</CardTitle></div><Wallet className="size-6 text-amber-300" /></CardHeader></Card><Card className="border-rose-500/15 bg-[#0a0a0c] py-4"><CardHeader className="px-4 py-0"><CardDescription>ยอดเกินกำหนด</CardDescription><CardTitle className="mt-2 text-2xl text-rose-300">{money(overdueReceivable)}</CardTitle></CardHeader></Card></div>
    <Card className="border-amber-500/15 bg-[#0a0a0c] py-5"><CardHeader className="px-5 pt-0"><CardDescription>นับจากวันที่ยืนยันส่งมอบ หักจำนวนคืนที่ยืนยันแล้ว</CardDescription><CardTitle className="text-base text-amber-100">เปรียบเทียบยอดขายย้อนหลัง 3 ปี</CardTitle></CardHeader><CardContent className="grid gap-4 sm:grid-cols-3">{yearSales.map((item) => <div key={item.year} className="rounded-xl border border-amber-500/10 bg-[#111115] p-4"><div className="mb-3 flex items-center justify-between"><span className="text-sm text-neutral-300">ปี {item.year + 543}</span><span className="font-semibold text-amber-100">{money(item.sales)}</span></div><div className="h-3 overflow-hidden rounded-full bg-neutral-800"><div className="h-full rounded-full bg-amber-400" style={{ width: `${Math.max(item.sales ? 3 : 0, item.sales / maxSales * 100)}%` }} /></div></div>)}</CardContent></Card>
    <Card className="border-amber-500/15 bg-[#0a0a0c] py-5"><CardHeader className="px-5 pt-0"><CardDescription>จัดกลุ่มตามเดือนครบกำหนดของใบแจ้งหนี้ · ยอดคงเหลือหลังหักใบเสร็จและใบลดหนี้</CardDescription><CardTitle className="text-base text-amber-100">ติดตามยอดค้างชำระรายเดือน</CardTitle></CardHeader><CardContent className="overflow-x-auto px-5"><table className="w-full min-w-[600px] text-sm"><thead className="bg-[#111115] text-left text-xs text-amber-200"><tr><th className="px-3 py-3">เดือนครบกำหนด</th><th className="px-3 py-3 text-right">คงค้าง</th><th className="px-3 py-3 text-right">เกินกำหนด</th></tr></thead><tbody className="divide-y divide-amber-500/10">{receivableMonths.map((item) => <tr key={item.key}><td className="px-3 py-2 text-neutral-200">{item.label}</td><td className="px-3 py-2 text-right text-amber-100">{money(item.total)}</td><td className="px-3 py-2 text-right text-rose-300">{money(item.overdue)}</td></tr>)}</tbody></table></CardContent></Card>
  </TabSectionLayout>
}
