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
    id: 'sendal',
    name: 'Sendal Jepit',
    reaction: 'PLAK! Kena Sendal! 🩴',
    bgClass: 'bg-sky-100 hover:bg-sky-200',
  },
  {
    id: 'bantal',
    name: 'Bantal Sofa',
    reaction: 'BUFF! Perang Bantal! 🛋️',
    bgClass: 'bg-rose-100 hover:bg-rose-200',
  },
  {
    id: 'kertas',
    name: 'Gumpalan Kertas',
    reaction: 'TUK! Kertas Nyasar! 🗞️',
    bgClass: 'bg-amber-100 hover:bg-amber-200',
  },
  {
    id: 'kacang',
    name: 'Kacang Kulit',
    reaction: 'KLIK! Lempar Kacang! 🥜',
    bgClass: 'bg-lime-100 hover:bg-lime-200',
  },
];

export const PropCartoonIcon: React.FC<{
  prop: ThrowablePropType;
  className?: string;
}> = ({ prop, className = 'w-7 h-7' }) => {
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

  if (prop === 'bantal') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <path
          d="M14 14 Q32 19 50 14 Q47 32 50 50 Q32 45 14 50 Q17 32 14 14 Z"
          fill="#FB7185"
          stroke="#2B2118"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M21 22 Q32 25 43 22 Q41 32 43 42 Q32 39 21 42 Q23 32 21 22 Z"
          fill="#FDA4AF"
          opacity="0.65"
        />
        <circle cx="32" cy="32" r="4" fill="#FDE047" stroke="#2B2118" strokeWidth="2.5" />
      </svg>
    );
  }

  if (prop === 'kertas') {
    return (
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <polygon
          points="20,13 35,9 49,17 55,31 48,47 35,54 19,50 10,36 13,22"
          fill="#F8FAFC"
          stroke="#2B2118"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M20 22 L31 28 L25 39 M34 18 L43 29 L36 42 M18 35 L29 33"
          fill="none"
          stroke="#94A3B8"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  // Kacang Kulit
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <g transform="rotate(-30 32 32)">
        <path
          d="M21 18 C21 8, 43 8, 43 18 C43 25, 38 28, 38 32 C38 36, 44 39, 44 47 C44 57, 20 57, 20 47 C20 39, 26 36, 26 32 C26 28, 21 25, 21 18 Z"
          fill="#EAB308"
          stroke="#2B2118"
          strokeWidth="3"
        />
        <path
          d="M27 17 C27 25, 29 40, 27 48 M35 16 C35 25, 36 40, 35 48"
          fill="none"
          stroke="#A16207"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M23 23 L41 23 M23 43 L41 43"
          fill="none"
          stroke="#A16207"
          strokeWidth="1.8"
          strokeLinecap="round"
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
                animation: 'prop-arc-flight 560ms cubic-bezier(0.22, 1, 0.36, 1) forwards',
              } as React.CSSProperties
            }
          >
            <div className="w-12 h-12 sm:w-14 sm:h-14 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center sticker-outline-lg">
              <PropCartoonIcon prop={item.prop} className="w-full h-full" />
            </div>
          </div>
        );
      })}
    </div>
  );
};
