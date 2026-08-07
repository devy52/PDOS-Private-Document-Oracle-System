import { useState, useEffect } from "react";
import { FileText, Plus, Search, ArrowUpDown } from "lucide-react";
import { supabase } from "../../lib/supabase";
import type { Document, ClearanceTier } from "../../lib/types";
import ClearanceBadge from "../shared/ClearanceBadge";
import Modal from "../shared/Modal";

const CHUNK_SIZE = 8000;

function chunkText(text: string): string[] {
  if (text.length <= CHUNK_SIZE) return [text];
  const chunks: string[] = [];
  const paragraphs = text.split(/\n\s*\n/);
  let current = "";
  for (const para of paragraphs) {
    if ((current + para).length > CHUNK_SIZE && current.length > 0) {
      chunks.push(current.trim());
      current = para;
    } else {
      current += (current ? "\n\n" : "") + para;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

export default function DocumentManagement() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState("");
  const [sortField, setSortField] = useState<"project_name" | "clearance_tier" | "created_at">("created_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [form, setForm] = useState({
    project_name: "", description: "", project_lead: "",
    members: "", budget: "", clearance_tier: "all_staff" as ClearanceTier,
  });

  const fetchDocuments = async () => {
    const { data } = await supabase
      .from("documents").select("*").is("parent_doc_id", null)
      .order(sortField, { ascending: sortDir === "asc" });
    if (data) setDocuments(data as Document[]);
    setLoading(false);
  };

  useEffect(() => { fetchDocuments(); }, [sortField, sortDir]);

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortField(field); setSortDir("asc"); }
  };

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError("");
    setAddLoading(true);
    if (!form.project_name.trim() || !pdfFile) {
      setAddError(!form.project_name.trim() ? "Project name is required." : "Please select a PDF file.");
      setAddLoading(false);
      return;
    }
    try {
      const pdfjsLib = await import("pdfjs-dist");
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url
      ).toString();
      const arrayBuffer = await pdfFile.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      let fullText = "";
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        fullText += content.items.map((item: any) => item.str).join(" ") + "\n\n";
      }
      if (!fullText.trim()) {
        setAddError("Could not extract text from the PDF. It may be a scanned document.");
        setAddLoading(false);
        return;
      }
      const chunks = chunkText(fullText.trim());
      const memberList = form.members.split(",").map(m => m.trim()).filter(Boolean);
      const { data: parentDoc, error: parentError } = await supabase.from("documents").insert({
        project_name: form.project_name.trim(), description: form.description.trim(),
        project_lead: form.project_lead.trim(), members: memberList,
        budget: form.budget.trim(), clearance_tier: form.clearance_tier,
        text_content: chunks[0], chunk_index: 0,
      }).select("id").single();
      if (parentError || !parentDoc) {
        setAddError("Failed to create document record.");
        setAddLoading(false);
        return;
      }
      if (chunks.length > 1) {
        const chunkRows = chunks.slice(1).map((text, i) => ({
          project_name: form.project_name.trim(), description: form.description.trim(),
          project_lead: form.project_lead.trim(), members: memberList,
          budget: form.budget.trim(), clearance_tier: form.clearance_tier,
          text_content: text, parent_doc_id: parentDoc.id, chunk_index: i + 1,
        }));
        await supabase.from("documents").insert(chunkRows);
      }
      await supabase.functions.invoke("embed-document", {
        body: { text: fullText.trim(), document_id: parentDoc.id },
      });
      setShowAdd(false);
      setForm({ project_name: "", description: "", project_lead: "", members: "", budget: "", clearance_tier: "all_staff" });
      setPdfFile(null);
      fetchDocuments();
    } catch (err: any) {
      setAddError(err.message || "Failed to process document.");
    }
    setAddLoading(false);
  };

  const filtered = documents.filter(d =>
    d.project_name.toLowerCase().includes(search.toLowerCase()) ||
    d.description.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-6 max-w-5xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-lg font-bold text-foreground flex items-center gap-2">
            <FileText className="w-5 h-5 text-secondary" /> Document Management
          </h1>
          <p className="text-sm text-muted mt-0.5">{documents.length} document{documents.length !== 1 ? "s" : ""}</p>
        </div>
        <button onClick={() => setShowAdd(true)}
          className="flex items-center gap-2 px-4 py-2 bg-accent text-background font-semibold rounded-lg text-sm hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer">
          <Plus className="w-4 h-4" /> Add Document
        </button>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
        <input type="text" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search documents…"
          className="w-full max-w-xs pl-9 pr-3.5 py-2 bg-surface border border-border rounded-lg text-sm text-foreground placeholder:text-muted/50 focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-all" />
      </div>

      <div className="bg-surface border border-border rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              <th onClick={() => toggleSort("project_name")}
                className="text-left px-4 py-3 text-muted font-medium cursor-pointer hover:text-foreground transition-colors">
                <div className="flex items-center gap-1">Document <ArrowUpDown className="w-3 h-3" /></div>
              </th>
              <th className="text-left px-4 py-3 text-muted font-medium">Description</th>
              <th className="text-left px-4 py-3 text-muted font-medium">Lead</th>
              <th onClick={() => toggleSort("clearance_tier")}
                className="text-left px-4 py-3 text-muted font-medium cursor-pointer hover:text-foreground transition-colors">
                <div className="flex items-center gap-1">Clearance <ArrowUpDown className="w-3 h-3" /></div>
              </th>
              <th className="text-left px-4 py-3 text-muted font-medium">Budget</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-12 text-center text-muted">Loading…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-12 text-center text-muted">No documents found. Upload a PDF to populate the knowledge base.</td></tr>
            ) : filtered.map((doc, i) => (
              <tr key={doc.id} className={`border-b border-border/50 ${i % 2 === 0 ? "bg-surface" : "bg-surface-low/30"}`}>
                <td className="px-4 py-3 font-medium text-foreground">{doc.project_name}</td>
                <td className="px-4 py-3 text-muted max-w-xs truncate">{doc.description || "—"}</td>
                <td className="px-4 py-3 text-muted">{doc.project_lead || "—"}</td>
                <td className="px-4 py-3"><ClearanceBadge tier={doc.clearance_tier} /></td>
                <td className="px-4 py-3 text-muted text-xs">{doc.budget || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={showAdd} onClose={() => setShowAdd(false)} title="Add Document">
        <form onSubmit={handleAddDocument} className="space-y-4">
          <div>
            <label className="block text-sm text-muted mb-1.5">Project Name *</label>
            <input type="text" value={form.project_name} onChange={e => setForm({ ...form, project_name: e.target.value })}
              placeholder="e.g. Employee Handbook"
              className="w-full px-3.5 py-2 bg-surface border border-border rounded-lg text-sm text-foreground placeholder:text-muted/50 focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-all" />
          </div>
          <div>
            <label className="block text-sm text-muted mb-1.5">Description</label>
            <textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
              rows={2} placeholder="Brief description"
              className="w-full px-3.5 py-2 bg-surface border border-border rounded-lg text-sm text-foreground placeholder:text-muted/50 focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-all resize-none" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm text-muted mb-1.5">Project Lead</label>
              <input type="text" value={form.project_lead} onChange={e => setForm({ ...form, project_lead: e.target.value })}
                placeholder="Name"
                className="w-full px-3.5 py-2 bg-surface border border-border rounded-lg text-sm text-foreground placeholder:text-muted/50 focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-all" />
            </div>
            <div>
              <label className="block text-sm text-muted mb-1.5">Budget</label>
              <input type="text" value={form.budget} onChange={e => setForm({ ...form, budget: e.target.value })}
                placeholder="e.g. ₹50,000"
                className="w-full px-3.5 py-2 bg-surface border border-border rounded-lg text-sm text-foreground placeholder:text-muted/50 focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-all" />
            </div>
          </div>
          <div>
            <label className="block text-sm text-muted mb-1.5">Members <span className="text-muted/60">(comma-separated)</span></label>
            <input type="text" value={form.members} onChange={e => setForm({ ...form, members: e.target.value })}
              placeholder="e.g. Priya Sharma, Alex Chen"
              className="w-full px-3.5 py-2 bg-surface border border-border rounded-lg text-sm text-foreground placeholder:text-muted/50 focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-all" />
          </div>
          <div>
            <label className="block text-sm text-muted mb-1.5">Clearance Tier</label>
            <select value={form.clearance_tier} onChange={e => setForm({ ...form, clearance_tier: e.target.value as ClearanceTier })}
              className="w-full px-3.5 py-2 bg-surface border border-border rounded-lg text-sm text-foreground focus:border-secondary outline-none">
              <option value="all_staff">All Staff</option>
              <option value="management">Management</option>
              <option value="executive">Executive</option>
            </select>
          </div>
          <div>
            <label className="block text-sm text-muted mb-1.5">PDF File *</label>
            <input type="file" accept=".pdf" onChange={e => setPdfFile(e.target.files?.[0] || null)}
              className="w-full text-sm text-muted file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-border file:text-xs file:font-medium file:bg-surface-low file:text-foreground hover:file:bg-surface-low/80 cursor-pointer" />
          </div>
          {addError && <p className="text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-md">{addError}</p>}
          <button type="submit" disabled={addLoading}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-accent text-background font-semibold rounded-lg text-sm hover:opacity-90 active:scale-[0.97] transition-all disabled:opacity-50 cursor-pointer">
            {addLoading ? <div className="w-4 h-4 border-2 border-background border-t-transparent rounded-full animate-spin" /> : <Plus className="w-4 h-4" />}
            {addLoading ? "Processing…" : "Add Document"}
          </button>
        </form>
      </Modal>
    </div>
  );
}