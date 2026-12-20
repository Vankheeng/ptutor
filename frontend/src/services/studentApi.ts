import { ApiError, get, patch, post } from './httpClient';
import type { TeachingRequest } from '../types/api';

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface StudentScheduleLesson {
  id: string;
  title: string | null;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
}

export function getStudentLessons(signal?: AbortSignal) {
  return get<PageResponse<StudentScheduleLesson>>('/api/v1/students/me/lessons?page=0&size=100', { signal });
}

export type RequestStatus = 'DRAFT' | 'PENDING_REVIEW' | 'OPEN' | 'MATCHED' | 'CLOSED' | 'CANCELLED' | 'REJECTED';
export type ApplicationStatus = 'PENDING' | 'ACCEPTED' | 'CONNECTED' | 'REJECTED' | 'CANCELLED';
export type LearningMode = 'ONLINE' | 'OFFLINE';
export type ContractStatus = 'PENDING' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

export interface StudentAddress {
  detailAddress: string | null;
  districtId: string | null;
  districtName: string | null;
  provinceId: string | null;
  provinceName: string | null;
}

export interface StudentProfile {
  userId: string;
  studentId: string;
  email: string;
  status: 'ACTIVE' | 'INACTIVE' | 'BLOCKED';
  firstName: string | null;
  lastName: string | null;
  phone: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  dateOfBirth: string | null;
  avatarUrl: string | null;
  address: StudentAddress | null;
  introduction: string | null;
  learningStyle: string | null;
  personalityTags: string | null;
  goalsDescription: string | null;
  currentLevel: string | null;
  weakPoints: string | null;
}

export type PublicStudentProfile = Pick<
  StudentProfile,
  | 'studentId'
  | 'firstName'
  | 'lastName'
  | 'avatarUrl'
  | 'introduction'
  | 'learningStyle'
  | 'personalityTags'
  | 'goalsDescription'
  | 'currentLevel'
  | 'weakPoints'
> & { districtName: string | null; provinceName: string | null };

