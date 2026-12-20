/** The web build is only a layout preview, so it keeps nothing after the tab closes. */
const memory = new Map<string, string>();

export const secureStore = {
  get: (key: string) => Promise.resolve(memory.get(key) ?? null),
  set: (key: string, value: string) => Promise.resolve(void memory.set(key, value)),
  remove: (key: string) => Promise.resolve(void memory.delete(key)),
};
