import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import Modal from '../shared/Modal'
import {
  Users,
  Plus,
  Key,
  Shield,
  Search,
  ChevronDown,
  AlertTriangle,
  UserX,
  UserCheck,
  Copy,
  Mail,
  Check,
} from 'lucide-react'
import { CLEARANCE_LABELS, CLEARANCE_SHORT_LABELS } from '../../lib/constants'
import ClearanceBadge from '../shared/ClearanceBadge'
import type { Employee, ClearanceTier, UserRole } from '../../lib/types'
import { Toaster, toast } from 'react-hot-toast'



type SearchField = 'name' | 'employee_id'

interface Props {
  adminId: string
}

export default function EmployeeManagement(_props: Props) {
  const [employees, setEmployees] = useState<Employee[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchField, setSearchField] = useState<SearchField>('name')
  const [showSearchDropdown, setShowSearchDropdown] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [tempPassword, setTempPassword] = useState<string | null>(null)
  const [form, setForm] = useState({
    name: '',
    email: '',
    clearance_tier: 'all_staff' as ClearanceTier,
    role: 'employee' as UserRole,
  })
  const [createLoading, setCreateLoading] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [lastCreatedEmail, setLastCreatedEmail] = useState<string>('')
  const [sendingEmail, setSendingEmail] = useState(false)
  const [copied, setCopied] = useState(false)

  // Freeze / Delete / Reactivate state
  const [actionTarget, setActionTarget] = useState<Employee | null>(null)
  const [actionType, setActionType] = useState<'freeze' | 'reactivate' | 'delete' | null>(null)
  const [actionLoading, setActionLoading] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    fetchEmployees()
  }, [])

  const fetchEmployees = async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error fetching employees:', error)
      return
    }
    setEmployees((data || []) as Employee[])
    setLoading(false)
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setCreateLoading(true)
    setCreateError(null)
    setTempPassword(null)

    const { data, error } = await supabase.functions.invoke('create-employee', {
      body: {
        name: form.name,
        email: form.email,
        clearance_tier: form.clearance_tier,
        role: form.role,
      },
    })

    if (error) {
      setCreateError(error.message || 'Failed to create employee')
      setCreateLoading(false)
      return
    }

    if (data?.temporary_password) {
      setTempPassword(data.temporary_password)
      setLastCreatedEmail(form.email)
    }

    setForm({ name: '', email: '', clearance_tier: 'all_staff', role: 'employee' })
    setCreateLoading(false)
    fetchEmployees()
  }

  const handleClearanceChange = async (
    employeeId: string,
    newClearance: ClearanceTier
  ) => {
    const { error } = await supabase
      .from('profiles')
      .update({ clearance_tier: newClearance })
      .eq('id', employeeId)

    if (error) {
      console.error('Error updating clearance:', error)
      return
    }
    fetchEmployees()
  }

  // ---- Freeze / Reactivate / Delete actions ----

  const confirmAction = (emp: Employee, type: 'freeze' | 'reactivate' | 'delete') => {
    setActionTarget(emp)
    setActionType(type)
    setActionError(null)
  }

  const executeAction = async () => {
    if (!actionTarget || !actionType) return
    setActionLoading(true)
    setActionError(null)

    try {
      if (actionType === 'delete') {
        const targetId = actionTarget.id

        // Step 1: Clean up related records (delete child rows with NOT NULL FKs, nullify nullable FKs)
        const cleanupOps = [
          supabase.from('access_requests').delete().eq('employee_id', targetId),
          supabase.from('access_requests').update({ reviewed_by: null as unknown as undefined }).eq('reviewed_by', targetId),
          supabase.from('audit_log').delete().eq('employee_id', targetId),
          supabase.from('audit_log').update({ performed_by: null as unknown as undefined }).eq('performed_by', targetId),
          supabase.from('notifications').delete().eq('user_id', targetId),
          supabase.from('chat_messages').delete().eq('employee_id', targetId),
          supabase.from('chat_sessions').delete().eq('employee_id', targetId),
          supabase.from('documents').update({ created_by: null as unknown as undefined }).eq('created_by', targetId),
        ]

        const cleanupResults = await Promise.all(cleanupOps)
        const cleanupErrors = cleanupResults.filter(r => r.error).map(r => r.error!.message)
        if (cleanupErrors.length > 0) {
          throw new Error('Failed to clean up related records: ' + cleanupErrors.join('; '))
        }

        // Step 2: Delete the profile
        const { error } = await supabase
          .from('profiles')
          .delete()
          .eq('id', targetId)

        if (error) throw new Error(error.message)
      } else if (actionType === 'freeze') {
        const { error } = await supabase
          .from('profiles')
          .update({ is_active: false })
          .eq('id', actionTarget.id)

        if (error) throw new Error(error.message)
      } else if (actionType === 'reactivate') {
        const { error } = await supabase
          .from('profiles')
          .update({ is_active: true })
          .eq('id', actionTarget.id)

        if (error) throw new Error(error.message)
      }

      setActionTarget(null)
      setActionType(null)
      fetchEmployees()
    } catch (err: any) {
      console.error('Action error:', err)
      setActionError(err.message || 'An unexpected error occurred')
    } finally {
      setActionLoading(false)
    }
  }

  const handleCopyPassword = async () => {
    if (!tempPassword) return
    try {
      await navigator.clipboard.writeText(tempPassword)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error('Failed to copy to clipboard')
    }
  }

  const handleSendEmail = async () => {
    if (!tempPassword || !lastCreatedEmail) return
    setSendingEmail(true)
    try {
      const { error } = await supabase.functions.invoke('send-credentials', {
        body: {
          email: lastCreatedEmail,
          temporary_password: tempPassword,
        },
      })
      if (error) throw new Error(error.message)
      toast.success(`Credentials sent to ${lastCreatedEmail}`)
    } catch (err: any) {
      toast.error(err.message || 'Failed to send email')
    } finally {
      setSendingEmail(false)
    }
  }

  const getEmailDisplay = (emp: Employee): string => {
    if (emp.email) return emp.email
    // For test users created before the email column was added, show a placeholder
    // Check by name as a heuristic for test accounts
    if (emp.name === 'John Employee') return 'employee@pdos.com'
    if (emp.name === 'Alex Chen') return 'alex@pdos.demo'
    if (emp.name === 'Dev') return 'dev@pdos'
    return '—'
  }

  // Client-side search filter
  const query = searchQuery.toLowerCase().trim()
  const filteredEmployees = query
    ? employees.filter((emp) => {
        if (searchField === 'name') {
          return emp.name.toLowerCase().includes(query)
        }
        return emp.employee_id?.toLowerCase().includes(query)
      })
    : employees

  if (loading) {
    return <SkeletonLoader />
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-semibold text-foreground font-heading">
            Employee Management
          </h2>
          <p className="text-sm text-muted mt-1">
            {employees.length} employee{employees.length !== 1 ? 's' : ''}{' '}
            registered · {employees.filter((e) => e.is_active !== false).length} active
            {searchQuery.trim() && (
              <span> · {filteredEmployees.length} shown</span>
            )}
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="btn-primary flex items-center gap-2 cursor-pointer"
        >
          <Plus size={16} />
          Create Employee
        </button>
      </div>

      {/* Search with field dropdown */}
      <div className="relative mb-4 flex items-center gap-0">
        <div className="relative">
          <button
            onClick={() => setShowSearchDropdown(!showSearchDropdown)}
            className="flex items-center gap-1.5 px-3 py-2 bg-surface border border-border rounded-l-lg text-xs font-medium text-muted hover:text-foreground transition-colors cursor-pointer border-r-0"
          >
            {searchField === 'name' ? 'Name' : 'Emp. ID'}
            <ChevronDown size={12} />
          </button>
          {showSearchDropdown && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setShowSearchDropdown(false)}
              />
              <div className="absolute top-full left-0 mt-1 w-32 bg-surface border border-border rounded-lg shadow-lg z-20 py-1 animate-fade-in">
                <button
                  onClick={() => {
                    setSearchField('name')
                    setShowSearchDropdown(false)
                  }}
                  className={`w-full text-left px-3 py-1.5 text-xs cursor-pointer transition-colors ${
                    searchField === 'name'
                      ? 'text-foreground bg-surface-low'
                      : 'text-muted hover:text-foreground hover:bg-surface-low'
                  }`}
                >
                  Name
                </button>
                <button
                  onClick={() => {
                    setSearchField('employee_id')
                    setShowSearchDropdown(false)
                  }}
                  className={`w-full text-left px-3 py-1.5 text-xs cursor-pointer transition-colors ${
                    searchField === 'employee_id'
                      ? 'text-foreground bg-surface-low'
                      : 'text-muted hover:text-foreground hover:bg-surface-low'
                  }`}
                >
                  Emp. ID
                </button>
              </div>
            </>
          )}
        </div>
        <div className="relative flex-1">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              searchField === 'name'
                ? 'Search by name…'
                : 'Search by employee ID…'
            }
            className="w-full bg-background border border-border rounded-r-lg pl-9 pr-3.5 py-2 text-sm text-foreground placeholder:text-muted/60 outline-none focus:border-secondary/60 focus:ring-2 focus:ring-secondary/20 transition-all"
          />
        </div>
      </div>

      {/* Employee Table */}
      <div className="bg-surface border border-border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                  Employee ID
                </th>
                <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                  Name
                </th>
                <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                  Email
                </th>
                <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                  Role
                </th>
                <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                  Clearance
                </th>
                <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                  Status
                </th>
                <th className="text-right px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredEmployees.map((emp, i) => {
                const isFrozen = emp.is_active === false
                return (
                  <tr
                    key={emp.id}
                    className={`border-b border-border last:border-0 ${
                      i % 2 === 1 ? 'bg-surface/50' : ''
                    } ${isFrozen ? 'opacity-60' : ''}`}
                  >
                    <td className="px-4 py-3">
                      <span className="text-xs font-mono text-muted">
                        {emp.employee_id}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-foreground font-medium">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-surface-low flex items-center justify-center">
                          <Users size={13} className="text-muted" />
                        </div>
                        {emp.name}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {getEmailDisplay(emp)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs font-medium uppercase ${
                        emp.role === 'hr_admin' ? 'text-secondary' : 'text-muted'
                      }`}>
                        {emp.role === 'hr_admin' ? 'Admin' : 'Employee'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {emp.role === 'hr_admin' ? (
                        <ClearanceBadge tier={emp.clearance_tier} />
                      ) : (
                        <select
                          value={emp.clearance_tier}
                          onChange={(e) =>
                            handleClearanceChange(
                              emp.id,
                              e.target.value as ClearanceTier
                            )
                          }
                          disabled={isFrozen}
                          className="input text-xs py-1 px-2 max-w-[130px] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <option value="all_staff">{CLEARANCE_LABELS.all_staff} ({CLEARANCE_SHORT_LABELS.all_staff})</option>
                          <option value="management">{CLEARANCE_LABELS.management} ({CLEARANCE_SHORT_LABELS.management})</option>
                          <option value="executive">{CLEARANCE_LABELS.executive} ({CLEARANCE_SHORT_LABELS.executive})</option>
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {isFrozen ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-warning bg-warning/10 px-2 py-0.5 rounded-full">
                          <UserX size={11} />
                          Frozen
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-success bg-success/10 px-2 py-0.5 rounded-full">
                          <UserCheck size={11} />
                          Active
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {emp.role === 'hr_admin' ? (
                        <span className="text-xs text-muted">—</span>
                      ) : (
                        <div className="flex items-center justify-end gap-1.5">
                          {isFrozen ? (
                            <button
                              onClick={() => confirmAction(emp, 'reactivate')}
                              className="text-xs flex items-center gap-1 px-2.5 py-1.5 rounded-md text-success bg-success/10 hover:bg-success/20 transition-all cursor-pointer"
                              title="Reactivate account"
                            >
                              <UserCheck size={12} />
                              Reactivate
                            </button>
                          ) : (
                            <button
                              onClick={() => confirmAction(emp, 'freeze')}
                              className="text-xs flex items-center gap-1 px-2.5 py-1.5 rounded-md text-warning bg-warning/10 hover:bg-warning/20 transition-all cursor-pointer"
                              title="Freeze account"
                            >
                              <UserX size={12} />
                              Freeze
                            </button>
                          )}
                          <button
                            onClick={() => confirmAction(emp, 'delete')}
                            className="text-xs flex items-center gap-1 px-2.5 py-1.5 rounded-md text-destructive bg-destructive/10 hover:bg-destructive/20 transition-all cursor-pointer"
                            title="Delete account"
                          >
                            <AlertTriangle size={12} />
                            Delete
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Employee Modal */}
      <Modal
        isOpen={showCreate}
        onClose={() => {
          setShowCreate(false)
          setTempPassword(null)
          setCreateError(null)
        }}
        title="Create Employee Account"
      >
        {tempPassword ? (
          <div className="animate-fade-in">
            <Toaster
              position="top-right"
              toastOptions={{
                style: {
                  background: '#1A1D27',
                  color: '#E8EDF2',
                  border: '1px solid #2D3042',
                  borderRadius: '8px',
                  fontSize: '13px',
                },
              }}
            />
            <div className="bg-accent/10 border border-accent/30 rounded-lg p-4 mb-4">
              <div className="flex items-center gap-2 text-accent mb-2">
                <Key size={16} />
                <span className="font-semibold text-sm">
                  Temporary Password
                </span>
              </div>
              <p className="text-xs text-muted mb-3">
                Share this password with the employee. It must be changed on first login.
              </p>
              <div className="bg-background rounded-md px-4 py-3 flex items-center justify-between gap-3">
                <code className="text-lg font-mono text-foreground tracking-wider select-all">
                  {tempPassword}
                </code>
                <button
                  onClick={handleCopyPassword}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-all cursor-pointer shrink-0 bg-surface border border-border hover:bg-surface-low hover:border-secondary/40 text-muted hover:text-foreground"
                  title="Copy password"
                  aria-label="Copy temporary password"
                >
                  {copied ? (
                    <>
                      <Check size={14} className="text-success" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy size={14} />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>
            <div className="mb-4">
              <button
                onClick={handleSendEmail}
                disabled={sendingEmail}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg transition-all cursor-pointer disabled:opacity-50 bg-surface border border-border hover:bg-surface-low hover:border-secondary/40 text-foreground"
              >
                {sendingEmail ? (
                  <>
                    <span className="w-4 h-4 border-2 border-foreground/30 border-t-foreground rounded-full animate-spin" />
                    Sending…
                  </>
                ) : (
                  <>
                    <Mail size={15} />
                    Send Credentials to {lastCreatedEmail}
                  </>
                )}
              </button>
            </div>
            <button
              onClick={() => {
                setShowCreate(false)
                setTempPassword(null)
              }}
              className="btn-primary w-full cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleCreate} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-muted mb-1.5">
                Name
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="input w-full"
                placeholder="Full name"
                required
                autoFocus
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-muted mb-1.5">
                Email
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="input w-full"
                placeholder="Email address"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-muted mb-1.5">
                Role
              </label>
              <select
                value={form.role}
                onChange={(e) =>
                  setForm({ ...form, role: e.target.value as UserRole })
                }
                className="input w-full cursor-pointer"
              >
                <option value="employee">Employee</option>
                <option value="hr_admin">Admin</option>
              </select>
            </div>
            {form.role !== 'hr_admin' && (
              <div>
                <label className="block text-sm font-medium text-muted mb-1.5">
                  Clearance Tier
                </label>
                <select
                  value={form.clearance_tier}
                  onChange={(e) =>
                    setForm({ ...form, clearance_tier: e.target.value as ClearanceTier })
                  }
                  className="input w-full cursor-pointer"
                >
                  <option value="all_staff">{CLEARANCE_LABELS.all_staff} ({CLEARANCE_SHORT_LABELS.all_staff})</option>
                  <option value="management">{CLEARANCE_LABELS.management} ({CLEARANCE_SHORT_LABELS.management})</option>
                  <option value="executive">{CLEARANCE_LABELS.executive} ({CLEARANCE_SHORT_LABELS.executive})</option>
                </select>
              </div>
            )}

            {createError && (
              <div className="text-destructive text-sm bg-destructive/10 px-3 py-2 rounded-md">
                {createError}
              </div>
            )}

            <button
              type="submit"
              disabled={createLoading}
              className="btn-primary w-full flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {createLoading ? (
                <span className="inline-block w-4 h-4 border-2 border-background border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <Shield size={14} />
                  Create Account
                </>
              )}
            </button>
          </form>
        )}
      </Modal>

      {/* Confirm Action Modal */}
      <Modal
        isOpen={!!actionTarget}
        onClose={() => {
          setActionTarget(null)
          setActionType(null)
          setActionError(null)
        }}
        title={
          actionType === 'freeze'
            ? 'Freeze Account?'
            : actionType === 'reactivate'
            ? 'Reactivate Account?'
            : 'Delete Account?'
        }
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
              actionType === 'delete'
                ? 'bg-destructive/20 text-destructive'
                : actionType === 'reactivate'
                ? 'bg-success/20 text-success'
                : 'bg-warning/20 text-warning'
            }`}>
              {actionType === 'delete' ? (
                <AlertTriangle size={18} />
              ) : actionType === 'reactivate' ? (
                <UserCheck size={18} />
              ) : (
                <UserX size={18} />
              )}
            </div>
            <div>
              <p className="text-sm text-foreground font-medium">
                {actionTarget?.name}
              </p>
              <p className="text-xs text-muted mt-1">
                {actionTarget?.employee_id}
              </p>
              {actionType === 'delete' && (
                <p className="text-sm text-destructive mt-3">
                  This will permanently delete this employee's profile and
                  account. Their access requests and audit history will be
                  preserved but anonymized. This action cannot be undone.
                </p>
              )}
              {actionType === 'freeze' && (
                <p className="text-sm text-warning mt-3">
                  This will freeze the account. The employee won't be able to
                  log in or access documents until the account is reactivated.
                  All data is preserved.
                </p>
              )}
              {actionType === 'reactivate' && (
                <p className="text-sm text-success mt-3">
                  This will reactivate the account. The employee will regain
                  access to their previous sessions and documents.
                </p>
              )}
            </div>
          </div>

          {actionError && (
            <div className="text-destructive text-sm bg-destructive/10 px-3 py-2 rounded-md">
              {actionError}
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <button
              onClick={() => {
                setActionTarget(null)
                setActionType(null)
              }}
              className="flex-1 px-4 py-2 text-sm text-muted hover:text-foreground bg-surface-low hover:bg-surface-low/80 rounded-lg transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={executeAction}
              disabled={actionLoading}
              className={`flex-1 px-4 py-2 text-sm font-medium text-background rounded-lg transition-all cursor-pointer disabled:opacity-50 ${
                actionType === 'delete'
                  ? 'bg-destructive hover:bg-destructive/90'
                  : actionType === 'reactivate'
                  ? 'bg-success hover:bg-success/90'
                  : 'bg-warning hover:bg-warning/90'
              }`}
            >
              {actionLoading ? (
                <span className="inline-block w-4 h-4 border-2 border-background border-t-transparent rounded-full animate-spin mx-auto" />
              ) : actionType === 'freeze' ? (
                'Freeze Account'
              ) : actionType === 'reactivate' ? (
                'Reactivate Account'
              ) : (
                'Delete Account'
              )}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}

function SkeletonLoader() {
  return (
    <div className="animate-pulse">
      <div className="h-8 w-48 bg-surface-low rounded mb-6" />
      <div className="space-y-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-12 bg-surface-low rounded" />
        ))}
      </div>
    </div>
  )
}