export const SUPPORT_FALLBACK_EMAIL = 'miyo.tools@gmail.com';
export const TERMS = [1, 3, 6, 12] as const;

export const INDIVIDUAL = [
  { id: 'free', name: 'Free', prices: [0, 0, 0, 0], daily: 25, monthly: 250, seats: 2 },
  { id: 'go', name: 'Go', prices: [490, 1290, 2290, 4290], daily: 50, monthly: 500, seats: 4 },
  { id: 'pro', name: 'Pro', prices: [990, 2590, 4990, 9590], daily: 100, monthly: 1000, seats: 7 },
] as const;

export const BUSINESS = [
  {
    name: 'Business',
    price: 'NPR 2,990',
    audience: 'For growing organizations',
    features: ['Unlimited links', 'Custom domains', 'Smart links & A/B', 'Miyo AI & Teams'],
  },
  {
    name: 'Enterprise',
    price: 'Custom',
    audience: 'For universities & agencies',
    features: ['Dedicated SLA', 'Full REST API', 'Advanced RBAC', 'Priority support'],
  },
] as const;
