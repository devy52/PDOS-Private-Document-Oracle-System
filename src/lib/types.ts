export type ClearanceTier = "all_staff" | "management" | "executive";
export type UserRole = "employee" | "hr_admin";
export type AccessRequestStatus = "pending" | "approved" | "denied" | "revoked";
export type MessageRole = "user" | "assistant";

export interface Profile {
  id: string;
  name: string;
  email: string | null;
  role: UserRole;
  clearance_tier: ClearanceTier;
  employee_id: string;
  is_active: boolean;
  created_at: string;
}

export interface Document {
  id: string;
  project_name: string;
  description: string;
  project_lead: string;
  members: string[];
  budget: string;
  clearance_tier: ClearanceTier;
  text_content: string;
  chunk_index: number;
  parent_doc_id: string | null;
  created_at: string;
  created_by: string | null;
}

export interface AccessRequest {
  id: string;
  employee_id: string;
  document_id: string;
  query_text: string;
  status: AccessRequestStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  profiles?: Pick<Profile, "name" | "clearance_tier">;
  documents?: Pick<Document, "project_name" | "clearance_tier">;
}

export interface AuditLogEntry {
  id: string;
  employee_id: string | null;
  document_id: string | null;
  clearance_tier: string;
  employee_clearance: string;
  action: string;
  performed_by: string | null;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  session_id: string;
  employee_id: string;
  role: MessageRole;
  content: string;
  message_type: string | null;
  document_name: string | null;
  document_id: string | null;
  required_clearance: string | null;
  variant: string | null;
  created_at: string;
}

export interface ChatSession {
  id: string;
  employee_id: string;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type: "access_approved" | "access_denied";
  read: boolean;
  related_request_id: string | null;
  created_at: string;
}

export interface SearchResponse {
  type: "answer" | "access_required";
  answer?: string;
  sources?: Array<{
    id: string;
    project_name: string;
    clearance_tier: ClearanceTier;
  }>;
  restricted_sources?: Array<{
    id: string;
    project_name: string;
    description: string;
    required_clearance: ClearanceTier;
  }>;
  document?: {
    id: string;
    project_name: string;
    description: string;
    required_clearance: ClearanceTier;
    user_clearance: ClearanceTier;
  };
  message?: string;
}

export const CLEARANCE_HIERARCHY: Record<ClearanceTier, number> = {
  all_staff: 0,
  management: 1,
  executive: 2,
};