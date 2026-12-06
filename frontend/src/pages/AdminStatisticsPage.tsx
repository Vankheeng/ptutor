import { FormEvent, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import logo from '../assets/ptutor-logo.svg';
import { clearAdminSession, getAdminAccessToken } from '../services/authApi';
import { ApiError } from '../services/httpClient';
import { getStatisticsReport } from '../services/statisticsApi';
import type {
  StatisticsFilters,
  StatisticsGranularity,
  StatisticsMetric,
  StatisticsReport,
  StatisticsResponse,
  StatisticsSeriesItem
} from '../types/statistics';
import './AdminStatisticsPage.css';

interface ReportItem {
  id: StatisticsReport;
  label: string;
  description: string;
}

interface ReportGroup {
  label: string;
  items: ReportItem[];
}

const REPORT_GROUPS: ReportGroup[] = [
  { label: 'Tổng quan', items: [{ id: 'overview', label: 'Tổng quan', description: 'Các kết quả quan trọng' }] },
  { label: 'Người dùng', items: [
    { id: 'students', label: 'Học viên', description: 'Tăng trưởng học viên' },
    { id: 'tutors', label: 'Gia sư', description: 'Phát triển gia sư' }
  ] },
  { label: 'Hoạt động', items: [
    { id: 'contracts', label: 'Hợp đồng', description: 'Ký kết lớp học' },
    { id: 'lessons', label: 'Buổi học', description: 'Kết quả giảng dạy' }
  ] },
  { label: 'Tài chính', items: [{ id: 'finance', label: 'Tài chính', description: 'Phí nền tảng và học phí' }] }
];

const ALL_REPORTS = REPORT_GROUPS.flatMap((group) => group.items);

const PRIMARY_METRICS: Record<StatisticsReport, string[]> = {
  overview: ['total_revenue', 'platform_fees', 'tuition_revenue', 'signed_contracts'],
  students: ['new_students', 'students_with_signed_contract', 'paying_students'],
  tutors: ['new_tutors', 'verified_tutors', 'tutors_with_signed_contract'],
  'studying-requests': ['created_requests', 'matched_requests', 'cancelled_requests', 'average_maximum_price'],
  'teaching-requests': ['created_requests', 'matched_requests', 'cancelled_requests', 'average_maximum_price'],
  matching: ['offers', 'accepted_offers', 'acceptance_rate', 'average_proposed_price'],
  contracts: ['signed_contracts', 'active_contracts', 'signing_rate'],
  lessons: ['completed_lessons', 'completion_rate', 'cancelled_lessons'],
  finance: ['total_revenue', 'platform_fees', 'tuition_revenue'],
  payments: ['initiated_payments', 'successful_payments', 'success_rate', 'initiated_value'],
  installments: ['installments', 'paid_installments', 'pending_installments', 'collection_rate'],
  wallets: ['wallets', 'available_balance', 'pending_balance', 'transactions'],
  withdrawals: ['withdrawal_requests', 'requested_value', 'completed_withdrawals', 'completion_rate'],
  employees: ['employees', 'active_employees', 'reviewed_teaching_requests', 'reviewed_tutor_profiles']
};

const METRIC_REPORTS: Record<string, StatisticsReport> = {
  total_revenue: 'finance',
  platform_fees: 'finance',
  tuition_revenue: 'finance',
  platform_revenue_gross: 'finance',
  tuition_volume: 'finance',
  successful_payments: 'payments',
  new_students: 'students',
  new_tutors: 'tutors',
  verified_tutors: 'tutors',
  studying_requests: 'studying-requests',
  teaching_requests: 'teaching-requests',
  accepted_matches: 'matching',
  signed_contracts: 'contracts',
  completed_lessons: 'lessons',
  pending_withdrawals: 'withdrawals'
};

const METRIC_SERIES: Record<string, string> = {
  total_revenue: 'totalRevenue',
  platform_fees: 'platformFees',
  tuition_revenue: 'tuitionRevenue',
  platform_revenue_gross: 'platformRevenue',
  platform_revenue_current_net: 'platformRevenue',
  tuition_volume: 'tuitionVolume',
  signed_contracts: 'signedContracts',
  completed_lessons: 'completedLessons',
  new_students: 'newStudents',
  new_tutors: 'newTutors'
};

const METRIC_LABELS: Record<string, string> = {
  total_revenue: 'Doanh thu nền tảng',
  platform_fees: 'Phí đăng tin phát sinh',
  tuition_revenue: 'Học phí đã thanh toán',
  platform_revenue_gross: 'Doanh thu nền tảng',
  platform_fees_currently_refunded: 'Phí đang hoàn trả',
  platform_revenue_current_net: 'Doanh thu ròng hiện tại',
  tuition_volume: 'Tổng giá trị học phí',
  successful_payments: 'Thanh toán thành công',
  average_successful_payment: 'Giá trị thanh toán TB',
  new_students: 'Học viên mới',
  total_students: 'Tổng học viên',
  students_with_studying_request: 'Có nhu cầu học',
  students_sending_offer: 'Đã gửi đề nghị',
  students_with_signed_contract: 'Đã ký hợp đồng',
  students_with_completed_lesson: 'Đã hoàn thành buổi học',
  paying_students: 'Học viên phát sinh học phí',
  new_tutors: 'Gia sư mới',
  total_tutors: 'Tổng gia sư',
  verified_tutors: 'Gia sư đã xác minh',
  tutors_with_signed_contract: 'Có hợp đồng đã ký',
  tutors_with_active_contract: 'Có hợp đồng hoạt động',
  tutors_with_completed_lesson: 'Đã hoàn thành buổi học',
  average_rating: 'Điểm đánh giá trung bình',
  average_recommendation_score: 'Điểm đề xuất trung bình',
  studying_requests: 'Nhu cầu học',
  teaching_requests: 'Nhu cầu dạy',
  accepted_matches: 'Ghép lớp thành công',
  created_requests: 'Yêu cầu được tạo',
  matched_requests: 'Yêu cầu đã ghép',
  cancelled_requests: 'Yêu cầu đã hủy',
  average_minimum_price: 'Mức giá tối thiểu TB',
  average_maximum_price: 'Mức giá tối đa TB',
  offers: 'Đề nghị ghép lớp',
  accepted_offers: 'Đề nghị được chấp nhận',
  rejected_offers: 'Đề nghị bị từ chối',
  cancelled_offers: 'Đề nghị đã hủy',
  acceptance_rate: 'Tỷ lệ chấp nhận',
  average_proposed_price: 'Mức giá đề xuất TB',
  signed_contracts: 'Hợp đồng đã ký',
  created_contracts: 'Hợp đồng được tạo',
  pending_contracts: 'Hợp đồng chờ ký',
  active_contracts: 'Hợp đồng đang hoạt động',
  completed_contracts: 'Hợp đồng hoàn thành',
  cancelled_contracts: 'Hợp đồng đã hủy',
  average_price: 'Giá trị trung bình',
  average_lessons: 'Số buổi trung bình',
  renewed_contracts: 'Hợp đồng gia hạn',
  signing_rate: 'Tỷ lệ ký kết',
  completed_lessons: 'Buổi học hoàn thành',
  scheduled_lessons: 'Buổi học đã lên lịch',
  cancelled_lessons: 'Buổi học đã hủy',
  pending_confirmation_lessons: 'Chờ xác nhận hoàn thành',
  completion_rate: 'Tỷ lệ hoàn thành',
  cancellation_rate: 'Tỷ lệ hủy',
  scheduled_hours: 'Số giờ đã lên lịch',
  completed_hours: 'Số giờ hoàn thành',
  average_duration_minutes: 'Thời lượng trung bình',
  overdue_scheduled_lessons: 'Buổi học quá hạn',
  initiated_payments: 'Thanh toán được khởi tạo',
  failed_payments: 'Thanh toán thất bại',
  pending_payments: 'Thanh toán chờ xử lý',
  currently_refunded_payments: 'Thanh toán đang hoàn trả',
  success_rate: 'Tỷ lệ thành công',
  initiated_value: 'Giá trị khởi tạo',
  average_payment_value: 'Giá trị thanh toán TB',
  installments: 'Tổng kỳ thanh toán',
  paid_installments: 'Kỳ đã thanh toán',
  pending_installments: 'Kỳ chờ thanh toán',
  cancelled_installments: 'Kỳ đã hủy',
  overdue_installments: 'Kỳ quá hạn',
  installment_value: 'Tổng giá trị các kỳ',
  paid_value: 'Giá trị đã thu',
  pending_value: 'Giá trị chờ thu',
  overdue_value: 'Giá trị quá hạn',
  collection_rate: 'Tỷ lệ thu học phí',
  wallets: 'Tổng số ví',
  available_balance: 'Số dư khả dụng',
  pending_balance: 'Số dư chờ xử lý',
  transactions: 'Giao dịch ví',
  credit_value: 'Tổng tiền vào',
  debit_value: 'Tổng tiền ra',
  completed_transactions: 'Giao dịch hoàn thành',
  pending_transactions: 'Giao dịch chờ xử lý',
  withdrawal_requests: 'Yêu cầu rút tiền',
  requested_value: 'Giá trị yêu cầu',
  completed_withdrawals: 'Lệnh rút hoàn thành',
  completed_value: 'Giá trị đã rút',
  pending_withdrawals: 'Lệnh rút chờ xử lý',
  average_withdrawal: 'Giá trị rút trung bình',
  average_review_hours: 'Thời gian duyệt TB',
  average_completion_hours: 'Thời gian hoàn tất TB',
  employees: 'Tổng nhân viên',
  active_employees: 'Nhân viên hoạt động',
  reviewed_teaching_requests: 'Yêu cầu dạy đã duyệt',
  reviewed_tutor_profiles: 'Hồ sơ gia sư đã duyệt',
  reviewed_withdrawals: 'Lệnh rút tiền đã duyệt',
  requests: 'Yêu cầu rút tiền',
  platformRevenue: 'Doanh thu nền tảng',
  tuitionVolume: 'Tổng học phí',
  signedContracts: 'Hợp đồng đã ký',
  newStudents: 'Học viên mới',
  newTutors: 'Gia sư mới',
  completedLessons: 'Buổi học hoàn thành',
  registrations: 'Đăng ký mới',
  created: 'Được tạo',
  signed: 'Đã ký',
  initiated: 'Được khởi tạo',
  totalRevenue: 'Doanh thu nền tảng',
  platformFees: 'Phí đăng tin phát sinh',
  tuitionRevenue: 'Học phí đã thanh toán',
  successful: 'Thành công',
  lessons: 'Buổi học'
};

const BREAKDOWN_LABELS: Record<string, string> = {
  accountStatus: 'Trạng thái tài khoản',
  gender: 'Giới tính',
  ageGroup: 'Nhóm tuổi',
  province: 'Tỉnh / Thành phố',
  profileStatus: 'Trạng thái hồ sơ',
  experience: 'Kinh nghiệm',
  status: 'Trạng thái',
  mode: 'Hình thức',
  subject: 'Môn học',
  grade: 'Khối lớp',
  direction: 'Chiều đề nghị',
  teachingMode: 'Hình thức dạy',
  paymentPeriod: 'Chu kỳ thanh toán',
  dayOfWeek: 'Ngày trong tuần',
  paymentType: 'Loại thanh toán',
  paymentMethod: 'Phương thức thanh toán',
  transactionType: 'Loại giao dịch',
  purpose: 'Mục đích giao dịch',
  bank: 'Ngân hàng',
  jobFunction: 'Vai trò nhân viên'
};

const VALUE_LABELS: Record<string, string> = {
  UNSPECIFIED: 'Chưa xác định',
  UNASSIGNED: 'Chưa phân công',
  UNDER_13: 'Dưới 13 tuổi',
  '13_17': '13–17 tuổi',
  '18_24': '18–24 tuổi',
  '25_34': '25–34 tuổi',
  '35_PLUS': 'Từ 35 tuổi',
  UNDER_2_YEARS: 'Dưới 2 năm',
  '2_4_YEARS': '2–4 năm',
  '5_9_YEARS': '5–9 năm',
  '10_PLUS_YEARS': 'Từ 10 năm',
  WALLET_TOP_UP: 'Nạp tiền vào ví',
  TUITION_PAYMENT: 'Thanh toán học phí',
  STUDYING_REQUEST_FEE: 'Phí yêu cầu học',
  TEACHING_REQUEST_FEE: 'Phí yêu cầu dạy',
  TOP_UP: 'Nạp tiền vào ví',
  TUTOR_EARNING: 'Thu nhập gia sư',
  CONTRACT_REFUND: 'Hoàn tiền hợp đồng',
  TEACHING_REQUEST_REFUND: 'Hoàn phí yêu cầu dạy',
  STUDYING_REQUEST_REFUND: 'Hoàn phí yêu cầu học',
  WITHDRAWAL_REVERSAL: 'Hoàn lệnh rút tiền',
  WITHDRAWAL: 'Rút tiền',
  CREDIT: 'Tiền vào ví',
  DEBIT: 'Tiền ra khỏi ví',
  WALLET: 'Ví PTutor',
  VNPAY: 'VNPAY',
  PER_LESSON: 'Theo buổi',
  WEEKLY: 'Theo tuần',
  MONTHLY: 'Theo tháng',
  PACKAGE: 'Trọn gói',
  STUDENT_INITIATED: 'Học viên đề nghị',
  TUTOR_INITIATED: 'Gia sư đề nghị',
  CUSTOMER_SERVICE: 'Chăm sóc khách hàng',
  ACCOUNTANT: 'Kế toán',
  ACTIVE: 'Đang hoạt động',
  INACTIVE: 'Ngừng hoạt động',
  BLOCKED: 'Bị khóa',
  LOCKED: 'Đã khóa',
  DRAFT: 'Bản nháp',
  PENDING: 'Chờ xử lý',
  PENDING_REVIEW: 'Chờ duyệt',
  PENDING_CONFIRMATION: 'Chờ xác nhận',
  PROCESSING: 'Đang xử lý',
  OPEN: 'Đang mở',
  MATCHED: 'Đã ghép lớp',
  CLOSED: 'Đã đóng',
  SCHEDULED: 'Đã lên lịch',
  CONFIRMED: 'Đã xác nhận',
  VERIFIED: 'Đã xác minh',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
  ACCEPTED: 'Đã chấp nhận',
  CANCELLED: 'Đã hủy',
  COMPLETED: 'Hoàn thành',
  FAILED: 'Thất bại',
  SUCCESS: 'Thành công',
  PAID: 'Đã thanh toán',
  REFUNDED: 'Đã hoàn tiền',
  MALE: 'Nam',
  FEMALE: 'Nữ',
  OTHER: 'Khác',
  ONLINE: 'Trực tuyến',
  OFFLINE: 'Trực tiếp',
  HYBRID: 'Kết hợp',
  STUDENT_TO_TUTOR: 'Học viên → Gia sư',
  TUTOR_TO_STUDENT: 'Gia sư → Học viên',
  MONDAY: 'Thứ Hai',
  TUESDAY: 'Thứ Ba',
  WEDNESDAY: 'Thứ Tư',
  THURSDAY: 'Thứ Năm',
  FRIDAY: 'Thứ Sáu',
  SATURDAY: 'Thứ Bảy',
  SUNDAY: 'Chủ Nhật'
};

const CURRENCY_KEYS = new Set([
  'total_revenue',
  'platform_fees',
  'tuition_revenue',
  'platform_revenue_gross',
  'platform_fees_currently_refunded',
  'platform_revenue_current_net',
  'tuition_volume',
  'average_successful_payment',
  'average_minimum_price',
  'average_maximum_price',
  'average_proposed_price',
  'average_price',
  'initiated_value',
  'average_payment_value',
  'installment_value',
  'paid_value',
  'pending_value',
  'overdue_value',
  'available_balance',
  'pending_balance',
  'credit_value',
  'debit_value',
  'requested_value',
  'completed_value',
  'average_withdrawal',
  'platformRevenue',
  'totalRevenue',
  'platformFees',
  'tuitionRevenue',
  'tuitionVolume'
]);
const RATE_KEYS = /rate$/;
const HOUR_KEYS = /hours$/;
const MINUTE_KEYS = /minutes$/;

function toDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createInitialFilters(): StatisticsFilters {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 29);
  return {
    fromDate: toDateInput(from),
    toDate: toDateInput(to),
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh',
    granularity: 'AUTO'
  };
}

