---
id: vi-giao-dich
title: Xem số dư và lịch sử giao dịch ví
type: guide
audience: [STUDENT, TUTOR]
features: [wallet]
routes: [/student/wallet, /student/wallet/transactions, /tutor/wallet, /tutor/wallet/transactions]
status: published
version: 1
updated: 2026-11-27
source:
  - "frontend: WalletTransactionsPage và TransactionTable (bộ lọc, phân trang 10/20/50)"
  - "frontend: pages/common-user/WalletPage.tsx (20 giao dịch gần nhất), components/WalletBalanceCard.tsx (Available balance), components/FinancialTransactionList.tsx (mô tả, nguồn, phương thức, thời gian, số tiền)"
  - "backend: WalletController GET /api/v1/users/me/wallet; PaymentController GET /api/v1/users/me/transactions -> PaymentService.findMyTransactions"
  - "backend: Wallet.pendingBalance (tiền tạm giữ khi rút)"
error_codes: [WALLET_NOT_FOUND, INVALID_TRANSACTION_DATE_RANGE]
keywords: [số dư ví, lịch sử giao dịch, xem giao dịch, tiền trong ví, so du vi, lich su giao dich, xem giao dich, transactions]
todo: []
---

# Xem số dư và lịch sử giao dịch ví

## Xem số dư ví

1. Mở trang **Ví tiền & thanh toán**.
2. Mục **Số dư khả dụng** là số dư bạn đang dùng được.

Khi bạn có yêu cầu rút tiền đang chờ, số tiền rút được tạm giữ và không nằm trong số dư dùng được.

## Xem lịch sử giao dịch ví

Trang ví có liên kết tới **Lịch sử giao dịch**. Trang lịch sử có bộ lọc ngày, loại giao dịch, tìm kiếm và phân trang với 10, 20 hoặc 50 dòng mỗi trang; bạn có thể chuyển trang để xem giao dịch cũ hơn. Mỗi dòng ghi mô tả, nguồn, phương thức, thời gian và số tiền. Khi chưa có giao dịch, trang thông báo chưa có giao dịch phù hợp.

## Mô tả giao dịch thường gặp

Các giao dịch thường gặp gồm:

- Nạp tiền vào ví qua VNPay.
- Trả phí đăng tin bằng ví.
- Đóng kỳ học phí bằng ví.
- Hoàn phí đăng tin bị từ chối hoặc hoàn học phí cho buổi không diễn ra.
- Phần tiền gia sư nhận theo quy định khi học viên nghỉ học.
- Yêu cầu rút tiền và hoàn tiền về ví khi hủy yêu cầu.
