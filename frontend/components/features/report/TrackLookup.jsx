'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import styles from '@/app/track/track.module.css';

const CODE_PATTERN = /^VED-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

/** Reference-number entry form; navigates to the status page for that code. */
export function TrackLookup({ initialCode = '', autoFocus = false }) {
  const router = useRouter();
  const [code, setCode] = useState(initialCode);
  const [error, setError] = useState('');

  const submit = (event) => {
    event.preventDefault();
    const normalized = code.trim().toUpperCase();
    if (!CODE_PATTERN.test(normalized)) {
      setError('Enter a reference number in the format VED-XXXX-XXXX.');
      return;
    }
    setError('');
    router.push(`/track/${normalized}`);
  };

  return (
    <form className={styles.lookup} onSubmit={submit} noValidate>
      <label htmlFor="reference-number">Reference number</label>
      <div className={styles.lookupRow}>
        <input
          id="reference-number"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="VED-XXXX-XXXX"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={20}
          autoFocus={autoFocus}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'reference-number-error' : undefined}
        />
        <button type="submit" className="submit-btn">
          <i className="fas fa-search" aria-hidden="true"></i> Check Status
        </button>
      </div>
      {error && (
        <p id="reference-number-error" className={styles.lookupError} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export default TrackLookup;
