import { useState } from "react";
import { User, Shield, Mail, Hash, Key } from "lucide-react";
import type { Profile } from "../../lib/types";
import ClearanceBadge from "./ClearanceBadge";
import { supabase } from "../../lib/supabase";

interface ProfilePageProps {
  profile: Profile;
  onClose: () => void;
}

export default function ProfilePage({ profile, onClose }: ProfilePageProps) {
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwError, setPwError] = useState("");
  const [pwSuccess, setPwSuccess] = useState("");
  const [pwLoading, setPwLoading] = useState(false);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError("");
    setPwSuccess("");

    if (newPassword !== confirmPassword) {
      setPwError("Passwords do not match.");
      return;
    }
    if (newPassword.length < 6) {
      setPwError("New password must be at least 6 characters.");
      return;
    }

    setPwLoading(true);
    const { error } = await supabase.functions.invoke("update-password", {
      body: {
        current_password: currentPassword,
        new_password: newPassword,
      },
    });

    if (error) {
      setPwError(error.message || "Failed to update password.");
    } else {
      setPwSuccess("Password changed successfully.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => setShowPasswordForm(false), 1500);
    }
    setPwLoading(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <div className="w-14 h-14 rounded-full bg-secondary/10 border border-border flex items-center justify-center">
          <User className="w-6 h-6 text-secondary" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-foreground">{profile.name}</h3>
          <ClearanceBadge tier={profile.clearance_tier} size="md" />
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-3 text-sm">
          <Mail className="w-4 h-4 text-muted" />
          <span className="text-foreground">{profile.email || "—"}</span>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <Hash className="w-4 h-4 text-muted" />
          <span className="text-foreground">{profile.employee_id}</span>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <Shield className="w-4 h-4 text-muted" />
          <span className="text-foreground capitalize">{profile.role.replace("_", " ")}</span>
        </div>
      </div>

      {/* Password Change */}
      {!showPasswordForm ? (
        <button
          onClick={() => {
            setShowPasswordForm(true);
            setPwError("");
            setPwSuccess("");
          }}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-surface-low border border-border text-foreground rounded-lg text-sm hover:bg-surface-low/80 active:scale-[0.97] transition-all cursor-pointer"
        >
          <Key className="w-4 h-4" />
          Change Password
        </button>
      ) : (
        <form onSubmit={handlePasswordChange} className="space-y-3 border border-border rounded-lg p-4 bg-surface-low/50">
          <p className="text-xs font-medium text-muted uppercase tracking-wider">Change Password</p>
          <div>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              required
              autoComplete="current-password"
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-foreground placeholder:text-muted/50 focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-all"
            />
          </div>
          <div>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 6 chars)"
              required
              autoComplete="new-password"
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-foreground placeholder:text-muted/50 focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-all"
            />
          </div>
          <div>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              required
              autoComplete="new-password"
              className="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-foreground placeholder:text-muted/50 focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-all"
            />
          </div>
          {pwError && (
            <p className="text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-md">{pwError}</p>
          )}
          {pwSuccess && (
            <p className="text-xs text-success bg-success/10 px-3 py-2 rounded-md">{pwSuccess}</p>
          )}
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={pwLoading}
              className="flex-1 px-4 py-2 bg-accent text-background font-semibold rounded-lg text-sm hover:opacity-90 active:scale-[0.97] transition-all disabled:opacity-50 cursor-pointer"
            >
              {pwLoading ? "Saving…" : "Save Password"}
            </button>
            <button
              type="button"
              onClick={() => setShowPasswordForm(false)}
              className="px-4 py-2 bg-surface border border-border text-muted rounded-lg text-sm hover:text-foreground transition-all cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <button
        onClick={onClose}
        className="w-full px-4 py-2 bg-accent text-background font-semibold rounded-lg text-sm hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer"
      >
        Close
      </button>
    </div>
  );
}