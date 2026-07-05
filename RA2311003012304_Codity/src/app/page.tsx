'use client';

import { useAuthStore } from '@/lib/stores/auth-store';
import { LoginView } from '@/components/flowforge/login-view';
import { AppShell } from '@/components/flowforge/app-shell';

export default function Home() {
  const isAuthenticated = useAuthStore((s) => !!s.accessToken);
  return isAuthenticated ? <AppShell /> : <LoginView />;
}
