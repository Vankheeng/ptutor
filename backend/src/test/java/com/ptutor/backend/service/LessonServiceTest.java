package com.ptutor.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verifyNoInteractions;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.ArgumentCaptor;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.context.ApplicationEventPublisher;

import com.ptutor.backend.dto.request.LessonRequest;
import com.ptutor.backend.dto.response.LessonResponse;
import com.ptutor.backend.entity.Contract;
import com.ptutor.backend.entity.Lesson;
import com.ptutor.backend.entity.Student;
import com.ptutor.backend.entity.Tutor;
import com.ptutor.backend.entity.User;
import com.ptutor.backend.entity.enums.ContractStatus;
import com.ptutor.backend.entity.enums.LessonStatus;
import com.ptutor.backend.entity.enums.PaymentPeriod;
import com.ptutor.backend.entity.enums.TeachingMode;
import com.ptutor.backend.entity.enums.NotificationEventType;
import com.ptutor.backend.event.NotificationDomainEvent;
import com.ptutor.backend.exception.ApiException;
import com.ptutor.backend.mapper.LessonMapper;
import com.ptutor.backend.repository.ContractRepository;
import com.ptutor.backend.repository.ComplaintRepository;
import com.ptutor.backend.repository.LessonRepository;
import com.ptutor.backend.repository.StudentRepository;
import com.ptutor.backend.repository.TutorRepository;
import com.ptutor.backend.repository.RefundRequestRepository;
import com.ptutor.backend.repository.WalletTransactionRepository;

@ExtendWith(MockitoExtension.class)
class LessonServiceTest {

    @Mock LessonRepository lessonRepository;
    @Mock ContractRepository contractRepository;
    @Mock TutorRepository tutorRepository;
    @Mock StudentRepository studentRepository;
    @Mock ComplaintRepository complaintRepository;
    @Mock ContractPaymentInstallmentService installmentService;
    @Mock LessonPayoutService payoutService;
    @Mock ApplicationEventPublisher eventPublisher;
    @Mock RefundRequestRepository refundRequestRepository;
    @Mock WalletTransactionRepository walletTransactions;

