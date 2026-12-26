import React from 'react';
import { notFound } from 'next/navigation';
import { isStrictEnv } from '@indian-job-portal/validation/runtime-env';

export default function ProfileDesignPreviewLayout({
  children,
}: {
  readonly children: React.ReactNode;
}) {
  if (process.env.NODE_ENV !== 'development' || isStrictEnv()) {
    notFound();
  }
  return <>{children}</>;
}
