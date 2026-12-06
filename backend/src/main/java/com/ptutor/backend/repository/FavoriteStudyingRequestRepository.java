package com.ptutor.backend.repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.ptutor.backend.entity.FavoriteStudyingRequest;

public interface FavoriteStudyingRequestRepository extends JpaRepository<FavoriteStudyingRequest, UUID> {

    @Modifying(flushAutomatically = true)
    @Query(value = """
            INSERT INTO favorite_studying_requests
                (id, tutor_id, studying_request_id, created_at, updated_at)
            VALUES (:id, :tutorId, :requestId, :now, :now)
            ON CONFLICT (tutor_id, studying_request_id) DO UPDATE
              SET deleted_at = NULL, updated_at = :now
            """, nativeQuery = true)
    int addOrRestore(@Param("id") UUID id, @Param("tutorId") UUID tutorId,
            @Param("requestId") UUID requestId, @Param("now") LocalDateTime now);

    @Modifying(flushAutomatically = true)
    @Query(value = """
            UPDATE favorite_studying_requests SET deleted_at = :now, updated_at = :now
            WHERE tutor_id = :tutorId AND studying_request_id = :requestId AND deleted_at IS NULL
            """, nativeQuery = true)
    int remove(@Param("tutorId") UUID tutorId, @Param("requestId") UUID requestId,
            @Param("now") LocalDateTime now);

    @Query("select favorite.studyingRequest.id from FavoriteStudyingRequest favorite "
            + "where favorite.tutor.user.id = :userId")
    List<UUID> findRequestIdsByTutorUserId(@Param("userId") UUID userId);

    List<FavoriteStudyingRequest> findAllByTutor_User_IdOrderByUpdatedAtDesc(UUID userId);
}
