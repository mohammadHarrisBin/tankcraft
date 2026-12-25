import { useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { CM_TO_WORLD } from '../../data/catalog';
import { hashString, seededRandom } from '../../lib/color';
import type { Catalog, CatalogItem, Design } from '../../types';
import { makeFinGeometry } from './geometry';
import type { SceneLayout } from './layout';

/* ------------------------------------------------------------------ */
/* Low-poly creature models                                            */
/* ------------------------------------------------------------------ */

function Fin({
  points,
  color,
  opacity = 0.92,
  emissive,
}: {
  points: [number, number][];
  color: string;
  opacity?: number;
  emissive?: string;
}) {
  const geometry = useMemo(() => makeFinGeometry(points), [points]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <mesh geometry={geometry} castShadow>
      <meshStandardMaterial
        color={color}
        emissive={emissive ?? '#000000'}
        emissiveIntensity={emissive ? 0.35 : 0}
        roughness={0.42}
        metalness={0.05}
        side={THREE.DoubleSide}
        transparent={opacity < 1}
        opacity={opacity}
      />
    </mesh>
  );
}

function Eye({ x, y, z, radius }: { x: number; y: number; z: number; radius: number }) {
  return (
    <mesh position={[x, y, z]}>
      <sphereGeometry args={[radius, 6, 5]} />
      <meshStandardMaterial color="#05090b" roughness={0.25} metalness={0.1} />
    </mesh>
  );
}

function FishBody({
  color,
  scale,
  metalness = 0.18,
}: {
  color: string;
  scale: [number, number, number];
  metalness?: number;
}) {
  return (
    <mesh scale={scale} castShadow>
      <sphereGeometry args={[1, 8, 6]} />
      <meshStandardMaterial color={color} roughness={0.36} metalness={metalness} flatShading />
    </mesh>
  );
}

function TetraModel({ item, tailRef }: { item: CatalogItem; tailRef: RefObject<THREE.Group | null> }) {
  const [l, h, d] = item.size.map((v) => v * CM_TO_WORLD);
  const accent = item.accentColor ?? '#ef4e45';
  const secondary = item.secondaryColor ?? '#c3dfe8';
  const eye = Math.max(0.016, l * 0.042);
  return (
    <group>
      <FishBody color={item.color} scale={[l * 0.5, h * 0.48, d * 0.55]} />
      <mesh position={[0, -h * 0.17, 0]} scale={[l * 0.36, h * 0.26, d * 0.5]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color={secondary} roughness={0.3} metalness={0.25} />
      </mesh>
      {/* Red rear stripe */}
      <mesh position={[-l * 0.13, -h * 0.02, 0]} scale={[l * 0.26, h * 0.17, d * 0.6]}>
        <sphereGeometry args={[1, 7, 5]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.35} roughness={0.32} />
      </mesh>
      {/* Blue-green neon line */}
      <mesh position={[l * 0.04, h * 0.1, 0]} scale={[l * 0.36, h * 0.11, d * 0.64]}>
        <sphereGeometry args={[1, 7, 5]} />
        <meshStandardMaterial color={item.color} emissive={item.color} emissiveIntensity={0.45} roughness={0.28} />
      </mesh>
      <Fin points={[[l * 0.08, h * 0.34], [-l * 0.16, h * 0.68], [-l * 0.2, h * 0.32]]} color={secondary} opacity={0.85} />
      <group ref={tailRef} position={[-l * 0.4, 0, 0]}>
        <Fin points={[[0, 0], [-l * 0.26, h * 0.52], [-l * 0.16, 0], [-l * 0.26, -h * 0.52]]} color={secondary} opacity={0.86} />
        <Fin points={[[0, 0], [-l * 0.2, h * 0.22], [-l * 0.12, 0], [-l * 0.2, -h * 0.22]]} color={accent} opacity={0.5} />
      </group>
      <Eye x={l * 0.26} y={h * 0.08} z={d * 0.33} radius={eye} />
      <Eye x={l * 0.26} y={h * 0.08} z={-d * 0.33} radius={eye} />
    </group>
  );
}

function GuppyModel({ item, tailRef }: { item: CatalogItem; tailRef: RefObject<THREE.Group | null> }) {
  const [l, h, d] = item.size.map((v) => v * CM_TO_WORLD);
  const accent = item.accentColor ?? '#ffd36a';
  const secondary = item.secondaryColor ?? '#ffb36b';
  const eye = Math.max(0.016, l * 0.04);
  return (
    <group>
      <FishBody color={item.color} scale={[l * 0.4, h * 0.4, d * 0.6]} />
      <mesh position={[l * 0.02, -h * 0.16, 0]} scale={[l * 0.32, h * 0.22, d * 0.55]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color={secondary} roughness={0.34} metalness={0.2} />
      </mesh>
      <mesh position={[l * 0.1, h * 0.08, 0]} scale={[l * 0.28, h * 0.18, d * 0.63]}>
        <sphereGeometry args={[1, 7, 5]} />
        <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.28} roughness={0.3} />
      </mesh>
      <Fin points={[[l * 0.12, h * 0.3], [-l * 0.06, h * 0.66], [-l * 0.16, h * 0.3]]} color={accent} opacity={0.9} />
      <group ref={tailRef} position={[-l * 0.3, 0, 0]}>
        <Fin
          points={[
            [0, 0],
            [-l * 0.12, h * 0.48],
            [-l * 0.3, h * 1.02],
            [-l * 0.46, h * 0.5],
            [-l * 0.36, 0],
            [-l * 0.46, -h * 0.5],
            [-l * 0.3, -h * 1.02],
            [-l * 0.12, -h * 0.48],
          ]}
          color={accent}
          opacity={0.86}
        />
        <Fin points={[[0, 0], [-l * 0.2, h * 0.5], [-l * 0.3, 0], [-l * 0.2, -h * 0.5]]} color={secondary} opacity={0.55} />
      </group>
      <Eye x={l * 0.28} y={h * 0.1} z={d * 0.35} radius={eye} />
      <Eye x={l * 0.28} y={h * 0.1} z={-d * 0.35} radius={eye} />
    </group>
  );
}

function GouramiModel({ item, tailRef }: { item: CatalogItem; tailRef: RefObject<THREE.Group | null> }) {
  const [l, h, d] = item.size.map((v) => v * CM_TO_WORLD);
  const accent = item.accentColor ?? '#b3412e';
  const secondary = item.secondaryColor ?? '#f5cf8a';
  const eye = Math.max(0.018, l * 0.036);
  return (
    <group>
      <FishBody color={item.color} scale={[l * 0.48, h * 0.46, d * 0.6]} />
      <mesh position={[l * 0.08, -h * 0.19, 0]} scale={[l * 0.3, h * 0.2, d * 0.56]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color={secondary} roughness={0.34} metalness={0.18} />
      </mesh>
      <Fin points={[[l * 0.18, -h * 0.26], [-l * 0.2, -h * 0.74], [-l * 0.42, -h * 0.32], [-l * 0.36, -h * 0.22]]} color={accent} opacity={0.9} />
      <Fin points={[[l * 0.12, h * 0.32], [-l * 0.14, h * 0.56], [-l * 0.22, h * 0.3]]} color={secondary} opacity={0.85} />
      <group ref={tailRef} position={[-l * 0.42, 0, 0]}>
        <Fin points={[[0, 0], [-l * 0.24, h * 0.4], [-l * 0.18, 0], [-l * 0.24, -h * 0.4]]} color={secondary} opacity={0.86} />
        <Fin points={[[0, 0], [-l * 0.16, h * 0.22], [-l * 0.11, 0], [-l * 0.16, -h * 0.22]]} color={accent} opacity={0.5} />
      </group>
      {/* Thread-like pelvic fins */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[l * 0.18, -h * 0.54, side * d * 0.16]} rotation-z={0.28}>
          <cylinderGeometry args={[0.008, 0.003, h * 0.56, 4]} />
          <meshStandardMaterial color={accent} roughness={0.4} />
        </mesh>
      ))}
      <Eye x={l * 0.27} y={h * 0.1} z={d * 0.34} radius={eye} />
      <Eye x={l * 0.27} y={h * 0.1} z={-d * 0.34} radius={eye} />
    </group>
  );
}

