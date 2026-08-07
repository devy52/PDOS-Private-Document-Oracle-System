import { useState } from "react";
import {
  Users,
  FileText,
  Inbox,
  ClipboardList,
  LogOut,
  Shield,
  User,
  Bell,
} from "lucide-react";
import type { Profile } from "../../lib/types";
import Modal from "../shared/Modal";
import ProfilePage from "../shared/ProfilePage";
import EmployeeManagement from "./EmployeeManagement";
import DocumentManagement from "./DocumentManagement";
import AccessRequests from "./AccessRequests";
import AuditLog from "./AuditLog";
import { supabase } from "../../lib/supabase";
import { useEffect } from "react";

type Tab = "employees" | "documents" | "access-requests" | "audit-log";

interface HRLayoutProps {
  profile: Profile;
  onLogout: () => void;
}

export default function HRLayout({ profile, onLogout }: HRLayoutProps) {
  const [activeTab, setActiveTab] = useState<Tab>("access-requests");
  const [showProfile, setShowProfile] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    // Count pending access requests for badge
    const fetchPendingCount = async () => {
      const { count } = await supabase
        .from("access_requests")
        .select("*", { count: "exact", head: true })
        .eq("status", "pending");
      if (count !== null) setUnreadCount(count);
    };
    fetchPendingCount();

    // Subscribe to realtime changes on access_requests
    const channel = supabase
      .channel("access-requests-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "access_requests" },
        () => fetchPendingCount()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const tabs: { id: Tab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: "access-requests", label: "Access Requests", icon: <Inbox className="w-4 h-4" />, badge: unreadCount },
    { id: "employees", label: "Employees", icon: <Users className="w-4 h-4" /> },
    { id: "documents", label: "Documents", icon: <FileText className="w-4 h-4" /> },
    { id: "audit-log", label: "Audit Log", icon: <ClipboardList className="w-4 h-4" /> },
  ];

  return (
    <div className="h-screen flex bg-background">
      {/* Sidebar */}
      <aside className="w-56 bg-surface border-r border-border flex flex-col shrink-0">
        <div className="flex items-center gap-2.5 px-5 h-14 border-b border-border">
          <Shield className="w-5 h-5 text-accent" />
          <span className="font-semibold text-sm text-foreground">PDOS Admin</span>
        </div>

        <nav className="flex-1 p-2 space-y-0.5">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-all cursor-pointer ${
                activeTab === tab.id
                  ? "bg-secondary/10 text-secondary font-medium"
                  : "text-muted hover:text-foreground hover:bg-surface-low"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge > 0 && (
                <span className="ml-auto bg-destructive text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center">
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="p-2 border-t border-border">
          <button
            onClick={() => setShowProfile(true)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-muted hover:text-foreground hover:bg-surface-low transition-all cursor-pointer"
          >
            <User className="w-4 h-4" />
            <span className="truncate">{profile.name}</span>
          </button>
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-muted hover:text-destructive hover:bg-destructive/10 transition-all cursor-pointer mt-0.5"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto">
        {activeTab === "employees" && <EmployeeManagement />}
        {activeTab === "documents" && <DocumentManagement />}
        {activeTab === "access-requests" && <AccessRequests />}
        {activeTab === "audit-log" && <AuditLog />}
      </main>

      <Modal open={showProfile} onClose={() => setShowProfile(false)} title="Profile">
        <ProfilePage profile={profile} onClose={() => setShowProfile(false)} />
      </Modal>
    </div>
  );
}