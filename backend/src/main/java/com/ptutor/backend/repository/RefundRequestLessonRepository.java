package com.ptutor.backend.repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

import com.ptutor.backend.entity.RefundRequestLesson;
import com.ptutor.backend.entity.enums.RefundRequestStatus;

/**
 * Source-compatibility contract for the pre-v60 refund-request tests.
 *
 * Refund requests now point directly to one lesson, so this is intentionally
 * not a Spring Data repository and does not create or map a database table.
 */
public interface RefundRequestLessonRepository {

    boolean existsByLesson_IdAndRefundRequest_StatusIn(UUID lessonId, Collection<RefundRequestStatus> statuses);

    List<UUID> findHeldLessonIds(Collection<UUID> requestIds, Collection<RefundRequestStatus> statuses);

    List<RefundRequestLesson> findAllByRefundRequest_IdOrderByLesson_DateAscLesson_StartTimeAsc(UUID requestId);

    <S extends RefundRequestLesson> List<S> saveAll(Iterable<S> entities);
}
