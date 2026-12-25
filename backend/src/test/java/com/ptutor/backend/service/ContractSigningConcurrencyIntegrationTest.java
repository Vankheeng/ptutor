package com.ptutor.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import com.ptutor.backend.dto.request.ContractScheduleRequest;
import com.ptutor.backend.dto.request.ContractTermsRequest;
import com.ptutor.backend.dto.request.ContractUpdateRequest;
import com.ptutor.backend.dto.request.TutorContractCreateRequest;
import com.ptutor.backend.dto.response.ContractResponse;
import com.ptutor.backend.entity.enums.ContractStatus;
import com.ptutor.backend.entity.enums.PaymentPeriod;
import com.ptutor.backend.exception.ApiException;

@SpringBootTest
class ContractSigningConcurrencyIntegrationTest {

    private static final int TIMEOUT_SECONDS = 15;
    private static final BigDecimal PRICE = BigDecimal.valueOf(200_000);

    @Autowired ContractService service;
    @Autowired ContractTimeProvider contractTimeProvider;
    @Autowired JdbcTemplate jdbc;
    @Autowired PlatformTransactionManager transactionManager;

    private final ExecutorService executor = Executors.newFixedThreadPool(2);
    private final List<UUID> contracts = new ArrayList<>();
    private final List<UUID> studyingRequests = new ArrayList<>();
    private final List<UUID> teachingRequests = new ArrayList<>();
    private final List<UUID> students = new ArrayList<>();
    private final List<UUID> tutors = new ArrayList<>();
    private final List<UUID> users = new ArrayList<>();
    private final UUID subjectId = UUID.randomUUID();
    private final UUID gradeId = UUID.randomUUID();
    private LocalDate monday;

    @BeforeEach
    void insertCatalog() {
        monday = contractTimeProvider.today().with(TemporalAdjusters.next(DayOfWeek.MONDAY));
        jdbc.update("INSERT INTO subjects (id, name, status) VALUES (?, ?, 'ACTIVE')", subjectId, subjectId.toString());
        jdbc.update("INSERT INTO grades (id, name, level, status) VALUES (?, ?, 9, 'ACTIVE')", gradeId, gradeId.toString());
    }

    @AfterEach
    void deleteFixtures() throws InterruptedException {
        executor.shutdownNow();
        assertThat(executor.awaitTermination(TIMEOUT_SECONDS, TimeUnit.SECONDS)).isTrue();
        contracts.forEach(id -> {
            jdbc.update("DELETE FROM notifications WHERE reference_id = ?", id.toString());
            jdbc.update("DELETE FROM lessons WHERE contract_id = ?", id);
            jdbc.update("DELETE FROM contract_payment_installments WHERE contract_id = ?", id);
            jdbc.update("DELETE FROM contract_schedules WHERE contract_id = ?", id);
            jdbc.update("DELETE FROM contracts WHERE id = ?", id);
        });
        studyingRequests.forEach(id -> {
            jdbc.update("DELETE FROM tutor_student_requests WHERE studying_request_id = ?", id);
            jdbc.update("DELETE FROM studying_requests WHERE id = ?", id);
        });
        teachingRequests.forEach(id -> {
            jdbc.update("DELETE FROM student_tutor_requests WHERE teaching_request_id = ?", id);
            jdbc.update("DELETE FROM teaching_requests WHERE id = ?", id);
        });
        students.forEach(id -> jdbc.update("DELETE FROM students WHERE id = ?", id));
        tutors.forEach(id -> jdbc.update("DELETE FROM tutors WHERE id = ?", id));
        users.forEach(id -> jdbc.update("DELETE FROM users WHERE id = ?", id));
        jdbc.update("DELETE FROM grades WHERE id = ?", gradeId);
        jdbc.update("DELETE FROM subjects WHERE id = ?", subjectId);
    }

    @Test
    void overlappingContractsForTheSameStudentSerializeWhenTutorsSign() throws Exception {
        Participant student = participant(true);
        Signing first = studentCreates(student, participant(false), 19);
        Signing second = studentCreates(student, participant(false), 19);

        assertConflict(signWhileFirstTransactionIsOpen(first, second), "LESSON_SCHEDULE_CONFLICT");
        assertStored(first, true);
        assertStored(second, false);
    }

    @Test
    void overlappingContractsForTheSameTutorSerializeWhenStudentsSign() throws Exception {
        Participant tutor = participant(false);
        Signing first = tutorCreates(participant(true), tutor, 19);
        Signing second = tutorCreates(participant(true), tutor, 19);

        assertConflict(signWhileFirstTransactionIsOpen(first, second), "LESSON_SCHEDULE_CONFLICT");
        assertStored(first, true);
        assertStored(second, false);
    }

    @Test
    void adjacentContractsForTheSameParticipantCanBothBeSigned() throws Exception {
        Participant student = participant(true);
        Signing first = studentCreates(student, participant(false), 19);
        Signing second = tutorCreates(student, participant(false), 20);

        assertThat(signWhileFirstTransactionIsOpen(first, second).get(TIMEOUT_SECONDS, TimeUnit.SECONDS).status())
                .isEqualTo(ContractStatus.ACTIVE);
        assertStored(first, true);
        assertStored(second, true);
    }

