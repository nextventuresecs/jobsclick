import React from 'react';
import type { Metadata } from 'next';
import { AuthModal } from '@/components/auth/AuthModal';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AdminSignInPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-8 sm:py-12">
      <AuthModal adminSignIn />
    </main>
  );
}
