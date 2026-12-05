import { Icon, type IconName } from '../ui/Icon';
import type { dashboardWeeks } from '../../pages/student/studentDashboardData';

export type DashboardState = 'loading' | 'error' | 'ready';

const unavailable = 'Chưa tải được dữ liệu';

function formatDay(day: string) {
  return day.slice(5).split('-').reverse().join('/');
}

export function Stat({
  label,
  value,
  state,
  icon
}: {
  label: string;
  value: number | string;
  state: DashboardState;
  icon: IconName;
}) {
  return (
    <div className="sld-stat">
      <div>
        <small>{label}</small>
        {state === 'ready' ? <strong>{value}</strong> : <StateNotice state={state} />}
      </div>
      <span className="sld-stat-icon">
        <Icon name={icon} size={18} />
      </span>
    </div>
  );
}

export function StateNotice({ state, empty }: { state: DashboardState; empty?: string }) {
  return (
    <p className={`sld-notice ${state === 'error' ? 'is-error' : ''}`} role={state === 'ready' ? undefined : 'status'}>
      {state === 'error' ? unavailable : state === 'loading' ? 'Đang tải…' : empty}
    </p>
  );
}

export function WeeklyChart({
  weeks,
  label = 'Buổi đã học theo tuần'
}: {
  weeks: ReturnType<typeof dashboardWeeks>;
  label?: string;
}) {
  const max = Math.max(...weeks.map(({ total }) => total));
  const step = Math.max(1, Math.ceil(max / 4));
  const summary = weeks
    .map(({ first, last, total }) => `${formatDay(first)}–${formatDay(last)}: ${total} buổi`)
    .join(', ');
  return (
    <div className={`sld-chart sld-chart-${weeks.length}`} role="img" aria-label={`${label}. ${summary}`}>
      <div className="sld-chart-grid" aria-hidden="true">
        {[4, 3, 2, 1, 0].map((level) => (
          <div key={level} className="sld-chart-line" style={{ top: `${(4 - level) * 25}%` }}>
            <span>{level * step}</span>
          </div>
        ))}
      </div>
      <div
        className="sld-chart-bars"
        style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}
        aria-hidden="true"
      >
        {weeks.map(({ first, last, total }) => (
          <div className="sld-chart-week" key={first}>
            <div className="sld-chart-track">
              <div className="sld-chart-bar" style={{ height: `${(total / (step * 4)) * 100}%` }}>
                <strong>{total}</strong>
              </div>
            </div>
            <span className="sld-week-label">
              {formatDay(first)}–{formatDay(last)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardBook() {
  return (
    <svg className="sld-book" viewBox="0 0 345 152" aria-hidden="true">
      <path d="M5 142Q94-3 282 18M45 152Q154 34 343 23" fill="none" stroke="#ecb5ff" opacity=".16" />
      <path d="M86 65v16m-8-8h16m178 37v12m-6-6h12m-12-80v12m-6-6h12" fill="none" stroke="#f9d4ff" opacity=".55" />
      <circle cx="82" cy="119" r="2.5" fill="#f5c4ff" />
      <circle cx="310" cy="61" r="2" fill="#f5c4ff" />
      <path d="M113 62q31-12 68 7 32-17 68-7v67q-35-9-68 9-30-19-68-9Z" fill="#5e057f" opacity=".6" />
      <path d="M109 56q35-12 68 7 34-19 68-7v66q-38-10-68 10-32-20-68-10Z" fill="#d890f4" />
      <path d="M116 48q32-7 61 10v67q-30-19-61-10Z" fill="#f4d6ff" />
      <path d="M177 58q30-17 61-10v67q-31-8-61 10Z" fill="#ebbcfc" />
      <path
        d="M125 62q20-3 39 8m-39 4q20-3 39 8m-39 4q20-3 39 8m26-24q19-11 39-8m-39 20q19-11 39-8m-39 20q19-11 39-8"
        fill="none"
        stroke="#b66bd6"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="245" cy="49" r="17" fill="#fdeaff" />
      <path
        d="m239 49 4 4 8-10"
        fill="none"
        stroke="#8b00be"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
