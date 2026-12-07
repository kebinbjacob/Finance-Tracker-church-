import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export interface User {
  id: string;
  churchId: string;
  email: string;
  fullName: string;
  role: string;
  permissions: string[];
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

async function resolveUserFromDb(sbUser: {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}): Promise<User> {
  const meta = sbUser.user_metadata || {};
  const email = sbUser.email || '';

  const { data: dbUser } = await supabase
    .from('users')
    .select('church_id, full_name, is_active, roles(name)')
    .eq('email', email)
    .maybeSingle();

  const roleName =
    (dbUser?.roles as { name?: string } | null)?.name ||
    (meta.role as string) ||
    'Viewer';

  return {
    id: sbUser.id,
    churchId: dbUser?.church_id || String(meta.church_id || 'default'),
    email,
    fullName: dbUser?.full_name || String(meta.full_name || email || 'User'),
    role: roleName,
    permissions: Array.isArray(meta.permissions) ? (meta.permissions as string[]) : [],
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      if (data.session?.user) {
        const resolved = await resolveUserFromDb(data.session.user);
        setUser(resolved);
      }
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        const resolved = await resolveUserFromDb(session.user);
        setUser(resolved);
      } else {
        setUser(null);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  async function login(email: string, password: string) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    if (data.user) {
      const resolved = await resolveUserFromDb(data.user);
      setUser(resolved);
    }
  }

  async function logout() {
    await supabase.auth.signOut();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
