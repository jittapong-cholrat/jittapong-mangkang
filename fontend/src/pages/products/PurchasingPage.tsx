import { useEffect, useMemo, useState, type FormEvent } from "react"
import { ClipboardList, Download, PackageCheck, Plus, Search, Trash2, Truck, X } from "lucide-react"

import { TabSectionLayout } from "@/components/layout/TabSectionLayout"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { getProducts, loadProducts, type ProductItem } from "@/data/products"
import {
  getPurchaseOrders,
  loadPurchaseOrders,
  createPurchaseOrder,
  receivePurchaseOrder,
  type PurchaseOrder,
  type PurchaseOrderItem,
} from "@/data/purchases"
import { loadStockMovements } from "@/data/stockMovements"
import { downloadExcelCsv } from "@/lib/excelExport"
import { notifySuccess } from "@/lib/toast"
import type { UserAccount } from "@/lib/auth"

type DraftItem = { productId: string; quantity: string; unitCost: string }
const monthNow = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`
}
const money = (value: number) => `฿${value.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

interface PurchasingPageProps { user: UserAccount }

export function PurchasingPage({ user }: PurchasingPageProps) {
  const [products, setProducts] = useState<ProductItem[]>(getProducts)
  const [orders, setOrders] = useState<PurchaseOrder[]>(getPurchaseOrders)
  const [view, setView] = useState<"orders" | "report">("orders")
  const [supplierName, setSupplierName] = useState("")
  const [expectedAt, setExpectedAt] = useState("")
  const [draftItems, setDraftItems] = useState<DraftItem[]>(() => {
    const first = getProducts()[0]
    return first ? [{ productId: first.id, quantity: "1", unitCost: String(first.costPrice ?? 0) }] : []
  })
  const [formError, setFormError] = useState("")
  const [receivingOrderId, setReceivingOrderId] = useState<string | null>(null)
  const [receivingQuantities, setReceivingQuantities] = useState<Record<string, string>>({})
  const [receiveNote, setReceiveNote] = useState("")
  const [receiveError, setReceiveError] = useState("")
  const [reportMonth, setReportMonth] = useState(monthNow)
  const [orderSearch, setOrderSearch] = useState("")
  const canManage = user.role === "stock" || user.role === "admin"

  useEffect(() => {
    let active = true
    void loadPurchaseOrders().then((saved) => { if (active) setOrders(saved) })
      .catch((error: unknown) => console.error("Unable to load purchase orders from API", error))
    return () => { active = false }
  }, [])

  const reportOrders = useMemo(() => orders.filter((order) => order.orderedAt.slice(0, 7) === reportMonth), [orders, reportMonth])
  const reportReceipts = useMemo(() => orders.flatMap((order) => order.receipts
    .filter((receipt) => receipt.receivedAt.slice(0, 7) === reportMonth)
    .map((receipt) => ({ order, receipt }))), [orders, reportMonth])
  const selectedOrder = orders.find((order) => order.id === receivingOrderId)

  const setDraftItem = (index: number, changes: Partial<DraftItem>) => {
    setDraftItems((current) => current.map((item, i) => i === index ? { ...item, ...changes } : item))
  }

  const addDraftItem = () => {
    const product = products[0]
    if (product) setDraftItems((current) => [...current, { productId: product.id, quantity: "1", unitCost: String(product.costPrice ?? 0) }])
  }

  const createOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canManage) return
    const items: PurchaseOrderItem[] = draftItems.map((draft) => {
      const product = products.find((item) => item.id === draft.productId)
      return {
        id: crypto.randomUUID(), productId: draft.productId, sku: product?.sku ?? "",
        name: product?.name ?? "", unit: product?.unit ?? "ชิ้น",
        quantity: Number(draft.quantity), unitCost: Number(draft.unitCost), receivedQuantity: 0,
      }
    })
    if (!supplierName.trim() || !items.length || items.some((item) => !item.productId || !Number.isFinite(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.unitCost) || item.unitCost < 0)) {
      setFormError("ระบุผู้ขาย สินค้า จำนวนสั่งซื้อ และต้นทุนต่อหน่วยให้ถูกต้อง")
      return
    }
    const now = new Date()
    const day = now.toISOString().slice(0, 10).replaceAll("-", "")
    const sequence = orders.filter((order) => order.number.startsWith(`PO-${day}-`)).length + 1
    const order: PurchaseOrder = {
      id: crypto.randomUUID(), number: `PO-${day}-${String(sequence).padStart(3, "0")}`,
      supplierName: supplierName.trim(), orderedAt: now.toISOString(), expectedAt: expectedAt || undefined,
      status: "ordered", createdBy: user.username, items, receipts: [],
    }
    try {
      const savedOrder = await createPurchaseOrder({ ...order, items })
      setOrders((current) => [savedOrder, ...current])
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "บันทึกใบสั่งซื้อไม่สำเร็จ")
      return
    }
    setSupplierName("")
    setExpectedAt("")
    const first = products[0]
    setDraftItems(first ? [{ productId: first.id, quantity: "1", unitCost: String(first.costPrice ?? 0) }] : [])
    setFormError("")
    notifySuccess(`บันทึกใบสั่งซื้อ ${order.number} แล้ว`)
  }

  const openReceive = (order: PurchaseOrder) => {
    setReceivingOrderId(order.id)
    setReceivingQuantities(Object.fromEntries(order.items.map((item) => [item.id, ""])))
    setReceiveNote("")
    setReceiveError("")
  }

  const receiveGoods = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canManage || !selectedOrder || selectedOrder.status === "cancelled") return
    const incoming = selectedOrder.items.map((item) => ({
      item,
      quantity: Number(receivingQuantities[item.id] || 0),
      remaining: item.quantity - item.receivedQuantity,
    })).filter(({ quantity }) => quantity > 0)
    if (!incoming.length || incoming.some(({ quantity, remaining }) => !Number.isFinite(quantity) || quantity > remaining)) {
      setReceiveError("ระบุจำนวนรับอย่างน้อยหนึ่งรายการ และห้ามรับเกินจำนวนค้างรับ")
      return
    }
    let nextOrder: PurchaseOrder
    try {
      nextOrder = await receivePurchaseOrder(selectedOrder.id, user.username, receiveNote.trim() || undefined,
        incoming.map(({ item, quantity }) => ({ purchaseOrderItemId: item.id, quantity })))
    } catch (error) {
      setReceiveError(error instanceof Error ? error.message : "บันทึกรับของไม่สำเร็จ")
      return
    }
    setOrders((current) => current.map((order) => order.id === nextOrder.id ? nextOrder : order))
    try {
      const [freshProducts, freshOrders] = await Promise.all([loadProducts(), loadPurchaseOrders(), loadStockMovements()])
      setProducts(freshProducts)
      setOrders(freshOrders)
    } catch (error) { console.error("Unable to refresh inventory after receipt", error) }
    setReceivingOrderId(null)
    notifySuccess(`บันทึกรับของจาก ${selectedOrder.number} แล้ว และเพิ่มสต็อกเรียบร้อย`)
  }

  const exportReport = () => downloadExcelCsv(`purchase-and-receiving-${reportMonth}`, [
    ["รายงานการสั่งซื้อ", reportMonth],
    ["เลขที่ PO", "ผู้ขาย", "วันที่สั่ง", "สถานะ", "SKU", "สินค้า", "จำนวนสั่ง", "รับแล้ว", "ค้างรับ", "ต้นทุน/หน่วย", "มูลค่ารายการ"],
    ...reportOrders.flatMap((order) => order.items.map((item) => [order.number, order.supplierName, order.orderedAt.slice(0, 10), order.status, item.sku, item.name, item.quantity, item.receivedQuantity, item.quantity - item.receivedQuantity, item.unitCost, item.quantity * item.unitCost])),
    [], ["ประวัติรับของ", reportMonth],
    ["วันที่รับ", "เลขที่ PO", "ผู้ขาย", "SKU", "สินค้า", "จำนวนรับ", "ต้นทุน/หน่วย", "มูลค่ารับ", "ผู้รับ", "หมายเหตุ"],
    ...reportReceipts.flatMap(({ order, receipt }) => receipt.items.map((item) => [receipt.receivedAt.slice(0, 10), order.number, order.supplierName, item.sku, item.name, item.quantity, item.unitCost, item.quantity * item.unitCost, receipt.receivedBy, receipt.note ?? ""])),
  ])

  const statusText: Record<PurchaseOrder["status"], string> = {
    ordered: "สั่งแล้ว / รอรับ", partially_received: "รับบางส่วน", received: "รับครบแล้ว", cancelled: "ยกเลิก",
  }
  const visibleOrders = useMemo(() => {
    const query = orderSearch.trim().toLocaleLowerCase("th-TH")
    if (!query) return orders
    return orders.filter((order) => [
      order.number,
      order.supplierName,
      order.status,
      statusText[order.status],
      ...order.items.flatMap((item) => [item.sku, item.name, item.quantity > item.receivedQuantity ? "ค้างรับ" : "รับครบ"]),
    ].some((value) => value.toLocaleLowerCase("th-TH").includes(query)))
  }, [orders, orderSearch, statusText])

  return <TabSectionLayout parentLabel="สินค้า" title="สั่งซื้อและรับสินค้า" description="บันทึกใบสั่งซื้อ รับของเข้าสต็อก และตรวจสอบประวัติการสั่งซื้อ/รับของ" icon={Truck} user={user}>
    <div className="mb-4 flex flex-wrap gap-2">
      <Button type="button" variant={view === "orders" ? "gold" : "outline"} onClick={() => setView("orders")}><ClipboardList className="size-4" />ใบสั่งซื้อ / รับของ</Button>
      <Button type="button" variant={view === "report" ? "gold" : "outline"} onClick={() => setView("report")}><PackageCheck className="size-4" />รายงานการสั่งซื้อและรับของ</Button>
    </div>

    {view === "orders" ? <div className="space-y-5">
      {canManage && <Card className="gold-border-gradient gap-4 border-0 bg-[#0a0a0c] py-5">
        <CardHeader className="px-5 pt-0"><CardTitle className="text-base text-amber-100">สร้างใบสั่งซื้อ</CardTitle><CardDescription className="text-xs text-neutral-400">การบันทึกใบสั่งซื้อยังไม่เพิ่มสต็อก ยอดสต็อกจะเพิ่มเมื่อบันทึกรับของจริง</CardDescription></CardHeader>
        <CardContent className="px-5">
          <form onSubmit={createOrder} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm text-neutral-300">ชื่อผู้ขาย / ร้านค้า<Input required value={supplierName} onChange={(event) => setSupplierName(event.target.value)} placeholder="ระบุชื่อผู้ขาย" className="mt-1" /></label>
              <label className="text-sm text-neutral-300">วันที่คาดว่าจะได้รับ<Input type="date" value={expectedAt} onChange={(event) => setExpectedAt(event.target.value)} className="mt-1" /></label>
            </div>
            <div className="space-y-2">
              {draftItems.map((item, index) => <div key={index} className="grid items-end gap-2 rounded-xl border border-amber-500/10 p-3 sm:grid-cols-[minmax(180px,1fr)_120px_150px_40px]">
                <label className="text-xs text-neutral-400">สินค้า<select value={item.productId} onChange={(event) => { const product = products.find((candidate) => candidate.id === event.target.value); setDraftItem(index, { productId: event.target.value, unitCost: String(product?.costPrice ?? 0) }) }} className="mt-1 h-10 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-sm text-neutral-100">{products.map((product) => <option key={product.id} value={product.id}>{product.sku} — {product.name}</option>)}</select></label>
                <label className="text-xs text-neutral-400">จำนวนสั่ง<Input required type="number" min="0.001" step="0.001" value={item.quantity} onChange={(event) => setDraftItem(index, { quantity: event.target.value })} className="mt-1" /></label>
                <label className="text-xs text-neutral-400">ต้นทุน/หน่วย (บาท)<Input required type="number" min="0" step="0.01" value={item.unitCost} onChange={(event) => setDraftItem(index, { unitCost: event.target.value })} className="mt-1" /></label>
                <Button type="button" variant="outline" aria-label="ลบรายการสินค้า" disabled={draftItems.length === 1} onClick={() => setDraftItems((current) => current.filter((_, i) => i !== index))}><Trash2 className="size-4" /></Button>
              </div>)}
              <div className="flex flex-wrap justify-between gap-2"><Button type="button" variant="outline" onClick={addDraftItem} disabled={!products.length}><Plus className="size-4" />เพิ่มสินค้า</Button><p className="self-center text-xs text-neutral-400">มูลค่าประมาณ {money(draftItems.reduce((sum, line) => sum + Number(line.quantity || 0) * Number(line.unitCost || 0), 0))}</p></div>
            </div>
            {formError && <p role="alert" className="text-sm text-rose-300">{formError}</p>}
            <div className="flex justify-end"><Button type="submit" variant="gold" disabled={!products.length}><ClipboardList className="size-4" />บันทึกใบสั่งซื้อ</Button></div>
          </form>
        </CardContent>
      </Card>}

      <Card className="gold-border-gradient gap-4 border-0 bg-[#0a0a0c] py-5">
        <CardHeader className="px-5 pt-0"><CardTitle className="text-base text-amber-100">รายการใบสั่งซื้อ</CardTitle><CardDescription className="text-xs text-neutral-400">บันทึกรับของได้หลายครั้งจนกว่าจะครบจำนวนสั่ง</CardDescription></CardHeader>
         <CardContent className="px-5"><label className="relative mb-3 block"><Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-neutral-500" /><Input type="search" value={orderSearch} onChange={(event) => setOrderSearch(event.target.value)} placeholder="ค้นหาเลขที่ PO, ผู้ขาย, SKU, สินค้า หรือสถานะ" aria-label="ค้นหารายการใบสั่งซื้อ" className="pl-9 pr-10" />{orderSearch && <button type="button" onClick={() => setOrderSearch("")} aria-label="ล้างคำค้นหาใบสั่งซื้อ" className="absolute top-1/2 right-3 -translate-y-1/2 text-neutral-400 hover:text-neutral-100"><X className="size-4" /></button>}</label><p className="mb-2 text-xs text-neutral-500">แสดง {visibleOrders.length} จาก {orders.length} ใบสั่งซื้อ</p><div className="overflow-x-auto rounded-xl border border-amber-500/15"><table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-[#111115] text-xs text-amber-200"><tr><th className="px-3 py-3">เลขที่ PO / วันที่</th><th className="px-3 py-3">ผู้ขาย</th><th className="px-3 py-3">รายการ</th><th className="px-3 py-3">สถานะ</th><th className="px-3 py-3 text-right">มูลค่า</th><th className="px-3 py-3">การทำงาน</th></tr></thead>
           <tbody className="divide-y divide-amber-500/10">{visibleOrders.length ? visibleOrders.map((order) => <tr key={order.id} className="text-neutral-200 align-top"><td className="whitespace-nowrap px-3 py-3"><span className="font-mono text-amber-300">{order.number}</span><br /><span className="text-xs text-neutral-500">{new Date(order.orderedAt).toLocaleDateString("th-TH")}</span></td><td className="px-3 py-3">{order.supplierName}</td><td className="px-3 py-3">{order.items.map((item) => <div key={item.id} className="mb-1">{item.sku} · {item.name}<div className="text-xs text-neutral-500">สั่ง {item.quantity} / รับ {item.receivedQuantity} {item.unit}</div></div>)}</td><td className="px-3 py-3">{statusText[order.status]}</td><td className="whitespace-nowrap px-3 py-3 text-right">{money(order.items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0))}</td><td className="px-3 py-3">{canManage && order.status !== "received" && order.status !== "cancelled" ? <Button type="button" size="sm" variant="outline" onClick={() => openReceive(order)}><PackageCheck className="size-4" />รับของ</Button> : <span className="text-xs text-neutral-500">—</span>}</td></tr>) : <tr><td colSpan={6} className="px-3 py-10 text-center text-neutral-500">{orderSearch ? "ไม่พบใบสั่งซื้อที่ตรงกับคำค้นหา" : "ยังไม่มีใบสั่งซื้อ"}</td></tr>}</tbody>
        </table></div></CardContent>
      </Card>
    </div> : <div className="space-y-5">
      <Card className="gold-border-gradient gap-4 border-0 bg-[#0a0a0c] py-5">
        <CardHeader className="flex flex-col justify-between gap-3 px-5 pt-0 sm:flex-row sm:items-end"><div><CardTitle className="text-base text-amber-100">รายงานการสั่งซื้อและรับของ</CardTitle><CardDescription className="mt-1 text-xs text-neutral-400">ตรวจรายการสั่งซื้อและประวัติรับของแยกตามเดือน</CardDescription></div><div className="flex flex-wrap items-end gap-3"><label className="text-sm text-neutral-300">เดือน<input type="month" value={reportMonth} onChange={(event) => setReportMonth(event.target.value)} className="mt-1 block h-10 rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-neutral-100" /></label><Button type="button" variant="outline" onClick={exportReport}><Download className="size-4" />ส่งออก Excel/CSV</Button></div></CardHeader>
        <CardContent className="grid gap-3 px-5 sm:grid-cols-3"><div className="rounded-lg bg-[#111115] p-3"><p className="text-xs text-neutral-400">จำนวนใบสั่งซื้อ</p><p className="mt-1 text-lg font-semibold text-amber-100">{reportOrders.length}</p></div><div className="rounded-lg bg-[#111115] p-3"><p className="text-xs text-neutral-400">จำนวนครั้งที่รับของ</p><p className="mt-1 text-lg font-semibold text-amber-100">{reportReceipts.length}</p></div><div className="rounded-lg bg-[#111115] p-3"><p className="text-xs text-neutral-400">มูลค่ารับของในเดือน</p><p className="mt-1 text-lg font-semibold text-amber-100">{money(reportReceipts.reduce((sum, row) => sum + row.receipt.items.reduce((inner, item) => inner + item.quantity * item.unitCost, 0), 0))}</p></div></CardContent>
      </Card>
      <Card className="gold-border-gradient gap-4 border-0 bg-[#0a0a0c] py-5"><CardHeader className="px-5 pt-0"><CardTitle className="text-base text-amber-100">ประวัติใบสั่งซื้อในเดือนที่เลือก</CardTitle></CardHeader><CardContent className="px-5"><div className="overflow-x-auto rounded-xl border border-amber-500/15"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-[#111115] text-xs text-amber-200"><tr><th className="px-3 py-3">เลขที่ PO</th><th className="px-3 py-3">ผู้ขาย</th><th className="px-3 py-3">วันที่สั่ง</th><th className="px-3 py-3">สินค้า</th><th className="px-3 py-3 text-right">สั่ง</th><th className="px-3 py-3 text-right">รับแล้ว</th><th className="px-3 py-3 text-right">ค้างรับ</th><th className="px-3 py-3 text-right">มูลค่าสั่ง</th><th className="px-3 py-3">สถานะ</th></tr></thead><tbody className="divide-y divide-amber-500/10">{reportOrders.flatMap((order) => order.items.map((item) => <tr key={`${order.id}-${item.id}`} className="text-neutral-200"><td className="px-3 py-3 font-mono text-amber-300">{order.number}</td><td className="px-3 py-3">{order.supplierName}</td><td className="px-3 py-3">{new Date(order.orderedAt).toLocaleDateString("th-TH")}</td><td className="px-3 py-3">{item.sku} · {item.name}</td><td className="px-3 py-3 text-right">{item.quantity}</td><td className="px-3 py-3 text-right">{item.receivedQuantity}</td><td className="px-3 py-3 text-right">{item.quantity - item.receivedQuantity}</td><td className="px-3 py-3 text-right">{money(item.quantity * item.unitCost)}</td><td className="px-3 py-3">{statusText[order.status]}</td></tr>))}{!reportOrders.length && <tr><td colSpan={9} className="px-3 py-8 text-center text-neutral-500">ไม่มีใบสั่งซื้อในเดือนนี้</td></tr>}</tbody></table></div></CardContent></Card>
      <Card className="gold-border-gradient gap-4 border-0 bg-[#0a0a0c] py-5"><CardHeader className="px-5 pt-0"><CardTitle className="text-base text-amber-100">ประวัติการรับของในเดือนที่เลือก</CardTitle></CardHeader><CardContent className="px-5"><div className="overflow-x-auto rounded-xl border border-amber-500/15"><table className="w-full min-w-[800px] text-left text-sm"><thead className="bg-[#111115] text-xs text-amber-200"><tr><th className="px-3 py-3">วันที่รับ</th><th className="px-3 py-3">เลขที่ PO</th><th className="px-3 py-3">ผู้ขาย</th><th className="px-3 py-3">สินค้า</th><th className="px-3 py-3 text-right">จำนวนรับ</th><th className="px-3 py-3 text-right">ต้นทุน/หน่วย</th><th className="px-3 py-3 text-right">มูลค่ารับ</th><th className="px-3 py-3">ผู้รับ</th><th className="px-3 py-3">หมายเหตุ</th></tr></thead><tbody className="divide-y divide-amber-500/10">{reportReceipts.flatMap(({ order, receipt }) => receipt.items.map((item, index) => <tr key={`${receipt.id}-${index}`} className="text-neutral-200"><td className="px-3 py-3">{new Date(receipt.receivedAt).toLocaleDateString("th-TH")}</td><td className="px-3 py-3 font-mono text-amber-300">{order.number}</td><td className="px-3 py-3">{order.supplierName}</td><td className="px-3 py-3">{item.sku} · {item.name}</td><td className="px-3 py-3 text-right">{item.quantity} {item.unit}</td><td className="px-3 py-3 text-right">{money(item.unitCost)}</td><td className="px-3 py-3 text-right">{money(item.quantity * item.unitCost)}</td><td className="px-3 py-3">{receipt.receivedBy}</td><td className="px-3 py-3">{receipt.note || "—"}</td></tr>))}{!reportReceipts.length && <tr><td colSpan={9} className="px-3 py-8 text-center text-neutral-500">ไม่มีรายการรับของในเดือนนี้</td></tr>}</tbody></table></div></CardContent></Card>
    </div>}

    {selectedOrder && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-3" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setReceivingOrderId(null) }}><section role="dialog" aria-modal="true" aria-labelledby="receive-order-title" className="my-auto w-full max-w-2xl rounded-2xl border border-amber-500/25 bg-[#0a0a0c] p-4 shadow-2xl sm:p-6"><h3 id="receive-order-title" className="text-lg font-semibold text-amber-100">บันทึกรับของ · {selectedOrder.number}</h3><p className="mt-1 text-sm text-neutral-400">ผู้ขาย: {selectedOrder.supplierName} · รับบางส่วนได้</p><form onSubmit={receiveGoods} className="mt-4 space-y-3">{selectedOrder.items.map((item) => <label key={item.id} className="grid gap-2 rounded-lg border border-amber-500/10 p-3 text-sm text-neutral-200 sm:grid-cols-[1fr_170px]"><span>{item.sku} · {item.name}<span className="mt-1 block text-xs text-neutral-500">สั่ง {item.quantity} · รับแล้ว {item.receivedQuantity} · ค้างรับ {item.quantity - item.receivedQuantity} {item.unit}</span></span><Input type="number" min="0" max={item.quantity - item.receivedQuantity} step="0.001" placeholder="จำนวนที่รับตอนนี้" value={receivingQuantities[item.id] ?? ""} onChange={(event) => setReceivingQuantities((current) => ({ ...current, [item.id]: event.target.value }))} /></label>)}<label className="block text-sm text-neutral-300">หมายเหตุ<Input value={receiveNote} onChange={(event) => setReceiveNote(event.target.value)} placeholder="เช่น รับไม่ครบ / สินค้าชำรุด" className="mt-1" /></label>{receiveError && <p role="alert" className="text-sm text-rose-300">{receiveError}</p>}<div className="flex justify-end gap-2 border-t border-amber-500/10 pt-4"><Button type="button" variant="outline" onClick={() => setReceivingOrderId(null)}>ยกเลิก</Button><Button type="submit" variant="gold"><PackageCheck className="size-4" />ยืนยันรับของเข้าสต็อก</Button></div></form></section></div>}
  </TabSectionLayout>
}
