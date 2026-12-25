import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { CM_TO_WORLD } from '../../data/catalog';
import { darken, hexToRgb, mixHex, seededRandom } from '../../lib/color';
import type { CatalogItem, PlacedItem } from '../../types';
import { usePhotoAssetStore } from '../../store/usePhotoAssetStore';
import { leafMatrix, makeRockGeometry, yawMatrix } from './geometry';

/* ------------------------------------------------------------------ */
/* Shared instancing helper                                            */
/* ------------------------------------------------------------------ */

interface InstancesProps {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  transforms: THREE.Matrix4[];
  colors?: THREE.Color[];
  castShadow?: boolean;
  receiveShadow?: boolean;
}

function Instances({
  geometry,
  material,
  transforms,
  colors,
  castShadow = true,
  receiveShadow = true,
}: InstancesProps) {
  const ref = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    transforms.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    mesh.instanceMatrix.needsUpdate = true;
    if (colors) {
      colors.forEach((color, index) => mesh.setColorAt(index, color));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [transforms, colors, geometry, material]);

  if (transforms.length === 0) return null;
  return (
    <instancedMesh
      key={`${transforms.length}:${colors ? colors.length : 0}`}
      ref={ref}
      args={[geometry, material, transforms.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      frustumCulled={false}
    />
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/* ------------------------------------------------------------------ */
/* Hardscape: wood                                                     */
/* ------------------------------------------------------------------ */

interface WoodPiece {
  geometry: THREE.TubeGeometry;
  color: string;
}

function buildWoodPieces(
  w: number,
  h: number,
  d: number,
  seed: number,
  slender: boolean,
  primary: string,
  secondary: string,
): WoodPiece[] {
  const rng = seededRandom(seed);
  const pieces: WoodPiece[] = [];
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const add = (curve: THREE.CatmullRomCurve3, radius: number, color: string, segments = 18) => {
    pieces.push({ geometry: new THREE.TubeGeometry(curve, segments, radius, 6, false), color });
  };

  if (!slender) {
    const R = Math.min(0.16, Math.max(0.07, w * 0.026));
    const base = V(-w * 0.18, 0.015, d * 0.02);
    const mainPts = [
      base,
      V(-w * 0.13, h * 0.28, d * 0.1),
      V(w * 0.01, h * 0.56, -d * 0.07),
      V(w * 0.21, h * 0.86, d * 0.02),
    ];
    const main = new THREE.CatmullRomCurve3(mainPts, false, 'catmullrom', 0.5);
    add(main, R, primary, 26);

    // Splayed roots
    for (const side of [-1, 1]) {
      const rootEnd = V(base.x + side * w * 0.13, 0.015, base.z + (rng() - 0.5) * d * 0.3);
      const rootMid = base.clone().lerp(rootEnd, 0.5).add(V(0, R * 0.5, 0));
      add(new THREE.CatmullRomCurve3([base.clone().setY(R * 0.7), rootMid, rootEnd]), R * 0.55, secondary, 8);
    }

    // Sweeping side branches
    const branchCount = 3;
    for (let b = 0; b < branchCount; b += 1) {
      const t = 0.34 + b * 0.16;
      const origin = main.getPoint(t);
      const side = b % 2 === 0 ? 1 : -1;
      const end = V(
        clamp(origin.x + side * w * (0.2 + rng() * 0.14), -w * 0.46, w * 0.46),
        Math.min(h * 0.96, origin.y + h * (0.12 + rng() * 0.16)),
        clamp(origin.z + (rng() - 0.5) * d * 0.6, -d * 0.4, d * 0.4),
      );
      const mid = origin.clone().lerp(end, 0.52).add(V(0, h * 0.065, side * d * 0.035));
      const branch = new THREE.CatmullRomCurve3([origin, mid, end], false, 'catmullrom', 0.5);
      const br = R * (0.5 + rng() * 0.12);
      add(branch, br, b % 2 === 0 ? secondary : primary, 16);

      // One twig per branch
      const twigOrigin = branch.getPoint(0.56);
      const twigEnd = V(
        clamp(twigOrigin.x + side * w * (0.08 + rng() * 0.06), -w * 0.47, w * 0.47),
        Math.min(h * 0.98, twigOrigin.y + h * (0.08 + rng() * 0.08)),
        clamp(twigOrigin.z + (rng() - 0.5) * d * 0.34, -d * 0.42, d * 0.42),
      );
      const twigMid = twigOrigin.clone().lerp(twigEnd, 0.5).add(V(0, h * 0.025, 0));
      add(new THREE.CatmullRomCurve3([twigOrigin, twigMid, twigEnd]), br * 0.5, primary, 10);
    }

    // A short hollow stub
    const stubOrigin = main.getPoint(0.62);
    const stubEnd = V(
      clamp(stubOrigin.x - w * 0.13, -w * 0.46, w * 0.46),
      stubOrigin.y + h * 0.08,
      stubOrigin.z + d * 0.16,
    );
    add(
      new THREE.CatmullRomCurve3([stubOrigin, stubOrigin.clone().lerp(stubEnd, 0.5).add(V(0, h * 0.02, 0)), stubEnd]),
      R * 0.34,
      darken(primary, 0.12),
      10,
    );
  } else {
    const R = Math.min(0.058, Math.max(0.03, w * 0.013));
    const base = V(-w * 0.06, 0.015, d * 0.02);
    const mainPts = [
      base,
      V(-w * 0.025, h * 0.34, d * 0.06),
      V(w * 0.025, h * 0.65, -d * 0.035),
      V(w * 0.07, h * 0.94, 0),
    ];
    const main = new THREE.CatmullRomCurve3(mainPts, false, 'catmullrom', 0.5);
    add(main, R, primary, 24);

    for (const side of [-1, 1]) {
      const rootEnd = V(base.x + side * w * 0.08, 0.015, base.z + (rng() - 0.5) * d * 0.24);
      add(
        new THREE.CatmullRomCurve3([base.clone().setY(R * 0.7), base.clone().lerp(rootEnd, 0.5).add(V(0, R * 0.35, 0)), rootEnd]),
        R * 0.5,
        secondary,
        8,
      );
    }

    const branchCount = 5;
    for (let b = 0; b < branchCount; b += 1) {
      const t = 0.26 + b * 0.145;
      const origin = main.getPoint(t);
      const side = b % 2 === 0 ? 1 : -1;
      const end = V(
        clamp(origin.x + side * w * (0.24 + rng() * 0.16), -w * 0.48, w * 0.48),
        Math.min(h * 0.98, origin.y + h * (0.1 + rng() * 0.16)),
        clamp(origin.z + (rng() - 0.5) * d * 0.6, -d * 0.42, d * 0.42),
      );
      const mid = origin.clone().lerp(end, 0.5).add(V(0, h * 0.04, side * d * 0.04));
      const branch = new THREE.CatmullRomCurve3([origin, mid, end], false, 'catmullrom', 0.5);
      const br = R * (0.5 + rng() * 0.12);
      add(branch, br, b % 2 === 0 ? secondary : primary, 14);
      const twigOrigin = branch.getPoint(0.54);
      const twigEnd = V(
        clamp(twigOrigin.x + side * w * (0.08 + rng() * 0.07), -w * 0.48, w * 0.48),
        Math.min(h * 0.99, twigOrigin.y + h * (0.09 + rng() * 0.08)),
        clamp(twigOrigin.z + (rng() - 0.5) * d * 0.4, -d * 0.43, d * 0.43),
      );
      add(
        new THREE.CatmullRomCurve3([twigOrigin, twigOrigin.clone().lerp(twigEnd, 0.5).add(V(0, h * 0.03, 0)), twigEnd]),
        br * 0.48,
        primary,
        8,
      );
    }
  }
  return pieces;
}

function WoodModel({
  size,
  color,
  secondary,
  seed,
  slender,
}: {
  size: [number, number, number];
  color: string;
  secondary: string;
  seed: number;
  slender: boolean;
}) {
  const [w, h, d] = size.map((value) => value * CM_TO_WORLD);
  const pieces = useMemo(
    () => buildWoodPieces(w, h, d, seed, slender, color, secondary),
    [w, h, d, seed, slender, color, secondary],
  );
  useEffect(() => () => pieces.forEach((piece) => piece.geometry.dispose()), [pieces]);

  return (
    <group>
      {pieces.map((piece, index) => (
        <mesh key={index} geometry={piece.geometry} castShadow receiveShadow>
          <meshStandardMaterial color={piece.color} roughness={0.9} metalness={0.02} />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Hardscape: rocks, mountains, stone piles                            */
/* ------------------------------------------------------------------ */

function RockModel({
  size,
  color,
  secondary,
  seed,
}: {
  size: [number, number, number];
  color: string;
  secondary: string;
  seed: number;
}) {
  const [w, h, d] = size.map((value) => value * CM_TO_WORLD);
  const built = useMemo(() => {
    const material = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
      flatShading: true,
    });
    const main = makeRockGeometry(w * 0.82, h * 0.96, d * 0.82, seed, {
      color,
      secondaryColor: secondary,
      roughness: 0.25,
      detail: 1,
    });
    const pebbleA = makeRockGeometry(w * 0.2, h * 0.24, d * 0.2, seed + 17, {
      color,
      secondaryColor: secondary,
      roughness: 0.22,
      detail: 1,
    });
    const pebbleB = makeRockGeometry(w * 0.15, h * 0.16, d * 0.16, seed + 33, {
      color,
      secondaryColor: secondary,
      roughness: 0.22,
      detail: 1,
    });
    return { material, main, pebbleA, pebbleB };
  }, [w, h, d, seed, color, secondary]);
  useEffect(
    () => () => {
      built.material.dispose();
      built.main.dispose();
      built.pebbleA.dispose();
      built.pebbleB.dispose();
    },
    [built],
  );

  return (
    <group>
      <mesh geometry={built.main} material={built.material} position={[-w * 0.05, 0, -d * 0.03]} castShadow receiveShadow />
      <mesh geometry={built.pebbleA} material={built.material} position={[w * 0.34, 0, d * 0.22]} rotation-y={0.7} castShadow receiveShadow />
      <mesh geometry={built.pebbleB} material={built.material} position={[-w * 0.35, 0, d * 0.25]} rotation-y={2.1} castShadow receiveShadow />
    </group>
  );
}

function MountainModel({
  size,
  color,
  secondary,
  seed,
}: {
  size: [number, number, number];
  color: string;
  secondary: string;
  seed: number;
}) {
  const [w, h, d] = size.map((value) => value * CM_TO_WORLD);
  const built = useMemo(() => {
    const material = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02,
      flatShading: true,
    });
    const peaks = [
      { x: -w * 0.16, z: -d * 0.07, w: w * 0.46, h: h * 1.0, d: d * 0.66, seed: seed + 1 },
      { x: w * 0.24, z: -d * 0.02, w: w * 0.34, h: h * 0.74, d: d * 0.54, seed: seed + 2 },
      { x: w * 0.01, z: d * 0.23, w: w * 0.28, h: h * 0.47, d: d * 0.42, seed: seed + 3 },
      { x: -w * 0.34, z: d * 0.22, w: w * 0.22, h: h * 0.32, d: d * 0.3, seed: seed + 4 },
    ].map((peak) => ({
      ...peak,
      geometry: makeRockGeometry(peak.w, peak.h, peak.d, peak.seed, {
        color,
        secondaryColor: secondary,
        roughness: 0.27,
        detail: 1,
      }),
    }));
    return { material, peaks };
  }, [w, h, d, seed, color, secondary]);
  useEffect(
    () => () => {
      built.material.dispose();
      built.peaks.forEach((peak) => peak.geometry.dispose());
    },
    [built],
  );

  return (
    <group>
      {built.peaks.map((peak, index) => (
        <mesh
          key={index}
          geometry={peak.geometry}
          material={built.material}
          position={[peak.x, 0, peak.z]}
          rotation-y={index * 0.7 + seed * 0.01}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
}

function StonePileModel({
  size,
  color,
  secondary,
  seed,
}: {
  size: [number, number, number];
  color: string;
  secondary: string;
  seed: number;
}) {
  const [w, h, d] = size.map((value) => value * CM_TO_WORLD);
  const slate = useMemo(() => {
    const rgb = hexToRgb(color);
    return (rgb.r + rgb.g + rgb.b) / 3 < 110;
  }, [color]);

  const built = useMemo(() => {
    const pieces: { geometry: THREE.BufferGeometry; x: number; y: number; z: number; ry: number }[] = [];
    const rng = seededRandom(seed);
    if (slate) {
      const slabs = [
        { w: w * 0.8, h: h * 0.3, d: d * 0.82, x: 0, z: 0.01 * d },
        { w: w * 0.64, h: h * 0.27, d: d * 0.62, x: 0.05 * w, z: -0.06 * d },
        { w: w * 0.5, h: h * 0.25, d: d * 0.48, x: -0.07 * w, z: 0.06 * d },
        { w: w * 0.34, h: h * 0.4, d: d * 0.36, x: w * 0.26, z: d * 0.06 },
      ];
      let y = 0;
      slabs.forEach((slab, index) => {
        const geometry = makeRockGeometry(slab.w, slab.h, slab.d, seed + index * 19, {
          color,
          secondaryColor: secondary,
          roughness: 0.14,
          detail: 1,
          flatten: 0.25,
        });
        pieces.push({ geometry, x: slab.x, y, z: slab.z, ry: (rng() - 0.5) * 0.35 });
        y += slab.h * 0.72;
      });
      // Extra upright shard
      pieces.push({
        geometry: makeRockGeometry(w * 0.2, h * 0.62, d * 0.22, seed + 91, {
          color,
          secondaryColor: secondary,
          roughness: 0.16,
          detail: 1,
          flatten: 0.25,
        }),
        x: -w * 0.27,
        y: 0,
        z: d * 0.08,
        ry: 0.4,
      });
    } else {
      const stones = [
        { x: -0.24, z: 0.04, w: 0.42, h: 0.6, d: 0.4 },
        { x: 0.16, z: 0.08, w: 0.4, h: 0.84, d: 0.38 },
        { x: -0.02, z: -0.2, w: 0.34, h: 0.6, d: 0.3 },
        { x: 0.3, z: -0.16, w: 0.28, h: 0.46, d: 0.26 },
        { x: -0.32, z: -0.2, w: 0.25, h: 0.38, d: 0.24 },
        { x: -0.04, z: 0.28, w: 0.32, h: 0.4, d: 0.28 },
        { x: 0.34, z: 0.28, w: 0.22, h: 0.3, d: 0.2 },
      ];
      stones.forEach((stone, index) => {
        pieces.push({
          geometry: makeRockGeometry(stone.w * w, stone.h * h, stone.d * d, seed + index * 23, {
            color,
            secondaryColor: secondary,
            roughness: 0.16,
            detail: 1,
            flatten: 0.35,
          }),
          x: stone.x * w,
          y: 0,
          z: stone.z * d,
          ry: (rng() - 0.5) * 1.4,
        });
      });
    }
    const material = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: slate ? 0.68 : 0.82,
      metalness: 0.02,
      flatShading: true,
    });
    return { pieces, material };
  }, [w, h, d, seed, color, secondary, slate]);
  useEffect(
    () => () => {
      built.material.dispose();
      built.pieces.forEach((piece) => piece.geometry.dispose());
    },
    [built],
  );

  return (
    <group>
      {built.pieces.map((piece, index) => (
        <mesh
          key={index}
          geometry={piece.geometry}
          material={built.material}
          position={[piece.x, piece.y, piece.z]}
          rotation-y={piece.ry}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Plants                                                              */
/* ------------------------------------------------------------------ */

function StemPlant({
  size,
  color,
  secondary,
  seed,
  variant,
}: {
  size: [number, number, number];
  color: string;
  secondary: string;
  seed: number;
  variant: string;
}) {
  const [w, h, d] = size.map((value) => value * CM_TO_WORLD);
  const built = useMemo(() => {
    const rng = seededRandom(seed);
    const feathery = variant.includes('cabomba');
    const roundLeaf = variant.includes('ludwigia');
    const stems: THREE.TubeGeometry[] = [];
    const transforms: THREE.Matrix4[] = [];
    const colors: THREE.Color[] = [];
    const stemCount = 6;

    for (let s = 0; s < stemCount; s += 1) {
      const base = new THREE.Vector3((rng() - 0.5) * w * 0.5, 0.01, (rng() - 0.5) * d * 0.46);
      const height = h * (0.74 + rng() * 0.25);
      const leanX = (rng() - 0.5) * w * 0.28;
      const leanZ = (rng() - 0.5) * d * 0.3;
      const curve = new THREE.CatmullRomCurve3(
        [
          base,
          base.clone().add(new THREE.Vector3(leanX * 0.25, height * 0.3, leanZ * 0.25)),
          base.clone().add(new THREE.Vector3(leanX * 0.62, height * 0.64, leanZ * 0.58)),
          base.clone().add(new THREE.Vector3(leanX, height, leanZ)),
        ],
        false,
        'catmullrom',
        0.5,
      );
      stems.push(new THREE.TubeGeometry(curve, 12, feathery ? 0.018 : 0.024, 5, false));

      const leafCount = feathery ? 15 : 11;
      for (let k = 0; k < leafCount; k += 1) {
        const t = 0.2 + (k / Math.max(1, leafCount - 1)) * 0.8;
        const point = curve.getPoint(t);
        const angle = k * 2.399 + s * 1.7 + rng() * 0.35;
        const outward = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
        const tilt = 0.22 + rng() * 0.42 + (t > 0.85 ? 0.22 : 0);
        const dir = new THREE.Vector3(outward.x * 0.9, tilt, outward.z * 0.9).normalize();
        const length = w * (feathery ? 0.14 : 0.2) * (t > 0.9 ? 0.72 : 1) * (0.8 + rng() * 0.35);
        const width = length * (roundLeaf ? 0.52 : feathery ? 0.2 : 0.36);
        const center = point.clone().addScaledVector(dir, length * 0.92);
        transforms.push(leafMatrix(center, dir, [length, 0.032, width]));
        colors.push(new THREE.Color(mixHex(color, secondary, clamp(0.12 + rng() * 0.78 + (t > 0.82 ? 0.1 : 0), 0, 1))));
      }
    }
    const leafGeometry = new THREE.SphereGeometry(1, 6, 4);
    const leafMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.58,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    return { stems, transforms, colors, leafGeometry, leafMaterial };
  }, [w, h, d, seed, color, secondary, variant]);

  useEffect(
    () => () => {
      built.stems.forEach((stem) => stem.dispose());
      built.leafGeometry.dispose();
      built.leafMaterial.dispose();
    },
    [built],
  );

  return (
    <group>
      {built.stems.map((geometry, index) => (
        <mesh key={index} geometry={geometry} castShadow>
          <meshStandardMaterial
            color={index % 2 === 0 ? color : darken(color, 0.1)}
            roughness={0.68}
          />
        </mesh>
      ))}
      <Instances
        geometry={built.leafGeometry}
        material={built.leafMaterial}
        transforms={built.transforms}
        colors={built.colors}
      />
    </group>
  );
}

function CarpetPlant({
  size,
  color,
  secondary,
  seed,
  variant,
}: {
  size: [number, number, number];
  color: string;
  secondary: string;
  seed: number;
  variant: string;
}) {
  const [w, h, d] = size.map((value) => value * CM_TO_WORLD);
  const built = useMemo(() => {
    const rng = seededRandom(seed);
    const grass = variant.includes('hairgrass');
    const transforms: THREE.Matrix4[] = [];
    const colors: THREE.Color[] = [];
    const count = 136;
    for (let i = 0; i < count; i += 1) {
      const angle = rng() * Math.PI * 2;
      const radius = Math.sqrt(rng());
      const x = Math.cos(angle) * radius * w * 0.46;
      const z = Math.sin(angle) * radius * d * 0.46;
      if (grass) {
        const height = h * (0.45 + rng() * 0.55);
        const width = w * (0.014 + rng() * 0.012);
        transforms.push(
          yawMatrix(x, height / 2, z, rng() * Math.PI * 2, [width, height, width * 0.7], (rng() - 0.5) * 0.55, (rng() - 0.5) * 0.55),
        );
      } else {
        const leafW = w * (0.03 + rng() * 0.022);
        const leafH = h * (0.28 + rng() * 0.34);
        transforms.push(
          yawMatrix(x, leafH * 0.85, z, rng() * Math.PI * 2, [leafW, leafH, leafW * 0.92], (rng() - 0.5) * 0.65, (rng() - 0.5) * 0.65),
        );
      }
      colors.push(new THREE.Color(mixHex(color, secondary, clamp(rng() * 0.9 + (rng() > 0.82 ? 0.1 : 0), 0, 1))));
    }
    const geometry = grass ? new THREE.ConeGeometry(1, 1, 4) : new THREE.SphereGeometry(1, 5, 3);
    const material = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.7,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    return { geometry, material, transforms, colors };
  }, [w, h, d, seed, color, secondary, variant]);

  useEffect(
    () => () => {
      built.geometry.dispose();
      built.material.dispose();
    },
    [built],
  );

  return <Instances geometry={built.geometry} material={built.material} transforms={built.transforms} colors={built.colors} />;
}

function MossPlant({
  size,
  color,
  secondary,
  seed,
  ball,
}: {
  size: [number, number, number];
  color: string;
  secondary: string;
  seed: number;
  ball: boolean;
}) {
  const [w, h, d] = size.map((value) => value * CM_TO_WORLD);
  const built = useMemo(() => {
    const rng = seededRandom(seed);
    const transforms: THREE.Matrix4[] = [];
    const colors: THREE.Color[] = [];
    const count = ball ? 100 : 132;
    for (let i = 0; i < count; i += 1) {
      let x: number;
      let y: number;
      let z: number;
      let blob: number;
      if (ball) {
        const u = rng() * 2 - 1;
        const theta = rng() * Math.PI * 2;
        const r = Math.cbrt(rng()) * 0.88;
        const horizontal = Math.sqrt(Math.max(0, 1 - u * u));
        blob = w * (0.1 + rng() * 0.075);
        x = Math.cos(theta) * horizontal * r * w * 0.4;
        z = Math.sin(theta) * horizontal * r * d * 0.4;
        y = h * 0.5 + u * r * h * 0.4;
        y = clamp(y, blob * 0.35, Math.max(blob * 0.35, h - blob * 0.72));
      } else {
        x = (rng() - 0.5) * w * 0.9;
        z = (rng() - 0.5) * d * 0.9;
        const rho = Math.min(1, Math.hypot(x / (w * 0.5), z / (d * 0.5)));
        const mound = h * 0.52 * (1 - rho * rho);
        blob = w * (0.062 + rng() * 0.05);
        y = clamp(mound * (0.25 + rng() * 0.7) + blob * 0.55, blob * 0.4, h - blob * 0.6);
      }
      transforms.push(
        yawMatrix(x, y, z, rng() * Math.PI * 2, [blob * (0.9 + rng() * 0.2), blob * 0.82, blob], rng() * 1.5, rng() * 1.5),
      );
      colors.push(new THREE.Color(mixHex(darken(color, 0.08), secondary, clamp(0.1 + rng() * 0.8, 0, 1))));
    }
    const geometry = new THREE.IcosahedronGeometry(1, ball ? 1 : 0);
    const material = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.95,
      metalness: 0,
      flatShading: true,
    });
    return { geometry, material, transforms, colors };
  }, [w, h, d, seed, color, secondary, ball]);

  useEffect(
    () => () => {
      built.geometry.dispose();
      built.material.dispose();
    },
    [built],
  );

  return <Instances geometry={built.geometry} material={built.material} transforms={built.transforms} colors={built.colors} />;
}

function FernPlant({
  size,
  color,
  secondary,
  seed,
  broad,
}: {
  size: [number, number, number];
  color: string;
  secondary: string;
  seed: number;
  broad: boolean;
}) {
  const [w, h, d] = size.map((value) => value * CM_TO_WORLD);
  const built = useMemo(() => {
    const rng = seededRandom(seed);
    const frondCount = broad ? 9 : 10;
    const stems: THREE.TubeGeometry[] = [];
    const transforms: THREE.Matrix4[] = [];
    const colors: THREE.Color[] = [];
    for (let f = 0; f < frondCount; f += 1) {
      const angle = (f / frondCount) * Math.PI * 2 + (rng() - 0.5) * 0.45;
      const radial = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const side = new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle));
      const length = w * (0.43 + rng() * 0.07) * (broad ? 0.94 : 1);
      const height = h * (0.66 + rng() * 0.3);
      const base = radial.clone().multiplyScalar(w * 0.04).setY(0.015);
      const curve = new THREE.CatmullRomCurve3(
        [
          base,
          base.clone().addScaledVector(radial, length * 0.2).setY(height * 0.5),
          base.clone().addScaledVector(radial, length * 0.55).setY(height * 0.93),
          base.clone().addScaledVector(radial, length * 0.86).setY(height * 0.78),
          base.clone().addScaledVector(radial, length).setY(height * (broad ? 0.5 : 0.4)),
        ],
        false,
        'catmullrom',
        0.5,
      );
      stems.push(new THREE.TubeGeometry(curve, 16, broad ? 0.032 : 0.024, 5, false));

      const nodes = broad ? 7 : 9;
      for (let k = 1; k <= nodes; k += 1) {
        const t = 0.16 + (k / nodes) * 0.8;
        const point = curve.getPoint(t);
        const tangent = curve.getTangent(t);
        for (const dirSign of [-1, 1]) {
          const leafLength = w * (broad ? 0.17 : 0.115) * (1 - 0.32 * t) * (0.82 + rng() * 0.32);
          const leafDir = side
            .clone()
            .multiplyScalar(dirSign)
            .addScaledVector(tangent, broad ? 0.75 : 0.55)
            .add(new THREE.Vector3(0, broad ? 0.16 : 0.04, 0))
            .normalize();
          const center = point.clone().addScaledVector(leafDir, leafLength * 0.9);
          transforms.push(leafMatrix(center, leafDir, [leafLength, 0.03, leafLength * (broad ? 0.42 : 0.27)]));
          colors.push(new THREE.Color(mixHex(color, secondary, clamp(0.15 + rng() * 0.72 + t * 0.1, 0, 1))));
        }
      }
    }
    const leafGeometry = new THREE.SphereGeometry(1, 6, 4);
    const leafMaterial = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.6,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    return { stems, transforms, colors, leafGeometry, leafMaterial };
  }, [w, h, d, seed, color, secondary, broad]);

  useEffect(
    () => () => {
      built.stems.forEach((stem) => stem.dispose());
      built.leafGeometry.dispose();
      built.leafMaterial.dispose();
    },
    [built],
  );

  return (
    <group>
      {built.stems.map((geometry, index) => (
        <mesh key={index} geometry={geometry} castShadow>
          <meshStandardMaterial color={index % 2 === 0 ? darken(color, 0.06) : color} roughness={0.68} />
        </mesh>
      ))}
      <Instances
        geometry={built.leafGeometry}
        material={built.leafMaterial}
        transforms={built.transforms}
        colors={built.colors}
      />
    </group>
  );
}

function FloatingPlant({
  size,
  color,
  secondary,
  seed,
}: {
  size: [number, number, number];
  color: string;
  secondary: string;
  seed: number;
}) {
  const [w, h, d] = size.map((value) => value * CM_TO_WORLD);
  const built = useMemo(() => {
    const rng = seededRandom(seed);
    const padTransforms: THREE.Matrix4[] = [];
    const padColors: THREE.Color[] = [];
    const rootTransforms: THREE.Matrix4[] = [];
    const shootTransforms: THREE.Matrix4[] = [];
    const shootColors: THREE.Color[] = [];
    const padCount = 8;
    const rootLenMax = Math.max(0.55, h * 2);

    for (let i = 0; i < padCount; i += 1) {
      const angle = rng() * Math.PI * 2;
      const radius = Math.sqrt(rng()) * 0.82;
      const px = Math.cos(angle) * radius * w * 0.42;
      const pz = Math.sin(angle) * radius * d * 0.42;
      const padRadius = w * (0.09 + rng() * 0.055);
      const y = 0.035 + rng() * 0.025;
      padTransforms.push(yawMatrix(px, y, pz, rng() * Math.PI * 2, [padRadius, 0.026, padRadius * (0.82 + rng() * 0.2)], (rng() - 0.5) * 0.13, (rng() - 0.5) * 0.13));
      padColors.push(new THREE.Color(mixHex(color, secondary, rng() * 0.72)));

      for (let r = 0; r < 3; r += 1) {
        const rootLength = rootLenMax * (0.55 + rng() * 0.65);
        const rx = px + (rng() - 0.5) * padRadius * 1.1;
        const rz = pz + (rng() - 0.5) * padRadius * 1.1;
        rootTransforms.push(yawMatrix(rx, -rootLength / 2, rz, 0, [1, rootLength, 1], (rng() - 0.5) * 0.2, (rng() - 0.5) * 0.2));
      }
    }
    for (let i = 0; i < 12; i += 1) {
      const angle = rng() * Math.PI * 2;
      const radius = Math.sqrt(rng()) * 0.8;
      const x = Math.cos(angle) * radius * w * 0.4;
      const z = Math.sin(angle) * radius * d * 0.4;
      const sy = 0.06 + rng() * 0.1;
      shootTransforms.push(yawMatrix(x, 0.08 + sy * 0.7, z, rng() * Math.PI * 2, [w * 0.03, sy, w * 0.022], (rng() - 0.5) * 0.9, (rng() - 0.5) * 0.9));
      shootColors.push(new THREE.Color(mixHex(secondary, '#e3f1b5', rng() * 0.35)));
    }

    return {
      padGeometry: new THREE.SphereGeometry(1, 10, 5),
      shootGeometry: new THREE.SphereGeometry(1, 6, 4),
      rootGeometry: new THREE.CylinderGeometry(0.008, 0.005, 1, 4),
      padMaterial: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.56, metalness: 0, side: THREE.DoubleSide }),
      rootMaterial: new THREE.MeshStandardMaterial({ color: '#d9d0ac', roughness: 0.8, metalness: 0 }),
      padTransforms,
      padColors,
      shootTransforms,
      shootColors,
      rootTransforms,
    };
  }, [w, h, d, seed, color, secondary]);

  useEffect(
    () => () => {
      built.padGeometry.dispose();
      built.shootGeometry.dispose();
      built.rootGeometry.dispose();
      built.padMaterial.dispose();
      built.rootMaterial.dispose();
    },
    [built],
  );

  return (
    <group>
      <Instances geometry={built.padGeometry} material={built.padMaterial} transforms={built.padTransforms} colors={built.padColors} />
      <Instances geometry={built.shootGeometry} material={built.padMaterial} transforms={built.shootTransforms} colors={built.shootColors} />
      <Instances geometry={built.rootGeometry} material={built.rootMaterial} transforms={built.rootTransforms} castShadow={false} />
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Decor                                                               */
/* ------------------------------------------------------------------ */

function DecorStoneModel({
  size,
  color,
  secondary,
  seed,
}: {
  size: [number, number, number];
  color: string;
  secondary: string;
  seed: number;
}) {
  const [w, h, d] = size.map((value) => value * CM_TO_WORLD);
  const built = useMemo(() => {
    const rgb = hexToRgb(color);
    const dark = (rgb.r + rgb.g + rgb.b) / 3 < 95;
    const material = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: dark ? 0.16 : 0.3,
      metalness: dark ? 0.22 : 0.08,
      flatShading: false,
    });
    const main = makeRockGeometry(w * 0.68, h * 0.98, d * 0.72, seed, {
      color,
      secondaryColor: secondary,
      roughness: 0.075,
      detail: 2,
      smooth: true,
      flatten: 0.7,
    });
    const side = makeRockGeometry(w * 0.38, h * 0.54, d * 0.4, seed + 21, {
      color,
      secondaryColor: secondary,
      roughness: 0.075,
      detail: 2,
      smooth: true,
      flatten: 0.7,
    });
    const small = makeRockGeometry(w * 0.23, h * 0.3, d * 0.24, seed + 43, {
      color,
      secondaryColor: secondary,
      roughness: 0.075,
      detail: 2,
      smooth: true,
      flatten: 0.7,
    });
    return { material, main, side, small };
  }, [w, h, d, seed, color, secondary]);
  useEffect(
    () => () => {
      built.material.dispose();
      built.main.dispose();
      built.side.dispose();
      built.small.dispose();
    },
    [built],
  );

  return (
    <group>
      <mesh geometry={built.main} material={built.material} position={[-w * 0.08, 0, 0]} castShadow receiveShadow />
      <mesh geometry={built.side} material={built.material} position={[w * 0.27, 0, d * 0.1]} rotation-y={0.4} castShadow receiveShadow />
      <mesh geometry={built.small} material={built.material} position={[-w * 0.3, 0, d * 0.2]} rotation-y={1.3} castShadow receiveShadow />
    </group>
  );
}

function CaveModel({
  size,
  color,
  secondary,
  seed,
}: {
  size: [number, number, number];
  color: string;
  secondary: string;
  seed: number;
}) {
  const [w, h, d] = size.map((value) => value * CM_TO_WORLD);
  const built = useMemo(() => {
    const material = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.02,
      flatShading: true,
    });
    const left = makeRockGeometry(w * 0.3, h * 0.88, d * 0.86, seed + 1, { color, secondaryColor: secondary, roughness: 0.2, detail: 1 });
    const right = makeRockGeometry(w * 0.28, h * 0.74, d * 0.82, seed + 2, { color, secondaryColor: secondary, roughness: 0.2, detail: 1 });
    const top = makeRockGeometry(w * 0.74, h * 0.4, d * 0.88, seed + 3, { color, secondaryColor: secondary, roughness: 0.21, detail: 1 });
    const footA = makeRockGeometry(w * 0.18, h * 0.2, d * 0.24, seed + 4, { color, secondaryColor: secondary, roughness: 0.18, detail: 1 });
    const footB = makeRockGeometry(w * 0.14, h * 0.15, d * 0.2, seed + 5, { color, secondaryColor: secondary, roughness: 0.18, detail: 1 });
    return { material, left, right, top, footA, footB };
  }, [w, h, d, seed, color, secondary]);
  useEffect(
    () => () => {
      built.material.dispose();
      built.left.dispose();
      built.right.dispose();
      built.top.dispose();
      built.footA.dispose();
      built.footB.dispose();
    },
    [built],
  );

  return (
    <group>
      <mesh geometry={built.left} material={built.material} position={[-w * 0.29, 0, 0]} rotation-y={0.15} castShadow receiveShadow />
      <mesh geometry={built.right} material={built.material} position={[w * 0.29, 0, 0]} rotation-y={-0.2} castShadow receiveShadow />
      <mesh geometry={built.top} material={built.material} position={[0, h * 0.61, 0]} rotation-y={0.05} castShadow receiveShadow />
      <mesh geometry={built.footA} material={built.material} position={[w * 0.38, 0, d * 0.26]} castShadow receiveShadow />
      <mesh geometry={built.footB} material={built.material} position={[-w * 0.39, 0, d * 0.22]} castShadow receiveShadow />
      {/* Dark hollow inside the arch */}
      <mesh position={[0, h * 0.21, d * 0.42]} scale={[w * 0.15, h * 0.25, 0.03]} rotation-y={Math.PI / 2}>
        <sphereGeometry args={[1, 12, 8]} />
        <meshBasicMaterial color="#03090b" />
      </mesh>
    </group>
  );
}

function VaseModel({
  size,
  color,
  secondary,
}: {
  size: [number, number, number];
  color: string;
  secondary: string;
}) {
  const [w, h] = size.map((value) => value * CM_TO_WORLD);
  const built = useMemo(() => {
    const profile: [number, number][] = [
      [0.16, 0],
      [0.25, 0.03],
      [0.33, 0.11],
      [0.44, 0.29],
      [0.46, 0.45],
      [0.39, 0.6],
      [0.23, 0.72],
      [0.19, 0.82],
      [0.28, 0.885],
      [0.25, 0.92],
      [0.17, 0.88],
    ];
    const points = profile.map(([r, y]) => new THREE.Vector2(r * w, y * h));
    const body = new THREE.LatheGeometry(points, 18);
    const band = new THREE.TorusGeometry(w * 0.425, w * 0.028, 6, 24);
    const handle = new THREE.TorusGeometry(w * 0.16, w * 0.028, 5, 12, Math.PI);
    const top = new THREE.CircleGeometry(w * 0.165, 18);
    return { body, band, handle, top };
  }, [w, h]);
  useEffect(
    () => () => {
      built.body.dispose();
      built.band.dispose();
      built.handle.dispose();
      built.top.dispose();
    },
    [built],
  );

  const bodyMaterial = (
    <meshStandardMaterial color={color} roughness={0.34} metalness={0.08} side={THREE.DoubleSide} />
  );

  return (
    <group>
      <mesh geometry={built.body} castShadow receiveShadow>
        {bodyMaterial}
      </mesh>
      <mesh geometry={built.band} position={[0, h * 0.37, 0]} rotation-x={Math.PI / 2} castShadow>
        <meshStandardMaterial color={secondary} roughness={0.3} metalness={0.25} />
      </mesh>
      <mesh geometry={built.band} position={[0, h * 0.83, 0]} rotation-x={Math.PI / 2} castShadow>
        <meshStandardMaterial color={secondary} roughness={0.3} metalness={0.25} />
      </mesh>
      <mesh geometry={built.handle} position={[w * 0.35, h * 0.64, 0]} rotation-z={-Math.PI / 2} castShadow>
        <meshStandardMaterial color={color} roughness={0.34} metalness={0.08} />
      </mesh>
      <mesh geometry={built.handle} position={[-w * 0.35, h * 0.64, 0]} rotation-z={Math.PI / 2} castShadow>
        <meshStandardMaterial color={color} roughness={0.34} metalness={0.08} />
      </mesh>
      <mesh geometry={built.top} position={[0, h * 0.89, 0]} rotation-x={-Math.PI / 2}>
        <meshStandardMaterial color={darken(color, 0.55)} roughness={0.8} />
      </mesh>
    </group>
  );
}

function PillarModel({
  size,
  color,
  secondary,
  seed,
}: {
  size: [number, number, number];
  color: string;
  secondary: string;
  seed: number;
}) {
  const [w, h, d] = size.map((value) => value * CM_TO_WORLD);
  const chunk = useMemo(
    () => makeRockGeometry(w * 0.26, h * 0.16, d * 0.3, seed + 5, { color, secondaryColor: secondary, roughness: 0.2, detail: 1 }),
    [w, h, d, seed, color, secondary],
  );
  useEffect(() => () => chunk.dispose(), [chunk]);

  const column = (x: number, colHeight: number) => {
    const baseH = 0.07;
    const capH = 0.08;
    const shaftH = Math.max(0.1, colHeight - baseH - capH);
    const radius = w * 0.125;
    return (
      <group position={[x, 0, 0]}>
        <mesh position={[0, baseH / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[radius * 2.9, baseH, radius * 2.9]} />
          <meshStandardMaterial color={secondary} roughness={0.82} />
        </mesh>
        <mesh position={[0, baseH + shaftH / 2, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[radius * 0.92, radius, shaftH, 12]} />
          <meshStandardMaterial color={color} roughness={0.8} flatShading />
        </mesh>
        <mesh position={[0, colHeight - capH / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[radius * 3, capH, radius * 3]} />
          <meshStandardMaterial color={secondary} roughness={0.82} />
        </mesh>
      </group>
    );
  };

  return (
    <group>
      {column(-w * 0.2, h * 0.92)}
      {column(w * 0.22, h * 0.56)}
      <mesh geometry={chunk} position={[w * 0.08, 0, d * 0.16]} rotation-y={0.4} castShadow receiveShadow>
        <meshStandardMaterial color="#ffffff" vertexColors roughness={0.86} flatShading />
      </mesh>
    </group>
  );
}

function OrbModel({
  size,
  color,
  secondary,
}: {
  size: [number, number, number];
  color: string;
  secondary: string;
}) {
  const diameter = size[0] * CM_TO_WORLD;
  const radius = diameter * 0.42;
  return (
    <group>
      <mesh position={[0, 0.03, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[radius * 0.72, radius * 0.82, 0.06, 20]} />
        <meshStandardMaterial color="#12181b" roughness={0.38} metalness={0.65} />
      </mesh>
      <mesh position={[0, 0.07, 0]} rotation-x={Math.PI / 2} castShadow>
        <torusGeometry args={[radius * 0.68, radius * 0.06, 8, 28]} />
        <meshStandardMaterial color="#c8a36a" roughness={0.28} metalness={0.85} />
      </mesh>
      <mesh position={[0, radius + 0.06, 0]} castShadow>
        <sphereGeometry args={[radius, 26, 18]} />
        <meshPhysicalMaterial
          color={color}
          transparent
          opacity={0.46}
          roughness={0.04}
          metalness={0.05}
          clearcoat={1}
          clearcoatRoughness={0.03}
          ior={1.45}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, radius + 0.06, 0]} scale={[0.62, 0.62, 0.62]}>
        <sphereGeometry args={[radius, 16, 12]} />
        <meshStandardMaterial
          color={secondary}
          emissive={color}
          emissiveIntensity={0.9}
          roughness={0.25}
          metalness={0.1}
        />
      </mesh>
      <mesh position={[-radius * 0.35, radius * 1.42, radius * 0.45]} scale={[0.3, 0.18, 0.16]}>
        <sphereGeometry args={[radius, 10, 8]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.55} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Photo cutout                                                         */
/* ------------------------------------------------------------------ */

/** A flat photo standee: an upright cutout with a small base, so it sits on the substrate. */
function PhotoCutout({ item }: { item: CatalogItem }) {
  const asset = usePhotoAssetStore((state) =>
    item.photoId ? state.assets.find((entry) => entry.id === item.photoId) : undefined,
  );
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const image = asset?.image ?? '';

  useEffect(() => {
    setTexture(null);
    if (!image) return;
    let cancelled = false;
    let loaded: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();
    loader.load(
      image,
      (next) => {
        if (cancelled) {
          next.dispose();
          return;
        }
        next.colorSpace = THREE.SRGBColorSpace;
        next.anisotropy = 4;
        next.needsUpdate = true;
        loaded = next;
        setTexture(next);
      },
      undefined,
      () => {
        if (!cancelled) setTexture(null);
      },
    );
    return () => {
      cancelled = true;
      loaded?.dispose();
    };
  }, [image]);

  const width = Math.max(0.2, item.size[0] * CM_TO_WORLD);
  const height = Math.max(0.2, item.size[1] * CM_TO_WORLD);
  const baseRadius = Math.max(0.1, Math.min(width * 0.34, 0.24));
  const baseTop = 0.07;

  return (
    <group>
      {texture ? (
        <mesh position={[0, baseTop + height / 2, 0]} castShadow>
          <planeGeometry args={[width, height]} />
          {/* Unlit so the real photo keeps its own colours under the tank light. */}
          <meshBasicMaterial
            map={texture}
            transparent
            alphaTest={0.08}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      ) : asset || !item.photoId ? (
        <mesh position={[0, baseTop + height / 2, 0]}>
          <planeGeometry args={[width, height]} />
          <meshStandardMaterial color={item.color} roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
      ) : null}
      {/* Small dark base so the cutout does not look like it floats */}
      <mesh position={[0, 0.031, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[baseRadius * 0.82, baseRadius, 0.062, 24]} />
        <meshStandardMaterial color="#241f1b" roughness={0.72} metalness={0.08} />
      </mesh>
      <mesh position={[0, baseTop - 0.008, 0]} receiveShadow>
        <cylinderGeometry args={[baseRadius * 0.7, baseRadius * 0.86, 0.018, 24]} />
        <meshStandardMaterial color="#4d4237" roughness={0.86} metalness={0.04} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Scene item wrapper                                                  */
/* ------------------------------------------------------------------ */

interface SceneItemProps {
  item: CatalogItem;
  placed: PlacedItem;
  baseY: number;
  onPointerDown: (event: ThreeEvent<PointerEvent>, placed: PlacedItem, baseY: number) => void;
  onHover: (hovering: boolean) => void;
}

export function SceneItem({ item, placed, baseY, onPointerDown, onHover }: SceneItemProps) {
  const seed = useMemo(() => {
    let hash = 2166136261;
    const text = `${placed.id}:${item.id}`;
    for (let i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) % 100000;
  }, [placed.id, item.id]);

  const secondary = item.secondaryColor ?? mixHex(item.color, '#ffffff', 0.25);

  let shape: ReactNode = null;
  switch (item.model) {
    case 'driftwood':
      shape = <WoodModel size={item.size} color={item.color} secondary={secondary} seed={seed} slender={false} />;
      break;
    case 'branch':
      shape = <WoodModel size={item.size} color={item.color} secondary={secondary} seed={seed} slender />;
      break;
    case 'rock':
      shape = <RockModel size={item.size} color={item.color} secondary={secondary} seed={seed} />;
      break;
    case 'mountain':
      shape = <MountainModel size={item.size} color={item.color} secondary={secondary} seed={seed} />;
      break;
    case 'stonePile':
      shape = <StonePileModel size={item.size} color={item.color} secondary={secondary} seed={seed} />;
      break;
    case 'stem':
      shape = <StemPlant size={item.size} color={item.color} secondary={secondary} seed={seed} variant={item.id} />;
      break;
    case 'carpet':
      shape = <CarpetPlant size={item.size} color={item.color} secondary={secondary} seed={seed} variant={item.id} />;
      break;
    case 'moss':
      shape = <MossPlant size={item.size} color={item.color} secondary={secondary} seed={seed} ball={item.size[1] > item.size[0] * 0.65} />;
      break;
    case 'fern':
      shape = <FernPlant size={item.size} color={item.color} secondary={secondary} seed={seed} broad={item.id.includes('sword') || item.size[0] > 24} />;
      break;
    case 'floating':
      shape = <FloatingPlant size={item.size} color={item.color} secondary={secondary} seed={seed} />;
      break;
    case 'decorStone':
      shape = <DecorStoneModel size={item.size} color={item.color} secondary={secondary} seed={seed} />;
      break;
    case 'cave':
      shape = <CaveModel size={item.size} color={item.color} secondary={secondary} seed={seed} />;
      break;
    case 'vase':
      shape = <VaseModel size={item.size} color={item.color} secondary={secondary} />;
      break;
    case 'pillar':
      shape = <PillarModel size={item.size} color={item.color} secondary={secondary} seed={seed} />;
      break;
    case 'orb':
      shape = <OrbModel size={item.size} color={item.color} secondary={secondary} />;
      break;
    case 'photo':
      shape = <PhotoCutout item={item} />;
      break;
    default:
      shape = null;
  }

  return (
    <group
      position={[placed.x * CM_TO_WORLD, baseY, placed.z * CM_TO_WORLD]}
      rotation-y={THREE.MathUtils.degToRad(placed.rotation)}
      scale={placed.scale}
      onPointerDown={(event) => onPointerDown(event, placed, baseY)}
      onPointerOver={(event) => {
        event.stopPropagation();
        onHover(true);
      }}
      onPointerOut={() => onHover(false)}
    >
      {shape}
    </group>
  );
}

