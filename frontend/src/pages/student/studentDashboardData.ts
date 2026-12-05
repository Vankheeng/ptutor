import type { ContractLesson } from '../../services/refundApi';
import type { Contract, Installment, PageResponse } from '../../services/studentApi';

export type DashboardContractData<T> = {
  entries: { contract: Contract; item: T }[];
  failedContractIds: Set<string>;
};

export async function collectDashboardPages<T extends { id: string }>(
  load: (page: number) => Promise<Pick<PageResponse<T>, 'content' | 'totalPages'>>,
  signal: AbortSignal
) {
  const items = new Map<string, T>();
  let totalPages = 1;
  for (let page = 0; page < totalPages; page += 1) {
    signal.throwIfAborted();
    const result = await load(page);
    result.content.forEach((item) => items.set(item.id, item));
    totalPages = result.totalPages;
  }
  return [...items.values()];
}

export async function loadDashboardContracts<T extends { id: string }>(
  contracts: Contract[],
  load: (id: string) => Promise<T[]>,
  signal: AbortSignal
): Promise<DashboardContractData<T>> {
  const entries = new Map<string, { contract: Contract; item: T }>();
  const failedContractIds = new Set<string>();
  const batchSize = 6;
  for (let index = 0; index < contracts.length; index += batchSize) {
    signal.throwIfAborted();
    const batch = contracts.slice(index, index + batchSize);
    await Promise.all(
      batch.map(async (contract) => {
        try {
          (await load(contract.id)).forEach((item) => entries.set(item.id, { item, contract }));
        } catch {
          failedContractIds.add(contract.id);
        }
      })
    );
  }
  signal.throwIfAborted();
  return { entries: [...entries.values()], failedContractIds };
}

// Match the calendar's local wall-clock lesson times and Monday-first weeks.
export function dashboardDateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-');
}

function addDays(date: Date, days: number) {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

export function dashboardWindow(now: Date) {
  return { today: dashboardDateKey(now), endExclusive: dashboardDateKey(addDays(now, 7)) };
}

type DashboardLesson = Pick<ContractLesson, 'status' | 'date'>;

export function isStudied(lesson: DashboardLesson) {
  return lesson.status === 'CONFIRMED' || lesson.status === 'COMPLETED';
}

export function dashboardWeeks(lessons: DashboardLesson[], now: Date, count: 4 | 8 | 12) {
  const monday = addDays(now, -((now.getDay() + 6) % 7));
  return Array.from({ length: count }, (_, index) => {
    const first = dashboardDateKey(addDays(monday, (index - count + 1) * 7));
    const last = dashboardDateKey(addDays(monday, (index - count + 1) * 7 + 6));
    return {
      first,
      last,
      total: lessons.filter((lesson) => isStudied(lesson) && lesson.date >= first && lesson.date <= last).length
    };
  });
}

export function isUpcoming(
  lesson: DashboardLesson & Pick<ContractLesson, 'startTime'>,
  now: Date,
  endExclusive: string
) {
  return (
    lesson.status !== 'CANCELLED' &&
    lesson.status !== 'COMPLETED' &&
    lesson.date < endExclusive &&
    new Date(`${lesson.date}T${lesson.startTime}`) >= now
  );
}

export function canConfirmDashboardLesson(lesson: ContractLesson, now: Date, heldIds: Set<string>) {
  return (
    lesson.status === 'PENDING_CONFIRMATION' &&
    !heldIds.has(lesson.id) &&
    new Date(`${lesson.date}T${lesson.endTime}`) <= now
  );
}

export function isInstallmentDueSoon(installment: Installment, today: string, endExclusive: string) {
  const { status, dueDate } = installment;
  return status === 'PENDING' && !!dueDate && dueDate >= today && dueDate < endExclusive;
}

export function dashboardProgress(lessons: DashboardLesson[], planned: number | null | undefined) {
  const studied = lessons.filter(isStudied).length;
  return {
    studied,
    percentage: planned && planned > 0 ? Math.min(100, (studied / planned) * 100) : null
  };
}
