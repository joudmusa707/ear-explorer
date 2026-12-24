import {
  createSystem,
  Mesh,
  MeshBasicMaterial,
  TorusGeometry,
  Float32BufferAttribute,
  AdditiveBlending,
  Vector3,
  Color,
} from '@iwsdk/core';
import { vertsIn, principalAxes, centroid } from './geom-utils.js';
import { NerveSignals } from './signals.js';

// The three notes are pure tones at standard hearing-test (audiogram) frequencies.
// Where each one peaks along the cochlea (0 = base/entrance, 1 = apex/tip) comes from the
// Greenwood function, the standard map of pitch to place in the human cochlea:
//   f = 165.4 × (10^(2.1·x) − 0.88),  x = distance from the apex (0 … 1)
// hz = how many pulses per second the rings and the tone make (just for the animation).
// Sounds: public/audio/tones/low|mid|high.wav, made by a small Python script.
const fromBase = (f) => 1 - Math.log10(f / 165.4 + 0.88) / 2.1;
export const NOTES = {
  high: { freq: 8000, peak: fromBase(8000), label: 'High', hz: 4 }, //  ≈ 0.19 – near the entrance
  mid: { freq: 2000, peak: fromBase(2000), label: 'Mid', hz: 2.5 }, //  ≈ 0.47 – middle
  low: { freq: 250, peak: fromBase(250), label: 'Low', hz: 1.5 }, //    ≈ 0.82 – near the tip
};
const WAVE_COLOR = new Color(0x4fd1e8);

/**
 * Stage 6 – Hearing demo.
 *   1. sound rings arrive at the entrance of the cochlea
 *   2. a travelling wave runs along the cochlea and peaks at the note's place
 *   3. signals run down the cochlear nerve to the brain
 */
export class HearingSystem extends createSystem({}) {
  init() {
    this.ready = false;
    this.on = false;
    this.note = 'mid';
    this.time = 0;
    this.voice = null; // Narration, for the tone – set from index.js
  }

  // called once from index.js after the ear is built
  setup(ear) {
    const cochlea = ear.parts.get('cochlea');
    const canals = ear.parts.get('canals');
    const nerve = ear.parts.get('cochlear_nerve');
    if (!cochlea || !canals || !nerve) return;

    // --- the cochlea's long axis, from base (next to the balance organ) to apex ---
    const inside = [];
    cochlea.group.traverse((o) => {
      if (o.isMesh && o.material.name.startsWith('CochleaInside')) inside.push(o);
    });
    const insidePts = inside.flatMap((m) => vertsIn(m, cochlea.group));
    const { center, axes } = principalAxes(insidePts);
    const axis = axes[0].clone();
    const canalCenter = centroid(vertsIn(canals.group, cochlea.group));
    if (axis.dot(new Vector3().subVectors(canalCenter, center)) > 0) axis.negate(); // now points base → apex
    const proj = insidePts.map((p) => axis.dot(new Vector3().subVectors(p, center)));
    const tMin = Math.min(...proj);
    const tMax = Math.max(...proj);
    this.base = center.clone().addScaledVector(axis, tMin);

    // --- glowing copy of the cochlea shell, coloured per vertex every frame ---
    const shell = cochlea.meshes.find((m) => m.xray)?.mesh;
    this.overlays = [];
    for (const m of shell ? [shell] : []) {
      const geo = m.geometry.clone();
      const pos = geo.attributes.position;
      const along = new Float32Array(pos.count); // 0 base … 1 apex, <0 = not cochlea
      const v = new Vector3();
      const toGroup = vertsIn(m, cochlea.group);
      for (let i = 0; i < pos.count; i++) {
        v.copy(toGroup[i]);
        along[i] = (axis.dot(v.sub(center)) - tMin) / (tMax - tMin);
      }
      geo.setAttribute('color', new Float32BufferAttribute(new Float32Array(pos.count * 3), 3));
      const overlay = new Mesh(
        geo,
        new MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          blending: AdditiveBlending,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        }),
      );
      overlay.renderOrder = 4;
      overlay.visible = false;
      m.add(overlay); // same place as the shell
      this.overlays.push({ overlay, along });
    }

    // --- sound rings coming in towards the base ---
    const nerveCenter = centroid(vertsIn(nerve.group, cochlea.group));
    this.inDir = new Vector3().subVectors(this.base, nerveCenter).normalize(); // away from the nerve
    const size = (tMax - tMin) * 0.35;
    this.rings = [0, 1, 2].map(() => {
      const r = new Mesh(
        new TorusGeometry(size, size * 0.04, 8, 48),
        new MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }),
      );
      r.visible = false;
      cochlea.group.add(r);
      return r;
    });
    this.ringTravel = (tMax - tMin) * 1.6;

    // --- signals down the cochlear nerve ---
    this.signals = new NerveSignals(nerve, center, { color: 0xfff27a });
    this.ready = true;
  }

  setOn(on) {
    this.on = on;
    this.voice?.tone(on ? this.note : null); // hear the note while watching it
    if (!this.ready) return;
    for (const o of this.overlays) o.overlay.visible = on;
    for (const r of this.rings) r.visible = on;
  }

  setNote(note) {
    if (!NOTES[note]) return;
    this.note = note;
    if (this.on) this.voice?.tone(note);
  }

  update(delta) {
    if (!this.ready) return;
    const dt = Math.min(delta, 0.05);
    this.time += dt;
    const note = NOTES[this.note];

    // sound rings: move in, grow and fade
    const cycle = 1 / note.hz;
    this.rings.forEach((r, i) => {
      const u = ((this.time / cycle + i / 3) % 1 + 1) % 1; // 0 far … 1 at the base
      r.position.copy(this.base).addScaledVector(this.inDir, (1 - u) * this.ringTravel);
      r.lookAt(r.parent.localToWorld(this.base.clone()));
      r.scale.setScalar(0.4 + 0.6 * u);
      r.material.opacity = this.on ? Math.sin(Math.PI * u) * 0.8 : 0;
    });

    // travelling wave on the cochlea: grows until the note's place, then dies quickly
    if (this.on) {
      for (const { overlay, along } of this.overlays) {
        const col = overlay.geometry.attributes.color;
        for (let i = 0; i < along.length; i++) {
          const t = along[i];
          let k = 0;
          if (t >= 0 && t <= 1) {
            const env = t <= note.peak ? 0.15 + 0.85 * (t / note.peak) : Math.exp(-(((t - note.peak) / 0.07) ** 2));
            const wave = Math.max(0, Math.sin(2 * Math.PI * (note.hz * this.time - t * 3)));
            k = env * wave * 1.4;
          }
          col.setXYZ(i, WAVE_COLOR.r * k, WAVE_COLOR.g * k, WAVE_COLOR.b * k);
        }
        col.needsUpdate = true;
      }
    }

    this.signals.rate = this.on ? 0.6 : 0;
    this.signals.update(dt);
  }
}
