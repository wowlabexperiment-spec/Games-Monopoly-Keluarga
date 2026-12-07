// Offscreen Canvas Chroma-Key utility to strip outer white backgrounds cleanly
// while preserving solid interior white details (like shirts and eyes) inside dark outlines.

const processedCache = new Map<string, Promise<string>>();
const resolvedMap = new Map<string, string>();

export function getCachedTransparentSprite(imageUrl: string): string | null {
  return resolvedMap.get(imageUrl) ?? null;
}

export function removeWhiteBackground(imageUrl: string): Promise<string> {
  const existing = processedCache.get(imageUrl);
  if (existing) return existing;

  const task = new Promise<string>((resolve) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      resolve(imageUrl);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';

    img.onload = () => {
      try {
        // Scale down oversized 4K sheets to <= 1600px wide (exact multiple of 4 frames)
        // for ultra-fast pixel flood-fill while keeping crisp retina clarity.
        const maxWidth = 1600;
        let targetW = img.naturalWidth || img.width;
        let targetH = img.naturalHeight || img.height;

        if (targetW > maxWidth) {
          const scale = maxWidth / targetW;
          targetW = Math.max(4, Math.round((targetW * scale) / 4) * 4);
          targetH = Math.max(1, Math.round(targetH * scale));
        } else {
          targetW = Math.max(4, Math.floor(targetW / 4) * 4);
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(imageUrl);
          return;
        }

        ctx.drawImage(img, 0, 0, targetW, targetH);
        const imageData = ctx.getImageData(0, 0, targetW, targetH);
        const data = imageData.data;
        const total = targetW * targetH;

        const isOuterWhite = (idx: number): boolean => {
          const p = idx * 4;
          const r = data[p];
          const g = data[p + 1];
          const b = data[p + 2];
          return r > 235 && g > 235 && b > 235;
        };

        // Flood-fill from outer borders & frame dividers so we stop at black ink outlines
        // and never punch holes in white clothes/eyes inside the character!
        const visited = new Uint8Array(total);
        const queue = new Int32Array(total);
        let head = 0;
        let tail = 0;

        const enqueue = (idx: number) => {
          if (visited[idx]) return;
          if (!isOuterWhite(idx)) return;
          visited[idx] = 1;
          queue[tail++] = idx;
        };

        // Top & bottom edges
        for (let x = 0; x < targetW; x++) {
          enqueue(x);
          enqueue((targetH - 1) * targetW + x);
        }
        // Left & right edges + vertical frame seams (between the 4 frames)
        const seamCols = [
          0,
          Math.floor(targetW / 4),
          Math.floor(targetW / 2),
          Math.floor((targetW * 3) / 4),
          targetW - 1,
        ];
        for (let y = 0; y < targetH; y++) {
          const rowStart = y * targetW;
          for (const col of seamCols) {
            enqueue(rowStart + col);
          }
        }

        while (head < tail) {
          const idx = queue[head++];
          const p = idx * 4;
          data[p + 3] = 0;

          const x = idx % targetW;
          const y = (idx - x) / targetW;

          if (x > 0) enqueue(idx - 1);
          if (x < targetW - 1) enqueue(idx + 1);
          if (y > 0) enqueue(idx - targetW);
          if (y < targetH - 1) enqueue(idx + targetW);
        }

        // Soft anti-alias fringe cleanup on pixels touching cleared transparent pixels
        for (let y = 1; y < targetH - 1; y++) {
          for (let x = 1; x < targetW - 1; x++) {
            const idx = y * targetW + x;
            if (visited[idx]) continue;
            const p = idx * 4;
            const r = data[p];
            const g = data[p + 1];
            const b = data[p + 2];
            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);

            // Only soften neutral light fringe adjacent to already-cleared background
            if (r > 205 && g > 205 && b > 205 && maxC - minC < 24) {
              const hasTransparentNeighbor =
                visited[idx - 1] ||
                visited[idx + 1] ||
                visited[idx - targetW] ||
                visited[idx + targetW];
              if (hasTransparentNeighbor) {
                const luma = (r + g + b) / 3;
                data[p + 3] = luma > 228 ? 0 : Math.round(((235 - luma) / 30) * 180);
              }
            }
          }
        }

        ctx.putImageData(imageData, 0, 0);
        const resultUrl = canvas.toDataURL('image/png');
        resolvedMap.set(imageUrl, resultUrl);
        resolve(resultUrl);
      } catch {
        resolve(imageUrl);
      }
    };

    img.onerror = () => {
      resolve(imageUrl);
    };

    img.src = imageUrl;
  });

  processedCache.set(imageUrl, task);
  return task;
}

export function preloadTransparentSprites(urls: string[]): void {
  urls.forEach((url) => {
    void removeWhiteBackground(url);
  });
}
