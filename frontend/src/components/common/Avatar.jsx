import React, { useMemo } from 'react';

// Curated palette inspired by ticket-ui.jpg circular avatars
const AVATAR_PALETTE = [
  'bg-teal-600 text-white',
  'bg-blue-500 text-white',
  'bg-violet-600 text-white',
  'bg-rose-500 text-white',
  'bg-amber-500 text-white',
  'bg-emerald-600 text-white',
  'bg-indigo-600 text-white',
  'bg-sky-600 text-white',
];

const SIZE_CLASSES = {
  xs: 'h-6 w-6 text-[11px]',
  sm: 'h-7 w-7 text-xs',
  base: 'h-8 w-8 text-xs',
  md: 'h-9 w-9 text-sm',
  lg: 'h-11 w-11 text-base',
};

function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i += 1) {
    hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function getInitials(name, email) {
  const clean = (name || '').trim();
  if (clean) {
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return clean[0].toUpperCase();
  }
  const mail = (email || '').trim();
  return mail ? mail[0].toUpperCase() : '?';
}

const Avatar = React.memo(({ name = '', email = '', size = 'md', className = '', title }) => {
  const colorClass = useMemo(() => {
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanName = (name || '').trim().toLowerCase();
    const seed = cleanEmail || cleanName || 'ticksy';
    return AVATAR_PALETTE[hashString(seed) % AVATAR_PALETTE.length];
  }, [name, email]);

  const initials = useMemo(() => getInitials(name, email), [name, email]);
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <span
      title={title || name || email}
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold tracking-tight ${sizeClass} ${colorClass} ${className}`}
    >
      {initials}
    </span>
  );
});

Avatar.displayName = 'Avatar';

export default Avatar;
