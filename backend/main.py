from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from database import get_session
from api import router as api_router

SessionDep = Annotated[Session, Depends(get_session)]


@asynccontextmanager
async def lifespan(app: FastAPI):
    # The schema is managed by database/schema.sql; do not create a second schema here.
    yield


app = FastAPI(title="Charoensap API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:5174"],
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(api_router)


@app.get("/api/health")
def health(session: SessionDep):
    session.execute(text("SELECT 1"))
    return {"status": "ok", "database": "ok"}


@app.get("/")
def index():
    return {"message": "Charoensap API", "health": "/api/health", "docs": "/docs"}
