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
  Search,
  X,
  Check,
  Calendar,
  KeyRound,
  AtSign,
  BadgeCheck,
  Inbox,
  ClipboardList,
  Plus,
} from 'lucide-react'
import type { ClearanceTier } from '../../lib/types'
import { CLEARANCE_LABELS, CLEARANCE_SHORT_LABELS, STATUS_LABELS } from '../../lib/constants'
import ClearanceBadge from '../shared/ClearanceBadge'
import ProfilePage from '../shared/ProfilePage'
import { Toaster, toast } from 'react-hot-toast'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
  type?: 'answer' | 'blocked' | 'approved_notification'
  documentName?: string
  documentId?: string
  requiredClearance?: ClearanceTier
  variant?: 'approved' | 'denied'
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
    role: string
    clearance_tier: ClearanceTier
    employee_id: string
    created_at: string
  }
}

interface DocOption {
  id: string
  project_name: string
  clearance_tier: string
}

// --------------------------------------------------------------------------
// Helper functions
// --------------------------------------------------------------------------
function renderInlineMarkdown(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong>
    }
    return <span key={i}>{part}</span>
  })
}

function formatTime(d: Date) {
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatDate(d: string) {
  return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

function getInitials(name: string) {
  return name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

function createWelcomeMessage(user: Props['user']): ChatMessage {
  return {
    id: 'welcome',
    role: 'assistant',
    content: `Welcome, ${user.name}. I'm PDOS, your document search assistant. Ask me anything about our company documents, and I'll find the relevant information for you.\n\nYour current clearance: **${CLEARANCE_LABELS[user.clearance_tier]} (${CLEARANCE_SHORT_LABELS[user.clearance_tier]})**`,
    timestamp: new Date(),
    type: 'answer',
  }
}

const CLEARANCE_ORDER: Record<string, number> = {
  all_staff: 0,
  management: 1,
  executive: 2,
}

type EmployeeTab = 'chat' | 'profile' | 'requests'

export default function ChatLayout({ user }: Props) {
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

  const initials = getInitials(user.name)

  // ================================================================
  // 1. INITIALIZE CHAT SESSION & LOAD HISTORY
  // ================================================================
  useEffect(() => {
    if (chatInitialized) return
    initChat()
  }, [])

  const initChat = async () => {
    try {
      // Find most recent session for this employee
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
        // Create new session
        const { data: newSession, error: createError } = await supabase
          .from('chat_sessions')
          .insert({ employee_id: user.id })
          .select('id')
          .single()

        if (createError) throw createError
        currentSessionId = newSession!.id
      }

      setSessionId(currentSessionId)

      // Load previous messages
      const { data: oldMessages } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('session_id', currentSessionId)
        .order('created_at', { ascending: true })

      const loadedMessages: ChatMessage[] = []

      // Add the welcome message first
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
          })
        }
      }

      setMessages(loadedMessages)
      setChatInitialized(true)
    } catch (err: any) {
      console.error('Failed to initialize chat:', err)
      // Fallback: just start with welcome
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

  // Save a message to the database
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
        })

        // Update session timestamp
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

    // Subscribe to new notifications in realtime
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
              type: notif.type,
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

    setNotifications(data || [])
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

  // Close notification dropdown on outside click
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
  // 4. REALTIME ACCESS REQUEST UPDATES (existing listener)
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

  // Auto-scroll — only when the user is near the bottom, or when they just sent a message
  useEffect(() => {
    const container = messagesContainerRef.current
    const lastMessage = messages[messages.length - 1]

    // Always scroll when the user just sent a message (they want to see it)
    if (lastMessage?.role === 'user') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
      return
    }

    // Otherwise, only scroll if the conversation is already near the bottom
    if (container) {
      const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight
      if (distanceFromBottom < 100) {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
      }
    }
  }, [messages, loading])

  // ================================================================
  // 5. SEND MESSAGE
  // ================================================================
  const handleSend = async () => {
    const query = input.trim()
    if (!query || loading) return

    setInput('')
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

      if (data?.type === 'access_required') {
        const assistantMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: data.message,
          timestamp: new Date(),
          type: 'blocked',
          documentName: data.document?.project_name,
          documentId: data.document?.id,
          requiredClearance: data.document?.required_clearance,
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
        }
        setMessages((prev) => [...prev, assistantMsg])
        saveMessage(assistantMsg)
      } else {
        const assistantMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: "I couldn't find any relevant information. Try rephrasing your question.",
          timestamp: new Date(),
          type: 'answer',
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

  const handleNewChat = () => {
    // Reset the conversation to just the welcome message (local state only)
    setMessages([createWelcomeMessage(user)])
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

  // Auto-resize textarea
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto'
      inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 120)}px`
    }
  }, [input])

  // Focus search input when dropdown opens
  useEffect(() => {
    if (showDocDropdown && docSearchRef.current) {
      docSearchRef.current.focus()
    }
  }, [showDocDropdown])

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

      {/* === CHAT TAB === */}
      {activeTab === 'chat' && (
        <div className="flex-1 flex flex-col">
          {/* ── Header ── */}
          <header className="h-16 border-b border-border flex items-center justify-between px-4 sm:px-6 shrink-0 bg-surface/60 backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
                <Shield size={16} className="text-accent" />
              </div>
              <div>
                <h1 className="text-sm font-semibold text-foreground font-heading">
                  PDOS
                </h1>
                <p className="text-[11px] text-muted">
                  {selectedDoc ? `Searching: ${selectedDoc.project_name}` : 'Document Search'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* New Chat Button */}
              <button
                onClick={handleNewChat}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-foreground bg-surface border border-border rounded-md hover:bg-surface-low hover:border-secondary/40 active:scale-95 transition-all cursor-pointer"
                title="Start a new chat"
                aria-label="Start a new chat"
              >
                <Plus size={14} />
                New Chat
              </button>

              {/* Notifications Bell */}
              <div className="relative" ref={notifRef}>
                <button
                  onClick={() => setShowNotifications(!showNotifications)}
                  className="relative p-2 text-muted hover:text-foreground hover:bg-surface-low rounded-md transition-all cursor-pointer"
                  aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
                >
                  <Bell size={16} />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[16px] h-4 px-1 text-[10px] font-bold text-background bg-destructive rounded-full leading-none">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {/* Notification Dropdown */}
                {showNotifications && (
                  <div className="absolute right-0 top-full mt-2 w-80 bg-surface border border-border rounded-lg shadow-lg z-50 animate-fade-in max-h-96 flex flex-col">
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

              {/* My Requests Button */}
              <button
                onClick={() => setActiveTab('requests')}
                className="p-2 text-muted hover:text-foreground hover:bg-surface-low rounded-md transition-all cursor-pointer"
                title="My Requests"
                aria-label="My Requests"
              >
                <ClipboardList size={16} />
              </button>

              {/* Profile Button */}
              <button
                onClick={() => setActiveTab('profile')}
                className="p-2 text-muted hover:text-foreground hover:bg-surface-low rounded-md transition-all cursor-pointer"
                title="Profile"
                aria-label="Profile"
              >
                <User size={16} />
              </button>

              {/* Sign Out */}
              <button
                onClick={handleSignOut}
                className="p-2 text-muted hover:text-destructive hover:bg-destructive/10 rounded-md transition-all cursor-pointer"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut size={16} />
              </button>
            </div>
          </header>

          {/* ── Document Filter Bar ── */}
          <div className="px-4 sm:px-6 pt-3 pb-0 shrink-0">
            <div className="max-w-3xl mx-auto">
              <div className="relative">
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
            </div>
          </div>

          {/* ── Chat Card ── */}
          <div className="flex-1 flex flex-col p-4 sm:p-6 overflow-hidden">
            <div className="flex-1 flex flex-col bg-surface border border-border rounded-lg overflow-hidden">
              {/* Messages */}
              <div ref={messagesContainerRef} className="flex-1 overflow-y-auto px-4 py-5">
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
                            : 'bg-surface-low border border-border rounded-xl rounded-bl-sm px-4 py-2.5'
                        }`}
                      >
                        <div className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                          {renderInlineMarkdown(msg.content)}
                        </div>

                        {msg.type === 'blocked' && msg.documentId && (
                          <div className="mt-3 pt-3 border-t border-warning/20">
                            <div className="flex items-center gap-2 text-xs text-warning mb-2">
                              <Lock size={12} />
                              <span>
                                Requires{' '}
                                {CLEARANCE_LABELS[msg.requiredClearance || 'executive']} ({CLEARANCE_SHORT_LABELS[msg.requiredClearance || 'executive']}){' '}
                                clearance
                              </span>
                            </div>
                            <button
                              onClick={() => handleRequestAccess(msg.documentId!, msg.documentName || 'this document')}
                              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-warning bg-warning/10 hover:bg-warning/20 rounded-md transition-all cursor-pointer"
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
                      disabled={loading}
                    />
                    <button
                      onClick={handleSend}
                      disabled={!input.trim() || loading}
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
        <div className="flex-1 flex flex-col">
          <header className="h-16 border-b border-border flex items-center justify-between px-4 sm:px-6 shrink-0 bg-surface/60 backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
                <Shield size={16} className="text-accent" />
              </div>
              <div>
                <h1 className="text-sm font-semibold text-foreground font-heading">
                  PDOS
                </h1>
                <p className="text-[11px] text-muted">My Profile</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveTab('chat')}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-muted hover:text-foreground bg-surface border border-border rounded-md hover:bg-surface-low transition-all cursor-pointer"
              >
                <MessageSquare size={13} />
                Back to Chat
              </button>
            </div>
          </header>
          <div className="flex-1 overflow-y-auto">
            <ProfilePage user={user} />
          </div>
        </div>
      )}

      {/* === MY REQUESTS TAB === */}
      {activeTab === 'requests' && <MyRequestsPanel user={user} onBack={() => setActiveTab('chat')} />}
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
  onBack,
}: {
  user: Props['user']
  onBack: () => void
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
      <header className="h-16 border-b border-border flex items-center justify-between px-4 sm:px-6 shrink-0 bg-surface/60 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Shield size={16} className="text-accent" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-foreground font-heading">PDOS</h1>
            <p className="text-[11px] text-muted">My Access Requests</p>
          </div>
        </div>
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-muted hover:text-foreground bg-surface border border-border rounded-md hover:bg-surface-low transition-all cursor-pointer"
        >
          <MessageSquare size={13} />
          Back to Chat
        </button>
      </header>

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
  Search,
  X,
  Check,
  Calendar,
  KeyRound,
  AtSign,
  BadgeCheck,
  Inbox,
  ClipboardList,
  Plus,
} from 'lucide-react'
import type { ClearanceTier } from '../../lib/types'
import { CLEARANCE_LABELS, CLEARANCE_SHORT_LABELS, STATUS_LABELS } from '../../lib/constants'
import ClearanceBadge from '../shared/ClearanceBadge'
import ProfilePage from '../shared/ProfilePage'
import { Toaster, toast } from 'react-hot-toast'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: Date
  type?: 'answer' | 'blocked' | 'approved_notification'
  documentName?: string
  documentId?: string
  requiredClearance?: ClearanceTier
  variant?: 'approved' | 'denied'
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
    role: string
    clearance_tier: ClearanceTier
    employee_id: string
    created_at: string
  }
}

