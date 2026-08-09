from fastapi import APIRouter, Depends

from app.api.deps import require_auth
from app.schemas.notification import TestEmailRequest, TestEmailResult
from app.services.email_service import build_test_email, send_email

router = APIRouter(prefix="/notifications", tags=["notifications"], dependencies=[Depends(require_auth)])


@router.post("/test-email", response_model=TestEmailResult)
def send_test_email(payload: TestEmailRequest):
    msg = build_test_email(payload.email)
    try:
        send_email(msg)
    except Exception as exc:  # noqa: BLE001 - surface any SMTP failure to the caller
        return TestEmailResult(sent=False, error=str(exc))
    return TestEmailResult(sent=True)
