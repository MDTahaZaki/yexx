import * as THREE from "three";
import { EDITIONS, HERO_TILT, INSTANCE_COUNT, MANIFESTO, STORY } from "./editions";
import {
  BACK_X0,
  BACK_X1,
  LABEL_H,
  LABEL_W,
  ROW_H,
  ROW_TOP,
  makeDropletNormalMap,
  makeLabelTextures,
  makeManifestoTexture,
  makeRadialTexture,
  makeRowGlowTexture,
  type Fonts,
} from "./textures";

// ---------------------------------------------------------------------------
// Constants. Can-local units: base at y 0, lid at y 2.43, pivot at mid-height.
// ---------------------------------------------------------------------------
const CH = 2.43;
const CR = 0.47;
const CD = CR * 2;
const BODY_Y0 = 0.16;
const BODY_Y1 = 2.18;
const BODY_H = BODY_Y1 - BODY_Y0;
const VH = 20 * Math.tan((15 * Math.PI) / 180); // visible height at z = 0
const TAU = Math.PI * 2;
const N = INSTANCE_COUNT;

// Timeline, in viewport heights of (smoothed) scroll.
const T_A1 = 0.75;
const T_S1 = 3.3;
const T_B1 = 3.95;
const T_M1 = 5.0;
const T_C1 = 5.7;
const T_L1 = 7.05;

