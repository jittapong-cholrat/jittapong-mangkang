# Backend

FastAPI backend scaffold adapted from `C:\dew\demo\backend` for this project's
MySQL schema. It uses SQLAlchemy sessions with PyMySQL. The database schema is
managed separately by [`database/schema.sql`](database/schema.sql); the app
does not create or modify tables on startup.

## Run locally

Create a virtual environment, install the project dependencies, apply
[`database/schema.sql`](database/schema.sql), and set the database environment
variables shown in [`.env.example`](.env.example). For example, with `uv`:

```sh
uv sync
uv run fastapi dev main.py
```

The API is available at `http://127.0.0.1:8000`; interactive docs are at
`/docs`, and `GET /api/health` checks the database connection. The Vite dev
server runs on port `5174` and proxies `/api` to the backend.

Endpoints for products, categories, stock movements, purchasing, customers,
user accounts, login, and sales document state are connected to this backend.
Customer and account data use their MySQL tables. Document data currently uses
the `frontend_app_state` JSON table so the frontend's audit history and draft
fields remain available; the relational document tables remain the target for
a later migration.

The frontend expects the API at `http://localhost:8000`. Set `VITE_API_URL` in
the frontend environment to change the API origin. For local Vite development,
the `/api` path is proxied to `http://localhost:8000`. The first frontend load
seeds the database with sample products/categories when those tables are empty,
migrates local customer/document data when the server is empty, and seeds demo
accounts on an empty user table.

## Run with Docker

From the project root, copy `.env.example` to `.env`, replace both passwords,
then run:

```sh
docker compose up --build
```

Open the frontend at `http://localhost:3000`, API docs at
`http://localhost:8000/docs`, and the database health check at
`http://localhost:8000/api/health`. Docker Compose initializes MySQL from
`database/schema.sql` on the first database start and keeps data in the named
`mysql_data` volume.

## Database schema

Database schema for the project is in [`database/schema.sql`](database/schema.sql).

## Database engine

The schema targets MySQL 8.0+ and creates the `charoensap_db` database using `utf8mb4`.

Run it with the MySQL command line client:

```sh
mysql -u YOUR_USER -p < database/schema.sql
```

## Reports

- Sales reports should read issued rows from `tax_invoices` and `tax_invoice_items`. Use `line_subtotal` for sales before VAT and `line_cost` for cost of sales. Subtract issued `credit_notes` / `credit_note_items` according to the report's credit-note date policy.
- Stock movement reports should aggregate `stock_movements` by `occurred_at`, `product_id`, and `movement_type`. The quantity is always positive; the movement type tells whether it increases or decreases stock.
- `products.stock_on_hand` is a current balance/cache. `stock_movements` is the audit history.
- `unit_cost` and `unit_price` on document items are snapshots. Do not recalculate old document values from the current product record.

## Added items beyond the diagram

- `quotation_items`, `delivery_items`, and `tax_invoice_items`: documents can contain multiple products, so their lines belong in separate tables.
- `unit_cost` / `line_cost` on delivery and invoice items: required for historical cost and gross-profit reporting.
- VAT rate, VAT amount, subtotal, and total on quotation, invoice, and credit-note headers: preserve the amounts printed on each document.
- `credit_notes` and `credit_note_items`: needed to represent returns, discounts, and corrections without rewriting the original invoice.
- `stock_movements`: ledger for stock received, delivered, returned, damaged, and adjusted.
- `suppliers`, `purchase_orders`, `purchase_order_items`, `purchase_receipts`, and `purchase_receipt_items`: preserve purchase orders and partial/full receiving history.
- `password_hash` rather than a plain-text password field.

Purchase orders and receipts are connected to the backend tables. Document
screens currently preserve their complete UI state in the `frontend_app_state`
JSON table; the normalized document tables are not yet used by those screens.
