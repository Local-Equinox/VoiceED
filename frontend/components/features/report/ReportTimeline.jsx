// ReportTimeline - VoiceED
// Component to display report timeline with status updates

'use client';

import { REPORT_STATUSES, REPORT_STATUS_COLORS } from '@/lib/reportPresentation';

const STATUS_ICONS = {
  submitted: 'fas fa-inbox',
  under_review: 'fas fa-search',
  assigned: 'fas fa-user-tag',
  in_progress: 'fas fa-cogs',
  awaiting_additional_info: 'fas fa-question-circle',
  referred: 'fas fa-share',
  referral_acknowledged: 'fas fa-check',
  referral_completed: 'fas fa-check-circle',
  resolved: 'fas fa-check-circle',
  closed: 'fas fa-archive',
};

export function ReportTimeline({ timeline, currentStatus }) {
  const sortedTimeline = [...timeline].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );

  return (
    <div className="report-timeline">
      <div className="timeline-entries">
        {sortedTimeline.map((entry, index) => (
          <div key={entry.id} className="timeline-entry">
            {/* Timeline Dot/Connector */}
            <div className="timeline-marker">
              <div
                className="timeline-dot"
                style={{ backgroundColor: REPORT_STATUS_COLORS[entry.status] }}
              >
                <i
                  className={STATUS_ICONS[entry.status]}
                  style={{ color: 'white', fontSize: '10px' }}
                />
              </div>
              {index < sortedTimeline.length - 1 && <div className="timeline-line" />}
            </div>

            {/* Entry Content */}
            <div className="timeline-content">
              <div className="timeline-entry-header">
                <span
                  className="timeline-status-badge"
                  aria-current={index === sortedTimeline.length - 1 && entry.status === currentStatus ? "step" : undefined}
                  style={{ backgroundColor: REPORT_STATUS_COLORS[entry.status] }}
                >
                  {REPORT_STATUSES[entry.status]}
                </span>
                <time className="timeline-timestamp" dateTime={entry.created_at}>
                  {new Date(entry.created_at).toLocaleString()}
                </time>
              </div>

              {entry.remarks && (
                <div className="timeline-remarks">
                  <p>{entry.remarks}</p>
                </div>
              )}

              {entry.attachments && entry.attachments.length > 0 && (
                <div className="timeline-attachments">
                  <h5>Attachments</h5>
                  <div className="attachments-list">
                    {entry.attachments.map((att) => (
                      <a
                        key={att.id}
                        href={att.attachment.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="attachment-link"
                      >
                        <i
                          className={`fas ${att.attachment.mime_type.startsWith('image/') ? 'fa-image' : 'fa-file-pdf'}`}
                        ></i>
                        <span>{att.attachment.filename}</span>
                        <span className="attachment-size">
                          {(att.attachment.file_size / 1024).toFixed(1)} KB
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {entry.created_by_name && (
                <div className="timeline-author">
                  Updated by {entry.created_by_name}
                </div>
              )}
            </div>
          </div>
        ))}

        {sortedTimeline.length === 0 && (
          <p className="timeline-empty">No status updates have been recorded.</p>
        )}
      </div>
    </div>
  );
}

export default ReportTimeline;
