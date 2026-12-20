from typing import Annotated, Literal
from hashlib import sha1
from datetime import date, datetime
from typing import Any
import hashlib
import json
import secrets

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text

from fastapi import Depends
from sqlalchemy.orm import Session

from database import get_session

SessionDep = Annotated[Session, Depends(get_session)]

router = APIRouter(prefix="/api")


class ProductIn(BaseModel):
    id: str | None = None
    sku: str = Field(min_length=1, max_length=60)
    name: str = Field(min_length=1, max_length=200)
    category: str = Field(min_length=1, max_length=120)
    unit: str = Field(default="ชิ้น", max_length=40)
    price: float = Field(ge=0)
    costPrice: float = Field(default=0, ge=0)
    stock: float = Field(default=0, ge=0)
    minStock: float = Field(default=0, ge=0)


class ProductList(BaseModel):
    products: list[ProductIn]


class CategoriesIn(BaseModel):
    categories: list[str]


class MovementIn(BaseModel):
    productId: str
    sku: str | None = None
    quantity: float = Field(gt=0)
    type: Literal["inbound", "return_in", "sale", "damaged", "adjustment_out"]
    source: str = "manual"
    actor: str = "admin"
    referenceType: Literal["opening_balance", "manual", "delivery", "credit_note", "purchase", "adjustment"] = "manual"


class StockCountItemIn(BaseModel):
    productId: str
    countedStock: int = Field(ge=0)


class StockCountIn(BaseModel):
    actor: str = "admin"
    note: str = Field(default="ตรวจนับสต็อก", min_length=1, max_length=500)
    items: list[StockCountItemIn] = Field(min_length=1)


class PurchaseItemIn(BaseModel):
    productId: str
    quantity: float = Field(gt=0)
    unitCost: float = Field(ge=0)


class PurchaseOrderIn(BaseModel):
    number: str
    supplierName: str = Field(min_length=1, max_length=200)
    expectedAt: date | None = None
    createdBy: str = "admin"
    items: list[PurchaseItemIn] = Field(min_length=1)


class ReceiveItemIn(BaseModel):
    purchaseOrderItemId: str
    quantity: float = Field(gt=0)


class ReceiveIn(BaseModel):
    receivedBy: str = "admin"
    note: str | None = None
    items: list[ReceiveItemIn] = Field(min_length=1)


class CustomerIn(BaseModel):
    id: str | None = None
    customerCode: str = Field(min_length=1, max_length=40)
    type: Literal["general", "corporate"] = "general"
    name: str = Field(min_length=1, max_length=200)
    taxId: str = ""
    contactName: str = ""
    phone: str = ""
    email: str = ""
    billingAddress: str = ""
    shippingAddress: str = ""


class CustomersIn(BaseModel):
    customers: list[CustomerIn]


class UserIn(BaseModel):
    username: str = Field(min_length=1, max_length=100)
    displayName: str = Field(min_length=1, max_length=150)
    role: Literal["admin", "account", "sale", "stock"]
    password: str = ""


class UsersIn(BaseModel):
    users: list[UserIn]


class LoginIn(BaseModel):
    username: str
    password: str
    role: Literal["admin", "account", "sale", "stock"]


class DocumentStoreIn(BaseModel):
    store: dict[str, Any]


def product_rows(session):
    rows = session.execute(text("""
        SELECT p.product_id, p.sku, p.product_name, COALESCE(c.category_name, '') category,
               p.unit_name, p.sale_price, p.cost_price, p.stock_on_hand, p.minimum_stock
        FROM products p LEFT JOIN product_categories c ON c.category_id=p.category_id
        WHERE p.is_active=1 ORDER BY p.product_id
    """)).mappings()
    return [dict(id=str(r["product_id"]), sku=r["sku"], name=r["product_name"],
                 category=r["category"], unit=r["unit_name"], price=float(r["sale_price"]),
                 costPrice=float(r["cost_price"]), stock=float(r["stock_on_hand"]),
                 minStock=float(r["minimum_stock"])) for r in rows]


