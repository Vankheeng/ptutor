"""Add a synthetic receiving bank account to the local video-demo tutor.

Run from the repository root with the same .env encryption key as the backend.
This script only accepts the isolated seeded demo database and is idempotent.
"""

from __future__ import annotations

import subprocess

import seed


DATABASE = "ptutor_app_seeded"
ORIGINAL_TUTOR_EMAIL = "nguyenthiminhanh1996@gmail.com"
TUTOR_EMAIL = "lethihaiyen2004hn@gmail.com"
ACCOUNT_NUMBER = "970000001996"  # Synthetic local-demo number; never used for a transfer.


def main() -> None:
    encrypted = seed.encrypted_account(ACCOUNT_NUMBER, seed.bank_key())
    sql = f"""
        UPDATE users SET email = {seed.q(TUTOR_EMAIL)}, updated_at = CURRENT_TIMESTAMP
        WHERE email = {seed.q(ORIGINAL_TUTOR_EMAIL)}
          AND NOT EXISTS (SELECT 1 FROM users WHERE email = {seed.q(TUTOR_EMAIL)});
        UPDATE users SET first_name = 'Lê Thị', last_name = 'Hải Yến',
            updated_at = CURRENT_TIMESTAMP WHERE email = {seed.q(TUTOR_EMAIL)};
        UPDATE bank_accounts SET account_holder_name = 'LE THI HAI YEN'
        WHERE user_id = (SELECT id FROM users WHERE email = {seed.q(TUTOR_EMAIL)});
        INSERT INTO bank_accounts
            (id, user_id, bank_code, bank_name, encrypted_account_number,
             account_number_last_four, account_holder_name)
        SELECT gen_random_uuid(), u.id, 'VCB', 'Vietcombank',
               {seed.q(encrypted)}, {seed.q(ACCOUNT_NUMBER[-4:])}, 'LE THI HAI YEN'
        FROM users u WHERE u.email = {seed.q(TUTOR_EMAIL)} AND u.status = 'ACTIVE'
        ON CONFLICT (user_id) DO NOTHING;
    """
    subprocess.run(
        ["docker", "exec", "-i", "ptutor-postgres", "psql", "-X", "-q", "-v", "ON_ERROR_STOP=1",
         "-U", "postgres", "-d", DATABASE],
        input=sql, text=True, encoding="utf-8", check=True, capture_output=True,
    )
    print("Video-demo tutor receiving account ready (VCB, ending 1996).")


if __name__ == "__main__":
    main()
