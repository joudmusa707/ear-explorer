import {
  createSystem,
  Points,
  Mesh,
  BoxGeometry,
  MeshStandardMaterial,
  BufferGeometry,
  Float32BufferAttribute,
  PointsMaterial,
  AdditiveBlending,
  Vector3,
  Quaternion,
  Euler,
} from '@iwsdk/core';
import { vertsIn, centroid, splitInTwo, loopCenterline, pointOnLoop } from './geom-utils.js';
import { NerveSignals } from './signals.js';

const PER_LOOP = 45; // fluid particles in each canal
const ADAPT_TIME = 3; // s: if you keep turning steadily, the fluid catches up and the signal fades
const FLOW_GAIN = 0.12; // how far round the loop the fluid moves per rad/s of head turn
const CRYSTALS = 10;

/**
 * Stage 7 – Balance demo. Uses the user's REAL head movement:
 *   turning the head left/right ("no")  → fluid moves in the lateral (horizontal) canal
 *   nodding up/down ("yes")             → fluid moves in the vertical canals
 * The fluid lags behind the head, then catches up – exactly what the hair cells feel.
 * Loose crystals: show what happens in BPPV, a common cause of vertigo.
 */
export class BalanceSystem extends createSystem({}) {
  init() {
    this.ready = false;
    this.on = false;
    this.crystalsLoose = false;
    this.prevQ = new Quaternion();
    this.hasPrev = false;
    this.yaw = 0;
    this.pitch = 0; // head turn speeds, rad/s
    this.yawSlow = 0;
    this.pitchSlow = 0;
    this.tmp = new Vector3();
  }

  setup(ear) {
    const canals = ear.parts.get('canals');
    const nerve = ear.parts.get('vestibular_nerve');
    if (!canals || !nerve) return;

    // one loop per canal: the lateral canal mesh + the other mesh split in two
    const loops = [];
    for (const node of canals.group.children) {
      const pts = vertsIn(node, canals.group);
      if (!pts.length) continue;
      const horizontal = node.name.includes('lateral');
      const groups = horizontal ? [pts] : splitInTwo(pts);
      for (const g of groups) loops.push({ ...loopCenterline(g), horizontal });
    }
    this.loops = loops.map((l) => ({
      ...l,
      phase: new Float32Array(PER_LOOP).map((_, i) => i / PER_LOOP),
      offset: 0,
    }));

    // fluid particles (one Points object for all loops)
    const n = this.loops.length * PER_LOOP;
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(new Float32Array(n * 3), 3));
    this.fluid = new Points(
      geo,
      new PointsMaterial({
        color: 0x7fe7ff,
        size: 0.005,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.fluid.frustumCulled = false;
    this.fluid.visible = false;
    canals.group.add(this.fluid);

    // crystals (otoconia), start at the junction of the canals
    const lateral = this.loops.find((l) => l.horizontal) || this.loops[0];
    this.vertical = this.loops.find((l) => !l.horizontal) || this.loops[0];
    const junction = centroid(this.loops.map((l) => l.center));
    const crystalSize = lateral.line[0].distanceTo(lateral.center) * 0.06;
    this.crystals = Array.from({ length: CRYSTALS }, (_, i) => {
      const c = new Mesh(
        new BoxGeometry(crystalSize, crystalSize * 0.6, crystalSize * 0.6),
        new MeshStandardMaterial({ color: 0xffffff, emissive: 0x555555, roughness: 0.3 }),
      );
      c.visible = false;
      c.userData.home = junction.clone().add(
        new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(crystalSize * 4),
      );
      c.userData.t = i / CRYSTALS * 0.08; // position round the vertical canal when loose
      c.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      canals.group.add(c);
      return c;
    });

    this.signals = new NerveSignals(nerve, centroid(this.loops.map((l) => l.center)), { color: 0x9dfcff });
    this.ready = true;
  }

  setOn(on) {
    this.on = on;
    if (!this.ready) return;
    this.fluid.visible = on;
    for (const c of this.crystals) c.visible = on;
  }

  setCrystalsLoose(loose) {
    this.crystalsLoose = loose;
  }

  update(delta) {
    if (!this.ready) return;
    const dt = Math.min(Math.max(delta, 1e-3), 0.05);

    // --- head turn speed from the real head (world yaw, head-local pitch) ---
    const q = this.player.head.getWorldQuaternion(new Quaternion());
    if (this.hasPrev) {
      const dq = q.clone().multiply(this.prevQ.clone().invert()); // world-frame change
      const e = new Euler().setFromQuaternion(dq, 'YXZ');
      const prevEuler = new Euler().setFromQuaternion(this.prevQ, 'YXZ');
      const nowEuler = new Euler().setFromQuaternion(q, 'YXZ');
      const rawYaw = e.y / dt;
      let dPitch = nowEuler.x - prevEuler.x;
      if (Math.abs(dPitch) > Math.PI) dPitch = 0;
      const rawPitch = dPitch / dt;
      this.yaw += (rawYaw - this.yaw) * Math.min(1, dt * 12); // smooth sensor noise
      this.pitch += (rawPitch - this.pitch) * Math.min(1, dt * 12);
    }
    this.prevQ.copy(q);
    this.hasPrev = true;
    // the fluid lags: relative flow = -(turn speed - slow average of turn speed)
    this.yawSlow += (this.yaw - this.yawSlow) * (dt / ADAPT_TIME);
    this.pitchSlow += (this.pitch - this.pitchSlow) * (dt / ADAPT_TIME);
    const flowYaw = -(this.yaw - this.yawSlow);
    const flowPitch = -(this.pitch - this.pitchSlow);

    if (!this.on) {
      this.signals.rate = 0;
      this.signals.update(dt);
      return;
    }

    // --- move the fluid ---
    const pos = this.fluid.geometry.attributes.position;
    let k = 0;
    for (const loop of this.loops) {
      const flow = loop.horizontal ? flowYaw : flowPitch;
      loop.offset += flow * FLOW_GAIN * dt;
      for (let i = 0; i < PER_LOOP; i++, k++) {
        const p = pointOnLoop(loop.line, loop.phase[i] + loop.offset, this.tmp);
        pos.setXYZ(k, p.x, p.y, p.z);
      }
    }
    pos.needsUpdate = true;
    this.fluid.material.size = 0.004 + Math.min(0.006, Math.abs(flowYaw) + Math.abs(flowPitch)) * 0.8;

    // --- crystals: resting in place, or (loose) rolling round a vertical canal ---
    for (const c of this.crystals) {
      if (this.crystalsLoose) {
        // gravity keeps them sliding after a head movement: extra flow that should not be there
        c.userData.t += (flowPitch * FLOW_GAIN * 1.5 + 0.01) * dt;
        pointOnLoop(this.vertical.line, c.userData.t, c.position);
      } else {
        c.position.lerp(c.userData.home, Math.min(1, dt * 3));
      }
      c.rotation.x += dt * 0.7;
    }

    // --- signals to the brain: more when the fluid moves (and with loose crystals) ---
    const strength = Math.min(1, (Math.abs(flowYaw) + Math.abs(flowPitch)) * 0.8);
    this.signals.rate = 0.08 + strength * 0.9 + (this.crystalsLoose ? 0.35 : 0);
    this.signals.update(dt);
  }
}
