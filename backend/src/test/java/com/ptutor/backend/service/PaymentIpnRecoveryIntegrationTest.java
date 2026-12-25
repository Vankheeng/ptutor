package com.ptutor.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.ptutor.backend.security.VnPayService;

@SpringBootTest
class PaymentIpnRecoveryIntegrationTest {
    private static final int TIMEOUT_SECONDS = 15;
    private static final LocalDateTime OLD_EXPIRY = LocalDateTime.of(2026, 9, 26, 3, 15);

    @Autowired PaymentService paymentService;
    @Autowired JdbcTemplate jdbc;
    @Autowired PlatformTransactionManager transactionManager;
    @MockitoBean VnPayService vnPayService;

    private final ExecutorService executor = Executors.newFixedThreadPool(2);
    private final UUID userId = UUID.randomUUID();
    private final UUID studentId = UUID.randomUUID();
    private final UUID gradeId = UUID.randomUUID();
    private final UUID requestId = UUID.randomUUID();
    private final UUID walletId = UUID.randomUUID();
    private final UUID oldPaymentId = UUID.randomUUID();
    private final String oldCode = "PT" + oldPaymentId.toString().replace("-", "");
    private BigDecimal fee;

    @TestConfiguration
    static class PaymentClock {
        @Bean
        @Primary
        Clock fixedPaymentClock() {
            return Clock.fixed(Instant.parse("2026-09-26T03:16:00Z"), ZoneOffset.UTC);
        }
    }

    @BeforeEach
    void insertFixtures() {
        fee = paymentService.getStudyingRequestFee();
        jdbc.update("INSERT INTO users (id, citizen_id, email, password, status) VALUES (?, ?, ?, 'fixture', 'ACTIVE')",
                userId, userId.toString(), userId + "@example.test");
        jdbc.update("INSERT INTO students (id, user_id) VALUES (?, ?)", studentId, userId);
        jdbc.update("INSERT INTO grades (id, name, level, status) VALUES (?, ?, 9, 'ACTIVE')", gradeId, gradeId.toString());
        jdbc.update("INSERT INTO wallets (id, user_id) VALUES (?, ?)", walletId, userId);
        jdbc.update("""
                INSERT INTO studying_requests (id, student_id, grade_id, title, note, learning_mode, status)
                VALUES (?, ?, ?, 'VNPay recovery test', 'Custom subject', 'ONLINE', 'DRAFT')
                """, requestId, studentId, gradeId);
        jdbc.update("""
                INSERT INTO payments (id, user_id, amount, payment_method, payment_type, status,
                                      transaction_code, reference_type, reference_id, expires_at)
                VALUES (?, ?, ?, 'VNPAY', 'STUDYING_REQUEST_FEE', 'PENDING', ?, 'STUDYING_REQUEST', ?, ?)
                """, oldPaymentId, userId, fee, oldCode, requestId, OLD_EXPIRY);
        when(vnPayService.expiresAt()).thenReturn(OLD_EXPIRY.plusMinutes(16));
        when(vnPayService.createPaymentUrl(any(), anyString(), any())).thenReturn("https://example.test/vnpay");
        when(vnPayService.isValidSignature(any())).thenReturn(true);
        when(vnPayService.isExpectedMerchant("PTUTOR")).thenReturn(true);
    }

