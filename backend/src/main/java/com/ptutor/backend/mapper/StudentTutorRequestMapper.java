package com.ptutor.backend.mapper;

import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.Named;

import com.ptutor.backend.dto.response.StudentTutorRequestResponse;
import com.ptutor.backend.dto.response.StudentTutorRequestMineResponse;
import com.ptutor.backend.entity.StudentTutorRequest;
import com.ptutor.backend.entity.enums.ContactShareStatus;

@Mapper(componentModel = "spring")
public interface StudentTutorRequestMapper {

    @Mapping(target = "contractId", ignore = true)
    @Mapping(target = "previousContractId", ignore = true)
    @Mapping(target = "previousContractStatus", ignore = true)

    @Mapping(target = "studentId", source = "student.id")
    @Mapping(target = "studentFirstName", source = "student.user.firstName")
    @Mapping(target = "studentLastName", source = "student.user.lastName")
    @Mapping(target = "studentEmail", source = "student.user.email")
    @Mapping(target = "studentContactUrl", expression = "java(contactUrl(request))")
    @Mapping(target = "gradeId", source = "grade.id")
    @Mapping(target = "gradeName", source = "grade.name")
    @Mapping(target = "teachingRequestId", source = "teachingRequest.id")
    @Mapping(target = "preferredProvinceId", source = "preferredProvince.id")
    @Mapping(target = "preferredProvinceName", source = "preferredProvince.name")
    @Mapping(target = "preferredDistrictId", source = "preferredDistrict.id")
    @Mapping(target = "preferredDistrictName", source = "preferredDistrict.name")
    @Mapping(target = "detailAddress", source = "detailAddress")
    @Mapping(
            target = "nextStep",
            expression = "java(request.getStatus() == com.ptutor.backend.entity.enums.ApplicationStatus.ACCEPTED ? \"CONTRACT_SIGNING\" : null)")
    StudentTutorRequestResponse toResponse(StudentTutorRequest request);

    @Mapping(target = "teachingRequestId", source = "teachingRequest.id")
    @Mapping(target = "teachingRequestTitle", source = "teachingRequest.title")
    @Mapping(target = "teachingRequestStatus", source = "teachingRequest.status")
    @Mapping(target = "subjectId", source = "teachingRequest.subject.id")
    @Mapping(target = "subjectName", source = "teachingRequest.subject.name")
    @Mapping(target = "customSubjectName", source = "teachingRequest.customSubjectName")
    @Mapping(target = "tutorId", source = "teachingRequest.tutor.id")
    @Mapping(target = "tutorFirstName", source = "teachingRequest.tutor.user.firstName")
    @Mapping(target = "tutorLastName", source = "teachingRequest.tutor.user.lastName")
    @Mapping(target = "tutorEmail", source = "teachingRequest.tutor.user.email")
    @Mapping(target = "gradeId", source = "grade.id")
    @Mapping(target = "gradeName", source = "grade.name")
    @Mapping(target = "preferredProvinceId", source = "preferredProvince.id")
    @Mapping(target = "preferredProvinceName", source = "preferredProvince.name")
    @Mapping(target = "preferredDistrictId", source = "preferredDistrict.id")
    @Mapping(target = "preferredDistrictName", source = "preferredDistrict.name")
    @Mapping(target = "detailAddress", source = "detailAddress")
    @Mapping(
            target = "nextStep",
            expression = "java(request.getStatus() == com.ptutor.backend.entity.enums.ApplicationStatus.ACCEPTED ? \"CONTRACT_SIGNING\" : null)")
    @Mapping(target = "tutorContactUrl", expression = "java(tutorContactUrl(request))")
    StudentTutorRequestMineResponse toMineResponse(StudentTutorRequest request);

    default String tutorContactUrl(StudentTutorRequest request) {
        if (request.getTutorContactShareStatus() != ContactShareStatus.APPROVED) return null;
        return zaloUrl(request.getTeachingRequest().getTutor().getUser().getPhone());
    }

    default String contactUrl(StudentTutorRequest request) {
        if (request.getContactShareStatus() != ContactShareStatus.APPROVED) return null;
        return zaloUrl(request.getStudent().getUser().getPhone());
    }

    // Keep MapStruct from applying this conversion to ordinary String fields.
    @Named("phoneToZaloUrl")
    static String zaloUrl(String phone) {
        if (phone == null) return null;
        String digits = phone.replaceAll("\\D", "");
        return digits.isEmpty() ? null : "https://zalo.me/" + digits;
    }
}
