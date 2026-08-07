import { useState, useEffect } from 'react'
import { supabase } from '../../lib/supabase'
import { Inbox, Check, X, RotateCcw } from 'lucide-react'
import { STATUS_LABELS, STATUS_COLORS, CLEARANCE_LABELS, CLEARANCE_SHORT_LABELS } from '../../lib/constants'
import type { AccessRequest } from '../../lib/types'

interface Props {
  adminId: string
}

export default function AccessRequests({ adminId }: Props) {
  const [requests, setRequests] = useState<AccessRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState<string | null>(null)

  useEffect(() => {
    fetchRequests()

    // Subscribe to realtime changes
    const channel = supabase
      .channel('access-requests-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'access_requests',
        },
        () => {
          fetchRequests()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  const fetchRequests = async () => {
    const { data, error } = await supabase
      .from('access_requests')
      .select(`
        *,
        profiles!access_requests_employee_id_fkey (name),
        documents!access_requests_document_id_fkey (project_name, clearance_tier)
      `)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error fetching requests:', error)
      return
    }
    setRequests(data || [])
    setLoading(false)
  }

  const handleAction = async (
    requestId: string,
    action: 'approved' | 'denied' | 'revoked'
  ) => {
    setProcessing(requestId)

    const { error } = await supabase.functions.invoke('approve-access', {
      body: {
        request_id: requestId,
        action,
        reviewed_by: adminId,
      },
    })

    if (error) {
      console.error('Error processing request:', error)
    }

    setProcessing(null)
    fetchRequests()
  }

  if (loading) {
    return (
      <div className="animate-pulse">
        <div className="h-8 w-48 bg-surface-low rounded mb-6" />
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-20 bg-surface-low rounded" />
          ))}
        </div>
      </div>
    )
  }

  const pending = requests.filter((r) => r.status === 'pending')
  const reviewed = requests.filter((r) => r.status !== 'pending')

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-semibold text-foreground font-heading">
            Access Requests
          </h2>
          <p className="text-sm text-muted mt-1">
            {pending.length} pending · {reviewed.length} reviewed
          </p>
        </div>
      </div>

      {pending.length === 0 && reviewed.length === 0 ? (
        <div className="bg-surface border border-border rounded-lg p-12 text-center">
          <Inbox size={32} className="mx-auto mb-3 text-muted opacity-40" />
          <p className="text-sm text-muted">No access requests yet</p>
          <p className="text-xs text-muted mt-1">
            Employees will see a "Request Access" button when they search for
            documents above their clearance tier.
          </p>
        </div>
      ) : (
        <>
          {/* Pending Requests */}
          {pending.length > 0 && (
            <div className="mb-8">
              <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-warning" />
                Pending Review
              </h3>
              <div className="space-y-3">
                {pending.map((req) => (
                  <RequestCard
                    key={req.id}
                    request={req}
                    processing={processing === req.id}
                    onAction={(action) => handleAction(req.id, action)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Reviewed Requests */}
          {reviewed.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-3">
                History
              </h3>
              <div className="bg-surface border border-border rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                          Employee
                        </th>
                        <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                          Document
                        </th>
                        <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                          Status
                        </th>
                        <th className="text-right px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                          Date
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {reviewed.map((req, i) => (
                        <tr
                          key={req.id}
                          className={`border-b border-border last:border-0 ${
                            i % 2 === 1 ? 'bg-surface/50' : ''
                          }`}
                        >
                          <td className="px-4 py-3 text-foreground">
                            {(req as any).profiles?.name || 'Unknown'}
                          </td>
                          <td className="px-4 py-3 text-muted">
                            {(req as any).documents?.project_name || 'Unknown'}
                          </td>
                          <td className="px-4 py-3">
                            <span className={STATUS_COLORS[req.status]}>
                              {STATUS_LABELS[req.status]}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {req.status === 'approved' && (
                                <button
                                  onClick={() => handleAction(req.id, 'revoked')}
                                  disabled={processing === req.id}
                                  className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-muted hover:text-warning bg-transparent hover:bg-warning/10 rounded-md transition-all cursor-pointer disabled:opacity-50"
                                  title="Revoke access"
                                >
                                  <RotateCcw size={12} />
                                  Revoke
                                </button>
                              )}
                              <span className="text-xs text-muted">
                                {new Date(req.created_at).toLocaleString()}
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function RequestCard({
  request,
  processing,
  onAction,
}: {
  request: AccessRequest
  processing: boolean
  onAction: (action: 'approved' | 'denied') => void
}) {
  return (
    <div className="bg-surface border border-border rounded-lg p-4">
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-sm font-semibold text-foreground">
              {(request as any).profiles?.name || 'Unknown Employee'}
            </span>
            <span className="text-xs text-muted">
              requested access to
            </span>
            <span className="text-sm font-medium text-secondary">
              {(request as any).documents?.project_name || 'Unknown Document'}
            </span>
          </div>
          {request.query_text && (
            <p className="text-xs text-muted mt-1.5 line-clamp-2">
              Query: "{request.query_text}"
            </p>
          )}
          <div className="flex items-center gap-3 mt-2">
            {(request as any).documents?.clearance_tier && (
              <span className="text-xs text-warning bg-warning/10 px-2 py-0.5 rounded-full">
                {CLEARANCE_LABELS[(request as any).documents.clearance_tier]} ({CLEARANCE_SHORT_LABELS[(request as any).documents.clearance_tier]}){' '}
                document
              </span>
            )}
            <span className="text-xs text-muted">
              {new Date(request.created_at).toLocaleString()}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 ml-4 shrink-0">
          <button
            onClick={() => onAction('approved')}
            disabled={processing}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-success bg-success/10 hover:bg-success/20 rounded-md transition-all cursor-pointer disabled:opacity-50"
            title="Approve"
          >
            <Check size={14} />
            Approve
          </button>
          <button
            onClick={() => onAction('denied')}
            disabled={processing}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-destructive bg-destructive/10 hover:bg-destructive/20 rounded-md transition-all cursor-pointer disabled:opacity-50"
            title="Deny"
          >
            <X size={14} />
            Deny
          </button>
        </div>
      </div>
    </div>
  )
}