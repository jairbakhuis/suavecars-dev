import { useState, useEffect } from "react";
import { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

interface Profile {
  id: string;
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  email: string | null;
}

interface AuthState {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  tenantMemberships: Array<{ tenant_id: string; role: string }>;
  isLoading: boolean;
}

export function useAuth() {
  const [authState, setAuthState] = useState<AuthState>({
    user: null,
    session: null,
    profile: null,
    isAdmin: false,
    isSuperAdmin: false,
    tenantMemberships: [],
    isLoading: true,
  });

  useEffect(() => {
    // Set up auth state listener FIRST
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setAuthState(prev => ({
          ...prev,
          session,
          user: session?.user ?? null,
        }));

        // Defer profile/role fetch with setTimeout to avoid deadlock
        if (session?.user) {
          setTimeout(() => {
            fetchUserData(session.user.id);
          }, 0);
        } else {
          setAuthState(prev => ({
            ...prev,
            profile: null,
            isAdmin: false,
            isLoading: false,
          }));
        }
      }
    );

    // THEN check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setAuthState(prev => ({
        ...prev,
        session,
        user: session?.user ?? null,
      }));

      if (session?.user) {
        fetchUserData(session.user.id);
      } else {
        setAuthState(prev => ({ ...prev, isLoading: false }));
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchUserData = async (userId: string) => {
    try {
      // Fetch profile
      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
        .eq("user_id", userId)
        .single();

      // Fetch roles - check if user has admin role
      let { data: roles } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId);

      // If no roles found, check if user is in authorized_admin_emails and auto-assign
      if (!roles || roles.length === 0) {
        const userEmail = profile?.email || (await supabase.auth.getUser()).data.user?.email;
        if (userEmail) {
          const { data: authorized } = await supabase
            .from("authorized_admin_emails")
            .select("role")
            .eq("email", userEmail.toLowerCase())
            .single();

          if (authorized) {
            // Insert the role for this user
            await supabase
              .from("user_roles")
              .insert({ user_id: userId, role: authorized.role })
              .select();

            // Re-fetch roles
            const { data: updatedRoles } = await supabase
              .from("user_roles")
              .select("role")
              .eq("user_id", userId);
            roles = updatedRoles;
          }
        }
      }

      const isAdmin = roles?.some(r => r.role === "admin" || r.role === "super_admin") ?? false;
      const isSuperAdmin = roles?.some(r => r.role === "super_admin") ?? false;

      // Fetch tenant memberships (legacy table)
      const { data: memberships } = await supabase
        .from("tenant_memberships")
        .select("tenant_id, role")
        .eq("user_id", userId);

      // Also fetch tenant_users (new RBAC system) and merge
      const { data: tenantUserRecords } = await supabase
        .from("tenant_users" as any)
        .select("tenant_id")
        .eq("user_id", userId)
        .eq("is_active", true);

      const membershipSet = new Set((memberships || []).map(m => m.tenant_id));
      const mergedMemberships = [...(memberships || [])];
      (tenantUserRecords || []).forEach((tu: any) => {
        if (!membershipSet.has(tu.tenant_id)) {
          mergedMemberships.push({ tenant_id: tu.tenant_id, role: "staff" });
        }
      });

      setAuthState(prev => ({
        ...prev,
        profile: profile as Profile | null,
        isAdmin: isAdmin || mergedMemberships.length > 0,
        isSuperAdmin,
        tenantMemberships: mergedMemberships,
        isLoading: false,
      }));
    } catch (error) {
      console.error("Error fetching user data:", error);
      setAuthState(prev => ({ ...prev, isLoading: false }));
    }
  };

  const signIn = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { data, error };
  };

  const signUp = async (email: string, password: string) => {
    const redirectUrl = `${window.location.origin}`;
    
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectUrl,
      },
    });
    
    return { data, error };
  };

  const resetPassword = async (email: string) => {
    const redirectUrl = `${window.location.origin}/admin/reset-password`;
    
    const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: redirectUrl,
    });
    
    return { data, error };
  };

  const updatePassword = async (newPassword: string) => {
    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    });
    
    return { data, error };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return {
    ...authState,
    signIn,
    signUp,
    resetPassword,
    updatePassword,
    signOut,
  };
}
