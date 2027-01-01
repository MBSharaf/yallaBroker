import type { ReactNode } from 'react';
import { Platform } from 'react-native';

const side = (rtl: boolean) => (rtl ? ('right' as const) : ('left' as const));

/** Emails, phone numbers and codes run from left to right in Arabic too, or their signs jump to the other end. */
const order = (rtl: boolean, code: boolean) => {
  const direction = rtl && !code ? ('rtl' as const) : ('ltr' as const);
  // A browser has only the second one, and complains about the first on a text.
  return Platform.OS === 'web' ? { writingDirection: direction } : { direction, writingDirection: direction };
};

/**
 * The side and the order of a `Text`: right in Arabic, left in English.
 *
 * On a phone, `left` and `right` of a Text mean its start and its end, so `right` in Arabic is drawn on the left:
 * `getTextAlignment` in TextLayoutManager.kt and `RCTResolveTextAlignment` in RCTAttributedTextUtils.mm.
 * A browser takes them as they are. The Text carries its own direction, so it is also right inside a Modal.
 */
export function textSide(rtl: boolean, code = false) {
  const native = rtl && code ? ('end' as const) : ('start' as const);
  return { ...order(rtl, code), textAlign: Platform.OS === 'web' ? side(rtl) : native };
}

const RIGHT_TO_LEFT = '\u200F';
const LEFT_TO_RIGHT = '\u200E';

/**
 * Android takes the order of a paragraph from its first letter and has no style for it, so an Arabic sentence that
 * begins with an English name came out in the wrong order. An unseen mark in front of the paragraph decides instead.
 */
export function ordered(children: ReactNode, rtl: boolean, code = false): ReactNode {
  if (Platform.OS !== 'android') return children;
  const mark = rtl && !code ? RIGHT_TO_LEFT : LEFT_TO_RIGHT;
  return typeof children === 'string' ? children.replace(/^/gm, mark) : [mark, children];
}

/**
 * The same for a `TextInput`, which has other rules: `left` and `right` are the real sides everywhere
 * (`setTextAlign` in ReactTextInputManager.kt; on iOS the input gets no layout direction to swap them with).
 */
export const inputSide = (rtl: boolean, code = false) => ({ ...order(rtl, code), textAlign: side(rtl) });
