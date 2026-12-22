export interface PolicySection {
  heading: string;
  text?: string[];
  items?: string[];
}

export interface Policy {
  title: string;
  /** One or two sentences: the whole policy in short. */
  summary: string;
  sections: PolicySection[];
}

export type PolicyCopy = Record<'en' | 'ar', Policy>;
