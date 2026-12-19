-- Charoensap inventory and sales database
-- Target: MySQL 8.0+

CREATE DATABASE IF NOT EXISTS charoensap_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE charoensap_db;

-- Keeps UI audit metadata and document relationships while the document screens
-- are being migrated to their normalized tables.
CREATE TABLE IF NOT EXISTS frontend_app_state (
  state_key VARCHAR(40) NOT NULL,
  state_json JSON NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (state_key)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS employee_roles (
  role_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  role_name VARCHAR(50) NOT NULL,
  PRIMARY KEY (role_id),
  UNIQUE KEY uq_employee_roles_name (role_name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS employees (
  employee_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(100) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(150) NOT NULL,
  role_id BIGINT UNSIGNED NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (employee_id),
  UNIQUE KEY uq_employees_username (username),
  CONSTRAINT fk_employees_role FOREIGN KEY (role_id)
    REFERENCES employee_roles (role_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customers (
  customer_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_code VARCHAR(40) NOT NULL,
  customer_type ENUM('general', 'corporate') NOT NULL DEFAULT 'general',
  customer_name VARCHAR(200) NOT NULL,
  tax_id VARCHAR(20) NULL,
  contact_name VARCHAR(150) NULL,
  phone VARCHAR(30) NULL,
  email VARCHAR(254) NULL,
  billing_address TEXT NULL,
  shipping_address TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (customer_id),
  UNIQUE KEY uq_customers_code (customer_code),
  KEY ix_customers_tax_id (tax_id)
) ENGINE=InnoDB;

-- Add the soft-delete flag to databases created from earlier revisions.
SET @customer_active_ddl = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = DATABASE() AND table_name = 'customers' AND column_name = 'is_active') = 0,
  'ALTER TABLE customers ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE',
  'SELECT 1'
);
PREPARE customer_active_stmt FROM @customer_active_ddl;
EXECUTE customer_active_stmt;
DEALLOCATE PREPARE customer_active_stmt;

CREATE TABLE IF NOT EXISTS product_categories (
  category_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_name VARCHAR(120) NOT NULL,
  PRIMARY KEY (category_id),
  UNIQUE KEY uq_product_categories_name (category_name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS product_statuses (
  product_status_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  status_name VARCHAR(50) NOT NULL,
  PRIMARY KEY (product_status_id),
  UNIQUE KEY uq_product_statuses_name (status_name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS products (
  product_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  sku VARCHAR(60) NOT NULL,
  product_name VARCHAR(200) NOT NULL,
  category_id BIGINT UNSIGNED NULL,
  unit_name VARCHAR(40) NOT NULL,
  sale_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  cost_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  stock_on_hand DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  minimum_stock DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  product_status_id BIGINT UNSIGNED NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (product_id),
  UNIQUE KEY uq_products_sku (sku),
  KEY ix_products_category (category_id),
  CONSTRAINT fk_products_category FOREIGN KEY (category_id)
    REFERENCES product_categories (category_id) ON DELETE SET NULL,
  CONSTRAINT fk_products_status FOREIGN KEY (product_status_id)
    REFERENCES product_statuses (product_status_id) ON DELETE SET NULL,
  CONSTRAINT ck_products_prices CHECK (sale_price >= 0 AND cost_price >= 0),
  CONSTRAINT ck_products_stock CHECK (stock_on_hand >= 0 AND minimum_stock >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payment_terms (
  payment_term_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  term_name VARCHAR(100) NOT NULL,
  term_description VARCHAR(255) NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (payment_term_id),
  UNIQUE KEY uq_payment_terms_name (term_name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS suppliers (
  supplier_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  supplier_code VARCHAR(40) NOT NULL,
  supplier_name VARCHAR(200) NOT NULL,
  tax_id VARCHAR(20) NULL,
  contact_name VARCHAR(150) NULL,
  phone VARCHAR(30) NULL,
  email VARCHAR(254) NULL,
  address TEXT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (supplier_id),
  UNIQUE KEY uq_suppliers_code (supplier_code),
  KEY ix_suppliers_name (supplier_name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_orders (
  purchase_order_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  purchase_order_number VARCHAR(40) NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  status ENUM('ordered', 'partially_received', 'received', 'cancelled') NOT NULL DEFAULT 'ordered',
  ordered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expected_at DATE NULL,
  created_by BIGINT UNSIGNED NOT NULL,
  note VARCHAR(1000) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (purchase_order_id),
  UNIQUE KEY uq_purchase_orders_number (purchase_order_number),
  KEY ix_purchase_orders_supplier_date (supplier_id, ordered_at),
  KEY ix_purchase_orders_status (status),
  CONSTRAINT fk_purchase_orders_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (supplier_id),
  CONSTRAINT fk_purchase_orders_employee FOREIGN KEY (created_by) REFERENCES employees (employee_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_order_items (
  purchase_order_item_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  purchase_order_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NULL,
  sku_snapshot VARCHAR(60) NOT NULL,
  product_name_snapshot VARCHAR(200) NOT NULL,
  unit_snapshot VARCHAR(40) NOT NULL,
  quantity_ordered DECIMAL(12,3) NOT NULL,
  quantity_received DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  unit_cost DECIMAL(12,2) NOT NULL,
  PRIMARY KEY (purchase_order_item_id),
  KEY ix_purchase_order_items_order (purchase_order_id),
  KEY ix_purchase_order_items_product (product_id),
  CONSTRAINT fk_purchase_order_items_order FOREIGN KEY (purchase_order_id)
    REFERENCES purchase_orders (purchase_order_id) ON DELETE CASCADE,
  CONSTRAINT fk_purchase_order_items_product FOREIGN KEY (product_id)
    REFERENCES products (product_id) ON DELETE SET NULL,
  CONSTRAINT ck_purchase_order_items_values CHECK (
    quantity_ordered > 0 AND quantity_received >= 0 AND quantity_received <= quantity_ordered AND unit_cost >= 0
  )
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_receipts (
  purchase_receipt_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  purchase_receipt_number VARCHAR(40) NOT NULL,
  purchase_order_id BIGINT UNSIGNED NOT NULL,
  received_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  received_by BIGINT UNSIGNED NOT NULL,
  note VARCHAR(1000) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (purchase_receipt_id),
  UNIQUE KEY uq_purchase_receipts_number (purchase_receipt_number),
  KEY ix_purchase_receipts_order_date (purchase_order_id, received_at),
  CONSTRAINT fk_purchase_receipts_order FOREIGN KEY (purchase_order_id)
    REFERENCES purchase_orders (purchase_order_id),
  CONSTRAINT fk_purchase_receipts_employee FOREIGN KEY (received_by)
    REFERENCES employees (employee_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_receipt_items (
  purchase_receipt_item_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  purchase_receipt_id BIGINT UNSIGNED NOT NULL,
  purchase_order_item_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  sku_snapshot VARCHAR(60) NOT NULL,
  product_name_snapshot VARCHAR(200) NOT NULL,
  unit_snapshot VARCHAR(40) NOT NULL,
  quantity_received DECIMAL(12,3) NOT NULL,
  unit_cost DECIMAL(12,2) NOT NULL,
  PRIMARY KEY (purchase_receipt_item_id),
  KEY ix_purchase_receipt_items_receipt (purchase_receipt_id),
  KEY ix_purchase_receipt_items_order_item (purchase_order_item_id),
  CONSTRAINT fk_purchase_receipt_items_receipt FOREIGN KEY (purchase_receipt_id)
    REFERENCES purchase_receipts (purchase_receipt_id) ON DELETE CASCADE,
  CONSTRAINT fk_purchase_receipt_items_order_item FOREIGN KEY (purchase_order_item_id)
    REFERENCES purchase_order_items (purchase_order_item_id),
  CONSTRAINT fk_purchase_receipt_items_product FOREIGN KEY (product_id)
    REFERENCES products (product_id),
  CONSTRAINT ck_purchase_receipt_items_values CHECK (quantity_received > 0 AND unit_cost >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS quotations (
  quotation_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  quotation_number VARCHAR(40) NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  seller_id BIGINT UNSIGNED NOT NULL,
  payment_term_id BIGINT UNSIGNED NULL,
  status ENUM('draft', 'sent', 'approved', 'rejected', 'expired', 'cancelled') NOT NULL DEFAULT 'draft',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATE NULL,
  requested_delivery_at DATE NULL,
  subtotal DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  vat_rate DECIMAL(5,4) NOT NULL DEFAULT 0.0700,
  vat_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  notes TEXT NULL,
  cancelled_at DATETIME NULL,
  cancel_reason VARCHAR(500) NULL,
  PRIMARY KEY (quotation_id),
  UNIQUE KEY uq_quotations_number (quotation_number),
  KEY ix_quotations_customer_date (customer_id, created_at),
  CONSTRAINT fk_quotations_customer FOREIGN KEY (customer_id) REFERENCES customers (customer_id),
  CONSTRAINT fk_quotations_seller FOREIGN KEY (seller_id) REFERENCES employees (employee_id),
  CONSTRAINT fk_quotations_payment_term FOREIGN KEY (payment_term_id)
    REFERENCES payment_terms (payment_term_id) ON DELETE SET NULL,
  CONSTRAINT ck_quotations_amounts CHECK (subtotal >= 0 AND vat_amount >= 0 AND total_amount >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS quotation_items (
  quotation_item_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  quotation_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NULL,
  sku_snapshot VARCHAR(60) NOT NULL,
  product_name_snapshot VARCHAR(200) NOT NULL,
  unit_snapshot VARCHAR(40) NOT NULL,
  quantity DECIMAL(12,3) NOT NULL,
  unit_price DECIMAL(12,2) NOT NULL,
  line_subtotal DECIMAL(12,2) NOT NULL,
  PRIMARY KEY (quotation_item_id),
  KEY ix_quotation_items_quotation (quotation_id),
  CONSTRAINT fk_quotation_items_quotation FOREIGN KEY (quotation_id)
    REFERENCES quotations (quotation_id) ON DELETE CASCADE,
  CONSTRAINT fk_quotation_items_product FOREIGN KEY (product_id)
    REFERENCES products (product_id) ON DELETE SET NULL,
  CONSTRAINT ck_quotation_items_values CHECK (quantity > 0 AND unit_price >= 0 AND line_subtotal >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS delivery_notes (
  delivery_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  delivery_number VARCHAR(40) NULL,
  quotation_id BIGINT UNSIGNED NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  seller_id BIGINT UNSIGNED NOT NULL,
  status ENUM('draft', 'awaiting_warehouse', 'delivered', 'return_pending', 'cancelled') NOT NULL DEFAULT 'draft',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  delivered_at DATETIME NULL,
  requested_delivery_at DATE NULL,
  cancelled_at DATETIME NULL,
  cancel_reason VARCHAR(500) NULL,
  PRIMARY KEY (delivery_id),
  UNIQUE KEY uq_delivery_notes_number (delivery_number),
  KEY ix_delivery_notes_customer_date (customer_id, delivered_at),
  CONSTRAINT fk_delivery_notes_quotation FOREIGN KEY (quotation_id)
    REFERENCES quotations (quotation_id) ON DELETE SET NULL,
  CONSTRAINT fk_delivery_notes_customer FOREIGN KEY (customer_id) REFERENCES customers (customer_id),
  CONSTRAINT fk_delivery_notes_seller FOREIGN KEY (seller_id) REFERENCES employees (employee_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS delivery_items (
  delivery_item_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  delivery_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NULL,
  sku_snapshot VARCHAR(60) NOT NULL,
  product_name_snapshot VARCHAR(200) NOT NULL,
  unit_snapshot VARCHAR(40) NOT NULL,
  quantity DECIMAL(12,3) NOT NULL,
  unit_price DECIMAL(12,2) NOT NULL,
  unit_cost DECIMAL(12,2) NULL,
  PRIMARY KEY (delivery_item_id),
  KEY ix_delivery_items_delivery (delivery_id),
  CONSTRAINT fk_delivery_items_delivery FOREIGN KEY (delivery_id)
    REFERENCES delivery_notes (delivery_id) ON DELETE CASCADE,
  CONSTRAINT fk_delivery_items_product FOREIGN KEY (product_id)
    REFERENCES products (product_id) ON DELETE SET NULL,
  CONSTRAINT ck_delivery_items_values CHECK (quantity > 0 AND unit_price >= 0 AND (unit_cost IS NULL OR unit_cost >= 0))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tax_invoices (
  invoice_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  invoice_number VARCHAR(40) NULL,
  delivery_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  issued_by BIGINT UNSIGNED NOT NULL,
  status ENUM('waiting', 'partial', 'paid', 'overdue', 'cancelled') NOT NULL DEFAULT 'waiting',
  issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  due_at DATE NOT NULL,
  subtotal DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  vat_rate DECIMAL(5,4) NOT NULL DEFAULT 0.0700,
  vat_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  cancelled_at DATETIME NULL,
  cancel_reason VARCHAR(500) NULL,
  PRIMARY KEY (invoice_id),
  UNIQUE KEY uq_tax_invoices_number (invoice_number),
  KEY ix_tax_invoices_issued_at (issued_at, status),
  KEY ix_tax_invoices_customer (customer_id),
  CONSTRAINT fk_tax_invoices_delivery FOREIGN KEY (delivery_id) REFERENCES delivery_notes (delivery_id),
  CONSTRAINT fk_tax_invoices_customer FOREIGN KEY (customer_id) REFERENCES customers (customer_id),
  CONSTRAINT fk_tax_invoices_issuer FOREIGN KEY (issued_by) REFERENCES employees (employee_id),
  CONSTRAINT ck_tax_invoices_amounts CHECK (subtotal >= 0 AND vat_amount >= 0 AND total_amount >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tax_invoice_items (
  invoice_item_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  invoice_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NULL,
  sku_snapshot VARCHAR(60) NOT NULL,
  product_name_snapshot VARCHAR(200) NOT NULL,
  unit_snapshot VARCHAR(40) NOT NULL,
  quantity DECIMAL(12,3) NOT NULL,
  unit_price DECIMAL(12,2) NOT NULL,
  unit_cost DECIMAL(12,2) NULL,
  line_subtotal DECIMAL(12,2) NOT NULL,
  line_cost DECIMAL(12,2) NULL,
  PRIMARY KEY (invoice_item_id),
  KEY ix_tax_invoice_items_invoice (invoice_id),
  KEY ix_tax_invoice_items_product (product_id),
  CONSTRAINT fk_tax_invoice_items_invoice FOREIGN KEY (invoice_id)
    REFERENCES tax_invoices (invoice_id) ON DELETE CASCADE,
  CONSTRAINT fk_tax_invoice_items_product FOREIGN KEY (product_id)
    REFERENCES products (product_id) ON DELETE SET NULL,
  CONSTRAINT ck_tax_invoice_items_values CHECK (
    quantity > 0 AND unit_price >= 0 AND line_subtotal >= 0 AND
    (unit_cost IS NULL OR unit_cost >= 0) AND (line_cost IS NULL OR line_cost >= 0)
  )
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS receipts (
  receipt_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  receipt_number VARCHAR(40) NULL,
  invoice_id BIGINT UNSIGNED NOT NULL,
  received_by BIGINT UNSIGNED NOT NULL,
  amount_received DECIMAL(12,2) NOT NULL,
  received_at DATETIME NOT NULL,
  status ENUM('issued', 'cancelled') NOT NULL DEFAULT 'issued',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  cancelled_at DATETIME NULL,
  cancel_reason VARCHAR(500) NULL,
  PRIMARY KEY (receipt_id),
  UNIQUE KEY uq_receipts_number (receipt_number),
  KEY ix_receipts_invoice_date (invoice_id, received_at),
  CONSTRAINT fk_receipts_invoice FOREIGN KEY (invoice_id) REFERENCES tax_invoices (invoice_id),
  CONSTRAINT fk_receipts_employee FOREIGN KEY (received_by) REFERENCES employees (employee_id),
  CONSTRAINT ck_receipts_amount CHECK (amount_received > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS credit_notes (
  credit_note_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  credit_note_number VARCHAR(40) NOT NULL,
  invoice_id BIGINT UNSIGNED NOT NULL,
  delivery_id BIGINT UNSIGNED NOT NULL,
  issued_by BIGINT UNSIGNED NOT NULL,
  reason ENUM('return', 'discount', 'wrong_price', 'other') NOT NULL,
  details VARCHAR(1000) NULL,
  status ENUM('issued', 'cancelled') NOT NULL DEFAULT 'issued',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  return_confirmed_at DATETIME NULL,
  subtotal DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  vat_rate DECIMAL(5,4) NOT NULL DEFAULT 0.0700,
  vat_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  cancelled_at DATETIME NULL,
  cancel_reason VARCHAR(500) NULL,
  PRIMARY KEY (credit_note_id),
  UNIQUE KEY uq_credit_notes_number (credit_note_number),
  KEY ix_credit_notes_invoice_date (invoice_id, created_at),
  CONSTRAINT fk_credit_notes_invoice FOREIGN KEY (invoice_id) REFERENCES tax_invoices (invoice_id),
  CONSTRAINT fk_credit_notes_delivery FOREIGN KEY (delivery_id) REFERENCES delivery_notes (delivery_id),
  CONSTRAINT fk_credit_notes_issuer FOREIGN KEY (issued_by) REFERENCES employees (employee_id),
  CONSTRAINT ck_credit_notes_amounts CHECK (subtotal >= 0 AND vat_amount >= 0 AND total_amount >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS credit_note_items (
  credit_note_item_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  credit_note_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NULL,
  sku_snapshot VARCHAR(60) NOT NULL,
  product_name_snapshot VARCHAR(200) NOT NULL,
  unit_snapshot VARCHAR(40) NOT NULL,
  quantity DECIMAL(12,3) NOT NULL DEFAULT 0.000,
  unit_price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  line_subtotal DECIMAL(12,2) NOT NULL,
  PRIMARY KEY (credit_note_item_id),
  KEY ix_credit_note_items_note (credit_note_id),
  CONSTRAINT fk_credit_note_items_note FOREIGN KEY (credit_note_id)
    REFERENCES credit_notes (credit_note_id) ON DELETE CASCADE,
  CONSTRAINT fk_credit_note_items_product FOREIGN KEY (product_id)
    REFERENCES products (product_id) ON DELETE SET NULL,
  CONSTRAINT ck_credit_note_items_values CHECK (quantity >= 0 AND unit_price >= 0 AND line_subtotal >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stock_movements (
  movement_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  product_id BIGINT UNSIGNED NOT NULL,
  movement_type ENUM('inbound', 'sale', 'return_in', 'damaged', 'adjustment_in', 'adjustment_out') NOT NULL,
  quantity DECIMAL(12,3) NOT NULL,
  occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reference_type ENUM('opening_balance', 'manual', 'delivery', 'credit_note', 'purchase', 'adjustment') NOT NULL,
  reference_id BIGINT UNSIGNED NULL,
  sku_snapshot VARCHAR(60) NOT NULL,
  product_name_snapshot VARCHAR(200) NOT NULL,
  unit_snapshot VARCHAR(40) NOT NULL,
  note VARCHAR(500) NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (movement_id),
  KEY ix_stock_movements_product_time (product_id, occurred_at),
  KEY ix_stock_movements_reference (reference_type, reference_id),
  CONSTRAINT fk_stock_movements_product FOREIGN KEY (product_id) REFERENCES products (product_id),
  CONSTRAINT fk_stock_movements_employee FOREIGN KEY (created_by)
    REFERENCES employees (employee_id) ON DELETE SET NULL,
  CONSTRAINT ck_stock_movements_quantity CHECK (quantity > 0)
) ENGINE=InnoDB;

-- The quantity column is positive; movement_type determines whether stock is added or removed.
-- reference_id intentionally supports different source document tables; validate it in the application.

INSERT INTO employee_roles (role_name)
VALUES ('admin'), ('account'), ('sale'), ('stock')
ON DUPLICATE KEY UPDATE role_name = VALUES(role_name);

INSERT INTO product_statuses (status_name)
VALUES ('active'), ('inactive'), ('discontinued')
ON DUPLICATE KEY UPDATE status_name = VALUES(status_name);

INSERT INTO payment_terms (term_name, term_description)
VALUES ('เงินสด', 'ชำระเงินสด'), ('เครดิต 7 วัน', 'ชำระภายใน 7 วัน'), ('เครดิต 30 วัน', 'ชำระภายใน 30 วัน')
ON DUPLICATE KEY UPDATE term_description = VALUES(term_description);
