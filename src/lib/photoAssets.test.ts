import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PHOTO_TOLERANCE,
  FULL_CROP,
  PHOTO_MAX_FILE_BYTES,
  assetNameFromFile,
  computeBackgroundMask,
  cropPixelSize,
  dataUrlBytes,
  fitCropToAspect,
  formatPhotoBytes,
  photoCutoutSizeCm,
  resizeCrop,
  validatePhotoFile,
} from './photoAssets';

function makePixels(width: number, height: number, colorAt: (x: number, y: number) => [number, number, number, number]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = colorAt(x, y);
      const offset = (y * width + x) * 4;
      data[offset] = r;
      data[offset + 1] = g;
      data[offset + 2] = b;
      data[offset + 3] = a;
    }
  }
  return data;
}

describe('photo file checks', () => {
  it('accepts JPG, PNG and WebP photos', () => {
    expect(validatePhotoFile({ name: 'wood.jpg', type: 'image/jpeg', size: 1200 })).toBeNull();
    expect(validatePhotoFile({ name: 'rock.png', type: 'image/png', size: 1200 })).toBeNull();
    expect(validatePhotoFile({ name: 'plant.webp', type: 'image/webp', size: 1200 })).toBeNull();
    // Some phones and desktops leave the MIME type empty, so the extension decides.
    expect(validatePhotoFile({ name: 'photo.JPG', type: '', size: 1200 })).toBeNull();
    expect(validatePhotoFile({ name: 'photo.jpeg', type: '', size: 1200 })).toBeNull();
  });

  it('explains unsupported, empty and oversized files in plain words', () => {
    expect(validatePhotoFile({ name: 'photo.gif', type: 'image/gif', size: 1200 })).toMatch(/not a JPG, PNG or WebP/i);
    expect(validatePhotoFile({ name: 'notes.pdf', type: 'application/pdf', size: 1200 })).toMatch(/not a JPG, PNG or WebP/i);
    expect(validatePhotoFile({ name: 'photo.heic', type: 'image/heic', size: 1200 })).toMatch(/not a JPG, PNG or WebP/i);
    expect(validatePhotoFile({ name: 'empty.png', type: 'image/png', size: 0 })).toMatch(/empty/i);
    expect(validatePhotoFile({ name: 'huge.jpg', type: 'image/jpeg', size: PHOTO_MAX_FILE_BYTES + 1 })).toMatch(
      /larger than 15 MB/i,
    );
    expect(validatePhotoFile({ name: 'ok.jpg', type: 'image/jpeg', size: PHOTO_MAX_FILE_BYTES })).toBeNull();
  });

  it('makes a friendly asset name from the file name', () => {
    expect(assetNameFromFile('driftwood-root_photo.jpg')).toBe('Driftwood Root Photo');
    expect(assetNameFromFile('  my__plant--02.WEBP')).toBe('My Plant 02');
    expect(assetNameFromFile('.png')).toBe('Photo asset');
  });

  it('sizes cutouts from the image proportions', () => {
    expect(photoCutoutSizeCm(1024, 1024)).toEqual([24, 24, 2.4]);
    expect(photoCutoutSizeCm(1200, 600)).toEqual([24, 12, 2.4]);
    expect(photoCutoutSizeCm(600, 1200)).toEqual([14, 28, 2.4]);
    const wide = photoCutoutSizeCm(2400, 300);
    expect(wide[0]).toBe(24);
    expect(wide[1]).toBe(6);
    expect(formatPhotoBytes(0)).toBe('0 KB');
    expect(formatPhotoBytes(180 * 1024)).toBe('180 KB');
    expect(formatPhotoBytes(2.4 * 1024 * 1024)).toBe('2.4 MB');
    expect(dataUrlBytes('data:image/webp;base64,QUJD')).toBe(3);
  });
});

describe('crop helpers', () => {
  it('caps the stored image at 1024 px and keeps proportions', () => {
    expect(cropPixelSize(1200, 900, FULL_CROP, 1024)).toMatchObject({ width: 1024, height: 768 });
    expect(cropPixelSize(600, 900, FULL_CROP, 1024)).toMatchObject({ width: 600, height: 900 });
    expect(cropPixelSize(1200, 900, { x: 0, y: 0, w: 0.5, h: 0.5 }, 1024)).toMatchObject({
      cropWidth: 600,
      cropHeight: 450,
      width: 600,
      height: 450,
    });
  });

  it('fits a crop to the original photo aspect ratio as a square in normalized space', () => {
    const fitted = fitCropToAspect({ x: 0.1, y: 0.2, w: 0.4, h: 0.3 });
    expect(fitted.w).toBeCloseTo(fitted.h, 6);
    expect(fitted.w).toBeCloseTo(0.4, 5);
    expect(fitted.x).toBeCloseTo(0.1, 5);
    expect(fitted.y).toBeCloseTo(0.15, 5);
    expect(fitted.x + fitted.w).toBeLessThanOrEqual(1);
    expect(fitted.y + fitted.h).toBeLessThanOrEqual(1);
  });

  it('moves a free crop corner and clamps it to the image and minimum size', () => {
    const moved = resizeCrop(FULL_CROP, 'se', -0.2, -0.1, false);
    expect(moved.x).toBe(0);
    expect(moved.y).toBe(0);
    expect(moved.w).toBeCloseTo(0.8, 5);
    expect(moved.h).toBeCloseTo(0.9, 5);
    const tiny = resizeCrop(FULL_CROP, 'nw', 2, 2, false);
    expect(tiny.x + tiny.w).toBeCloseTo(1, 5);
    expect(tiny.y + tiny.h).toBeCloseTo(1, 5);
    expect(tiny.w).toBeGreaterThanOrEqual(0.059);
    expect(tiny.h).toBeGreaterThanOrEqual(0.059);
  });

  it('keeps crop corners square when the aspect ratio is locked', () => {
    const locked = resizeCrop(FULL_CROP, 'se', -0.2, -0.1, true);
    expect(locked.x).toBe(0);
    expect(locked.y).toBe(0);
    expect(locked.w).toBeCloseTo(0.9, 5);
    expect(locked.h).toBeCloseTo(0.9, 5);
    expect(locked.w).toBeCloseTo(locked.h, 6);

    const inward = resizeCrop({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 }, 'nw', 0.2, 0.2, true);
    expect(inward.w).toBeCloseTo(inward.h, 6);
    expect(inward.x + inward.w).toBeCloseTo(0.9, 5);
    expect(inward.y + inward.h).toBeCloseTo(0.9, 5);
  });
});

