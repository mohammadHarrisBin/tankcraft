/* ------------------------------------------------------------------ */
/* Photo asset import: validation, background flood fill and crop      */
/* ------------------------------------------------------------------ */

export const PHOTO_ACCEPT = 'image/jpeg,image/png,image/webp';
export const PHOTO_FILE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const PHOTO_MAX_FILE_BYTES = 15 * 1024 * 1024;
export const PHOTO_MAX_SOURCE_PIXELS = 80_000_000;
export const PHOTO_MAX_STORED_DIM = 1024;
export const PHOTO_EDIT_MAX_DIM = 1200;
export const PHOTO_PREVIEW_MAX_DIM = 420;
export const PHOTO_OUTPUT_QUALITY = 0.82;
export const DEFAULT_PHOTO_TOLERANCE = 26;

export type PhotoImportErrorCode = 'type' | 'size' | 'decode' | 'invalid' | 'storage';

export class PhotoImportError extends Error {
  code: PhotoImportErrorCode;

  constructor(code: PhotoImportErrorCode, message: string) {
    super(message);
    this.name = 'PhotoImportError';
    this.code = code;
  }
}

export interface PhotoCrop {
  /** All values are fractions from 0 to 1 of the full working image. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export const FULL_CROP: PhotoCrop = { x: 0, y: 0, w: 1, h: 1 };

export type CropCorner = 'nw' | 'ne' | 'sw' | 'se';

export interface PhotoSource {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
  fileName: string;
}

export interface BackgroundMask {
  /** 1 means the pixel belongs to the removed background. */
  mask: Uint8Array;
  crop: PhotoCrop;
  removedFraction: number;
  subjectFound: boolean;
}

export interface ProcessedPhoto {
  canvas: HTMLCanvasElement;
  crop: PhotoCrop;
  removedFraction: number;
  subjectFound: boolean;
}

