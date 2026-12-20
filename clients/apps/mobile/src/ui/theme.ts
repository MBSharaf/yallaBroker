import { tokens } from '@yallabroker/core';

const px = (value: string) => Number.parseInt(value, 10);

export const colors = tokens;
export const radius = {
  card: px(tokens.radiusCard),
  panel: px(tokens.radiusPanel),
  button: px(tokens.radiusBtn),
  input: px(tokens.radiusInput),
};
export const emeraldGradient = ['rgba(15, 81, 50, 0.95)', 'rgba(11, 61, 38, 0.99)'] as const;
