import { VisibilityState } from '@iwsdk/core';
import { STAND_START, MIN_SCALE, MAX_SCALE } from './ear.js';
import { PARTS } from './data/parts.js';
import { NOTES } from './hearing.js';

/**
 * Connects the control panel and the keyboard to the systems.
 * `sys` = { selection, hearing, balance, detach }
 */
export function setupControls(world, ear, sys) {
  const { selection, hearing, balance, detach, panelHandle } = sys;
  const panel = world.getSceneObject('controls-panel');
  if (!panel) console.warn('[controls] controls-panel not found in the scene');
  const el = (id) => panel?.getElementById(id);
  const ui = {
    xr: el('xr-button'),
    exit: el('exit-button'),
    en: el('lang-en-button'),
    ar: el('lang-ar-button'),
    volume: el('volume-slider'),
    xray: el('xray-toggle'),
    zoomIn: el('zoom-in-button'),
    zoomOut: el('zoom-out-button'),
    zoomValue: el('zoom-value'),
    hearing: el('hearing-toggle'),
    notes: { low: el('note-low-button'), mid: el('note-mid-button'), high: el('note-high-button') },
    balance: el('balance-toggle'),
    crystals: el('crystals-toggle'),
    detach: el('detach-toggle'),
    reset: el('reset-button'),
  };

  const { stand } = ear;
  const startQuat = stand.quaternion.clone();

  // ---- actions (used by the panel and the keyboard) ----
  const act = {
    zoom(factor) {
      stand.scale.setScalar(Math.min(MAX_SCALE, Math.max(MIN_SCALE, stand.scale.x * factor)));
      refresh();
    },
    turn(deg) {
      stand.rotation.y += (deg * Math.PI) / 180;
    },
    hearing(on) {
      hearing.setOn(on);
      refresh();
    },
    note(n) {
      hearing.setNote(n);
      if (!hearing.on) hearing.setOn(true);
      refresh();
    },
    balance(on) {
      balance.setOn(on);
      if (!on) balance.setCrystalsLoose(false);
      refresh();
    },
    crystals(on) {
      if (on && !balance.on) balance.setOn(true);
      balance.setCrystalsLoose(on);
      refresh();
    },
    detach(on) {
      detach.setEnabled(on);
      selection.fadeOthers = !on;
      selection.applyLook();
      refresh();
    },
    reset() {
      stand.position.copy(STAND_START);
      stand.quaternion.copy(startQuat);
      stand.scale.setScalar(1);
      selection.clear();
      selection.setXray(false);
      hearing.setOn(false);
      balance.setOn(false);
      balance.setCrystalsLoose(false);
      act.detach(false);
      panelHandle?.reset();
    },
  };

  // ---- XR enter / exit (the click on "Start in XR" also unlocks sound) ----
  ui.xr?.addEventListener('click', () => world.launchXR());
  ui.exit?.addEventListener('click', () => world.exitXR());
  world.visibilityState.subscribe((state) => {
    const is2D = state === VisibilityState.NonImmersive;
    ui.xr?.setProperties({ display: is2D ? 'flex' : 'none' });
    ui.exit?.setProperties({ display: is2D ? 'none' : 'flex' });
  });

  ui.en?.addEventListener('click', () => selection.setLang('en'));
  ui.ar?.addEventListener('click', () => selection.setLang('ar'));
  ui.xray?.setProperties({ onCheckedChange: (on) => selection.setXray(on) });
  // volume slider: 0 = off, 100 = loudest (voice, chime and demo tones)
  ui.volume?.setProperties({
    min: 0,
    max: 100,
    step: 5,
    value: Math.round(selection.voice.master * 100),
    leftLabel: 'Off',
    rightLabel: 'Loud',
    // the kit's slider only moves when we give it the new value back
    onValueChange: (v) => {
      selection.voice.setVolume(v / 100);
      ui.volume?.setProperties({ value: v });
    },
  });
  ui.zoomIn?.setProperties({ icon: true });
  ui.zoomOut?.setProperties({ icon: true });
  ui.zoomIn?.addEventListener('click', () => act.zoom(1.3));
  ui.zoomOut?.addEventListener('click', () => act.zoom(1 / 1.3));
  ui.hearing?.setProperties({ onCheckedChange: (on) => act.hearing(on) });
  for (const n of Object.keys(NOTES)) ui.notes[n]?.addEventListener('click', () => act.note(n));
  ui.balance?.setProperties({ onCheckedChange: (on) => act.balance(on) });
  ui.crystals?.setProperties({ onCheckedChange: (on) => act.crystals(on) });
  ui.detach?.setProperties({ onCheckedChange: (on) => act.detach(on) });
  ui.reset?.addEventListener('click', act.reset);

  // ---- show the current state on the panel ----
  let lastZoom = '';
  function refresh() {
    ui.en?.setProperties({ variant: selection.lang === 'en' ? 'primary' : 'secondary' });
    ui.ar?.setProperties({ variant: selection.lang === 'ar' ? 'primary' : 'secondary' });
    ui.xray?.setProperties({ checked: selection.xray });
    ui.hearing?.setProperties({ checked: hearing.on });
    for (const n of Object.keys(NOTES)) {
      ui.notes[n]?.setProperties({ variant: hearing.note === n ? 'primary' : 'secondary' });
    }
    ui.balance?.setProperties({ checked: balance.on });
    ui.crystals?.setProperties({ checked: balance.crystalsLoose });
    ui.detach?.setProperties({ checked: detach.enabled });
    const z = `${stand.scale.x.toFixed(1)}x`;
    if (z !== lastZoom) {
      lastZoom = z;
      ui.zoomValue?.setProperties({ text: z });
    }
  }
  selection.listeners.add(refresh);
  ear.onScale = refresh; // resizing with two hands updates the size shown
  refresh();

  // ---- keyboard, for testing in the 2D view (not inside XR) ----
  // 1-5 select a part · Esc close · L language · X X-ray · + / - size · [ ] turn · R reset
  // H hearing · N next note · B balance · C crystals · D take parts out
  const noteKeys = Object.keys(NOTES);
  // Only outside XR: inside XR the emulator uses the keyboard for the controllers
  // (W A S D Q E R X Z …), and the same keys must not also change the scene.
  let inXR = false;
  world.visibilityState.subscribe((state) => {
    inXR = state !== VisibilityState.NonImmersive;
  });
  window.addEventListener('keydown', (e) => {
    if (e.repeat || inXR) return;
    const key = e.key.toLowerCase();
    const part = PARTS.find((p) => p.key === e.key);
    if (part) selection.select(part.id);
    else if (e.key === 'Escape') selection.clear();
    else if (key === 'l') selection.setLang(selection.lang === 'en' ? 'ar' : 'en');
    else if (key === 'x') selection.setXray(!selection.xray);
    else if (e.key === '+' || e.key === '=') act.zoom(1.3);
    else if (e.key === '-') act.zoom(1 / 1.3);
    else if (key === 'r') act.reset();
    else if (e.key === '[') act.turn(30);
    else if (e.key === ']') act.turn(-30);
    else if (key === 'h') act.hearing(!hearing.on);
    else if (key === 'n') act.note(noteKeys[(noteKeys.indexOf(hearing.note) + 1) % noteKeys.length]);
    else if (key === 'b') act.balance(!balance.on);
    else if (key === 'c') act.crystals(!balance.crystalsLoose);
    else if (key === 'd') act.detach(!detach.enabled);
  });

  return { refresh, act };
}
