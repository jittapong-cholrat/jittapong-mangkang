import { useMemo, useState } from "react"
import { Download, PackageX } from "lucide-react"

import { TabSectionLayout } from "@/components/layout/TabSectionLayout"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getStockMovements } from "@/data/stockMovements"
import type { UserAccount } from "@/lib/auth"
import { downloadExcelCsv } from "@/lib/excelExport"

interface DamagedGoodsPageProps {
  user: UserAccount
}

const currentMonth = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

export function DamagedGoodsPage({ user }: DamagedGoodsPageProps) {
  const [month, setMonth] = useState(currentMonth)
  const damagedMovements = getStockMovements().filter(
    (movement) => movement.type === "damaged" && movement.at.slice(0, 7) === month
  )
  const summaries = useMemo(() => {
    const byProduct = new Map<string, { sku: string; productName: string; unit: string; quantity: number; incidents: number }>()
    for (const movement of damagedMovements) {
      const current = byProduct.get(movement.productId) ?? {
        sku: movement.sku,
        productName: movement.productName,
        unit: movement.unit,
        quantity: 0,
        incidents: 0,
      }
      current.quantity += movement.quantity
      current.incidents += 1
      byProduct.set(movement.productId, current)
    }
    return Array.from(byProduct.values()).sort((a, b) => a.sku.localeCompare(b.sku))
  }, [damagedMovements])
  const totalDamaged = summaries.reduce((total, item) => total + item.quantity, 0)
  const exportExcel = () => downloadExcelCsv(`damaged-goods-${month}`, [
    ["รอบเดือน", month],
    ["รหัสสินค้า", "สินค้า", "จำนวนชำรุด", "จำนวนครั้งที่บันทึก", "หน่วย"],
    ...summaries.map((item) => [item.sku, item.productName, item.quantity, item.incidents, item.unit]),
    ["รวม", "", totalDamaged, "", "แพ็ค"],
  ])

  const exportPdf = () => {
    const popup = window.open("", "_blank")
    if (!popup) {
      window.alert("เบราว์เซอร์บล็อกหน้าต่างพิมพ์ กรุณาอนุญาตป๊อปอัปแล้วลองอีกครั้ง")
      return
    }
    const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[char] ?? char)
    const rows = summaries.map((item) => `<tr><td>${escape(item.sku)}</td><td>${escape(item.productName)}</td><td>${item.quantity} ${escape(item.unit)}</td><td>${item.incidents}</td></tr>`).join("")
    popup.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><title>รายงานของชำรุด ${escape(month)}</title><style>@page{size:A4;margin:18mm}body{font-family:Tahoma,"Noto Sans Thai",sans-serif;color:#222;font-size:13px}h1{font-size:22px}table{width:100%;border-collapse:collapse;margin-top:20px}th,td{border:1px solid #aaa;padding:8px;text-align:left}th{background:#eee}.total{margin-top:16px;font-weight:bold}@media print{body{print-color-adjust:exact}}</style></head><body><h1>รายงานตรวจสอบสินค้าชำรุด</h1><p>รอบเดือน ${escape(month)} · รวม ${totalDamaged} แพ็ค</p><table><thead><tr><th>รหัสสินค้า</th><th>สินค้า</th><th>จำนวนชำรุด</th><th>จำนวนครั้งที่บันทึก</th></tr></thead><tbody>${rows || '<tr><td colspan="4">ไม่มีรายการของชำรุดในรอบเดือนนี้</td></tr>'}</tbody></table><script>window.onload=()=>window.print()</script></body></html>`)
    popup.document.close()
  }

  return (
    <TabSectionLayout
      parentLabel="สินค้า"
      title="ตรวจสอบของชำรุด"
      description="ตรวจสอบจำนวนสินค้าชำรุดที่บันทึกในแต่ละเดือน"
      icon={PackageX}
      user={user}
    >
      <Card className="gold-border-gradient gap-4 border-0 bg-[#0a0a0c] py-5">
        <CardHeader className="flex flex-col justify-between gap-3 px-5 pt-0 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <CardDescription className="text-xs text-neutral-400">สรุปจำนวนต่อสินค้า · เฉพาะรายการที่ทำเครื่องหมายว่า “ชำรุด”</CardDescription>
            <CardTitle className="text-base text-amber-100">ของชำรุดรวม {totalDamaged} แพ็ค</CardTitle>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm text-neutral-300">รอบเดือน<input type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="mt-1 block h-10 rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-neutral-100" /></label>
            <Button variant="outline" onClick={exportExcel}><Download className="size-4" />ส่งออก Excel</Button>
            <Button variant="gold" onClick={exportPdf}>พิมพ์ / บันทึก PDF</Button>
          </div>
        </CardHeader>
        <CardContent className="px-5">
          <div className="overflow-x-auto rounded-xl border border-amber-500/15">
            <table className="w-full min-w-[620px] text-sm">
              <thead className="bg-[#111115] text-left text-xs text-amber-200"><tr><th className="px-3 py-3">รหัสสินค้า</th><th className="px-3 py-3">สินค้า</th><th className="px-3 py-3 text-right">จำนวนชำรุด</th><th className="px-3 py-3 text-right">จำนวนครั้งที่บันทึก</th></tr></thead>
              <tbody className="divide-y divide-amber-500/10">
                {summaries.length ? summaries.map((item) => <tr key={item.sku} className="text-neutral-200"><td className="whitespace-nowrap px-3 py-3 font-mono text-amber-300">{item.sku}</td><td className="px-3 py-3">{item.productName}</td><td className="px-3 py-3 text-right font-semibold tabular-nums">{item.quantity} {item.unit}</td><td className="px-3 py-3 text-right tabular-nums">{item.incidents}</td></tr>) : <tr><td colSpan={4} className="px-3 py-10 text-center text-neutral-500">ไม่มีรายการของชำรุดในเดือนนี้</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-neutral-500">รายงานอิงจากการปรับสต็อกที่เลือกประเภท “ชำรุด” และเริ่มเก็บข้อมูลตั้งแต่เปิดใช้ระบบบันทึก Movement</p>
        </CardContent>
      </Card>
    </TabSectionLayout>
  )
}