def category_id(session, name: str) -> int:
    session.execute(text("INSERT INTO product_categories(category_name) VALUES(:name) ON DUPLICATE KEY UPDATE category_name=VALUES(category_name)"), {"name": name})
    return session.execute(text("SELECT category_id FROM product_categories WHERE category_name=:name"), {"name": name}).scalar_one()


@router.get("/products")
def list_products(session: SessionDep):
    return product_rows(session)


@router.put("/products")
def save_products(payload: ProductList, session: SessionDep):
    try:
        for item in payload.products:
            cid = category_id(session, item.category)
            session.execute(text("""
                INSERT INTO products(sku,product_name,category_id,unit_name,sale_price,cost_price,stock_on_hand,minimum_stock)
                VALUES(:sku,:name,:cid,:unit,:price,:cost,:stock,:minimum)
                ON DUPLICATE KEY UPDATE product_name=VALUES(product_name), category_id=VALUES(category_id),
                unit_name=VALUES(unit_name), sale_price=VALUES(sale_price), cost_price=VALUES(cost_price),
                stock_on_hand=VALUES(stock_on_hand), minimum_stock=VALUES(minimum_stock)
            """), {"sku": item.sku, "name": item.name, "cid": cid, "unit": item.unit,
                  "price": item.price, "cost": item.costPrice, "stock": item.stock, "minimum": item.minStock})
        session.commit()
    except Exception:
        session.rollback()
        raise
    return product_rows(session)


@router.get("/product-categories")
def list_categories(session: SessionDep):
    return list(session.execute(text("SELECT category_name FROM product_categories ORDER BY category_name")).scalars())


@router.put("/product-categories")
def save_categories(payload: CategoriesIn, session: SessionDep):
    for name in dict.fromkeys(value.strip() for value in payload.categories if value.strip()):
        category_id(session, name)
    session.commit()
    return list_categories(session)


@router.get("/stock-movements")
def list_movements(session: SessionDep):
    rows = session.execute(text("""
        SELECT m.movement_id,m.product_id,m.movement_type,m.quantity,m.occurred_at,m.reference_type,
               m.note,m.sku_snapshot,m.product_name_snapshot,m.unit_snapshot,e.username actor_name
        FROM stock_movements m LEFT JOIN employees e ON e.employee_id=m.created_by
        ORDER BY m.occurred_at DESC,m.movement_id DESC
    """)).mappings()
    type_map = {"inbound": "inbound", "return_in": "return_in", "sale": "sale", "adjustment_in": "adjustment_in", "damaged": "damaged", "adjustment_out": "adjustment_out"}
    result = []
    for r in rows:
        movement_type = r["movement_type"]
        note = r["note"] or ""
        if movement_type == "inbound" and (note.startswith("รับคืน CN-") or note.startswith("รับคืน DN-")):
            movement_type = "return_in"
        if movement_type not in type_map:
            continue
        result.append(dict(id=str(r["movement_id"]), productId=str(r["product_id"]), sku=r["sku_snapshot"],
                           productName=r["product_name_snapshot"], unit=r["unit_snapshot"], quantity=float(r["quantity"]),
                           type=type_map[movement_type], source=note or r["reference_type"], actor=r["actor_name"] or "system",
                           at=r["occurred_at"].isoformat()))
    return result


def ensure_employee(session, username: str) -> int:
    role = "stock"
    session.execute(text("""INSERT INTO employees(username,password_hash,display_name,role_id)
        SELECT :username,'!',:username,role_id FROM employee_roles WHERE role_name=:role
        ON DUPLICATE KEY UPDATE display_name=VALUES(display_name)"""), {"username": username, "role": role})
    employee_id = session.execute(text("SELECT employee_id FROM employees WHERE username=:username"), {"username": username}).scalar()
    if employee_id is None:
        raise HTTPException(500, "Apply database/schema.sql before starting the API")
    return employee_id


