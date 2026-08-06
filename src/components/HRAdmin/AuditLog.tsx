import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import { ClipboardList } from 'lucide-react'
import type { AuditEntry } from '../../lib/types'
import { CLEARANCE_SHORT_LABELS } from '../../lib/constants'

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
        <div className="bg-surface border border-border rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                    Employee
                  </th>
                  <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                    Action
                  </th>
                  <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                    Document
                  </th>
                  <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                    Clearance
                  </th>
                  <th className="text-right px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                    Date
                  </th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry, i) => {
                  const profiles = (entry as any).profiles
                  const documents = (entry as any).documents
                  return (
                    <tr
                      key={entry.id}
                      className={`border-b border-border last:border-0 ${
                        i % 2 === 1 ? 'bg-surface/50' : ''
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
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
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full ${
                          entry.action === 'approved'
                            ? 'text-success bg-success/10'
                            : entry.action === 'denied'
                            ? 'text-destructive bg-destructive/10'
                            : 'text-warning bg-warning/10'
                        }`}>
                          {entry.action === 'requested'
                            ? 'Requested'
                            : entry.action === 'approved'
                            ? 'Approved'
                            : 'Denied'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-secondary font-medium">
                        {documents?.project_name || 'Unknown'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 text-xs text-muted">
                          <span>Doc: {CLEARANCE_SHORT_LABELS[entry.clearance_tier]}</span>
                          <span className="text-muted/40">·</span>
                          <span>Emp: {CLEARANCE_SHORT_LABELS[entry.employee_clearance]}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-muted whitespace-nowrap">
                        {new Date(entry.created_at).toLocaleString()}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}