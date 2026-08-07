import type { ClearanceTier } from "./types";

export const SUPABASE_URL = "https://uxxlkcejbnlhltfaaheo.supabase.co";
export const SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV4eGxrY2VqYm5saGx0ZmFhaGVvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU4MDMxNTcsImV4cCI6MjEwMTM3OTE1N30.7a9GWKXsAHop_fp4-XUSeDW3QALthLM6sJzRhOdo1n8";

export const CLEARANCE_LABELS: Record<ClearanceTier, string> = {
  all_staff: "All Staff",
  management: "Management",
  executive: "Executive",
};

export const CLEARANCE_COLORS: Record<ClearanceTier, string> = {
  all_staff: "#10B981",
  management: "#4F8FF7",
  executive: "#F59E0B",
};