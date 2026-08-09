from pydantic import BaseModel, EmailStr


class TestEmailRequest(BaseModel):
    email: EmailStr


class TestEmailResult(BaseModel):
    sent: bool
    error: str | None = None
