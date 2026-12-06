import { useCallback, useState } from 'react';
import { useResource } from '../../hooks/useResource';
import { getRecommendationWeights, type RecommendationWeightModel } from '../../services/adminRecommendationWeightApi';
import { formatDateTime } from './adminFormat';
import { AdminState } from './components/AdminUi';
import './recommendation-weights.css';

const modelNames: Record<string, string> = {
  A_S2T: 'Mức phù hợp gia sư với học viên',
  A_T2S: 'Mức phù hợp học viên với gia sư',
  B_S2T: 'Khả năng gia sư nhận lời',
  B_T2S: 'Khả năng học viên chấp nhận'
};

const featureNames: Record<string, string> = {
  sem: 'Nội dung tương đồng', need: 'Nhu cầu', price: 'Học phí', style: 'Phong cách',
  sched: 'Lịch học', area: 'Khu vực', segment: 'Đối tượng', hist: 'Lịch sử',
  fitSegment: 'Phù hợp đối tượng', fitSched: 'Phù hợp lịch học', fitPrice: 'Phù hợp học phí',
  fitQuality: 'Chất lượng', fitStyle: 'Phù hợp phong cách'
};

const percent = (value: number) => `${new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(value * 100)}%`;

function WeightCard({ item }: { item: RecommendationWeightModel }) {
  const active = item.versions.find((version) => version.version === item.activeVersion);
  const latest = item.versions[0];
  const usingLearned = item.mode === 'ACTIVE' && Boolean(active);
  const weights = usingLearned ? active!.weights : item.prior;
  const status = item.mode === 'SHADOW' ? 'Đang học thử'
    : item.mode === 'OFF' ? 'Tạm tắt tự học'
      : usingLearned ? 'Đang dùng bản học' : 'Đang dùng trọng số gốc';
  const subtitle = usingLearned ? `Phiên bản ${active!.version}`
    : item.mode === 'SHADOW' ? 'Kết quả vẫn dùng trọng số gốc'
      : `${item.features.length} yếu tố đánh giá`;

  return (
    <section className="admin-card rec-weights-card">
      <header className="rec-weights-card-header">
        <div>
          <h2>{modelNames[item.model] ?? 'Mô hình gợi ý'}</h2>
          <p>{subtitle}</p>
        </div>
        <span className={`admin-badge admin-badge-${usingLearned ? 'success' : item.mode === 'SHADOW' ? 'pending' : 'neutral'}`}>
          {status}
        </span>
      </header>

      <div className="rec-weights-card-body">
        <div className="rec-weights-list-heading">
          <h3>Mức ảnh hưởng của từng yếu tố</h3>
          <span>Trọng số đang dùng</span>
        </div>
        <div className="rec-weights-list">
          {item.features.map((feature) => {
            const current = Number(weights[feature] ?? 0);
            const original = Number(item.prior[feature] ?? 0);
            const changed = Math.abs(current - original) > 0.00005;
            return (
              <div className="rec-weights-factor" key={feature}>
                <div className="rec-weights-factor-label">
                  <span>{featureNames[feature] ?? 'Yếu tố khác'}</span>
                  <strong>{percent(current)}</strong>
                </div>
                <div className="rec-weights-track" aria-hidden="true">
                  <span style={{ width: `${Math.max(0, Math.min(100, current * 100))}%` }} />
                </div>
                {changed && <small>Trọng số gốc: {percent(original)}</small>}
              </div>
            );
          })}
        </div>
      </div>

      <footer className="rec-weights-card-footer">
        <span>{latest ? `Bản học gần nhất: ${formatDateTime(latest.createdAt)}` : 'Chưa có bản học'}</span>
        <details className="rec-weights-history">
          <summary>Lịch sử phiên bản ({item.versions.length})</summary>
          {item.versions.length ? (
            <ul>
              {item.versions.map((version) => (
                <li key={version.version}>
                  <div>
                    <strong>Phiên bản {version.version}</strong>
                    <span>Tạo lúc {formatDateTime(version.createdAt)}</span>
                    {version.trainedUntil && <span>Dữ liệu học đến {formatDateTime(version.trainedUntil)}</span>}
                  </div>
                  <small>{version.sampleCount.toLocaleString('vi-VN')} mẫu</small>
                  {version.active && <span className="admin-badge admin-badge-success">Được chọn</span>}
                </li>
              ))}
            </ul>
          ) : <p>Chưa có phiên bản nào.</p>}
        </details>
      </footer>
    </section>
  );
}

export function AdminRecommendationWeightsPage() {
  const [revision, setRevision] = useState(0);
  const load = useCallback((signal: AbortSignal) => getRecommendationWeights(signal), []);
  const { data, error, isLoading } = useResource(load, revision);
  return (
    <div className="admin-page rec-weights-page">
      <div className="admin-section-heading">
        <div>
          <h1 className="admin-title">Trọng số gợi ý</h1>
          <p className="rec-weights-intro">Các yếu tố ảnh hưởng đến kết quả ghép đôi gia sư và học viên.</p>
        </div>
        <button className="admin-button secondary" type="button" onClick={() => setRevision((value) => value + 1)}>Làm mới</button>
      </div>
      {error && <AdminState error={error} />}
      {isLoading && !data && <AdminState loading />}
      {data && <div className="rec-weights-grid">{data.models.map((item) => <WeightCard key={item.model} item={item} />)}</div>}
    </div>
  );
}