function lastCompletedMonths(months: number) {
  const firstThisMonth = new Date();
  firstThisMonth.setDate(1);
  const from = new Date(firstThisMonth);
  from.setMonth(from.getMonth() - months);
  const to = new Date(firstThisMonth);
  to.setDate(0);
  return { fromDate: toDateInput(from), toDate: toDateInput(to) };
}

function getInitialReport(): StatisticsReport {
  const requestedReport = new URLSearchParams(window.location.search).get('report');
  return ALL_REPORTS.some((report) => report.id === requestedReport)
    ? (requestedReport as StatisticsReport)
    : 'overview';
}

function humanize(value: string): string {
  return (
    VALUE_LABELS[value] ?? VALUE_LABELS[value.toUpperCase()] ??
    value
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replaceAll('_', ' ')
      .replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}

function formatMetricValue(key: string, value: number): string {
  if (CURRENCY_KEYS.has(key)) {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(
      value
    );
  }
  if (RATE_KEYS.test(key)) return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value)}%`;
  if (HOUR_KEYS.test(key)) return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value)} giờ`;
  if (MINUTE_KEYS.test(key))
    return `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(value)} phút`;
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value);
}

function formatPeriod(period: string, monthOnly = false): string {
  const date = new Date(`${period}T00:00:00`);
  if (Number.isNaN(date.getTime())) return period;
  return new Intl.DateTimeFormat('vi-VN', monthOnly
    ? { month: '2-digit', year: 'numeric' }
    : { day: '2-digit', month: '2-digit' }).format(date);
}

