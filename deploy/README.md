# Hướng dẫn triển khai PTutor trên AWS

## 1. Tổng quan

PTutor được triển khai trên một EC2 Instance bằng Docker Compose.

| Thành phần | Vai trò |
|---|---|
| EC2 | Máy chủ chạy ứng dụng |
| Docker Compose | Quản lý các container |
| Nginx | Reverse Proxy, HTTP/HTTPS |
| Route 53 | Quản lý DNS |
| Elastic IP | Địa chỉ IP cố định |
| EBS | Lưu trữ PostgreSQL và AI Model |
| S3 | Lưu trữ tệp tải lên |
| IAM | Quản lý quyền truy cập |
| Parameter Store | Lưu trữ cấu hình và thông tin bí mật |
| Certbot | Cấp và gia hạn chứng chỉ TLS |

**Thứ tự triển khai:**

Chuẩn bị → EC2 → Docker & EBS → S3 & Environment
→ DNS & TLS → Khởi động dịch vụ → Nghiệm thu → Bảo trì.

## 2. Chuẩn bị triển khai

### 2.1. Kiểm tra mã nguồn

- Repository: `Vankheeng/ptutor`.
- Nhánh: `feat/deploy`.
- File Docker Compose: `docker-compose.aws.yml`.
- Thư mục triển khai: `deploy/`.

Kiểm tra tại repository trên máy cá nhân:

```bash
git fetch origin feat/deploy
git ls-tree FETCH_HEAD -- docker-compose.aws.yml deploy
```

Nếu thiếu file cần thiết, dừng triển khai.

### 2.2. Chuẩn bị thông số

| Tham số | Mô tả |
|---|---|
| AWS Region | `ap-southeast-1` |
| Availability Zone | `ap-southeast-1a` |
| Tên miền | `ptittutor.com` |
| `<HOSTED_ZONE_ID>` | Route 53 Hosted Zone ID |
| `ptittutor-uploads` | Tên S3 Bucket |
| `<OPERATOR_IPV4>/32` | IP quản trị |
| `<ACME_EMAIL>` | Email đăng ký TLS |

Sử dụng database mới nếu không có snapshot đã duyệt.
Nếu sử dụng snapshot, chuẩn bị đúng khóa mã hóa của DB nguồn.

- [ ] Đã kiểm tra nhánh, tên miền, nguồn DB và tính năng demo.

## 3. Khởi tạo EC2

### 3.1. Tạo IAM Role

Truy cập **IAM → Roles → Create role**.

| Thuộc tính | Giá trị |
|---|---|
| Trusted entity | AWS service |
| Use case | EC2 |
| Role name | `ptutor-ec2` |
| Policy | `AmazonSSMManagedInstanceCore` nếu dùng SSM |

Quyền S3 và Route 53 được bổ sung ở các bước sau.

### 3.2. Tạo EC2 Instance

Truy cập **EC2 → Instances → Launch instances**. Mục **Instance type** nằm ngay dưới **Application and OS Images (Amazon Machine Image)**.

| Thuộc tính | Giá trị |
|---|---|
| Name | `ptutor` |
| AMI | Ubuntu Server 24.04 LTS |
| Architecture | x86_64 |
| Instance type | `t3.xlarge` |
| CPU | 4 vCPU |
| RAM | 16 GiB |
| Root volume | `gp3`, 60 GiB |
| Region | `ap-southeast-1` |
| Subnet | Có kết nối Internet, AZ `ap-southeast-1a` |
| IAM Role | `ptutor-ec2` |
| IMDSv2 | Required |
| Hop limit | 2 |

CPU và RAM là cấu hình khởi điểm, chưa đo tải thực tế.

### 3.3. Cấu hình Security Group

| Port | Dịch vụ | Inbound |
|---|---|---|
| 22 | SSH | IP quản trị nếu dùng SSH |
| 80 | HTTP | Đóng |
| 443 | HTTPS | Đóng |
| 5432 | PostgreSQL | Đóng |
| 8080 | Backend | Đóng |
| 8100 | Internal Service | Đóng |
| 8000 | Internal Service | Đóng |

Nếu dùng Session Manager, có thể để trống inbound rules.

### 3.4. Gắn Elastic IP và kết nối EC2

