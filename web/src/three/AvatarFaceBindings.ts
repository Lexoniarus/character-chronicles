import * as THREE from 'three';
import {
  VRMExpression,
  VRMExpressionMorphTargetBind,
  type VRMExpressionManager,
} from '@pixiv/three-vrm';
import type { FaceWeights } from './AvatarHead.ts';

/** Custom part bindings share VRM's one expression update, never post-update writes. */
export class AvatarFaceBindings {
  private manager?: VRMExpressionManager;
  private bindings = new Map<string, VRMExpression>();
  constructor(group: THREE.Group, manager?: VRMExpressionManager) {
    this.manager = manager;
    if (!manager) return;
    group.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      for (const [feature, index] of Object.entries(
        object.morphTargetDictionary ?? {},
      )) {
        if (
          !/^Fcl_(?:BRW|MTH|EYE)_/.test(feature) ||
          /(?:Iris|Highlight)_Hide/.test(feature)
        )
          continue;
        let expression = this.bindings.get(feature);
        if (!expression) {
          expression = new VRMExpression('__aiko_' + feature);
          this.bindings.set(feature, expression);
          manager.registerExpression(expression);
        }
        expression.addBind(
          new VRMExpressionMorphTargetBind({ primitives: [object], index, weight: 1 }),
        );
      }
    });
  }
  apply(weights: FaceWeights): void {
    this.manager?.resetValues();
    for (const [feature, expression] of this.bindings) {
      const value = weights[feature] ?? 0;
      expression.weight = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
    }
  }
  dispose(): void {
    for (const expression of this.bindings.values()) {
      expression.clearAppliedWeight();
      this.manager?.unregisterExpression(expression);
    }
    this.bindings.clear();
  }
}
