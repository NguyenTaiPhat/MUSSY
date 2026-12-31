# Mussy — Ứng dụng nghe nhạc siêu nhẹ cho Windows & Android

**Mussy** là ứng dụng nghe nhạc mã nguồn mở cho **Windows 10/11** (`Tauri v2 + Rust WASAPI + React 19 + Tailwind CSS v4`) và **Android 8.0+** (`Kotlin + Jetpack Compose + Media3`), tối ưu dung lượng, tiết kiệm RAM/pin và đồng bộ trực tiếp YouTube Music.

Trang giới thiệu & tải trực tiếp: **[mussy-vn.vercel.app](https://mussy-vn.vercel.app)**

## Tính năng nổi bật

- **Đồng bộ trực tiếp YouTube Music:** Đăng nhập tài khoản Google an toàn để đồng bộ Trang chủ đề xuất, Bài hát đã thích, Playlist, Lịch sử nghe, Trang nghệ sĩ và nút Thích 2 chiều.
- **Mussy Desktop (Windows v1.0.34):**
  - Lõi âm thanh Rust WASAPI + Sound Studio DSP, 5s Crossfade và tối ưu RAM khi thu gọn xuống **System Tray**.
  - **4 kiểu Desktop Widget ảnh bìa tràn viền** (Tràn viền, Ngang, Lời nhạc, Thanh gọn), tự đồng bộ Sáng/Tối và ghim luôn nổi (`Always on Top`).
  - **Mini Lyrics xuyên chuột (Click-through)**, **Nền động cực quang (Liquid Aurora)** chạy trên GPU, Global Hotkeys và tự động cập nhật ký số.
- **Mussy Android (APK v1.0.0 · 4.2 MB):**
  - Chọn gu nghệ sĩ, thể loại & 3–5 bài hát yêu thích lần đầu để tự sắp xếp mục **Nghe nhanh**.
  - **Thẻ thể loại 3 ảnh bìa bay bồng đa tầng** chạy trên GPU, **hiệu ứng chuyển trang lướt ngang toàn khung** mượt mà không chồng nền, và đổi 2 thẻ bài hát mượt ở 5 giây cuối.
  - Lời bài hát đồng bộ `LRCLIB` tự cuộn từng câu, **Sound Studio DSP 32-bit** (Stereo Delay, Reverb, Bass Boost, EQ 5 băng tần), nguồn phát `OPUS` và phát nền mượt qua Media3.

## Tải về & Cài đặt

- **Windows (`.exe` / `.msi`):** Tải bản mới nhất tại [**GitHub Releases**](https://github.com/NguyenTaiPhat/MUSSY/releases/latest) hoặc [mussy-vn.vercel.app](https://mussy-vn.vercel.app).
- **Android (`.apk` đã ký số · 4.2 MB):** Tải trực tiếp tại [mussy-vn.vercel.app/downloads/Mussy-v1.0.0-release.apk](https://mussy-vn.vercel.app/downloads/Mussy-v1.0.0-release.apk) hoặc [**GitHub Release `android-v1.0.0`**](https://github.com/NguyenTaiPhat/MUSSY/releases/tag/android-v1.0.0).

## Phát triển & Đóng gói từ mã nguồn

### Windows Desktop
Yêu cầu: **Node.js 20+**, **Rust (stable)** và **Visual Studio Build Tools (MSVC)** trên Windows.

```powershell
npm install
npm run tauri:dev
npm run tauri:build
```

### Android Native (`android/`)
Yêu cầu: **JDK 17** và **Android SDK (API 35)**.

```powershell
cd android
.\gradlew.bat :app:assembleDebug
.\gradlew.bat :app:assembleRelease
```

## Ủng hộ tác giả

Mussy hoàn toàn miễn phí và mã nguồn mở. Nếu bạn thấy hữu ích, bạn có thể ủng hộ tác giả qua **TPBank (VietQR 24/7)**:

- **Ngân hàng:** TPBank (Tiên Phong Bank)
- **Số tài khoản:** `10005025333`
- **Chủ tài khoản:** `NGUYEN TAI PHAT`

Hoặc quét mã VietQR tích hợp sẵn ngay trong mục **Ủng hộ tác giả** bên trong ứng dụng.

## Tác giả

Phát triển bởi **Nguyễn Tài Phát** — [github.com/NguyenTaiPhat/MUSSY](https://github.com/NguyenTaiPhat/MUSSY)
