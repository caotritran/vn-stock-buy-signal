"""initial schema: watchlist, prices, signals

Revision ID: 0001
Revises:
Create Date: 2026-08-08

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    asset_type_enum = sa.Enum("stock", "etf", name="assettype")

    op.create_table(
        "watchlist",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("symbol", sa.String(length=20), nullable=False),
        sa.Column("asset_type", asset_type_enum, nullable=False, server_default="stock"),
        sa.Column("rs_window_days", sa.Integer(), nullable=True),
        sa.Column("rs_threshold_pct", sa.Float(), nullable=True),
        sa.Column("drawdown_lookback_days", sa.Integer(), nullable=True),
        sa.Column("drawdown_threshold_pct", sa.Float(), nullable=True),
        sa.Column("rsi_threshold", sa.Float(), nullable=True),
        sa.Column("volume_multiplier", sa.Float(), nullable=True),
        sa.Column("alert_email", sa.String(length=255), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_unique_constraint("uq_watchlist_symbol", "watchlist", ["symbol"])
    op.create_index("ix_watchlist_symbol", "watchlist", ["symbol"])

    op.create_table(
        "prices",
        sa.Column("symbol", sa.String(length=20), primary_key=True),
        sa.Column("date", sa.Date(), primary_key=True),
        sa.Column("open", sa.Float(), nullable=False),
        sa.Column("high", sa.Float(), nullable=False),
        sa.Column("low", sa.Float(), nullable=False),
        sa.Column("close", sa.Float(), nullable=False),
        sa.Column("volume", sa.BigInteger(), nullable=False, server_default="0"),
    )

    op.create_table(
        "signals",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("symbol", sa.String(length=20), nullable=False),
        sa.Column("trigger_date", sa.Date(), nullable=False),
        sa.Column("rs_return_pct", sa.Float(), nullable=False),
        sa.Column("drawdown_pct", sa.Float(), nullable=False),
        sa.Column("rsi_value", sa.Float(), nullable=False),
        sa.Column("volume_spike_ratio", sa.Float(), nullable=False),
        sa.Column("close_price", sa.Float(), nullable=False),
        sa.Column("email_sent", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
    )
    op.create_index("ix_signals_symbol", "signals", ["symbol"])
    op.create_index("ix_signals_trigger_date", "signals", ["trigger_date"])


def downgrade() -> None:
    op.drop_index("ix_signals_trigger_date", table_name="signals")
    op.drop_index("ix_signals_symbol", table_name="signals")
    op.drop_table("signals")

    op.drop_table("prices")

    op.drop_index("ix_watchlist_symbol", table_name="watchlist")
    op.drop_constraint("uq_watchlist_symbol", "watchlist", type_="unique")
    op.drop_table("watchlist")

    sa.Enum(name="assettype").drop(op.get_bind(), checkfirst=True)
