import { AudioSource, AudioUtils } from '@iwsdk/core';
import { publicAssetUrl } from './assets.js';
import { PARTS } from './data/parts.js';
import { NOTES } from './hearing.js';

/**
 * All sound goes through the SDK's AudioSystem, which un-mutes audio when the XR
 * session starts (the lung project was missing this).
 *
 * Narration: recorded files public/audio/en/<id>.mp3 and public/audio/ar/<id>.mp3
 * (made with ElevenLabs). Each file found is used; for a missing file the browser's
 * own voice reads the text instead (often has no Arabic voice on the headset).
 *
 * Hearing demo: a looping tone for each note (public/audio/tones/<note>.wav).
 */
export class Narration {
  constructor(world) {
    this.world = world;
    this.master = 0.8; // Volume slider, 0 (off) … 1 (loudest)
    this.base = new Map(); // entity -> its own volume before the slider
    this.clips = new Map(); // "cochlea:en" -> entity
    this.chime = this.makeClip('audio/chime.mp3', 0.5);
    this.tones = new Map();
    for (const note of Object.keys(NOTES)) {
      this.tones.set(note, this.makeClip(`audio/tones/${note}.wav`, 0.25, true));
    }
    this.toneOn = null;
    this.findRecordings();
    this.unlockOnFirstInput();
  }

  makeClip(path, volume, loop = false) {
    const e = this.world.createEntity();
    this.base.set(e, volume);
    e.addComponent(AudioSource, {
      src: publicAssetUrl(path),
      volume: volume * this.master,
      positional: false,
      loop,
      autoplay: false,
    });
    return e;
  }

  // use every narration file that exists
  async findRecordings() {
    const checks = [];
    for (const p of PARTS) {
      for (const lang of ['en', 'ar']) {
        const path = p.audio?.[lang];
        if (!path) continue;
        checks.push(
          fetch(publicAssetUrl(path), { method: 'HEAD' })
            .then((r) => {
              const type = r.headers.get('content-type') || '';
              if (r.ok && type.startsWith('audio')) this.clips.set(`${p.id}:${lang}`, this.makeClip(path, 1));
            })
            .catch(() => {}),
        );
      }
    }
    await Promise.all(checks);
    console.info(`[narration] recorded files found: ${this.clips.size} of ${PARTS.length * 2}`);
  }

  // Volume slider: 0 = silent, 1 = loudest. Changes sounds that are already playing too.
  setVolume(v) {
    this.master = Math.min(1, Math.max(0, v));
    for (const [e, base] of this.base) AudioUtils.setVolume(e, base * this.master);
    // the browser voice can't change volume mid-sentence: silence it at 0
    if (this.master === 0) window.speechSynthesis?.cancel();
  }

  // short sound when a part is selected
  click() {
    AudioUtils.play(this.chime);
  }

  // read one part's text in one language; stops anything already playing
  speak(def, lang) {
    const clip = this.clips.get(`${def.id}:${lang}`);
    // stop the OTHER voices only: in the SDK a stop and a play on the same sound in one
    // frame cancel each other (the stop wins), so the voice would never start
    this.stop(clip);
    window.speechSynthesis?.cancel();
    if (clip) {
      AudioUtils.play(clip); // plays from the start again (Listen)
      return;
    }
    // fallback: browser voice
    const synth = window.speechSynthesis;
    if (!synth) return;
    const t = def[lang];
    const u = new SpeechSynthesisUtterance(`${t.name}. ${t.text}`);
    u.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
    const voice = synth.getVoices().find((v) => v.lang?.toLowerCase().startsWith(lang));
    if (voice) u.voice = voice;
    u.rate = lang === 'ar' ? 0.9 : 0.95;
    u.volume = this.master;
    if (this.master === 0) return;
    synth.speak(u);
  }

  // stop every voice (except `keep`, if given)
  stop(keep = null) {
    for (const clip of this.clips.values()) if (clip !== keep) AudioUtils.stop(clip);
    if (!keep) window.speechSynthesis?.cancel();
  }

  // The browser starts Web Audio switched off until the user clicks or presses a key.
  // The SDK only switches it on when XR starts, so also do it on the first click / key
  // in the page (2D view and the emulator).
  unlockOnFirstInput() {
    const unlock = () => {
      let ctx = null;
      this.world.player.head.traverse((o) => {
        if (o.type === 'AudioListener') ctx = o.context;
      });
      if (ctx && ctx.state !== 'running') ctx.resume();
    };
    for (const type of ['pointerdown', 'keydown', 'touchstart']) {
      window.addEventListener(type, unlock, { capture: true });
    }
  }

  // hearing demo tone: a note name to play it, null to stop
  tone(note) {
    if (note === this.toneOn) return;
    if (this.toneOn) AudioUtils.stop(this.tones.get(this.toneOn));
    this.toneOn = note;
    if (note) AudioUtils.play(this.tones.get(note));
  }
}
