package com.ptutor.backend.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

import com.ptutor.backend.entity.enums.ApplicationStatus;
import com.ptutor.backend.entity.enums.ContactShareStatus;
import com.ptutor.backend.entity.enums.RequestStatus;
import com.ptutor.backend.entity.enums.TeachingMode;

public record TutorStudentRequestResponse(
        UUID id,
        UUID tutorId,
        String tutorFirstName,
        String tutorLastName,
        String tutorEmail,
        ContactShareStatus contactShareStatus,
        ContactShareStatus studentContactShareStatus,
        String studentContactUrl,
        UUID studyingRequestId,
        String studyingRequestTitle,
        UUID studentId,
        String studentFirstName,
        String studentLastName,
        RequestStatus studyingRequestStatus,
        LocalDateTime studyingRequestCreatedAt,
        UUID subjectId,
        String subjectName,
        UUID gradeId,
        String gradeName,
        BigDecimal proposedPrice,
        TeachingMode teachingMode,
        String preferredSchedule,
        UUID preferredProvinceId,
        String preferredProvinceName,
        UUID preferredDistrictId,
        String preferredDistrictName,
        String message,
        ApplicationStatus status,
        String nextStep,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        LocalDateTime acceptedAt) {
}
