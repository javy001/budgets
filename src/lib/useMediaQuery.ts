import React from 'react';

export function useMediaQuery(query: string) {
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      const mq = window.matchMedia(query);
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    },
    [query],
  );
  return React.useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}

// md breakpoint: sidebar and dialogs above it, bottom tabs and sheets below
export const useIsDesktop = () => useMediaQuery('(min-width: 768px)');