def order_json(session, order_id: int):
    order = session.execute(text("""SELECT po.*,s.supplier_name,e.username FROM purchase_orders po
        JOIN suppliers s ON s.supplier_id=po.supplier_id JOIN employees e ON e.employee_id=po.created_by
        WHERE po.purchase_order_id=:id"""), {"id": order_id}).mappings().first()
    if not order:
        raise HTTPException(404, "Purchase order not found")
    items = session.execute(text("SELECT * FROM purchase_order_items WHERE purchase_order_id=:id ORDER BY purchase_order_item_id"), {"id": order_id}).mappings()
    item_json = [dict(id=str(i["purchase_order_item_id"]), productId=str(i["product_id"]), sku=i["sku_snapshot"], name=i["product_name_snapshot"], unit=i["unit_snapshot"], quantity=float(i["quantity_ordered"]), unitCost=float(i["unit_cost"]), receivedQuantity=float(i["quantity_received"])) for i in items]
    receipts = session.execute(text("""SELECT pr.*,e.username FROM purchase_receipts pr JOIN employees e ON e.employee_id=pr.received_by WHERE pr.purchase_order_id=:id ORDER BY pr.received_at"""), {"id": order_id}).mappings()
    receipt_json=[]
    for receipt in receipts:
        lines=session.execute(text("SELECT * FROM purchase_receipt_items WHERE purchase_receipt_id=:id"), {"id": receipt["purchase_receipt_id"]}).mappings()
        receipt_json.append(dict(id=str(receipt["purchase_receipt_id"]), receivedAt=receipt["received_at"].isoformat(), receivedBy=receipt["username"], note=receipt["note"], items=[dict(purchaseOrderItemId=str(x["purchase_order_item_id"]),productId=str(x["product_id"]),sku=x["sku_snapshot"],name=x["product_name_snapshot"],unit=x["unit_snapshot"],quantity=float(x["quantity_received"]),unitCost=float(x["unit_cost"])) for x in lines]))
    return dict(id=str(order["purchase_order_id"]), number=order["purchase_order_number"], supplierName=order["supplier_name"], orderedAt=order["ordered_at"].isoformat(), expectedAt=order["expected_at"].isoformat() if order["expected_at"] else None, status=order["status"], createdBy=order["username"], items=item_json, receipts=receipt_json)


@router.get("/purchase-orders")
def list_purchase_orders(session: SessionDep):
    ids=session.execute(text("SELECT purchase_order_id FROM purchase_orders ORDER BY ordered_at DESC,purchase_order_id DESC")).scalars()
    return [order_json(session, oid) for oid in ids]


@router.post("/purchase-orders")
def create_purchase_order(data: PurchaseOrderIn, session: SessionDep):
    try:
        actor=ensure_employee(session, data.createdBy)
        code="SUP-"+sha1(data.supplierName.strip().lower().encode()).hexdigest()[:12].upper()
        session.execute(text("INSERT INTO suppliers(supplier_code,supplier_name) VALUES(:code,:name) ON DUPLICATE KEY UPDATE supplier_name=VALUES(supplier_name)"), {"code": code,"name":data.supplierName.strip()})
        supplier=session.execute(text("SELECT supplier_id FROM suppliers WHERE supplier_code=:code"), {"code":code}).scalar_one()
        result=session.execute(text("INSERT INTO purchase_orders(purchase_order_number,supplier_id,expected_at,created_by) VALUES(:number,:supplier,:expected,:actor)"), {"number":data.number,"supplier":supplier,"expected":data.expectedAt,"actor":actor})
        oid=result.lastrowid
        for line in data.items:
            product=session.execute(text("SELECT sku,product_name,unit_name FROM products WHERE product_id=:id"), {"id":line.productId}).mappings().first()
            if not product: raise HTTPException(404, f"Product {line.productId} not found")
            session.execute(text("INSERT INTO purchase_order_items(purchase_order_id,product_id,sku_snapshot,product_name_snapshot,unit_snapshot,quantity_ordered,unit_cost) VALUES(:oid,:pid,:sku,:name,:unit,:qty,:cost)"), {"oid":oid,"pid":line.productId,"sku":product["sku"],"name":product["product_name"],"unit":product["unit_name"],"qty":line.quantity,"cost":line.unitCost})
        session.commit()
        return order_json(session, oid)
    except Exception:
        session.rollback()
        raise