describe('background flood fill', () => {
  it('removes a plain background from the edges and crops to the subject', () => {
    // 12 × 10 white photo with a 4 × 4 red rock in the middle.
    const width = 12;
    const height = 10;
    const pixels = makePixels(width, height, (x, y) => {
      if (x >= 4 && x < 8 && y >= 3 && y < 7) return [190, 40, 30, 255];
      return [245, 245, 245, 255];
    });

    const result = computeBackgroundMask(pixels, width, height, DEFAULT_PHOTO_TOLERANCE);

    expect(result.subjectFound).toBe(true);
    // Every corner became transparent.
    expect(result.mask[0]).toBe(1);
    expect(result.mask[width - 1]).toBe(1);
    expect(result.mask[(height - 1) * width + width - 1]).toBe(1);
    // Subject pixels stay opaque.
    const subjectIndex = 4 * width + 4;
    expect(result.mask[subjectIndex]).toBe(0);
    // Crop tightly frames the subject with a small margin.
    expect(result.crop.x).toBeGreaterThan(0);
    expect(result.crop.y).toBeGreaterThan(0);
    expect(result.crop.w).toBeLessThan(1);
    expect(result.crop.h).toBeLessThan(1);
    expect(result.crop.x + result.crop.w).toBeLessThanOrEqual(1);
    expect(result.crop.y + result.crop.h).toBeLessThanOrEqual(1);
    expect(result.removedFraction).toBeGreaterThan(0.6);
    expect(result.removedFraction).toBeLessThan(1);
  });

  it('does not remove pixels inside the subject that match the background colour', () => {
    // White photo, blue ring subject with a white centre hole. The hole is enclosed, so it stays.
    const width = 11;
    const height = 11;
    const pixels = makePixels(width, height, (x, y) => {
      const inOuter = x >= 3 && x <= 7 && y >= 3 && y <= 7;
      const inHole = x >= 5 && x <= 5 && y >= 5 && y <= 5;
      if (inOuter && !inHole) return [30, 80, 200, 255];
      return [250, 250, 250, 255];
    });
    const result = computeBackgroundMask(pixels, width, height, 30);
    expect(result.mask[0]).toBe(1);
    expect(result.mask[5 * width + 5]).toBe(0);
    expect(result.mask[3 * width + 3]).toBe(0);
    expect(result.subjectFound).toBe(true);
  });

  it('removes more of a near-flat background when tolerance rises', () => {
    // 10 × 10 with a darker frame around a lighter plain background and a dark subject.
    const width = 10;
    const height = 10;
    const pixels = makePixels(width, height, (x, y) => {
      if (x >= 4 && x <= 5 && y >= 4 && y <= 5) return [20, 60, 30, 255];
      const edge = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      return edge ? [225, 225, 225, 255] : [242, 242, 242, 255];
    });
    const low = computeBackgroundMask(pixels, width, height, 4);
    const high = computeBackgroundMask(pixels, width, height, 20);
    expect(high.removedFraction).toBeGreaterThan(low.removedFraction);
    expect(high.mask[0]).toBe(1);
    expect(high.mask[width + 1]).toBe(1);
    expect(low.mask[width + 1]).toBe(0);
    expect(high.mask[4 * width + 4]).toBe(0);
  });

  it('treats already transparent PNG edges as background', () => {
    const width = 10;
    const height = 10;
    const pixels = makePixels(width, height, (x, y) => {
      if (x >= 3 && x <= 6 && y >= 3 && y <= 6) return [90, 140, 70, 255];
      return [0, 0, 0, 0];
    });
    const result = computeBackgroundMask(pixels, width, height, 20);
    expect(result.subjectFound).toBe(true);
    expect(result.mask[0]).toBe(1);
    expect(result.mask[3 * width + 3]).toBe(0);
    expect(result.crop.w).toBeLessThan(1);
  });

  it('falls back to the full photo when there is no clear subject', () => {
    const pixels = makePixels(6, 6, () => [240, 240, 240, 255]);
    const result = computeBackgroundMask(pixels, 6, 6, 30);
    expect(result.subjectFound).toBe(false);
    expect(result.crop).toEqual(FULL_CROP);
  });
});