function AngelfishModel({ item, tailRef }: { item: CatalogItem; tailRef: RefObject<THREE.Group | null> }) {
  const [l, h, d] = item.size.map((v) => v * CM_TO_WORLD);
  const accent = item.accentColor ?? '#3a454d';
  const secondary = item.secondaryColor ?? '#f1e7c8';
  const eye = Math.max(0.024, l * 0.05);
  return (
    <group>
      <FishBody color={item.color} scale={[l * 0.44, h * 0.36, d * 0.56]} metalness={0.25} />
      {/* Dark vertical bands */}
      {[-0.08, 0.1].map((x) => (
        <mesh key={x} position={[l * x, 0, 0]} scale={[l * 0.055, h * 0.35, d * 0.59]}>
          <sphereGeometry args={[1, 7, 5]} />
          <meshStandardMaterial color={accent} roughness={0.38} metalness={0.1} />
        </mesh>
      ))}
      <mesh position={[-l * 0.02, h * 0.08, 0]} scale={[l * 0.18, h * 0.16, d * 0.61]}>
        <sphereGeometry args={[1, 7, 5]} />
        <meshStandardMaterial color={secondary} roughness={0.36} metalness={0.2} />
      </mesh>
      {/* Tall dorsal and anal fins make the classic angel silhouette */}
      <Fin points={[[l * 0.15, h * 0.32], [-l * 0.05, h * 0.66], [-l * 0.32, h * 0.56], [-l * 0.22, h * 0.28]]} color={secondary} opacity={0.85} />
      <Fin points={[[l * 0.08, -h * 0.3], [-l * 0.32, -h * 0.62], [-l * 0.2, -h * 0.27]]} color={secondary} opacity={0.85} />
      <group ref={tailRef} position={[-l * 0.35, 0, 0]}>
        <Fin points={[[0, 0], [-l * 0.14, h * 0.24], [-l * 0.26, h * 0.1], [-l * 0.16, 0], [-l * 0.26, -h * 0.1], [-l * 0.14, -h * 0.24]]} color={secondary} opacity={0.84} />
      </group>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[l * 0.16, -h * 0.46, side * d * 0.16]} rotation-z={0.18} rotation-x={side * 0.18}>
          <cylinderGeometry args={[0.011, 0.003, h * 0.5, 4]} />
          <meshStandardMaterial color={secondary} roughness={0.4} />
        </mesh>
      ))}
      <Eye x={l * 0.24} y={h * 0.07} z={d * 0.31} radius={eye} />
      <Eye x={l * 0.24} y={h * 0.07} z={-d * 0.31} radius={eye} />
    </group>
  );
}