function formatDateRange(fromDate: string, toDate: string): string {
  const format = (value: string) => `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}`;
  return fromDate === toDate ? `Ngày ${format(fromDate)}` : `Từ ${format(fromDate)} đến ${format(toDate)}`;
}

function formatAxisValue(key: string, value: number): string {
  if (CURRENCY_KEYS.has(key)) {
    return new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
  }
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value);
}

export default function AdminStatisticsPage() {
  const [accessToken] = useState(() => getAdminAccessToken());

  useEffect(() => {
    document.title = 'Thống kê quản trị | Ptutor';
    if (!accessToken) {
      window.location.replace('/?redirect=%2Fadmin%2Fstatistics');
    }
  }, [accessToken]);

  if (!accessToken) {
    return (
      <main className="statistics-guard" aria-live="polite">
        <span />
        <p>Đang kiểm tra quyền truy cập…</p>
      </main>
    );
  }

  return <StatisticsDashboard accessToken={accessToken} />;
}

function StatisticsDashboard({ accessToken }: { accessToken: string }) {
  const [activeReport, setActiveReport] = useState<StatisticsReport>(getInitialReport);
  const [filters, setFilters] = useState<StatisticsFilters>(() => {
    const initial = createInitialFilters();
    return getInitialReport() === 'finance'
      ? { ...initial, ...lastCompletedMonths(6), granularity: 'MONTH' }
      : initial;
  });
  const [draftFilters, setDraftFilters] = useState<StatisticsFilters>(filters);
  const [data, setData] = useState<StatisticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    getStatisticsReport(activeReport, filters, accessToken, controller.signal)
      .then((response) => {
        if (active) setData(response);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        if (reason instanceof ApiError && (reason.status === 401 || reason.status === 403)) {
          clearAdminSession();
          window.location.replace('/?redirect=%2Fadmin%2Fstatistics&reason=unauthorized');
          return;
        }
        setError(reason instanceof Error ? reason.message : 'Không thể tải báo cáo.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [accessToken, activeReport, filters, reloadKey]);

  function prepareReload() {
    setLoading(true);
    setError('');
  }

  function selectReport(nextReport: StatisticsReport) {
    if (nextReport === activeReport) return;
    prepareReload();
    if (nextReport === 'finance' && filters.granularity === 'AUTO') {
      const monthly = { ...filters, ...lastCompletedMonths(6), granularity: 'MONTH' as const };
      setDraftFilters(monthly);
      setFilters(monthly);
    } else if (activeReport === 'finance' && nextReport !== 'finance'
        && filters.granularity === 'MONTH'
        && filters.fromDate === lastCompletedMonths(6).fromDate
        && filters.toDate === lastCompletedMonths(6).toDate) {
      const recent = createInitialFilters();
      setDraftFilters(recent);
      setFilters(recent);
    }
    setActiveReport(nextReport);
    setMenuOpen(false);
    window.history.replaceState(null, '', `/admin/statistics?report=${nextReport}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draftFilters.fromDate > draftFilters.toDate) {
      setError('Ngày bắt đầu không được sau ngày kết thúc.');
      return;
    }
    prepareReload();
    setFilters({ ...draftFilters });
  }

  return (
    <div className="statistics-shell">
      <button
        type="button"
        className={menuOpen ? 'statistics-overlay is-open' : 'statistics-overlay'}
        onClick={() => setMenuOpen(false)}
        aria-label="Đóng menu"
      />
      <aside className={menuOpen ? 'statistics-sidebar is-open' : 'statistics-sidebar'}>
        <div className="statistics-brand">
          <img src={logo} alt="Ptutor" />
          <span>Analytics</span>
        </div>
        <nav aria-label="Danh mục thống kê">
          {REPORT_GROUPS.map((group) => (
            <div className="statistics-nav-group" key={group.label}>
              <span className="statistics-nav-label">{group.label}</span>
              {group.items.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={activeReport === item.id ? 'is-active' : ''}
                  onClick={() => selectReport(item.id)}
                >
                  <span className="statistics-nav-marker" aria-hidden="true" />
                  <span>
                    <b>{item.label}</b>
                    <small>{item.description}</small>
                  </span>
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div className="statistics-account">
          <div className="statistics-avatar">A</div>
          <div>
            <b>Admin Dashboard</b>
            <span>Hệ thống báo cáo Ptutor</span>
          </div>
          <span className="statistics-account-status" title="Hệ thống đang hoạt động" />
        </div>
      </aside>

      <main className="statistics-main">
        <header className="statistics-topbar">
          <button
            type="button"
            className="statistics-menu-button"
            onClick={() => setMenuOpen(true)}
            aria-label="Mở menu"
          >
            ☰
          </button>
          <div>
            <h1 className="admin-title">Thống kê</h1>
          </div>
          <div className="statistics-top-actions">
            <label className="statistics-report-picker">
              Xem báo cáo
              <select value={activeReport} onChange={(event) => selectReport(event.target.value as StatisticsReport)}>
                {ALL_REPORTS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
          </div>
        </header>

        <section className="statistics-content">
          <form className="statistics-filter" onSubmit={applyFilters} aria-label="Lọc dữ liệu thống kê">
            <label>
              <span>Từ ngày</span>
              <input
                type="date"
                value={draftFilters.fromDate}
                max={draftFilters.toDate}
                onChange={(event) => setDraftFilters({ ...draftFilters, fromDate: event.target.value })}
                required
              />
            </label>
            <label>
              <span>Đến ngày</span>
              <input
                type="date"
                value={draftFilters.toDate}
                min={draftFilters.fromDate}
                onChange={(event) => setDraftFilters({ ...draftFilters, toDate: event.target.value })}
                required
              />
            </label>
            <label>
              <span>Nhóm dữ liệu</span>
              <select
                value={draftFilters.granularity}
                onChange={(event) => {
                  const granularity = event.target.value as StatisticsGranularity;
                  setDraftFilters((current) => ({
                    ...current,
                    ...(granularity === 'MONTH' && current.granularity !== 'MONTH' ? lastCompletedMonths(6) : {}),
                    granularity
                  }));
                }}
              >
                <option value="AUTO">Tự động</option>
                <option value="DAY">Theo ngày</option>
                <option value="WEEK">Theo tuần</option>
                <option value="MONTH">Theo tháng</option>
              </select>
            </label>
            <div className="statistics-filter-actions">
              <button type="submit" className="statistics-apply">Áp dụng</button>
              <button
                type="button"
                className="statistics-refresh"
                onClick={() => {
                  prepareReload();
                  setReloadKey((value) => value + 1);
                }}
                disabled={loading}
                title="Tải lại dữ liệu"
                aria-label="Tải lại dữ liệu"
              >
                ↻
              </button>
            </div>
          </form>

          {error ? (
            <ErrorState
              message={error}
              onRetry={() => {
                prepareReload();
                setReloadKey((value) => value + 1);
              }}
            />
          ) : loading ? (
            <DashboardSkeleton />
          ) : data ? (
            <ReportContent data={data} activeReport={activeReport} onSelectReport={selectReport} />
          ) : null}
        </section>
      </main>
    </div>
  );
}

function ReportContent({
  data,
  activeReport,
  onSelectReport
}: {
  data: StatisticsResponse;
  activeReport: StatisticsReport;
  onSelectReport: (report: StatisticsReport) => void;
}) {
  const [selectedMetric, setSelectedMetric] = useState<string | null>(null);
  const metrics = Object.entries(data.metrics);
  const series = Object.entries(data.series)
    .sort((a, b) => b[1].length - a[1].length);
  const breakdowns = Object.entries(data.breakdowns).filter(([key, values]) =>
    values.length > 0 && ['status', 'profileStatus', 'paymentType'].includes(key)
  ).slice(0, 1);
  const primaryMetricKeys = new Set(PRIMARY_METRICS[activeReport]);
  const isCalendarMonth = data.range.granularity === 'MONTH' && data.range.fromDate.endsWith('-01')
    && data.range.fromDate.slice(0, 7) === data.range.toDate.slice(0, 7)
    && new Date(`${data.range.toDate}T00:00:00`).getDate() === new Date(
      Number(data.range.toDate.slice(0, 4)), Number(data.range.toDate.slice(5, 7)), 0
    ).getDate();
  const comparisonLabel = isCalendarMonth ? 'so với tháng trước' : 'so với kỳ trước';
  const periodLabel = formatDateRange(data.range.fromDate, data.range.toDate);
  const showFinanceRevenue = activeReport === 'finance';
  const primaryMetrics = PRIMARY_METRICS[activeReport]
    .map((key) => metrics.find(([metricKey]) => metricKey === key))
    .filter((metric): metric is [string, StatisticsMetric] => Boolean(metric));
  const secondaryMetrics = metrics.filter(([key]) => !primaryMetricKeys.has(key));

  return (
    <div className="statistics-report">
      {isCalendarMonth && <div className="statistics-comparison-heading">
        <span>SO SÁNH THEO THÁNG</span>
        <strong>Tháng {data.range.fromDate.slice(5, 7)}/{data.range.fromDate.slice(0, 4)} với tháng {data.range.previousFromDate.slice(5, 7)}/{data.range.previousFromDate.slice(0, 4)}</strong>
      </div>}
      {!showFinanceRevenue && <section className={`statistics-metrics${primaryMetrics.length === 3 ? ' is-three' : ''}`} aria-label="Chỉ số chính">
        {primaryMetrics.map(([key, metric]) => (
          <MetricCard
            key={key}
            metricKey={key}
            metric={metric}
            periodLabel={periodLabel}
            comparisonLabel={comparisonLabel}
            onClick={
              activeReport === 'overview' && METRIC_SERIES[key] ? () => setSelectedMetric(selectedMetric === key ? null : key) : undefined
            }
          />
        ))}
      </section>}

      {showFinanceRevenue && <RevenueComparisonPanel key={`${data.range.fromDate}-${data.range.toDate}-${data.range.granularity}`} data={data} />}

      {selectedMetric && activeReport === 'overview' && (
        <MetricDetail
          metricKey={selectedMetric}
          data={data}
          onClose={() => setSelectedMetric(null)}
          onSelectReport={onSelectReport}
        />
      )}

      {!showFinanceRevenue && (series.length > 0 || secondaryMetrics.length > 0) && (
        <section className={series.length > 0 ? 'statistics-analysis-grid' : 'statistics-analysis-grid no-chart'}>
          {series.length > 0 && <TrendPanel key={`${data.report}-${data.range.fromDate}-${data.range.toDate}-${data.range.granularity}`} series={series} report={activeReport} data={data} />}
          {secondaryMetrics.length > 0 && <MetricTable metrics={secondaryMetrics} />}
        </section>
      )}

      {breakdowns.length > 0 && (
        <section className="statistics-breakdown-section">
          <div className="statistics-section-heading">
            <div>
              <span>PHÂN TÍCH CHI TIẾT</span>
              <h3>{showFinanceRevenue ? 'Cơ cấu thanh toán' : 'Cơ cấu dữ liệu'}</h3>
            </div>
          </div>
          <div className="statistics-breakdown-grid">
            {breakdowns.map(([key, values]) => {
              const total = values.reduce((sum, item) => sum + item.value, 0);
              const max = Math.max(...values.map((item) => item.value), 1);
              return (
                <article className="statistics-card statistics-breakdown" key={key}>
                  <div className="statistics-card-heading compact">
                    <h3>{BREAKDOWN_LABELS[key] ?? humanize(key)}</h3>
                    <span>{key === 'paymentType' ? formatMetricValue('total_revenue', total) : `${new Intl.NumberFormat('vi-VN').format(total)} tổng`}</span>
                  </div>
                  <div className="statistics-bars">
                    {values.slice(0, 8).map((item) => (
                      <div className="statistics-bar-row" key={item.key}>
                        <div>
                          <span>{humanize(item.key)}</span>
                          <b>{key === 'paymentType' ? formatMetricValue('total_revenue', item.value) : new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(item.value)}</b>
                        </div>
                        <div className="statistics-bar-track">
                          <i style={{ width: `${(item.value / max) * 100}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {metrics.length === 0 && series.length === 0 && breakdowns.length === 0 && (
        <div className="statistics-empty">
          <span>⌁</span>
          <h3>Chưa có dữ liệu trong kỳ này</h3>
          <p>Hãy chọn một khoảng thời gian khác để xem báo cáo.</p>
        </div>
      )}
    </div>
  );
}

type RevenueRow = { period: string; total: number; fees: number; tuition: number };
type RevenuePeriod = StatisticsResponse['range']['granularity'];

function startOfPeriod(date: string, granularity: RevenuePeriod) {
  const value = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  if (granularity === 'WEEK') value.setUTCDate(value.getUTCDate() - (value.getUTCDay() + 6) % 7);
  if (granularity === 'MONTH') value.setUTCDate(1);
  return value;
}

function revenueRows(data: StatisticsResponse): RevenueRow[] {
  const granularity = data.range.granularity;
  const byPeriod = (key: string) => new Map(
    (data.series[key] ?? []).map((point) => [point.period.slice(0, 10), point.value])
  );
  const totals = byPeriod('totalRevenue');
  const fees = byPeriod('platformFees');
  const tuition = byPeriod('tuitionRevenue');
  const rows: RevenueRow[] = [];
  const current = startOfPeriod(data.range.fromDate, granularity);
  const end = startOfPeriod(data.range.toDate, granularity);
  while (current <= end && rows.length < 750) {
    const period = current.toISOString().slice(0, 10);
    const feeValue = fees.get(period) ?? 0;
    const tuitionValue = tuition.get(period) ?? 0;
    rows.push({ period, fees: feeValue, tuition: tuitionValue, total: totals.get(period) ?? feeValue + tuitionValue });
    if (granularity === 'DAY') current.setUTCDate(current.getUTCDate() + 1);
    if (granularity === 'WEEK') current.setUTCDate(current.getUTCDate() + 7);
    if (granularity === 'MONTH') current.setUTCMonth(current.getUTCMonth() + 1);
  }
  const limit = { DAY: 365, WEEK: 52, MONTH: 24 }[granularity];
  return rows.slice(-limit);
}

function revenuePeriodLabel(period: string, granularity: RevenuePeriod, short = false) {
  const date = new Date(`${period}T00:00:00Z`);
  const day = (value: Date) => new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit', month: '2-digit', timeZone: 'UTC'
  }).format(value);
  const fullDate = (value: Date) => new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC'
  }).format(value);
  if (granularity === 'MONTH') return short
    ? `${String(date.getUTCMonth() + 1).padStart(2, '0')}/${String(date.getUTCFullYear()).slice(-2)}`
    : `Tháng ${String(date.getUTCMonth() + 1).padStart(2, '0')}/${date.getUTCFullYear()}`;
  if (granularity === 'WEEK') {
    const end = new Date(date);
    end.setUTCDate(end.getUTCDate() + 6);
    return short ? day(date) : `Tuần ${fullDate(date)} đến ${fullDate(end)}`;
  }
  return short ? day(date) : `Ngày ${day(date)}/${date.getUTCFullYear()}`;
}

