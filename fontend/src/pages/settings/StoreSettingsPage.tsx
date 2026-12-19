import { useEffect, useState, type FormEvent } from "react"
import { CircleUserRound, Plus, Settings, Trash2 } from "lucide-react"

import { TabSectionLayout } from "@/components/layout/TabSectionLayout"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { getProductCategories, saveProductCategories } from "@/data/products"
import { notifySuccess } from "@/lib/toast"
import {
  getAccounts,
  ROLE_LABELS,
  saveAccounts,
  type UserAccount,
  type UserRole,
} from "@/lib/auth"

const USER_ROLES: UserRole[] = ["admin", "sale", "stock", "account"]

interface StoreSettingsPageProps {
  user: UserAccount
}

export function StoreSettingsPage({ user }: StoreSettingsPageProps) {
  const [accounts, setAccounts] = useState<UserAccount[]>(getAccounts)
  const [categories, setCategories] = useState<string[]>(getProductCategories)
  const [newAccount, setNewAccount] = useState({
    username: "",
    displayName: "",
    password: "",
    role: "" as UserRole | "",
  })
  const [newCategory, setNewCategory] = useState("")
  const [accountError, setAccountError] = useState("")
  const [categoryError, setCategoryError] = useState("")

  useEffect(() => {
    const refresh = () => {
      setCategories(getProductCategories())
      setAccounts(getAccounts())
    }
    window.addEventListener("backend-data-loaded", refresh)
    return () => window.removeEventListener("backend-data-loaded", refresh)
  }, [])

  const handleAddAccount = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const username = newAccount.username.trim().toLowerCase()
    const displayName = newAccount.displayName.trim()

    if (!username || !displayName || !newAccount.password || !newAccount.role) {
      setAccountError("กรุณากรอกข้อมูลบัญชีและกำหนดบทบาทให้ครบ")
      return
    }
    if (newAccount.password.length < 6) {
      setAccountError("รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร")
      return
    }
    if (accounts.some((account) => account.username.toLowerCase() === username)) {
      setAccountError("ชื่อผู้ใช้นี้มีอยู่แล้ว")
      return
    }

    const nextAccounts: UserAccount[] = [
      ...accounts,
      {
        username,
        displayName,
        password: newAccount.password,
        role: newAccount.role,
      },
    ]
    setAccounts(nextAccounts)
    saveAccounts(nextAccounts)
    notifySuccess("เพิ่มบัญชีผู้ใช้เรียบร้อยแล้ว")
    setNewAccount({ username: "", displayName: "", password: "", role: "" })
    setAccountError("")
  }

  const handleRemoveAccount = (account: UserAccount) => {
    if (account.username === user.username) return
    if (
      account.role === "admin" &&
      accounts.filter((item) => item.role === "admin").length <= 1
    ) {
      return
    }
    if (!window.confirm(`ยืนยันลบบัญชี ${account.username} หรือไม่?`)) return

    const nextAccounts = accounts.filter(
      (item) => item.username !== account.username
    )
    setAccounts(nextAccounts)
    saveAccounts(nextAccounts)
    notifySuccess("ลบบัญชีผู้ใช้เรียบร้อยแล้ว")
  }

  const handleAddCategory = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const category = newCategory.trim()
    if (!category) {
      setCategoryError("กรุณาระบุชื่อหมวดสินค้า")
      return
    }
    if (categories.some((item) => item.toLowerCase() === category.toLowerCase())) {
      setCategoryError("หมวดสินค้านี้มีอยู่แล้ว")
      return
    }

    const nextCategories = [...categories, category]
    setCategories(nextCategories)
    saveProductCategories(nextCategories)
    notifySuccess("เพิ่มหมวดสินค้าเรียบร้อยแล้ว")
    setNewCategory("")
    setCategoryError("")
  }

  return (
    <TabSectionLayout
      title="ตั้งค่าร้าน"
      description="จัดการบัญชีผู้ใช้ บทบาท และหมวดสินค้า"
      icon={Settings}
      user={user}
    >
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
        <Card className="gold-border-gradient gap-5 border-0 bg-[#0a0a0c] py-5 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.9)]">
          <CardHeader className="px-5 pt-0">
            <CardTitle className="flex items-center gap-2 text-base text-amber-100">
              <CircleUserRound className="size-5 text-amber-300" />
              บัญชีผู้ใช้และบทบาท
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5 px-5">
            <form onSubmit={handleAddAccount} className="grid gap-3 sm:grid-cols-2">
              <Input
                required
                aria-label="ชื่อผู้ใช้ใหม่"
                autoComplete="off"
                placeholder="ชื่อผู้ใช้"
                value={newAccount.username}
                onChange={(event) =>
                  setNewAccount((prev) => ({ ...prev, username: event.target.value }))
                }
              />
              <Input
                required
                aria-label="ชื่อแสดงผล"
                placeholder="ชื่อที่แสดง"
                value={newAccount.displayName}
                onChange={(event) =>
                  setNewAccount((prev) => ({ ...prev, displayName: event.target.value }))
                }
              />
              <Input
                required
                aria-label="รหัสผ่านใหม่"
                type="password"
                autoComplete="new-password"
                minLength={6}
                placeholder="รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)"
                value={newAccount.password}
                onChange={(event) =>
                  setNewAccount((prev) => ({ ...prev, password: event.target.value }))
                }
              />
              <select
                required
                aria-label="กำหนดบทบาท"
                value={newAccount.role}
                onChange={(event) =>
                  setNewAccount((prev) => ({
                    ...prev,
                    role: event.target.value as UserRole | "",
                  }))
                }
                className="h-11 w-full rounded-lg border border-amber-500/20 bg-[#070709] px-3.5 text-sm text-foreground outline-none focus-visible:border-amber-400/70 focus-visible:ring-2 focus-visible:ring-amber-400/20"
              >
                <option value="">เลือกบทบาท</option>
                {USER_ROLES.map((role) => (
                  <option key={role} value={role}>
                    {ROLE_LABELS[role]}
                  </option>
                ))}
              </select>
              {accountError && (
                <p role="alert" className="text-sm text-rose-300 sm:col-span-2">
                  {accountError}
                </p>
              )}
              <div className="sm:col-span-2 sm:justify-self-end">
                <Button type="submit" variant="gold">
                  <Plus className="size-4" />
                  เพิ่มบัญชีผู้ใช้
                </Button>
              </div>
            </form>

            <div className="overflow-x-auto rounded-xl border border-amber-500/12">
              <table className="w-full min-w-[480px] text-left text-sm">
                <thead className="bg-[#111115] text-xs text-amber-200/80">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">บัญชี</th>
                    <th className="px-3 py-2.5 font-medium">บทบาท</th>
                    <th className="px-3 py-2.5 text-right font-medium">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-amber-500/10">
                  {accounts.map((account) => {
                    const isCurrentUser = account.username === user.username
                    const isLastAdmin =
                      account.role === "admin" &&
                      accounts.filter((item) => item.role === "admin").length <= 1
                    const cannotRemove = isCurrentUser || isLastAdmin

                    return (
                      <tr key={account.username}>
                        <td className="px-3 py-3">
                          <p className="font-medium text-neutral-100">
                            {account.displayName}
                            {isCurrentUser && (
                              <span className="ml-2 text-[10px] text-amber-300">คุณ</span>
                            )}
                          </p>
                          <p className="text-xs text-neutral-500">{account.username}</p>
                        </td>
                        <td className="px-3 py-3 text-neutral-300">
                          {ROLE_LABELS[account.role]}
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            disabled={cannotRemove}
                            title={
                              isCurrentUser
                                ? "ไม่สามารถลบบัญชีที่กำลังใช้งานได้"
                                : isLastAdmin
                                  ? "ต้องเหลือบัญชีแอดมินอย่างน้อยหนึ่งบัญชี"
                                  : "ลบบัญชีผู้ใช้"
                            }
                            aria-label={`ลบบัญชี ${account.username}`}
                            onClick={() => handleRemoveAccount(account)}
                            className="inline-flex size-9 cursor-pointer items-center justify-center rounded-lg border border-rose-500/20 text-rose-300 transition-colors hover:border-rose-400/50 hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-neutral-500">
              บัญชีที่กำลังใช้งานและบัญชีแอดมินคนสุดท้ายไม่สามารถลบได้
            </p>
          </CardContent>
        </Card>

        <Card className="gold-border-gradient gap-5 border-0 bg-[#0a0a0c] py-5 shadow-[0_20px_50px_-24px_rgba(0,0,0,0.9)]">
          <CardHeader className="px-5 pt-0">
            <CardTitle className="text-base text-amber-100">
              หมวดสินค้า
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 px-5">
            <form onSubmit={handleAddCategory} className="flex gap-2">
              <Input
                required
                aria-label="ชื่อหมวดสินค้าใหม่"
                placeholder="ชื่อหมวดสินค้าใหม่"
                value={newCategory}
                onChange={(event) => setNewCategory(event.target.value)}
              />
              <Button type="submit" variant="gold" aria-label="เพิ่มหมวดสินค้า">
                <Plus className="size-4" />
                เพิ่ม
              </Button>
            </form>
            {categoryError && (
              <p role="alert" className="text-sm text-rose-300">
                {categoryError}
              </p>
            )}
            <ul className="space-y-2">
              {categories.map((category) => (
                <li
                  key={category}
                  className="flex items-center justify-between rounded-lg border border-amber-500/10 bg-[#0f0f13] px-3 py-2.5 text-sm text-neutral-200"
                >
                  <span>{category}</span>
                  <span className="text-xs text-neutral-500">ใช้งาน</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-neutral-500">
              หมวดใหม่จะเลือกได้ในตัวกรองและแบบฟอร์มเพิ่มสินค้า
            </p>
          </CardContent>
        </Card>
      </div>
    </TabSectionLayout>
  )
}