function OtocinclusModel({ item, tailRef }: { item: CatalogItem; tailRef: RefObject<THREE.Group | null> }) {
  const [l, h, d] = item.size.map((v) => v * CM_TO_WORLD);
  const accent = item.accentColor ?? '#ded4bf';
  const secondary = item.secondaryColor ?? '#403c35';
  const eye = Math.max(0.016, l * 0.045);
  return (
    <group>
      <FishBody color={item.color} scale={[l * 0.5, h * 0.42, d * 0.62]} metalness={0.1} />
      <mesh position={[l * 0.03, -h * 0.16, 0]} scale={[l * 0.38, h * 0.16, d * 0.64]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color={accent} roughness={0.4} metalness={0.08} />
      </mesh>
      <mesh position={[-l * 0.2, h * 0.1, 0]} scale={[l * 0.18, h * 0.22, d * 0.63]}>
        <sphereGeometry args={[1, 7, 5]} />
        <meshStandardMaterial color={secondary} roughness={0.4} />
      </mesh>
      <mesh position={[l * 0.44, -h * 0.1, 0]} rotation-z={-Math.PI / 2}>
        <cylinderGeometry args={[h * 0.18, h * 0.26, l * 0.12, 8]} />
        <meshStandardMaterial color={secondary} roughness={0.5} />
      </mesh>
      {/* Side pectoral fins */}
      {[-1, 1].map((side) => (
        <group key={side} position={[l * 0.16, -h * 0.16, side * d * 0.36]} rotation-x={side * 1.15}>
          <Fin points={[[0, 0], [-l * 0.2, -h * 0.06], [-l * 0.12, -h * 0.34]]} color={secondary} opacity={0.8} />
        </group>
      ))}
      <Fin points={[[l * 0.08, h * 0.32], [-l * 0.08, h * 0.62], [-l * 0.2, h * 0.3]]} color={secondary} opacity={0.8} />
      <group ref={tailRef} position={[-l * 0.42, 0, 0]}>
        <Fin points={[[0, 0], [-l * 0.22, h * 0.44], [-l * 0.16, 0], [-l * 0.22, -h * 0.44]]} color={accent} opacity={0.78} />
        <Fin points={[[0, 0], [-l * 0.14, h * 0.2], [-l * 0.1, 0], [-l * 0.14, -h * 0.2]]} color={secondary} opacity={0.6} />
      </group>
      <Eye x={l * 0.28} y={h * 0.1} z={d * 0.33} radius={eye} />
      <Eye x={l * 0.28} y={h * 0.1} z={-d * 0.33} radius={eye} />
    </group>
  );
}

function ShrimpModel({ item, tailRef }: { item: CatalogItem; tailRef: RefObject<THREE.Group | null> }) {
  const [l, h, d] = item.size.map((v) => v * CM_TO_WORLD);
  const accent = item.accentColor ?? '#ff9b86';
  const secondary = item.secondaryColor ?? '#f1b6a5';
  const legColor = '#8f2c28';
  return (
    <group>
      <FishBody color={item.color} scale={[l * 0.2, h * 0.33, d * 0.42]} metalness={0.06} />
      <mesh position={[l * 0.02, 0, 0]} scale={[l * 0.24, h * 0.37, d * 0.44]} castShadow>
        <sphereGeometry args={[1, 7, 5]} />
        <meshStandardMaterial color={item.color} roughness={0.4} metalness={0.06} flatShading />
      </mesh>
      <mesh position={[-l * 0.2, h * 0.03, 0]} rotation-z={0.35} scale={[l * 0.23, h * 0.34, d * 0.42]} castShadow>
        <sphereGeometry args={[1, 7, 5]} />
        <meshStandardMaterial color={item.color} roughness={0.4} metalness={0.06} flatShading />
      </mesh>
      {/* Pale stripe along the back */}
      <mesh position={[l * 0.02, h * 0.2, 0]} scale={[l * 0.2, h * 0.08, d * 0.36]}>
        <sphereGeometry args={[1, 6, 4]} />
        <meshStandardMaterial color={accent} roughness={0.4} />
      </mesh>
      {/* Little legs */}
      {[0.18, 0.08, -0.02, -0.12].map((x) => (
        <mesh key={x} position={[l * x, -h * 0.42, 0]} rotation-z={0.35}>
          <cylinderGeometry args={[0.008, 0.005, h * 0.42, 4]} />
          <meshStandardMaterial color={legColor} roughness={0.5} />
        </mesh>
      ))}
      {/* Antennae */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[l * 0.52, h * 0.08, side * l * 0.07]} rotation-z={-Math.PI / 2} rotation-y={side * 0.22}>
          <cylinderGeometry args={[0.007, 0.003, l * 0.46, 4]} />
          <meshStandardMaterial color={accent} roughness={0.4} />
        </mesh>
      ))}
      <group ref={tailRef} position={[-l * 0.34, 0.02, 0]}>
        <Fin points={[[0, 0], [-l * 0.22, h * 0.34], [-l * 0.14, 0], [-l * 0.22, -h * 0.34]]} color={accent} opacity={0.86} />
        <Fin points={[[0, 0], [-l * 0.16, h * 0.1], [-l * 0.12, 0], [-l * 0.16, -h * 0.1]]} color={secondary} opacity={0.6} />
      </group>
      <Eye x={l * 0.3} y={h * 0.15} z={d * 0.25} radius={Math.max(0.012, l * 0.04)} />
      <Eye x={l * 0.3} y={h * 0.15} z={-d * 0.25} radius={Math.max(0.012, l * 0.04)} />
    </group>
  );
}

