// Privacy and confidentiality notice shown before a report is submitted.
// Items marked <ToConfirm> are policy decisions the VoiceED team must fill in
// before launch; everything else describes how the system actually behaves.
import styles from './ReportSubmission.module.css';

function ToConfirm({ children }) {
  return (
    <mark className={styles.toConfirm} title="Policy detail to be confirmed by the VoiceED team">
      [TO CONFIRM: {children}]
    </mark>
  );
}

export function PrivacyNotice() {
  return (
    <section className={styles.notice} aria-labelledby="privacy-notice-title">
      <h5 id="privacy-notice-title">
        <i className="fas fa-user-lock" aria-hidden="true" /> Privacy and Confidentiality Notice
      </h5>
      <dl>
        <div>
          <dt>Who can access your report</dt>
          <dd>
            Only VoiceED administrators who are designated to screen reports can open a submitted
            report, including any contact details and evidence you provide. Other students and the
            public cannot see it. Your reference number only shows the report&apos;s status, never
            its contents. If you report anonymously, the report is not linked to your account, but
            administrators can see any optional contact email you add.
          </dd>
        </div>
        <div>
          <dt>Whether your report is forwarded</dt>
          <dd>
            ReportED is a referral channel. After screening, your report may be forwarded to the
            office responsible for that type of concern, such as{' '}
            <ToConfirm>list of receiving offices, e.g. Guidance and Counseling, Campus Security,
            Office of Student Affairs, Facilities Management</ToConfirm>. Reports that fall outside
            ReportED&apos;s scope may be closed without referral.
          </dd>
        </div>
        <div>
          <dt>What is shared during referral</dt>
          <dd>
            Only the information the receiving office needs to act on the concern, generally the
            report details and relevant evidence. For identified reports, your name and contact
            details are shared{' '}
            <ToConfirm>only with your consent / only when the office needs to contact you</ToConfirm>.
            Reports involving a risk of serious harm may be shared with the appropriate authorities
            as required by law and university safety procedures.
          </dd>
        </div>
        <div>
          <dt>How long submissions are kept</dt>
          <dd>
            Reports and evidence are kept for <ToConfirm>retention period, e.g. one academic year
            after the referral is completed</ToConfirm> and then deleted or anonymized.
          </dd>
        </div>
        <div>
          <dt>How your information is protected</dt>
          <dd>
            Your report is sent over an encrypted connection (HTTPS) and stored in a private,
            access-controlled database. Evidence files are kept in private storage that only
            authorized administrators can open. Administrator actions on reports are recorded.
          </dd>
        </div>
        <div>
          <dt>Your rights and questions</dt>
          <dd>
            Your personal information is handled under the Data Privacy Act of 2012 (RA 10173). For
            questions or requests about your data, contact{' '}
            <ToConfirm>data privacy contact, e.g. the VoiceED team email or the university Data
            Protection Officer</ToConfirm>.
          </dd>
        </div>
      </dl>
    </section>
  );
}

export default PrivacyNotice;
