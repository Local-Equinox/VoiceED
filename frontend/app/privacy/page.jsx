import Link from 'next/link';
import PolicyPage from '@/components/shared/PolicyPage';

export const metadata = { title: 'Privacy Policy | VoiceED' };

export default function PrivacyPage() {
  return (
    <PolicyPage path="/privacy" title="Privacy Policy">
      <section>
        <h2>Account information</h2>
        <p>VoiceED stores your name, display name, email address, date of birth, and school ID when you register with email. Supabase Auth handles sign-in and account email. You can review your account information from your profile.</p>
      </section>
      <section>
        <h2>Reports and activity</h2>
        <p>VoiceED stores the reports, attachments, wellness records, and community content you submit. Public posts are visible to other visitors.</p>
        <p>Authorized staff can review reports. A tracking code alone shows limited status information. Detailed tracking requires the private tracking link or an authorized account. Anonymous reports are submitted without an account link. If you include an optional contact email, authorized staff can see it.</p>
      </section>
      <section>
        <h2>Privacy questions</h2>
        <p><Link href="/contacts">Contact VoiceED</Link> with questions about your information, corrections, or deletion requests.</p>
      </section>
    </PolicyPage>
  );
}