function SnailModel({ item, tailRef }: { item: CatalogItem; tailRef: RefObject<THREE.Group | null> }) {
  const [l, h, d] = item.size.map((v) => v * CM_TO_WORLD);
  const accent = item.accentColor ?? '#d8b169';
  const foot = item.secondaryColor ?? '#3f3a33';
  const shellRadius = Math.min(l, d) * 0.27;
  return (
    <group>
      {/* Foot and head */}
      <mesh position={[l * 0.04, h * 0.12, 0]} scale={[l * 0.42, h * 0.13, d * 0.32]} castShadow>
        <sphereGeometry args={[1, 8, 5]} />
        <meshStandardMaterial color={foot} roughness={0.55} metalness={0.05} flatShading />
      </mesh>
      <mesh position={[l * 0.3, h * 0.22, 0]} scale={[l * 0.15, h * 0.16, d * 0.24]} castShadow>
        <sphereGeometry args={[1, 7, 5]} />
        <meshStandardMaterial color={foot} roughness={0.55} flatShading />
      </mesh>
      {/* Tentacles */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[l * 0.42, h * 0.38, side * d * 0.1]} rotation-z={-0.85} rotation-x={side * 0.22}>
          <cylinderGeometry args={[0.008, 0.004, l * 0.32, 4]} />
          <meshStandardMaterial color={accent} roughness={0.45} />
        </mesh>
      ))}
      {/* Spiral shell, built from two low-poly rings */}
      <group position={[0, h * 0.5, 0]} rotation-z={0.28}>
        <mesh scale={[1, 0.86, 1]} castShadow>
          <torusGeometry args={[shellRadius, shellRadius * 0.6, 7, 14, Math.PI * 1.72]} />
          <meshStandardMaterial color={item.color} roughness={0.42} metalness={0.16} flatShading />
        </mesh>
        <group ref={tailRef}>
          <mesh position={[shellRadius * 0.12, shellRadius * 0.06, d * 0.01]}>
            <torusGeometry args={[shellRadius * 0.36, shellRadius * 0.22, 6, 10, Math.PI * 1.7]} />
            <meshStandardMaterial color={accent} roughness={0.42} metalness={0.2} flatShading />
          </mesh>
        </group>
      </group>
      <Eye x={l * 0.38} y={h * 0.3} z={d * 0.13} radius={Math.max(0.01, l * 0.035)} />
      <Eye x={l * 0.38} y={h * 0.3} z={-d * 0.13} radius={Math.max(0.01, l * 0.035)} />
    </group>
  );
}

