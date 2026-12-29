import React from 'react';
import ParticleField from '@/components/ParticleField';

export default function GlobalAmbientBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 bg-[var(--fz-canvas)] transition-colors duration-200"
    >
      <ParticleField />
    </div>
  );
}
