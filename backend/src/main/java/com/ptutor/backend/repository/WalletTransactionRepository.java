package com.ptutor.backend.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import com.ptutor.backend.entity.WalletTransaction;
import com.ptutor.backend.entity.enums.ReferenceType;
import com.ptutor.backend.entity.enums.WalletTransactionPurpose;
import com.ptutor.backend.entity.enums.WalletTransactionStatus;

public interface WalletTransactionRepository
        extends JpaRepository<WalletTransaction, UUID>, JpaSpecificationExecutor<WalletTransaction> {

    List<WalletTransaction> findAllByWallet_User_IdOrderByCreatedAtDesc(UUID userId);

    Optional<WalletTransaction> findByIdAndWallet_User_Id(UUID id, UUID userId);

    Optional<WalletTransaction> findByWallet_IdAndIdempotencyKey(UUID walletId, String idempotencyKey);

    Optional<WalletTransaction> findByWallet_User_IdAndIdempotencyKey(UUID userId, String idempotencyKey);

    Optional<WalletTransaction> findFirstByReferenceTypeAndReferenceIdAndPurposeAndTransactionTypeAndStatusOrderByCreatedAtDesc(
            ReferenceType referenceType, UUID referenceId, WalletTransactionPurpose purpose,
            com.ptutor.backend.entity.enums.WalletTransactionType transactionType, WalletTransactionStatus status);
}
