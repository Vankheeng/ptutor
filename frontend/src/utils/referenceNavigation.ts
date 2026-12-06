export interface ReferenceNavigationTarget {
  to: string;
  label: string;
}

export function referenceNavigation(
  basePath: '/student' | '/tutor',
  referenceType: string | null | undefined,
  referenceId: string | null | undefined,
  eventType?: string | null
): ReferenceNavigationTarget | null {
  if (!referenceType || !referenceId) return null;

  const id = encodeURIComponent(referenceId);
  const tutor = basePath === '/tutor';

  const isContactShareEvent =
    eventType === 'CONTACT_SHARE_REQUESTED' ||
    eventType === 'CONTACT_SHARE_APPROVED' ||
    eventType === 'CONTACT_SHARE_REJECTED';
  if (referenceType === 'TUTOR_STUDENT_REQUEST' && isContactShareEvent) {
    const [requestId, proposalId] = referenceId.split(':');
    if (requestId && proposalId) {
      const key = tutor ? 'proposalId' : 'offerId';
      return {
        to: `${basePath}/studying-requests/${encodeURIComponent(requestId)}?${key}=${encodeURIComponent(proposalId)}`,
        label: tutor ? 'Xem chi tiết ứng tuyển' : 'Xem chi tiết đề nghị'
      };
    }
  }
  if (referenceType === 'STUDENT_TUTOR_REQUEST' && isContactShareEvent) {
    if (!tutor && !referenceId.includes(':')) {
      return { to: `/student/applications/${id}`, label: 'Xem chi tiết ứng tuyển' };
    }
    if (tutor) {
      const [teachingRequestId, applicationId] = referenceId.split(':');
      if (teachingRequestId && applicationId) {
        return {
          to: `/tutor/sections/teaching-requests/${encodeURIComponent(teachingRequestId)}?applicationId=${encodeURIComponent(applicationId)}`,
          label: 'Xem chi tiết đề nghị'
        };
      }
    }
  }

  if (referenceType === 'TEACHING_REQUEST' && !tutor) {
    return { to: `/student/teaching-requests/${id}`, label: 'Xem chi tiết yêu cầu dạy' };
  }
  if (referenceType === 'TUTOR_STUDENT_REQUEST' && !tutor) {
    return { to: '/student/tutor-offers', label: 'Xem đề nghị từ gia sư' };
  }
  if (referenceType === 'STUDENT_TUTOR_REQUEST' && tutor) {
    return { to: '/tutor/applications', label: 'Xem ứng tuyển' };
  }

  switch (referenceType) {
    case 'CONTRACT':
      return tutor
        ? { to: `/tutor/sections/contracts/${id}`, label: 'Xem hợp đồng' }
        : { to: `/student/contracts/${id}`, label: 'Xem chi tiết hợp đồng' };
    case 'STUDYING_REQUEST':
      return { to: `${basePath}/studying-requests/${id}`, label: 'Xem chi tiết yêu cầu học' };
    case 'TEACHING_REQUEST':
      return tutor
        ? { to: `/tutor/sections/teaching-requests/${id}`, label: 'Xem chi tiết yêu cầu dạy' }
        : { to: '/student/teaching-requests', label: 'Xem yêu cầu dạy' };
    case 'CERTIFICATE':
      return tutor
        ? { to: '/tutor/profile?tab=certificates', label: 'Xem chứng chỉ' }
        : { to: '/student/profile', label: 'Xem hồ sơ' };
    case 'USER':
      return { to: `${basePath}/profile`, label: 'Xem hồ sơ' };
    case 'COMPLAINT':
      return { to: `${basePath}/complaints/${id}`, label: 'Xem khiếu nại' };
    case 'SUPPORT_REQUEST':
      return { to: `${basePath}/support-requests/${id}`, label: 'Xem yêu cầu hỗ trợ' };
    case 'LESSON':
      return { to: tutor ? '/tutor/sections/calendar' : '/student/calendar', label: 'Xem lịch học' };
    case 'INSTALLMENT':
      return { to: tutor ? '/tutor/sections/contracts' : '/student/contracts', label: 'Xem hợp đồng' };
    case 'REFUND_REQUEST':
      return { to: `${basePath}/refund-requests/${id}`, label: 'Xem yêu cầu hoàn tiền' };
    case 'WITHDRAWAL_REQUEST':
      return { to: `${basePath}/wallet/transactions/WITHDRAWAL/${id}`, label: 'Xem yêu cầu rút tiền' };
    case 'WALLET_TRANSACTION':
      return { to: `${basePath}/wallet/transactions/WALLET_TRANSACTION/${id}`, label: 'Xem giao dịch' };
    case 'PAYMENT':
      return { to: `${basePath}/wallet/transactions/PAYMENT/${id}`, label: 'Xem giao dịch' };
    case 'TUTOR_STUDENT_REQUEST':
      return { to: tutor ? '/tutor/proposals' : '/student/applications', label: 'Xem yêu cầu' };
    case 'STUDENT_TUTOR_REQUEST':
      return { to: tutor ? '/tutor/students' : '/student/applications', label: 'Xem yêu cầu' };
    default:
      return null;
  }
}
