'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';

export function ProfileCover({ url }: { readonly url?: string }) {
  const id = useId().replace(/:/g, '');
  const glowId = `${id}-glow`;
  const t = useTranslations('SeekerWorkspace');
  const [imgFailed, setImgFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setImgFailed(false);
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth === 0) {
      setImgFailed(true);
    }
  }, [url]);

  const showImage = Boolean(url) && !imgFailed;

  return (
    <div className="relative h-36 w-full overflow-hidden bg-[#0F172A] sm:h-48">
      {showImage ? (
        <>
          <img
            ref={imgRef}
            src={url}
            alt={t('coverImageLabel')}
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/35 via-transparent to-transparent"
          />
        </>
      ) : (
        <svg aria-hidden="true" viewBox="0 0 1200 220" preserveAspectRatio="xMidYMid slice" className="h-full w-full">
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0F172A" />
              <stop offset="52%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#334155" />
            </linearGradient>
            <radialGradient id={glowId} cx="82%" cy="18%" r="55%">
              <stop offset="0%" stopColor="#EA580C" stopOpacity="0.48" />
              <stop offset="48%" stopColor="#C2410C" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
            </radialGradient>
          </defs>
          <path fill={`url(#${id})`} d="M0 0h1200v220H0z" />
          <path fill={`url(#${glowId})`} d="M0 0h1200v220H0z" />
          {/* Subtle architectural curves */}
          <path fill="#C2410C" opacity=".22" d="M840 220C980 182 1065 55 1200 18v202z" />
          <path fill="#F97316" opacity=".16" d="M950 220c105-40 160-112 250-132v132z" />
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              d={`M${560 + i * 24} 230 C ${790 + i * 18} 175, ${860 + i * 22} -30, ${1140 + i * 20} -10`}
              fill="none"
              stroke="#E2E8F0"
              strokeOpacity=".11"
              strokeWidth="1"
            />
          ))}
        </svg>
      )}
    </div>
  );
}
