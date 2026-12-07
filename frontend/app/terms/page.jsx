import Link from 'next/link';
import PolicyPage from '@/components/shared/PolicyPage';

export const metadata = { title: 'Terms of Service | VoiceED' };

export default function TermsPage() {
  return (
    <PolicyPage path="/terms" title="Terms of Service">
      <p>VoiceED provides student reporting, wellness activities, and spaces for sharing study materials and stories.</p>
      <section>
        <h2>Accounts and community use</h2>
        <p>Use your own account and keep your password private. Treat other members respectfully and share only material you have permission to post.</p>
      </section>
      <section>
        <h2>Reports</h2>
        <p>Provide accurate information to help staff review your report. Share your private report link only with people you want to give access. For immediate danger, contact emergency services.</p>
      </section>
      <section>
        <h2>Questions</h2>
        <p>Read the <Link href="/privacy">Privacy Policy</Link> for details about account and report information, or <Link href="/contacts">contact VoiceED</Link> for help.</p>
      </section>
    </PolicyPage>
  );
}