@router.post("/purchase-orders/{order_id}/receipts")
def receive_purchase_order(order_id: int, data: ReceiveIn, session: SessionDep):
    try:
        actor=ensure_employee(session,data.receivedBy)
        order=session.execute(text("SELECT status FROM purchase_orders WHERE purchase_order_id=:id FOR UPDATE"), {"id":order_id}).first()
        if not order: raise HTTPException(404,"Purchase order not found")
        if order.status == "cancelled": raise HTTPException(409,"Purchase order is cancelled")
        rows=[]
        for line in data.items:
            row=session.execute(text("""SELECT i.*,p.product_id,p.stock_on_hand,p.cost_price FROM purchase_order_items i JOIN products p ON p.product_id=i.product_id WHERE i.purchase_order_item_id=:iid AND i.purchase_order_id=:oid FOR UPDATE"""), {"iid":line.purchaseOrderItemId,"oid":order_id}).mappings().first()
            if not row or line.quantity > float(row["quantity_ordered"]-row["quantity_received"]): raise HTTPException(409,"Received quantity exceeds the outstanding quantity")
            rows.append((line,row))
        receipt_number=f"GR-{datetime.now().strftime('%Y%m%d%H%M%S%f')}"
        rid=session.execute(text("INSERT INTO purchase_receipts(purchase_receipt_number,purchase_order_id,received_by,note) VALUES(:number,:oid,:actor,:note)"), {"number":receipt_number,"oid":order_id,"actor":actor,"note":data.note}).lastrowid
        for line,row in rows:
            session.execute(text("UPDATE purchase_order_items SET quantity_received=quantity_received+:qty WHERE purchase_order_item_id=:id"), {"qty":line.quantity,"id":line.purchaseOrderItemId})
            new_stock=float(row["stock_on_hand"])+line.quantity
            cost=((float(row["stock_on_hand"])*float(row["cost_price"]))+(line.quantity*float(row["unit_cost"]))) / new_stock if new_stock else float(row["unit_cost"])
            session.execute(text("UPDATE products SET stock_on_hand=:stock,cost_price=:cost WHERE product_id=:id"), {"stock":new_stock,"cost":cost,"id":row["product_id"]})
            session.execute(text("INSERT INTO purchase_receipt_items(purchase_receipt_id,purchase_order_item_id,product_id,sku_snapshot,product_name_snapshot,unit_snapshot,quantity_received,unit_cost) VALUES(:rid,:iid,:pid,:sku,:name,:unit,:qty,:cost)"), {"rid":rid,"iid":line.purchaseOrderItemId,"pid":row["product_id"],"sku":row["sku_snapshot"],"name":row["product_name_snapshot"],"unit":row["unit_snapshot"],"qty":line.quantity,"cost":row["unit_cost"]})
            session.execute(text("INSERT INTO stock_movements(product_id,movement_type,quantity,reference_type,reference_id,sku_snapshot,product_name_snapshot,unit_snapshot,note,created_by) VALUES(:pid,'inbound',:qty,'purchase',:rid,:sku,:name,:unit,:note,:actor)"), {"pid":row["product_id"],"qty":line.quantity,"rid":rid,"sku":row["sku_snapshot"],"name":row["product_name_snapshot"],"unit":row["unit_snapshot"],"note":data.note or 'Purchase receipt',"actor":actor})
        remaining=session.execute(text("SELECT COUNT(*) FROM purchase_order_items WHERE purchase_order_id=:oid AND quantity_received<quantity_ordered"), {"oid":order_id}).scalar_one()
        status="received" if remaining == 0 else "partially_received"
        session.execute(text("UPDATE purchase_orders SET status=:status WHERE purchase_order_id=:id"), {"status":status,"id":order_id})
        session.commit()
        return order_json(session,order_id)
    except Exception:
        session.rollback()
        raise


