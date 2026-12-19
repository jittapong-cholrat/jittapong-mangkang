export type StockStatus = "in_stock" | "low_stock" | "out_of_stock"

export interface ProductItem {
  id: string
  sku: string
  name: string
  category: string
  unit: "แพ็ค"
  price: number
  costPrice?: number
  stock: number
  minStock: number
}

export const MOCK_PRODUCTS: ProductItem[] = [
  {
    id: "1",
    sku: "CS-001",
    name: "ปากกาลูกลื่น 0.5 มม. สีน้ำเงิน (12 ด้าม)",
    category: "เครื่องเขียน",
    unit: "แพ็ค",
    price: 95,
    costPrice: 62,
    stock: 48,
    minStock: 10,
  },
  {
    id: "2",
    sku: "CS-002",
    name: "ปากกาลูกลื่น 0.5 มม. สีแดง (12 ด้าม)",
    category: "เครื่องเขียน",
    unit: "แพ็ค",
    price: 95,
    costPrice: 62,
    stock: 26,
    minStock: 10,
  },
  {
    id: "3",
    sku: "CS-003",
    name: "ปากกาเจล 0.38 มม. สีดำ (10 ด้าม)",
    category: "เครื่องเขียน",
    unit: "แพ็ค",
    price: 165,
    costPrice: 108,
    stock: 8,
    minStock: 10,
  },
  {
    id: "4",
    sku: "CS-004",
    name: "ดินสอไม้ 2B พร้อมยางลบ (12 แท่ง)",
    category: "เครื่องเขียน",
    unit: "แพ็ค",
    price: 72,
    costPrice: 47,
    stock: 64,
    minStock: 15,
  },
  {
    id: "5",
    sku: "CS-005",
    name: "ไส้ดินสอกด 0.5 มม. 2B (12 หลอด)",
    category: "เครื่องเขียน",
    unit: "แพ็ค",
    price: 140,
    costPrice: 92,
    stock: 32,
    minStock: 10,
  },
  {
    id: "6",
    sku: "CS-006",
    name: "ปากกาเน้นข้อความ คละสีพาสเทล (6 ด้าม)",
    category: "เครื่องเขียน",
    unit: "แพ็ค",
    price: 118,
    costPrice: 78,
    stock: 19,
    minStock: 8,
  },
  {
    id: "7",
    sku: "CS-007",
    name: "ปากกาไวท์บอร์ด หัวกลม คละสี (12 ด้าม)",
    category: "เครื่องเขียน",
    unit: "แพ็ค",
    price: 210,
    costPrice: 139,
    stock: 6,
    minStock: 8,
  },
  {
    id: "8",
    sku: "CS-008",
    name: "ปากกาเคมี 2 หัว สีดำ (12 ด้าม)",
    category: "เครื่องเขียน",
    unit: "แพ็ค",
    price: 185,
    costPrice: 122,
    stock: 22,
    minStock: 8,
  },
  {
    id: "9",
    sku: "CS-009",
    name: "กระดาษถ่ายเอกสาร A4 80 แกรม (5 รีม)",
    category: "กระดาษและสมุด",
    unit: "แพ็ค",
    price: 590,
    costPrice: 390,
    stock: 40,
    minStock: 12,
  },
  {
    id: "10",
    sku: "CS-010",
    name: "กระดาษถ่ายเอกสาร A4 70 แกรม (5 รีม)",
    category: "กระดาษและสมุด",
    unit: "แพ็ค",
    price: 525,
    costPrice: 350,
    stock: 0,
    minStock: 10,
  },
  {
    id: "11",
    sku: "CS-011",
    name: "กระดาษโน้ตกาว Post-it 3x3 นิ้ว (12 เล่ม)",
    category: "กระดาษและสมุด",
    unit: "แพ็ค",
    price: 245,
    costPrice: 162,
    stock: 28,
    minStock: 10,
  },
  {
    id: "12",
    sku: "CS-012",
    name: "สมุดปกแข็งมีเส้น ขนาด A4 (6 เล่ม)",
    category: "กระดาษและสมุด",
    unit: "แพ็ค",
    price: 270,
    costPrice: 178,
    stock: 15,
    minStock: 6,
  },
  {
    id: "13",
    sku: "CS-013",
    name: "สมุดฉีกไม่มีเส้น ขนาด B5 (10 เล่ม)",
    category: "กระดาษและสมุด",
    unit: "แพ็ค",
    price: 160,
    costPrice: 105,
    stock: 31,
    minStock: 10,
  },
  {
    id: "14",
    sku: "CS-014",
    name: "ซองเอกสารสีน้ำตาล ขยายข้าง A4 (50 ซอง)",
    category: "กระดาษและสมุด",
    unit: "แพ็ค",
    price: 195,
    costPrice: 128,
    stock: 9,
    minStock: 10,
  },
  {
    id: "15",
    sku: "CS-015",
    name: "กระดาษการ์ดสี A4 180 แกรม คละสี (100 แผ่น)",
    category: "กระดาษและสมุด",
    unit: "แพ็ค",
    price: 145,
    costPrice: 95,
    stock: 17,
    minStock: 8,
  },
  {
    id: "16",
    sku: "CS-016",
    name: "คลิปหนีบกระดาษดำ 32 มม. (12 กล่อง)",
    category: "อุปกรณ์สำนักงาน",
    unit: "แพ็ค",
    price: 155,
    costPrice: 102,
    stock: 36,
    minStock: 10,
  },
  {
    id: "17",
    sku: "CS-017",
    name: "ลวดเย็บกระดาษ เบอร์ 10 (24 กล่อง)",
    category: "อุปกรณ์สำนักงาน",
    unit: "แพ็ค",
    price: 180,
    costPrice: 119,
    stock: 44,
    minStock: 12,
  },
  {
    id: "18",
    sku: "CS-018",
    name: "แฟ้มซองพลาสติกใส A4 (12 ซอง)",
    category: "อุปกรณ์สำนักงาน",
    unit: "แพ็ค",
    price: 89,
    costPrice: 58,
    stock: 52,
    minStock: 15,
  },
  {
    id: "19",
    sku: "CS-019",
    name: "แฟ้มสันกว้าง 3 นิ้ว A4 สีดำ (6 เล่ม)",
    category: "อุปกรณ์สำนักงาน",
    unit: "แพ็ค",
    price: 420,
    costPrice: 278,
    stock: 5,
    minStock: 6,
  },
  {
    id: "20",
    sku: "CS-020",
    name: "เทปใสแกนใหญ่ 18 มม. x 36 หลา (8 ม้วน)",
    category: "อุปกรณ์สำนักงาน",
    unit: "แพ็ค",
    price: 135,
    costPrice: 89,
    stock: 29,
    minStock: 10,
  },
  {
    id: "21",
    sku: "CS-021",
    name: "เทปกาวสองหน้าเนื้อโฟม 24 มม. (6 ม้วน)",
    category: "อุปกรณ์สำนักงาน",
    unit: "แพ็ค",
    price: 175,
    costPrice: 115,
    stock: 0,
    minStock: 8,
  },
  {
    id: "22",
    sku: "CS-022",
    name: "ยางลบดินสอ ก้อนขาวเนื้อนิ่ม (24 ก้อน)",
    category: "อุปกรณ์สำนักงาน",
    unit: "แพ็ค",
    price: 120,
    costPrice: 79,
    stock: 38,
    minStock: 10,
  },
  {
    id: "23",
    sku: "CS-023",
    name: "ไม้บรรทัดพลาสติกใส 12 นิ้ว (12 อัน)",
    category: "อุปกรณ์สำนักงาน",
    unit: "แพ็ค",
    price: 96,
    costPrice: 63,
    stock: 24,
    minStock: 8,
  },
  {
    id: "24",
    sku: "CS-024",
    name: "กาวแท่ง 21 กรัม ติดแน่นไร้คราบ (12 แท่ง)",
    category: "อุปกรณ์ศิลปะ",
    unit: "แพ็ค",
    price: 230,
    costPrice: 150,
    stock: 14,
    minStock: 8,
  },
  {
    id: "25",
    sku: "CS-025",
    name: "ดินสอสีไม้ 24 สี กล่องมาตรฐาน (6 กล่อง)",
    category: "อุปกรณ์ศิลปะ",
    unit: "แพ็ค",
    price: 490,
    costPrice: 320,
    stock: 7,
    minStock: 8,
  },
]

