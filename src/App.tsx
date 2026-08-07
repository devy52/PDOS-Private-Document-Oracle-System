import { useState, useEffect } from 'react'
import { supabase } from './lib/supabase'
import type { User } from '@supabase/supabase-js'
import type { ClearanceTier } from './lib/types'
import LoginPage from './components/Auth/LoginPage'
import HRLayout from './components/HRAdmin/HRLayout'
import ChatLayout from './components/Employee/ChatLayout'

interface Profile {
  id: string
  name: string
  role: 'employee' | 'hr_admin'
  clearance_tier: ClearanceTier
  employee_id: string
  created_at: string
  is_active: boolean | null
  email?: string | null
}

export default function App() {
  const [authUser, setAuthUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [loginError, setLoginError] = useState<string | null>(null)

  useEffect(() => {
    // Check current session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        setAuthUser(session.user)
        fetchProfile(session.user.id, session.user.email)
      } else {
        setLoading(false)
      }
    })

    // Listen for auth state changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        setAuthUser(session.user)
        setLoginError(null)
        fetchProfile(session.user.id, session.user.email)
      } else {
        setAuthUser(null)
        setProfile(null)
        setLoading(false)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  const fetchProfile = async (userId: string, userEmail?: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single()

    if (error) {
      console.error('Error fetching profile:', error)
      supabase.auth.signOut()
      setLoading(false)
      return
    }

    const profile = data as Profile

    // Block frozen accounts with a clear error
    if (profile.is_active === false) {
      await supabase.auth.signOut()
      setLoginError('Your account has been deactivated / frozen. Please contact HR to reactivate your account.')
      setLoading(false)
      return
    }

    // Sync email to profiles table if missing
    if (userEmail && !profile.email) {
      await supabase
        .from('profiles')
        .update({ email: userEmail } as any)
        .eq('id', userId)
      profile.email = userEmail
    }

    setProfile(profile)
    setLoading(false)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-secondary animate-pulse" />
          <span className="text-sm text-muted">Loading PDOS…</span>
        </div>
      </div>
    )
  }

  if (!authUser || !profile) {
    return <LoginPage loginError={loginError} />
  }

  if (profile.role === 'hr_admin') {
    return (
      <HRLayout
        user={{
          id: profile.id,
          email: authUser.email,
          name: profile.name,
          role: profile.role,
          clearance_tier: profile.clearance_tier,
          employee_id: profile.employee_id,
          created_at: profile.created_at,
        }}
      />
    )
  }

  return (
    <ChatLayout
      user={{
        id: profile.id,
        email: authUser.email,
        name: profile.name,
        role: profile.role,
        clearance_tier: profile.clearance_tier,
        employee_id: profile.employee_id,
        created_at: profile.created_at,
      }}
    />
  )
}