@router.post("/stock-movements")
def create_movement(data: MovementIn, session: SessionDep):
    product = None
    if data.productId.isdigit():
        product = session.execute(text("SELECT product_id,sku,product_name,unit_name,stock_on_hand FROM products WHERE product_id=:id"), {"id": data.productId}).mappings().first()
    if not product and data.sku:
        product = session.execute(text("SELECT product_id,sku,product_name,unit_name,stock_on_hand FROM products WHERE sku=:sku"), {"sku": data.sku}).mappings().first()
    if not product:
        raise HTTPException(404, "Product not found")
    movement_type = data.type
    ref_type = data.referenceType
    session.execute(text("""INSERT INTO stock_movements(product_id,movement_type,quantity,reference_type,sku_snapshot,product_name_snapshot,unit_snapshot,note)
        VALUES(:id,:type,:qty,:ref,:sku,:name,:unit,:note)"""),
        {"id": data.productId, "type": movement_type, "qty": data.quantity, "ref": ref_type,
         "sku": product["sku"], "name": product["product_name"], "unit": product["unit_name"], "note": data.source})
    session.commit()
    return {"status": "ok"}


@router.post("/stock-counts")
def submit_stock_count(data: StockCountIn, session: SessionDep):
    """Apply a physical stock count and write its stock ledger entries atomically."""
    try:
        employee_id = ensure_employee(session, data.actor)
        seen: set[str] = set()
        for item in data.items:
            if item.productId in seen:
                raise HTTPException(400, "A product can only appear once in a stock count")
            seen.add(item.productId)
            if not item.productId.isdigit():
                raise HTTPException(400, "Invalid product id")
            product = session.execute(text("""
                SELECT product_id,sku,product_name,unit_name,stock_on_hand
                FROM products WHERE product_id=:id AND is_active=1 FOR UPDATE
            """), {"id": item.productId}).mappings().first()
            if not product:
                raise HTTPException(404, f"Product {item.productId} not found")
            variance = item.countedStock - float(product["stock_on_hand"])
            if abs(variance) < 0.0005:
                continue
            movement_type = "adjustment_in" if variance > 0 else "adjustment_out"
            quantity = abs(variance)
            session.execute(text("UPDATE products SET stock_on_hand=:stock WHERE product_id=:id"),
                            {"stock": item.countedStock, "id": product["product_id"]})
            session.execute(text("""
                INSERT INTO stock_movements(product_id,movement_type,quantity,reference_type,
                    sku_snapshot,product_name_snapshot,unit_snapshot,note,created_by)
                VALUES(:id,:type,:qty,'adjustment',:sku,:name,:unit,:note,:actor)
            """), {"id": product["product_id"], "type": movement_type, "qty": quantity,
                  "sku": product["sku"], "name": product["product_name"], "unit": product["unit_name"],
                  "note": data.note.strip(), "actor": employee_id})
        session.commit()
    except HTTPException:
        session.rollback()
        raise
    except Exception:
        session.rollback()
        raise
    return product_rows(session)


def password_digest(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 310_000).hex()
    return f"pbkdf2_sha256$310000${salt}${digest}"


def password_matches(password: str, encoded: str) -> bool:
    try:
        algorithm, rounds, salt, expected = encoded.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        actual = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), int(rounds)).hex()
        return secrets.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


@router.get("/customers")
def list_customers(session: SessionDep):
    rows = session.execute(text("SELECT * FROM customers WHERE is_active=1 ORDER BY customer_id")).mappings()
    return [dict(id=str(r["customer_id"]), customerCode=r["customer_code"], type=r["customer_type"],
                 name=r["customer_name"], taxId=r["tax_id"] or "", contactName=r["contact_name"] or "",
                 phone=r["phone"] or "", email=r["email"] or "", billingAddress=r["billing_address"] or "",
                 shippingAddress=r["shipping_address"] or "") for r in rows]


