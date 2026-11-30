---
id: thong-bao
title: Xem thông báo và đánh dấu đã đọc
type: guide
audience: [STUDENT, TUTOR]
features: [notification]
routes: [/student/notifications, /tutor/notifications]
status: published
version: 1
updated: 2026-11-27
source:
  - "frontend: pages/common-user/NotificationsPage.tsx (Notifications, Mark all as read), components/NotificationFilters.tsx (All, unread, read; số chưa đọc), components/NotificationList.tsx (bấm để đánh dấu đã đọc)"
  - "backend: NotificationController GET, PATCH /{id}/read, PATCH /read-all, GET /unread-count"
  - "backend: NotificationTemplateFactory (tiêu đề và nội dung tiếng Anh); NotificationCampaignScheduler (thông báo chung do PTutor gửi)"
  - "enum: NotificationType (PAYMENT, REQUEST, CONTRACT, SYSTEM, COMPLAINT)"
error_codes: []
keywords: [thông báo, đánh dấu đã đọc, thông báo chưa đọc, không nhận được thông báo, thong bao, danh dau da doc, chua doc, notifications]
todo: []
---

# Xem thông báo và đánh dấu đã đọc

## Xem thông báo

1. Chọn **Thông báo** trong menu.
2. Trang thông báo liệt kê thông báo mới nhất trước. Thông báo chưa đọc có viền màu nổi bật.
3. Dùng các thẻ **Tất cả**, **Chưa đọc**, **Đã đọc** để lọc. Cạnh thẻ lọc có số thông báo chưa đọc.

## Đánh dấu thông báo đã đọc

- Bấm vào một thông báo chưa đọc để đánh dấu đã đọc.
- Bấm **Đánh dấu tất cả đã đọc** để đánh dấu tất cả là đã đọc.

## Các loại thông báo bạn nhận

PTutor gửi thông báo trong ứng dụng khi có việc liên quan tới bạn: đề xuất và đơn đăng ký học, hợp đồng cần ký hoặc đã ký, thanh toán thành công, nhắc đóng học phí trước hạn 3 ngày, buổi học chờ xác nhận, yêu cầu hoàn tiền, khiếu nại, kết quả duyệt tin, hồ sơ và chứng chỉ, tài khoản bị khóa hoặc mở lại. PTutor cũng có thể gửi thông báo chung cho mọi người dùng.

## Nội dung thông báo thường gặp

Bạn có thể nhận thông báo về thanh toán thành công, học phí sắp đến hạn, hợp đồng chờ ký, buổi học chờ xác nhận, yêu cầu hoàn tiền và yêu cầu bổ sung bằng chứng cho khiếu nại.

Thông báo nghiệp vụ hiện được ghi và hiển thị **trong ứng dụng**. Email được dùng cho mã OTP đặt lại mật khẩu và xác thực liên quan; mã nguồn không có luồng gửi SMS cho các thông báo nghiệp vụ thông thường. Hãy kiểm tra mục **Thông báo** trên PTutor để không bỏ lỡ yêu cầu cần xử lý.
