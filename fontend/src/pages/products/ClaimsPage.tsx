import { useMemo, useState, type FormEvent } from "react"
import { BadgeAlert, CheckCircle2, ClipboardList } from "lucide-react"

import { TabSectionLayout } from "@/components/layout/TabSectionLayout"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getProducts } from "@/data/products"
import { useDocumentStore } from "@/hooks/useDocumentStore"
import type { ClaimRecord, ClaimStatus } from "@/data/documents"
import type { UserAccount } from "@/lib/auth"

const STATUS_LABEL: Record<ClaimStatus, string> = { pending: "รอดำเนินการ", submitted: "ส่งเคลมแล้ว", resolved: "ปิดเคลมแล้ว", rejected: "ไม่อนุมัติ" }

export function ClaimsPage({ user }: { user: UserAccount }) {
  const [store, persist] = useDocumentStore()
  const canManage = user.role === "admin" || user.role === "stock"
  const products = getProducts()
  const [supplier, setSupplier] = useState("")
  const [productId, setProductId] = useState(products[0]?.id ?? "")
  const [quantity, setQuantity] = useState("1")
  const [issue, setIssue] = useState("")
  const [note, setNote] = useState("")
  const [message, setMessage] = useState("")
  const selectedProduct = products.find((item) => item.id === productId)
  const counts = useMemo(() => ({
    pending: store.claims.filter((item) => item.status === "pending").length,
    submitted: store.claims.filter((item) => item.status === "submitted").length,
    closed: store.claims.filter((item) => item.status === "resolved" || item.status === "rejected").length,
  }), [store.claims])

  const addClaim = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedProduct || !supplier.trim() || !issue.trim() || Number(quantity) <= 0) return
    const now = new Date().toISOString()
    const id = crypto.randomUUID()
    const claim: ClaimRecord = {
      id,
      claimNumber: `CLM-${now.slice(0, 10).replaceAll("-", "")}-${id.slice(0, 5).toUpperCase()}`,
      supplierName: supplier.trim(), productId, sku: selectedProduct.sku,
      productName: selectedProduct.name, quantity: Number(quantity), issue: issue.trim(),
      status: "pending", createdAt: now, updatedAt: now, note: note.trim() || undefined,
    }
    persist({ ...store, claims: [claim, ...store.claims] })
    setSupplier(""); setQuantity("1"); setIssue(""); setNote("")
    setMessage(`บันทึกเคลม ${claim.claimNumber} แล้ว`)
  }

  const changeStatus = (claim: ClaimRecord, status: ClaimStatus) => {
    const updated = store.claims.map((item) => item.id === claim.id ? { ...item, status, updatedAt: new Date().toISOString() } : item)
    persist({ ...store, claims: updated })
  }

  return <TabSectionLayout parentLabel="สินค้า" title="ติดตามการเคลมสินค้า" description="บันทึกปัญหาสินค้ากับผู้ขาย ติดตามสถานะ และดูภาพรวมรายการเคลม" icon={BadgeAlert} user={user}>
    <div className="grid gap-3 sm:grid-cols-3">
      {[["รอดำเนินการ", counts.pending], ["ส่งเคลมแล้ว", counts.submitted], ["ปิดเคลมแล้ว", counts.closed]].map(([label, value]) => <Card key={String(label)} className="border-amber-500/15 bg-[#0a0a0c] py-4"><CardHeader className="px-4 py-0"><CardDescription>{label}</CardDescription><CardTitle className="text-2xl text-amber-100">{value}</CardTitle></CardHeader></Card>)}
    </div>
    <Card className="gold-border-gradient gap-4 border-0 bg-[#0a0a0c] py-5"><CardHeader className="px-5 pt-0"><CardTitle className="flex items-center gap-2 text-base text-amber-100"><ClipboardList className="size-4" />บันทึกเคลมใหม่</CardTitle><CardDescription>บันทึกข้อมูลใน DocumentStore บนฐานข้อมูล</CardDescription></CardHeader><CardContent className="px-5"><form onSubmit={addClaim} className="grid gap-3 md:grid-cols-2">
      <label className="text-sm text-neutral-300">ผู้ขาย / Supplier<input required maxLength={200} value={supplier} onChange={(event) => setSupplier(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-neutral-100" /></label>
      <label className="text-sm text-neutral-300">สินค้า<select value={productId} onChange={(event) => setProductId(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-neutral-100">{products.map((item) => <option key={item.id} value={item.id}>{item.sku} · {item.name}</option>)}</select></label>
      <label className="text-sm text-neutral-300">จำนวน<input required type="number" min="0.001" step="0.001" value={quantity} onChange={(event) => setQuantity(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-neutral-100" /></label>
      <label className="text-sm text-neutral-300">รายละเอียดปัญหา<input required maxLength={500} value={issue} onChange={(event) => setIssue(event.target.value)} placeholder="เช่น สินค้าเสียหาย / ส่งผิดรุ่น" className="mt-1 h-10 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3 text-neutral-100" /></label>
      <label className="text-sm text-neutral-300 md:col-span-2">หมายเหตุเพิ่มเติม<textarea maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} className="mt-1 min-h-20 w-full rounded-lg border border-amber-500/20 bg-[#070709] p-3 text-neutral-100" /></label>
      <div className="flex items-center justify-between gap-3 md:col-span-2"><p role="status" className="text-sm text-emerald-300">{message}</p><Button type="submit" variant="gold" disabled={!canManage || !products.length}>บันทึกเคลม</Button></div>
    </form></CardContent></Card>
    <Card className="border-amber-500/15 bg-[#0a0a0c] py-5"><CardHeader className="px-5 pt-0"><CardTitle className="text-base text-amber-100">รายการเคลมทั้งหมด ({store.claims.length})</CardTitle></CardHeader><CardContent className="overflow-x-auto px-5"><table className="w-full min-w-[900px] text-sm"><thead className="bg-[#111115] text-left text-xs text-amber-200"><tr><th className="px-3 py-3">เลขที่เคลม</th><th className="px-3 py-3">ผู้ขาย / รายการ</th><th className="px-3 py-3">ปัญหา</th><th className="px-3 py-3 text-right">จำนวน</th><th className="px-3 py-3">วันที่</th><th className="px-3 py-3">สถานะ</th><th className="px-3 py-3">ปรับสถานะ</th></tr></thead><tbody className="divide-y divide-amber-500/10">{store.claims.map((claim) => <tr key={claim.id} className="text-neutral-200"><td className="px-3 py-3 font-mono text-amber-300">{claim.claimNumber}</td><td className="px-3 py-3">{claim.supplierName}<span className="block text-xs text-neutral-500">{claim.sku} · {claim.productName}</span></td><td className="px-3 py-3">{claim.issue}</td><td className="px-3 py-3 text-right">{claim.quantity}</td><td className="px-3 py-3">{new Date(claim.createdAt).toLocaleDateString("th-TH")}</td><td className="px-3 py-3"><span className="inline-flex items-center gap-1"><CheckCircle2 className="size-3.5" />{STATUS_LABEL[claim.status]}</span></td><td className="px-3 py-3"><select aria-label={`สถานะ ${claim.claimNumber}`} value={claim.status} onChange={(event) => changeStatus(claim, event.target.value as ClaimStatus)} className="h-9 rounded-md border border-amber-500/20 bg-[#070709] px-2 text-xs text-neutral-100">{Object.entries(STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></td></tr>)}{!store.claims.length && <tr><td colSpan={7} className="px-3 py-8 text-center text-neutral-500">ยังไม่มีรายการเคลม</td></tr>}</tbody></table></CardContent></Card>
  </TabSectionLayout>
}
