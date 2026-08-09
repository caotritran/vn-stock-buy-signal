"""
Entrypoint for the `scheduler` container/process.

Runs the daily EOD job on a cron schedule (30 15 * * 1-5, Asia/Ho_Chi_Minh
by default) using APScheduler. Does NOT serve HTTP - this is a standalone
long-running process sharing the same codebase/image as the backend.
"""

import logging

from apscheduler.schedulers.blocking import BlockingScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import select

from app.core.config import settings
from app.core.database import SessionLocal
from app.jobs.daily_job import run_daily_job
from app.models.watchlist import Watchlist

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger(__name__)


def run_job_once() -> None:
    logger.info("starting daily EOD job")
    db = SessionLocal()
    try:
        items = list(db.execute(select(Watchlist).where(Watchlist.is_active.is_(True))).scalars().all())
        report = run_daily_job(db, items)
        ok = sum(1 for o in report.outcomes if o.success)
        failed = sum(1 for o in report.outcomes if not o.success)
        new_signals = sum(1 for o in report.outcomes if o.new_signal_recorded)
        logger.info(
            "daily job finished: %d ok, %d failed, %d new signals (vnindex_error=%s)",
            ok,
            failed,
            new_signals,
            report.vnindex_fetch_error,
        )
        for outcome in report.outcomes:
            if not outcome.success:
                logger.error("symbol %s failed: %s", outcome.symbol, outcome.error)
    finally:
        db.close()


def main() -> None:
    scheduler = BlockingScheduler(timezone=settings.tz)
    # 15:30 VN time, Mon-Fri, after HOSE/HNX/UPCoM close.
    scheduler.add_job(
        run_job_once,
        CronTrigger(hour=15, minute=30, day_of_week="mon-fri", timezone=settings.tz),
        id="daily_eod_job",
        misfire_grace_time=3600,
    )
    logger.info("scheduler started, timezone=%s, next run at 15:30 Mon-Fri", settings.tz)
    try:
        scheduler.start()
    except (KeyboardInterrupt, SystemExit):
        pass


if __name__ == "__main__":
    main()