export interface PhotoResult {
  dataUrl: string;
  width: number;
  height: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundCrop(crop: PhotoCrop): PhotoCrop {
  const x = Math.round(clamp(crop.x, 0, 1) * 10000) / 10000;
  const y = Math.round(clamp(crop.y, 0, 1) * 10000) / 10000;
  const w = Math.round(clamp(crop.w, 0.01, 1 - x) * 10000) / 10000;
  const h = Math.round(clamp(crop.h, 0.01, 1 - y) * 10000) / 10000;
  return { x, y, w, h };
}

/* ------------------------------------------------------------------ */
/* File checks                                                         */
/* ------------------------------------------------------------------ */

/** Returns a plain message when the file cannot be used, or null when it can. */
export function validatePhotoFile(file: { name?: string; type?: string; size?: number }): string | null {
  const name = file.name ?? '';
  const type = (file.type ?? '').toLowerCase();
  const extensionOk = /\.(?:jpe?g|png|webp)$/i.test(name);
  if (!PHOTO_FILE_TYPES.includes(type) && !(type === '' && extensionOk)) {
    return 'That file is not a JPG, PNG or WebP image. Choose a JPG, PNG or WebP photo.';
  }
  const size = Number(file.size ?? 0);
  if (size <= 0) return 'That file is empty. Choose another photo.';
  if (size > PHOTO_MAX_FILE_BYTES) {
    return 'That photo is larger than 15 MB. Choose a smaller photo.';
  }
  return null;
}

/** A friendly asset name from the file name, for example "driftwood-photo.jpg" → "Driftwood Photo". */
export function assetNameFromFile(fileName: string): string {
  const base = fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[_\s-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .slice(0, 60);
  return base || 'Photo asset';
}

/** Default cutout size in cm from the cropped image proportions: [width, height, depth]. */
export function photoCutoutSizeCm(width: number, height: number): [number, number, number] {
  const aspect = width > 0 && height > 0 ? width / height : 1;
  if (aspect >= 1) {
    return [24, Math.round(clamp(24 / aspect, 6, 40) * 10) / 10, 2.4];
  }
  return [Math.round(clamp(28 * aspect, 6, 40) * 10) / 10, 28, 2.4];
}

export function formatPhotoBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Compressed size estimate from a data URL. */
export function dataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return 0;
  return Math.round(((dataUrl.length - comma - 1) * 3) / 4);
}

/* ------------------------------------------------------------------ */
/* Crop helpers                                                        */
/* ------------------------------------------------------------------ */

/**
 * Keep the original photo aspect ratio. Normalized crop coordinates are square
 * when the crop has the same proportions as the whole image.
 */
export function fitCropToAspect(crop: PhotoCrop): PhotoCrop {
  const side = clamp(Math.max(crop.w, crop.h), 0.05, 1);
  const cx = crop.x + crop.w / 2;
  const cy = crop.y + crop.h / 2;
  const x = clamp(cx - side / 2, 0, 1 - side);
  const y = clamp(cy - side / 2, 0, 1 - side);
  return roundCrop({ x, y, w: side, h: side });
}

/** Move one crop corner by a normalized pointer delta. */
export function resizeCrop(
  start: PhotoCrop,
  corner: CropCorner,
  dx: number,
  dy: number,
  keepShape: boolean,
  minSize = 0.06,
): PhotoCrop {
  const left = start.x;
  const top = start.y;
  const right = start.x + start.w;
  const bottom = start.y + start.h;
  const movingLeft = corner === 'nw' || corner === 'sw';
  const movingTop = corner === 'nw' || corner === 'ne';
  const anchorX = movingLeft ? right : left;
  const anchorY = movingTop ? bottom : top;
  const signX = movingLeft ? -1 : 1;
  const signY = movingTop ? -1 : 1;
  const pointerX = (movingLeft ? left : right) + dx;
  const pointerY = (movingTop ? top : bottom) + dy;

  if (keepShape) {
    const maxSideX = movingLeft ? anchorX : 1 - anchorX;
    const maxSideY = movingTop ? anchorY : 1 - anchorY;
    const maxSide = Math.min(maxSideX, maxSideY);
    const rawSide = Math.max(signX * (pointerX - anchorX), signY * (pointerY - anchorY));
    const side = Math.min(maxSide, Math.max(minSize, rawSide));
    const x0 = movingLeft ? anchorX - side : anchorX;
    const y0 = movingTop ? anchorY - side : anchorY;
    return roundCrop({ x: x0, y: y0, w: side, h: side });
  }

  let x0: number;
  let x1: number;
  let y0: number;
  let y1: number;
  if (movingLeft) {
    x1 = anchorX;
    x0 = clamp(pointerX, 0, anchorX - minSize);
  } else {
    x0 = anchorX;
    x1 = clamp(pointerX, anchorX + minSize, 1);
  }
  if (movingTop) {
    y1 = anchorY;
    y0 = clamp(pointerY, 0, anchorY - minSize);
  } else {
    y0 = anchorY;
    y1 = clamp(pointerY, anchorY + minSize, 1);
  }
  return roundCrop({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
}

/** Pixel size of the crop, capped at maxDim on the long side. */
export function cropPixelSize(
  sourceWidth: number,
  sourceHeight: number,
  crop: PhotoCrop,
  maxDim: number,
): { width: number; height: number; cropWidth: number; cropHeight: number } {
  const cropWidth = Math.max(1, Math.round(crop.w * sourceWidth));
  const cropHeight = Math.max(1, Math.round(crop.h * sourceHeight));
  const scale = Math.min(1, maxDim / Math.max(cropWidth, cropHeight));
  return {
    cropWidth,
    cropHeight,
    width: Math.max(1, Math.round(cropWidth * scale)),
    height: Math.max(1, Math.round(cropHeight * scale)),
  };
}

/* ------------------------------------------------------------------ */
/* Background removal                                                  */
/* ------------------------------------------------------------------ */

/**
 * Flood fill from the image edges. Pixels that connect to the border and sit
 * within the tolerance of the corner background colour become transparent.
 * Also returns the crop around the remaining subject.
 */
export function computeBackgroundMask(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance: number,
): BackgroundMask {
  const total = width * height;
  const mask = new Uint8Array(total);
  if (total <= 0 || pixels.length < total * 4) {
    return { mask, crop: FULL_CROP, removedFraction: 0, subjectFound: false };
  }

  // Estimate the plain background colour from small blocks in the four corners.
  const block = Math.max(1, Math.min(6, Math.floor(Math.min(width, height) / 8)));
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let bgCount = 0;
  const corners = [
    [0, 0],
    [width - block, 0],
    [0, height - block],
    [width - block, height - block],
  ];
  for (const [cx, cy] of corners) {
    for (let y = cy; y < cy + block; y += 1) {
      for (let x = cx; x < cx + block; x += 1) {
        const offset = (y * width + x) * 4;
        bgR += pixels[offset];
        bgG += pixels[offset + 1];
        bgB += pixels[offset + 2];
        bgCount += 1;
      }
    }
  }
  if (bgCount > 0) {
    bgR /= bgCount;
    bgG /= bgCount;
    bgB /= bgCount;
  }

  const maxDistance = clamp(tolerance, 0, 100) * 2.55;
  const thresholdSq = maxDistance * maxDistance;

  const matches = (index: number): boolean => {
    const offset = index * 4;
    if (pixels[offset + 3] <= 8) return true;
    const dr = pixels[offset] - bgR;
    const dg = pixels[offset + 1] - bgG;
    const db = pixels[offset + 2] - bgB;
    return dr * dr + dg * dg + db * db <= thresholdSq;
  };

  const stack = new Int32Array(total);
  let top = 0;
  const visit = (index: number) => {
    if (mask[index]) return;
    if (!matches(index)) return;
    mask[index] = 1;
    stack[top] = index;
    top += 1;
  };

  // Seed from every border pixel that matches the background.
  for (let x = 0; x < width; x += 1) {
    visit(x);
    visit((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y += 1) {
    visit(y * width);
    visit(y * width + width - 1);
  }

  // Flood fill inward through connected background pixels.
  while (top > 0) {
    top -= 1;
    const index = stack[top];
    const x = index % width;
    const y = (index - x) / width;
    if (x > 0) visit(index - 1);
    if (x < width - 1) visit(index + 1);
    if (y > 0) visit(index - width);
    if (y < height - 1) visit(index + width);
  }

  let removed = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let subjectPixels = 0;
  for (let index = 0; index < total; index += 1) {
    if (mask[index]) {
      removed += 1;
      continue;
    }
    if (pixels[index * 4 + 3] <= 16) continue;
    subjectPixels += 1;
    const x = index % width;
    const y = (index - x) / width;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const boxWidth = maxX - minX + 1;
  const boxHeight = maxY - minY + 1;
  const subjectFound =
    maxX >= 0 && subjectPixels >= Math.max(9, total * 0.002) && boxWidth >= 2 && boxHeight >= 2;

  if (!subjectFound) {
    return { mask, crop: FULL_CROP, removedFraction: removed / total, subjectFound: false };
  }

  const pad = Math.max(1, Math.round(Math.min(width, height) * 0.012));
  const x0 = clamp(minX - pad, 0, width - 1);
  const y0 = clamp(minY - pad, 0, height - 1);
  const x1 = clamp(maxX + 1 + pad, 1, width);
  const y1 = clamp(maxY + 1 + pad, 1, height);
  return {
    mask,
    crop: roundCrop({ x: x0 / width, y: y0 / height, w: (x1 - x0) / width, h: (y1 - y0) / height }),
    removedFraction: removed / total,
    subjectFound: true,
  };
}

/* ------------------------------------------------------------------ */
/* Browser canvas steps                                                */
/* ------------------------------------------------------------------ */

export async function loadPhotoSource(file: File): Promise<PhotoSource> {
  const problem = validatePhotoFile(file);
  if (problem) throw new PhotoImportError('invalid', problem);
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    throw new PhotoImportError('decode', 'Photos can only be imported in a browser.');
  }

  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('decode'));
      img.src = url;
    });
    const sourceWidth = image.naturalWidth;
    const sourceHeight = image.naturalHeight;
    if (!sourceWidth || !sourceHeight) {
      throw new PhotoImportError('decode', 'This photo could not be opened. Try a different JPG, PNG or WebP file.');
    }
    if (sourceWidth * sourceHeight > PHOTO_MAX_SOURCE_PIXELS) {
      throw new PhotoImportError(
        'invalid',
        'That photo is very large (over 80 megapixels). Resize it and try again.',
      );
    }
    const scale = Math.min(1, PHOTO_EDIT_MAX_DIM / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('canvas');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, width, height);
    return { canvas, width, height, sourceWidth, sourceHeight, fileName: file.name || 'photo' };
  } catch (error) {
    if (error instanceof PhotoImportError) throw error;
    throw new PhotoImportError('decode', 'This photo could not be opened. Try a different JPG, PNG or WebP file.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Remove the flat background from a working canvas and return a transparent copy. */
export function processPhotoSource(sourceCanvas: HTMLCanvasElement, tolerance: number): ProcessedPhoto {
  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const context = sourceCanvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new PhotoImportError('decode', 'This photo could not be processed.');
  const imageData = context.getImageData(0, 0, width, height);
  const result = computeBackgroundMask(imageData.data, width, height, tolerance);

  const output = context.createImageData(width, height);
  output.data.set(imageData.data);
  for (let index = 0; index < result.mask.length; index += 1) {
    if (result.mask[index]) output.data[index * 4 + 3] = 0;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const outputContext = canvas.getContext('2d');
  if (!outputContext) throw new PhotoImportError('decode', 'This photo could not be processed.');
  outputContext.putImageData(output, 0, 0);
  return {
    canvas,
    crop: result.crop,
    removedFraction: result.removedFraction,
    subjectFound: result.subjectFound,
  };
}

/** Crop the processed working canvas, resize to maxDim and compress to WebP. */
export function exportPhotoResult(
  processedCanvas: HTMLCanvasElement,
  crop: PhotoCrop,
  maxDim = PHOTO_MAX_STORED_DIM,
  quality = PHOTO_OUTPUT_QUALITY,
): PhotoResult {
  const sizes = cropPixelSize(processedCanvas.width, processedCanvas.height, crop, maxDim);
  const sx = clamp(Math.round(crop.x * processedCanvas.width), 0, processedCanvas.width - sizes.cropWidth);
  const sy = clamp(Math.round(crop.y * processedCanvas.height), 0, processedCanvas.height - sizes.cropHeight);
  const canvas = document.createElement('canvas');
  canvas.width = sizes.width;
  canvas.height = sizes.height;
  const context = canvas.getContext('2d');
  if (!context) throw new PhotoImportError('decode', 'This photo could not be saved.');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.clearRect(0, 0, sizes.width, sizes.height);
  context.drawImage(
    processedCanvas,
    sx,
    sy,
    sizes.cropWidth,
    sizes.cropHeight,
    0,
    0,
    sizes.width,
    sizes.height,
  );
  let dataUrl = '';
  try {
    dataUrl = canvas.toDataURL('image/webp', quality);
  } catch {
    dataUrl = '';
  }
  if (!dataUrl.startsWith('data:image/webp')) {
    try {
      dataUrl = canvas.toDataURL('image/png');
    } catch {
      dataUrl = '';
    }
  }
  if (!dataUrl) throw new PhotoImportError('decode', 'This photo could not be saved. Try another file.');
  return { dataUrl, width: sizes.width, height: sizes.height };
}

export function photoImportMessage(error: unknown): string {
  if (error instanceof PhotoImportError) return error.message;
  return error instanceof Error ? error.message : 'This photo could not be imported. Try another file.';
}