export interface Availability {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export interface StudyingRequest {
  id: string;
  studentId: string;
  subjectId: string | null;
  subjectName: string | null;
  gradeId: string;
  gradeName: string;
  districtId: string | null;
  districtName: string | null;
  title: string;
  description: string | null;
  note: string | null;
  detailAddress: string | null;
  minPrice: number | null;
  maxPrice: number | null;
  learningGoals: string | null;
  learningMode: LearningMode;
  preferredSchedule: string | null;
  availabilities: Availability[];
  status: RequestStatus;
  createdAt: string;
  updatedAt: string;
}

export type StudentStudyingRequestDetail = Omit<StudyingRequest, 'preferredSchedule'> & {
  paidAt: string | null;
};

export interface TutorOffer {
  studentContactShareStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | null;
  id: string;
  tutorId: string;
  tutorFirstName: string | null;
  tutorLastName: string | null;
  tutorEmail: string;
  tutorPhone?: string | null;
  contactShareStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | null;
  tutorContactUrl: string | null;
  studyingRequestId: string;
  studyingRequestTitle: string | null;
  subjectId?: string;
  subjectName: string;
  gradeId: string;
  gradeName: string;
  proposedPrice: number;
  teachingMode: LearningMode;
  preferredSchedule: string | null;
  message: string | null;
  status: ApplicationStatus;
  nextStep: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudentApplication {
  contactShareStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | null;
  tutorContactShareStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | null;
  tutorContactUrl: string | null;
  id: string;
  teachingRequestId: string;
  teachingRequestTitle: string | null;
  teachingRequestStatus: RequestStatus;
  subjectId: string | null;
  subjectName: string | null;
  customSubjectName: string | null;
  tutorId: string;
  tutorFirstName: string | null;
  tutorLastName: string | null;
  tutorEmail: string;
  gradeId: string;
  gradeName: string;
  proposedPrice: number;
  learningMode: LearningMode;
  preferredSchedule: string | null;
  preferredProvinceId: string | null;
  preferredProvinceName: string | null;
  preferredDistrictId: string | null;
  preferredDistrictName: string | null;
  detailAddress: string | null;
  message: string | null;
  status: ApplicationStatus;
  nextStep: string | null;
  createdAt: string;
  updatedAt: string;
}

export type PaymentPeriod = 'PER_LESSON' | 'WEEKLY' | 'MONTHLY' | 'PACKAGE';

export interface ContractSchedule {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export interface Contract {
  id: string;
  studentId: string;
  studentUserId: string;
  studentFirstName: string | null;
  studentLastName: string | null;
  studentEmail: string;
  studentDetailAddress: string | null;
  tutorId: string;
  tutorUserId: string;
  tutorFirstName: string | null;
  tutorLastName: string | null;
  tutorEmail: string;
  subjectId: string;
  subjectName: string;
  gradeId: string;
  gradeName: string;
  teachingMode: LearningMode;
  price: number;
  paymentPeriod: PaymentPeriod;
  totalLessons: number;
  preferredSchedule: string;
  schedules: ContractSchedule[];
  startDate: string;
  endDate: string;
  status: ContractStatus;
  createdByUserId: string;
  signedByUserId: string | null;
  tutorStudentRequestId: string | null;
  studentTutorRequestId: string | null;
  renewedFromContractId: string | null;
  signedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Notification {
  id: string;
  title: string;
  content: string;
  type: string;
  eventType: string | null;
  referenceType: string | null;
  referenceId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface WalletBalance {
  walletId: string;
  userId: string;
  balance: number;
  pendingBalance: number;
  currency: string;
  updatedAt: string;
}

export interface FinancialTransaction {
  id: string;
  source: string;
  type: string;
  method: string;
  status: string;
  amount: number;
  referenceType: string | null;
  referenceId: string | null;
  description: string | null;
  occurredAt: string;
}

export interface BankAccount {
  bankAccountId: string;
  userId: string;
  bankCode: string;
  bankName: string;
  maskedAccountNumber: string;
  accountHolderName: string;
  createdAt: string;
  updatedAt: string;
}

export interface WalletSecurityChallenge {
  challengeId: string;
  maskedAccountNumber: string;
  expiresAt: string;
}

export interface Withdrawal {
  withdrawalId: string;
  amount: number;
  bankCode: string;
  bankName: string;
  maskedAccountNumber: string;
  accountHolderName: string;
  note: string | null;
  status: string;
  rejectionReason: string | null;
  createdAt: string;
}

export interface Installment {
  id: string;
  sequenceNumber: number;
  paymentPeriod: PaymentPeriod;
  amount: number;
  dueDate: string | null;
  lessonId: string | null;
  status: 'PENDING' | 'PAID' | 'CANCELLED';
}

export interface Payment {
  id: string;
  paymentType: string;
  paymentMethod: string;
  status: string;
  amount: number;
  referenceType: string;
  referenceId: string;
  paymentInstallmentId: string | null;
  transactionCode: string | null;
  providerTransactionNo: string | null;
  expiresAt: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface PaymentInitiation {
  paymentId: string;
  paymentType: string;
  amount: number;
  status: string;
  paymentUrl: string;
  expiresAt: string;
}

export interface StudentProfileUpdate {
  firstName?: string;
  lastName?: string;
  phone?: string;
  gender?: StudentProfile['gender'];
  dateOfBirth?: string;
  avatarUrl?: string;
  detailAddress?: string;
  provinceId?: string;
  districtId?: string;
  introduction?: string;
  learningStyle?: string;
  personalityTags?: string;
  goalsDescription?: string;
  currentLevel?: string;
  weakPoints?: string;
}

export interface StudyingRequestInput {
  subjectId?: string;
  customSubject?: boolean;
  gradeId: string;
  title: string;
  description?: string;
  note?: string;
  districtId?: string;
  detailAddress?: string;
  minPrice?: number;
  maxPrice?: number;
  learningGoals?: string;
  learningMode: LearningMode;
  preferredSchedule?: string;
  availabilities?: Availability[];
}

export interface ContractTerms {
  price: number;
  paymentPeriod: PaymentPeriod;
  totalLessons?: number;
  preferredSchedule?: string;
  schedules: ContractSchedule[];
  startDate: string;
  endDate: string;
  deferScheduleCreation?: boolean;
}

export interface ScheduleConflictCheckResponse {
  hasConflict: boolean;
  messages: string[];
}

export function checkContractSchedule(contractId: string, terms: ContractTerms) {
  return post<ScheduleConflictCheckResponse>(
    `/api/v1/users/me/contracts/${encodeURIComponent(contractId)}/check-schedule`,
    terms
  );
}

const pageParams = (page = 0, size = 20, status?: string, sort?: 'ASC' | 'DESC') => {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  if (status) params.set('status', status);
  if (sort) params.set('sort', sort);
  return params.toString();
};

export const getStudentProfile = (signal?: AbortSignal) => get<StudentProfile>('/api/v1/students/me', { signal });
export const getPublicStudentProfile = (studentId: string, signal?: AbortSignal) =>
  get<PublicStudentProfile>(`/api/v1/students/${encodeURIComponent(studentId)}/profile`, { signal });
export const updateStudentProfile = (values: StudentProfileUpdate) =>
  patch<StudentProfile>('/api/v1/students/me', values);

export function getMyStudyingRequests(
  status?: RequestStatus,
  page = 0,
  size = 20,
  signal?: AbortSignal,
  sort: 'ASC' | 'DESC' = 'DESC',
  keyword = ''
) {
  const params = new URLSearchParams(pageParams(page, size, status, sort));
  if (keyword.trim()) params.set('keyword', keyword.trim());
  return get<PageResponse<StudyingRequest>>(`/api/v1/students/me/studying-requests?${params.toString()}`, {
    signal
  });
}
export const getMyStudyingRequest = (id: string) => get<StudyingRequest>(`/api/v1/students/me/studying-requests/${id}`);
export const getMyStudyingRequestDetail = (id: string, signal?: AbortSignal) =>
  get<StudentStudyingRequestDetail>(`/api/v1/students/me/studying-requests/${id}/detail`, { signal });
export const createStudyingRequest = (values: StudyingRequestInput) =>
  post<StudyingRequest>('/api/v1/students/me/studying-requests', values);
export const updateStudyingRequest = (id: string, values: Partial<StudyingRequestInput>) =>
  patch<StudyingRequest>(`/api/v1/students/me/studying-requests/${id}`, values);
export const updateStudyingRequestStatus = (id: string, status: RequestStatus) =>
  patch<StudyingRequest>(`/api/v1/students/me/studying-requests/${id}/status`, { status });
export const cancelStudyingRequest = (id: string) =>
  post<StudyingRequest>(`/api/v1/students/me/studying-requests/${id}/cancel`);

interface TutorOfferQueryOptions {
  status?: ApplicationStatus;
  sort?: 'ASC' | 'DESC';
  page?: number;
  size?: number;
  signal?: AbortSignal;
}

export function getTutorOffers(
  studyingRequestId: string,
  options?: TutorOfferQueryOptions
): Promise<PageResponse<TutorOffer>>;
export function getTutorOffers(
  studyingRequestId: string,
  status?: ApplicationStatus,
  page?: number,
  size?: number,
  signal?: AbortSignal
): Promise<PageResponse<TutorOffer>>;
export function getTutorOffers(
  studyingRequestId: string,
  optionsOrStatus?: TutorOfferQueryOptions | ApplicationStatus,
  legacyPage = 0,
  legacySize = 20,
  legacySignal?: AbortSignal
) {
  const options: TutorOfferQueryOptions =
    typeof optionsOrStatus === 'object' && optionsOrStatus !== null
      ? optionsOrStatus
      : { status: optionsOrStatus, page: legacyPage, size: legacySize, signal: legacySignal };
  const { status, sort, page = 0, size = 20, signal } = options;
  return get<PageResponse<TutorOffer>>(
    `/api/v1/students/me/studying-requests/${studyingRequestId}/tutor-requests?${pageParams(page, size, status, sort)}`,
    { signal }
  );
}
export const getTutorOffer = (requestId: string, offerId: string, signal?: AbortSignal) =>
  get<TutorOffer>(`/api/v1/students/me/studying-requests/${requestId}/tutor-requests/${offerId}`, { signal });
export const respondToProposalStudentContact = (requestId: string, offerId: string, approve: boolean) =>
  patch<TutorOffer>(
    `/api/v1/students/me/studying-requests/${requestId}/tutor-requests/${offerId}/student-contact-request/${approve ? 'approve' : 'reject'}`
  );
export const acceptTutorOffer = (requestId: string, offerId: string) =>
  patch<TutorOffer>(`/api/v1/students/me/studying-requests/${requestId}/tutor-requests/${offerId}/accept`);
export const rejectTutorOffer = (requestId: string, offerId: string) =>
  patch<TutorOffer>(`/api/v1/students/me/studying-requests/${requestId}/tutor-requests/${offerId}/reject`);
export const requestTutorContact = (requestId: string, offerId: string) =>
  post<TutorOffer>(`/api/v1/students/me/studying-requests/${requestId}/tutor-requests/${offerId}/contact-request`);

export const getTeachingRequests = (signal?: AbortSignal) =>
  get<TeachingRequest[]>('/api/v1/teaching-requests', { signal });
export const getTeachingRequest = (id: string, signal?: AbortSignal) =>
  get<TeachingRequest>(`/api/v1/teaching-requests/${id}`, { signal });
export const createStudentApplication = (
  teachingRequestId: string,
  values: {
    gradeId: string;
    proposedPrice: number;
    learningMode: LearningMode;
    preferredSchedule?: string;
    preferredProvinceId?: string | null;
    preferredDistrictId?: string | null;
    detailAddress?: string | null;
    message?: string;
  }
) =>
  post<StudentApplication>(`/api/v1/students/me/teaching-requests/${teachingRequestId}/student-tutor-requests`, values);
export function getStudentApplications(
  status?: ApplicationStatus,
  page = 0,
  size = 20,
  signal?: AbortSignal,
  keyword = ''
) {
  const params = pageParams(page, size, status);
  const query = new URLSearchParams(params);
  if (keyword.trim()) query.set('keyword', keyword.trim());
  return get<PageResponse<StudentApplication>>(`/api/v1/students/me/student-tutor-requests?${query.toString()}`, {
    signal
  });
}
export const getStudentApplication = (id: string, signal?: AbortSignal) =>
  get<StudentApplication>(`/api/v1/students/me/student-tutor-requests/${id}`, { signal });
export const respondToStudentContactRequest = (id: string, approve: boolean) =>
  patch<StudentApplication>(
    `/api/v1/students/me/student-tutor-requests/${id}/contact-request/${approve ? 'approve' : 'reject'}`
  );
export const requestApplicationTutorContact = (id: string) =>
  post<StudentApplication>(`/api/v1/students/me/student-tutor-requests/${id}/tutor-contact-request`);
export const updateStudentApplication = (
  id: string,
  values: {
    gradeId: string;
    proposedPrice: number;
    learningMode: LearningMode;
    preferredSchedule?: string;
    preferredProvinceId?: string | null;
    preferredDistrictId?: string | null;
    detailAddress?: string | null;
    message?: string;
  }
) => patch<StudentApplication>(`/api/v1/students/me/student-tutor-requests/${id}`, values);
export const cancelStudentApplication = (id: string) =>
  patch<StudentApplication>(`/api/v1/students/me/student-tutor-requests/${id}/status`, { status: 'CANCELLED' });

export const createStudentContract = (studyingRequestId: string, tutorRequestId: string, terms: ContractTerms) =>
  post<Contract>(
    `/api/v1/students/me/studying-requests/${studyingRequestId}/tutor-requests/${tutorRequestId}/contracts`,
    terms
  );
export const checkStudentContractSchedule = (studyingRequestId: string, tutorRequestId: string, terms: ContractTerms) =>
  post<ScheduleConflictCheckResponse>(
    `/api/v1/students/me/studying-requests/${studyingRequestId}/tutor-requests/${tutorRequestId}/contracts/check-schedule`,
    terms
  );
export function getContracts(status?: ContractStatus, page = 0, size = 20, signal?: AbortSignal) {
  return get<PageResponse<Contract>>(`/api/v1/users/me/contracts?${pageParams(page, size, status)}`, { signal });
}
export function getSharedContracts(
  counterpartyId: string,
  status?: ContractStatus,
  page = 0,
  size = 10,
  signal?: AbortSignal
) {
  const params = new URLSearchParams(pageParams(page, size, status));
  params.set('counterpartyId', counterpartyId);
  return get<PageResponse<Contract>>(`/api/v1/users/me/contracts?${params}`, { signal });
}
export const getContract = (id: string) => get<Contract>(`/api/v1/users/me/contracts/${id}`);
export const updateContract = (id: string, values: Partial<ContractTerms> & { gradeId?: string }) =>
  patch<Contract>(`/api/v1/users/me/contracts/${id}`, values);
export const signContract = (id: string) => patch<Contract>(`/api/v1/users/me/contracts/${id}/sign`);
export const rejectContract = (id: string) => patch<Contract>(`/api/v1/users/me/contracts/${id}/reject`);
export const cancelContract = (id: string) => patch<Contract>(`/api/v1/users/me/contracts/${id}/cancel`);
export const refreshContract = (id: string) => post<Contract>(`/api/v1/users/me/contracts/${id}/refresh`);
export const renewContract = (id: string, terms: ContractTerms) =>
  post<Contract>(`/api/v1/users/me/contracts/${id}/renewals`, terms);

export const confirmLesson = (id: string) => post(`/api/v1/students/me/lessons/${id}/confirm`);

export function getNotifications(
  status?: 'READ' | 'UNREAD',
  type?: Notification['type'],
  page = 0,
  size = 20,
  signal?: AbortSignal
) {
  const params = new URLSearchParams(pageParams(page, size, status));
  if (type) params.set('type', type);
  return get<PageResponse<Notification>>(`/api/v1/users/me/notifications?${params.toString()}`, {
    signal
  });
}
export const markNotificationRead = (id: string) => patch<Notification>(`/api/v1/users/me/notifications/${id}/read`);
export const markAllNotificationsRead = () => patch<{ markedCount: number }>('/api/v1/users/me/notifications/read-all');
export const getUnreadCount = (signal?: AbortSignal) =>
  get<{ unreadCount: number }>('/api/v1/users/me/notifications/unread-count', { signal });

export const getWalletBalance = (signal?: AbortSignal) => get<WalletBalance>('/api/v1/users/me/wallet', { signal });
export function getWalletTransactions(page = 0, size = 20, signal?: AbortSignal) {
  return get<PageResponse<Record<string, unknown>>>(`/api/v1/users/me/wallet/transactions?page=${page}&size=${size}`, {
    signal
  });
}
export interface FinancialTransactionFilters {
  status?: string;
  type?: string;
  method?: string;
  fromDate?: string;
  toDate?: string;
}
export function getFinancialTransactions(
  page = 0,
  size = 20,
  signal?: AbortSignal,
  filters: FinancialTransactionFilters = {}
) {
  const params = new URLSearchParams({ page: String(page), size: String(size) });
  Object.entries(filters).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  return get<PageResponse<FinancialTransaction>>(`/api/v1/users/me/transactions?${params.toString()}`, { signal });
}
export async function getAllFinancialTransactions(signal?: AbortSignal, filters: FinancialTransactionFilters = {}) {
  const firstPage = await getFinancialTransactions(0, 100, signal, filters);
  if (firstPage.totalPages <= 1) return firstPage.content;
  const remainingPages = await Promise.all(
    Array.from({ length: firstPage.totalPages - 1 }, (_, index) =>
      getFinancialTransactions(index + 1, 100, signal, filters)
    )
  );
  return [...firstPage.content, ...remainingPages.flatMap((page) => page.content)];
}
export async function getFinancialTransaction(source: string, transactionId: string, signal?: AbortSignal) {
  try {
    return await get<FinancialTransaction>(
      `/api/v1/users/me/transactions/${encodeURIComponent(source)}/${encodeURIComponent(transactionId)}`,
      { signal }
    );
  } catch (error) {
    // Older backend deployments have the payment detail route but not the combined ledger route yet.
    if (source !== 'PAYMENT' || !(error instanceof ApiError) || error.status !== 404) throw error;
    const payment = await getPayment(transactionId);
    return {
      id: payment.id,
      source: 'PAYMENT',
      type: payment.paymentType,
      method: payment.paymentMethod,
      status: payment.status,
      amount: payment.amount,
      referenceType: null,
      referenceId: payment.referenceId,
      description:
        payment.paymentType === 'WALLET_TOP_UP' ? 'Nạp tiền vào ví PTutor' : payment.paymentType.replaceAll('_', ' '),
      occurredAt: payment.paidAt ?? payment.createdAt
    } satisfies FinancialTransaction;
  }
}
export const getPayment = (id: string, signal?: AbortSignal) =>
  get<Payment>(`/api/v1/users/me/payments/${encodeURIComponent(id)}`, { signal, cache: 'no-store' });
export const getInstallments = (contractId: string, signal?: AbortSignal) =>
  get<Installment[]>(`/api/v1/students/me/contracts/${contractId}/payment-installments`, { signal });
export const createWalletTopUp = (amount: number) =>
  post<PaymentInitiation>('/api/v1/users/me/wallet/top-ups/vnpay', { amount, locale: 'vn' });
export const getMyBankAccount = (signal?: AbortSignal) =>
  get<BankAccount>('/api/v1/users/me/bank-account', { signal, cache: 'no-store' });
export const getMyWithdrawals = (page = 0, size = 20, signal?: AbortSignal) =>
  get<PageResponse<Withdrawal>>(`/api/v1/users/me/wallet/withdrawals?page=${page}&size=${size}`, { signal });
export const cancelMyWithdrawal = (withdrawalId: string) =>
  patch<Withdrawal>(`/api/v1/users/me/wallet/withdrawals/${withdrawalId}/cancel`);
export const requestWithdrawalOtp = (amount: number, note: string, idempotencyKey: string) =>
  post<WalletSecurityChallenge>(
    '/api/v1/users/me/wallet/withdrawals/otp',
    { amount, note },
    {
      headers: { 'Idempotency-Key': idempotencyKey }
    }
  );
export const confirmWithdrawalOtp = (challengeId: string, otp: string, idempotencyKey: string) =>
  post<Withdrawal>(
    '/api/v1/users/me/wallet/withdrawals/confirm',
    { challengeId, otp },
    {
      headers: { 'Idempotency-Key': idempotencyKey }
    }
  );
export const requestBankAccountOtp = (details: {
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
}) => post<WalletSecurityChallenge>('/api/v1/users/me/bank-account/otp', details);
export const confirmBankAccountOtp = (challengeId: string, otp: string) =>
  post<BankAccount>('/api/v1/users/me/bank-account/confirm', { challengeId, otp });
export const payStudyingRequest = (id: string) =>
  post<PaymentInitiation>(`/api/v1/students/me/studying-requests/${id}/payments/vnpay`, { locale: 'vn' });
export const payStudyingRequestWithWallet = (id: string) =>
  post<Payment>(`/api/v1/students/me/studying-requests/${id}/payments/wallet`);
export const getStudyingRequestPaymentFee = () => get<number>('/api/v1/students/me/studying-requests/payment-fee');
export const payInstallment = (contractId: string, installmentId: string) =>
  post<PaymentInitiation>(
    `/api/v1/students/me/contracts/${contractId}/payment-installments/${installmentId}/payments/vnpay`,
    { locale: 'vn' }
  );
export const payInstallmentWithWallet = (contractId: string, installmentId: string) =>
  post<Payment>(`/api/v1/students/me/contracts/${contractId}/payment-installments/${installmentId}/payments/wallet`);
