import React, { useId } from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  wordmarkClassName?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  sm: 'w-7 h-7',
  md: 'w-8 h-8',
  lg: 'w-10 h-10',
};

export function BrandLogo({
  size = 'md',
  showWordmark = true,
  wordmarkClassName = 'font-display text-xl font-bold tracking-tight text-[#111317] dark:text-zinc-100',
}: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `ff-bg-${uid}`;
  const glowId = `ff-glow-${uid}`;
  const flameId = `ff-flame-${uid}`;
  const sparkId = `ff-spark-${uid}`;

  return (
    <span className="inline-flex items-center gap-2.5 shrink-0">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={`${SIZE_CLASSES[size]} shrink-0`}
      >
        <defs>
          <linearGradient id={bgId} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1C202A" />
            <stop offset="100%" stopColor="#0B0D11" />
          </linearGradient>
          <radialGradient
            id={glowId}
            cx="0"
            cy="0"
            r="1"
            gradientUnits="userSpaceOnUse"
            gradientTransform="translate(42 40) rotate(90) scale(20)"
          >
            <stop offset="0%" stopColor="#FF6B2C" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#FF6B2C" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={flameId} x1="41" y1="27" x2="41" y2="51" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF8A3D" />
            <stop offset="55%" stopColor="#E14B1A" />
            <stop offset="100%" stopColor="#B8320D" />
          </linearGradient>
          <linearGradient id={sparkId} x1="41" y1="38" x2="41" y2="48.5" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="100%" stopColor="#FB923C" />
          </linearGradient>
        </defs>
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="16"
          fill={`url(#${bgId})`}
          stroke="#2A303E"
          strokeWidth="1.5"
        />
        <circle cx="42" cy="40" r="20" fill={`url(#${glowId})`} />
        <path d="M16 15H46L42.2 23H24.5V29.5H36.5L33 36.5H24.5V49H16V15Z" fill="#FFFFFF" />
        <path
          d="M43.8 27.5C47.2 32.4 49.5 36.3 49.5 40.8C49.5 46.2 45.4 50.2 40.1 50.2C35 50.2 31.2 46.5 31.2 41.6C31.2 37.9 33.4 34.8 36.1 32.6C35.8 35.1 37.1 36.9 38.7 37.4C38.4 33.6 40.6 30.3 43.8 27.5Z"
          fill={`url(#${flameId})`}
        />
        <path
          d="M41.7 37.8C43.5 39.9 44.5 41.7 44.5 43.7C44.5 46 42.7 47.8 40.3 47.8C38 47.8 36.3 46.1 36.3 43.9C36.3 42.3 37.3 40.9 38.6 39.9C38.5 41.3 39.3 42.1 40.1 42.3C39.9 40.6 40.6 39.1 41.7 37.8Z"
          fill={`url(#${sparkId})`}
        />
      </svg>
      {showWordmark && <span className={wordmarkClassName}>ForjaFit</span>}
    </span>
  );
}
