package com.ptutor.backend.service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ptutor.backend.dto.response.StudyingRequestSearchResponse;
import com.ptutor.backend.entity.FavoriteStudyingRequest;
import com.ptutor.backend.entity.enums.RequestStatus;
import com.ptutor.backend.exception.ApiException;
import com.ptutor.backend.mapper.StudyingRequestMapper;
import com.ptutor.backend.repository.FavoriteStudyingRequestRepository;
import com.ptutor.backend.repository.StudyingRequestRepository;
import com.ptutor.backend.repository.TutorRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class FavoriteStudyingRequestService {

    private final FavoriteStudyingRequestRepository favorites;
    private final StudyingRequestRepository studyingRequests;
    private final StudyingRequestMapper mapper;
    private final TutorRepository tutors;

    @Transactional(readOnly = true)
    public List<UUID> ids(UUID userId) {
        requireTutor(userId);
        return favorites.findRequestIdsByTutorUserId(userId);
    }

    @Transactional(readOnly = true)
    public List<StudyingRequestSearchResponse> openRequests(UUID userId) {
        requireTutor(userId);
        return favorites.findAllByTutor_User_IdOrderByUpdatedAtDesc(userId).stream()
                .map(FavoriteStudyingRequest::getStudyingRequest)
                .map(saved -> studyingRequests.findSearchableById(saved.getId(), RequestStatus.OPEN).orElse(null))
                .filter(Objects::nonNull)
                .map(request -> mapper.toSearchResponse(request, request.getAvailabilities().stream()
                        .map(mapper::toSearchAvailability).toList()))
                .toList();
    }

    @Transactional
    public void add(UUID userId, UUID requestId) {
        UUID tutorId = requireTutor(userId);
        if (studyingRequests.findSearchableById(requestId, RequestStatus.OPEN).isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "STUDYING_REQUEST_NOT_FOUND", "Studying request not found");
        }
        favorites.addOrRestore(UUID.randomUUID(), tutorId, requestId, LocalDateTime.now());
    }

    @Transactional
    public void remove(UUID userId, UUID requestId) {
        favorites.remove(requireTutor(userId), requestId, LocalDateTime.now());
    }

    private UUID requireTutor(UUID userId) {
        return tutors.findByUser_Id(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN, "TUTOR_PROFILE_REQUIRED",
                        "Only tutors can favorite studying requests"))
                .getId();
    }
}
