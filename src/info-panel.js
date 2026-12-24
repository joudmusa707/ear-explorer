import {
  RayInteractable,
  PokeInteractable,
  Group,
  Mesh,
  PlaneGeometry,
  MeshBasicMaterial,
  CanvasTexture,
  SRGBColorSpace,
  Vector3,
} from '@iwsdk/core';
import { ClickAction } from './ear-components.js';

// The description panel is drawn on a <canvas>. The browser's canvas joins
// Arabic letters and writes right-to-left correctly, which the UI kit may not.

const W = 1024; // canvas pixels
const H = 640;
const PANEL_W = 0.44; // metres
const PANEL_H = (PANEL_W * H) / W;
const FONT = "'Noto Sans Arabic', 'Segoe UI', Tahoma, Arial, sans-serif";
const COLORS = {
  bg: 'rgba(22, 25, 31, 0.94)',
  border: '#4fd1e8',
  group: '#4fd1e8',
  title: '#f4f5f7',
  text: '#d9dce1',
  hint: '#8a9099',
};
const LABELS = {
  en: { lang: 'عربي', listen: '▶  Listen', close: '✕', hint: 'Point at another part to switch' },
  ar: { lang: 'English', listen: 'استمع  ▶', close: '✕', hint: 'وجّه إلى جزء آخر للتبديل' },
};

function makeCanvasPlane(cw, ch, w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const mesh = new Mesh(
    new PlaneGeometry(w, h),
    new MeshBasicMaterial({ map: texture, transparent: true }),
  );
  mesh.renderOrder = 10;
  return { canvas, ctx: canvas.getContext('2d'), texture, mesh };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// split text into lines that fit maxWidth (works for English and Arabic)
function wrap(ctx, text, maxWidth) {
  const words = text.split(/\s+/u);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export class InfoPanel {
  constructor(world) {
    this.root = new Group();
    this.root.visible = false;
    this.entity = world.createTransformEntity(this.root);

    this.body = makeCanvasPlane(W, H, PANEL_W, PANEL_H);
    this.root.add(this.body.mesh);

    // buttons: each is its own entity with ClickAction, under the panel
    const bw = 0.13;
    const bh = 0.045;
    const y = -PANEL_H / 2 - bh / 2 - 0.012;
    this.buttons = {
      listen: this.makeButton(world, 'listen', bw, bh, -0.135, y),
      lang: this.makeButton(world, 'lang', bw, bh, 0.01, y),
      close: this.makeButton(world, 'close', bh, bh, 0.175, y),
    };

    this.target = new Vector3();
    this.lookTarget = new Vector3();
    this.first = true;
  }

  makeButton(world, action, w, h, x, y) {
    const b = makeCanvasPlane(256, Math.round((256 * h) / w), w, h);
    b.mesh.position.set(x, y, 0.002);
    this.root.add(b.mesh);
    const e = world.createTransformEntity(b.mesh, { parent: this.entity });
    e.addComponent(ClickAction, { action });
    e.addComponent(RayInteractable);
    e.addComponent(PokeInteractable);
    return b;
  }

  drawButton(b, text, primary) {
    const { ctx, canvas } = b;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    roundRect(ctx, 4, 4, canvas.width - 8, canvas.height - 8, canvas.height / 2 - 4);
    ctx.fillStyle = primary ? '#4fd1e8' : 'rgba(45, 50, 60, 0.95)';
    ctx.fill();
    ctx.fillStyle = primary ? '#0d1b20' : '#f4f5f7';
    ctx.font = `600 ${Math.round(canvas.height * 0.42)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);
    b.texture.needsUpdate = true;
  }

  show(def, lang) {
    const t = def[lang];
    const rtl = lang === 'ar';
    const { ctx } = this.body;
    const pad = 48;
    ctx.clearRect(0, 0, W, H);
    roundRect(ctx, 6, 6, W - 12, H - 12, 36);
    ctx.fillStyle = COLORS.bg;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = COLORS.border;
    ctx.stroke();

    ctx.direction = rtl ? 'rtl' : 'ltr';
    ctx.textAlign = rtl ? 'right' : 'left';
    ctx.textBaseline = 'alphabetic';
    const x = rtl ? W - pad : pad;

    ctx.fillStyle = COLORS.group;
    ctx.font = `700 30px ${FONT}`;
    ctx.fillText(rtl ? t.group : t.group.toUpperCase(), x, pad + 26);

    ctx.fillStyle = COLORS.title;
    ctx.font = `700 60px ${FONT}`;
    ctx.fillText(t.name, x, pad + 100);

    ctx.fillStyle = COLORS.text;
    ctx.font = `400 ${rtl ? 36 : 34}px ${FONT}`;
    const lineH = rtl ? 58 : 50;
    let y = pad + 170;
    for (const line of wrap(ctx, t.text, W - pad * 2)) {
      ctx.fillText(line, x, y);
      y += lineH;
    }

    ctx.fillStyle = COLORS.hint;
    ctx.font = `400 26px ${FONT}`;
    ctx.fillText(LABELS[lang].hint, x, H - pad + 6);
    this.body.texture.needsUpdate = true;

    const L = LABELS[lang];
    this.drawButton(this.buttons.listen, L.listen, true);
    this.drawButton(this.buttons.lang, L.lang, false);
    this.drawButton(this.buttons.close, L.close, false);

    if (!this.root.visible) this.first = true;
    this.root.visible = true;
  }

  hide() {
    this.root.visible = false;
    this.root.position.set(0, -100, 0); // out of reach, so hidden buttons can't be clicked
  }

  // keep the panel to the right of the ear (as the user sees it), facing the user.
  // It only changes side when the user has walked more than 40° round the ear,
  // so it does not swing about with every small head movement.
  follow(earRoot, headPos, earSize, dt) {
    if (!this.root.visible) return;
    const scale = earRoot.scale.x;
    const ear = earRoot.position;
    const toHead = this.lookTarget.set(headPos.x - ear.x, 0, headPos.z - ear.z);
    if (toHead.lengthSq() < 1e-6) toHead.set(0, 0, 1);
    toHead.normalize();
    if (!this.side || this.first || this.side.dot(toHead) < Math.cos((40 * Math.PI) / 180)) {
      this.side = (this.side || new Vector3()).copy(toHead);
    }
    const dir = this.side;
    // viewer's right = forward × up, with forward = -dir
    const right = new Vector3(dir.z, 0, -dir.x);
    const side = (earSize * 0.5 + 0.06) * scale + PANEL_W * 0.55;
    this.target
      .copy(ear)
      .addScaledVector(right, side)
      .addScaledVector(dir, 0.05)
      .setY(ear.y + earSize * 0.5 * scale + 0.02);
    const k = this.first ? 1 : 1 - Math.exp(-dt * 3);
    this.first = false;
    this.root.position.lerp(this.target, k);
    this.root.lookAt(headPos.x, this.root.position.y, headPos.z);
  }
}
