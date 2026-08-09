from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr

from app.models.watchlist import AssetType


class WatchlistBase(BaseModel):
    symbol: str
    asset_type: AssetType = AssetType.stock
    rs_window_days: int | None = None
    rs_threshold_pct: float | None = None
    drawdown_lookback_days: int | None = None
    drawdown_threshold_pct: float | None = None
    rsi_threshold: float | None = None
    volume_multiplier: float | None = None
    alert_email: EmailStr | None = None
    is_active: bool = True


class WatchlistCreate(WatchlistBase):
    pass


class WatchlistUpdate(BaseModel):
    asset_type: AssetType | None = None
    rs_window_days: int | None = None
    rs_threshold_pct: float | None = None
    drawdown_lookback_days: int | None = None
    drawdown_threshold_pct: float | None = None
    rsi_threshold: float | None = None
    volume_multiplier: float | None = None
    alert_email: EmailStr | None = None
    is_active: bool | None = None


class WatchlistOut(WatchlistBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime
