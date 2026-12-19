export type UserRole = "admin" | "account" | "sale" | "stock"

export interface UserAccount {
  username: string
  password: string
  role: UserRole
  displayName: string
}

export const ACCOUNTS: UserAccount[] = [
  {
    username: "admin",
    password: "admin1234",
    role: "admin",
    displayName: "ผู้ดูแลระบบ",
  },
  {
    username: "account",
    password: "account1234",
    role: "account",
    displayName: "เจ้าหน้าที่ฝ่ายบัญชี",
  },
  {
    username: "sale",
    password: "sale1234",
    role: "sale",
    displayName: "เจ้าหน้าที่ฝ่ายขาย",
  },
  {
    username: "stock",
    password: "stock1234",
    role: "stock",
    displayName: "เจ้าหน้าที่คลังสินค้า",
  },
]

const ACCOUNTS_STORAGE_KEY = "charoensap_user_accounts"

export function getAccounts(): UserAccount[] {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_STORAGE_KEY)
    if (!raw) return ACCOUNTS
    const parsed = JSON.parse(raw) as UserAccount[]
    if (!Array.isArray(parsed)) return ACCOUNTS
    return parsed.filter(
      (account) =>
        typeof account.username === "string" &&
        typeof account.password === "string" &&
        typeof account.displayName === "string" &&
        ["admin", "account", "sale", "stock"].includes(account.role)
    )
  } catch {
    return ACCOUNTS
  }
}

export function saveAccounts(accounts: UserAccount[]) {
  const safeAccounts = accounts.map(({ username, displayName, role }) => ({ username, displayName, role, password: "" }))
  try { window.localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(safeAccounts)) } catch { /* storage can be unavailable */ }
  void import("@/data/api").then(({ api }) => api<UserAccount[]>("/users", {
    method: "PUT", body: JSON.stringify({ users: accounts }),
  })).then((saved) => {
    window.localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(saved))
    window.dispatchEvent(new Event("backend-data-loaded"))
  }).catch((error: unknown) => console.error("Unable to save users to API", error))
}

export async function loadAccounts(): Promise<UserAccount[]> {
  const { api } = await import("@/data/api")
  let accounts = await api<UserAccount[]>("/users")
  if (!accounts.length) {
    accounts = await api<UserAccount[]>("/users", { method: "PUT", body: JSON.stringify({ users: getAccounts() }) })
  }
  window.localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts))
  return accounts
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  account: "Account",
  sale: "Sale",
  stock: "Stock",
}

export type AuthResult =
  | { ok: true; account: UserAccount }
  | { ok: false; message: string }

export async function authenticateUser(
  username: string,
  password: string,
  role: UserRole
): Promise<AuthResult> {
  try {
    const { api } = await import("@/data/api")
    const account = await api<Omit<UserAccount, "password">>("/auth/login", {
      method: "POST", body: JSON.stringify({ username: username.trim().toLowerCase(), password, role }),
    })
    return { ok: true, account: { ...account, password: "" } }
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "????????????????????" }
  }
}
