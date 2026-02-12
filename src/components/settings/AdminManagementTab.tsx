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
import { toast } from "sonner";
import { Trash2, UserPlus, Shield, Users, Mail, Loader2, Send } from "lucide-react";
import { format } from "date-fns";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useBusinessSettings } from "@/hooks/use-settings";
import { useAuth } from "@/hooks/use-auth";

type AppRole = "admin" | "staff";
type AuthMethod = "google" | "email";

interface AuthorizedEmail {
  id: string;
  email: string;
  role: AppRole;
  created_at: string;
  invited_by: string | null;
}

interface UserWithRole {
  user_id: string;
  email: string;
  role: AppRole;
  first_name: string | null;
  last_name: string | null;
  created_at: string;
}

export function AdminManagementTab() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const { data: settings = [] } = useBusinessSettings();
  
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState<AppRole>("admin");
  const [authMethod, setAuthMethod] = useState<AuthMethod>("google");
  const [isSendingInvite, setIsSendingInvite] = useState(false);

  const businessName = settings.find(s => s.key === "business_name")?.value || "";
  const inviterName = profile ? `${profile.first_name || ""} ${profile.last_name || ""}`.trim() : "";

  // Fetch authorized emails (pre-approved users who can sign in)
  const { data: authorizedEmails, isLoading: loadingEmails } = useQuery({
    queryKey: ["authorized-emails"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("authorized_admin_emails")
        .select("*")
        .order("created_at", { ascending: false });
      
      if (error) throw error;
      return data as AuthorizedEmail[];
    },
  });

  // Fetch current users with roles
  const { data: usersWithRoles, isLoading: loadingUsers } = useQuery({
    queryKey: ["users-with-roles"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_roles")
        .select(`
          user_id,
          role,
          created_at,
          profiles!inner(first_name, last_name, user_id)
        `)
        .order("created_at", { ascending: false });
      
      if (error) throw error;
      
      return data.map((item: any) => ({
        user_id: item.user_id,
        role: item.role as AppRole,
        first_name: item.profiles?.first_name,
        last_name: item.profiles?.last_name,
        created_at: item.created_at,
        email: "",
      })) as UserWithRole[];
    },
  });

  // Add authorized email mutation (for Google auth)
  const addEmailMutation = useMutation({
    mutationFn: async ({ email, role }: { email: string; role: AppRole }) => {
      const { data: { user } } = await supabase.auth.getUser();
      
      const { error } = await supabase
        .from("authorized_admin_emails")
        .insert({
          email: email.toLowerCase().trim(),
          role,
          invited_by: user?.id,
        });
      
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("User authorized successfully. They can now sign in with Google.");
      setNewEmail("");
      queryClient.invalidateQueries({ queryKey: ["authorized-emails"] });
    },
    onError: (error: any) => {
      if (error.message?.includes("duplicate")) {
        toast.error("This email is already authorized");
      } else {
        toast.error("Failed to authorize user");
      }
    },
  });

  // Send invitation email mutation (for Email/Password auth)
  const sendInviteMutation = useMutation({
    mutationFn: async ({ email, role }: { email: string; role: AppRole }) => {
      // First, add to authorized emails
      const { data: { user } } = await supabase.auth.getUser();
      
      const { error: authError } = await supabase
        .from("authorized_admin_emails")
        .insert({
          email: email.toLowerCase().trim(),
          role,
          invited_by: user?.id,
        });
      
      if (authError && !authError.message?.includes("duplicate")) {
        throw authError;
      }

      // Then send the invitation email
      const { data, error } = await supabase.functions.invoke("send-admin-invite", {
        body: {
          email: email.toLowerCase().trim(),
          role,
          businessName,
          inviterName,
        },
      });

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success("Invitation email sent! The user will receive a link to set up their password.");
      setNewEmail("");
      queryClient.invalidateQueries({ queryKey: ["authorized-emails"] });
    },
    onError: (error: any) => {
      if (error.message?.includes("duplicate") || error.message?.includes("already been registered")) {
        toast.error("This email is already registered or authorized");
      } else {
        console.error("Invite error:", error);
        toast.error("Failed to send invitation: " + (error.message || "Unknown error"));
      }
    },
  });

  // Remove authorized email mutation
  const removeEmailMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("authorized_admin_emails")
        .delete()
        .eq("id", id);
      
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Authorization removed");
      queryClient.invalidateQueries({ queryKey: ["authorized-emails"] });
    },
    onError: () => {
      toast.error("Failed to remove authorization");
    },
  });

  // Remove user role mutation
  const removeRoleMutation = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", userId);
      
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("User access revoked");
      queryClient.invalidateQueries({ queryKey: ["users-with-roles"] });
    },
    onError: () => {
      toast.error("Failed to revoke access");
    },
  });

  const handleAddEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim()) return;
    
    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(newEmail)) {
      toast.error("Please enter a valid email address");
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

  const isPending = addEmailMutation.isPending || sendInviteMutation.isPending || isSendingInvite;

  return (
    <div className="space-y-6">
      {/* Add New Admin */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5" />
            Authorize New User
          </CardTitle>
          <CardDescription>
            Add a new user to the admin panel. Choose how they will sign in.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Auth Method Selection */}
          <div className="space-y-3">
            <Label>Sign-in Method</Label>
            <RadioGroup
              value={authMethod}
              onValueChange={(v) => setAuthMethod(v as AuthMethod)}
              className="grid grid-cols-2 gap-4"
            >
              <div className={`relative flex items-start space-x-3 rounded-lg border p-4 cursor-pointer transition-colors ${authMethod === "google" ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"}`}>
                <RadioGroupItem value="google" id="google" className="mt-1" />
                <div className="flex-1">
                  <Label htmlFor="google" className="font-medium cursor-pointer">
                    Google Sign-In
                  </Label>
                  <p className="text-sm text-muted-foreground mt-1">
                    User will sign in with their Google account. No password needed.
                  </p>
                </div>
              </div>
              <div className={`relative flex items-start space-x-3 rounded-lg border p-4 cursor-pointer transition-colors ${authMethod === "email" ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"}`}>
                <RadioGroupItem value="email" id="email" className="mt-1" />
                <div className="flex-1">
                  <Label htmlFor="email" className="font-medium cursor-pointer">
                    Email & Password
                  </Label>
                  <p className="text-sm text-muted-foreground mt-1">
                    User receives an email to set up their password.
                  </p>
                </div>
              </div>
            </RadioGroup>
          </div>

          {/* Email and Role Form */}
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
                  {authMethod === "email" ? "Sending..." : "Adding..."}
                </>
              ) : authMethod === "email" ? (
                <>
                  <Send className="h-4 w-4 mr-2" />
                  Send Invite
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4 mr-2" />
                  Authorize
                </>
              )}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Authorized Emails (Pending Users) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            Authorized Emails
          </CardTitle>
          <CardDescription>
            These emails are pre-authorized to sign in. Once they complete sign-in, 
            they'll automatically receive access.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loadingEmails ? (
            <p className="text-muted-foreground">Loading...</p>
          ) : authorizedEmails && authorizedEmails.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Added</TableHead>
                  <TableHead className="w-20">Actions</TableHead>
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
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Remove Authorization?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This will remove {item.email} from the authorized list. 
                              If they haven't signed in yet, they won't be able to access the admin panel.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => removeEmailMutation.mutate(item.id)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              Remove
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
              No authorized emails yet. Add an email above to allow someone to access the admin panel.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Active Users */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            Active Users
          </CardTitle>
          <CardDescription>
            Users who have signed in and currently have access to the admin panel.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loadingUsers ? (
            <p className="text-muted-foreground">Loading...</p>
          ) : usersWithRoles && usersWithRoles.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Since</TableHead>
                  <TableHead className="w-20">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {usersWithRoles.map((user) => (
                  <TableRow key={user.user_id}>
                    <TableCell className="font-medium">
                      {user.first_name && user.last_name 
                        ? `${user.first_name} ${user.last_name}`
                        : user.first_name || "User"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={user.role === "admin" ? "default" : "secondary"}>
                        {user.role === "admin" ? (
                          <><Shield className="h-3 w-3 mr-1" /> Admin</>
                        ) : (
                          "Staff"
                        )}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {format(new Date(user.created_at), "MMM d, yyyy")}
                    </TableCell>
                    <TableCell>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Revoke Access?</AlertDialogTitle>
                            <AlertDialogDescription>
                              This will remove admin access for this user. They will no longer 
                              be able to access the admin panel.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => removeRoleMutation.mutate(user.user_id)}
                              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                            >
                              Revoke Access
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
              No active users yet.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