    @AfterEach
    void deleteFixtures() throws InterruptedException {
        executor.shutdownNow();
        assertThat(executor.awaitTermination(TIMEOUT_SECONDS, TimeUnit.SECONDS)).isTrue();
        jdbc.update("DELETE FROM notifications WHERE user_id = ? OR reference_id = ?", userId, requestId.toString());
        jdbc.update("DELETE FROM wallet_transactions WHERE wallet_id = ?", walletId);
        jdbc.update("DELETE FROM payments WHERE user_id = ?", userId);
        jdbc.update("DELETE FROM wallets WHERE id = ?", walletId);
        jdbc.update("DELETE FROM studying_requests WHERE id = ?", requestId);
        jdbc.update("DELETE FROM students WHERE id = ?", studentId);
        jdbc.update("DELETE FROM grades WHERE id = ?", gradeId);
        jdbc.update("DELETE FROM users WHERE id = ?", userId);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void onlyOneLinkSettlesTheRequestEvenWhenBothIpnsSucceed(boolean oldLinkWins) throws Exception {
        UUID newPaymentId = paymentService.createStudyingRequestPayment(userId, requestId, null, "127.0.0.1").paymentId();
        assertThat(status(oldPaymentId)).isEqualTo("FAILED");
        assertThat(jdbc.queryForObject("SELECT provider_response_code FROM payments WHERE id = ?",
                String.class, oldPaymentId)).isEqualTo("EXPIRED");
        String newCode = jdbc.queryForObject("SELECT transaction_code FROM payments WHERE id = ?", String.class, newPaymentId);
        Map<String, String> oldIpn = successfulIpn(oldCode, "20260926101400");
        Map<String, String> newIpn = successfulIpn(newCode, "20260926101600");

        Map<String, String> firstIpn = oldLinkWins ? oldIpn : newIpn;
        Map<String, String> secondIpn = oldLinkWins ? newIpn : oldIpn;
        runOverlappingIpns(firstIpn, secondIpn);

        assertThat(status(oldLinkWins ? oldPaymentId : newPaymentId)).isEqualTo("PAID");
        assertThat(status(oldLinkWins ? newPaymentId : oldPaymentId)).isEqualTo("REFUNDED");
        assertThat(jdbc.queryForObject("SELECT status FROM studying_requests WHERE id = ?", String.class, requestId))
                .isEqualTo("PENDING_REVIEW");
        assertThat(paymentService.processIpn(firstIpn).responseCode()).isEqualTo("02");
        assertThat(paymentService.processIpn(secondIpn).responseCode()).isEqualTo("02");
        assertThat(jdbc.queryForObject("SELECT balance FROM wallets WHERE id = ?", BigDecimal.class, walletId))
                .isEqualByComparingTo(fee);
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM wallet_transactions WHERE wallet_id = ? AND purpose = 'PAYMENT_OVERCHARGE_REFUND'
                """, Integer.class, walletId)).isEqualTo(1);
    }

    private void runOverlappingIpns(Map<String, String> firstIpn, Map<String, String> secondIpn) throws Exception {
        CompletableFuture<Integer> firstApplied = new CompletableFuture<>();
        CompletableFuture<Integer> secondStarted = new CompletableFuture<>();
        CountDownLatch releaseFirst = new CountDownLatch(1);
        Future<PaymentService.VnPayIpnResult> first = executor.submit(() ->
                new TransactionTemplate(transactionManager).execute(status -> {
                    int pid = backendPid();
                    PaymentService.VnPayIpnResult result = paymentService.processIpn(firstIpn);
                    firstApplied.complete(pid);
                    try {
                        assertThat(releaseFirst.await(TIMEOUT_SECONDS, TimeUnit.SECONDS)).isTrue();
                    } catch (InterruptedException exception) {
                        Thread.currentThread().interrupt();
                        throw new IllegalStateException(exception);
                    }
                    return result;
                }));

        Future<PaymentService.VnPayIpnResult> second;
        try {
            int firstPid = firstApplied.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
            second = executor.submit(() -> new TransactionTemplate(transactionManager).execute(status -> {
                secondStarted.complete(backendPid());
                return paymentService.processIpn(secondIpn);
            }));
            int secondPid = secondStarted.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
            assertThat(firstPid).isNotEqualTo(secondPid);
            assertBlockedBy(second, secondPid, firstPid);
        } finally {
            releaseFirst.countDown();
        }
        assertThat(first.get(TIMEOUT_SECONDS, TimeUnit.SECONDS).responseCode()).isEqualTo("00");
        assertThat(second.get(TIMEOUT_SECONDS, TimeUnit.SECONDS).message())
                .isEqualTo("Duplicate amount credited to wallet");
    }

    private void assertBlockedBy(Future<?> contender, int waitingPid, int holdingPid) throws InterruptedException {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (!contender.isDone() && System.nanoTime() < deadline) {
            if (Boolean.TRUE.equals(jdbc.queryForObject("SELECT ? = ANY(pg_blocking_pids(?))",
                    Boolean.class, holdingPid, waitingPid))) {
                return;
            }
            Thread.sleep(20);
        }
        throw new AssertionError("The second IPN did not wait for the first transaction");
    }

    private int backendPid() {
        return jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class);
    }

    private String status(UUID paymentId) {
        return jdbc.queryForObject("SELECT status FROM payments WHERE id = ?", String.class, paymentId);
    }

    private Map<String, String> successfulIpn(String code, String payDate) {
        return Map.of(
                "vnp_TmnCode", "PTUTOR",
                "vnp_TxnRef", code,
                "vnp_Amount", fee.movePointRight(2).toBigIntegerExact().toString(),
                "vnp_PayDate", payDate,
                "vnp_ResponseCode", "00",
                "vnp_TransactionStatus", "00",
                "vnp_TransactionNo", "VNP-" + code);
    }
}
