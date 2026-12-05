package com.ptutor.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mapstruct.factory.Mappers;
import org.mockito.Mock;
import org.mockito.ArgumentCaptor;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.context.ApplicationEventPublisher;

import com.ptutor.backend.dto.request.TutorStudentRequestCreateRequest;
import com.ptutor.backend.entity.Grade;
import com.ptutor.backend.entity.District;
import com.ptutor.backend.entity.Province;
import com.ptutor.backend.entity.Student;
import com.ptutor.backend.entity.StudyingRequest;
import com.ptutor.backend.entity.Subject;
import com.ptutor.backend.entity.Tutor;
import com.ptutor.backend.entity.TutorStudentRequest;
import com.ptutor.backend.entity.User;
import com.ptutor.backend.entity.enums.ApplicationStatus;
import com.ptutor.backend.entity.enums.DecisionRequestType;
import com.ptutor.backend.entity.enums.CatalogStatus;
import com.ptutor.backend.entity.enums.ContactShareStatus;
import com.ptutor.backend.entity.enums.RequestStatus;
import com.ptutor.backend.entity.enums.TeachingMode;
import com.ptutor.backend.entity.enums.NotificationEventType;
import com.ptutor.backend.entity.enums.NotificationReferenceType;
import com.ptutor.backend.event.NotificationDomainEvent;
import com.ptutor.backend.exception.ApiException;
import com.ptutor.backend.mapper.TutorStudentRequestMapper;
import com.ptutor.backend.repository.GradeRepository;
import com.ptutor.backend.repository.DistrictRepository;
import com.ptutor.backend.repository.StudentRepository;
import com.ptutor.backend.repository.StudyingRequestRepository;
import com.ptutor.backend.repository.TutorRepository;
import com.ptutor.backend.repository.TutorStudentRequestRepository;

@ExtendWith(MockitoExtension.class)
class TutorStudentRequestServiceTest {

    @Mock TutorStudentRequestRepository tutorStudentRequestRepository;
    @Mock StudyingRequestRepository studyingRequestRepository;
    @Mock TutorRepository tutorRepository;
    @Mock GradeRepository gradeRepository;
    @Mock DistrictRepository districtRepository;
    @Mock StudentRepository studentRepository;
    @Mock ApplicationEventPublisher eventPublisher;
    @Mock DecisionSnapshotRecorder snapshotRecorder;

    private TutorStudentRequestService service;
    private UUID tutorUserId;
    private UUID tutorId;
    private UUID studentUserId;
    private UUID studentId;
    private UUID studyingRequestId;
    private UUID requestId;
    private UUID gradeId;

    @BeforeEach
    void setUp() {
        service = new TutorStudentRequestService(
                tutorStudentRequestRepository,
                studyingRequestRepository,
                tutorRepository,
                gradeRepository,
                districtRepository,
                studentRepository,
                Mappers.getMapper(TutorStudentRequestMapper.class),
                eventPublisher,
                snapshotRecorder);

        tutorUserId = UUID.randomUUID();
        tutorId = UUID.randomUUID();
        studentUserId = UUID.randomUUID();
        studentId = UUID.randomUUID();
        studyingRequestId = UUID.randomUUID();
        requestId = UUID.randomUUID();
        gradeId = UUID.randomUUID();

        lenient().when(tutorRepository.findByUser_Id(tutorUserId)).thenReturn(Optional.of(tutor()));
        lenient().when(studentRepository.findByUser_Id(studentUserId)).thenReturn(Optional.of(student()));
    }

    @Test
    void createsPendingProposalForOpenStudyingRequest() {
        when(studyingRequestRepository.findById(studyingRequestId))
                .thenReturn(Optional.of(studyingRequest(RequestStatus.OPEN)));
        when(gradeRepository.findById(gradeId)).thenReturn(Optional.of(grade()));
        when(tutorStudentRequestRepository.existsByTutor_IdAndStudyingRequest_IdAndStatus(
                tutorId, studyingRequestId, ApplicationStatus.PENDING)).thenReturn(false);
        when(tutorStudentRequestRepository.saveAndFlush(any(TutorStudentRequest.class)))
                .thenAnswer(invocation -> {
                    TutorStudentRequest value = invocation.getArgument(0);
                    value.setId(requestId);
                    return value;
                });

        var response = service.create(tutorUserId, studyingRequestId, createRequest());

        assertThat(response.id()).isEqualTo(requestId);
        assertThat(response.tutorId()).isEqualTo(tutorId);
        assertThat(response.studyingRequestId()).isEqualTo(studyingRequestId);
        assertThat(response.gradeId()).isEqualTo(gradeId);
        assertThat(response.status()).isEqualTo(ApplicationStatus.PENDING);
        assertThat(response.preferredSchedule()).isEqualTo("Weekday evenings");
        ArgumentCaptor<NotificationDomainEvent> captor = ArgumentCaptor.forClass(NotificationDomainEvent.class);
        verify(eventPublisher).publishEvent(captor.capture());
        assertThat(captor.getValue().recipientUserId()).isEqualTo(studentUserId);
        assertThat(captor.getValue().eventType()).isEqualTo(NotificationEventType.TUTOR_REQUEST_RECEIVED);
    }

