# Mussy — Ứng dụng nghe nhạc Windows siêu nhẹ

**Mussy** là ứng dụng nghe nhạc mã nguồn mở cho **Windows 10/11**, được xây dựng bằng **Tauri v2 (Rust + WebView2) + React 19 + Tailwind CSS v4** với mục tiêu tối ưu dung lượng cài đặt, tiết kiệm RAM và mang lại trải nghiệm nghe nhạc hiện đại, mượt mà.

## Tính năng nổi bật

- **Đồng bộ trực tiếp YouTube Music:** Đăng nhập tài khoản Google an toàn để đồng bộ Trang chủ đề xuất, Bài hát đã thích, Playlist, Lịch sử nghe, Trang nghệ sĩ và đồng bộ nút Thích 2 chiều.
- **Tối ưu dung lượng & RAM:** Sử dụng WebView2 có sẵn trên Windows và lõi Rust biên dịch tối ưu (`LTO`, `strip`), thu gọn xuống **System Tray** khi đóng cửa sổ để nghe nhạc nền tiết kiệm tài nguyên.
- **Desktop Widget nổi (3 kiểu giao diện):**
  - Chuyển đổi nhanh giữa **Thẻ đầy đủ**, **Thanh gọn** và **Đĩa xoay (Vinyl)**.
  - Tự đồng bộ chế độ **Sáng / Tối**, tự kéo chỉnh kích thước, ghim luôn nổi (`Always on Top`), hiển thị lời bài hát ngay dưới widget và bấm vào bài hát để mở lại app.
- **Mini Lyrics nổi trên màn hình:** Hiển thị lời bài hát đồng bộ thời gian thực, tự ẩn hoàn toàn khi bài không có lời, hỗ trợ **Xuyên chuột (Click-through)**, chỉnh cỡ chữ & độ mờ.
- **Nền màu động theo bài hát (Dynamic Ambient Backdrop):** Toàn bộ giao diện ứng dụng tự đổi tông màu mượt mà theo ảnh bìa bài đang phát ở cả Dark Mode và Light Mode.
- **Phím tắt toàn cục (Global Hotkeys) & Khởi động cùng Windows:** Điều khiển nhạc mọi lúc bằng phím Media hoặc tổ hợp phím tùy chỉnh (`Ctrl+Alt+Space/Right/Left/W/L`).
- **Tự động cập nhật (Auto-Updater):** Tự kiểm tra và cài đặt bản cập nhật mới có chữ ký số từ GitHub Releases (có nút bật/tắt trong Cài đặt).

## Tải về & Cài đặt (Windows)

Tải file cài đặt mới nhất (`.exe` hoặc `.msi`) tại trang [**Releases**](https://github.com/NguyenTaiPhat/MUSSY/releases/latest).

## Phát triển & Đóng gói từ mã nguồn

Yêu cầu: **Node.js 20+**, **Rust (stable)** và **Visual Studio Build Tools (MSVC)** trên Windows.

```powershell
# Cài thư viện
npm install

# Chạy chế độ phát triển
npm run tauri:dev

# Đóng gói bản cài đặt Windows (.exe / .msi)
npm run tauri:build
```

## Ủng hộ tác giả

Mussy hoàn toàn miễn phí và mã nguồn mở. Nếu bạn thấy hữu ích, bạn có thể ủng hộ tác giả qua **TPBank (VietQR 24/7)**:

- **Ngân hàng:** TPBank (Tiên Phong Bank)
- **Số tài khoản:** `10005025333`
- **Chủ tài khoản:** `NGUYEN TAI PHAT`

Hoặc quét mã VietQR tích hợp sẵn ngay trong mục **Ủng hộ tác giả** bên trong ứng dụng.

## Tác giả

Phát triển bởi **Nguyễn Tài Phát** — [github.com/NguyenTaiPhat/MUSSY](https://github.com/NguyenTaiPhat/MUSSY)
