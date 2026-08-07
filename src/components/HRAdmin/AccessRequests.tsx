import { useState, useEffect } from "react";
import { Inbox, CheckCircle, XCircle, Search } from "lucide-react";
import { supabase } from "../../lib/supabase";
import type { AccessRequest } from "../../lib/types";
import ClearanceBadge from "../shared/ClearanceBadge";

export default function AccessRequests() {
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const fetchRequests = async () => {
    const { data } = await supabase
      .from("access_requests")
      .select("*, profiles!access_requests_employee_id_fkey(name, clearance_tier), documents!access_requests_document_id_fkey(project_name, clearance_tier)")
      .order("created_at", { ascending: false });
    if (data) setRequests(data as unknown as AccessRequest[]);
    setLoading(false);
  };

  useEffect(() => { fetchRequests(); }, []);

  const handleAction = async (requestId: string, action: "approved" | "denied") => {
    setProcessingId(requestId);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.functions.invoke("approve-access", {
      body: { request_id: requestId, action, reviewed_by: user.id },
    });
    fetchRequests();
    setProcessingId(null);
  };

  const filtered = requests.filter(r =>
    r.query_text.toLowerCase().includes(search.toLowerCase()) ||
    r.profiles?.name?.toLowerCase().includes(search.toLowerCase()) ||
    r.documents?.project_name?.toLowerCase().includes(search.toLowerCase())
  );

  const pending = filtered.filter(r => r.status === "pending");
  const history = filtered.filter(r => r.status !== "pending");

  return (
    <div className="p-6 max-w-5xl">
      <div className="mb-6">
        <h1 className="text-lg font-bold text-foreground flex items-center gap-2">
          <Inbox className="w-5 h-5 text-secondary" /> Access Requests
        </h1>
        <p className="text-sm text-muted mt-0.5">{pending.length} pending request{pending.length !== 1 ? "s" : ""}</p>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
        <input type="text" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search requests…"
          className="w-full max-w-xs pl-9 pr-3.5 py-2 bg-surface border border-border rounded-lg text-sm text-foreground placeholder:text-muted/50 focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-all" />
      </div>

      {loading ? (
        <div className="text-center py-12 text-muted">Loading…</div>
      ) : pending.length === 0 && history.length === 0 ? (
        <div className="text-center py-12 text-muted">No access requests yet. They'll appear here when employees request access to restricted documents.</div>
      ) : (
        <div className="space-y-6">
          {pending.length > 0 && (
            <div>
              <h2 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3">Pending</h2>
              <div className="space-y-2">
                {pending.map((req) => (
                  <div key={req.id} className="bg-surface border border-border rounded-lg p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium text-foreground text-sm">{req.profiles?.name || "Unknown"}</span>
                          {req.documents?.clearance_tier && (
                            <ClearanceBadge tier={req.documents.clearance_tier as any} />
                          )}
                        </div>
                        <p className="text-sm text-muted mb-1">
                          Requested access to <span className="text-foreground font-medium">{req.documents?.project_name || "a document"}</span>
                        </p>
                        <p className="text-xs text-muted/70 bg-surface-low rounded px-2 py-1.5 inline-block">"{req.query_text}"</p>
                        <p className="text-xs text-muted/50 mt-1">{new Date(req.created_at).toLocaleString()}</p>
                      </div>
                      <div className="flex gap-2 shrink-0">
                        <button onClick={() => handleAction(req.id, "approved")}
                          disabled={processingId === req.id}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-success/10 text-success rounded-lg text-xs font-medium hover:bg-success/20 active:scale-[0.97] transition-all disabled:opacity-50 cursor-pointer">
                          <CheckCircle className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button onClick={() => handleAction(req.id, "denied")}
                          disabled={processingId === req.id}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-destructive/10 text-destructive rounded-lg text-xs font-medium hover:bg-destructive/20 active:scale-[0.97] transition-all disabled:opacity-50 cursor-pointer">
                          <XCircle className="w-3.5 h-3.5" /> Deny
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {history.length > 0 && (
            <div>
              <h2 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3">History</h2>
              <div className="space-y-2">
                {history.map((req) => (
                  <div key={req.id} className="bg-surface border border-border rounded-lg p-4 opacity-70">
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-medium text-foreground text-sm">{req.profiles?.name || "Unknown"}</span>
                          <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${req.status === "approved" ? "text-success bg-success/10" : "text-destructive bg-destructive/10"}`}>
                            {req.status}
                          </span>
                        </div>
                        <p className="text-sm text-muted">{req.documents?.project_name || "Unknown document"}</p>
                        <p className="text-xs text-muted/50">{new Date(req.created_at).toLocaleString()}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}