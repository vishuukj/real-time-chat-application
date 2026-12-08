'use client';

import { getInitials } from '@/lib/format';

const GRADIENTS = [
  'from-indigo-500 to-violet-600',
  'from-emerald-500 to-teal-600',
  'from-sky-500 to-blue-600',
  'from-rose-500 to-pink-600',
  'from-amber-500 to-orange-600',
  'from-fuchsia-500 to-purple-600',
];

function pickGradient(seed = '') {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return GRADIENTS[hash % GRADIENTS.length];
}

export default function Avatar({ name = '', src = '', size = 'md', online = false, isGroup = false }) {
  const sizeClass =
    size === 'sm'
      ? 'h-8 w-8 text-xs'
      : size === 'lg'
      ? 'h-12 w-12 text-base'
      : size === 'xl'
      ? 'h-16 w-16 text-xl'
      : 'h-10 w-10 text-sm';

  const dotSize = size === 'sm' ? 'h-2.5 w-2.5' : 'h-3 w-3';

  return (
    <div className={`relative inline-flex shrink-0 items-center justify-center rounded-full ${sizeClass}`}>
      {src ? (
        <img
          src={src}
          alt={name || 'Avatar'}
          className="h-full w-full rounded-full object-cover ring-1 ring-white/10"
        />
      ) : (
        <div
          className={`flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br ${pickGradient(
            name
          )} font-semibold text-white ring-1 ring-white/10 select-none`}
        >
          {isGroup ? (
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
          ) : (
            getInitials(name)
          )}
        </div>
      )}
      {online && !isGroup && (
        <span
          aria-label="Online"
          className={`absolute bottom-0 right-0 block rounded-full bg-emerald-400 ring-2 ring-slate-950 ${dotSize}`}
        />
      )}
    </div>
  );
}
