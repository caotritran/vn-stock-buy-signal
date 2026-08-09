import html
import logging
import smtplib
from decimal import ROUND_HALF_UP, Decimal
from email.message import EmailMessage

from app.core.config import settings
from app.models.watchlist import Watchlist

logger = logging.getLogger(__name__)

_SMTP_TIMEOUT_SECONDS = 30


def format_vnd(price_thousands: float) -> str:
    """Format a price quoted in thousands of VND (as returned by vnstock/the
    DB) into a Vietnamese-style currency string, e.g. 145.74 -> "145.740₫"."""
    amount = Decimal(str(price_thousands)) * 1000
    whole = int(amount.quantize(Decimal("1"), rounding=ROUND_HALF_UP))
    return f"{whole:,}".replace(",", ".") + "₫"


def build_signal_email(
    watchlist_item: Watchlist,
    trigger_date,
    close_price: float,
    rs_return_pct: float,
    drawdown_pct: float,
    rsi_value: float,
) -> EmailMessage:
    symbol = watchlist_item.symbol
    asset_type = watchlist_item.asset_type.value
    dashboard_link = f"{settings.dashboard_base_url}/symbols/{symbol}"
    price_str = format_vnd(close_price)

    msg = EmailMessage()
    msg["Subject"] = f"[TÍN HIỆU MUA] {symbol} ({asset_type}) - {trigger_date}"
    msg["From"] = settings.smtp_from
    msg["To"] = watchlist_item.alert_email or settings.smtp_from

    text_body = f"""
Tín hiệu mua được kích hoạt cho {symbol} ({asset_type})

Ngày trigger: {trigger_date}
Giá đóng cửa: {price_str}
RS vs VNIndex: {rs_return_pct:.2f}%
Drawdown: {drawdown_pct:.2f}%
RSI(14): {rsi_value:.2f}

Cả 3 lớp tín hiệu đều đạt:
  1. Relative strength yếu hơn VNIndex
  2. Absolute drawdown filter
  3. RSI oversold + không có volume spike bất thường ở phiên giảm mạnh nhất

Xem dashboard: {dashboard_link}
""".strip()
    msg.set_content(text_body)

    safe_symbol = html.escape(symbol)
    safe_asset_type = html.escape(asset_type)
    safe_link = html.escape(dashboard_link, quote=True)

    html_body = f"""\
<html>
  <body style="font-family: -apple-system, Segoe UI, Roboto, sans-serif; color: #24292f;">
    <h2 style="margin-bottom: 0.25rem;">🔔 Tín hiệu mua: {safe_symbol}
      <span style="font-weight: normal; color: #57606a;">({safe_asset_type})</span>
    </h2>
    <p style="color: #57606a; margin-top: 0;">Ngày trigger: {trigger_date}</p>

    <table cellpadding="6" cellspacing="0" style="border-collapse: collapse; margin: 1rem 0;">
      <tr>
        <td style="color: #57606a;">Giá đóng cửa</td>
        <td style="font-weight: 600;">{price_str}</td>
      </tr>
      <tr>
        <td style="color: #57606a;">RS vs VNIndex</td>
        <td style="font-weight: 600;">{rs_return_pct:.2f}%</td>
      </tr>
      <tr>
        <td style="color: #57606a;">Drawdown</td>
        <td style="font-weight: 600;">{drawdown_pct:.2f}%</td>
      </tr>
      <tr>
        <td style="color: #57606a;">RSI(14)</td>
        <td style="font-weight: 600;">{rsi_value:.2f}</td>
      </tr>
    </table>

    <p>Cả 3 lớp tín hiệu đều đạt:</p>
    <ol>
      <li>Relative strength yếu hơn VNIndex</li>
      <li>Absolute drawdown filter</li>
      <li>RSI oversold + không có volume spike bất thường ở phiên giảm mạnh nhất</li>
    </ol>

    <p>
      <a href="{safe_link}" style="display: inline-block; padding: 0.5rem 1rem; background: #2563eb;
         color: #fff; text-decoration: none; border-radius: 6px;">Xem trên dashboard</a>
    </p>
  </body>
</html>
"""
    msg.add_alternative(html_body, subtype="html")
    return msg


def build_test_email(recipient: str) -> EmailMessage:
    msg = EmailMessage()
    msg["Subject"] = "[Test] VN Stock Buy-Signal Alert - Cấu hình SMTP hoạt động"
    msg["From"] = settings.smtp_from
    msg["To"] = recipient
    msg.set_content(
        "Đây là email thử nghiệm từ VN Stock Buy-Signal Alert.\n"
        "Nếu bạn nhận được email này, cấu hình SMTP đã hoạt động đúng."
    )
    msg.add_alternative(
        """\
<html>
  <body style="font-family: -apple-system, Segoe UI, Roboto, sans-serif; color: #24292f;">
    <h2>✅ Cấu hình SMTP hoạt động</h2>
    <p>Đây là email thử nghiệm từ <b>VN Stock Buy-Signal Alert</b>.</p>
    <p>Nếu bạn nhận được email này, cấu hình SMTP đã hoạt động đúng.</p>
  </body>
</html>
""",
        subtype="html",
    )
    return msg


def _login_and_send(client: smtplib.SMTP, msg: EmailMessage) -> None:
    if settings.smtp_user:
        client.login(settings.smtp_user, settings.smtp_password)
    client.send_message(msg)


def send_email(msg: EmailMessage) -> None:
    if settings.smtp_port == 465:
        with smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=_SMTP_TIMEOUT_SECONDS) as server:
            _login_and_send(server, msg)
    else:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=_SMTP_TIMEOUT_SECONDS) as server:
            if settings.smtp_use_tls:
                server.starttls()
            _login_and_send(server, msg)
    logger.info("sent email: %s -> %s", msg["Subject"], msg["To"])
