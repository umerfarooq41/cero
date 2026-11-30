import { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

function getScrollTargets() {
  return [
    document.querySelector('.app-main-scroll'),
    window,
    document.documentElement,
    document.body,
  ].filter(Boolean);
}

function setTargetTop(target) {
  if (!target) return;

  if (target === window) {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    return;
  }

  if (target.style) {
    target.style.scrollBehavior = 'auto';
  }

  if (typeof target.scrollTo === 'function') {
    target.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }

  target.scrollTop = 0;
  target.scrollLeft = 0;
}

function scrollToTop() {
  requestAnimationFrame(() => {
    getScrollTargets().forEach(setTargetTop);

    requestAnimationFrame(() => {
      getScrollTargets().forEach(setTargetTop);
    });
  });
}

export default function ScrollManager() {
  const location = useLocation();
  const previous = useRef(null);

  useLayoutEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  useLayoutEffect(() => {
    const prior=previous.current;
    previous.current={pathname:location.pathname,key:location.key};
    if (location.hash) return;
    if(prior?.pathname===location.pathname&&prior.key===location.key)return;
    scrollToTop();
  }, [location.key, location.pathname, location.search, location.hash]);

  return null;
}
