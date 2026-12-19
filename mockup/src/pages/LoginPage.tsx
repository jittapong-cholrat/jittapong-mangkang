import { useState, type FormEvent } from "react"
import {
  AlertCircle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  Lock,
  Package,
  ShieldCheck,
  Store,
  User,
} from "lucide-react"

import { BrandEmblem } from "@/components/BrandEmblem"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  authenticateUser,
  type UserAccount,
  type UserRole,
} from "@/lib/auth"
import { cn } from "@/lib/utils"

const ROLE_OPTIONS: {
  id: UserRole
  label: string
  subtitle: string
  icon: typeof ShieldCheck
}[] = [
  {
    id: "admin",
    label: "Admin",
    subtitle: "ผู้ดูแลระบบ",
    icon: ShieldCheck,
  },
  {
    id: "account",
    label: "Account",
    subtitle: "ฝ่ายบัญชี",
    icon: Calculator,
  },
  {
    id: "sale",
    label: "Sale",
    subtitle: "ฝ่ายขาย",
    icon: Store,
  },
  {
    id: "stock",
    label: "Stock",
    subtitle: "คลังสินค้า",
    icon: Package,
  },
]

interface LoginPageProps {
  onLoginSuccess?: (account: UserAccount) => void
}

export function LoginPage({ onLoginSuccess }: LoginPageProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>("admin")
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)

  const currentRoleOption =
    ROLE_OPTIONS.find((role) => role.id === selectedRole) ?? ROLE_OPTIONS[0]

  const handleLoginSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage(null)
    setSuccessMessage(null)

    const trimmedUsername = username.trim()
    if (!trimmedUsername) {
      setErrorMessage("กรุณากรอกชื่อผู้ใช้")
      return
    }
    if (!password) {
      setErrorMessage("กรุณากรอกรหัสผ่าน")
      return
    }
    if (password.length < 6) {
      setErrorMessage("รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร")
      return
    }

    setIsSubmitting(true)
    window.setTimeout(() => {
      const result = authenticateUser(trimmedUsername, password, selectedRole)
      setIsSubmitting(false)

      if (!result.ok) {
        setErrorMessage(result.message)
        return
      }

      setSuccessMessage(
        `เข้าสู่ระบบสำเร็จ (${currentRoleOption.label}) ยินดีต้อนรับ ${result.account.displayName} (${result.account.username}) เข้าสู่ร้านเจริญทรัพย์เครื่องเขียน`
      )
      onLoginSuccess?.(result.account)
    }, 450)
  }

  return (
    <div className="relative flex min-h-dvh w-full items-center justify-center overflow-x-hidden bg-[#040405] px-4 py-6 text-foreground sm:px-6 sm:py-10">
      {/* Subtle architectural grid & deep obsidian vignette */}
      <div className="stationery-grid-bg pointer-events-none absolute inset-0 opacity-80" />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 20%, rgba(212, 175, 55, 0.08) 0%, transparent 50%), radial-gradient(circle at center, transparent 35%, #030304 100%)",
        }}
      />

      {/* Top subtle gold hairline */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/50 to-transparent" />

      <main className="relative z-10 w-full max-w-[460px]">
        <Card className="gold-border-gradient gap-5 overflow-hidden border-0 bg-[#0a0a0c] shadow-[0_25px_70px_-20px_rgba(0,0,0,0.95)] sm:gap-6">
          {/* Top metallic gold shimmer strip */}
          <div className="gold-gradient-bg h-1 w-full" />

          <CardHeader className="space-y-4 px-5 pt-5 pb-0 sm:px-6 sm:pt-6">
            {/* Store Logo & Name */}
            <div className="flex items-center gap-3.5 border-b border-amber-500/12 pb-4">
              <BrandEmblem size="md" className="shrink-0 sm:size-16" />
              <div className="min-w-0">
                <p className="truncate text-[10px] font-medium tracking-[0.24em] text-amber-300/75 uppercase sm:text-[11px]">
                  Charoensap Stationery
                </p>
                <h1 className="gold-gradient-text mt-0.5 text-xl font-bold tracking-tight sm:text-2xl">
                  เจริญทรัพย์เครื่องเขียน
                </h1>
              </div>
            </div>

            <div className="space-y-1">
              <CardTitle className="text-xl font-bold tracking-tight text-amber-50 sm:text-2xl">
                เข้าสู่ระบบ
              </CardTitle>
              <CardDescription className="text-xs text-neutral-400 sm:text-sm">
                เลือกบทบาทและกรอกข้อมูลเพื่อเข้าใช้งานระบบร้านค้า
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent className="px-5 sm:px-6">
            <form
              onSubmit={handleLoginSubmit}
              className="space-y-4"
              noValidate
            >
              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-red-500/35 bg-red-950/35 px-3.5 py-2.5 text-xs text-red-200"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-400" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {successMessage && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-lg border border-amber-400/40 bg-amber-950/25 px-3.5 py-2.5 text-xs text-amber-100"
                >
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-amber-300" />
                  <span>{successMessage}</span>
                </div>
              )}

              <div className="space-y-2">
                <Label className="text-xs font-medium text-neutral-200">
                  เลือกบทบาทผู้ใช้งาน (Role)
                </Label>
                <div
                  role="radiogroup"
                  aria-label="เลือกบทบาทผู้ใช้งาน"
                  className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                >
                  {ROLE_OPTIONS.map((role) => {
                    const Icon = role.icon
                    const isSelected = selectedRole === role.id
                    return (
                      <button
                        key={role.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => {
                          setSelectedRole(role.id)
                          setErrorMessage(null)
                        }}
                        className={cn(
                          "flex min-h-[68px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/40",
                          isSelected
                            ? "border-amber-400/75 bg-amber-500/12 text-amber-200 shadow-[0_0_20px_-6px_rgba(212,175,55,0.45)]"
                            : "border-amber-500/18 bg-[#070709] text-neutral-400 hover:border-amber-400/40 hover:bg-[#101014] hover:text-neutral-200"
                        )}
                      >
                        <Icon
                          className={cn(
                            "size-4",
                            isSelected ? "text-amber-300" : "text-neutral-500"
                          )}
                        />
                        <span className="text-xs font-semibold">
                          {role.label}
                        </span>
                        <span className="text-[10px] leading-tight text-neutral-400">
                          {role.subtitle}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor="username"
                  className="text-xs font-medium text-neutral-200"
                >
                  ชื่อผู้ใช้
                </Label>
                <div className="relative">
                  <User className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-amber-400/65" />
                  <Input
                    id="username"
                    type="text"
                    autoComplete="username"
                    placeholder="กรอกชื่อผู้ใช้ของคุณ"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor="password"
                  className="text-xs font-medium text-neutral-200"
                >
                  รหัสผ่าน
                </Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-amber-400/65" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="กรอกรหัสผ่านของคุณ"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pr-11 pl-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"
                    }
                    className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-neutral-400 transition-colors hover:text-amber-300"
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                variant="gold"
                size="lg"
                disabled={isSubmitting}
                className="mt-1 h-11 w-full text-sm tracking-wide"
              >
                {isSubmitting ? (
                  <span>กำลังตรวจสอบข้อมูล...</span>
                ) : (
                  <>
                    <span>เข้าสู่ระบบ</span>
                    <ArrowRight className="size-4" />
                  </>
                )}
              </Button>
            </form>
          </CardContent>

          <CardFooter className="border-t border-amber-500/12 bg-[#070709]/80 px-5 pt-4 pb-5 sm:px-6 sm:pt-5 sm:pb-6">
            <div className="flex w-full items-center justify-center gap-2 rounded-lg border border-amber-500/18 bg-[#0b0b0e] px-3 py-2.5 text-center text-xs leading-relaxed text-neutral-300">
              <Info className="size-4 shrink-0 text-amber-300" />
              <span>โปรดติดต่อ Admin เพื่อสร้างบัญชี หากไม่มีบัญชี</span>
            </div>
          </CardFooter>
        </Card>
      </main>
    </div>
  )
}
