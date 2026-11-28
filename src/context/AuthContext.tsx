import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { Group, GroupMember, UserProfile } from '../types';
import { getUserProfile, upsertProfile, signOut as authSignOut } from '../services/auth';
import { getUserMemberships, UserGroupMembership } from '../services/groups';

const ACTIVE_GROUP_STORAGE_KEY = 'poker_ledger_active_group_id';

export interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  groups: UserGroupMembership[];
  currentGroup: Group | null;
  membership: GroupMember | null;
  isLoading: boolean;
  isConfigured: boolean;
  refreshSession: (preferredGroupId?: string) => Promise<void>;
  selectGroup: (groupId: string) => void;
  signOut: () => Promise<void>;
  // Mode démo / aperçu si Supabase n'est pas encore branché
  isDemoMode: boolean;
  setDemoMode: (enabled: boolean) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [groups, setGroups] = useState<UserGroupMembership[]>([]);
  const [currentGroup, setCurrentGroup] = useState<Group | null>(null);
  const [membership, setMembership] = useState<GroupMember | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(!isSupabaseConfigured());

  const isConfigured = useMemo(() => isSupabaseConfigured(), []);

  const applyActiveGroup = useCallback((memberships: UserGroupMembership[], targetGroupId?: string | null) => {
    if (memberships.length === 0) {
      setCurrentGroup(null);
      setMembership(null);
      return;
    }

    const storedId = (() => {
      try {
        return localStorage.getItem(ACTIVE_GROUP_STORAGE_KEY);
      } catch {
        return null;
      }
    })();

    const selected =
      (targetGroupId && memberships.find((m) => m.group.id === targetGroupId)) ||
      (storedId && memberships.find((m) => m.group.id === storedId)) ||
      memberships[0];

    setCurrentGroup(selected.group);
    setMembership(selected.membership);
    try {
      localStorage.setItem(ACTIVE_GROUP_STORAGE_KEY, selected.group.id);
    } catch {
      // Ignorer
    }
  }, []);

  const selectGroup = (groupId: string) => {
    applyActiveGroup(groups, groupId);
  };

  const refreshSession = useCallback(async (preferredGroupId?: string) => {
    if (!isSupabaseConfigured()) {
      setIsLoading(false);
      return;
    }

    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        setUser(session.user);
        let [userProfile, userMemberships] = await Promise.all([
          getUserProfile(session.user.id),
          getUserMemberships(session.user.id)
        ]);

        // Si le profil n'existe pas encore (ex: inscription avec confirmation e-mail ou Magic Link), on le crée maintenant que l'utilisateur est authentifié
        if (!userProfile) {
          const metaName =
            typeof session.user.user_metadata?.display_name === 'string'
              ? session.user.user_metadata.display_name
              : '';
          const fallbackName = metaName.trim() || session.user.email?.split('@')[0] || 'Joueur';
          const created = await upsertProfile(session.user.id, fallbackName);
          if (created) {
            userProfile = await getUserProfile(session.user.id);
          }
        }

        setProfile(userProfile);
        setGroups(userMemberships);
        applyActiveGroup(userMemberships, preferredGroupId);
      } else {
        setUser(null);
        setProfile(null);
        setGroups([]);
        setCurrentGroup(null);
        setMembership(null);
      }
    } catch {
      // Ignorer les erreurs réseau temporaires
    } finally {
      setIsLoading(false);
    }
  }, [applyActiveGroup]);

  useEffect(() => {
    refreshSession();

    if (isSupabaseConfigured()) {
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        if (session?.user) {
          setUser(session.user);
          refreshSession();
        } else {
          setUser(null);
          setProfile(null);
          setGroups([]);
          setCurrentGroup(null);
          setMembership(null);
          setIsLoading(false);
        }
      });

      return () => {
        subscription.unsubscribe();
      };
    } else {
      setIsLoading(false);
    }
  }, [refreshSession]);

  const handleSignOut = async () => {
    await authSignOut();
    setUser(null);
    setProfile(null);
    setGroups([]);
    setCurrentGroup(null);
    setMembership(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        groups,
        currentGroup,
        membership,
        isLoading,
        isConfigured,
        refreshSession,
        selectGroup,
        signOut: handleSignOut,
        isDemoMode,
        setDemoMode: setIsDemoMode
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth doit être utilisé au sein d’un AuthProvider');
  }
  return context;
}
