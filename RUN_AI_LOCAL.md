# Chạy PTutor với dữ liệu kiểm thử và AI

Hướng dẫn này dành cho nhánh `feat/realistic-test-data`. Compose chạy PostgreSQL, backend, frontend, assistant-service và ai-service trong cùng project. Backend và chatbot dùng database `ptutor_app_seeded`; database khác đang có trong PostgreSQL không bị thay đổi.

## Chuẩn bị

1. Pull nhánh `feat/realistic-test-data`.
2. Tạo `.env` ở gốc repo với `POSTGRES_PASSWORD`, `JWT_SECRET`, `CITIZEN_ID_ENCRYPTION_KEY`, `BANK_ACCOUNT_ENCRYPTION_KEY`, `ASSISTANT_INTERNAL_TOKEN`, `AI_INTERNAL_TOKEN`, `OPENAI_API_KEY`, `ASSISTANT_LLM_MODEL` và `VNPAY_HASH_SECRET`. Khóa mã hóa phải khớp với khóa dùng khi tạo bản DB chia sẻ; không commit `.env`.
3. Chuẩn bị `ai-service/models/bge-m3/onnx/model_int8.onnx` và `ai-service/models/bge-m3/tokenizer.json`. Model files không nằm trong Git; `AI_AUTO_DOWNLOAD=false`.
4. Nhận riêng `ptutor_app_seeded_with_embeddings_bundle.zip` từ người cung cấp dữ liệu. File ZIP không nằm trong Git và chứa dump, manifest SHA-256 cùng hướng dẫn khôi phục.

## Khôi phục vào database mới

Chạy PowerShell tại gốc repo. Các lệnh giả định PostgreSQL của Compose có tên container `ptutor-postgres`. Nếu `ptutor_app_seeded` đã tồn tại, dừng lại để kiểm tra, không ghi đè.

```powershell
Expand-Archive .\ptutor_app_seeded_with_embeddings_bundle.zip -DestinationPath .\tmp\seeded-db -Force
$dump = '.\tmp\seeded-db\ptutor_app_seeded_with_embeddings.dump'
$manifest = Get-Content '.\tmp\seeded-db\ptutor_app_seeded_with_embeddings.json' -Raw | ConvertFrom-Json
$hash = (Get-FileHash $dump -Algorithm SHA256).Hash.ToLowerInvariant()
if ($hash -ne $manifest.sha256) { throw 'File dump không khớp SHA-256' }

docker compose -f docker-compose.yml -f docker-compose.local-assistant.yml --profile assistant up -d postgres
$exists = docker exec ptutor-postgres psql -X -A -t -U postgres -d postgres -c "SELECT 1 FROM pg_database WHERE datname='ptutor_app_seeded'"
if ($LASTEXITCODE -ne 0) { throw 'Không kiểm tra được PostgreSQL' }
if ($exists -match '1') { throw 'ptutor_app_seeded đã tồn tại; không khôi phục đè' }

docker exec ptutor-postgres createdb -U postgres ptutor_app_seeded
if ($LASTEXITCODE -ne 0) { throw 'Không tạo được database' }
docker cp $dump ptutor-postgres:/tmp/ptutor_app_seeded_with_embeddings.dump
if ($LASTEXITCODE -ne 0) { throw 'Không sao chép được dump' }
docker exec ptutor-postgres pg_restore -U postgres --no-owner --no-privileges -d ptutor_app_seeded /tmp/ptutor_app_seeded_with_embeddings.dump
if ($LASTEXITCODE -ne 0) { throw 'Khôi phục database thất bại' }
```

## Chạy ứng dụng

Build từ Dockerfile chính trong từng service và khởi động stack:

```powershell
docker compose -f docker-compose.yml -f docker-compose.local-assistant.yml --profile assistant up -d --build
```

Lần build đầu cần tải dependency từ Maven, npm và PyPI. Compose dùng volume PostgreSQL hiện có; không chạy `docker compose down -v` vì lệnh đó xóa volume. File override đã đặt backend và assistant-service cùng kết nối `ptutor_app_seeded`.

## Kiểm tra

```powershell
python scripts/realistic_data/check_finance.py --database ptutor_app_seeded
python scripts/realistic_data/check_search_coverage.py --database ptutor_app_seeded
python scripts/realistic_data/check_learning.py --database ptutor_app_seeded
```

Các dòng đối chiếu tài chính cần bằng `0`; độ phủ tìm kiếm cần báo `missing=0`. Mở giao diện tại `http://127.0.0.1:8089/`. API backend ở cổng `8091`, assistant-service ở `8103` và ai-service ở `8003`. Snapshot đã có embedding BGE-M3, không cần tạo lại từ đầu. Bốn mô hình tự học đang ở chế độ `SHADOW` và không tự kích hoạt vì lịch sử học là dữ liệu mô phỏng.
