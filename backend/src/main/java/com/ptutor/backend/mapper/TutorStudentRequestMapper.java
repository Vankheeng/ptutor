package com.ptutor.backend.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

import com.ptutor.backend.dto.response.StudentTutorOfferResponse;
import com.ptutor.backend.dto.response.TutorStudentRequestResponse;
import com.ptutor.backend.entity.TutorStudentRequest;
import com.ptutor.backend.entity.enums.ContactShareStatus;

@Mapper(componentModel = "spring")
public interface TutorStudentRequestMapper {

    @Mapping(target = "tutorId", source = "tutor.id")
    @Mapping(target = "tutorFirstName", source = "tutor.user.firstName")
    @Mapping(target = "tutorLastName", source = "tutor.user.lastName")
    @Mapping(target = "tutorEmail", source = "tutor.user.email")
    @Mapping(target = "contactShareStatus", source = "contactShareStatus")
    @Mapping(target = "studyingRequestId", source = "studyingRequest.id")
    @Mapping(target = "studyingRequestTitle", source = "studyingRequest.title")
    @Mapping(target = "studentId", source = "studyingRequest.student.id")
    @Mapping(target = "studentFirstName", source = "studyingRequest.student.user.firstName")
    @Mapping(target = "studentLastName", source = "studyingRequest.student.user.lastName")
    @Mapping(target = "studyingRequestStatus", source = "studyingRequest.status")
    @Mapping(target = "studyingRequestCreatedAt", source = "studyingRequest.createdAt")
    @Mapping(target = "subjectId", source = "studyingRequest.subject.id")
    @Mapping(target = "subjectName", source = "studyingRequest.subject.name")
    @Mapping(target = "gradeId", source = "grade.id")
    @Mapping(target = "gradeName", source = "grade.name")
    @Mapping(target = "preferredProvinceId", source = "preferredProvince.id")
    @Mapping(target = "preferredProvinceName", source = "preferredProvince.name")
    @Mapping(target = "preferredDistrictId", source = "preferredDistrict.id")
    @Mapping(target = "preferredDistrictName", source = "preferredDistrict.name")
    @Mapping(
            target = "nextStep",
            expression = "java(request.getStatus() == com.ptutor.backend.entity.enums.ApplicationStatus.ACCEPTED ? \"CONTRACT_SIGNING\" : null)")
    @Mapping(target = "studentContactUrl", expression = "java(studentContactUrl(request))")
    TutorStudentRequestResponse toResponse(TutorStudentRequest request);

    default String studentContactUrl(TutorStudentRequest request) {
        if (request.getStudentContactShareStatus() != ContactShareStatus.APPROVED) return null;
        return StudentTutorRequestMapper.zaloUrl(request.getStudyingRequest().getStudent().getUser().getPhone());
    }

    @Mapping(target = "tutorId", source = "tutor.id")
    @Mapping(target = "tutorFirstName", source = "tutor.user.firstName")
    @Mapping(target = "tutorLastName", source = "tutor.user.lastName")
    @Mapping(target = "tutorEmail", source = "tutor.user.email")
    @Mapping(target = "tutorPhone", ignore = true)
    @Mapping(target = "contactShareStatus", source = "contactShareStatus")
    @Mapping(
            target = "tutorContactUrl",
            expression = "java(contactUrl(request))")
    @Mapping(target = "studyingRequestId", source = "studyingRequest.id")
    @Mapping(target = "studyingRequestTitle", source = "studyingRequest.title")
    @Mapping(target = "studentId", source = "studyingRequest.student.id")
    @Mapping(target = "studentFirstName", source = "studyingRequest.student.user.firstName")
    @Mapping(target = "studentLastName", source = "studyingRequest.student.user.lastName")
    @Mapping(target = "studyingRequestStatus", source = "studyingRequest.status")
    @Mapping(target = "studyingRequestCreatedAt", source = "studyingRequest.createdAt")
    @Mapping(target = "subjectId", source = "studyingRequest.subject.id")
    @Mapping(target = "subjectName", source = "studyingRequest.subject.name")
    @Mapping(target = "gradeId", source = "grade.id")
    @Mapping(target = "gradeName", source = "grade.name")
    @Mapping(target = "preferredProvinceId", source = "preferredProvince.id")
    @Mapping(target = "preferredProvinceName", source = "preferredProvince.name")
    @Mapping(target = "preferredDistrictId", source = "preferredDistrict.id")
    @Mapping(target = "preferredDistrictName", source = "preferredDistrict.name")
    @Mapping(
            target = "nextStep",
            expression = "java(request.getStatus() == com.ptutor.backend.entity.enums.ApplicationStatus.ACCEPTED ? \"CONTRACT_SIGNING\" : null)")
    StudentTutorOfferResponse toStudentOfferResponse(TutorStudentRequest request);

    default String contactUrl(TutorStudentRequest request) {
        if (request == null || request.getContactShareStatus() != ContactShareStatus.APPROVED
                || request.getTutor() == null || request.getTutor().getUser() == null) {
            return null;
        }
        String phone = request.getTutor().getUser().getPhone();
        if (phone == null || phone.isBlank()) return null;
        String digits = phone.replaceAll("\\D", "");
        return digits.isBlank() ? null : "https://zalo.me/" + digits;
    }
}
