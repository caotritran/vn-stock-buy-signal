from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg2://vnstock:vnstock@db:5432/vnstock"

    smtp_host: str = "localhost"
    smtp_port: int = 1025
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = "alerts@vn-stock-buy-signal.local"
    smtp_use_tls: bool = False

    dashboard_base_url: str = "http://localhost:5173"

    admin_email: str = "admin@example.com"
    admin_password: str = "change-me"
    jwt_secret: str = "change-me-to-a-random-string"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 24

    tz: str = "Asia/Ho_Chi_Minh"

    # System-wide default thresholds (overridable per watchlist item)
    default_rs_window_days: int = 20
    default_rs_threshold_pct: float = -10.0
    default_drawdown_lookback_days: int = 60
    default_drawdown_threshold_pct: float = -15.0
    default_rsi_threshold: float = 35.0
    default_volume_multiplier: float = 2.0
    default_rsi_period: int = 14
    default_volume_avg_window: int = 20

    vnindex_symbol: str = "VNINDEX"


settings = Settings()
