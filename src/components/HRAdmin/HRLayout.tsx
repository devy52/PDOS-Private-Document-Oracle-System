import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import {
  Users,
  FileText,
  Inbox,
  ClipboardList,
  LogOut,
  Shield,
  User,
  MessageSquare,
} from 'lucide-react'
import type { UserRole, ClearanceTier } from '../../lib/types'
import ProfilePage from '../shared/ProfilePage'
import ChatLayout from '../Employee/ChatLayout'

interface HRLayoutProps {
  user: {
    id: string
    email?: string
    name: string
    role: UserRole
    clearance_tier: ClearanceTier
    employee_id: string
    created_at: string
  }
}

type Tab = 'profile' | 'employees' | 'documents' | 'requests' | 'audit' | 'chat'

const TABS: { key: Tab; label: string; icon: React.ElementType }[] = [
  { key: 'profile', label: 'Profile', icon: User },
  { key: 'chat', label: 'Chat', icon: MessageSquare },
  { key: 'employees', label: 'Employees', icon: Users },
  { key: 'documents', label: 'Documents', icon: FileText },
  { key: 'requests', label: 'Access Requests', icon: Inbox },
  { key: 'audit', label: 'Audit Log', icon: ClipboardList },
]

export default function HRLayout({ user }: HRLayoutProps) {
  const [activeTab, setActiveTab] = useState<Tab>('employees')
  const [pendingCount, setPendingCount] = useState(0)

  useEffect(() => {
    fetchPendingCount()

    // Subscribe to changes
    const channel = supabase
      .channel('hr-pending-count')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'access_requests',
        },
        () => {
          fetchPendingCount()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  const fetchPendingCount = async () => {
    const { count } = await supabase
      .from('access_requests')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pending')

    setPendingCount(count ?? 0)
  }

  const handleSignOut = async () => {
    await supabase.auth.signOut()
  }

  return (
    <div className="flex h-screen bg-background">
      {/* Sidebar */}
      <aside className="w-64 bg-surface flex flex-col border-r border-border shrink-0">
        {/* Brand */}
        <div className="h-16 flex items-center gap-3 px-5 border-b border-border">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Shield size={16} className="text-accent" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-foreground font-heading">
              PDOS
            </h1>
            <p className="text-[11px] text-muted">Admin Panel</p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-3 space-y-0.5 px-2 overflow-y-auto">
          {TABS.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.key
            const isRequests = tab.key === 'requests'
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-md transition-all cursor-pointer ${
                  isActive
                    ? 'bg-surface-low text-foreground border-l-[3px] border-secondary'
                    : 'text-muted hover:text-foreground hover:bg-surface-low border-l-[3px] border-transparent'
                }`}
              >
                <div className="relative flex items-center gap-3 flex-1">
                  <Icon size={16} />
                  <span>{tab.label}</span>
                  {isRequests && pendingCount > 0 && (
                    <span className="absolute -top-1.5 left-3 flex items-center justify-center min-w-[16px] h-4 px-1 text-[10px] font-bold text-background bg-destructive rounded-full leading-none">
                      {pendingCount > 9 ? '9+' : pendingCount}
                    </span>
                  )}
                </div>
              </button>
            )
          })}
        </nav>

        {/* User & Sign Out */}
        <div className="p-4 border-t border-border">
          <button
            onClick={() => setActiveTab('profile')}
            className="flex items-center gap-3 mb-3 w-full text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-surface-low flex items-center justify-center">
              <User size={16} className="text-muted" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">
                {user.name}
              </p>
              <p className="text-[11px] text-muted">Administrator · {user.employee_id}</p>
            </div>
          </button>
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-muted hover:text-destructive hover:bg-destructive/10 rounded-md transition-all cursor-pointer"
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        {activeTab === 'profile' && <ProfileSection user={user} />}
        {activeTab === 'chat' && <ChatSection user={user} />}
        {activeTab === 'employees' && <EmployeeManagementSection adminId={user.id} />}
        {activeTab === 'documents' && <DocumentManagementSection adminId={user.id} />}
        {activeTab === 'requests' && <AccessRequestsSection adminId={user.id} />}
        {activeTab === 'audit' && <AuditLogSection />}
      </main>
    </div>
  )
}

// ========== Sub-Components ==========

import EmployeeManagement from './EmployeeManagement'
import DocumentManagement from './DocumentManagement'
import AccessRequests from './AccessRequests'
import AuditLog from './AuditLog'

function ProfileSection({ user }: { user: HRLayoutProps['user'] }) {
  return <ProfilePage user={user} />
}

function ChatSection({ user }: { user: HRLayoutProps['user'] }) {
  return <ChatLayout user={user} inline />
}

function EmployeeManagementSection({ adminId }: { adminId: string }) {
  return (
    <div className="p-6 max-w-5xl mx-auto">
      <EmployeeManagement adminId={adminId} />
    </div>
  )
}

function DocumentManagementSection({ adminId }: { adminId: string }) {
  return (
    <div className="p-6 max-w-5xl mx-auto">
      <DocumentManagement adminId={adminId} />
    </div>
  )
}

function AccessRequestsSection({ adminId }: { adminId: string }) {
  return (
    <div className="p-6 max-w-5xl mx-auto">
      <AccessRequests adminId={adminId} />
    </div>
  )
}

function AuditLogSection() {
  return (
    <div className="p-6 max-w-5xl mx-auto">
      <AuditLog />
    </div>
  )
}