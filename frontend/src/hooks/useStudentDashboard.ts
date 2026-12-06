import { useCallback } from 'react';
import { getMyRefundRequests, getStudentContractLessons } from '../services/refundApi';
import { getContracts, getInstallments } from '../services/studentApi';
import { useResource } from './useResource';
import { collectDashboardPages, loadDashboardContracts } from '../pages/student/studentDashboardData';

export function useStudentDashboard() {
  const loadContracts = useCallback(
    (signal: AbortSignal) => collectDashboardPages((page) => getContracts(undefined, page, 100, signal), signal),
    []
  );
  const contracts = useResource(loadContracts);

  const loadLessons = useCallback(
    (signal: AbortSignal) =>
      contracts.data
        ? loadDashboardContracts(contracts.data, (id) => getStudentContractLessons(id, signal), signal)
        : Promise.resolve(null),
    [contracts.data]
  );
  const loadInstallments = useCallback(
    (signal: AbortSignal) =>
      contracts.data
        ? loadDashboardContracts(
            contracts.data.filter((contract) => contract.status === 'ACTIVE'),
            (id) => getInstallments(id, signal),
            signal
          )
        : Promise.resolve(null),
    [contracts.data]
  );
  const loadHeldLessons = useCallback(async (signal: AbortSignal) => {
    const loadOpenRefunds = (status: 'PENDING' | 'IN_REVIEW') =>
      collectDashboardPages((page) => getMyRefundRequests(page, signal, status, 100), signal);
    const results = await Promise.all([loadOpenRefunds('PENDING'), loadOpenRefunds('IN_REVIEW')]);
    return new Set(results.flat().flatMap((refund) => refund.disputedLessons.map((lesson) => lesson.lessonId)));
  }, []);

  return {
    contracts,
    lessons: useResource(loadLessons),
    installments: useResource(loadInstallments),
    heldLessons: useResource(loadHeldLessons)
  };
}
