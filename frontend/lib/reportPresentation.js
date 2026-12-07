export const REPORT_STATUSES = {
  submitted: 'Received',
  under_review: 'For Initial Screening',
  assigned: 'Assigned',
  in_progress: 'In Progress',
  referred: 'Referred',
  referral_acknowledged: 'Acknowledged by Receiving Office',
  awaiting_additional_info: 'Further Coordination Needed',
  referral_completed: 'Referral Completed',
  resolved: 'Resolved',
  closed: 'Closed',
};

export const REPORT_STATUS_OPTIONS = Object.entries(REPORT_STATUSES).map(([value, label]) => ({
  value,
  label,
}));

export const REPORT_STATUS_COLORS = {
  submitted: '#3498db',
  under_review: '#f39c12',
  assigned: '#9b59b6',
  in_progress: '#2980b9',
  referred: '#287dac',
  referral_acknowledged: '#8871c7',
  awaiting_additional_info: '#e67e22',
  referral_completed: '#27ae60',
  resolved: '#27ae60',
  closed: '#7f8c8d',
};
