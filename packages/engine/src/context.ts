let activeScenes = 0;

/** The site keeps one live WebGL scene so loaders and the hero never stack contexts. */
export function acquireSceneSlot() {
  if (activeScenes > 0) return false;
  activeScenes += 1;
  return true;
}

export function releaseSceneSlot() {
  activeScenes = Math.max(0, activeScenes - 1);
}
