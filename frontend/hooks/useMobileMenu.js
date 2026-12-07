// React owns the mobile navbar; never reparent its DOM behind the router.
'use client';
import { useEffect, useState, useCallback } from 'react';
export function useMobileMenu() {
  const [isOpen, setIsOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const closeMenu = useCallback(() => setIsOpen(false), []);
  const toggleMenu = useCallback(() => setIsOpen((previous) => !previous), []);
  useEffect(() => {
    const breakpoint = window.matchMedia('(max-width: 1024px)');
    const sync = () => {
      setIsMobile(breakpoint.matches);
      if (!breakpoint.matches) setIsOpen(false);
    };
    sync();
    breakpoint.addEventListener('change', sync);
    return () => breakpoint.removeEventListener('change', sync);
  }, []);
  useEffect(() => {
    if (!isOpen || !isMobile) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [isOpen, isMobile]);
  return { isOpen, isMobile, toggleMenu, closeMenu };
}
export default useMobileMenu;
