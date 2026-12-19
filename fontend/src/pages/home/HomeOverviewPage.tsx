import { useState, type FormEvent } from "react"
import {
  AlertTriangle,
  Calendar,
  Coins,
  Home,
  PackageSearch,
  PackageX,
  TrendingUp,
  Wallet,
} from "lucide-react"

import { TabSectionLayout } from "@/components/layout/TabSectionLayout"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { ROLE_LABELS, type UserAccount } from "@/lib/auth"
import { getProducts, getStockStatus, saveProducts, type ProductItem } from "@/data/products"
import { useDocumentStore } from "@/hooks/useDocumentStore"
import { recordStockMovement } from "@/data/stockMovements"
import { notifySuccess } from "@/lib/toast"

const NOW = new Date()
const CURRENT_YEAR_AD = NOW.getFullYear()
const CURRENT_YEAR_BE = CURRENT_YEAR_AD + 543
const DEFAULT_MONTH_VALUE = `${CURRENT_YEAR_AD}-${String(NOW.getMonth() + 1).padStart(2, "0")}`

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => {
  const monthNumber = index + 1
  const date = new Date(CURRENT_YEAR_AD, index, 1)
  const monthName = new Intl.DateTimeFormat("th-TH", {
    month: "long",
  }).format(date)

  return {
    value: `${CURRENT_YEAR_AD}-${String(monthNumber).padStart(2, "0")}`,
    label: `${monthName} ${CURRENT_YEAR_BE}`,
  }
})

interface HomeOverviewPageProps {
  user: UserAccount
}

