/** Empty inputs are "not given" for the API, not empty text or zero. */
export const textOrNull = (value: string) => value.trim() || null;
export const numberOrNull = (value: string) => (value.trim() ? Number(value) : null);
export const optionsOf = (names: Record<number, string>) =>
  Object.entries(names).map(([value, label]) => ({ value, label }));
