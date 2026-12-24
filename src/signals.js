import {
  Points,
  BufferGeometry,
  Float32BufferAttribute,
  PointsMaterial,
  AdditiveBlending,
  Vector3,
} from '@iwsdk/core';
import { vertsIn, principalAxes, centroid } from './geom-utils.js';

/**
 * Glowing dots that run along a nerve, from the organ end to the brain end.
 * `rate` (0..1) sets how many signals are sent; 0 = none.
 * Added as a child of the nerve's part, so it moves with it.
 */
export class NerveSignals {
  constructor(nervePart, organCenter, { count = 90, color = 0xfff27a, size = 0.006 } = {}) {
    const pts = vertsIn(nervePart.group, nervePart.group);
    const { center, axes } = principalAxes(pts);
    const axis = axes[0].clone();
    // make the axis point from the organ end towards the brain end
    if (axis.dot(new Vector3().subVectors(center, organCenter)) < 0) axis.negate();
    const proj = pts.map((p) => axis.dot(new Vector3().subVectors(p, center)));
    const min = Math.min(...proj);
    const max = Math.max(...proj);
    // start points: the organ end of the fibres; end point: the middle of the brain end
    this.starts = pts.filter((_, i) => (proj[i] - min) / (max - min) < 0.35);
    const endPts = pts.filter((_, i) => (proj[i] - min) / (max - min) > 0.92);
    this.end = centroid(endPts.length ? endPts : pts);
    this.mid = center.clone();

    this.count = count;
    this.rate = 0;
    this.life = new Float32Array(count).fill(-1); // -1 = not running
    this.from = Array.from({ length: count }, () => new Vector3());
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(new Float32Array(count * 3), 3));
    this.points = new Points(
      geo,
      new PointsMaterial({
        color,
        size,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    nervePart.group.add(this.points);
    this.tmp = new Vector3();
  }

  update(dt) {
    const pos = this.points.geometry.attributes.position;
    let spawn = this.rate * this.count * dt * 1.2; // signals to start this frame
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] < 0 && spawn > Math.random()) {
        spawn -= 1;
        this.life[i] = 0;
        this.from[i].copy(this.starts[(Math.random() * this.starts.length) | 0]);
      }
      if (this.life[i] < 0) {
        pos.setXYZ(i, 0, -999, 0); // hidden
        continue;
      }
      this.life[i] += dt / 1.1; // 1.1 s from organ to brain
      if (this.life[i] >= 1) {
        this.life[i] = -1;
        pos.setXYZ(i, 0, -999, 0);
        continue;
      }
      // curved path: start of the fibre → middle of the nerve → brain end
      const t = this.life[i];
      const a = (1 - t) * (1 - t);
      const b = 2 * (1 - t) * t;
      const c = t * t;
      const p = this.tmp
        .copy(this.from[i])
        .multiplyScalar(a)
        .addScaledVector(this.mid, b)
        .addScaledVector(this.end, c);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    pos.needsUpdate = true;
    this.points.visible = this.rate > 0 || this.life.some((l) => l >= 0);
  }
}
