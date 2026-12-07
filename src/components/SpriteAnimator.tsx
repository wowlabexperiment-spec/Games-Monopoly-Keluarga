import React, { useEffect, useState } from 'react';
import {
  getCachedTransparentSprite,
  removeWhiteBackground,
} from '../utils/chromaKey';

interface SpriteAnimatorProps {
  src: string;
  alt: string;
  aspectRatio?: string;
  animate?: boolean;
  animationType?: 'walk' | 'trap';
  sticker?: 'none' | 'sm' | 'lg';
  className?: string;
  fallbackLabel?: string;
}

export const SpriteAnimator: React.FC<SpriteAnimatorProps> = ({
  src,
  alt,
  aspectRatio = '1 / 1',
  animate = false,
  animationType = 'walk',
  sticker = 'none',
  className = '',
  fallbackLabel,
}) => {
  const [failed, setFailed] = useState(false);
  const [processedSrc, setProcessedSrc] = useState<string>(
    () => getCachedTransparentSprite(src) || src
  );

  useEffect(() => {
    let active = true;
    setFailed(false);
    const cached = getCachedTransparentSprite(src);
    if (cached) {
      setProcessedSrc(cached);
      return;
    }
    setProcessedSrc(src);
    removeWhiteBackground(src).then((dataUrl) => {
      if (active) {
        setProcessedSrc(dataUrl);
      }
    });
    return () => {
      active = false;
    };
  }, [src]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-amber-100 text-amber-900 font-bold text-xs rounded-full border border-amber-400 ${className}`}
        style={{ aspectRatio }}
        aria-label={alt}
      >
        {(fallbackLabel || alt).slice(0, 2).toUpperCase()}
      </div>
    );
  }

  const stickerClass =
    sticker === 'lg'
      ? 'sticker-outline-lg'
      : sticker === 'sm'
      ? 'sticker-outline'
      : '';

  return (
    <div
      className={`relative overflow-hidden select-none ${stickerClass} ${className}`}
      style={{ aspectRatio }}
    >
      <img
        src={processedSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setFailed(true)}
        className={`block h-full max-w-none ${
          animate
            ? animationType === 'trap'
              ? 'animate-sprite-trap'
              : 'animate-sprite-walk'
            : ''
        }`}
        style={{
          width: '400%',
        }}
      />
    </div>
  );
};
