// Nội dung giải thích cho từng trường threshold nâng cao, hiển thị qua
// InfoTooltip cạnh nhãn của trường. Dùng chung giữa AddSymbolForm và
// EditWatchlistModal để nội dung luôn đồng nhất.

export const THRESHOLD_HELP = {
  rsWindowDays:
    'Lớp 1 (Relative Strength): số phiên giao dịch dùng để so sánh % thay đổi giá của mã này với % thay đổi của VNIndex trong cùng khoảng thời gian. Mặc định: 20 phiên (~1 tháng).',
  rsThresholdPct:
    'Lớp 1 (Relative Strength): trigger khi mã này yếu hơn VNIndex ít nhất bằng % này trong khoảng RS window (ví dụ -10% nghĩa là mã phải kém hơn VNIndex từ 10 điểm % trở lên). Giá trị phải âm.',
  drawdownLookbackDays:
    'Lớp 2 (Drawdown): số phiên giao dịch dùng để tìm mức giá đóng cửa cao nhất gần đây, làm mốc so sánh với giá hiện tại. Mặc định: 60 phiên (~3 tháng).',
  drawdownThresholdPct:
    'Lớp 2 (Drawdown): trigger khi giá hiện tại đã giảm ít nhất bằng % này so với mức cao nhất trong khoảng lookback. Giúp loại trừ trường hợp Lớp 1 trigger chỉ vì VNIndex tăng mạnh, chứ không phải vì mã thực sự giảm giá. Giá trị phải âm.',
  rsiThreshold:
    'Lớp 3 (Trend/Context): RSI(14, làm mượt kiểu Wilder) phải thấp hơn giá trị này thì mã mới được coi là vùng oversold (quá bán). Mặc định: 35. Càng thấp càng khắt khe (chỉ những trường hợp oversold rất sâu mới đạt).',
  volumeMultiplier:
    'Lớp 3 (Trend/Context): volume của phiên giảm giá mạnh nhất trong khoảng lookback không được vượt quá số lần này so với volume trung bình 20 phiên. Giúp loại trừ trường hợp bán tháo do tin xấu riêng của mã đó. Mặc định: 2.0 lần.',
} as const
