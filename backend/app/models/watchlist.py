import enum
from datetime import datetime

from sqlalchemy import Boolean, DateTime, Enum, Float, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class AssetType(str, enum.Enum):
    stock = "stock"
    etf = "etf"


class Watchlist(Base):
    __tablename__ = "watchlist"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    symbol: Mapped[str] = mapped_column(String(20), unique=True, index=True, nullable=False)
    asset_type: Mapped[AssetType] = mapped_column(Enum(AssetType), nullable=False, default=AssetType.stock)

    # Per-item threshold overrides. NULL = use system default.
    rs_window_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    rs_threshold_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    drawdown_lookback_days: Mapped[int | None] = mapped_column(Integer, nullable=True)
    drawdown_threshold_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    rsi_threshold: Mapped[float | None] = mapped_column(Float, nullable=True)
    volume_multiplier: Mapped[float | None] = mapped_column(Float, nullable=True)

    alert_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    # Set once the daily job has auto-run a historical backfill for this item
    # (only ever done once, the first time enough price history is available -
    # subsequent backfills are user-triggered via POST .../backfill-signals).
    backfilled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
