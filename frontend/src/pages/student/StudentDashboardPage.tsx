import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/useAuth';
import { confirmationDeadline, formatMoney } from '../../components/refund/refundFormat';
import { Icon, type IconName } from '../../components/ui/Icon';
import { useStudentDashboard } from '../../hooks/useStudentDashboard';
import type { ContractLesson } from '../../services/refundApi';
import type { Contract, Installment } from '../../services/studentApi';
import {
  canConfirmDashboardLesson,
  dashboardProgress,
  dashboardWeeks,
  dashboardWindow,
  isInstallmentDueSoon,
  isUpcoming
} from './studentDashboardData';
import './student-dashboard.css';

const weekOptions = [4, 8, 12] as const;
const unavailable = 'Chưa tải được dữ liệu';

type DashboardState = 'loading' | 'error' | 'ready';
type TaskDetails =
  { kind: 'lesson'; lesson: ContractLesson } | { kind: 'installment'; installment: Installment } | { kind: 'sign' };
type DashboardTask = {
  id: string;
  contract: Contract;
  title: string;
  description: string;
  deadline: number;
  badge?: 'Quá hạn' | 'Sắp đến hạn';
} & TaskDetails;

function dataState(loaded: boolean, failed: boolean): DashboardState {
  return failed ? 'error' : loaded ? 'ready' : 'loading';
}

function contractLabel(contract: Contract) {
  return [contract.subjectName, contract.gradeName].filter(Boolean).join(' · ') || 'Hợp đồng học tập';
}

function tutorLabel(contract: Contract) {
  const name = [contract.tutorFirstName, contract.tutorLastName].filter(Boolean).join(' ');
  return name ? `Gia sư ${name}` : 'Chưa có thông tin gia sư';
}

function formatDay(day: string) {
  return day.slice(5).split('-').reverse().join('/');
}

