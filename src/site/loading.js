// Waiting indicators that don't flash: nothing for the first 300 ms (most
// waits end sooner), and once shown, at least 500 ms on screen.
import { useEffect, useRef, useState } from "react";

const DELAY = 300;
const MIN_SHOWN = 500;

export function useShowLoader(loading) {
  const [shown, setShown] = useState(false);
  const since = useRef(0);
  useEffect(() => {
    if (loading) {
      if (shown) return undefined;
      const timer = setTimeout(() => {
        since.current = Date.now();
        setShown(true);
      }, DELAY);
      return () => clearTimeout(timer);
    }
    if (!shown) return undefined;
    const timer = setTimeout(() => setShown(false), Math.max(0, since.current + MIN_SHOWN - Date.now()));
    return () => clearTimeout(timer);
  }, [loading, shown]);
  return shown;
}
