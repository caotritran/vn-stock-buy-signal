"""
Thin wrapper around the `vnstock` library for fetching EOD OHLCV data.

Isolated in its own module so the rest of the app depends on a small,
stable interface instead of vnstock's API surface directly (vnstock has
changed its API across versions historically).
"""

import logging
from datetime import date, timedelta

import pandas as pd

logger = logging.getLogger(__name__)


class VnstockFetchError(Exception):
    pass


_EMPTY_COLUMNS = ["time", "open", "high", "low", "close", "volume"]

# vnstock raises a plain ValueError with this message (rather than returning
# an empty DataFrame) when a requested range has no trading data - e.g. the
# incremental fetch runs before today's session has published data yet, or
# the range lands entirely on a non-trading day. This is an expected,
# frequent occurrence (not a real fetch failure), so it's treated as "no new
# bars" rather than propagated as VnstockFetchError.
_NO_DATA_MESSAGE = "Không tìm thấy dữ liệu"

# vnstock's Quote() constructor classifies the asset type from the symbol's
# length/pattern (see vnstock.core.utils.parser.get_asset_type) and raises
# this specific message for any 7- or 9-character symbol that doesn't match
# a known derivative/bond pattern - regardless of whether the symbol is
# actually invalid or is simply a real ticker vnstock's heuristic doesn't
# recognize. Surfaced as a clearer, actionable message instead of vnstock's
# internal classification-error wording.
_INVALID_DERIVATIVE_MESSAGE = "Invalid derivative symbol"


def _get_history(symbol: str, start_date: str, end_date: str) -> pd.DataFrame:
    """
    Fetch OHLCV history for a single symbol from vnstock.

    Uses vnstock's `Quote` class directly (not `Vnstock().stock(...)`,
    which eagerly constructs a `Company` object and fetches company-profile
    data we never use here - that endpoint has been observed to fail with
    unrelated errors, e.g. a KeyError('data') from the VCI company API,
    which would otherwise abort price fetching for perfectly valid symbols).

    Returns a DataFrame with columns: time, open, high, low, close, volume.
    Raises VnstockFetchError on any real failure so callers can catch one
    type; returns an empty DataFrame (not an error) when vnstock reports
    there's simply no data for the requested range.
    """
    try:
        from vnstock.explorer.vci import Quote

        quote = Quote(symbol=symbol)
        df = quote.history(start=start_date, end=end_date, interval="1D")
        if df is None or df.empty:
            return pd.DataFrame(columns=_EMPTY_COLUMNS)
        return df
    except ValueError as exc:
        if _NO_DATA_MESSAGE in str(exc):
            return pd.DataFrame(columns=_EMPTY_COLUMNS)
        if _INVALID_DERIVATIVE_MESSAGE in str(exc):
            raise VnstockFetchError(
                f"không tìm thấy mã '{symbol}' trên sàn. Kiểm tra lại đúng mã giao dịch "
                "(ticker niêm yết), không phải tên gọi/thương hiệu của quỹ hoặc công ty."
            ) from exc
        raise VnstockFetchError(f"failed to fetch history for {symbol}: {exc}") from exc
    except Exception as exc:  # noqa: BLE001 - vnstock can raise many different types
        raise VnstockFetchError(f"failed to fetch history for {symbol}: {exc}") from exc


def fetch_eod_ohlcv(symbol: str, since: date | None) -> list[dict]:
    """
    Fetch daily OHLCV bars for `symbol` from `since` (exclusive) through
    today. If `since` is None, fetches a long default lookback so a brand
    new watchlist item gets enough history to compute signals immediately.

    Returns a list of dicts: {date, open, high, low, close, volume}.
    """
    today = date.today()
    if since is None:
        start = today - timedelta(days=400)
    else:
        start = since + timedelta(days=1)

    if start > today:
        return []

    df = _get_history(symbol, start.isoformat(), today.isoformat())
    if df.empty:
        return []

    records = []
    for _, row in df.iterrows():
        bar_date = pd.to_datetime(row["time"]).date()
        records.append(
            {
                "date": bar_date,
                "open": float(row["open"]),
                "high": float(row["high"]),
                "low": float(row["low"]),
                "close": float(row["close"]),
                "volume": int(row["volume"]),
            }
        )
    return records


def fetch_vnindex_eod(since: date | None) -> list[dict]:
    """Fetch EOD OHLCV for the VNIndex benchmark."""
    today = date.today()
    if since is None:
        start = today - timedelta(days=400)
    else:
        start = since + timedelta(days=1)

    if start > today:
        return []

    try:
        df = _get_history("VNINDEX", start.isoformat(), today.isoformat())
    except VnstockFetchError as exc:
        raise VnstockFetchError(f"failed to fetch VNIndex history: {exc}") from exc

    if df.empty:
        return []

    records = []
    for _, row in df.iterrows():
        bar_date = pd.to_datetime(row["time"]).date()
        records.append(
            {
                "date": bar_date,
                "open": float(row["open"]),
                "high": float(row["high"]),
                "low": float(row["low"]),
                "close": float(row["close"]),
                "volume": int(row["volume"]),
            }
        )
    return records
