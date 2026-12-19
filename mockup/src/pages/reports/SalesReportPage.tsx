import { useMemo, useState } from "react"
import { BarChart3, Download } from "lucide-react"

import { TabSectionLayout } from "@/components/layout/TabSectionLayout"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useDocumentStore } from "@/hooks/useDocumentStore"
import { downloadExcelCsv } from "@/lib/excelExport"
import type { UserAccount } from "@/lib/auth"

interface SalesReportPageProps {
  user: UserAccount
}

const currentMonth = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

const VAT_RATE = 0.07

export function SalesReportPage({ user }: SalesReportPageProps) {
  const [store] = useDocumentStore()
  const [month, setMonth] = useState(currentMonth)
  const monthlySales = useMemo(() => {
    const totals = new Map<string, { sku: string; name: string; unit: string; quantity: number; subtotal: number }>()
    for (const delivery of store.deliveries) {
      const deliveredAt = delivery.deliveredAt ?? delivery.history.find((entry) => entry.action.includes("ยืนยันส่งมอบแล้ว"))?.at
      if (!deliveredAt || deliveredAt.slice(0, 7) !== month) continue
      for (const line of delivery.items) {
        const creditReturns = store.creditNotes
          .filter((note) => note.deliveryId === delivery.id && note.returnConfirmedAt)
          .reduce((sum, note) => sum + (note.returnedQuantities?.[line.productId] ?? 0), 0)
        const deliveryReturns = delivery.status === "cancelled"
          ? delivery.returnedQuantities?.[line.productId] ?? 0
          : 0
        const netQuantity = Math.max(0, line.quantity - creditReturns - deliveryReturns)
        if (netQuantity === 0) continue
        const current = totals.get(line.productId) ?? { sku: line.sku, name: line.name, unit: line.unit, quantity: 0, subtotal: 0 }
        current.quantity += netQuantity
        current.subtotal += netQuantity * line.unitPrice
        totals.set(line.productId, current)
      }
    }
    return Array.from(totals.values()).map((item) => ({
      ...item,
      tax: Math.round(item.subtotal * VAT_RATE * 100) / 100,
      total: item.subtotal + Math.round(item.subtotal * VAT_RATE * 100) / 100,
    })).sort((a, b) => a.sku.localeCompare(b.sku))
  }, [month, store.deliveries])
  const grandSubtotal = monthlySales.reduce((sum, item) => sum + item.subtotal, 0)
  const grandTax = monthlySales.reduce((sum, item) => sum + item.tax, 0)
  const grandTotal = monthlySales.reduce((sum, item) => sum + item.total, 0)

  const exportExcel = () => downloadExcelCsv(`sales-by-product-${month}`, [
    ["รายงานยอดขายตามสินค้า", "รอบเดือน", month],
    ["รหัสสินค้า", "สินค้า", "จำนวนขาย", "หน่วย", "ยอดก่อน VAT (บาท)", "VAT 7% (บาท)", "ยอดรวมหลัง VAT (บาท)"],
    ...monthlySales.map((item) => [item.sku, item.name, item.quantity, item.unit, item.subtotal, item.tax, item.total]),
    ["รวม", "", monthlySales.reduce((sum, item) => sum + item.quantity, 0), "", grandSubtotal, grandTax, grandTotal],
  ])

  return (
    <TabSectionLayout
      parentLabel="รายงาน"
      title="รายงานยอดขาย"
      description="สรุปสินค้าที่ส่งมอบให้ลูกค้าในเดือนที่เลือก พร้อมจำนวนและยอดขายก่อน/หลัง VAT"
      icon={BarChart3}
      user={user}
    >
      <Card className="gold-border-gradient gap-4 border-0 bg-[#0a0a0c] py-5">
        <CardHeader className="flex flex-col justify-between gap-3 px-5 pt-0 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <CardDescription className="text-xs text-neutral-400">นับรายการที่คลังยืนยันส่งมอบแล้ว · สรุปหนึ่งแถวต่อสินค้า</CardDescription>
            <CardTitle className="text-base text-amber-100">ยอดรวมหลัง VAT ฿{grandTotal.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</CardTitle>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm text-neutral-300">รอบเดือน<input type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="mt-1 block h-10 rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-neutral-100" /></label>
            <Button variant="outline" onClick={exportExcel}><Download className="size-4" />ส่งออก Excel</Button>
          </div>
        </CardHeader>
        <CardContent className="px-5">
          <div className="mb-3 grid gap-2 sm:grid-cols-3">
            <div className="rounded-lg bg-[#111115] p-3"><p className="text-xs text-neutral-400">ก่อน VAT</p><p className="mt-1 font-semibold text-neutral-100">฿{grandSubtotal.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</p></div>
            <div className="rounded-lg bg-[#111115] p-3"><p className="text-xs text-neutral-400">VAT 7%</p><p className="mt-1 font-semibold text-neutral-100">฿{grandTax.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</p></div>
            <div className="rounded-lg bg-[#111115] p-3"><p className="text-xs text-neutral-400">รวมหลัง VAT</p><p className="mt-1 font-semibold text-amber-100">฿{grandTotal.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</p></div>
          </div>
          <div className="overflow-x-auto rounded-xl border border-amber-500/15">
            <table className="w-full min-w-[780px] text-sm">
              <thead className="bg-[#111115] text-left text-xs text-amber-200"><tr><th className="px-3 py-3">รหัสสินค้า</th><th className="px-3 py-3">สินค้า</th><th className="px-3 py-3 text-right">จำนวนขาย</th><th className="px-3 py-3">หน่วย</th><th className="px-3 py-3 text-right">ก่อน VAT</th><th className="px-3 py-3 text-right">VAT 7%</th><th className="px-3 py-3 text-right">รวมหลัง VAT</th></tr></thead>
              <tbody className="divide-y divide-amber-500/10">
                {monthlySales.length ? monthlySales.map((item) => <tr key={item.sku} className="text-neutral-200"><td className="whitespace-nowrap px-3 py-3 font-mono text-amber-300">{item.sku}</td><td className="px-3 py-3">{item.name}</td><td className="px-3 py-3 text-right tabular-nums">{item.quantity}</td><td className="px-3 py-3">{item.unit}</td><td className="px-3 py-3 text-right tabular-nums">฿{item.subtotal.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</td><td className="px-3 py-3 text-right tabular-nums">฿{item.tax.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</td><td className="px-3 py-3 text-right font-semibold tabular-nums">฿{item.total.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</td></tr>) : <tr><td colSpan={7} className="px-3 py-10 text-center text-neutral-500">เดือนนี้ยังไม่มีรายการส่งมอบสินค้า</td></tr>}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </TabSectionLayout>
  )
}
