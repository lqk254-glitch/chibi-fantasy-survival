# 📱 Hướng Dẫn Đóng Gói & Cài Chibi Fantasy Survival Lên iPhone (100% Offline)

Game đã được cấu hình sẵn cho **iOS Portrait + Safe-Area Tai Thỏ + 100% Offline** bằng **Vite + Three.js + Capacitor 7**.

---

## 1. Yêu cầu trên máy Mac
- **Node.js 20+** (đã cài sẵn tại `~/.local/bin/node`)
- **Xcode 15+** (tải miễn phí trên Mac App Store)
- **CocoaPods** (`brew install cocoapods` hoặc dùng Swift Package Manager tích hợp sẵn trong Capacitor 7)
- Cáp USB kết nối iPhone + tài khoản Apple ID cá nhân (miễn phí, không cần trả phí Developer Program nếu chỉ cài chơi cá nhân).

---

## 2. Khởi tạo thư mục Xcode iOS (làm 1 lần duy nhất)

Mở Terminal tại thư mục dự án:
```bash
cd /Users/admin/.gemini/antigravity/scratch/chibi-fantasy-survival

# 1. Cài nền tảng Capacitor iOS
npm install @capacitor/ios

# 2. Build bản web production (tạo thư mục dist/)
npm run build

# 3. Tạo dự án Xcode tại thư mục ios/
npx cap add ios
```

---

## 3. Cấu hình bắt buộc trong Xcode (khóa màn hình dọc)

Mở dự án Xcode:
```bash
npx cap open ios
```

Trong Xcode, chọn target **App** → tab **General**:
1. **Deployment Info → iPhone Orientation**: chỉ tick **`Portrait`** (bỏ chọn Landscape Left & Landscape Right để khóa cứng màn hình dọc).
2. Tick **`Requires full screen`**.
3. Chuyển sang tab **Signing & Capabilities**:
   - Tick **`Automatically manage signing`**.
   - Chọn **Team** = tài khoản Apple ID cá nhân của bạn.
   - Đổi **Bundle Identifier** thành tên duy nhất nếu bị trùng (ví dụ `com.tenban.chibifantasy`).

---

## 4. Cài trực tiếp lên iPhone & chạy Offline 100%
1. Cắm iPhone vào máy Mac, mở khóa iPhone và bấm **Tin cậy máy tính này**.
2. Trên thanh top của Xcode, chọn thiết bị đích là **iPhone của bạn**.
3. Nhấn nút **▶ Run (`Cmd + R`)**.
4. Lần đầu chạy trên iPhone: vào **Cài đặt → Cài đặt chung → Quản lý VPN & Thiết bị → chọn Apple ID của bạn → Tin cậy**.
5. Từ lúc này bạn có thể rút cáp, tắt Wi-Fi / 4G và chơi **offline hoàn toàn**!

---

## 5. Cập nhật bản mới sau khi chỉnh sửa code / file JSON
Mỗi khi bạn chỉnh chỉ số trong `/src/data/*.json` hoặc nâng cấp UI/3D, chỉ cần chạy 1 lệnh:
```bash
npm run cap:ios
```
Lệnh này tự động chạy `tsc && vite build`, đồng bộ toàn bộ `dist/` + model `.glb` + âm thanh `.wav` vào project `ios/` và mở Xcode để nhấn `Cmd + R`.

---

## 6. Ghi chú kỹ thuật iOS đã xử lý sẵn
- **Tai thỏ / Dynamic Island / Home Indicator**: đã cấu hình `viewport-fit=cover` trong `index.html`, `contentInset: 'never'` trong `capacitor.config.ts` và CSS `env(safe-area-inset-top/bottom)`.
- **Âm thanh WKWebView iOS**: `src/core/soundManager.ts` tự chọn file `.wav` (tránh lỗi `.ogg` không hỗ trợ trên iOS Safari/WKWebView) và mở khóa `AudioContext` ngay lần chạm đầu tiên.
- **Lưu game Offline**: lưu song song ở **IndexedDB + localStorage** (`chibi_fantasy_survival_save_v2`). Bạn cũng có thể sao lưu/chuyển save sang máy khác bằng nút **📤 Export / 📥 Import JSON** trong **Menu Dev (`🛠️`)**.
