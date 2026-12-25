import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getBackground } from '../../data/catalog';
import type { Catalog, Design } from '../../types';
import { darken } from '../../lib/color';
import { makeSubstrateTexture, makeWoodTexture } from './geometry';
import type { SceneLayout } from './layout';

interface TankModelProps {
  design: Design;
  catalog: Catalog;
  layout: SceneLayout;
}

function WaterSurface({ width, depth, y }: { width: number; depth: number; y: number }) {
  const geometry = useMemo(() => new THREE.PlaneGeometry(width, depth, 22, 12), [width, depth]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const position = geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      const yLocal = position.getY(i);
      const wave =
        Math.sin(x * 1.9 + t * 0.85) * 0.011 +
        Math.cos(yLocal * 2.4 + t * 0.65) * 0.009 +
        Math.sin((x + yLocal) * 3.1 - t * 0.5) * 0.004;
      position.setZ(i, wave);
    }
    position.needsUpdate = true;
  });

  return (
    <mesh geometry={geometry} position={[0, y, 0]} rotation-x={-Math.PI / 2} renderOrder={6}>
      <meshPhysicalMaterial
        color="#86dcec"
        transparent
        opacity={0.2}
        roughness={0.06}
        metalness={0.25}
        clearcoat={1}
        clearcoatRoughness={0.04}
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

function Cabinet({ layout, woodTexture }: { layout: SceneLayout; woodTexture: THREE.Texture | null }) {
  const { tw, td, supportH } = layout;
  const bodyW = tw + 0.12;
  const bodyD = td + 0.12;
  const bodyH = supportH - 0.14;
  const bodyCenter = 0.06 + bodyH / 2;
  const frontZ = bodyD / 2;
  const doorH = bodyH - 0.2;
  const gap = 0.035;
  const margin = 0.075;
  const doorW = (bodyW - margin * 2 - gap) / 2;
  const doorX = doorW / 2 + gap / 2;

  return (
    <group>
      {/* Body */}
      <mesh position={[0, bodyCenter, 0]} castShadow receiveShadow>
        <boxGeometry args={[bodyW, bodyH, bodyD]} />
        <meshStandardMaterial
          color={woodTexture ? '#ffffff' : '#3a281f'}
          map={woodTexture ?? undefined}
          roughness={0.58}
          metalness={0.04}
        />
      </mesh>
      {/* Top slab */}
      <mesh position={[0, supportH - 0.035, 0]} castShadow receiveShadow>
        <boxGeometry args={[tw + 0.2, 0.07, td + 0.2]} />
        <meshStandardMaterial color="#2b1d16" roughness={0.45} metalness={0.06} />
      </mesh>
      {/* Shadow gap behind the doors */}
      <mesh position={[0, bodyCenter, frontZ + 0.008]}>
        <boxGeometry args={[bodyW - 0.07, doorH + 0.07, 0.02]} />
        <meshStandardMaterial color="#130d0a" roughness={0.8} />
      </mesh>
      {/* Two soft-close doors */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * doorX, bodyCenter, frontZ + 0.028]} castShadow receiveShadow>
            <boxGeometry args={[doorW, doorH, 0.032]} />
            <meshStandardMaterial
              color={woodTexture ? '#f4ebe2' : '#4a3327'}
              map={woodTexture ?? undefined}
              roughness={0.44}
              metalness={0.05}
            />
          </mesh>
          {/* Slim brass handle near the centre seam */}
          <mesh position={[side * 0.085, bodyCenter + doorH * 0.24, frontZ + 0.07]} castShadow>
            <boxGeometry args={[0.026, Math.min(0.42, doorH * 0.2), 0.034]} />
            <meshStandardMaterial color="#c8a36a" roughness={0.28} metalness={0.85} />
          </mesh>
          <mesh position={[side * 0.085, bodyCenter + doorH * 0.24 + Math.min(0.21, doorH * 0.1), frontZ + 0.054]}>
            <boxGeometry args={[0.05, 0.035, 0.03]} />
            <meshStandardMaterial color="#c8a36a" roughness={0.3} metalness={0.85} />
          </mesh>
        </group>
      ))}
      {/* Recessed toe kick */}
      <mesh position={[0, 0.035, bodyD / 2 - 0.06]}>
        <boxGeometry args={[bodyW - 0.14, 0.07, 0.05]} />
        <meshStandardMaterial color="#100c0a" roughness={0.85} />
      </mesh>
    </group>
  );
}

