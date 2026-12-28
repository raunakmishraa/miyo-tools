import { Link } from 'react-router-dom';
import { useAuth } from '../shared/auth';
const steps = [
  [
    'Share your plan',
    'Create a team, invite a member by email address and share the Teams page address. They have seven days to sign in with that address and accept under Invitations. The monthly limit and paid daily limit are shared. Each member keeps private links, QR codes and analytics.',
    'Open Teams',
    '/app/teams',
  ],
  [
    'Shorten a link',
    'Paste a full https:// address. Leave the alias blank for a random code, or use 3–48 letters, digits, hyphens or underscores. Select Shorten Link, sign in if prompted, then confirm and copy your link.',
    'Shorten a URL',
    '/tools/url-shortener',
  ],
  [
    'Choose a QR code',
    'Choose a destination type and complete the prefilled address. Use Static for websites, telephone numbers, SMS or email. Choose a foreground color on any plan. Paid plans also support custom backgrounds. On a paid plan, choose Dynamic and select an existing short link to track visits or change the destination after printing. Download the PNG or SVG and test it with your phone.',
    'Create a QR code',
    '/tools/qr-generator',
  ],
  [
    'Manage destinations',
    'Open My links and select a title. Edit the destination to update every dynamic QR linked to it. Pause to temporarily stop visits. Deleting releases its alias for reuse.',
    'My links',
    '/app/links',
  ],
  [
    'Run a Business campaign',
    'On Business Starter or Business Pro, open Campaigns and name a campaign. Select a short link, assign it to the campaign and add any extra aliases. All aliases follow the same destination and contribute to the same totals. In the QR generator, upload a PNG, JPEG or WebP logo up to 2 MB.',
    'Open Campaigns',
    '/app/campaigns',
  ],
  [
    'Read your analytics',
    'Open Analytics to compare links or select one alias. On paid plans, click growth compares the last seven UTC dates, including today, with the previous seven. QR scans count visits through marked dynamic codes. A camera preview alone cannot be measured.',
    'View analytics',
    '/app/analytics',
  ],
];
export function HowToPage() {
  const { isAuthenticated } = useAuth();
  return (
    <article className="max-w-3xl px-5 py-12 mx-auto">
      <h1 className="text-4xl font-bold tracking-tight">How to use Miyo Tools</h1>
      <p className="mt-4 mb-8">
        Sign in with Google or email. Free accounts on the same IP share 25 creations a day with a 250 monthly cap,
        resetting at midnight UTC. A dynamic QR with a new link uses two creations, or one QR on Business Pro. Visits and downloads are
        free.
      </p>
      {steps.map(([title, body, label, path], i) => (
        <section key={title} className="py-6 border-t border-[var(--color-divider)]">
          <h2 className="text-xl font-semibold">
            {i + 1}. {title}
          </h2>
          <p className="my-3 leading-relaxed text-[var(--color-text-secondary)]">{body}</p>
          <Link
            className="miyo-btn-secondary no-underline"
            to={!isAuthenticated && path!.startsWith('/app') ? '/sign-in?returnTo=' + path : path!}
          >
            {label}
          </Link>
        </section>
      ))}
    </article>
  );
}
