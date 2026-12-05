package com.ptutor.backend.entity;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import org.hibernate.annotations.SQLDelete;
import org.hibernate.annotations.DynamicUpdate;
import org.hibernate.annotations.SQLRestriction;

import jakarta.persistence.Column;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;
import lombok.experimental.NonFinal;

import com.ptutor.backend.entity.enums.ApplicationStatus;
import com.ptutor.backend.entity.enums.ContactShareStatus;
import com.ptutor.backend.entity.enums.LearningMode;

@Entity
@Table(name = "student_tutor_requests")
@DynamicUpdate
@SQLDelete(sql = "UPDATE student_tutor_requests SET deleted_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
@SQLRestriction("deleted_at IS NULL")
@Getter
@Setter
@Builder
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
@NoArgsConstructor
@AllArgsConstructor
@NonFinal
public class StudentTutorRequest extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id", nullable = false)
    @NonFinal
    private Student student;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "grade_id", nullable = false)
    @NonFinal
    private Grade grade;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "teaching_request_id", nullable = false)
    @NonFinal
    private TeachingRequest teachingRequest;

    @Column(name = "proposed_price", precision = 15, scale = 2)
    @NonFinal
    private BigDecimal proposedPrice;

    @Column(name = "learning_mode", nullable = false, length = 30)
    @NonFinal
    @Enumerated(EnumType.STRING)
    private LearningMode learningMode;

    @Column(name = "preferred_schedule", length = 500)
    @NonFinal
    private String preferredSchedule;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "preferred_province_id")
    @NonFinal
    private Province preferredProvince;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "preferred_district_id")
    @NonFinal
    private District preferredDistrict;

    @Column(name = "detail_address", length = 255)
    @NonFinal
    private String detailAddress;

    @Column(name = "message", columnDefinition = "text")
    @NonFinal
    private String message;

    @Column(name = "status", nullable = false, length = 30)
    @NonFinal
    @Enumerated(EnumType.STRING)
    private ApplicationStatus status;

    @Column(name = "responded_at")
    @NonFinal
    private LocalDateTime respondedAt;

    @Column(name = "contact_share_status", length = 30)
    @Enumerated(EnumType.STRING)
    @NonFinal
    private ContactShareStatus contactShareStatus;

    @Column(name = "contact_share_requested_at")
    @NonFinal
    private LocalDateTime contactShareRequestedAt;

    @Column(name = "contact_share_responded_at")
    @NonFinal
    private LocalDateTime contactShareRespondedAt;

    @Column(name = "tutor_contact_share_status", length = 30)
    @Enumerated(EnumType.STRING)
    @NonFinal
    private ContactShareStatus tutorContactShareStatus;

    @Column(name = "tutor_contact_share_requested_at")
    @NonFinal
    private LocalDateTime tutorContactShareRequestedAt;
}