    @Test
    void signingTheSameContractTwiceStillActivatesItOnlyOnce() throws Exception {
        Signing signing = studentCreates(participant(true), participant(false), 19);

        assertConflict(signWhileFirstTransactionIsOpen(signing, signing), "INVALID_CONTRACT_STATUS_TRANSITION");
        assertStored(signing, true);
    }

    @Test
    void signingWaitsForConcurrentScheduleUpdateAndUsesTheUpdatedSchedule() throws Exception {
        Signing signing = studentCreates(participant(true), participant(false), 19);
        CountDownLatch releaseUpdate = new CountDownLatch(1);
        CompletableFuture<Integer> updateCompleted = new CompletableFuture<>();
        CompletableFuture<Integer> signingStarted = new CompletableFuture<>();

        Future<ContractResponse> update = executor.submit(() -> transaction().execute(status -> {
            int updatePid = backendPid();
            ContractResponse response = service.update(signing.creatorId(), signing.contractId(),
                    new ContractUpdateRequest(null, null, null, null, null, null, null,
                            schedule(DayOfWeek.TUESDAY.getValue(), 18)));
            updateCompleted.complete(updatePid);
            await(releaseUpdate);
            return response;
        }));

        Future<ContractResponse> sign;
        try {
            int updatePid = updateCompleted.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
            sign = executor.submit(() -> transaction().execute(status -> {
                signingStarted.complete(backendPid());
                return service.sign(signing.signerId(), signing.contractId());
            }));
            int signingPid = signingStarted.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
            assertThat(signingPid).isNotEqualTo(updatePid);
            assertBlockedBy(sign, signingPid, updatePid);
        } finally {
            releaseUpdate.countDown();
        }

        assertThat(update.get(TIMEOUT_SECONDS, TimeUnit.SECONDS).status()).isEqualTo(ContractStatus.PENDING);
        assertThat(sign.get(TIMEOUT_SECONDS, TimeUnit.SECONDS).status()).isEqualTo(ContractStatus.ACTIVE);
        assertThat(jdbc.queryForObject("SELECT date FROM lessons WHERE contract_id = ? AND deleted_at IS NULL",
                LocalDate.class, signing.contractId())).isEqualTo(monday.plusDays(1));
        assertThat(jdbc.queryForObject("SELECT start_time FROM lessons WHERE contract_id = ? AND deleted_at IS NULL",
                LocalTime.class, signing.contractId())).isEqualTo(LocalTime.of(18, 0));
    }

    private Future<ContractResponse> signWhileFirstTransactionIsOpen(Signing first, Signing second) throws Exception {
        CountDownLatch releaseFirst = new CountDownLatch(1);
        CompletableFuture<Integer> firstSigned = new CompletableFuture<>();
        CompletableFuture<Integer> secondStarted = new CompletableFuture<>();
        Future<ContractResponse> winner = executor.submit(() -> transaction().execute(status -> {
            int pid = backendPid();
            ContractResponse response = service.sign(first.signerId(), first.contractId());
            firstSigned.complete(pid);
            await(releaseFirst);
            return response;
        }));

        Future<ContractResponse> contender;
        try {
            int firstPid = firstSigned.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
            contender = executor.submit(() -> transaction().execute(status -> {
                secondStarted.complete(backendPid());
                return service.sign(second.signerId(), second.contractId());
            }));
            int secondPid = secondStarted.get(TIMEOUT_SECONDS, TimeUnit.SECONDS);
            assertThat(secondPid).isNotEqualTo(firstPid);
            assertBlockedBy(contender, secondPid, firstPid);
        } finally {
            releaseFirst.countDown();
        }

        assertThat(winner.get(TIMEOUT_SECONDS, TimeUnit.SECONDS).status()).isEqualTo(ContractStatus.ACTIVE);
        return contender;
    }

    private void assertBlockedBy(Future<?> contender, int waitingPid, int holdingPid) throws InterruptedException {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(5);
        while (!contender.isDone() && System.nanoTime() < deadline) {
            if (Boolean.TRUE.equals(jdbc.queryForObject(
                    "SELECT ? = ANY(pg_blocking_pids(?))", Boolean.class, holdingPid, waitingPid))) {
                return;
            }
            Thread.sleep(20);
        }
        throw new AssertionError("The second signer did not wait for the first transaction's PostgreSQL lock");
    }

    private TransactionTemplate transaction() {
        TransactionTemplate transaction = new TransactionTemplate(transactionManager);
        transaction.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        return transaction;
    }