@router.put("/customers")
def save_customers(data: CustomersIn, session: SessionDep):
    try:
        session.execute(text("UPDATE customers SET is_active=0"))
        for c in data.customers:
            session.execute(text("""INSERT INTO customers(customer_code,customer_type,customer_name,tax_id,contact_name,phone,email,billing_address,shipping_address)
                VALUES(:code,:type,:name,:tax,:contact,:phone,:email,:billing,:shipping)
                ON DUPLICATE KEY UPDATE customer_type=VALUES(customer_type),customer_name=VALUES(customer_name),tax_id=VALUES(tax_id),contact_name=VALUES(contact_name),phone=VALUES(phone),email=VALUES(email),billing_address=VALUES(billing_address),shipping_address=VALUES(shipping_address),is_active=1"""),
                {"code":c.customerCode,"type":c.type,"name":c.name,"tax":c.taxId or None,"contact":c.contactName or None,"phone":c.phone or None,"email":c.email or None,"billing":c.billingAddress or None,"shipping":c.shippingAddress or None})
        session.commit()
    except Exception:
        session.rollback()
        raise
    return list_customers(session)


@router.get("/users")
def list_users(session: SessionDep):
    rows=session.execute(text("""SELECT e.username,e.display_name,r.role_name FROM employees e JOIN employee_roles r ON r.role_id=e.role_id WHERE e.password_hash LIKE 'pbkdf2_sha256$%' AND e.is_active=1 ORDER BY e.employee_id""")).mappings()
    return [dict(username=r["username"],displayName=r["display_name"],role=r["role_name"],password="") for r in rows]


@router.put("/users")
def save_users(data: UsersIn, session: SessionDep):
    try:
        session.execute(text("UPDATE employees SET is_active=0 WHERE password_hash LIKE 'pbkdf2_sha256$%'") )
        for u in data.users:
            existing=session.execute(text("SELECT password_hash FROM employees WHERE username=:username"), {"username":u.username}).scalar()
            if not existing and not u.password:
                raise HTTPException(422, f"Password required for new user {u.username}")
            encoded=password_digest(u.password) if u.password else existing
            session.execute(text("""INSERT INTO employees(username,password_hash,display_name,role_id) SELECT :username,:hash,:display,role_id FROM employee_roles WHERE role_name=:role
                ON DUPLICATE KEY UPDATE display_name=VALUES(display_name),password_hash=:hash,role_id=(SELECT role_id FROM employee_roles WHERE role_name=:role),is_active=1"""),
                {"username":u.username,"hash":encoded,"display":u.displayName,"role":u.role})
        session.commit()
    except Exception:
        session.rollback()
        raise
    return list_users(session)


@router.post("/auth/login")
def login(data: LoginIn, session: SessionDep):
    row=session.execute(text("""SELECT e.password_hash,e.username,e.display_name,r.role_name FROM employees e JOIN employee_roles r ON r.role_id=e.role_id WHERE e.username=:username AND e.is_active=1"""), {"username":data.username.strip().lower()}).mappings().first()
    if not row or row["role_name"] != data.role or not password_matches(data.password,row["password_hash"]):
        raise HTTPException(401,"ชื่อผู้ใช้ รหัสผ่าน หรือบทบาทไม่ถูกต้อง")
    return dict(username=row["username"],displayName=row["display_name"],role=row["role_name"])


@router.get("/document-store")
def load_document_store(session: SessionDep):
    value=session.execute(text("SELECT state_json FROM frontend_app_state WHERE state_key='documents'")).scalar()
    if isinstance(value, str):
        value=json.loads(value)
    return value or {"quotations":[],"deliveries":[],"invoices":[],"receipts":[],"creditNotes":[]}


@router.put("/document-store")
def save_document_store(data: DocumentStoreIn, session: SessionDep):
    encoded=json.dumps(data.store,ensure_ascii=False,separators=(",",":"))
    session.execute(text("INSERT INTO frontend_app_state(state_key,state_json) VALUES('documents',:state) ON DUPLICATE KEY UPDATE state_json=VALUES(state_json)"), {"state":encoded})
    session.commit()
    return data.store
