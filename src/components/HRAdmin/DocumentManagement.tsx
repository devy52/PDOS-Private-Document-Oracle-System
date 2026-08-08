import { useState, useEffect, useRef } from 'react'
import { supabase } from '../../lib/supabase'
import Modal from '../shared/Modal'
import { FileText, Plus, RefreshCw } from 'lucide-react'
import { CLEARANCE_LABELS, CLEARANCE_SHORT_LABELS, CLEARANCE_COLORS } from '../../lib/constants'
import type { Document, ClearanceTier } from '../../lib/types'

interface Props {
  adminId: string
}

const TOKEN_THRESHOLD = 2000

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4)
}

function chunkText(text: string): string[] {
  const tokens = estimateTokens(text)
  if (tokens <= TOKEN_THRESHOLD) return [text]

  const chunks: string[] = []
  const paragraphs = text.split(/\n\s*\n/)
  let current = ''

  for (const para of paragraphs) {
    const candidate = current + (current ? '\n\n' : '') + para
    if (estimateTokens(candidate) > TOKEN_THRESHOLD && current) {
      chunks.push(current.trim())
      current = para
    } else {
      current = candidate
    }
  }

  if (current.trim()) {
    chunks.push(current.trim())
  }

  return chunks
}

export default function DocumentManagement({ adminId }: Props) {
  const [documents, setDocuments] = useState<Document[]>([])
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [addLoading, setAddLoading] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [reembedding, setReembedding] = useState(false)
  const [reembedResult, setReembedResult] = useState<{
    total: number
    succeeded: number
    failed: number
  } | null>(null)
  const [reembedError, setReembedError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [form, setForm] = useState({
    project_name: '',
    description: '',
    project_lead: '',
    members: '',
    budget: '',
    clearance_tier: 'all_staff' as ClearanceTier,
  })
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [extracting, setExtracting] = useState(false)

  useEffect(() => {
    fetchDocuments()
  }, [])

  const fetchDocuments = async () => {
    const { data, error } = await supabase
      .from('documents')
      .select('*')
      .is('parent_doc_id', null)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Error fetching documents:', error)
      return
    }
    setDocuments(data || [])
    setLoading(false)
  }

  const handleReembed = async () => {
    setReembedding(true)
    setReembedResult(null)
    setReembedError(null)

    try {
      const { data, error } = await supabase.functions.invoke('re-embed-documents')
      if (error) {
        throw new Error(error.message || 'Re-embedding failed')
      }
      setReembedResult({
        total: data.total ?? 0,
        succeeded: data.succeeded ?? 0,
        failed: data.failed ?? 0,
      })
      fetchDocuments()
    } catch (err: any) {
      setReembedError(err.message || 'Failed to re-embed documents')
    } finally {
      setReembedding(false)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      setSelectedFile(e.target.files[0])
    }
  }

  const extractPDFText = async (file: File): Promise<string> => {
    const arrayBuffer = await file.arrayBuffer()
    const pdfjsLib = await import('pdfjs-dist')

    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString()

    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise
    let text = ''

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i)
      const content = await page.getTextContent()
      const pageText = content.items.map((item: any) => item.str).join(' ')
      text += pageText + '\n\n'
    }

    return text.trim()
  }

  const handleAddDocument = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!selectedFile) {
      setAddError('Please select a PDF file')
      return
    }

    setAddLoading(true)
    setAddError(null)
    setExtracting(true)

    try {
      const extractedText = await extractPDFText(selectedFile)
      setExtracting(false)

      const chunks = chunkText(extractedText)
      const membersArray = form.members
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean)

      const parentDocId = chunks.length > 1 ? crypto.randomUUID() : undefined

      if (chunks.length > 1) {
        await supabase.from('documents').insert({
          id: parentDocId,
          project_name: form.project_name,
          description: form.description,
          project_lead: form.project_lead,
          members: membersArray,
          budget: form.budget,
          clearance_tier: form.clearance_tier,
          text_content: '',
          chunk_index: 0,
          parent_doc_id: null,
          created_by: adminId,
        })
      }

      for (let i = 0; i < chunks.length; i++) {
        const { data: chunkDoc, error: insertError } = await supabase
          .from('documents')
          .insert({
            project_name: form.project_name,
            description: form.description,
            project_lead: form.project_lead,
            members: membersArray,
            budget: form.budget,
            clearance_tier: form.clearance_tier,
            text_content: chunks[i],
            chunk_index: i,
            parent_doc_id: parentDocId || null,
            created_by: adminId,
          })
          .select('id')
          .single()

        if (insertError) {
          console.error('Error inserting chunk:', insertError)
          continue
        }

        await supabase.functions
          .invoke('embed-document', {
            body: { document_id: chunkDoc.id, text: chunks[i] },
          })
          .catch((err) => console.error('Embedding error:', err))
      }

      setForm({
        project_name: '',
        description: '',
        project_lead: '',
        members: '',
        budget: '',
        clearance_tier: 'all_staff',
      })
      setSelectedFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      setShowAdd(false)
      fetchDocuments()
    } catch (err: any) {
      setAddError(err.message || 'Failed to add document')
    } finally {
      setAddLoading(false)
      setExtracting(false)
    }
  }

  if (loading) {
    return <SkeletonLoader />
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-semibold text-foreground font-heading">
            Document Management
          </h2>
          <p className="text-sm text-muted mt-1">
            {documents.length} document{documents.length !== 1 ? 's' : ''}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleReembed}
            disabled={reembedding}
            className="btn-secondary flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {reembedding ? (
              <>
                <span className="inline-block w-4 h-4 border-2 border-foreground border-t-transparent rounded-full animate-spin" />
                Re-embedding…
              </>
            ) : (
              <>
                <RefreshCw size={16} />
                Re-embed all
              </>
            )}
          </button>
          <button
            onClick={() => setShowAdd(true)}
            className="btn-primary flex items-center gap-2 cursor-pointer"
          >
            <Plus size={16} />
            Add Document
          </button>
        </div>
      </div>

      {/* Document Table */}
      <div className="bg-surface border border-border rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                  Project Name
                </th>
                <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                  Lead
                </th>
                <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                  Clearance
                </th>
                <th className="text-left px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                  Budget
                </th>
                <th className="text-right px-4 py-3 text-muted font-medium text-xs uppercase tracking-wider">
                  Created
                </th>
              </tr>
            </thead>
            <tbody>
              {documents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-muted">
                    <FileText size={24} className="mx-auto mb-2 opacity-40" />
                    <p className="text-sm">No documents yet</p>
                    <p className="text-xs mt-1">
                      Upload a PDF document to get started
                    </p>
                  </td>
                </tr>
              ) : (
                documents.map((doc, i) => (
                  <tr
                    key={doc.id}
                    className={`border-b border-border last:border-0 ${
                      i % 2 === 1 ? 'bg-surface/50' : ''
                    }`}
                  >
                    <td className="px-4 py-3 text-foreground font-medium">
                      {doc.project_name}
                    </td>
                    <td className="px-4 py-3 text-muted">{doc.project_lead}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-medium ${
                          CLEARANCE_COLORS[doc.clearance_tier]
                        } px-2 py-0.5 rounded-full`}
                      >
                        {CLEARANCE_LABELS[doc.clearance_tier]} ({CLEARANCE_SHORT_LABELS[doc.clearance_tier]})
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted">{doc.budget}</td>
                    <td className="px-4 py-3 text-right text-muted text-xs">
                      {new Date(doc.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Re-embedding Status */}
      {reembedResult && (
        <div className="mt-4 px-4 py-3 bg-success/10 border border-success/20 rounded-lg text-sm text-success">
          {reembedResult.total === 0
            ? 'All documents are up to date.'
            : `Re-embedded ${reembedResult.succeeded} of ${reembedResult.total} documents${reembedResult.failed > 0 ? `, ${reembedResult.failed} failed` : ''}.`}
        </div>
      )}
      {reembedError && (
        <div className="mt-4 px-4 py-3 bg-destructive/10 border border-destructive/20 rounded-lg text-sm text-destructive">
          {reembedError}
        </div>
      )}

      {/* Add Document Modal */}
      <Modal
        isOpen={showAdd}
        onClose={() => {
          setShowAdd(false)
          setAddError(null)
          setSelectedFile(null)
        }}
        title="Add Document"
      >
        <form onSubmit={handleAddDocument} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-muted mb-1.5">
              Project Name
            </label>
            <input
              type="text"
              value={form.project_name}
              onChange={(e) =>
                setForm({ ...form, project_name: e.target.value })
              }
              className="input w-full"
              placeholder="e.g. Q4 Compensation Plan"
              required
              autoFocus
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-muted mb-1.5">
              Description
            </label>
            <textarea
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              className="input w-full resize-none"
              rows={2}
              placeholder="Brief description of the document"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-muted mb-1.5">
                Project Lead
              </label>
              <input
                type="text"
                value={form.project_lead}
                onChange={(e) =>
                  setForm({ ...form, project_lead: e.target.value })
                }
                className="input w-full"
                placeholder="Lead name"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-muted mb-1.5">
                Budget
              </label>
              <input
                type="text"
                value={form.budget}
                onChange={(e) => setForm({ ...form, budget: e.target.value })}
                className="input w-full"
                placeholder="e.g. ₹50L"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-muted mb-1.5">
              Members (comma-separated)
            </label>
            <input
              type="text"
              value={form.members}
              onChange={(e) => setForm({ ...form, members: e.target.value })}
              className="input w-full"
              placeholder="e.g. Alice, Bob, Carol"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-muted mb-1.5">
              Clearance Tier
            </label>
            <select
              value={form.clearance_tier}
              onChange={(e) =>
                setForm({
                  ...form,
                  clearance_tier: e.target.value as ClearanceTier,
                })
              }
              className="input w-full cursor-pointer"
            >
              <option value="all_staff">{CLEARANCE_LABELS.all_staff} ({CLEARANCE_SHORT_LABELS.all_staff})</option>
              <option value="management">{CLEARANCE_LABELS.management} ({CLEARANCE_SHORT_LABELS.management})</option>
              <option value="executive">{CLEARANCE_LABELS.executive} ({CLEARANCE_SHORT_LABELS.executive})</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-muted mb-1.5">
              PDF File
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf"
              onChange={handleFileChange}
              className="input w-full cursor-pointer file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-accent file:text-background file:cursor-pointer"
              required
            />
            {selectedFile && (
              <p className="text-xs text-muted mt-1.5">
                {selectedFile.name} ({Math.round(selectedFile.size / 1024)} KB)
              </p>
            )}
          </div>

          {(addError || extracting) && (
            <div
              className={`text-sm px-3 py-2 rounded-md ${
                extracting
                  ? 'bg-secondary/10 text-secondary'
                  : 'bg-destructive/10 text-destructive'
              }`}
            >
              {extracting
                ? 'Extracting text from PDF and generating embeddings…'
                : addError}
            </div>
          )}

          <button
            type="submit"
            disabled={addLoading}
            className="btn-primary w-full flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {addLoading ? (
              <span className="inline-block w-4 h-4 border-2 border-background border-t-transparent rounded-full animate-spin" />
            ) : (
              'Upload & Index Document'
            )}
          </button>
        </form>
      </Modal>
    </div>
  )
}

function SkeletonLoader() {
  return (
    <div className="animate-pulse">
      <div className="h-8 w-48 bg-surface-low rounded mb-6" />
      <div className="space-y-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-12 bg-surface-low rounded" />
        ))}
      </div>
    </div>
  )
}