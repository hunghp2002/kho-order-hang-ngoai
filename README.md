# KhoOrder Pro — Hệ Thống Quản Lý Kho Buôn & Nhận Order Hàng Nước Ngoài

Ứng dụng web quản lý toàn diện dành cho kho buôn hàng nhập khẩu và dịch vụ nhận order hàng nước ngoài (Trung Quốc 1688/Taobao, Hàn Quốc, Nhật Bản, Mỹ, Thái Lan, Châu Âu).

## Tính năng chính

1. **Nhận Order Hàng Nước Ngoài & Theo Dõi Vận Đơn**:
   - Hỗ trợ đa ngoại tệ (`CNY`, `KRW`, `JPY`, `USD`, `THB`, `EUR`, `VND`), tự động tính **Giá vốn về kho / SP** dựa trên tỷ giá, cân nặng (`kg × đơn giá cước`) và phụ phí nội địa/kiểm đếm.
   - Phân loại đơn rõ ràng: **Khách Sỉ (Bán Buôn)**, **Khách Lẻ (Bán Lẻ)**, và **Kho Tự Nhập Ôm Lô**.
   - Quản lý tiền khách đặt cọc, tự động tính công nợ còn phải thu và theo dõi hành trình vận đơn 7 bước.
   - Hỗ trợ **1 chạm nhập thẳng hàng order đã về vào Tồn kho** kèm tự động sinh phiếu nhập kho.

2. **Quản Lý Tồn Kho, Giá Bán Buôn & Giá Bán Lẻ**:
   - Quản lý Mã SKU, vị trí kệ kho (`Kệ A1 - Tầng 2...`), số lượng tồn thực tế, số lượng đang trên đường về và cảnh báo định mức sắp hết hàng.
   - Tách biệt rõ 3 tầng giá: **Giá vốn nhập**, **Giá bán buôn (kèm SL sỉ tối thiểu & % biên lãi sỉ)** và **Giá bán lẻ (% biên lãi lẻ)**.
   - Hai chế độ hiển thị: **Bảng quản lý kho chi tiết** và **Catalog thẻ ảnh báo giá sỉ/lẻ**.

3. **Đối Chiếu Hình Ảnh Mẫu Đặt Hàng & Hàng Thực Tế Về Kho**:
   - Bàn đối chiếu song song (**Side-by-Side**) giữa **Ảnh mẫu khách đặt** và **Ảnh chụp thực tế khui kiện tại kho** kèm chế độ phóng to soi chi tiết.
   - Hỗ trợ tải tệp ảnh, chụp trực tiếp từ camera điện thoại, kéo thả, hoặc bấm **`Ctrl + V` dán nhanh ảnh chụp màn hình từ Zalo / WeChat / 1688** (tự động nén ảnh tối ưu).
   - Chốt biên bản kiểm đếm: *Khớp mẫu & Đủ số lượng*, *Thiếu số lượng*, hoặc *Sai mẫu / Hư hỏng*.

4. **Xuất Tồn Kho, Nhập Kho, In Phiếu & Xuất Báo Cáo Excel**:
   - Lập **Phiếu Xuất Bán Buôn** (tự lấy giá sỉ), **Phiếu Xuất Bán Lẻ** (tự lấy giá lẻ), **Phiếu Nhập Kho** và **Phiếu Kiểm Kê Chốt Tồn** — tự động kiểm tra và trừ/cộng tồn kho tức thì.
   - Xuất file **Excel CSV chuẩn UTF-8 BOM** (mở trực tiếp bằng Microsoft Excel hiển thị chuẩn tiếng Việt): *Báo cáo tồn kho hiện tại*, *Danh sách đơn order & công nợ*, *Sổ nhật ký xuất-nhập-tồn*.
   - **In Phiếu Xuất/Nhập Kho** và **In Bảng Kiểm Kê Tồn Kho & Báo Giá** (hỗ trợ lưu PDF).

5. **Quản Lý Đại Lý Sỉ/Lẻ & Làm Việc Nhóm (Team Kho)**:
   - Danh bạ đại lý sỉ VIP, khách sỉ, khách lẻ, xưởng cung cấp nước ngoài, tuyến nhà xe gửi hàng và công nợ.
   - Chủ kho có thể thêm danh sách Gmail của các thành viên trong team tại mục **Khách Sỉ & Team Kho** để cả team cùng đăng nhập và cập nhật dữ liệu kho thời gian thực.

---

## Hướng dẫn chạy & chỉnh sửa cho Team

### 1. Cài đặt thư viện
Yêu cầu máy đã cài **Node.js >= 20** (hoặc `bun`):

```bash
git clone https://github.com/hunghp2002/kho-order-hang-ngoai.git
cd kho-order-hang-ngoai
npm install
```

### 2. Chạy môi trường phát triển (Development)
```bash
npm run dev
```
Mở trình duyệt tại `http://localhost:5173`.

### 3. Build bản Production & chạy Server
```bash
npm run build
npm start
```
Server Express sẽ phục vụ ứng dụng tại `http://localhost:8080`.

### 4. Cấu trúc thư mục mã nguồn
- `src/types.ts` — Định nghĩa kiểu dữ liệu Sản phẩm, Đơn order, Phiếu xuất nhập kho, Khách hàng & Cài đặt tỷ giá.
- `src/App.tsx` — Giao diện chính và luồng đồng bộ dữ liệu thời gian thực của 6 phân hệ kho.
- `src/components/EntityModals.tsx` — Các biểu mẫu thêm/sửa mặt hàng, đơn order nước ngoài, phiếu xuất/nhập kho và đối tác.
- `src/components/ImageUploader.tsx` & `src/components/ImageCompareModal.tsx` — Bộ tải ảnh/dán ảnh `Ctrl+V` và bàn đối chiếu hình ảnh song song.
- `src/utils/warehouse.ts` — Công thức tính giá vốn ngoại tệ, nén ảnh Canvas, xuất báo cáo CSV Excel và mẫu in phiếu kho.
- `src/index.css` — Hệ thống giao diện CSS (màu sắc, bảng dữ liệu, responsive trên máy tính và điện thoại).
- `firestore.rules` — Quy tắc phân quyền bảo mật dữ liệu cho chủ kho và các thành viên trong team.
