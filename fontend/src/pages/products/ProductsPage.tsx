import { useEffect, useState, type FormEvent } from "react"
import {
  Boxes,
  Minus,
  Package,
  Plus,
  Search,
  Tags,
  X,
} from "lucide-react"

import { TabSectionLayout } from "@/components/layout/TabSectionLayout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  getStockStatus,
  getProductCategories,
  getProducts,
  saveProducts,
  type ProductItem,
  type StockStatus,
} from "@/data/products"
import type { UserAccount } from "@/lib/auth"
import { cn } from "@/lib/utils"
import { recordStockMovement } from "@/data/stockMovements"
import { notifySuccess } from "@/lib/toast"

type StockStatusFilter = "all" | StockStatus

const STOCK_FILTERS: { id: StockStatusFilter; label: string }[] = [
  { id: "all", label: "ทั้งหมด" },
  { id: "in_stock", label: "พร้อมขาย" },
  { id: "low_stock", label: "ใกล้หมด" },
  { id: "out_of_stock", label: "หมดสต็อก" },
]

const STATUS_BADGE: Record<
  StockStatus,
  { label: string; className: string }
> = {
  in_stock: {
    label: "พร้อมขาย",
    className: "border-emerald-500/35 bg-emerald-500/12 text-emerald-300",
  },
  low_stock: {
    label: "ใกล้หมด",
    className: "border-amber-400/40 bg-amber-500/15 text-amber-200",
  },
  out_of_stock: {
    label: "หมดสต็อก",
    className: "border-red-500/40 bg-red-500/12 text-red-300",
  },
}

interface ProductsPageProps {
  user: UserAccount
}

