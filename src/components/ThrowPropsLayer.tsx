import React from 'react';
import { FlyingThrow, ThrowablePropType } from '../types/game';

export interface ThrowPropMeta {
  id: ThrowablePropType;
  name: string;
  emoji: string;
  reaction: string;
  bgClass: string;
}

export const THROW_PROPS: ThrowPropMeta[] = [
  {
    id: 'sendal',
    name: 'Sendal',
    emoji: '🩴',
    reaction: 'PLAK! Kena Sendal! 🩴',
    bgClass: 'bg-sky-100 hover:bg-sky-200',
  },
  {
    id: 'pot',
    name: 'Pot',
    emoji: '🪴',
    reaction: 'PRAK! Kena Pot! 🪴',
    bgClass: 'bg-emerald-100 hover:bg-emerald-200',
  },
  {
    id: 'bunga',
    name: 'Bunga',
    emoji: '🌸',
    reaction: 'BOING! Kena Bunga! 🌸',
    bgClass: 'bg-pink-100 hover:bg-pink-200',
  },
  {
    id: 'palu',
    name: 'Palu',
    emoji: '🔨',
    reaction: 'BONK! Kena Palu! 🔨',
    bgClass: 'bg-amber-100 hover:bg-amber-200',
  },
];

export const PropCartoonIcon: React.FC<{
  prop: ThrowablePropType;
  className?: string;
}> = ({ prop, className = 'w-7 h-7' }) => {
  if (prop === 'sendal') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <g transform="rotate(-20 32 32)">
          {/* White sticker border */}
          <rect
            x="16.5"
            y="6"
            width="31"
            height="52"
            rx="15.5"
            fill="#FFFFFF"
            stroke="#FFFFFF"
            strokeWidth="4"
          />
          <rect
            x="19"
            y="8.5"
            width="26"
            height="47"
            rx="13"
            fill="#38BDF8"
            stroke="#2B2118"
            strokeWidth="3"
          />
          <rect
            x="23"
            y="12.5"
            width="18"
            height="39"
            rx="9"
            fill="#F8FAFC"
            opacity="0.35"
          />
          <path
            d="M21 31 Q32 18 43 31"
            fill="none"
            stroke="#0284C7"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M21 31 Q32 18 43 31"
            fill="none"
            stroke="#2B2118"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle
            cx="32"
            cy="20.5"
            r="3.5"
            fill="#0284C7"
            stroke="#2B2118"
            strokeWidth="2"
          />
        </g>
      </svg>
    );
  }

  if (prop === 'pot') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        {/* White sticker silhouette */}
        <path
          d="M20 33 L44 33 L40 55 L24 55 Z M16 28 L48 28 L48 35 L16 35 Z"
          fill="#FFFFFF"
          stroke="#FFFFFF"
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <circle cx="32" cy="19" r="10" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="5" />
        {/* Leafy plant */}
        <path
          d="M32 29 C32 20, 23 14, 17 17 C19 25, 25 28, 32 29 Z"
          fill="#22C55E"
          stroke="#2B2118"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path
          d="M32 29 C32 20, 41 14, 47 17 C45 25, 39 28, 32 29 Z"
          fill="#16A34A"
          stroke="#2B2118"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path
          d="M32 29 C28 19, 29 10, 32 8 C35 10, 36 19, 32 29 Z"
          fill="#4ADE80"
          stroke="#2B2118"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        {/* Terracotta pot */}
        <polygon
          points="20,34 44,34 40,54 24,54"
          fill="#EA580C"
          stroke="#2B2118"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <rect
          x="17"
          y="28"
          width="30"
          height="7"
          rx="2.5"
          fill="#FB923C"
          stroke="#2B2118"
          strokeWidth="2.8"
        />
      </svg>
    );
  }

  if (prop === 'bunga') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        {/* White sticker silhouette */}
        <g fill="#FFFFFF" stroke="#FFFFFF" strokeWidth="6" strokeLinejoin="round">
          <circle cx="32" cy="17" r="9.5" />
          <circle cx="46" cy="27" r="9.5" />
          <circle cx="41" cy="44" r="9.5" />
          <circle cx="23" cy="44" r="9.5" />
          <circle cx="18" cy="27" r="9.5" />
        </g>
        {/* 5 Pink Petals */}
        <g fill="#F472B6" stroke="#2B2118" strokeWidth="2.8">
          <circle cx="32" cy="17" r="9" />
          <circle cx="46" cy="27" r="9" />
          <circle cx="41" cy="44" r="9" />
          <circle cx="23" cy="44" r="9" />
          <circle cx="18" cy="27" r="9" />
        </g>
        {/* Inner highlights & sunny center */}
        <circle
          cx="32"
          cy="32"
          r="9"
          fill="#FACC15"
          stroke="#2B2118"
          strokeWidth="2.8"
        />
        <circle cx="29.5" cy="29.5" r="2.2" fill="#FEF08A" />
      </svg>
    );
  }

  // Palu
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <g transform="rotate(-32 32 32)">
        {/* White sticker border */}
        <rect
          x="15"
          y="10"
          width="34"
          height="16"
          rx="4"
          fill="#FFFFFF"
          stroke="#FFFFFF"
          strokeWidth="6"
        />
        <rect
          x="27.5"
          y="24"
          width="9"
          height="30"
          rx="4.5"
          fill="#FFFFFF"
          stroke="#FFFFFF"
          strokeWidth="6"
        />
        {/* Wooden handle */}
        <rect
          x="27.5"
          y="24"
          width="9"
          height="30"
          rx="4.5"
          fill="#D97706"
          stroke="#2B2118"
          strokeWidth="2.8"
        />
        {/* Hammer head */}
        <rect
          x="15"
          y="10"
          width="34"
          height="16"
          rx="4"
          fill="#94A3B8"
          stroke="#2B2118"
          strokeWidth="2.8"
        />
        <rect
          x="17"
          y="12"
          width="30"
          height="4.5"
          rx="2"
          fill="#E2E8F0"
          opacity="0.8"
        />
      </g>
    </svg>
  );
};

export const ThrowPropsOverlay: React.FC<{
  flyingThrows: FlyingThrow[];
}> = ({ flyingThrows }) => {
  if (flyingThrows.length === 0) return null;

  return (
    <div className="absolute inset-0 pointer-events-none z-50 overflow-hidden">
      {flyingThrows.map((item) => (
        <div
          key={item.id}
          className="absolute top-0 left-0 will-change-transform"
          style={
            {
              '--throw-x0': `${item.startX}px`,
              '--throw-y0': `${item.startY}px`,
              '--throw-x1': `${item.endX}px`,
              '--throw-y1': `${item.endY}px`,
              animation:
                'prop-straight-flight 750ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
            } as React.CSSProperties
          }
        >
          <div className="w-[3cqw] h-[3cqw] min-w-[24px] min-h-[24px] flex items-center justify-center paper-cutout-shadow">
            <PropCartoonIcon prop={item.prop} className="w-full h-full" />
          </div>
        </div>
      ))}
    </div>
  );
};
