import { useEffect, useState } from "react"

import { getPathFromTabId, getTabIdFromPath } from "@/config/navigation"
import type { UserAccount } from "@/lib/auth"
import { HomePage } from "@/pages/HomePage"
import { LoginPage } from "@/pages/LoginPage"
import { loadProductCategories, loadProducts } from "@/data/products"
import { loadStockMovements } from "@/data/stockMovements"
import { loadCustomers } from "@/data/customers"
import { loadDocumentStore } from "@/data/documents"
import { loadPurchaseOrders } from "@/data/purchases"
import { loadAccounts } from "@/lib/auth"

const SESSION_STORAGE_KEY = "charoensap_current_user"

function loadStoredUser(): UserAccount | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as UserAccount
  } catch {
    return null
  }
}

export function App() {
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(
    loadStoredUser
  )

  useEffect(() => {
    document.title = currentUser
      ? "หน้าหลัก | เจริญทรัพย์เครื่องเขียน"
      : "เข้าสู่ระบบ | เจริญทรัพย์เครื่องเขียน"
  }, [currentUser])

  useEffect(() => {
    let active = true
    void Promise.allSettled([
      loadProducts(), loadProductCategories(), loadStockMovements(),
      loadCustomers(), loadDocumentStore(), loadAccounts(),
      loadPurchaseOrders(),
    ]).then(() => {
      if (active) window.dispatchEvent(new Event("backend-data-loaded"))
    })
    return () => { active = false }
  }, [])

  const handleLoginSuccess = (account: UserAccount) => {
    try {
      window.sessionStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify(account)
      )
    } catch {
      // Ignore storage errors in restricted browser modes
    }
    const targetTab = getTabIdFromPath(window.location.pathname, account.role)
    const targetPath = getPathFromTabId(targetTab)
    if (window.location.pathname !== targetPath) {
      window.history.replaceState({}, "", targetPath)
    }
    setCurrentUser(account)
  }

  const handleLogout = () => {
    try {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY)
    } catch {
      // Ignore storage errors
    }
    window.history.replaceState({}, "", "/")
    setCurrentUser(null)
  }

  if (currentUser) {
    return <HomePage user={currentUser} onLogout={handleLogout} />
  }

  return <LoginPage onLoginSuccess={handleLoginSuccess} />
}

export default App
