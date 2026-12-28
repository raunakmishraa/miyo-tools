export const SUPPORT_FALLBACK_EMAIL = 'miyo.tools@gmail.com';
export const TERMS = [1, 3, 6, 12] as const;

export const INDIVIDUAL = [
  { id: 'free', name: 'Free', prices: [0, 0, 0, 0], daily: 25, monthly: 250, seats: 2 },
  { id: 'go', name: 'Go', prices: [490, 1290, 2290, 4290], daily: 50, monthly: 500, seats: 4 },
  { id: 'pro', name: 'Pro', prices: [990, 2590, 4990, 9590], daily: 100, monthly: 1000, seats: 7 },
] as const;

export const BUSINESS = [
  {
    id: 'starter',
    name: 'Business Starter',
    prices: [1590, 4590, 8990, 15990],
    daily: 1500,
    monthly: 10000,
    seats: 15,
  },
  {
    id: 'business',
    name: 'Business Pro',
    prices: [2590, 7590, 14990, 25990],
    daily: 1500,
    monthly: 10000,
    seats: 25,
  },
] as const;
export const ACTIVE_PLANS = [...INDIVIDUAL, ...BUSINESS];
export const isBusiness = (id?: string) => BUSINESS.some((plan) => plan.id === id);
