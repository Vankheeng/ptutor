package com.ptutor.backend.service;

import java.util.Comparator;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.ptutor.backend.exception.ApiException;
import com.ptutor.backend.repository.UserRepository;
import org.springframework.http.HttpStatus;

/** Serializes schedule checks and writes for contracts sharing either participant. */
@Service
public class ParticipantScheduleLockService {

    private final UserRepository userRepository;

    public ParticipantScheduleLockService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Transactional
    public void lockParticipants(UUID studentUserId, UUID tutorUserId) {
        List<UUID> participantIds = java.util.stream.Stream.of(studentUserId, tutorUserId)
                .filter(java.util.Objects::nonNull)
                .distinct()
                .sorted(Comparator.comparing(UUID::toString))
                .toList();

        for (UUID participantId : participantIds) {
            userRepository.findByIdForUpdate(participantId)
                    .orElseThrow(() -> new ApiException(
                            HttpStatus.NOT_FOUND,
                            "USER_NOT_FOUND",
                            "A contract participant could not be found"));
        }
    }
}
