package com.ptutor.backend.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.EnumSet;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.stream.Collectors;

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ptutor.backend.dto.command.WalletTransactionCommand;
import com.ptutor.backend.dto.request.ComplaintCreateRequest;
import com.ptutor.backend.dto.request.RefundRequestCreateRequest;
import com.ptutor.backend.dto.request.TutorRefundResponseRequest;
import com.ptutor.backend.dto.response.PageResponse;
import com.ptutor.backend.dto.response.RefundRequestResponse;
import com.ptutor.backend.dto.response.WalletTransactionResponse;
import com.ptutor.backend.entity.Contract;
import com.ptutor.backend.entity.Evidence;
import com.ptutor.backend.entity.Lesson;
import com.ptutor.backend.entity.Payment;
import com.ptutor.backend.entity.RefundRequest;
import com.ptutor.backend.entity.RefundRequestLesson;
import com.ptutor.backend.entity.Student;
import com.ptutor.backend.entity.User;
import com.ptutor.backend.entity.enums.ContractStatus;
import com.ptutor.backend.entity.enums.EmployeeJobFunction;
import com.ptutor.backend.entity.enums.LessonOutcome;
import com.ptutor.backend.entity.enums.LessonStatus;
import com.ptutor.backend.entity.enums.NotificationEventType;
import com.ptutor.backend.entity.enums.NotificationReferenceType;
import com.ptutor.backend.entity.enums.PaymentStatus;
import com.ptutor.backend.entity.enums.ReferenceType;
import com.ptutor.backend.entity.enums.RefundRequestStatus;
import com.ptutor.backend.entity.enums.WalletTransactionPurpose;
import com.ptutor.backend.event.NotificationDomainEvent;
import com.ptutor.backend.exception.ApiException;
import com.ptutor.backend.repository.ContractRepository;
import com.ptutor.backend.repository.EmployeeRepository;
import com.ptutor.backend.repository.EvidenceRepository;
import com.ptutor.backend.repository.LessonRepository;
import com.ptutor.backend.repository.PaymentRepository;
import com.ptutor.backend.repository.RefundRequestRepository;
import com.ptutor.backend.repository.StudentRepository;
import com.ptutor.backend.repository.WalletTransactionRepository;
import com.ptutor.backend.repository.RefundRequestLessonRepository;


/**
 * Refund requests from the student's and the tutor's side of a contract. A request disputes lessons the tutor
 * marked as taught that, according to the student, did not take place.
 */
@Service
public class RefundRequestService {

    /** Compatibility constructor for tests from the pre-single-lesson refund model. */
    public RefundRequestService(
            RefundRequestRepository refundRequestRepository,
            RefundRequestLessonRepository ignoredLegacyRepository,
            ContractRepository contractRepository,
            StudentRepository studentRepository,
            LessonRepository lessonRepository,
            EvidenceRepository evidenceRepository,
            EmployeeRepository employeeRepository,
            PaymentRepository paymentRepository,
            WalletTransactionRepository walletTransactionRepository,
            WalletService walletService,
            LessonPayoutService lessonPayoutService,
            RefundAssessor refundAssessor,
            RefundPolicy refundPolicy,
            RefundRequestViews views,
            ApplicationEventPublisher eventPublisher,
            Clock clock) {
        this(refundRequestRepository, contractRepository, studentRepository, lessonRepository, evidenceRepository,
                employeeRepository, paymentRepository, walletTransactionRepository, walletService, lessonPayoutService,
                refundAssessor, refundPolicy, views, eventPublisher, clock);
    }

    @Autowired
    public RefundRequestService(
            RefundRequestRepository refundRequestRepository,
            ContractRepository contractRepository,
            StudentRepository studentRepository,
            LessonRepository lessonRepository,
            EvidenceRepository evidenceRepository,
            EmployeeRepository employeeRepository,
            PaymentRepository paymentRepository,
            WalletTransactionRepository walletTransactionRepository,
            WalletService walletService,
            LessonPayoutService lessonPayoutService,
            RefundAssessor refundAssessor,
            RefundPolicy refundPolicy,
            RefundRequestViews views,
            ApplicationEventPublisher eventPublisher,
            Clock clock) {
        this.refundRequestRepository = refundRequestRepository;
        this.contractRepository = contractRepository;
        this.studentRepository = studentRepository;
        this.lessonRepository = lessonRepository;
        this.evidenceRepository = evidenceRepository;
        this.employeeRepository = employeeRepository;
        this.paymentRepository = paymentRepository;
        this.walletTransactionRepository = walletTransactionRepository;
        this.walletService = walletService;
        this.lessonPayoutService = lessonPayoutService;
        this.refundAssessor = refundAssessor;
        this.refundPolicy = refundPolicy;
        this.views = views;
        this.eventPublisher = eventPublisher;
        this.clock = clock;
    }