function CreatureModel({ item, tailRef }: { item: CatalogItem; tailRef: RefObject<THREE.Group | null> }) {
  switch (item.model) {
    case 'tetra':
      return <TetraModel item={item} tailRef={tailRef} />;
    case 'guppy':
      return <GuppyModel item={item} tailRef={tailRef} />;
    case 'gourami':
      return <GouramiModel item={item} tailRef={tailRef} />;
    case 'angelfish':
      return <AngelfishModel item={item} tailRef={tailRef} />;
    case 'otocinclus':
      return <OtocinclusModel item={item} tailRef={tailRef} />;
    case 'shrimp':
      return <ShrimpModel item={item} tailRef={tailRef} />;
    case 'snail':
      return <SnailModel item={item} tailRef={tailRef} />;
    default:
      return <TetraModel item={item} tailRef={tailRef} />;
  }
}

/* ------------------------------------------------------------------ */
/* Animated swimmer                                                    */
/* ------------------------------------------------------------------ */

const SPECIES_SPEED: Record<string, number> = {
  tetra: 0.62,
  guppy: 0.48,
  gourami: 0.38,
  angelfish: 0.32,
  shrimp: 0.36,
  snail: 0.13,
  otocinclus: 0.26,
};

const SPECIES_LAYER: Record<string, number> = {
  tetra: 0.52,
  guppy: 0.7,
  gourami: 0.5,
  angelfish: 0.4,
};

const TAU = Math.PI * 2;

