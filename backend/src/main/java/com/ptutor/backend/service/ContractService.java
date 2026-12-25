package com.ptutor.backend.service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.DayOfWeek;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ptutor.backend.dto.request.ContractTermsRequest;
import com.ptutor.backend.dto.request.ContractScheduleRequest;
import com.ptutor.backend.dto.request.ContractUpdateRequest;
import com.ptutor.backend.dto.request.TutorContractCreateRequest;
import com.ptutor.backend.dto.response.ContractResponse;
import com.ptutor.backend.dto.response.CancelContractRequestResponse;
import com.ptutor.backend.dto.response.PageResponse;
import com.ptutor.backend.dto.response.ScheduleConflictCheckResponse;
import com.ptutor.backend.entity.Contract;
import com.ptutor.backend.entity.CancelContractRequest;
import com.ptutor.backend.entity.ContractSchedule;
import com.ptutor.backend.entity.Grade;
import com.ptutor.backend.entity.Student;
import com.ptutor.backend.entity.StudentTutorRequest;
import com.ptutor.backend.entity.StudyingRequest;
import com.ptutor.backend.entity.TeachingRequest;
import com.ptutor.backend.entity.Tutor;
import com.ptutor.backend.entity.TutorStudentRequest;
import com.ptutor.backend.entity.User;
import com.ptutor.backend.entity.enums.ApplicationStatus;
import com.ptutor.backend.entity.enums.CancelContractRequestStatus;
import com.ptutor.backend.entity.enums.CatalogStatus;
import com.ptutor.backend.entity.enums.ContractStatus;
import com.ptutor.backend.entity.enums.RequestStatus;
import com.ptutor.backend.entity.enums.TeachingMode;
import com.ptutor.backend.entity.enums.PaymentPeriod;
import com.ptutor.backend.entity.enums.NotificationEventType;
import com.ptutor.backend.entity.enums.NotificationReferenceType;
import com.ptutor.backend.event.NotificationDomainEvent;
import com.ptutor.backend.exception.ApiException;
import com.ptutor.backend.mapper.ContractMapper;
import com.ptutor.backend.repository.ContractRepository;
import com.ptutor.backend.repository.CancelContractRequestRepository;
import com.ptutor.backend.repository.GradeRepository;
import com.ptutor.backend.repository.GradeTeachingRequestRepository;
import com.ptutor.backend.repository.StudentRepository;
import com.ptutor.backend.repository.StudentTutorRequestRepository;
import com.ptutor.backend.repository.TutorRepository;
import com.ptutor.backend.repository.TutorStudentRequestRepository;

@Service
public class ContractService {

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ContractLessonProvisioningService lessonProvisioningService;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private LessonService lessonService;

    @org.springframework.beans.factory.annotation.Autowired
    private ParticipantScheduleLockService participantScheduleLockService;

    private final ContractRepository contractRepository;
    private final CancelContractRequestRepository cancelContractRequestRepository;
    private final StudentRepository studentRepository;
    private final TutorRepository tutorRepository;
    private final TutorStudentRequestRepository tutorStudentRequestRepository;
    private final StudentTutorRequestRepository studentTutorRequestRepository;
    private final GradeRepository gradeRepository;
    private final GradeTeachingRequestRepository gradeTeachingRequestRepository;
    private final ContractMapper contractMapper;
    private final ContractTimeProvider contractTimeProvider;
    private final ContractPaymentInstallmentService installmentService;
    private final ApplicationEventPublisher eventPublisher;

    @Autowired
    public ContractService(
            ContractRepository contractRepository,
            CancelContractRequestRepository cancelContractRequestRepository,
            StudentRepository studentRepository,
            TutorRepository tutorRepository,
            TutorStudentRequestRepository tutorStudentRequestRepository,
            StudentTutorRequestRepository studentTutorRequestRepository,
            GradeRepository gradeRepository,
            GradeTeachingRequestRepository gradeTeachingRequestRepository,
            ContractMapper contractMapper,
            ContractTimeProvider contractTimeProvider,
            ContractPaymentInstallmentService installmentService,
            ApplicationEventPublisher eventPublisher) {
        this.contractRepository = contractRepository;
        this.cancelContractRequestRepository = cancelContractRequestRepository;
        this.studentRepository = studentRepository;
        this.tutorRepository = tutorRepository;
        this.tutorStudentRequestRepository = tutorStudentRequestRepository;
        this.studentTutorRequestRepository = studentTutorRequestRepository;
        this.gradeRepository = gradeRepository;
        this.gradeTeachingRequestRepository = gradeTeachingRequestRepository;
        this.contractMapper = contractMapper;
        this.contractTimeProvider = contractTimeProvider;
        this.installmentService = installmentService;
        this.eventPublisher = eventPublisher;
    }

    public ContractService(
            ContractRepository contractRepository,
            CancelContractRequestRepository cancelContractRequestRepository,
            StudentRepository studentRepository,
            TutorRepository tutorRepository,
            TutorStudentRequestRepository tutorStudentRequestRepository,
            StudentTutorRequestRepository studentTutorRequestRepository,
            GradeRepository gradeRepository,
            GradeTeachingRequestRepository gradeTeachingRequestRepository,
            ContractMapper contractMapper,
            ContractTimeProvider contractTimeProvider,
            ContractPaymentInstallmentService installmentService) {
        this(contractRepository, cancelContractRequestRepository, studentRepository, tutorRepository, tutorStudentRequestRepository,
                studentTutorRequestRepository, gradeRepository, gradeTeachingRequestRepository, contractMapper,
                contractTimeProvider, installmentService, event -> { });
    }

    public ContractService(
            ContractRepository contractRepository,
            StudentRepository studentRepository,
            TutorRepository tutorRepository,
            TutorStudentRequestRepository tutorStudentRequestRepository,
            StudentTutorRequestRepository studentTutorRequestRepository,
            GradeRepository gradeRepository,
            GradeTeachingRequestRepository gradeTeachingRequestRepository,
            ContractMapper contractMapper,
            ContractTimeProvider contractTimeProvider,
            ContractPaymentInstallmentService installmentService) {
        this(contractRepository, null, studentRepository, tutorRepository, tutorStudentRequestRepository,
                studentTutorRequestRepository, gradeRepository, gradeTeachingRequestRepository, contractMapper,
                contractTimeProvider, installmentService);
    }

