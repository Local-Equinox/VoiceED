'use client';

import { useEffect } from 'react';
import { useActiveTheme } from '@/hooks/useActiveTheme';

/** Keeps the browser-tab icon in sync with the active color theme. */
export function ThemeFavicon() {
  const theme = useActiveTheme();

  useEffect(() => {
    const href = `/favicons/favicon-${theme}.png`;
    const links = document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]');
    if (links.length === 0) {
      const link = document.createElement('link');
      link.rel = 'icon';
      link.type = 'image/png';
      link.href = href;
      document.head.appendChild(link);
      return;
    }
    links.forEach((link) => {
      link.href = href;
    });
  }, [theme]);

  return null;
}

export default ThemeFavicon;
