import type { Tables } from './database.types'

export interface Employee extends Tables<'profiles'> {
  clearance_tier: ClearanceTier
  role: UserRole
  is_active: boolean
  email: string | null
}
export interface Document extends Tables<'documents'> {}
export interface AccessRequest extends Tables<'access_requests'> {
  profiles?: Pick<Employee, 'name'> | null
  documents?: Pick<Document, 'project_name' | 'clearance_tier'> | null
}
export interface AuditEntry extends Tables<'audit_log'> {
  profiles?: Pick<Employee, 'name'> | null
  documents?: Pick<Document, 'project_name'> | null
}

export type ClearanceTier = 'all_staff' | 'management' | 'executive'
export type UserRole = 'employee' | 'hr_admin'
export type ReqStatus = 'pending' | 'approved' | 'denied' | 'revoked'

export interface RestrictedSource {
  id: string
  project_name: string
  description?: string
  required_clearance: ClearanceTier
}