const PRODUCT_STORAGE_KEY = "charoensap_products"

export function getProducts(): ProductItem[] {
  try {
    const raw = window.localStorage.getItem(PRODUCT_STORAGE_KEY)
    if (!raw) return MOCK_PRODUCTS
    const parsed = JSON.parse(raw) as ProductItem[]
    if (!Array.isArray(parsed)) return MOCK_PRODUCTS

    const defaultCosts = new Map(MOCK_PRODUCTS.map((product) => [product.sku, product.costPrice]))
    return parsed.map((product) => ({
      ...product,
      costPrice: product.costPrice ?? defaultCosts.get(product.sku),
    }))
  } catch {
    return MOCK_PRODUCTS
  }
}

export function saveProducts(products: ProductItem[]) {
  try {
    window.localStorage.setItem(PRODUCT_STORAGE_KEY, JSON.stringify(products))
  } catch {
    // Keep the UI usable when browser storage is unavailable.
  }
  void import("@/data/api").then(({ api }) => api<ProductItem[]>("/products", {
    method: "PUT", body: JSON.stringify({ products }),
  })).then((saved) => {
    window.localStorage.setItem(PRODUCT_STORAGE_KEY, JSON.stringify(saved))
    window.dispatchEvent(new Event("backend-data-loaded"))
  }).catch((error: unknown) => console.error("Unable to save products to API", error))
}