function OpenStand({ layout, woodTexture }: { layout: SceneLayout; woodTexture: THREE.Texture | null }) {
  const { tw, td, supportH } = layout;
  const railY = supportH - 0.1;
  const slatCount = Math.max(5, Math.round(tw / 0.45));
  return (
    <group>
      {/* Slim steel legs */}
      {[
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ].map(([sx, sz]) => (
        <mesh
          key={`${sx}:${sz}`}
          position={[sx * (tw / 2 + 0.03), (supportH - 0.07) / 2, sz * (td / 2 + 0.03)]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[0.065, supportH - 0.07, 0.065]} />
          <meshStandardMaterial color="#12181b" roughness={0.38} metalness={0.72} />
        </mesh>
      ))}
      {/* Top rails */}
      <mesh position={[0, railY, td / 2 + 0.03]} castShadow>
        <boxGeometry args={[tw + 0.12, 0.06, 0.06]} />
        <meshStandardMaterial color="#12181b" roughness={0.4} metalness={0.7} />
      </mesh>
      <mesh position={[0, railY, -td / 2 - 0.03]} castShadow>
        <boxGeometry args={[tw + 0.12, 0.06, 0.06]} />
        <meshStandardMaterial color="#12181b" roughness={0.4} metalness={0.7} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (tw / 2 + 0.03), railY, 0]} castShadow>
          <boxGeometry args={[0.06, 0.06, td + 0.12]} />
          <meshStandardMaterial color="#12181b" roughness={0.4} metalness={0.7} />
        </mesh>
      ))}
      {/* Top shelf */}
      <mesh position={[0, supportH - 0.035, 0]} castShadow receiveShadow>
        <boxGeometry args={[tw + 0.16, 0.07, td + 0.16]} />
        <meshStandardMaterial
          color={woodTexture ? '#f0e2d6' : '#3a281f'}
          map={woodTexture ?? undefined}
          roughness={0.45}
          metalness={0.05}
        />
      </mesh>
      {/* Lower shelf frame and slats */}
      <mesh position={[0, 0.3, td / 2]} castShadow>
        <boxGeometry args={[tw + 0.06, 0.05, 0.05]} />
        <meshStandardMaterial color="#12181b" roughness={0.42} metalness={0.7} />
      </mesh>
      <mesh position={[0, 0.3, -td / 2]} castShadow>
        <boxGeometry args={[tw + 0.06, 0.05, 0.05]} />
        <meshStandardMaterial color="#12181b" roughness={0.42} metalness={0.7} />
      </mesh>
      {Array.from({ length: slatCount }, (_, index) => {
        const x = -tw / 2 + 0.22 + (index * (tw - 0.44)) / Math.max(1, slatCount - 1);
        return (
          <mesh key={index} position={[x, 0.3, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.17, 0.032, td - 0.02]} />
            <meshStandardMaterial color="#3a281f" roughness={0.62} metalness={0.03} />
          </mesh>
        );
      })}
    </group>
  );
}

