ALTER TABLE wallet_transactions
    DROP CONSTRAINT IF EXISTS ck_wallet_transactions_purpose;

ALTER TABLE wallet_transactions
    DROP CONSTRAINT IF EXISTS ck_wallet_transactions_type_purpose;

ALTER TABLE wallet_transactions
    ADD CONSTRAINT ck_wallet_transactions_purpose CHECK (
        purpose IN (
            'TOP_UP', 'TUTOR_EARNING', 'CONTRACT_REFUND', 'TEACHING_REQUEST_REFUND',
            'STUDYING_REQUEST_REFUND', 'WITHDRAWAL_REVERSAL', 'TUITION_PAYMENT',
            'STUDYING_REQUEST_FEE', 'TEACHING_REQUEST_FEE', 'PAYMENT_OVERCHARGE_REFUND', 'WITHDRAWAL'
        )
    ),
    ADD CONSTRAINT ck_wallet_transactions_type_purpose CHECK (
        (transaction_type = 'CREDIT' AND purpose IN (
            'TOP_UP', 'TUTOR_EARNING', 'CONTRACT_REFUND', 'TEACHING_REQUEST_REFUND',
            'STUDYING_REQUEST_REFUND', 'WITHDRAWAL_REVERSAL', 'PAYMENT_OVERCHARGE_REFUND'
        ))
        OR
        (transaction_type = 'DEBIT' AND purpose IN (
            'TUITION_PAYMENT', 'STUDYING_REQUEST_FEE', 'TEACHING_REQUEST_FEE', 'WITHDRAWAL'
        ))
    );
