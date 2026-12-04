"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { nav } from "@/config/brand";
import { EDITIONS, STORY } from "./editions";
import "./concept.css";

interface Props {
  /** next/font family stack for Barlow Condensed (used by canvas text too). */
  displayFamily: string;
  /** next/font variable class that defines --font-yx-display. */
  displayClass: string;
}

const Chevron = ({ flip }: { flip?: boolean }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={flip ? { transform: "scaleX(-1)" } : undefined}>
    <path d="M15 5l-7 7 7 7" />
  </svg>
);

const ICONS = [
  // Energy
  <path key="e" d="M13 2.5 5 13.5h6l-1 8 8-11h-6l1-8z" />,
  // Focus
  <g key="f">
    <circle cx="12" cy="12" r="7" />
    <circle cx="12" cy="12" r="2.2" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
  </g>,
  // Zero sugar
  <g key="z">
    <ellipse cx="12" cy="12" rx="4.5" ry="7" />
    <path d="M5.5 19.5 18.5 4.5" />
  </g>,
  // Lineup
  <g key="l">
    <rect x="4" y="7" width="4" height="13" rx="1.6" />
    <rect x="10" y="4" width="4" height="16" rx="1.6" />
    <rect x="16" y="7" width="4" height="13" rx="1.6" />
  </g>,
];
/** How far along the loader bar is once each boot stage has finished. */
const BOOT_PROGRESS: Record<string, number> = {
  fonts: 0.22,
  code: 0.5,
  gl: 0.62,
  textures: 0.78,
  built: 0.86,
  shaders: 0.94,
  upload: 1,
};

const ICON_LABELS =["Natural energy", "Sharp focus", "Zero sugar", "The lineup"];

const YMark = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 517 581" aria-hidden="true">
    <path d="M0 11 120 0 238 163 178 253Z" />
    <path d="M395 0 517 11 313 281 313 478 202 581 202 278Z" />
  </svg>
);

