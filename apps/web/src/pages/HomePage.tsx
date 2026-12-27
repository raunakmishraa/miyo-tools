import { ToolComposer } from '../tools/ToolComposer';
import { PricingSection } from '../components/PricingSection';

const HOME_FAQS = [
  {
    q: 'How does the daily Free limit work?',
    a: 'Free includes 5 creations per day, shared between short links and QR codes. Limits reset at 00:00 UTC.',
  },
  {
    q: 'Static vs dynamic QR codes?',
    a: 'Static QR encodes the destination directly and keeps working independently. Dynamic QR points to a Miyo short link so you can edit the destination later without reprinting.',
  },
  {
    q: 'Do links or QR codes expire?',
    a: 'Active links stay live until paused or deleted. Deleting a link stops redirects immediately and permanently reserves its code.',
  },
];

export function HomePage() {
  return (
    <div>
      {/* Minimal Hero + two-tab composer */}
      <section className="px-4 sm:px-6 lg:px-10 pt-10 sm:pt-14 pb-10">
        <div className="max-w-[760px] mx-auto">
          <div className="text-center mb-8">
            <h1 className="text-[30px] leading-[36px] sm:text-[36px] sm:leading-[44px] lg:text-[48px] lg:leading-[56px] font-semibold tracking-[-0.025em] text-[var(--color-text-primary)]">
              Shorten a URL or create a QR code
            </h1>
          </div>

          <ToolComposer activeTool="url-shortener" syncRoute />
        </div>
      </section>

      {/* Plans */}
      <PricingSection heading="Plans" />

      {/* Minimal FAQ */}
      <section
        id="faq"
        aria-labelledby="faq-heading"
        className="px-4 sm:px-6 lg:px-10 py-12 border-t border-[var(--color-divider)]"
      >
        <div className="max-w-[760px] mx-auto">
          <h2
            id="faq-heading"
            className="text-[22px] sm:text-[26px] leading-[32px] font-semibold tracking-[-0.015em] mb-5"
          >
            FAQ
          </h2>
          <div className="divide-y divide-[var(--color-divider)] border-y border-[var(--color-divider)]">
            {HOME_FAQS.map((item) => (
              <details key={item.q} className="group py-3.5">
                <summary className="list-none flex items-center justify-between gap-4 cursor-pointer text-[15px] font-medium text-[var(--color-text-primary)] min-h-[44px]">
                  <span>{item.q}</span>
                  <span
                    className="text-[var(--color-text-secondary)] text-[20px] leading-none shrink-0 group-open:rotate-45 transition-transform"
                    aria-hidden="true"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-1.5 pb-1 text-[14px] leading-[22px] text-[var(--color-text-secondary)] max-w-[68ch]">
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
