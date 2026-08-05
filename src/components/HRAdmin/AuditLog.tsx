import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import { ClipboardList, ArrowRight } from 'lucide-react'
import type { AuditEntry } from '../../lib/types'
import { CLEARANCE_LABELS, CLEARANCE_SHORT_LABELS } from '../../lib/constants'

export default function AuditLog() {
  const [entries, setEntries] = useState<AuditEntry[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchAuditLog()
  }, [])

  const fetchAuditLog = async () => {
    const { data, error } = await supabase
      .from('audit_log')
      .select(`
        *,
        profiles!audit_log_employee_id_fkey (name),
        documents!audit_log_document_id_fkey (project_name)
      `)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error fetching audit log:', error)
      return
    }
    setEntries(data || [])
    setLoading(false)
  }

  if (loading) {
    return (
      <div className="animate-pulse">
        <div className="h-8 w-48 bg-surface-low rounded mb-6" />
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-12 bg-surface-low rounded" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-semibold text-foreground font-heading">
            Audit Log
          </h2>
          <p className="text-sm text-muted mt-1">
            {entries.length} event{entries.length !== 1 ? 's' : ''} recorded
          </p>
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="bg-surface border border-border rounded-lg p-12 text-center">
          <ClipboardList
            size={32}
            className="mx-auto mb-3 text-muted opacity-40"
          />
          <p className="text-sm text-muted">No events recorded yet</p>
          <p className="text-xs text-muted mt-1">
            Access requests and their outcomes will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {entries.map((entry) => {
            const profiles = (entry as any).profiles
            const documents = (entry as any).documents
            return (
              <div
                key={entry.id}
                className="bg-surface border border-border rounded-lg px-4 py-3 flex items-center gap-3 text-sm animate-fade-in"
              >
                <div
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    entry.action === 'approved'
                      ? 'bg-success'
                      : entry.action === 'denied'
                      ? 'bg-destructive'
                      : 'bg-warning'
                  }`}
                />
                <span className="text-foreground font-medium">
                  {profiles?.name || 'Unknown'}
                </span>
                <span className="text-muted">
                  {entry.action === 'requested'
                    ? 'requested'
                    : entry.action === 'approved'
                    ? 'was granted access to'
                    : 'was denied access to'}
                </span>
                <span className="text-secondary font-medium">
                  {documents?.project_name || 'Unknown'}
                </span>
                <ArrowRight size={12} className="text-muted shrink-0" />
                <span className="text-xs text-muted">
                  {CLEARANCE_LABELS[entry.clearance_tier]} ({CLEARANCE_SHORT_LABELS[entry.clearance_tier]}) doc ·{' '}
                  {CLEARANCE_LABELS[entry.employee_clearance]} ({CLEARANCE_SHORT_LABELS[entry.employee_clearance]}) employee
                </span>
                <span className="text-xs text-muted ml-auto shrink-0">
                  {new Date(entry.created_at).toLocaleString()}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}