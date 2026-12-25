import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useTheme } from './theme-store.js';

function Icon({ moon }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {moon
        ? <path d="M20.2 15.1A8.6 8.6 0 0 1 8.9 3.8 8.6 8.6 0 1 0 20.2 15.1Z" />
        : <><circle cx="12" cy="12" r="4" /><path d="M12 2.2v2.1M12 19.7v2.1M4.9 4.9l1.5 1.5M17.6 17.6l1.5 1.5M2.2 12h2.1M19.7 12h2.1M4.9 19.1l1.5-1.5M17.6 6.4l1.5-1.5" /></>}
    </svg>
  );
}

export default function ThemeSlider() {
  const theme = useTheme();
  const dark = theme === 'dark';
  const reduced = useReducedMotion();
  const buttonRef = useRef(null);
  const thumbRef = useRef(null);
  const [travel, setTravel] = useState(0);

  useLayoutEffect(() => {
    const measure = () => {
      const button = buttonRef.current;
      const thumb = thumbRef.current;
      if (!button || !thumb) return;
      const style = getComputedStyle(button);
      const inner = button.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      setTravel(Math.max(0, inner - thumb.offsetWidth));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    if (buttonRef.current) observer.observe(buttonRef.current);
    if (thumbRef.current) observer.observe(thumbRef.current);
    return () => observer.disconnect();
  }, []);

  const center = () => {
    const rect = buttonRef.current ? buttonRef.current.getBoundingClientRect() : null;
    return rect ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : undefined;
  };

  const onClick = (event) => {
    const origin = event.detail === 0 ? center() : { x: event.clientX, y: event.clientY };
    if (window.FieldworkTheme) window.FieldworkTheme.toggle(origin);
  };

  const onKeyDown = (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    if (window.FieldworkTheme) window.FieldworkTheme.set(event.key === 'ArrowRight' ? 'dark' : 'light', { origin: center() });
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark appearance"
      title={dark ? 'Switch to light appearance' : 'Switch to dark appearance'}
      className="fw-theme-toggle"
      data-fw-theme-toggle
      data-theme-state={theme}
      onClick={onClick}
      onKeyDown={onKeyDown}
    >
      <span className="fw-theme-track-icons" aria-hidden="true">
        <Icon />
        <Icon moon />
      </span>
      <motion.span
        ref={thumbRef}
        className="fw-theme-thumb"
        aria-hidden="true"
        initial={false}
        animate={{ x: dark ? travel : 0 }}
        transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 32, mass: 0.7 }}
      >
        <span className="fw-theme-thumb-icon is-sun"><Icon /></span>
        <span className="fw-theme-thumb-icon is-moon"><Icon moon /></span>
      </motion.span>
    </button>
  );
}