export function StudentDashboardPage() {
  const { user } = useAuth();
  const dashboard = useStudentDashboard();
  const [weekCount, setWeekCount] = useState<(typeof weekOptions)[number]>(4);
  const [params, setParams] = useSearchParams();
  const now = new Date();
  const { today, endExclusive } = dashboardWindow(now);
  const name = [user?.profile?.firstName, user?.profile?.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ');

  const contracts = dashboard.contracts.data ?? [];
  const activeContracts = contracts.filter((contract) => contract.status === 'ACTIVE');
  const lessonEntries = dashboard.lessons.data?.entries ?? [];
  const installments = dashboard.installments.data?.entries ?? [];
  const heldIds = dashboard.heldLessons.data;
  const contractError = Boolean(dashboard.contracts.error);
  const lessonError = contractError || Boolean(dashboard.lessons.error);
  const contractState = dataState(dashboard.contracts.data !== null, contractError);
  const visibleLessonState = dataState(
    dashboard.lessons.data !== null,
    lessonError ||
      contracts.some(
        (contract) => contract.status !== 'CANCELLED' && dashboard.lessons.data?.failedContractIds.has(contract.id)
      )
  );
  const chartState = dataState(
    dashboard.lessons.data !== null,
    lessonError || Boolean(dashboard.lessons.data?.failedContractIds.size)
  );
  const confirmationState = dataState(
    visibleLessonState === 'ready' && heldIds !== null,
    visibleLessonState === 'error' || Boolean(dashboard.heldLessons.error)
  );
  const feesState = dataState(
    dashboard.installments.data !== null,
    contractError || Boolean(dashboard.installments.error || dashboard.installments.data?.failedContractIds.size)
  );

  const upcoming = lessonEntries
    .filter(({ contract, item }) => contract.status !== 'CANCELLED' && isUpcoming(item, now, endExclusive))
    .sort((a, b) => `${a.item.date}T${a.item.startTime}`.localeCompare(`${b.item.date}T${b.item.startTime}`));
  const confirmations = heldIds
    ? lessonEntries.filter(
        ({ contract, item }) => contract.status !== 'CANCELLED' && canConfirmDashboardLesson(item, now, heldIds)
      )
    : [];
  const dueSoon = installments.filter(({ item }) => isInstallmentDueSoon(item, today, endExclusive));
  const tasks: DashboardTask[] = [];
  for (const { contract, item } of installments) {
    const { dueDate } = item;
    if (item.status !== 'PENDING' || !dueDate || dueDate >= endExclusive) continue;
    tasks.push({
      kind: 'installment',
      id: item.id,
      contract,
      installment: item,
      title: `Học phí ${contractLabel(contract)}`,
      description: `Hạn ${formatDay(dueDate)} · ${formatMoney(item.amount)}`,
      deadline: new Date(`${dueDate}T23:59:59.999`).getTime(),
      badge: dueDate < today ? 'Quá hạn' : 'Sắp đến hạn'
    });
  }
  for (const { contract, item } of confirmations) {
    const deadline = confirmationDeadline(item.markedTaughtAt);
    tasks.push({
      kind: 'lesson',
      id: item.id,
      contract,
      lesson: item,
      title: `Xác nhận buổi ${contract.subjectName || item.title || 'học'}`,
      description: `Buổi học ngày ${formatDay(item.date)}`,
      deadline: deadline?.getTime() ?? Infinity,
      badge: deadline && deadline < now ? 'Quá hạn' : undefined
    });
  }
  if (user?.userId) {
    for (const contract of contracts) {
      if (contract.status !== 'PENDING' || contract.createdByUserId === user.userId) continue;
      tasks.push({
        kind: 'sign',
        id: contract.id,
        contract,
        title: `Hợp đồng chờ ký · ${contractLabel(contract)}`,
        description: tutorLabel(contract),
        deadline: Infinity
      });
    }
  }
  tasks.sort(
    (left, right) =>
      Number(right.badge === 'Quá hạn') - Number(left.badge === 'Quá hạn') || left.deadline - right.deadline
  );
  const taskState =
    confirmationState === 'error' || feesState === 'error'
      ? 'error'
      : confirmationState === 'loading' || feesState === 'loading' || contractState === 'loading'
        ? 'loading'
        : 'ready';
  const recordId = params.get('lessonId') || params.get('installmentId');
  const record = recordId
    ? tasks.find((task) => task.id === recordId && task.kind === (params.has('lessonId') ? 'lesson' : 'installment'))
    : undefined;

  const weeks = dashboardWeeks(
    lessonEntries.map(({ item }) => item),
    now,
    weekCount
  );

  return (
    <div className="student-learning-dashboard">
      <section className="sld-banner">
        <div>
          <span>GÓC HỌC TẬP CỦA BẠN</span>
          <h1>Chào mừng trở lại{name ? `, ${name}` : ''}!</h1>
        </div>
        <DashboardBook />
      </section>

      <section className="sld-panel sld-stats" aria-label="Chỉ số học tập">
        <Stat label="Hợp đồng đang học" value={activeContracts.length} state={contractState} icon="contract" />
        <Stat label="Buổi học trong 7 ngày tới" value={upcoming.length} state={visibleLessonState} icon="calendar" />
        <Stat label="Buổi chờ xác nhận" value={confirmations.length} state={confirmationState} icon="history" />
        <Stat
          label="Học phí đến hạn trong 7 ngày"
          value={formatMoney(dueSoon.reduce((sum, { item }) => sum + item.amount, 0))}
          state={feesState}
          icon="wallet"
        />
      </section>

      <section className="sld-panel sld-chart-panel" aria-labelledby="sld-chart-heading">
        <header className="sld-heading">
          <h2 id="sld-chart-heading">Buổi đã học theo tuần</h2>
          <div className="sld-week-picker" role="group" aria-label="Khoảng thời gian biểu đồ">
            {weekOptions.map((count) => (
              <button key={count} type="button" aria-pressed={count === weekCount} onClick={() => setWeekCount(count)}>
                {count} tuần
              </button>
            ))}
          </div>
        </header>
        {chartState === 'ready' ? <WeeklyChart weeks={weeks} /> : <StateNotice state={chartState} />}
      </section>

      <div className="sld-work">
        <section className="sld-panel" aria-labelledby="sld-tasks-heading">
          <header className="sld-heading">
            <h2 id="sld-tasks-heading">Cần xử lý</h2>
          </header>
          {tasks.length > 0 && (
            <ul className="sld-list">
              {tasks.map((task) => (
                <li key={`${task.kind}-${task.id}`}>
                  <div className="sld-row-text">
                    <strong>{task.title}</strong>
                    {task.badge && (
                      <span className={`sld-badge ${task.badge === 'Quá hạn' ? 'is-overdue' : ''}`}>{task.badge}</span>
                    )}
                    <small>{task.description}</small>
                  </div>
                  <Link
                    className="sld-link"
                    to={
                      task.kind === 'sign'
                        ? `/student/contracts/${task.contract.id}`
                        : `?${task.kind === 'lesson' ? 'lessonId' : 'installmentId'}=${encodeURIComponent(task.id)}`
                    }
                    aria-haspopup={task.kind === 'sign' ? undefined : 'dialog'}
                  >
                    {task.kind === 'lesson'
                      ? 'Xem buổi học'
                      : task.kind === 'installment'
                        ? 'Xem kỳ thanh toán'
                        : 'Xem hợp đồng chờ ký'}{' '}
                    →
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {(taskState !== 'ready' || tasks.length === 0) && (
            <StateNotice state={taskState} empty="Không có việc cần xử lý." />
          )}
        </section>

        <section className="sld-panel" aria-labelledby="sld-upcoming-heading">
          <header className="sld-heading">
            <h2 id="sld-upcoming-heading">Lịch học sắp tới</h2>
            <Link className="sld-link" to="/student/calendar">
              Xem lịch học →
            </Link>
          </header>
          {visibleLessonState !== 'ready' || !upcoming.length ? (
            <StateNotice state={visibleLessonState} empty="Chưa có buổi học sắp tới." />
          ) : (
            <ul className="sld-list sld-upcoming">
              {upcoming.slice(0, 3).map(({ contract, item }, index) => (
                <li key={item.id}>
                  <time className={`sld-date ${index === 0 ? 'is-next' : ''}`} dateTime={item.date}>
                    <strong>{item.date.slice(8, 10)}</strong>
                    <small>THG {item.date.slice(5, 7)}</small>
                  </time>
                  <div className="sld-row-text">
                    <strong>{contractLabel(contract)}</strong>
                    <small>{tutorLabel(contract)}</small>
                  </div>
                  <strong className="sld-hours">
                    {item.startTime.slice(0, 5)}–{item.endTime.slice(0, 5)}
                  </strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="sld-panel" aria-labelledby="sld-progress-heading">
        <header className="sld-heading">
          <h2 id="sld-progress-heading">Tiến độ từng hợp đồng</h2>
        </header>
        {contractState !== 'ready' || !activeContracts.length ? (
          <StateNotice state={contractState} empty="Chưa có hợp đồng đang học." />
        ) : (
          <ul className="sld-list sld-progress">
            {activeContracts.map((contract) => {
              const state = dataState(
                dashboard.lessons.data !== null,
                lessonError || Boolean(dashboard.lessons.data?.failedContractIds.has(contract.id))
              );
              const progress = dashboardProgress(
                lessonEntries.filter((entry) => entry.contract.id === contract.id).map(({ item }) => item),
                contract.totalLessons
              );
              return (
                <li key={contract.id}>
                  <div className="sld-row-text">
                    <Link to={`/student/contracts/${contract.id}`}>{contractLabel(contract)}</Link>
                    <small>{tutorLabel(contract)}</small>
                  </div>
                  {state !== 'ready' ? (
                    <StateNotice state={state} />
                  ) : (
                    <>
                      {progress.percentage === null ? (
                        <small>Chưa có số buổi dự kiến</small>
                      ) : (
                        <progress
                          max={100}
                          value={progress.percentage}
                          aria-label={`Tiến độ ${contractLabel(contract)}`}
                        />
                      )}
                      <strong>
                        {progress.percentage === null
                          ? `${progress.studied} buổi đã học`
                          : `${progress.studied}/${contract.totalLessons} buổi`}
                      </strong>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {record && record.kind !== 'sign' && (
        <RecordDialog
          key={record.id}
          record={record}
          onClose={() => {
            const next = new URLSearchParams(params);
            next.delete('lessonId');
            next.delete('installmentId');
            setParams(next, { replace: true });
          }}
        />
      )}
    </div>
  );
}

function Stat({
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

function StateNotice({ state, empty }: { state: DashboardState; empty?: string }) {
  return (
    <p className={`sld-notice ${state === 'error' ? 'is-error' : ''}`} role={state === 'ready' ? undefined : 'status'}>
      {state === 'error' ? unavailable : state === 'loading' ? 'Đang tải…' : empty}
    </p>
  );
}

function WeeklyChart({ weeks }: { weeks: ReturnType<typeof dashboardWeeks> }) {
  const max = Math.max(...weeks.map(({ total }) => total));
  const step = Math.max(1, Math.ceil(max / 4));
  const summary = weeks
    .map(({ first, last, total }) => `${formatDay(first)}–${formatDay(last)}: ${total} buổi`)
    .join(', ');
  return (
    <div className={`sld-chart sld-chart-${weeks.length}`} role="img" aria-label={`Buổi đã học theo tuần. ${summary}`}>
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

function RecordDialog({
  record,
  onClose
}: {
  record: DashboardTask & Exclude<TaskDetails, { kind: 'sign' }>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  const isLesson = record.kind === 'lesson';
  return (
    <dialog ref={dialog} className="sld-record" aria-labelledby="sld-record-heading" onClose={onClose}>
      <header className="sld-heading">
        <h2 id="sld-record-heading">{isLesson ? 'Chi tiết buổi học' : 'Chi tiết kỳ thanh toán'}</h2>
        <button type="button" aria-label="Đóng" onClick={() => dialog.current?.close()}>
          ×
        </button>
      </header>
      <p>
        <strong>
          {isLesson ? record.lesson.title || contractLabel(record.contract) : contractLabel(record.contract)}
        </strong>
      </p>
      <p>
        {record.description}
        {isLesson ? ` · ${record.lesson.startTime.slice(0, 5)}–${record.lesson.endTime.slice(0, 5)}` : ''}
      </p>
      <Link className="sld-link" to={`/student/contracts/${record.contract.id}${isLesson ? '/lessons' : ''}`}>
        {isLesson ? 'Mở danh sách buổi học của hợp đồng' : 'Mở chi tiết hợp đồng'} →
      </Link>
    </dialog>
  );
}

function DashboardBook() {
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