1. Vào **EC2 → Elastic IP addresses → Allocate**.
2. Chọn **Associate** với instance `ptutor`.
3. Lưu địa chỉ `<ELASTIC_IP>`.
4. Vào **Instances → Connect → Session Manager**.

Kiểm tra quyền quản trị:

```bash
sudo -v
```

Nếu không kết nối được, kiểm tra SSM Agent, IAM Role
và kết nối outbound tới SSM.

- [ ] Đã kết nối EC2 thành công.

## 4. Cài đặt Docker và source code

### 4.1. Cài đặt công cụ

Thực hiện trên EC2:

```bash
sudo apt-get update
sudo apt-get install -y git curl jq dnsutils
```

Cài Docker Engine và Docker Compose Plugin theo mục
**Install using the apt repository**:

https://docs.docker.com/engine/install/ubuntu/

Kiểm tra:

```bash
sudo docker version
sudo docker compose version
```

### 4.2. Clone repository

Nếu repository riêng tư, tạo SSH Key trên EC2:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/ptutor_deploy
```

Thêm public key tại **GitHub → Repository → Settings
→ Deploy keys**, không cấp quyền ghi.

Sau khi xác minh SSH fingerprint của GitHub,
thực hiện dưới tài khoản vận hành:

```bash
GIT_SSH_COMMAND="ssh -i $HOME/.ssh/ptutor_deploy -o IdentitiesOnly=yes" \
  git clone --branch feat/deploy --single-branch git@github.com:Vankheeng/ptutor.git "$HOME/ptutor"

cd "$HOME/ptutor"

git config core.sshCommand "ssh -i $HOME/.ssh/ptutor_deploy -o IdentitiesOnly=yes"

git branch --show-current
```

Repository công khai có thể clone qua HTTPS.

Sử dụng đường dẫn tuyệt đối của thư mục checkout
làm `<PTUTOR_DIR>`.

- [ ] Docker hoạt động và mã nguồn ở nhánh `feat/deploy`.

## 5. Cấu hình EBS

### 5.1. Tạo và gắn EBS Volume

Truy cập **EC2 → Volumes → Create volume**.

| Thuộc tính | Giá trị |
|---|---|
| Volume type | gp3 |
| Size | 40 GiB đối với DB mới |
| Availability Zone | `ap-southeast-1a`, cùng AZ với EC2 |
| Encryption | Enabled |
| Snapshot | Nếu phục hồi dữ liệu cũ |

Nếu dùng snapshot, dung lượng phải ít nhất bằng volume nguồn.

Chọn **Attach volume** vào `ptutor`.

### 5.2. Mount EBS

Kiểm tra thiết bị:

```bash
lsblk -o NAME,SERIAL,SIZE,FSTYPE,UUID,MOUNTPOINTS
sudo blkid
```

Chỉ format nếu đã xác nhận volume mới và trống:

```bash
sudo mkfs.ext4 '<EBS_DEVICE>'
```

> **Cảnh báo:** Không format volume đang chứa dữ liệu.

Thêm vào `/etc/fstab`:

```text
UUID=<EBS_UUID> /srv/ptutor-data <EBS_FSTYPE> defaults,nofail 0 2
```

Mount và kiểm tra:

```bash
sudo mkdir -p /srv/ptutor-data
sudo mount /srv/ptutor-data

findmnt --mountpoint /srv/ptutor-data \
  --output TARGET,SOURCE,FSTYPE,UUID

df -h / /srv/ptutor-data
```

Sau khi xác nhận đúng UUID, tạo các thư mục:

```bash
sudo mkdir -p /srv/ptutor-data/postgres
sudo mkdir -p /srv/ptutor-data/models
```

Nếu dùng snapshot, giữ đúng thư mục dữ liệu hiện có
và kiểm tra `PG_VERSION` là `17`.

### 5.3. Cấu hình Storage Environment

Tại thư mục repository:

```bash
sudo install -d -m 0700 /etc/ptutor

sudo install -m 0755 deploy/verify-ebs.sh \
  /usr/local/sbin/ptutor-verify-ebs