interface DocOption {
  id: string
  project_name: string
  clearance_tier: string
}

// --------------------------------------------------------------------------
// Helper functions
// --------------------------------------------------------------------------
function renderInlineMarkdown(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong>
    }
    return <span key={i}>{part}</span>
  })
}

function formatTime(d: Date) {
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatDate(d: string) {
  return new Date(d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
}

function getInitials(name: string) {
  return name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

function createWelcomeMessage(user: Props['user']): ChatMessage {
  return {
    id: 'welcome',
    role: 'assistant',
    content: `Welcome, ${user.name}. I'm PDOS, your document search assistant. Ask me anything about our company documents, and I'll find the relevant information for you.\n\nYour current clearance: **${CLEARANCE_LABELS[user.clearance_tier]} (${CLEARANCE_SHORT_LABELS[user.clearance_tier]})**`,
    timestamp: new Date(),
    type: 'answer',
  }
}

const CLEARANCE_ORDER: Record<string, number> = {
  all_staff: 0,
  management: 1,
  executive: 2,
}

type EmployeeTab = 'chat' | 'profile' | 'requests'

export default function ChatLayout({ user }: Props) {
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

  const initials = getInitials(user.name)

  // ================================================================
  // 1. INITIALIZE CHAT SESSION & LOAD HISTORY
  // ================================================================
  useEffect(() => {
    if (chatInitialized) return
    initChat()
  }, [])

  const initChat = async () => {
    try {
      // Find most recent session for this employee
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
        // Create new session
        const { data: newSession, error: createError } = await supabase
          .from('chat_sessions')
          .insert({ employee_id: user.id })
          .select('id')
          .single()

        if (createError) throw createError
        currentSessionId = newSession!.id
      }

      setSessionId(currentSessionId)

      // Load previous messages
      const { data: oldMessages } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('session_id', currentSessionId)
        .order('created_at', { ascending: true })

      const loadedMessages: ChatMessage[] = []

      // Add the welcome message first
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
          })
        }
      }

      setMessages(loadedMessages)
      setChatInitialized(true)
    } catch (err: any) {
      console.error('Failed to initialize chat:', err)
      // Fallback: just start with welcome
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

  // Save a message to the database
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
        })

        // Update session timestamp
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

    // Subscribe to new notifications in realtime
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
              type: notif.type,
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

    setNotifications(data || [])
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

  // Close notification dropdown on outside click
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
  // 4. REALTIME ACCESS REQUEST UPDATES (existing listener)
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

  // Auto-scroll — only when the user is near the bottom, or when they just sent a message
  useEffect(() => {
    const container = messagesContainerRef.current
    const lastMessage = messages[messages.length - 1]

    // Always scroll when the user just sent a message (they want to see it)
    if (lastMessage?.role === 'user') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
      return
    }

    // Otherwise, only scroll if the conversation is already near the bottom
    if (container) {
      const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight
      if (distanceFromBottom < 100) {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
      }
    }
  }, [messages, loading])

  // ================================================================
  // 5. SEND MESSAGE
  // ================================================================
  /** Build a JSON-serializable payload; never interpolate query into URLs/headers. */
  function buildSearchPayload(query: string, documentId?: string) {
    const payload: { query: string; document_id?: string } = { query }
    if (documentId) payload.document_id = documentId
    return payload
  }

  async function invokeSearchDocuments(query: string, documentId?: string) {
    const payload = buildSearchPayload(query, documentId)
    try {
      // Fail fast if the payload cannot be serialized (should never happen for strings)
      JSON.stringify(payload)
    } catch {
      return { data: null, error: new Error('Could not prepare your message for sending.') }
    }

    return supabase.functions.invoke('search-documents', { body: payload })
  }

  const handleSend = async () => {
    const query = input.trim()
    if (!query || loading) return

    setInput('')
    setLoading(true)

    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: query,
      timestamp: new Date(),
    }
    setMessages((prev) => [...prev, userMsg])
    saveMessage(userMsg)

    const { data, error } = await invokeSearchDocuments(
      query,
      selectedDoc?.id
    )

    if (error) {
      const errorMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content:
          error.message?.toLowerCase().includes('failed to send') ||
          error.message?.toLowerCase().includes('non-2xx') ||
          error.message?.toLowerCase().includes('network')
            ? 'Sorry, I could not reach the search service. Please try again in a moment.'
            : `Sorry, I encountered an error: ${error.message || 'Please try again.'}`,
        timestamp: new Date(),
        type: 'answer',
      }
      setMessages((prev) => [...prev, errorMsg])
      saveMessage(errorMsg)
      setLoading(false)
      return
    }

    if (data?.type === 'access_required') {
      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: data.message,
        timestamp: new Date(),
        type: 'blocked',
        documentName: data.document?.project_name,
        documentId: data.document?.id,
        requiredClearance: data.document?.required_clearance,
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
      }
      setMessages((prev) => [...prev, assistantMsg])
      saveMessage(assistantMsg)
    } else {
      const assistantMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: "I couldn't find any relevant information. Try rephrasing your question.",
        timestamp: new Date(),
        type: 'answer',
      }
      setMessages((prev) => [...prev, assistantMsg])
      saveMessage(assistantMsg)
    }

    setLoading(false)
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

  const handleNewChat = () => {
    // Reset the conversation to just the welcome message (local state only)
    setMessages([createWelcomeMessage(user)])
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

  // Auto-resize textarea
  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = 'auto'
      inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 120)}px`
    }
  }, [input])

  // Focus search input when dropdown opens
  useEffect(() => {
    if (showDocDropdown && docSearchRef.current) {
      docSearchRef.current.focus()
    }
  }, [showDocDropdown])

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

      {/* === CHAT TAB === */}
      {activeTab === 'chat' && (
        <div className="flex-1 flex flex-col">
          {/* ── Header ── */}
          <header className="h-16 border-b border-border flex items-center justify-between px-4 sm:px-6 shrink-0 bg-surface/60 backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
                <Shield size={16} className="text-accent" />
              </div>
              <div>
                <h1 className="text-sm font-semibold text-foreground font-heading">
                  PDOS
                </h1>
                <p className="text-[11px] text-muted">
                  {selectedDoc ? `Searching: ${selectedDoc.project_name}` : 'Document Search'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* New Chat Button */}
              <button
                onClick={handleNewChat}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-foreground bg-surface border border-border rounded-md hover:bg-surface-low hover:border-secondary/40 active:scale-95 transition-all cursor-pointer"
                title="Start a new chat"
                aria-label="Start a new chat"
              >
                <Plus size={14} />
                New Chat
              </button>

              {/* Notifications Bell */}
              <div className="relative" ref={notifRef}>
                <button
                  onClick={() => setShowNotifications(!showNotifications)}
                  className="relative p-2 text-muted hover:text-foreground hover:bg-surface-low rounded-md transition-all cursor-pointer"
                  aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
                >
                  <Bell size={16} />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[16px] h-4 px-1 text-[10px] font-bold text-background bg-destructive rounded-full leading-none">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {/* Notification Dropdown */}
                {showNotifications && (
                  <div className="absolute right-0 top-full mt-2 w-80 bg-surface border border-border rounded-lg shadow-lg z-50 animate-fade-in max-h-96 flex flex-col">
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

              {/* My Requests Button */}
              <button
                onClick={() => setActiveTab('requests')}
                className="p-2 text-muted hover:text-foreground hover:bg-surface-low rounded-md transition-all cursor-pointer"
                title="My Requests"
                aria-label="My Requests"
              >
                <ClipboardList size={16} />
              </button>

              {/* Profile Button */}
              <button
                onClick={() => setActiveTab('profile')}
                className="p-2 text-muted hover:text-foreground hover:bg-surface-low rounded-md transition-all cursor-pointer"
                title="Profile"
                aria-label="Profile"
              >
                <User size={16} />
              </button>

              {/* Sign Out */}
              <button
                onClick={handleSignOut}
                className="p-2 text-muted hover:text-destructive hover:bg-destructive/10 rounded-md transition-all cursor-pointer"
                title="Sign Out"
                aria-label="Sign Out"
              >
                <LogOut size={16} />
              </button>
            </div>
          </header>

          {/* ── Document Filter Bar ── */}
          <div className="px-4 sm:px-6 pt-3 pb-0 shrink-0">
            <div className="max-w-3xl mx-auto">
              <div className="relative">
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
            </div>
          </div>

          {/* ── Chat Card ── */}
          <div className="flex-1 flex flex-col p-4 sm:p-6 overflow-hidden">
            <div className="flex-1 flex flex-col bg-surface border border-border rounded-lg overflow-hidden">
              {/* Messages */}
              <div ref={messagesContainerRef} className="flex-1 overflow-y-auto px-4 py-5">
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
                            : 'bg-surface-low border border-border rounded-xl rounded-bl-sm px-4 py-2.5'
                        }`}
                      >
                        <div className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                          {renderInlineMarkdown(msg.content)}
                        </div>

                        {msg.type === 'blocked' && msg.documentId && (
                          <div className="mt-3 pt-3 border-t border-warning/20">
                            <div className="flex items-center gap-2 text-xs text-warning mb-2">
                              <Lock size={12} />
                              <span>
                                Requires{' '}
                                {CLEARANCE_LABELS[msg.requiredClearance || 'executive']} ({CLEARANCE_SHORT_LABELS[msg.requiredClearance || 'executive']}){' '}
                                clearance
                              </span>
                            </div>
                            <button
                              onClick={() => handleRequestAccess(msg.documentId!, msg.documentName || 'this document')}
                              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-warning bg-warning/10 hover:bg-warning/20 rounded-md transition-all cursor-pointer"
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
                      disabled={loading}
                    />
                    <button
                      onClick={handleSend}
                      disabled={!input.trim() || loading}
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
        <div className="flex-1 flex flex-col">
          <header className="h-16 border-b border-border flex items-center justify-between px-4 sm:px-6 shrink-0 bg-surface/60 backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
                <Shield size={16} className="text-accent" />
              </div>
              <div>
                <h1 className="text-sm font-semibold text-foreground font-heading">
                  PDOS
                </h1>
                <p className="text-[11px] text-muted">My Profile</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveTab('chat')}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-muted hover:text-foreground bg-surface border border-border rounded-md hover:bg-surface-low transition-all cursor-pointer"
              >
                <MessageSquare size={13} />
                Back to Chat
              </button>
            </div>
          </header>
          <div className="flex-1 overflow-y-auto">
            <ProfilePage user={user} />
          </div>
        </div>
      )}

      {/* === MY REQUESTS TAB === */}
      {activeTab === 'requests' && <MyRequestsPanel user={user} onBack={() => setActiveTab('chat')} />}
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
  onBack,
}: {
  user: Props['user']
  onBack: () => void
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
      <header className="h-16 border-b border-border flex items-center justify-between px-4 sm:px-6 shrink-0 bg-surface/60 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Shield size={16} className="text-accent" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-foreground font-heading">PDOS</h1>
            <p className="text-[11px] text-muted">My Access Requests</p>
          </div>
        </div>
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-muted hover:text-foreground bg-surface border border-border rounded-md hover:bg-surface-low transition-all cursor-pointer"
        >
          <MessageSquare size={13} />
          Back to Chat
        </button>
      </header>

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
