#!/bin/sh
set -e

echo "Starting scheduler..."
exec python -m app.jobs.scheduler_entrypoint
