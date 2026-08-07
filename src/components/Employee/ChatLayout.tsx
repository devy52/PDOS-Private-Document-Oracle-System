import { useState, useEffect, useRef, useCallback } from "react";
import { Send, Shield, MessageSquare, LogOut, User, Bell, Plus } from "lucide-react";
import { supabase } from "../../lib/supabase";
import type { Profile, ChatMessage, ChatSession, SearchResponse, ClearanceTier } from "../../lib/types";
import Modal from "../shared/Modal";
import ProfilePage from "../shared/ProfilePage";
import ClearanceBadge from "../shared/ClearanceBadge";

interface ChatLayoutProps {
  profile: Profile;
  onLogout: () => void;
}

export default function ChatLayout({ profile, onLogout }: ChatLayoutProps) {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [notifications, setNotifications] = useState<Array<{ id: string; title: string; message: string }>>([]);
  const [requestingAccess, setRequestingAccess] = useState<{ docId: string; queryText: string } | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Fetch sessions
  const fetchSessions = useCallback(async () => {
    const { data } = await supabase
      .from("chat_sessions")
      .select("*")
      .eq("employee_id", profile.id)
      .order("updated_at", { ascending: false });
    if (data) setSessions(data);
  }, [profile.id]);

  // Fetch messages for active session
  const fetchMessages = useCallback(async (sessionId: string) => {
    const { data } = await supabase
      .from("chat_messages")
      .select("*")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: true });
    if (data) setMessages(data as ChatMessage[]);
  }, []);

  // Create new session
  const createSession = useCallback(async () => {
    const { data } = await supabase
      .from("chat_sessions")
      .insert({ employee_id: profile.id })
      .select()
      .single();
    if (data) {
      setSessions(prev => [data, ...prev]);
      setActiveSessionId(data.id);
      setMessages([]);
    }
  }, [profile.id]);

  // Init
  useEffect(() => {
    fetchSessions().then(() => {
      // If no sessions, create one; else load latest
      setActiveSessionId(prev => prev); // keep as is, we'll set below
    });
  }, [fetchSessions]);

  useEffect(() => {
    if (sessions.length > 0 && !activeSessionId) {
      setActiveSessionId(sessions[0].id);
      fetchMessages(sessions[0].id);
    } else if (sessions.length === 0) {
      createSession();
    }
  }, [sessions, activeSessionId, fetchMessages, createSession]);

  useEffect(() => {
    if (activeSessionId) fetchMessages(activeSessionId);
  }, [activeSessionId, fetchMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Realtime notifications
  useEffect(() => {
    const channel = supabase
      .channel("notifications")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${profile.id}`,
        },
        (payload: any) => {
          const notif = payload.new;
          setNotifications(prev => [...prev, { id: notif.id, title: notif.title, message: notif.message }]);
          // Auto-dismiss after 6 seconds
          setTimeout(() => {
            setNotifications(prev => prev.filter(n => n.id !== notif.id));
          }, 6000);
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [profile.id]);

  const switchSession = (sessionId: string) => {
    setActiveSessionId(sessionId);
  };

  const handleSend = async () => {
    if (!input.trim() || !activeSessionId || sending) return;
    const query = input.trim();
    setInput("");
    setSending(true);

    // Optimistic user message
    const userMsg: ChatMessage = {
      id: crypto.randomUUID(),
      session_id: activeSessionId,
      employee_id: profile.id,
      role: "user",
      content: query,
      message_type: null,
      document_name: null,
      document_id: null,
      required_clearance: null,
      variant: null,
      created_at: new Date().toISOString(),
    };
    setMessages(prev => [...prev, userMsg]);

    try {
      // Save user message to DB
      await supabase.from("chat_messages").insert({
        session_id: activeSessionId,
        employee_id: profile.id,
        role: "user",
        content: query,
      });

      // Call search Edge Function
      const { data: searchData, error: searchError } = await supabase.functions.invoke(
        "search-documents",
        { body: { query } }
      );

      let assistantContent = "";
      let assistantMsgType: string | null = null;
      let docId: string | null = null;
      let docName: string | null = null;
      let reqClearance: string | null = null;
      let variant: string | null = null;

      if (searchError) {
        assistantContent = "Sorry, I couldn't process your request. Please try again.";
      } else {
        const response = searchData as SearchResponse;

        if (response.type === "access_required" && response.document) {
          assistantContent = response.message || "This information requires higher clearance.";
          assistantMsgType = "access_required";
          docId = response.document.id;
          docName = response.document.project_name;
          reqClearance = response.document.required_clearance;
          variant = "blocked";
        } else if (response.type === "answer") {
          assistantContent = response.answer || "I couldn't find any documents matching your query.";
          assistantMsgType = "answer";

          // If there are restricted sources too, note them
          if (response.restricted_sources && response.restricted_sources.length > 0) {
            variant = "with_restricted";
          }
        }
      }

      // Save assistant message
      await supabase.from("chat_messages").insert({
        session_id: activeSessionId,
        employee_id: profile.id,
        role: "assistant",
        content: assistantContent,
        message_type: assistantMsgType,
        document_id: docId,
        document_name: docName,
        required_clearance: reqClearance,
        variant,
      });

      // Update session timestamp
      await supabase
        .from("chat_sessions")
        .update({ updated_at: new Date().toISOString() })
        .eq("id", activeSessionId);

      // Reload messages
      fetchMessages(activeSessionId);
    } catch {
      setMessages(prev => [
        ...prev,
        {
          id: crypto.randomUUID(),
          session_id: activeSessionId,
          employee_id: profile.id,
          role: "assistant",
          content: "Sorry, something went wrong. Please try again.",
          message_type: null,
          document_name: null,
          document_id: null,
          required_clearance: null,
          variant: null,
          created_at: new Date().toISOString(),
        },
      ]);
    }
    setSending(false);
  };

  const handleRequestAccess = async (docId: string, queryText: string) => {
    setRequestingAccess(null);
    const { error } = await supabase.functions.invoke("request-access", {
      body: { document_id: docId, query_text: queryText },
    });
    if (!error) {
      // Add a system-like assistant message
      setMessages(prev => [
        ...prev,
        {
          id: crypto.randomUUID(),
          session_id: activeSessionId!,
          employee_id: profile.id,
          role: "assistant",
          content: "Your access request has been submitted. An HR admin will review it shortly.",
          message_type: "access_requested",
          document_name: null,
          document_id: null,
          required_clearance: null,
          variant: null,
          created_at: new Date().toISOString(),
        },
      ]);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="h-screen flex bg-background">
      {/* Sidebar */}
      <aside className="w-60 bg-surface border-r border-border flex flex-col shrink-0">
        <div className="flex items-center justify-between px-4 h-14 border-b border-border">
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-accent" />
            <span className="font-semibold text-sm text-foreground">PDOS</span>
          </div>
          <button onClick={createSession}
            className="p-1.5 text-muted hover:text-foreground hover:bg-surface-low rounded-lg transition-all cursor-pointer"
            title="New chat">
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-auto p-2 space-y-0.5">
          {sessions.map(session => (
            <button
              key={session.id}
              onClick={() => switchSession(session.id)}
              className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all cursor-pointer ${
                activeSessionId === session.id
                  ? "bg-secondary/10 text-secondary font-medium"
                  : "text-muted hover:text-foreground hover:bg-surface-low"
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate text-xs">
                {new Date(session.updated_at).toLocaleDateString()}
              </span>
            </button>
          ))}
        </div>

        <div className="p-2 border-t border-border">
          <button onClick={() => setShowProfile(true)}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-muted hover:text-foreground hover:bg-surface-low transition-all cursor-pointer">
            <User className="w-4 h-4" />
            <span className="truncate">{profile.name}</span>
            <ClearanceBadge tier={profile.clearance_tier} />
          </button>
          <button onClick={onLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-muted hover:text-destructive hover:bg-destructive/10 transition-all cursor-pointer mt-0.5">
            <LogOut className="w-4 h-4" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main chat area */}
      <main className="flex-1 flex flex-col">
        {/* Messages */}
        <div className="flex-1 overflow-auto p-4 md:p-6 space-y-4 max-w-3xl mx-auto w-full">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center h-full text-center">
              <Shield className="w-10 h-10 text-accent/50 mb-3" />
              <h2 className="text-base font-semibold text-foreground mb-1">
                Private Discovery Oracle System
              </h2>
              <p className="text-sm text-muted max-w-sm">
                Ask a question about NovaTech's documents. Results are filtered by your clearance level.
              </p>
            </div>
          )}

          {messages.map(msg => (
            <div key={msg.id} className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] md:max-w-[70%] rounded-xl px-4 py-3 text-sm ${
                  msg.role === "user"
                    ? "bg-secondary/15 text-foreground rounded-br-md"
                    : msg.message_type === "access_required"
                    ? "bg-warning/10 border border-warning/20 text-foreground rounded-bl-md"
                    : "bg-surface border border-border text-foreground rounded-bl-md"
                }`}
              >
                <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>

                {msg.message_type === "access_required" && msg.document_id && (
                  <div className="mt-3 pt-3 border-t border-warning/20">
                    <button
                      onClick={() => setRequestingAccess({ docId: msg.document_id!, queryText: messages.find(m => m.role === "user")?.content || "" })}
                      className="px-4 py-2 bg-accent text-background font-semibold rounded-lg text-xs hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer"
                    >
                      Request Access
                    </button>
                    {msg.document_name && (
                      <p className="text-xs text-muted mt-1">Document: {msg.document_name}</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        {/* Input bar */}
        <div className="border-t border-border p-4">
          <div className="max-w-3xl mx-auto w-full flex gap-2">
            <textarea
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask a question about company documents…"
              rows={1}
              className="flex-1 px-4 py-2.5 bg-surface border border-border rounded-xl text-sm text-foreground placeholder:text-muted/50 focus:border-secondary focus:ring-2 focus:ring-secondary/20 outline-none transition-all resize-none"
            />
            <button
              onClick={handleSend}
              disabled={!input.trim() || sending}
              className="px-4 py-2.5 bg-accent text-background rounded-xl hover:opacity-90 active:scale-[0.97] transition-all disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
            >
              {sending ? (
                <div className="w-4 h-4 border-2 border-background border-t-transparent rounded-full animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </main>

      {/* Profile Modal */}
      <Modal open={showProfile} onClose={() => setShowProfile(false)} title="Profile">
        <ProfilePage profile={profile} onClose={() => setShowProfile(false)} />
      </Modal>

      {/* Request Access Confirmation */}
      <Modal
        open={!!requestingAccess}
        onClose={() => setRequestingAccess(null)}
        title="Request Access"
      >
        <div className="space-y-4">
          <p className="text-sm text-foreground">
            Submit a request for HR admin approval to access this restricted document?
          </p>
          <button
            onClick={() => {
              if (requestingAccess) handleRequestAccess(requestingAccess.docId, requestingAccess.queryText);
            }}
            className="w-full px-4 py-2 bg-accent text-background font-semibold rounded-lg text-sm hover:opacity-90 active:scale-[0.97] transition-all cursor-pointer"
          >
            Submit Request
          </button>
        </div>
      </Modal>

      {/* Toast Notifications */}
      <div className="fixed top-4 right-4 z-50 space-y-2">
        {notifications.map(notif => (
          <div
            key={notif.id}
            className="bg-surface border border-border rounded-lg shadow-xl px-4 py-3 max-w-sm animate-in slide-in-from-right"
            style={{ animation: "slideIn 0.3s ease-out" }}
          >
            <div className="flex items-center gap-2 mb-1">
              <Bell className="w-4 h-4 text-accent" />
              <span className="text-sm font-semibold text-foreground">{notif.title}</span>
            </div>
            <p className="text-xs text-muted">{notif.message}</p>
          </div>
        ))}
      </div>

      <style>{`
        @keyframes slideIn {
          from { transform: translateX(100%); opacity: 0; }
          to { transform: translateX(0); opacity: 1; }
        }
      `}</style>
    </div>
  );
}