function LightFixture({ layout, style }: { layout: SceneLayout; style: 'clip' | 'slim' | 'pro' }) {
  const { tw, td, tankTopY, fixtureY } = layout;
  const metal = <meshStandardMaterial color="#12191c" roughness={0.36} metalness={0.8} />;

  if (style === 'clip') {
    return (
      <group>
        <mesh position={[0, tankTopY + 0.04, -td / 2 - 0.035]} castShadow>
          <boxGeometry args={[0.16, 0.09, 0.11]} />
          {metal}
        </mesh>
        <mesh position={[0, (tankTopY + fixtureY) / 2 + 0.03, -td / 2 - 0.035]} castShadow>
          <cylinderGeometry args={[0.022, 0.022, fixtureY - tankTopY, 8]} />
          {metal}
        </mesh>
        <mesh position={[0, fixtureY, -td / 2 + 0.1]} castShadow>
          <boxGeometry args={[Math.max(0.6, tw * 0.44), 0.06, 0.2]} />
          {metal}
        </mesh>
        <mesh position={[0, fixtureY - 0.035, -td / 2 + 0.1]}>
          <boxGeometry args={[Math.max(0.5, tw * 0.38), 0.018, 0.15]} />
          <meshStandardMaterial color="#fffbea" emissive="#ffe9bf" emissiveIntensity={2.4} toneMapped={false} />
        </mesh>
      </group>
    );
  }

  const barWidth = Math.max(0.9, tw * (style === 'pro' ? 0.92 : 0.84));
  const armX = Math.min(tw * 0.32, barWidth * 0.32);
  const backZ = -td / 2 - 0.07;
  return (
    <group>
      <mesh position={[0, fixtureY, 0]} castShadow>
        <boxGeometry args={[barWidth, 0.07, 0.13]} />
        {metal}
      </mesh>
      <mesh position={[0, fixtureY - 0.044, 0]}>
        <boxGeometry args={[barWidth * 0.93, 0.018, 0.1]} />
        <meshStandardMaterial
          color="#fffdf2"
          emissive={style === 'pro' ? '#ffeccb' : '#e8fbff'}
          emissiveIntensity={style === 'pro' ? 2.8 : 2.4}
          toneMapped={false}
        />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[side * armX, (tankTopY + fixtureY) / 2, backZ]} castShadow>
            <cylinderGeometry args={[0.018, 0.018, fixtureY - tankTopY, 8]} />
            {metal}
          </mesh>
          <mesh position={[side * armX, fixtureY, (backZ - 0.02) / 2]} castShadow>
            <boxGeometry args={[0.036, 0.028, Math.abs(backZ) + 0.03]} />
            {metal}
          </mesh>
          <mesh position={[side * armX, tankTopY + 0.025, backZ]} castShadow>
            <boxGeometry args={[0.1, 0.05, 0.11]} />
            {metal}
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function TankModel({ design, catalog, layout }: TankModelProps) {
  const { tw, td, th, tankBottomY, tankTopY, substrateBottomY, substrateTopY, waterY, hasSubstrate } = layout;
  const bg = getBackground(catalog, design.tank.backgroundId);
  const glassStyle = design.tank.glassId;
  const centerY = tankBottomY + th / 2;

  const substrateTexture = useMemo(
    () => makeSubstrateTexture(design.substrate.color, design.substrate.grain),
    [design.substrate.color, design.substrate.grain],
  );
  useEffect(() => () => substrateTexture?.dispose(), [substrateTexture]);

  const woodTexture = useMemo(() => makeWoodTexture('#34241b'), []);
  useEffect(() => () => woodTexture?.dispose(), [woodTexture]);

  const glassMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#b9edf5',
        transparent: true,
        opacity: 0.13,
        roughness: 0.03,
        metalness: 0.05,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        ior: 1.5,
        reflectivity: 0.6,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    [],
  );
  useEffect(() => () => glassMaterial.dispose(), [glassMaterial]);

  const edgeGeometry = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(tw, th, td)), [tw, th, td]);
  useEffect(() => () => edgeGeometry.dispose(), [edgeGeometry]);

  const frameMat = <meshStandardMaterial color="#0b0f11" roughness={0.5} metalness={0.25} />;
  const lightStyle: 'clip' | 'slim' | 'pro' =
    design.tank.lightingId === 'clip' ? 'clip' : design.tank.lightingId === 'pro' ? 'pro' : 'slim';

  return (
    <group>
      {/* Support under the tank */}
      {design.tank.supportId === 'cabinet' && <Cabinet layout={layout} woodTexture={woodTexture} />}
      {design.tank.supportId === 'stand' && <OpenStand layout={layout} woodTexture={woodTexture} />}
      {design.tank.supportId !== 'cabinet' && design.tank.supportId !== 'stand' && (
        <mesh position={[0, tankBottomY / 2, 0]} receiveShadow>
          <boxGeometry args={[tw + 0.08, tankBottomY, td + 0.08]} />
          <meshStandardMaterial color="#0b1215" roughness={0.7} metalness={0.15} />
        </mesh>
      )}

      {/* Back panel in the chosen background colour */}
      <mesh position={[0, centerY, -td / 2 + 0.045]} receiveShadow>
        <planeGeometry args={[tw - 0.04, th - 0.02]} />
        <meshStandardMaterial
          color={bg.color}
          emissive={bg.color}
          emissiveIntensity={0.16}
          roughness={0.82}
          metalness={0.02}
        />
      </mesh>

      {/* Substrate bed. With no substrate the bare glass bottom stays visible. */}
      {hasSubstrate && (
        <>
          <mesh position={[0, substrateBottomY + 0.2, 0]} castShadow receiveShadow>
            <boxGeometry args={[tw - 0.08, 0.4, td - 0.08]} />
            <meshStandardMaterial
              color={substrateTexture ? '#ffffff' : design.substrate.color}
              map={substrateTexture ?? undefined}
              roughness={0.94}
              metalness={0.1}
            />
          </mesh>
          {/* A thin wet line at the front of the substrate adds depth */}
          <mesh position={[0, substrateTopY - 0.006, td / 2 - 0.035]}>
            <boxGeometry args={[tw - 0.09, 0.012, 0.012]} />
            <meshStandardMaterial color={darken(design.substrate.color, 0.25)} roughness={0.35} />
          </mesh>
        </>
      )}

      {/* Water surface */}
      <WaterSurface width={tw - 0.1} depth={td - 0.1} y={waterY} />

      {/* Glass panes */}
      <mesh position={[0, centerY, td / 2]} material={glassMaterial} renderOrder={20}>
        <boxGeometry args={[tw, th, 0.04]} />
      </mesh>
      <mesh position={[0, centerY, -td / 2]} material={glassMaterial} renderOrder={20}>
        <boxGeometry args={[tw, th, 0.04]} />
      </mesh>
      <mesh position={[tw / 2, centerY, 0]} material={glassMaterial} renderOrder={20}>
        <boxGeometry args={[0.04, th, td - 0.04]} />
      </mesh>
      <mesh position={[-tw / 2, centerY, 0]} material={glassMaterial} renderOrder={20}>
        <boxGeometry args={[0.04, th, td - 0.04]} />
      </mesh>
      {/* Bottom glass */}
      <mesh position={[0, tankBottomY + 0.025, 0]} material={glassMaterial} renderOrder={20}>
        <boxGeometry args={[tw - 0.04, 0.05, td - 0.04]} />
      </mesh>

      {/* Crisp glass edges */}
      <lineSegments geometry={edgeGeometry} position={[0, centerY, 0]} renderOrder={22}>
        <lineBasicMaterial
          color="#d9f7fb"
          transparent
          opacity={glassStyle === 'rimmed' ? 0.16 : 0.38}
          depthWrite={false}
        />
      </lineSegments>

      {/* Black silicone seams */}
      {glassStyle === 'blackSilicone' && (
        <group>
          {[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([sx, sz]) => (
            <mesh key={`${sx}:${sz}`} position={[sx * (tw / 2), centerY, sz * (td / 2)]}>
              <boxGeometry args={[0.036, th, 0.036]} />
              {frameMat}
            </mesh>
          ))}
          {[tankBottomY + 0.018, tankTopY - 0.018].map((y) => (
            <group key={y}>
              <mesh position={[0, y, td / 2]}>
                <boxGeometry args={[tw + 0.036, 0.036, 0.036]} />
                {frameMat}
              </mesh>
              <mesh position={[0, y, -td / 2]}>
                <boxGeometry args={[tw + 0.036, 0.036, 0.036]} />
                {frameMat}
              </mesh>
              <mesh position={[tw / 2, y, 0]}>
                <boxGeometry args={[0.036, 0.036, td + 0.036]} />
                {frameMat}
              </mesh>
              <mesh position={[-tw / 2, y, 0]}>
                <boxGeometry args={[0.036, 0.036, td + 0.036]} />
                {frameMat}
              </mesh>
            </group>
          ))}
        </group>
      )}

      {/* Classic black trim */}
      {glassStyle === 'rimmed' && (
        <group>
          {[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
          ].map(([sx, sz]) => (
            <mesh
              key={`${sx}:${sz}`}
              position={[sx * (tw / 2 + 0.012), centerY, sz * (td / 2 + 0.012)]}
              castShadow
            >
              <boxGeometry args={[0.07, th, 0.07]} />
              {frameMat}
            </mesh>
          ))}
          {[tankBottomY + 0.045, tankTopY - 0.045].map((y) => (
            <group key={y}>
              <mesh position={[0, y, td / 2 + 0.012]} castShadow>
                <boxGeometry args={[tw + 0.1, 0.09, 0.085]} />
                {frameMat}
              </mesh>
              <mesh position={[0, y, -td / 2 - 0.012]} castShadow>
                <boxGeometry args={[tw + 0.1, 0.09, 0.085]} />
                {frameMat}
              </mesh>
              <mesh position={[tw / 2 + 0.012, y, 0]} castShadow>
                <boxGeometry args={[0.085, 0.09, td + 0.1]} />
                {frameMat}
              </mesh>
              <mesh position={[-tw / 2 - 0.012, y, 0]} castShadow>
                <boxGeometry args={[0.085, 0.09, td + 0.1]} />
                {frameMat}
              </mesh>
            </group>
          ))}
          {tw > 6.5 && (
            <mesh position={[0, tankTopY - 0.035, 0]} castShadow>
              <boxGeometry args={[0.075, 0.06, td + 0.06]} />
              {frameMat}
            </mesh>
          )}
        </group>
      )}

      {/* Light fixture */}
      {layout.lightOn && <LightFixture layout={layout} style={lightStyle} />}
    </group>
  );
}

/** Studio floor, platform and subtle halo ring under the tank. */
export function StudioFloor({ layout }: { layout: SceneLayout }) {
  const radius = layout.platformRadius;
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.014, 0]} receiveShadow>
        <planeGeometry args={[90, 90]} />
        <meshStandardMaterial color="#031216" roughness={0.96} metalness={0.02} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.006, 0]} receiveShadow>
        <circleGeometry args={[radius, 72]} />
        <meshStandardMaterial color="#0a2329" roughness={0.74} metalness={0.16} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.001, 0]}>
        <ringGeometry args={[radius - 0.025, radius + 0.04, 96]} />
        <meshBasicMaterial color="#4ea6af" transparent opacity={0.42} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.001, 0]}>
        <ringGeometry args={[radius * 0.58, radius * 0.585, 96]} />
        <meshBasicMaterial color="#69c3c8" transparent opacity={0.14} />
      </mesh>
    </group>
  );
}
