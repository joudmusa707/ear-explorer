import { createSystem, RayInteractable, Mesh, CapsuleGeometry, MeshBasicMaterial, Vector3 } from '@iwsdk/core';
import { makeDraggable } from './drag.js';

// The control panel's height in metres (the UI kit panel can't be measured with Box3).
// If the grab bar is too far below the panel, make this smaller; if it covers the panel, bigger.
export const PANEL_HEIGHT = 0.64;
const HANDLE_GAP = 0.03; // space between the panel's bottom edge and the bar

/**
 * A grey grab bar under the control panel: point at it, hold the trigger and move.
 * The panel follows the bar and turns to face you.
 */
export function addPanelHandle(world) {
  const panel = world.getSceneObject('controls-panel');
  const panelObj = panel?.isObject3D ? panel : (panel?.object3D ?? null);
  if (!panelObj) return null;

  const handle = new Mesh(
    new CapsuleGeometry(0.014, 0.18, 4, 12).rotateZ(Math.PI / 2), // horizontal pill
    new MeshBasicMaterial({ color: 0xd0d0d0, transparent: true, opacity: 0.9 }),
  );
  const offset = new Vector3(0, PANEL_HEIGHT / 2 + HANDLE_GAP, 0); // bar → panel centre
  handle.position.copy(panelObj.position).sub(offset);
  const startPos = handle.position.clone();
  const handleEntity = world.createTransformEntity(handle);
  handleEntity.addComponent(RayInteractable);
  // keep the panel within 2.5 m of where it started, between knee and head height
  const drag = makeDraggable(handle, handle, {
    limit: (p) => {
      p.x = Math.min(startPos.x + 2.5, Math.max(startPos.x - 2.5, p.x));
      p.z = Math.min(startPos.z + 2.5, Math.max(startPos.z - 2.5, p.z));
      p.y = Math.min(1.9, Math.max(0.3, p.y));
    },
  });

  const sys = world.getSystem(PanelFollowSystem); // registered in index.js
  Object.assign(sys, { panelObj, handle, offset, drag, startYaw: panelObj.rotation.y });
  return {
    reset() {
      handle.position.copy(startPos);
      sys.turnToHead = false;
      panelObj.rotation.y = sys.startYaw;
    },
  };
}

// Every frame: the panel sits on its bar. Once moved, it turns to face the user.
export class PanelFollowSystem extends createSystem({}) {
  init() {
    this.panelObj = null;
    this.turnToHead = false;
    this.head = new Vector3();
  }
  update() {
    if (!this.panelObj) return;
    const { panelObj, handle, offset } = this;
    if (this.drag.isDragging()) this.turnToHead = true;
    panelObj.position.copy(handle.position).add(offset);
    if (this.turnToHead) {
      this.player.head.getWorldPosition(this.head);
      panelObj.lookAt(this.head.x, panelObj.position.y, this.head.z);
      handle.rotation.y = panelObj.rotation.y;
    }
  }
}
