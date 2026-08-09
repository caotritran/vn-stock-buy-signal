from pydantic import BaseModel


class BackfillResultOut(BaseModel):
    symbol: str
    days_scanned: int
    signals_found: int
    signals_created: int
