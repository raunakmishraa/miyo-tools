# Miyo Tools design guide

A reference for designers and developers adding tools to the same site. Based on the [implementation at dc822ff](https://github.com/raunakmishraa/miyo-tools/tree/dc822ff). Measurements describe the current interface. The design rationale is inferred from the implementation. The final review checklist sets targets for future changes.

## 1. Design perspective

**Put the task first.** A visitor who arrives with a URL should immediately see where to paste it. A returning member should be able to find a saved link, see how it performed and act on it. These two situations explain the difference between the centered homepage and the left-aligned workspace.

| Principle | How it appears in Miyo Tools | Apply it to a new tool |
|---|---|---|
| Start with a useful action | The homepage includes a working URL form and a shortcut to the QR generator. | Put the first required input near the page title. Move optional configuration below it. |
| Keep the next step obvious | Emerald marks the primary action. Secondary controls have less visual weight. | Choose one prominent action per task. After success, emphasize the useful result, such as Copy or Download. |
| Reveal complexity gradually | The QR form changes with the selected mode and destination type. | Ask for settings only when they affect the selected output. Explain restrictions beside the relevant option. |
| Keep a single product identity | Both tools use the same logo, navigation, theme, account and workspace. | Reuse the shared shell. Give the tool its own name and icon within Miyo Tools. |
| Make outcomes trustworthy | QR exports are checked by decoding the image. Analytics distinguish link clicks from tracked QR visits. | Describe what was verified or counted. Clearly label examples, previews and unavailable data. |

## 2. Visual language

Use a neutral canvas, solid surfaces, thin separators and a restrained emerald accent. Define groups through alignment and space before adding another card. Reserve stronger shadows for floating interfaces and featured pricing cards. Keep decorative elements away from inputs, prices and data.

### Color roles

Use the CSS variable with the matching role. Each name below takes the prefix `--color-`. For example, use `var(--color-action-ink)` for an inline action.

| Role | Light | Dark | Use |
|---|---|---|---|
| `canvas` | #F7F9F8 | #101820 | Page background |
| `surface` | #FFFFFF | #19252D | Cards, panels and fields |
| `surface-elevated` | #FFFFFF | #1E2C35 | Raised surfaces |
| `surface-subtle` | #EFF3F1 | #203039 | Quiet grouping and hover backgrounds |
| `text-primary` | #101820 | #F4F8F7 | Headings, values and main content |
| `text-secondary` | #52615C | #B6C6C1 | Explanations, metadata and hints |
| `brand` | #10B981 | #10B981 | Primary action fills and headline accent |
| `brand-hover` | #059669 | #34D399 | Standard primary button hover |
| `action-ink` | #047857 | #6EE7B7 | Text actions and keyboard focus |
| `divider` | #DFE6E3 | #35454D | Section and card borders |
| `control-border` | #74847E | #879C95 | Standard form boundaries |
| `danger` | #B42318 | #FDA29B | Errors and destructive actions |
| `warning` | #854D0E | #FCD34D | Low allowance and caution |

- **Theme selection.** Default to the system preference. Store Light, Dark or System under `miyo_theme_pref`. Apply dark mode through the root `.dark` class. Use the matching logo asset from `public/brand/`.
- **Navigation exception.** The header and footer use `.site-nav`. Labels inherit black in light mode and white in dark mode. Dark navigation uses #047857 for brand fills and #065F46 on hover. Preserve these local overrides.
- **Feedback.** Pair a plain-language message with the corresponding background and border tokens, such as `--color-danger-bg` and `--color-danger-border`. Use the success tokens for positive emphasis. Always include a text or icon cue.
- **Contrast caveat.** The existing emerald headline accent on the light canvas is about 2.4:1, below the 3:1 target for large text. For future accessible variants, use action ink on the light canvas and verify the contrast. Keep dark ink on bright emerald buttons.

### Typography

Use self-hosted **Inter Variable** with system sans-serif fallbacks. Give the page one primary heading. Keep supporting copy short enough to scan. In analytics, align labels consistently and use tabular figures for comparable values.

| Element | Current specification |
|---|---|
| Homepage headline | `clamp(2rem, 1.5rem + 2.5vw, 3.5rem)`, weight 780, line height 1.12, tracking −0.06em |
| Homepage supporting copy | `clamp(1rem, 0.9375rem + 0.25vw, 1.1875rem)`, line height 1.55, maximum measure 60ch |
| Workspace page and section headings | Common Tailwind patterns include `text-3xl font-bold` and `text-xl font-bold` |
| Standard fields | 16px text with 24px line height |
| Primary button | 15px, weight 600 |
| Hints and metadata | Commonly 14px, with secondary text color |

At a 16px root size the headline scales from 32px to 56px and the supporting text from 16px to 19px. Keep the two headline phrases together on wide screens. Below 768px, start “Big Impact.” on its own line. Preserve balanced wrapping and the size cap on ultrawide displays.

## 3. Layout and responsive behavior

Center the shell and cap its width. Use flexible columns and allow long content to wrap. Measurements assume default browser settings. The breakpoints below describe different components, so the header and sidebar can change at different widths.

| Viewport width | Layout behavior |
|---|---|
| Below 640px | Header side padding is 12px. Homepage and workspace use 16px. Stack URL, optional alias and submit button. Keep account actions reachable in the menu. |
| 640–767px | Header and workspace padding increase to 24px. Homepage padding increases to 32px. Keep the stacked form and mobile navigation. |
| 768–1023px | Show the 208px workspace sidebar. Switch the homepage to a single-row form. Keep the header menu compact. |
| 1024px and up | Show full header navigation, a 240px expanded sidebar and 32px workspace padding. Pricing displays three columns. |
| Wide desktops | Cap header and workspace shell at 1440px. Homepage, footer inner area and workspace main content each have a 1200px maximum. |

The header is 68px high. The sidebar collapses to a 68px icon rail. Keep its toggle at the top and give each icon an accessible name. Use `min-w-0` for flexible content. Long aliases, URLs and email addresses must wrap or have an accessible way to reveal the full value.

**Spacing rhythm.** Common gaps are 8–12px between related controls, 16–24px within groups and 24–32px around major sections. These are recurring patterns rather than a fixed scale. The homepage uses more vertical space to separate the introduction from the form.

## 4. Components and interactions

| Component | Reuse and behavior |
|---|---|
| Primary action | `.miyo-btn-primary` has a 44px minimum height, 20px horizontal padding, 10px radius and 8px icon gap. Use a specific verb such as “Shorten link”. |
| Supporting actions | Use `.miyo-btn-secondary` for alternatives, `.miyo-btn-ghost` for quieter actions and `.miyo-btn-danger` for destructive choices. |
| Input | `.miyo-input` is full width with a 48px minimum height, 10 × 14px padding, 10px radius and 1px control border. Provide a persistent label and mark invalid fields with `aria-invalid`. |
| Search | Add `.miyo-search` to the input to reserve 2.75rem on the left for the icon. Check typed text as well as the placeholder. |
| Homepage form | `.quick-link` uses a 24px outer radius and 16px control radii. Desktop columns are remaining width, 22% and 19%, with 14px gaps and 66px minimum control height. Mobile uses 10px gaps, 12px padding and 52px minimum height. |
| Icons | Use Lucide outline icons. Sidebar icons are 18px. Hide decorative icons from assistive technology. Label icon-only actions by outcome. |
| Dialog | Reuse `Dialog`. It labels the panel, moves focus into it, supports Escape and backdrop dismissal, and restores focus to the opener. Confirm destructive actions with the affected item named. |
| Loading | Use skeletons matching the final workspace or analytics layout. Keep unavailable data distinct from a measured zero. Disable duplicate submissions while a request is pending. |
| Motion | Standard control transitions take about 120–140ms. Sidebar width changes over 150ms. Respect reduced-motion preferences. |

## 5. Page and workflow rules

### Navigation and account state

- Header and footer logos return to the homepage, including from the workspace. Keep Plans discoverable and place analytics inside the workspace.
- For signed-in users, show **Workspace** outside the workspace and **Create** inside it. Avoid duplicating these actions in the same navigation area.
- Close the Tools dropdown on outside interaction. Preserve keyboard dismissal and visible focus. On compact screens, include profile and sign-out actions in the menu.
- Use the notification dot for unread team activity. Reading a notice should clear its unread state while leaving any pending invitation actionable.

### Creation and results

1. Let visitors begin a draft. Require sign-in before saving a creation and preserve the draft through authentication.
2. Label optional fields explicitly. When a destination type supplies a prefix, show the prefix and let the user complete it.
3. Explain validation errors next to the relevant field. Keep valid input. For quota errors, identify the limit and when it resets.
4. After success, show the actual short URL or verified QR code and a direct way to copy or download it. Keep sample previews visibly labeled.
5. For QR codes, start with black on white. Preserve a four-module quiet zone and a minimum 4.5:1 foreground/background contrast ratio. Verify the encoded payload after logo placement. Explain why export is unavailable if verification fails.

### Workspace, analytics and plans

- Put summary values before detailed records. Keep search near the list it filters. Place copy, QR and delete actions beside the relevant item.
- Distinguish clicks from visits through tracked QR codes. State the comparison period for growth. Avoid implying that static QR camera scans are measurable.
- Share team plan allowances while keeping each member’s records private. Label inherited plans and distinguish remaining daily and monthly usage.
- Let users choose **Individual** or **Business**, then a term. Show the NPR total for that term, applicable limits, seat count and current plan. Keep unavailable offers visibly marked “Coming soon”. The featured card treatment applies to Go and Business Pro.
- In admin dialogs, name the affected account, plan, term and impact on members before confirmation.

## 6. Review checklist for new work

These are recommended acceptance checks. They do not constitute an accessibility audit.

- [ ] Test at 320, 390, 768, 1024, 1440 and 2560px, plus 200% browser zoom. Check for clipped menus, crowded buttons and horizontal overflow.
- [ ] Review light, dark and system modes. Check text contrast at 4.5:1 for normal text and 3:1 for large text. Check meaningful icons and control boundaries at 3:1.
- [ ] Complete the task using only the keyboard. Verify the skip link, logical focus order, visible 2px focus outline with 2px offset, modal focus containment and focus restoration.
- [ ] Aim for 44 × 44px touch targets. Give icon-only controls accessible names and announce important asynchronous results.
- [ ] Exercise signed-out, signed-in, loading, empty, error, quota-exhausted and success states. Check an inherited plan and a restricted feature.
- [ ] Test long translated labels, long URLs, a slow connection and reduced motion. Confirm that retries preserve the user's work.
- [ ] Verify that screenshots, previews and sample values cannot be mistaken for live user data.

## 7. Implementation reference

| Concern | Repository source |
|---|---|
| Tokens, controls and responsive rules | [Global CSS](../src/styles/index.css) |
| Theme selection | [Theme provider](../src/shared/theme.tsx) |
| Navigation and shell | [Header](../src/shell/Header.tsx), [workspace](../src/shell/MemberLayout.tsx), [footer](../src/shell/Footer.tsx) |
| Homepage and forms | [Homepage](../src/pages/HomePage.tsx), [URL shortener](../src/tools/url-shortener/UrlShortenerComposer.tsx), [QR generator](../src/tools/qr-generator/QrGeneratorComposer.tsx) |
| Dialogs and loading | [Dialog](../src/components/Dialog.tsx), [skeletons](../src/components/Skeleton.tsx) |
| Plans and QR rules | [Pricing](../src/components/PricingSection.tsx), [plans](../contracts/plans.ts), [QR validation](../contracts/qr.ts), [QR rendering](../src/shared/qrEngine.ts) |

When adding a tool, start with the existing shell and controls. Add a shared token when multiple components need the same visual role. Record exceptions alongside the component and update this guide when the shared behavior changes.
