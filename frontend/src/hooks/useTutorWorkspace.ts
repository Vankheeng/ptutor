import { useCallback } from 'react';
import { useResource } from './useResource';
import { getContracts, type PageResponse } from '../services/studentApi';
import { collectDashboardPages, loadDashboardContracts } from '../pages/student/studentDashboardData';
import {
  filterTutorCertificates,
  getTutorContractLessons,
  getTutorProfile,
  getTutorProposals,
  type TutorCertificate,
  type TutorProfile,
  type TutorTeachingProposal
} from '../services/tutorApi';

export function useTutorProfile(revision = 0) {
  const load = useCallback((signal: AbortSignal) => getTutorProfile(signal), []);
  return useResource<TutorProfile>(load, revision);
}

export function useTutorCertificates(status?: TutorCertificate['status'], revision = 0) {
  const load = useCallback((signal: AbortSignal) => filterTutorCertificates(status, signal), [status]);
  return useResource<TutorCertificate[]>(load, revision);
}

export function useTutorProposals(status?: TutorTeachingProposal['status'], revision = 0) {
  const load = useCallback(
    async (signal: AbortSignal) => {
      const page = await getTutorProposals(status, signal);
      return page.content;
    },
    [status]
  );
  return useResource<TutorTeachingProposal[]>(load, revision);
}

export function useTutorProposalsPage(status: TutorTeachingProposal['status'] | undefined, page: number, revision = 0) {
  const load = useCallback((signal: AbortSignal) => getTutorProposals(status, signal, page, 10), [page, status]);
  return useResource<PageResponse<TutorTeachingProposal>>(load, revision);
}

export function useTutorDashboard(revision = 0) {
  const loadContracts = useCallback(
    (signal: AbortSignal) => collectDashboardPages((page) => getContracts(undefined, page, 100, signal), signal),
    []
  );
  const contracts = useResource(loadContracts);
  const loadLessons = useCallback(
    (signal: AbortSignal) =>
      contracts.data
        ? loadDashboardContracts(
            contracts.data.filter((contract) => contract.status !== 'PENDING'),
            (id) => collectDashboardPages((page) => getTutorContractLessons(id, signal, page), signal),
            signal
          )
        : Promise.resolve(null),
    [contracts.data]
  );
  return { contracts, lessons: useResource(loadLessons, revision) };
}
