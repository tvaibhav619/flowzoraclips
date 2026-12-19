import React from 'react';

export default function GlobalAmbientBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-50 overflow-hidden select-none bg-[#f4f4f3] dark:bg-[#0b0b10] transition-colors duration-200"
    >
      <div className="absolute -top-32 left-[8%] w-[640px] h-[460px] rounded-full bg-[#c4b5fd]/30 dark:bg-[#6d28d9]/20 blur-[130px]" />
      <div className="absolute -top-24 right-[6%] w-[580px] h-[440px] rounded-full bg-[#f9a8d4]/25 dark:bg-[#be185d]/15 blur-[130px]" />
    </div>
  );
}
