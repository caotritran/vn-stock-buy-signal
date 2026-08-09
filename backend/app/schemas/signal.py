from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class SignalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    symbol: str
    trigger_date: date
    rs_return_pct: float
    drawdown_pct: float
    rsi_value: float
    volume_spike_ratio: float
    close_price: float
    email_sent: bool
    created_at: datetime


class LatestSignalStatus(BaseModel):
    symbol: str
    asset_type: str
    layer1_pass: bool | None
    layer2_pass: bool | None
    layer3_pass: bool | None
    buy_signal: bool | None
    rs_return_pct: float | None
    drawdown_pct: float | None
    rsi_value: float | None
    volume_spike_ratio: float | None
    error: str | None = None


class RunNowResult(BaseModel):
    run_date: date
    vnindex_fetch_error: str | None
    results: list[LatestSignalStatus]
