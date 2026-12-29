import * as THREE from "three";
import { BASKET_SCALE, basketOf, distance, type Hole } from "@/lib/game/holes";
import { basketLift } from "@/lib/game/raisedBasket";
import { terrainHeight } from "@/lib/game/terrain";
import { createBasketModel } from "./basketModel";

const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, -z);

/** Draw the baskets that are not the one being played. */
export function addExtraPins(scene: THREE.Scene, hole: Hole, shadows: boolean) {
  const active = basketOf(hole);
  const models = (hole.pins ?? [])
    .filter((pin) => distance(pin, active) > 0.4)
    .map((pin) => {
      const model = createBasketModel(shadows, false, { color: pin.color, style: pin.style ?? hole.style });
      model.group.scale.setScalar(BASKET_SCALE);
      model.group.position.copy(vec(pin.x, terrainHeight(hole, pin) + basketLift(hole), pin.z));
      scene.add(model.group);
      return model;
    });
  return {
    update(delta: number) {
      for (const model of models) model.update(delta);
    },
    dispose() {
      for (const model of models) model.dispose();
    },
  };
}
