import * as THREE from "three";

export type PlasticKind = "champion" | "dx" | "metalFlake";

const PLASTIC: Record<PlasticKind, { color: number; roughness: number; metalness: number; clearcoat: number }> = {
  champion: { color: 0xf2c51a, roughness: 0.28, metalness: 0.02, clearcoat: 1 },
  dx: { color: 0xe2b423, roughness: 0.62, metalness: 0.01, clearcoat: 0.15 },
  metalFlake: { color: 0xf0c01c, roughness: 0.24, metalness: 0.18, clearcoat: 0.85 },
};

export function createPlateMaterial(kind: PlasticKind = "champion") {
  const plastic = PLASTIC[kind];
  return new THREE.MeshPhysicalMaterial({
    color: plastic.color,
    roughness: plastic.roughness,
    metalness: plastic.metalness,
    clearcoat: plastic.clearcoat,
    clearcoatRoughness: 0.14,
  });
}

export function createRimMaterial(kind: PlasticKind = "champion") {
  const plastic = PLASTIC[kind];
  return new THREE.MeshPhysicalMaterial({
    color: plastic.color,
    roughness: Math.min(0.72, plastic.roughness + 0.16),
    metalness: plastic.metalness,
    clearcoat: Math.max(0.2, plastic.clearcoat - 0.25),
    clearcoatRoughness: 0.22,
  });
}
