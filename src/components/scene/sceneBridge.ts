/**
 * Small bridge between the DOM interface and the Three.js scene.
 * The scene registers these functions while it is mounted.
 */
export interface SceneBridge {
  snapshot: (() => string | null) | null;
  placeAtScreen: ((catalogId: string, clientX: number, clientY: number) => boolean) | null;
}

export const sceneBridge: SceneBridge = {
  snapshot: null,
  placeAtScreen: null,
};
