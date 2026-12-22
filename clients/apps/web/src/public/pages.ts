import type { Icon } from '@yallabroker/ui/icons';
import { BriefcaseBusiness, Building2, Handshake, HelpCircle, House, Image, Info, LogIn, Mail, Phone, Tag } from '@yallabroker/ui/icons';

/** The address and icon of every page that visitors can open from the menus. */
export const PAGES = {
  home: { path: '/', icon: House },
  developers: { path: '/developers', icon: Building2 },
  brokerages: { path: '/brokerages', icon: Handshake },
  prices: { path: '/prices', icon: Tag },
  example: { path: '/project-example', icon: Image },
  about: { path: '/about', icon: Info },
  faqs: { path: '/faqs', icon: HelpCircle },
  contact: { path: '/contact', icon: Mail },
  apply: { path: '/apply', icon: BriefcaseBusiness },
  call: { path: '/call', icon: Phone },
  signIn: { path: '/sign-in', icon: LogIn },
} satisfies Record<string, { path: string; icon: Icon }>;

export type SitePage = keyof typeof PAGES;

/** On GitHub Pages there is no server, so nothing that a visitor sends can arrive. */
export const isClosed = import.meta.env.VITE_SAMPLE_DATA === 'true';
