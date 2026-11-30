// Report status page - VoiceED
// Reference-number lookup (no sign-in). Shows status information only, never report contents.

'use client';

import Link from 'next/link';
import { usePathname, useParams } from 'next/navigation';
import { useState, useEffect } from 'react';
import { Navbar, Footer } from '@/components/shared';
import { useModals } from '@/components/shared/GlobalModals';
import { TrackLookup } from '@/components/features/report/TrackLookup';
import { trackReport } from '@/services';
import { STATUS_PATH, statusInfo } from '@/lib/reportCategories';
import styles from '../track.module.css';

const formatDate = (value) =>
  new Date(value).toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

export default function TrackingPage() {
  const pathname = usePathname();
  const params = useParams();
  const { setSettingsOpen } = useModals();
  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const code = decodeURIComponent(params.code || '').toUpperCase();

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError(null);
    trackReport(code)
      .then((data) => active && setReport(data))
      .catch((err) => active && setError(err instanceof Error ? err.message : 'Failed to load status'))
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
  }, [code]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(report.tracking_code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  let content;
  if (isLoading) {
    content = (
      <section className={styles.panel} aria-busy="true">
        <p role="status">Checking status…</p>
      </section>
    );
  } else if (error || !report) {
    content = (
      <section className={styles.panel}>
        <h1>Reference Number Not Found</h1>
        <p>
          We couldn&apos;t find a report with <code>{code}</code>. Check the reference number and
          try again.
        </p>
        <TrackLookup initialCode={code} />
      </section>
    );
  } else {
    const current = statusInfo(report.status);
    const pathIndex = STATUS_PATH.indexOf(report.status);
    // Off-path statuses: coordination sits at its last on-path stage; a closed report shows none.
    const reachedIndex =
      pathIndex >= 0
        ? pathIndex
        : Math.max(
            -1,
            ...report.history.map((event) => STATUS_PATH.indexOf(event.status))
          );
    content = (
      <>
        <section className={styles.panel} aria-labelledby="status-title">
          <div className={styles.codeRow}>
            <span>Reference number</span>
            <code>{report.tracking_code}</code>
            <button type="button" className={styles.copyButton} onClick={copy} aria-label="Copy reference number">
              <i className="fas fa-copy" aria-hidden="true"></i>
            </button>
            {copied && <span role="status">Copied</span>}
          </div>
          <h1 id="status-title" className={styles.currentStatus} style={{ '--status-color': current.color }}>
            <i className={current.icon} aria-hidden="true"></i> {current.label}
          </h1>
          <p>{current.description}</p>
          <p className={styles.muted}>
            Submitted {formatDate(report.submitted_at)}
            {report.updated_at && <> · Last updated {formatDate(report.updated_at)}</>}
          </p>

          {report.status !== 'closed_not_referred' && (
            <ol className={styles.path} aria-label="Referral progress">
              {STATUS_PATH.map((status, index) => {
                const info = statusInfo(status);
                const state =
                  index < reachedIndex || (index === reachedIndex && report.status === 'referral_completed')
                    ? 'done'
                    : index === reachedIndex
                      ? 'current'
                      : 'pending';
                return (
                  <li key={status} className={styles[state]} aria-current={state === 'current' ? 'step' : undefined}>
                    <span className={styles.marker}>
                      {state === 'done' ? <i className="fas fa-check" aria-hidden="true"></i> : index + 1}
                    </span>
                    <small>{info.label}</small>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section className={styles.panel} aria-labelledby="history-title">
          <h2 id="history-title">Status History</h2>
          <ol className={styles.history}>
            {[...report.history].reverse().map((event, index) => {
              const info = statusInfo(event.status);
              return (
                <li key={`${event.status}-${event.at}-${index}`}>
                  <i className={info.icon} style={{ color: info.color }} aria-hidden="true"></i>
                  <div>
                    <strong>{info.label}</strong>
                    <time dateTime={event.at}>{formatDate(event.at)}</time>
                  </div>
                </li>
              );
            })}
          </ol>
          <p className={styles.muted}>
            For your privacy, this page never shows what was reported. If you signed in when you
            reported, you can view your full report from your dashboard.
          </p>
        </section>

        <section className={styles.panel}>
          <h2>Need help?</h2>
          <p>
            ReportED forwards reports to the appropriate office; it is not an investigative body.
            For questions about this reference number, contact the VoiceED team.
          </p>
          <Link href="/contacts" className="submit-btn">
            <i className="fas fa-envelope" aria-hidden="true"></i> Contact VoiceED
          </Link>
        </section>
      </>
    );
  }

  return (
    <>
      <Navbar currentPage={pathname} onSettingsClick={() => setSettingsOpen(true)} />
      <main className={`tracking-main ${styles.page}`}>
        <div className="container">{content}</div>
      </main>
      <Footer />
    </>
  );
}
