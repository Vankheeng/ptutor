import type { TransactionFlow } from '../../services/adminTransactionApi';

export const flowLabels: Record<TransactionFlow, string> = {
  IN: 'Tiền vào',
  OUT: 'Tiền ra',
  INTERNAL: '',
  NONE: 'Chưa ghi nhận'
};
