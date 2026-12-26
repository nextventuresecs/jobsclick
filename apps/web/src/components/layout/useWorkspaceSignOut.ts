import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { useApp } from '../../context/AppContext';

export function useWorkspaceSignOut(app: ReturnType<typeof useApp> | null) {
  const t = useTranslations('Navigation');
  const [signingOutAll, setSigningOutAll] = useState(false);
  const handleSignOutAll = async () => {
    if (!app?.isAuthenticated || signingOutAll || !window.confirm(t('confirmSignOutAll'))) return;
    setSigningOutAll(true);
    try {
      await app.logout(true);
    } catch {
      app.addToast({ type: 'error', title: t('signOutAllFailed'), description: t('signOutAllRetry') });
    } finally {
      setSigningOutAll(false);
    }
  };

  return { signingOutAll, handleSignOutAll };
}
