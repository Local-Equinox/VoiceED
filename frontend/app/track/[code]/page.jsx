// Public Tracking Page - VoiceED
// Track a report by tracking code (no auth required)

'use client';

import { LoadingLogo } from '@/components/shared/GlobalLoading';
import Link from 'next/link';
import { REPORT_STATUSES, REPORT_STATUS_COLORS } from '@/lib/reportPresentation';
import { usePathname, useParams } from 'next/navigation';
import { useState, useEffect } from 'react';
import { Navbar, Footer } from '@/components/shared';
import { ReportCard } from '@/components/features/report';
import { ReportTimeline } from '@/components/features/report';
import { trackReport } from '@/services';
import { useModals } from '@/components/shared/GlobalModals';
import styles from './tracking.module.css';

export default function TrackingPage() {
  const pathname = usePathname();
  const params = useParams();
  const { setSettingsOpen } = useModals();
  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let latestRequest = 0;
    const fetchReport = async () => {
      const sequence = ++latestRequest;
      try {
        setIsLoading(true);
        setError(null);
        setReport(null);
        const fragment = new URLSearchParams(window.location.hash.slice(1));
        let access = fragment.get('access');
        try {
          access ||= sessionStorage.getItem(`voiceed:report-access:${params.code}`);
          if (fragment.has('access')) {
            sessionStorage.setItem(`voiceed:report-access:${params.code}`, access);
            window.history.replaceState(
              window.history.state,
              '',
              window.location.pathname + window.location.search
            );
          }
        } catch {
          // Private browsing can block storage; the fragment still authorizes this request.
        }
        const data = await trackReport(params.code, access);
        if (sequence === latestRequest) setReport(data);
      } catch (err) {
        if (sequence === latestRequest)
          setError(err instanceof Error ? err.message : 'Failed to load report');
      } finally {
        if (sequence === latestRequest) setIsLoading(false);
      }
    };
    fetchReport();
    window.addEventListener('hashchange', fetchReport);
    return () => {
      latestRequest++;
      window.removeEventListener('hashchange', fetchReport);
    };
  }, [params.code]);

  const handleSettingsClick = () => {
    setSettingsOpen(true);
  };

  if (isLoading) {
    return (
      <>
        <Navbar
          currentPage={pathname}
          variant="public"
          onSettingsClick={handleSettingsClick}
        />
        <main className={`tracking-main ${styles.page}`}>
          <div className="container">
            <div className="tracking-loading">
              <LoadingLogo label="Loading report" />
            </div>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  if (error || !report) {
    return (
      <>
        <Navbar
          currentPage={pathname}
          variant="public"
          onSettingsClick={handleSettingsClick}
        />
        <main className={`tracking-main ${styles.page}`}>
          <div className="container">
            <div className="tracking-error" role="alert">
              <i className="fas fa-exclamation-triangle"></i>
              <h2>Unable to Load Report</h2>
              <p>
                {error || 'The tracking code you entered does not match any report.'}
              </p>
              <Link href="/track" className="btn btn--primary">Try Another Code</Link>
            </div>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Navbar
        currentPage={pathname}
        variant="public"
        onSettingsClick={handleSettingsClick}
      />

      <main className={`tracking-main ${styles.page}`}>
        <div className="container">
          {/* Report Header */}
          <div className="tracking-header">
            <div className="tracking-header-content">
              <h1>Report Tracking</h1>
              <div className="tracking-code-display">
                <span className="code-label">Tracking Code:</span>
                <code>{report.tracking_code}</code>
                <button
                  className="copy-btn"
                  type="button"
                  aria-label="Copy tracking code"
                  onClick={() => navigator.clipboard.writeText(report.tracking_code)}
                >
                  <i className="fas fa-copy"></i>
                </button>
              </div>
            </div>

            <div className="tracking-status">
              <span
                className="status-badge"
                style={{ backgroundColor: REPORT_STATUS_COLORS[report.status] || '#7f8c8d' }}
              >
                {REPORT_STATUSES[report.status] || report.status}
              </span>
            </div>
          </div>

          {report.access_required && (
            <p className={styles.accessNotice} role="status">
              This code shows limited status only. Open the private tracking link saved
              after submission for detailed updates and shared evidence. Account owners
              and authorized staff can also view their reports while signed in.
            </p>
          )}
          {!report.access_required && <>
            <ReportCard report={report} variant="tracking" />
            <div className="tracking-timeline-section">
              <h3>Status History</h3>
              <ReportTimeline timeline={report.timeline || []} currentStatus={report.status} />
            </div>
          </>}

          {/* Help */}
          <div className="tracking-help-section">
            <h3>Need Help?</h3>
            <p>
              If you have questions about this report, contact the VoiceED support team.
            </p>
            <a href="/contacts" className="btn btn--secondary">
              <i className="fas fa-envelope"></i> Contact Support
            </a>
          </div>
        </div>
      </main>

      <Footer />
    </>
  );
}
