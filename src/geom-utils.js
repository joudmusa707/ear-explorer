import { Vector3, Matrix4 } from '@iwsdk/core';

// Positions of all vertices of the meshes under `root`, written in the space of `space`.
export function vertsIn(root, space) {
  space.updateWorldMatrix(true, true);
  const inv = new Matrix4().copy(space.matrixWorld).invert();
  const out = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    const m = new Matrix4().multiplyMatrices(inv, o.matrixWorld);
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) out.push(new Vector3().fromBufferAttribute(pos, i).applyMatrix4(m));
  });
  return out;
}

export function centroid(pts) {
  const c = new Vector3();
  for (const p of pts) c.add(p);
  return c.multiplyScalar(1 / Math.max(1, pts.length));
}

// Principal axes of a point cloud: [longest, middle, shortest] (unit vectors)
export function principalAxes(pts) {
  const c = centroid(pts);
  const a = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of pts) {
    const d = [p.x - c.x, p.y - c.y, p.z - c.z];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) a[i][j] += d[i] * d[j];
  }
  // Jacobi eigenvalue method for a symmetric 3x3 matrix
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 30; sweep++) {
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(a[p][q]) < 1e-12) continue;
      const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const cs = 1 / Math.sqrt(t * t + 1);
      const sn = t * cs;
      for (let k = 0; k < 3; k++) {
        const akp = a[k][p];
        const akq = a[k][q];
        a[k][p] = cs * akp - sn * akq;
        a[k][q] = sn * akp + cs * akq;
      }
      for (let k = 0; k < 3; k++) {
        const apk = a[p][k];
        const aqk = a[q][k];
        a[p][k] = cs * apk - sn * aqk;
        a[q][k] = sn * apk + cs * aqk;
      }
      for (let k = 0; k < 3; k++) {
        const vkp = v[k][p];
        const vkq = v[k][q];
        v[k][p] = cs * vkp - sn * vkq;
        v[k][q] = sn * vkp + cs * vkq;
      }
    }
  }
  const order = [0, 1, 2].sort((i, j) => a[j][j] - a[i][i]);
  return { center: c, axes: order.map((i) => new Vector3(v[0][i], v[1][i], v[2][i]).normalize()) };
}

// Split points into two groups (simple k-means), e.g. the two canals stored in one mesh
export function splitInTwo(pts) {
  let a = pts[0];
  let b = pts[0];
  for (const p of pts) if (p.distanceToSquared(pts[0]) > b.distanceToSquared(pts[0])) b = p;
  for (const p of pts) if (p.distanceToSquared(b) > a.distanceToSquared(b)) a = p;
  let ca = a.clone();
  let cb = b.clone();
  let ga = [];
  let gb = [];
  for (let it = 0; it < 12; it++) {
    ga = [];
    gb = [];
    for (const p of pts) (p.distanceToSquared(ca) < p.distanceToSquared(cb) ? ga : gb).push(p);
    ca = centroid(ga);
    cb = centroid(gb);
  }
  return [ga, gb];
}

/**
 * Centre line of a loop-shaped tube (a canal): `bins` points going round the loop.
 * Returns null where a bin had no vertices (those are skipped when moving).
 */
export function loopCenterline(pts, bins = 72) {
  const { center, axes } = principalAxes(pts);
  const [u, w, n] = axes; // u, w span the loop's plane; n is its normal
  const sums = Array.from({ length: bins }, () => ({ p: new Vector3(), k: 0 }));
  const d = new Vector3();
  for (const p of pts) {
    d.subVectors(p, center);
    const ang = Math.atan2(d.dot(w), d.dot(u));
    const i = Math.floor(((ang + Math.PI) / (2 * Math.PI)) * bins) % bins;
    sums[i].p.add(p);
    sums[i].k++;
  }
  const line = sums.map((s) => (s.k ? s.p.multiplyScalar(1 / s.k) : null));
  // fill empty bins from their neighbours so a particle can always move on
  for (let i = 0; i < bins; i++) {
    if (line[i]) continue;
    for (let k = 1; k < bins; k++) {
      const q = line[(i + k) % bins] || line[(i - k + bins) % bins];
      if (q) {
        line[i] = q.clone();
        break;
      }
    }
  }
  return { center, normal: n, line };
}

// Point on a closed centre line at position t (0..1 goes once round)
export function pointOnLoop(line, t, out) {
  const n = line.length;
  const f = (((t % 1) + 1) % 1) * n;
  const i = Math.floor(f);
  return out.lerpVectors(line[i % n], line[(i + 1) % n], f - i);
}
