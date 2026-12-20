import type { SubmitEvent } from 'react';

/** Submit handler for short forms whose fields the browser itself checks. */
export const onFields =
  <Name extends string>(handle: (fields: Record<Name, string>) => void) =>
  (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    handle(Object.fromEntries([...data].map(([key, value]) => [key, String(value).trim()])) as Record<Name, string>);
  };
