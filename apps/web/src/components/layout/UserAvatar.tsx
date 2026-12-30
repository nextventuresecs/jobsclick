'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { ClientRole } from '@indian-job-portal/validation';
import { getAvatarInitial } from '../../lib/display-identity';

interface UserAvatarProps {
  readonly avatarUrl?: string | null;
  readonly userName?: string | null;
  readonly role?: ClientRole | null;
}

export function UserAvatar({ avatarUrl, userName, role }: UserAvatarProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const avatarImgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setAvatarFailed(false);
    const el = avatarImgRef.current;
    if (el && el.complete && el.naturalWidth === 0) {
      setAvatarFailed(true);
    }
  }, [avatarUrl]);

  const trimmedUrl = avatarUrl?.trim() || '';

  return (
    <span className="grid size-10 place-items-center overflow-hidden rounded-full border border-orange-100 bg-[#FFF0E5] text-sm font-bold text-[#C2410C]">
      {trimmedUrl && !avatarFailed ? (
        <img
          ref={avatarImgRef}
          src={trimmedUrl}
          alt=""
          onError={() => setAvatarFailed(true)}
          className="size-full object-cover"
        />
      ) : (
        getAvatarInitial(userName, role)
      )}
    </span>
  );
}
