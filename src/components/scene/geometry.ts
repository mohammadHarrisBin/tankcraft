import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { darken, hexToRgb, lighten, mixHex, seededRandom } from '../../lib/color';
import type { Grain } from '../../types';

/* ------------------------------------------------------------------ */
/* Canvas textures (procedural, no external files)                     */
/* ------------------------------------------------------------------ */

export function makeSubstrateTexture(color: string, grain: Grain): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);

  const rng = seededRandom(1337 + Math.round(hexToRgb(color).r * 31) + grain.length * 101);
  const light = lighten(color, 0.28);
  const dark = darken(color, 0.34);
  const midLight = mixHex(light, '#ffffff', 0.22);

  // Soft uneven patches first, so the bed does not look flat.
  for (let i = 0; i < 46; i += 1) {
    const radius = 24 + rng() * 70;
    const gradient = ctx.createRadialGradient(rng() * size, rng() * size, 0, rng() * size, rng() * size, radius);
    gradient.addColorStop(0, rng() > 0.5 ? 'rgba(255,255,255,0.055)' : 'rgba(0,0,0,0.085)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }

  const drawGrain = (cx: number, cy: number, radius: number, tone: string, alpha: number, squash: number) => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.rotate(rng() * Math.PI);
    ctx.scale(1, squash);
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    if (radius > 4) {
      // A tiny highlight makes coarse grains read as pebbles.
      ctx.globalAlpha = alpha * 0.55;
      ctx.fillStyle = midLight;
      ctx.beginPath();
      ctx.arc(-radius * 0.28, -radius * 0.3, radius * 0.36, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  const drawWrapped = (cx: number, cy: number, radius: number, tone: string, alpha: number, squash: number) => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        drawGrain(cx + ox, cy + oy, radius, tone, alpha, squash);
      }
    }
  };

  if (grain === 'fine') {
    for (let i = 0; i < 3800; i += 1) {
      const pick = rng();
      const tone = pick < 0.34 ? dark : pick < 0.7 ? light : mixHex(dark, light, rng());
      drawWrapped(rng() * size, rng() * size, 0.7 + rng() * 1.9, tone, 0.22 + rng() * 0.42, 0.8 + rng() * 0.35);
    }
    for (let i = 0; i < 180; i += 1) {
      drawWrapped(rng() * size, rng() * size, 2 + rng() * 2.4, rng() > 0.5 ? dark : light, 0.22, 0.75);
    }
  } else if (grain === 'medium') {
    for (let i = 0; i < 2300; i += 1) {
      const pick = rng();
      const tone = pick < 0.36 ? dark : pick < 0.74 ? light : mixHex(dark, light, rng());
      drawWrapped(rng() * size, rng() * size, 1 + rng() * 2.6, tone, 0.25 + rng() * 0.45, 0.75 + rng() * 0.35);
    }
    for (let i = 0; i < 420; i += 1) {
      const tone = rng() < 0.5 ? dark : light;
      drawWrapped(rng() * size, rng() * size, 2.8 + rng() * 3.6, tone, 0.3 + rng() * 0.25, 0.68 + rng() * 0.3);
    }
  } else {
    for (let i = 0; i < 900; i += 1) {
      const tone = rng() < 0.45 ? dark : rng() < 0.8 ? light : mixHex(dark, light, rng());
      drawWrapped(rng() * size, rng() * size, 1.4 + rng() * 2.6, tone, 0.32 + rng() * 0.35, 0.7 + rng() * 0.3);
    }
    for (let i = 0; i < 520; i += 1) {
      const pick = rng();
      const tone = pick < 0.4 ? dark : pick < 0.82 ? light : mixHex(dark, light, rng());
      drawWrapped(rng() * size, rng() * size, 3.4 + rng() * 6.2, tone, 0.42 + rng() * 0.3, 0.62 + rng() * 0.38);
    }
  }

  // A fine noise layer for a less digital finish.
  const image = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    const n = (rng() - 0.5) * 15;
    image.data[i] += n;
    image.data[i + 1] += n;
    image.data[i + 2] += n;
  }
  ctx.putImageData(image, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2.1, 1.3);
  texture.anisotropy = 4;
  return texture;
}

export function makeWoodTexture(base = '#3a281e'): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const width = 256;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  const rng = seededRandom(8842);
  for (let i = 0; i < 170; i += 1) {
    const x = rng() * width;
    const tone = rng() > 0.5 ? lighten(base, 0.08 + rng() * 0.12) : darken(base, 0.15 + rng() * 0.25);
    ctx.strokeStyle = tone;
    ctx.globalAlpha = 0.16 + rng() * 0.35;
    ctx.lineWidth = 0.6 + rng() * 2.6;
    ctx.beginPath();
    const wave = 3 + rng() * 10;
    const phase = rng() * Math.PI * 2;
    for (let y = 0; y <= height; y += 16) {
      const xx = x + Math.sin(y * 0.012 + phase) * wave;
      if (y === 0) ctx.moveTo(xx, y);
      else ctx.lineTo(xx, y);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 9; i += 1) {
    const cx = rng() * width;
    const cy = rng() * height;
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = lighten(base, 0.22);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 4 + rng() * 7, 12 + rng() * 24, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.2, 1);
  texture.anisotropy = 4;
  return texture;
}

/* ------------------------------------------------------------------ */
/* Rock geometry                                                       */
/* ------------------------------------------------------------------ */