function RevenueTrendChart({ rows, granularity, selectedPeriod, onSelect, metricKey = 'total_revenue' }: {
  rows: RevenueRow[];
  granularity: RevenuePeriod;
  selectedPeriod: string;
  onSelect: (period: string) => void;
  metricKey?: string;
}) {
  const width = Math.max(900, rows.length * 58 + 110);
  const height = 300;
  const left = 70;
  const right = 24;
  const top = 27;
  const bottom = 52;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const baseline = top + plotHeight;
  const maximum = Math.max(...rows.map((row) => Math.max(row.total, row.fees, row.tuition)), 1) * 1.12;
  const slot = plotWidth / rows.length;
  const barWidth = Math.min(slot * .3, 24);
  const point = (row: RevenueRow, index: number) => ({
    x: left + slot * (index + .5),
    y: baseline - row.total / maximum * plotHeight
  });
  return <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img"
    aria-label={`Biểu đồ cột kết hợp đường theo ${granularity === 'DAY' ? 'ngày' : granularity === 'WEEK' ? 'tuần' : 'tháng'}`}>
    {[0, .5, 1].map((tick) => {
      const y = baseline - tick * plotHeight;
      return <g className="statistics-revenue-grid" key={tick}>
        <line x1={left} y1={y} x2={width - right} y2={y} />
        <text x={left - 9} y={y + 4} textAnchor="end">{formatAxisValue(metricKey, maximum * tick)}</text>
      </g>;
    })}
    {rows.map((row, index) => {
      const { x } = point(row, index);
      const feeHeight = row.fees / maximum * plotHeight;
      const tuitionHeight = row.tuition / maximum * plotHeight;
      return <g key={row.period} role="button" tabIndex={0}
        data-selected={row.period === selectedPeriod}
        aria-label={`${revenuePeriodLabel(row.period, granularity)}: ${formatMetricValue(metricKey, row.total)}`}
        onClick={() => onSelect(row.period)}
        onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(row.period); } }}>
        <title>{revenuePeriodLabel(row.period, granularity)}: {formatMetricValue(metricKey, row.total)}</title>
        <rect className="statistics-revenue-fee" x={x - barWidth - 3} y={baseline - feeHeight} width={barWidth} height={feeHeight} rx="3" />
        <rect className="statistics-revenue-tuition" x={x + 3} y={baseline - tuitionHeight} width={barWidth} height={tuitionHeight} rx="3" />
        <rect className="statistics-revenue-hit" x={x - slot / 2} y={top} width={slot} height={plotHeight} />
        <text className="statistics-revenue-period" x={x} y={height - 19} textAnchor="middle">{revenuePeriodLabel(row.period, granularity, true)}</text>
      </g>;
    })}
    <polyline className="statistics-revenue-line" points={rows.map((row, index) => {
      const { x, y } = point(row, index);
      return `${x},${y}`;
    }).join(' ')} />
    {rows.map((row, index) => {
      const { x, y } = point(row, index);
      return <circle key={row.period} className={row.period === selectedPeriod ? 'statistics-revenue-point is-selected' : 'statistics-revenue-point'} cx={x} cy={y} r={row.period === selectedPeriod ? 6 : 3} />;
    })}
    <text className="statistics-revenue-axis-title" x={left} y={14}>{CURRENCY_KEYS.has(metricKey) ? 'VND' : 'Số lượng'}</text>
  </svg>;
}

