import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useTenant } from "@/contexts/TenantContext";
import { usePermissions } from "@/hooks/use-permissions";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import {
  UserPlus, Shield, Users, Loader2, Check, X, Info,
} from "lucide-react";
import { format } from "date-fns";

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

export function TeamManagementTab() {
  const { user } = useAuth();
  const { tenantId } = useTenant();
  const { hasPermission, isAdmin } = usePermissions();
  const queryClient = useQueryClient();

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("staff");
  const [removeTarget, setRemoveTarget] = useState<TeamMember | null>(null);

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

  // Fetch team members
  const { data: members = [], isLoading } = useQuery({
    queryKey: ["team-members", tenantId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tenant_users" as any)
        .select("id, user_id, role_id, is_active, joined_at, invited_at, roles:roles(name, display_name)")
        .eq("tenant_id", tenantId!);
      if (error) throw error;

      // Fetch profiles for all user_ids
      const userIds = (data || []).map((m: any) => m.user_id);
      const { data: profiles } = await supabase
        .from("profiles")
        .select("user_id, first_name, last_name, email")
        .in("user_id", userIds);

      const profileMap = new Map((profiles || []).map(p => [p.user_id, p]));

      return (data || []).map((m: any) => {
        const profile = profileMap.get(m.user_id);
        return {
          id: m.id,
          user_id: m.user_id,
          role_id: m.role_id,
          role_name: m.roles?.name || "unknown",
          is_active: m.is_active,
          joined_at: m.joined_at,
          invited_at: m.invited_at,
          email: profile?.email || "",
          first_name: profile?.first_name || null,
          last_name: profile?.last_name || null,
        } as TeamMember;
      });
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
      toast.success("Team member removed");
      setRemoveTarget(null);
      queryClient.invalidateQueries({ queryKey: ["team-members", tenantId] });
    },
    onError: () => toast.error("Failed to remove team member"),
  });

  // Invite mutation
  const inviteMutation = useMutation({
    mutationFn: async ({ email, roleId }: { email: string; roleId: string }) => {
      // Check if already a member
      const existing = members.find(m => m.email?.toLowerCase() === email.toLowerCase());
      if (existing) throw new Error("This person is already on your team.");

      // First add to authorized_admin_emails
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

      // Send invite via existing edge function
      const { error } = await supabase.functions.invoke("send-admin-invite", {
        body: {
          email: email.toLowerCase().trim(),
          role: roleName,
          businessName: "",
          inviterName: "",
        },
      });
      if (error) throw error;

      // Create pending tenant_users record
      // We need to find or create the user first - the invite email handles user creation
      // For now, we track via authorized_admin_emails; the tenant_users record
      // gets created when the user actually signs up and the trigger fires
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
      toast.error("You cannot remove yourself from the team.");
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

  const canManageTeam = hasPermission("team.edit_roles");

  return (
    <div className="space-y-6">
      {/* Team Members */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Team Members
              </CardTitle>
              <CardDescription>
                Manage who has access to your account and their roles.
              </CardDescription>
            </div>
            {canManageTeam && (
              <Button onClick={() => setInviteOpen(true)}>
                <UserPlus className="h-4 w-4 mr-2" />
                Invite Team Member
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : members.length === 0 ? (
            <p className="text-center text-muted-foreground py-8">No team members yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Joined</TableHead>
                  {canManageTeam && <TableHead className="text-right">Actions</TableHead>}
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
                          <Badge
                            variant={member.role_name === "admin" ? "default" : "secondary"}
                          >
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
                          <Badge variant="outline" className="text-muted-foreground">
                            Inactive
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="border-amber-500 text-amber-600">
                            Pending
                          </Badge>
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
              <CardDescription>
                Full access to everything including completed invoices
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-center gap-2 text-green-600">
                <Check className="h-3.5 w-3.5" /> Edit completed invoices
              </div>
              <div className="flex items-center gap-2 text-green-600">
                <Check className="h-3.5 w-3.5" /> Void invoices
              </div>
              <div className="flex items-center gap-2 text-green-600">
                <Check className="h-3.5 w-3.5" /> Manage team roles
              </div>
              <div className="flex items-center gap-2 text-green-600">
                <Check className="h-3.5 w-3.5" /> All other features
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Users className="h-4 w-4 text-muted-foreground" />
                Staff
              </CardTitle>
              <CardDescription>
                Full access except completed invoice editing
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-center gap-2 text-destructive">
                <X className="h-3.5 w-3.5" /> Edit completed invoices
              </div>
              <div className="flex items-center gap-2 text-destructive">
                <X className="h-3.5 w-3.5" /> Void invoices
              </div>
              <div className="flex items-center gap-2 text-destructive">
                <X className="h-3.5 w-3.5" /> Manage team roles
              </div>
              <div className="flex items-center gap-2 text-green-600">
                <Check className="h-3.5 w-3.5" /> All other features
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Invite Dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Invite Team Member</DialogTitle>
            <DialogDescription>
              Send an invitation to join your team. They'll receive an email with instructions.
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
            <AlertDialogTitle>Remove team member</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove {removeTarget ? getMemberDisplayName(removeTarget) : ""} from the team?
              They will lose all access to this account.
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
