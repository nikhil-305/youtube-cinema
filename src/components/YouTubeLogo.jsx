import React from 'react';

export function YouTubeLogo({ compact = false, className = '' }) {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <div className="relative flex items-center justify-center shrink-0">
        <svg
          width="34"
          height="24"
          viewBox="0 0 34 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="drop-shadow-[0_2px_10px_rgba(255,0,51,0.45)]"
        >
          <rect width="34" height="24" rx="6.5" fill="#FF0033" />
          <path d="M14 7.5L22.5 12L14 16.5V7.5Z" fill="#FFFFFF" />
        </svg>
      </div>
      {!compact && (
        <div className="flex items-baseline gap-1.5 leading-none">
          <span className="text-[17px] font-extrabold tracking-tight text-zinc-950 dark:text-white">
            YouTube
          </span>
          <span className="rounded-md bg-accent/15 border border-accent/30 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent">
            Cinema
          </span>
        </div>
      )}
    </div>
  );
}
