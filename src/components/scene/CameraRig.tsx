import { useEffect, useMemo, useRef } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useDesignStore } from '../../store/useDesignStore';
import type { CameraView } from '../../types';
import type { SceneLayout } from './layout';

interface ControlsLike {
  target: THREE.Vector3;
  update: () => void;
  enabled: boolean;
}

interface CameraAnim {
  fromPos: THREE.Vector3;
  fromTarget: THREE.Vector3;
  toPos: THREE.Vector3;
  toTarget: THREE.Vector3;
  elapsed: number;
  duration: number;
}

const VIEW_DIRECTIONS: Record<CameraView, [number, number, number]> = {
  hero: [0.6, 0.21, 0.77],
  front: [0, 0.1, 1],
  side: [1, 0.12, 0.03],
  top: [0, 1, 0.1],
};

// Values above 1 add space around the tank. They keep the whole tank, cabinet and light bar in view.
const VIEW_FIT: Record<CameraView, number> = {
  hero: 1.16,
  front: 1.12,
  side: 1.1,
  top: 1.1,
};

/** Fits the tank in view and smoothly moves the camera when the view or tank changes. */
export function CameraRig({ layout }: { layout: SceneLayout }) {
  const camera = useThree((state) => state.camera) as THREE.PerspectiveCamera;
  const controls = useThree((state) => state.controls) as unknown as ControlsLike | null;
  const size = useThree((state) => state.size);
  const view = useDesignStore((state) => state.cameraView);
  const nonce = useDesignStore((state) => state.cameraNonce);
  const isDragging = useDesignStore((state) => state.isDragging);
  const anim = useRef<CameraAnim | null>(null);
  const didMount = useRef(false);

  const destination = useMemo(() => {
    const aspect = Math.max(0.35, size.width / Math.max(1, size.height));
    const halfV = THREE.MathUtils.degToRad(camera.fov) / 2;
    const halfH = Math.atan(Math.tan(halfV) * aspect);
    const direction = new THREE.Vector3(...VIEW_DIRECTIONS[view]).normalize();

    let target: THREE.Vector3;
    let radius: number;
    if (view === 'top') {
      target = new THREE.Vector3(0, layout.tankBottomY + layout.th * 0.5, 0);
      radius = 0.5 * Math.hypot(layout.tw + 0.4, layout.td + 0.4);
    } else {
      target = new THREE.Vector3(0, layout.targetY, 0);
      radius = layout.radius;
    }
    const distanceForV = radius / Math.sin(Math.max(0.1, halfV));
    const distanceForH = radius / Math.sin(Math.max(0.1, halfH));
    // On short screens the view controls cover the lower part of the scene. Pull the camera back.
    const compact = size.height < 560 || size.width < 560;
    const fit = VIEW_FIT[view] * (compact ? 1.2 : 1);
    const distance = Math.min(80, Math.max(2.5, Math.max(distanceForV, distanceForH) * fit));
    return {
      target,
      position: target.clone().addScaledVector(direction, distance),
    };
    // camera.fov is fixed by the Canvas.
  }, [view, layout, size.width, size.height, camera.fov]);

  useEffect(() => {
    if (!controls) return;
    if (!didMount.current) {
      didMount.current = true;
      camera.position.copy(destination.position);
      controls.target.copy(destination.target);
      controls.update();
      anim.current = null;
      return;
    }
    anim.current = {
      fromPos: camera.position.clone(),
      fromTarget: controls.target.clone(),
      toPos: destination.position.clone(),
      toTarget: destination.target.clone(),
      elapsed: 0,
      duration: 0.65,
    };
    // nonce lets the same view button reset the camera again.
  }, [controls, destination, camera, nonce]);

  useFrame((_, delta) => {
    if (!anim.current || !controls) return;
    const current = anim.current;
    current.elapsed += Math.min(delta, 0.05);
    const t = Math.min(1, current.elapsed / current.duration);
    const eased = 1 - Math.pow(1 - t, 3);
    camera.position.lerpVectors(current.fromPos, current.toPos, eased);
    controls.target.lerpVectors(current.fromTarget, current.toTarget, eased);
    controls.update();
    if (t >= 1) anim.current = null;
  });

  return (
    <OrbitControls
      makeDefault
      enabled={!isDragging}
      enableDamping
      dampingFactor={0.08}
      enablePan
      screenSpacePanning
      minDistance={1.5}
      maxDistance={85}
      minPolarAngle={0.02}
      maxPolarAngle={Math.PI * 0.495}
      rotateSpeed={0.78}
      zoomSpeed={0.85}
      panSpeed={0.8}
    />
  );
}
