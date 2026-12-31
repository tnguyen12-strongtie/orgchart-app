# Orgchart

Web tĩnh: mở file Excel, xem và sửa sơ đồ tổ chức, xuất PDF. Không có backend.

    npm install      # lần đầu
    npm run dev      # chạy thử tại http://localhost:5173
    npm test
    npm run build    # tạo thư mục dist/ để đưa lên static host

Phải mở `dist/` qua web server; mở trực tiếp `index.html` từ ổ đĩa sẽ không chạy.

## Excel
Bắt buộc: `Employee ID`, `Name`, `Supervisor ID`. Các cột khác theo file xuất từ Lucidchart.
Dòng không có title, email, ảnh và divider được coi là nhóm. Cột lạ được giữ nguyên khi xuất lại.
`Level` (director, manager, lead, staff) là cột tùy chọn để ghi đè cấp bậc suy ra từ title.

## Mã nguồn
- `src/core`: đọc/ghi Excel, sửa, kiểm lỗi, layout (có test, không phụ thuộc trình duyệt)
- `src/ui`: giao diện; `ChartSvg.tsx` vẽ cả màn hình lẫn PDF
- `src/pdf.tsx`, `src/photos.ts`, `src/store.ts`: xuất PDF, ảnh, trạng thái và bản nháp
