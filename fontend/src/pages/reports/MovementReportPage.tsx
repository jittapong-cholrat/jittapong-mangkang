import { useEffect, useMemo, useState } from "react"
import { ArrowLeftRight, Download } from "lucide-react"

import { TabSectionLayout } from "@/components/layout/TabSectionLayout"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getProducts, loadProducts, type ProductItem } from "@/data/products"
import { getStockMovements, loadStockMovements, type StockMovement } from "@/data/stockMovements"
import { downloadExcelCsv } from "@/lib/excelExport"
import { Button } from "@/components/ui/button"
import type { UserAccount } from "@/lib/auth"

interface MovementReportPageProps {
  user: UserAccount
}

const thisMonth = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
}

export function MovementReportPage({ user }: MovementReportPageProps) {
  const [month, setMonth] = useState(thisMonth)
  const [products, setProducts] = useState<ProductItem[]>(getProducts)
  const [movements, setMovements] = useState<StockMovement[]>(getStockMovements)

  useEffect(() => {
    let active = true
    void Promise.all([loadProducts(), loadStockMovements()])
      .then(([freshProducts, freshMovements]) => {
        if (!active) return
        setProducts(freshProducts)
        setMovements(freshMovements)
      })
      .catch((error: unknown) => console.error("Unable to refresh movement report", error))
    return () => { active = false }
  }, [])
  const monthly = useMemo(() => {
    const totals = new Map<string, { inbound: number; returnIn: number; sale: number; damaged: number; adjustmentIn: number; adjustmentOut: number }>()
    for (const movement of movements) {
      if (movement.at.slice(0, 7) !== month) continue
      const current = totals.get(movement.productId) ?? { inbound: 0, returnIn: 0, sale: 0, damaged: 0, adjustmentIn: 0, adjustmentOut: 0 }
      if (movement.type === "inbound") current.inbound += movement.quantity
      if (movement.type === "return_in") current.returnIn += movement.quantity
      if (movement.type === "sale") current.sale += movement.quantity
      if (movement.type === "damaged") current.damaged += movement.quantity
      if (movement.type === "adjustment_in") current.adjustmentIn += movement.quantity
      if (movement.type === "adjustment_out") current.adjustmentOut += movement.quantity
      totals.set(movement.productId, current)
    }
    return products.map((product) => ({
      ...product,
      ...(totals.get(product.id) ?? { inbound: 0, returnIn: 0, sale: 0, damaged: 0, adjustmentIn: 0, adjustmentOut: 0 }),
    }))
  }, [month, movements, products])
  const exportExcel = () => downloadExcelCsv(`movement-${month}`, [
    ["รอบเดือน", month],
    ["รหัสสินค้า", "สินค้า", "รับเข้าจากจัดซื้อ", "รับคืนจาก CN/DN", "ขาย/จ่ายออก", "ชำรุด", "ปรับตรวจนับเข้า", "ปรับออกอื่น", "ออกทั้งหมด", "คงเหลือปัจจุบัน", "หน่วย"],
    ...monthly.map((product) => [product.sku, product.name, product.inbound, product.returnIn, product.sale, product.damaged, product.adjustmentIn, product.adjustmentOut, product.sale + product.damaged + product.adjustmentOut, product.stock, product.unit]),
  ])

  return (
    <TabSectionLayout
      parentLabel="รายงาน"
      title="รายงาน Movement"
      description="สรุปจำนวนสินค้าเข้า-ออก ขาย และชำรุด แยกตามสินค้าในรอบเดือน"
      icon={ArrowLeftRight}
      user={user}
    >
      <Card className="gold-border-gradient gap-4 border-0 bg-[#0a0a0c] py-5">
        <CardHeader className="flex flex-col justify-between gap-3 px-5 pt-0 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <CardDescription className="text-xs text-neutral-400">หนึ่งแถวต่อสินค้า · สรุป movement ในเดือนที่เลือก</CardDescription>
            <CardTitle className="text-base text-amber-100">ยอดเคลื่อนไหวรายเดือน</CardTitle>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm text-neutral-300">รอบเดือน
              <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} className="mt-1 block h-10 rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-neutral-100" />
            </label>
            <Button variant="outline" onClick={exportExcel}><Download className="size-4" />ส่งออก Excel</Button>
          </div>
        </CardHeader>
        <CardContent className="px-5">
          <div className="overflow-x-auto rounded-xl border border-amber-500/15">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-[#111115] text-left text-xs text-amber-200">
                <tr>
                  <th className="px-3 py-3">รหัสสินค้า</th><th className="px-3 py-3">สินค้า</th><th className="px-3 py-3 text-right">รับเข้าจากจัดซื้อ</th><th className="px-3 py-3 text-right">รับคืนจาก CN/DN</th><th className="px-3 py-3 text-right">ขาย / จ่ายออก</th><th className="px-3 py-3 text-right">ชำรุด</th><th className="px-3 py-3 text-right">ปรับตรวจนับเข้า</th><th className="px-3 py-3 text-right">ปรับออกอื่น</th><th className="px-3 py-3 text-right">ออกทั้งหมด</th><th className="px-3 py-3 text-right">คงเหลือปัจจุบัน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-500/10">
                {monthly.map((product) => (
                  <tr key={product.id} className="text-neutral-200">
                    <td className="whitespace-nowrap px-3 py-3 font-mono text-amber-300">{product.sku}</td>
                    <td className="px-3 py-3">{product.name}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{product.inbound} {product.unit}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{product.returnIn} {product.unit}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{product.sale} {product.unit}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{product.damaged} {product.unit}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{product.adjustmentIn} {product.unit}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{product.adjustmentOut} {product.unit}</td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums">{product.sale + product.damaged + product.adjustmentOut} {product.unit}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{product.stock} {product.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!movements.some((movement) => movement.at.slice(0, 7) === month) && <p className="mt-3 text-xs text-neutral-500">เดือนนี้ยังไม่มีรายการ movement ที่บันทึกไว้; รายงานเริ่มนับตั้งแต่เปิดใช้การบันทึก movement</p>}
        </CardContent>
      </Card>
    </TabSectionLayout>
  )
}
