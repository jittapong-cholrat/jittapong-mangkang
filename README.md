# Charoensap

## Start the full app with Docker

1. Copy `.env.example` to `.env` and set strong database passwords.
2. From this folder, run:

   ```sh
   docker compose up --build
   ```

3. Open `http://localhost:3000`.

The frontend is served by Nginx, which forwards `/api` requests to FastAPI.
FastAPI connects to the MySQL container over the Compose network. The database
schema initializes on the first start, and data persists in the `mysql_data`
volume.

Useful endpoints:

- App: `http://localhost:3000`
- API docs: `http://localhost:8000/docs`
- API/database health: `http://localhost:8000/api/health`

To stop the services while keeping database data, run `docker compose down`.
To remove the database volume as well, run `docker compose down -v`.
# jittapong-mangkang
