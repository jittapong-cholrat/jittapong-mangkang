import { useEffect, useRef, useState, type ComponentType } from "react"

import { AppSidebar } from "@/components/layout/AppSidebar"
import { AppTopBar } from "@/components/layout/AppTopBar"
import {
  getMenusForRole,
  getPathFromTabId,
  getTabIdFromPath,
  type ActiveTabId,
} from "@/config/navigation"
import type { UserAccount } from "@/lib/auth"
import { APP_TOAST_EVENT, type AppToast } from "@/lib/toast"
import {
  expirePendingQuotations,
  getDocumentStore,
  refreshInvoiceStatuses,
  saveDocumentStore,
  type DocumentStore,
} from "@/data/documents"
import { CustomersPage } from "@/pages/customers/CustomersPage"
import { DeliveryNotePage } from "@/pages/documents/DeliveryNotePage"
import { QuotationPage } from "@/pages/documents/QuotationPage"
import { ReceiptPage } from "@/pages/documents/ReceiptPage"
import { TaxInvoicePage } from "@/pages/documents/TaxInvoicePage"
import { HomeOverviewPage } from "@/pages/home/HomeOverviewPage"
import { ProductsPage } from "@/pages/products/ProductsPage"
import { DamagedGoodsPage } from "@/pages/products/DamagedGoodsPage"
import { PurchasingPage } from "@/pages/products/PurchasingPage"
import { MovementReportPage } from "@/pages/reports/MovementReportPage"
import { SalesReportPage } from "@/pages/reports/SalesReportPage"
import { BusinessDashboardPage } from "@/pages/reports/BusinessDashboardPage"
import { BusinessReportsPage } from "@/pages/reports/BusinessReportsPage"
import { StockCountPage } from "@/pages/products/StockCountPage"
import { ClaimsPage } from "@/pages/products/ClaimsPage"
import { StoreSettingsPage } from "@/pages/settings/StoreSettingsPage"

const PAGE_BY_TAB: Record<
  ActiveTabId,
  ComponentType<{ user: UserAccount }>
> = {
  home: HomeOverviewPage,
  "reports-sales": SalesReportPage,
  "reports-movement": MovementReportPage,
  "reports-dashboard": BusinessDashboardPage,
  "reports-export": BusinessReportsPage,
  products: ProductsPage,
  "products-damaged": DamagedGoodsPage,
  "products-purchasing": PurchasingPage,
  "products-stock-count": StockCountPage,
  "products-claims": ClaimsPage,
  customers: CustomersPage,
  "documents-quotation": QuotationPage,
  "documents-tax-invoice": TaxInvoicePage,
  "documents-receipt": ReceiptPage,
  "documents-delivery": DeliveryNotePage,
  "settings-store": StoreSettingsPage,
}

interface HomePageProps {
  user: UserAccount
  onLogout: () => void
}

export function HomePage({ user, onLogout }: HomePageProps) {
  const visibleMenus = getMenusForRole(user.role)

  const [activeTabId, setActiveTabId] = useState<ActiveTabId>(() =>
    getTabIdFromPath(window.location.pathname, user.role)
  )
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [toasts, setToasts] = useState<AppToast[]>([])
  const toastTimers = useRef(new Map<string, number>())

  useEffect(() => {
    const showToast = (event: Event) => {
      const toast = (event as CustomEvent<AppToast>).detail
      if (!toast) return
      setToasts((current) => [...current.slice(-2), toast])
      const timer = window.setTimeout(() => {
        setToasts((current) => current.filter((item) => item.id !== toast.id))
        toastTimers.current.delete(toast.id)
      }, 5000)
      toastTimers.current.set(toast.id, timer)
    }
    window.addEventListener(APP_TOAST_EVENT, showToast)
    return () => {
      window.removeEventListener(APP_TOAST_EVENT, showToast)
      toastTimers.current.forEach((timer) => window.clearTimeout(timer))
      toastTimers.current.clear()
    }
  }, [])

  useEffect(() => {
    const updateExpiredQuotations = () => {
      const current = getDocumentStore()
      const next = refreshInvoiceStatuses(expirePendingQuotations(current))
      if (next !== current) {
        saveDocumentStore(next)
        window.dispatchEvent(
          new CustomEvent<DocumentStore>("charoensap:documents-updated", {
            detail: next,
          })
        )
      }
    }
    updateExpiredQuotations()
    const timer = window.setInterval(updateExpiredQuotations, 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const expectedPath = getPathFromTabId(activeTabId)
    if (window.location.pathname !== expectedPath) {
      window.history.replaceState({}, "", expectedPath)
    }
  }, [activeTabId])

  useEffect(() => {
    const handlePopState = () => {
      setActiveTabId(getTabIdFromPath(window.location.pathname, user.role))
    }

    window.addEventListener("popstate", handlePopState)
    return () => window.removeEventListener("popstate", handlePopState)
  }, [user.role])

  const handleSelectTab = (nextTabId: ActiveTabId) => {
    setActiveTabId(nextTabId)
    const nextPath = getPathFromTabId(nextTabId)
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, "", nextPath)
    }
  }

  const ActivePage = PAGE_BY_TAB[activeTabId] ?? HomeOverviewPage

  return (
    <div className="flex min-h-dvh w-full flex-col bg-[#040405] text-foreground">
      <AppTopBar
        user={user}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        onLogout={onLogout}
      />

      <div className="flex flex-1">
        <AppSidebar
          menus={visibleMenus}
          role={user.role}
          activeTabId={activeTabId}
          mobileOpen={mobileMenuOpen}
          onSelectTab={handleSelectTab}
          onCloseMobile={() => setMobileMenuOpen(false)}
        />

        <main className="stationery-grid-bg flex-1 p-4 sm:p-6 lg:p-8">
          <ActivePage user={user} />
        </main>
      </div>
      <div aria-live="polite" aria-atomic="false" className="pointer-events-none fixed top-20 right-4 z-[100] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2">
        {toasts.map((toast) => <div key={toast.id} role="status" className="rounded-xl border border-emerald-400/30 bg-[#0b1711]/95 px-4 py-3 text-sm font-medium text-emerald-100 shadow-xl backdrop-blur-sm">{toast.message}</div>)}
      </div>
    </div>
  )
}
