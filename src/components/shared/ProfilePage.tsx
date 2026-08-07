import { User, Shield, Mail, Hash } from "lucide-react";
import type { Profile } from "../../lib/types";
import ClearanceBadge from "./ClearanceBadge";

interface ProfilePageProps {
  profile: Profile;
  onClose: () => void;
}

export default function ProfilePage({ profile, onClose }: ProfilePageProps) {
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

      <button
        onClick={onClose}
        className="w-full px-4 py-2 bg-accent text-background font-semibold rounded-lg text-sm hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer"
      >
        Close
      </button>
    </div>
  );
}