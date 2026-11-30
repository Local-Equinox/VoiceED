'use client';
import { useBlockingLoading } from '@/components/shared/GlobalLoading';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAuthContext } from '@/context/AuthContext';
import { accountRequest } from '@/services/account';
import {
  submitReportAuthenticated,
  submitReportAnonymous,
  submitReportGuest,
} from '@/services/reports';
import {
  REPORT_STEPS,
  reporterFromProfile,
  emptyReporter,
  localIncidentTime,
  reporterError,
  categoryError,
  detailsError,
  evidenceError,
  reportPayload,
  submissionKey,
} from '@/lib/reportSubmission';
import {
  REPORT_CATEGORIES,
  categoryInfo,
  describeCategoryDetails,
  urgentNotice,
} from '@/lib/reportCategories';
import { PrivacyNotice } from './PrivacyNotice';
import styles from './ReportSubmission.module.css';

const LAST_FORM_STEP = 4;
const RECEIPT_STEP = 5;

export function ReportSubmission() {
  const { currentUser, isLoading } = useAuthContext();
  const [step, setStep] = useState(1);
  const [furthest, setFurthest] = useState(1);
  const [anonymous, setAnonymous] = useState(false);
  const [reporter, setReporter] = useState(() => reporterFromProfile(currentUser));
  const [contactEmail, setContactEmail] = useState('');
  const [details, setDetails] = useState({
    category: '',
    title: '',
    incident_date: '',
    location: '',
    description: '',
    answers: {},
  });
  const [files, setFiles] = useState([]);
  const [privacyAcknowledged, setPrivacyAcknowledged] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useBlockingLoading(busy);
  const [receipt, setReceipt] = useState(null);
  const [copyMessage, setCopyMessage] = useState('');
  const submitting = useRef(false);
  const identityEdited = useRef(false);
  const anonymousRef = useRef(false);
  const heading = useRef(null);

  useEffect(() => {
    let active = true;
    if (!currentUser?.id) return;
    accountRequest('/auth/me')
      .then((profile) => {
        if (active && !anonymousRef.current && !identityEdited.current)
          setReporter(reporterFromProfile(profile));
      })
      .catch(() => {
        if (active)
          setError('Unable to refresh your profile. Check the displayed information before continuing.');
      });
    return () => {
      active = false;
    };
  }, [currentUser?.id]);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);

  const info = categoryInfo(details.category);
  const stepError = (target) => {
    if (target === 1) return categoryError(details.category);
    if (target === 2) return reporterError(reporter, anonymous, contactEmail);
    if (target === 3) return detailsError(details);
    return '';
  };
  // Every step before `target` must be valid to move there.
  const blockingError = (target) => {
    for (let index = 1; index < target; index += 1) {
      const invalid = stepError(index);
      if (invalid) return invalid;
    }
    return '';
  };
  const move = (target) => {
    if (busy || receipt || target >= RECEIPT_STEP || target > furthest + 1) return;
    const invalid = blockingError(target);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (target === 3 && !details.incident_date)
      setDetails((previous) => ({ ...previous, incident_date: localIncidentTime() }));
    setError('');
    setStep(target);
    setFurthest((previous) => Math.max(previous, target));
  };

  const chooseCategory = (value) => {
    // Answers belong to a category, so switching categories clears them.
    setDetails((previous) =>
      previous.category === value ? previous : { ...previous, category: value, answers: {} }
    );
    setError('');
  };
  const setAnswer = (key, value) =>
    setDetails((previous) => ({ ...previous, answers: { ...previous.answers, [key]: value } }));
  const toggleAnonymous = (checked) => {
    anonymousRef.current = checked;
    setAnonymous(checked);
    identityEdited.current = false;
    setReporter(checked ? emptyReporter() : reporterFromProfile(currentUser));
    setContactEmail('');
    setError('');
  };
  const editReporter = (field, value) => {
    identityEdited.current = true;
    setReporter((previous) => ({ ...previous, [field]: value }));
  };
  const selectFiles = (event) => {
    const selected = Array.from(event.target.files || []);
    const invalid = selected.map(evidenceError).find(Boolean);
    if (invalid) setError(invalid);
    else {
      setFiles((previous) => [
        ...previous,
        ...selected.filter(
          (file) =>
            !previous.some(
              (old) =>
                old.name === file.name &&
                old.size === file.size &&
                old.lastModified === file.lastModified
            )
        ),
      ]);
      setError('');
    }
    event.target.value = '';
  };

  const submit = async () => {
    if (submitting.current || receipt) return;
    const invalid = blockingError(LAST_FORM_STEP) || files.map(evidenceError).find(Boolean);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (!privacyAcknowledged) {
      setError('Confirm that you have read the privacy and confidentiality notice.');
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const payload = reportPayload(reporter, details, anonymous, contactEmail);
      const key = await submissionKey(
        payload,
        files,
        anonymous ? 'anonymous' : currentUser?.id || 'guest'
      );
      const send = anonymous
        ? submitReportAnonymous
        : currentUser
          ? submitReportAuthenticated
          : submitReportGuest;
      const result = await send(payload, files, key);
      if (result?.success === false || !/^VED-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(result?.tracking_code))
        throw new Error(
          'The server response did not include a saved reference number. Keep your entries unchanged and retry to retrieve the same submission.'
        );
      setReceipt(result);
      setStep(RECEIPT_STEP);
      setFurthest(RECEIPT_STEP);
    } catch (err) {
      setError(err.message || 'Unable to submit. Your entries have been kept; you can retry.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  const trackPath = receipt ? `/track/${receipt.tracking_code}` : '';
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(receipt.tracking_code);
      setCopyMessage('Reference number copied.');
    } catch {
      setCopyMessage('Copy failed. Select and save the reference number manually.');
    }
  };
  const urgent = urgentNotice(details.category, details.answers);
  const reporterRows = [
    ['full_name', 'Name'],
    ['email', 'Email address'],
    ['other_contact', 'Other contact'],
  ];

  return (
    <section className={styles.wizard} aria-labelledby="report-submit-title">
      <div className="wellness-card">
        <div className="card-header">
          <div className="card-icon">
            <i className="fas fa-shield-alt" />
          </div>
          <h3 id="report-submit-title">Submit a Report</h3>
        </div>
        <div className={`card-body ${styles.body}`}>
          <h4 ref={heading} tabIndex={-1} className={styles.stepTitle}>
            Step {step}: {REPORT_STEPS[step - 1]}
          </h4>
          {error && (
            <p className="error-message" role="alert">
              {error}
            </p>
          )}
          <div className={styles.step} key={step}>
            {step === 1 && (
              <>
              <p className={styles.urgent}>
                <i className="fas fa-exclamation-triangle" aria-hidden="true" /> Not for
                emergencies. ReportED cannot respond in real time. If someone is in immediate
                danger, call <a href="tel:911">911</a> or the NCMH crisis hotline{' '}
                <a href="tel:1553">1553</a> instead.
              </p>
              <fieldset className={styles.categoryFieldset}>
                <legend>What kind of concern are you reporting?</legend>
                <div className={styles.categoryGrid}>
                  {REPORT_CATEGORIES.map((category) => (
                    <label
                      key={category.value}
                      className={`${styles.categoryOption} ${
                        details.category === category.value ? styles.categorySelected : ''
                      }`}
                    >
                      <input
                        type="radio"
                        name="report-category"
                        value={category.value}
                        checked={details.category === category.value}
                        onChange={() => chooseCategory(category.value)}
                      />
                      <i className={category.icon} aria-hidden="true" />
                      <span className={styles.categoryLabel}>{category.label}</span>
                      <small>{category.description}</small>
                    </label>
                  ))}
                </div>
              </fieldset>
              </>
            )}

            {step === 2 && (
              <>
                <label className={styles.anonymous}>
                  <input
                    type="checkbox"
                    checked={anonymous}
                    onChange={(event) => toggleAnonymous(event.target.checked)}
                  />{' '}
                  Submit anonymously
                </label>
                {anonymous ? (
                  <>
                    <p>
                      No personally identifying information is required. Your report will not be
                      linked to your account. Evidence and details you write can still identify
                      you, so review them with that in mind.
                    </p>
                    <div className="form-group">
                      <label htmlFor="anonymous-contact">Contact email (optional)</label>
                      <input
                        id="anonymous-contact"
                        type="email"
                        value={contactEmail}
                        onChange={(event) => setContactEmail(event.target.value)}
                        maxLength={255}
                      />
                      <small>
                        Lets us send status updates and reach you if clarification is needed.
                        Administrators handling your report can see this email, so it makes your
                        report less anonymous.
                      </small>
                    </div>
                  </>
                ) : (
                  <>
                    <p>
                      {currentUser
                        ? 'Your account details are prefilled. Changes apply only to this report.'
                        : 'You can submit a named report without an account.'}{' '}
                      We only ask for your name and a way to reach you if clarification is needed.
                    </p>
                    <div className="form-group">
                      <label htmlFor="report-full_name">Name</label>
                      <input
                        id="report-full_name"
                        required
                        maxLength={255}
                        autoComplete="name"
                        value={reporter.full_name}
                        onChange={(event) => editReporter('full_name', event.target.value)}
                      />
                    </div>
                    <div className={styles.fields}>
                      <div className="form-group">
                        <label htmlFor="report-email">Email address</label>
                        <input
                          id="report-email"
                          type="email"
                          maxLength={255}
                          autoComplete="email"
                          value={reporter.email}
                          onChange={(event) => editReporter('email', event.target.value)}
                        />
                      </div>
                      <div className="form-group">
                        <label htmlFor="report-other_contact">Other contact (optional)</label>
                        <input
                          id="report-other_contact"
                          maxLength={255}
                          placeholder="e.g. phone or messaging account"
                          value={reporter.other_contact}
                          onChange={(event) => editReporter('other_contact', event.target.value)}
                        />
                      </div>
                    </div>
                    <small>Provide at least one way to contact you.</small>
                  </>
                )}
              </>
            )}

            {step === 3 && info && (
              <>
                <p className={styles.selectedCategory}>
                  <i className={info.icon} aria-hidden="true" /> {info.label}{' '}
                  <button type="button" className={styles.textButton} onClick={() => move(1)}>
                    Change
                  </button>
                </p>
                <div className="form-group">
                  <label htmlFor="complaintTitle">Report title</label>
                  <input
                    id="complaintTitle"
                    required
                    maxLength={200}
                    value={details.title}
                    onChange={(event) => setDetails({ ...details, title: event.target.value })}
                    placeholder="A short, descriptive title"
                  />
                </div>
                <div className={styles.fields}>
                  <div className="form-group">
                    <label htmlFor="incidentDate">Date &amp; time it happened</label>
                    <input
                      id="incidentDate"
                      type="datetime-local"
                      required
                      value={details.incident_date}
                      onChange={(event) =>
                        setDetails({ ...details, incident_date: event.target.value })
                      }
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="incidentLocation">
                      {info.location?.label || 'Location (optional)'}
                    </label>
                    <input
                      id="incidentLocation"
                      maxLength={255}
                      required={Boolean(info.location?.required)}
                      value={details.location}
                      onChange={(event) => setDetails({ ...details, location: event.target.value })}
                    />
                  </div>
                </div>
                {info.questions.map((question) => {
                  const id = `question-${question.key}`;
                  const value = details.answers[question.key] || '';
                  return (
                    <div className="form-group" key={question.key}>
                      <label htmlFor={id}>{question.label}</label>
                      {question.options ? (
                        <select
                          id={id}
                          required={question.required}
                          value={value}
                          onChange={(event) => setAnswer(question.key, event.target.value)}
                        >
                          <option value="">Select an answer</option>
                          {question.options.map(([optionValue, optionLabel]) => (
                            <option key={optionValue} value={optionValue}>
                              {optionLabel}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id={id}
                          required={question.required}
                          maxLength={question.maxLength}
                          value={value}
                          onChange={(event) => setAnswer(question.key, event.target.value)}
                        />
                      )}
                    </div>
                  );
                })}
                {urgent && (
                  <p className={styles.urgent} role="alert">
                    <i className="fas fa-exclamation-triangle" aria-hidden="true" /> {urgent}
                  </p>
                )}
                <div className="form-group">
                  <label htmlFor="incidentDescription">What happened?</label>
                  <textarea
                    id="incidentDescription"
                    rows={5}
                    required
                    maxLength={50000}
                    value={details.description}
                    onChange={(event) => setDetails({ ...details, description: event.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="evidenceUpload">Evidence (optional)</label>
                  <input
                    id="evidenceUpload"
                    type="file"
                    multiple
                    accept=".png,.jpg,.jpeg,.pdf"
                    onChange={selectFiles}
                  />
                  <small>
                    PNG, JPG, JPEG or PDF, up to 25 MB per file. Avoid evidence that identifies you
                    if anonymity matters.
                  </small>
                </div>
                <ul className={styles.files}>
                  {files.map((file, index) => (
                    <li key={`${file.name}:${index}`}>
                      <span>
                        {file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)
                      </span>
                      <button
                        type="button"
                        className={styles.textButton}
                        onClick={() => setFiles((previous) => previous.filter((_, i) => i !== index))}
                        aria-label={`Remove ${file.name}`}
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {step === 4 && info && (
              <div className={styles.review}>
                <h5>Your Information</h5>
                {anonymous ? (
                  <p>
                    Submitted anonymously
                    {contactEmail ? `; optional contact email: ${contactEmail}` : ''}
                  </p>
                ) : (
                  <dl>
                    {reporterRows
                      .filter(([key]) => reporter[key].trim())
                      .map(([key, label]) => (
                        <div key={key}>
                          <dt>{label}</dt>
                          <dd>{reporter[key]}</dd>
                        </div>
                      ))}
                  </dl>
                )}
                <h5>Report Details</h5>
                <dl>
                  <div>
                    <dt>Type of concern</dt>
                    <dd>{info.label}</dd>
                  </div>
                  <div>
                    <dt>Title</dt>
                    <dd>{details.title}</dd>
                  </div>
                  <div>
                    <dt>Date &amp; time</dt>
                    <dd>{new Date(details.incident_date).toLocaleString()}</dd>
                  </div>
                  <div>
                    <dt>{info.location?.label || 'Location'}</dt>
                    <dd>{details.location || 'Not provided'}</dd>
                  </div>
                  {describeCategoryDetails(details.category, details.answers).map(
                    ([label, value]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{value}</dd>
                      </div>
                    )
                  )}
                  <div>
                    <dt>What happened</dt>
                    <dd className={styles.description}>{details.description}</dd>
                  </div>
                  <div>
                    <dt>Evidence</dt>
                    <dd>{files.length ? files.map((file) => file.name).join(', ') : 'No attachments'}</dd>
                  </div>
                </dl>
                <PrivacyNotice />
                <p className={styles.scopeNote}>
                  ReportED is a referral channel, not an investigative body. Submitting a report
                  does not automatically start a formal university investigation or guarantee a
                  particular outcome.
                </p>
                <label className={styles.anonymous}>
                  <input
                    type="checkbox"
                    checked={privacyAcknowledged}
                    onChange={(event) => setPrivacyAcknowledged(event.target.checked)}
                  />{' '}
                  I have read the privacy and confidentiality notice and understand how my report
                  will be handled.
                </label>
                <p>Review your entries before submitting. Your report has not been submitted yet.</p>
              </div>
            )}

            {step === RECEIPT_STEP && receipt && (
              <div className={styles.success}>
                <h5>Report Submitted</h5>
                <p>
                  Your report has been received and assigned a reference number. Save it to check
                  your report&apos;s status.
                </p>
                <code className={styles.code}>{receipt.tracking_code}</code>
                {receipt.created_at && !Number.isNaN(new Date(receipt.created_at).getTime()) && (
                  <p>Submitted {new Date(receipt.created_at).toLocaleString()}</p>
                )}
                {receipt.email_notification === 'accepted' ? (
                  <p>A confirmation email was accepted for sending. Delivery has not been confirmed.</p>
                ) : receipt.email_notification === 'not_requested' ? (
                  <p>No email was provided, so copy and save your reference number before leaving.</p>
                ) : (
                  <p role="status">
                    Your report was submitted, but we couldn&apos;t confirm the confirmation email.
                    Copy and save your reference number.
                  </p>
                )}
                <p>
                  The reference number shows your report&apos;s status only. It never reveals what
                  you reported.
                </p>
                <div className={styles.successActions}>
                  <button type="button" className="submit-btn" onClick={copy}>
                    Copy Reference Number
                  </button>
                  <Link className="submit-btn" href={trackPath}>
                    Check Status
                  </Link>
                  <Link className={styles.secondary} href={currentUser ? '/dashboard' : '/services'}>
                    Return to {currentUser ? 'Dashboard' : 'Services'}
                  </Link>
                </div>
                {copyMessage && <p role="status">{copyMessage}</p>}
              </div>
            )}
          </div>
          {step < RECEIPT_STEP && (
            <div className={styles.actions}>
              {step > 1 && (
                <button
                  type="button"
                  className={styles.secondary}
                  disabled={busy}
                  onClick={() => move(step - 1)}
                >
                  Back
                </button>
              )}
              {step < LAST_FORM_STEP ? (
                <button
                  type="button"
                  className="submit-btn"
                  disabled={busy || isLoading || Boolean(stepError(step))}
                  onClick={() => move(step + 1)}
                >
                  Next
                </button>
              ) : (
                <button
                  type="button"
                  className="submit-btn"
                  disabled={busy || !privacyAcknowledged}
                  onClick={submit}
                >
                  {busy ? 'Submitting...' : 'Submit Report'}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      <ol className={styles.progress} aria-label="Report submission progress">
        {REPORT_STEPS.map((label, index) => (
          <li key={label}>
            <button
              type="button"
              aria-current={step === index + 1 ? 'step' : undefined}
              className={`${styles.indicator} ${index + 1 < step ? styles.completed : ''}`}
              disabled={busy || Boolean(receipt) || index + 1 > furthest || index + 1 === RECEIPT_STEP}
              onClick={() => move(index + 1)}
            >
              <span>{index + 1 < step ? '✓' : index + 1}</span>
              <small>{label}</small>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
