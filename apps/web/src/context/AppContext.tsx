'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import type { UserRole, ClientRole } from '@indian-job-portal/validation';
import { toClientRole } from '@indian-job-portal/validation';
import type { VerifiedSession } from '../lib/auth-session';

export interface AuthenticatedUser {
  readonly id: string; // Strictly server-issued UUID
  readonly role: UserRole;
  readonly status: 'active' | 'invited' | 'disabled' | 'suspended';
  readonly requiresPhoneLink?: boolean;
}

export interface UserDisplayIdentity {
  readonly displayName?: string;
  readonly avatarUrl?: string;
}

const IDENTITY_ENDPOINTS: Partial<
  Record<ClientRole, { path: string; nameKey: string; avatarKey: string }>
> = {
  jobseeker: { path: '/api/bff/profiles/seeker/me', nameKey: 'fullName', avatarKey: 'photoUrl' },
  employer: { path: '/api/bff/profiles/business/me', nameKey: 'companyName', avatarKey: 'logoUrl' },
  institution: {
    path: '/api/bff/profiles/institution/me',
    nameKey: 'institutionName',
    avatarKey: 'logoUrl',
  },
};

const PLACEHOLDER_LOGO = '/images/companies/company-placeholder.svg';

export interface ToastMessage {
  readonly id: string;
  readonly type: 'success' | 'error' | 'info' | 'warning';
  readonly title: string;
  readonly description?: string;
  readonly message?: string;
}

export interface AppContextValue {
  readonly user: AuthenticatedUser | null;
  readonly currentUserRole: ClientRole | null;
  readonly displayIdentity: UserDisplayIdentity | null;
  readonly setDisplayIdentity: (identity: UserDisplayIdentity | null) => void;
  readonly accessToken: string | null;
  readonly isAuthenticated: boolean;
  readonly isLoadingSession: boolean;
  readonly isAuthModalOpen: boolean;
  readonly authModalDefaultRole: 'job_seeker' | 'employer' | 'institution';
  readonly isRoleSwitcherOpen: boolean;
  readonly toasts: readonly ToastMessage[];
  readonly openAuthModal: (defaultRole?: 'job_seeker' | 'employer' | ClientRole) => void;
  readonly closeAuthModal: () => void;
  readonly openRoleSwitcher: () => void;
  readonly closeRoleSwitcher: () => void;
  readonly loginAs: (role: ClientRole, session?: unknown) => void;
  readonly logout: (signOutAll?: boolean) => Promise<void>;
  readonly refreshSession: () => Promise<AuthenticatedUser | null>;
  readonly signOut: () => Promise<void>;
  readonly addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  readonly removeToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({
  children,
  initialUser = null,
  initialSession = null,
}: {
  readonly children: React.ReactNode;
  readonly initialUser?: AuthenticatedUser | null;
  readonly initialSession?: VerifiedSession | null;
}) {
  const resolvedInitialUser: AuthenticatedUser | null =
    initialUser ??
    (initialSession
      ? {
          id: initialSession.sub,
          role: initialSession.role as UserRole,
          status: initialSession.status,
        }
      : null);

  const [user, setUser] = useState<AuthenticatedUser | null>(resolvedInitialUser);
  const [displayIdentity, setDisplayIdentityState] = useState<UserDisplayIdentity | null>(null);
  const [isLoadingSession, setIsLoadingSession] = useState<boolean>(!resolvedInitialUser);

  const setDisplayIdentity = useCallback((identity: UserDisplayIdentity | null) => {
    setDisplayIdentityState((prev) => {
      if (prev === identity) return prev;
      if (
        prev &&
        identity &&
        prev.displayName === identity.displayName &&
        prev.avatarUrl === identity.avatarUrl
      ) {
        return prev;
      }
      return identity;
    });
  }, []);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [isRoleSwitcherOpen, setIsRoleSwitcherOpen] = useState<boolean>(false);
  const [authModalDefaultRole, setAuthModalDefaultRole] = useState<
    'job_seeker' | 'employer' | 'institution'
  >('job_seeker');
  const [toasts, setToasts] = useState<readonly ToastMessage[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (toast: Omit<ToastMessage, 'id'>) => {
      const id = crypto.randomUUID();
      setToasts((prev) => [...prev, { ...toast, id }]);
      setTimeout(() => removeToast(id), 5000);
    },
    [removeToast]
  );

  const refreshSession = useCallback(async (): Promise<AuthenticatedUser | null> => {
    try {
      setIsLoadingSession(true);
      const res = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'include',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });

      if (!res.ok) {
        setUser(null);
        return null;
      }

      const data = await res.json();
      if (data?.authenticated && data?.user?.id && data?.user?.role) {
        setUser(data.user);
        return data.user as AuthenticatedUser;
      }

      setUser(null);
      return null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setIsLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    if (!resolvedInitialUser) {
      void refreshSession();
    }
  }, [resolvedInitialUser, refreshSession]);

