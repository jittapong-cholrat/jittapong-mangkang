import { useEffect, useMemo, useState, type FormEvent } from "react"
import { ClipboardCheck } from "lucide-react"

import { TabSectionLayout } from "@/components/layout/TabSectionLayout"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { loadProducts, getProducts, type ProductItem } from "@/data/products"
import { loadStockMovements, submitStockCount } from "@/data/stockMovements"
import type { UserAccount } from "@/lib/auth"

export function StockCountPage({ user }: { user: UserAccount }) {
  const [products, setProducts] = useState<ProductItem[]>(getProducts)
  const [counts, setCounts] = useState<Record<string, string>>(() => Object.fromEntries(getProducts().map((item) => [item.id, String(item.stock)])))
  const [note, setNote] = useState("")
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const refresh = () => {
      const next = getProducts()
      setProducts(next)
      setCounts(Object.fromEntries(next.map((item) => [item.id, String(item.stock)])))
    }
    window.addEventListener("backend-data-loaded", refresh)
    return () => window.removeEventListener("backend-data-loaded", refresh)
  }, [])

  const variances = useMemo(() => products.map((product) => ({
    product,
    counted: Number(counts[product.id] ?? product.stock),
    difference: Number(counts[product.id] ?? product.stock) - product.stock,
  })).filter((item) => Number.isFinite(item.counted) && item.difference !== 0), [products, counts])

  const saveCount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (products.some((product) => !counts[product.id]?.trim() || !Number.isFinite(Number(counts[product.id])))) {
      setError("กรอกจำนวนตรวจนับให้ครบทุกสินค้า")
      return
    }
    if (!variances.length) {
      setError("จำนวนที่ตรวจนับตรงกับยอดในระบบทั้งหมด ไม่มีรายการให้ปรับ")
      return
    }
    if (products.some((product) => !Number.isInteger(Number(counts[product.id])) || Number(counts[product.id]) < 0)) {
      setError("จำนวนตรวจนับต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป")
      return
    }
    setSaving(true)
    setError("")
    try {
      await submitStockCount(user.username, note.trim() || "ตรวจนับสต็อก", variances.map(({ product, counted }) => ({ productId: product.id, countedStock: counted })))
      const [freshProducts] = await Promise.all([loadProducts(), loadStockMovements()])
      setProducts(freshProducts)
      setCounts(Object.fromEntries(freshProducts.map((item) => [item.id, String(item.stock)])))
      setNote("")
      setError("บันทึกผลตรวจนับและปรับยอดเรียบร้อยแล้ว")
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "บันทึกผลตรวจนับไม่สำเร็จ")
    } finally {
      setSaving(false)
    }
  }

  return <TabSectionLayout parentLabel="สินค้า" title="ตรวจนับและปรับยอดสต็อก" description="กรอกยอดที่นับได้จริง ระบบคำนวณส่วนต่างและบันทึก stock movement ใน transaction เดียว" icon={ClipboardCheck} user={user}>
    <Card className="gold-border-gradient gap-4 border-0 bg-[#0a0a0c] py-5">
      <CardHeader className="px-5 pt-0"><CardDescription className="text-xs text-neutral-400">สินค้าที่ไม่เปลี่ยนแปลงจะไม่สร้าง movement</CardDescription><CardTitle className="text-base text-amber-100">รายการตรวจนับ · ปรับต่าง {variances.length} รายการ</CardTitle></CardHeader>
      <CardContent className="px-5">
        <form onSubmit={saveCount} className="space-y-4">
          <label className="block text-sm text-neutral-300">หมายเหตุการตรวจนับ<input value={note} onChange={(event) => setNote(event.target.value)} maxLength={500} placeholder="เช่น ตรวจนับประจำเดือน" className="mt-1 h-10 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-neutral-100" /></label>
          <div className="overflow-x-auto rounded-xl border border-amber-500/15"><table className="w-full min-w-[640px] text-sm"><thead className="bg-[#111115] text-left text-xs text-amber-200"><tr><th className="px-3 py-3">SKU</th><th className="px-3 py-3">สินค้า</th><th className="px-3 py-3 text-right">ยอดในระบบ</th><th className="px-3 py-3 text-right">ยอดตรวจนับจริง</th><th className="px-3 py-3 text-right">ส่วนต่าง</th></tr></thead><tbody className="divide-y divide-amber-500/10">{products.map((product) => { const count = Number(counts[product.id] ?? product.stock); const diff = count - product.stock; return <tr key={product.id}><td className="px-3 py-2 font-mono text-amber-300">{product.sku}</td><td className="px-3 py-2 text-neutral-200">{product.name}</td><td className="px-3 py-2 text-right text-neutral-300">{product.stock} {product.unit}</td><td className="px-3 py-2 text-right"><input aria-label={`ยอดตรวจนับ ${product.name}`} type="number" min="0" step="1" value={counts[product.id] ?? String(product.stock)} onChange={(event) => setCounts((current) => ({ ...current, [product.id]: event.target.value }))} className="h-9 w-28 rounded-md border border-amber-500/20 bg-[#070709] px-2 text-right text-neutral-100" /></td><td className={`px-3 py-2 text-right font-semibold ${diff ? diff > 0 ? "text-emerald-300" : "text-rose-300" : "text-neutral-500"}`}>{diff > 0 ? "+" : ""}{Number.isFinite(diff) ? diff : "—"}</td></tr>})}</tbody></table></div>
          <div className="flex flex-wrap items-center justify-between gap-3"><p role="status" className="text-sm text-amber-200">{error}</p><Button type="submit" variant="gold" disabled={saving || !products.length}>{saving ? "กำลังบันทึก…" : "บันทึกผลตรวจนับ"}</Button></div>
        </form>
      </CardContent>
    </Card>
  </TabSectionLayout>
}
