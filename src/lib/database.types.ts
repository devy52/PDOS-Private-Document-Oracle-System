export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      access_requests: {
        Row: {
          created_at: string
          document_id: string
          employee_id: string
          id: string
          query_text: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        Insert: {
          created_at?: string
          document_id: string
          employee_id: string
          id?: string
          query_text: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          document_id?: string
          employee_id?: string
          id?: string
          query_text?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "access_requests_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "access_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "access_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          clearance_tier: string
          created_at: string
          document_id: string
          employee_clearance: string
          employee_id: string
          id: string
          performed_by: string | null
        }
        Insert: {
          action: string
          clearance_tier: string
          created_at?: string
          document_id: string
          employee_clearance: string
          employee_id: string
          id?: string
          performed_by?: string | null
        }
        Update: {
          action?: string
          clearance_tier?: string
          created_at?: string
          document_id?: string
          employee_clearance?: string
          employee_id?: string
          id?: string
          performed_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_log_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          content: string
          created_at: string
          document_id: string | null
          document_name: string | null
          employee_id: string
          id: string
          message_type: string | null
          required_clearance: string | null
          role: string
          session_id: string
          variant: string | null
        }
        Insert: {
          content: string
          created_at?: string
          document_id?: string | null
          document_name?: string | null
          employee_id: string
          id?: string
          message_type?: string | null
          required_clearance?: string | null
          role: string
          session_id: string
          variant?: string | null
        }
        Update: {
          content?: string
          created_at?: string
          document_id?: string | null
          document_name?: string | null
          employee_id?: string
          id?: string
          message_type?: string | null
          required_clearance?: string | null
          role?: string
          session_id?: string
          variant?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "chat_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_sessions: {
        Row: {
          created_at: string
          employee_id: string
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          employee_id: string
          id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          employee_id?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_sessions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          budget: string
          chunk_index: number
          clearance_tier: string
          created_at: string
          created_by: string
          description: string
          embedding: string | null
          fts: unknown
          id: string
          members: string[]
          parent_doc_id: string | null
          project_lead: string
          project_name: string
          text_content: string
        }
        Insert: {
          budget?: string
          chunk_index?: number
          clearance_tier: string
          created_at?: string
          created_by: string
          description?: string
          embedding?: string | null
          fts?: unknown
          id?: string
          members?: string[]
          parent_doc_id?: string | null
          project_lead?: string
          project_name: string
          text_content?: string
        }
        Update: {
          budget?: string
          chunk_index?: number
          clearance_tier?: string
          created_at?: string
          created_by?: string
          description?: string
          embedding?: string | null
          fts?: unknown
          id?: string
          members?: string[]
          parent_doc_id?: string | null
          project_lead?: string
          project_name?: string
          text_content?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_parent_doc_id_fkey"
            columns: ["parent_doc_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          message: string
          read: boolean
          related_request_id: string | null
          title: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          message: string
          read?: boolean
          related_request_id?: string | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          read?: boolean
          related_request_id?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_related_request_id_fkey"
            columns: ["related_request_id"]
            isOneToOne: false
            referencedRelation: "access_requests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          clearance_tier: string
          created_at: string
          employee_id: string
          id: string
          is_active: boolean | null
          name: string
          role: string
        }
        Insert: {
          clearance_tier?: string
          created_at?: string
          employee_id: string
          id: string
          is_active?: boolean | null
          name: string
          role?: string
        }
        Update: {
          clearance_tier?: string
          created_at?: string
          employee_id?: string
          id?: string
          is_active?: boolean | null
          name?: string
          role?: string
        }
        Relationships: []
      }
    }
    Views: {}
    Functions: {
      get_chat_model: { Args: never; Returns: string }
      get_user_role: {
        Args: { user_id: string }
        Returns: string
      }
      hybrid_search_documents: {
        Args: {
          match_count?: number
          query_embedding: string
          query_text: string
        }
        Returns: {
          budget: string
          chunk_index: number
          clearance_tier: string
          created_at: string
          created_by: string
          description: string
          id: string
          members: string[]
          parent_doc_id: string
          project_lead: string
          project_name: string
          rrf_score: number
          text_content: string
        }[]
      }
      pg_search_documents: {
        Args: {
          match_count?: number
          match_threshold?: number
          query_embedding: string
        }
        Returns: {
          budget: string
          chunk_index: number
          clearance_tier: string
          created_at: string
          created_by: string
          description: string
          id: string
          members: string[]
          parent_doc_id: string
          project_lead: string
          project_name: string
          similarity: number
          text_content: string
        }[]
      }
      search_documents_by_clearance: {
        Args: {
          match_count?: number
          match_threshold?: number
          query_embedding: string
        }
        Returns: {
          budget: string
          chunk_index: number
          clearance_tier: string
          created_at: string
          created_by: string
          description: string
          id: string
          members: string[]
          parent_doc_id: string
          project_lead: string
          project_name: string
          similarity: number
          text_content: string
        }[]
      }
    }
    Enums: {}
    CompositeTypes: {}
  }
}

export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row']
export type TablesInsert<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Insert']
export type TablesUpdate<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Update']