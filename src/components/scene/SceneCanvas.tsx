import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { Environment, Lightformer } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type { ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { CM_TO_WORLD } from '../../data/catalog';
import { useCatalogStore } from '../../store/useCatalogStore';
import { useDesignStore } from '../../store/useDesignStore';
import type { PlacedItem } from '../../types';
import { CameraRig } from './CameraRig';
import { getSceneLayout } from './layout';
import type { SceneLayout } from './layout';
import { Livestock } from './Livestock';
import { sceneBridge } from './sceneBridge';
import { SceneItem } from './ShapeItems';
import { StudioFloor, TankModel } from './TankModel';

interface ControlsLike {
  enabled: boolean;
}

function SceneLights({ layout }: { layout: SceneLayout }) {
  const extent = Math.max(8, layout.platformRadius + 3);
  const lightY = layout.totalHeight + 6.5;
  return (
    <>
      <ambientLight intensity={0.48} color="#b8e1e8" />
      <hemisphereLight args={['#b6e5ef', '#051014', 0.7]} />
      <directionalLight
        castShadow
        position={[5.5, lightY, 8]}
        intensity={2.15}
        color="#fff3e2"
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-extent}
        shadow-camera-right={extent}
        shadow-camera-top={layout.totalHeight + 4}
        shadow-camera-bottom={-Math.max(4, layout.supportH + 2)}
        shadow-camera-near={0.5}
        shadow-camera-far={Math.max(34, lightY * 3)}
        shadow-bias={-0.0003}
        shadow-normalBias={0.03}
      />
      <directionalLight position={[-6, layout.totalHeight + 2, 5]} intensity={0.42} color="#8bd4e2" />
      <pointLight
        position={[0, layout.fixtureY + 0.35, 0.4]}
        intensity={layout.lightOn ? 7 : 2.5}
        distance={14}
        decay={2}
        color="#e0f9ff"
      />
      <pointLight position={[0, layout.supportH + layout.th * 0.45, layout.td / 2 + 2.2]} intensity={2.4} distance={11} decay={2} color="#ffd9a8" />
    </>
  );
}

