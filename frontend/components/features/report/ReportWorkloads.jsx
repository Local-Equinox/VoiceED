'use client';
import { LoadingLogo } from '@/components/shared/GlobalLoading';
import { Pagination } from '@/components/shared/Pagination';
import { useEffect, useState } from 'react';
import { adminService } from '@/services/admin';
import { superService } from '@/services/super';
import styles from '@/app/admin/admin.module.css';

import { REPORT_STATUSES } from '@/lib/reportPresentation';

const statuses = { total: 'Total Assigned Reports', ...REPORT_STATUSES };
export default function ReportWorkloads({
  currentUser,
  revision = 0,
  oversight = false,
}) {
  const [result, setResult] = useState(null),
    [error, setError] = useState(''),
    [page, setPage] = useState(1),
    [refresh, setRefresh] = useState(0);
  const owner = `${currentUser.id}:${currentUser.role}:${page}:${oversight}`;
  const visible = result?.owner === owner ? result.data : null;
  useEffect(() => {
    const update = () => setRefresh((value) => value + 1);
    window.addEventListener('focus', update);
    window.addEventListener('pageshow', update);
    return () => {
      window.removeEventListener('focus', update);
      window.removeEventListener('pageshow', update);
    };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    setResult(null);
    const request = oversight
      ? superService.workloads({ page, limit: 10 }, { signal: controller.signal })
      : adminService.workload({ signal: controller.signal });
    request
      .then((data) => {
        if (!controller.signal.aborted) setResult({ owner, data });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message);
      });
    return () => controller.abort();
  }, [owner, oversight, page, revision, refresh]);
  const href = (id, status = 'total') =>
    `/admin/reports?assignee_id=${encodeURIComponent(id)}${status === 'total' ? '' : `&status=${status}`}`;
  return (
    <section aria-label={oversight ? 'Assignment oversight' : 'Your assigned reports'}>
      <h2>{oversight ? 'Administrator Workloads' : 'Your Assigned Reports'}</h2>
      {error ? (
        <p role="alert">
          {error}{' '}
          <button
            className="btn btn--secondary btn--sm"
            onClick={() => setRefresh((value) => value + 1)}
          >
            Retry
          </button>
        </p>
      ) : !visible ? (
        <LoadingLogo label="Loading assigned reports" />
      ) : oversight ? (
        <>
          <div className={styles.workloadTable} role="region" aria-label="Administrator workloads" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th>Administrator</th>
                  {Object.entries(statuses).map(([status, label]) => (
                    <th scope="col" key={status}>{status === "total" ? "Total" : label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.items.map((item) => (
                  <tr key={item.id}>
                    <th scope="row">
                      <a href={href(item.id)}>{item.name}</a>
                      {!item.is_active && <small> Suspended</small>}
                    </th>
                    {Object.keys(statuses).map((status) => (
                      <td key={status}>
                        <a
                          href={href(item.id, status)}
                          aria-label={`${item.name}: ${statuses[status]}`}
                        >
                          {item[status] || 0}
                        </a>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            label="Administrator workload pages"
            previousDisabled={page === 1}
            nextDisabled={page >= visible.total_pages}
            onPrevious={() => setPage(value => value - 1)}
            onNext={() => setPage(value => value + 1)}
          >
            Page {page} of {visible.total_pages}
          </Pagination>
        </>
      ) : (
        <div className={styles.stats}>
          {Object.entries(statuses).map(([key, label]) => (
            <a className="stat-card" key={key} href={href(currentUser.id, key)}>
              <span className="stat-value">{visible[key] || 0}</span>
              <span className="stat-label">{label}</span>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
