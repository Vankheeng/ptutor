import { useCallback } from 'react';
import { useResource } from '../../../hooks/useResource';
import { getAssistantStats } from '../../../services/adminAssistantApi';
import { AdminState } from '../components/AdminUi';
import { fallbackLabels } from './kbFormat';
import './kb-admin.css';

const groundedLabels: Record<string, string> = {
  FULL: 'Có căn cứ đầy đủ',
  PARTIAL: 'Có căn cứ một phần',
  NONE: 'Không thể trả lời'
};

function percent(part: number, total: number) {
  return total ? Math.round((100 * part) / total) : 0;
}

function reasonLabel(code: string) {
  if (code === 'MODEL_ERROR') return 'Lỗi xử lý của trợ lý';
  if (code === 'OUT_OF_SCOPE_MODEL') return 'Ngoài phạm vi theo đánh giá của trợ lý';
  if (fallbackLabels[code]) return fallbackLabels[code];
  if (code.includes('TIMEOUT')) return 'Quá thời gian kiểm chứng';
  if (code.includes('VERIFY')) return 'Không đủ căn cứ kiểm chứng';
  if (code.includes('SCOPE')) return 'Ngoài phạm vi hỗ trợ';
  return 'Lý do khác';
}

export function AssistantStatsPage() {
  const load = useCallback((signal: AbortSignal) => getAssistantStats(signal), []);
  const { data, error, isLoading } = useResource(load);
  if (!data) return <div className="admin-page"><AdminState loading={isLoading} error={error} /></div>;

  const votes = data.feedback.up + data.feedback.down;
  const grounded = Object.entries(data.grounded).filter(([, count]) => count > 0);
  const reasons = Object.entries(data.fallbackReasons).filter(([, count]) => count > 0);
  const reasonTotal = reasons.reduce((sum, [, count]) => sum + count, 0);

  return (
    <div className="admin-page kb-stats-page">
      <header className="kb-stats-heading">
        <span className="kb-stats-eyebrow">Tổng quan 30 ngày gần đây</span>
        <h1 className="admin-title">Thống kê trợ lý</h1>
      </header>
      <div className="kb-stats-cards">
        <div className="admin-card kb-stats-card"><span>Lượt trao đổi</span><strong>{data.turns.toLocaleString('vi-VN')}</strong><small>Tổng số câu trả lời của trợ lý</small></div>
        <div className="admin-card kb-stats-card"><span>Trả lời có căn cứ</span><strong>{percent(data.grounded.FULL ?? 0, data.turns)}%</strong><small>{(data.grounded.FULL ?? 0).toLocaleString('vi-VN')} lượt đầy đủ căn cứ</small></div>
        <div className="admin-card kb-stats-card"><span>Thời gian phản hồi</span><strong>{(data.latencyMs.p50 / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giây</strong><small>Trung vị – 95% lượt dưới {(data.latencyMs.p95 / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} giây</small></div>
        <div className="admin-card kb-stats-card"><span>Mức độ hài lòng</span><strong>{votes ? `${percent(data.feedback.up, votes)}%` : '—'}</strong><small>{data.feedback.up} hài lòng – {data.feedback.down} chưa hài lòng</small></div>
      </div>
      <div className="kb-stats-panels">
        <section className="admin-card admin-card-pad kb-stats-panel">
          <div className="kb-stats-panel-head"><h2>Kết quả trả lời</h2><span>{data.turns.toLocaleString('vi-VN')} lượt</span></div>
          {grounded.length ? <ul className="kb-stats-bars">{grounded.map(([key, count]) => <li key={key}><div><span>{groundedLabels[key] ?? 'Kết quả khác'}</span><strong>{count.toLocaleString('vi-VN')} lượt – {percent(count, data.turns)}%</strong></div><span className="admin-meter"><span style={{ width: `${percent(count, data.turns)}%` }} /></span></li>)}</ul> : <p className="kb-muted">Chưa có dữ liệu kết quả.</p>}
          <p className="kb-stats-note">Lượng dữ liệu xử lý trung bình: {Math.round(data.tokensPerTurn).toLocaleString('vi-VN')} đơn vị mỗi lượt.</p>
        </section>
        <section className="admin-card admin-card-pad kb-stats-panel">
          <div className="kb-stats-panel-head"><h2>Lý do chưa trả lời đầy đủ</h2><span>{reasonTotal.toLocaleString('vi-VN')} lượt</span></div>
          {reasons.length ? <ul className="kb-stats-bars">{reasons.map(([key, count]) => <li key={key}><div><span>{reasonLabel(key)}</span><strong>{count.toLocaleString('vi-VN')} lượt – {percent(count, reasonTotal)}%</strong></div><span className="admin-meter"><span style={{ width: `${percent(count, reasonTotal)}%` }} /></span></li>)}</ul> : <p className="kb-muted">Chưa ghi nhận lý do nào trong khoảng thời gian này.</p>}
        </section>
      </div>
    </div>
  );
}