export async function loadProducts(): Promise<ProductItem[]> {
  const { api } = await import("@/data/api")
  let products = await api<ProductItem[]>("/products")
  if (!products.length) {
    products = await api<ProductItem[]>("/products", { method: "PUT", body: JSON.stringify({ products: MOCK_PRODUCTS }) })
  }
  window.localStorage.setItem(PRODUCT_STORAGE_KEY, JSON.stringify(products))
  return products
}

const DEFAULT_PRODUCT_CATEGORIES = Array.from(
  new Set(MOCK_PRODUCTS.map((product) => product.category))
)

const PRODUCT_CATEGORIES_STORAGE_KEY = "charoensap_product_categories"

export function getProductCategories(): string[] {
  try {
    const raw = window.localStorage.getItem(PRODUCT_CATEGORIES_STORAGE_KEY)
    if (!raw) return DEFAULT_PRODUCT_CATEGORIES
    const stored = JSON.parse(raw) as unknown
    if (!Array.isArray(stored)) return DEFAULT_PRODUCT_CATEGORIES
    return Array.from(
      new Set([
        ...DEFAULT_PRODUCT_CATEGORIES,
        ...stored.filter((category): category is string => typeof category === "string"),
      ])
    )
  } catch {
    return DEFAULT_PRODUCT_CATEGORIES
  }
}

export function saveProductCategories(categories: string[]) {
  try {
    window.localStorage.setItem(
      PRODUCT_CATEGORIES_STORAGE_KEY,
      JSON.stringify(Array.from(new Set(categories)))
    )
  } catch {
    // Keep the UI usable when browser storage is unavailable.
  }
  void import("@/data/api").then(({ api }) => api<string[]>("/product-categories", {
    method: "PUT", body: JSON.stringify({ categories }),
  })).then((saved) => window.localStorage.setItem(PRODUCT_CATEGORIES_STORAGE_KEY, JSON.stringify(saved)))
    .catch((error: unknown) => console.error("Unable to save product categories to API", error))
}

export async function loadProductCategories(): Promise<string[]> {
  const { api } = await import("@/data/api")
  let categories = await api<string[]>("/product-categories")
  if (!categories.length) {
    categories = await api<string[]>("/product-categories", { method: "PUT", body: JSON.stringify({ categories: DEFAULT_PRODUCT_CATEGORIES }) })
  }
  window.localStorage.setItem(PRODUCT_CATEGORIES_STORAGE_KEY, JSON.stringify(categories))
  return categories
}

export function getStockStatus(product: ProductItem): StockStatus {
  if (product.stock <= 0) return "out_of_stock"
  if (product.stock <= product.minStock) return "low_stock"
  return "in_stock"
}
