import { useState } from 'react'
import { Shield, User, Calendar, BadgeCheck, AtSign, KeyRound, Lock, Eye, EyeOff, CheckCircle, AlertCircle } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import type { ClearanceTier } from '../../lib/types'
import ClearanceBadge from './ClearanceBadge'

interface ProfileUser {
  id: string
  name: string
  email?: string
  role: 'employee' | 'hr_admin'
  clearance_tier: ClearanceTier
  employee_id: string
  created_at: string
}

interface Props {
  user: ProfileUser
}

export default function ProfilePage({ user }: Props) {
  const createdDate = new Date(user.created_at).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  const [showPasswordSection, setShowPasswordSection] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [passwordSuccess, setPasswordSuccess] = useState(false)

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault()
    setPasswordError(null)
    setPasswordSuccess(false)

    // Validation
    if (!currentPassword) {
      setPasswordError('Current password is required.')
      return
    }
    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.')
      return
    }
    if (newPassword == currentPassword) {
      setPasswordError('New password cannot be same as previous one.')
    }

    setUpdating(true)

    // Invoke the update-password edge function, which verifies current_password server-side
    const { error } = await supabase.functions.invoke('update-password', {
      body: {
        current_password: currentPassword,
        new_password: newPassword,
      },
    })

    setUpdating(false)

    if (error) {
      // Try to extract a user-friendly message from the edge function response
      let message = error.message
      let status: number | undefined
      try {
        const parsed = JSON.parse(error.message)
        if (parsed.error) message = parsed.error
      } catch {
        // Use the raw message
      }
      try {
        status = error.context?.status
      } catch {
        // status stays undefined
      }

      // A 401 from update-password means the session token is stale/invalid
      // (e.g. the password was changed elsewhere, which revokes other sessions)
      if (status === 401 || message === 'Unauthorized' || message === 'Missing Authorization header') {
        setPasswordError('Your session has expired. Please sign out and sign in again to change your password.')
        return
      }

      setPasswordError(message)
      return
    }

    setPasswordSuccess(true)
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setShowPasswordSection(false)
  }

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-foreground font-heading">
          Profile
        </h2>
        <p className="text-sm text-muted mt-1">Your account details</p>
      </div>

      {/* Profile Card */}
      <div className="bg-surface border border-border rounded-lg overflow-hidden">
        {/* Header section with avatar */}
        <div className="bg-gradient-to-r from-primary/40 to-primary/10 px-6 py-8 border-b border-border">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-surface flex items-center justify-center border-2 border-border">
              <span className="text-xl font-bold text-foreground">
                {user.name
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .toUpperCase()
                  .slice(0, 2)}
              </span>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-foreground font-heading">
                {user.name}
              </h3>
              <div className="flex items-center gap-2 mt-1.5">
                <ClearanceBadge tier={user.clearance_tier} />
                <span className="text-[11px] font-medium text-muted uppercase tracking-wider">
                  {user.role === 'hr_admin' ? 'Administrator' : 'Employee'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Details */}
        <div className="px-6 py-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <DetailItem
              icon={User}
              label="Full Name"
              value={user.name}
            />
            <DetailItem
              icon={AtSign}
              label="Email"
              value={user.email ?? '—'}
            />
            <DetailItem
              icon={KeyRound}
              label="Employee ID"
              value={user.employee_id}
            />
            <DetailItem
              icon={BadgeCheck}
              label="Role"
              value={user.role === 'hr_admin' ? 'HR Administrator' : 'Employee'}
            />
            <DetailItem
              icon={Shield}
              label="Clearance Level"
              value={
                <span className="flex items-center gap-2">
                  <ClearanceBadge tier={user.clearance_tier} />
                </span>
              }
            />
            <DetailItem
              icon={Calendar}
              label="Member Since"
              value={createdDate}
            />
          </div>
        </div>
      </div>

      {/* Password Change Section */}
      <div className="bg-surface border border-border rounded-lg overflow-hidden">
        <button
          onClick={() => setShowPasswordSection(!showPasswordSection)}
          className="w-full flex items-center justify-between px-6 py-4 text-left hover:bg-surface-low/50 transition-colors duration-150"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-surface flex items-center justify-center">
              <Lock size={15} className="text-muted" />
            </div>
            <div>
              <p className="text-sm font-medium text-foreground">Password</p>
              <p className="text-xs text-muted">Change your account password</p>
            </div>
          </div>
          <svg
            className={`w-4 h-4 text-muted transition-transform duration-200 ${
              showPasswordSection ? 'rotate-180' : ''
            }`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>

        {showPasswordSection && (
          <form onSubmit={handlePasswordChange} className="px-6 pb-5 border-t border-border animate-slide-up">
            <div className="pt-4 space-y-4">
              {/* Success message */}
              {passwordSuccess && (
                <div className="flex items-start gap-3 p-3 rounded-lg bg-success/10 border border-success/20 text-sm">
                  <CheckCircle size={16} className="text-success shrink-0 mt-0.5" />
                  <div>
                    <p className="text-success font-medium">Password updated</p>
                    <p className="text-muted mt-0.5 text-xs">
                      Your password has been changed successfully.
                    </p>
                  </div>
                </div>
              )}

              {/* Error message */}
              {passwordError && (
                <div className="flex items-start gap-3 p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-sm">
                  <AlertCircle size={16} className="text-destructive shrink-0 mt-0.5" />
                  <p className="text-destructive">{passwordError}</p>
                </div>
              )}

              {/* Current Password */}
              <div>
                <label className="block text-xs text-muted font-medium mb-1.5" htmlFor="current-password">
                  Current Password
                </label>
                <div className="relative">
                  <input
                    id="current-password"
                    type={showCurrentPassword ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value)
                      setPasswordError(null)
                    }}
                    placeholder="Enter your current password"
                    className="input w-full pr-10"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword(!showCurrentPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-foreground transition-colors"
                    tabIndex={-1}
                    aria-label={showCurrentPassword ? 'Hide password' : 'Show password'}
                  >
                    {showCurrentPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {/* New Password */}
              <div>
                <label className="block text-xs text-muted font-medium mb-1.5" htmlFor="new-password">
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="new-password"
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value)
                      setPasswordError(null)
                    }}
                    placeholder="At least 6 characters"
                    className="input w-full pr-10"
                    minLength={6}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-foreground transition-colors"
                    tabIndex={-1}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  >
                    {showNewPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label className="block text-xs text-muted font-medium mb-1.5" htmlFor="confirm-password">
                  Confirm New Password
                </label>
                <div className="relative">
                  <input
                    id="confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value)
                      setPasswordError(null)
                    }}
                    placeholder="Re-enter new password"
                    className="input w-full pr-10"
                    minLength={6}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-foreground transition-colors"
                    tabIndex={-1}
                    aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                  >
                    {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={updating || !currentPassword || !newPassword || !confirmPassword}
                  className="btn-primary disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {updating ? (
                    <span className="flex items-center gap-2">
                      <span className="w-3.5 h-3.5 border-2 border-background/30 border-t-background rounded-full animate-spin" />
                      Updating…
                    </span>
                  ) : (
                    'Update Password'
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowPasswordSection(false)
                    setCurrentPassword('')
                    setNewPassword('')
                    setConfirmPassword('')
                    setPasswordError(null)
                  }}
                  className="btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}

function DetailItem({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ElementType
  label: string
  value: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-3 p-3 rounded-lg bg-surface-low/50 border border-border/50">
      <div className="w-8 h-8 rounded-lg bg-surface flex items-center justify-center shrink-0">
        <Icon size={15} className="text-muted" />
      </div>
      <div className="min-w-0">
        <p className="text-[11px] text-muted uppercase tracking-wider font-medium">
          {label}
        </p>
        <div className="text-sm text-foreground font-medium mt-0.5 break-all">
          {value}
        </div>
      </div>
    </div>
  )
}