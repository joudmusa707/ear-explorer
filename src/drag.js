import { Vector3 } from '@iwsdk/core';

/**
 * Point-and-drag for an object whose parent is the scene (world space).
 * Works the same with the mouse, a controller ray and a hand ray, so the user always
 * SEES the ray hitting the object (grab components hide the ray instead).
 *
 *   one pointer  : hold the trigger / pinch / mouse button and move → the object moves
 *   two pointers : (both hands on it) pull apart / together → resize, twist → turn
 *
 * `target`  – the Object3D that moves (its parent must be the scene)
 * `hit`     – the Object3D the pointer must press on (the target or a child of it)
 * options   – scale: true to allow two-hand resize/turn, min/max scale, onChange(),
 *             limit(position): keeps the object where the user can still reach it
 */
export function makeDraggable(target, hit, { scale = false, minScale = 0.5, maxScale = 6, onChange, limit } = {}) {
  const pointers = new Map(); // pointerId -> current world point
  let start = null; // snapshot when the set of pointers changed

  const snapshot = () => {
    const pts = [...pointers.values()].map((p) => p.clone());
    start = {
      pts,
      pos: target.position.clone(),
      scale: target.scale.x,
      rotY: target.rotation.y,
    };
  };

  hit.addEventListener('pointerdown', (ev) => {
    pointers.set(ev.pointerId, ev.point.clone());
    ev.target?.setPointerCapture?.(ev.pointerId); // keep the drag when the ray slips off
    snapshot();
  });

  hit.addEventListener('pointermove', (ev) => {
    if (!pointers.has(ev.pointerId)) return;
    pointers.get(ev.pointerId).copy(ev.point);
    const now = [...pointers.values()];
    if (now.length === 1 || !scale) {
      // move by how far the pointer's point moved
      target.position.copy(start.pos).add(new Vector3().subVectors(now[0], start.pts[0]));
    } else {
      // two pointers: middle point moves, distance resizes, angle turns (around up)
      const [a0, b0] = start.pts;
      const [a1, b1] = now;
      const mid0 = new Vector3().addVectors(a0, b0).multiplyScalar(0.5);
      const mid1 = new Vector3().addVectors(a1, b1).multiplyScalar(0.5);
      const d0 = Math.max(1e-3, a0.distanceTo(b0));
      const s = Math.min(maxScale, Math.max(minScale, (start.scale * a1.distanceTo(b1)) / d0));
      const ang0 = Math.atan2(b0.x - a0.x, b0.z - a0.z);
      const ang1 = Math.atan2(b1.x - a1.x, b1.z - a1.z);
      target.scale.setScalar(s);
      target.rotation.y = start.rotY + (ang1 - ang0);
      target.position.copy(start.pos).add(mid1.sub(mid0));
    }
    limit?.(target.position);
    onChange?.();
  });

  const end = (ev) => {
    if (!pointers.delete(ev.pointerId)) return;
    ev.target?.releasePointerCapture?.(ev.pointerId);
    if (pointers.size) snapshot();
    onChange?.();
  };
  hit.addEventListener('pointerup', end);
  hit.addEventListener('pointercancel', end);

  return { isDragging: () => pointers.size > 0 };
}
