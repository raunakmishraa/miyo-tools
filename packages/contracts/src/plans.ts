import type { PlanId } from './types.ts';

export interface PlanBenefit {
  label: string;
  status: 'available' | 'planned';
}

export interface PlanCard {
  id: PlanId;
  name: string;
  badge: string | null;
  audience: string;
  currency: string | null;
  priceAmount: string;
  priceSuffix: string | null;
  featured: boolean;
  currentInclusions: string[];
  benefits: PlanBenefit[];
  actionLabel: string;
  note: string;
}

export const FREE_ALLOWANCE_LINE =
  'Free includes 5 creations per day, shared between short links and QR codes.';

export const FREE_DAILY_LIMIT = 5;

/**
 * Four-tier pricing catalog matching the approved Miyo Tools pricing cards.
 */
export const PRICING_PLANS: readonly PlanCard[] = [
  {
    id: 'free',
    name: 'Free',
    badge: null,
    audience: 'For individuals getting started',
    currency: 'NPR',
    priceAmount: '0',
    priceSuffix: '/mo',
    featured: false,
    currentInclusions: [
      'URL Shortener & QR Generator',
      '5 creations per day (pilot)',
      '25 links / month target',
      'Standard QR codes (PNG & SVG)',
    ],
    benefits: [
      { label: '25 links / month', status: 'available' },
      { label: 'Basic analytics', status: 'planned' },
      { label: 'Standard QR codes', status: 'available' },
      { label: 'Miyo Tools domain', status: 'available' },
    ],
    actionLabel: 'Choose Free',
    note: 'No activation code required.',
  },
  {
    id: 'starter',
    name: 'Starter',
    badge: null,
    audience: 'For creators & small teams',
    currency: 'NPR',
    priceAmount: '990',
    priceSuffix: '/mo',
    featured: false,
    currentInclusions: [
      'URL Shortener & QR Generator',
      '500 short links / month (account-scoped)',
      'Custom aliases (3–48 ASCII chars)',
      'Monthly term via administrator-issued activation code',
    ],
    benefits: [
      { label: '500 links / month', status: 'available' },
      { label: 'Custom aliases', status: 'available' },
      { label: 'Extended analytics', status: 'planned' },
      { label: 'Custom QR studio', status: 'planned' },
    ],
    actionLabel: 'Choose Starter',
    note: 'No payment is collected during the pilot. Redeem an operator-issued Starter code in Settings once commercial activation opens.',
  },
  {
    id: 'business',
    name: 'Business',
    badge: 'MOST POPULAR',
    audience: 'For growing organizations',
    currency: 'NPR',
    priceAmount: '2,990',
    priceSuffix: '/mo',
    featured: true,
    currentInclusions: [
      'URL Shortener & QR Generator',
      'Unlimited short links (rate limits apply)',
      'Published QR allowance confirmed before commercial activation',
      'Monthly term via administrator-issued activation code',
    ],
    benefits: [
      { label: 'Unlimited links', status: 'available' },
      { label: 'Custom domains', status: 'planned' },
      { label: 'Smart links & A/B', status: 'planned' },
      { label: 'Miyo AI & Teams', status: 'planned' },
    ],
    actionLabel: 'Choose Business',
    note: 'No payment is collected during the pilot. Enable commercial activation only after capacity and QR allowance terms are confirmed.',
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    badge: null,
    audience: 'For universities & agencies',
    currency: null,
    priceAmount: 'Custom',
    priceSuffix: null,
    featured: false,
    currentInclusions: [
      'Contracted short link and QR code quotas',
      'Dedicated onboarding and written terms',
      'Custom term length via operator-issued provisioning',
    ],
    benefits: [
      { label: 'Dedicated SLA', status: 'planned' },
      { label: 'Full REST API', status: 'planned' },
      { label: 'Advanced RBAC', status: 'planned' },
      { label: 'Priority support', status: 'available' },
    ],
    actionLabel: 'Choose Enterprise',
    note: 'Price, scope, quotas, support, and SLA are agreed in writing before provisioning. No SLA is offered on free pilot infrastructure.',
  },
] as const;

export const COMMERCIAL_PLANS = PRICING_PLANS;

export const SUPPORT_FALLBACK_EMAIL = 'support@miyoholding.example';
