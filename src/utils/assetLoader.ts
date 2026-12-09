import { ALL_PRELOAD_IMAGES } from '../data/gameData';

// Memory cache mapping original GitHub asset URL -> pre-decoded / Paper-Cut-Out Blob URL
const resolvedUrlMap = new Map<string, string>();
const inFlightMap = new Map<string, Promise<string>>();

export function getResolvedAssetUrl(originalUrl: string): string {
  return resolvedUrlMap.get(originalUrl) || originalUrl;
}

function loadHtmlImage(src: string, crossOrigin = true): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) {
      img.crossOrigin = 'anonymous';
    }
    img.referrerPolicy = 'no-referrer';
    img.onload = async () => {
      try {
        if (typeof img.decode === 'function') {
          await img.decode();
        }
      } catch {
        // decode() can reject on certain browsers even when onload succeeded; safe to continue
      }
      resolve(img);
    };
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

async function fetchImageAsBlobUrl(url: string): Promise<string> {
  const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);
  try {
    await loadHtmlImage(blobUrl, false);
  } catch {
    // Even if decode fails, keep the blob URL as it's already in memory
  }
  return blobUrl;
}

function canvasToBlobUrl(canvas: HTMLCanvasElement): Promise<string> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(URL.createObjectURL(blob));
        } else {
          resolve(canvas.toDataURL('image/png'));
        }
      },
      'image/png'
    );
  });
}

/**
 * Crops ONLY Frame 1 (leftmost 25% of a 4-frame horizontal sprite sheet),
 * strips the outer white background via border flood-fill,
 * bakes a crisp physical Paper Cut-Out thick white outline onto an offscreen canvas,
 * and stores the resulting static image as a lightweight Blob URL.
 */
async function buildPaperCutoutFromSpriteSheet(url: string): Promise<string> {
  let tempBlobUrl: string | null = null;
  try {
    let img: HTMLImageElement;
    try {
      const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      tempBlobUrl = URL.createObjectURL(blob);
      img = await loadHtmlImage(tempBlobUrl, false);
    } catch {
      img = await loadHtmlImage(url, true);
    }

    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    if (!naturalW || !naturalH) return url;

    // 1. Extract ONLY Frame 1 (leftmost 25% of 4-frame sheet)
    const srcFrameW = Math.max(1, Math.floor(naturalW / 4));
    const srcFrameH = naturalH;

    // Scale down oversized 4K frames to <= 320px for blazing fast mobile rendering & tiny RAM
    const maxDim = 320;
    const scale = Math.min(1, maxDim / Math.max(srcFrameW, srcFrameH));
    const frameW = Math.max(2, Math.round(srcFrameW * scale));
    const frameH = Math.max(2, Math.round(srcFrameH * scale));

    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = frameW;
    cropCanvas.height = frameH;
    const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true });
    if (!cropCtx) return url;

    cropCtx.drawImage(img, 0, 0, srcFrameW, srcFrameH, 0, 0, frameW, frameH);

    // 2. Flood-fill strip outer white pixels while preserving interior whites (eyes/clothes)
    const imageData = cropCtx.getImageData(0, 0, frameW, frameH);
    const data = imageData.data;
    const total = frameW * frameH;

    const isOuterWhite = (idx: number): boolean => {
      const p = idx * 4;
      return data[p] > 234 && data[p + 1] > 234 && data[p + 2] > 234;
    };

    const visited = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const enqueue = (idx: number) => {
      if (visited[idx] || !isOuterWhite(idx)) return;
      visited[idx] = 1;
      queue[tail++] = idx;
    };

    for (let x = 0; x < frameW; x++) {
      enqueue(x);
      enqueue((frameH - 1) * frameW + x);
    }
    for (let y = 0; y < frameH; y++) {
      const row = y * frameW;
      enqueue(row);
      enqueue(row + frameW - 1);
    }

    while (head < tail) {
      const idx = queue[head++];
      data[idx * 4 + 3] = 0;
      const x = idx % frameW;
      const y = (idx - x) / frameW;
      if (x > 0) enqueue(idx - 1);
      if (x < frameW - 1) enqueue(idx + 1);
      if (y > 0) enqueue(idx - frameW);
      if (y < frameH - 1) enqueue(idx + frameW);
    }

    // Soften anti-aliased light fringe adjacent to cleared background
    for (let y = 1; y < frameH - 1; y++) {
      for (let x = 1; x < frameW - 1; x++) {
        const idx = y * frameW + x;
        if (visited[idx]) continue;
        const p = idx * 4;
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        if (r > 205 && g > 205 && b > 205 && maxC - minC < 24) {
          if (
            visited[idx - 1] ||
            visited[idx + 1] ||
            visited[idx - frameW] ||
            visited[idx + frameW]
          ) {
            const luma = (r + g + b) / 3;
            data[p + 3] = luma > 228 ? 0 : Math.round(((235 - luma) / 30) * 180);
          }
        }
      }
    }

    cropCtx.putImageData(imageData, 0, 0);

    // Tightly find non-transparent bounding box so the paper cut-out fills UI slots nicely
    let minX = frameW;
    let minY = frameH;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < frameH; y++) {
      for (let x = 0; x < frameW; x++) {
        if (data[(y * frameW + x) * 4 + 3] > 16) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX <= minX || maxY <= minY) {
      minX = 0;
      minY = 0;
      maxX = frameW - 1;
      maxY = frameH - 1;
    }

    const trimW = maxX - minX + 1;
    const trimH = maxY - minY + 1;

    // 3. Bake thick white Paper Cut-Out border directly into static PNG (zero runtime GPU filter cost!)
    const borderPx = Math.max(5, Math.round(Math.max(trimW, trimH) * 0.048));
    const finalW = trimW + borderPx * 2;
    const finalH = trimH + borderPx * 2;

    // Create solid pure-white silhouette of the trimmed frame
    const silhouetteCanvas = document.createElement('canvas');
    silhouetteCanvas.width = trimW;
    silhouetteCanvas.height = trimH;
    const silCtx = silhouetteCanvas.getContext('2d');
    if (!silCtx) return await canvasToBlobUrl(cropCanvas);

    silCtx.drawImage(cropCanvas, minX, minY, trimW, trimH, 0, 0, trimW, trimH);
    silCtx.globalCompositeOperation = 'source-in';
    silCtx.fillStyle = '#FFFFFF';
    silCtx.fillRect(0, 0, trimW, trimH);

    // Stamp white silhouette in a clean radial ring to form a smooth paper-cut border
    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = finalW;
    finalCanvas.height = finalH;
    const finalCtx = finalCanvas.getContext('2d');
    if (!finalCtx) return await canvasToBlobUrl(cropCanvas);

    const outerSteps = 16;
    for (let i = 0; i < outerSteps; i++) {
      const angle = (i / outerSteps) * Math.PI * 2;
      const ox = Math.cos(angle) * borderPx;
      const oy = Math.sin(angle) * borderPx;
      finalCtx.drawImage(silhouetteCanvas, borderPx + ox, borderPx + oy);
    }
    const innerSteps = 8;
    const innerRadius = borderPx * 0.52;
    for (let i = 0; i < innerSteps; i++) {
      const angle = (i / innerSteps) * Math.PI * 2;
      const ox = Math.cos(angle) * innerRadius;
      const oy = Math.sin(angle) * innerRadius;
      finalCtx.drawImage(silhouetteCanvas, borderPx + ox, borderPx + oy);
    }

    // Draw crisp foreground sprite centered over the white paper cut-out backing
    finalCtx.drawImage(
      cropCanvas,
      minX,
      minY,
      trimW,
      trimH,
      borderPx,
      borderPx,
      trimW,
      trimH
    );

    return await canvasToBlobUrl(finalCanvas);
  } catch {
    return url;
  } finally {
    if (tempBlobUrl) {
      URL.revokeObjectURL(tempBlobUrl);
    }
  }
}

