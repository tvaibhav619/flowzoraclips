import React from 'react';

export default function GlobalAmbientBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-50 bg-[var(--fz-canvas)] transition-colors duration-200"
    />
  );
}
