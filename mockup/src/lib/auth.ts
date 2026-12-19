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
  try {
    window.localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts))
  } catch {
    // Keep the UI usable when browser storage is unavailable.
  }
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

export function authenticateUser(
  username: string,
  password: string,
  role: UserRole
): AuthResult {
  const normalizedUsername = username.trim().toLowerCase()
  const matchedAccount = getAccounts().find(
    (account) => account.username.toLowerCase() === normalizedUsername
  )

  if (!matchedAccount || matchedAccount.password !== password) {
    return {
      ok: false,
      message: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง",
    }
  }

  if (matchedAccount.role !== role) {
    return {
      ok: false,
      message: `บัญชีนี้ไม่มีสิทธิ์เข้าใช้งานในบทบาท ${ROLE_LABELS[role]}`,
    }
  }

  return {
    ok: true,
    account: matchedAccount,
  }
}
