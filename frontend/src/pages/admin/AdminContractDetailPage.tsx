import { useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useResource } from '../../hooks/useResource';
import { getAdminContract } from '../../services/adminContractApi';
import type { Contract } from '../../services/studentApi';
import { formatCurrency } from '../../utils/formatters';
import { formatLessonPrice } from '../../utils/contractPricing';
import { contractStatusMeta, formatDate, formatDateTime, fullName, teachingModeLabels } from './adminFormat';
import { AdminState, StatusBadge } from './components/AdminUi';
import './admin-contracts.css';

const days = ['', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ nhật'];

export function AdminContractDetailPage() {
  const { contractId = '' } = useParams();
  const load = useCallback((signal: AbortSignal) => getAdminContract(contractId, signal), [contractId]);
  const { data: contract, error, isLoading } = useResource(load);

  if (!contract) return <div className="admin-page"><AdminState loading={isLoading} error={error} /></div>;

  const schedule = contract.schedules?.length
    ? contract.schedules.map((item) => `${days[item.dayOfWeek] || 'Ngày khác'} ${item.startTime.slice(0, 5)}–${item.endTime.slice(0, 5)}`).join(', ')
    : contract.preferredSchedule || '—';

  return (
    <div className="admin-page admin-contract-detail-page">
      <Link className="admin-back" to="/admin/contracts">← Danh sách hợp đồng</Link>
      <header className="admin-contract-hero">
        <div>
          <span className="admin-contract-eyebrow">Hợp đồng HD-{contract.id.slice(0, 8).toUpperCase()}</span>
          <h1>{contract.subjectName} – {contract.gradeName}</h1>
          <p>{teachingModeLabels[contract.teachingMode]} – {formatDate(contract.startDate)} – {formatDate(contract.endDate)}</p>
        </div>
        <StatusBadge meta={contractStatusMeta[contract.status]} />
      </header>
      <div className="admin-contract-detail-grid">
        <div className="admin-contract-detail-main">
          <section className="admin-card admin-card-pad admin-contract-overview">
            <h2>Tổng quan hợp đồng</h2>
            <dl className="admin-contract-facts">
              <Detail label="Môn học" value={contract.subjectName} />
              <Detail label="Lớp" value={contract.gradeName} />
              <Detail label="Hình thức dạy" value={teachingModeLabels[contract.teachingMode]} />
              <Detail label="Giá / buổi" value={formatLessonPrice(contract)} />
              <Detail label="Số buổi" value={`${contract.totalLessons} buổi`} />
              <Detail label="Tổng học phí" value={formatCurrency(contract.price)} />
              <Detail label="Ngày bắt đầu" value={formatDate(contract.startDate)} />
              <Detail label="Ngày kết thúc" value={formatDate(contract.endDate)} />
              <Detail label="Lịch học" value={schedule} wide />
            </dl>
          </section>
          <section className="admin-card admin-card-pad admin-contract-overview">
            <h2>Người tham gia</h2>
            <div className="admin-contract-parties">
              <Party contract={contract} role="student" />
              <Party contract={contract} role="tutor" />
            </div>
          </section>
        </div>
        <aside className="admin-card admin-card-pad admin-contract-timeline">
          <h2>Mốc thời gian</h2>
          <dl className="admin-contract-facts">
            <Detail label="Ngày tạo" value={formatDateTime(contract.createdAt)} />
            <Detail label="Ngày ký" value={formatDateTime(contract.signedAt)} />
            <Detail label="Cập nhật lần cuối" value={formatDateTime(contract.updatedAt)} />
            <Detail label="Gia hạn từ" value={contract.renewedFromContractId ? `HD-${contract.renewedFromContractId.slice(0, 8).toUpperCase()}` : 'Không'} />
          </dl>
        </aside>
      </div>
    </div>
  );
}

function Party({ contract, role }: { contract: Contract; role: 'student' | 'tutor' }) {
  const student = role === 'student';
  return (
    <Link className="admin-contract-party-card" to={student ? `/admin/students/${contract.studentUserId}` : `/admin/tutors/${contract.tutorUserId}`}>
      <h3>{student ? 'Học viên' : 'Gia sư'}</h3>
      <strong>{student ? fullName(contract.studentFirstName, contract.studentLastName) : fullName(contract.tutorFirstName, contract.tutorLastName)}</strong>
      <span>{student ? contract.studentEmail : contract.tutorEmail}</span>
      {student && contract.teachingMode === 'OFFLINE' && contract.studentDetailAddress && <span>{contract.studentDetailAddress}</span>}
    </Link>
  );
}

function Detail({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return <div className={wide ? 'wide' : undefined}><dt>{label}</dt><dd>{value || '—'}</dd></div>;
}
