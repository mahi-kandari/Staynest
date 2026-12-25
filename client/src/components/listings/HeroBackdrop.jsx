import React from 'react';

// Looping illustrated backdrop for the Trip Fit hero: layered hills in shades and
// tints of the brand rose at dawn, breezing like wind — each hill layer
// rises and settles vertically while swaying sideways at its own pace
// (front layers move more, for parallax), clouds drift and bob, and
// the sun glow gently pulses.
// Pure inline SVG + CSS animations (see index.css) — no video or image
// assets, and nothing decorative behind the text. Decorative only.
// Hill paths extend well past both edges and below the frame so the
// breeze (up to ±22px vertical, ±46px sideways) never exposes a gap.
const HeroBackdrop = () => (
  <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
    <svg
      className="absolute inset-0 h-full w-full"
      viewBox="0 0 1440 560"
      preserveAspectRatio="xMidYMax slice"
      focusable="false"
    >
      <defs>
        <linearGradient id="hero-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff5f6" />
          <stop offset="48%" stopColor="#ffe4e6" />
          <stop offset="80%" stopColor="#fecdd3" />
          <stop offset="100%" stopColor="#fda4af" />
        </linearGradient>
        <radialGradient id="hero-sun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff1f2" />
          <stop offset="55%" stopColor="#fecdd3" />
          <stop offset="100%" stopColor="#fb7185" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="1440" height="560" fill="url(#hero-sky)" />
      {/* Low rose sun, kept well to the side of the headline */}
      <circle cx="1180" cy="330" r="200" fill="url(#hero-sun)" className="hero-sun" />
      <circle cx="1180" cy="330" r="54" fill="#fda4af" opacity="0.75" className="hero-sun-disc" />

      {/* Drifting clouds, kept to the edges */}
      <g fill="#ffffff" opacity="0.55" className="hero-cloud hero-cloud-slow">
        <ellipse cx="190" cy="96" rx="88" ry="20" />
        <ellipse cx="248" cy="84" rx="56" ry="16" />
        <ellipse cx="136" cy="86" rx="44" ry="13" />
      </g>
      <g fill="#ffffff" opacity="0.4" className="hero-cloud">
        <ellipse cx="1260" cy="72" rx="72" ry="16" />
        <ellipse cx="1312" cy="61" rx="44" ry="12" />
      </g>
      <g fill="#ffe4e6" opacity="0.6" className="hero-cloud hero-cloud-fast">
        <ellipse cx="1120" cy="150" rx="76" ry="17" />
        <ellipse cx="1174" cy="138" rx="46" ry="13" />
      </g>

      {/* Layered hills, back to front — pale rose tints deepening to rose
          shades, each breezing up and down at its own pace */}
      <path
        d="M-140 372 Q 220 302 460 348 T 940 340 T 1580 358 V640 H-140 Z"
        fill="#f9a8b8"
        opacity="0.5"
        className="hero-hill hero-hill-1"
      />
      <path
        d="M-140 428 Q 260 356 540 406 T 1080 402 T 1580 420 V640 H-140 Z"
        fill="#f4728c"
        opacity="0.45"
        className="hero-hill hero-hill-2"
      />
      <path
        d="M-140 488 Q 300 428 640 470 T 1580 484 V640 H-140 Z"
        fill="#e11d48"
        opacity="0.38"
        className="hero-hill hero-hill-3"
      />
      <path
        d="M-140 532 Q 360 486 760 518 T 1580 528 V640 H-140 Z"
        fill="#9f1239"
        opacity="0.45"
        className="hero-hill hero-hill-4"
      />
    </svg>
    {/* Soft white overlay keeps hero text easily readable, then the
        scene fades fully into white before the listings begin. */}
    <div className="absolute inset-0 bg-gradient-to-b from-white/70 via-white/35 to-white/10" />
    <div className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-b from-transparent to-white" />
  </div>
);

export default HeroBackdrop;
