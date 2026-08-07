import { useState, useEffect } from "react";
import { ClipboardList, Search } from "lucide-react";
import { supabase } from "../../lib/supabase";
import type { AuditLogEntry } from "../../lib/types";

export default function AuditLog() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const fetchLogs = async () => {
    const { data } = await supabase
      .from("audit_log")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100);
    if (data) setLogs(data);
    setLoading(false);
  };

  useEffect(() => { fetchLogs(); }, []);

  const getActionColor = (action: string) => {
    switch (action) {
      case "approved": return "text-success";
      case "denied": return "text-destructive";
      case "requested": return "text-warning";
      default: return "text-muted";
    }
  };

  const filtered = logs.filter(l =>
    l.action.toLowerCase().includes(search.toLowerCase()) ||
    l.clearance_tier.toLowerCase().includes(search.toLowerCase()) ||
    l.employee_clearance.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6 max-w-5xl">
      <div className="mb-6">
        <h1 className="text-lg font-bold text-foreground flex items-center gap-2">
          <ClipboardList className="w-5 h-5 text-secondary" /> Audit Log
        </h1>
        <p className="text-sm text-muted mt-0.5">{logs.length} log entr{logs.length !== 1 ? "ies" : "y"}</p>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
        <input type="text" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search by action or clearance…"
          className="w-full max-w-xs pl-9 pr-3.5 py-2 bg-surface border border-border rounded-lg text-sm text-foreground placeholder:text-muted/50 focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-all" />
      </div>

      <div className="bg-surface border border-border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left px-4 py-3 text-muted font-medium">Action</th>
                <th className="text-left px-4 py-3 text-muted font-medium">Clearance</th>
                <th className="text-left px-4 py-3 text-muted font-medium">Employee Level</th>
                <th className="text-left px-4 py-3 text-muted font-medium">Performed By</th>
                <th className="text-left px-4 py-3 text-muted font-medium">Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-12 text-center text-muted">Loading…</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-12 text-center text-muted">No log entries yet. Audit records will appear here as actions are taken.</td></tr>
              ) : filtered.map((log, i) => (
                <tr key={log.id} className={`border-b border-border/50 ${i % 2 === 0 ? "bg-surface" : "bg-surface-low/30"}`}>
                  <td className="px-4 py-3">
                    <span className={`font-medium capitalize ${getActionColor(log.action)}`}>{log.action}</span>
                  </td>
                  <td className="px-4 py-3"><span className="text-xs text-muted">{log.clearance_tier || "—"}</span></td>
                  <td className="px-4 py-3 text-muted"><span className="text-xs">{log.employee_clearance || "—"}</span></td>
                  <td className="px-4 py-3 text-muted text-xs">{log.performed_by ? log.performed_by.slice(0, 8) + "…" : "—"}</td>
                  <td className="px-4 py-3 text-muted text-xs font-mono">{new Date(log.created_at).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}