export function ProductsPage({ user }: ProductsPageProps) {
  const [products, setProducts] = useState<ProductItem[]>(getProducts)
  const [productCategories, setProductCategories] = useState<string[]>(getProductCategories)
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("all")
  const [stockFilter, setStockFilter] = useState<StockStatusFilter>("all")
  const [isAddProductOpen, setIsAddProductOpen] = useState(false)
  const [costProductId, setCostProductId] = useState<string | null>(null)
  const [costPriceValue, setCostPriceValue] = useState("")
  const [costPriceError, setCostPriceError] = useState("")
  const [adjustingProductId, setAdjustingProductId] = useState<string | null>(null)
  const [adjustmentType, setAdjustmentType] = useState<"damaged" | "adjustment_out">("damaged")
  const [formError, setFormError] = useState("")
  const [newProduct, setNewProduct] = useState({
    sku: "",
    name: "",
    category: productCategories[0] ?? "",
    price: "",
    costPrice: "",
    stock: "0",
  })

  const canManageStock = user.role === "admin" || user.role === "stock"
  const canAddProduct = user.role === "admin"
  const canSeePrice = user.role !== "stock"

  useEffect(() => {
    const refresh = () => {
      setProducts(getProducts())
      setProductCategories(getProductCategories())
    }
    window.addEventListener("backend-data-loaded", refresh)
    return () => window.removeEventListener("backend-data-loaded", refresh)
  }, [])

  const handleAdjustStock = (productId: string, delta: number) => {
    if (!canManageStock) return
    const product = products.find((item) => item.id === productId)
    if (!product) return
    if (delta < 0) {
      setAdjustingProductId(productId)
      return
    }
    const updated = { ...product, stock: product.stock + delta }
    const next = products.map((item) => item.id === productId ? updated : item)
    setProducts(next)
    saveProducts(next)
    recordStockMovement({ productId, sku: product.sku, productName: product.name, unit: product.unit, quantity: delta, type: "inbound", source: "เพิ่มสต็อกสินค้า", actor: user.username })
    notifySuccess(`เพิ่มสต็อก ${product.name} เรียบร้อยแล้ว`)
  }

  const confirmStockOut = () => {
    if (!canManageStock || !adjustingProductId) return
    const product = products.find((item) => item.id === adjustingProductId)
    if (!product || product.stock <= 0) return
    const next = products.map((item) => item.id === product.id ? { ...item, stock: item.stock - 1 } : item)
    setProducts(next)
    saveProducts(next)
    recordStockMovement({ productId: product.id, sku: product.sku, productName: product.name, unit: product.unit, quantity: 1, type: adjustmentType, source: adjustmentType === "damaged" ? "ปรับสต็อก: ชำรุด" : "ปรับสต็อก: ออกอื่น", actor: user.username })
    notifySuccess(adjustmentType === "damaged" ? `บันทึกสินค้าชำรุด ${product.name} เรียบร้อยแล้ว` : `ปรับลดสต็อก ${product.name} เรียบร้อยแล้ว`)
    setAdjustingProductId(null)
  }

  const openCostEditor = (product: ProductItem) => {
    if (!canAddProduct) return
    setCostProductId(product.id)
    setCostPriceValue(product.costPrice == null ? "" : String(product.costPrice))
    setCostPriceError("")
  }

  const saveCostPrice = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canAddProduct || !costProductId) return
    const costPrice = Number(costPriceValue)
    if (!Number.isFinite(costPrice) || costPrice < 0) {
      setCostPriceError("กรอกราคาต้นทุนเป็นตัวเลขตั้งแต่ 0 ขึ้นไป")
      return
    }
    const next = products.map((item) => item.id === costProductId ? { ...item, costPrice } : item)
    setProducts(next)
    saveProducts(next)
    notifySuccess("บันทึกราคาต้นทุนเรียบร้อยแล้ว")
    setCostProductId(null)
  }

  const handleAddProduct = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canAddProduct) return

    const sku = newProduct.sku.trim().toUpperCase()
    const name = newProduct.name.trim()
    const price = Number(newProduct.price)
    const costPrice = Number(newProduct.costPrice)
    const stock = Number(newProduct.stock)

    if (!sku || !name || !newProduct.category) {
      setFormError("กรุณากรอกข้อมูลสินค้าให้ครบ")
      return
    }
    if (products.some((product) => product.sku.toUpperCase() === sku)) {
      setFormError("รหัสสินค้านี้มีอยู่แล้ว")
      return
    }
    if (!Number.isFinite(price) || price < 0 || !Number.isFinite(costPrice) || costPrice < 0 || !Number.isFinite(stock) || stock < 0) {
      setFormError("ราคาขาย ราคาต้นทุน และจำนวนคงเหลือต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป")
      return
    }

    const createdProduct: ProductItem = {
      id: `product-${Date.now()}`,
      sku,
      name,
      category: newProduct.category,
      price,
      costPrice,
      stock,
      minStock: 0,
      unit: "แพ็ค",
    }
    const nextProducts = [...products, createdProduct]
    setProducts(nextProducts)
    saveProducts(nextProducts)
    if (stock > 0) recordStockMovement({ productId: createdProduct.id, sku, productName: name, unit: createdProduct.unit, quantity: stock, type: "inbound", source: "ยอดตั้งต้นเมื่อเพิ่มสินค้า", actor: user.username })
    notifySuccess("เพิ่มสินค้าเรียบร้อยแล้ว")
    setNewProduct({
      sku: "",
      name: "",
      category: productCategories[0] ?? "",
      price: "",
      costPrice: "",
      stock: "0",
    })
    setFormError("")
    setIsAddProductOpen(false)
  }

  const normalizedQuery = searchQuery.trim().toLowerCase()
  const filteredProducts = products.filter((product) => {
    const matchesSearch =
      !normalizedQuery ||
      product.sku.toLowerCase().includes(normalizedQuery) ||
      product.name.toLowerCase().includes(normalizedQuery) ||
      product.category.toLowerCase().includes(normalizedQuery)

    const matchesCategory =
      selectedCategory === "all" || product.category === selectedCategory

    const status = getStockStatus(product)
    const matchesStock = stockFilter === "all" || status === stockFilter

    return matchesSearch && matchesCategory && matchesStock
  })

  return (
    <TabSectionLayout
      title="สินค้า"
      description="รวมรายการสินค้า หมวดหมู่สินค้า และการจัดการสต็อกไว้ในหน้าเดียว"
      icon={Package}
      user={user}
    >
      <div className="space-y-4 pb-20 sm:pb-0">
        {/* Search, Category & Stock Filter Bar */}
        <div className="flex flex-col gap-3 rounded-xl border border-amber-500/15 bg-[#09090c] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-amber-400/65" />
              <Input
                type="search"
                aria-label="ค้นหาสินค้า"
                placeholder="ค้นหารหัสสินค้า (SKU), ชื่อสินค้า หรือหมวดหมู่..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                className="pl-10"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-xs text-neutral-300">
                <Tags className="size-4 text-amber-300" />
                <span className="sr-only">เลือกหมวดหมู่สินค้า</span>
                <select
                  aria-label="เลือกหมวดหมู่สินค้า"
                  value={selectedCategory}
                  onChange={(event) => setSelectedCategory(event.target.value)}
                  className="h-10 cursor-pointer rounded-lg border border-amber-500/25 bg-[#0f0f13] px-3 text-xs font-medium text-amber-100 outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-400/20"
                >
                  <option value="all">หมวดหมู่ทั้งหมด</option>
                  {productCategories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </label>

              {canManageStock && (
                <span className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 text-xs font-medium text-amber-200">
                  <Boxes className="size-3.5 text-amber-300" />
                  สิทธิ์จัดการสต็อก
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-500/10 pt-3">
            <div
              role="group"
              aria-label="กรองสถานะสต็อก"
              className="flex flex-wrap items-center gap-1.5"
            >
              {STOCK_FILTERS.map((option) => {
                const isActive = stockFilter === option.id
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setStockFilter(option.id)}
                    className={cn(
                      "cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                      isActive
                        ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                        : "border-amber-500/15 bg-[#0f0f13] text-neutral-400 hover:border-amber-400/35 hover:text-neutral-200"
                    )}
                  >
                    {option.label}
                  </button>
                )
              })}
            </div>

            <p className="text-xs text-neutral-400">
              แสดง{" "}
              <span className="font-semibold text-amber-200 tabular-nums">
                {filteredProducts.length}
              </span>{" "}
              จาก{" "}
              <span className="font-semibold text-neutral-200 tabular-nums">
                {products.length}
              </span>{" "}
              รายการ
            </p>
          </div>
        </div>

        {/* Unified Product & Stock Table */}
        <section className="gold-border-gradient overflow-hidden rounded-2xl bg-[#0a0a0c]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-amber-500/15 bg-[#0f0f13] text-amber-200/90">
                  <th className="px-4 py-3 font-semibold">รหัสสินค้า</th>
                  <th className="px-4 py-3 font-semibold">ชื่อสินค้า</th>
                  <th className="px-4 py-3 font-semibold">หมวดหมู่</th>
                  {canSeePrice && <th className="px-4 py-3 text-right font-semibold">ราคา / แพ็ค</th>}
                  {canSeePrice && <th className="px-4 py-3 text-right font-semibold">ต้นทุน / แพ็ค</th>}
                  <th className="px-4 py-3 text-center font-semibold">
                    คงเหลือ (สต็อก)
                  </th>
                  <th className="px-4 py-3 text-center font-semibold">สถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-500/10">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canSeePrice ? 7 : 5}
                      className="px-4 py-14 text-center text-xs text-neutral-500 sm:text-sm"
                    >
                      ไม่พบข้อมูลสินค้าตามเงื่อนไขที่เลือก
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((product) => {
                    const status = getStockStatus(product)
                    const badge = STATUS_BADGE[status]

                    return (
                      <tr
                        key={product.id}
                        className="transition-colors hover:bg-[#111116]"
                      >
                        <td className="px-4 py-3 font-mono text-xs text-amber-300/90">
                          {product.sku}
                        </td>
                        <td className="px-4 py-3 font-medium text-neutral-100">
                          {product.name}
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-md border border-amber-500/15 bg-[#141418] px-2 py-0.5 text-xs text-neutral-300">
                            {product.category}
                          </span>
                        </td>
                        {canSeePrice && <td className="px-4 py-3 text-right font-semibold text-amber-200 tabular-nums">฿{product.price.toLocaleString("th-TH")}</td>}
                        {canSeePrice && <td className="px-4 py-3 text-right font-semibold text-neutral-300 tabular-nums">{product.costPrice == null ? "—" : `฿${product.costPrice.toLocaleString("th-TH", { minimumFractionDigits: 2 })}`}{canAddProduct && <button type="button" onClick={() => openCostEditor(product)} className="ml-2 text-xs font-normal text-amber-200 underline">{product.costPrice == null ? "กำหนด" : "แก้ไข"}</button>}</td>}
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-2">
                            {canManageStock && (
                              <button
                                type="button"
                                onClick={() => handleAdjustStock(product.id, -1)}
                                disabled={product.stock === 0}
                                aria-label={`ลดสต็อก ${product.name}`}
                                className="flex size-7 cursor-pointer items-center justify-center rounded-md border border-amber-500/20 bg-[#121216] text-neutral-300 transition-colors hover:border-amber-400/50 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                <Minus className="size-3.5" />
                              </button>
                            )}
                            <span className="min-w-[68px] text-center font-medium text-neutral-200 tabular-nums">
                              {product.stock} {product.unit}
                            </span>
                            {canManageStock && (
                              <button
                                type="button"
                                onClick={() => handleAdjustStock(product.id, 1)}
                                aria-label={`เพิ่มสต็อก ${product.name}`}
                                className="flex size-7 cursor-pointer items-center justify-center rounded-md border border-amber-500/20 bg-[#121216] text-neutral-300 transition-colors hover:border-amber-400/50 hover:text-amber-200"
                              >
                                <Plus className="size-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span
                            className={cn(
                              "inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                              badge.className
                            )}
                          >
                            {badge.label}
                          </span>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {canAddProduct && (
        <Button
          type="button"
          variant="gold"
          size="lg"
          onClick={() => {
            setFormError("")
            setIsAddProductOpen(true)
          }}
          className="fixed right-5 bottom-5 z-30 h-12 rounded-full px-5 shadow-[0_12px_35px_-10px_rgba(212,175,55,0.7)] sm:right-8 sm:bottom-8"
        >
          <Plus className="size-5" />
          เพิ่มสินค้า
        </Button>
      )}

      {canManageStock && adjustingProductId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAdjustingProductId(null) }}>
          <section role="dialog" aria-modal="true" aria-labelledby="stock-out-title" className="w-full max-w-md rounded-2xl border border-amber-500/25 bg-[#0a0a0c] p-5 shadow-2xl">
            <h2 id="stock-out-title" className="text-lg font-semibold text-amber-100">บันทึกการนำสินค้าออก</h2>
            <p className="mt-1 text-sm text-neutral-400">{products.find((item) => item.id === adjustingProductId)?.name} · จำนวน 1 แพ็ค</p>
            <label className="mt-4 block space-y-1.5 text-sm text-neutral-300">ประเภทการออก
              <select value={adjustmentType} onChange={(event) => setAdjustmentType(event.target.value as "damaged" | "adjustment_out")} className="mt-1 h-11 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-sm text-neutral-100">
                <option value="damaged">ชำรุด</option><option value="adjustment_out">ปรับออกอื่น</option>
              </select>
            </label>
            <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={() => setAdjustingProductId(null)}>ยกเลิก</Button><Button variant="gold" onClick={confirmStockOut}>ยืนยันนำออก</Button></div>
          </section>
        </div>
      )}
      {canAddProduct && costProductId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCostProductId(null) }}>
          <section role="dialog" aria-modal="true" aria-labelledby="cost-price-title" className="w-full max-w-md rounded-2xl border border-amber-500/25 bg-[#0a0a0c] p-5 shadow-2xl">
            <h2 id="cost-price-title" className="text-lg font-semibold text-amber-100">กำหนดราคาต้นทุน</h2>
            <p className="mt-1 text-sm text-neutral-400">{products.find((item) => item.id === costProductId)?.name}</p>
            <form onSubmit={saveCostPrice} className="mt-4 space-y-4">
              <label className="block text-sm text-neutral-300">ราคาต้นทุน / แพ็ค (บาท)<Input required autoFocus type="number" min="0" step="0.01" value={costPriceValue} onChange={(event) => setCostPriceValue(event.target.value)} className="mt-1" /></label>
              {costPriceError && <p role="alert" className="text-sm text-rose-300">{costPriceError}</p>}
              <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setCostProductId(null)}>ยกเลิก</Button><Button type="submit" variant="gold">บันทึกต้นทุน</Button></div>
            </form>
          </section>
        </div>
      )}
      {canAddProduct && isAddProductOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setIsAddProductOpen(false)
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setIsAddProductOpen(false)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-product-title"
            className="gold-border-gradient relative my-auto w-full max-w-lg rounded-2xl bg-[#0a0a0c] p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2
                  id="add-product-title"
                  className="text-lg font-semibold text-amber-100"
                >
                  เพิ่มสินค้า
                </h2>
                <p className="mt-1 text-sm text-neutral-400">
                  เพิ่มข้อมูลสินค้าใหม่ในรายการสินค้า
                </p>
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่างเพิ่มสินค้า"
                onClick={() => setIsAddProductOpen(false)}
                className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-neutral-800 text-neutral-400 transition-colors hover:border-amber-400/40 hover:text-amber-100"
              >
                <X className="size-4" />
              </button>
            </div>

            <form className="space-y-4" onSubmit={handleAddProduct}>
              <label className="block space-y-1.5 text-sm text-neutral-300">
                <span>รหัสสินค้า (SKU)</span>
                <Input
                  autoFocus
                  required
                  value={newProduct.sku}
                  onChange={(event) =>
                    setNewProduct((prev) => ({ ...prev, sku: event.target.value }))
                  }
                  placeholder="เช่น CS-026"
                />
              </label>

              <label className="block space-y-1.5 text-sm text-neutral-300">
                <span>ชื่อสินค้า</span>
                <Input
                  required
                  value={newProduct.name}
                  onChange={(event) =>
                    setNewProduct((prev) => ({ ...prev, name: event.target.value }))
                  }
                  placeholder="ระบุชื่อสินค้า"
                />
              </label>

              <label className="block space-y-1.5 text-sm text-neutral-300">
                <span>หมวดหมู่</span>
                <select
                  required
                  value={newProduct.category}
                  onChange={(event) =>
                    setNewProduct((prev) => ({
                      ...prev,
                      category: event.target.value,
                    }))
                  }
                  className="h-11 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3.5 text-sm text-foreground outline-none focus-visible:border-amber-400/70 focus-visible:ring-2 focus-visible:ring-amber-400/20"
                >
                  {productCategories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="block space-y-1.5 text-sm text-neutral-300">
                  <span>ราคา / แพ็ค (บาท)</span>
                  <Input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={newProduct.price}
                    onChange={(event) =>
                      setNewProduct((prev) => ({
                        ...prev,
                        price: event.target.value,
                      }))
                    }
                    placeholder="0.00"
                  />
                </label>
                <label className="block space-y-1.5 text-sm text-neutral-300">
                  <span>ราคาต้นทุน / แพ็ค (บาท)</span>
                  <Input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={newProduct.costPrice}
                    onChange={(event) => setNewProduct((prev) => ({ ...prev, costPrice: event.target.value }))}
                    placeholder="0.00"
                  />
                </label>
                <label className="block space-y-1.5 text-sm text-neutral-300">
                  <span>จำนวนคงเหลือ (แพ็ค)</span>
                  <Input
                    required
                    type="number"
                    min="0"
                    step="1"
                    value={newProduct.stock}
                    onChange={(event) =>
                      setNewProduct((prev) => ({
                        ...prev,
                        stock: event.target.value,
                      }))
                    }
                  />
                </label>
              </div>

              {formError && (
                <p role="alert" className="text-sm text-rose-300">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2 border-t border-amber-500/10 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsAddProductOpen(false)}
                >
                  ยกเลิก
                </Button>
                <Button type="submit" variant="gold">
                  บันทึกสินค้า
                </Button>
              </div>
            </form>
          </section>
        </div>
      )}
    </TabSectionLayout>
  )
}