  const openAuthModal = useCallback(
    (defaultRole: 'job_seeker' | 'employer' | ClientRole = 'job_seeker') => {
      const normalized = defaultRole === 'employer' || defaultRole === 'institution' ? defaultRole : 'job_seeker';
      setAuthModalDefaultRole(normalized);
      setIsAuthModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
  }, []);

  useEffect(() => {
    if (isLoadingSession || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('authRequired') !== '1') return;

    url.searchParams.delete('authRequired');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    if (!(user && user.id && user.status === 'active')) {
      openAuthModal('job_seeker');
    }
  }, [isLoadingSession, user, openAuthModal]);

  const openRoleSwitcher = useCallback(() => {
    setIsRoleSwitcherOpen(true);
  }, []);

  const closeRoleSwitcher = useCallback(() => {
    setIsRoleSwitcherOpen(false);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await fetch('/api/auth/session', {
        method: 'DELETE',
        credentials: 'include',
      });
    } finally {
      setUser(null);
      setDisplayIdentityState(null);
      window.location.assign('/');
    }
  }, []);

  const logout = useCallback(
    async (signOutAll = false) => {
      if (!signOutAll) return signOut();

      const response = await fetch('/api/auth/session?all=true', {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!response.ok) throw new Error('SIGN_OUT_ALL_FAILED');
      setUser(null);
      setDisplayIdentityState(null);
      window.location.assign('/');
    },
    [signOut]
  );

  const loginAs = useCallback(
    (_role: ClientRole, _session?: unknown) => {
      setIsAuthModalOpen(false);
      setIsRoleSwitcherOpen(false);
    },
    []
  );

  // Strictly derived from verified server user object + active status
  const isAuthenticated = Boolean(user && user.id && user.status === 'active');
  const currentUserRole = user ? toClientRole(user.role) : null;
  const accessToken = null;

  useEffect(() => {
    if (!isAuthenticated || !currentUserRole) {
      setDisplayIdentityState(null);
      return;
    }
    const config = IDENTITY_ENDPOINTS[currentUserRole];
    if (!config) return;

    const controller = new AbortController();
    let active = true;
    fetch(config.path, {
      credentials: 'include',
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Record<string, unknown> | null) => {
        if (!active || !data) return;
        const rawName = data[config.nameKey];
        const rawAvatar = data[config.avatarKey];
        const displayName =
          typeof rawName === 'string' && rawName.trim() ? rawName.trim() : undefined;
        const avatarUrl =
          typeof rawAvatar === 'string' &&
          rawAvatar.trim() &&
          rawAvatar.trim() !== PLACEHOLDER_LOGO
            ? rawAvatar.trim()
            : undefined;
        setDisplayIdentity({ displayName, avatarUrl });
      })
      .catch(() => {
        // Silent fallback to role initial
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [isAuthenticated, currentUserRole, user?.id, setDisplayIdentity]);

  const contextValue = useMemo<AppContextValue>(
    () => ({
      user,
      currentUserRole,
      displayIdentity,
      setDisplayIdentity,
      accessToken,
      isAuthenticated,
      isLoadingSession,
      isAuthModalOpen,
      authModalDefaultRole,
      isRoleSwitcherOpen,
      toasts,
      openAuthModal,
      closeAuthModal,
      openRoleSwitcher,
      closeRoleSwitcher,
      loginAs,
      logout,
      refreshSession,
      signOut,
      addToast,
      removeToast,
    }),
    [
      user,
      currentUserRole,
      displayIdentity,
      setDisplayIdentity,
      accessToken,
      isAuthenticated,
      isLoadingSession,
      isAuthModalOpen,
      authModalDefaultRole,
      isRoleSwitcherOpen,
      toasts,
      openAuthModal,
      closeAuthModal,
      openRoleSwitcher,
      closeRoleSwitcher,
      loginAs,
      logout,
      refreshSession,
      signOut,
      addToast,
      removeToast,
    ]
  );

  return <AppContext.Provider value={contextValue}>{children}</AppContext.Provider>;
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return ctx;
}

export const useApp = useAppContext;