    @Transactional
    public ContractResponse createFromTutorStudentRequest(
            UUID userId,
            UUID studyingRequestId,
            UUID tutorRequestId,
            ContractTermsRequest source) {
        ContractTerms terms = normalizeTerms(source);
        validateStudentContractTerms(terms);
        Student student = findStudentByUserId(userId);
        TutorStudentRequest tutorRequest = tutorStudentRequestRepository
                .findByIdAndStudyingRequest_Id(tutorRequestId, studyingRequestId)
                .orElseThrow(() -> tutorStudentRequestNotFound(tutorRequestId));
        StudyingRequest studyingRequest = tutorRequest.getStudyingRequest();

        if (!studyingRequest.getStudent().getId().equals(student.getId())) {
            throw studyingRequestNotFound(studyingRequestId);
        }
        ensureContractableRequest(studyingRequest.getStatus(), "studying request");
        ensureAccepted(tutorRequest.getStatus(), "Tutor student request");
        if (contractRepository.existsByTutorStudentRequest_IdAndStatusNot(
                tutorRequestId, ContractStatus.CANCELLED)) {
            throw duplicateContract();
        }

        Grade grade = requirePresent(tutorRequest.getGrade(), "CONTRACT_GRADE_REQUIRED", "Tutor request grade is required");
        TeachingMode teachingMode = requirePresent(
                tutorRequest.getTeachingMode(), "CONTRACT_TEACHING_MODE_REQUIRED", "Tutor request teaching mode is required");

        Contract contract = Contract.builder()
                .student(student)
                .tutor(requirePresent(tutorRequest.getTutor(), "CONTRACT_TUTOR_REQUIRED", "Tutor is required"))
                .subject(requirePresent(studyingRequest.getSubject(), "CONTRACT_SUBJECT_REQUIRED", "Subject is required"))
                .grade(grade)
                .teachingMode(teachingMode)
                .price(terms.price())
                .paymentPeriod(terms.paymentPeriod())
                .totalLession(terms.totalLessons())
                .preferredSchedule(terms.preferredSchedule())
                .startDate(terms.startDate())
                .endDate(terms.endDate())
                .status(ContractStatus.PENDING)
                .createdBy(student.getUser())
                .tutorStudentRequest(tutorRequest)
                .build();
        replaceSchedules(contract, terms.schedules());
        return saveNewContract(contract, terms.deferScheduleCreation());
    }

    @Transactional(readOnly = true)
    public ScheduleConflictCheckResponse checkStudentContractSchedule(
            UUID userId, UUID studyingRequestId, UUID tutorRequestId, ContractTermsRequest source) {
        ContractTerms terms = normalizeTerms(source);
        validateStudentContractTerms(terms);
        Student student = findStudentByUserId(userId);
        TutorStudentRequest tutorRequest = tutorStudentRequestRepository
                .findByIdAndStudyingRequest_Id(tutorRequestId, studyingRequestId)
                .orElseThrow(() -> tutorStudentRequestNotFound(tutorRequestId));
        StudyingRequest studyingRequest = tutorRequest.getStudyingRequest();
        if (!studyingRequest.getStudent().getId().equals(student.getId())) {
            throw studyingRequestNotFound(studyingRequestId);
        }
        ensureAccepted(tutorRequest.getStatus(), "Tutor student request");
        Tutor tutor = requirePresent(tutorRequest.getTutor(), "CONTRACT_TUTOR_REQUIRED", "Tutor is required");
        Contract draft = scheduleDraft(student, tutor, terms);
        return checkScheduleDraft(draft, false, false);
    }

    @Transactional(readOnly = true)
    public ScheduleConflictCheckResponse checkTutorContractSchedule(
            UUID userId, UUID teachingRequestId, UUID studentRequestId, TutorContractCreateRequest source) {
        ContractTerms terms = normalizeTerms(new ContractTermsRequest(
                source == null ? null : source.price(), source == null ? null : source.paymentPeriod(),
                source == null ? null : source.totalLessons(), source == null ? null : source.preferredSchedule(),
                source == null ? null : source.startDate(), source == null ? null : source.endDate(),
                source == null ? null : source.schedules(), source == null ? null : source.deferScheduleCreation()));
        validateStudentScheduleIntegrity(terms.schedules());
        Tutor tutor = findTutorByUserId(userId);
        StudentTutorRequest studentRequest = studentTutorRequestRepository
                .findByIdAndTeachingRequest_Id(studentRequestId, teachingRequestId)
                .orElseThrow(() -> studentTutorRequestNotFound(studentRequestId));
        TeachingRequest teachingRequest = studentRequest.getTeachingRequest();
        if (!teachingRequest.getTutor().getId().equals(tutor.getId())) {
            throw teachingRequestNotFound(teachingRequestId);
        }
        ensureAccepted(studentRequest.getStatus(), "Student tutor request");
        Student student = requirePresent(studentRequest.getStudent(), "CONTRACT_STUDENT_REQUIRED", "Student is required");
        return checkScheduleDraft(scheduleDraft(student, tutor, terms), true, false);
    }

    private Contract scheduleDraft(Student student, Tutor tutor, ContractTerms terms) {
        Contract draft = Contract.builder().student(student).tutor(tutor).totalLession(terms.totalLessons())
                .startDate(terms.startDate()).endDate(terms.endDate()).build();
        terms.schedules().forEach(value -> draft.getSchedules().add(ContractSchedule.builder().contract(draft)
                .dayOfWeek(value.dayOfWeek()).startTime(value.startTime()).endTime(value.endTime()).build()));
        return draft;
    }

    private ScheduleConflictCheckResponse checkScheduleDraft(
            Contract draft, boolean creatorIsTutor, boolean includePendingContracts) {
        if (lessonProvisioningService == null) return new ScheduleConflictCheckResponse(false, List.of());
        List<String> messages = lessonProvisioningService.findScheduleConflictMessages(
                draft, creatorIsTutor, includePendingContracts);
        return new ScheduleConflictCheckResponse(!messages.isEmpty(), messages);
    }