    private LessonService service;
    private UUID userId;
    private UUID tutorId;
    private UUID studentId;
    private UUID contractId;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        tutorId = UUID.randomUUID();
        studentId = UUID.randomUUID();
        contractId = UUID.randomUUID();
        service = new LessonService(
                lessonRepository,
                contractRepository,
                tutorRepository,
                studentRepository,
                complaintRepository,
                refundRequestRepository,
                testMapper(),
                Clock.fixed(Instant.parse("2026-09-12T21:00:00Z"), ZoneOffset.UTC),
                installmentService,
                payoutService,
                eventPublisher,
                walletTransactions);
        lenient().when(installmentService.canCreateLesson(any(Contract.class))).thenReturn(true);
        lenient().when(walletTransactions
                .findFirstByReferenceTypeAndReferenceIdAndPurposeAndTransactionTypeAndStatusOrderByCreatedAtDesc(
                        any(), any(), any(), any(), any())).thenReturn(Optional.empty());
        lenient().when(refundRequestRepository.findHeldLessonIds(any(), any())).thenReturn(java.util.List.of());
        lenient().when(refundRequestRepository.existsByLesson_IdAndStatusIn(any(), any())).thenReturn(false);
    }

    @Test
    void createsScheduledLessonForFutureSchedule() {
        stubTutor();
        when(contractRepository.findById(contractId)).thenReturn(Optional.of(contract()));
        when(lessonRepository.saveAndFlush(any(Lesson.class))).thenAnswer(invocation -> {
            Lesson lesson = invocation.getArgument(0);
            lesson.setId(UUID.randomUUID());
            return lesson;
        });

        LessonResponse response = service.create(userId, contractId, createRequest());

        assertThat(response.contractId()).isEqualTo(contractId);
        assertThat(response.status()).isEqualTo(LessonStatus.SCHEDULED);
        assertThat(response.markedTaughtAt()).isNull();
        assertThat(response.teachingMode()).isEqualTo(TeachingMode.ONLINE);
    }

    @Test
    void createsScheduledLessonForFinishedScheduleUntilTutorMarksItTaught() {
        stubTutor();
        when(contractRepository.findById(contractId)).thenReturn(Optional.of(contract()));
        when(lessonRepository.saveAndFlush(any(Lesson.class))).thenAnswer(invocation -> {
            Lesson lesson = invocation.getArgument(0);
            lesson.setId(UUID.randomUUID());
            return lesson;
        });

        LessonResponse response = service.create(userId, contractId, new LessonRequest(
                "Finished lesson",
                LocalDate.of(2026, 9, 12),
                LocalTime.of(18, 0),
                LocalTime.of(20, 0),
                null,
                null));

        assertThat(response.status()).isEqualTo(LessonStatus.SCHEDULED);
        assertThat(response.markedTaughtAt()).isNull();
    }

    @Test
    void listsLessonsByContractAndStatus() {
        stubTutor();
        when(contractRepository.findById(contractId)).thenReturn(Optional.of(contract()));
        Lesson lesson = lesson(UUID.randomUUID(), LessonStatus.SCHEDULED);
        PageRequest pageable = PageRequest.of(0, 20);
        when(lessonRepository.findAllByContract_IdAndStatus(contractId, LessonStatus.SCHEDULED, pageable))
                .thenReturn(new PageImpl<>(java.util.List.of(lesson), pageable, 1));

        var response = service.findByContract(userId, contractId, LessonStatus.SCHEDULED, pageable);

        assertThat(response.content()).singleElement().extracting(LessonResponse::id).isEqualTo(lesson.getId());
        verify(lessonRepository).findAllByContract_IdAndStatus(contractId, LessonStatus.SCHEDULED, pageable);
    }

    @Test
    void updatesOnlyScheduledLesson() {
        stubTutor();
        UUID lessonId = UUID.randomUUID();
        Lesson lesson = lesson(lessonId, LessonStatus.SCHEDULED);
        when(lessonRepository.findById(lessonId)).thenReturn(Optional.of(lesson));
        when(lessonRepository.saveAndFlush(lesson)).thenReturn(lesson);

        LessonResponse response = service.update(userId, lessonId, updateRequest());

        assertThat(response.title()).isEqualTo("Updated lesson");
        assertThat(response.startTime()).isEqualTo(LocalTime.of(19, 0));
    }

    @Test
    void cannotUpdateNonScheduledLesson() {
        stubTutor();
        UUID lessonId = UUID.randomUUID();
        when(lessonRepository.findById(lessonId))
                .thenReturn(Optional.of(lesson(lessonId, LessonStatus.PENDING_CONFIRMATION)));

        assertThatThrownBy(() -> service.update(userId, lessonId, updateRequest()))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(exception.getCode()).isEqualTo("INVALID_LESSON_STATUS_TRANSITION");
                });
    }

    @Test
    void marksFinishedScheduledLessonAsPendingConfirmation() {
        stubTutor();
        UUID lessonId = UUID.randomUUID();
        Lesson lesson = lesson(lessonId, LessonStatus.SCHEDULED);
        lesson.setDate(LocalDate.of(2026, 9, 12));
        lesson.setEndTime(LocalTime.of(19, 0));
        when(lessonRepository.findById(lessonId)).thenReturn(Optional.of(lesson));
        when(lessonRepository.saveAndFlush(lesson)).thenReturn(lesson);

        LessonResponse response = service.updateStatus(
                userId, lessonId,
                new LessonRequest(null, null, null, null, null, LessonStatus.PENDING_CONFIRMATION));

        assertThat(response.status()).isEqualTo(LessonStatus.PENDING_CONFIRMATION);
        assertThat(response.markedTaughtAt()).isEqualTo(LocalDateTime.of(2026, 9, 12, 21, 0));
        verify(installmentService).requirePaidForLesson(lesson);
    }

    @Test
    void marksLessonFinishedInVietnamEvenWhenUtcDateIsStillYesterday() {
        stubTutor();
        UUID lessonId = UUID.randomUUID();
        Lesson lesson = lesson(lessonId, LessonStatus.SCHEDULED);
        // The fixed clock is 04:00 on September 13 in Vietnam, but 21:00 on September 12 in UTC.
        lesson.setDate(LocalDate.of(2026, 9, 13));
        lesson.setStartTime(LocalTime.of(1, 0));
        lesson.setEndTime(LocalTime.of(2, 0));
        when(lessonRepository.findById(lessonId)).thenReturn(Optional.of(lesson));
        when(lessonRepository.saveAndFlush(lesson)).thenReturn(lesson);

        LessonResponse response = service.updateStatus(userId, lessonId,
                new LessonRequest(null, null, null, null, null, LessonStatus.PENDING_CONFIRMATION));

        assertThat(response.status()).isEqualTo(LessonStatus.PENDING_CONFIRMATION);
    }

    @Test
    void cancellingLessonNotifiesStudent() {
        stubTutor();
        UUID lessonId = UUID.randomUUID();
        Lesson lesson = lesson(lessonId, LessonStatus.SCHEDULED);
        when(lessonRepository.findById(lessonId)).thenReturn(Optional.of(lesson));
        when(lessonRepository.saveAndFlush(lesson)).thenReturn(lesson);

        LessonResponse response = service.updateStatus(
                userId, lessonId,
                new LessonRequest(null, null, null, null, null, LessonStatus.CANCELLED));

        assertThat(response.status()).isEqualTo(LessonStatus.CANCELLED);
        verify(installmentService).releasePendingLessonInstallment(lesson);
        ArgumentCaptor<NotificationDomainEvent> captor = ArgumentCaptor.forClass(NotificationDomainEvent.class);
        verify(eventPublisher).publishEvent(captor.capture());
        assertThat(captor.getValue().eventType()).isEqualTo(NotificationEventType.LESSON_CANCELLED);
    }

    @Test
    void doesNotMarkLessonTaughtWhenRelatedInstallmentIsUnpaid() {
        stubTutor();
        UUID lessonId = UUID.randomUUID();
        Lesson lesson = lesson(lessonId, LessonStatus.SCHEDULED);
        lesson.setDate(LocalDate.of(2026, 9, 12));
        lesson.setEndTime(LocalTime.of(19, 0));
        when(lessonRepository.findById(lessonId)).thenReturn(Optional.of(lesson));
        org.mockito.Mockito.doThrow(new ApiException(HttpStatus.CONFLICT, "INSTALLMENT_PAYMENT_REQUIRED",
                "The related tuition installment must be paid before this lesson can be marked as taught"))
                .when(installmentService).requirePaidForLesson(lesson);

        assertThatThrownBy(() -> service.updateStatus(userId, lessonId,
                new LessonRequest(null, null, null, null, null, LessonStatus.PENDING_CONFIRMATION)))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(exception.getCode()).isEqualTo("INSTALLMENT_PAYMENT_REQUIRED");
                });

        assertThat(lesson.getStatus()).isEqualTo(LessonStatus.SCHEDULED);
        org.mockito.Mockito.verifyNoInteractions(eventPublisher);
    }

    @Test
    void studentConfirmsPendingLessonWhenThereIsNoBlockingComplaint() {
        UUID lessonId = UUID.randomUUID();
        Lesson lesson = lesson(lessonId, LessonStatus.PENDING_CONFIRMATION);
        when(studentRepository.findByUser_Id(userId)).thenReturn(Optional.of(student()));
        when(lessonRepository.findById(lessonId)).thenReturn(Optional.of(lesson));
        when(complaintRepository.existsByContract_IdAndStatusIn(eq(contractId), any())).thenReturn(false);
        when(lessonRepository.saveAndFlush(lesson)).thenReturn(lesson);

        LessonResponse response = service.confirmByStudent(userId, lessonId);

        assertThat(response.status()).isEqualTo(LessonStatus.CONFIRMED);
        verify(payoutService).release(lesson);
    }

    @Test
    void studentCannotConfirmPendingLessonBeforeItEnds() {
        UUID lessonId = UUID.randomUUID();
        Lesson lesson = lesson(lessonId, LessonStatus.PENDING_CONFIRMATION);
        lesson.setDate(LocalDate.of(2026, 9, 13));
        lesson.setEndTime(LocalTime.of(5, 0));
        when(studentRepository.findByUser_Id(userId)).thenReturn(Optional.of(student()));
        when(lessonRepository.findById(lessonId)).thenReturn(Optional.of(lesson));

        assertThatThrownBy(() -> service.confirmByStudent(userId, lessonId))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(exception.getCode()).isEqualTo("LESSON_NOT_FINISHED");
                });
    }

    @Test
    void studentListsLessonsOfOwnContractOnly() {
        Contract own = contract();
        own.setStudent(student());
        when(studentRepository.findByUser_Id(userId)).thenReturn(Optional.of(student()));
        when(contractRepository.findById(contractId)).thenReturn(Optional.of(own));
        when(lessonRepository.findAllByContract_IdOrderByDateAscStartTimeAsc(contractId))
                .thenReturn(java.util.List.of(lesson(UUID.randomUUID(), LessonStatus.PENDING_CONFIRMATION)));

        assertThat(service.findByContractForStudent(userId, contractId)).hasSize(1);

        Contract other = contract();
        Student someoneElse = Student.builder().build();
        someoneElse.setId(UUID.randomUUID());
        other.setStudent(someoneElse);
        when(contractRepository.findById(contractId)).thenReturn(Optional.of(other));
        assertThatThrownBy(() -> service.findByContractForStudent(userId, contractId))
                .isInstanceOfSatisfying(ApiException.class, exception ->
                        assertThat(exception.getStatus()).isEqualTo(HttpStatus.NOT_FOUND));
    }

    @Test
    void studentCannotConfirmLessonDisputedInOpenRefundRequest() {
        UUID lessonId = UUID.randomUUID();
        Lesson lesson = lesson(lessonId, LessonStatus.PENDING_CONFIRMATION);
        when(studentRepository.findByUser_Id(userId)).thenReturn(Optional.of(student()));
        when(lessonRepository.findById(lessonId)).thenReturn(Optional.of(lesson));
        when(complaintRepository.existsByContract_IdAndStatusIn(eq(contractId), any())).thenReturn(false);
        when(refundRequestRepository.existsByLesson_IdAndStatusIn(eq(lessonId), any()))
                .thenReturn(true);

        assertThatThrownBy(() -> service.confirmByStudent(userId, lessonId))
                .isInstanceOfSatisfying(ApiException.class, exception ->
                        assertThat(exception.getCode()).isEqualTo("LESSON_COMPLETION_ON_HOLD"));
    }

    @Test
    void autoCompletionSkipsLessonsDisputedInOpenRefundRequest() {
        Lesson held = lesson(UUID.randomUUID(), LessonStatus.PENDING_CONFIRMATION);
        Lesson free = lesson(UUID.randomUUID(), LessonStatus.PENDING_CONFIRMATION);
        when(lessonRepository.findAllMarkedTaughtBefore(any(), any())).thenReturn(java.util.List.of(held, free));
        when(refundRequestRepository.findHeldLessonIds(any(), any())).thenReturn(java.util.List.of(held.getId()));
        when(complaintRepository.existsByContract_IdAndStatusIn(eq(contractId), any())).thenReturn(false);

        int completedCount = service.completeExpiredPendingLessons(3);

        assertThat(completedCount).isEqualTo(1);
        assertThat(held.getStatus()).isEqualTo(LessonStatus.PENDING_CONFIRMATION);
        assertThat(free.getStatus()).isEqualTo(LessonStatus.COMPLETED);
        verify(payoutService).release(free);
        verify(payoutService, never()).release(held);
    }

    @Test
    void studentCannotConfirmWhenContractHasBlockingComplaint() {
        UUID lessonId = UUID.randomUUID();
        Lesson lesson = lesson(lessonId, LessonStatus.PENDING_CONFIRMATION);
        when(studentRepository.findByUser_Id(userId)).thenReturn(Optional.of(student()));
        when(lessonRepository.findById(lessonId)).thenReturn(Optional.of(lesson));
        when(complaintRepository.existsByContract_IdAndStatusIn(eq(contractId), any())).thenReturn(true);

        assertThatThrownBy(() -> service.confirmByStudent(userId, lessonId))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(exception.getCode()).isEqualTo("LESSON_COMPLETION_ON_HOLD");
                });
    }

    @Test
    void autoCompletesExpiredPendingLessonsWithoutBlockingComplaint() {
        Lesson lesson = lesson(UUID.randomUUID(), LessonStatus.PENDING_CONFIRMATION);
        lesson.setDate(LocalDate.of(2026, 9, 9));
        lesson.setEndTime(LocalTime.of(20, 0));
        lesson.setMarkedTaughtAt(LocalDateTime.of(2026, 9, 9, 20, 30));
        when(lessonRepository.findAllMarkedTaughtBefore(
                LessonStatus.PENDING_CONFIRMATION, LocalDateTime.of(2026, 9, 9, 21, 0)))
                .thenReturn(java.util.List.of(lesson));
        when(complaintRepository.existsByContract_IdAndStatusIn(eq(contractId), any())).thenReturn(false);

        int completedCount = service.completeExpiredPendingLessons(3);

        assertThat(completedCount).isEqualTo(1);
        assertThat(lesson.getStatus()).isEqualTo(LessonStatus.COMPLETED);
        verify(lessonRepository).saveAll(java.util.List.of(lesson));
        verify(payoutService).release(lesson);
    }

    @Test
    void doesNotAutoCompleteWhenContractHasBlockingComplaint() {
        Lesson lesson = lesson(UUID.randomUUID(), LessonStatus.PENDING_CONFIRMATION);
        lesson.setDate(LocalDate.of(2026, 9, 9));
        lesson.setEndTime(LocalTime.of(20, 0));
        lesson.setMarkedTaughtAt(LocalDateTime.of(2026, 9, 9, 20, 30));
        when(lessonRepository.findAllMarkedTaughtBefore(
                LessonStatus.PENDING_CONFIRMATION, LocalDateTime.of(2026, 9, 9, 21, 0)))
                .thenReturn(java.util.List.of(lesson));
        when(complaintRepository.existsByContract_IdAndStatusIn(eq(contractId), any())).thenReturn(true);

        int completedCount = service.completeExpiredPendingLessons(3);

        assertThat(completedCount).isZero();
        assertThat(lesson.getStatus()).isEqualTo(LessonStatus.PENDING_CONFIRMATION);
        verifyNoInteractions(payoutService);
    }

    @Test
    void autoCompletionCountsGracePeriodFromMarkedTaughtTime() {
        when(lessonRepository.findAllMarkedTaughtBefore(any(), any())).thenReturn(java.util.List.of());

        service.completeExpiredPendingLessons(3);

        // A lesson that ended weeks ago but was only marked as taught today is not a candidate:
        // the repository is asked for lessons marked as taught at least 3 days before now.
        verify(lessonRepository).findAllMarkedTaughtBefore(
                LessonStatus.PENDING_CONFIRMATION, LocalDateTime.of(2026, 9, 9, 21, 0));
    }

    private LessonRequest createRequest() {
        return new LessonRequest(
                "Lesson 1",
                LocalDate.of(2026, 9, 13),
                LocalTime.of(18, 0),
                LocalTime.of(20, 0),
                "Prepare chapter 1",
                null);
    }

    private LessonRequest updateRequest() {
        return new LessonRequest(
                "Updated lesson",
                LocalDate.of(2026, 9, 13),
                LocalTime.of(19, 0),
                LocalTime.of(21, 0),
                "Updated note",
                null);
    }

    private Tutor tutor() {
        User user = User.builder().email("tutor@example.com").build();
        user.setId(userId);
        Tutor tutor = Tutor.builder().user(user).build();
        tutor.setId(tutorId);
        return tutor;
    }

    private void stubTutor() {
        when(tutorRepository.findByUser_Id(userId)).thenReturn(Optional.of(tutor()));
    }

    private Student student() {
        User user = User.builder().email("student@example.com").build();
        user.setId(userId);
        Student student = Student.builder().user(user).build();
        student.setId(studentId);
        return student;
    }

    private Contract contract() {
        Contract contract = Contract.builder()
                .student(student())
                .tutor(tutor())
                .teachingMode(TeachingMode.ONLINE)
                .status(ContractStatus.ACTIVE)
                .startDate(LocalDate.of(2026, 9, 1))
                .endDate(LocalDate.of(2026, 9, 30))
                .build();
        contract.setId(contractId);
        return contract;
    }

    private Lesson lesson(UUID lessonId, LessonStatus status) {
        Lesson lesson = Lesson.builder()
                .contract(contract())
                .title("Lesson 1")
                .date(LocalDate.of(2026, 9, 12))
                .startTime(LocalTime.of(18, 0))
                .endTime(LocalTime.of(20, 0))
                .teachingMode(TeachingMode.ONLINE)
                .note("Prepare chapter 1")
                .status(status)
                .build();
        lesson.setId(lessonId);
        return lesson;
    }

    private LessonMapper testMapper() {
        return lesson -> new LessonResponse(
                lesson.getId(),
                lesson.getContract().getId(),
                lesson.getTitle(),
                lesson.getDate(),
                lesson.getStartTime(),
                lesson.getEndTime(),
                lesson.getTeachingMode(),
                lesson.getStatus(),
                lesson.getNote(),
                lesson.getMarkedTaughtAt(),
                lesson.getCreatedAt(),
                lesson.getUpdatedAt());
    }
}
