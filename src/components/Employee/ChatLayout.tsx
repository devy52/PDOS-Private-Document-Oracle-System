import { useState, useRef, useEffect, useCallback } from 'react'
import { supabase } from '../../lib/supabase'
import {
  Send,
  Shield,
  LogOut,
  Lock,
  Bell,
  User,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  Search,
  X,
  Check,
  Inbox,
  ClipboardList,
  Plus,
} from 'lucide-react'
import type { ClearanceTier, UserRole, RestrictedSource } from '../../lib/types'
import { CLEARANCE_LABELS, CLEARANCE_SHORT_LABELS, STATUS_LABELS } from '../../lib/constants'
import ProfilePage from '../shared/ProfilePage'
import { Toaster, toast } from 'react-hot-toast'

interface ChatMessageSource {
  id: string
  project_name: string
  clearance_tier: string
}

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
  type?: 'answer' | 'blocked' | 'approved_notification' | 'no_results'
  documentName?: string
  documentId?: string
  requiredClearance?: ClearanceTier
  variant?: 'approved' | 'denied'
  sources?: ChatMessageSource[]
  restrictedSources?: RestrictedSource[]
}

interface Notification {
  id: string
  title: string
  message: string
  type: 'access_approved' | 'access_denied'
  read: boolean
  created_at: string
}

interface Props {
  user: {
    id: string
    email?: string
    name: string
    role: UserRole
    clearance_tier: ClearanceTier
    employee_id: string
    created_at: string
  }
  inline?: boolean
}

interface DocOption {
  id: string
  project_name: string
  clearance_tier: string
}

// --------------------------------------------------------------------------
// Helper functions — rendering
// --------------------------------------------------------------------------

/** Render inline content: bold **text**, citation markers [N], and plain text */
function renderInlineContent(text: string, sources?: ChatMessageSource[], keyPrefix = '') {
  // First split by **bold** markers
  const boldParts = text.split(/(\*\*[^*]+\*\*)/g)
  return boldParts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={`${keyPrefix}b${i}`} className="font-semibold">{part.slice(2, -2)}</strong>
    }
    // Handle citation markers within non-bold text
    return renderCitationMarkers(part, sources, `${keyPrefix}c${i}`)
  })
}

/** Split text by [N] patterns and render as superscript badges */
function renderCitationMarkers(text: string, sources: ChatMessageSource[] | undefined, key: string) {
  const parts = text.split(/[[【](\d+)[\]】]/g)
  if (parts.length <= 1) return <span key={key}>{text}</span>

  const elements: React.ReactNode[] = []
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) {
      if (parts[i]) elements.push(<span key={`${key}-t${i}`}>{parts[i]}</span>)
    } else {
      const num = parseInt(parts[i])
      const source = sources && sources[num - 1]
      elements.push(
        <sup key={`${key}-s${i}`} className="leading-none">
          <span
            className="inline-flex items-center justify-center w-4 h-4 text-[10px] font-bold rounded-sm bg-secondary/20 text-secondary cursor-help transition-colors hover:bg-secondary/30"
            title={source?.project_name || `Source ${num}`}
          >
            {num}
          </span>
        </sup>
      )
    }
  }
  return <span key={key}>{elements}</span>
}

/** Render a full message body: handles bullet lists, bold, and citations */
function renderMessageContent(text: string, sources?: ChatMessageSource[]) {
  const lines = text.split('\n')
  const elements: React.ReactNode[] = []
  let inList = false
  let listItems: React.ReactNode[] = []
  let listKey = 0

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()

    // Check for bullet list items
    const bulletMatch = trimmed.match(/^[-*]\s+(.*)/)

    if (bulletMatch) {
      if (!inList) {
        inList = true
        listItems = []
        listKey++
      }
      listItems.push(
        <li key={i} className="text-sm text-foreground leading-relaxed">
          {renderInlineContent(bulletMatch[1], sources, `li-${i}-`)}
        </li>
      )
    } else {
      if (inList) {
        elements.push(
          <ul key={`list-${listKey}`} className="list-disc pl-5 space-y-1 my-2 text-sm">
            {listItems}
          </ul>
        )
        inList = false
      }
      if (trimmed === '') {
        elements.push(<div key={`br-${i}`} className="h-2" />)
      } else {
        elements.push(
          <div key={i} className="text-sm text-foreground leading-relaxed">
            {renderInlineContent(line, sources, `p-${i}-`)}
          </div>
        )
      }
    }
  }

  if (inList) {
    elements.push(
      <ul key={`list-${listKey}`} className="list-disc pl-5 space-y-1 my-2 text-sm">
        {listItems}
      </ul>
    )
  }

  return elements
}