function SelectionRing({
  x,
  z,
  y,
  radius,
  groupRef,
  onResizePointerDown,
  onResizeHover,
}: {
  x: number;
  z: number;
  y: number;
  radius: number;
  groupRef: RefObject<THREE.Group | null>;
  onResizePointerDown: (event: ThreeEvent<PointerEvent>) => void;
  onResizeHover: (hovering: boolean) => void;
}) {
  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const s = 1 + Math.sin(clock.elapsedTime * 3.1) * 0.022;
    groupRef.current.scale.set(s, 1, s);
  });
  return (
    <group ref={groupRef} position={[x, y, z]}>
      <mesh rotation-x={-Math.PI / 2} renderOrder={30}>
        <ringGeometry args={[radius * 0.9, radius, 56]} />
        <meshBasicMaterial color="#7ef5e5" transparent opacity={0.94} depthTest={false} depthWrite={false} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} renderOrder={29}>
        <circleGeometry args={[radius * 0.9, 48]} />
        <meshBasicMaterial color="#7ef5e5" transparent opacity={0.07} depthTest={false} depthWrite={false} />
      </mesh>
      {/* Round resize handle at the front-right of the ring. Drag it to change the item size. */}
      <mesh
        position={[radius * 0.72, 0.14, radius * 0.72]}
        onPointerDown={onResizePointerDown}
        onPointerOver={(event) => {
          event.stopPropagation();
          onResizeHover(true);
        }}
        onPointerOut={() => onResizeHover(false)}
      >
        <sphereGeometry args={[0.13, 18, 14]} />
        <meshStandardMaterial color="#8ff8ea" emissive="#2ec4b6" emissiveIntensity={0.85} roughness={0.25} metalness={0.2} />
      </mesh>
      <mesh position={[radius * 0.72, 0.14, radius * 0.72]} rotation-x={-Math.PI / 2} renderOrder={31}>
        <ringGeometry args={[0.19, 0.225, 28]} />
        <meshBasicMaterial color="#8ff8ea" transparent opacity={0.85} depthTest={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

function SceneContents() {
  const design = useDesignStore((state) => state.design);
  const selectedId = useDesignStore((state) => state.selectedId);
  const catalog = useCatalogStore((state) => state.catalog);
  const { gl, camera, scene } = useThree();
  const controls = useThree((state) => state.controls) as unknown as ControlsLike | null;

  const layout = useMemo(
    () => getSceneLayout(design),
    [design.tank.length, design.tank.width, design.tank.height, design.tank.supportId, design.tank.lightingId],
  );

  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const dragCleanup = useRef<(() => void) | null>(null);
  const ringRef = useRef<THREE.Group>(null);

  useEffect(
    () => () => {
      dragCleanup.current?.();
      dragCleanup.current = null;
      useDesignStore.getState().setDragging(false);
    },
    [],
  );

  // Snapshot and drag-and-drop hooks for the surrounding interface.
  useEffect(() => {
    sceneBridge.snapshot = () => {
      try {
        // The selection ring is an editing aid, not part of the design.
        const ring = ringRef.current;
        const previous = ring?.visible ?? false;
        if (ring) ring.visible = false;
        gl.render(scene, camera);
        const dataUrl = gl.domElement.toDataURL('image/png');
        if (ring) ring.visible = previous;
        gl.render(scene, camera);
        return dataUrl;
      } catch {
        return null;
      }
    };
    sceneBridge.placeAtScreen = (catalogId, clientX, clientY) => {
      const rect = gl.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);
      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -layout.substrateTopY);
      const hit = new THREE.Vector3();
      if (!raycaster.ray.intersectPlane(plane, hit)) return false;
      const id = useDesignStore.getState().addItem(catalogId, hit.x / CM_TO_WORLD, hit.z / CM_TO_WORLD);
      return id !== null;
    };
    return () => {
      sceneBridge.snapshot = null;
      sceneBridge.placeAtScreen = null;
    };
  }, [gl, scene, camera, raycaster, layout.substrateTopY]);

  const handleHover = useCallback(
    (hovering: boolean) => {
      if (!useDesignStore.getState().isDragging) gl.domElement.style.cursor = hovering ? 'grab' : '';
    },
    [gl],
  );

  const beginDrag = useCallback(
    (event: ThreeEvent<PointerEvent>, placed: PlacedItem, baseY: number) => {
      const native = event.nativeEvent;
      if (native.pointerType === 'mouse' && native.button !== 0) return;
      event.stopPropagation();

      const store = useDesignStore.getState();
      store.selectItem(placed.id);
      dragCleanup.current?.();

      const pointerId = native.pointerId;
      const startX = placed.x;
      const startZ = placed.z;
      let moved = false;

      // Stop OrbitControls straight away, before React applies the enabled prop.
      if (controls) controls.enabled = false;
      store.setDragging(true);
      gl.domElement.style.cursor = 'grabbing';

      const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -baseY);
      const hit = new THREE.Vector3();
      const spotAt = (clientX: number, clientY: number) => {
        const rect = gl.domElement.getBoundingClientRect();
        const ndc = new THREE.Vector2(
          ((clientX - rect.left) / rect.width) * 2 - 1,
          -((clientY - rect.top) / rect.height) * 2 + 1,
        );
        raycaster.setFromCamera(ndc, camera);
        if (!raycaster.ray.intersectPlane(plane, hit)) return null;
        return { x: hit.x / CM_TO_WORLD, z: hit.z / CM_TO_WORLD };
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        dragCleanup.current = null;
        gl.domElement.style.cursor = 'grab';
      };
      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        const spot = spotAt(moveEvent.clientX, moveEvent.clientY);
        if (!spot) return;
        if (!moved) {
          // Ignore tiny hand movements so a simple tap does not rewrite history.
          if (Math.hypot(spot.x - startX, spot.z - startZ) < 0.45) return;
          moved = true;
        }
        useDesignStore.getState().previewItemPosition(placed.id, spot.x, spot.z);
      };
      const onUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return;
        cleanup();
        useDesignStore.getState().finishItemDrag(placed.id, startX, startZ);
      };
      const onCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== pointerId) return;
        cleanup();
        useDesignStore.getState().cancelItemDrag(placed.id, startX, startZ);
      };

      dragCleanup.current = cleanup;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    },
    [gl, camera, raycaster, controls],
  );

  const beginResize = useCallback(
    (event: ThreeEvent<PointerEvent>, placed: PlacedItem) => {
      const native = event.nativeEvent;
      if (native.pointerType === 'mouse' && native.button !== 0) return;
      event.stopPropagation();

      const store = useDesignStore.getState();
      store.selectItem(placed.id);
      dragCleanup.current?.();

      const pointerId = native.pointerId;
      const startX = native.clientX;
      const startY = native.clientY;
      const startScale = placed.scale;
      let moved = false;

      if (controls) controls.enabled = false;
      store.setDragging(true);
      gl.domElement.style.cursor = 'nwse-resize';

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onCancel);
        dragCleanup.current = null;
        gl.domElement.style.cursor = '';
      };
      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        // Drag right or up to grow, left or down to shrink.
        const delta = moveEvent.clientX - startX - (moveEvent.clientY - startY);
        if (!moved) {
          if (Math.abs(delta) < 3) return;
          moved = true;
        }
        useDesignStore.getState().previewItemScale(placed.id, startScale + delta * 0.008);
      };
      const onUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return;
        cleanup();
        useDesignStore.getState().finishItemScale(placed.id, startScale);
      };
      const onCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== pointerId) return;
        cleanup();
        useDesignStore.getState().cancelItemScale(placed.id, startScale);
      };

      dragCleanup.current = cleanup;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    },
    [gl, controls],
  );

  const selected = selectedId ? design.items.find((item) => item.id === selectedId) : undefined;
  const selectedCatalog = selected ? catalog.items.find((item) => item.id === selected.catalogId) : undefined;
  const selectedRadius = selectedCatalog
    ? Math.max(selectedCatalog.size[0], selectedCatalog.size[2]) * CM_TO_WORLD * 0.5 * selected!.scale * 0.98 + 0.16
    : 0.5;

  return (
    <>
      <color attach="background" args={['#041418']} />
      <fog attach="fog" args={['#041418', 28, 52]} />
      <Environment resolution={128} frames={1}>
        <Lightformer form="rect" intensity={2.4} color="#e4fbff" position={[4, 8, 6]} scale={[8, 5, 1]} />
        <Lightformer form="rect" intensity={1.3} color="#57bccb" position={[-7, 4, 3]} scale={[5, 6, 1]} />
        <Lightformer form="ring" intensity={1.6} color="#2d7e8c" position={[0, 4, -7]} scale={[8, 8, 1]} />
      </Environment>
      <SceneLights layout={layout} />
      <StudioFloor layout={layout} />
      <TankModel design={design} catalog={catalog} layout={layout} />

      {design.items.map((placed) => {
        const item = catalog.items.find((entry) => entry.id === placed.catalogId);
        if (!item || item.category === 'fish' || item.category === 'crew') return null;
        const baseY = item.model === 'floating' ? layout.waterY : layout.substrateTopY;
        return (
          <SceneItem
            key={placed.id}
            item={item}
            placed={placed}
            baseY={baseY}
            onPointerDown={beginDrag}
            onHover={handleHover}
          />
        );
      })}

      <Livestock design={design} catalog={catalog} layout={layout} />

      {selected && selectedCatalog && (
        <SelectionRing
          groupRef={ringRef}
          x={selected.x * CM_TO_WORLD}
          z={selected.z * CM_TO_WORLD}
          y={(selectedCatalog.model === 'floating' ? layout.waterY : layout.substrateTopY) + 0.02}
          radius={selectedRadius}
          onResizePointerDown={(event) => beginResize(event, selected)}
          onResizeHover={(hovering) => {
            if (!useDesignStore.getState().isDragging) gl.domElement.style.cursor = hovering ? 'nwse-resize' : '';
          }}
        />
      )}

      <CameraRig layout={layout} />
    </>
  );
}

export function SceneCanvas() {
  return (
    <Canvas
      className="scene-canvas"
      shadows="soft"
      dpr={[1, 2]}
      gl={{
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      }}
      camera={{ fov: 34, near: 0.1, far: 170, position: [8, 8, 11] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.04;
        gl.outputColorSpace = THREE.SRGBColorSpace;
      }}
      onPointerMissed={() => {
        const store = useDesignStore.getState();
        if (!store.isDragging) store.selectItem(null);
      }}
    >
      <SceneContents />
    </Canvas>
  );
}