    private int backendPid() {
        return jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class);
    }

    private static void await(CountDownLatch latch) {
        try {
            assertThat(latch.await(TIMEOUT_SECONDS, TimeUnit.SECONDS)).isTrue();
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new AssertionError("Interrupted while holding signing locks", exception);
        }
    }

    private void assertConflict(Future<ContractResponse> result, String code) {
        assertThatThrownBy(() -> result.get(TIMEOUT_SECONDS, TimeUnit.SECONDS))
                .isInstanceOf(ExecutionException.class)
                .cause()
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(exception.getCode()).isEqualTo(code);
                });
    }

    private void assertStored(Signing signing, boolean active) {
        UUID id = signing.contractId();
        assertThat(jdbc.queryForObject("SELECT status FROM contracts WHERE id = ?", String.class, id))
                .isEqualTo(active ? "ACTIVE" : "PENDING");
        assertThat(jdbc.queryForObject("SELECT status FROM " + signing.applicationTable() + " WHERE id = ?",
                String.class, signing.applicationId())).isEqualTo(active ? "CONNECTED" : "ACCEPTED");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM lessons WHERE contract_id = ? AND deleted_at IS NULL",
                Integer.class, id)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM lessons WHERE contract_id = ? AND payment_installment_id IS NOT NULL",
                Integer.class, id)).isEqualTo(active ? 1 : 0);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM contract_payment_installments WHERE contract_id = ?",
                Integer.class, id)).isEqualTo(active ? 1 : 0);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM notifications WHERE event_type = 'CONTRACT_SIGNED' AND reference_id = ?",
                Integer.class, id.toString())).isEqualTo(active ? 1 : 0);
    }

    private Participant participant(boolean student) {
        UUID user = UUID.randomUUID();
        UUID profile = UUID.randomUUID();
        users.add(user);
        (student ? students : tutors).add(profile);
        jdbc.update("INSERT INTO users (id, citizen_id, email, password, status) VALUES (?, ?, ?, 'fixture', 'ACTIVE')",
                user, user.toString(), user + "@example.test");
        jdbc.update("INSERT INTO " + (student ? "students" : "tutors") + " (id, user_id) VALUES (?, ?)", profile, user);
        return new Participant(user, profile);
    }

    private Signing studentCreates(Participant student, Participant tutor, int hour) {
        UUID request = UUID.randomUUID();
        UUID application = UUID.randomUUID();
        studyingRequests.add(request);
        jdbc.update("""
                INSERT INTO studying_requests (id, student_id, subject_id, grade_id, title, learning_mode, status)
                VALUES (?, ?, ?, ?, 'Contract signing test', 'ONLINE', 'OPEN')
                """, request, student.profileId(), subjectId, gradeId);
        jdbc.update("""
                INSERT INTO tutor_student_requests (id, tutor_id, grade_id, studying_request_id, teaching_mode, status)
                VALUES (?, ?, ?, ?, 'ONLINE', 'ACCEPTED')
                """, application, tutor.profileId(), gradeId, request);
        ContractResponse contract = service.createFromTutorStudentRequest(student.userId(), request, application,
                new ContractTermsRequest(PRICE, PaymentPeriod.PACKAGE, null, null, monday, monday.plusDays(1),
                        schedule(hour), false));
        contracts.add(contract.id());
        assertThat(contract.status()).isEqualTo(ContractStatus.PENDING);
        return new Signing(contract.id(), tutor.userId(), student.userId(), application, "tutor_student_requests");
    }

    private Signing tutorCreates(Participant student, Participant tutor, int hour) {
        UUID request = UUID.randomUUID();
        UUID application = UUID.randomUUID();
        teachingRequests.add(request);
        jdbc.update("""
                INSERT INTO teaching_requests (id, tutor_id, subject_id, title, quantity, teaching_mode, status)
                VALUES (?, ?, ?, 'Contract signing test', 1, 'ONLINE', 'OPEN')
                """, request, tutor.profileId(), subjectId);
        jdbc.update("""
                INSERT INTO student_tutor_requests (id, student_id, grade_id, teaching_request_id, learning_mode, status)
                VALUES (?, ?, ?, ?, 'ONLINE', 'ACCEPTED')
                """, application, student.profileId(), gradeId, request);
        ContractResponse contract = service.createFromStudentTutorRequest(tutor.userId(), request, application,
                new TutorContractCreateRequest(null, PRICE, PaymentPeriod.PACKAGE, null, null, monday, monday.plusDays(1),
                        schedule(hour), false));
        contracts.add(contract.id());
        assertThat(contract.status()).isEqualTo(ContractStatus.PENDING);
        return new Signing(contract.id(), student.userId(), tutor.userId(), application, "student_tutor_requests");
    }

    private static List<ContractScheduleRequest> schedule(int hour) {
        return schedule(DayOfWeek.MONDAY.getValue(), hour);
    }

    private static List<ContractScheduleRequest> schedule(int dayOfWeek, int hour) {
        return List.of(new ContractScheduleRequest(dayOfWeek, LocalTime.of(hour, 0),
                LocalTime.of(hour + 1, 0)));
    }

    private record Participant(UUID userId, UUID profileId) {}

    private record Signing(
            UUID contractId, UUID signerId, UUID creatorId, UUID applicationId, String applicationTable) {}
}
