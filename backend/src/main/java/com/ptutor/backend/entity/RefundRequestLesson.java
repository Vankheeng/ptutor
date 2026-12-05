package com.ptutor.backend.entity;

import com.ptutor.backend.entity.enums.LessonOutcome;
import java.util.UUID;

import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import lombok.experimental.FieldDefaults;
import lombok.experimental.NonFinal;

/** In-memory compatibility view for the former refund_request_lessons table. */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = false)
public class RefundRequestLesson {
    UUID id;
    RefundRequest refundRequest;
    Lesson lesson;
    LessonOutcome claimedOutcome;
    Integer missedMinutes;
    LessonOutcome tutorPosition;
    LessonOutcome decision;
}
