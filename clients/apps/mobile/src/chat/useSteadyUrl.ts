import { useState } from 'react';

/**
 * The server signs a new link every time the messages reload, and a new address loads a picture again.
 * So the first link stays until it stops working, and then the newest one takes its place.
 */
export function useSteadyUrl(newest: string | null | undefined) {
  const [held, setHeld] = useState(newest);
  const [broken, setBroken] = useState(false);
  if (!held && newest) setHeld(newest);
  return {
    url: held ?? newest,
    broken,
    onError: () => (newest && newest !== held ? setHeld(newest) : setBroken(true)),
    retry: () => {
      setHeld(newest);
      setBroken(false);
    },
  };
}
