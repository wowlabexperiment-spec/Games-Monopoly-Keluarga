import React from 'react';
import { FlyingThrow, ThrowablePropType } from '../types/game';

export interface ThrowPropMeta {
  id: ThrowablePropType;
  name: string;
  reaction: string;
  bgClass: string;
}

export const THROW_PROPS: ThrowPropMeta[] = [
  {
    id: 'bunga',
    name: 'Bunga',
    reaction: 'Wangiii! 🌸',
    bgClass: 'bg-pink-100 hover:bg-pink-200',
  },
  {
    id: 'durian',
    name: 'Durian',
    reaction: 'Aduh Tajem! 🍈',
    bgClass: 'bg-lime-100 hover:bg-lime-200',
  },
  {
    id: 'sendal',
    name: 'Sendal',
    reaction: 'PLAK! Aduh! 🩴',
    bgClass: 'bg-sky-100 hover:bg-sky-200',
  },
  {
    id: 'kado',
    name: 'Kado',
    reaction: 'Asyiiik Kado! 🎁',
    bgClass: 'bg-amber-100 hover:bg-amber-200',
  },
];

export const PropCartoonIcon: React.FC<{
  prop: ThrowablePropType;
  className?: string;
}> = ({ prop, className = 'w-7 h-7' }) => {
  if (prop === 'bunga') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <path
          d="M32 34 L32 58"
          stroke="#15803D"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M32 48 Q20 44 18 36 Q28 36 32 48 Z"
          fill="#22C55E"
          stroke="#2B2118"
          strokeWidth="2.5"
        />
        <circle cx="32" cy="14" r="9" fill="#F472B6" stroke="#2B2118" strokeWidth="2.5" />
        <circle cx="44" cy="24" r="9" fill="#F472B6" stroke="#2B2118" strokeWidth="2.5" />
        <circle cx="39" cy="36" r="9" fill="#F472B6" stroke="#2B2118" strokeWidth="2.5" />
        <circle cx="25" cy="36" r="9" fill="#F472B6" stroke="#2B2118" strokeWidth="2.5" />
        <circle cx="20" cy="24" r="9" fill="#F472B6" stroke="#2B2118" strokeWidth="2.5" />
        <circle cx="32" cy="26" r="8" fill="#FACC15" stroke="#2B2118" strokeWidth="2.5" />
      </svg>
    );
  }

  if (prop === 'durian') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <path
          d="M32 6 L32 14"
          stroke="#78350F"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <polygon
          points="32,10 38,16 47,13 48,22 57,25 52,33 57,41 48,45 47,54 38,51 32,58 26,51 17,54 16,45 7,41 12,33 7,25 16,22 17,13 26,16"
          fill="#84CC16"
          stroke="#2B2118"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <circle cx="26" cy="30" r="3" fill="#4D7C0F" />
        <circle cx="38" cy="31" r="3" fill="#4D7C0F" />
        <circle cx="32" cy="40" r="3.5" fill="#4D7C0F" />
      </svg>
    );
  }

  if (prop === 'sendal') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <g transform="rotate(-22 32 32)">
          <rect
            x="19"
            y="8"
            width="26"
            height="48"
            rx="13"
            fill="#38BDF8"
            stroke="#2B2118"
            strokeWidth="3"
          />
          <rect
            x="23"
            y="12"
            width="18"
            height="40"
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
          <circle cx="32" cy="20" r="3.5" fill="#0284C7" stroke="#2B2118" strokeWidth="2" />
        </g>
      </svg>
    );
  }

  // Kado
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect
        x="12"
        y="24"
        width="40"
        height="30"
        rx="4"
        fill="#F97316"
        stroke="#2B2118"
        strokeWidth="3"
      />
      <rect
        x="9"
        y="17"
        width="46"
        height="10"
        rx="3"
        fill="#FB923C"
        stroke="#2B2118"
        strokeWidth="3"
      />
      <rect
        x="28"
        y="17"
        width="8"
        height="37"
        fill="#FACC15"
        stroke="#2B2118"
        strokeWidth="2.5"
      />
      <path
        d="M32 17 C24 6, 15 11, 22 17 Z"
        fill="#FACC15"
        stroke="#2B2118"
        strokeWidth="2.5"
      />
      <path
        d="M32 17 C40 6, 49 11, 42 17 Z"
        fill="#FACC15"
        stroke="#2B2118"
        strokeWidth="2.5"
      />
    </svg>
  );
};

export const ThrowPropsOverlay: React.FC<{
  flyingThrows: FlyingThrow[];
}> = ({ flyingThrows }) => {
  if (flyingThrows.length === 0) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      {flyingThrows.map((item) => {
        const dx = item.endX - item.startX;
        const dy = item.endY - item.startY;
        return (
          <div
            key={item.id}
            className="absolute"
            style={
              {
                left: `${item.startX}px`,
                top: `${item.startY}px`,
                '--throw-dx': `${dx}px`,
                '--throw-dy': `${dy}px`,
                animation: 'prop-arc-flight 520ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
              } as React.CSSProperties
            }
          >
            <div className="w-12 h-12 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/90 border-2 border-[#2B2118] shadow-lg flex items-center justify-center p-1.5">
              <PropCartoonIcon prop={item.prop} className="w-full h-full" />
            </div>
          </div>
        );
      })}
    </div>
  );
};