    @Test
    void snapshotsTheWillingnessBeforeSavingAndRecordsItForTheSavedProposal() {
        when(studyingRequestRepository.findById(studyingRequestId))
                .thenReturn(Optional.of(studyingRequest(RequestStatus.OPEN)));
        when(gradeRepository.findById(gradeId)).thenReturn(Optional.of(grade()));
        when(tutorStudentRequestRepository.saveAndFlush(any(TutorStudentRequest.class)))
                .thenAnswer(invocation -> {
                    TutorStudentRequest value = invocation.getArgument(0);
                    value.setId(requestId);
                    return value;
                });
        DecisionSnapshotRecorder.Prepared prepared =
                new DecisionSnapshotRecorder.Prepared(DecisionRequestType.TUTOR_STUDENT_REQUEST, java.util.List.of());
        when(snapshotRecorder.prepareTutorProposal(any(), any(), any(), any(), any())).thenReturn(prepared);

        service.create(tutorUserId, studyingRequestId, createRequest());

        // Computed before the proposal exists, so it does not count among the student's pending proposals.
        org.mockito.InOrder order = org.mockito.Mockito.inOrder(snapshotRecorder, tutorStudentRequestRepository);
        order.verify(snapshotRecorder).prepareTutorProposal(any(), any(), any(), any(), any());
        order.verify(tutorStudentRequestRepository).saveAndFlush(any(TutorStudentRequest.class));
        order.verify(snapshotRecorder).record(prepared, requestId);
    }

    @Test
    void createsOfflineProposalWithValidatedProvinceAndDistrict() {
        UUID provinceId = UUID.randomUUID();
        UUID districtId = UUID.randomUUID();
        Province province = Province.builder().name("Hanoi").build();
        province.setId(provinceId);
        District district = District.builder().name("Ba Dinh").province(province).build();
        district.setId(districtId);

        StudyingRequest studyingRequest = studyingRequest(RequestStatus.OPEN);
        studyingRequest.setLearningMode(com.ptutor.backend.entity.enums.LearningMode.OFFLINE);
        studyingRequest.setDistrict(district);
        when(studyingRequestRepository.findById(studyingRequestId))
                .thenReturn(Optional.of(studyingRequest));
        when(gradeRepository.findById(gradeId)).thenReturn(Optional.of(grade()));
        when(tutorStudentRequestRepository.existsByTutor_IdAndStudyingRequest_IdAndStatus(
                tutorId, studyingRequestId, ApplicationStatus.PENDING)).thenReturn(false);
        when(tutorStudentRequestRepository.saveAndFlush(any(TutorStudentRequest.class)))
                .thenAnswer(invocation -> {
                    TutorStudentRequest value = invocation.getArgument(0);
                    value.setId(requestId);
                    return value;
                });

        var request = new TutorStudentRequestCreateRequest(
                gradeId, new BigDecimal("200000"), TeachingMode.OFFLINE,
                "Saturday mornings", "", null, null);

        service.create(tutorUserId, studyingRequestId, request);

        ArgumentCaptor<TutorStudentRequest> captor = ArgumentCaptor.forClass(TutorStudentRequest.class);
        verify(tutorStudentRequestRepository).saveAndFlush(captor.capture());
        assertThat(captor.getValue().getPreferredProvince()).isSameAs(province);
        assertThat(captor.getValue().getPreferredDistrict()).isSameAs(district);
    }