function comparisonChange(current: number, previous: number | null, metricKey = 'total_revenue') {
  if (previous === null) return { label: 'Chưa có dữ liệu kỳ trước', tone: 'neutral' };
  if (previous === 0 && current !== 0) return {
    label: `${current > 0 ? '+' : '-'}${formatMetricValue(metricKey, Math.abs(current))}`,
    tone: current > 0 ? 'positive' : 'negative'
  };
  const change = previous === 0 ? 0 : (current - previous) / Math.abs(previous) * 100;
  return {
    label: `${change > 0 ? '+' : ''}${change.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`,
    tone: change > 0 ? 'positive' : change < 0 ? 'negative' : 'neutral'
  };
}

function RevenueComparisonPanel({ data }: { data: StatisticsResponse }) {
  const rows = revenueRows(data);
  const granularity = data.range.granularity;
  const periodName = { DAY: 'ngày', WEEK: 'tuần', MONTH: 'tháng' }[granularity];
  const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const selectedIndex = Math.max(0, rows.findIndex((row) => row.period === selectedPeriod));
  const current = selectedPeriod ? rows[selectedIndex] : [...rows].reverse().find((row) => row.total > 0) ?? rows[rows.length - 1];
  const currentIndex = rows.indexOf(current);
  const previous = currentIndex > 0 ? rows[currentIndex - 1] : null;
  const values = [
    { key: 'total', label: 'Doanh thu nền tảng', current: current.total, previous: previous?.total ?? null },
    { key: 'fees', label: 'Phí đăng tin phát sinh', current: current.fees, previous: previous?.fees ?? null },
    { key: 'tuition', label: 'Học phí đã thanh toán', current: current.tuition, previous: previous?.tuition ?? null }
  ];

  useEffect(() => {
    const chart = chartRef.current;
    const selected = chart?.querySelector<SVGGElement>('[data-selected="true"]');
    if (!chart || !selected) return;
    chart.scrollLeft += selected.getBoundingClientRect().left - chart.getBoundingClientRect().left
      - (chart.clientWidth - selected.getBoundingClientRect().width) / 2;
  }, [current.period]);

  return <section className="statistics-card statistics-monthly-panel" aria-label={`Biến động doanh thu theo ${periodName}`}>
    <div className="statistics-monthly-heading">
      <div>
        <span>SO SÁNH THEO {periodName.toUpperCase()}</span>
        <h3>Doanh thu và học phí theo từng {periodName}</h3>
        <strong>Dữ liệu từ {data.range.fromDate.slice(8, 10)}/{data.range.fromDate.slice(5, 7)}/{data.range.fromDate.slice(0, 4)} đến {data.range.toDate.slice(8, 10)}/{data.range.toDate.slice(5, 7)}/{data.range.toDate.slice(0, 4)}</strong>
      </div>
      <div className="statistics-monthly-legend" aria-label="Chú giải biểu đồ">
        <span><i className="fees" /> Phí đăng tin phát sinh</span>
        <span><i className="tuition" /> Học phí đã thanh toán</span>
        <span><i className="total-line" /> Doanh thu nền tảng</span>
      </div>
    </div>
    <div ref={chartRef} className="statistics-monthly-chart" aria-label={`Biểu đồ cột doanh thu theo ${periodName}`}>
      <RevenueTrendChart rows={rows} granularity={granularity} selectedPeriod={current.period} onSelect={setSelectedPeriod} />
    </div>
    <div className="statistics-monthly-selected-heading">
      <strong>{revenuePeriodLabel(current.period, granularity)}</strong>
      <span>{previous ? `So với ${revenuePeriodLabel(previous.period, granularity).toLowerCase()}` : `Chọn một ${periodName} trên biểu đồ để xem chi tiết`}</span>
    </div>
    <div className="statistics-monthly-summary" aria-label={`${revenuePeriodLabel(current.period, granularity)} so với ${periodName} trước`}>
      {values.map((value) => {
        const change = comparisonChange(value.current, value.previous);
        return <div className="statistics-monthly-summary-card" key={value.key}>
          <div className="statistics-monthly-summary-title">
            <span>{value.label}</span>
          </div>
          <strong>{formatMetricValue('total_revenue', value.current)}</strong>
          <small className={change.tone}>{value.previous === null
            ? `Chưa có ${periodName} trước trong khoảng lọc`
            : <>{change.label} so với {periodName} trước: {formatMetricValue('total_revenue', value.previous)}</>}
          </small>
        </div>;
      })}
    </div>
    <div className="statistics-monthly-table-wrap">
      <table className="statistics-monthly-table">
        <thead><tr><th>{periodName[0].toUpperCase() + periodName.slice(1)}</th><th>Doanh thu nền tảng</th><th>Phí đăng tin phát sinh</th><th>Học phí đã thanh toán</th><th>So với {periodName} trước</th></tr></thead>
        <tbody>{rows.map((row, index) => {
          const change = comparisonChange(row.total, index > 0 ? rows[index - 1].total : null);
          return <tr key={row.period} className={row.period === current.period ? 'is-selected' : ''}>
            <td><button type="button" onClick={() => setSelectedPeriod(row.period)}>{revenuePeriodLabel(row.period, granularity)}</button></td>
            <td>{formatMetricValue('total_revenue', row.total)}</td>
            <td>{formatMetricValue('total_revenue', row.fees)}</td>
            <td>{formatMetricValue('total_revenue', row.tuition)}</td>
            <td><span className={change.tone}>{change.label}</span></td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  </section>;
}

function MetricDetail({ metricKey, data, onClose, onSelectReport }: {
  metricKey: string;
  data: StatisticsResponse;
  onClose: () => void;
  onSelectReport: (report: StatisticsReport) => void;
}) {
  const navigate = useNavigate();
  const values = data.series[METRIC_SERIES[metricKey]] ?? [];
  const report = METRIC_REPORTS[metricKey];
  return <section className="statistics-card statistics-drilldown" aria-label={`Chi tiết ${METRIC_LABELS[metricKey]}`}>
    <div className="statistics-card-heading">
      <div><span>CHI TIẾT THEO THỜI GIAN</span><h3>{METRIC_LABELS[metricKey]}</h3></div>
      <button type="button" className="statistics-detail-close" onClick={onClose} aria-label="Đóng chi tiết">✕</button>
    </div>
    {values.length ? <div className="statistics-period-list">
      {values.map((item) => <div key={item.period}><span>{formatPeriod(item.period, data.range.granularity === 'MONTH')}</span><strong>{formatMetricValue(metricKey, item.value)}</strong></div>)}
    </div> : <p className="statistics-period-empty">Không có phát sinh trong khoảng thời gian này.</p>}
    <div className="statistics-drilldown-actions">
      {report && <button type="button" onClick={() => { onClose(); onSelectReport(report); }}>Xem báo cáo {ALL_REPORTS.find((item) => item.id === report)?.label.toLowerCase()} →</button>}
      {metricKey === 'new_students' && <button type="button" onClick={() => navigate('/admin/students')}>Mở danh sách học viên →</button>}
    </div>
  </section>;
}

function MetricCard({
  metricKey,
  metric,
  periodLabel,
  comparisonLabel,
  onClick
}: {
  metricKey: string;
  metric: StatisticsMetric;
  periodLabel: string;
  comparisonLabel: string;
  onClick?: () => void;
}) {
  const change = comparisonChange(metric.value, metric.previousValue, metricKey);
  const content = (
    <>
      <div className="statistics-metric-top">
        <div>
          <span>{METRIC_LABELS[metricKey] ?? humanize(metricKey)}</span>
          <small>{periodLabel}</small>
        </div>
      </div>
      <strong className={`statistics-value ${change.tone}`} title={String(metric.value)}>{formatMetricValue(metricKey, metric.value)}</strong>
      <div className={`statistics-change ${change.tone}`}>
        <b>{change.label}</b>
        <span>{comparisonLabel}: {formatMetricValue(metricKey, metric.previousValue)}</span>
      </div>
    </>
  );
  if (onClick)
    return (
      <article
        className="statistics-metric is-clickable"
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            onClick();
          }
        }}
      >
        {content}
      </article>
    );
  return <article className="statistics-metric">{content}</article>;
}

