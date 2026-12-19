import {
  BarChart3,
  FileText,
  Home,
  Package,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react"

import type { UserRole } from "@/lib/auth"

export type MainMenuId =
  | "home"
  | "reports"
  | "products"
  | "customers"
  | "documents"
  | "settings-store"

export type ActiveTabId =
  | "home"
  | "reports-sales"
  | "reports-movement"
  | "reports-dashboard"
  | "reports-export"
  | "products"
  | "products-damaged"
  | "products-purchasing"
  | "products-stock-count"
  | "products-claims"
  | "customers"
  | "documents-quotation"
  | "documents-tax-invoice"
  | "documents-receipt"
  | "documents-delivery"
  | "settings-store"

export interface SubMenuItem {
  id: ActiveTabId
  label: string
  path: string
  roles: UserRole[]
}

export interface MenuItem {
  id: MainMenuId
  label: string
  tabId?: ActiveTabId
  path?: string
  icon: LucideIcon
  roles: UserRole[]
  submenus?: SubMenuItem[]
}

export const MENU_ITEMS: MenuItem[] = [
  {
    id: "home",
    label: "หน้าหลัก",
    tabId: "home",
    path: "/home",
    icon: Home,
    roles: ["admin", "account", "sale", "stock"],
  },
  {
    id: "reports",
    label: "รายงาน",
    icon: BarChart3,
    roles: ["admin", "account", "sale", "stock"],
    submenus: [
      {
        id: "reports-dashboard",
        label: "แดชบอร์ดธุรกิจ",
        path: "/reports/dashboard",
        roles: ["admin", "account"],
      },
      {
        id: "reports-sales",
        label: "รายงานยอดขาย",
        path: "/reports/sales",
        roles: ["admin", "account", "sale"],
      },
      {
        id: "reports-movement",
        label: "รายงาน Movement",
        path: "/reports/movement",
        roles: ["admin", "stock"],
      },
      {
        id: "reports-export",
        label: "ส่งออกรายงานธุรกิจ",
        path: "/reports/export",
        roles: ["admin", "account", "sale", "stock"],
      },
    ],
  },
  {
    id: "products",
    label: "สินค้า",
    icon: Package,
    roles: ["admin", "sale", "stock"],
    submenus: [
      {
        id: "products",
        label: "รายการสินค้า",
        path: "/products",
        roles: ["admin", "sale", "stock"],
      },
      {
        id: "products-damaged",
        label: "ตรวจสอบของชำรุด",
        path: "/products/damaged",
        roles: ["admin", "stock"],
      },
      {
        id: "products-stock-count",
        label: "ตรวจนับและปรับยอด",
        path: "/products/stock-count",
        roles: ["admin", "stock"],
      },
      {
        id: "products-claims",
        label: "ติดตามการเคลมสินค้า",
        path: "/products/claims",
        roles: ["admin", "stock"],
      },
      {
        id: "products-purchasing",
        label: "สั่งซื้อ / รับของ",
        path: "/products/purchasing",
        roles: ["admin", "stock"],
      },
    ],
  },
  {
    id: "customers",
    label: "ข้อมูลลูกค้า",
    tabId: "customers",
    path: "/customers",
    icon: Users,
    roles: ["admin", "account", "sale"],
  },
  {
    id: "documents",
    label: "เอกสาร",
    icon: FileText,
    roles: ["admin", "account", "sale", "stock"],
    submenus: [
      {
        id: "documents-quotation",
        label: "ใบเสนอราคา",
        path: "/documents/quotation",
        roles: ["admin", "account", "sale"],
      },
      {
        id: "documents-tax-invoice",
        label: "ใบแจ้งหนี้ / ใบกำกับภาษี",
        path: "/documents/tax-invoice",
        roles: ["admin", "account", "sale"],
      },
      {
        id: "documents-receipt",
        label: "ใบเสร็จรับเงิน",
        path: "/documents/receipt",
        roles: ["admin", "account", "sale"],
      },
      {
        id: "documents-delivery",
        label: "ใบส่งของ",
        path: "/documents/delivery",
        roles: ["admin", "account", "sale", "stock"],
      },
    ],
  },
  {
    id: "settings-store",
    label: "ตั้งค่าร้าน",
    tabId: "settings-store",
    path: "/settings/store",
    icon: Settings,
    roles: ["admin"],
  },
]

const PATH_TO_TAB: Record<string, ActiveTabId> = {
  "/": "home",
  "/home": "home",
  "/reports": "reports-sales",
  "/reports/sales": "reports-sales",
  "/reports/movement": "reports-movement",
  "/reports/dashboard": "reports-dashboard",
  "/reports/export": "reports-export",
  "/products": "products",
  "/products/list": "products",
  "/products/categories": "products",
  "/products/stock": "products",
  "/products/damaged": "products-damaged",
  "/products/stock-count": "products-stock-count",
  "/products/claims": "products-claims",
  "/products/purchasing": "products-purchasing",
  "/settings/store": "settings-store",
  "/customers": "customers",
  "/customers/list": "customers",
  "/customers/corporate": "customers",
  "/documents": "documents-quotation",
  "/documents/quotation": "documents-quotation",
  "/documents/tax-invoice": "documents-tax-invoice",
  "/documents/receipt": "documents-receipt",
  "/documents/delivery": "documents-delivery",
}

const TAB_TO_PATH: Record<ActiveTabId, string> = {
  home: "/home",
  "reports-sales": "/reports/sales",
  "reports-movement": "/reports/movement",
  "reports-dashboard": "/reports/dashboard",
  "reports-export": "/reports/export",
  products: "/products",
  "products-damaged": "/products/damaged",
  "products-purchasing": "/products/purchasing",
  "products-stock-count": "/products/stock-count",
  "products-claims": "/products/claims",
  customers: "/customers",
  "documents-quotation": "/documents/quotation",
  "documents-tax-invoice": "/documents/tax-invoice",
  "documents-receipt": "/documents/receipt",
  "documents-delivery": "/documents/delivery",
  "settings-store": "/settings/store",
}

export function getMenusForRole(role: UserRole): MenuItem[] {
  return MENU_ITEMS.filter((menu) => menu.roles.includes(role))
    .map((menu) => {
      if (!menu.submenus) return menu
      const filteredSubmenus = menu.submenus.filter((sub) =>
        sub.roles.includes(role)
      )
      return {
        ...menu,
        submenus: filteredSubmenus,
      }
    })
    .filter((menu) => !menu.submenus || menu.submenus.length > 0)
}

export function isTabAllowedForRole(
  tabId: ActiveTabId,
  role: UserRole
): boolean {
  const menus = getMenusForRole(role)
  return menus.some(
    (menu) =>
      (!menu.submenus && menu.id === tabId) ||
      Boolean(menu.submenus?.some((sub) => sub.id === tabId))
  )
}

export function getMainMenuId(tabId: ActiveTabId): MainMenuId {
  if (tabId === "home") return "home"
  if (tabId === "products") return "products"
  if (tabId === "products-damaged") return "products"
  if (tabId === "products-purchasing") return "products"
  if (tabId === "products-stock-count") return "products"
  if (tabId === "products-claims") return "products"
  if (tabId === "customers") return "customers"
  if (tabId === "settings-store") return "settings-store"
  if (tabId.startsWith("reports-")) return "reports"
  return "documents"
}

export function getTabIdFromPath(pathname: string, role?: UserRole): ActiveTabId {
  const tabId = PATH_TO_TAB[pathname] ?? "home"
  if (role && !isTabAllowedForRole(tabId, role)) {
    return "home"
  }
  return tabId
}

export function getPathFromTabId(tabId: ActiveTabId): string {
  return TAB_TO_PATH[tabId]
}
