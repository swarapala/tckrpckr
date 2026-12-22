import { useCallback, useSyncExternalStore } from 'react';
import { TEXT_SIZES, usePreferences } from './preferences';

/** Room the widest table needs, in units of the text size: 1280px at standard size, 1600px at extra large */
const WIDE_EM = 80;

/** True when there's room for wide tables at the chosen text size. Smaller screens get lists instead. */
export const useWideScreen = () => {
  const { textSize } = usePreferences();
  const query = `(min-width: ${WIDE_EM * TEXT_SIZES[textSize].px}px)`;
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    },
    [query]
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
};