function Swimmer({
  item,
  index,
  crew,
  layout,
}: {
  item: CatalogItem;
  index: number;
  crew: boolean;
  layout: SceneLayout;
}) {
  const outerRef = useRef<THREE.Group>(null);
  const modelRef = useRef<THREE.Group>(null);
  const tailRef = useRef<THREE.Group>(null);

  const params = useMemo(() => {
    const rng = seededRandom(hashString(`${item.id}:${item.model}:${index}:${crew ? 'crew' : 'fish'}`));
    return {
      phase: rng() * TAU,
      direction: rng() > 0.5 ? 1 : -1,
      radiusX: 0.4 + rng() * 0.5,
      radiusZ: 0.38 + rng() * 0.52,
      depthBias: rng(),
      yPhase: rng() * TAU,
      yAmp: 0.075 + rng() * 0.075,
      speedMul: 0.82 + rng() * 0.36,
      rollPhase: rng() * TAU,
    };
  }, [item.id, item.model, index, crew]);

  const dims = useMemo(() => {
    const liveScale = Math.min(1.2, Math.max(0.65, (layout.th - 0.35) / 3.0));
    const rawW = item.size[0] * CM_TO_WORLD;
    const rawH = item.size[1] * CM_TO_WORLD;
    const rawD = item.size[2] * CM_TO_WORLD;
    // Big fins should not push the body out of the water.
    const bodyH = crew ? rawH * 0.5 : item.model === 'angelfish' ? rawH * 0.45 : rawH * 0.62;
    const halfX = Math.max(0.2, layout.tw / 2 - Math.max(0.3, rawW * liveScale * 0.72));
    const halfZ = Math.max(0.14, layout.td / 2 - Math.max(0.24, rawD * liveScale * 1.1 + 0.14));
    const bodyHalf = bodyH * liveScale * 0.5;
    const lowCenter = crew
      ? layout.substrateTopY + Math.min(0.12, 0.07 * liveScale) + bodyHalf
      : layout.substrateTopY + 0.24 + bodyHalf;
    const highCenter = Math.max(lowCenter + 0.05, layout.waterY - 0.12 - bodyHalf);
    const span = highCenter - lowCenter;
    const layer = crew
      ? Math.min(0.16, 0.02 + params.depthBias * 0.1)
      : Math.min(0.9, Math.max(0.08, (SPECIES_LAYER[item.model] ?? 0.5) + (params.depthBias - 0.5) * 0.24));
    const centerY = lowCenter + span * layer;
    const ampY = crew ? Math.min(0.05, span * 0.12 + 0.012) : Math.min(span * 0.18, 0.07 + params.yAmp * 0.7);
    return {
      liveScale,
      ax: halfX * (0.36 + params.radiusX * 0.56),
      az: halfZ * (0.38 + params.radiusZ * 0.54),
      centerY,
      ampY,
      lowCenter,
      highCenter,
      speed: (SPECIES_SPEED[item.model] ?? 0.4) * params.speedMul,
    };
  }, [item.size, item.model, layout.tw, layout.td, layout.th, layout.substrateTopY, layout.waterY, crew, params]);

  useFrame(({ clock }) => {
    const outer = outerRef.current;
    const model = modelRef.current;
    if (!outer || !model) return;
    const time = clock.elapsedTime;
    const t = time * dims.speed * params.direction + params.phase;
    const { ax, az, centerY, ampY, lowCenter, highCenter, speed } = dims;

    const x = Math.sin(t) * ax + Math.sin(t * 0.47 + params.yPhase) * ax * 0.18;
    const z = Math.sin(t * 1.618 + params.yPhase) * az;
    const y = Math.min(highCenter, Math.max(lowCenter, centerY + Math.sin(t * 0.73 + params.rollPhase) * ampY));

    // Derivatives with respect to t, for heading and a gentle pitch.
    const dx = Math.cos(t) * ax + Math.cos(t * 0.47 + params.yPhase) * ax * 0.18 * 0.47;
    const dz = Math.cos(t * 1.618 + params.yPhase) * az * 1.618;
    const dy = Math.cos(t * 0.73 + params.rollPhase) * ampY * 0.73;
    const dir = params.direction;
    const heading = Math.atan2(-dz * dir, dx * dir);
    const horizontal = Math.hypot(dx, dz) * speed + 0.001;
    const pitch = Math.atan2(dy * dir, horizontal) * (crew ? 0.2 : 0.5);

    outer.position.set(x, y, z);
    outer.rotation.y = heading;
    model.rotation.z = pitch;
    model.rotation.x = Math.sin(time * dims.speed * 1.3 + params.phase) * (crew ? 0.02 : 0.07);

    if (tailRef.current) {
      const wiggle = Math.sin(time * (crew ? 4.2 : 8.5) + params.phase * 2.1);
      tailRef.current.rotation.y = wiggle * (crew ? 0.26 : 0.42);
    }
  });

  return (
    <group ref={outerRef} scale={dims.liveScale}>
      <group ref={modelRef}>
        <CreatureModel item={item} tailRef={tailRef} />
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Livestock list                                                      */
/* ------------------------------------------------------------------ */

export function Livestock({
  design,
  catalog,
  layout,
}: {
  design: Design;
  catalog: Catalog;
  layout: SceneLayout;
}) {
  const renderGroup = (crew: boolean) =>
    catalog.items.flatMap((item) => {
      if (crew ? item.category !== 'crew' : item.category !== 'fish') return [];
      const counts = crew ? design.crew : design.fish;
      const count = Math.min(30, Math.max(0, Math.floor(counts[item.id] ?? 0)));
      return Array.from({ length: count }, (_, index) => (
        <Swimmer key={`${item.id}:${index}`} item={item} index={index} crew={crew} layout={layout} />
      ));
    });

  return (
    <group>
      {design.showFish && renderGroup(false)}
      {design.showCrew && renderGroup(true)}
    </group>
  );
}
