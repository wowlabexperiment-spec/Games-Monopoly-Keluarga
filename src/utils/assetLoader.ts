import { ALL_PRELOAD_IMAGES, ASSETS } from '../data/gameData';

// Memory cache mapping original GitHub asset URL -> pre-decoded / Paper-Cut-Out Blob URL
const resolvedUrlMap = new Map<string, string>();
const inFlightMap = new Map<string, Promise<string>>();

const CHARACTER_URLS = new Set<string>(Object.values(ASSETS.CHARACTERS));
const UNIFORM_CHAR_CANVAS_SIZE = 280;
const UNIFORM_CHAR_BORDER_PX = 13;

interface ExtractedSpriteFrame {
  url: string;
  cropCanvas: HTMLCanvasElement;
  minX: number;
  minY: number;
  trimW: number;
  trimH: number;
}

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
 * Extracts ONLY Frame 1 (leftmost 25% of a 4-frame horizontal sprite sheet),
 * strips the outer white background via border flood-fill,
 * and auto-trims transparent padding around the silhouette.
 */
async function extractTrimmedSpriteFrame(
  url: string
): Promise<ExtractedSpriteFrame | null> {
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
    if (!naturalW || !naturalH) return null;

    // 1. Extract ONLY Frame 1 (leftmost 25% of 4-frame sheet)
    const srcFrameW = Math.max(1, Math.floor(naturalW / 4));
    const srcFrameH = naturalH;

    // Scale down oversized frames to <= 320px for blazing fast mobile rendering & tiny RAM
    const maxDim = 320;
    const scale = Math.min(1, maxDim / Math.max(srcFrameW, srcFrameH));
    const frameW = Math.max(2, Math.round(srcFrameW * scale));
    const frameH = Math.max(2, Math.round(srcFrameH * scale));

    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = frameW;
    cropCanvas.height = frameH;
    const cropCtx = cropCanvas.getContext('2d', { willReadFrequently: true });
    if (!cropCtx) return null;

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

    // 3. Auto-trim transparent padding tightly around the character/item silhouette
    let minX = frameW;
    let minY = frameH;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < frameH; y++) {
      for (let x = 0; x < frameW; x++) {
        if (data[(y * frameW + x) * 4 + 3] > 42) {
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

    return {
      url,
      cropCanvas,
      minX,
      minY,
      trimW: maxX - minX + 1,
      trimH: maxY - minY + 1,
    };
  } catch {
    return null;
  } finally {
    if (tempBlobUrl) {
      URL.revokeObjectURL(tempBlobUrl);
    }
  }
}

function stampWhiteBorderAndForeground(
  finalCtx: CanvasRenderingContext2D,
  cropCanvas: HTMLCanvasElement,
  minX: number,
  minY: number,
  trimW: number,
  trimH: number,
  destX: number,
  destY: number,
  destW: number,
  destH: number,
  borderPx: number
): boolean {
  const scaledSprite = document.createElement('canvas');
  scaledSprite.width = destW;
  scaledSprite.height = destH;
  const spriteCtx = scaledSprite.getContext('2d');
  if (!spriteCtx) return false;

  spriteCtx.imageSmoothingEnabled = true;
  spriteCtx.imageSmoothingQuality = 'high';
  spriteCtx.drawImage(cropCanvas, minX, minY, trimW, trimH, 0, 0, destW, destH);

  // Create solid pure-white silhouette of the scaled sprite
  const silhouetteCanvas = document.createElement('canvas');
  silhouetteCanvas.width = destW;
  silhouetteCanvas.height = destH;
  const silCtx = silhouetteCanvas.getContext('2d');
  if (!silCtx) return false;

  silCtx.drawImage(scaledSprite, 0, 0);
  silCtx.globalCompositeOperation = 'source-in';
  silCtx.fillStyle = '#FFFFFF';
  silCtx.fillRect(0, 0, destW, destH);

  const outerSteps = 16;
  for (let i = 0; i < outerSteps; i++) {
    const angle = (i / outerSteps) * Math.PI * 2;
    const ox = Math.cos(angle) * borderPx;
    const oy = Math.sin(angle) * borderPx;
    finalCtx.drawImage(silhouetteCanvas, destX + ox, destY + oy);
  }
  const innerSteps = 8;
  const innerRadius = borderPx * 0.52;
  for (let i = 0; i < innerSteps; i++) {
    const angle = (i / innerSteps) * Math.PI * 2;
    const ox = Math.cos(angle) * innerRadius;
    const oy = Math.sin(angle) * innerRadius;
    finalCtx.drawImage(silhouetteCanvas, destX + ox, destY + oy);
  }

  finalCtx.imageSmoothingEnabled = true;
  finalCtx.imageSmoothingQuality = 'high';
  finalCtx.drawImage(scaledSprite, destX, destY);
  return true;
}

/**
 * Tight-fit Paper Cut-Out for standalone non-character items (traps).
 */
async function bakeTightPaperCutout(frame: ExtractedSpriteFrame): Promise<string> {
  const { cropCanvas, minX, minY, trimW, trimH, url } = frame;
  const borderPx = Math.max(5, Math.round(Math.max(trimW, trimH) * 0.048));
  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = trimW + borderPx * 2;
  finalCanvas.height = trimH + borderPx * 2;
  const finalCtx = finalCanvas.getContext('2d');
  if (!finalCtx) return url;

  const ok = stampWhiteBorderAndForeground(
    finalCtx,
    cropCanvas,
    minX,
    minY,
    trimW,
    trimH,
    borderPx,
    borderPx,
    trimW,
    trimH,
    borderPx
  );
  return ok ? await canvasToBlobUrl(finalCanvas) : url;
}

/**
 * Uniform-scale Paper Cut-Out for all 4 family characters:
 * Uses Ibu's standard upright height inside a fixed square canvas (280x280)
 * so Bapak, Ibu, Kakak, and Adek have identical visual height & bottom baseline.
 */
async function bakeUniformCharacterCutout(
  frame: ExtractedSpriteFrame,
  standardTargetHeight: number
): Promise<string> {
  const { cropCanvas, minX, minY, trimW, trimH, url } = frame;
  const canvasSize = UNIFORM_CHAR_CANVAS_SIZE;
  const borderPx = UNIFORM_CHAR_BORDER_PX;
  const innerMaxW = canvasSize - borderPx * 2;

  const aspect = trimW / Math.max(1, trimH);
  const drawH = standardTargetHeight;
  const rawDrawW = Math.max(1, Math.round(drawH * aspect));
  const drawW = Math.min(innerMaxW, rawDrawW);

  const destX = Math.round((canvasSize - drawW) / 2);
  const destY = canvasSize - borderPx - drawH;

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = canvasSize;
  finalCanvas.height = canvasSize;
  const finalCtx = finalCanvas.getContext('2d');
  if (!finalCtx) return url;

  const ok = stampWhiteBorderAndForeground(
    finalCtx,
    cropCanvas,
    minX,
    minY,
    trimW,
    trimH,
    destX,
    destY,
    drawW,
    drawH,
    borderPx
  );
  return ok ? await canvasToBlobUrl(finalCanvas) : url;
}

async function buildPaperCutoutFromSpriteSheet(url: string): Promise<string> {
  const extracted = await extractTrimmedSpriteFrame(url);
  if (!extracted) return url;
  if (CHARACTER_URLS.has(url)) {
    const innerBox = UNIFORM_CHAR_CANVAS_SIZE - UNIFORM_CHAR_BORDER_PX * 2;
    const aspect = extracted.trimW / Math.max(1, extracted.trimH);
    const fitH = aspect > 1 ? Math.floor(innerBox / aspect) : innerBox;
    return bakeUniformCharacterCutout(extracted, fitH);
  }
  return bakeTightPaperCutout(extracted);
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

  const charItems = ALL_PRELOAD_IMAGES.filter((item) =>
    CHARACTER_URLS.has(item.url)
  );
  const nonCharItems = ALL_PRELOAD_IMAGES.filter(
    (item) => !CHARACTER_URLS.has(item.url)
  );

  // Process all 4 characters together so Bapak, Kakak, and Adek match Ibu's scale identically
  const characterBatchPromise = (async () => {
    const extractedList = await Promise.all(
      charItems.map(async (item) => {
        const extracted = await extractTrimmedSpriteFrame(item.url);
        loaded += 1;
        onProgress?.({
          loaded: Math.min(loaded, total - 1),
          total,
          percent: Math.min(96, Math.round((loaded / total) * 100)),
          currentLabel: item.label,
        });
        return { item, extracted };
      })
    );

    const innerBox = UNIFORM_CHAR_CANVAS_SIZE - UNIFORM_CHAR_BORDER_PX * 2;
    const validFrames = extractedList
      .map((entry) => entry.extracted)
      .filter((f): f is ExtractedSpriteFrame => f !== null);

    // Ibu's upright scale is the baseline; cap only if any silhouette exceeds square width
    const ibuFrame = validFrames.find((f) => f.url === ASSETS.CHARACTERS.ibu);
    const ibuAspect = ibuFrame
      ? ibuFrame.trimW / Math.max(1, ibuFrame.trimH)
      : 1;
    const maxCharAspect = validFrames.reduce(
      (maxA, f) => Math.max(maxA, f.trimW / Math.max(1, f.trimH)),
      Math.max(1, ibuAspect)
    );
    const standardTargetHeight = Math.floor(innerBox / Math.max(1, maxCharAspect));

    await Promise.all(
      extractedList.map(async ({ item, extracted }) => {
        const finalUrl = extracted
          ? await bakeUniformCharacterCutout(extracted, standardTargetHeight)
          : item.url;
        resolvedUrlMap.set(item.url, finalUrl);
      })
    );
  })();

  const nonCharPromises = nonCharItems.map(async (item) => {
    await preloadSingleAsset(item);
    loaded += 1;
    onProgress?.({
      loaded: Math.min(loaded, total - 1),
      total,
      percent: Math.min(96, Math.round((loaded / total) * 100)),
      currentLabel: item.label,
    });
  });

  await Promise.all([characterBatchPromise, ...nonCharPromises]);

  onProgress?.({
    loaded: total,
    total,
    percent: 100,
    currentLabel: 'Semua aset siap dimainkan!',
  });
}
