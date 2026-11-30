// Shared ReportED vocabulary: report categories, their follow-up questions, and
// referral statuses. Question keys and option values must match
// backend/app/services/report_categories.py, which validates every submission.

const INVOLVEMENT = {
  key: 'involvement',
  label: 'How are you connected to what happened?',
  required: true,
  options: [
    ['experienced', 'I personally experienced it'],
    ['witnessed', 'I witnessed it'],
    ['told', 'Someone told me about it'],
  ],
};

export const REPORT_CATEGORIES = [
  {
    value: 'facilities',
    label: 'Campus facilities and maintenance',
    description: 'Broken equipment, utilities, sanitation, accessibility or building hazards.',
    icon: 'fas fa-tools',
    location: { label: 'Building or facility', required: true },
    questions: [
      {
        key: 'issue_type',
        label: 'What kind of problem is it?',
        required: true,
        options: [
          ['damaged', 'Damaged or broken equipment or furniture'],
          ['utilities', 'Water, electricity or ventilation'],
          ['sanitation', 'Restrooms and sanitation'],
          ['accessibility', 'Accessibility barrier'],
          ['hazard', 'Structural or safety hazard'],
          ['other', 'Something else'],
        ],
      },
      { key: 'specific_area', label: 'Room, floor or specific area (optional)', maxLength: 120 },
    ],
  },
  {
    value: 'academic',
    label: 'Academic concerns',
    description: 'Grading, class conduct, schedules, curriculum or academic records.',
    icon: 'fas fa-book',
    questions: [
      {
        key: 'concern_type',
        label: 'What is the concern about?',
        required: true,
        options: [
          ['grading', 'Grading or assessment'],
          ['instruction', 'Teaching or class conduct'],
          ['schedule', 'Class schedule or curriculum'],
          ['records', 'Enrollment or academic records'],
          ['other', 'Another academic concern'],
        ],
      },
      { key: 'course_or_department', label: 'Course, subject or department (optional)', maxLength: 120 },
    ],
  },
  {
    value: 'student_services',
    label: 'Student services and administration',
    description: 'Offices, requests, fees, policies or the quality of a campus service.',
    icon: 'fas fa-building',
    questions: [
      { key: 'office', label: 'Which office or service is this about?', required: true, maxLength: 120 },
      {
        key: 'concern_type',
        label: 'What is the concern about?',
        required: true,
        options: [
          ['delay', 'Delayed or unprocessed request'],
          ['service', 'Quality of service'],
          ['policy', 'A policy or procedure'],
          ['fees', 'Fees or financial matters'],
          ['other', 'Something else'],
        ],
      },
    ],
  },
  {
    value: 'bullying_harassment',
    label: 'Bullying, harassment and discrimination',
    description: 'Bullying, harassment, sexual harassment, discrimination or online abuse.',
    icon: 'fas fa-user-shield',
    questions: [
      INVOLVEMENT,
      {
        key: 'nature',
        label: 'Which best describes it?',
        required: true,
        options: [
          ['bullying', 'Bullying'],
          ['harassment', 'Harassment'],
          ['sexual_harassment', 'Sexual harassment'],
          ['discrimination', 'Discrimination'],
          ['online', 'Online or cyberbullying'],
          ['other', 'Something else'],
        ],
      },
      {
        key: 'ongoing',
        label: 'Is it still happening?',
        required: true,
        options: [
          ['yes', 'Yes'],
          ['no', 'No'],
          ['unsure', 'Not sure'],
        ],
      },
    ],
  },
  {
    value: 'safety_security',
    label: 'Campus safety and security',
    description: 'Theft, violence or threats, suspicious activity, or security lapses.',
    icon: 'fas fa-shield-alt',
    questions: [
      INVOLVEMENT,
      {
        key: 'concern_type',
        label: 'What kind of safety concern is it?',
        required: true,
        options: [
          ['theft', 'Theft or property loss'],
          ['violence', 'Physical violence or a threat'],
          ['suspicious', 'Suspicious person or activity'],
          ['substances', 'Alcohol, drugs or weapons'],
          ['security_lapse', 'Security lapse (gates, lighting, guards)'],
          ['other', 'Something else'],
        ],
      },
      {
        key: 'immediate_danger',
        label: 'Is anyone in immediate danger right now?',
        required: true,
        options: [
          ['yes', 'Yes'],
          ['no', 'No'],
        ],
      },
    ],
  },
  {
    value: 'wellbeing',
    label: 'Wellbeing and mental health',
    description: 'Stress, emotional distress, or access to counseling and support.',
    icon: 'fas fa-heart',
    questions: [
      {
        key: 'about',
        label: 'Who is this about?',
        required: true,
        options: [
          ['self', 'Myself'],
          ['someone_else', 'Someone else'],
        ],
      },
      {
        key: 'concern_type',
        label: 'What is the concern?',
        required: true,
        options: [
          ['stress', 'Stress or academic pressure'],
          ['emotional', 'Emotional distress'],
          ['self_harm', 'Thoughts of self-harm'],
          ['support_access', 'Access to counseling or support services'],
          ['other', 'Something else'],
        ],
      },
    ],
  },
  {
    value: 'other',
    label: 'Other concerns',
    description: 'Anything that does not fit the categories above.',
    icon: 'fas fa-ellipsis-h',
    questions: [],
  },
];

