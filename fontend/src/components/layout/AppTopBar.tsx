import { LogOut, Menu, ShieldCheck } from "lucide-react"

import { BrandEmblem } from "@/components/BrandEmblem"
import { Button } from "@/components/ui/button"
import { ROLE_LABELS, type UserAccount } from "@/lib/auth"

interface AppTopBarProps {
  user: UserAccount
  onOpenMobileMenu: () => void
  onLogout: () => void
}

export function AppTopBar({
  user,
  onOpenMobileMenu,
  onLogout,
}: AppTopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-amber-500/20 bg-[#09090b]/95 backdrop-blur-md">
      <div className="gold-gradient-bg h-0.5 w-full" />
      <div className="flex h-16 items-center justify-between gap-3 px-3 sm:px-5 lg:px-6">
        {/* Left: Mobile drawer trigger + Store Logo & Name */}
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onOpenMobileMenu}
            aria-label="เปิดเมนูด้านซ้าย"
            className="shrink-0 md:hidden"
          >
            <Menu className="size-5" />
          </Button>

          <BrandEmblem size="sm" className="size-9 shrink-0 p-1.5 sm:size-10" />

          <div className="min-w-0">
            <p className="hidden text-[10px] font-medium tracking-[0.2em] text-amber-300/75 uppercase sm:block">
              Charoensap Stationery
            </p>
            <h1 className="gold-gradient-text truncate text-base font-bold tracking-tight sm:text-lg">
              เจริญทรัพย์เครื่องเขียน
            </h1>
          </div>
        </div>

        {/* Right: Role + Username + Logout */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/20 bg-[#0f0f13] px-2.5 py-1.5 sm:px-3">
            <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/12 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
              <ShieldCheck className="size-3 text-amber-300" />
              {ROLE_LABELS[user.role]}
            </span>
            <span className="max-w-[90px] truncate text-xs font-medium text-neutral-200 sm:max-w-[160px] sm:text-sm">
              {user.username}
            </span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onLogout}
            aria-label="ออกจากระบบ"
            title="ออกจากระบบ"
            className="h-9 gap-1.5 border-amber-500/25 px-2.5 text-xs text-neutral-200 hover:border-red-400/50 hover:bg-red-950/30 hover:text-red-200 sm:px-3"
          >
            <LogOut className="size-3.5" />
            <span className="hidden sm:inline">ออกจากระบบ</span>
          </Button>
        </div>
      </div>
    </header>
  )
}