```

Tạo file `/etc/ptutor/storage.env`:

```dotenv
PTUTOR_EBS_MOUNT=/srv/ptutor-data
PTUTOR_EBS_UUID=<EBS_UUID>
PTUTOR_POSTGRES_DATA_DIR=/srv/ptutor-data/postgres
AI_MODEL_DIR=/srv/ptutor-data/models
```

File thuộc sở hữu `root`, quyền `0600`.

### 5.4. Cấu hình Docker phụ thuộc EBS

```bash
sudo systemctl edit docker.service
```

Thêm nội dung:

```ini
[Unit]
RequiresMountsFor=/srv/ptutor-data

[Service]
EnvironmentFile=/etc/ptutor/storage.env
ExecStartPre=/bin/sh /usr/local/sbin/ptutor-verify-ebs
```

Áp dụng cấu hình và reboot trước khi seed dữ liệu:

```bash
sudo systemctl daemon-reload
sudo systemctl restart docker
sudo reboot
```

Sau khi kết nối lại, kiểm tra:

```bash
findmnt --mountpoint /srv/ptutor-data
sudo systemctl is-active docker
```

Nếu có lỗi, kiểm tra `/etc/fstab` và log Docker:

```bash
sudo journalctl -u docker -n 80
```

- [ ] EBS mount đúng UUID và Docker trả về `active`.

## 6. Cấu hình S3 và biến môi trường

### 6.1. Tạo S3 Bucket

Truy cập **S3 → Buckets → Create bucket**.

| Thuộc tính | Giá trị |
|---|---|
| Bucket name | `ptittutor-uploads` |
| Region | `ap-southeast-1` |
| Block all public access | Enabled |
| Object Ownership | Bucket owner enforced |
| Encryption | SSE-S3 |

### 6.2. Cấp quyền S3

Truy cập **IAM → Roles → ptutor-ec2
→ Add permissions → Create inline policy**.

Cấp quyền `s3:GetObject` và `s3:PutObject`
cho các tài nguyên:

```text
arn:aws:s3:::ptittutor-uploads/certificates/*
arn:aws:s3:::ptittutor-uploads/complaints/*
arn:aws:s3:::ptittutor-uploads/refunds/*
```

Backend sử dụng quyền từ EC2 Instance Role.

### 6.3. Cấu hình Parameter Store

Truy cập **Systems Manager → Parameter Store
→ Create parameter**.

- Prefix: `/ptutor/aws/`.
- Thông tin bí mật: `SecureString`.
- Cấu hình thông thường: `String`.

### 6.4. Cấu hình Application Environment

Trong phiên quản trị riêng, tạo file `/etc/ptutor/app.env`
theo mẫu `.env.aws.example`.

Cấu hình khởi điểm cho DB mới và demo chưa bật chat:

```dotenv
# Database
POSTGRES_IMAGE=pgvector/pgvector:pg17
POSTGRES_DB=ptutor
POSTGRES_USER=ptutor
POSTGRES_PASSWORD=<DB_PASSWORD>
ASSISTANT_DATABASE_URL=postgresql+psycopg://ptutor:<URL_ENCODED_DB_PASSWORD>@postgres:5432/ptutor

# Application
PTUTOR_PUBLIC_HOSTNAME=ptittutor.com
PTUTOR_TLS_DIR=/etc/ptutor/tls
SPRING_PROFILES_ACTIVE=prod

# Security
JWT_SECRET=<JWT_SECRET>
CITIZEN_ID_ENCRYPTION_KEY=<CITIZEN_ID_ENCRYPTION_KEY>
BANK_ACCOUNT_ENCRYPTION_KEY=<BANK_ACCOUNT_ENCRYPTION_KEY>
ASSISTANT_INTERNAL_TOKEN=<ASSISTANT_INTERNAL_TOKEN>
AI_INTERNAL_TOKEN=<AI_INTERNAL_TOKEN>

# Assistant & AI
ASSISTANT_TOOLS_MODE=live
ASSISTANT_EMBEDDING_PROVIDER=ai-service
APP_ASSISTANT_ENABLED=false
VITE_ASSISTANT_ENABLED=false

# AWS S3
S3_BUCKET=ptittutor-uploads
S3_REGION=ap-southeast-1

# Payment
PAYMENT_STUDYING_REQUEST_FEE=100000
PAYMENT_TEACHING_REQUEST_FEE=50000
```

Phí học viên lấy theo mẫu repo. Phí gia sư lấy từ cấu hình
demo local, cần xác nhận trước khi demo thu phí.

Có thể pin `POSTGRES_IMAGE` theo digest sau khi chốt image.

### 6.5. Cấu hình tính năng tùy chọn

| Tính năng | Cấu hình |
|---|---|
| Email OTP | `MAIL_*` |
| Chatbot | Bật `APP_ASSISTANT_ENABLED` và `VITE_ASSISTANT_ENABLED` |
| LLM | `ASSISTANT_LLM_PROVIDER`, `ASSISTANT_LLM_MODEL`, `OPENAI_API_KEY` |
| LLM endpoint riêng | `OPENAI_BASE_URL` |
| VNPay | `VNPAY_*` |

Chỉ cấu hình các tính năng được sử dụng trong demo.

Giữ `VNPAY_*` trống nếu chưa có sandbox, IPN đã đăng ký
và route kết quả hợp lệ. Repo hiện chưa có `/payment-result`.

### 6.6. Kiểm tra bảo mật

```bash
sudo chown root:root /etc/ptutor/storage.env /etc/ptutor/app.env
sudo chmod 600 /etc/ptutor/storage.env /etc/ptutor/app.env

sudo stat -c '%a %U:%G %n' \
  /etc/ptutor/storage.env \
  /etc/ptutor/app.env
```

- Không lặp biến của `storage.env` trong `app.env`.
- Không đưa thông tin bí mật vào Git, shell history, log hoặc `VITE_*`.

- [ ] S3 Bucket riêng tư và hai file env có quyền `0600`.

## 7. Cấu hình DNS và HTTPS

### 7.1. Tạo DNS Record

Truy cập **Route 53 → Hosted zones → Create record**.

| Thuộc tính | Giá trị |
|---|---|
| Hosted zone | `ptittutor.com` |
| Record name | Để trống (`ptittutor.com`) |
| Record type | A |
| Alias | Off |
| Value | `<ELASTIC_IP>` |
| Routing policy | Simple routing |

Kiểm tra từ máy cá nhân:

```bash
nslookup ptittutor.com
```

### 7.2. Cấp quyền Route 53 cho Certbot

Bổ sung quyền cho IAM Role:

- `route53:ListHostedZones`.
- `route53:GetChange`.
- `route53:ChangeResourceRecordSets`.

Giới hạn quyền thay đổi DNS trên Hosted Zone đã chọn:

| Thuộc tính | Giá trị |
|---|---|
| Record name | `_acme-challenge.ptittutor.com` |
| Record type | TXT |
| Actions | UPSERT, DELETE |

Tham khảo:

- [Certbot DNS Route 53](https://certbot-dns-route53.readthedocs.io/en/stable/)
- [Route 53 IAM Conditions](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/specifying-conditions-route53.html)

### 7.3. Cấp chứng chỉ TLS

Thực hiện trên EC2 khi các cổng web vẫn đóng:

```bash
sudo apt-get install -y certbot python3-certbot-dns-route53

sudo certbot certonly --dns-route53 \
  --cert-name 'ptittutor.com' \
  -d 'ptittutor.com' \
  --email '<ACME_EMAIL>' \
  --agree-tos --non-interactive
```

Sao chép chứng chỉ cho Nginx:

```bash
sudo install -d -m 0700 /etc/ptutor/tls

sudo install -m 0644 \
  '/etc/letsencrypt/live/ptittutor.com/fullchain.pem' \
  /etc/ptutor/tls/fullchain.pem

sudo install -m 0600 \
  '/etc/letsencrypt/live/ptittutor.com/privkey.pem' \
  /etc/ptutor/tls/privkey.pem
```

Kiểm tra chứng chỉ:

```bash
sudo openssl x509 \
  -in /etc/ptutor/tls/fullchain.pem \
  -noout -checkhost 'ptittutor.com'
```

### 7.4. Cấu hình gia hạn tự động

```bash
sudo systemctl enable --now certbot.timer
sudo certbot renew --dry-run
```

Tạo deploy hook tại:

`/etc/letsencrypt/renewal-hooks/deploy/`

Hook có quyền `0750` và thực hiện:

1. Xác nhận đúng chứng chỉ được gia hạn.
2. Sao chép hai file từ `$RENEWED_LINEAGE` vào thư mục TLS.
3. Sử dụng helper `dc` ở mục 8 tại `<PTUTOR_DIR>`.
4. Kiểm tra và reload Nginx.

```bash
dc exec -T frontend nginx -t
dc exec -T frontend nginx -s reload
```

Kiểm thử hook sau khi Nginx hoạt động.

- [ ] DNS trỏ đúng EC2 và chứng chỉ TLS hợp lệ.

## 8. Triển khai ứng dụng

### 8.1. Kiểm tra Docker Compose

Trên máy cá nhân, tại repository:

```bash
docker compose --env-file <FAKE_ENV_FILE> \
  -f docker-compose.aws.yml config --quiet
```

Có thể kiểm tra `config --format json` bằng file env giả.

Chỉ service `frontend` được publish port.

### 8.2. Chuẩn bị môi trường triển khai

Trên EC2, trong phiên root tại `<PTUTOR_DIR>`:

```bash
set +x
set -a
. /etc/ptutor/storage.env
set +a

/bin/sh /usr/local/sbin/ptutor-verify-ebs
```

Khai báo helper Docker Compose:

```bash
dc() {
  docker compose -p ptutor-aws \
    --env-file /etc/ptutor/storage.env \
    --env-file /etc/ptutor/app.env \
    -f docker-compose.aws.yml "$@"
}
```

Kiểm tra cấu hình và port:

```bash
dc config --quiet

dc config --format json | jq -e '
  .services | to_entries
  | map(select((.value.ports // []) | length > 0))
  | length == 1 and .[0].key == "frontend"
    and (.[0].value.ports
    | map(.published | tostring) | sort) == ["443","80"]
'
```

Build image:

```bash
dc build
```

### 8.3. Khởi động các dịch vụ

Thứ tự khởi động:

| STT | Service | Nội dung |
|---|---|---|
| 1 | `postgres` | Database |
| 2 | `backend` | REST API, Flyway Migration |
| 3 | `ai-service` | BGE-M3 Embedding |
| 4 | `assistant-service` | Assistant, Alembic Migration |
| 5 | `frontend` | React và Nginx |

#### a. PostgreSQL

```bash
dc up -d --wait postgres
```

Nếu sử dụng logical dump định dạng custom, phục hồi
trên DB demo trống trước khi chạy Backend:

```bash
dc exec -T postgres sh -c \
  'pg_restore --exit-on-error --single-transaction --no-owner --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  < '<PG_DUMP_FILE>'
```

#### b. Backend

```bash
dc up -d --wait backend

dc exec -T backend curl -fsS \
  http://127.0.0.1:8080/api/v1/grades
```

Backend thực hiện Flyway Migration trước khi API sẵn sàng.

#### c. AI Service

Nếu EBS chưa có model BGE-M3, thực hiện tải model:

```bash
dc run --rm --no-deps \
  --volume "$AI_MODEL_DIR:/model-download" \
  --env AI_MODEL_DIR=/model-download \
  ai-service python scripts/download_models.py --only embed
```

Kiểm tra model và khởi động:

```bash
test -s "$AI_MODEL_DIR/bge-m3/onnx/model_int8.onnx"

dc up -d --wait ai-service
```

AI Service đọc model từ EBS tại `/models`.

#### d. Assistant Service

```bash
dc up -d --wait assistant-service
```

Assistant thực hiện Alembic Migration, kiểm tra DB và embedding.

Nếu demo chat và bộ tài liệu đã được duyệt:

```bash
dc run --rm --no-deps assistant-service kb-import --publish
```

#### e. Frontend và Nginx

```bash
dc up -d --wait frontend

dc exec -T frontend nginx -t

dc ps
```

Nếu service gặp lỗi, dừng tại service đó và kiểm tra log:

```bash
dc logs --tail=80 <SERVICE>
```

### 8.4. Kiểm tra HTTPS nội bộ

```bash
curl -fsS \
  --resolve 'ptittutor.com:443:127.0.0.1' \
  'https://ptittutor.com/api/v1/grades'
```

### 8.5. Đổi mật khẩu Admin mặc định

Mở port `443` chỉ cho IP quản trị để đổi mật khẩu Admin seed V3.

| Method | Endpoint |
|---|---|
| POST | `/api/v1/auth/login` |
| PUT | `/api/v1/users/me/password` |

API đổi mật khẩu sử dụng Bearer Token:

```json
{
  "currentPassword": "<CURRENT_PASSWORD>",
  "newPassword": "<NEW_PASSWORD>",
  "confirmNewPassword": "<NEW_PASSWORD>"
}
```

Thực hiện trong phiên riêng. Kiểm tra mật khẩu cũ
không còn hiệu lực và mật khẩu mới đăng nhập thành công.

Tham khảo `backend/src/main/java/com/ptutor/backend/controller/AccountController.java`.

- [ ] Cả 5 service hoạt động.
- [ ] HTTPS nội bộ hoạt động.
- [ ] Đã đổi mật khẩu Admin mặc định.

## 9. Kiểm thử và nghiệm thu

### 9.1. Kiểm thử chức năng

| Chức năng | Nội dung kiểm tra |
|---|---|
| HTTPS | Truy cập website qua tên miền |
| Authentication | Đăng nhập hệ thống |
| Frontend Routing | Tải lại `/student/studying-requests` |
| Backend API | Gọi `/api/v1/grades` |
| File Upload | Upload và mở lại minh chứng |
| S3 | Kiểm tra object đúng prefix |
| Email OTP | Gửi và nhận OTP nếu được bật |
| Assistant | Hỏi nội dung đã công bố nếu được bật |
| VNPay | Kiểm tra giao dịch sandbox nếu được bật |

API kiểm thử các tính năng tùy chọn:

```text
POST /api/v1/assistant/messages
/api/v1/payments/vnpay/ipn
/api/v1/payments/vnpay/return
```

Với VNPay, kiểm tra trạng thái giao dịch sau IPN
và trang đích sau Return.

### 9.2. Kiểm tra dữ liệu sau reboot

Trong phiên bảo trì:

1. Ghi lại ID của một bản ghi demo.
2. Reboot EC2.
3. Kết nối lại và khai báo helper `dc` như mục 8.2.
4. Kiểm tra EBS, container, bản ghi cũ và AI Model.

```bash
findmnt --mountpoint /srv/ptutor-data
dc ps
```

Nếu mất dữ liệu, giữ giới hạn IP và kiểm tra DB mount.

### 9.3. Mở truy cập hệ thống

Sau khi nghiệm thu thành công, cập nhật Security Group:

| Port | Trạng thái |
|---|---|
| 22 | Giới hạn IP quản trị nếu dùng SSH |
| 80 | Mở nếu cần HTTP redirect |
| 443 | Mở cho đối tượng demo |
| 5432 | Đóng |
| 8080 | Đóng |
| 8100 | Đóng |
| 8000 | Đóng |

Kiểm tra từ máy bên ngoài EC2 trước khi chia sẻ link demo.

- [ ] Các chức năng demo hoạt động.
- [ ] Dữ liệu được giữ nguyên sau reboot.
- [ ] Các port nội bộ không bị mở công khai.

## 10. Sao lưu, cập nhật và Rollback

### 10.1. Sao lưu image

Lưu image ID và tên image của từng service:

```bash
docker inspect --format '{{.Image}} {{.Config.Image}}' \
  "$(dc ps -q <SERVICE>)"
```

Giữ backup tag của các image trước khi build phiên bản mới.

### 10.2. Sao lưu database

```bash
umask 077

dc exec -T postgres sh -c \
  'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' \
  > '<PG_DUMP_FILE>'
```

Kiểm tra bản sao lưu:

```bash
dc exec -T postgres pg_restore --list < '<PG_DUMP_FILE>'
```

Lưu bản dump tại vị trí mã hóa độc lập với EBS đang chạy.
Kiểm tra restore trên DB riêng trước khi cập nhật lớn.

### 10.3. Cập nhật ứng dụng

Khi đã bật CD, cập nhật bằng cách push hoặc merge vào `main` theo mục 11. Các lệnh dưới đây dành cho lần cập nhật thủ công từ `feat/deploy`.

Dưới tài khoản sở hữu checkout:

```bash
git pull --ff-only origin feat/deploy
```

Trong phiên quản trị:

```bash
dc config --quiet
dc build
```

Thực hiện lại quy trình triển khai và nghiệm thu tại mục 8–9.

Giữ nguyên project name và EBS mount.
Không sử dụng `down -v`.

### 10.4. Rollback

**Trường hợp database schema còn tương thích:**

- Khôi phục tag image đã sao lưu.
- Sử dụng đúng `POSTGRES_IMAGE` trước đó.

```bash
dc up -d --no-build --pull never --wait
```

**Trường hợp database schema không còn tương thích:**

Phục hồi bản backup đã xác minh vào DB hoặc volume riêng
trước khi sử dụng lại image cũ.

- [ ] Đã sao lưu image và database.
- [ ] Đã xác minh khả năng phục hồi dữ liệu.

## 11. Bật CI/CD khi push lên main

### 11.1. Kiểm tra EC2

1. Hoàn tất deploy thủ công ở mục 8–9.
2. Vào **Systems Manager → Fleet Manager**. EC2 phải hiện **Online** và dùng IAM role có `AmazonSSMManagedInstanceCore`.
3. Trên EC2, dùng tài khoản vận hành tại thư mục PTutor:

```bash
GIT_TERMINAL_PROMPT=0 git ls-remote origin refs/heads/main
git status --porcelain
```

Lệnh đầu phải đọc được nhánh `main` mà không hỏi mật khẩu. Lệnh sau phải trả về rỗng.

### 11.2. Tạo IAM role cho GitHub

1. **IAM → Identity providers**. Thêm provider OIDC `https://token.actions.githubusercontent.com`, audience `sts.amazonaws.com` nếu chưa có.
2. Tạo role `ptutor-github-deploy` với **trust policy**:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": {"Federated": "arn:aws:iam::<AWS_ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com"},
    "Action": "sts:AssumeRoleWithWebIdentity",
    "Condition": {"StringEquals": {
      "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
      "token.actions.githubusercontent.com:sub": "repo:Vankheeng/ptutor:environment:production"
    }}
  }]
}
```

3. Thêm **inline policy** cho role `ptutor-github-deploy`. Thay `<AWS_ACCOUNT_ID>` và `<EC2_INSTANCE_ID>`:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": "ssm:SendCommand",
    "Resource": [
      "arn:aws:ssm:ap-southeast-1::document/AWS-RunShellScript",
      "arn:aws:ec2:ap-southeast-1:<AWS_ACCOUNT_ID>:instance/<EC2_INSTANCE_ID>"
    ]
  }, {"Effect": "Allow", "Action": "ssm:GetCommandInvocation", "Resource": "*"}]
}
```

### 11.3. Cấu hình GitHub

1. **Settings → Environments**. Tạo `production` và chỉ cho phép deploy từ `main`.
2. Thêm các **Environment variables**:

| Biến | Giá trị |
|---|---|
| `PTUTOR_AWS_DEPLOY_ROLE_ARN` | `arn:aws:iam::<AWS_ACCOUNT_ID>:role/ptutor-github-deploy` |
| `PTUTOR_EC2_INSTANCE_ID` | ID EC2 `i-...` |
| `PTUTOR_CHECKOUT_DIR` | Đường dẫn tuyệt đối tới thư mục PTutor trên EC2 |

3. Khi sẵn sàng bật CD, vào **Settings → Secrets and variables → Actions → Variables**. Thêm **repository variable** `PTUTOR_AUTO_DEPLOY=true`.

### 11.4. Kiểm tra lần chạy đầu

1. Đưa [workflow CI/CD](../.github/workflows/ci-cd.yml) lên `main`.
2. Vào **GitHub → Actions → PTutor CI/CD**. Kiểm tra các job Frontend, Backend, Assistant và AI.
3. Nếu CI đạt và CD đã bật, kiểm tra job `deploy` và mở `https://ptittutor.com/api/v1/grades`.

### 11.5. Xử lý khi deploy lỗi

1. Lấy Command ID trong GitHub Actions rồi xem lỗi tại **Systems Manager → Run Command**.
2. Đặt `PTUTOR_AUTO_DEPLOY=false` và đợi lệnh SSM kết thúc trước khi quay lui.
3. Xem `images.txt` và bản sao DB trong `/var/backups/ptutor/`. Kiểm tra schema rồi thực hiện mục 10.4.

- [ ] CI đạt, deploy SSM thành công và HTTPS hoạt động.
