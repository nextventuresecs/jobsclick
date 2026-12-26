import React from 'react';

export function HeroSkylineArt() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 460 190"
      fill="none"
      preserveAspectRatio="xMaxYMax slice"
      className="pointer-events-none absolute bottom-0 right-0 hidden h-full w-[460px] max-w-[55%] select-none sm:block"
    >
      <defs>
        <radialGradient id="jcHeroSun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0.6" />
        </radialGradient>
      </defs>

      {/* Warm Sun */}
      <circle cx="348" cy="72" r="50" fill="url(#jcHeroSun)" />

      {/* Minimal Birds */}
      <path d="M236 52c4-4 8-4 12 0 4-4 8-4 12 0" stroke="#9A3412" strokeWidth="1.6" strokeLinecap="round" strokeOpacity="0.7" />
      <path d="M258 39c3-3 6-3 9 0 3-3 6-3 9 0" stroke="#9A3412" strokeWidth="1.4" strokeLinecap="round" strokeOpacity="0.6" />
      <path d="M278 58c3-3 6-3 9 0 3-3 6-3 9 0" stroke="#9A3412" strokeWidth="1.3" strokeLinecap="round" strokeOpacity="0.55" />

      {/* Distant City Skyline */}
      <g fill="#F0B584" fillOpacity="0.85">
        <rect x="65" y="132" width="38" height="58" rx="1" />
        <rect x="110" y="102" width="44" height="88" rx="1" />
        <rect x="162" y="116" width="34" height="74" rx="1" />
        <rect x="206" y="88" width="42" height="102" rx="1" />
        <rect x="256" y="110" width="32" height="80" rx="1" />
        <rect x="386" y="96" width="36" height="94" rx="1" />
        <rect x="428" y="118" width="32" height="72" rx="1" />
      </g>

      {/* Subtle Building Windows */}
      <g fill="#FFEADB" fillOpacity="0.75">
        <rect x="214" y="98" width="26" height="3" rx="1" />
        <rect x="214" y="106" width="26" height="3" rx="1" />
        <rect x="214" y="114" width="26" height="3" rx="1" />
        <rect x="214" y="122" width="26" height="3" rx="1" />
        <rect x="214" y="130" width="26" height="3" rx="1" />
        <rect x="118" y="112" width="28" height="3" rx="1" />
        <rect x="118" y="120" width="28" height="3" rx="1" />
        <rect x="118" y="128" width="28" height="3" rx="1" />
        <rect x="394" y="106" width="20" height="3" rx="1" />
        <rect x="394" y="114" width="20" height="3" rx="1" />
        <rect x="394" y="122" width="20" height="3" rx="1" />
      </g>

      {/* Heritage Fort / Landmark Silhouette */}
      <g fill="#BA5A2F">
        <rect x="347" y="42" width="2.5" height="32" />
        <path d="M349.5 44l14 4.5-14 5.5z" fill="#9A3412" />
        <path d="M312 86h72l-10-14h-52z" />
        <rect x="319" y="86" width="58" height="22" />
        <rect x="278" y="114" width="30" height="76" rx="2" />
        <rect x="388" y="114" width="30" height="76" rx="2" />
        <path d="M273 114h40l-4-9h-32z" fill="#A34620" />
        <path d="M383 114h40l-4-9h-32z" fill="#A34620" />
        <rect x="300" y="108" width="96" height="82" />
        <path d="M294 108h108l-5-10h-98z" fill="#A34620" />
      </g>

      {/* Archways & Windows */}
      <g fill="#7C2D12">
        <path d="M332 190v-30c0-10 7-17 16-17s16 7 16 17v30z" />
        <rect x="328" y="92" width="6" height="10" rx="3" />
        <rect x="345" y="92" width="6" height="10" rx="3" />
        <rect x="362" y="92" width="6" height="10" rx="3" />
        <rect x="288" y="128" width="8" height="14" rx="4" />
        <rect x="400" y="128" width="8" height="14" rx="4" />
      </g>

      {/* Foreground Foliage / Ground Mound */}
      <path
        d="M204 190c14-14 34-18 52-10 10-20 38-28 58-14 8-28 42-38 66-20 14-14 40-12 52 6 12-10 28-6 28 8v30H204z"
        fill="#8E3B1D"
        fillOpacity="0.88"
      />
    </svg>
  );
}
