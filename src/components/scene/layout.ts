import { CM_TO_WORLD, NO_SUBSTRATE_ID, SUBSTRATE_DEPTH_WORLD } from '../../data/catalog';
import type { Design } from '../../types';

export interface SceneLayout {
  /** Tank outer size in world units. 1 world unit = 10 cm. */
  tw: number;
  td: number;
  th: number;
  supportH: number;
  tankBottomY: number;
  tankTopY: number;
  substrateBottomY: number;
  substrateTopY: number;
  hasSubstrate: boolean;
  waterY: number;
  /** Y position of the light bar or clip head. */
  fixtureY: number;
  /** Full height from the floor to the highest fixture. */
  totalHeight: number;
  targetY: number;
  platformRadius: number;
  radius: number;
  lightOn: boolean;
}

export function getSceneLayout(design: Design): SceneLayout {
  const tw = design.tank.length * CM_TO_WORLD;
  const td = design.tank.width * CM_TO_WORLD;
  const th = design.tank.height * CM_TO_WORLD;

  let supportH = 0.05;
  if (design.tank.supportId === 'cabinet') {
    supportH = Math.max(4.2, Math.min(6.4, 3.6 + tw * 0.45));
  } else if (design.tank.supportId === 'stand') {
    supportH = 2.2;
  }

  const tankBottomY = supportH;
  const tankTopY = tankBottomY + th;
  const hasSubstrate = design.substrate.substrateId !== NO_SUBSTRATE_ID;
  const substrateBottomY = tankBottomY + 0.05;
  // With no substrate, items sit just above the bare glass bottom.
  const substrateTopY = hasSubstrate ? substrateBottomY + SUBSTRATE_DEPTH_WORLD : substrateBottomY + 0.004;
  const waterY = tankTopY - 0.09;
  const lightOn = design.tank.lightingId !== 'none';
  const fixtureY = tankTopY + 0.3;
  const totalHeight = lightOn ? fixtureY + 0.06 : tankTopY;
  const targetY = totalHeight * 0.5;
  const platformRadius = Math.max(tw, td) * 0.82 + 2.9;
  const radius = 0.5 * Math.hypot(tw + 0.35, td + 0.35, totalHeight);

  return {
    tw,
    td,
    th,
    supportH,
    tankBottomY,
    tankTopY,
    substrateBottomY,
    substrateTopY,
    hasSubstrate,
    waterY,
    fixtureY,
    totalHeight,
    targetY,
    platformRadius,
    radius,
    lightOn,
  };
}
