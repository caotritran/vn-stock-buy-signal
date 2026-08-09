# VN Stock/ETF Buy-Signal Alert

Theo dõi VNIndex và một watchlist cổ phiếu/ETF Việt Nam (HSX/HNX/UPCoM). Sau mỗi
phiên đóng cửa, hệ thống tính tín hiệu mua 3 lớp (Relative Strength vs
VNIndex → Absolute Drawdown → RSI/Volume filter) và gửi email khi có tín
hiệu MỚI xuất hiện. Dashboard web để quản lý watchlist và xem lịch sử
giá/tín hiệu.

## Kiến trúc

```
[Host machine]
  nginx (host, NGOÀI docker) ──proxy_pass──▶ [Docker network]
                                                ├── frontend (nginx:alpine, static SPA build)   :8080 -> host
                                                ├── backend  (FastAPI)                           :8000 -> host
                                                ├── scheduler (APScheduler, cron 15:30 T2-T6 giờ VN, no HTTP)
                                                ├── db        (Postgres 16)
                                                └── mailhog   (dev/test SMTP catcher, optional)   :8025 -> host
```

`docker-compose.yml` KHÔNG chứa service nginx — bạn tự cấu hình nginx ở
tầng host để proxy vào 2 port đã publish (`backend:8000`, `frontend:8080`).
Xem [`nginx/vn-stock-alert.conf.example`](nginx/vn-stock-alert.conf.example).

## Thuật toán tín hiệu mua (3 lớp, bắt buộc cả 3 mới trigger)

1. **Relative Strength**: `RS_return_Nd = %change(close, N) - %change(VNIndex, N)` — trigger khi `<= -10%` (N=20 phiên mặc định).
2. **Absolute Drawdown**: `(close - highest_close_in_lookback) / highest_close_in_lookback` — trigger khi `<= -15%` (lookback=60 phiên mặc định). Lọc trường hợp RS âm chỉ vì VNIndex tăng mạnh.
3. **Trend/Context**: RSI(14, Wilder) `< 35` **VÀ** volume ngày giảm mạnh nhất trong lookback `<= 2.0x` volume trung bình 20 phiên. Tránh bắt dao rơi khi có tin xấu riêng mã kèm volume đột biến.

Tất cả threshold (N ngày, %RS, %drawdown, RSI, hệ số volume) override được
per-symbol trong watchlist; nếu không set thì dùng default hệ thống (xem
`backend/app/core/config.py`).

Logic nằm ở `backend/app/services/signal_engine.py`, có unit test đầy đủ ở
`backend/tests/test_signal_engine.py` (pass cả 3 lớp / fail lớp 1 / fail lớp
2 / fail lớp 3 RSI / fail lớp 3 volume / boundary conditions).

## Cài đặt & chạy (Docker Compose)

1. Copy file env mẫu và điền giá trị thật:

   ```bash
   cp .env.example .env
   ```

   Điền `SMTP_*` bằng credentials thật của bạn (Gmail app password, SendGrid,
   Mailgun, provider bất kỳ hỗ trợ SMTP chuẩn). Để test nhanh không cần SMTP
   thật, giữ nguyên `mailhog` (mặc định `SMTP_HOST=mailhog`, xem mail test tại
   `http://localhost:8025`).

   Đặt `ADMIN_EMAIL`/`ADMIN_PASSWORD` — đây là tài khoản admin duy nhất để
   đăng nhập dashboard, được tự động tạo (hoặc cập nhật password nếu bạn đổi
   env) mỗi khi backend khởi động. Đặt `JWT_SECRET` thành một chuỗi random
   dài — dùng để ký token đăng nhập.

2. Build và start toàn bộ stack:

   ```bash
   docker compose up -d --build
   ```

   Migration DB (Alembic) chạy tự động khi container `backend` khởi động
   (xem `backend/docker-entrypoint-backend.sh`).

3. Kiểm tra:
   - Backend health: `curl http://localhost:8000/health`
   - Frontend: mở `http://localhost:8080`
   - Mailhog UI (nếu dùng): `http://localhost:8025`

