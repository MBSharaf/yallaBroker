/** Also the page addresses. Kept apart from the texts, so that a page with only the links stays small. */
export const POLICY_IDS = ['privacy', 'terms', 'refunds', 'cookies', 'acceptable-use', 'data-deletion'] as const;
export type PolicyId = (typeof POLICY_IDS)[number];
