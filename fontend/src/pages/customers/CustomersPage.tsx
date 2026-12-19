import { useEffect, useMemo, useState, type FormEvent } from "react"
import { Pencil, Plus, Search, Trash2, Users, X } from "lucide-react"

import { TabSectionLayout } from "@/components/layout/TabSectionLayout"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  getCustomers,
  saveCustomers,
  type CustomerRecord,
  type CustomerType,
} from "@/data/customers"
import type { UserAccount } from "@/lib/auth"
import { cn } from "@/lib/utils"
import { notifySuccess } from "@/lib/toast"

type CustomerTypeFilter = "all" | CustomerType

const FILTER_OPTIONS: { id: CustomerTypeFilter; label: string }[] = [
  { id: "all", label: "ทั้งหมด" },
  { id: "general", label: "ลูกค้าทั่วไป" },
  { id: "corporate", label: "ลูกค้าองค์กร" },
]

const EMPTY_CUSTOMER = {
  type: "general" as CustomerType,
  name: "",
  taxId: "",
  contactName: "",
  phone: "",
  email: "",
  billingAddress: "",
  shippingAddress: "",
}

interface CustomersPageProps {
  user: UserAccount
}

export function CustomersPage({ user }: CustomersPageProps) {
  const [customers, setCustomers] = useState<CustomerRecord[]>(getCustomers)
  useEffect(() => {
    const refresh = () => setCustomers(getCustomers())
    window.addEventListener("backend-data-loaded", refresh)
    return () => window.removeEventListener("backend-data-loaded", refresh)
  }, [])
  const [searchQuery, setSearchQuery] = useState("")
  const [typeFilter, setTypeFilter] = useState<CustomerTypeFilter>("all")
  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false)
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null)
  const [newCustomer, setNewCustomer] = useState(EMPTY_CUSTOMER)
  const [formError, setFormError] = useState("")
  const canAddOrEditCustomers = user.role === "admin" || user.role === "sale"
  const canDeleteCustomers = user.role === "admin"

  const filteredCustomers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    return customers.filter((customer) => {
      const matchesQuery =
        !query ||
        [
          customer.customerCode,
          customer.name,
          customer.contactName,
          customer.phone,
          customer.email,
          customer.taxId,
        ].some((value) => value.toLowerCase().includes(query))
      return matchesQuery && (typeFilter === "all" || customer.type === typeFilter)
    })
  }, [customers, searchQuery, typeFilter])

  const openAddCustomer = () => {
    setEditingCustomerId(null)
    setNewCustomer(EMPTY_CUSTOMER)
    setFormError("")
    setIsAddCustomerOpen(true)
  }

  const openEditCustomer = (customer: CustomerRecord) => {
    setEditingCustomerId(customer.id)
    setNewCustomer({
      type: customer.type,
      name: customer.name,
      taxId: customer.taxId,
      contactName: customer.contactName,
      phone: customer.phone,
      email: customer.email,
      billingAddress: customer.billingAddress,
      shippingAddress: customer.shippingAddress,
    })
    setFormError("")
    setIsAddCustomerOpen(true)
  }

  const handleSaveCustomer = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canAddOrEditCustomers) return

    const name = newCustomer.name.trim()
    const phone = newCustomer.phone.trim()
    const billingAddress = newCustomer.billingAddress.trim()
    if (!name || !phone || !billingAddress) {
      setFormError("กรุณากรอกชื่อลูกค้า เบอร์ติดต่อ และที่อยู่ออกเอกสาร")
      return
    }

    const existingCustomer = customers.find(
      (customer) => customer.id === editingCustomerId
    )
    const id = existingCustomer?.id ?? crypto.randomUUID()
    const customer: CustomerRecord = {
      id,
      customerCode:
        existingCustomer?.customerCode ?? `CUS-${id.slice(0, 8).toUpperCase()}`,
      type: newCustomer.type,
      name,
      taxId: newCustomer.taxId.trim(),
      contactName: newCustomer.contactName.trim(),
      phone,
      email: newCustomer.email.trim(),
      billingAddress,
      shippingAddress: newCustomer.shippingAddress.trim(),
    }
    const nextCustomers = existingCustomer
      ? customers.map((item) => (item.id === id ? customer : item))
      : [...customers, customer]
    setCustomers(nextCustomers)
    saveCustomers(nextCustomers)
    notifySuccess(existingCustomer ? "แก้ไขข้อมูลลูกค้าเรียบร้อยแล้ว" : "เพิ่มข้อมูลลูกค้าเรียบร้อยแล้ว")
    setNewCustomer(EMPTY_CUSTOMER)
    setEditingCustomerId(null)
    setFormError("")
    setIsAddCustomerOpen(false)
  }

  const handleDeleteCustomer = (customer: CustomerRecord) => {
    if (!canDeleteCustomers) return
    if (!window.confirm(`ยืนยันลบข้อมูลลูกค้า “${customer.name}” หรือไม่?`)) return

    const nextCustomers = customers.filter((item) => item.id !== customer.id)
    setCustomers(nextCustomers)
    saveCustomers(nextCustomers)
    notifySuccess("ลบข้อมูลลูกค้าเรียบร้อยแล้ว")
  }

  return (
    <TabSectionLayout
      title="ข้อมูลลูกค้า"
      description="ข้อมูลสำหรับติดต่อ ออกเอกสาร และจัดส่งสินค้า"
      icon={Users}
      user={user}
    >
      <div className="space-y-4 pb-20 sm:pb-0">
        <div className="flex flex-col gap-3 rounded-xl border border-amber-500/15 bg-[#09090c] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-amber-400/65" />
            <Input
              type="search"
              aria-label="ค้นหาข้อมูลลูกค้า"
              placeholder="ค้นหาชื่อ ผู้ติดต่อ เบอร์โทร อีเมล หรือเลขผู้เสียภาษี..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="pl-10"
            />
          </div>

          <div
            role="group"
            aria-label="กรองประเภทลูกค้า"
            className="flex flex-wrap items-center gap-1.5"
          >
            {FILTER_OPTIONS.map((option) => {
              const isActive = typeFilter === option.id
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setTypeFilter(option.id)}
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
        </div>

        <section className="gold-border-gradient overflow-hidden rounded-2xl bg-[#0a0a0c]">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-amber-500/15 bg-[#0f0f13] text-amber-200/90">
                  <th className="px-4 py-3 font-semibold">รหัสลูกค้า</th>
                  <th className="px-4 py-3 font-semibold">ชื่อลูกค้า / องค์กร</th>
                  <th className="px-4 py-3 font-semibold">ประเภท</th>
                  <th className="px-4 py-3 font-semibold">ผู้ติดต่อ</th>
                  <th className="px-4 py-3 font-semibold">โทรศัพท์ / อีเมล</th>
                  <th className="px-4 py-3 font-semibold">เลขผู้เสียภาษี</th>
                  <th className="px-4 py-3 font-semibold">ที่อยู่ออกเอกสาร</th>
                  <th className="px-4 py-3 font-semibold">ที่อยู่จัดส่ง</th>
                  {canAddOrEditCustomers && (
                    <th className="px-4 py-3 text-right font-semibold">จัดการ</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-500/10">
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canAddOrEditCustomers ? 9 : 8}
                      className="px-4 py-14 text-center text-xs text-neutral-500 sm:text-sm"
                    >
                      {customers.length === 0
                        ? "ยังไม่มีข้อมูลลูกค้า"
                        : "ไม่พบข้อมูลลูกค้าตามเงื่อนไขที่เลือก"}
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((customer) => (
                    <tr key={customer.id} className="align-top hover:bg-[#111116]">
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-amber-300/90">
                        {customer.customerCode}
                      </td>
                      <td className="max-w-64 px-4 py-3 font-medium text-neutral-100">
                        {customer.name}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-neutral-300">
                        {customer.type === "corporate" ? "ลูกค้าองค์กร" : "ลูกค้าทั่วไป"}
                      </td>
                      <td className="px-4 py-3 text-neutral-300">
                        {customer.contactName || "—"}
                      </td>
                      <td className="px-4 py-3 text-neutral-300">
                        <div>{customer.phone}</div>
                        {customer.email && (
                          <div className="mt-1 text-xs text-neutral-500">
                            {customer.email}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-neutral-300">
                        {customer.taxId || "—"}
                      </td>
                      <td className="max-w-64 whitespace-pre-line px-4 py-3 text-neutral-300">
                        {customer.billingAddress}
                      </td>
                      <td className="max-w-64 whitespace-pre-line px-4 py-3 text-neutral-300">
                        {customer.shippingAddress || "—"}
                      </td>
                      {canAddOrEditCustomers && (
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`แก้ไขข้อมูลลูกค้า ${customer.name}`}
                              onClick={() => openEditCustomer(customer)}
                              className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border border-amber-500/20 text-amber-200 transition-colors hover:border-amber-400/50 hover:bg-amber-500/10"
                            >
                              <Pencil className="size-4" />
                            </button>
                            {canDeleteCustomers && (
                              <button
                                type="button"
                                aria-label={`ลบข้อมูลลูกค้า ${customer.name}`}
                                onClick={() => handleDeleteCustomer(customer)}
                                className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border border-rose-500/20 text-rose-300 transition-colors hover:border-rose-400/50 hover:bg-rose-500/10"
                              >
                                <Trash2 className="size-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {canAddOrEditCustomers && (
        <Button
          type="button"
          variant="gold"
          size="lg"
          onClick={() => {
            openAddCustomer()
          }}
          className="fixed right-5 bottom-5 z-30 h-12 rounded-full px-5 shadow-[0_12px_35px_-10px_rgba(212,175,55,0.7)] sm:right-8 sm:bottom-8"
        >
          <Plus className="size-5" />
          เพิ่มลูกค้า
        </Button>
      )}

      {canAddOrEditCustomers && isAddCustomerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsAddCustomerOpen(false)
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setIsAddCustomerOpen(false)
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-customer-title"
            className="gold-border-gradient relative my-auto w-full max-w-2xl rounded-2xl bg-[#0a0a0c] p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <h2 id="add-customer-title" className="text-lg font-semibold text-amber-100">
                  {editingCustomerId ? "แก้ไขข้อมูลลูกค้า" : "เพิ่มข้อมูลลูกค้า"}
                </h2>
                <p className="mt-1 text-sm text-neutral-400">
                  ข้อมูลติดต่อและที่อยู่ที่ใช้กับเอกสารและการจัดส่ง
                </p>
              </div>
              <button
                type="button"
                aria-label="ปิดหน้าต่างเพิ่มลูกค้า"
                onClick={() => setIsAddCustomerOpen(false)}
                className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-neutral-800 text-neutral-400 transition-colors hover:border-amber-400/40 hover:text-amber-100"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCustomer} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-1.5 text-sm text-neutral-300">
                  <span>ประเภทลูกค้า</span>
                  <select
                    value={newCustomer.type}
                    onChange={(event) =>
                      setNewCustomer((prev) => ({
                        ...prev,
                        type: event.target.value as CustomerType,
                      }))
                    }
                    className="h-11 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3.5 text-sm text-foreground outline-none focus-visible:border-amber-400/70 focus-visible:ring-2 focus-visible:ring-amber-400/20"
                  >
                    <option value="general">ลูกค้าทั่วไป</option>
                    <option value="corporate">ลูกค้าองค์กร</option>
                  </select>
                </label>
                <label className="block space-y-1.5 text-sm text-neutral-300">
                  <span>ชื่อลูกค้า / ชื่อองค์กร *</span>
                  <Input
                    required
                    autoFocus
                    value={newCustomer.name}
                    onChange={(event) =>
                      setNewCustomer((prev) => ({ ...prev, name: event.target.value }))
                    }
                    placeholder="ชื่อที่ใช้ในเอกสาร"
                  />
                </label>
                <label className="block space-y-1.5 text-sm text-neutral-300">
                  <span>เบอร์ติดต่อ *</span>
                  <Input
                    required
                    type="tel"
                    autoComplete="tel"
                    value={newCustomer.phone}
                    onChange={(event) =>
                      setNewCustomer((prev) => ({ ...prev, phone: event.target.value }))
                    }
                    placeholder="เบอร์โทรศัพท์"
                  />
                </label>
                <label className="block space-y-1.5 text-sm text-neutral-300">
                  <span>อีเมล</span>
                  <Input
                    type="email"
                    autoComplete="email"
                    value={newCustomer.email}
                    onChange={(event) =>
                      setNewCustomer((prev) => ({ ...prev, email: event.target.value }))
                    }
                    placeholder="name@example.com"
                  />
                </label>
                <label className="block space-y-1.5 text-sm text-neutral-300">
                  <span>เลขประจำตัวผู้เสียภาษี</span>
                  <Input
                    inputMode="numeric"
                    value={newCustomer.taxId}
                    onChange={(event) =>
                      setNewCustomer((prev) => ({ ...prev, taxId: event.target.value }))
                    }
                    placeholder="ถ้ามี"
                  />
                </label>
                <label className="block space-y-1.5 text-sm text-neutral-300">
                  <span>ชื่อผู้ติดต่อ</span>
                  <Input
                    autoComplete="name"
                    value={newCustomer.contactName}
                    onChange={(event) =>
                      setNewCustomer((prev) => ({
                        ...prev,
                        contactName: event.target.value,
                      }))
                    }
                    placeholder="ชื่อผู้ประสานงาน (ถ้ามี)"
                  />
                </label>
                <label className="block space-y-1.5 text-sm text-neutral-300 sm:col-span-2">
                  <span>ที่อยู่ออกเอกสาร *</span>
                  <textarea
                    required
                    autoComplete="street-address"
                    rows={3}
                    value={newCustomer.billingAddress}
                    onChange={(event) =>
                      setNewCustomer((prev) => ({
                        ...prev,
                        billingAddress: event.target.value,
                      }))
                    }
                    placeholder="บ้านเลขที่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด และรหัสไปรษณีย์"
                    className="w-full resize-y rounded-lg border border-amber-500/20 bg-[#070709] px-3.5 py-3 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 focus-visible:border-amber-400/70 focus-visible:ring-2 focus-visible:ring-amber-400/20"
                  />
                </label>
                <label className="block space-y-1.5 text-sm text-neutral-300 sm:col-span-2">
                  <span>ที่อยู่จัดส่ง (ถ้าต่างจากที่อยู่ออกเอกสาร)</span>
                  <textarea
                    rows={3}
                    value={newCustomer.shippingAddress}
                    onChange={(event) =>
                      setNewCustomer((prev) => ({
                        ...prev,
                        shippingAddress: event.target.value,
                      }))
                    }
                    placeholder="เว้นว่างได้ หากไม่มีที่อยู่จัดส่งแยก"
                    className="w-full resize-y rounded-lg border border-amber-500/20 bg-[#070709] px-3.5 py-3 text-sm text-foreground outline-none placeholder:text-muted-foreground/70 focus-visible:border-amber-400/70 focus-visible:ring-2 focus-visible:ring-amber-400/20"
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
                  onClick={() => {
                    setIsAddCustomerOpen(false)
                    setEditingCustomerId(null)
                    setNewCustomer(EMPTY_CUSTOMER)
                  }}
                >
                  ยกเลิก
                </Button>
                <Button type="submit" variant="gold">
                  {editingCustomerId ? "บันทึกการแก้ไข" : "บันทึกข้อมูลลูกค้า"}
                </Button>
              </div>
            </form>
          </section>
        </div>
      )}
    </TabSectionLayout>
  )
}
