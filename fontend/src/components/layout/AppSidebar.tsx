import { useState } from "react"
import { ChevronDown, ChevronRight, X } from "lucide-react"

import { BrandEmblem } from "@/components/BrandEmblem"
import { Button } from "@/components/ui/button"
import {
  getMainMenuId,
  type ActiveTabId,
  type MainMenuId,
  type MenuItem,
} from "@/config/navigation"
import { ROLE_LABELS, type UserRole } from "@/lib/auth"
import { cn } from "@/lib/utils"

interface AppSidebarProps {
  menus: MenuItem[]
  role: UserRole
  activeTabId: ActiveTabId
  mobileOpen: boolean
  onSelectTab: (tabId: ActiveTabId) => void
  onCloseMobile: () => void
}

export function AppSidebar({
  menus,
  role,
  activeTabId,
  mobileOpen,
  onSelectTab,
  onCloseMobile,
}: AppSidebarProps) {
  const activeMainMenuId = getMainMenuId(activeTabId)

  const [expandedMenus, setExpandedMenus] = useState<
    Partial<Record<MainMenuId, boolean>>
  >({})

  const handleParentClick = (menu: MenuItem, isCurrentlyExpanded: boolean) => {
    const firstSub = menu.submenus?.[0]
    if (!firstSub) {
      if (menu.tabId) {
        onSelectTab(menu.tabId)
      }
      onCloseMobile()
      return
    }

    const isInThisSection = activeMainMenuId === menu.id
    if (!isInThisSection) {
      // Navigate immediately to the section's first page and open its submenu
      setExpandedMenus((prev) => ({ ...prev, [menu.id]: true }))
      onSelectTab(firstSub.id)
      onCloseMobile()
      return
    }

    setExpandedMenus((prev) => ({
      ...prev,
      [menu.id]: !isCurrentlyExpanded,
    }))
  }

  const handleSelectSubmenu = (tabId: ActiveTabId) => {
    onSelectTab(tabId)
    onCloseMobile()
  }

  const navContent = (
    <nav aria-label="เมนูหลัก" className="flex-1 space-y-1.5 overflow-y-auto p-3">
      {menus.map((menu) => {
        const Icon = menu.icon
        const hasSubmenus = Boolean(menu.submenus && menu.submenus.length > 0)
        const isExpanded =
          expandedMenus[menu.id] ?? activeMainMenuId === menu.id
        const isParentActive =
          activeTabId === menu.id ||
          Boolean(menu.submenus?.some((sub) => sub.id === activeTabId))

        return (
          <div key={menu.id} className="space-y-1">
            <button
              type="button"
              aria-expanded={hasSubmenus ? isExpanded : undefined}
              aria-current={
                !hasSubmenus && activeTabId === menu.id ? "page" : undefined
              }
              onClick={() => handleParentClick(menu, isExpanded)}
              className={cn(
                "flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-all",
                isParentActive
                  ? "border border-amber-400/35 bg-amber-500/10 text-amber-200"
                  : "border border-transparent text-neutral-300 hover:border-amber-500/15 hover:bg-[#111115] hover:text-amber-100"
              )}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={cn(
                    "size-4 shrink-0",
                    isParentActive ? "text-amber-300" : "text-neutral-400"
                  )}
                />
                <span>{menu.label}</span>
              </span>

              {hasSubmenus &&
                (isExpanded ? (
                  <ChevronDown className="size-4 shrink-0 text-amber-300/80" />
                ) : (
                  <ChevronRight className="size-4 shrink-0 text-neutral-500" />
                ))}
            </button>

            {hasSubmenus && isExpanded && (
              <div className="ml-4 space-y-1 border-l border-amber-500/20 pl-3">
                {menu.submenus?.map((sub) => {
                  const isSubActive = activeTabId === sub.id
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      aria-current={isSubActive ? "page" : undefined}
                      onClick={() => handleSelectSubmenu(sub.id)}
                      className={cn(
                        "flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors",
                        isSubActive
                          ? "bg-amber-500/15 font-semibold text-amber-200"
                          : "text-neutral-400 hover:bg-[#121216] hover:text-neutral-200"
                      )}
                    >
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          isSubActive ? "bg-amber-300" : "bg-neutral-600"
                        )}
                      />
                      <span>{sub.label}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </nav>
  )

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-amber-500/15 bg-[#08080a] md:flex lg:w-72">
        <div className="border-b border-amber-500/12 px-4 py-3">
          <p className="text-[11px] font-medium tracking-wider text-neutral-400 uppercase">
            เมนูระบบ ({ROLE_LABELS[role]})
          </p>
        </div>
        {navContent}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 flex h-full w-72 max-w-[82vw] flex-col border-r border-amber-500/20 bg-[#08080a] shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-amber-500/15 px-4">
              <div className="flex items-center gap-2.5">
                <BrandEmblem size="sm" className="size-9 p-1.5" />
                <span className="gold-gradient-text text-sm font-bold">
                  เจริญทรัพย์เครื่องเขียน
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onCloseMobile}
                aria-label="ปิดเมนู"
                className="size-8 text-neutral-400 hover:text-amber-200"
              >
                <X className="size-4" />
              </Button>
            </div>
            {navContent}
          </aside>
        </div>
      )}
    </>
  )
}
