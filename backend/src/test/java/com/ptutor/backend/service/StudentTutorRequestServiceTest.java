package com.ptutor.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.lenient;

import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.ArgumentCaptor;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mapstruct.factory.Mappers;
import org.springframework.http.HttpStatus;
import org.springframework.context.ApplicationEventPublisher;

import com.ptutor.backend.entity.Grade;
import com.ptutor.backend.entity.Student;
import com.ptutor.backend.entity.StudentTutorRequest;
import com.ptutor.backend.entity.TeachingRequest;
import com.ptutor.backend.entity.Tutor;
import com.ptutor.backend.entity.User;
import com.ptutor.backend.entity.enums.ApplicationStatus;
import com.ptutor.backend.entity.enums.ContactShareStatus;
import com.ptutor.backend.entity.enums.RequestStatus;
import com.ptutor.backend.entity.enums.TeachingMode;
import com.ptutor.backend.entity.enums.NotificationEventType;
import com.ptutor.backend.event.NotificationDomainEvent;
import com.ptutor.backend.exception.ApiException;
import com.ptutor.backend.mapper.StudentTutorRequestMapper;
import com.ptutor.backend.repository.StudentTutorRequestRepository;
import com.ptutor.backend.repository.StudentRepository;
import com.ptutor.backend.repository.TeachingRequestRepository;
import com.ptutor.backend.repository.TutorRepository;
import com.ptutor.backend.repository.GradeRepository;
import com.ptutor.backend.repository.GradeTeachingRequestRepository;

@ExtendWith(MockitoExtension.class)
class StudentTutorRequestServiceTest {

    @Mock StudentTutorRequestRepository studentTutorRequestRepository;
    @Mock TeachingRequestRepository teachingRequestRepository;
    @Mock TutorRepository tutorRepository;
    @Mock StudentRepository studentRepository;
    @Mock GradeRepository gradeRepository;
    @Mock GradeTeachingRequestRepository gradeTeachingRequestRepository;
    @Mock ApplicationEventPublisher eventPublisher;
    @Mock DecisionSnapshotRecorder snapshotRecorder;

    private StudentTutorRequestService service;
    private UUID userId;
    private UUID tutorId;
    private UUID teachingRequestId;
    private UUID applicationId;

    @BeforeEach
    void setUp() {
        service = new StudentTutorRequestService(
                studentTutorRequestRepository,
                teachingRequestRepository,
                tutorRepository,
                Mappers.getMapper(StudentTutorRequestMapper.class),
                studentRepository,
                gradeRepository,
                gradeTeachingRequestRepository,
                eventPublisher,
                snapshotRecorder);
        userId = UUID.randomUUID();
        tutorId = UUID.randomUUID();
        teachingRequestId = UUID.randomUUID();
        applicationId = UUID.randomUUID();
        lenient().when(tutorRepository.findByUser_Id(userId)).thenReturn(Optional.of(tutor()));
    }

    @Test
    void acceptsPendingApplicationAndMovesTeachingRequestToMatchedWhenCapacityIsFilled() {
        TeachingRequest teachingRequest = teachingRequest(RequestStatus.OPEN);
        StudentTutorRequest application = application(teachingRequest, ApplicationStatus.PENDING);
        when(teachingRequestRepository.findByIdAndTutor_Id(teachingRequestId, tutorId))
                .thenReturn(Optional.of(teachingRequest));
        when(studentTutorRequestRepository
                .findByIdAndTeachingRequest_Id(applicationId, teachingRequestId))
                .thenReturn(Optional.of(application));
        when(studentTutorRequestRepository.countByTeachingRequest_IdAndStatus(
                teachingRequestId, ApplicationStatus.ACCEPTED)).thenReturn(1L);
        when(teachingRequestRepository.saveAndFlush(teachingRequest)).thenReturn(teachingRequest);
        when(studentTutorRequestRepository.saveAndFlush(application)).thenReturn(application);

        var response = service.updateStatus(
                userId, teachingRequestId, applicationId, ApplicationStatus.ACCEPTED);

        assertThat(application.getStatus()).isEqualTo(ApplicationStatus.ACCEPTED);
        assertThat(application.getRespondedAt()).isNotNull();
        assertThat(teachingRequest.getStatus()).isEqualTo(RequestStatus.MATCHED);
        assertThat(response.nextStep()).isEqualTo("CONTRACT_SIGNING");
        verify(teachingRequestRepository).saveAndFlush(teachingRequest);
        verify(studentTutorRequestRepository).saveAndFlush(application);
        ArgumentCaptor<NotificationDomainEvent> captor = ArgumentCaptor.forClass(NotificationDomainEvent.class);
        verify(eventPublisher).publishEvent(captor.capture());
        assertThat(captor.getValue().eventType()).isEqualTo(NotificationEventType.STUDENT_REQUEST_ACCEPTED);
    }

