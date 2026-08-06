import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import Modal from '../shared/Modal'
import { Users, Plus, Key, Shield, Search, ChevronDown } from 'lucide-react'
import { CLEARANCE_LABELS, CLEARANCE_SHORT_LABELS } from '../../lib/constants'
import ClearanceBadge from '../shared/ClearanceBadge'
import type { Employee, ClearanceTier } from '../../lib/types'

const DEMO_EMAILS: Record<string, string> = {
  'Priya Sharma': 'admin@pdos.demo',
  'Alex Chen': 'alex@pdos.demo',
}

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
  })
  const [createLoading, setCreateLoading] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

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
      },
    })

    if (error) {
      setCreateError(error.message || 'Failed to create employee')
      setCreateLoading(false)
      return
    }

    if (data?.temporary_password) {
      setTempPassword(data.temporary_password)
    }

    setForm({ name: '', email: '', clearance_tier: 'all_staff' })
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

  const getEmailDisplay = (emp: Employee): string => {
    if (emp.name in DEMO_EMAILS) return DEMO_EMAILS[emp.name]
    return emp.id.slice(0, 8) + '...'
  }

  // Client-side search filter with field selection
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
            registered{searchQuery.trim() && (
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
        {/* Field selector */}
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
                <th className="text-right px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredEmployees.map((emp, i) => (
                <tr
                  key={emp.id}
                  className={`border-b border-border last:border-0 ${
                    i % 2 === 1 ? 'bg-surface/50' : ''
                  }`}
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
                    <span className="text-xs font-medium text-secondary uppercase">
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
                        className="input text-xs py-1 px-2 max-w-[130px] cursor-pointer"
                      >
                        <option value="all_staff">{CLEARANCE_LABELS.all_staff} ({CLEARANCE_SHORT_LABELS.all_staff})</option>
                        <option value="management">{CLEARANCE_LABELS.management} ({CLEARANCE_SHORT_LABELS.management})</option>
                        <option value="executive">{CLEARANCE_LABELS.executive} ({CLEARANCE_SHORT_LABELS.executive})</option>
                      </select>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {emp.role !== 'hr_admin' && (
                      <span className="text-xs text-muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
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
              <div className="bg-background rounded-md px-4 py-3 text-center">
                <code className="text-lg font-mono text-foreground tracking-wider select-all">
                  {tempPassword}
                </code>
              </div>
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