export function HomeOverviewPage({ user }: HomeOverviewPageProps) {
  const [documentStore] = useDocumentStore()
  const [selectedMonth, setSelectedMonth] =
    useState<string>(DEFAULT_MONTH_VALUE)
  const [products, setProducts] = useState<ProductItem[]>(getProducts)
  const [damagedProductId, setDamagedProductId] = useState(() => getProducts().find((product) => product.stock > 0)?.id ?? "")
  const [damagedQuantity, setDamagedQuantity] = useState("1")
  const [damagedMessage, setDamagedMessage] = useState("")

  const canViewStockDemand = user.role === "admin" || user.role === "stock"

  const currentMonthLabel =
    MONTH_OPTIONS.find((item) => item.value === selectedMonth)?.label ?? ""

  const summaryCards = [
    {
      key: "sales",
      title: "ยอดขายทั้งหมด",
      icon: TrendingUp,
    },
    {
      key: "profit",
      title: "กำไรทั้งหมด",
      icon: Wallet,
    },
    {
      key: "cost",
      title: "ต้นทุน",
      icon: Coins,
    },
  ]

  const selectedDamagedProduct = products.find((product) => product.id === damagedProductId)
  const reportDamagedGoods = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (user.role !== "stock" || !selectedDamagedProduct) return
    const quantity = Number(damagedQuantity)
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > selectedDamagedProduct.stock) {
      setDamagedMessage(`จำนวนต้องอยู่ระหว่าง 1 ถึง ${selectedDamagedProduct.stock} ${selectedDamagedProduct.unit}`)
      return
    }
    const next = products.map((product) => product.id === selectedDamagedProduct.id
      ? { ...product, stock: product.stock - quantity }
      : product)
    setProducts(next)
    saveProducts(next)
    recordStockMovement({
      productId: selectedDamagedProduct.id,
      sku: selectedDamagedProduct.sku,
      productName: selectedDamagedProduct.name,
      unit: selectedDamagedProduct.unit,
      quantity,
      type: "damaged",
      source: "ตรวจพบของชำรุดจากหน้าหลักคลัง",
      actor: user.username,
    })
    setDamagedQuantity("1")
    setDamagedMessage(`บันทึกแล้ว ${quantity} ${selectedDamagedProduct.unit} · เหลือในคลัง ${selectedDamagedProduct.stock - quantity} ${selectedDamagedProduct.unit}`)
    notifySuccess(`บันทึกของชำรุด ${selectedDamagedProduct.name} เรียบร้อยแล้ว`)
  }

  const requestedByProduct = new Map<string, number>()
  const pendingQuotations = documentStore.quotations.filter(
    (quotation) => quotation.status === "sent" && (user.role === "admin" || quotation.sellerUsername === user.username)
  )
  for (const quotation of pendingQuotations) {
    for (const item of quotation.items) {
      requestedByProduct.set(
        item.productId,
        (requestedByProduct.get(item.productId) ?? 0) + item.quantity
      )
    }
  }

  const shortageItems = products.flatMap((product) => {
    const requested = requestedByProduct.get(product.id) ?? 0
    const stockStatus = getStockStatus(product)
    const shortage = Math.max(0, requested - product.stock)
    if (shortage <= 0 && stockStatus === "in_stock") return []
    return [{ ...product, requested, shortage, stockStatus }]
  })
  const pendingWarehouseDeliveries = documentStore.deliveries.filter(
    (delivery) => delivery.status === "awaiting_warehouse" || delivery.status === "return_pending"
  )
  const deliveriesAwaitingInvoice = documentStore.deliveries.filter(
    (delivery) => delivery.status === "delivered" &&
      !documentStore.invoices.some((invoice) => invoice.deliveryId === delivery.id && !invoice.cancelledAt)
  )
  const salesForMonth = documentStore.deliveries.filter((delivery) => {
    const deliveredAt = delivery.deliveredAt ?? delivery.history.find((entry) => entry.action.includes("ยืนยันส่งมอบแล้ว"))?.at
    return Boolean(deliveredAt && deliveredAt.slice(0, 7) === selectedMonth)
  })
  let monthlySalesBeforeVat = 0
  let monthlyCost = 0
  const productsMissingCost = new Set<string>()
  for (const delivery of salesForMonth) {
    for (const item of delivery.items) {
      const creditReturns = documentStore.creditNotes
        .filter((note) => note.deliveryId === delivery.id && note.returnConfirmedAt)
        .reduce((sum, note) => sum + (note.returnedQuantities?.[item.productId] ?? 0), 0)
      const deliveryReturns = delivery.status === "cancelled"
        ? delivery.returnedQuantities?.[item.productId] ?? 0
        : 0
      const netQuantity = Math.max(0, item.quantity - creditReturns - deliveryReturns)
      monthlySalesBeforeVat += netQuantity * item.unitPrice
      const unitCost = item.unitCost ?? products.find((product) => product.id === item.productId)?.costPrice
      if (unitCost == null) {
        if (netQuantity > 0) productsMissingCost.add(item.productId)
      } else {
        monthlyCost += netQuantity * unitCost
      }
    }
  }
  const monthlyVat = Math.round(monthlySalesBeforeVat * 0.07 * 100) / 100
  const monthlySalesAfterVat = monthlySalesBeforeVat + monthlyVat
  const costIsComplete = productsMissingCost.size === 0
  const monthlyProfit = monthlySalesBeforeVat - monthlyCost
  const formatBaht = (value: number) => `฿${value.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  const summaryValues: Record<string, { value: string; caption: string }> = {
    sales: { value: formatBaht(monthlySalesAfterVat), caption: `ก่อน VAT ${formatBaht(monthlySalesBeforeVat)} · VAT ${formatBaht(monthlyVat)}` },
    cost: { value: costIsComplete ? formatBaht(monthlyCost) : "—", caption: costIsComplete ? "ใช้ต้นทุนใน DN หรือราคาต้นทุนสินค้าปัจจุบันเมื่อ DN ไม่มีข้อมูล" : `ขาดต้นทุนของ ${productsMissingCost.size} รายการสินค้า` },
    profit: { value: costIsComplete ? formatBaht(monthlyProfit) : "—", caption: costIsComplete ? "ยอดขายก่อน VAT − ต้นทุน" : "บันทึกราคาต้นทุนให้ครบก่อนคำนวณกำไร" },
  }

  return (
    <TabSectionLayout
      title="หน้าหลัก"
      description={
        user.role === "admin"
          ? "ภาพรวมรายการเอกสารที่รอดำเนินการและข้อมูลตามสิทธิ์แอดมิน"
          : user.role === "sale"
            ? "ติดตามใบเสนอราคาที่รอผลตอบรับจากลูกค้า"
            : user.role === "account"
              ? "รายการใบส่งของที่ส่งมอบแล้วและรอออกใบแจ้งหนี้"
              : `งานเอกสารและสต็อกที่รอดำเนินการ สำหรับบทบาท ${ROLE_LABELS[user.role]}`
      }
      icon={Home}
      user={user}
    >
      <div className="space-y-4">
        {user.role === "sale" && <Card className="gold-border-gradient gap-3 border-0 bg-[#0a0a0c] py-5">
          <CardHeader className="px-5 pt-0"><CardDescription className="text-xs text-neutral-400">QT ของคุณที่ส่งให้ลูกค้าแล้วและรอบันทึกผลตอบรับ</CardDescription><CardTitle className="text-base text-amber-100">ใบเสนอราคารอผลลูกค้า ({pendingQuotations.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 px-5">
            {pendingQuotations.length ? pendingQuotations.map((quote) => <div key={quote.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/10 bg-[#0f0f13] px-3 py-2.5"><div><p className="text-sm text-neutral-100">{quote.number ?? "ร่าง"} · {quote.customer.name}</p><p className="text-xs text-neutral-500">หมดอายุ {quote.expiresAt}</p></div></div>) : <p className="rounded-lg bg-[#0f0f13] px-3 py-3 text-sm text-neutral-400">ไม่มีใบเสนอราคาที่รอผล</p>}
            <a href="/documents/quotation" className="inline-block pt-1 text-sm text-amber-200 underline">ไปหน้าใบเสนอราคาเพื่อบันทึกผล</a>
          </CardContent>
        </Card>}

        {user.role === "stock" && <Card className="gold-border-gradient gap-3 border-0 bg-[#0a0a0c] py-5">
          <CardHeader className="px-5 pt-0"><CardDescription className="text-xs text-neutral-400">ใบส่งของที่คลังต้องตรวจรายการหรือยืนยันรับคืน</CardDescription><CardTitle className="text-base text-amber-100">ใบส่งของรอคลัง ({pendingWarehouseDeliveries.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 px-5">
            {pendingWarehouseDeliveries.length ? pendingWarehouseDeliveries.map((delivery) => <div key={delivery.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/10 bg-[#0f0f13] px-3 py-2.5"><div><p className="text-sm text-neutral-100">{delivery.number ?? "ร่าง DN"} · {delivery.customer.name}</p><p className="text-xs text-neutral-500">{delivery.status === "return_pending" ? "รอคลังยืนยันรับคืน" : "รอตรวจสินค้า"}</p></div></div>) : <p className="rounded-lg bg-[#0f0f13] px-3 py-3 text-sm text-neutral-400">ไม่มีใบส่งของรอตรวจหรือรับคืน</p>}
            <a href="/documents/delivery" className="inline-block pt-1 text-sm text-amber-200 underline">ไปหน้าใบส่งของ</a>
          </CardContent>
        </Card>}

        {user.role === "account" && <Card className="gold-border-gradient gap-3 border-0 bg-[#0a0a0c] py-5">
          <CardHeader className="px-5 pt-0"><CardDescription className="text-xs text-neutral-400">DN ที่คลังยืนยันส่งมอบแล้ว และยังไม่มี INV ที่ใช้งานอยู่</CardDescription><CardTitle className="text-base text-amber-100">รอออกใบแจ้งหนี้ ({deliveriesAwaitingInvoice.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2 px-5">
            {deliveriesAwaitingInvoice.length ? deliveriesAwaitingInvoice.map((delivery) => <div key={delivery.id} className="rounded-lg border border-amber-500/10 bg-[#0f0f13] px-3 py-2.5 text-sm text-neutral-100">{delivery.number ?? "DN"} · {delivery.customer.name}</div>) : <p className="rounded-lg bg-[#0f0f13] px-3 py-3 text-sm text-neutral-400">ไม่มีใบส่งของที่รอออก INV</p>}
            <a href="/documents/tax-invoice" className="inline-block pt-1 text-sm text-amber-200 underline">ไปหน้าใบแจ้งหนี้</a>
          </CardContent>
        </Card>}

        {user.role === "admin" && <Card className="gold-border-gradient gap-3 border-0 bg-[#0a0a0c] py-5">
          <CardHeader className="px-5 pt-0"><CardDescription className="text-xs text-neutral-400">ภาพรวมเอกสารค้างตามขั้นตอน · แอดมินดูได้อย่างเดียว</CardDescription><CardTitle className="text-base text-amber-100">งานเอกสารรอดำเนินการ</CardTitle></CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-lg border border-amber-500/10 bg-[#0f0f13] p-3"><p className="text-xs text-neutral-400">QT รอผลลูกค้า</p><p className="mt-1 text-xl font-semibold text-amber-100">{documentStore.quotations.filter((quote) => quote.status === "sent").length}</p></div>
            <div className="rounded-lg border border-amber-500/10 bg-[#0f0f13] p-3"><p className="text-xs text-neutral-400">DN รอคลังตรวจ / รับคืน</p><p className="mt-1 text-xl font-semibold text-amber-100">{pendingWarehouseDeliveries.length}</p></div>
            <div className="rounded-lg border border-amber-500/10 bg-[#0f0f13] p-3"><p className="text-xs text-neutral-400">DN รอออก INV</p><p className="mt-1 text-xl font-semibold text-amber-100">{deliveriesAwaitingInvoice.length}</p></div>
          </CardContent>
        </Card>}

        {canViewStockDemand && <Card className="gold-border-gradient gap-4 border-0 bg-[#0a0a0c] py-5 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.9)]">
          <CardHeader className="flex flex-row items-start justify-between gap-3 px-5 pt-0">
            <div className="space-y-1">
              <CardDescription className="text-xs font-medium text-neutral-400">
                สินค้าสต็อกหมด / ใกล้หมด และจำนวนรวมจาก QT ที่รออนุมัติเทียบกับสต็อก
              </CardDescription>
              <CardTitle className="text-base font-semibold text-amber-100">
                สินค้าที่กำลังจะหมด
              </CardTitle>
            </div>
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/25 bg-[#14110b] text-amber-300">
              <PackageSearch className="size-5" />
            </div>
          </CardHeader>
          <CardContent className="px-5">
            {shortageItems.length > 0 ? (
              <div className="space-y-2">
                {shortageItems.map((product) => (
                  <div
                    key={product.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/10 bg-[#0f0f13] px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-neutral-100">
                        {product.name}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {product.sku} · {product.requested > 0 ? `QT รออนุมัติ ${product.requested} ${product.unit} · ` : ""}คงเหลือ {product.stock} {product.unit} · จุดสั่งซื้อ {product.minStock} {product.unit}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-1.5">
                      {product.stockStatus === "out_of_stock" && <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/20 bg-rose-400/10 px-2.5 py-1 text-xs font-semibold text-rose-200"><AlertTriangle className="size-3.5" />หมดสต็อก</span>}
                      {product.stockStatus === "low_stock" && <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/20 bg-amber-400/10 px-2.5 py-1 text-xs font-semibold text-amber-200"><AlertTriangle className="size-3.5" />ใกล้หมด</span>}
                      {product.shortage > 0 && <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/20 bg-rose-400/10 px-2.5 py-1 text-xs font-semibold text-rose-200"><AlertTriangle className="size-3.5" />ขาดตาม QT {product.shortage} {product.unit}</span>}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-lg border border-neutral-800 bg-[#0f0f13] px-3 py-4 text-sm text-neutral-400">
                <PackageSearch className="size-5 shrink-0 text-neutral-500" />
                <p>
                  ไม่มีสินค้าหมดสต็อก ใกล้หมด หรือขาดตาม QT ที่รออนุมัติ
                </p>
              </div>
            )}
          </CardContent>
        </Card>}

        {user.role === "stock" && <Card className="gold-border-gradient gap-4 border-0 bg-[#0a0a0c] py-5 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.9)]">
          <CardHeader className="flex flex-row items-start justify-between gap-3 px-5 pt-0">
            <div className="space-y-1"><CardDescription className="text-xs text-neutral-400">เลือกสินค้าและระบุจำนวนที่ตรวจพบเสียหาย</CardDescription><CardTitle className="text-base text-amber-100">ตรวจสอบของชำรุด</CardTitle></div>
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-rose-400/25 bg-rose-400/10 text-rose-300"><PackageX className="size-5" /></div>
          </CardHeader>
          <CardContent className="px-5">
            <form onSubmit={reportDamagedGoods} className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_150px_auto] sm:items-end">
              <label className="text-sm text-neutral-300">1. เลือกสินค้า
                <select required value={damagedProductId} onChange={(event) => { setDamagedProductId(event.target.value); setDamagedMessage("") }} className="mt-1 h-11 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-sm text-neutral-100">
                  <option value="">เลือกสินค้า</option>
                  {products.map((product) => <option key={product.id} value={product.id} disabled={product.stock < 1}>{product.sku} · {product.name} · คงเหลือ {product.stock} {product.unit}</option>)}
                </select>
              </label>
              <div>
                <label className="text-sm text-neutral-300">2. จำนวนชำรุด
                  <input required type="number" min="1" max={selectedDamagedProduct?.stock ?? 0} step="1" value={damagedQuantity} onChange={(event) => { setDamagedQuantity(event.target.value); setDamagedMessage("") }} className="mt-1 h-11 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-sm text-neutral-100" />
                </label>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-neutral-500">คงเหลือ {selectedDamagedProduct?.stock ?? 0} {selectedDamagedProduct?.unit ?? "แพ็ค"}</span>
                  {[1, 5, 10].map((quantity) => <button key={quantity} type="button" disabled={!selectedDamagedProduct || quantity > selectedDamagedProduct.stock} onClick={() => { setDamagedQuantity(String(quantity)); setDamagedMessage("") }} className="rounded-md border border-amber-500/20 px-2.5 py-1 text-xs text-amber-200 disabled:cursor-not-allowed disabled:opacity-35">{quantity}</button>)}
                </div>
              </div>
              <Button type="submit" variant="gold" disabled={!selectedDamagedProduct || selectedDamagedProduct.stock < 1}>บันทึกและตัดสต็อก</Button>
            </form>
            {damagedMessage && <p role="status" className="mt-3 text-sm text-amber-200">{damagedMessage}</p>}
            <p className="mt-2 text-xs text-neutral-500">เลือกสินค้า › ระบุจำนวน › บันทึก ระบบหักจำนวนชำรุดออกจากสต็อกทันที</p>
          </CardContent>
        </Card>}

        {user.role === "admin" && <>
        {/* Month filter bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/15 bg-[#09090c] px-4 py-3">
          <div>
            <p className="text-xs font-medium text-amber-200/90">
              สรุปยอดประจำเดือน
            </p>
            <p className="text-xs text-neutral-400">
              เดือน{currentMonthLabel}
            </p>
          </div>

          <label className="flex items-center gap-2 text-xs text-neutral-300">
            <Calendar className="size-4 text-amber-300" />
            <span className="sr-only">เลือกเดือน</span>
            <select
              aria-label="เลือกเดือน"
              value={selectedMonth}
              onChange={(event) => setSelectedMonth(event.target.value)}
              className="h-9 cursor-pointer rounded-lg border border-amber-500/25 bg-[#0f0f13] px-3 text-xs font-medium text-amber-100 outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-400/20"
            >
              {MONTH_OPTIONS.map((month) => (
                <option key={month.value} value={month.value}>
                  {month.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Monthly summary cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {summaryCards.map((card) => {
            const CardIcon = card.icon
            return (
              <Card
                key={card.key}
                className="gold-border-gradient gap-3 border-0 bg-[#0a0a0c] py-5 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.9)]"
              >
                <CardHeader className="flex flex-row items-start justify-between gap-3 px-5 pt-0">
                  <div className="space-y-1">
                    <CardDescription className="text-xs font-medium text-neutral-400">
                      เดือน{currentMonthLabel}
                    </CardDescription>
                    <CardTitle className="text-base font-semibold text-amber-100">
                      {card.title}
                    </CardTitle>
                  </div>
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/25 bg-[#14110b] text-amber-300">
                    <CardIcon className="size-5" />
                  </div>
                </CardHeader>

                <CardContent className="space-y-1.5 px-5">
                  <p className="text-2xl font-bold tracking-tight text-neutral-500 tabular-nums sm:text-3xl">
                    {summaryValues[card.key].value}
                  </p>
                  <p className="text-xs text-neutral-500">{summaryValues[card.key].caption}</p>
                </CardContent>
              </Card>
            )
          })}
        </div>
        </>}
      </div>
    </TabSectionLayout>
  )
}
