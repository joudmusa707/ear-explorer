import { createSystem, Matrix4, Vector3, Quaternion } from '@iwsdk/core';
import { EarPart } from './ear-components.js';

const SNAP_DISTANCE = 0.06; // metres at size 1x: let go this close to home and the part clicks back
const SNAP_SPEED = 8; // how fast it flies back

/**
 * Stage 9 (bonus) – take a part out and put it back. Only while "Take parts out" is on.
 * Point at a part, hold the trigger (or pinch, or mouse button) and move: the part
 * follows your hand. Let go far away: it stays. Bring it back near its place and let go:
 * it clicks back in. Each part's home is (0,0,0) inside the ear, so this still works
 * after the ear was moved or resized.
 *
 * We move the part ourselves from the pointer events (works the same for mouse,
 * controller ray and hand ray) instead of using a grab component, so selecting
 * parts keeps working exactly as before.
 */
export class DetachSystem extends createSystem({
  parts: { required: [EarPart] },
}) {
  init() {
    this.ear = null;
    this.enabled = false;
    this.drags = new Map(); // pointerId -> { group, offset }
    this.returning = new Set(); // part groups flying home
    this.m = new Matrix4();
    this.forward = new Vector3(0, 0, -1);
    this.tmpV = new Vector3();
    this.tmpQ = new Quaternion();

    this.queries.parts.subscribe(
      'qualify',
      (e) => {
        const group = e.object3D;
        group.addEventListener('pointerdown', (ev) => this.onDown(group, ev));
        group.addEventListener('pointermove', (ev) => this.onMove(ev));
        group.addEventListener('pointerup', (ev) => this.onUp(ev));
        group.addEventListener('pointercancel', (ev) => this.onUp(ev));
      },
      true,
    );
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on) {
      this.drags.clear();
      this.reassembleAll();
    }
  }

  // where the pointer touches, in the ear's space (works for mouse, controller and hand rays:
  // while we hold the pointer, `point` slides along the ray at the distance where we grabbed)
  localPoint(group, ev) {
    group.parent.updateWorldMatrix(true, false);
    this.m.copy(group.parent.matrixWorld).invert();
    return ev.point.clone().applyMatrix4(this.m);
  }

  onDown(group, ev) {
    if (!this.enabled) return;
    this.returning.delete(group);
    this.drags.set(ev.pointerId, {
      group,
      start: this.localPoint(group, ev),
      startPos: group.position.clone(),
    });
    ev.target?.setPointerCapture?.(ev.pointerId); // keep getting moves when the ray leaves the part
  }

  onMove(ev) {
    const drag = this.drags.get(ev.pointerId);
    if (!drag) return;
    const now = this.localPoint(drag.group, ev);
    drag.group.position.copy(drag.startPos).add(now.sub(drag.start));
  }

  onUp(ev) {
    const drag = this.drags.get(ev.pointerId);
    if (!drag) return;
    this.drags.delete(ev.pointerId);
    ev.target?.releasePointerCapture?.(ev.pointerId);
    if (this.worldDistanceFromHome(drag.group) < SNAP_DISTANCE * this.ear.earRoot.scale.x) {
      this.returning.add(drag.group);
    }
  }

  // how far the part is from its place, in metres as the user sees it
  worldDistanceFromHome(group) {
    return group.position.length() * group.parent.getWorldScale(this.tmpV).x;
  }

  reassembleAll() {
    for (const e of this.queries.parts.entities) this.returning.add(e.object3D);
  }

  update(delta) {
    const k = 1 - Math.exp(-delta * SNAP_SPEED);
    for (const group of this.returning) {
      group.position.multiplyScalar(1 - k);
      group.quaternion.slerp(new Quaternion(), k);
      if (group.position.lengthSq() < 1e-10) {
        group.position.set(0, 0, 0);
        group.quaternion.identity();
        this.returning.delete(group);
      }
    }
  }
}