function MetricTable({ metrics }: { metrics: [string, StatisticsMetric][] }) {
  return (
    <article className="statistics-card statistics-detail-card">
      <div className="statistics-card-heading compact">
        <div>
          <span>CHỈ SỐ BỔ SUNG</span>
          <h3>Chi tiết trong kỳ</h3>
        </div>
        <b>{metrics.length} chỉ số</b>
      </div>
      <div className="statistics-detail-list">
        {metrics.map(([key, metric]) => {
          const change = comparisonChange(metric.value, metric.previousValue, key);
          return (
            <div className={`statistics-detail-row ${change.tone}`} key={key}>
              <span>{METRIC_LABELS[key] ?? humanize(key)}</span>
              <strong>{formatMetricValue(key, metric.value)}</strong>
              <small className={change.tone}>{change.label}</small>
            </div>
          );
        })}
      </div>
    </article>
  );
}

function chartDescription(report: StatisticsReport, key: string) {
  const descriptions: Record<string, { title: string; unit: string }> = {
    totalRevenue: { title: 'Doanh thu nền tảng', unit: 'Đồng (VND)' },
    platformFees: { title: 'Phí đăng tin phát sinh', unit: 'Đồng (VND)' },
    tuitionRevenue: { title: 'Học phí đã thanh toán', unit: 'Đồng (VND)' },
    platformRevenue: { title: 'Phí nền tảng ghi nhận', unit: 'Đồng (VND)' },
    tuitionVolume: { title: 'Học phí đã thanh toán', unit: 'Đồng (VND)' },
    signedContracts: { title: 'Hợp đồng đã ký', unit: 'Hợp đồng' },
    newStudents: { title: 'Học viên đăng ký mới', unit: 'Học viên' },
    newTutors: { title: 'Gia sư đăng ký mới', unit: 'Gia sư' },
    completedLessons: { title: 'Buổi học hoàn thành', unit: 'Buổi học' },
    registrations: report === 'employees'
      ? { title: 'Nhân viên mới', unit: 'Nhân viên' }
      : report === 'tutors'
      ? { title: 'Gia sư đăng ký mới', unit: 'Gia sư' }
      : { title: 'Học viên đăng ký mới', unit: 'Học viên' },
    created: report === 'installments'
      ? { title: 'Kỳ thanh toán được tạo', unit: 'Kỳ' }
      : report === 'contracts'
      ? { title: 'Hợp đồng được tạo', unit: 'Hợp đồng' }
      : { title: 'Yêu cầu được tạo', unit: 'Yêu cầu' },
    offers: { title: 'Đề nghị ghép lớp', unit: 'Đề nghị' },
    initiated: { title: 'Thanh toán được khởi tạo', unit: 'Giao dịch' },
    successful: { title: 'Thanh toán thành công', unit: 'Giao dịch' },
    transactions: { title: 'Giao dịch ví', unit: 'Giao dịch' },
    requests: { title: 'Yêu cầu rút tiền', unit: 'Yêu cầu' },
    installments: { title: 'Kỳ thanh toán được tạo', unit: 'Kỳ' },
    signed: { title: 'Hợp đồng đã ký', unit: 'Hợp đồng' },
    lessons: { title: 'Buổi học đã lên lịch', unit: 'Buổi học' },
    completed: { title: 'Buổi học hoàn thành', unit: 'Buổi học' }
  };
  return descriptions[key] ?? { title: METRIC_LABELS[key] ?? humanize(key), unit: 'Lượt' };
}