4. Trỏ domain thật qua nginx host — xem phần [Cấu hình nginx host](#cấu-hình-nginx-host--domain) bên dưới.

## Đăng nhập

Mở `http://localhost:8080`, đăng nhập bằng `ADMIN_EMAIL`/`ADMIN_PASSWORD` đã
đặt trong `.env`. Tài khoản này được tự động tạo (hoặc cập nhật password nếu
bạn đổi env rồi restart) mỗi khi container `backend` khởi động — không cần
đăng ký, chỉ có đúng 1 tài khoản admin cho toàn hệ thống (v1 single-user).

Frontend lưu JWT trả về sau khi login và tự động gắn kèm mọi request gọi
API. Token hết hạn sau `JWT_EXPIRE_MINUTES` (mặc định 24 giờ) — hết hạn thì
đăng nhập lại là xong.

## Cách thêm mã vào watchlist

Qua dashboard (`/` trang Watchlist) → form "Add symbol": nhập mã (vd.
`FPT`, `HPG`, `E1VFVN30`), chọn loại `stock` hoặc `etf`, tuỳ chọn thêm email
nhận cảnh báo riêng cho mã đó.

Hoặc gọi API trực tiếp:

```bash
curl -X POST http://localhost:8000/watchlist \
  -H "Content-Type: application/json" \
  -d '{
    "symbol": "FPT",
    "asset_type": "stock",
    "alert_email": "you@example.com"
  }'
```

ETF theo dõi y hệt cổ phiếu thường (cùng pipeline fetch giá + tính signal),
chỉ khác nhãn hiển thị `asset_type: etf`:

```bash
curl -X POST http://localhost:8000/watchlist \
  -H "Content-Type: application/json" \
  -d '{"symbol": "E1VFVN30", "asset_type": "etf"}'
```

Sau khi thêm mã mới, hệ thống cần dữ liệu giá lịch sử để tính đủ 3 lớp
(tối thiểu ~60 phiên cho lớp drawdown). Chạy `/run-now` (xem bên dưới) hoặc
đợi tới lần chạy cron kế tiếp để fetch dữ liệu lần đầu.

## Cách chỉnh threshold

Mỗi mã trong watchlist có thể override từng threshold riêng, nếu để `null`
thì dùng default hệ thống. Dùng `PATCH /watchlist/{id}`:

```bash
curl -X PATCH http://localhost:8000/watchlist/1 \
  -H "Content-Type: application/json" \
  -d '{
    "rs_window_days": 20,
    "rs_threshold_pct": -12.0,
    "drawdown_lookback_days": 60,
    "drawdown_threshold_pct": -20.0,
    "rsi_threshold": 30.0,
    "volume_multiplier": 2.5
  }'
```

Hoặc chỉnh qua form "Advanced" khi thêm/sửa mã trên dashboard.

Default hệ thống (áp dụng khi field = `null`) cấu hình qua biến môi trường
của backend/scheduler (`app/core/config.py`):
`default_rs_window_days=20`, `default_rs_threshold_pct=-10.0`,
`default_drawdown_lookback_days=60`, `default_drawdown_threshold_pct=-15.0`,
`default_rsi_threshold=35.0`, `default_volume_multiplier=2.0`.

## Cách test gửi mail thử (`/run-now`)

`POST /run-now` chạy ngay lập tức toàn bộ pipeline (fetch giá mới nhất →
tính signal → gửi mail nếu có tín hiệu MỚI) mà không cần đợi cron 15h30.
Toàn bộ API (trừ `/health` và `/auth/login`) yêu cầu đăng nhập — lấy JWT
qua `/auth/login` rồi gọi kèm header `Authorization: Bearer <token>`:

```bash
TOKEN=$(curl -s -X POST http://localhost:8000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "<ADMIN_EMAIL trong .env>", "password": "<ADMIN_PASSWORD trong .env>"}' \
  | python3 -c "import json,sys; print(json.load(sys.stdin)['access_token'])")

curl -X POST http://localhost:8000/run-now \
  -H "Authorization: Bearer $TOKEN"
```

Response trả về kết quả từng mã (pass/fail từng lớp, lỗi fetch nếu có).
Nếu có mã match đủ 3 lớp VÀ tín hiệu là MỚI (phiên trước chưa match), email
sẽ được gửi qua SMTP đã cấu hình. Nếu đang dùng `mailhog` (mặc định dev),
xem mail tại `http://localhost:8025` thay vì hộp thư thật.

Lưu ý: hệ thống chỉ gửi mail khi tín hiệu **mới xuất hiện** — nếu mã đã
match hôm qua và vẫn match hôm nay, sẽ KHÔNG gửi lại (tránh spam), chỉ ghi
nhận signal cũ vẫn còn hiệu lực qua `GET /signals/latest`.

### Gửi email thử nhanh (không cần chờ có tín hiệu)

Để kiểm tra riêng cấu hình SMTP (host/port/user/password) mà không cần chạy
cả pipeline tính signal, dùng nút "Gửi email thử" trên dashboard (trang
Watchlist), hoặc gọi trực tiếp:

```bash
curl -X POST http://localhost:8000/notifications/test-email \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"email": "you@example.com"}'
```

Response `{"sent": true, "error": null}` nghĩa là SMTP hoạt động đúng;
`{"sent": false, "error": "..."}` kèm chi tiết lỗi SMTP nếu thất bại (sai
host/port/credentials...).

Email (cả tín hiệu mua thật và email thử) đều có bản HTML định dạng đẹp kèm
bản plain-text dự phòng, giá hiển thị theo định dạng VNĐ kiểu Việt Nam (vd
`145.740₫`). Port SMTP `465` tự động dùng kết nối SSL trực tiếp
(`SMTP_SSL`), các port khác dùng STARTTLS theo `SMTP_USE_TLS`.

## Đối chiếu tín hiệu quá khứ (backfill)

Job hàng ngày chỉ tính tín hiệu cho phiên giao dịch mới nhất. Để xem lại
những ngày trong quá khứ đáng lẽ đã trigger tín hiệu mua (theo threshold
hiện tại của mã), dùng nút "Quét lại lịch sử (backfill)" trên trang chi
tiết mã, hoặc gọi trực tiếp:

```bash
curl -X POST http://localhost:8000/watchlist/{id}/backfill-signals \
  -H "Authorization: Bearer $TOKEN"
```

Mặc định quét **toàn bộ** lịch sử giá đã fetch được (thường ~400 ngày lịch
/ ~270 phiên giao dịch, xem phần fetch dữ liệu bên dưới). Muốn giới hạn chỉ
quét N tháng gần nhất (nhanh hơn), thêm query param `months`:

```bash
curl -X POST "http://localhost:8000/watchlist/{id}/backfill-signals?months=3" \
  -H "Authorization: Bearer $TOKEN"
```

Backfill ghi các ngày match vào bảng `signals` (bỏ qua ngày đã có sẵn, an
toàn khi chạy lại nhiều lần — kể cả gọi lại với `months` khác nhau).
Các tín hiệu tìm được qua backfill **không gửi email** — chỉ hiển thị chấm
đỏ trên chart giá đóng cửa và trong bảng "Past triggered signals" để đối
chiếu trực quan diễn biến giá sau mỗi tín hiệu.

**Tự động backfill khi thêm mã mới**: lần đầu tiên một mã có đủ lịch sử giá
để tính tín hiệu (sau khi Run Now hoặc job hàng ngày fetch xong), hệ thống
tự động chạy backfill toàn bộ lịch sử cho mã đó **một lần duy nhất** —
không cần tự bấm nút backfill thủ công mỗi khi thêm mã mới. Lần backfill tự
động này luôn loại trừ phiên giao dịch mới nhất (để tránh xung đột với logic
gửi email tín hiệu mới trong cùng lần chạy); các lần bấm backfill thủ công
sau đó thì quét đầy đủ, kể cả phiên mới nhất.

## Cấu hình nginx host + domain

Nginx chạy ngoài Docker trên host, KHÔNG có trong `docker-compose.yml`.
File mẫu: [`nginx/vn-stock-alert.conf.example`](nginx/vn-stock-alert.conf.example).

```bash
sudo cp nginx/vn-stock-alert.conf.example /etc/nginx/sites-available/vn-stock-alert.conf
sudo ln -s /etc/nginx/sites-available/vn-stock-alert.conf /etc/nginx/sites-enabled/
# sửa server_name trong file thành domain thật của bạn
sudo nginx -t && sudo systemctl reload nginx
```

Thêm TLS bằng certbot sau khi DNS đã trỏ về host và server block trên đã
chạy:

```bash
sudo certbot --nginx -d stock-alert.yourdomain.com
```

certbot sẽ tự sửa file cấu hình để thêm block HTTPS + redirect — không cần
tự viết tay phần TLS.

## API Reference (tóm tắt)

| Method | Path | Mô tả | Auth |
|---|---|---|---|
| GET | `/health` | Health check | - |
| POST | `/auth/login` | Đăng nhập, trả JWT | - |
| GET | `/watchlist` | Danh sách watchlist | Bearer JWT |
| POST | `/watchlist` | Thêm mã mới | Bearer JWT |
| PATCH | `/watchlist/{id}` | Sửa threshold/config | Bearer JWT |
| DELETE | `/watchlist/{id}` | Xoá mã | Bearer JWT |
| GET | `/prices/{symbol}?range=1m\|3m\|6m\|1y\|2y\|all` | OHLCV lịch sử + VNIndex cùng kỳ | Bearer JWT |
| GET | `/signals?symbol=&start=&end=` | Lịch sử tín hiệu đã trigger | Bearer JWT |
| GET | `/signals/latest` | Trạng thái hiện tại từng lớp cho toàn watchlist | Bearer JWT |
| POST | `/run-now` | Trigger job tính toán + gửi mail ngay | Bearer JWT |
| POST | `/notifications/test-email` | Gửi email thử để kiểm tra cấu hình SMTP | Bearer JWT |
| POST | `/watchlist/{id}/backfill-signals` | Quét lịch sử giá, ghi lại tín hiệu quá khứ (không gửi mail) | Bearer JWT |

## Development (chạy local không qua Docker)

Backend:

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements-test.txt
export DATABASE_URL=postgresql+psycopg2://vnstock:vnstock@localhost:5432/vnstock
alembic upgrade head
uvicorn app.main:app --reload
```

Chạy unit test (không cần DB, test thuật toán signal thuần):

```bash
cd backend
PYTHONPATH=. pytest tests/ -v
```

Frontend:

```bash
cd frontend
npm install
npm run dev
```

Vite dev server proxy `/api` → `http://localhost:8000` (xem `vite.config.ts`).

## Việc KHÔNG làm ở v1

- Không real-time intraday — chỉ EOD (end-of-day), 1 lần/ngày sau đóng cửa.
- Không multi-user — single-user, đăng nhập bằng 1 tài khoản admin duy nhất (email/password, JWT).
- Không tự động trade — chỉ cảnh báo qua email.
- Không retry/backoff phức tạp cho vnstock — try/except per-symbol, log lỗi, không chặn cả batch.

## Cấu trúc repo

```
backend/          FastAPI app + signal engine + Alembic migrations + tests
  app/
    api/          REST endpoints (auth, watchlist, prices, signals, run-now, health)
    core/         config, database session
    jobs/         daily_job.py (orchestration), scheduler_entrypoint.py
    models/       SQLAlchemy models (watchlist, prices, signals)
    schemas/      Pydantic request/response schemas
    services/     signal_engine.py (3-layer algorithm), vnstock_client.py, email_service.py, auth_service.py, ...
  tests/          unit tests for signal_engine.py
  alembic/        migrations
frontend/         React + Vite dashboard (Watchlist, Symbol Detail, Signal History)
nginx/            vn-stock-alert.conf.example (host nginx, reference only)
docker-compose.yml
.env.example
```
