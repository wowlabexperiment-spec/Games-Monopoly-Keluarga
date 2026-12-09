import React, { useState } from 'react';
import { getResolvedAssetUrl } from '../utils/assetLoader';

interface PaperCutoutProps {
  src: string;
  alt: string;
  className?: string;
  withShadow?: boolean;
  fallbackLabel?: string;
}

/**
 * Lightweight static Paper Cut-Out renderer.
 * Displays the pre-cropped, background-stripped, white-bordered static Blob URL
 * generated once during the Preloader phase (zero sprite-sheet animation overhead).
 */
export const PaperCutout: React.FC<PaperCutoutProps> = ({
  src,
  alt,
  className = '',
  withShadow = true,
  fallbackLabel,
}) => {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = getResolvedAssetUrl(src);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center bg-amber-100 text-amber-900 font-bold text-[1.1cqw] rounded-full border border-amber-400 aspect-square ${className}`}
        aria-label={alt}
      >
        {(fallbackLabel || alt).slice(0, 2).toUpperCase()}
      </div>
    );
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => setFailed(true)}
      className={`block aspect-square object-contain select-none pointer-events-none ${
        withShadow ? 'paper-cutout-shadow' : ''
      } ${className}`}
    />
  );
};