    @Test
    void acceptsPendingApplicationAndKeepsTeachingRequestOpenWhenCapacityRemains() {
        TeachingRequest teachingRequest = teachingRequest(RequestStatus.OPEN);
        teachingRequest.setQuantity(2);
        StudentTutorRequest application = application(teachingRequest, ApplicationStatus.PENDING);
        when(teachingRequestRepository.findByIdAndTutor_Id(teachingRequestId, tutorId))
                .thenReturn(Optional.of(teachingRequest));
        when(studentTutorRequestRepository
                .findByIdAndTeachingRequest_Id(applicationId, teachingRequestId))
                .thenReturn(Optional.of(application));
        when(studentTutorRequestRepository.countByTeachingRequest_IdAndStatus(
                teachingRequestId, ApplicationStatus.ACCEPTED)).thenReturn(1L);
        when(studentTutorRequestRepository.saveAndFlush(application)).thenReturn(application);

        var response = service.updateStatus(
                userId, teachingRequestId, applicationId, ApplicationStatus.ACCEPTED);

        assertThat(application.getStatus()).isEqualTo(ApplicationStatus.ACCEPTED);
        assertThat(application.getRespondedAt()).isNotNull();
        assertThat(teachingRequest.getStatus()).isEqualTo(RequestStatus.OPEN);
        assertThat(response.nextStep()).isEqualTo("CONTRACT_SIGNING");
        verify(teachingRequestRepository, never()).saveAndFlush(any());
    }

    @Test
    void rejectsPendingApplicationWithoutChangingTeachingRequest() {
        TeachingRequest teachingRequest = teachingRequest(RequestStatus.OPEN);
        StudentTutorRequest application = application(teachingRequest, ApplicationStatus.PENDING);
        when(teachingRequestRepository.findByIdAndTutor_Id(teachingRequestId, tutorId))
                .thenReturn(Optional.of(teachingRequest));
        when(studentTutorRequestRepository
                .findByIdAndTeachingRequest_Id(applicationId, teachingRequestId))
                .thenReturn(Optional.of(application));
        when(studentTutorRequestRepository.saveAndFlush(application)).thenReturn(application);

        service.updateStatus(userId, teachingRequestId, applicationId, ApplicationStatus.REJECTED);

        assertThat(application.getStatus()).isEqualTo(ApplicationStatus.REJECTED);
        assertThat(application.getRespondedAt()).isNotNull();
        assertThat(teachingRequest.getStatus()).isEqualTo(RequestStatus.OPEN);
        verify(teachingRequestRepository, never()).saveAndFlush(any());
        ArgumentCaptor<NotificationDomainEvent> captor = ArgumentCaptor.forClass(NotificationDomainEvent.class);
        verify(eventPublisher).publishEvent(captor.capture());
        assertThat(captor.getValue().eventType()).isEqualTo(NotificationEventType.STUDENT_REQUEST_REJECTED);
    }

    @Test
    void allowsRejectingAcceptedApplicationBeforeContractSigning() {
        TeachingRequest teachingRequest = teachingRequest(RequestStatus.OPEN);
        StudentTutorRequest application = application(teachingRequest, ApplicationStatus.ACCEPTED);
        when(teachingRequestRepository.findByIdAndTutor_Id(teachingRequestId, tutorId))
                .thenReturn(Optional.of(teachingRequest));
        when(studentTutorRequestRepository
                .findByIdAndTeachingRequest_Id(applicationId, teachingRequestId))
                .thenReturn(Optional.of(application));
        when(studentTutorRequestRepository.saveAndFlush(application)).thenReturn(application);

        service.updateStatus(userId, teachingRequestId, applicationId, ApplicationStatus.REJECTED);

        assertThat(application.getStatus()).isEqualTo(ApplicationStatus.REJECTED);
    }