    static final Set<RefundRequestStatus> OPEN_STATUSES =
            EnumSet.of(RefundRequestStatus.PENDING, RefundRequestStatus.IN_REVIEW);
    private static final DateTimeFormatter DEADLINE_FORMAT = DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy");
    private static final ZoneId DISPLAY_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final RefundRequestRepository refundRequestRepository;
    private final ContractRepository contractRepository;
    private final StudentRepository studentRepository;
    private final LessonRepository lessonRepository;
    private final EvidenceRepository evidenceRepository;
    private final EmployeeRepository employeeRepository;
    private final PaymentRepository paymentRepository;
    private final WalletTransactionRepository walletTransactionRepository;
    private final WalletService walletService;
    private final LessonPayoutService lessonPayoutService;
    private final RefundAssessor refundAssessor;
    private final RefundPolicy refundPolicy;
    private final RefundRequestViews views;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock clock;

    @Transactional
    public RefundRequestResponse create(UUID userId, RefundRequestCreateRequest source) {
        Student student = studentRepository.findByUser_Id(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "STUDENT_PROFILE_REQUIRED",
                        "Only a student can request a refund"));
        Contract contract = contractRepository.findByIdAndParticipantUserId(source.contractId(), userId)
                .filter(value -> value.getStudent().getId().equals(student.getId()))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "CONTRACT_NOT_FOUND",
                        "Contract not found: " + source.contractId()));
        contractRepository.findByIdForSettlement(contract.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "CONTRACT_NOT_FOUND",
                        "Contract not found: " + source.contractId()));
        if (contract.getStatus() == ContractStatus.PENDING || refundAssessor.paidTuition(contract.getId()).signum() <= 0) {
            throw new ApiException(HttpStatus.CONFLICT, "CONTRACT_NOT_REFUNDABLE",
                    "Only a signed contract with paid tuition can be refunded");
        }
        if (source.lessons().size() != 1) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "ONE_LESSON_PER_REFUND_REQUEST",
                    "Each refund request must contain exactly one lesson");
        }
        Map<UUID, RefundRequestCreateRequest.DisputedLesson> claims = new LinkedHashMap<>();
        for (RefundRequestCreateRequest.DisputedLesson item : source.lessons()) {
            if (!RefundPolicy.isRefundClaim(item.claimedOutcome())) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_CLAIMED_OUTCOME",
                        "A disputed lesson must have a refundable outcome");
            }
            if ((item.claimedOutcome() == LessonOutcome.TUTOR_LATE_OR_SHORT) != (item.missedMinutes() != null)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_MISSED_MINUTES",
                        "Missing minutes are required only for a late or shortened lesson");
            }
            if (claims.put(item.lessonId(), item) != null) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "DUPLICATE_DISPUTED_LESSON",
                        "Each lesson can be disputed only once: " + item.lessonId());
            }
        }
        List<Lesson> disputed = lockDisputableLessons(contract, claims.keySet());
        for (Lesson lesson : disputed) {
            RefundRequestCreateRequest.DisputedLesson claim = claims.get(lesson.getId());
            if (claim.missedMinutes() != null) {
                long duration = java.time.Duration.between(lesson.getStartTime(), lesson.getEndTime()).toMinutes();
                if (claim.missedMinutes() < 1 || claim.missedMinutes() >= duration) {
                    throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_MISSED_MINUTES",
                            "Missing minutes must be less than the scheduled lesson duration");
                }
            }
        }

        Lesson disputedLesson = disputed.get(0);
        RefundRequestCreateRequest.DisputedLesson claim = claims.get(disputedLesson.getId());
        RefundRequest request;
        try {
            request = refundRequestRepository.saveAndFlush(RefundRequest.builder()
                    .contract(contract)
                    .student(student)
                    .lesson(disputedLesson)
                    .claimedOutcome(claim.claimedOutcome())
                    .missedMinutes(claim.missedMinutes())
                    .description(source.description().strip())
                    .status(RefundRequestStatus.PENDING)
                    .tutorResponseDeadline(LocalDateTime.now(clock).plus(refundPolicy.tutorResponseWindow()))
                    .build());
        } catch (DataIntegrityViolationException exception) {
            throw new ApiException(HttpStatus.CONFLICT, "REFUND_REQUEST_ALREADY_OPEN",
                    "This lesson already has a refund request waiting for a decision");
        }
        RefundRequest saved = request;
        saveEvidences(saved, student.getUser(), source.evidences());

        employeeRepository.findActiveUserIdsForJobFunction(EmployeeJobFunction.ACCOUNTANT).forEach(recipient ->
                publish(recipient, saved, NotificationEventType.REFUND_REQUEST_REVIEW_REQUIRED, Map.of()));
        publish(contract.getTutor().getUser().getId(), saved, NotificationEventType.REFUND_REQUEST_SUBMITTED,
                Map.of("deadline", displayTime(saved.getTutorResponseDeadline())));
        return views.toResponse(saved);
    }

    @Transactional(readOnly = true)
    public PageResponse<RefundRequestResponse> findMine(UUID userId, RefundRequestStatus status, Pageable pageable) {
        Page<RefundRequest> requests = refundRequestRepository.findAllForStudent(userId, status, pageable);
        return PageResponse.from(requests, requests.getContent().stream().map(views::toResponse).toList());
    }

    @Transactional(readOnly = true)
    public RefundRequestResponse findMineById(UUID userId, UUID refundRequestId) {
        return views.toResponse(findDetailed(refundRequestId, request -> isStudent(request, userId)));
    }

    @Transactional
    public RefundRequestResponse cancel(UUID userId, UUID refundRequestId) {
        RefundRequest request = refundRequestRepository.findByIdForUpdate(refundRequestId)
                .filter(value -> isStudent(value, userId))
                .orElseThrow(() -> notFound(refundRequestId));
        if (request.getStatus() != RefundRequestStatus.PENDING) {
            throw new ApiException(HttpStatus.CONFLICT, "INVALID_REFUND_REQUEST_STATUS_TRANSITION",
                    "Only a PENDING refund request can be cancelled");
        }
        request.setStatus(RefundRequestStatus.CANCELLED);
        return views.toResponse(refundRequestRepository.saveAndFlush(request));
    }

    @Transactional(readOnly = true)
    public PageResponse<RefundRequestResponse> findForTutor(UUID userId, RefundRequestStatus status, Pageable pageable) {
        Page<RefundRequest> requests = refundRequestRepository.findAllForTutor(userId, status, pageable);
        return PageResponse.from(requests, requests.getContent().stream().map(views::toResponse).toList());
    }

    @Transactional(readOnly = true)
    public RefundRequestResponse findForTutorById(UUID userId, UUID refundRequestId) {
        return views.toResponse(findDetailed(refundRequestId, request -> isTutor(request, userId)));
    }

    @Transactional
    public RefundRequestResponse respond(UUID userId, UUID refundRequestId, TutorRefundResponseRequest source) {
        RefundRequest request = refundRequestRepository.findByIdForUpdate(refundRequestId)
                .filter(value -> isTutor(value, userId))
                .orElseThrow(() -> notFound(refundRequestId));
        if (request.getTutorRespondedAt() != null) {
            throw new ApiException(HttpStatus.CONFLICT, "TUTOR_RESPONSE_ALREADY_SUBMITTED",
                    "A response has already been submitted for this refund request");
        }
        LocalDateTime now = LocalDateTime.now(clock);
        if (!OPEN_STATUSES.contains(request.getStatus()) || now.isAfter(request.getTutorResponseDeadline())) {
            throw new ApiException(HttpStatus.CONFLICT, "TUTOR_RESPONSE_NOT_ALLOWED",
                    "The refund request no longer accepts a tutor response");
        }

        List<RefundRequestLesson> disputed = views.disputedLessons(request);
        Map<UUID, LessonOutcome> positions = new HashMap<>();
        for (TutorRefundResponseRequest.LessonPosition position : source.lessonPositions()) {
            positions.put(position.lessonId(), position.position());
        }
        Set<UUID> disputedIds = disputed.stream().map(item -> item.getLesson().getId()).collect(Collectors.toSet());
        if (positions.size() != source.lessonPositions().size() || !positions.keySet().equals(disputedIds)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "LESSON_POSITION_REQUIRED",
                    "Give exactly one position for every disputed lesson");
        }
        disputed.forEach(item -> item.setTutorPosition(positions.get(item.getLesson().getId())));
        request.setTutorPosition(positions.get(request.getLesson().getId()));

        request.setTutorResponse(source.message().strip());
        request.setTutorRespondedAt(now);
        RefundRequest saved = refundRequestRepository.saveAndFlush(request);
        saveEvidences(saved, saved.getContract().getTutor().getUser(), source.evidences());
        if (source.acceptRefund()) {
            return approveAcceptedByTutor(saved, disputed, now);
        }
        if (saved.getEmployee() != null && saved.getEmployee().getUser() != null) {
            publish(saved.getEmployee().getUser().getId(), saved,
                    NotificationEventType.REFUND_REQUEST_TUTOR_RESPONDED, Map.of());
        }
        publish(saved.getStudent().getUser().getId(), saved,
                NotificationEventType.REFUND_REQUEST_TUTOR_RESPONDED, Map.of());
        return views.toResponse(saved);
    }

    /**
     * A tutor who accepts the student's claim can settle it immediately. This uses the same calculator and
     * ledger rules as accountant approval, so the student receives a wallet credit and a notification atomically.
     */
    private RefundRequestResponse approveAcceptedByTutor(
            RefundRequest request, List<RefundRequestLesson> disputed, LocalDateTime now) {
        Map<UUID, LessonOutcome> decisions = disputed.stream().collect(Collectors.toMap(
                item -> item.getLesson().getId(), RefundRequestLesson::getClaimedOutcome));
        RefundAssessor.Assessment assessment = refundAssessor.assess(
                request.getContract(), List.copyOf(decisions.values()), disputed);
        RefundCalculator.Result result = assessment.result();
        BigDecimal refund = result.refundAmount();
        BigDecimal tutorShare = result.tutorShareAmount();
        if (refund.signum() <= 0 && tutorShare.signum() <= 0) {
            throw new ApiException(HttpStatus.CONFLICT, "NOTHING_TO_REFUND",
                    "No lesson was found not taught; send the request for review instead");
        }
        if (refund.signum() > 0) {
            WalletTransactionResponse credit = walletService.credit(new WalletTransactionCommand(
                    request.getContract().getStudent().getUser().getId(), refund,
                    WalletTransactionPurpose.CONTRACT_REFUND, ReferenceType.REFUND_REQUEST, request.getId(),
                    "Hoàn tiền theo chấp thuận của gia sư", "contract-refund-" + request.getId()));
            request.setWalletTransaction(walletTransactionRepository.getReferenceById(credit.transactionId()));
            allocateToPayments(assessment.tuitionPayments(), refund);
        }
        if (tutorShare.signum() > 0) {
            WalletTransactionResponse share = walletService.credit(new WalletTransactionCommand(
                    request.getContract().getTutor().getUser().getId(), tutorShare,
                    WalletTransactionPurpose.TUTOR_EARNING, ReferenceType.REFUND_REQUEST, request.getId(),
                    "Thu nhập phần buổi học học viên nghỉ", "refund-tutor-share-" + request.getId()));
            request.setTutorWalletTransaction(walletTransactionRepository.getReferenceById(share.transactionId()));
        }
        request.setUnitPrice(result.unitPrice());
        request.setRefundAmount(refund);
        request.setTutorShareAmount(tutorShare);
        request.setStatus(RefundRequestStatus.REFUNDED);
        request.setReviewedAt(now);
        request.setDecision(decisions.get(request.getLesson().getId()));
        RefundRequest saved = refundRequestRepository.saveAndFlush(request);
        settleAcceptedLessons(disputed, decisions, result.unitPrice());
        publish(saved.getStudent().getUser().getId(), saved, NotificationEventType.REFUND_REQUEST_APPROVED,
                Map.of("amount", amountText(refund)));
        return views.toResponse(saved);
    }

    private void allocateToPayments(List<Payment> payments, BigDecimal amount) {
        BigDecimal remaining = amount;
        List<Payment> ordered = new ArrayList<>(payments);
        ordered.sort(Comparator.comparing(
                (Payment payment) -> payment.getPaidAt() == null ? payment.getCreatedAt() : payment.getPaidAt(),
                Comparator.nullsFirst(Comparator.naturalOrder())).reversed());
        for (Payment payment : ordered) {
            if (remaining.signum() <= 0) break;
            BigDecimal refunded = payment.getRefundedAmount() == null ? BigDecimal.ZERO : payment.getRefundedAmount();
            BigDecimal capacity = payment.getAmount().subtract(refunded);
            if (capacity.signum() <= 0) continue;
            BigDecimal portion = capacity.min(remaining);
            payment.setRefundedAmount(refunded.add(portion));
            if (payment.getRefundedAmount().compareTo(payment.getAmount()) >= 0) {
                payment.setStatus(PaymentStatus.REFUNDED);
            }
            remaining = remaining.subtract(portion);
        }
        paymentRepository.saveAllAndFlush(ordered);
    }

    private void settleAcceptedLessons(List<RefundRequestLesson> disputed,
            Map<UUID, LessonOutcome> decisions, BigDecimal unitPrice) {
        Map<UUID, Lesson> lessons = lessonRepository.findAllByIdForUpdate(decisions.keySet()).stream()
                .collect(Collectors.toMap(Lesson::getId, Function.identity()));
        for (RefundRequestLesson item : disputed) {
            Lesson lesson = lessons.get(item.getLesson().getId());
            LessonOutcome decision = decisions.get(item.getLesson().getId());
            if (lesson == null || decision == null) continue;
            item.setDecision(decision);
            lesson.setStatus(decision == LessonOutcome.TAUGHT || decision == LessonOutcome.TUTOR_LATE_OR_SHORT
                    ? LessonStatus.COMPLETED : LessonStatus.CANCELLED);
            if (decision == LessonOutcome.TUTOR_LATE_OR_SHORT) {
                long scheduledMinutes = java.time.Duration.between(lesson.getStartTime(), lesson.getEndTime()).toMinutes();
                BigDecimal missedPart = unitPrice.multiply(BigDecimal.valueOf(item.getMissedMinutes()))
                        .divide(BigDecimal.valueOf(scheduledMinutes), 0, RoundingMode.FLOOR);
                BigDecimal tutorPart = unitPrice.subtract(missedPart);
                if (tutorPart.signum() > 0) lessonPayoutService.release(lesson, tutorPart);
            }
        }
        lessonRepository.saveAll(lessons.values());
    }

    private List<Lesson> lockDisputableLessons(Contract contract, Set<UUID> ids) {
        Map<UUID, Lesson> lessons = lessonRepository.findAllByIdForUpdate(ids).stream()
                .collect(Collectors.toMap(Lesson::getId, Function.identity()));
        for (UUID id : ids) {
            Lesson lesson = lessons.get(id);
            if (lesson == null || lesson.getContract() == null
                    || !contract.getId().equals(lesson.getContract().getId())
                    || lesson.getStatus() != LessonStatus.PENDING_CONFIRMATION) {
                throw new ApiException(HttpStatus.CONFLICT, "LESSON_NOT_DISPUTABLE",
                        "Only lessons of this contract awaiting confirmation can be disputed: " + id);
            }
        }
        return ids.stream().map(lessons::get).toList();
    }

    private void saveEvidences(RefundRequest request, User uploadedBy, List<ComplaintCreateRequest.Evidence> source) {
        if (source == null || source.isEmpty()) {
            return;
        }
        evidenceRepository.saveAll(source.stream()
                .map(value -> Evidence.builder()
                        .refundRequest(request)
                        .fileUrl(value.fileUrl().strip())
                        .fileType(value.fileType().strip())
                        .uploadedBy(uploadedBy)
                        .build())
                .toList());
        evidenceRepository.flush();
    }

    private RefundRequest findDetailed(UUID refundRequestId, Predicate<RefundRequest> canSee) {
        return refundRequestRepository.findDetailedById(refundRequestId)
                .filter(canSee)
                .orElseThrow(() -> notFound(refundRequestId));
    }

    private boolean isStudent(RefundRequest request, UUID userId) {
        return userId.equals(request.getStudent().getUser().getId());
    }

    private boolean isTutor(RefundRequest request, UUID userId) {
        return userId.equals(request.getContract().getTutor().getUser().getId());
    }

    private void publish(UUID recipientUserId, RefundRequest request, NotificationEventType eventType,
            Map<String, String> data) {
        eventPublisher.publishEvent(NotificationDomainEvent.of(
                recipientUserId, eventType, NotificationReferenceType.REFUND_REQUEST, request.getId(), data));
    }

    // Business timestamps follow the injected clock's zone; notifications show Vietnam time.
    private String displayTime(LocalDateTime value) {
        return value.atZone(clock.getZone()).withZoneSameInstant(DISPLAY_ZONE).format(DEADLINE_FORMAT);
    }

    static ApiException notFound(UUID refundRequestId) {
        return new ApiException(HttpStatus.NOT_FOUND, "REFUND_REQUEST_NOT_FOUND",
                "Refund request not found: " + refundRequestId);
    }

    private static ApiException alreadyOpen() {
        return new ApiException(HttpStatus.CONFLICT, "REFUND_REQUEST_ALREADY_OPEN",
                "This contract already has a refund request waiting for a decision");
    }

    static String amountText(BigDecimal amount) {
        return amount.stripTrailingZeros().toPlainString();
    }
}
