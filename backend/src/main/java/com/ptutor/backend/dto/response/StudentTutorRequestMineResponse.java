package com.ptutor.backend.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

import com.ptutor.backend.entity.enums.ApplicationStatus;
import com.ptutor.backend.entity.enums.ContactShareStatus;
import com.ptutor.backend.entity.enums.LearningMode;
import com.ptutor.backend.entity.enums.RequestStatus;

public record StudentTutorRequestMineResponse(
        UUID id,
        UUID teachingRequestId,
        String teachingRequestTitle,
        RequestStatus teachingRequestStatus,
        UUID subjectId,
        String subjectName,
        String customSubjectName,
        UUID tutorId,
        String tutorFirstName,
        String tutorLastName,
        String tutorEmail,
        UUID gradeId,
        String gradeName,
        BigDecimal proposedPrice,
        LearningMode learningMode,
        String preferredSchedule,
        UUID preferredProvinceId,
        String preferredProvinceName,
        UUID preferredDistrictId,
        String preferredDistrictName,
        String detailAddress,
        String message,
        ApplicationStatus status,
        ContactShareStatus contactShareStatus,
        ContactShareStatus tutorContactShareStatus,
        String tutorContactUrl,
        String nextStep,
        LocalDateTime createdAt,
        LocalDateTime updatedAt) {
}