    @Test
    void requestsContactOnceAndKeepsThePhonePrivateWhilePending() {
        TeachingRequest teachingRequest = teachingRequest(RequestStatus.OPEN);
        StudentTutorRequest application = application(teachingRequest, ApplicationStatus.PENDING);
        application.getStudent().getUser().setPhone("0901234567");
        application.setPreferredSchedule("Thứ Hai, 19:00–20:30");
        application.setMessage("Em muốn ôn phần điện học.");
        when(teachingRequestRepository.findByIdAndTutor_Id(teachingRequestId, tutorId))
                .thenReturn(Optional.of(teachingRequest));
        when(studentTutorRequestRepository.findLockedById(applicationId)).thenReturn(Optional.of(application));

        var response = service.requestContact(userId, teachingRequestId, applicationId);

        assertThat(response.contactShareStatus()).isEqualTo(ContactShareStatus.PENDING);
        assertThat(response.studentContactUrl()).isNull();
        assertThat(response.studentFirstName()).isEqualTo("Huyền");
        assertThat(response.studentLastName()).isEqualTo("Đặng Thị");
        assertThat(response.studentEmail()).isEqualTo("student@example.com");
        assertThat(response.gradeName()).isEqualTo("Grade 9");
        assertThat(response.preferredSchedule()).isEqualTo("Thứ Hai, 19:00–20:30");
        assertThat(response.message()).isEqualTo("Em muốn ôn phần điện học.");
        assertThat(application.getStatus()).isEqualTo(ApplicationStatus.PENDING);
        assertThatThrownBy(() -> service.requestContact(userId, teachingRequestId, applicationId))
                .isInstanceOf(ApiException.class);
        ArgumentCaptor<NotificationDomainEvent> event = ArgumentCaptor.forClass(NotificationDomainEvent.class);
        verify(eventPublisher).publishEvent(event.capture());
        assertThat(event.getValue().recipientUserId()).isEqualTo(application.getStudent().getUser().getId());
        assertThat(event.getValue().referenceId()).isEqualTo(applicationId.toString());
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void savesOneResponseAndOnlySharesTheLinkOnApproval(boolean approve) {
        StudentTutorRequest application = application(teachingRequest(RequestStatus.MATCHED), ApplicationStatus.CONNECTED);
        application.setContactShareStatus(ContactShareStatus.PENDING);
        application.setContactShareRequestedAt(java.time.LocalDateTime.now());
        Student student = application.getStudent();
        student.getUser().setPhone("090 123 4567");
        UUID studentUserId = student.getUser().getId();
        when(studentRepository.findByUser_Id(studentUserId)).thenReturn(Optional.of(student));
        when(studentTutorRequestRepository.findLockedById(applicationId)).thenReturn(Optional.of(application));

        var response = service.respondToContactRequest(studentUserId, applicationId, approve);

        assertThat(response.contactShareStatus()).isEqualTo(
                approve ? ContactShareStatus.APPROVED : ContactShareStatus.REJECTED);
        assertThat(response.status()).isEqualTo(ApplicationStatus.CONNECTED);
        assertThat(response.teachingRequestTitle()).isEqualTo("Find students");
        assertThat(response.tutorFirstName()).isEqualTo("Khánh Vân");
        assertThat(response.gradeName()).isEqualTo("Grade 9");
        assertThat(Mappers.getMapper(StudentTutorRequestMapper.class).toResponse(application).studentContactUrl())
                .isEqualTo(approve ? "https://zalo.me/0901234567" : null);
        assertThatThrownBy(() -> service.respondToContactRequest(studentUserId, applicationId, !approve))
                .isInstanceOf(ApiException.class);
        ArgumentCaptor<NotificationDomainEvent> event = ArgumentCaptor.forClass(NotificationDomainEvent.class);
        verify(eventPublisher).publishEvent(event.capture());
        assertThat(event.getValue().recipientUserId()).isEqualTo(userId);
        assertThat(event.getValue().referenceId()).isEqualTo(teachingRequestId + ":" + applicationId);
        assertThat(event.getValue().eventType()).isEqualTo(
                approve ? NotificationEventType.CONTACT_SHARE_APPROVED : NotificationEventType.CONTACT_SHARE_REJECTED);
    }

    @Test
    void doesNotShareOrNotifyWhenTheWrongStudentRespondsOrTheOwnerHasNoPhone() {
        StudentTutorRequest application = application(teachingRequest(RequestStatus.OPEN), ApplicationStatus.PENDING);
        application.setContactShareStatus(ContactShareStatus.PENDING);
        Student owner = application.getStudent();
        Student outsider = Student.builder().build();
        outsider.setId(UUID.randomUUID());
        UUID outsiderUserId = UUID.randomUUID();
        when(studentRepository.findByUser_Id(outsiderUserId)).thenReturn(Optional.of(outsider));
        when(studentRepository.findByUser_Id(owner.getUser().getId())).thenReturn(Optional.of(owner));
        when(studentTutorRequestRepository.findLockedById(applicationId)).thenReturn(Optional.of(application));

        assertThatThrownBy(() -> service.respondToContactRequest(outsiderUserId, applicationId, true))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> service.respondToContactRequest(owner.getUser().getId(), applicationId, true))
                .isInstanceOf(ApiException.class);
        assertThat(application.getContactShareStatus()).isEqualTo(ContactShareStatus.PENDING);
        verify(studentTutorRequestRepository, never()).saveAndFlush(any());
        verify(eventPublisher, never()).publishEvent(any(NotificationDomainEvent.class));
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void studentCanRequestTutorContactIndependentlyOfTheOppositeDirection(boolean approve) {
        TeachingRequest teachingRequest = teachingRequest(RequestStatus.OPEN);
        StudentTutorRequest application = application(teachingRequest, ApplicationStatus.PENDING);
        application.setContactShareStatus(ContactShareStatus.PENDING);
        UUID studentUserId = application.getStudent().getUser().getId();
        when(studentRepository.findByUser_Id(studentUserId)).thenReturn(Optional.of(application.getStudent()));
        when(studentTutorRequestRepository.findLockedById(applicationId)).thenReturn(Optional.of(application));
        when(teachingRequestRepository.findByIdAndTutor_Id(teachingRequestId, tutorId))
                .thenReturn(Optional.of(teachingRequest));

        var pending = service.requestTutorContact(studentUserId, applicationId);
        assertThat(pending.tutorContactShareStatus()).isEqualTo(ContactShareStatus.PENDING);
        assertThat(pending.tutorContactUrl()).isNull();
        assertThatThrownBy(() -> service.requestTutorContact(studentUserId, applicationId))
                .isInstanceOf(ApiException.class);

        service.respondToTutorContact(userId, teachingRequestId, applicationId, approve);
        assertThatThrownBy(() -> service.respondToTutorContact(userId, teachingRequestId, applicationId, !approve))
                .isInstanceOf(ApiException.class);
        assertThat(application.getContactShareStatus()).isEqualTo(ContactShareStatus.PENDING);
        assertThat(application.getStatus()).isEqualTo(ApplicationStatus.PENDING);
        var visible = Mappers.getMapper(StudentTutorRequestMapper.class).toMineResponse(application);
        assertThat(visible.tutorContactUrl()).isEqualTo(approve ? "https://zalo.me/0909876543" : null);

        ArgumentCaptor<NotificationDomainEvent> events = ArgumentCaptor.forClass(NotificationDomainEvent.class);
        verify(eventPublisher, org.mockito.Mockito.times(2)).publishEvent(events.capture());
        assertThat(events.getAllValues().getFirst().recipientUserId()).isEqualTo(userId);
        assertThat(events.getAllValues().getFirst().referenceId()).isEqualTo(teachingRequestId + ":" + applicationId);
        assertThat(events.getAllValues().getLast().recipientUserId()).isEqualTo(studentUserId);
        assertThat(events.getAllValues().getLast().referenceId()).isEqualTo(applicationId.toString());
        assertThat(events.getAllValues().getLast().eventType()).isEqualTo(
                approve ? NotificationEventType.CONTACT_SHARE_APPROVED : NotificationEventType.CONTACT_SHARE_REJECTED);
    }

    private Tutor tutor() {
        User user = User.builder().firstName("Khánh Vân").phone("0909876543").build();
        user.setId(userId);
        Tutor tutor = Tutor.builder().user(user).build();
        tutor.setId(tutorId);
        return tutor;
    }

    private TeachingRequest teachingRequest(RequestStatus status) {
        TeachingRequest request = TeachingRequest.builder()
                .tutor(tutor())
                .title("Find students")
                .quantity(1)
                .teachingMode(TeachingMode.ONLINE)
                .status(status)
                .build();
        request.setId(teachingRequestId);
        return request;
    }

    private StudentTutorRequest application(TeachingRequest teachingRequest, ApplicationStatus status) {
        User user = User.builder().firstName("Huyền").lastName("Đặng Thị").email("student@example.com").build();
        user.setId(UUID.randomUUID());
        Student student = Student.builder().user(user).build();
        student.setId(UUID.randomUUID());
        Grade grade = Grade.builder().name("Grade 9").build();
        grade.setId(UUID.randomUUID());
        StudentTutorRequest application = StudentTutorRequest.builder()
                .student(student)
                .grade(grade)
                .teachingRequest(teachingRequest)
                .status(status)
                .build();
        application.setId(applicationId);
        return application;
    }
}
