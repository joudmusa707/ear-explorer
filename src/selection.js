import { createSystem, Pressed, Hovered, Vector3 } from '@iwsdk/core';
import { EarPart, ClickAction } from './ear-components.js';
import { EAR_SIZE } from './ear.js';

const FADED = 0.35; // opacity of the other parts while one is selected
const XRAY = 0.28; // opacity of the bony shell in X-ray view
const GLOW_SELECTED = 0.45;
const GLOW_HOVER = 0.18;

/**
 * Select a part → it glows, the others fade, the panel opens and the voice reads it.
 * Press the same part again, or ✕, to close.  Press another part to switch.
 * Presses on parts come from ear-input.js; other files call select, clear, setLang, setXray.
 */
export class SelectionSystem extends createSystem({
  hoveredParts: { required: [EarPart, Hovered] },
  pressedButtons: { required: [ClickAction, Pressed] },
}) {
  init() {
    this.ear = null; // { parts, earRoot } – set from index.js
    this.panel = null; // InfoPanel
    this.voice = null; // Narration
    this.selected = null; // part id
    this.lang = 'en';
    this.xray = false;
    this.fadeOthers = true; // off while "Take parts out" is on, so the ear stays solid
    this.listeners = new Set(); // functions called when the state changes (control panel)
    this.headPos = new Vector3();

    this.queries.hoveredParts.subscribe('qualify', () => this.applyLook());
    this.queries.hoveredParts.subscribe('disqualify', () => this.applyLook());
    this.queries.pressedButtons.subscribe('qualify', (e) => {
      const action = e.getValue(ClickAction, 'action');
      if (action === 'close') this.clear();
      if (action === 'lang') this.setLang(this.lang === 'en' ? 'ar' : 'en');
      if (action === 'listen') this.speak();
    });
  }

  get selectedDef() {
    return this.selected ? this.ear.parts.get(this.selected).def : null;
  }

  // press a part: open it, or close it if it is already open (called from ear-input.js)
  toggle(id) {
    if (id === this.selected) this.clear();
    else this.select(id);
  }

  select(id) {
    if (!this.ear.parts.has(id) || id === this.selected) return; // already open: don't restart the voice
    this.selected = id;
    this.voice.click();
    this.panel.show(this.selectedDef, this.lang);
    this.speak();
    this.changed();
  }

  clear() {
    this.selected = null;
    this.voice.stop();
    this.panel.hide();
    this.changed();
  }

  setLang(lang) {
    this.lang = lang;
    if (this.selected) {
      this.panel.show(this.selectedDef, lang);
      this.speak();
    }
    this.changed();
  }

  setXray(on) {
    this.xray = on;
    this.changed();
  }

  speak() {
    if (this.selected) this.voice.speak(this.selectedDef, this.lang);
  }

  changed() {
    this.applyLook();
    for (const fn of this.listeners) fn(this);
  }

  // colours and see-through, worked out from the whole state every time
  applyLook() {
    if (!this.ear) return;
    const hovered = new Set();
    for (const e of this.queries.hoveredParts.entities) hovered.add(e.getValue(EarPart, 'id'));
    for (const [id, part] of this.ear.parts) {
      const isSel = id === this.selected;
      const glow = isSel ? GLOW_SELECTED : hovered.has(id) ? GLOW_HOVER : 0;
      for (const m of part.meshes) {
        let opacity = 1;
        if (this.xray && m.xray) opacity = XRAY;
        if (this.selected && !isSel && this.fadeOthers) opacity = Math.min(opacity, FADED);
        const mat = m.mesh.material;
        mat.emissive.copy(m.color).multiplyScalar(glow);
        mat.opacity = opacity;
        mat.transparent = opacity < 1;
        mat.depthWrite = opacity >= 1;
        mat.needsUpdate = true;
      }
    }
  }

  update(delta) {
    if (!this.ear) return;
    this.player.head.getWorldPosition(this.headPos);
    this.panel.follow(this.ear.earRoot, this.headPos, EAR_SIZE, delta);
  }
}
