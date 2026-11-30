---
id: tin-tim-gia-su-dang
title: Cách đăng tin tìm gia sư
type: guide
audience: [STUDENT]
features: [studying-request]
routes: [/student/studying-requests, /student/studying-requests/new]
status: published
version: 1
updated: 2026-11-27
source:
  - "frontend: pages/student/StudentStudyingRequestsPage.tsx (nút Create request), StudentStudyingRequestCreatePage.tsx, StudentStudyingRequestForm.tsx, components/student/StudentAvailabilityEditor.tsx, StudentStudyingRequestMenu.tsx"
  - "backend: StudyingRequestController POST /api/v1/students/me/studying-requests"
  - "backend: PaymentController POST /api/v1/students/me/studying-requests/{requestId}/payments/vnpay"
error_codes: [INVALID_STUDYING_REQUEST, INVALID_PRICE_RANGE, INVALID_AVAILABILITY]
keywords: [đăng tin tìm gia sư, tạo yêu cầu học, tìm gia sư, create request, dang tin tim gia su, tao yeu cau hoc, tim gia su]
todo: []
---

# Cách đăng tin tìm gia sư

## Các bước tạo tin tìm gia sư

1. Trong menu bên trái, chọn **Yêu cầu tìm gia sư**.
2. Bấm **Tạo yêu cầu** để mở trang **Tạo yêu cầu tìm gia sư**.
3. Điền **Tiêu đề**, chọn **Môn học** và **Khối lớp**.
4. Chọn hình thức học **Trực tuyến** hoặc **Trực tiếp**.
5. Nếu cần, điền **Mô tả**, **Tỉnh/thành phố**, **Quận/huyện**, **Địa chỉ chi tiết**, **Học phí tối thiểu (VNĐ)** và **Học phí tối đa (VNĐ)**.
6. Ở mục **Khung giờ có thể học (không bắt buộc)**, thêm các khung giờ bạn rảnh trong tuần.
7. Bấm **Tạo và thanh toán** để tạo tin và trả phí ngay, hoặc **Tạo bản nháp** để thanh toán sau.

## Khi môn học không có trong danh sách

Khi môn bạn cần học không có trong danh sách **Môn học**, chọn môn khác và ghi tên vào ô **Môn học tự nhập**. Tin có môn học tự nhập phải chờ nhân viên duyệt sau khi trả phí.

## Trả phí để đăng tin tìm gia sư

Khi bấm **Tạo và thanh toán**, bạn chọn thanh toán bằng ví PTutor hoặc VNPay ngay trên trang tạo yêu cầu. Thanh toán xong, tin được đăng hoặc chuyển sang chờ duyệt nếu môn học cần kiểm tra.

Nếu chưa thanh toán thành công, hãy mở lại tin bản nháp và chọn **Thanh toán để đăng**.

Với tin đang là bản nháp, bạn trả phí sau như sau:

1. Vào **Yêu cầu tìm gia sư**.
2. Mở menu thao tác của tin.
3. Chọn **Thanh toán để đăng**.

## Sau khi đăng tin tìm gia sư

Khi tin đang mở, gia sư thấy tin và gửi đề xuất dạy. Bạn nhận thông báo mỗi khi có đề xuất mới, và xem đề xuất ở mục **Đề nghị từ gia sư** trong trang chi tiết tin.