    @Test
    void rejectsOfflineProposalWhenStudyingRequestHasNoLocation() {
        when(studyingRequestRepository.findById(studyingRequestId))
                .thenReturn(Optional.of(studyingRequest(RequestStatus.OPEN)));
        when(gradeRepository.findById(gradeId)).thenReturn(Optional.of(grade()));
        var request = new TutorStudentRequestCreateRequest(
                gradeId, new BigDecimal("200000"), TeachingMode.OFFLINE,
                "Saturday mornings", "", null, null);

        assertThatThrownBy(() -> service.create(tutorUserId, studyingRequestId, request))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(exception.getCode()).isEqualTo("INVALID_PREFERRED_LOCATION");
                });
        verify(tutorStudentRequestRepository, never()).saveAndFlush(any());
    }

    @Test
    void rejectsProposalForNonOpenStudyingRequest() {
        when(studyingRequestRepository.findById(studyingRequestId))
                .thenReturn(Optional.of(studyingRequest(RequestStatus.CLOSED)));

        assertThatThrownBy(() -> service.create(tutorUserId, studyingRequestId, createRequest()))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(exception.getCode()).isEqualTo("STUDYING_REQUEST_NOT_OPEN");
                });
        verify(gradeRepository, never()).findById(any());
    }

    @Test
    void rejectsDuplicatePendingProposal() {
        when(studyingRequestRepository.findById(studyingRequestId))
                .thenReturn(Optional.of(studyingRequest(RequestStatus.OPEN)));
        when(gradeRepository.findById(gradeId)).thenReturn(Optional.of(grade()));
        when(tutorStudentRequestRepository.existsByTutor_IdAndStudyingRequest_IdAndStatus(
                tutorId, studyingRequestId, ApplicationStatus.PENDING)).thenReturn(true);

        assertThatThrownBy(() -> service.create(tutorUserId, studyingRequestId, createRequest()))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(exception.getCode()).isEqualTo("DUPLICATE_TUTOR_STUDENT_REQUEST");
                });
        verify(tutorStudentRequestRepository, never()).saveAndFlush(any());
    }

    @Test
    void listsOnlyCurrentTutorsProposalsWithStatusFilter() {
        TutorStudentRequest request = tutorStudentRequest(ApplicationStatus.PENDING);
        PageRequest pageable = PageRequest.of(0, 20);
        when(tutorStudentRequestRepository.findAllByTutor_IdAndStatusOrderByCreatedAtDesc(
                tutorId, ApplicationStatus.PENDING, pageable))
                .thenReturn(new PageImpl<>(List.of(request), pageable, 1));

        var response = service.findMine(tutorUserId, ApplicationStatus.PENDING, pageable);

        assertThat(response.content()).singleElement()
                .extracting(value -> value.id())
                .isEqualTo(requestId);
        verify(tutorStudentRequestRepository).findAllByTutor_IdAndStatusOrderByCreatedAtDesc(
                tutorId, ApplicationStatus.PENDING, pageable);
    }

    @Test
    void cancelsOnlyPendingProposal() {
        TutorStudentRequest request = tutorStudentRequest(ApplicationStatus.PENDING);
        when(tutorStudentRequestRepository.findByIdAndTutor_Id(requestId, tutorId)).thenReturn(Optional.of(request));
        when(tutorStudentRequestRepository.saveAndFlush(request)).thenReturn(request);

        var response = service.cancel(tutorUserId, requestId);

        assertThat(request.getStatus()).isEqualTo(ApplicationStatus.CANCELLED);
        assertThat(response.status()).isEqualTo(ApplicationStatus.CANCELLED);
        verify(tutorStudentRequestRepository).saveAndFlush(request);
    }

    @Test
    void cannotCancelProcessedProposal() {
        TutorStudentRequest request = tutorStudentRequest(ApplicationStatus.ACCEPTED);
        when(tutorStudentRequestRepository.findByIdAndTutor_Id(requestId, tutorId)).thenReturn(Optional.of(request));

        assertThatThrownBy(() -> service.cancel(tutorUserId, requestId))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(exception.getCode())
                            .isEqualTo("INVALID_TUTOR_STUDENT_REQUEST_STATUS_TRANSITION");
                });
        verify(tutorStudentRequestRepository, never()).saveAndFlush(any());
    }

    @Test
    void listsOnlyTutorRequestsFromOwnedStudyingRequest() {
        PageRequest pageable = PageRequest.of(0, 20);
        when(studyingRequestRepository.findByIdAndStudent_Id(studyingRequestId, studentId))
                .thenReturn(Optional.of(studyingRequest(RequestStatus.OPEN)));
        when(tutorStudentRequestRepository.findAllByStudyingRequest_IdAndStatusOrderByCreatedAtDesc(
                studyingRequestId, ApplicationStatus.PENDING, pageable))
                .thenReturn(new PageImpl<>(List.of(tutorStudentRequest(ApplicationStatus.PENDING)), pageable, 1));

        var response = service.findMine(studentUserId, studyingRequestId, ApplicationStatus.PENDING, pageable);

        assertThat(response.totalElements()).isEqualTo(1);
        assertThat(response.page()).isZero();
        verify(tutorStudentRequestRepository)
                .findAllByStudyingRequest_IdAndStatusOrderByCreatedAtDesc(
                        studyingRequestId, ApplicationStatus.PENDING, pageable);
    }

    @Test
    void rejectsAccessToStudyingRequestOwnedByAnotherStudent() {
        when(studyingRequestRepository.findByIdAndStudent_Id(studyingRequestId, studentId))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.findMineById(studentUserId, studyingRequestId, requestId))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.NOT_FOUND);
                    assertThat(exception.getCode()).isEqualTo("STUDYING_REQUEST_NOT_FOUND");
                });
        verify(tutorStudentRequestRepository, never()).findByIdAndStudyingRequest_Id(any(), any());
    }

    @Test
    void acceptsPendingRequestAndKeepsStudyingRequestOpen() {
        StudyingRequest request = studyingRequest(RequestStatus.OPEN);
        TutorStudentRequest tutorRequest = tutorStudentRequest(request, ApplicationStatus.PENDING);
        when(studyingRequestRepository.findByIdAndStudentIdForUpdate(studyingRequestId, studentId))
                .thenReturn(Optional.of(request));
        when(tutorStudentRequestRepository.findByIdAndStudyingRequest_Id(requestId, studyingRequestId))
                .thenReturn(Optional.of(tutorRequest));
        when(tutorStudentRequestRepository.countByStudyingRequest_IdAndStatus(
                studyingRequestId, ApplicationStatus.ACCEPTED)).thenReturn(0L);
        when(tutorStudentRequestRepository.saveAndFlush(tutorRequest)).thenReturn(tutorRequest);

        service.accept(studentUserId, studyingRequestId, requestId);

        assertThat(tutorRequest.getStatus()).isEqualTo(ApplicationStatus.ACCEPTED);
        assertThat(request.getStatus()).isEqualTo(RequestStatus.OPEN);
        verify(studyingRequestRepository, never()).saveAndFlush(request);
    }

    @Test
    void acceptsPendingRequestWithoutMatchingStudyingRequestAtCapacity() {
        StudyingRequest request = studyingRequest(RequestStatus.OPEN);
        TutorStudentRequest tutorRequest = tutorStudentRequest(request, ApplicationStatus.PENDING);
        when(studyingRequestRepository.findByIdAndStudentIdForUpdate(studyingRequestId, studentId))
                .thenReturn(Optional.of(request));
        when(tutorStudentRequestRepository.findByIdAndStudyingRequest_Id(requestId, studyingRequestId))
                .thenReturn(Optional.of(tutorRequest));
        when(tutorStudentRequestRepository.countByStudyingRequest_IdAndStatus(
                studyingRequestId, ApplicationStatus.ACCEPTED)).thenReturn(0L);
        when(tutorStudentRequestRepository.saveAndFlush(tutorRequest)).thenReturn(tutorRequest);
        service.accept(studentUserId, studyingRequestId, requestId);

        assertThat(tutorRequest.getStatus()).isEqualTo(ApplicationStatus.ACCEPTED);
        assertThat(request.getStatus()).isEqualTo(RequestStatus.OPEN);
        verify(studyingRequestRepository, never()).saveAndFlush(request);
    }

    @Test
    void doesNotAcceptWhenStudyingRequestAlreadyHasAnAcceptedTutor() {
        StudyingRequest request = studyingRequest(RequestStatus.OPEN);
        TutorStudentRequest tutorRequest = tutorStudentRequest(request, ApplicationStatus.PENDING);
        when(studyingRequestRepository.findByIdAndStudentIdForUpdate(studyingRequestId, studentId))
                .thenReturn(Optional.of(request));
        when(tutorStudentRequestRepository.findByIdAndStudyingRequest_Id(requestId, studyingRequestId))
                .thenReturn(Optional.of(tutorRequest));
        when(tutorStudentRequestRepository.countByStudyingRequest_IdAndStatus(
                studyingRequestId, ApplicationStatus.ACCEPTED)).thenReturn(1L);

        assertThatThrownBy(() -> service.accept(studentUserId, studyingRequestId, requestId))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(exception.getCode()).isEqualTo("STUDYING_REQUEST_ALREADY_MATCHED");
                });
        verify(tutorStudentRequestRepository, never()).saveAndFlush(any());
    }

    @Test
    void allowsStudentToRejectAnotherPendingOfferAfterOneOfferWasAccepted() {
        StudyingRequest request = studyingRequest(RequestStatus.MATCHED);
        TutorStudentRequest tutorRequest = tutorStudentRequest(request, ApplicationStatus.PENDING);
        when(studyingRequestRepository.findByIdAndStudent_Id(studyingRequestId, studentId))
                .thenReturn(Optional.of(request));
        when(tutorStudentRequestRepository.findByIdAndStudyingRequest_Id(requestId, studyingRequestId))
                .thenReturn(Optional.of(tutorRequest));
        when(tutorStudentRequestRepository.countByStudyingRequest_IdAndStatus(
                studyingRequestId, ApplicationStatus.ACCEPTED)).thenReturn(1L);
        when(tutorStudentRequestRepository.saveAndFlush(tutorRequest)).thenReturn(tutorRequest);

        service.reject(studentUserId, studyingRequestId, requestId);

        assertThat(tutorRequest.getStatus()).isEqualTo(ApplicationStatus.REJECTED);
        assertThat(request.getStatus()).isEqualTo(RequestStatus.MATCHED);
    }

    @Test
    void rejectsPendingRequestWithoutChangingStudyingRequest() {
        StudyingRequest request = studyingRequest(RequestStatus.OPEN);
        TutorStudentRequest tutorRequest = tutorStudentRequest(request, ApplicationStatus.PENDING);
        when(studyingRequestRepository.findByIdAndStudent_Id(studyingRequestId, studentId))
                .thenReturn(Optional.of(request));
        when(tutorStudentRequestRepository.findByIdAndStudyingRequest_Id(requestId, studyingRequestId))
                .thenReturn(Optional.of(tutorRequest));
        when(tutorStudentRequestRepository.saveAndFlush(tutorRequest)).thenReturn(tutorRequest);

        service.reject(studentUserId, studyingRequestId, requestId);

        assertThat(tutorRequest.getStatus()).isEqualTo(ApplicationStatus.REJECTED);
        assertThat(request.getStatus()).isEqualTo(RequestStatus.OPEN);
        verify(studyingRequestRepository, never()).saveAndFlush(any());
    }

    @Test
    void allowsRejectingAcceptedRequest() {
        StudyingRequest request = studyingRequest(RequestStatus.OPEN);
        TutorStudentRequest tutorRequest = tutorStudentRequest(request, ApplicationStatus.ACCEPTED);
        when(studyingRequestRepository.findByIdAndStudent_Id(studyingRequestId, studentId))
                .thenReturn(Optional.of(request));
        when(tutorStudentRequestRepository.findByIdAndStudyingRequest_Id(requestId, studyingRequestId))
                .thenReturn(Optional.of(tutorRequest));
        when(tutorStudentRequestRepository.saveAndFlush(tutorRequest)).thenReturn(tutorRequest);

        service.reject(studentUserId, studyingRequestId, requestId);

        assertThat(tutorRequest.getStatus()).isEqualTo(ApplicationStatus.REJECTED);
    }

    @Test
    void cannotAcceptWhenStudyingRequestIsNotOpen() {
        StudyingRequest request = studyingRequest(RequestStatus.CLOSED);
        when(studyingRequestRepository.findByIdAndStudentIdForUpdate(studyingRequestId, studentId))
                .thenReturn(Optional.of(request));

        assertThatThrownBy(() -> service.accept(studentUserId, studyingRequestId, requestId))
                .isInstanceOfSatisfying(ApiException.class, exception -> {
                    assertThat(exception.getStatus()).isEqualTo(HttpStatus.CONFLICT);
                    assertThat(exception.getCode())
                            .isEqualTo("INVALID_TUTOR_STUDENT_REQUEST_STATUS_TRANSITION");
                });
        verify(tutorStudentRequestRepository, never()).findByIdAndStudyingRequest_Id(any(), any());
    }

    @Test
    void studentCanRequestContactBeforeAcceptingProposal() {
        StudyingRequest studyingRequest = studyingRequest(RequestStatus.OPEN);
        TutorStudentRequest request = tutorStudentRequest(studyingRequest, ApplicationStatus.PENDING);
        when(tutorStudentRequestRepository.findLockedByIdAndStudyingRequest_Id(requestId, studyingRequestId))
                .thenReturn(Optional.of(request));
        when(tutorStudentRequestRepository.saveAndFlush(request)).thenReturn(request);

        var response = service.requestContact(studentUserId, studyingRequestId, requestId);

        assertThat(request.getContactShareStatus()).isEqualTo(ContactShareStatus.PENDING);
        assertThat(response.contactShareStatus()).isEqualTo(ContactShareStatus.PENDING);
        assertThat(response.tutorPhone()).isNull();
        assertThat(response.tutorContactUrl()).isNull();
        ArgumentCaptor<NotificationDomainEvent> captor = ArgumentCaptor.forClass(NotificationDomainEvent.class);
        verify(eventPublisher).publishEvent(captor.capture());
        assertThat(captor.getValue().recipientUserId()).isEqualTo(tutorUserId);
        assertThat(captor.getValue().eventType()).isEqualTo(NotificationEventType.CONTACT_SHARE_REQUESTED);
        assertThat(captor.getValue().referenceType()).isEqualTo(NotificationReferenceType.STUDYING_REQUEST);
        assertThat(captor.getValue().referenceId()).isEqualTo(studyingRequestId.toString());
        assertThat(captor.getValue().data())
                .containsEntry("studentName", "Đặng Thị Huyền")
                .containsEntry("requestTitle", "Need an English tutor");
        NotificationContent notification = new NotificationTemplateFactory().create(captor.getValue());
        assertThat(notification.title()).isEqualTo("Học viên Đặng Thị Huyền yêu cầu liên hệ");
        assertThat(notification.content()).isEqualTo(
                "Học viên Đặng Thị Huyền muốn liên hệ với bạn về yêu cầu tìm gia sư \"Need an English tutor\". "
                        + "Vui lòng đồng ý hoặc từ chối chia sẻ thông tin liên hệ.");
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(booleans = {true, false})
    void tutorCanRequestStudentContactWithoutChangingTheOppositeDirection(boolean approve) {
        TutorStudentRequest proposal = tutorStudentRequest(studyingRequest(RequestStatus.OPEN), ApplicationStatus.PENDING);
        proposal.getStudyingRequest().getStudent().getUser().setPhone("0905 123 401");
        when(studentRepository.findByUser_Id(studentUserId)).thenReturn(Optional.of(proposal.getStudyingRequest().getStudent()));
        proposal.setContactShareStatus(ContactShareStatus.PENDING);
        when(tutorStudentRequestRepository.findLockedByIdAndTutor_Id(requestId, tutorId))
                .thenReturn(Optional.of(proposal));
        when(tutorStudentRequestRepository.findLockedByIdAndStudyingRequest_Id(requestId, studyingRequestId))
                .thenReturn(Optional.of(proposal));

        var pending = service.requestStudentContact(tutorUserId, requestId);
        assertThat(pending.studentContactShareStatus()).isEqualTo(ContactShareStatus.PENDING);
        assertThat(pending.studentContactUrl()).isNull();
        assertThatThrownBy(() -> service.requestStudentContact(tutorUserId, requestId)).isInstanceOf(ApiException.class);
        service.respondToStudentContact(studentUserId, studyingRequestId, requestId, approve);
        assertThatThrownBy(() -> service.respondToStudentContact(studentUserId, studyingRequestId, requestId, !approve))
                .isInstanceOf(ApiException.class);

        assertThat(proposal.getContactShareStatus()).isEqualTo(ContactShareStatus.PENDING);
        assertThat(proposal.getStatus()).isEqualTo(ApplicationStatus.PENDING);
        assertThat(Mappers.getMapper(TutorStudentRequestMapper.class).toResponse(proposal).studentContactUrl())
                .isEqualTo(approve ? "https://zalo.me/0905123401" : null);
        ArgumentCaptor<NotificationDomainEvent> events = ArgumentCaptor.forClass(NotificationDomainEvent.class);
        verify(eventPublisher, org.mockito.Mockito.times(2)).publishEvent(events.capture());
        assertThat(events.getAllValues().getFirst().recipientUserId()).isEqualTo(studentUserId);
        assertThat(events.getAllValues().getLast().recipientUserId()).isEqualTo(tutorUserId);
        assertThat(events.getAllValues()).allSatisfy(event -> {
            assertThat(event.referenceType()).isEqualTo(NotificationReferenceType.TUTOR_STUDENT_REQUEST);
            assertThat(event.referenceId()).isEqualTo(studyingRequestId + ":" + requestId);
        });
    }

    @Test
    void duplicatePendingContactRequestIsRejected() {
        TutorStudentRequest request = tutorStudentRequest(ApplicationStatus.PENDING);
        request.setContactShareStatus(ContactShareStatus.PENDING);
        when(tutorStudentRequestRepository.findLockedByIdAndStudyingRequest_Id(requestId, studyingRequestId))
                .thenReturn(Optional.of(request));

        assertThatThrownBy(() -> service.requestContact(studentUserId, studyingRequestId, requestId))
                .isInstanceOfSatisfying(ApiException.class,
                        exception -> assertThat(exception.getCode()).isEqualTo("CONTACT_SHARE_REQUEST_PENDING"));
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void tutorCanApprovePendingContactRequestAndOnlyThenExposeZaloUrl() {
        TutorStudentRequest request = tutorStudentRequest(ApplicationStatus.PENDING);
        Tutor approvingTutor = tutor();
        approvingTutor.getUser().setPhone("0905 123 401");
        request.setTutor(approvingTutor);
        request.setContactShareStatus(ContactShareStatus.PENDING);
        request.setContactShareRequestedAt(java.time.LocalDateTime.of(2026, 11, 29, 10, 30));
        when(tutorRepository.findByUser_Id(tutorUserId)).thenReturn(Optional.of(approvingTutor));
        when(tutorStudentRequestRepository.findLockedByIdAndTutor_Id(requestId, tutorId))
                .thenReturn(Optional.of(request));
        when(tutorStudentRequestRepository.saveAndFlush(request)).thenReturn(request);

        var tutorResponse = service.respondToContactRequest(tutorUserId, requestId, true);
        var studentResponse = Mappers.getMapper(TutorStudentRequestMapper.class).toStudentOfferResponse(request);

        assertThat(tutorResponse.contactShareStatus()).isEqualTo(ContactShareStatus.APPROVED);
        assertThat(studentResponse.tutorPhone()).isNull();
        assertThat(studentResponse.tutorContactUrl()).isEqualTo("https://zalo.me/0905123401");

        ArgumentCaptor<NotificationDomainEvent> captor = ArgumentCaptor.forClass(NotificationDomainEvent.class);
        verify(eventPublisher).publishEvent(captor.capture());
        NotificationDomainEvent event = captor.getValue();
        assertThat(event.recipientUserId()).isEqualTo(studentUserId);
        assertThat(event.eventType()).isEqualTo(NotificationEventType.CONTACT_SHARE_APPROVED);
        assertThat(event.referenceType()).isEqualTo(NotificationReferenceType.STUDYING_REQUEST);
        assertThat(event.referenceId()).isEqualTo(studyingRequestId.toString());
        assertThat(event.deduplicationKey())
                .isEqualTo("contact-share-response:" + requestId + ":2026-11-29T10:30");
        assertThat(event.data())
                .containsEntry("tutorName", "Tutor One")
                .containsEntry("requestTitle", "Need an English tutor");
        NotificationContent notification = new NotificationTemplateFactory().create(event);
        assertThat(notification.title()).isEqualTo("Gia sư Tutor One chấp nhận chia sẻ liên hệ");
        assertThat(notification.content()).isEqualTo(
                "Gia sư Tutor One đã chấp nhận chia sẻ thông tin liên hệ với bạn về yêu cầu tìm gia sư "
                        + "\"Need an English tutor\".");
    }

    @Test
    void tutorRejectingPendingContactRequestNotifiesTheCorrectStudentWithoutExposingContact() {
        TutorStudentRequest request = tutorStudentRequest(ApplicationStatus.ACCEPTED);
        Tutor rejectingTutor = tutor();
        rejectingTutor.getUser().setPhone("0905 123 401");
        request.setTutor(rejectingTutor);
        request.setContactShareStatus(ContactShareStatus.PENDING);
        request.setContactShareRequestedAt(java.time.LocalDateTime.of(2026, 11, 29, 11, 45));
        when(tutorRepository.findByUser_Id(tutorUserId)).thenReturn(Optional.of(rejectingTutor));
        when(tutorStudentRequestRepository.findLockedByIdAndTutor_Id(requestId, tutorId))
                .thenReturn(Optional.of(request));
        when(tutorStudentRequestRepository.saveAndFlush(request)).thenReturn(request);

        var tutorResponse = service.respondToContactRequest(tutorUserId, requestId, false);
        var studentResponse = Mappers.getMapper(TutorStudentRequestMapper.class).toStudentOfferResponse(request);

        assertThat(tutorResponse.contactShareStatus()).isEqualTo(ContactShareStatus.REJECTED);
        assertThat(studentResponse.tutorPhone()).isNull();
        assertThat(studentResponse.tutorContactUrl()).isNull();

        ArgumentCaptor<NotificationDomainEvent> captor = ArgumentCaptor.forClass(NotificationDomainEvent.class);
        verify(eventPublisher).publishEvent(captor.capture());
        NotificationDomainEvent event = captor.getValue();
        assertThat(event.recipientUserId()).isEqualTo(studentUserId);
        assertThat(event.eventType()).isEqualTo(NotificationEventType.CONTACT_SHARE_REJECTED);
        assertThat(event.referenceType()).isEqualTo(NotificationReferenceType.STUDYING_REQUEST);
        assertThat(event.referenceId()).isEqualTo(studyingRequestId.toString());
        assertThat(event.deduplicationKey())
                .isEqualTo("contact-share-response:" + requestId + ":2026-11-29T11:45");
        NotificationContent notification = new NotificationTemplateFactory().create(event);
        assertThat(notification.title()).isEqualTo("Gia sư Tutor One từ chối chia sẻ liên hệ");
        assertThat(notification.content()).isEqualTo(
                "Gia sư Tutor One đã từ chối chia sẻ thông tin liên hệ với bạn về yêu cầu tìm gia sư "
                        + "\"Need an English tutor\".");
    }

    @Test
    void failedOrRepeatedContactResponseDoesNotPublishNotification() {
        Tutor respondingTutor = tutor();
        TutorStudentRequest request = tutorStudentRequest(ApplicationStatus.ACCEPTED);
        request.setTutor(respondingTutor);
        request.setContactShareStatus(ContactShareStatus.APPROVED);
        when(tutorRepository.findByUser_Id(tutorUserId)).thenReturn(Optional.of(respondingTutor));
        when(tutorStudentRequestRepository.findLockedByIdAndTutor_Id(requestId, tutorId))
                .thenReturn(Optional.of(request));

        assertThatThrownBy(() -> service.respondToContactRequest(tutorUserId, requestId, false))
                .isInstanceOfSatisfying(ApiException.class,
                        exception -> assertThat(exception.getCode())
                                .isEqualTo("CONTACT_SHARE_REQUEST_NOT_PENDING"));
        verify(tutorStudentRequestRepository, never()).saveAndFlush(any());
        verify(eventPublisher, never()).publishEvent(any());
    }

    @Test
    void failedContactResponseSaveDoesNotPublishNotification() {
        Tutor respondingTutor = tutor();
        respondingTutor.getUser().setPhone("0905 123 401");
        TutorStudentRequest request = tutorStudentRequest(ApplicationStatus.ACCEPTED);
        request.setTutor(respondingTutor);
        request.setContactShareStatus(ContactShareStatus.PENDING);
        request.setContactShareRequestedAt(java.time.LocalDateTime.of(2026, 11, 29, 12, 0));
        when(tutorRepository.findByUser_Id(tutorUserId)).thenReturn(Optional.of(respondingTutor));
        when(tutorStudentRequestRepository.findLockedByIdAndTutor_Id(requestId, tutorId))
                .thenReturn(Optional.of(request));
        when(tutorStudentRequestRepository.saveAndFlush(request))
                .thenThrow(new RuntimeException("database unavailable"));

        assertThatThrownBy(() -> service.respondToContactRequest(tutorUserId, requestId, true))
                .isInstanceOf(RuntimeException.class)
                .hasMessage("database unavailable");
        verify(eventPublisher, never()).publishEvent(any());
    }

    private TutorStudentRequestCreateRequest createRequest() {
        return new TutorStudentRequestCreateRequest(
                gradeId, new BigDecimal("150000"), TeachingMode.ONLINE,
                " Weekday evenings ", " I can help with exam preparation. ");
    }

    private Tutor tutor() {
        User user = User.builder()
                .email("tutor@example.com")
                .firstName("Tutor")
                .lastName("One")
                .build();
        user.setId(tutorUserId);
        Tutor tutor = Tutor.builder().user(user).build();
        tutor.setId(tutorId);
        return tutor;
    }

    private Student student() {
        User user = User.builder()
                .email("student@example.com")
                .firstName("Đặng Thị")
                .lastName("Huyền")
                .build();
        user.setId(studentUserId);
        Student student = Student.builder().user(user).build();
        student.setId(studentId);
        return student;
    }

    private Grade grade() {
        Grade grade = Grade.builder().name("Grade 10").status(CatalogStatus.ACTIVE).build();
        grade.setId(gradeId);
        return grade;
    }

    private StudyingRequest studyingRequest(RequestStatus status) {
        Subject subject = Subject.builder().name("English").status(CatalogStatus.ACTIVE).build();
        subject.setId(UUID.randomUUID());
        StudyingRequest request = StudyingRequest.builder()
                .student(student())
                .subject(subject)
                .grade(grade())
                .title("Need an English tutor")
                .learningMode(com.ptutor.backend.entity.enums.LearningMode.ONLINE)
                .status(status)
                .build();
        request.setId(studyingRequestId);
        return request;
    }

    private TutorStudentRequest tutorStudentRequest(ApplicationStatus status) {
        return tutorStudentRequest(studyingRequest(RequestStatus.OPEN), status);
    }

    private TutorStudentRequest tutorStudentRequest(StudyingRequest studyingRequest, ApplicationStatus status) {
        TutorStudentRequest request = TutorStudentRequest.builder()
                .tutor(tutor())
                .studyingRequest(studyingRequest)
                .grade(grade())
                .proposedPrice(new BigDecimal("150000"))
                .teachingMode(TeachingMode.ONLINE)
                .status(status)
                .build();
        request.setId(requestId);
        return request;
    }
}
