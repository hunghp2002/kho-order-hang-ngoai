# KhoOrder Pro — Quản Lý Kho Hàng Ngoại & Gom Order (Chuyên Đài Loan • Hàn Quốc • Thái Lan)

Hệ thống quản lý kho buôn hiện đại nâng cấp trực tiếp từ quy trình Google Sheet gom hàng thực tế (**Đài Loan 🇹🇼**, **Hàn Quốc 🇰🇷**, **Thái Lan 🇹🇭**).

## Điểm nổi bật dành riêng cho Kho Đài • Hàn • Thái

1. **Đồng Bộ Từ Google Sheet (`Hàng Đài 26/12` & Dán Sheet Mới)**:
   - Tích hợp sẵn toàn bộ **55 mặt hàng thực tế từ sheet `Hàng Đài 26/12`** (Bánh dứa Chiate, Trà 913 Tenren, Mochi PX Mart, Sốt XO Din Tai Fung, Lạp xưởng Cầu Đen...) để nhập vào kho chỉ với 1 cú click.
   - Hỗ trợ **Copy & Dán trực tiếp (`Ctrl+V`)** từ bất kỳ file Google Sheet mới nào: tự động tách *Số lượng*, *Chi tiết phân loại vị/hộp*, *Dấu đã nhặt đủ `👌`*, *Giá bán lẻ — Giá giao (sỉ)*, *Địa chỉ cửa hàng*, *Link bài đăng Facebook* và *Link Shopee / Coupang*.

2. **Thêm Ảnh Vào Kho Cực Nhanh**:
   - Bấm thẳng vào ô **`+ Ảnh`** ngay trên từng dòng sản phẩm để chọn ảnh hoặc chụp từ camera điện thoại.
   - Hỗ trợ **`Ctrl + V` dán trực tiếp ảnh** vừa copy từ bài đăng Facebook gom hàng, Shopee, Coupang hoặc Zalo (tự động nén WebP tối ưu tốc độ tải).
   - Bộ lọc thông minh **"Chưa có ảnh"** giúp rà soát nhanh những món trong sheet cũ chưa kịp cập nhật hình.

3. **Trợ Lý Tìm Link Mua Sản Phẩm (Shopee Đài • Coupang Hàn • Olive Young • Shopee Thái)**:
   - Tự động chuyển tên tiếng Việt sang từ khóa bản địa chuẩn xác:
     - **🇹🇼 Đài Loan (`繁體中文`)**: Mở tìm thẳng trên **Shopee Đài Loan (`shopee.tw`)**, **Google `site:shopee.tw`** (xem link & giá NT$ không bị chặn đăng nhập), **BigGo So Giá Đài**, **Momo TW**, **PChome 24h**, kèm **Google Maps** chỉ đường tới cửa hàng tại Đài Bắc (Costco, PX Mart, Watsons Ximending...).
     - **🇰🇷 Hàn Quốc (`한국어`)**: Tìm trên **Coupang Rocket (`coupang.com`)**, **Olive Young**, **Naver Shopping**, **Gmarket**.
     - **🇹🇭 Thái Lan (`ภาษาไทย`)**: Tìm trên **Shopee Thái Lan (`shopee.co.th`)**, **Lazada TH**, **Big C**, **Konvy**.
   - Tích hợp nút **Đối chiếu giá bán tại Shopee Việt Nam** & **Lấy ảnh gốc Google Images** ngay trong cùng một màn hình để lưu cả Link Mua lẫn Ảnh vào kho trong vài giây.

4. **Đối Chiếu Ảnh Hàng Về, Xuất Tồn Kho & Làm Việc Nhóm (Team)**:
   - Bàn đối chiếu song song **Ảnh mẫu khách đặt** vs **Ảnh khui thùng thực tế về kho VN**.
   - Lập phiếu **Xuất giá giao (sỉ)** / **Xuất bán lẻ** tự động trừ tồn kho, in phiếu giao hàng và xuất **Excel CSV chuẩn tiếng Việt**.
   - Mời Gmail của người đi nhặt hàng bên Đài/Hàn/Thái và nhân viên kho tại VN để cả team cập nhật chung thời gian thực.

---

## Hướng dẫn chạy & chỉnh sửa cho Team

```bash
git clone https://github.com/hunghp2002/kho-order-hang-ngoai.git
cd kho-order-hang-ngoai
npm install
npm run dev
```

Build bản Production:
```bash
npm run build
npm start
```
