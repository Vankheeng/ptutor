import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { clearStoredTokens } from '../../auth/authStorage';
import { useAuth } from '../../auth/useAuth';
import { notifyGlobalToast } from '../../components/ui/globalToast';
import { ApiError } from '../../services/httpClient';
import { getPayment, type Payment } from '../../services/studentApi';
import { formatCurrency } from '../../utils/formatters';
import { isPaymentId, paymentResultTarget } from '../../utils/paymentResult';
import './PaymentResultPage.css';

const statusMessages: Record<string, string> = {
  PAID: 'Thanh toán thành công.',
  PENDING: 'Đang xác nhận thanh toán.',
  FAILED: 'Thanh toán thất bại.',
  CANCELLED: 'Giao dịch đã bị hủy.',
  REFUNDED: 'Giao dịch đã được hoàn tiền.'
};

const paymentTypeLabels: Record<string, string> = {
  STUDYING_REQUEST_FEE: 'Phí đăng yêu cầu tìm gia sư',
  TEACHING_REQUEST_FEE: 'Phí đăng yêu cầu dạy học',
  TUITION_PAYMENT: 'Thanh toán học phí',
  WALLET_TOP_UP: 'Nạp tiền vào ví PTutor'
};

const pollLimit = 5;
const pollIntervalMs = 2000;

export function PaymentResultPage() {
  const [params] = useSearchParams();
  const paymentId = params.get('paymentId');
  const { isLoading, user } = useAuth();
  const role = user?.role;

  return (
    <main className="payment-result">
      <section className="payment-result-panel" aria-labelledby="payment-result-title">
        <h1 id="payment-result-title">Kết quả thanh toán</h1>
        {!isPaymentId(paymentId) ? (
          <>
            <p role="alert">Đường dẫn thiếu mã giao dịch hợp lệ.</p>
            <Link to="/">Về trang chính</Link>
          </>
        ) : isLoading ? (
          <p role="status">Đang khôi phục phiên đăng nhập…</p>
        ) : !user ? (
          <>
            <p>Đăng nhập để xem kết quả giao dịch.</p>
            <Link to="/login" state={{ returnPaymentId: paymentId }}>
              Đăng nhập
            </Link>
          </>
        ) : role === 'STUDENT' || role === 'TUTOR' ? (
          <PaymentResultDetails key={`${user.userId}:${paymentId}`} paymentId={paymentId} role={role} />
        ) : (
          <>
            <p role="alert">Tài khoản này không có quyền xem kết quả giao dịch.</p>
            <Link to="/">Về trang chính</Link>
          </>
        )}
      </section>
    </main>
  );
}

function PaymentResultDetails({ paymentId, role }: { paymentId: string; role: 'STUDENT' | 'TUTOR' }) {
  const navigate = useNavigate();
  const [payment, setPayment] = useState<Payment | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [checking, setChecking] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;

    const check = async (remainingPolls: number) => {
      try {
        const result = await getPayment(paymentId, controller.signal);
        if (controller.signal.aborted) return;
        const { status } = result;
        if (status === 'PAID' || status === 'FAILED' || status === 'CANCELLED') {
          const target = paymentResultTarget(role, result);
          if (target) {
            notifyGlobalToast(statusMessages[status], status === 'PAID' ? 'success' : 'error');
            navigate(target.to, { replace: true });
            return;
          }
        }
        setPayment(result);
        if (status === 'PENDING' && remainingPolls > 0) {
          timer = window.setTimeout(() => void check(remainingPolls - 1), pollIntervalMs);
        } else {
          setChecking(false);
        }
      } catch (caught) {
        if (controller.signal.aborted) return;
        const failure = caught instanceof ApiError ? caught : new ApiError('Chưa thể kết nối. Vui lòng thử lại.');
        if (failure.status === 401 || failure.status === 403 || failure.status === 404) {
          setPayment(null);
        }
        setError(failure);
        setChecking(false);
      }
    };

    void check(pollLimit);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [attempt, navigate, paymentId, role]);

  const retry = () => {
    setError(null);
    setChecking(true);
    setAttempt((current) => current + 1);
  };

  const status = payment?.status;
  const forbidden = error?.status === 403 || error?.status === 404;

  return (
    <>
      {payment ? (
        <>
          <p className="payment-result-status" role="status">
            {statusMessages[payment.status] ?? 'Chưa xác định được trạng thái giao dịch.'}
          </p>
          <dl className="payment-result-fields">
            <div>
              <dt>Loại giao dịch</dt>
              <dd>{paymentTypeLabels[payment.paymentType] ?? 'Thanh toán'}</dd>
            </div>
            <div>
              <dt>Số tiền giao dịch</dt>
              <dd>{formatCurrency(payment.amount)}</dd>
            </div>
            <div>
              <dt>Mã giao dịch</dt>
              <dd>{payment.transactionCode || payment.id}</dd>
            </div>
          </dl>
        </>
      ) : checking ? (
        <p role="status">Đang tải thông tin giao dịch…</p>
      ) : null}
      {status === 'PENDING' && !checking && !error && (
        <p>Hệ thống chưa nhận được xác nhận cuối cùng. Bạn có thể kiểm tra lại sau.</p>
      )}
      {error && (
        <p role="alert">{forbidden ? 'Không tìm thấy giao dịch hoặc bạn không có quyền xem.' : error.message}</p>
      )}
      <div className="payment-result-actions">
        {error?.status === 401 ? (
          <Link to="/login" state={{ returnPaymentId: paymentId }} onClick={clearStoredTokens}>
            Đăng nhập lại
          </Link>
        ) : !checking && !forbidden && (error || status === 'PENDING') ? (
          <button type="button" onClick={retry}>
            Kiểm tra lại
          </button>
        ) : null}
        <Link to="/">Về trang chính</Link>
      </div>
    </>
  );
}