// ---------------------------------------------------------------------------
// Math
// ---------------------------------------------------------------------------
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const easeOutBack = (x: number) => {
  const c1 = 1.15;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const damp = (dt: number, rate: number) => 1 - Math.exp(-rate * dt);

function hexToVec3(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}
function cssRgb(v: THREE.Vector3) {
  return `${Math.round(v.x * 255)} ${Math.round(v.y * 255)} ${Math.round(v.z * 255)}`;
}

interface Pose {
  x: number;
  y: number;
  z: number;
  s: number;
  ry: number;
  rz: number;
}
const pose = (): Pose => ({ x: 0, y: 0, z: 0, s: 1, ry: 0, rz: 0 });
function mixPose(a: Pose, b: Pose, t: number, out: Pose) {
  out.x = lerp(a.x, b.x, t);
  out.y = lerp(a.y, b.y, t);
  out.z = lerp(a.z, b.z, t);
  out.s = lerp(a.s, b.s, t);
  out.ry = lerp(a.ry, b.ry, t);
  out.rz = lerp(a.rz, b.rz, t);
  return out;
}

/** Back-label row centre, in pivot-centred can-local y. */
const rowLocalY = (r: number) => BODY_Y1 - ((ROW_TOP[r] + ROW_H / 2) / LABEL_H) * BODY_H - CH / 2;

// ---------------------------------------------------------------------------
// Background palettes (sRGB)
// ---------------------------------------------------------------------------
interface Palette {
  top: THREE.Vector3;
  bot: THREE.Vector3;
  glow: THREE.Vector3;
  pos: THREE.Vector2;
  amt: number;
  rad: number;
  clouds: number;
  floor: number;
}
const pal = (top: string, bot: string, glow: string, px: number, py: number, amt: number, rad: number, clouds: number, floor: number): Palette => ({
  top: hexToVec3(top),
  bot: hexToVec3(bot),
  glow: hexToVec3(glow),
  pos: new THREE.Vector2(px, py),
  amt,
  rad,
  clouds,
  floor,
});
const P_HERO = pal("#DCCCAE", "#F2EADB", "#FFF8EA", 0.5, 0.2, 0.42, 2.4, 0, 0);
const P_STORY = pal("#F1E8D7", "#E2D2B3", "#FFFAF0", 0.36, 0.5, 0.5, 1.6, 0, 0);
const P_MANI = pal("#CDAE73", "#AE8B4E", "#F6E2B4", 0.5, 0.42, 0.45, 1.8, 1, 0);
const P_LINE = pal("#2B231A", "#140F0A", "#6B5130", 0.3, 0.05, 0, 2, 0, 1);

function mixPalette(a: Palette, b: Palette, t: number, out: Palette) {
  out.top.lerpVectors(a.top, b.top, t);
  out.bot.lerpVectors(a.bot, b.bot, t);
  out.glow.lerpVectors(a.glow, b.glow, t);
  out.pos.lerpVectors(a.pos, b.pos, t);
  out.amt = lerp(a.amt, b.amt, t);
  out.rad = lerp(a.rad, b.rad, t);
  out.clouds = lerp(a.clouds, b.clouds, t);
  out.floor = lerp(a.floor, b.floor, t);
}

const BG_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const BG_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uTop, uBot, uGlow, uCloudCol, uTxtCol;
uniform vec2 uGlowPos, uRes;
uniform float uGlowAmt, uGlowRad, uClouds, uFloor, uTxtAmt, uSharp, uDrift, uTime, uTxtY, uTxtW;
uniform sampler2D uSharpTex, uSoftTex;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / uRes.y;
  vec3 col = mix(uBot, uTop, uv.y);
  vec2 gd = (uv - uGlowPos) * vec2(aspect, 1.0);
  float g = exp(-dot(gd, gd) * uGlowRad);
  col += uGlow * uGlowAmt * g;
  col += uGlow * g * uFloor * smoothstep(0.5, 0.0, uv.y) * 0.55;

  if (uClouds > 0.001) {
    vec2 p = uv * vec2(aspect, 1.0) * 1.35 + vec2(0.022, 0.011) * uTime;
    float n = fbm(p) + 0.32 * fbm(p * 1.8 + 7.3);
    float cl = smoothstep(0.42, 0.86, n / 1.0);
    col = mix(col, uCloudCol, cl * 0.5 * uClouds);
  }

  if (uTxtAmt > 0.001) {
    float boxH = uTxtW * aspect * 0.5;
    vec2 tuv = vec2((uv.x - 0.5) / uTxtW + 0.5 + uDrift, (uv.y - uTxtY) / boxH + 0.5);
    if (tuv.x > 0.0 && tuv.x < 1.0 && tuv.y > 0.0 && tuv.y < 1.0) {
      float s = texture2D(uSharpTex, tuv).a;
      float so = texture2D(uSoftTex, tuv).a;
      float t = mix(so, s, uSharp);
      float grain = mix(0.82, 1.18, hash(floor(uv * uRes) + floor(uTime * 24.0)));
      col = mix(col, uTxtCol, clamp(t * grain, 0.0, 1.0) * uTxtAmt * 0.78);
    }
  }

  col += (hash(gl_FragCoord.xy + fract(uTime * 7.0) * 113.0) - 0.5) * 0.045;
  gl_FragColor = vec4(col, 1.0);
}
`;

// Row-highlight patch for the can body (see section 8 of the brief).
const BODY_PARS = /* glsl */ `
uniform sampler2D uAux;
uniform vec2 uRowV[3];
uniform float uRowP[3];
uniform float uRowD[3];
uniform vec2 uStreak[3];
uniform vec2 uBackU;
uniform vec3 uPaint;
uniform float uHL;
`;
const BODY_MAP = /* glsl */ `
#include <map_fragment>
float yxHL = 0.0;
{
  vec2 luv = vMapUv;
  float paper = texture2D(uAux, luv).r;
  float ul = (luv.x - uBackU.x) / (uBackU.y - uBackU.x);
  float inU = step(0.0, ul) * step(ul, 1.0);
  for (int r = 0; r < 3; r++) {
    float vl = (luv.y - uRowV[r].y) / (uRowV[r].x - uRowV[r].y);
    float band = smoothstep(0.0, 0.05, vl) * smoothstep(1.0, 0.95, vl) * inU;
    if (band <= 0.0) continue;
    float p = uRowP[r];
    float edge = mix(0.12, 0.9, p);
    float m = (1.0 - smoothstep(edge - 0.03, edge + 0.03, ul));
    m *= smoothstep(0.12, 0.30, ul) * smoothstep(0.90, 0.72, ul) * step(0.002, p) * band;
    // Ink (text, icon, detail) never washes; just reads a touch deeper.
    diffuseColor.rgb *= 1.0 - m * (1.0 - paper) * 0.18;
    // Inactive rows: ink fades back toward the paint.
    diffuseColor.rgb = mix(diffuseColor.rgb, uPaint, band * uRowD[r] * 0.6 * (1.0 - paper));
    float sl = ul + (vl - 0.5) * 0.35;
    float st = exp(-pow((sl - uStreak[r].x) / 0.05, 2.0)) * uStreak[r].y * band;
    yxHL += (m * uHL + st) * paper;
  }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), clamp(yxHL, 0.0, 0.85));
}
`;
const BODY_EMISSIVE = /* glsl */ `
#include <emissivemap_fragment>
totalEmissiveRadiance += vec3(1.0) * yxHL * 0.22;
`;

// ---------------------------------------------------------------------------
// Can geometry
// ---------------------------------------------------------------------------
function v2(pts: number[][]) {
  return pts.map(([x, y]) => new THREE.Vector2(x, y));
}
const BOTTOM_PROFILE = v2([
  [0, 0.07], [0.22, 0.055], [0.32, 0.03], [0.365, 0.006], [0.385, 0], [0.405, 0.004],
  [0.43, 0.028], [0.452, 0.07], [0.466, 0.12], [0.47, 0.16],
]);
const TOP_PROFILE = v2([
  [0.47, 2.18], [0.469, 2.205], [0.462, 2.24], [0.448, 2.275], [0.43, 2.31], [0.412, 2.34],
  [0.404, 2.365], [0.406, 2.385], [0.414, 2.4], [0.417, 2.415], [0.41, 2.428], [0.398, 2.43],
  [0.389, 2.42], [0.384, 2.403], [0.37, 2.394], [0.25, 2.39], [0, 2.392],
]);

function makeTabGeometry() {
  const w = 0.085;
  const l = 0.2;
  const r = 0.035;
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -l / 2);
  s.lineTo(w / 2 - r, -l / 2);
  s.quadraticCurveTo(w / 2, -l / 2, w / 2, -l / 2 + r);
  s.lineTo(w / 2, l / 2 - r);
  s.quadraticCurveTo(w / 2, l / 2, w / 2 - r, l / 2);
  s.lineTo(-w / 2 + r, l / 2);
  s.quadraticCurveTo(-w / 2, l / 2, -w / 2, l / 2 - r);
  s.lineTo(-w / 2, -l / 2 + r);
  s.quadraticCurveTo(-w / 2, -l / 2, -w / 2 + r, -l / 2);
  const hole = new THREE.Path();
  hole.absellipse(0, l / 2 - 0.055, 0.026, 0.032, 0, TAU, true);
  s.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: false, curveSegments: 10 });
  g.rotateX(-Math.PI / 2);
  return g;
}

// ---------------------------------------------------------------------------
// Engine
// ---------------------------------------------------------------------------
export interface EngineOptions {
  root: HTMLElement;
  canvas: HTMLCanvasElement;
  fonts: Fonts;
  reducedMotion: boolean;
  onError: (err: unknown) => void;
  /** Boot progress, for diagnosing slow devices. */
  onStage?: (stage: string) => void;
}

export interface Engine {
  destroy(): void;
}

interface CanInstance {
  group: THREE.Group;
  inner: THREE.Group;
  body: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  metalMat: THREE.MeshStandardMaterial;
  shadowMat: THREE.MeshBasicMaterial;
  uniforms: {
    uAux: { value: THREE.Texture };
    uRowV: { value: THREE.Vector2[] };
    uRowP: { value: number[] };
    uRowD: { value: number[] };
    uStreak: { value: THREE.Vector2[] };
    uBackU: { value: THREE.Vector2 };
    uPaint: { value: THREE.Color };
    uHL: { value: number };
  };
  edition: number;
  hover: number;
  baseBodyEnv: number;
  lid: THREE.Color;
}

export function createEngine(opts: EngineOptions): Engine {
  const { root, canvas, fonts } = opts;
  const rm = opts.reducedMotion;
  let disposed = false;
  let raf = 0;
  const cleanups: Array<() => void> = [];
  const listen = <K extends keyof WindowEventMap>(
    target: Window | HTMLElement,
    type: K | string,
    fn: (e: never) => void,
    o?: AddEventListenerOptions
  ) => {
    target.addEventListener(type, fn as EventListener, o);
    cleanups.push(() => target.removeEventListener(type, fn as EventListener, o));
  };
  const q = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-yx="${name}"]`);

  const el = {
    hero: q("hero"),
    title: q("title"),
    eyebrow: q("eyebrow"),
    prev: q<HTMLButtonElement>("prev"),
    next: q<HTMLButtonElement>("next"),
    story: q("story"),
    tag: q("tag"),
    stitle: q("stitle"),
    stext: q("stext"),
    sbody: q("sbody"),
    end: q("end"),
    shop: q<HTMLButtonElement>("shop"),
    icons: Array.from(root.querySelectorAll<HTMLButtonElement>("[data-yx-icon]")),
  };

  // Phones and small tablets: smaller textures, so the whole scene stays
  // well inside mobile Safari's GPU/canvas memory budget.
  const compact = Math.min(window.innerWidth, window.innerHeight) < 700 || window.matchMedia("(pointer: coarse)").matches;
  const stage = (s: string) => opts.onStage?.(s);

  // Phones get MeshStandardMaterial: the same shader family (so the label
  // patch in onBeforeCompile still applies) without the clearcoat layer,
  // which is the bulk of the compile time and fragment cost on mobile GPUs.
  const pbr = (p: THREE.MeshPhysicalMaterialParameters): THREE.MeshStandardMaterial => {
    if (!compact) return new THREE.MeshPhysicalMaterial(p);
    const s: THREE.MeshPhysicalMaterialParameters = { ...p };
    delete s.clearcoat;
    delete s.clearcoatRoughness;
    delete s.clearcoatNormalMap;
    delete s.clearcoatNormalScale;
    return new THREE.MeshStandardMaterial(s as THREE.MeshStandardMaterialParameters);
  };

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: compact ? "default" : "high-performance",
      failIfMajorPerformanceCaveat: false,
    });
  } catch (err) {
    opts.onError(err);
    return { destroy() {} };
  }

  // Mobile browsers drop the GL context under memory pressure or when the tab
  // is backgrounded. three.js restores it (it calls preventDefault on the
  // loss); if it never comes back, show the fallback instead of a frozen page.
  let lostTimer = 0;
  const onLost = () => {
    clearTimeout(lostTimer);
    lostTimer = window.setTimeout(() => {
      if (!disposed && document.visibilityState === "visible") opts.onError(new Error("WebGL context lost"));
    }, 4000);
  };
  const onRestored = () => clearTimeout(lostTimer);
  canvas.addEventListener("webglcontextlost", onLost);
  canvas.addEventListener("webglcontextrestored", onRestored);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.autoClear = false;

  const maxPR = Math.min(window.devicePixelRatio || 1, 1.5);
  let pixelRatio = maxPR;
  renderer.setPixelRatio(pixelRatio);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);
  const scene = new THREE.Scene();

  // ---- Environment: emissive strips -> PMREM ------------------------------
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color("#2a2119");
  const strip = (w: number, h: number, color: string, k: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide })
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    envScene.add(m);
  };
  strip(1.0, 16, "#ffffff", 7, -5.5, 0, 4.2);
  strip(0.55, 16, "#ffffff", 5, 4.8, 0.5, 3.6);
  strip(0.35, 16, "#fff6ea", 3.5, 1.4, 0, 6.5);
  strip(12, 2.5, "#fff3e2", 2.4, 0, 7.5, 1.5);
  strip(10, 9, "#ffd9a0", 1.3, 0, -1, -8);
  strip(7, 8, "#ffe6c4", 1.1, -8, -1, -3);
  strip(7, 8, "#ffd3a6", 0.9, 8, -1, -2);
  const envRT = pmrem.fromScene(envScene, 0.035);
  scene.environment = envRT.texture;
  envScene.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  pmrem.dispose();

  const dir = new THREE.DirectionalLight("#ffffff", 1.6);
  dir.position.set(-3, 5, 6);
  scene.add(dir, new THREE.AmbientLight("#fff1e0", 0.35));

  // ---- Background ---------------------------------------------------------
  const bgScene = new THREE.Scene();
  const bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  stage("gl");
  const maniScale = compact ? 0.5 : 1;
  const sharpTex = makeManifestoTexture(MANIFESTO, fonts.display, 5, maniScale);
  const softTex = makeManifestoTexture(MANIFESTO, fonts.display, 26, maniScale);
  const bgU = {
    uTop: { value: new THREE.Vector3() },
    uBot: { value: new THREE.Vector3() },
    uGlow: { value: new THREE.Vector3() },
    uCloudCol: { value: hexToVec3("#FFF4DE") },
    uTxtCol: { value: hexToVec3("#FFF6E2") },
    uGlowPos: { value: new THREE.Vector2() },
    uRes: { value: new THREE.Vector2(1, 1) },
    uGlowAmt: { value: 0 },
    uGlowRad: { value: 2 },
    uClouds: { value: 0 },
    uFloor: { value: 0 },
    uTxtAmt: { value: 0 },
    uSharp: { value: 0 },
    uDrift: { value: 0 },
    uTime: { value: 0 },
    uTxtY: { value: 0.5 },
    uTxtW: { value: 0.92 },
    uSharpTex: { value: sharpTex },
    uSoftTex: { value: softTex },
  };
  const bgMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      vertexShader: BG_VERT,
      // The cloud fbm runs on every pixel of the screen; the two finest of
      // its five octaves are invisible at phone size, so skip them there.
      // Rescale so the cloud cover keeps the same density (0.96875 / 0.875).
      fragmentShader: compact ? BG_FRAG.replace("i < 5;", "i < 3;").replace("return v;", "return v * 1.107;") : BG_FRAG,
      uniforms: bgU,
      depthTest: false,
      depthWrite: false,
    })
  );
  bgMesh.frustumCulled = false;
  bgScene.add(bgMesh);
  const palNow: Palette = pal("#000000", "#000000", "#000000", 0, 0, 0, 0, 0, 0);
  const palTmp: Palette = pal("#000000", "#000000", "#000000", 0, 0, 0, 0, 0, 0);

  // ---- Shared can resources -------------------------------------------------
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  // Full-size labels are ~14 MB each (8 editions); touch devices get half.
  const labelScale = !compact && window.innerWidth * (window.devicePixelRatio || 1) > 1300 ? 1 : 0.5;
  const droplets = makeDropletNormalMap();
  const labels = EDITIONS.map((ed) => makeLabelTextures(ed, fonts, aniso, labelScale));
  stage("textures");
  const seg = compact ? 72 : 128;
  const bodyGeo = new THREE.CylinderGeometry(CR, CR, BODY_H, seg, 1, true, -Math.PI / 2, TAU);
  bodyGeo.translate(0, BODY_Y0 + BODY_H / 2, 0);
  const topGeo = new THREE.LatheGeometry(TOP_PROFILE, compact ? 64 : 112);
  const botGeo = new THREE.LatheGeometry(BOTTOM_PROFILE, compact ? 64 : 112);
  const tabGeo = makeTabGeometry();
  const blobTex = makeRadialTexture(1, 0.45);
  const blobGeo = new THREE.PlaneGeometry(1, 1);
  blobGeo.rotateX(-Math.PI / 2);

  const rowV = ROW_TOP.map((top) => new THREE.Vector2(1 - top / LABEL_H, 1 - (top + ROW_H) / LABEL_H));
  const backU = new THREE.Vector2(BACK_X0 / LABEL_W, BACK_X1 / LABEL_W);

  const cans: CanInstance[] = [];
  for (let i = 0; i < N; i++) {
    const e = i % EDITIONS.length;
    const ed = EDITIONS[e];
    const { map, aux } = labels[e];
    const bodyMat = pbr({
      map,
      roughnessMap: aux,
      metalnessMap: aux,
      roughness: 1,
      metalness: 1,
      normalMap: droplets,
      normalScale: new THREE.Vector2(0.2, 0.2),
      clearcoat: 0.55,
      clearcoatRoughness: 0.12,
      clearcoatNormalMap: droplets,
      clearcoatNormalScale: new THREE.Vector2(0.28, 0.28),
      envMapIntensity: 1.25,
    });
    const uniforms: CanInstance["uniforms"] = {
      uAux: { value: aux },
      uRowV: { value: rowV },
      uRowP: { value: [0, 0, 0] },
      uRowD: { value: [0, 0, 0] },
      uStreak: { value: [new THREE.Vector2(-1, 0), new THREE.Vector2(-1, 0), new THREE.Vector2(-1, 0)] },
      uBackU: { value: backU },
      uPaint: { value: new THREE.Color(ed.paint) },
      uHL: { value: ed.highlight },
    };
    bodyMat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${BODY_PARS}`)
        .replace("#include <map_fragment>", BODY_MAP)
        .replace("#include <emissivemap_fragment>", BODY_EMISSIVE);
    };
    bodyMat.customProgramCacheKey = () => "yx-body";

    const lid = new THREE.Color(ed.lid);
    const metalMat = pbr({
      color: lid.clone(),
      metalness: 1,
      roughness: 0.27,
      clearcoat: 0.3,
      clearcoatRoughness: 0.2,
      envMapIntensity: 1.35,
    });
    const shadowMat = new THREE.MeshBasicMaterial({
      map: blobTex,
      color: "#1c140b",
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });

    const group = new THREE.Group();
    group.rotation.order = "ZYX";
    const inner = new THREE.Group();
    inner.position.y = -CH / 2;
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.userData.idx = i;
    const top = new THREE.Mesh(topGeo, metalMat);
    top.userData.idx = i;
    const bot = new THREE.Mesh(botGeo, metalMat);
    const tab = new THREE.Mesh(tabGeo, metalMat);
    tab.position.set(0, 2.393, 0.085);
    const blob = new THREE.Mesh(blobGeo, shadowMat);
    blob.scale.setScalar(CD * 1.9);
    blob.position.y = 0.004;
    blob.renderOrder = -1;
    inner.add(blob, body, top, bot, tab);
    group.add(inner);
    scene.add(group);
    cans.push({ group, inner, body, bodyMat, metalMat, shadowMat, uniforms, edition: e, hover: 0, baseBodyEnv: 1.25, lid });
  }

  // ---- Row glow (follows the active back-label row on the story can) -----
  const rowGlowMat = new THREE.MeshBasicMaterial({
    map: makeRowGlowTexture(),
    color: "#ffffff",
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const rowGlowH = (ROW_H / LABEL_H) * BODY_H * 0.9;
  const rowGlow = new THREE.Mesh(
    new THREE.CylinderGeometry(CR * 1.016, CR * 1.016, rowGlowH, 64, 1, true, Math.PI - 1.05, 2.1),
    rowGlowMat
  );
  rowGlow.visible = false;

  // ---- Hero disc ------------------------------------------------------------
  const disc = new THREE.Group();
  const discMat = pbr({
    color: "#ffffff",
    transparent: true,
    opacity: 0.22,
    roughness: 0.08,
    clearcoat: 1,
    envMapIntensity: 1.6,
    depthWrite: false,
  });
  const discBody = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.05, 96), discMat);
  // Normal blending: an additive ring disappears against the light hero background.
  const ringMat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.009, 8, 160), ringMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.025;
  const glowMat = new THREE.MeshBasicMaterial({
    map: makeRadialTexture(1, 0.3),
    color: "#ffffff",
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.1), glowMat);
  glowPlane.rotation.x = -1.25;
  glowPlane.position.y = 0.03;
  disc.add(discBody, ring, glowPlane);
  scene.add(disc);

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------
  let W = VH;
  let k = 1;
  let aspect = 1;
  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    aspect = w / h;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    W = VH * aspect;
    k = smoothstep(0.72, 1.25, aspect);
    bgU.uRes.value.set(w * pixelRatio, h * pixelRatio);
    bgU.uTxtY.value = lerp(0.47, 0.5, k);
    bgU.uTxtW.value = lerp(1.02, 0.92, k);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  // Scroll spring.
  let Y = window.scrollY / window.innerHeight;
  let Yv = 0;
  const omega = rm ? 40 : 5.6;

  // Carousel.
  let car = 0;
  let carV = 0;
  let carTarget = 0;
  let dragging = false;
  let dragStartX = 0;
  let dragStartCar = 0;
  let dragLastX = 0;
  let dragLastT = 0;
  let dragVel = 0;
  let dragMoved = 0;
  let wheelSnap = 0;
  let hovered = -1;
  let prevRound = 0;
  let centerIdx = 0;
  let storyIdx = 0;

  // Intro.
  let ready = false;
  let intro = rm ? 1 : 0;
  let introUiShown = false;

  // Edition colour, smoothed.
  const glowCol = hexToVec3(EDITIONS[0].glow);
  const glowTarget = glowCol.clone();
  const tmpColor = new THREE.Color();

  // Story rows.
  const rowP = [0, 0, 0];
  const rowD = [0, 0, 0];
  const streakT = [9, 9, 9];
  let activeRow = -1;
  let storyStep = -1;
  let rowGlowY = rowLocalY(0) + CH / 2;
  const timers: number[] = [];

  const s1 = () => lerp(0.36, 0.15, k);
  const heroActive = () => Y < 0.3 && intro >= 0.75;

  // ---------------------------------------------------------------------------
  // DOM: title roll, story decode, icon state
  // ---------------------------------------------------------------------------
  const setEyebrow = (e: number) => {
    if (!el.eyebrow) return;
    el.eyebrow.textContent =
      e === 0 ? "The Original · 250 ml · On sale now" : `Concept edition 0${e + 1} / 0${EDITIONS.length}`;
  };
  const rollTitle = (name: string, dirn: number) => {
    const t = el.title;
    if (!t) return;
    const old = t.querySelector<HTMLSpanElement>("span[data-cur]");
    const span = document.createElement("span");
    span.dataset.cur = "";
    span.textContent = name;
    t.setAttribute("aria-label", `YEXX ${name}`);
    t.appendChild(span);
    if (rm) {
      old?.remove();
      return;
    }
    const opt = { duration: 620, easing: "cubic-bezier(.22,1,.36,1)" };
    span.animate([{ transform: `translateY(${dirn * 105}%)` }, { transform: "translateY(0)" }], opt);
    if (old) {
      delete old.dataset.cur;
      old.animate([{ transform: "translateY(0)" }, { transform: `translateY(${-dirn * 105}%)` }], { ...opt, fill: "forwards" })
        .finished.then(() => old.remove(), () => old.remove());
    }
  };

  const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let scrambleRaf = 0;
  const scramble = (target: HTMLElement, text: string, dur: number) => {
    cancelAnimationFrame(scrambleRaf);
    if (rm) {
      target.textContent = text;
      return;
    }
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = clamp01((now - t0) / dur);
      const n = Math.floor(p * text.length);
      let out = text.slice(0, n);
      for (let i = n; i < text.length; i++) {
        out += text[i] === " " ? " " : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      target.textContent = out;
      if (p < 1) scrambleRaf = requestAnimationFrame(tick);
    };
    scrambleRaf = requestAnimationFrame(tick);
  };

  const setStoryStep = (i: number) => {
    if (i === storyStep) return;
    const first = storyStep === -1;
    storyStep = i;
    const st = STORY[i];
    el.icons.forEach((b, j) => b.classList.toggle("is-active", j === i));
    timers.forEach(clearTimeout);
    timers.length = 0;
    if (!el.tag || !el.stitle || !el.stext || !el.sbody) return;
    if (first || rm) {
      el.tag.textContent = st.tag;
      el.stext.textContent = st.title;
      el.sbody.textContent = st.body;
      return;
    }
    el.tag.classList.add("is-blur");
    el.sbody.classList.add("is-blur");
    el.stitle.classList.add("is-hidden");
    timers.push(
      window.setTimeout(() => {
        el.stitle!.classList.remove("is-hidden");
        scramble(el.stext!, st.title, 520);
        el.tag!.textContent = st.tag;
        el.tag!.classList.remove("is-blur");
      }, 230),
      window.setTimeout(() => {
        el.sbody!.textContent = st.body;
        el.sbody!.classList.remove("is-blur");
      }, 390)
    );
  };

  // ---------------------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------------------
  const scrollToY = (y: number) => window.scrollTo({ top: y * window.innerHeight, behavior: "instant" as ScrollBehavior });
  const step = (n: number) => {
    carTarget = Math.round(carTarget) + n;
  };

  if (el.prev) listen(el.prev, "click", () => step(-1));
  if (el.next) listen(el.next, "click", () => step(1));
  if (el.shop) listen(el.shop, "click", () => scrollToY(T_L1));
  el.icons.forEach((b, j) => {
    listen(b, "click", () => {
      if (j >= 3) scrollToY(T_L1);
      else scrollToY(T_A1 + ((j + 0.5) / 3) * (T_S1 - T_A1));
    });
  });

  listen(window, "keydown", (e: KeyboardEvent) => {
    if (!heroActive()) return;
    const tgt = e.target as HTMLElement | null;
    if (tgt && /^(INPUT|TEXTAREA|SELECT)$/.test(tgt.tagName)) return;
    if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "ArrowRight") step(1);
  });

  listen(
    canvas,
    "wheel",
    (e: WheelEvent) => {
      if (!heroActive() || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault();
      carTarget += e.deltaX / 220;
      clearTimeout(wheelSnap);
      wheelSnap = window.setTimeout(() => {
        carTarget = Math.round(carTarget);
      }, 130);
    },
    { passive: false }
  );

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const bodies = cans.map((c) => c.body);
  const pick = (cx: number, cy: number) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(bodies.filter((b) => b.parent?.parent?.visible), false)[0];
    return hit ? (hit.object.userData.idx as number) : -1;
  };
  const slotDist = (i: number, c: number) => {
    let d = (((i - c) % N) + N) % N;
    if (d >= N / 2) d -= N;
    return d;
  };

  listen(canvas, "pointerdown", (e: PointerEvent) => {
    if (!heroActive() || e.button !== 0) return;
    dragging = true;
    dragStartX = dragLastX = e.clientX;
    dragStartCar = car;
    dragLastT = performance.now();
    dragVel = 0;
    dragMoved = 0;
    carV = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  listen(canvas, "pointermove", (e: PointerEvent) => {
    if (dragging) {
      const stepPx = s1() * window.innerWidth;
      const now = performance.now();
      const dt = Math.max(1, now - dragLastT) / 1000;
      const inst = -(e.clientX - dragLastX) / stepPx / dt;
      dragVel = lerp(dragVel, inst, 0.35);
      dragMoved = Math.max(dragMoved, Math.abs(e.clientX - dragStartX));
      car = dragStartCar - (e.clientX - dragStartX) / stepPx;
      carTarget = car;
      dragLastX = e.clientX;
      dragLastT = now;
      return;
    }
    if (heroActive() && e.pointerType === "mouse") {
      const idx = pick(e.clientX, e.clientY);
      hovered = idx >= 0 && Math.abs(slotDist(idx, car)) > 0.5 ? idx : -1;
    } else hovered = -1;
  });
  const endDrag = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (dragMoved < 6) {
      const idx = pick(e.clientX, e.clientY);
      if (idx >= 0) {
        const d = Math.round(slotDist(idx, car));
        if (d !== 0) carTarget = Math.round(car) + d;
        else carTarget = Math.round(car);
      } else carTarget = Math.round(car);
      return;
    }
    let v = Math.max(-14, Math.min(14, dragVel));
    if (performance.now() - dragLastT > 90) v = 0;
    carTarget = Math.round(car + v * 0.22);
    carV = v;
  };
  listen(canvas, "pointerup", endDrag);
  listen(canvas, "pointercancel", endDrag);
  listen(canvas, "pointerleave", () => {
    if (!dragging) hovered = -1;
  });

  // ---------------------------------------------------------------------------
  // Poses
  // ---------------------------------------------------------------------------
  const heroScale = () => {
    const h = lerp(0.38, 0.5, k) * VH;
    const maxH = (lerp(0.36, 0.2, k) * W * CH) / CD;
    return Math.min(h, maxH) / CH;
  };
  const heroBottom = () => lerp(-0.3, -0.35, k) * VH;

  const heroPose = (i: number, t: number, out: Pose) => {
    const d = slotDist(i, car);
    const ad = Math.abs(d);
    const sg = Math.sign(d) || 1;
    const hc = heroScale();
    const sA = s1();
    const sB = lerp(0.25, 0.104, k);
    const n1 = Math.min(ad, 1);
    const n2 = Math.max(0, ad - 1);
    out.x = sg * (n1 * sA + n2 * sB) * W;
    out.s = hc * (1 - 0.3 * n1 - 0.035 * n2);
    out.y = heroBottom() + (out.s * CH) / 2 + 0.05 * VH * n1;
    out.z = -Math.min(ad, 6) * 0.32;
    out.rz = HERO_TILT[i] * smoothstep(0, 1, ad);
    out.ry = -d * 0.2;
    if (!rm) {
      out.y += Math.sin(1.1 * t + 1.7 * i) * 0.035;
      out.rz += Math.sin(0.8 * t + 2.3 * i) * 0.025;
      out.ry += Math.sin(0.5 * t + i) * 0.06;
    }
    out.y += cans[i].hover * 0.09;
    // Intro: centre rises, sides fly in with a little overshoot.
    const p = clamp01((intro - 0.06 * ad) / 0.62);
    if (ad < 0.5) {
      out.y -= (1 - easeOutCubic(p)) * 0.75 * VH;
    } else {
      out.x = lerp(out.x + sg * 0.85 * W, out.x, easeOutBack(p));
      out.rz += sg * 0.5 * (1 - p);
    }
    return out;
  };

  const storyPose = (s: number, t: number, out: Pose) => {
    const startS = (lerp(0.9, 1.08, k) * VH) / CH;
    const x0 = lerp(0, -0.17, k) * W;
    const y0 = lerp(0.15, 0.44, k) * VH - (startS * CH) / 2;
    const tilt0 = lerp(0.12, 0.3, k);
    const closeS = Math.min(startS * lerp(1.25, 1.22, k), (lerp(0.78, 0.36, k) * W) / CD);
    const x1 = lerp(0, -0.165, k) * W;
    const turn = easeInOut(clamp01(s / 0.12));
    const s3 = s * 3;
    const f = Math.min(2, Math.floor(s3) + smoothstep(0.6, 1, s3 - Math.floor(s3)));
    const r0 = Math.floor(f);
    const r1 = Math.min(2, r0 + 1);
    const rowY = lerp(rowLocalY(r0), rowLocalY(r1), f - r0);
    out.s = lerp(startS, closeS, turn);
    const yFollow = lerp(-0.19, 0, k) * VH - rowY * out.s;
    out.x = lerp(x0, x1, turn);
    out.y = lerp(y0, yFollow, turn);
    out.z = 0;
    out.rz = lerp(tilt0, 0.025, turn);
    const sway = rm ? 0 : Math.sin(0.7 * t) * 0.025;
    out.ry = turn * (Math.PI + (f - 1) * 0.14 + sway);
    return out;
  };

  const maniPose = (m: number, t: number, out: Pose) => {
    const h = Math.min(lerp(0.5, 0.7, k) * VH, (0.36 * W * CH) / CD);
    out.s = h / CH;
    out.x = 0;
    out.y = lerp(-0.16, -0.1, k) * VH + (rm ? 0 : Math.sin(0.9 * t) * 0.03);
    out.z = 0;
    out.rz = 0;
    out.ry = rm ? 0 : TAU * easeInOut(m);
    return out;
  };

  const linePose = (slot: number, l: number, out: Pose) => {
    // Portrait runs a touch smaller and lower so the end copy fits above it.
    out.s = (lerp(0.38, 0.6, k) * VH) / CH;
    const u = slot - easeInOut(l) * 2;
    out.z = 1.4 - 1.55 * u;
    out.x = lerp(-0.3 * W * 0.86, 0.48 * W * 3.19, u / 15) + Math.min(0, u) * 0.35 * W;
    out.y = lerp(-0.47, -0.43, k) * VH * 0.86 + (out.s * CH) / 2;
    out.rz = 0;
    out.ry = -0.38 + Math.sin(0.8 * u + 2.5 * l) * 0.12;
    return out;
  };

  const pA = pose();
  const pB = pose();
  const pOut = pose();

  const applyPose = (c: CanInstance, p: Pose) => {
    c.group.position.set(p.x, p.y, p.z);
    c.group.scale.setScalar(p.s);
    c.group.rotation.set(0, p.ry, p.rz);
  };

  const setLight = (c: CanInstance, L: number) => {
    const f = 0.52 + 0.48 * L;
    c.bodyMat.color.setScalar(f);
    c.bodyMat.envMapIntensity = c.baseBodyEnv * (0.42 + 0.58 * L);
    c.metalMat.color.copy(c.lid).multiplyScalar(f);
    c.metalMat.envMapIntensity = 1.35 * (0.5 + 0.5 * L);
  };

  // ---------------------------------------------------------------------------
  // Frame
  // ---------------------------------------------------------------------------
  let last = 0;
  let time = 0;
  let lastCenterEd = -1;

  // ---- Frame pacing ---------------------------------------------------------
  // Phones render at most ~60 fps, even on 90/120 Hz screens: a steady 60 is
  // smoother than a 120 that keeps dipping, and it halves the GPU (and heat)
  // load so the resolution can stay higher. rafMs tracks the display's
  // refresh interval, so this works out to every frame at 60 Hz, every
  // other frame at 120 Hz, and every frame at 90 Hz.
  const capMs = compact ? 1000 / 60 : 0;
  let rafMs = 16.7;
  let lastRaf = 0;

  // ---- Adaptive resolution --------------------------------------------------
  // Measured over 0.5 s windows against the frame interval we're aiming for
  // (the display's, or 60 fps on phones), so a 120 Hz screen or a phone in
  // battery saver (30 Hz) isn't mistaken for a slow GPU. Drop fast, sized to
  // the overload; climb slowly, in one 0.1 step after 3 s of comfortable
  // frames, and stay below a level that just failed (for longer each time it
  // fails again), so the canvas isn't reallocated back and forth.
  const minPR = Math.min(0.7, maxPR);
  let adaptFrom = Infinity; // set on reveal; the fade-in frames don't count
  let winStart = 0;
  let winFrames = 0;
  let winSum = 0;
  let goodWins = 0;
  let ceilPR = maxPR;
  let ceilUntil = 0;
  let fails = 0;
  const setPR = (pr: number) => {
    if (Math.abs(pr - pixelRatio) < 0.001) return;
    pixelRatio = pr;
    renderer.setPixelRatio(pixelRatio);
    resize();
  };
  const adapt = (now: number, ms: number) => {
    if (now < adaptFrom) return;
    if (ms > 250) {
      // Tab switch or a one-off stall: not a GPU signal.
      winStart = winFrames = winSum = 0;
      return;
    }
    if (!winStart) winStart = now;
    winFrames++;
    winSum += ms;
    if (now - winStart < 500) return;
    const avg = winSum / winFrames;
    winStart = winFrames = winSum = 0;
    const target = Math.max(rafMs, capMs);
    if (avg > target * 1.2 && pixelRatio > minPR) {
      // GPU-bound frame time scales with pixel count (pixelRatio²), so
      // shrink by the overload, at least 12%, in one step.
      const f = Math.min(0.88, Math.sqrt(target / avg));
      fails++;
      ceilPR = pixelRatio - 0.05;
      ceilUntil = now + 8000 * 2 ** Math.min(fails - 1, 3);
      goodWins = 0;
      setPR(Math.max(minPR, Math.round(pixelRatio * f * 20) / 20));
      return;
    }
    goodWins = avg < target * 1.08 ? goodWins + 1 : 0;
    const cap = now < ceilUntil ? ceilPR : maxPR;
    if (goodWins >= 6 && pixelRatio < cap - 0.001) {
      goodWins = 0;
      setPR(Math.min(cap, pixelRatio + 0.1));
    }
  };

  // ---- Cached DOM writes ----------------------------------------------------
  // Writing a style every frame, even the same value, makes the browser
  // recompute styles; on the root it's the whole page. Only write changes.
  const domCache = new Map<unknown, string>();
  const changed = (key: unknown, v: string) => {
    if (domCache.get(key) === v) return false;
    domCache.set(key, v);
    return true;
  };

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    if (lastRaf) {
      const g = now - lastRaf;
      if (g > 4 && g < 50) rafMs = lerp(rafMs, g, 0.1);
    }
    lastRaf = now;
    if (capMs && last && now - last < capMs - rafMs * 0.5) return;
    const rawDt = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    const dt = Math.min(rawDt, 0.05);
    time += dt;
    adapt(now, rawDt * 1000);

    // Scroll spring, sub-stepped at 240 Hz.
    const target = window.scrollY / window.innerHeight;
    const sub = Math.max(1, Math.ceil(dt * 240));
    const h = dt / sub;
    for (let i = 0; i < sub; i++) {
      const acc = -omega * omega * (Y - target) - 2 * omega * Yv;
      Yv += acc * h;
      Y += Yv * h;
    }
    if (Math.abs(Y - target) < 1e-5 && Math.abs(Yv) < 1e-5) {
      Y = target;
      Yv = 0;
    }

    // Carousel spring (k = 46, critically damped).
    if (!dragging) {
      const kk = 46;
      const w0 = Math.sqrt(kk);
      for (let i = 0; i < sub; i++) {
        const acc = -kk * (car - carTarget) - 2 * w0 * carV;
        carV += acc * h;
        car += carV * h;
      }
    }

    if (ready && intro < 1) intro = Math.min(1, intro + dt / 1.9);
    if (!introUiShown && intro >= 0.7) {
      introUiShown = true;
      root.classList.add("is-intro-ui");
    }

    // Phases.
    const a = easeInOut(clamp01(Y / T_A1));
    const s = clamp01((Y - T_A1) / (T_S1 - T_A1));
    const b = easeInOut(clamp01((Y - T_S1) / (T_B1 - T_S1)));
    const m = clamp01((Y - T_B1) / (T_M1 - T_B1));
    const c = easeInOut(clamp01((Y - T_M1) / (T_C1 - T_M1)));
    const l = clamp01((Y - T_C1) / (T_L1 - T_C1));

    // Centre can and title.
    const rounded = Math.round(car);
    const ci = ((rounded % N) + N) % N;
    if (ci !== centerIdx || lastCenterEd === -1) {
      const dirn = rounded > prevRound ? 1 : -1;
      centerIdx = ci;
      const e = ci % EDITIONS.length;
      if (e !== lastCenterEd) {
        if (lastCenterEd !== -1) rollTitle(EDITIONS[e].name, dirn);
        setEyebrow(e);
        lastCenterEd = e;
        glowTarget.copy(hexToVec3(EDITIONS[e].glow));
      }
    }
    prevRound = rounded;
    if (Y < 0.05) storyIdx = centerIdx;
    glowCol.lerp(glowTarget, damp(dt, 4));

    // Hover easing.
    for (const cn of cans) {
      const hv = hovered >= 0 && cn === cans[hovered] && heroActive() ? 1 : 0;
      cn.hover = lerp(cn.hover, hv, damp(dt, 10));
    }
    const cursor = dragging ? "grabbing" : hovered >= 0 ? "pointer" : heroActive() ? "grab" : "";
    if (changed("cursor", cursor)) canvas.style.cursor = cursor;

    // ---- Can poses ----------------------------------------------------------
    for (let i = 0; i < N; i++) {
      const cn = cans[i];
      const isStory = i === storyIdx;
      let visible = true;
      let L = 1;
      let shadow = 0.3;
      if (isStory) {
        if (Y < T_S1) {
          heroPose(i, time, pA);
          storyPose(s, time, pB);
          mixPose(pA, pB, a, pOut);
          shadow = 0.3 * (1 - a);
        } else if (Y < T_B1) {
          storyPose(1, time, pA);
          maniPose(0, time, pB);
          pB.ry = TAU;
          mixPose(pA, pB, b, pOut);
          shadow = 0;
        } else if (Y < T_M1) {
          maniPose(m, time, pOut);
          shadow = 0;
        } else {
          maniPose(1, time, pA);
          pA.ry = 0;
          linePose(0, l, pB);
          mixPose(pA, pB, c, pOut);
          shadow = 0.45 * c;
        }
      } else if (Y < T_A1) {
        heroPose(i, time, pOut);
        const d = slotDist(i, car);
        const sg = Math.sign(d) || 1;
        pOut.x += sg * 0.9 * W * a;
        pOut.s *= 1 - 0.25 * a;
        L = 1 - Math.min(Math.abs(d), 1) + cn.hover * 0.6;
        visible = a < 0.999;
      } else if (Y >= T_M1) {
        const slot = (((i - storyIdx) % N) + N) % N;
        linePose(slot, l, pOut);
        const cc = easeInOut(clamp01((c - ((slot % 5) / 5) * 0.15) / 0.85));
        const side = slot % 2 ? 1 : -1;
        const depthF = (10 - pOut.z) / 10;
        pOut.x += side * 1.25 * W * depthF * (1 - cc);
        pOut.y += 0.05 * VH * (1 - cc);
        pOut.ry += side * 1.2 * (1 - cc);
        visible = cc > 0.001;
        shadow = 0.45 * cc;
      } else {
        visible = false;
      }
      if (isStory && Y < T_A1) {
        const d = slotDist(i, car);
        L = Math.max(1 - Math.min(Math.abs(d), 1), a);
      }
      cn.group.visible = visible;
      if (!visible) continue;
      applyPose(cn, pOut);
      setLight(cn, Math.min(1.25, L));
      cn.shadowMat.opacity = shadow;
    }

    // ---- Hero disc ------------------------------------------------------------
    {
      const hc = heroScale();
      const dp = easeOutCubic(clamp01(intro / 0.7));
      disc.visible = a < 0.999;
      disc.scale.set(hc * 1.25, hc * 1.2, hc * 1.25);
      disc.position.set(0, heroBottom() - 0.025 * hc * 1.2 - (1 - dp) * 0.6 * VH - a * 0.6 * VH, 0);
      tmpColor.setRGB(glowCol.x, glowCol.y, glowCol.z, THREE.SRGBColorSpace).lerp(new THREE.Color(1, 1, 1), 0.25);
      ringMat.color.setRGB(glowCol.x, glowCol.y, glowCol.z, THREE.SRGBColorSpace).multiplyScalar(0.85);
      ringMat.opacity = 0.9 * dp * (1 - a);
      glowMat.color.copy(tmpColor);
      glowMat.opacity = 0.55 * dp * (1 - a);
      discMat.opacity = 0.22 * dp * (1 - a);
    }

    // ---- Story rows -----------------------------------------------------------
    const story = cans[storyIdx];
    const inStory = Y > T_A1 && Y < T_B1 + 0.2;
    const row = Y >= T_A1 && s >= 0.11 && Y < T_S1 ? Math.min(2, Math.floor(s * 3)) : -1;
    if (row !== activeRow) {
      if (row >= 0) streakT[row] = 0;
      activeRow = row;
    }
    const stepNow = Math.min(2, Math.floor(s * 3));
    if (Y > T_A1 * 0.6) setStoryStep(stepNow);
    else if (storyStep === -1) setStoryStep(0);
    for (let r = 0; r < 3; r++) {
      const on = r === activeRow;
      const rate = 1 / 0.6;
      rowP[r] = on ? Math.min(1, rowP[r] + dt * rate) : Math.max(0, rowP[r] - dt * rate * 1.4);
      const dimTarget = activeRow >= 0 && !on ? 1 : 0;
      rowD[r] = lerp(rowD[r], dimTarget, damp(dt, 7));
      streakT[r] += dt / 0.95;
      const st = clamp01(streakT[r]);
      const ust = story.uniforms;
      ust.uRowP.value[r] = easeInOut(rowP[r]);
      ust.uRowD.value[r] = rowD[r];
      ust.uStreak.value[r].set(lerp(-0.15, 1.15, easeOutCubic(st)), streakT[r] < 1 ? Math.sin(Math.PI * st) * 0.6 : 0);
    }
    // Clear highlight state on cans that aren't the story can.
    for (const cn of cans) {
      if (cn === story) continue;
      const u = cn.uniforms;
      if (u.uRowP.value[0] || u.uRowP.value[1] || u.uRowP.value[2] || u.uRowD.value.some((x) => x > 0)) {
        u.uRowP.value = [0, 0, 0];
        u.uRowD.value = [0, 0, 0];
        u.uStreak.value.forEach((v) => v.set(-1, 0));
      }
    }
    if (rowGlow.parent !== story.inner) story.inner.add(rowGlow);
    rowGlow.visible = inStory && activeRow >= 0;
    if (activeRow >= 0) {
      rowGlowY = lerp(rowGlowY, rowLocalY(activeRow) + CH / 2, damp(dt, 8));
    }
    rowGlow.position.y = rowGlowY;
    rowGlowMat.opacity = (0.2 + 0.05 * Math.sin(2.2 * time)) * (activeRow >= 0 ? 1 : 0);

    // ---- Background -----------------------------------------------------------
    if (Y < T_A1) mixPalette(P_HERO, P_STORY, a, palNow);
    else if (Y < T_B1) mixPalette(P_STORY, P_MANI, b, palNow);
    else mixPalette(P_MANI, P_LINE, c, palNow);
    if (Y < T_A1) {
      // Tint the hero glow toward the current edition.
      palTmp.glow.copy(palNow.glow).lerp(glowCol, 0.22 * (1 - a));
      palNow.glow.copy(palTmp.glow);
    }
    bgU.uTop.value.copy(palNow.top);
    bgU.uBot.value.copy(palNow.bot);
    bgU.uGlow.value.copy(palNow.glow);
    bgU.uGlowPos.value.copy(palNow.pos);
    bgU.uGlowAmt.value = palNow.amt;
    bgU.uGlowRad.value = palNow.rad;
    bgU.uClouds.value = palNow.clouds;
    bgU.uFloor.value = palNow.floor;
    bgU.uTxtAmt.value = Y < T_S1 ? 0 : b * (1 - c);
    bgU.uSharp.value = 0.62 * easeOutCubic(m);
    bgU.uDrift.value = (m - 0.5) * 0.03;
    bgU.uTime.value = time;

    // ---- Overlays -------------------------------------------------------------
    const heroO = (1 - smoothstep(0.02, 0.35, Y)) * smoothstep(0.72, 0.9, intro);
    const storyO = smoothstep(0.5, 0.8, Y) * (1 - smoothstep(T_S1, 3.55, Y));
    const endO = smoothstep(6.55, 6.95, Y);
    setLayer(el.hero, heroO);
    setLayer(el.story, storyO);
    setLayer(el.end, endO);
    const dark = Y > 5.3;
    if (changed("dark", dark ? "1" : "")) root.classList.toggle("is-dark", dark);
    const sc = cssRgb(glowCol);
    if (changed("sc", sc)) {
      root.style.setProperty("--sc", sc);
      root.style.setProperty("--sg", sc);
    }

    renderer.clear();
    renderer.render(bgScene, bgCam);
    renderer.render(scene, camera);
  };

  function setLayer(node: HTMLElement | null, o: number) {
    if (!node) return;
    const op = o.toFixed(3);
    if (changed(node, op)) {
      node.style.opacity = op;
      node.style.visibility = o < 0.01 ? "hidden" : "visible";
    }
  }

  // ---------------------------------------------------------------------------
  // Boot: precompile every program, then fade in.
  // ---------------------------------------------------------------------------
  let bootedTimer = 0;
  (async () => {
    try {
      cans.forEach((c) => (c.group.visible = true));
      rowGlow.visible = true;
      cans[0].inner.add(rowGlow);
      stage("built");
      const r = renderer as THREE.WebGLRenderer & { compileAsync?: (s: THREE.Object3D, c: THREE.Camera) => Promise<unknown> };
      if (r.compileAsync) {
        // Some mobile drivers never report parallel-compile completion; cap
        // the wait so the page always starts (anything unfinished compiles
        // on first draw instead).
        await Promise.race([
          (async () => {
            await r.compileAsync!(scene, camera);
            await r.compileAsync!(bgScene, bgCam);
          })(),
          new Promise((res) => setTimeout(res, 10000)),
        ]);
      } else {
        renderer.compile(scene, camera);
        renderer.compile(bgScene, bgCam);
      }
      if (disposed) return;
      stage("shaders");
      // Warm-up draw while the canvas is still hidden behind the loader: it
      // uploads every label, normal and manifesto texture to the GPU now,
      // instead of in the first visible frame (a visible hitch on phones,
      // right as the intro starts). Then give the GPU two frames to finish.
      renderer.clear();
      renderer.render(bgScene, bgCam);
      renderer.render(scene, camera);
      // (Capped: a background tab never fires rAF.)
      await Promise.race([
        new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
        new Promise<void>((r) => setTimeout(r, 300)),
      ]);
      if (disposed) return;
      stage("upload");
      // Snap the scroll spring to wherever the page was restored to.
      Y = window.scrollY / window.innerHeight;
      ready = true;
      // The canvas fades in over 1 s; judge GPU speed only after that.
      adaptFrom = performance.now() + 1500;
      root.classList.add("is-ready");
      // Once the loader has faded (0.6 s), take it out of layout: its CSS
      // animations would otherwise keep running behind the scene and cost a
      // style recalc every frame.
      bootedTimer = window.setTimeout(() => root.classList.add("is-booted"), 700);
      if (rm) {
        introUiShown = true;
        root.classList.add("is-intro-ui");
      }
      raf = requestAnimationFrame(frame);
    } catch (err) {
      if (!disposed) opts.onError(err);
    }
  })();

  return {
    destroy() {
      disposed = true;
      clearTimeout(lostTimer);
      clearTimeout(bootedTimer);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      cancelAnimationFrame(raf);
      cancelAnimationFrame(scrambleRaf);
      clearTimeout(wheelSnap);
      timers.forEach(clearTimeout);
      ro.disconnect();
      cleanups.forEach((f) => f());
      const seen = new Set<unknown>();
      const disposeObj = (o: THREE.Object3D) => {
        o.traverse((x) => {
          if (!(x instanceof THREE.Mesh)) return;
          if (!seen.has(x.geometry)) {
            seen.add(x.geometry);
            x.geometry.dispose();
          }
          const mat = x.material as THREE.Material & Record<string, unknown>;
          if (seen.has(mat)) return;
          seen.add(mat);
          for (const v of Object.values(mat)) {
            if (v instanceof THREE.Texture && !seen.has(v)) {
              seen.add(v);
              v.dispose();
            }
          }
          mat.dispose();
        });
      };
      disposeObj(scene);
      disposeObj(bgScene);
      disposeObj(rowGlow);
      labels.forEach(({ map, aux }) => {
        map.dispose();
        aux.dispose();
      });
      envRT.dispose();
      renderer.dispose();
    },
  };
}
