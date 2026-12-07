'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Navbar, Footer } from '@/components/shared';
import { useModals } from '@/components/shared/GlobalModals';
import styles from './lookup.module.css';

export default function TrackingLookupPage() {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const router = useRouter();
  const { setSettingsOpen } = useModals();

  function lookUp(event) {
    event.preventDefault();
    const trackingCode = code.trim().toUpperCase();
    if (!/^VED-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(trackingCode)) {
      setError('Enter a tracking code in the format VED-XXXX-XXXX.');
      return;
    }
    router.push(`/track/${trackingCode}`);
  }

  return (
    <>
      <Navbar currentPage="/track" onSettingsClick={() => setSettingsOpen(true)} />
      <main className={`tracking-main ${styles.page}`}>
        <section className="wellness-card" aria-labelledby="tracking-lookup-title">
          <div className="card-header"><h1 id="tracking-lookup-title">Track a Report</h1></div>
          <div className="card-body">
            <p id="tracking-code-help">Your tracking code shows the report status. For details, use the private link from your receipt or sign in to the account that submitted the report.</p>
            <form className={styles.form} onSubmit={lookUp} noValidate>
              <div className="form-group">
                <label htmlFor="tracking-code">Tracking code</label>
                <input className="voiceed-control" id="tracking-code" value={code} placeholder="VED-XXXX-XXXX" required autoCapitalize="characters" autoComplete="off" spellCheck={false} aria-invalid={Boolean(error)} aria-describedby={error ? 'tracking-code-help tracking-code-error' : 'tracking-code-help'} onChange={event => { setCode(event.target.value); setError(''); }} />
              </div>
              {error && <p id="tracking-code-error" className="error-message" role="alert">{error}</p>}
              <button className="btn btn--primary" type="submit">Check Status</button>
            </form>
            <Link href="/report">Submit a report</Link>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