    @Transactional
    public ContractResponse createFromStudentTutorRequest(
            UUID userId,
            UUID teachingRequestId,
            UUID studentRequestId,
            TutorContractCreateRequest source) {
        ContractTerms terms = normalizeTerms(new ContractTermsRequest(
                source == null ? null : source.price(),
                source == null ? null : source.paymentPeriod(),
                source == null ? null : source.totalLessons(),
                source == null ? null : source.preferredSchedule(),
                source == null ? null : source.startDate(),
                source == null ? null : source.endDate(),
                source == null ? null : source.schedules(),
                source == null ? null : source.deferScheduleCreation()));
        validateStudentScheduleIntegrity(terms.schedules());
        Tutor tutor = findTutorByUserId(userId);
        StudentTutorRequest studentRequest = studentTutorRequestRepository
                .findByIdAndTeachingRequest_Id(studentRequestId, teachingRequestId)
                .orElseThrow(() -> studentTutorRequestNotFound(studentRequestId));
        TeachingRequest teachingRequest = studentRequest.getTeachingRequest();

        if (!teachingRequest.getTutor().getId().equals(tutor.getId())) {
            throw teachingRequestNotFound(teachingRequestId);
        }
        ensureContractableRequest(teachingRequest.getStatus(), "teaching request");
        ensureAccepted(studentRequest.getStatus(), "Student tutor request");
        if (teachingRequest.getSubject() == null) {
            throw new ApiException(HttpStatus.CONFLICT, "CONTRACT_SUBJECT_REQUIRED",
                    "Teaching request subject must be normalized before creating a contract");
        }
        if (contractRepository.existsActiveByStudentTutorRequestId(
                studentRequestId,
                java.util.List.of(ContractStatus.PENDING, ContractStatus.ACTIVE, ContractStatus.COMPLETED))) {
            throw duplicateContract();
        }

        Grade grade = resolveTutorContractGrade(teachingRequest, studentRequest, source == null ? null : source.gradeId());
        TeachingMode teachingMode = toTeachingMode(studentRequest);

        Contract contract = Contract.builder()
                .student(requirePresent(studentRequest.getStudent(), "CONTRACT_STUDENT_REQUIRED", "Student is required"))
                .tutor(tutor)
                .subject(teachingRequest.getSubject())
                .grade(grade)
                .teachingMode(teachingMode)
                .price(terms.price())
                .paymentPeriod(terms.paymentPeriod())
                .totalLession(terms.totalLessons())
                .preferredSchedule(terms.preferredSchedule())
                .startDate(terms.startDate())
                .endDate(terms.endDate())
                .status(ContractStatus.PENDING)
                .createdBy(tutor.getUser())
                .studentTutorRequest(studentRequest)
                .build();
        replaceSchedules(contract, terms.schedules());
        return saveNewContract(contract, terms.deferScheduleCreation());
    }

    @Transactional(readOnly = true)
    public PageResponse<ContractResponse> findMine(UUID userId, ContractStatus status, Pageable pageable) {
        Page<Contract> contracts = contractRepository.findAllForParticipant(userId, status, pageable);
        List<ContractResponse> responses = contracts.getContent().stream()
                .map(contractMapper::toResponse)
                .toList();
        return PageResponse.from(contracts, responses);
    }

    @Transactional(readOnly = true)
    public PageResponse<ContractResponse> findSharedWith(
            UUID userId, UUID counterpartyId, ContractStatus status, Pageable pageable) {
        Page<Contract> contracts = contractRepository.findAllSharedWithParticipant(userId, counterpartyId, status, pageable);
        List<ContractResponse> responses = contracts.getContent().stream()
                .map(contractMapper::toResponse)
                .toList();
        return PageResponse.from(contracts, responses);
    }

    @Transactional
    public ContractResponse findMineById(UUID userId, UUID contractId) {
        Contract activated = findContractForParticipant(contractId, userId);
        installmentService.ensureForActiveContract(activated);
        if (lessonProvisioningService != null) lessonProvisioningService.provision(activated);
        return contractMapper.toResponse(activated);
    }

    @Transactional
    public ContractResponse update(UUID userId, UUID contractId, ContractUpdateRequest source) {
        if (source == null || source.isEmpty()) {
            throw badRequest("EMPTY_UPDATE_REQUEST", "At least one field must be provided for update");
        }

        lockScheduleParticipants(contractId, userId);
        Contract contract = contractRepository.findDetailedByIdAndParticipantUserIdForUpdate(contractId, userId)
                .or(() -> contractRepository.findDetailedByIdAndParticipantUserId(contractId, userId))
                .orElseThrow(() -> contractNotFound(contractId));
        ensureCreatorPendingAndCurrent(contract, userId);

        if (contract.getRenewedFromContract() != null) {
            updateRenewalTerms(contract, source);
            if (isCreatedByStudent(contract)) validateStudentCreatedContract(contract);
        } else if (contract.getTutorStudentRequest() != null) {
            updateStudentCreatedContract(contract, source);
            validateStudentCreatedContract(contract);
        } else if (contract.getStudentTutorRequest() != null) {
            updateTutorCreatedContract(contract, source);
        } else {
            throw new ApiException(HttpStatus.CONFLICT, "INVALID_CONTRACT_ORIGIN", "Contract origin is invalid");
        }

        validateStudentScheduleIntegrity(contract.getSchedules().stream()
                .map(schedule -> new ScheduleValue(
                        schedule.getDayOfWeek(), schedule.getStartTime(), schedule.getEndTime()))
                .toList());

        Contract saved = contractRepository.saveAndFlush(contract);
        if (lessonProvisioningService != null
                && (source.schedules() != null || source.startDate() != null || source.endDate() != null)) {
            lessonProvisioningService.syncPendingLessons(saved);
        }
        return contractMapper.toResponse(saved);
    }

