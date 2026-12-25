package com.ptutor.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import com.ptutor.backend.dto.command.WalletTransactionCommand;
import com.ptutor.backend.dto.request.VnPayPaymentRequest;
import com.ptutor.backend.dto.request.WalletTopUpRequest;
import com.ptutor.backend.dto.response.PaymentInitiationResponse;
import com.ptutor.backend.dto.response.PaymentResponse;
import com.ptutor.backend.entity.Contract;
import com.ptutor.backend.entity.ContractPaymentInstallment;
import com.ptutor.backend.entity.Payment;
import com.ptutor.backend.entity.Student;
import com.ptutor.backend.entity.StudyingRequest;
import com.ptutor.backend.entity.TeachingRequest;
import com.ptutor.backend.entity.Tutor;
import com.ptutor.backend.entity.User;
import com.ptutor.backend.entity.enums.ContractStatus;
import com.ptutor.backend.entity.enums.NotificationEventType;
import com.ptutor.backend.entity.enums.NotificationReferenceType;
import com.ptutor.backend.entity.enums.PaymentInstallmentStatus;
import com.ptutor.backend.entity.enums.PaymentMethod;
import com.ptutor.backend.entity.enums.PaymentPeriod;
import com.ptutor.backend.entity.enums.PaymentStatus;
import com.ptutor.backend.entity.enums.PaymentType;
import com.ptutor.backend.entity.enums.ReferenceType;
import com.ptutor.backend.entity.enums.RequestStatus;
import com.ptutor.backend.entity.enums.TutorProfileStatus;
import com.ptutor.backend.entity.enums.WalletTransactionPurpose;
import com.ptutor.backend.event.NotificationDomainEvent;
import com.ptutor.backend.exception.ApiException;
import com.ptutor.backend.repository.ContractPaymentInstallmentRepository;
import com.ptutor.backend.repository.ContractRepository;
import com.ptutor.backend.repository.LessonRepository;
import com.ptutor.backend.repository.PaymentRepository;
import com.ptutor.backend.repository.StudentRepository;
import com.ptutor.backend.repository.StudyingRequestRepository;
import com.ptutor.backend.repository.TeachingRequestRepository;
import com.ptutor.backend.repository.TutorRepository;
import com.ptutor.backend.repository.WalletTransactionRepository;
import com.ptutor.backend.repository.WithdrawalRequestRepository;
import com.ptutor.backend.security.VnPayService;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {

    @Mock PaymentRepository paymentRepository;
    @Mock StudyingRequestRepository studyingRequestRepository;
    @Mock TeachingRequestRepository teachingRequestRepository;
    @Mock ContractRepository contractRepository;
    @Mock ContractPaymentInstallmentRepository installmentRepository;
    @Mock LessonRepository lessonRepository;
    @Mock StudentRepository studentRepository;
    @Mock TutorRepository tutorRepository;
    @Mock WalletTransactionRepository walletTransactionRepository;
    @Mock WithdrawalRequestRepository withdrawalRequestRepository;
    @Mock WalletService walletService;
    @Mock StudyingRequestService studyingRequestService;
    @Mock TeachingRequestService teachingRequestService;
    @Mock ContractPaymentInstallmentService installmentService;
    @Mock VnPayService vnPayService;
    @Mock ApplicationEventPublisher eventPublisher;
    @Mock EntityManager entityManager;

    private PaymentService service;
    private UUID userId;
    private UUID requestId;

    @BeforeEach
    void setUp() {
        service = new PaymentService(
                paymentRepository,
                studyingRequestRepository,
                teachingRequestRepository,
                contractRepository,
                installmentRepository,
                lessonRepository,
                studentRepository,
                tutorRepository,
                walletTransactionRepository,
                withdrawalRequestRepository,
                walletService,
                studyingRequestService,
                teachingRequestService,
                installmentService,
                vnPayService,
                Clock.fixed(Instant.parse("2026-09-26T03:00:00Z"), ZoneOffset.UTC),
                eventPublisher);
        ReflectionTestUtils.setField(service, "studyingRequestFee", new BigDecimal("50000"));
        ReflectionTestUtils.setField(service, "teachingRequestFee", new BigDecimal("70000"));

        userId = UUID.randomUUID();
        requestId = UUID.randomUUID();
    }

    @Test
    void createWalletTopUpCreatesPendingVnPayPayment() {
        UUID paymentId = UUID.randomUUID();
        LocalDateTime expiresAt = LocalDateTime.of(2026, 9, 26, 3, 15);
        when(vnPayService.expiresAt()).thenReturn(expiresAt);
        when(paymentRepository.saveAndFlush(any(Payment.class))).thenAnswer(invocation -> {
            Payment payment = invocation.getArgument(0);
            if (payment.getId() == null) {
                payment.setId(paymentId);
            }
            return payment;
        });
        when(vnPayService.createPaymentUrl(any(Payment.class), eq("203.0.113.10"),
                any(VnPayPaymentRequest.class))).thenReturn("https://sandbox.vnpayment.vn/top-up");

        PaymentInitiationResponse response = service.createWalletTopUp(
                userId, new WalletTopUpRequest(new BigDecimal("250000"), "NCB", "vn"), "203.0.113.10");

        ArgumentCaptor<Payment> paymentCaptor = ArgumentCaptor.forClass(Payment.class);
        verify(paymentRepository, times(2)).saveAndFlush(paymentCaptor.capture());
        Payment payment = paymentCaptor.getValue();
        assertThat(payment.getId()).isEqualTo(paymentId);
        assertThat(payment.getUser().getId()).isEqualTo(userId);
        assertThat(payment.getAmount()).isEqualByComparingTo("250000");
        assertThat(payment.getPaymentMethod()).isEqualTo(PaymentMethod.VNPAY);
        assertThat(payment.getPaymentType()).isEqualTo(PaymentType.WALLET_TOP_UP);
        assertThat(payment.getStatus()).isEqualTo(PaymentStatus.PENDING);
        assertThat(payment.getReferenceType()).isEqualTo(ReferenceType.PAYMENT);
        assertThat(payment.getReferenceId()).isEqualTo(paymentId);
        assertThat(payment.getExpiresAt()).isEqualTo(expiresAt);

        ArgumentCaptor<VnPayPaymentRequest> vnPayRequestCaptor =
                ArgumentCaptor.forClass(VnPayPaymentRequest.class);
        verify(vnPayService).createPaymentUrl(eq(payment), eq("203.0.113.10"), vnPayRequestCaptor.capture());
        assertThat(vnPayRequestCaptor.getValue().bankCode()).isEqualTo("NCB");
        assertThat(vnPayRequestCaptor.getValue().locale()).isEqualTo("vn");

        assertThat(response.paymentId()).isEqualTo(paymentId);
        assertThat(response.paymentType()).isEqualTo(PaymentType.WALLET_TOP_UP);
        assertThat(response.amount()).isEqualByComparingTo("250000");
        assertThat(response.status()).isEqualTo(PaymentStatus.PENDING);
        assertThat(response.paymentUrl()).isEqualTo("https://sandbox.vnpayment.vn/top-up");
        assertThat(response.expiresAt()).isEqualTo(expiresAt);
        verify(walletService, never()).credit(any());
    }

    @Test
    void createWalletTopUpRejectsAmountsOutsideAllowedWholeVndRange() {
        assertInvalidTopUpAmount("9999");
        assertInvalidTopUpAmount("100000001");
        assertInvalidTopUpAmount("10000.50");

        verify(paymentRepository, never()).saveAndFlush(any());
        verify(vnPayService, never()).createPaymentUrl(any(), any(), any());
    }

    @Test
    void lateWalletTopUpIpnCreditsWalletWhenPaidBeforeExpiry() {
        UUID paymentId = UUID.randomUUID();
        String transactionCode = "PTTOPUP001";
        Payment payment = walletTopUpPayment(paymentId, transactionCode);
        // VNPay reports 09:58 GMT+7, the link expires at 09:59, and the backend clock reads 10:00.
        payment.setExpiresAt(LocalDateTime.of(2026, 9, 26, 2, 59));
        Map<String, String> params = successfulIpn(transactionCode, "20260926095800");
        ReflectionTestUtils.setField(service, "entityManager", entityManager);
        when(vnPayService.isValidSignature(params)).thenReturn(true);
        when(vnPayService.isExpectedMerchant("PTUTOR")).thenReturn(true);
        when(paymentRepository.findByTransactionCode(transactionCode)).thenReturn(Optional.of(payment));
        when(paymentRepository.findByTransactionCodeForUpdate(transactionCode)).thenReturn(Optional.of(payment));
        when(paymentRepository.markPaidIfPending(
                eq(paymentId), eq(PaymentStatus.PENDING), eq(PaymentStatus.PAID),
                eq("VNP123456"), eq("00"), any(LocalDateTime.class))).thenReturn(1);

        PaymentService.VnPayIpnResult result = service.processIpn(params);

        assertThat(result.responseCode()).isEqualTo("00");
        assertThat(result.message()).isEqualTo("Confirm Success");
        verify(entityManager).refresh(payment);
        ArgumentCaptor<WalletTransactionCommand> commandCaptor =
                ArgumentCaptor.forClass(WalletTransactionCommand.class);
        verify(walletService).credit(commandCaptor.capture());
        WalletTransactionCommand command = commandCaptor.getValue();
        assertThat(command.userId()).isEqualTo(userId);
        assertThat(command.amount()).isEqualByComparingTo("250000");
        assertThat(command.purpose()).isEqualTo(WalletTransactionPurpose.TOP_UP);
        assertThat(command.referenceType()).isEqualTo(ReferenceType.PAYMENT);
        assertThat(command.referenceId()).isEqualTo(paymentId);
        assertThat(command.idempotencyKey()).isEqualTo("payment:top-up:" + paymentId);

        verify(eventPublisher, never()).publishEvent(any());
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {
            "20260926101501", // After expiry.
            "20260926101500", // The exact expiry shown on the link, despite fractions in the database.
            "20260931101400", // Invalid calendar date.
            "2026-09-26T10:14:00" // Unexpected format.
    })
    void walletTopUpIpnDoesNotCreditWhenPayDateIsMissingInvalidOrOutsideExpiry(String payDate) {
        UUID paymentId = UUID.randomUUID();
        String transactionCode = "PTTOPUP003";
        Payment payment = walletTopUpPayment(paymentId, transactionCode);
        payment.setExpiresAt(payment.getExpiresAt().withNano(900_000_000));
        Map<String, String> params = successfulIpn(transactionCode, payDate);
        when(vnPayService.isValidSignature(params)).thenReturn(true);
        when(vnPayService.isExpectedMerchant("PTUTOR")).thenReturn(true);
        when(paymentRepository.findByTransactionCode(transactionCode)).thenReturn(Optional.of(payment));

        assertThat(service.processIpn(params).responseCode()).isEqualTo("00");

        verify(paymentRepository).markFailedIfPending(
                eq(paymentId), eq(PaymentStatus.PENDING), eq(PaymentStatus.FAILED),
                eq("00"), any(LocalDateTime.class));
        verify(paymentRepository, never()).markPaidIfPending(any(), any(), any(), any(), any(), any());
        verify(walletService, never()).credit(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void repeatedWalletTopUpIpnCreditsWalletOnlyOnce() {
        UUID paymentId = UUID.randomUUID();
        String transactionCode = "PTTOPUP004";
        Payment payment = walletTopUpPayment(paymentId, transactionCode);
        Map<String, String> params = successfulIpn(transactionCode, "20260926100000");
        when(vnPayService.isValidSignature(params)).thenReturn(true);
        when(vnPayService.isExpectedMerchant("PTUTOR")).thenReturn(true);
        when(paymentRepository.findByTransactionCode(transactionCode)).thenReturn(Optional.of(payment));
        when(paymentRepository.markPaidIfPending(
                eq(paymentId), eq(PaymentStatus.PENDING), eq(PaymentStatus.PAID),
                eq("VNP123456"), eq("00"), any(LocalDateTime.class))).thenReturn(1);

        assertThat(service.processIpn(params).responseCode()).isEqualTo("00");
        payment.setStatus(PaymentStatus.PAID);
        assertThat(service.processIpn(params).responseCode()).isEqualTo("02");

        verify(paymentRepository).markPaidIfPending(
                eq(paymentId), eq(PaymentStatus.PENDING), eq(PaymentStatus.PAID),
                eq("VNP123456"), eq("00"), any(LocalDateTime.class));
        verify(walletService).credit(any());
    }

    @ParameterizedTest
    @EnumSource(value = PaymentStatus.class, names = {"FAILED", "CANCELLED"})
    void validPayDateDoesNotReopenClosedWalletTopUp(PaymentStatus status) {
        String transactionCode = "PTTOPUP005";
        Payment payment = walletTopUpPayment(UUID.randomUUID(), transactionCode);
        payment.setStatus(status);
        Map<String, String> params = successfulIpn(transactionCode, "20260926100000");
        when(vnPayService.isValidSignature(params)).thenReturn(true);
        when(vnPayService.isExpectedMerchant("PTUTOR")).thenReturn(true);
        when(paymentRepository.findByTransactionCode(transactionCode)).thenReturn(Optional.of(payment));

        assertThat(service.processIpn(params).responseCode()).isEqualTo("02");
        verify(paymentRepository, never()).markPaidIfPending(any(), any(), any(), any(), any(), any());
        verify(walletService, never()).credit(any());
    }

    @ParameterizedTest
    @CsvSource({
            "FAILED, EXPIRED, 20260926095800, true",
            "FAILED, 24, 20260926095800, false",
            "CANCELLED, EXPIRED, 20260926095800, false",
            "FAILED, EXPIRED, 20260926095901, false",
            "FAILED, EXPIRED, 20260931095800, false",
            "FAILED, EXPIRED, , false"
    })
    void onlyAnExpiredPostingPaymentWithAnOnTimeIpnCanBeRecovered(
            PaymentStatus status, String closureCode, String payDate, boolean recoverable) {
        User user = new User();
        user.setId(userId);
        String code = "PT-OLD-POSTING";
        Payment payment = Payment.builder().user(user).amount(new BigDecimal("50000"))
                .paymentMethod(PaymentMethod.VNPAY).paymentType(PaymentType.STUDYING_REQUEST_FEE)
                .status(status).providerResponseCode(closureCode).transactionCode(code)
                .referenceType(ReferenceType.STUDYING_REQUEST).referenceId(requestId)
                .expiresAt(LocalDateTime.of(2026, 9, 26, 2, 59)).build();
        payment.setId(UUID.randomUUID());
        Map<String, String> params = successfulIpn(code, payDate);
        params.put("vnp_Amount", "5000000");
        when(vnPayService.isValidSignature(params)).thenReturn(true);
        when(vnPayService.isExpectedMerchant("PTUTOR")).thenReturn(true);
        when(paymentRepository.findByTransactionCode(code)).thenReturn(Optional.of(payment));
        // Only these payloads get past the original deadline check.
        if ("20260926095800".equals(payDate)) {
            Student student = Student.builder().user(user).build();
            when(studyingRequestRepository.findById(requestId))
                    .thenReturn(Optional.of(StudyingRequest.builder().student(student).status(RequestStatus.DRAFT).build()));
        }

        assertThat(service.processIpn(params).responseCode()).isEqualTo(recoverable ? "00" : "02");
        assertThat(payment.getStatus()).isEqualTo(recoverable ? PaymentStatus.PAID : status);
        verify(studyingRequestService, times(recoverable ? 1 : 0)).activateAfterPayment(requestId);
        verify(walletService, never()).credit(any());
    }

    @ParameterizedTest
    @CsvSource({
            "VERIFIED, 2, true",
            "VERIFIED, 3, false",
            "PENDING, 2, false"
    })
    void expiredTeachingRequestPaymentRechecksProfileAndAmount(
            TutorProfileStatus profileStatus, int quantity, boolean recoverable) {
        User user = new User();
        user.setId(userId);
        Tutor tutor = Tutor.builder().user(user).profileStatus(profileStatus).build();
        TeachingRequest request = TeachingRequest.builder()
                .tutor(tutor).status(RequestStatus.DRAFT).quantity(quantity).build();
        Payment payment = Payment.builder().user(user).amount(new BigDecimal("140000"))
                .paymentMethod(PaymentMethod.VNPAY).paymentType(PaymentType.TEACHING_REQUEST_FEE)
                .status(PaymentStatus.FAILED).providerResponseCode("EXPIRED").transactionCode("PT-OLD-TEACHING")
                .referenceType(ReferenceType.TEACHING_REQUEST).referenceId(requestId)
                .expiresAt(LocalDateTime.of(2026, 9, 26, 2, 59)).build();
        payment.setId(UUID.randomUUID());
        Map<String, String> params = successfulIpn(payment.getTransactionCode(), "20260926095800");
        params.put("vnp_Amount", "14000000");
        when(vnPayService.isValidSignature(params)).thenReturn(true);
        when(vnPayService.isExpectedMerchant("PTUTOR")).thenReturn(true);
        when(paymentRepository.findByTransactionCode(payment.getTransactionCode())).thenReturn(Optional.of(payment));
        when(teachingRequestRepository.findById(requestId)).thenReturn(Optional.of(request));

        assertThat(service.processIpn(params).responseCode()).isEqualTo(recoverable ? "00" : "02");
        assertThat(payment.getStatus()).isEqualTo(recoverable ? PaymentStatus.PAID : PaymentStatus.FAILED);
        verify(teachingRequestService, times(recoverable ? 1 : 0)).activateAfterPayment(requestId);
    }

    @ParameterizedTest
    @CsvSource({
            "ACTIVE, PACKAGE, true",
            "ACTIVE, PER_LESSON, false",
            "CANCELLED, PACKAGE, false"
    })
    void expiredTuitionPaymentRechecksContractAndInstallment(
            ContractStatus contractStatus, PaymentPeriod period, boolean recoverable) {
        User user = new User();
        user.setId(userId);
        Contract contract = Contract.builder()
                .student(Student.builder().user(user).build()).status(contractStatus).build();
        ContractPaymentInstallment installment = ContractPaymentInstallment.builder()
                .contract(contract).status(PaymentInstallmentStatus.PENDING).paymentPeriod(period)
                .amount(new BigDecimal("250000")).build();
        installment.setId(UUID.randomUUID());
        Payment payment = Payment.builder().user(user).amount(installment.getAmount())
                .paymentMethod(PaymentMethod.VNPAY).paymentType(PaymentType.TUITION_PAYMENT)
                .status(PaymentStatus.FAILED).providerResponseCode("EXPIRED").transactionCode("PT-OLD-TUITION")
                .paymentInstallment(installment).referenceType(ReferenceType.CONTRACT)
                .expiresAt(LocalDateTime.of(2026, 9, 26, 2, 59)).build();
        payment.setId(UUID.randomUUID());
        Map<String, String> params = successfulIpn(payment.getTransactionCode(), "20260926095800");
        when(vnPayService.isValidSignature(params)).thenReturn(true);
        when(vnPayService.isExpectedMerchant("PTUTOR")).thenReturn(true);
        when(paymentRepository.findByTransactionCode(payment.getTransactionCode())).thenReturn(Optional.of(payment));
        when(installmentRepository.findById(installment.getId())).thenReturn(Optional.of(installment));

        assertThat(service.processIpn(params).responseCode()).isEqualTo(recoverable ? "00" : "02");
        assertThat(installment.getStatus())
                .isEqualTo(recoverable ? PaymentInstallmentStatus.PAID : PaymentInstallmentStatus.PENDING);
        verify(installmentRepository, times(recoverable ? 1 : 0)).save(installment);
    }

    @Test
    void concurrentWalletTopUpIpnDoesNotCreditWalletAgain() {
        UUID paymentId = UUID.randomUUID();
        String transactionCode = "PTTOPUP002";
        Payment payment = walletTopUpPayment(paymentId, transactionCode);
        Map<String, String> params = successfulIpn(transactionCode, "20260926100000");
        when(vnPayService.isValidSignature(params)).thenReturn(true);
        when(vnPayService.isExpectedMerchant("PTUTOR")).thenReturn(true);
        when(paymentRepository.findByTransactionCode(transactionCode)).thenReturn(Optional.of(payment));
        when(paymentRepository.markPaidIfPending(
                eq(paymentId), eq(PaymentStatus.PENDING), eq(PaymentStatus.PAID),
                eq("VNP123456"), eq("00"), any(LocalDateTime.class))).thenReturn(0);

        PaymentService.VnPayIpnResult result = service.processIpn(params);

        assertThat(result.responseCode()).isEqualTo("02");
        assertThat(result.message()).isEqualTo("Order already confirmed");
        verify(walletService, never()).credit(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @ParameterizedTest
    @EnumSource(value = PaymentStatus.class, names = {"FAILED", "CANCELLED"})
    void timelyPaymentReportedAfterWalletPaymentCreditsDuplicateAmountToWallet(PaymentStatus status) {
        UUID paymentId = UUID.randomUUID();
        User user = new User();
        user.setId(userId);
        Payment payment = Payment.builder()
                .user(user)
                .amount(new BigDecimal("50000"))
                .paymentMethod(PaymentMethod.VNPAY)
                .paymentType(PaymentType.STUDYING_REQUEST_FEE)
                .status(status)
                .transactionCode("PTLATE-IPN")
                .referenceType(ReferenceType.STUDYING_REQUEST)
                .referenceId(requestId)
                .expiresAt(LocalDateTime.of(2026, 9, 26, 2, 59))
                .build();
        payment.setId(paymentId);
        StudyingRequest settledRequest = StudyingRequest.builder().status(RequestStatus.OPEN).build();
        settledRequest.setId(requestId);
        Map<String, String> params = Map.of(
                "vnp_TmnCode", "PTUTOR",
                "vnp_TxnRef", "PTLATE-IPN",
                "vnp_Amount", "5000000",
                "vnp_ResponseCode", "00",
                "vnp_TransactionStatus", "00",
                "vnp_PayDate", "20260926095800",
                "vnp_TransactionNo", "VNP-LATE-1",
                "vnp_SecureHash", "valid-signature");
        when(vnPayService.isValidSignature(params)).thenReturn(true);
        when(vnPayService.isExpectedMerchant("PTUTOR")).thenReturn(true);
        when(paymentRepository.findByTransactionCode("PTLATE-IPN")).thenReturn(Optional.of(payment));
        when(studyingRequestRepository.findById(requestId)).thenReturn(Optional.of(settledRequest));

        PaymentService.VnPayIpnResult result = service.processIpn(params);

        assertThat(result.responseCode()).isEqualTo("00");
        assertThat(result.message()).isEqualTo("Duplicate amount credited to wallet");
        assertThat(payment.getStatus()).isEqualTo(PaymentStatus.REFUNDED);
        assertThat(payment.getRefundedAmount()).isEqualByComparingTo("50000");
        assertThat(service.processIpn(params).responseCode()).isEqualTo("02");
        verify(paymentRepository, never()).markPaidIfPending(any(), any(), any(), any(), any(), any());
        verify(studyingRequestService, never()).activateAfterPayment(any());
        ArgumentCaptor<WalletTransactionCommand> commandCaptor =
                ArgumentCaptor.forClass(WalletTransactionCommand.class);
        verify(walletService).credit(commandCaptor.capture());
        assertThat(commandCaptor.getValue().amount()).isEqualByComparingTo("50000");
        assertThat(commandCaptor.getValue().purpose()).isEqualTo(WalletTransactionPurpose.PAYMENT_OVERCHARGE_REFUND);
        assertThat(commandCaptor.getValue().referenceId()).isEqualTo(paymentId);
        assertThat(commandCaptor.getValue().idempotencyKey()).isEqualTo("vnpay-overcharge:" + paymentId);
    }

    @Test
    void walletPaymentDebitsOnceActivatesRequestAndPublishesSuccess() {
        givenDraftStudyingRequest();
        when(findStudyingPayment(PaymentStatus.PAID)).thenReturn(Optional.empty());
        when(findStudyingPayment(PaymentStatus.PENDING)).thenReturn(Optional.empty());
        when(paymentRepository.saveAndFlush(any(Payment.class))).thenAnswer(invocation -> {
            Payment payment = invocation.getArgument(0);
            payment.setId(UUID.randomUUID());
            return payment;
        });

        PaymentResponse response = service.payStudyingRequestWithWallet(userId, requestId);

        ArgumentCaptor<WalletTransactionCommand> walletCommand =
                ArgumentCaptor.forClass(WalletTransactionCommand.class);
        verify(walletService).debit(walletCommand.capture());
        assertThat(walletCommand.getValue().userId()).isEqualTo(userId);
        assertThat(walletCommand.getValue().amount()).isEqualByComparingTo("50000");
        assertThat(walletCommand.getValue().purpose()).isEqualTo(WalletTransactionPurpose.STUDYING_REQUEST_FEE);
        assertThat(walletCommand.getValue().referenceType()).isEqualTo(ReferenceType.STUDYING_REQUEST);
        assertThat(walletCommand.getValue().referenceId()).isEqualTo(requestId);
        assertThat(walletCommand.getValue().idempotencyKey()).isEqualTo("payment:studying-request:" + requestId);

        ArgumentCaptor<Payment> paymentCaptor = ArgumentCaptor.forClass(Payment.class);
        verify(paymentRepository).saveAndFlush(paymentCaptor.capture());
        assertThat(paymentCaptor.getValue().getPaymentMethod()).isEqualTo(PaymentMethod.WALLET);
        assertThat(paymentCaptor.getValue().getPaymentType()).isEqualTo(PaymentType.STUDYING_REQUEST_FEE);
        assertThat(paymentCaptor.getValue().getStatus()).isEqualTo(PaymentStatus.PAID);
        assertThat(paymentCaptor.getValue().getPaidAt()).isNotNull();
        assertThat(response.paymentMethod()).isEqualTo(PaymentMethod.WALLET);
        assertThat(response.status()).isEqualTo(PaymentStatus.PAID);
        verify(studyingRequestService).activateAfterPayment(requestId);

        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void insufficientWalletBalanceDoesNotCreatePaymentOrActivateRequest() {
        givenDraftStudyingRequest();
        when(findStudyingPayment(PaymentStatus.PAID)).thenReturn(Optional.empty());
        when(walletService.debit(any())).thenThrow(new ApiException(
                HttpStatus.CONFLICT, "INSUFFICIENT_WALLET_BALANCE", "Wallet balance is insufficient"));

        assertThatThrownBy(() -> service.payStudyingRequestWithWallet(userId, requestId))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(exception.getCode()).isEqualTo("INSUFFICIENT_WALLET_BALANCE");
                });

        verify(paymentRepository, never()).saveAndFlush(any());
        verify(studyingRequestService, never()).activateAfterPayment(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void activeVnPayPaymentBlocksWalletDebit() {
        givenDraftStudyingRequest();
        Payment pending = Payment.builder()
                .amount(new BigDecimal("50000"))
                .paymentMethod(PaymentMethod.VNPAY)
                .paymentType(PaymentType.STUDYING_REQUEST_FEE)
                .status(PaymentStatus.PENDING)
                .expiresAt(LocalDateTime.of(2026, 9, 26, 3, 15))
                .build();
        when(findStudyingPayment(PaymentStatus.PAID)).thenReturn(Optional.empty());
        when(findStudyingPayment(PaymentStatus.PENDING)).thenReturn(Optional.of(pending));

        assertThatThrownBy(() -> service.payStudyingRequestWithWallet(userId, requestId))
                .isInstanceOfSatisfying(ApiException.class, exception ->
                        assertThat(exception.getCode()).isEqualTo("VNPAY_PAYMENT_PENDING"));

        verify(walletService, never()).debit(any());
        verify(paymentRepository, never()).saveAndFlush(any());
    }

    @Test
    void expiredVnPayPaymentIsFailedBeforeWalletDebit() {
        givenDraftStudyingRequest();
        UUID pendingId = UUID.randomUUID();
        Payment pending = Payment.builder()
                .amount(new BigDecimal("50000"))
                .paymentMethod(PaymentMethod.VNPAY)
                .paymentType(PaymentType.STUDYING_REQUEST_FEE)
                .status(PaymentStatus.PENDING)
                .expiresAt(LocalDateTime.of(2026, 9, 26, 2, 59))
                .build();
        pending.setId(pendingId);
        when(findStudyingPayment(PaymentStatus.PAID)).thenReturn(Optional.empty());
        when(findStudyingPayment(PaymentStatus.PENDING)).thenReturn(Optional.of(pending));
        when(paymentRepository.saveAndFlush(any(Payment.class))).thenAnswer(invocation -> invocation.getArgument(0));

        PaymentResponse response = service.payStudyingRequestWithWallet(userId, requestId);

        assertThat(response.paymentMethod()).isEqualTo(PaymentMethod.WALLET);
        verify(paymentRepository).markFailedIfPending(eq(pendingId), eq(PaymentStatus.PENDING),
                eq(PaymentStatus.FAILED), eq("EXPIRED"), any(LocalDateTime.class));
        verify(walletService).debit(any(WalletTransactionCommand.class));
    }

    @Test
    void studyingRequestPaymentLocksRequestRowBeforeCreatingVnPayPayment() {
        UUID studentId = UUID.randomUUID();
        User user = new User();
        user.setId(userId);
        Student student = Student.builder().user(user).build();
        student.setId(studentId);
        StudyingRequest request = StudyingRequest.builder().student(student).status(RequestStatus.DRAFT).build();
        request.setId(requestId);
        ReflectionTestUtils.setField(service, "entityManager", entityManager);
        when(studentRepository.findByUser_Id(userId)).thenReturn(Optional.of(student));
        when(studyingRequestRepository.findByIdAndStudentIdForUpdate(requestId, studentId))
                .thenReturn(Optional.of(request));
        when(findStudyingPayment(PaymentStatus.PENDING)).thenReturn(Optional.empty());
        when(vnPayService.expiresAt()).thenReturn(LocalDateTime.of(2026, 9, 26, 3, 15));
        when(paymentRepository.saveAndFlush(any(Payment.class))).thenAnswer(invocation -> {
            Payment payment = invocation.getArgument(0);
            payment.setId(UUID.randomUUID());
            return payment;
        });
        when(vnPayService.createPaymentUrl(any(Payment.class), eq("203.0.113.10"),
                any(VnPayPaymentRequest.class))).thenReturn("https://sandbox.vnpayment.vn/pay");

        service.createStudyingRequestPayment(
                userId, requestId, new VnPayPaymentRequest(null, "vn"), "203.0.113.10");

        verify(studyingRequestRepository).findByIdAndStudentIdForUpdate(requestId, studentId);
        verify(studyingRequestRepository, never()).findByIdAndStudent_Id(requestId, studentId);
    }

    @Test
    void retryReturnsExistingPaidPaymentWithoutDebitingWalletAgain() {
        givenDraftStudyingRequest();
        User user = new User();
        user.setId(userId);
        Payment existing = Payment.builder()
                .user(user)
                .amount(new BigDecimal("50000"))
                .paymentMethod(PaymentMethod.WALLET)
                .paymentType(PaymentType.STUDYING_REQUEST_FEE)
                .status(PaymentStatus.PAID)
                .referenceType(ReferenceType.STUDYING_REQUEST)
                .referenceId(requestId)
                .transactionCode("PW-EXISTING")
                .build();
        existing.setId(UUID.randomUUID());
        when(findStudyingPayment(PaymentStatus.PAID)).thenReturn(Optional.of(existing));

        PaymentResponse response = service.payStudyingRequestWithWallet(userId, requestId);

        assertThat(response.id()).isEqualTo(existing.getId());
        assertThat(response.status()).isEqualTo(PaymentStatus.PAID);
        verify(walletService, never()).debit(any());
        verify(paymentRepository, never()).saveAndFlush(any());
        verify(studyingRequestService, never()).activateAfterPayment(any());
    }

    @Test
    void teachingRequestCanBePaidWithWallet() {
        UUID tutorId = UUID.randomUUID();
        User user = new User();
        user.setId(userId);
        Tutor tutor = Tutor.builder().user(user).profileStatus(TutorProfileStatus.VERIFIED).build();
        tutor.setId(tutorId);
        TeachingRequest teachingRequest = TeachingRequest.builder()
                .tutor(tutor)
                .status(RequestStatus.DRAFT)
                .quantity(1)
                .build();
        teachingRequest.setId(requestId);

        when(tutorRepository.findByUser_Id(userId)).thenReturn(Optional.of(tutor));
        when(teachingRequestRepository.findByIdAndTutor_Id(requestId, tutorId))
                .thenReturn(Optional.of(teachingRequest));
        when(findTeachingPayment(PaymentStatus.PAID)).thenReturn(Optional.empty());
        when(findTeachingPayment(PaymentStatus.PENDING)).thenReturn(Optional.empty());
        when(paymentRepository.saveAndFlush(any(Payment.class))).thenAnswer(invocation -> {
            Payment payment = invocation.getArgument(0);
            payment.setId(UUID.randomUUID());
            return payment;
        });

        PaymentResponse response = service.payTeachingRequestWithWallet(userId, requestId);

        ArgumentCaptor<WalletTransactionCommand> walletCommand =
                ArgumentCaptor.forClass(WalletTransactionCommand.class);
        verify(walletService).debit(walletCommand.capture());
        assertThat(walletCommand.getValue().amount()).isEqualByComparingTo("70000");
        assertThat(walletCommand.getValue().purpose()).isEqualTo(WalletTransactionPurpose.TEACHING_REQUEST_FEE);
        assertThat(walletCommand.getValue().referenceType()).isEqualTo(ReferenceType.TEACHING_REQUEST);
        assertThat(walletCommand.getValue().referenceId()).isEqualTo(requestId);
        assertThat(walletCommand.getValue().idempotencyKey()).isEqualTo("payment:teaching-request:" + requestId);
        assertThat(response.paymentType()).isEqualTo(PaymentType.TEACHING_REQUEST_FEE);
        assertThat(response.paymentMethod()).isEqualTo(PaymentMethod.WALLET);
        assertThat(response.status()).isEqualTo(PaymentStatus.PAID);
        verify(teachingRequestService).activateAfterPayment(requestId);
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void unverifiedTutorCannotPayToPublishTeachingRequest() {
        UUID tutorId = UUID.randomUUID();
        Tutor tutor = Tutor.builder().profileStatus(TutorProfileStatus.PENDING).build();
        tutor.setId(tutorId);
        TeachingRequest teachingRequest = TeachingRequest.builder()
                .tutor(tutor)
                .status(RequestStatus.DRAFT)
                .quantity(1)
                .build();
        teachingRequest.setId(requestId);
        when(tutorRepository.findByUser_Id(userId)).thenReturn(Optional.of(tutor));
        when(teachingRequestRepository.findByIdAndTutor_Id(requestId, tutorId))
                .thenReturn(Optional.of(teachingRequest));

        assertThatThrownBy(() -> service.createTeachingRequestPayment(
                userId, requestId, new VnPayPaymentRequest(null, "vn"), "203.0.113.10"))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(exception.getCode()).isEqualTo("TUTOR_PROFILE_NOT_VERIFIED");
                });
        assertThatThrownBy(() -> service.payTeachingRequestWithWallet(userId, requestId))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.FORBIDDEN);
                    assertThat(exception.getCode()).isEqualTo("TUTOR_PROFILE_NOT_VERIFIED");
                });
        verify(walletService, never()).debit(any());
        verify(paymentRepository, never()).saveAndFlush(any());
    }

    @Test
    void tuitionInstallmentCanBePaidWithWallet() {
        UUID studentId = UUID.randomUUID();
        UUID contractId = UUID.randomUUID();
        UUID installmentId = UUID.randomUUID();
        User user = new User();
        user.setId(userId);
        Student student = Student.builder().user(user).build();
        student.setId(studentId);
        Contract contract = Contract.builder()
                .student(student)
                .status(ContractStatus.ACTIVE)
                .build();
        contract.setId(contractId);
        ContractPaymentInstallment installment = ContractPaymentInstallment.builder()
                .contract(contract)
                .paymentPeriod(PaymentPeriod.MONTHLY)
                .amount(new BigDecimal("1200000"))
                .status(PaymentInstallmentStatus.PENDING)
                .build();
        installment.setId(installmentId);

        when(studentRepository.findByUser_Id(userId)).thenReturn(Optional.of(student));
        when(contractRepository.findByIdAndParticipantUserId(contractId, userId))
                .thenReturn(Optional.of(contract));
        when(installmentRepository.findForStudent(installmentId, contractId, userId))
                .thenReturn(Optional.of(installment));
        when(findInstallmentPayment(installmentId, PaymentStatus.PAID)).thenReturn(Optional.empty());
        when(findInstallmentPayment(installmentId, PaymentStatus.PENDING)).thenReturn(Optional.empty());
        when(paymentRepository.saveAndFlush(any(Payment.class))).thenAnswer(invocation -> {
            Payment payment = invocation.getArgument(0);
            payment.setId(UUID.randomUUID());
            return payment;
        });

        PaymentResponse response = service.payTuitionWithWallet(userId, contractId, installmentId);

        ArgumentCaptor<WalletTransactionCommand> walletCommand =
                ArgumentCaptor.forClass(WalletTransactionCommand.class);
        verify(walletService).debit(walletCommand.capture());
        assertThat(walletCommand.getValue().amount()).isEqualByComparingTo("1200000");
        assertThat(walletCommand.getValue().purpose()).isEqualTo(WalletTransactionPurpose.TUITION_PAYMENT);
        assertThat(walletCommand.getValue().referenceType()).isEqualTo(ReferenceType.CONTRACT);
        assertThat(walletCommand.getValue().referenceId()).isEqualTo(contractId);
        assertThat(walletCommand.getValue().idempotencyKey()).isEqualTo("payment:installment:" + installmentId);

        ArgumentCaptor<Payment> paymentCaptor = ArgumentCaptor.forClass(Payment.class);
        verify(paymentRepository).saveAndFlush(paymentCaptor.capture());
        assertThat(paymentCaptor.getValue().getPaymentInstallment()).isEqualTo(installment);
        assertThat(response.paymentType()).isEqualTo(PaymentType.TUITION_PAYMENT);
        assertThat(response.paymentMethod()).isEqualTo(PaymentMethod.WALLET);
        assertThat(installment.getStatus()).isEqualTo(PaymentInstallmentStatus.PAID);
        verify(installmentRepository).save(installment);
        verify(eventPublisher, never()).publishEvent(any());
    }

    private void givenDraftStudyingRequest() {
        UUID studentId = UUID.randomUUID();
        User user = new User();
        user.setId(userId);
        Student student = Student.builder().user(user).build();
        student.setId(studentId);
        StudyingRequest studyingRequest = StudyingRequest.builder()
                .student(student)
                .status(RequestStatus.DRAFT)
                .build();
        studyingRequest.setId(requestId);

        when(studentRepository.findByUser_Id(userId)).thenReturn(Optional.of(student));
        when(studyingRequestRepository.findByIdAndStudent_Id(requestId, studentId))
                .thenReturn(Optional.of(studyingRequest));
    }

    private void assertInvalidTopUpAmount(String value) {
        assertThatThrownBy(() -> service.createWalletTopUp(
                userId, new WalletTopUpRequest(new BigDecimal(value), null, null), "127.0.0.1"))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(exception.getCode()).isEqualTo("INVALID_WALLET_TOP_UP_AMOUNT");
                });
    }

    private Payment walletTopUpPayment(UUID paymentId, String transactionCode) {
        User user = new User();
        user.setId(userId);
        Payment payment = Payment.builder()
                .user(user)
                .amount(new BigDecimal("250000"))
                .paymentMethod(PaymentMethod.VNPAY)
                .paymentType(PaymentType.WALLET_TOP_UP)
                .status(PaymentStatus.PENDING)
                .transactionCode(transactionCode)
                .referenceType(ReferenceType.PAYMENT)
                .referenceId(paymentId)
                .expiresAt(LocalDateTime.of(2026, 9, 26, 3, 15))
                .build();
        payment.setId(paymentId);
        return payment;
    }

    private Map<String, String> successfulIpn(String transactionCode, String payDate) {
        Map<String, String> params = new HashMap<>(Map.of(
                "vnp_TmnCode", "PTUTOR",
                "vnp_TxnRef", transactionCode,
                "vnp_Amount", "25000000",
                "vnp_ResponseCode", "00",
                "vnp_TransactionStatus", "00",
                "vnp_TransactionNo", "VNP123456",
                "vnp_SecureHash", "valid-signature"));
        if (payDate != null) {
            params.put("vnp_PayDate", payDate);
        }
        return params;
    }

    private Optional<Payment> findStudyingPayment(PaymentStatus status) {
        return paymentRepository
                .findFirstByUser_IdAndPaymentTypeAndReferenceTypeAndReferenceIdAndStatusOrderByCreatedAtDesc(
                        userId,
                        PaymentType.STUDYING_REQUEST_FEE,
                        ReferenceType.STUDYING_REQUEST,
                        requestId,
                        status);
    }

    private Optional<Payment> findTeachingPayment(PaymentStatus status) {
        return paymentRepository
                .findFirstByUser_IdAndPaymentTypeAndReferenceTypeAndReferenceIdAndStatusOrderByCreatedAtDesc(
                        userId,
                        PaymentType.TEACHING_REQUEST_FEE,
                        ReferenceType.TEACHING_REQUEST,
                        requestId,
                        status);
    }

    private Optional<Payment> findInstallmentPayment(UUID installmentId, PaymentStatus status) {
        return paymentRepository.findFirstByUser_IdAndPaymentInstallment_IdAndStatusOrderByCreatedAtDesc(
                userId, installmentId, status);
    }
}
