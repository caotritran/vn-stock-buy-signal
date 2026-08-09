import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import auth, health, notifications, prices, run_now, signals, watchlist
from app.core.database import SessionLocal
from app.services.auth_service import seed_admin_user

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")

app = FastAPI(title="VN Stock Buy-Signal Alert API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _seed_admin_user_on_startup() -> None:
    db = SessionLocal()
    try:
        seed_admin_user(db)
    finally:
        db.close()


app.include_router(health.router)
app.include_router(auth.router)
app.include_router(watchlist.router)
app.include_router(prices.router)
app.include_router(signals.router)
app.include_router(run_now.router)
app.include_router(notifications.router)
