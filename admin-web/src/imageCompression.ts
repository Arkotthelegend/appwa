const maxRawBytes = 10 * 1024 * 1024;
const maxDimension = 1280;
const targetBytes = 350 * 1024;
const allowedTypes = new Set(['image/png', 'image/jpeg', 'image/webp']);

export type CompressedPosterResult = {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
};

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, mimeType, quality));
}

async function decodeImage(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { source: bitmap, width: bitmap.width, height: bitmap.height, cleanup: () => bitmap.close() };
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Could not decode image'));
      element.src = url;
    });
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, cleanup: () => URL.revokeObjectURL(url) };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

export async function compressPosterFile(file: File): Promise<CompressedPosterResult> {
  if (!allowedTypes.has(file.type)) {
    throw new Error('Choose a PNG, JPEG, or WebP image.');
  }
  if (file.size === 0 || file.size > maxRawBytes) {
    throw new Error('Choose an image under 10 MB.');
  }

  const decoded = await decodeImage(file);
  try {
    const scale = Math.min(1, maxDimension / Math.max(decoded.width, decoded.height));
    const width = Math.max(1, Math.round(decoded.width * scale));
    const height = Math.max(1, Math.round(decoded.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Image compression is unavailable in this browser.');
    }
    context.drawImage(decoded.source, 0, 0, width, height);

    const qualities = [0.82, 0.72, 0.62, 0.52];
    let blob: Blob | null = null;
    let outMime = 'image/webp';
    for (const quality of qualities) {
      const candidate = await canvasToBlob(canvas, 'image/webp', quality);
      if (candidate && candidate.type === 'image/webp') {
        blob = candidate;
        outMime = 'image/webp';
        if (candidate.size <= targetBytes) break;
      } else {
        const fallback = await canvasToBlob(canvas, 'image/jpeg', quality);
        if (fallback) {
          blob = fallback;
          outMime = 'image/jpeg';
          if (fallback.size <= targetBytes) break;
        }
      }
    }

    if (!blob || blob.size === 0) {
      throw new Error('Could not compress the selected image.');
    }
    const ext = outMime === 'image/webp' ? 'webp' : 'jpg';
    const compressedFile = new File([blob], `poster.${ext}`, { type: outMime });
    return {
      file: compressedFile,
      originalBytes: file.size,
      compressedBytes: compressedFile.size,
      width,
      height,
    };
  } finally {
    decoded.cleanup();
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
