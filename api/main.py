"""Regăsit API. Run: uvicorn api.main:app --port 8000"""

from __future__ import annotations

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from .db import init_db
from .deps import ApiError
from .routers import admin, auth, catalog, claims, review, sources

PREFIX = "/api/v1"


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield

app = FastAPI(title="Regăsit API", version="0.1.0", docs_url=f"{PREFIX}/docs",
              openapi_url=f"{PREFIX}/openapi.json", lifespan=lifespan)

origins = [o.strip() for o in os.environ.get("REGASIT_CORS", "http://localhost:3000").split(",") if o.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])


def _err(status: int, code: str, msg: str, **extra) -> JSONResponse:
    return JSONResponse({"error": {"code": code, "message_ro": msg, **extra}}, status_code=status)


@app.exception_handler(ApiError)
async def _api_error(_: Request, e: ApiError):
    return _err(e.status, e.code, e.message_ro)


@app.exception_handler(RequestValidationError)
async def _validation(_: Request, e: RequestValidationError):
    fields = [".".join(str(p) for p in x["loc"][1:]) for x in e.errors()]
    return _err(422, "validation", "Date invalide: " + ", ".join(fields), fields=fields)


@app.exception_handler(StarletteHTTPException)
async def _http(_: Request, e: StarletteHTTPException):
    return _err(e.status_code, "http_error", "Resursa nu a fost găsită." if e.status_code == 404 else str(e.detail))


@app.exception_handler(Exception)
async def _crash(_: Request, e: Exception):
    return _err(500, "internal", "Eroare internă. Încearcă din nou.")


for r in (auth.router, sources.router, catalog.router, review.router, admin.router, claims.router):
    app.include_router(r, prefix=PREFIX)


@app.get(f"{PREFIX}/health")
def health():
    return {"ok": True}
