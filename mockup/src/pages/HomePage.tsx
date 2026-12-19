import { useEffect, useState, type ComponentType } from "react"

import { AppSidebar } from "@/components/layout/AppSidebar"
import { AppTopBar } from "@/components/layout/AppTopBar"
import {
  getMenusForRole,
  getPathFromTabId,
  getTabIdFromPath,
  type ActiveTabId,
} from "@/config/navigation"
import type { UserAccount } from "@/lib/auth"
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
import { MovementReportPage } from "@/pages/reports/MovementReportPage"
import { SalesReportPage } from "@/pages/reports/SalesReportPage"
import { StoreSettingsPage } from "@/pages/settings/StoreSettingsPage"

const PAGE_BY_TAB: Record<
  ActiveTabId,
  ComponentType<{ user: UserAccount }>
> = {
  home: HomeOverviewPage,
  "reports-sales": SalesReportPage,
  "reports-movement": MovementReportPage,
  products: ProductsPage,
  "products-damaged": DamagedGoodsPage,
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
    </div>
  )
}
