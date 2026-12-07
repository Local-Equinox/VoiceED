// ReportCard - VoiceED
// Component to display a report in dashboard/list views

'use client';

import Link from 'next/link';
import styles from './ReportCard.module.css';

import { REPORT_CATEGORIES } from '@/lib/reportSubmission';
import { REPORT_STATUSES, REPORT_STATUS_COLORS } from '@/lib/reportPresentation';

export const CATEGORY_LABELS = Object.fromEntries(REPORT_CATEGORIES);

const CATEGORY_ICONS = {
  academic: 'fas fa-book',
  facilities: 'fas fa-tools',
  student_services: 'fas fa-hands-helping',
  harassment: 'fas fa-user-slash',
  safety: 'fas fa-exclamation-triangle',
  discrimination: 'fas fa-balance-scale',
  mental_health: 'fas fa-brain',
  violence: 'fas fa-fist-raised',
  other: 'fas fa-ellipsis-h',
};

export function ReportCard({
  report,
  onClick,
  href,
  variant = 'dashboard',
  showActions = false,
}) {
  const statusColor = REPORT_STATUS_COLORS[report.status] || '#7f8c8d';
  const categoryLabel = CATEGORY_LABELS[report.category] || report.category;
  const categoryIcon = CATEGORY_ICONS[report.category] || 'fas fa-tag';
  const statusLabel = REPORT_STATUSES[report.status] || report.status;

  const handleClick = () => {
    if (onClick) {
      onClick(report);
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <article
      className={`${styles.card} report-card report-card--${variant} ${onClick || href ? 'clickable' : ''}`}
      onClick={handleClick}
      role={onClick ? 'button' : 'article'}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          handleClick();
        }
      }}
    >
      <div className="report-card-header">
        <div className="report-card-title-section">
          <h3 className="report-card-title">{report.title}</h3>
          <div className="report-card-meta">
            <span className="report-card-tracking">
              Tracking: <code>{report.tracking_code}</code>
            </span>
            {variant !== 'tracking' && (
              <>
                <span className="report-card-divider">•</span>
                <span className="report-card-date">
                  Submitted {formatDate(report.created_at)}
                </span>
              </>
            )}
          </div>
        </div>

        <span
          className="report-card-status"
          style={{ '--report-status-color': statusColor }}
        >
          {statusLabel}
        </span>
      </div>

      <div className="report-card-body">
        <div className="report-card-category">
          <i className={categoryIcon} aria-hidden="true" />
          <span>{categoryLabel}</span>
        </div>

        {report.location && (
          <div className="report-card-location">
            <i className="fas fa-map-marker-alt" aria-hidden="true" />
            <span>{report.location}</span>
          </div>
        )}

        {report.incident_date && (
          <div className="report-card-incident-date">
            <i className="fas fa-calendar-alt" aria-hidden="true" />
            <span>Incident: {new Date(report.incident_date).toLocaleDateString()}</span>
          </div>
        )}

        {'description' in report && report.description && (
          <p className="report-card-description">
            {report.description.length > 150
              ? report.description.substring(0, 150) + '...'
              : report.description}
          </p>
        )}

        {report.is_anonymous && (
          <div className="report-card-anonymous-badge">
            <i className="fas fa-user-secret" aria-hidden="true" />
            <span>Anonymous Report</span>
          </div>
        )}

        {'attachments' in report &&
          report.attachments &&
          report.attachments.length > 0 && (
            <div className="report-card-attachments">
              <i className="fas fa-paperclip" aria-hidden="true" />
              <span>
                {report.attachments.length} attachment
                {report.attachments.length > 1 ? 's' : ''}
              </span>
            </div>
          )}
      </div>

      {showActions && (
        <div className="report-card-actions">
          <button
            className="btn btn--ghost btn--sm"
            onClick={(e) => {
              e.stopPropagation();
              handleClick();
            }}
          >
            <i className="fas fa-eye"></i> View Details
          </button>

          {variant === 'admin' && (
            <>
              <button className="btn btn--ghost btn--sm">
                <i className="fas fa-edit"></i> Update Status
              </button>
              <button className="btn btn--ghost btn--sm">
                <i className="fas fa-user-tag"></i> Assign
              </button>
            </>
          )}
        </div>
      )}

      {href && (
        <Link
          className="report-card-click-hint report-card-link"
          href={href}
          aria-label={`View details for ${report.title}`}
        >
          View details <i className="fas fa-chevron-right" aria-hidden="true"></i>
        </Link>
      )}

      {!href && !showActions && onClick && (
        <div className="report-card-click-hint">
          View details <i className="fas fa-chevron-right" aria-hidden="true" />
        </div>
      )}
    </article>
  );
}

export default ReportCard;
