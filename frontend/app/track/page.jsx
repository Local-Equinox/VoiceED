'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Navbar, Footer } from '@/components/shared';
import { useModals } from '@/components/shared/GlobalModals';
import { TrackLookup } from '@/components/features/report/TrackLookup';
import { REPORT_STATUSES } from '@/lib/reportCategories';
import styles from './track.module.css';

export default function TrackLookupPage() {
  const pathname = usePathname();
  const { setSettingsOpen } = useModals();

  return (
    <>
      <Navbar currentPage={pathname} onSettingsClick={() => setSettingsOpen(true)} />
      <main className={`tracking-main ${styles.page}`}>
        <div className="container">
          <section className={styles.panel} aria-labelledby="track-title">
            <h1 id="track-title">Check Report Status</h1>
            <p>
              Enter the reference number you received after submitting your report. For your
              privacy, this page shows the report&apos;s status only, never its contents.
            </p>
            <TrackLookup autoFocus />
          </section>

          <section className={styles.panel} aria-labelledby="status-guide-title">
            <h2 id="status-guide-title">What each status means</h2>
            <dl className={styles.statusGuide}>
              {Object.entries(REPORT_STATUSES).map(([key, status]) => (
                <div key={key}>
                  <dt>
                    <i
                      className={status.icon}
                      style={{ color: status.color }}
                      aria-hidden="true"
                    ></i>{' '}
                    {status.label}
                  </dt>
                  <dd>{status.description}</dd>
                </div>
              ))}
            </dl>
            <p className={styles.muted}>
              ReportED forwards reports to the appropriate office. It is not an investigative
              body, and a report does not automatically start a formal investigation.
            </p>
          </section>

          <p className={styles.muted}>
            Haven&apos;t reported yet? <Link href="/report">Submit a report</Link>.
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
