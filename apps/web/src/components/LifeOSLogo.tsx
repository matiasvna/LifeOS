import { useId } from 'react';

interface LifeOSLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showWordmark?: boolean;
  showTagline?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 28,
  md: 36,
  lg: 48,
  xl: 68,
};

/**
 * Custom LifeOS · B1GLIFE designer brand mark.
 * Geometric "L" ribbon + precision orbital ring + North Star reminder spark.
 */
export function LifeOSLogo({
  size = 'md',
  showWordmark = true,
  showTagline = false,
  className = '',
}: LifeOSLogoProps) {
  const uid = useId().replace(/:/g, '');
  const px = SIZE_MAP[size];

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      <div className="relative flex-shrink-0 group">
        {/* Soft ambient aura */}
        <div
          className="absolute -inset-1 rounded-2xl bg-gradient-to-tr from-emerald-400/25 via-cyan-400/20 to-indigo-500/25 blur-md opacity-75 group-hover:opacity-100 transition-opacity duration-300"
          aria-hidden="true"
        />
        <svg
          width={px}
          height={px}
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="relative drop-shadow-[0_4px_14px_rgba(34,211,238,0.18)]"
          role="img"
          aria-label="LifeOS Logo"
        >
          <defs>
            <linearGradient
              id={`${uid}-bg`}
              x1="0"
              y1="0"
              x2="64"
              y2="64"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#111C35" />
              <stop offset="100%" stopColor="#060A14" />
            </linearGradient>
            <radialGradient
              id={`${uid}-ambient`}
              cx="0.74"
              cy="0.26"
              r="0.72"
            >
              <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.32" />
              <stop offset="55%" stopColor="#6366F1" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#060A14" stopOpacity="0" />
            </radialGradient>
            <linearGradient
              id={`${uid}-accent`}
              x1="16"
              y1="14"
              x2="48"
              y2="48"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="52%" stopColor="#22D3EE" />
              <stop offset="100%" stopColor="#6366F1" />
            </linearGradient>
            <linearGradient
              id={`${uid}-ring`}
              x1="12"
              y1="52"
              x2="52"
              y2="12"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#6366F1" stopOpacity="0.92" />
              <stop offset="50%" stopColor="#22D3EE" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#34D399" stopOpacity="0.95" />
            </linearGradient>
          </defs>

          {/* Squircle body */}
          <rect
            x="2"
            y="2"
            width="60"
            height="60"
            rx="16"
            fill={`url(#${uid}-bg)`}
          />
          <rect
            x="2"
            y="2"
            width="60"
            height="60"
            rx="16"
            fill={`url(#${uid}-ambient)`}
          />
          <rect
            x="2.75"
            y="2.75"
            width="58.5"
            height="58.5"
            rx="15.25"
            stroke="white"
            strokeOpacity="0.14"
            strokeWidth="1.5"
          />

          {/* Orbital precision ring */}
          <circle
            cx="32"
            cy="32"
            r="19"
            stroke={`url(#${uid}-ring)`}
            strokeWidth="2.2"
            strokeDasharray="92 28"
            strokeLinecap="round"
            transform="rotate(-35 32 32)"
          />

          {/* Sculpted geometric "L" */}
          <path
            d="M23 19.5C23 18.1193 24.1193 17 25.5 17H26.5C27.8807 17 29 18.1193 29 19.5V37.5H42.5C43.8807 37.5 45 38.6193 45 40V41C45 42.3807 43.8807 43.5 42.5 43.5H26.5C24.567 43.5 23 41.933 23 40V19.5Z"
            fill={`url(#${uid}-accent)`}
          />

          {/* North Star reminder spark */}
          <path
            d="M43 14.5L44.45 18.55L48.5 20L44.45 21.45L43 25.5L41.55 21.45L37.5 20L41.55 18.55L43 14.5Z"
            fill="#A7F3D0"
          />
          <circle cx="43" cy="20" r="1.4" fill="#FFFFFF" />
        </svg>
      </div>

      {showWordmark && (
        <div className="flex flex-col leading-none">
          <div className="flex items-center gap-1.5">
            <span
              className={`font-bold tracking-tight text-zinc-900 dark:text-white ${
                size === 'xl'
                  ? 'text-2xl'
                  : size === 'lg'
                    ? 'text-xl'
                    : size === 'sm'
                      ? 'text-base'
                      : 'text-lg'
              }`}
            >
              Life
              <span className="bg-gradient-to-r from-emerald-500 via-cyan-500 to-indigo-500 dark:from-emerald-300 dark:via-cyan-300 dark:to-indigo-400 bg-clip-text text-transparent">
                OS
              </span>
            </span>
            <span className="text-[10px] font-semibold tracking-widest uppercase px-1.5 py-0.5 rounded-md bg-zinc-900/[0.06] dark:bg-white/[0.06] text-cyan-700 dark:text-cyan-300/90 border border-zinc-900/[0.08] dark:border-white/[0.08]">
              B1G
            </span>
          </div>
          {showTagline && (
            <span className="text-[11px] text-zinc-500 dark:text-slate-400 mt-1 tracking-wide">
              Personal Operating System
            </span>
          )}
        </div>
      )}
    </div>
  );
}
