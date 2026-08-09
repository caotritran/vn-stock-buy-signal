from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_auth
from app.core.database import get_db
from app.jobs.daily_job import run_daily_job
from app.models.watchlist import Watchlist
from app.schemas.signal import LatestSignalStatus, RunNowResult

router = APIRouter(tags=["run-now"], dependencies=[Depends(require_auth)])


@router.post("/run-now", response_model=RunNowResult)
def run_now(db: Session = Depends(get_db)):
    items = list(db.execute(select(Watchlist).where(Watchlist.is_active.is_(True))).scalars().all())
    report = run_daily_job(db, items)

    asset_type_by_symbol = {item.symbol: item.asset_type.value for item in items}

    results = []
    for outcome in report.outcomes:
        signal = outcome.signal
        results.append(
            LatestSignalStatus(
                symbol=outcome.symbol,
                asset_type=asset_type_by_symbol.get(outcome.symbol, "stock"),
                layer1_pass=signal.layer1_pass if signal else None,
                layer2_pass=signal.layer2_pass if signal else None,
                layer3_pass=signal.layer3_pass if signal else None,
                buy_signal=signal.buy_signal if signal else None,
                rs_return_pct=signal.rs_return_pct if signal else None,
                drawdown_pct=signal.drawdown_pct if signal else None,
                rsi_value=signal.rsi_value if signal else None,
                volume_spike_ratio=signal.volume_spike_ratio if signal else None,
                error=outcome.error,
            )
        )

    return RunNowResult(
        run_date=report.run_date,
        vnindex_fetch_error=report.vnindex_fetch_error,
        results=results,
    )
