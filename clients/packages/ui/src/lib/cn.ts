import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

const merge = extendTailwindMerge({
  extend: {
    theme: {
      radius: ['card', 'panel', 'btn', 'input'],
    },
  },
});

/** Combines conditional class names and resolves conflicting Tailwind utilities cleanly. */
export function cn(...inputs: ClassValue[]) {
  return merge(clsx(inputs));
}
