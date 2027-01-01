import { tokens } from '@yallabroker/core';

const px = (value: string) => Number.parseInt(value, 10);

/** The website's colours. The ones below `tokens` are the tags, tiles and lines of its portal (packages/ui, studio.css). */
export const colors = {
  ...tokens,
  tile: '#F1F1EF',
  line: 'rgba(17, 19, 24, 0.1)',
  rim: 'rgba(17, 19, 24, 0.13)',
  mint: '#CFFBEA',
  mintInk: '#00452B',
  lime: '#F0FBB9',
  limeInk: '#434B08',
  heart: '#5A45D6',
  badge: '#6F5DE6',
  green: '#1FA97B',
};
export const radius = {
  card: 22,
  panel: px(tokens.radiusPanel),
  /** Half of a button's height: a pill with one line, and still a tidy box when large letters take two. */
  button: 24,
  input: px(tokens.radiusInput),
};
export const gradients = {
  ink: ['#111318', '#343A49'],
  mint: ['#D6FFEF', '#8FF9D1'],
  warm: ['#F4FDC9', '#DDF078'],
  /** The grey panel with a lavender and a mint corner. */
  deep: ['#D2CDE4', '#DFDFDC', '#DDE2DE', '#BCEEDB'],
  assistant: ['#CFFBEA', '#EDEAFD'],
  empty: ['#BEF9E3', '#F1F1EF', '#FFFFFF'],
} as const;
export const shadow = '0 1px 2px rgba(17, 19, 24, 0.05), 0 16px 30px -22px rgba(17, 19, 24, 0.35)';
/** From this width on, a screen is a tablet. */
export const TABLET = 700;
