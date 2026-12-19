# Charoensap Flow

## Run the project for local review

1. Copy `.env.example` to `.env` in the project root. The example contains development-only credentials for a local Docker setup.
2. From this folder, run:

   ```sh
   docker compose up --build
   ```

3. Open `http://localhost:3000`.

The frontend is served by Nginx, which forwards `/api` requests to FastAPI.
FastAPI connects to MySQL over the Compose network. On first start, MySQL
initializes its schema from `backend/database/schema.sql`; data persists in the
`mysql_data` volume.

Useful endpoints:

- App: `http://localhost:3000`
- API docs: `http://localhost:8000/docs`
- API/database health: `http://localhost:8000/api/health`

To stop the services while keeping database data, run `docker compose down`.
To remove the database volume as well, run `docker compose down -v`.

The `.env` file is intentionally not committed. `.env.example` is safe to share
and contains local development credentials only; replace them before deployment.
