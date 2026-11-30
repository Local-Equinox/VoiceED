'use client';

import { useEffect, useState } from 'react';

export const THEMES = ['blue', 'purple', 'red', 'green', 'orange', 'pink'];

// Logo artwork file per theme (purple's file is named "violet").
const LOGO_FILES = {
  blue: 'blue',
  purple: 'violet',
  red: 'red',
  green: 'green',
  orange: 'orange',
  pink: 'pink',
};

export function readActiveTheme() {
  if (typeof document === 'undefined') return 'blue';
  return THEMES.find((theme) => document.body.classList.contains(`${theme}-theme`)) || 'blue';
}

export function themeLogoSrc(theme) {
  return `/logo for ${LOGO_FILES[theme] || 'blue'}.png`;
}

/**
 * Returns the active color theme. Themes are applied as `<color>-theme` classes
 * on <body> (by AuthContext and the Settings modal), so this watches that class
 * and re-renders whenever the user's theme changes.
 */
export function useActiveTheme() {
  const [theme, setTheme] = useState('blue');

  useEffect(() => {
    const sync = () => setTheme(readActiveTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return theme;
}

export default useActiveTheme;
