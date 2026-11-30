// Shared form rules; the server independently validates every submitted field.
import { REPORT_CATEGORIES, categoryInfo } from '@/lib/reportCategories';

export { REPORT_CATEGORIES };
export const REPORT_STEPS = [
  'Type of Concern',
  'Your Information',
  'Report Details',
  'Review & Privacy',
  'Reference Number',
];
// Identified reports collect only a name and a way to reach the reporter.
export const emptyReporter = () => ({
  full_name: '',
  email: '',
  other_contact: '',
});
export const reporterFromProfile = (user) =>
  user
    ? {
        full_name: user.full_name || user.username || '',
        email: user.email || '',
        other_contact: '',
      }
    : emptyReporter();
export const localIncidentTime = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
const emailValid = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export function reporterError(reporter, anonymous, contactEmail = '') {
  if (anonymous)
    return contactEmail && !emailValid(contactEmail.trim())
      ? 'Enter a valid optional contact email.'
      : '';
  if (!reporter.full_name.trim()) return 'Enter your name.';
  if (!reporter.email.trim() && !reporter.other_contact.trim())
    return 'Provide at least one way to contact you.';
  if (reporter.email.trim() && !emailValid(reporter.email.trim()))
    return 'Enter a valid email address.';
  return '';
}
export function categoryError(category) {
  return categoryInfo(category) ? '' : 'Choose the type of concern you are reporting.';
}
export function detailsError(details) {
  const info = categoryInfo(details.category);
  if (!info) return 'Choose the type of concern you are reporting.';
  if (!details.title?.trim()) return 'Enter a short title for your report.';
  if (details.title.trim().length > 200)
    return 'Title must be 200 characters or fewer.';
  if (!details.incident_date || Number.isNaN(new Date(details.incident_date).getTime()))
    return 'Enter a valid date and time.';
  if (info.location?.required && !(details.location || '').trim())
    return `Enter the ${info.location.label.toLowerCase()}.`;
  if ((details.location || '').length > 255)
    return 'Location must be 255 characters or fewer.';
  for (const question of info.questions) {
    const value = (details.answers?.[question.key] || '').trim();
    if (question.required && !value) return `Answer: ${question.label}`;
    if (question.maxLength && value.length > question.maxLength)
      return `Keep "${question.label}" to ${question.maxLength} characters.`;
  }
  if (!details.description.trim()) return 'Describe what happened before continuing.';
  if (details.description.length > 50000)
    return 'Description must be 50,000 characters or fewer.';
  return '';
}
export function evidenceError(file) {
  const expected = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    pdf: 'application/pdf',
  };
  const extension = file.name.split('.').pop().toLowerCase();
  if (!expected[extension] || file.type !== expected[extension])
    return `${file.name}: use PNG, JPG, JPEG or PDF files.`;
  if (!file.size || file.size > 25 * 1024 * 1024)
    return `${file.name}: choose a nonempty file up to 25 MB.`;
  return '';
}
export function reportPayload(reporter, details, anonymous, contactEmail) {
  const info = categoryInfo(details.category);
  const answers = Object.fromEntries(
    (info?.questions || [])
      .map((question) => [question.key, (details.answers?.[question.key] || '').trim()])
      .filter(([, value]) => value)
  );
  const payload = {
    title: details.title.trim(),
    category: details.category,
    description: details.description.trim(),
    location: details.location.trim() || null,
    incident_date: new Date(details.incident_date).toISOString(),
    category_details: Object.keys(answers).length ? answers : null,
  };
  if (anonymous) {
    if (contactEmail.trim()) payload.reporter_email = contactEmail.trim();
  } else
    payload.reporter_details = Object.fromEntries(
      Object.entries(reporter)
        .map(([key, value]) => [key, value.trim()])
        .filter(([, value]) => value)
    );
  return payload;
}
let cachedAttempt = null;
export async function submissionKey(payload, files, mode) {
  const digest = async (value) =>
    Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', value)))
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('');
  const attachments = await Promise.all(
    files.map(async (file) => ({
      name: file.name,
      type: file.type,
      hash: await digest(await file.arrayBuffer()),
    }))
  );
  const signature = await digest(
    new TextEncoder().encode(JSON.stringify({ mode, payload, attachments }))
  );
  if (cachedAttempt?.signature === signature) return cachedAttempt.key;
  let stored;
  try {
    stored = sessionStorage.getItem('voiceed:report-attempt');
  } catch {}
  let previous;
  try {
    previous = JSON.parse(stored || 'null');
  } catch {}
  if (previous?.signature === signature && /^[0-9a-f-]{36}$/i.test(previous.key))
    return previous.key;
  const key = crypto.randomUUID();
  cachedAttempt = { signature, key };
  try {
    sessionStorage.setItem('voiceed:report-attempt', JSON.stringify(cachedAttempt));
  } catch {}
  return key;
}
