import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { Trash2, UserPlus, Shield, Users, Mail, Loader2, Send, Check, X } from "lucide-react";
import { format } from "date-fns";
import { useBusinessSettings } from "@/hooks/use-settings";
import { useAuth } from "@/hooks/use-auth";
import { useTenant } from "@/contexts/TenantContext";
import { usePermissions } from "@/hooks/use-permissions";

type AppRole = "admin" | "staff";
type AuthMethod = "google" | "email";

interface AuthorizedEmail {
  id: string;
  email: string;
  role: AppRole;
  created_at: string;
  invited_by: string | null;
}

interface TeamMember {
  id: string;
  user_id: string;
  role_id: string;
  role_name: string;
  is_active: boolean;
  joined_at: string | null;
  invited_at: string | null;
  email: string;
  first_name: string | null;
  last_name: string | null;
}

interface TenantRole {
  id: string;
  name: string;
  display_name: string;
}

export function AdminManagementTab() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { user, profile } = useAuth();
  const { tenantId } = useTenant();
  const { hasPermission } = usePermissions();
  const { data: settings = [] } = useBusinessSettings();

  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState<AppRole>("admin");
  const [authMethod, setAuthMethod] = useState<AuthMethod>("google");
  const [isSendingInvite, setIsSendingInvite] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("staff");
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null);

  const businessName = settings.find(s => s.key === "business_name")?.value || "";
  const inviterName = profile ? `${profile.first_name || ""} ${profile.last_name || ""}`.trim() : "";
  const canManageTeam = hasPermission("team.edit_roles");

  // Fetch tenant roles
  const { data: roles = [] } = useQuery({
    queryKey: ["tenant-roles", tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("roles")
        .select("id, name, display_name")
        .eq("tenant_id", tenantId!);
      if (error) throw error;
      return data as TenantRole[];
    },
    enabled: !!tenantId,
  });

  // Fetch team members from tenant_users
  const { data: members = [], isLoading: loadingMembers } = useQuery({
    queryKey: ["team-members", tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenant_users" as any)
        .select("id, user_id, role_id, is_active, joined_at, invited_at, roles:roles(name, display_name)")
        .eq("tenant_id", tenantId!);
      if (error) throw error;

      const userIds = (data || []).map((m: any) => m.user_id);
      const { data: profiles } = await supabase
        .from("profiles")
        .select("user_id, first_name, last_name, email")
        .in("user_id", userIds);

      const profileMap = new Map((profiles || []).map(p => [p.user_id, p]));

      return (data || []).map((m: any) => {
        const prof = profileMap.get(m.user_id);
        return {
          id: m.id,
          user_id: m.user_id,
          role_id: m.role_id,
          role_name: m.roles?.name || "unknown",
          is_active: m.is_active,
          joined_at: m.joined_at,
          invited_at: m.invited_at,
          email: prof?.email || "",
          first_name: prof?.first_name || null,
          last_name: prof?.last_name || null,
        } as TeamMember;
      });
    },
    enabled: !!tenantId,
  });

  // Fetch authorized emails (pending invites)
  const { data: authorizedEmails, isLoading: loadingEmails } = useQuery({
    queryKey: ["authorized-emails", tenantId],
    queryFn: async () => {
      if (!tenantId) return [];
      const { data, error } = await supabase
        .from("authorized_admin_emails")
        .select("*")
        .eq("tenant_id", tenantId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as AuthorizedEmail[];
    },
    enabled: !!tenantId,
  });

  const adminCount = members.filter(m => m.role_name === "admin" && m.is_active).length;

  // Change role mutation
  const changeRoleMutation = useMutation({
    mutationFn: async ({ memberId, newRoleId }: { memberId: string; newRoleId: string }) => {
      const { error } = await supabase
        .from("tenant_users" as any)
        .update({ role_id: newRoleId })
        .eq("id", memberId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Role updated");
      queryClient.invalidateQueries({ queryKey: ["team-members", tenantId] });
    },
    onError: () => toast.error("Failed to update role"),
  });

  // Toggle active mutation
  const toggleActiveMutation = useMutation({
    mutationFn: async ({ memberId, active }: { memberId: string; active: boolean }) => {
      const { error } = await supabase
        .from("tenant_users" as any)
        .update({ is_active: active })
        .eq("id", memberId);
      if (error) throw error;
    },
    onSuccess: (_, { active }) => {
      toast.success(active ? "User reactivated" : "User deactivated");
      queryClient.invalidateQueries({ queryKey: ["team-members", tenantId] });
    },
    onError: () => toast.error("Failed to update user status"),
  });

  // Remove member mutation
  const removeMutation = useMutation({
    mutationFn: async (memberId: string) => {
      const { error } = await supabase
        .from("tenant_users" as any)
        .delete()
        .eq("id", memberId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("User removed");
      setRemoveTarget(null);
      queryClient.invalidateQueries({ queryKey: ["team-members", tenantId] });
    },
    onError: () => toast.error("Failed to remove user"),
  });

  // Add authorized email (Google auth)
  const addEmailMutation = useMutation({
    mutationFn: async ({ email, role }: { email: string; role: AppRole }) => {
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("authorized_admin_emails")
        .insert({
          email: email.toLowerCase().trim(),
          role,
          invited_by: currentUser?.id,
          tenant_id: tenantId,
        });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t("settings.userAuthorized"));
      setNewEmail("");
      queryClient.invalidateQueries({ queryKey: ["authorized-emails"] });
    },
    onError: (error: any) => {
      if (error.message?.includes("duplicate")) {
        toast.error(t("settings.emailAlreadyAuthorized"));
      } else {
        toast.error(t("settings.authorizeFailed"));
      }
    },
  });

  // Send invite email mutation
  const sendInviteMutation = useMutation({
    mutationFn: async ({ email, role }: { email: string; role: AppRole }) => {
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      const { error: authError } = await supabase
        .from("authorized_admin_emails")
        .insert({
          email: email.toLowerCase().trim(),
          role,
          invited_by: currentUser?.id,
          tenant_id: tenantId,
        });
      if (authError && !authError.message?.includes("duplicate")) throw authError;

      const { error } = await supabase.functions.invoke("send-admin-invite", {
        body: {
          email: email.toLowerCase().trim(),
          role,
          businessName,
          inviterName,
        },
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t("settings.inviteSent"));
      setNewEmail("");
      queryClient.invalidateQueries({ queryKey: ["authorized-emails"] });
    },
    onError: (error: any) => {
      if (error.message?.includes("duplicate") || error.message?.includes("already been registered")) {
        toast.error(t("settings.emailAlreadyRegistered"));
      } else {
        toast.error(t("settings.inviteFailed") + ": " + (error.message || "Unknown error"));
      }
    },
  });

  // Remove authorized email
  const removeEmailMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("authorized_admin_emails")
        .delete()
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t("settings.authorizationRemoved"));
      queryClient.invalidateQueries({ queryKey: ["authorized-emails"] });
    },
    onError: () => toast.error(t("settings.removeAuthorizationFailed")),
  });

  // Invite via team dialog
  const inviteMutation = useMutation({
    mutationFn: async ({ email, roleId }: { email: string; roleId: string }) => {
      const existing = members.find(m => m.email?.toLowerCase() === email.toLowerCase());
      if (existing) throw new Error("This person is already on your team.");

      const { data: { user: currentUser } } = await supabase.auth.getUser();
      const roleName = roles.find(r => r.id === roleId)?.name || "staff";

      await supabase
        .from("authorized_admin_emails")
        .upsert({
          email: email.toLowerCase().trim(),
          role: roleName as any,
          invited_by: currentUser?.id,
          tenant_id: tenantId,
        }, { onConflict: "email" });

      const { error } = await supabase.functions.invoke("send-admin-invite", {
        body: {
          email: email.toLowerCase().trim(),
          role: roleName,
          businessName,
          inviterName,
        },
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(`Invitation sent to ${inviteEmail}`);
      setInviteOpen(false);
      setInviteEmail("");
      setInviteRole("staff");
      queryClient.invalidateQueries({ queryKey: ["team-members", tenantId] });
      queryClient.invalidateQueries({ queryKey: ["authorized-emails", tenantId] });
    },
    onError: (err: any) => toast.error(err.message || "Failed to send invite"),
  });

  const handleAddEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim()) return;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(newEmail)) {
      toast.error(t("validation.invalidEmail", "Please enter a valid email address"));
      return;
    }
    if (authMethod === "google") {
      addEmailMutation.mutate({ email: newEmail, role: newRole });
    } else {
      setIsSendingInvite(true);
      try {
        await sendInviteMutation.mutateAsync({ email: newEmail, role: newRole });
      } finally {
        setIsSendingInvite(false);
      }
    }
  };

  const handleChangeRole = (member: TeamMember, newRoleName: string) => {
    if (member.user_id === user?.id) {
      toast.error("You cannot change your own role.");
      return;
    }
    if (member.role_name === "admin" && newRoleName === "staff" && adminCount <= 1) {
      toast.error("There must always be at least one Admin on the account.");
      return;
    }
    const newRole = roles.find(r => r.name === newRoleName);
    if (newRole) {
      changeRoleMutation.mutate({ memberId: member.id, newRoleId: newRole.id });
    }
  };

  const handleToggleActive = (member: TeamMember) => {
    if (member.user_id === user?.id) {
      toast.error("You cannot deactivate yourself.");
      return;
    }
    if (member.role_name === "admin" && member.is_active && adminCount <= 1) {
      toast.error("There must always be at least one Admin on the account.");
      return;
    }
    toggleActiveMutation.mutate({ memberId: member.id, active: !member.is_active });
  };

  const handleRemove = (member: TeamMember) => {
    if (member.user_id === user?.id) {
      toast.error("You cannot remove yourself.");
      return;
    }
    if (member.role_name === "admin" && adminCount <= 1) {
      toast.error("There must always be at least one Admin on the account.");
      return;
    }
    setRemoveTarget(member);
  };

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(inviteEmail)) {
      toast.error("Please enter a valid email address");
      return;
    }
    const roleId = roles.find(r => r.name === inviteRole)?.id;
    if (roleId) {
      inviteMutation.mutate({ email: inviteEmail, roleId });
    }
  };

  const getMemberDisplayName = (m: TeamMember) => {
    const name = [m.first_name, m.last_name].filter(Boolean).join(" ");
    return name || m.email || "Unknown User";
  };

  const getInitials = (m: TeamMember) => {
    if (m.first_name && m.last_name) return `${m.first_name[0]}${m.last_name[0]}`.toUpperCase();
    if (m.first_name) return m.first_name.substring(0, 2).toUpperCase();
    if (m.email) return m.email.substring(0, 2).toUpperCase();
    return "??";
  };

  const isPending = addEmailMutation.isPending || sendInviteMutation.isPending || isSendingInvite;

  return (
    <div className="space-y-6">
      {/* Active Team Members */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                {t("settings.activeUsers")}
              </CardTitle>
              <CardDescription>
                Manage who has access to your account and their roles.
              </CardDescription>
            </div>
            {canManageTeam && (
              <Button onClick={() => setInviteOpen(true)}>
                <UserPlus className="h-4 w-4 mr-2" />
                Invite User
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {loadingMembers ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : members.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No users yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Joined</TableHead>
                  {canManageTeam && <TableHead className="text-right">{t("common.actions")}</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((member) => {
                  const isMe = member.user_id === user?.id;
                  const displayName = getMemberDisplayName(member);

                  return (
                    <TableRow key={member.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            <AvatarFallback className="text-xs">{getInitials(member)}</AvatarFallback>
                          </Avatar>
                          <span className="font-medium">
                            {displayName}
                            {isMe && (
                              <span className="text-muted-foreground ml-1">(You)</span>
                            )}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{member.email}</TableCell>
                      <TableCell>
                        {canManageTeam && !isMe ? (
                          <Select
                            value={member.role_name}
                            onValueChange={(val) => handleChangeRole(member, val)}
                            disabled={changeRoleMutation.isPending}
                          >
                            <SelectTrigger className="w-28 h-8">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="admin">Admin</SelectItem>
                              <SelectItem value="staff">Staff</SelectItem>
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge variant={member.role_name === "admin" ? "default" : "secondary"}>
                            {member.role_name === "admin" && <Shield className="h-3 w-3 mr-1" />}
                            {member.role_name === "admin" ? "Admin" : "Staff"}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {member.is_active ? (
                          <div className="flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full bg-green-500" />
                            <span className="text-sm">Active</span>
                          </div>
                        ) : member.joined_at ? (
                          <Badge variant="outline" className="text-muted-foreground">Inactive</Badge>
                        ) : (
                          <Badge variant="outline" className="border-amber-500 text-amber-600">Pending</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {member.joined_at
                          ? format(new Date(member.joined_at), "MMM d, yyyy")
                          : member.invited_at
                          ? `Invited ${format(new Date(member.invited_at), "MMM d, yyyy")}`
                          : "—"}
                      </TableCell>
                      {canManageTeam && (
                        <TableCell className="text-right">
                          {!isMe && (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleToggleActive(member)}
                                disabled={toggleActiveMutation.isPending}
                              >
                                {member.is_active ? "Deactivate" : "Reactivate"}
                              </Button>
                              {hasPermission("team.remove") && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-destructive hover:text-destructive"
                                  onClick={() => handleRemove(member)}
                                >
                                  Remove
                                </Button>
                              )}
                            </div>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Authorize New User (Google / Email) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5" />
            {t("settings.authorizeNewUser")}
          </CardTitle>
          <CardDescription>
            {t("settings.authorizeNewUserDesc")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-3">
            <Label>{t("settings.signInMethod")}</Label>
            <RadioGroup
              value={authMethod}
              onValueChange={(v) => setAuthMethod(v as AuthMethod)}
              className="grid grid-cols-2 gap-4"
            >
              <div className={`relative flex items-start space-x-3 rounded-lg border p-4 cursor-pointer transition-colors ${authMethod === "google" ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"}`}>
                <RadioGroupItem value="google" id="google" className="mt-1" />
                <div className="flex-1">
                  <Label htmlFor="google" className="font-medium cursor-pointer">
                    {t("settings.googleSignIn")}
                  </Label>
                  <p className="text-sm text-muted-foreground mt-1">
                    {t("settings.googleSignInDesc")}
                  </p>
                </div>
              </div>
              <div className={`relative flex items-start space-x-3 rounded-lg border p-4 cursor-pointer transition-colors ${authMethod === "email" ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"}`}>
                <RadioGroupItem value="email" id="email" className="mt-1" />
                <div className="flex-1">
                  <Label htmlFor="email" className="font-medium cursor-pointer">
                    {t("settings.emailPassword")}
                  </Label>
                  <p className="text-sm text-muted-foreground mt-1">
                    {t("settings.emailPasswordDesc")}
                  </p>
                </div>
              </div>
            </RadioGroup>
          </div>

          <form onSubmit={handleAddEmail} className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1">
              <Label htmlFor="email" className="sr-only">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="user@example.com"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                disabled={isPending}
              />
            </div>
            <div className="w-full sm:w-40">
              <Label htmlFor="role" className="sr-only">Role</Label>
              <Select value={newRole} onValueChange={(v) => setNewRole(v as AppRole)} disabled={isPending}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="staff">Staff</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button type="submit" disabled={isPending}>
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {authMethod === "email" ? t("settings.sending") : t("settings.adding")}
                </>
              ) : authMethod === "email" ? (
                <>
                  <Send className="h-4 w-4 mr-2" />
                  {t("settings.sendInvite")}
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4 mr-2" />
                  {t("settings.authorize")}
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Authorized Emails (Pending) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            {t("settings.authorizedEmails")}
          </CardTitle>
          <CardDescription>
            {t("settings.authorizedEmailsDesc")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loadingEmails ? (
            <p className="text-muted-foreground">{t("common.loading")}</p>
          ) : authorizedEmails && authorizedEmails.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("common.email", "Email")}</TableHead>
                  <TableHead>{t("settings.role", "Role")}</TableHead>
                  <TableHead>{t("settings.added", "Added")}</TableHead>
                  <TableHead className="w-20">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {authorizedEmails.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="font-medium">{item.email}</TableCell>
                    <TableCell>
                      <Badge variant={item.role === "admin" ? "default" : "secondary"}>
                        {item.role === "admin" ? (
                          <><Shield className="h-3 w-3 mr-1" /> Admin</>
                        ) : (
                          "Staff"
                        )}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {format(new Date(item.created_at), "MMM d, yyyy")}
                    </TableCell>
                    <TableCell>
                      <AlertDialog>
                        <AlertDialogAction asChild>
                          <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogAction>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>{t("settings.removeAuthorization")}</AlertDialogTitle>
                            <AlertDialogDescription>
                              {t("settings.removeAuthorizationDesc", { email: item.email })}
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => removeEmailMutation.mutate(item.id)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              {t("common.remove")}
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-muted-foreground text-center py-8">
              {t("settings.noAuthorizedEmails")}
            </p>
          )}
        </CardContent>
      </Card>

      {/* Roles Overview */}
      <div>
        <h3 className="text-lg font-semibold mb-3">Roles & Permissions</h3>
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Shield className="h-4 w-4 text-primary" />
                Admin
              </CardTitle>
              <CardDescription>Full access to everything including completed invoices</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-center gap-2 text-green-600"><Check className="h-3.5 w-3.5" /> Edit completed invoices</div>
              <div className="flex items-center gap-2 text-green-600"><Check className="h-3.5 w-3.5" /> Void invoices</div>
              <div className="flex items-center gap-2 text-green-600"><Check className="h-3.5 w-3.5" /> Manage user roles</div>
              <div className="flex items-center gap-2 text-green-600"><Check className="h-3.5 w-3.5" /> All other features</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4 text-muted-foreground" />
                Staff
              </CardTitle>
              <CardDescription>Full access except completed invoice editing</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-center gap-2 text-destructive"><X className="h-3.5 w-3.5" /> Edit completed invoices</div>
              <div className="flex items-center gap-2 text-destructive"><X className="h-3.5 w-3.5" /> Void invoices</div>
              <div className="flex items-center gap-2 text-destructive"><X className="h-3.5 w-3.5" /> Manage user roles</div>
              <div className="flex items-center gap-2 text-green-600"><Check className="h-3.5 w-3.5" /> All other features</div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Invite Dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite User</DialogTitle>
            <DialogDescription>
              Send an invitation to join your account. They'll receive an email with instructions.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleInvite} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="invite-email">Email address</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="colleague@example.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Role</Label>
              <Select value={inviteRole} onValueChange={setInviteRole}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">
                    <div className="flex flex-col">
                      <span className="font-medium">Admin</span>
                      <span className="text-xs text-muted-foreground">Full access to everything</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="staff">
                    <div className="flex flex-col">
                      <span className="font-medium">Staff</span>
                      <span className="text-xs text-muted-foreground">Cannot edit completed invoices</span>
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={inviteMutation.isPending}>
                {inviteMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Send Invite
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Remove Confirmation */}
      <AlertDialog open={!!removeTarget} onOpenChange={(open) => !open && setRemoveTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove user</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove {removeTarget ? getMemberDisplayName(removeTarget) : ""} from the account?
              They will lose all access.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => removeTarget && removeMutation.mutate(removeTarget.id)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {removeMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