    @Transactional
    public ContractResponse sign(UUID userId, UUID contractId) {
        lockScheduleParticipants(contractId, userId);
        Contract contract = contractRepository.findDetailedByIdAndParticipantUserIdForUpdate(contractId, userId)
                .or(() -> contractRepository.findDetailedByIdAndParticipantUserId(contractId, userId))
                .orElseThrow(() -> contractNotFound(contractId));
        ensurePending(contract);
        ensureCounterparty(contract, userId);
        ensureNotExpired(contract);

        if (lessonProvisioningService != null) {
            if (isCreatedByStudent(contract)) {
                lessonProvisioningService.validateNoElapsedProvisionalLesson(contract, contractTimeProvider.now());
            }
            boolean creatorIsTutor = contract.getTutor() != null
                    && contract.getTutor().getUser() != null
                    && contract.getTutor().getUser().getId().equals(userId);
            List<String> conflicts = lessonProvisioningService.findScheduleConflictMessages(
                    contract, creatorIsTutor, false);
            if (!conflicts.isEmpty()) {
                throw new ApiException(HttpStatus.CONFLICT, "LESSON_SCHEDULE_CONFLICT", String.join("\n", conflicts));
            }
        }

        User signer = participantUser(contract, userId);
        int updated = contractRepository.activatePendingByCounterparty(
                contractId,
                userId,
                signer,
                ContractStatus.PENDING,
                ContractStatus.ACTIVE,
                contractTimeProvider.today(),
                contractTimeProvider.now());
        if (updated != 1) {
            throw invalidTransition("Contract can no longer be signed");
        }
        Contract signed = findContractForParticipant(contractId, userId);
        installmentService.ensureForActiveContract(signed);
        if (lessonProvisioningService != null) lessonProvisioningService.provision(signed);
        markSourcesConnected(signed);
        eventPublisher.publishEvent(NotificationDomainEvent.of(
                signed.getCreatedBy().getId(),
                NotificationEventType.CONTRACT_SIGNED,
                NotificationReferenceType.CONTRACT,
                signed.getId(), java.util.Map.of()));
        UUID tutorUserId = signed.getTutor().getUser().getId();
        if (!tutorUserId.equals(userId) && !tutorUserId.equals(signed.getCreatedBy().getId())) {
            eventPublisher.publishEvent(NotificationDomainEvent.of(
                    tutorUserId,
                    NotificationEventType.CONTRACT_SIGNED,
                    NotificationReferenceType.CONTRACT,
                    signed.getId(), java.util.Map.of()));
        }
        return contractMapper.toResponse(signed);
    }

    private void lockScheduleParticipants(UUID contractId, UUID userId) {
        if (participantScheduleLockService == null) return;
        ContractRepository.ScheduleParticipantIds participants = contractRepository
                .findScheduleParticipantIds(contractId, userId)
                .orElseThrow(() -> contractNotFound(contractId));
        participantScheduleLockService.lockParticipants(
                participants.getStudentUserId(), participants.getTutorUserId());
    }

    @Transactional(readOnly = true)
    public ScheduleConflictCheckResponse checkExistingContractSchedule(
            UUID userId, UUID contractId, ContractTermsRequest source) {
        Contract current = findContractForParticipant(contractId, userId);
        ContractTerms terms = normalizeTerms(source);
        validateStudentScheduleIntegrity(terms.schedules());
        boolean studentCreated = isCreatedByStudent(current);
        if (studentCreated) validateStudentContractTerms(terms);
        Contract draft = scheduleDraft(current.getStudent(), current.getTutor(), terms);
        boolean creatorIsTutor = current.getTutor() != null
                && current.getTutor().getUser() != null
                && current.getTutor().getUser().getId().equals(userId);
        return checkScheduleDraft(draft, creatorIsTutor, false);
    }

    @Transactional
    public ContractResponse reject(UUID userId, UUID contractId) {
        Contract contract = findContractForParticipant(contractId, userId);
        ensurePending(contract);
        ensureCounterparty(contract, userId);

        int updated = contractRepository.rejectPendingByCounterparty(
                contractId,
                userId,
                ContractStatus.PENDING,
                ContractStatus.CANCELLED,
                contractTimeProvider.now());
        if (updated != 1) {
            throw invalidTransition("Contract can no longer be rejected");
        }
        Contract rejected = findContractForParticipant(contractId, userId);
        discardStudentContractProvisionalLessons(rejected);
        eventPublisher.publishEvent(NotificationDomainEvent.of(
                rejected.getCreatedBy().getId(),
                NotificationEventType.CONTRACT_REJECTED,
                NotificationReferenceType.CONTRACT,
                rejected.getId(), java.util.Map.of()));
        return contractMapper.toResponse(rejected);
    }

    @Transactional
    public ContractResponse cancel(UUID userId, UUID contractId) {
        Contract contract = findContractForParticipant(contractId, userId);
        if (contract.getStatus() == ContractStatus.ACTIVE) {
            if (lessonService != null) lessonService.cancelUnstartedLessons(contract);
            contract.setStatus(ContractStatus.CANCELLED);
            Contract cancelled = contractRepository.saveAndFlush(contract);
            eventPublisher.publishEvent(NotificationDomainEvent.of(
                    otherParticipantUser(cancelled, userId).getId(),
                    NotificationEventType.CONTRACT_CANCELLED,
                    NotificationReferenceType.CONTRACT,
                    cancelled.getId(), java.util.Map.of()));
            return contractMapper.toResponse(cancelled);
        }
        ensurePending(contract);
        if (!contract.getCreatedBy().getId().equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "CONTRACT_CREATOR_REQUIRED",
                    "Only the contract creator can cancel a pending contract");
        }