async function preloadSingleAsset(item: {
  url: string;
  label: string;
  isSpriteSheet: boolean;
}): Promise<string> {
  const cached = resolvedUrlMap.get(item.url);
  if (cached) return cached;

  const existing = inFlightMap.get(item.url);
  if (existing) return existing;

  const task = (async () => {
    try {
      if (item.isSpriteSheet) {
        const cutoutUrl = await buildPaperCutoutFromSpriteSheet(item.url);
        resolvedUrlMap.set(item.url, cutoutUrl);
        return cutoutUrl;
      }
      try {
        const blobUrl = await fetchImageAsBlobUrl(item.url);
        resolvedUrlMap.set(item.url, blobUrl);
        return blobUrl;
      } catch {
        await loadHtmlImage(item.url, false).catch(() => undefined);
        resolvedUrlMap.set(item.url, item.url);
        return item.url;
      }
    } catch {
      resolvedUrlMap.set(item.url, item.url);
      return item.url;
    }
  })();

  inFlightMap.set(item.url, task);
  return task;
}

export interface PreloadProgress {
  loaded: number;
  total: number;
  percent: number;
  currentLabel: string;
}

export async function preloadAllGameAssets(
  onProgress?: (progress: PreloadProgress) => void
): Promise<void> {
  const total = ALL_PRELOAD_IMAGES.length;
  let loaded = 0;

  onProgress?.({
    loaded: 0,
    total,
    percent: 0,
    currentLabel: ALL_PRELOAD_IMAGES[0]?.label || 'Memuat aset...',
  });

  await Promise.all(
    ALL_PRELOAD_IMAGES.map(async (item) => {
      await preloadSingleAsset(item);
      loaded += 1;
      onProgress?.({
        loaded,
        total,
        percent: Math.round((loaded / total) * 100),
        currentLabel: item.label,
      });
    })
  );
}