function TrendPanel({ series, report, data }: {
  series: [string, StatisticsSeriesItem[]][];
  report: StatisticsReport;
  data: StatisticsResponse;
}) {
  const granularity = data.range.granularity;
  const [activeKey, setActiveKey] = useState(series[0][0]);
  const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const activeSeries = series.find(([key]) => key === activeKey) ?? series[0];
  const chart = chartDescription(report, activeSeries[0]);
  const period = { DAY: 'ngày', WEEK: 'tuần', MONTH: 'tháng' }[granularity];
  const timelines = series.map(([key, points]) => ({ key, rows: revenueRows({
    ...data, series: { totalRevenue: points, tuitionRevenue: points }
  }) }));
  const rows = timelines.find((item) => item.key === activeSeries[0])!.rows;
  const current = rows.find((row) => row.period === selectedPeriod)
    ?? [...rows].reverse().find((row) => row.total !== 0) ?? rows[rows.length - 1];
  const currentIndex = rows.indexOf(current);
  const previous = currentIndex > 0 ? rows[currentIndex - 1] : null;
  useEffect(() => {
    const chart = chartRef.current;
    const selected = chart?.querySelector<SVGGElement>('[data-selected="true"]');
    if (!chart || !selected) return;
    chart.scrollLeft += selected.getBoundingClientRect().left - chart.getBoundingClientRect().left
      - (chart.clientWidth - selected.getBoundingClientRect().width) / 2;
  }, [current.period]);
  return (
    <section className="statistics-card statistics-monthly-panel">
      <div className="statistics-monthly-heading">
        <div>
          <span>SO SÁNH THEO {period.toUpperCase()}</span>
          <h3>{chart.title} theo {period}</h3>
          <strong>{formatDateRange(data.range.fromDate, data.range.toDate)}</strong>
        </div>
        {series.length > 1 && <label className="statistics-series-picker">
          <span>Chỉ số biểu đồ</span>
          <select aria-label="Chọn chỉ số biểu đồ" value={activeSeries[0]} onChange={(event) => setActiveKey(event.target.value)}>
            {series.map(([key]) => <option key={key} value={key}>{chartDescription(report, key).title}</option>)}
          </select>
        </label>}
      </div>
      <div className="statistics-monthly-legend">
        <span><i className="tuition" /> {chart.title}</span>
        <span><i className="total-line" /> Xu hướng {chart.title.toLowerCase()}</span>
      </div>
      <div ref={chartRef} className="statistics-monthly-chart">
        <RevenueTrendChart rows={rows} granularity={granularity} metricKey={activeSeries[0]}
          selectedPeriod={current.period} onSelect={setSelectedPeriod} />
      </div>
      <div className="statistics-monthly-selected-heading">
        <strong>{revenuePeriodLabel(current.period, granularity)}</strong>
        <span>{previous ? `So với ${revenuePeriodLabel(previous.period, granularity).toLowerCase()}` : 'Chưa có dữ liệu kỳ trước trong khoảng lọc'}</span>
      </div>
      <div className={`statistics-monthly-summary${timelines.length > 4 ? ' is-many' : ''}`}>
        {timelines.map(({ key, rows: timeline }) => {
          const value = timeline[currentIndex].total;
          const previousValue = currentIndex > 0 ? timeline[currentIndex - 1].total : null;
          const change = comparisonChange(value, previousValue, key);
          return <div className="statistics-monthly-summary-card" key={key}>
            <div className="statistics-monthly-summary-title">
              <span>{chartDescription(report, key).title}</span>
            </div>
            <strong className={change.tone}>{formatMetricValue(key, value)}</strong>
            <small className={change.tone}>{change.label}{previousValue !== null && <> so với {period} trước: {formatMetricValue(key, previousValue)}</>}</small>
          </div>;
        })}
      </div>
      <div className="statistics-monthly-table-wrap">
        <table className="statistics-monthly-table">
          <thead><tr><th>{granularity === 'DAY' ? 'Ngày' : granularity === 'WEEK' ? 'Tuần' : 'Tháng'}</th>
            {timelines.map(({ key }) => <th key={key}>{chartDescription(report, key).title}</th>)}
            <th>So với {period} trước ({chart.title.toLowerCase()})</th></tr></thead>
          <tbody>{rows.map((row, index) => {
            const change = comparisonChange(row.total, index > 0 ? rows[index - 1].total : null, activeSeries[0]);
            return <tr key={row.period} className={row.period === current.period ? 'is-selected' : ''}>
              <td><button type="button" onClick={() => setSelectedPeriod(row.period)}>{revenuePeriodLabel(row.period, granularity)}</button></td>
              {timelines.map(({ key, rows: timeline }) => <td key={key}>{formatMetricValue(key, timeline[index].total)}</td>)}
              <td><span className={change.tone}>{change.label}</span></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </section>
  );
}

function DashboardSkeleton() {
  return (
    <div className="statistics-skeleton" aria-label="Đang tải báo cáo">
      <div className="statistics-metrics">
        {Array.from({ length: 6 }, (_, index) => (
          <div className="skeleton-block skeleton-metric" key={index} />
        ))}
      </div>
      <div className="skeleton-block skeleton-chart" />
      <div className="statistics-breakdown-grid">
        <div className="skeleton-block skeleton-breakdown" />
        <div className="skeleton-block skeleton-breakdown" />
      </div>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="statistics-error" role="alert">
      <span>!</span>
      <div>
        <h3>Chưa thể tải báo cáo</h3>
        <p>{message}</p>
      </div>
      <button type="button" onClick={onRetry}>
        Thử lại
      </button>
    </div>
  );
}