        int updated = contractRepository.cancelPendingByCreator(
                contractId,
                userId,
                ContractStatus.PENDING,
                ContractStatus.CANCELLED,
                contractTimeProvider.now());
        if (updated != 1) {
            throw invalidTransition("Contract can no longer be cancelled");
        }
        Contract cancelled = findContractForParticipant(contractId, userId);
        discardStudentContractProvisionalLessons(cancelled);
        eventPublisher.publishEvent(NotificationDomainEvent.of(
                otherParticipantUser(cancelled, userId).getId(),
                NotificationEventType.CONTRACT_CANCELLED,
                NotificationReferenceType.CONTRACT,
                cancelled.getId(), java.util.Map.of()));
        return contractMapper.toResponse(cancelled);
    }

    @Transactional
    public ContractResponse refreshSigningDeadline(UUID userId, UUID contractId) {
        Contract contract = findContractForParticipant(contractId, userId);
        if (!contract.getCreatedBy().getId().equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "CONTRACT_CREATOR_REQUIRED",
                    "Only the contract creator can refresh the signing deadline");
        }
        ensurePendingOrCancelled(contract);
        if (!contract.getEndDate().isAfter(contractTimeProvider.today())) {
            throw new ApiException(HttpStatus.CONFLICT, "CONTRACT_EXPIRED", "Contract end date has passed");
        }
        if (contract.getCreatedAt() != null
                && contract.getCreatedAt().plusDays(7).isAfter(contractTimeProvider.now())) {
            throw new ApiException(HttpStatus.CONFLICT, "CONTRACT_SIGNING_DEADLINE_ACTIVE",
                    "Contract signing deadline has not passed");
        }
        int updated = contractRepository.refreshSigningDeadline(
                contractId, userId, contractTimeProvider.today(),
                ContractStatus.PENDING, ContractStatus.CANCELLED, contractTimeProvider.now());
        if (updated != 1) throw invalidTransition("Contract can no longer be refreshed");
        Contract refreshed = findContractForParticipant(contractId, userId);
        if (isCreatedByStudent(refreshed) && lessonProvisioningService != null) {
            lessonProvisioningService.provision(refreshed);
        }
        return contractMapper.toResponse(refreshed);
    }

    @Transactional
    public CancelContractRequestResponse requestStopByTutor(UUID userId, UUID contractId) {
        Contract contract = findContractForParticipant(contractId, userId);
        if (!contract.getTutor().getUser().getId().equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "CONTRACT_TUTOR_REQUIRED",
                    "Only the tutor can request to stop this contract");
        }
        if (contract.getStatus() != ContractStatus.ACTIVE) {
            throw invalidTransition("Only ACTIVE contracts can be stopped");
        }
        if (cancelContractRequestRepository != null && cancelContractRequestRepository.existsByContract_IdAndStatus(
                contractId, CancelContractRequestStatus.PENDING)) {
            throw new ApiException(HttpStatus.CONFLICT, "DUPLICATE_CONTRACT_STOP_REQUEST",
                    "A stop request is already pending for this contract");
        }

        CancelContractRequest request = cancelContractRequestRepository.saveAndFlush(
                CancelContractRequest.builder()
                        .contract(contract)
                        .user(contract.getTutor().getUser())
                        .status(CancelContractRequestStatus.PENDING)
                        .build());
        eventPublisher.publishEvent(NotificationDomainEvent.of(
                contract.getStudent().getUser().getId(),
                NotificationEventType.CONTRACT_STOP_REQUESTED,
                NotificationReferenceType.CONTRACT,
                contract.getId(),
                java.util.Map.of("subject", contract.getSubject().getName())));
        return new CancelContractRequestResponse(
                request.getId(), contractId, userId, request.getStatus(), request.getReason(),
                request.getCreatedAt(), request.getUpdatedAt());
    }

    @Transactional
    public ContractResponse renew(UUID userId, UUID contractId, ContractTermsRequest source) {
        ContractTerms terms = normalizeTerms(source);
        validateStudentScheduleIntegrity(terms.schedules());
        Contract current = findContractForParticipant(contractId, userId);
        if (current.getStudent().getUser().getId().equals(userId)) {
            validateStudentContractTerms(terms);
        }
        if (current.getStatus() != ContractStatus.ACTIVE) {
            throw invalidTransition("Only ACTIVE contracts can be renewed");
        }
        ensureNotExpired(current);
        if (contractRepository.existsByRenewedFromContract_IdAndStatusNot(contractId, ContractStatus.CANCELLED)) {
            throw new ApiException(HttpStatus.CONFLICT, "DUPLICATE_CONTRACT_RENEWAL",
                    "A pending or effective renewal already exists for this contract");
        }
        if (terms.startDate().isBefore(current.getEndDate())) {
            throw badRequest("INVALID_CONTRACT_DATE_RANGE",
                    "Renewal start date must not be before the previous contract end date");
        }

        Contract renewal = Contract.builder()
                .student(current.getStudent())
                .tutor(current.getTutor())
                .subject(current.getSubject())
                .grade(current.getGrade())
                .teachingMode(current.getTeachingMode())
                .price(terms.price())
                .paymentPeriod(terms.paymentPeriod())
                .totalLession(terms.totalLessons())
                .preferredSchedule(terms.preferredSchedule())
                .startDate(terms.startDate())
                .endDate(terms.endDate())
                .status(ContractStatus.PENDING)
                .createdBy(participantUser(current, userId))
                .renewedFromContract(current)
                .build();
        replaceSchedules(renewal, terms.schedules());
        return saveNewContract(renewal, terms.deferScheduleCreation());
    }

    private ContractResponse saveNewContract(Contract contract, boolean deferScheduleCreation) {
        try {
            if (lessonProvisioningService != null && !deferScheduleCreation) {
                boolean tutorCreated = contract.getCreatedBy() != null && contract.getTutor() != null
                        && contract.getCreatedBy().getId().equals(contract.getTutor().getUser().getId());
                lessonProvisioningService.validateScheduleConflicts(contract, tutorCreated);
            }
            Contract saved = contractRepository.saveAndFlush(contract);
            if (lessonProvisioningService != null && !deferScheduleCreation) lessonProvisioningService.provision(saved);
            markSourcesConnected(saved);
            eventPublisher.publishEvent(NotificationDomainEvent.of(
                    otherParticipantUser(saved, saved.getCreatedBy().getId()).getId(),
                    saved.getRenewedFromContract() == null
                            ? NotificationEventType.CONTRACT_SIGNATURE_REQUIRED
                            : NotificationEventType.CONTRACT_RENEWAL_PROPOSED,
                    NotificationReferenceType.CONTRACT,
                    saved.getId(), java.util.Map.of()));
            return contractMapper.toResponse(saved);
        } catch (DataIntegrityViolationException exception) {
            String detail = exception.getMostSpecificCause() == null
                    ? ""
                    : exception.getMostSpecificCause().getMessage();
            if (detail != null && detail.contains("uq_contracts_open_")) {
                throw duplicateContract();
            }
            throw new ApiException(HttpStatus.CONFLICT, "CONTRACT_SAVE_FAILED",
                    "Không thể lưu hợp đồng. Vui lòng kiểm tra lại thông tin hợp đồng.");
        }
    }

    private void markSourcesConnected(Contract contract) {
        if (contract.getStatus() != ContractStatus.ACTIVE) {
            return;
        }
        if (contract.getTutorStudentRequest() != null) {
            TutorStudentRequest application = contract.getTutorStudentRequest();
            application.setStatus(ApplicationStatus.CONNECTED);
            tutorStudentRequestRepository.saveAndFlush(application);
            StudyingRequest request = application.getStudyingRequest();
            if (request != null && request.getStatus() != RequestStatus.MATCHED) {
                request.setStatus(RequestStatus.MATCHED);
                // The request is matched only after the contract has become active.
                // The entity is attached through the application and is flushed
                // in the same transaction.
            }
        }
        if (contract.getStudentTutorRequest() != null) {
            StudentTutorRequest application = contract.getStudentTutorRequest();
            application.setStatus(ApplicationStatus.CONNECTED);
            studentTutorRequestRepository.saveAndFlush(application);
            TeachingRequest request = application.getTeachingRequest();
            if (request != null) {
                long connected = studentTutorRequestRepository.countByTeachingRequest_IdAndStatus(
                        request.getId(), ApplicationStatus.CONNECTED);
                if (connected >= request.getQuantity()) {
                    request.setStatus(RequestStatus.MATCHED);
                }
            }
        }
    }

    private void updateStudentCreatedContract(Contract contract, ContractUpdateRequest source) {
        if (source.gradeId() != null) {
            throw nonEditableField();
        }
        PaymentPeriod previousPaymentPeriod = contract.getPaymentPeriod();
        applyEditableTerms(contract, source);
        if (source.paymentPeriod() != null && source.paymentPeriod() != previousPaymentPeriod) {
            validateStudentPaymentPeriod(source.paymentPeriod());
        }
    }

    private void validateStudentContractTerms(ContractTerms terms) {
        validatePositiveStudentContractPrice(terms.price());
        validateStudentPaymentPeriod(terms.paymentPeriod());
        validateStudentScheduleIntegrity(terms.schedules());
    }

    private void validateStudentCreatedContract(Contract contract) {
        validatePositiveStudentContractPrice(contract.getPrice());
        validateStudentScheduleIntegrity(contract.getSchedules().stream()
                .map(schedule -> new ScheduleValue(
                        schedule.getDayOfWeek(), schedule.getStartTime(), schedule.getEndTime()))
                .toList());
        if (lessonProvisioningService != null) {
            lessonProvisioningService.validateScheduleConflicts(contract, false);
        }
    }

    private void validatePositiveStudentContractPrice(BigDecimal price) {
        if (price == null || price.compareTo(BigDecimal.ZERO) <= 0) {
            throw badRequest("INVALID_CONTRACT_PRICE", "Giá mỗi buổi học phải lớn hơn 0");
        }
    }

    private void validateStudentPaymentPeriod(PaymentPeriod paymentPeriod) {
        if (paymentPeriod != PaymentPeriod.MONTHLY && paymentPeriod != PaymentPeriod.PACKAGE) {
            throw badRequest("UNSUPPORTED_PAYMENT_PERIOD",
                    "Hợp đồng do học viên tạo chỉ hỗ trợ thanh toán hàng tháng hoặc theo gói");
        }
    }

    private void validateStudentScheduleIntegrity(List<ScheduleValue> schedules) {
        if (schedules == null || schedules.isEmpty()) return;
        for (int leftIndex = 0; leftIndex < schedules.size(); leftIndex++) {
            ScheduleValue left = schedules.get(leftIndex);
            for (int rightIndex = leftIndex + 1; rightIndex < schedules.size(); rightIndex++) {
                ScheduleValue right = schedules.get(rightIndex);
                if (!left.dayOfWeek().equals(right.dayOfWeek())) continue;
                if (left.startTime().isBefore(right.endTime()) && left.endTime().isAfter(right.startTime())) {
                    throw badRequest("OVERLAPPING_CONTRACT_SCHEDULE",
                            "Các khung giờ trong cùng một ngày không được trùng hoặc chồng lên nhau");
                }
            }
        }
    }

    private void discardStudentContractProvisionalLessons(Contract contract) {
        if (isCreatedByStudent(contract) && lessonProvisioningService != null) {
            lessonProvisioningService.discardProvisionalLessons(contract);
        }
    }

    private boolean isCreatedByStudent(Contract contract) {
        return contract != null && contract.getCreatedBy() != null && contract.getStudent() != null
                && contract.getStudent().getUser() != null
                && contract.getCreatedBy().getId().equals(contract.getStudent().getUser().getId());
    }

    private void updateTutorCreatedContract(Contract contract, ContractUpdateRequest source) {
        applyEditableTerms(contract, source);
        if (source.gradeId() != null) {
            StudentTutorRequest origin = contract.getStudentTutorRequest();
            contract.setGrade(resolveTutorContractGrade(origin.getTeachingRequest(), origin, source.gradeId()));
        }
    }

    private void updateRenewalTerms(Contract contract, ContractUpdateRequest source) {
        if (source.gradeId() != null) {
            throw nonEditableField();
        }
        applyEditableTerms(contract, source);
        LocalDate startDate = source.startDate() == null ? contract.getStartDate() : source.startDate();
        if (startDate.isBefore(contract.getRenewedFromContract().getEndDate())) {
            throw badRequest("INVALID_CONTRACT_DATE_RANGE",
                    "Renewal start date must not be before the previous contract end date");
        }
    }

    private void applyEditableTerms(Contract contract, ContractUpdateRequest source) {
        if (source.price() != null) {
            validatePrice(source.price());
            contract.setPrice(source.price());
        }
        if (source.paymentPeriod() != null) {
            contract.setPaymentPeriod(source.paymentPeriod());
        }
        LocalDate startDate = source.startDate() == null ? contract.getStartDate() : source.startDate();
        LocalDate endDate = source.endDate() == null ? contract.getEndDate() : source.endDate();
        validateDateRange(startDate, endDate);
        contract.setStartDate(startDate);
        contract.setEndDate(endDate);
        if (source.schedules() != null) {
            applyStructuredSchedules(contract, source.schedules(), startDate, endDate);
        } else if (source.preferredSchedule() != null) {
            contract.setPreferredSchedule(requireText(source.preferredSchedule(), "Preferred schedule is required"));
            if (source.totalLessons() != null) {
                validateTotalLessons(source.totalLessons());
                contract.setTotalLession(source.totalLessons());
            }
        } else if (source.totalLessons() != null) {
            validateTotalLessons(source.totalLessons());
            contract.setTotalLession(source.totalLessons());
        } else if ((source.startDate() != null || source.endDate() != null) && !contract.getSchedules().isEmpty()) {
            contract.setTotalLession(calculateTotalLessons(contract.getSchedules().stream()
                    .map(schedule -> new ScheduleValue(schedule.getDayOfWeek(), schedule.getStartTime(), schedule.getEndTime()))
                    .toList(), startDate, endDate));
        }
    }

    private Grade resolveTutorContractGrade(
            TeachingRequest teachingRequest, StudentTutorRequest studentRequest, UUID requestedGradeId) {
        if (requestedGradeId == null) {
            return requirePresent(studentRequest.getGrade(), "CONTRACT_GRADE_REQUIRED", "Student request grade is required");
        }
        Grade grade = gradeRepository.findById(requestedGradeId)
                .filter(candidate -> candidate.getStatus() == CatalogStatus.ACTIVE)
                .orElseThrow(() -> badRequest("INVALID_GRADE", "Grade not found or inactive"));
        if (!gradeTeachingRequestRepository.existsByTeachingRequest_IdAndGrade_Id(teachingRequest.getId(), requestedGradeId)) {
            throw badRequest("INVALID_GRADE", "Grade is not associated with the teaching request");
        }
        return grade;
    }

    private TeachingMode toTeachingMode(StudentTutorRequest studentRequest) {
        if (studentRequest.getLearningMode() == null) {
            throw new ApiException(HttpStatus.CONFLICT, "CONTRACT_TEACHING_MODE_REQUIRED",
                    "Student request learning mode is required");
        }
        return TeachingMode.valueOf(studentRequest.getLearningMode().name());
    }

    private ContractTerms normalizeTerms(ContractTermsRequest source) {
        if (source == null) {
            throw badRequest("INVALID_CONTRACT_TERMS", "Contract terms are required");
        }
        validatePrice(source.price());
        PaymentPeriod paymentPeriod = requirePresent(source.paymentPeriod(), "INVALID_CONTRACT_TERMS", "Payment period is required");
        if (paymentPeriod == PaymentPeriod.PER_LESSON || paymentPeriod == PaymentPeriod.WEEKLY) {
            throw badRequest("UNSUPPORTED_PAYMENT_PERIOD", "Only MONTHLY and PACKAGE payment periods are supported");
        }
        validateDateRange(source.startDate(), source.endDate());
        List<ScheduleValue> schedules;
        Integer totalLessons;
        String preferredSchedule;
        if (source.schedules() != null) {
            schedules = normalizeSchedules(source.schedules(), source.startDate(), source.endDate());
            totalLessons = calculateTotalLessons(schedules, source.startDate(), source.endDate());
            preferredSchedule = toPreferredSchedule(schedules);
        } else {
            validateTotalLessons(source.totalLessons());
            preferredSchedule = requireText(source.preferredSchedule(), "Preferred schedule is required");
            schedules = List.of();
            totalLessons = source.totalLessons();
        }
        return new ContractTerms(
                source.price(), paymentPeriod, totalLessons, preferredSchedule, source.startDate(), source.endDate(), schedules,
                false);
    }

    private void applyStructuredSchedules(Contract contract, List<ContractScheduleRequest> requests,
            LocalDate startDate, LocalDate endDate) {
        List<ScheduleValue> schedules = normalizeSchedules(requests, startDate, endDate);
        contract.setTotalLession(calculateTotalLessons(schedules, startDate, endDate));
        contract.setPreferredSchedule(toPreferredSchedule(schedules));
        replaceSchedules(contract, schedules);
    }

    private List<ScheduleValue> normalizeSchedules(List<ContractScheduleRequest> requests,
            LocalDate startDate, LocalDate endDate) {
        if (requests == null || requests.isEmpty()) {
            throw badRequest("INVALID_CONTRACT_SCHEDULE", "At least one schedule is required");
        }
        List<ScheduleValue> result = new ArrayList<>();
        for (ContractScheduleRequest request : requests) {
            if (request == null || request.dayOfWeek() == null || request.startTime() == null || request.endTime() == null) {
                throw badRequest("INVALID_CONTRACT_SCHEDULE", "Each schedule must include day, start time and end time");
            }
            if (request.dayOfWeek() < 1 || request.dayOfWeek() > 7) {
                throw badRequest("INVALID_CONTRACT_SCHEDULE", "Day of week must be between 1 and 7");
            }
            if (!request.endTime().isAfter(request.startTime())) {
                throw badRequest("INVALID_CONTRACT_SCHEDULE", "End time must be after start time");
            }
            result.add(new ScheduleValue(request.dayOfWeek(), request.startTime(), request.endTime()));
        }
        result.sort(Comparator.comparing(ScheduleValue::dayOfWeek).thenComparing(ScheduleValue::startTime));
        return result;
    }

    private int calculateTotalLessons(List<ScheduleValue> schedules, LocalDate startDate, LocalDate endDate) {
        int total = 0;
        for (LocalDate date = startDate; !date.isAfter(endDate); date = date.plusDays(1)) {
            int weekday = date.getDayOfWeek().getValue();
            for (ScheduleValue schedule : schedules) {
                if (schedule.dayOfWeek() == weekday) {
                    if (total == Integer.MAX_VALUE) {
                        throw badRequest("INVALID_TOTAL_LESSONS", "Total lessons is too large");
                    }
                    total++;
                }
            }
        }
        validateTotalLessons(total);
        return total;
    }

    private String toPreferredSchedule(List<ScheduleValue> schedules) {
        String value = schedules.stream()
                .map(schedule -> DayOfWeek.of(schedule.dayOfWeek()).name().substring(0, 1)
                        + DayOfWeek.of(schedule.dayOfWeek()).name().substring(1).toLowerCase()
                        + " " + schedule.startTime() + "-" + schedule.endTime())
                .reduce((left, right) -> left + ", " + right)
                .orElse("");
        if (value.length() > 500) {
            throw badRequest("INVALID_CONTRACT_SCHEDULE", "Generated preferred schedule is too long");
        }
        return value;
    }

    private void replaceSchedules(Contract contract, List<ScheduleValue> values) {
        if (values == null || values.isEmpty()) {
            return;
        }
        contract.getSchedules().clear();
        values.forEach(value -> contract.getSchedules().add(ContractSchedule.builder()
                .contract(contract)
                .dayOfWeek(value.dayOfWeek())
                .startTime(value.startTime())
                .endTime(value.endTime())
                .build()));
    }

    private void validatePrice(BigDecimal price) {
        if (price == null || price.compareTo(BigDecimal.ZERO) < 0) {
            throw badRequest("INVALID_CONTRACT_PRICE", "Price must not be negative");
        }
    }

    private void validateTotalLessons(Integer totalLessons) {
        if (totalLessons == null || totalLessons <= 0) {
            throw badRequest("INVALID_TOTAL_LESSONS", "Total lessons must be greater than zero");
        }
    }

    private void validateDateRange(LocalDate startDate, LocalDate endDate) {
        if (startDate == null || endDate == null || !endDate.isAfter(startDate)) {
            throw badRequest("INVALID_CONTRACT_DATE_RANGE", "End date must be after start date");
        }
    }

    private String requireText(String value, String message) {
        if (value == null || value.isBlank()) {
            throw badRequest("INVALID_CONTRACT_TERMS", message);
        }
        return value.trim();
    }

    private void ensureContractableRequest(RequestStatus status, String requestName) {
        if (status != RequestStatus.OPEN && status != RequestStatus.MATCHED) {
            throw new ApiException(HttpStatus.CONFLICT, "INVALID_CONTRACT_SOURCE_STATUS",
                    "Only OPEN or MATCHED " + requestName + " can create a contract");
        }
    }

    private void ensureAccepted(ApplicationStatus status, String requestName) {
        if (status != ApplicationStatus.ACCEPTED) {
            throw new ApiException(HttpStatus.CONFLICT, "INVALID_CONTRACT_APPLICATION_STATUS",
                    requestName + " must be ACCEPTED");
        }
    }

    private void ensureCreatorPendingAndCurrent(Contract contract, UUID userId) {
        ensurePending(contract);
        if (!contract.getCreatedBy().getId().equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "CONTRACT_CREATOR_REQUIRED",
                    "Only the contract creator can update a pending contract");
        }
        ensureNotExpired(contract);
    }

    private void ensurePending(Contract contract) {
        if (contract.getStatus() != ContractStatus.PENDING) {
            throw invalidTransition("Only PENDING contracts can be processed");
        }
    }

    private void ensurePendingOrCancelled(Contract contract) {
        if (contract.getStatus() != ContractStatus.PENDING && contract.getStatus() != ContractStatus.CANCELLED) {
            throw invalidTransition("Only pending or cancelled contracts can be refreshed");
        }
    }

    private void ensureCounterparty(Contract contract, UUID userId) {
        if (contract.getCreatedBy().getId().equals(userId)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "CONTRACT_COUNTERPARTY_REQUIRED",
                    "Only the contract counterparty can perform this action");
        }
    }

    private void ensureNotExpired(Contract contract) {
        if (!contract.getEndDate().isAfter(contractTimeProvider.today())) {
            throw new ApiException(HttpStatus.CONFLICT, "CONTRACT_EXPIRED",
                    "Contract has reached its end date");
        }
        if (contract.getCreatedAt() != null
                && !contract.getCreatedAt().plusDays(7).isAfter(contractTimeProvider.now())) {
            throw new ApiException(HttpStatus.CONFLICT, "CONTRACT_SIGNING_DEADLINE_PASSED",
                    "Contract signing deadline has passed");
        }
    }

    private User participantUser(Contract contract, UUID userId) {
        if (contract.getStudent().getUser().getId().equals(userId)) {
            return contract.getStudent().getUser();
        }
        if (contract.getTutor().getUser().getId().equals(userId)) {
            return contract.getTutor().getUser();
        }
        throw contractNotFound(contract.getId());
    }

    private User otherParticipantUser(Contract contract, UUID userId) {
        if (contract.getStudent().getUser().getId().equals(userId)) {
            return contract.getTutor().getUser();
        }
        if (contract.getTutor().getUser().getId().equals(userId)) {
            return contract.getStudent().getUser();
        }
        throw contractNotFound(contract.getId());
    }

    private Contract findContractForParticipant(UUID contractId, UUID userId) {
        return contractRepository.findDetailedByIdAndParticipantUserId(contractId, userId)
                .orElseThrow(() -> contractNotFound(contractId));
    }

    private Student findStudentByUserId(UUID userId) {
        return studentRepository.findByUser_Id(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "STUDENT_PROFILE_REQUIRED",
                        "Only a student can create this contract"));
    }

    private Tutor findTutorByUserId(UUID userId) {
        return tutorRepository.findByUser_Id(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "TUTOR_PROFILE_REQUIRED",
                        "Only a tutor can create this contract"));
    }

    private <T> T requirePresent(T value, String code, String message) {
        if (value == null) {
            throw new ApiException(HttpStatus.CONFLICT, code, message);
        }
        return value;
    }

    private ApiException duplicateContract() {
        return new ApiException(HttpStatus.CONFLICT, "DUPLICATE_CONTRACT",
                "A non-cancelled contract already exists for this source");
    }

    private ApiException nonEditableField() {
        return new ApiException(HttpStatus.FORBIDDEN, "CONTRACT_FIELD_NOT_EDITABLE",
                "One or more contract fields cannot be changed by this creator");
    }

    private ApiException invalidTransition(String message) {
        return new ApiException(HttpStatus.CONFLICT, "INVALID_CONTRACT_STATUS_TRANSITION", message);
    }

    private ApiException contractNotFound(UUID contractId) {
        return new ApiException(HttpStatus.NOT_FOUND, "CONTRACT_NOT_FOUND", "Contract not found: " + contractId);
    }

    private ApiException tutorStudentRequestNotFound(UUID requestId) {
        return new ApiException(HttpStatus.NOT_FOUND, "TUTOR_STUDENT_REQUEST_NOT_FOUND",
                "Tutor student request not found: " + requestId);
    }

    private ApiException studentTutorRequestNotFound(UUID requestId) {
        return new ApiException(HttpStatus.NOT_FOUND, "STUDENT_TUTOR_REQUEST_NOT_FOUND",
                "Student tutor request not found: " + requestId);
    }

    private ApiException studyingRequestNotFound(UUID requestId) {
        return new ApiException(HttpStatus.NOT_FOUND, "STUDYING_REQUEST_NOT_FOUND",
                "Studying request not found: " + requestId);
    }

    private ApiException teachingRequestNotFound(UUID requestId) {
        return new ApiException(HttpStatus.NOT_FOUND, "TEACHING_REQUEST_NOT_FOUND",
                "Teaching request not found: " + requestId);
    }

    private ApiException badRequest(String code, String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, code, message);
    }

    private record ContractTerms(
            BigDecimal price,
            PaymentPeriod paymentPeriod,
            Integer totalLessons,
            String preferredSchedule,
            LocalDate startDate,
            LocalDate endDate,
            List<ScheduleValue> schedules,
            boolean deferScheduleCreation) {
    }

    private record ScheduleValue(Integer dayOfWeek, LocalTime startTime, LocalTime endTime) {
    }
}