export interface RockOptions {
  roughness?: number;
  detail?: number;
  color?: string;
  secondaryColor?: string;
  smooth?: boolean;
  flatten?: number;
}

/**
 * Make an original low-poly rock. It stays deterministic for the same seed,
 * has a flat base that sits at y = 0, and can carry height-based vertex colours.
 */
export function makeRockGeometry(
  width: number,
  height: number,
  depth: number,
  seed: number,
  options: RockOptions = {},
): THREE.BufferGeometry {
  const { roughness = 0.24, detail = 1, color, secondaryColor, smooth = false, flatten = 0.2 } = options;
  let geo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
  // Smooth stones share vertices so their normals blend across faces.
  if (smooth) geo = mergeVertices(geo, 1e-4);
  const position = geo.attributes.position as THREE.BufferAttribute;
  const count = position.count;
  const s = (seed % 1000) * 0.0137;

  // Deform vertices. The noise is continuous in position, so duplicated
  // vertices of the non-indexed icosahedron move to the same place.
  let minY = Infinity;
  for (let i = 0; i < count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const factor =
      1 +
      roughness *
        (Math.sin(x * 2.7 + s) * 0.46 +
          Math.sin(y * 3.9 + s * 1.9 + 1.3) * 0.34 +
          Math.cos(z * 3.3 + s * 0.7 + 0.4) * 0.3 +
          Math.sin((x + y + z) * 5.3 + s * 2.2) * 0.14);
    // A small asymmetric bulge keeps rocks from looking like symmetric blobs.
    const bulge = 1 + 0.08 * Math.sin(x * 1.4 + s * 0.5) * Math.cos(z * 1.7 + s * 0.3);
    const nx = x * width * 0.5 * factor * bulge;
    const ny = y * height * 0.5 * factor;
    const nz = z * depth * 0.5 * factor * (2 - bulge);
    position.setXYZ(i, nx, ny, nz);
    if (ny < minY) minY = ny;
  }

  // Shift the rock up so its lowest point touches y = 0, then flatten the base.
  const baseBand = height * flatten;
  for (let i = 0; i < count; i += 1) {
    let y = position.getY(i) - minY;
    if (y < baseBand) y = y * (flatten > 0 ? 0.25 : 1);
    position.setY(i, y);
  }
  position.needsUpdate = true;

  // Optional vertex colours: lower parts take the main colour, peaks catch the light tone.
  if (color) {
    const lightTone = secondaryColor ?? lighten(color, 0.26);
    const colors = new Float32Array(count * 3);
    const c1 = new THREE.Color(color);
    const c2 = new THREE.Color(lightTone);
    const mixed = new THREE.Color();
    for (let i = 0; i < count; i += 1) {
      const px = position.getX(i);
      const py = position.getY(i);
      const pz = position.getZ(i);
      const ny = Math.max(0, Math.min(1, py / Math.max(height, 0.001)));
      const variation = 0.5 + 0.5 * Math.sin(px * 4.1 + py * 3.3 + pz * 2.9 + s);
      const amount = Math.max(0, Math.min(1, 0.12 + ny * 0.5 + (variation - 0.5) * 0.55));
      mixed.copy(c1).lerp(c2, amount);
      colors[i * 3] = mixed.r;
      colors[i * 3 + 1] = mixed.g;
      colors[i * 3 + 2] = mixed.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }

  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

/* ------------------------------------------------------------------ */
/* Tubes, fins and instance helpers                                    */
/* ------------------------------------------------------------------ */

export function makeTube(
  points: [number, number, number][],
  radius: number,
  tubularSegments = 18,
  radialSegments = 6,
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
}

/** A flat fin or tail made from a fan of triangles in the XY plane. */
export function makeFinGeometry(points: [number, number][]): THREE.BufferGeometry {
  const vertices: number[] = [];
  for (let i = 1; i < points.length - 1; i += 1) {
    const [ax, ay] = points[0];
    const [bx, by] = points[i];
    const [cx, cy] = points[i + 1];
    vertices.push(ax, ay, 0, bx, by, 0, cx, cy, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

const UNIT_X = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** Compose an instance matrix for a stretched ellipsoid pointing along `dir`. */
export function leafMatrix(
  position: THREE.Vector3,
  direction: THREE.Vector3,
  scale: [number, number, number],
): THREE.Matrix4 {
  const quaternion = new THREE.Quaternion().setFromUnitVectors(UNIT_X, direction.clone().normalize());
  return new THREE.Matrix4().compose(position, quaternion, new THREE.Vector3(...scale));
}

export function yawMatrix(
  x: number,
  y: number,
  z: number,
  yaw: number,
  scale: [number, number, number],
  tiltX = 0,
  tiltZ = 0,
): THREE.Matrix4 {
  const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(tiltX, yaw, tiltZ, 'YXZ'));
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), quaternion, new THREE.Vector3(...scale));
}

export function directionQuaternion(yaw: number, pitch = 0): THREE.Quaternion {
  const qYaw = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, yaw);
  const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch);
  return qYaw.multiply(qPitch);
}

/** Colour list for leaf instances: mixes the main and light tones. */
export function makeLeafColors(
  count: number,
  primary: string,
  secondary: string,
  rng: () => number,
  minMix = 0,
  maxMix = 0.9,
): THREE.Color[] {
  const colors: THREE.Color[] = [];
  for (let i = 0; i < count; i += 1) {
    const mix = minMix + rng() * (maxMix - minMix);
    colors.push(new THREE.Color(mixHex(primary, secondary, mix)));
  }
  return colors;
}
