import { createSystem, Vector3 } from '@iwsdk/core';

const SPIN_START = 0.015; // metres of sideways movement before a press becomes a spin
const SPIN_SPEED = 9; // radians per metre of sideways movement (at size 1x)
const STICK_SPEED = 1.8; // radians per second at full thumbstick
const STICK_DEAD = 0.2;

/**
 * How the user handles the ear with their hands and controllers:
 *   short press on a part (trigger, pinch, finger touch, mouse click) → select it
 *   press on the ear and swipe left / right                          → spin the ear
 *   controller thumbstick left / right                               → spin the ear
 * (Moving the ear = drag its stand; resizing = both hands on the stand. See drag.js.)
 * While "Take parts out" is on, pressing a part drags it instead (detach.js).
 */
export class EarInputSystem extends createSystem({}) {
  init() {
    this.ear = null;
    this.selection = null;
    this.detach = null;
    this.presses = new Map(); // pointerId -> { id, start, right, startYaw, spinning, time }
    this.lastSelect = 0;
    this.head = new Vector3();
  }

  setup(ear, selection, detach) {
    this.ear = ear;
    this.selection = selection;
    this.detach = detach;
    for (const [id, part] of ear.parts) {
      const g = part.group;
      g.addEventListener('pointerdown', (ev) => this.onDown(id, ev));
      g.addEventListener('pointermove', (ev) => this.onMove(ev));
      g.addEventListener('pointerup', (ev) => this.onUp(ev, true));
      g.addEventListener('pointercancel', (ev) => this.onUp(ev, false));
    }
  }

  onDown(id, ev) {
    if (this.presses.has(ev.pointerId)) return;
    // sideways direction as the user sees it
    this.player.head.getWorldPosition(this.head);
    const toHead = new Vector3(this.head.x - ev.point.x, 0, this.head.z - ev.point.z).normalize();
    const right = new Vector3(toHead.z, 0, -toHead.x);
    this.presses.set(ev.pointerId, {
      id,
      start: ev.point.clone(),
      right,
      startYaw: this.ear.stand.rotation.y,
      spinning: false,
      time: performance.now(),
    });
    if (!this.detach.enabled) ev.target?.setPointerCapture?.(ev.pointerId);
  }

  onMove(ev) {
    const p = this.presses.get(ev.pointerId);
    if (!p) return;
    if (this.detach.enabled) {
      // the part is being dragged out (detach.js): this press is not a selection
      if (ev.point.distanceTo(p.start) > SPIN_START) p.moved = true;
      return;
    }
    const side = new Vector3().subVectors(ev.point, p.start).dot(p.right);
    if (!p.spinning && Math.abs(side) > SPIN_START) p.spinning = true;
    if (p.spinning) {
      this.ear.stand.rotation.y = p.startYaw + (side * SPIN_SPEED) / this.ear.stand.scale.x;
    }
  }

  onUp(ev, released) {
    const p = this.presses.get(ev.pointerId);
    if (!p) return;
    this.presses.delete(ev.pointerId);
    ev.target?.releasePointerCapture?.(ev.pointerId);
    if (!released || p.spinning || p.moved) return;
    // ignore very fast repeats (two pointers on one part, or a double trigger)
    const now = performance.now();
    if (now - this.lastSelect < 400) return;
    this.lastSelect = now;
    // a short press: select (or, without "Take parts out", press again to close)
    if (this.detach.enabled) {
      if (this.selection.selected !== p.id) this.selection.select(p.id);
    } else {
      this.selection.toggle(p.id);
    }
  }

  update(delta) {
    if (!this.ear) return;
    const pads = this.world.input?.xr?.gamepads;
    for (const hand of ['left', 'right']) {
      const x = pads?.[hand]?.getAxesValues('xr-standard-thumbstick')?.x ?? 0;
      if (Math.abs(x) > STICK_DEAD) this.ear.stand.rotation.y += x * STICK_SPEED * delta;
    }
  }
}
