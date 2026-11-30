import { useCallback, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useResource } from '../../hooks/useResource';
import { getAdminContracts } from '../../services/adminContractApi';
import type { ContractStatus } from '../../services/studentApi';
import { formatCurrency } from '../../utils/formatters';
import {
  contractStatusMeta,
  formatDate,
  fullName,
  paymentPeriodLabels,
  teachingModeLabels
} from './adminFormat';
import { AdminPagination, AdminState, FilterChips, StatusBadge } from './components/AdminUi';
import './admin-contracts.css';

const statuses: Array<ContractStatus | 'ALL'> = ['ALL', 'PENDING', 'ACTIVE', 'COMPLETED', 'CANCELLED'];

export function AdminContractsPage() {
  const [params, setParams] = useSearchParams();
  const status = statuses.find((item) => item === params.get('status')) ?? 'ALL';
  const keyword = params.get('keyword') ?? '';
  const pageValue = Number(params.get('page') ?? 0);
  const page = Number.isSafeInteger(pageValue) && pageValue >= 0 ? pageValue : 0;
  const load = useCallback(
    (signal: AbortSignal) =>
      getAdminContracts({ status: status === 'ALL' ? undefined : status, keyword, page }, signal),
    [keyword, page, status]
  );
  const { data, error, isLoading } = useResource(load);
  const update = (changes: { status?: string; keyword?: string; page?: number }) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) => {
      if (value === undefined || value === '' || value === 0) next.delete(key);
      else next.set(key, String(value));
    });
    setParams(next);
  };
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    update({ keyword: String(new FormData(event.currentTarget).get('keyword') ?? '').trim(), page: 0 });
  };

  return (
    <div className="admin-page admin-contracts-page">
      <h1 className="admin-title">Quản lý hợp đồng</h1>
      <FilterChips<ContractStatus | 'ALL'>
        label="Trạng thái hợp đồng"
        value={status}
        options={statuses.map((value) => ({
          value,
          label: value === 'ALL' ? 'Tất cả' : contractStatusMeta[value].label
        }))}
        onChange={(value) => update({ status: value === 'ALL' ? undefined : value, page: 0 })}
      />
      <section className="admin-card">
        <form className="admin-filters" onSubmit={search}>
          <label className="admin-filter-grow">
            Tìm hợp đồng
            <input
              key={keyword}
              name="keyword"
              type="search"
              defaultValue={keyword}
              placeholder="Tên, email, môn học hoặc lớp"
            />
          </label>
          <button className="admin-button" type="submit">
            Tìm kiếm
          </button>
          {keyword && (
            <button
              className="admin-button secondary"
              type="button"
              onClick={() => update({ keyword: undefined, page: 0 })}
            >
              Xóa lọc
            </button>
          )}
        </form>
        {!data ? (
          <div className="admin-card-pad">
            <AdminState loading={isLoading} error={error} />
          </div>
        ) : data.content.length === 0 ? (
          <AdminState empty="Không tìm thấy hợp đồng phù hợp." />
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table admin-contracts-table">
              <thead>
                <tr>
                  <th>Hợp đồng</th>
                  <th>Học viên</th>
                  <th>Gia sư</th>
                  <th>Thời gian</th>
                  <th>Học phí</th>
                  <th>Trạng thái</th>
                  <th>
                    <span className="admin-sr-only">Thao tác</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.content.map((contract) => (
                  <tr key={contract.id}>
                    <td>
                      <div className="admin-stack">
                        <strong>
                          {contract.subjectName} - {contract.gradeName}
                        </strong>
                        <span>{teachingModeLabels[contract.teachingMode]}</span>
                      </div>
                    </td>
                    <td><strong>{fullName(contract.studentFirstName, contract.studentLastName)}</strong></td>
                    <td><strong>{fullName(contract.tutorFirstName, contract.tutorLastName)}</strong></td>
                    <td className="admin-nowrap">
                      {formatDate(contract.startDate)} – {formatDate(contract.endDate)}
                    </td>
                    <td className="admin-nowrap">
                      {formatCurrency(contract.price)} {paymentPeriodLabels[contract.paymentPeriod]}
                    </td>
                    <td>
                      <StatusBadge meta={contractStatusMeta[contract.status]} />
                    </td>
                    <td className="admin-cell-action">
                      <Link
                        className="admin-button small admin-detail-action"
                        to={`/admin/contracts/${contract.id}`}
                      >
                        Xem chi tiết
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && (
          <div className="admin-card-footer">
            <AdminPagination
              page={data.page}
              totalPages={data.totalPages}
              totalElements={data.totalElements}
              unit="hợp đồng"
              onChange={(value) => update({ page: value })}
            />
          </div>
        )}
      </section>
    </div>
  );
}
