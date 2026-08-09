"""Shared helper to load and align a symbol's close/volume series with VNIndex's close series on their common trading dates."""

from datetime import date

import pandas as pd
from sqlalchemy.orm import Session

from app.core.config import settings
from app.services import price_repository


def load_aligned_series(
    db: Session, symbol: str, max_lookback: int
) -> tuple[pd.Series, pd.Series, pd.Series, list[date]]:
    """
    Returns (aligned_symbol_close, aligned_symbol_volume, aligned_vnindex_close, common_dates)
    where all series share the same index, ordered ascending by date, and
    common_dates has at least max_lookback entries.

    Raises ValueError if there isn't enough overlapping history.
    """
    symbol_close, symbol_volume, symbol_dates = price_repository.get_close_and_volume_series(
        db, symbol, max_lookback
    )
    vnindex_close, _, vnindex_dates = price_repository.get_close_and_volume_series(
        db, settings.vnindex_symbol, max_lookback
    )

    if not symbol_dates or not vnindex_dates:
        raise ValueError("no price history available")

    common_dates = sorted(set(symbol_dates) & set(vnindex_dates))
    if len(common_dates) < max_lookback:
        raise ValueError(
            f"not enough overlapping trading history: have {len(common_dates)}, need {max_lookback}"
        )

    symbol_idx = {d: i for i, d in enumerate(symbol_dates)}
    vnindex_idx = {d: i for i, d in enumerate(vnindex_dates)}

    aligned_close = symbol_close.iloc[[symbol_idx[d] for d in common_dates]].reset_index(drop=True)
    aligned_volume = symbol_volume.iloc[[symbol_idx[d] for d in common_dates]].reset_index(drop=True)
    aligned_vnindex_close = vnindex_close.iloc[[vnindex_idx[d] for d in common_dates]].reset_index(drop=True)

    return aligned_close, aligned_volume, aligned_vnindex_close, common_dates
