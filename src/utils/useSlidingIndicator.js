import { useLayoutEffect, useRef, useState } from 'react';

/**
 * Tracks the position of the active option in a segmented control so a single
 * highlight element can glide between options instead of jumping.
 *
 * Returns `register(key)` for each option's ref, and `indicatorStyle` for the
 * highlight (absolutely positioned at the left of the options' container).
 */
export default function useSlidingIndicator(activeKey) {
  const elements = useRef({});
  const [box, setBox] = useState(null);
  const hasPlaced = useRef(false);

  useLayoutEffect(() => {
    const measure = () => {
      const el = elements.current[activeKey];
      setBox(el ? { x: el.offsetLeft, width: el.offsetWidth } : null);
    };
    measure();
    // Re-measure when an option changes size (rotation, resize, font load).
    const observer = new ResizeObserver(measure);
    Object.values(elements.current).forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, [activeKey]);

  // The first placement is instant so the highlight doesn't slide in from 0.
  const glide = hasPlaced.current;
  if (box) hasPlaced.current = true;

  const register = (key) => (el) => {
    elements.current[key] = el;
  };

  const indicatorStyle = {
    width: box ? box.width : 0,
    opacity: box ? 1 : 0,
    transform: `translateX(${box ? box.x : 0}px)`,
    transition: glide
      ? 'transform 480ms var(--ease-out-soft), width 480ms var(--ease-out-soft), opacity 200ms ease'
      : 'opacity 200ms ease'
  };

  return { register, indicatorStyle };
}