export default function YexxConcept({ displayFamily, displayClass }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const [failed, setFailed] = useState(false);
  const [failReason, setFailReason] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    let cancelled = false;
    let engine: { destroy(): void } | null = null;
    const fail = (err: unknown) => {
      console.error("[yexx-concept]", err);
      if (cancelled) return;
      setFailReason(err instanceof Error ? err.message : String(err));
      setFailed(true);
    };
    // Boot timeline, shown in the fallback so a slow device can be diagnosed
    // from a screenshot.
    const t0 = performance.now();
    const stages: string[] = [];
    const mark = (s: string) => {
      stages.push(`${s} ${((performance.now() - t0) / 1000).toFixed(1)}s`);
      const p = BOOT_PROGRESS[s];
      if (p !== undefined) barRef.current?.style.setProperty("--yx-boot", String(p));
      if (s === "upload") console.info("[yexx-concept] boot", stages.join(" · "));
    };
    // Never leave a phone on the loader: if the scene isn't up in 45 s,
    // fall back to the static page.
    const watchdog = window.setTimeout(() => {
      if (!root.classList.contains("is-ready"))
        fail(new Error(`3D scene took too long to start (${stages.join(" · ") || "no progress"})`));
    }, 45000);

    (async () => {
      try {
        const bodyFamily =
          getComputedStyle(document.documentElement).getPropertyValue("--font-space-grotesk").trim() ||
          "system-ui, sans-serif";
        // Canvas text only renders in a font that has already loaded, so wait
        // for the exact weights the labels and manifesto use (capped, so a
        // slow font never blocks the page forever). A font that fails to
        // download (flaky mobile data, data saver, content blockers) rejects
        // with "NetworkError: A network error occurred." That must not kill
        // the scene: the labels just draw in the fallback face.
        const loadFont = (spec: string) => document.fonts?.load(spec).catch(() => []) ?? Promise.resolve([]);
        await Promise.race([
          Promise.all([
            loadFont(`900 100px ${displayFamily}`),
            loadFont(`800 100px ${displayFamily}`),
            loadFont(`500 30px ${bodyFamily}`),
            loadFont(`700 30px ${bodyFamily}`),
          ]),
          new Promise((r) => setTimeout(r, 3000)),
        ]);
        mark("fonts");
        // The three.js chunk is the biggest download on the page; on a
        // dropped mobile connection give it one more try before giving up.
        const loadEngine = () => import("./engine");
        const { createEngine } = await loadEngine().catch(
          () => new Promise<void>((r) => setTimeout(r, 1500)).then(loadEngine)
        );
        if (cancelled) return;
        mark("code");
        engine = createEngine({
          root,
          canvas,
          fonts: { display: displayFamily, body: bodyFamily },
          reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          onError: fail,
          onStage: mark,
        });
      } catch (err) {
        fail(err);
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(watchdog);
      engine?.destroy();
    };
  }, [displayFamily]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <div id="yexx-concept" ref={rootRef} className={`yx-root ${displayClass}${failed ? " is-failed" : ""}`}>
      <canvas ref={canvasRef} className="yx-gl" aria-hidden="true" />

      <div className="yx-loader" aria-hidden="true">
        <div className="yx-loader-inner">
          <YMark className="yx-loader-mark" />
          <span className="yx-loader-bar" ref={barRef}>
            <i />
          </span>
        </div>
      </div>

      <header className="yx-nav">
        <Link href="/" className="yx-logo" aria-label="YEXX home">
          YEXX
        </Link>
        <div className="yx-nav-right">
          <button
            type="button"
            className="yx-menu"
            aria-expanded={menuOpen}
            aria-controls="yx-menu-panel"
            onClick={() => setMenuOpen((o) => !o)}
          >
            <span className="yx-menu-grid" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
            <span className="yx-menu-word">{menuOpen ? "CLOSE" : "MENU"}</span>
          </button>
          <button type="button" className="yx-shop" data-yx="shop">
            SHOP
          </button>
        </div>
      </header>

      <nav id="yx-menu-panel" className={`yx-menu-panel${menuOpen ? " is-open" : ""}`} aria-hidden={!menuOpen}>
        <ul>
          <li>
            <Link href="/" tabIndex={menuOpen ? 0 : -1}>Home</Link>
          </li>
          {nav.map((item) => (
            <li key={item.href}>
              <Link href={item.href} tabIndex={menuOpen ? 0 : -1}>
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <section className="yx-hero" data-yx="hero" aria-label="Can editions">
        <p className="yx-eyebrow" data-yx="eyebrow">
          The Original · 250 ml · On sale now
        </p>
        <h1 className="yx-title" data-yx="title" aria-label={`YEXX ${EDITIONS[0].name}`}>
          <span data-cur="">{EDITIONS[0].name}</span>
        </h1>
        <div className="yx-arrows">
          <button type="button" className="yx-arrow" data-yx="prev" aria-label="Previous edition">
            <Chevron />
          </button>
          <button type="button" className="yx-arrow" data-yx="next" aria-label="Next edition">
            <Chevron flip />
          </button>
        </div>
        <div className="yx-strip" aria-hidden="true" />
      </section>

      <section className="yx-story" data-yx="story" aria-label="What's inside">
        <div className="yx-icons">
          {ICONS.map((icon, i) => (
            <button
              key={i}
              type="button"
              className={`yx-icon${i === 0 ? " is-active" : ""}`}
              data-yx-icon={i}
              aria-label={ICON_LABELS[i]}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {icon}
              </svg>
            </button>
          ))}
        </div>
        <div className="yx-copy">
          <p className="yx-tag" data-yx="tag">
            {STORY[0].tag}
          </p>
          <h2 className="yx-stitle" data-yx="stitle">
            <span className="yx-bars" aria-hidden="true">
              <i />
              <i />
            </span>
            <span className="yx-stext" data-yx="stext">
              {STORY[0].title}
            </span>
          </h2>
          <p className="yx-sbody" data-yx="sbody">
            {STORY[0].body}
          </p>
        </div>
      </section>

      <section className="yx-end" data-yx="end" aria-label="The lineup">
        <div className="yx-end-inner">
          <p className="yx-end-eyebrow">Eight editions · One formula</p>
          <h2 className="yx-end-title">THE LINEUP</h2>
          <p className="yx-end-body">
            The Original is on sale now. The other seven are concept colourways, all with the same natural caffeine, B-vitamins and zero sugar.
          </p>
          <div className="yx-end-ctas">
            <Link href="/shop" className="yx-btn yx-btn-solid">
              Shop YEXX
            </Link>
            <Link href="/preorder" className="yx-btn">
              Pre-order
            </Link>
          </div>
        </div>
      </section>

      {failed && (
        <div className="yx-fallback">
          <Image src="/product/yexx-250ml-can.webp" alt="YEXX 250 ml can" width={525} height={965} priority />
          <div>
            <h1>YEXX</h1>
            <p>The 3D can experience couldn&apos;t start on this device, so here&apos;s the can instead.</p>
            {failReason && <p className="yx-fallback-reason">{failReason}</p>}
            <Link href="/shop" className="yx-btn yx-btn-solid">
              Shop YEXX
            </Link>
          </div>
        </div>
      )}

      <div className="yx-track" aria-hidden="true" />
    </div>
  );
}