/** Render a compact numbered reference list below an answer */
function renderReferences(sources: ChatMessageSource[] | undefined) {
  if (!sources || !Array.isArray(sources) || sources.length === 0) return null

  return (
    <div className="mt-3 pt-3 border-t border-border/50">
      <p className="text-[11px] font-medium text-muted mb-1.5 uppercase tracking-wider">Sources</p>
      <ol className="space-y-0.5">
        {sources.map((s, i) => (
          <li key={s.id} className="text-xs text-muted flex gap-1.5">
            <span className="text-muted/50 shrink-0 font-mono text-[10px]">[{i + 1}]</span>
            <span className="truncate">{s.project_name}</span>
            <span className="text-muted/30 shrink-0 text-[10px]">
              ({s.clearance_tier})
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function formatTime(d: Date) {
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

/** Safely parse sources from DB — handles both JSON strings (legacy) and parsed arrays */
function parseSources(raw: unknown): ChatMessageSource[] | undefined {
  if (!raw) return undefined
  if (Array.isArray(raw)) return raw as ChatMessageSource[]
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? (parsed as ChatMessageSource[]) : undefined
    } catch {
      return undefined
    }
  }
  return undefined
}

function formatDate(d: string) {
  return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

const CLEARANCE_ORDER: Record<string, number> = {
  all_staff: 0,
  management: 1,
  executive: 2,
}

type EmployeeTab = 'chat' | 'profile' | 'requests'

// --------------------------------------------------------------------------
// Sidebar navigation config
// --------------------------------------------------------------------------
function buildSidebarTabs(userRole: UserRole, clearanceTier: ClearanceTier): { key: EmployeeTab; label: string; icon: React.ElementType }[] {
  const tabs: { key: EmployeeTab; label: string; icon: React.ElementType }[] = [
    { key: 'chat', label: 'Chat', icon: MessageSquare },
  ]

  // Admin / L2 users have full clearance — no need for access requests
  if (userRole !== 'hr_admin' && clearanceTier !== 'executive') {
    tabs.push({ key: 'requests', label: 'My Requests', icon: ClipboardList })
  }

  tabs.push({ key: 'profile', label: 'Profile', icon: User })

  return tabs
}

export default function ChatLayout({ user, inline }: Props) {
  // ---- Tab state ----
  const [activeTab, setActiveTab] = useState<EmployeeTab>('chat')

  // ---- Chat state ----
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [chatInitialized, setChatInitialized] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const [userScrolledUp, setUserScrolledUp] = useState(false)
  const [showScrollButtons, setShowScrollButtons] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // ---- Document dropdown state ----
  const [documents, setDocuments] = useState<DocOption[]>([])
  const [selectedDoc, setSelectedDoc] = useState<DocOption | null>(null)
  const [docSearch, setDocSearch] = useState('')
  const [showDocDropdown, setShowDocDropdown] = useState(false)
  const docSearchRef = useRef<HTMLInputElement>(null)

  // ---- Notification state ----
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [showNotifications, setShowNotifications] = useState(false)
  const notifRef = useRef<HTMLDivElement>(null)


  // ================================================================
  // 1. INITIALIZE CHAT SESSION & LOAD HISTORY
  // ================================================================
  useEffect(() => {
    if (chatInitialized) return
    initChat()
  }, [])

  const initChat = async () => {
    try {
      const { data: existingSessions } = await supabase
        .from('chat_sessions')
        .select('id')
        .eq('employee_id', user.id)
        .order('updated_at', { ascending: false })
        .limit(1)

      let currentSessionId: string

      if (existingSessions && existingSessions.length > 0) {
        currentSessionId = existingSessions[0].id
      } else {
        const { data: newSession, error: createError } = await supabase
          .from('chat_sessions')
          .insert({ employee_id: user.id })
          .select('id')
          .single()

        if (createError) throw createError
        currentSessionId = newSession!.id
      }

      setSessionId(currentSessionId)

      const { data: oldMessages } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('session_id', currentSessionId)
        .order('created_at', { ascending: true })

      const loadedMessages: ChatMessage[] = []

      loadedMessages.push({
        id: 'welcome',
        role: 'assistant',
        content: `Welcome, ${user.name}. I'm PDOS, your document search assistant. Ask me anything about our company documents, and I'll find the relevant information for you.\n\nYour current clearance: **${CLEARANCE_LABELS[user.clearance_tier]} (${CLEARANCE_SHORT_LABELS[user.clearance_tier]})**`,
        timestamp: new Date(),
        type: 'answer',
      })

      if (oldMessages) {
        for (const msg of oldMessages) {
          loadedMessages.push({
            id: msg.id,
            role: msg.role as 'user' | 'assistant',
            content: msg.content,
            timestamp: new Date(msg.created_at),
            type: (msg.message_type as any) || undefined,
            documentName: msg.document_name || undefined,
            documentId: msg.document_id || undefined,
            requiredClearance: (msg.required_clearance as ClearanceTier) || undefined,
            variant: (msg.variant as any) || undefined,
            sources: parseSources(msg.sources),
          })
        }
      }

      setMessages(loadedMessages)
      setChatInitialized(true)
    } catch (err: any) {
      console.error('Failed to initialize chat:', err)
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          content: `Welcome, ${user.name}. I'm PDOS, your document search assistant. Ask me anything about our company documents, and I'll find the relevant information for you.\n\nYour current clearance: **${CLEARANCE_LABELS[user.clearance_tier]} (${CLEARANCE_SHORT_LABELS[user.clearance_tier]})**`,
          timestamp: new Date(),
          type: 'answer',
        },
      ])
      setChatInitialized(true)
    }
  }

  const saveMessage = useCallback(
    async (msg: ChatMessage) => {
      if (!sessionId || msg.id === 'welcome') return
      try {
        await supabase.from('chat_messages').insert({
          id: msg.id,
          session_id: sessionId,
          employee_id: user.id,
          role: msg.role,
          content: msg.content,
          message_type: msg.type || null,
          document_name: msg.documentName || null,
          document_id: msg.documentId || null,
          required_clearance: msg.requiredClearance || null,
          variant: msg.variant || null,
          sources: msg.sources ? JSON.stringify(msg.sources) : null,
        })
        await supabase
          .from('chat_sessions')
          .update({ updated_at: new Date().toISOString() })
          .eq('id', sessionId)
      } catch (err) {
        console.error('Failed to save message:', err)
      }
    },
    [sessionId, user.id]
  )

  // ================================================================
  // 2. LOAD DOCUMENTS FOR DROPDOWN
  // ================================================================
  useEffect(() => {
    loadAccessibleDocuments()
  }, [user.clearance_tier])

  const loadAccessibleDocuments = async () => {
    const userLevel = CLEARANCE_ORDER[user.clearance_tier] ?? 0
    const accessibleTiers = Object.entries(CLEARANCE_ORDER)
      .filter(([_, level]) => level <= userLevel)
      .map(([tier]) => tier)

    const { data } = await supabase
      .from('documents')
      .select('id, project_name, clearance_tier')
      .in('clearance_tier', accessibleTiers)
      .is('parent_doc_id', null)
      .order('project_name', { ascending: true })

    setDocuments(data || [])
  }

  const filteredDocs = docSearch.trim()
    ? documents.filter((d) =>
        d.project_name.toLowerCase().includes(docSearch.toLowerCase())
      )
    : documents

  // ================================================================
  // 3. LOAD NOTIFICATIONS
  // ================================================================
  useEffect(() => {
    loadNotifications()

    const channel = supabase
      .channel('employee-notifications')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        (payload) => {
          const notif = payload.new as any
          setNotifications((prev) => [
            {
              id: notif.id,
              title: notif.title,
              message: notif.message,
              type: notif.type as 'access_approved' | 'access_denied',
              read: notif.read,
              created_at: notif.created_at,
            },
            ...prev,
          ])
          toast(notif.title, {
            icon: notif.type === 'access_approved' ? '✅' : '❌',
            duration: 4000,
          })
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [user.id])

  const loadNotifications = async () => {
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(20)

    setNotifications((data || []) as Notification[])
  }

  const unreadCount = notifications.filter((n) => !n.read).length

  const markAsRead = async (notifId: string) => {
    await supabase
      .from('notifications')
      .update({ read: true })
      .eq('id', notifId)

    setNotifications((prev) =>
      prev.map((n) => (n.id === notifId ? { ...n, read: true } : n))
    )
  }

  const markAllAsRead = async () => {
    await supabase
      .from('notifications')
      .update({ read: true })
      .eq('user_id', user.id)
      .eq('read', false)

    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
  }

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setShowNotifications(false)
      }
    }
    if (showNotifications) {
      document.addEventListener('mousedown', handler)
    }
    return () => document.removeEventListener('mousedown', handler)
  }, [showNotifications])

  // ================================================================
  // 4. REALTIME ACCESS REQUEST UPDATES
  // ================================================================
  useEffect(() => {
    const channel = supabase
      .channel('access-approvals')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'access_requests',
          filter: `employee_id=eq.${user.id}`,
        },
        (payload) => {
          const newStatus = payload.new.status
          if (newStatus === 'approved') {
            toast.success('Your access request was approved! Re-run your query to see the results.', { duration: 5000 })
            setMessages((prev) => [
              ...prev,
              {
                id: `notification-${payload.new.id}`,
                role: 'assistant',
                content: `Access approved! You can now re-run your query to see the results.`,
                timestamp: new Date(),
                type: 'approved_notification',
                variant: 'approved',
              },
            ])
          } else if (newStatus === 'denied') {
            toast.error('Your access request was denied.', { duration: 5000 })
            setMessages((prev) => [
              ...prev,
              {
                id: `notification-${payload.new.id}`,
                role: 'assistant',
                content: `Access denied. Your request was not approved.`,
                timestamp: new Date(),
                type: 'approved_notification',
                variant: 'denied',
              },
            ])
          } else if (newStatus === 'revoked') {
            toast.error('Your access has been revoked by an administrator.', { duration: 5000 })
            setMessages((prev) => [
              ...prev,
              {
                id: `notification-${payload.new.id}`,
                role: 'assistant',
                content: `Access revoked. Your permission to view the document has been removed.`,
                timestamp: new Date(),
                type: 'approved_notification',
                variant: 'denied',
              },
            ])
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [user.id])

  // ================================================================
  // 5. AUTO-SCROLL & SCROLL-TO BUTTONS
  // ================================================================

  // Auto-scroll — only when user is near bottom or just sent a message
  useEffect(() => {
    const container = messagesContainerRef.current
    const lastMessage = messages[messages.length - 1]

    if (lastMessage?.role === 'user') {
      //messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
      container?.scrollTo({ top: container.scrollHeight, behavior: 'smooth' })
      setUserScrolledUp(false)
      return
    }

    if (container && !userScrolledUp) {
      const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight
      if (distanceFromBottom < 100) {
        //messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
        container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' })
      }
    }
  }, [messages, loading])

  // Track scroll position to show/hide scroll-to buttons
  const handleScroll = useCallback(() => {
    const container = messagesContainerRef.current
    if (!container || messages.length === 0) return

    const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight
    const isNearBottom = distanceFromBottom < 100

    setShowScrollButtons(messages.length > 2 && !isNearBottom)

    if (isNearBottom) {
      setUserScrolledUp(false)
    }
  }, [messages.length])

  const scrollToFirst = useCallback(() => {
    const container = messagesContainerRef.current
    if (!container || messages.length === 0) return
    container.scrollTo({ top: 0, behavior: 'smooth' })
    setUserScrolledUp(true)
  }, [messages.length])

  const scrollToLast = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    setUserScrolledUp(false)
  }, [])

  // ================================================================
  // 6. SEND MESSAGE
  // ================================================================
  const handleSend = async () => {
    const query = input.trim()
    if (!query || loading) return

    setInput('')
    inputRef.current?.focus()
    setLoading(true)

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: query,
      timestamp: new Date(),
    }
    setMessages((prev) => [...prev, userMsg])
    saveMessage(userMsg)

    try {
      const body: any = { query }
      if (selectedDoc) {
        body.document_id = selectedDoc.id
      }

      const { data, error } = await supabase.functions.invoke('search-documents', { body })

      if (error) {
        throw new Error(error.message)
      }

      if (data?.type === 'no_results') {
        const assistantMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: 'No document info found.',
          timestamp: new Date(),
          type: 'no_results',
        }
        setMessages((prev) => [...prev, assistantMsg])
        saveMessage(assistantMsg)
      } else if (data?.type === 'access_required') {
        // Only blocked info found — show request access card
        const restrictedSources: RestrictedSource[] = data.restricted_sources || []
        const assistantMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: data.message || 'The information you\'re looking for requires higher clearance.',
          timestamp: new Date(),
          type: 'blocked',
          restrictedSources,
        }
        setMessages((prev) => [...prev, assistantMsg])
        saveMessage(assistantMsg)
      } else if (data?.type === 'answer' && data?.answer) {
        const assistantMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: data.answer,
          timestamp: new Date(),
          type: 'answer',
          sources: data.sources || [],
          restrictedSources: data.restricted_sources || undefined,
        }
        setMessages((prev) => [...prev, assistantMsg])
        saveMessage(assistantMsg)
      } else {
        const assistantMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: 'No document info found.',
          timestamp: new Date(),
          type: 'no_results',
        }
        setMessages((prev) => [...prev, assistantMsg])
        saveMessage(assistantMsg)
      }
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: `Sorry, I encountered an error: ${err.message || 'Please try again.'}`,
        timestamp: new Date(),
        type: 'answer',
      }
      setMessages((prev) => [...prev, errorMsg])
      saveMessage(errorMsg)
    } finally {
      setLoading(false)
    }
  }

  const handleRequestAccess = async (documentId: string, documentName: string) => {
    const { error } = await supabase.functions.invoke('request-access', {
      body: {
        document_id: documentId,
        employee_id: user.id,
        query_text:
          messages
            .filter((m) => m.role === 'user')
            .slice(-1)[0]?.content || '',
      },
    })

    if (error) {
      toast.error('Failed to submit access request.')
      return
    }

    toast.success('Access request submitted! An administrator will review your request.', { duration: 4000 })

    const assistantMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: `Access request for "${documentName}" has been submitted. You'll be notified when an administrator reviews it.`,
      timestamp: new Date(),
      type: 'answer',
    }
    setMessages((prev) => [...prev, assistantMsg])
    saveMessage(assistantMsg)
  }

  const handleNewChat = async () => {
    try {
      const { data: newSession, error: createError } = await supabase
        .from('chat_sessions')
        .insert({ employee_id: user.id })
        .select('id')
        .single()
      if (createError) throw createError
      setSessionId(newSession!.id)
      setSelectedDoc(null)
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          content: `Welcome, ${user.name}. I'm PDOS, your document search assistant. Ask me anything about our company documents, and I'll find the relevant information for you.\n\nYour current clearance: **${CLEARANCE_LABELS[user.clearance_tier]} (${CLEARANCE_SHORT_LABELS[user.clearance_tier]})**`,
          timestamp: new Date(),
          type: 'answer',
        },
      ])
      toast.success('Started a new chat session')
    } catch (err: any) {
      toast.error('Failed to create new chat session.')
    }
  }

  const handleSignOut = async () => {
    await supabase.auth.signOut()
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto'
      inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 120)}px`
    }
  }, [input])

  useEffect(() => {
    if (showDocDropdown && docSearchRef.current) {
      docSearchRef.current.focus()
    }
  }, [showDocDropdown])
  // ================================================================
  // RENDER
  // ================================================================

  // Inline mode: just the chat panel (no sidebar, no tabs, no profile/requests)
  if (inline) {
    return (
      <div className="flex-1 flex flex-col overflow-hidden">
        <Toaster
          position="top-right"
          toastOptions={{
            style: {
              background: '#1A1D27',
              color: '#E8EDF2',
              border: '1px solid #2D3042',
              borderRadius: '8px',
              fontSize: '13px',
            },
          }}
        />
        {/* ── Document Filter Bar ── */}
        <div className="shrink-0 px-4 sm:px-6 pt-4 pb-0 flex items-center gap-2">
          <div className="flex-1 relative">
            <button
              onClick={() => setShowDocDropdown(!showDocDropdown)}
              className="w-full flex items-center gap-2 px-3 py-1.5 bg-surface border border-border rounded-lg text-xs text-muted hover:text-foreground hover:border-secondary/40 transition-all cursor-pointer"
            >
              <MessageSquare size={13} />
              <span className="flex-1 text-left truncate">
                {selectedDoc
                  ? `Filtered: ${selectedDoc.project_name}`
                  : 'All documents (matching your clearance)'}
              </span>
              <ChevronDown size={12} className={`transition-transform ${showDocDropdown ? 'rotate-180' : ''}`} />
            </button>

            {showDocDropdown && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setShowDocDropdown(false)} />
                <div className="absolute top-full left-0 right-0 mt-1 bg-surface border border-border rounded-lg shadow-lg z-20 animate-fade-in max-h-64 flex flex-col">
                  <div className="relative p-2 border-b border-border">
                    <Search size={13} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
                    <input
                      ref={docSearchRef}
                      type="text"
                      value={docSearch}
                      onChange={(e) => setDocSearch(e.target.value)}
                      placeholder="Search documents…"
                      className="w-full bg-background border border-border rounded-md pl-7 pr-2 py-1.5 text-xs text-foreground placeholder:text-muted/60 outline-none focus:border-secondary/60 transition-all"
                    />
                  </div>
                  <div className="overflow-y-auto flex-1">
                    <button
                      onClick={() => {
                        setSelectedDoc(null)
                        setShowDocDropdown(false)
                        setDocSearch('')
                      }}
                      className={`w-full text-left px-3 py-2 text-xs transition-colors cursor-pointer ${
                        !selectedDoc
                          ? 'text-foreground bg-surface-low'
                          : 'text-muted hover:text-foreground hover:bg-surface-low'
                      }`}
                    >
                      <span className="font-medium">All Documents</span>
                      <span className="text-muted/60 ml-1">({documents.length} available)</span>
                    </button>
                    {filteredDocs.length === 0 ? (
                      <div className="px-3 py-4 text-center text-xs text-muted">
                        No documents found
                      </div>
                    ) : (
                      filteredDocs.map((doc) => (
                        <button
                          key={doc.id}
                          onClick={() => {
                            setSelectedDoc(doc)
                            setShowDocDropdown(false)
                            setDocSearch('')
                          }}
                          className={`w-full text-left px-3 py-2 text-xs transition-colors cursor-pointer ${
                            selectedDoc?.id === doc.id
                              ? 'text-foreground bg-surface-low'
                              : 'text-muted hover:text-foreground hover:bg-surface-low'
                          }`}
                        >
                          <span className="font-medium">{doc.project_name}</span>
                          <span className={`ml-2 ${CLEARANCE_LABELS[doc.clearance_tier] ? 'text-warning/60' : ''}`}>
                            ({CLEARANCE_SHORT_LABELS[doc.clearance_tier]})
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
          <button
            onClick={handleNewChat}
            className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-surface border border-border rounded-lg text-xs text-muted hover:text-foreground hover:border-secondary/40 transition-all cursor-pointer"
            title="Start a new chat session"
            aria-label="New Chat"
          >
            <Plus size={14} />
            <span className="hidden sm:inline">New Chat</span>
          </button>
        </div>

        {/* ── Chat Card ── */}
        <div className="flex-1 flex flex-col p-4 sm:p-6 overflow-hidden">
          <div className="flex-1 flex flex-col bg-surface border border-border rounded-lg overflow-hidden relative">
            {/* Messages */}
            <div
              ref={messagesContainerRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto px-4 py-5"
            >
              <div className="max-w-3xl mx-auto space-y-5">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${
                      msg.role === 'user' ? 'justify-end' : 'justify-start'
                    } animate-fade-in`}
                  >
                    {msg.role === 'assistant' && (
                      <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shrink-0 mt-0.5 mr-2.5">
                        <Shield size={15} className="text-accent" />
                      </div>
                    )}

                    <div
                      className={`max-w-[78%] sm:max-w-[70%] ${
                        msg.role === 'user'
                          ? 'bg-secondary/15 border border-secondary/25 rounded-xl rounded-br-sm px-4 py-2.5'
                          : msg.type === 'blocked'
                          ? 'bg-warning/10 border border-warning/30 rounded-xl px-4 py-3'
                          : msg.type === 'approved_notification'
                          ? msg.variant === 'denied'
                            ? 'bg-destructive/10 border border-destructive/30 rounded-xl px-4 py-3'
                            : 'bg-accent/10 border border-accent/30 rounded-xl px-4 py-3'
                          : msg.type === 'no_results'
                          ? 'bg-surface-low border border-border rounded-xl px-4 py-3'
                          : 'bg-surface-low border border-border rounded-xl rounded-bl-sm px-4 py-2.5'
                      }`}
                    >
                      <div className="whitespace-pre-wrap leading-relaxed">
                        {renderMessageContent(msg.content, msg.sources)}
                      </div>

                      {/* Reference list for answer messages with sources */}
                      {msg.type === 'answer' && Array.isArray(msg.sources) && msg.sources.length > 0 && (
                        renderReferences(msg.sources)
                      )}

                      {/* Restricted hint when answer also has blocked results above clearance */}
                      {msg.type === 'answer' && Array.isArray(msg.restrictedSources) && msg.restrictedSources.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-warning/20">
                          <div className="flex items-center gap-2 text-xs text-warning mb-2">
                            <Lock size={12} />
                            <span>
                              There's more information available but it requires higher clearance.
                            </span>
                          </div>
                          {msg.restrictedSources.map((rs) => (
                            <div key={rs.id} className="flex items-center gap-2 mt-1.5">
                              <span className="text-xs text-muted">{rs.project_name}</span>
                              <span className="text-[10px] text-warning/60">
                                {CLEARANCE_LABELS[rs.required_clearance]} ({CLEARANCE_SHORT_LABELS[rs.required_clearance]})
                              </span>
                            </div>
                          ))}
                          <button
                            onClick={() => handleRequestAccess(
                              msg.restrictedSources![0].id,
                              msg.restrictedSources![0].project_name
                            )}
                            className="mt-2 flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-warning bg-warning/10 hover:bg-warning/20 rounded-md transition-all cursor-pointer"
                          >
                            Request Access
                          </button>
                        </div>
                      )}

                      {/* Blocked card when only restricted results found */}
                      {msg.type === 'blocked' && Array.isArray(msg.restrictedSources) && msg.restrictedSources.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-warning/20">
                          <div className="flex items-center gap-2 text-xs text-warning mb-2">
                            <Lock size={12} />
                            <span>
                              The information you're looking for requires higher clearance.
                            </span>
                          </div>
                          {msg.restrictedSources.map((rs) => (
                            <div key={rs.id} className="flex items-center gap-2 mt-1.5">
                              <span className="text-xs text-muted">{rs.project_name}</span>
                              <span className="text-[10px] text-warning/60">
                                {CLEARANCE_LABELS[rs.required_clearance]} ({CLEARANCE_SHORT_LABELS[rs.required_clearance]})
                              </span>
                            </div>
                          ))}
                          <button
                            onClick={() => handleRequestAccess(
                              msg.restrictedSources![0].id,
                              msg.restrictedSources![0].project_name
                            )}
                            className="mt-2 flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-warning bg-warning/10 hover:bg-warning/20 rounded-md transition-all cursor-pointer"
                          >
                            Request Access
                          </button>
                        </div>
                      )}
                    </div>

                    {msg.id !== 'welcome' && (
                      <p
                        className={`text-[10px] text-muted/50 mt-1 ${
                          msg.role === 'user' ? 'text-right mr-1' : 'ml-1'
                        }`}
                      >
                        {formatTime(msg.timestamp)}
                      </p>
                    )}
                  </div>
                ))}

                {loading && (
                  <div className="flex justify-start animate-fade-in">
                    <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shrink-0 mr-2.5">
                      <Shield size={15} className="text-accent" />
                    </div>
                    <div className="bg-surface-low border border-border rounded-xl px-4 py-3">
                      <div className="flex items-center gap-2" role="status" aria-live="polite">
                        <div className="flex gap-1">
                          <span className="typing-dot" />
                          <span className="typing-dot" />
                          <span className="typing-dot" />
                        </div>
                        <span className="text-xs text-muted">Searching documents</span>
                        <span className="sr-only">PDOS is searching your documents</span>
                      </div>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Scroll-to buttons (floating on right side) */}
            {showScrollButtons && messages.length > 2 && (
              <div className="absolute right-4 top-4 flex flex-col gap-1 z-10">
                <button
                  onClick={scrollToFirst}
                  className="w-8 h-8 flex items-center justify-center bg-surface border border-border rounded-md text-muted hover:text-foreground hover:bg-surface-low shadow-md transition-all active:scale-95 cursor-pointer"
                  title="Go to first message"
                  aria-label="Scroll to first message"
                >
                  <ChevronUp size={14} />
                </button>
                <button
                  onClick={scrollToLast}
                  className="w-8 h-8 flex items-center justify-center bg-surface border border-border rounded-md text-muted hover:text-foreground hover:bg-surface-low shadow-md transition-all active:scale-95 cursor-pointer"
                  title="Go to latest message"
                  aria-label="Scroll to latest message"
                >
                  <ChevronDown size={14} />
                </button>
              </div>
            )}

            {/* Input bar */}
            <div className="shrink-0 border-t border-border p-4">
              <div className="max-w-3xl mx-auto space-y-2">
                <div className="flex items-end gap-2">
                  <textarea
                    ref={inputRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Ask a question about company documents…"
                    className="flex-1 resize-none min-h-[44px] max-h-[120px] bg-background border border-border rounded-lg px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted/60 outline-none focus:border-secondary/60 focus:ring-2 focus:ring-secondary/20 transition-all"
                    rows={1}
                    // disabled={loading}
                  />
                  <button
                    onClick={handleSend}
                    disabled={!input.trim()} // || loading}
                    className="h-[44px] w-[44px] flex items-center justify-center rounded-lg bg-accent text-background hover:bg-accent/90 active:scale-95 disabled:opacity-40 disabled:active:scale-100 transition-all cursor-pointer"
                    aria-label="Send message"
                  >
                    <Send size={16} />
                  </button>
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted/60">
                  <span>Enter to send · Shift+Enter for new line</span>
                  <span>{selectedDoc ? `Filtered: ${selectedDoc.project_name}` : 'All documents · filtered by clearance'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen bg-background">
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: '#1A1D27',
            color: '#E8EDF2',
            border: '1px solid #2D3042',
            borderRadius: '8px',
            fontSize: '13px',
          },
        }}
      />

      {/* ================================================================ */}
      {/* Sidebar — left side, matching HRLayout                          */}
      {/* ================================================================ */}
      <aside className="w-64 bg-surface flex flex-col border-r border-border shrink-0">
        {/* Brand */}
        <div className="h-16 flex items-center gap-3 px-5 border-b border-border">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Shield size={16} className="text-accent" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-foreground font-heading">
              PDOS
            </h1>
            <p className="text-[11px] text-muted">
              {CLEARANCE_SHORT_LABELS[user.clearance_tier]}
            </p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-3 space-y-0.5 px-2 overflow-y-auto">
          {buildSidebarTabs(user.role, user.clearance_tier).map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.key
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-md transition-all cursor-pointer ${
                  isActive
                    ? 'bg-surface-low text-foreground border-l-[3px] border-secondary'
                    : 'text-muted hover:text-foreground hover:bg-surface-low border-l-[3px] border-transparent'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                <Icon size={16} />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </nav>

        {/* User section at bottom */}
        <div className="p-4 border-t border-border">
          {/* Notifications */}
          <div className="relative mb-3" ref={notifRef}>
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              className="w-full flex items-center gap-3 px-3 py-2 text-sm text-muted hover:text-foreground hover:bg-surface-low rounded-md transition-all cursor-pointer"
              aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
            >
              <div className="relative">
                <Bell size={16} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 flex items-center justify-center min-w-[14px] h-3.5 px-1 text-[9px] font-bold text-background bg-destructive rounded-full leading-none">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </div>
              <span>Notifications</span>
            </button>

            {showNotifications && (
              <div className="absolute left-0 bottom-full mb-2 w-80 bg-surface border border-border rounded-lg shadow-lg z-50 animate-fade-in max-h-96 flex flex-col">
                <div className="flex items-center justify-between px-4 py-3 border-b border-border shrink-0">
                  <span className="text-sm font-semibold text-foreground">Notifications</span>
                  {unreadCount > 0 && (
                    <button
                      onClick={markAllAsRead}
                      className="text-xs text-secondary hover:text-secondary/80 transition-colors cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="overflow-y-auto flex-1">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-muted text-sm">
                      No notifications yet
                    </div>
                  ) : (
                    notifications.map((notif) => (
                      <button
                        key={notif.id}
                        onClick={() => markAsRead(notif.id)}
                        className={`w-full text-left px-4 py-3 border-b border-border/50 last:border-0 hover:bg-surface-low transition-all cursor-pointer ${
                          !notif.read ? 'bg-surface-low/40' : ''
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <div
                            className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                              notif.type === 'access_approved'
                                ? 'bg-success/20 text-success'
                                : 'bg-destructive/20 text-destructive'
                            }`}
                          >
                            {notif.type === 'access_approved' ? (
                              <Check size={12} />
                            ) : (
                              <X size={12} />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-foreground">
                              {notif.title}
                            </p>
                            <p className="text-xs text-muted mt-0.5 line-clamp-2">
                              {notif.message}
                            </p>
                            <p className="text-[10px] text-muted/50 mt-1">
                              {formatDate(notif.created_at)}
                            </p>
                          </div>
                          {!notif.read && (
                            <span className="w-2 h-2 rounded-full bg-secondary shrink-0 mt-1.5" />
                          )}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* User info */}
          <button
            onClick={() => setActiveTab('profile')}
            className="flex items-center gap-3 mb-3 w-full text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-full bg-surface-low flex items-center justify-center">
              <User size={16} className="text-muted" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">
                {user.name}
              </p>
              <p className="text-[11px] text-muted">{user.employee_id}</p>
            </div>
          </button>

          {/* Sign Out */}
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-muted hover:text-destructive hover:bg-destructive/10 rounded-md transition-all cursor-pointer"
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* ================================================================ */}
      {/* Main Content                                                     */}
      {/* ================================================================ */}
      <main className="flex-1 flex flex-col overflow-hidden">

        {/* === CHAT TAB === */}
        {activeTab === 'chat' && (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* ── Document Filter Bar ── */}
            <div className="shrink-0 px-4 sm:px-6 pt-4 pb-0 flex items-center gap-2">
              <div className="flex-1 relative">
                <button
                  onClick={() => setShowDocDropdown(!showDocDropdown)}
                  className="w-full flex items-center gap-2 px-3 py-1.5 bg-surface border border-border rounded-lg text-xs text-muted hover:text-foreground hover:border-secondary/40 transition-all cursor-pointer"
                >
                  <MessageSquare size={13} />
                  <span className="flex-1 text-left truncate">
                    {selectedDoc
                      ? `Filtered: ${selectedDoc.project_name}`
                      : 'All documents (matching your clearance)'}
                  </span>
                  <ChevronDown size={12} className={`transition-transform ${showDocDropdown ? 'rotate-180' : ''}`} />
                </button>

                {showDocDropdown && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setShowDocDropdown(false)} />
                    <div className="absolute top-full left-0 right-0 mt-1 bg-surface border border-border rounded-lg shadow-lg z-20 animate-fade-in max-h-64 flex flex-col">
                      <div className="relative p-2 border-b border-border">
                        <Search size={13} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted pointer-events-none" />
                        <input
                          ref={docSearchRef}
                          type="text"
                          value={docSearch}
                          onChange={(e) => setDocSearch(e.target.value)}
                          placeholder="Search documents…"
                          className="w-full bg-background border border-border rounded-md pl-7 pr-2 py-1.5 text-xs text-foreground placeholder:text-muted/60 outline-none focus:border-secondary/60 transition-all"
                        />
                      </div>
                      <div className="overflow-y-auto flex-1">
                        <button
                          onClick={() => {
                            setSelectedDoc(null)
                            setShowDocDropdown(false)
                            setDocSearch('')
                          }}
                          className={`w-full text-left px-3 py-2 text-xs transition-colors cursor-pointer ${
                            !selectedDoc
                              ? 'text-foreground bg-surface-low'
                              : 'text-muted hover:text-foreground hover:bg-surface-low'
                          }`}
                        >
                          <span className="font-medium">All Documents</span>
                          <span className="text-muted/60 ml-1">({documents.length} available)</span>
                        </button>
                        {filteredDocs.length === 0 ? (
                          <div className="px-3 py-4 text-center text-xs text-muted">
                            No documents found
                          </div>
                        ) : (
                          filteredDocs.map((doc) => (
                            <button
                              key={doc.id}
                              onClick={() => {
                                setSelectedDoc(doc)
                                setShowDocDropdown(false)
                                setDocSearch('')
                              }}
                              className={`w-full text-left px-3 py-2 text-xs transition-colors cursor-pointer ${
                                selectedDoc?.id === doc.id
                                  ? 'text-foreground bg-surface-low'
                                  : 'text-muted hover:text-foreground hover:bg-surface-low'
                              }`}
                            >
                              <span className="font-medium">{doc.project_name}</span>
                              <span className={`ml-2 ${CLEARANCE_LABELS[doc.clearance_tier] ? 'text-warning/60' : ''}`}>
                                ({CLEARANCE_SHORT_LABELS[doc.clearance_tier]})
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>
              <button
                onClick={handleNewChat}
                className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-surface border border-border rounded-lg text-xs text-muted hover:text-foreground hover:border-secondary/40 transition-all cursor-pointer"
                title="Start a new chat session"
                aria-label="New Chat"
              >
                <Plus size={14} />
                <span className="hidden sm:inline">New Chat</span>
              </button>
            </div>

            {/* ── Chat Card ── */}
            <div className="flex-1 flex flex-col p-4 sm:p-6 overflow-hidden">
              <div className="flex-1 flex flex-col bg-surface border border-border rounded-lg overflow-hidden relative">
                {/* Messages */}
                <div
                  ref={messagesContainerRef}
                  onScroll={handleScroll}
                  className="flex-1 overflow-y-auto px-4 py-5"
                >
                  <div className="max-w-3xl mx-auto space-y-5">
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`flex ${
                          msg.role === 'user' ? 'justify-end' : 'justify-start'
                        } animate-fade-in`}
                      >
                        {msg.role === 'assistant' && (
                          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shrink-0 mt-0.5 mr-2.5">
                            <Shield size={15} className="text-accent" />
                          </div>
                        )}

                        <div
                          className={`max-w-[78%] sm:max-w-[70%] ${
                            msg.role === 'user'
                              ? 'bg-secondary/15 border border-secondary/25 rounded-xl rounded-br-sm px-4 py-2.5'
                              : msg.type === 'blocked'
                              ? 'bg-warning/10 border border-warning/30 rounded-xl px-4 py-3'
                              : msg.type === 'approved_notification'
                              ? msg.variant === 'denied'
                                ? 'bg-destructive/10 border border-destructive/30 rounded-xl px-4 py-3'
                                : 'bg-accent/10 border border-accent/30 rounded-xl px-4 py-3'
                              : msg.type === 'no_results'
                              ? 'bg-surface-low border border-border rounded-xl px-4 py-3'
                              : 'bg-surface-low border border-border rounded-xl rounded-bl-sm px-4 py-2.5'
                          }`}
                        >
                          <div className="whitespace-pre-wrap leading-relaxed">
                            {renderMessageContent(msg.content, msg.sources)}
                          </div>

                          {msg.type === 'answer' && Array.isArray(msg.sources) && msg.sources.length > 0 && (
                            renderReferences(msg.sources)
                          )}

                          {/* Restricted hint when answer also has blocked results above clearance */}
                          {msg.type === 'answer' && Array.isArray(msg.restrictedSources) && msg.restrictedSources.length > 0 && (
                            <div className="mt-3 pt-3 border-t border-warning/20">
                              <div className="flex items-center gap-2 text-xs text-warning mb-2">
                                <Lock size={12} />
                                <span>
                                  There's more information available but it requires higher clearance.
                                </span>
                              </div>
                              {msg.restrictedSources.map((rs) => (
                                <div key={rs.id} className="flex items-center gap-2 mt-1.5">
                                  <span className="text-xs text-muted">{rs.project_name}</span>
                                  <span className="text-[10px] text-warning/60">
                                    {CLEARANCE_LABELS[rs.required_clearance]} ({CLEARANCE_SHORT_LABELS[rs.required_clearance]})
                                  </span>
                                </div>
                              ))}
                              <button
                                onClick={() => handleRequestAccess(
                                  msg.restrictedSources![0].id,
                                  msg.restrictedSources![0].project_name
                                )}
                                className="mt-2 flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-warning bg-warning/10 hover:bg-warning/20 rounded-md transition-all cursor-pointer"
                              >
                                Request Access
                              </button>
                            </div>
                          )}

                          {/* Blocked card when only restricted results found */}
                          {msg.type === 'blocked' && Array.isArray(msg.restrictedSources) && msg.restrictedSources.length > 0 && (
                            <div className="mt-3 pt-3 border-t border-warning/20">
                              <div className="flex items-center gap-2 text-xs text-warning mb-2">
                                <Lock size={12} />
                                <span>
                                  The information you're looking for requires higher clearance.
                                </span>
                              </div>
                              {msg.restrictedSources.map((rs) => (
                                <div key={rs.id} className="flex items-center gap-2 mt-1.5">
                                  <span className="text-xs text-muted">{rs.project_name}</span>
                                  <span className="text-[10px] text-warning/60">
                                    {CLEARANCE_LABELS[rs.required_clearance]} ({CLEARANCE_SHORT_LABELS[rs.required_clearance]})
                                  </span>
                                </div>
                              ))}
                              <button
                                onClick={() => handleRequestAccess(
                                  msg.restrictedSources![0].id,
                                  msg.restrictedSources![0].project_name
                                )}
                                className="mt-2 flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-warning bg-warning/10 hover:bg-warning/20 rounded-md transition-all cursor-pointer"
                              >
                                Request Access
                              </button>
                            </div>
                          )}
                        </div>

                        {msg.id !== 'welcome' && (
                          <p
                            className={`text-[10px] text-muted/50 mt-1 ${
                              msg.role === 'user' ? 'text-right mr-1' : 'ml-1'
                            }`}
                          >
                            {formatTime(msg.timestamp)}
                          </p>
                        )}
                      </div>
                    ))}

                    {loading && (
                      <div className="flex justify-start animate-fade-in">
                        <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shrink-0 mr-2.5">
                          <Shield size={15} className="text-accent" />
                        </div>
                        <div className="bg-surface-low border border-border rounded-xl px-4 py-3">
                          <div className="flex items-center gap-2" role="status" aria-live="polite">
                            <div className="flex gap-1">
                              <span className="typing-dot" />
                              <span className="typing-dot" />
                              <span className="typing-dot" />
                            </div>
                            <span className="text-xs text-muted">Searching documents</span>
                            <span className="sr-only">PDOS is searching your documents</span>
                          </div>
                        </div>
                      </div>
                    )}

                    <div ref={messagesEndRef} />
                  </div>
                </div>

                {/* Scroll-to buttons (floating on right side) */}
                {showScrollButtons && messages.length > 2 && (
                  <div className="absolute right-4 top-4 flex flex-col gap-1 z-10">
                    <button
                      onClick={scrollToFirst}
                      className="w-8 h-8 flex items-center justify-center bg-surface border border-border rounded-md text-muted hover:text-foreground hover:bg-surface-low shadow-md transition-all active:scale-95 cursor-pointer"
                      title="Go to first message"
                      aria-label="Scroll to first message"
                    >
                      <ChevronUp size={14} />
                    </button>
                    <button
                      onClick={scrollToLast}
                      className="w-8 h-8 flex items-center justify-center bg-surface border border-border rounded-md text-muted hover:text-foreground hover:bg-surface-low shadow-md transition-all active:scale-95 cursor-pointer"
                      title="Go to latest message"
                      aria-label="Scroll to latest message"
                    >
                      <ChevronDown size={14} />
                    </button>
                  </div>
                )}

                {/* Input bar */}
                <div className="shrink-0 border-t border-border p-4">
                  <div className="max-w-3xl mx-auto space-y-2">
                    <div className="flex items-end gap-2">
                      <textarea
                        ref={inputRef}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Ask a question about company documents…"
                        className="flex-1 resize-none min-h-[44px] max-h-[120px] bg-background border border-border rounded-lg px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted/60 outline-none focus:border-secondary/60 focus:ring-2 focus:ring-secondary/20 transition-all"
                        rows={1}
                        // disabled={loading}
                      />
                      <button
                        onClick={handleSend}
                        disabled={!input.trim()} // || loading}
                        className="h-[44px] w-[44px] flex items-center justify-center rounded-lg bg-accent text-background hover:bg-accent/90 active:scale-95 disabled:opacity-40 disabled:active:scale-100 transition-all cursor-pointer"
                        aria-label="Send message"
                      >
                        <Send size={16} />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-muted/60">
                      <span>Enter to send · Shift+Enter for new line</span>
                      <span>{selectedDoc ? `Filtered: ${selectedDoc.project_name}` : 'All documents · filtered by clearance'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* === PROFILE TAB === */}
        {activeTab === 'profile' && (
          <div className="flex-1 overflow-y-auto">
            <ProfilePage user={user} />
          </div>
        )}

        {/* === MY REQUESTS TAB === */}
        {activeTab === 'requests' && <MyRequestsPanel user={user} />}
      </main>
    </div>
  )
}

// ================================================================
// MY REQUESTS PANEL (standalone component)
// ================================================================

interface MyRequestItem {
  id: string
  documentName: string
  queryText: string
  status: string
  createdAt: string
}

function MyRequestsPanel({
  user,
}: {
  user: Props['user']
}) {
  const [requests, setRequests] = useState<MyRequestItem[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchMyRequests()
  }, [])

  const fetchMyRequests = async () => {
    const { data } = await supabase
      .from('access_requests')
      .select(`
        id,
        query_text,
        status,
        created_at,
        documents!access_requests_document_id_fkey (project_name)
      `)
      .eq('employee_id', user.id)
      .order('created_at', { ascending: false })

    if (data) {
      setRequests(
        data.map((r: any) => ({
          id: r.id,
          documentName: r.documents?.project_name || 'Unknown Document',
          queryText: r.query_text,
          status: r.status,
          createdAt: r.created_at,
        }))
      )
    }
    setLoading(false)
  }

  return (
    <div className="flex-1 flex flex-col">
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-3xl mx-auto">
          <div className="mb-6">
            <h2 className="text-xl font-semibold text-foreground font-heading">My Requests</h2>
            <p className="text-sm text-muted mt-1">
              Track access requests you've submitted to administrators
            </p>
          </div>

          {loading ? (
            <div className="animate-pulse space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 bg-surface-low rounded-lg" />
              ))}
            </div>
          ) : requests.length === 0 ? (
            <div className="bg-surface border border-border rounded-lg p-12 text-center">
              <Inbox size={32} className="mx-auto mb-3 text-muted opacity-40" />
              <p className="text-sm text-muted">No requests yet</p>
              <p className="text-xs text-muted mt-1">
                When you request access to a document, it will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="bg-surface border border-border rounded-lg p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-foreground">
                          {req.documentName}
                        </span>
                        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                          req.status === 'approved'
                            ? 'text-success bg-success/10'
                            : req.status === 'denied'
                            ? 'text-destructive bg-destructive/10'
                            : req.status === 'revoked'
                            ? 'text-warning bg-warning/10'
                            : 'text-muted bg-surface-low'
                        }`}>
                          {STATUS_LABELS[req.status]}
                        </span>
                      </div>
                      {req.queryText && (
                        <p className="text-xs text-muted mt-1.5 line-clamp-2">
                          <span className="text-muted/60">Query: </span>
                          &ldquo;{req.queryText}&rdquo;
                        </p>
                      )}
                      <p className="text-[10px] text-muted/50 mt-2">
                        {new Date(req.createdAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}