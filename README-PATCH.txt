# Dr Bulja — Patent filed-year correction (v4)

Nguồn: client-drbulja-redesign-pagination-v3-full-source.zip (bản source mới bạn vừa nhận).

Vấn đề: cột FILED IN trước đây dùng published_original (ngày bài WordPress, tháng 2–3/2023) thay vì thời điểm Filed có trong content_html của mỗi bằng sáng chế.

Bản vá:
- Trích xuất Filed, Type, Publication Number và Patent Number trực tiếp từ nội dung gốc của từng Post, chỉ dùng để hiển thị.
- Nhóm danh sách patent theo Filed year thực, mới nhất trước.
- Loại trùng trên GIAO DIỆN khi 2 Posts là Application/Grant hoặc bản sao của cùng bằng sáng chế (so khớp số công bố hoặc số bằng). 33 Posts -> 24 hồ sơ.
- Mọi bản ghi, ngày đăng, nội dung, media và taxonomy trên EmDash staging được giữ nguyên; không thao tác cập nhật CMS.
- Giữ lọc theo năm, tìm kiếm, Show more và popup ảnh theo thiết kế v3.

Kết quả đúng theo dữ liệu gốc: 2021:4, 2020:5, 2019:3, 2018:5, 2017:1, 2015:1, 2014:1, 2013:1, 2012:3. Không có 2023 trong FILED IN.

Cách áp dụng PATCH:
1. Giải nén PATCH v4 vào thư mục gốc source phiên bản v3 đang dùng, chọn ghi đè các file src/... và bổ sung file mới.
2. Chạy: node --experimental-strip-types scripts/verify-patent-filing-years.mjs
3. Chạy: pnpm typecheck && pnpm build && pnpm dev:astro
4. Mở /patents/ và kiểm tra All years, 2021, 2012, Search, Show more và mở một hồ sơ.

Lưu ý: tính đến khi bàn giao ZIP, chưa chạy được Astro build/browser thực tế trong môi trường tạo bản vá (thiếu pnpm/node_modules). Chưa deploy staging.
