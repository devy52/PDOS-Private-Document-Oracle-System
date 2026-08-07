import { useState } from 'react'
import { supabase } from '../../lib/supabase'
import { Shield, AlertTriangle } from 'lucide-react'

interface Props {
  loginError?: string | null
}

export default function LoginPage({ loginError }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) {
      setError('Invalid email or password')
      setLoading(false)
      return
    }

    setLoading(false)
    // Auth state change listener in App.tsx will handle redirect
  }

  const displayError = loginError || error

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-xl bg-primary mb-4">
            <Shield size={28} className="text-accent" />
          </div>
          <h1 className="text-2xl font-bold text-foreground font-heading">
            PDOS
          </h1>
          <p className="text-muted mt-1 text-sm">
            Private Discovery Oracle System
          </p>
        </div>

        {loginError && (
          <div className="mb-4 flex items-start gap-3 text-sm bg-destructive/10 border border-destructive/30 rounded-lg px-4 py-3 animate-fade-in">
            <AlertTriangle size={16} className="text-destructive shrink-0 mt-0.5" />
            <div>
              <p className="text-destructive font-medium">Access Denied</p>
              <p className="text-destructive/80 mt-0.5">{loginError}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-muted mb-1.5"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input w-full"
              placeholder="you@company.com"
              required
              autoFocus
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-muted mb-1.5"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input w-full"
              placeholder="Enter your password"
              required
            />
          </div>

          {displayError && !loginError && (
            <div className="text-destructive text-sm bg-destructive/10 px-3 py-2 rounded-md">
              {displayError}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {loading ? (
              <span className="inline-block w-4 h-4 border-2 border-background border-t-transparent rounded-full animate-spin" />
            ) : (
              'Sign In'
            )}
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-border">
          <p className="text-center text-xs font-semibold text-muted mb-3 uppercase tracking-wider">
            Demo Credentials
          </p>
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between px-3 py-1.5 rounded-md bg-surface/50">
              <span className="text-muted">HR Admin</span>
              <span className="text-foreground font-mono">admin@pdos.com</span>
              <span className="font-mono text-muted">password123</span>
            </div>
            <div className="flex items-center justify-between px-3 py-1.5 rounded-md bg-surface/50">
              <span className="text-muted">Employee</span>
              <span className="text-foreground font-mono">employee@pdos.com</span>
              <span className="font-mono text-muted">password123</span>
            </div>
            <div className="flex items-center justify-between px-3 py-1.5 rounded-md bg-surface/50">
              <span className="text-muted">Manager</span>
              <span className="text-foreground font-mono">alex@pdos.demo</span>
              <span className="font-mono text-muted">password123</span>
            </div>
            <div className="flex items-center justify-between px-3 py-1.5 rounded-md bg-surface/50">
              <span className="text-muted">Manager</span>
              <span className="text-foreground font-mono">dev@pdos</span>
              <span className="font-mono text-muted">password123</span>
            </div>
          </div>
          <p className="text-center text-xs text-muted mt-3">
            Authorized personnel only
          </p>
        </div>
      </div>
    </div>
  )
}