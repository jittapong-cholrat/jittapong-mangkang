import { Download, FileSpreadsheet } from "lucide-react"

import { TabSectionLayout } from "@/components/layout/TabSectionLayout"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getProducts } from "@/data/products"
import { getPurchaseOrders } from "@/data/purchases"
import { getStockMovements } from "@/data/stockMovements"
import { getInvoiceBalance } from "@/data/documents"
import { useDocumentStore } from "@/hooks/useDocumentStore"
import { downloadExcelCsv } from "@/lib/excelExport"
import type { UserAccount } from "@/lib/auth"

export function BusinessReportsPage({ user }: { user: UserAccount }) {
  const [store] = useDocumentStore()
  const products = getProducts()
  const movements = getStockMovements()
  const orders = getPurchaseOrders()
  const thisYear = new Date().getFullYear()
  const sales = [thisYear - 2, thisYear - 1, thisYear].map((year) => {
    let amount = 0
    for (const delivery of store.deliveries) {
      const at = delivery.deliveredAt ?? delivery.history.find((entry) => entry.action.includes("ยืนยันส่งมอบแล้ว"))?.at
      if (!at || new Date(at).getFullYear() !== year) continue
      for (const line of delivery.items) {
        const returned = store.creditNotes.filter((item) => item.deliveryId === delivery.id && item.returnConfirmedAt)
          .reduce((sum, item) => sum + (item.returnedQuantities?.[line.productId] ?? 0), 0)
        const deliveryReturn = delivery.status === "cancelled" ? delivery.returnedQuantities?.[line.productId] ?? 0 : 0
        amount += Math.max(0, line.quantity - returned - deliveryReturn) * line.unitPrice
      }
    }
    return [year + 543, amount] as const
  })
  const exportCsv = (kind: string) => {
    if (kind === "sales") return downloadExcelCsv("report-sales-3-years", [["ปี พ.ศ.", "ยอดขายสุทธิ (บาท)"], ...sales])
    if (kind === "receivables") {
      const grouped = new Map<string, { invoices: number; balance: number; overdue: number }>()
      for (const invoice of store.invoices) {
        if (!invoice.dueAt || invoice.cancelledAt) continue
        const row = grouped.get(invoice.dueAt.slice(0, 7)) ?? { invoices: 0, balance: 0, overdue: 0 }
        const balance = getInvoiceBalance(store, invoice)
        if (balance > 0) { row.invoices += 1; row.balance += balance; if (invoice.dueAt < new Date().toISOString().slice(0, 10)) row.overdue += balance }
        grouped.set(invoice.dueAt.slice(0, 7), row)
      }
      return downloadExcelCsv("report-monthly-receivables", [["เดือนครบกำหนด", "จำนวนใบแจ้งหนี้ค้าง", "ยอดคงค้าง (บาท)", "เกินกำหนด (บาท)"], ...Array.from(grouped.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([month, row]) => [month, row.invoices, row.balance, row.overdue])])
    }
    if (kind === "inventory") return downloadExcelCsv("report-inventory-snapshot", [["SKU", "สินค้า", "หมวดหมู่", "จำนวนคงเหลือ", "หน่วย", "จุดสั่งซื้อ", "ต้นทุนต่อหน่วย", "มูลค่าทุนโดยประมาณ"], ...products.map((item) => [item.sku, item.name, item.category, item.stock, item.unit, item.minStock, item.costPrice ?? 0, item.stock * (item.costPrice ?? 0)])])
    if (kind === "movements") return downloadExcelCsv("report-stock-movements", [["วันที่", "SKU", "สินค้า", "ประเภทรายการ", "จำนวน", "ที่มา", "ผู้บันทึก"], ...movements.map((item) => [item.at, item.sku, item.productName, item.type, item.quantity, item.source, item.actor])])
    if (kind === "claims") return downloadExcelCsv("report-claims-and-damaged", [["ชนิดรายการ", "วันที่", "เลขที่/สินค้า", "ผู้ขาย/รายละเอียด", "SKU", "จำนวน", "สถานะ"], ...store.claims.map((item) => ["เคลม", item.createdAt, item.claimNumber, `${item.supplierName}: ${item.issue}`, item.sku, item.quantity, item.status]), ...movements.filter((item) => item.type === "damaged").map((item) => ["ชำรุด", item.at, item.productName, item.source, item.sku, item.quantity, "บันทึกแล้ว"])])
    return downloadExcelCsv("report-purchasing-and-receiving", [["เลขที่ PO", "ผู้ขาย", "วันที่สั่ง", "สถานะ", "SKU", "สินค้า", "สั่ง", "รับแล้ว", "ค้างรับ", "ต้นทุน/หน่วย"], ...orders.flatMap((order) => order.items.map((item) => [order.number, order.supplierName, order.orderedAt.slice(0, 10), order.status, item.sku, item.name, item.quantity, item.receivedQuantity, item.quantity - item.receivedQuantity, item.unitCost]))])
  }
  const reports = [
    ["sales", "ยอดขายเปรียบเทียบ 3 ปี", "สรุปยอดขายสุทธิรายปีจากรายการส่งมอบที่ยืนยันแล้ว"],
    ["receivables", "ลูกหนี้ค้างชำระรายเดือน", "ยอดคงเหลือและยอดเกินกำหนด แยกตามเดือนครบกำหนด"],
    ["purchasing", "จัดซื้อและรับสินค้า", "ใบสั่งซื้อ จำนวนสั่ง จำนวนรับ และยอดค้างรับ"],
    ["inventory", "สถานะสินค้าคงคลัง", "จำนวนคงเหลือ จุดสั่งซื้อ และมูลค่าทุนประมาณการ"],
    ["movements", "ความเคลื่อนไหวสต็อก", "รายการ stock movement รวมการปรับยอดตรวจนับ"],
    ["claims", "เคลมและสินค้าชำรุด", "รายการเคลมจากผู้ขายและบันทึกสินค้าชำรุด"],
  ] as const

  return <TabSectionLayout parentLabel="รายงาน" title="ส่งออกรายงานธุรกิจ" description="ดาวน์โหลดรายงานธุรกิจ 6 หมวดเป็น CSV รองรับภาษาไทยใน Excel" icon={FileSpreadsheet} user={user}>
    <div className="grid gap-4 md:grid-cols-2">{reports.map(([kind, title, description]) => <Card key={kind} className="border-amber-500/15 bg-[#0a0a0c] py-4"><CardHeader className="px-5 pt-0"><CardTitle className="text-base text-amber-100">{title}</CardTitle><CardDescription>{description}</CardDescription></CardHeader><CardContent className="px-5"><Button variant="outline" onClick={() => exportCsv(kind)}><Download className="size-4" />ดาวน์โหลด CSV</Button></CardContent></Card>)}</div>
  </TabSectionLayout>
}
