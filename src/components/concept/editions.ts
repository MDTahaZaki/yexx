// Data for the /concept 3D experience. ORIGINAL is the real can (bone body,
// gold foil Y, gold lid, matching public/product/yexx-250ml-can.webp). The
// other seven are *concept* colourways only, not products in
// src/lib/products.ts, and the page labels them "Concept edition".

export interface Edition {
  name: string;
  /** Body paint. */
  paint: string;
  paintMetal: number;
  paintRough: number;
  /** The big Y mark and the row headings. */
  mark: string;
  markMetal: number;
  markRough: number;
  /** Small print (wordmark, detail lines). */
  print: string;
  /** Lid, shoulder and base aluminium. */
  lid: string;
  /** Disc ring, glow, bottom strip and background tint. */
  glow: string;
  /** How strongly the story-row highlight washes the paint toward white. */
  highlight: number;
}

export const EDITIONS: Edition[] = [
  { name: "ORIGINAL", paint: "#EFEAE0", paintMetal: 0.04, paintRough: 0.5, mark: "#B8914A", markMetal: 1, markRough: 0.26, print: "#8E6E36", lid: "#D2AE66", glow: "#E8C77E", highlight: 0.5 },
  { name: "NOIR", paint: "#16130F", paintMetal: 0.35, paintRough: 0.34, mark: "#C9A35C", markMetal: 1, markRough: 0.24, print: "#C9A35C", lid: "#C9A35C", glow: "#D9B46A", highlight: 0.32 },
  { name: "EMBER", paint: "#A8301C", paintMetal: 0.45, paintRough: 0.3, mark: "#F1D8A6", markMetal: 1, markRough: 0.24, print: "#F6E6C6", lid: "#D2AE66", glow: "#FF6A3D", highlight: 0.36 },
  { name: "GLACIER", paint: "#C8DCE3", paintMetal: 0.55, paintRough: 0.28, mark: "#24485A", markMetal: 0.25, markRough: 0.4, print: "#24485A", lid: "#C7CDD2", glow: "#8FD3F0", highlight: 0.45 },
  { name: "VOLT", paint: "#C6DE3A", paintMetal: 0.3, paintRough: 0.34, mark: "#1B210E", markMetal: 0.1, markRough: 0.45, print: "#1B210E", lid: "#C7CDD2", glow: "#D6FF3D", highlight: 0.42 },
  { name: "DUSK", paint: "#3A2A5C", paintMetal: 0.45, paintRough: 0.3, mark: "#E9BC93", markMetal: 1, markRough: 0.24, print: "#EBD3BE", lid: "#D6A27F", glow: "#A385FF", highlight: 0.34 },
  { name: "SAFFRON", paint: "#E0961C", paintMetal: 0.4, paintRough: 0.32, mark: "#FFF1D6", markMetal: 0.2, markRough: 0.4, print: "#3A2106", lid: "#D2AE66", glow: "#FFB52E", highlight: 0.4 },
  { name: "JADE", paint: "#1E5848", paintMetal: 0.45, paintRough: 0.3, mark: "#D3B06A", markMetal: 1, markRough: 0.24, print: "#E9D9B0", lid: "#D2AE66", glow: "#3FD8A4", highlight: 0.34 },
];

/** 16 cans; instance i wears edition i % 8, so each appears twice. */
export const INSTANCE_COUNT = 16;
export const HERO_TILT = [
  0.1, -0.15, 0.07, -0.09, 0.14, -0.06, 0.12, -0.13, 0.08, -0.11, 0.15, -0.07, 0.09, -0.14, 0.06, -0.1,
];

// Back-label rows and story copy. Figures come from src/config/brand.ts
// (nutritionPer100ml) scaled to the 250 ml can: 45.07 mg/100ml caffeine ->
// 113 mg, 2.82 kcal/100ml -> 7 kcal, 0 g sugar, B6 + B12.
export const ROWS = [
  { heading: "NATURAL ENERGY", detail: "113 mg caffeine from coffee beans" },
  { heading: "SHARP FOCUS", detail: "Vitamin B6 + B12 complex" },
  { heading: "ZERO SUGAR", detail: "0 g sugar, 7 kcal per can" },
] as const;

export const STORY = [
  {
    tag: "01 — Energy",
    title: "NATURAL ENERGY",
    body: "Natural caffeine from coffee beans. A steady lift that builds clean and fades out without the crash or the jitters.",
  },
  {
    tag: "02 — Focus",
    title: "SHARP FOCUS",
    body: "A B-vitamin complex tuned to sharpen attention when it matters most, whether that's training, deadlines or the next four hours.",
  },
  {
    tag: "03 — Sugar",
    title: "ZERO SUGAR",
    body: "Zero grams of sugar and just 7 kcal a can. All lift, nothing to burn off, and nothing artificial to hide behind.",
  },
] as const;

export const MANIFESTO = ["MORE ENERGY", "BIGGER YOU"] as const;
