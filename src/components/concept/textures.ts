import * as THREE from "three";
import { ROWS, type Edition } from "./editions";

// Label canvas: one full wrap of the can body. 2048 px around a 2.953-unit
// circumference and 1400 px over a 2.02-unit body keeps pixels square.
// The front panel is centred at x = 512 (u .25), the back panel at
// x = 1536 (u .75). The body cylinder is rotated so u .25 faces +z.
export const LABEL_W = 2048;
export const LABEL_H = 1400;
export const ROW_TOP = [300, 545, 790] as const;
export const ROW_H = 225;
/** Readable span of the back panel (about +/-60 degrees around its centre). */
export const BACK_X0 = 1150;
export const BACK_X1 = 1922;

export interface Fonts {
  display: string;
  body: string;
}

// The YEXX "Y", traced from public/yexx-label-gold.png. Two polygons: the
// left arm and the right arm + stem, with the gap between them.
const Y_LEFT = [
  [755, 323], [875, 312], [993, 475], [933, 565],
];
const Y_RIGHT = [
  [1150, 312], [1272, 323], [1068, 593], [1068, 790], [957, 893], [957, 590],
];
const Y_CX = 1013.5;
const Y_CY = 602.5;
const Y_H = 581;

export function traceY(ctx: CanvasRenderingContext2D, cx: number, cy: number, height: number) {
  const s = height / Y_H;
  for (const poly of [Y_LEFT, Y_RIGHT]) {
    ctx.beginPath();
    poly.forEach(([x, y], i) => {
      const px = cx + (x - Y_CX) * s;
      const py = cy + (y - Y_CY) * s;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fill();
  }
}

/** Letter-spaced text drawn glyph by glyph (ctx.letterSpacing isn't in every Safari). */
function spaced(ctx: CanvasRenderingContext2D, text: string, cx: number, y: number, spacing: number) {
  const widths = [...text].map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (text.length - 1);
  let x = cx - total / 2;
  const prev = ctx.textAlign;
  ctx.textAlign = "left";
  [...text].forEach((ch, i) => {
    ctx.fillText(ch, x, y);
    x += widths[i] + spacing;
  });
  ctx.textAlign = prev;
}

function hex255(v: number) {
  return Math.round(Math.min(1, Math.max(0, v)) * 255);
}

type Pen = "paint" | "mark" | "print";

/**
 * Draws one label in either "color" mode (the visible artwork) or "aux"
 * mode, a mask in the same layout: R = bare paint (1) vs printed ink (0),
 * G = roughness, B = metalness. three.js reads G/B from the same texture for
 * roughnessMap/metalnessMap, and the row-highlight shader reads R.
 */
function drawLabel(ctx: CanvasRenderingContext2D, ed: Edition, fonts: Fonts, mode: "color" | "aux") {
  const pen = (kind: Pen) => {
    if (mode === "color") return kind === "paint" ? ed.paint : kind === "mark" ? ed.mark : ed.print;
    if (kind === "paint") return `rgb(255,${hex255(ed.paintRough)},${hex255(ed.paintMetal)})`;
    if (kind === "mark") return `rgb(0,${hex255(ed.markRough)},${hex255(ed.markMetal)})`;
    return `rgb(0,${hex255(0.5)},${hex255(0.08)})`;
  };
  const W = LABEL_W;
  const H = LABEL_H;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = pen("paint");
  ctx.fillRect(0, 0, W, H);

  // ---- Front panel (centre x 512) -------------------------------------
  const fx = 512;
  ctx.fillStyle = pen("mark");
  traceY(ctx, fx, 640, 640);

  ctx.fillStyle = pen("print");
  ctx.textAlign = "center";
  ctx.font = `500 30px ${fonts.body}`;
  spaced(ctx, "250 ML", fx, 205, 12);
  ctx.font = `700 70px ${fonts.body}`;
  spaced(ctx, "YEXX", fx, 1135, 34);
  ctx.font = `500 25px ${fonts.body}`;
  spaced(ctx, "ENERGY DRINK", fx, 1185, 11);
  ctx.font = `500 21px ${fonts.body}`;
  spaced(ctx, `${ed.name} EDITION`, fx, 1262, 9);

  // Hairlines framing the front.
  ctx.fillStyle = pen("mark");
  ctx.fillRect(fx - 60, 240, 120, 3);
  ctx.fillRect(fx - 60, 1212, 120, 3);

  // ---- Side spines (x 1024 and the 0/2048 seam) -------------------------
  ctx.fillStyle = pen("print");
  ctx.font = `500 22px ${fonts.body}`;
  for (const sx of [1024, 0, W]) {
    ctx.save();
    ctx.translate(sx, H / 2);
    ctx.rotate(-Math.PI / 2);
    spaced(ctx, "MORE ENERGY  ·  BIGGER YOU  ·  NATURAL ENERGY. REAL FOCUS.", 0, 8, 7);
    ctx.restore();
  }

  // ---- Back panel (centre x 1536) ---------------------------------------
  const bx = 1536;
  ctx.fillStyle = pen("mark");
  traceY(ctx, bx - 150, 168, 92);
  ctx.font = `700 58px ${fonts.body}`;
  ctx.fillStyle = pen("print");
  ctx.textAlign = "left";
  ctx.font = `700 58px ${fonts.body}`;
  spaced(ctx, "YEXX", bx + 40, 190, 26);
  ctx.font = `500 22px ${fonts.body}`;
  spaced(ctx, "ENERGY DRINK", bx + 40, 232, 9);

  ROWS.forEach((row, i) => {
    const top = ROW_TOP[i];
    // Divider above each row.
    ctx.fillStyle = pen("mark");
    ctx.fillRect(BACK_X0 + 70, top, BACK_X1 - BACK_X0 - 140, 2);
    const iconX = 1296;
    const iconY = top + ROW_H / 2;
    drawRowIcon(ctx, i, iconX, iconY, pen("mark"));
    ctx.fillStyle = pen("mark");
    ctx.textAlign = "left";
    ctx.font = `800 66px ${fonts.display}`;
    ctx.fillText(row.heading, 1364, top + 118);
    ctx.fillStyle = pen("print");
    ctx.font = `500 24px ${fonts.body}`;
    ctx.fillText(row.detail, 1366, top + 162);
  });
  ctx.fillStyle = pen("mark");
  ctx.fillRect(BACK_X0 + 70, ROW_TOP[2] + ROW_H, BACK_X1 - BACK_X0 - 140, 2);

  ctx.fillStyle = pen("print");
  ctx.textAlign = "center";
  ctx.font = `500 24px ${fonts.body}`;
  spaced(ctx, "250 ML  ·  7 KCAL  ·  0 G SUGAR", bx, 1105, 6);
  ctx.font = `500 18px ${fonts.body}`;
  spaced(ctx, "CONTAINS CAFFEINE. SERVE CHILLED.", bx, 1150, 5);
}

function drawRowIcon(ctx: CanvasRenderingContext2D, i: number, x: number, y: number, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(x, y, 42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.translate(x, y);
  if (i === 0) {
    // Bolt.
    ctx.beginPath();
    ctx.moveTo(5, -27);
    ctx.lineTo(-14, 4);
    ctx.lineTo(1, 4);
    ctx.lineTo(-5, 27);
    ctx.lineTo(15, -6);
    ctx.lineTo(0, -6);
    ctx.closePath();
    ctx.fill();
  } else if (i === 1) {
    // Focus target.
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      ctx.beginPath();
      ctx.moveTo(dx * 24, dy * 24);
      ctx.lineTo(dx * 32, dy * 32);
      ctx.stroke();
    }
  } else {
    // Zero with a slash.
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 13, 20, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-20, 22);
    ctx.lineTo(20, -22);
    ctx.stroke();
  }
  ctx.restore();
}

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/**
 * `scale` shrinks the colour canvas on small screens (a 1024-wide wrap is
 * plenty for a phone and saves ~11 MB of GPU memory per edition). The aux
 * mask only needs half the colour resolution.
 */
export function makeLabelTextures(ed: Edition, fonts: Fonts, anisotropy: number, scale = 1) {
  const draw = (s: number, mode: "color" | "aux") => {
    const c = makeCanvas(Math.round(LABEL_W * s), Math.round(LABEL_H * s));
    const ctx = c.getContext("2d")!;
    ctx.scale(s, s);
    drawLabel(ctx, ed, fonts, mode);
    return c;
  };
  const color = draw(scale, "color");
  const aux = draw(scale * 0.5, "aux");

  const map = new THREE.CanvasTexture(color);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = anisotropy;
  map.wrapS = THREE.RepeatWrapping;
  const auxTex = new THREE.CanvasTexture(aux);
  auxTex.colorSpace = THREE.NoColorSpace;
  auxTex.anisotropy = anisotropy;
  auxTex.wrapS = THREE.RepeatWrapping;
  return { map, aux: auxTex };
}

function mulberry32(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Condensation: 340 seeded drops as a height field, converted to normals. */
export function makeDropletNormalMap() {
  const N = 512;
  const c = makeCanvas(N, N);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, N, N);
  const rand = mulberry32(20261129);
  for (let i = 0; i < 340; i++) {
    const r = 2 + Math.pow(rand(), 2.2) * 13;
    const x = rand() * N;
    const y = rand() * N;
    // Draw wrapped so the tile repeats seamlessly.
    for (const ox of [-N, 0, N]) {
      for (const oy of [-N, 0, N]) {
        const cx = x + ox;
        const cy = y + oy;
        if (cx < -r || cx > N + r || cy < -r || cy > N + r) continue;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(0.55, "rgba(255,255,255,.75)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const src = ctx.getImageData(0, 0, N, N).data;
  const out = ctx.createImageData(N, N);
  const h = (x: number, y: number) => src[(((y + N) % N) * N + ((x + N) % N)) * 4] / 255;
  const strength = 2.2;
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const o = (y * N + x) * 4;
      out.data[o] = ((-dx / len) * 0.5 + 0.5) * 255;
      out.data[o + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      out.data[o + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      out.data[o + 3] = 255;
    }
  }
  ctx.putImageData(out, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5.5, 3.6);
  return tex;
}

/**
 * Manifesto type, two lines fitted to 1880 px. Blur is done with
 * shadowBlur (drawing the glyphs off-canvas and keeping only the shadow),
 * since ctx.filter isn't available in every Safari.
 */
export function makeManifestoTexture(lines: readonly string[], font: string, blurPx: number, scale = 1) {
  // Everything is multiplied by `s` by hand rather than via ctx.scale():
  // shadowBlur and shadowOffset are in device pixels and ignore the CTM.
  const s = scale;
  const W = Math.round(2048 * s);
  const H = Math.round(1024 * s);
  const c = makeCanvas(W, H);
  const ctx = c.getContext("2d")!;
  ctx.clearRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const off = 4000 * s;
  ctx.shadowColor = "#fff";
  ctx.shadowBlur = blurPx * 2 * s;
  ctx.shadowOffsetX = off;
  ctx.fillStyle = "#fff";
  lines.forEach((line, i) => {
    ctx.font = `900 ${400 * s}px ${font}`;
    const w = ctx.measureText(line).width;
    const size = Math.min(470 * s, (400 * s * 1880 * s) / w);
    ctx.font = `900 ${size}px ${font}`;
    const y = (256 + i * 512) * s + size * 0.04;
    if (blurPx <= 0) {
      ctx.shadowColor = "transparent";
      ctx.fillText(line, W / 2, y);
    } else {
      ctx.fillText(line, W / 2 - off, y);
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
}

/** Soft radial blob (white -> transparent) for glows and contact shadows. */
export function makeRadialTexture(inner = 1, mid = 0.35) {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, `rgba(255,255,255,${inner})`);
  g.addColorStop(0.45, `rgba(255,255,255,${mid})`);
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Feathered band for the row-glow cylinder: soft in both directions. */
export function makeRowGlowTexture() {
  const c = makeCanvas(512, 128);
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(512, 128);
  for (let y = 0; y < 128; y++) {
    const v = y / 127;
    const fy = Math.pow(Math.sin(Math.PI * v), 1.6);
    for (let x = 0; x < 512; x++) {
      const u = x / 511;
      const fx = Math.pow(Math.sin(Math.PI * u), 1.2);
      const a = fx * fy;
      const o = (y * 512 + x) * 4;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = 255;
      img.data[o + 3] = a * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