export const categoryInfo = (value) => REPORT_CATEGORIES.find((c) => c.value === value);
export const categoryLabel = (value) => categoryInfo(value)?.label || value || 'Unknown';

/** Readable "question: answer" pairs for stored category answers. */
export function describeCategoryDetails(category, details) {
  const info = categoryInfo(category);
  if (!info || !details) return [];
  return info.questions
    .filter((question) => details[question.key])
    .map((question) => {
      const value = details[question.key];
      const option = question.options?.find(([key]) => key === value);
      return [question.label.replace(' (optional)', ''), option ? option[1] : value];
    });
}

/** Safety prompts shown when an answer signals urgency. */
export function urgentNotice(category, details = {}) {
  if (category === 'safety_security' && details.immediate_danger === 'yes')
    return 'If anyone is in immediate danger, call emergency services (911) or campus security now. ReportED is not monitored around the clock and cannot dispatch help.';
  if (category === 'wellbeing' && details.concern_type === 'self_harm')
    return 'If you or someone else may act on thoughts of self-harm, contact the NCMH Crisis Hotline (1553) or emergency services (911) now. ReportED is not a crisis service.';
  return '';
}

// Referral workflow. VoiceED screens and forwards reports; it does not
// investigate them or decide outcomes.
export const REPORT_STATUSES = {
  received: {
    label: 'Received',
    description: 'The submission has successfully entered the system.',
    color: '#3498db',
    icon: 'fas fa-inbox',
  },
  initial_screening: {
    label: 'For Initial Screening',
    description:
      "The designated administrator is checking the report's category and determining the appropriate referral channel.",
    color: '#f39c12',
    icon: 'fas fa-search',
  },
  referred: {
    label: 'Referred',
    description: 'The report has been forwarded to the appropriate office.',
    color: '#9b59b6',
    icon: 'fas fa-share-square',
  },
  acknowledged: {
    label: 'Acknowledged by Receiving Office',
    description: 'The concerned office has confirmed receipt.',
    color: '#2980b9',
    icon: 'fas fa-handshake',
  },
  further_coordination: {
    label: 'Further Coordination Needed',
    description:
      'Additional information or clarification may be necessary. You will be contacted through the details you provided.',
    color: '#e67e22',
    icon: 'fas fa-comments',
  },
  referral_completed: {
    label: 'Referral Completed',
    description: 'The referral process has been completed.',
    color: '#27ae60',
    icon: 'fas fa-check-circle',
  },
  closed_not_referred: {
    label: 'Closed – Not Referred',
    description:
      'After screening, this report was closed without referral, for example because it was a duplicate or outside the scope of ReportED.',
    color: '#7f8c8d',
    icon: 'fas fa-archive',
  },
};

/** Main referral path, used for progress indicators. */
export const STATUS_PATH = [
  'received',
  'initial_screening',
  'referred',
  'acknowledged',
  'referral_completed',
];

export const FINAL_STATUSES = ['referral_completed', 'closed_not_referred'];

export const statusInfo = (status) =>
  REPORT_STATUSES[status] || { label: status, description: '', color: '#7f8c8d', icon: 'fas fa-circle' };

/** Matches the backend's allowed status transitions. */
export const STATUS_TRANSITIONS = {
  received: ['initial_screening', 'closed_not_referred'],
  initial_screening: ['referred', 'further_coordination', 'closed_not_referred'],
  referred: ['acknowledged', 'further_coordination'],
  acknowledged: ['further_coordination', 'referral_completed'],
  further_coordination: ['initial_screening', 'referred', 'acknowledged', 'closed_not_referred'],
  referral_completed: [],
  closed_not_referred: [],
};
