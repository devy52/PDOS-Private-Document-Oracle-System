import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const supabaseUrl = 'https://uxxlkcejbnlhltfaaheo.supabase.co'
const supabaseAnonKey =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV4eGxrY2VqYm5saGx0ZmFhaGVvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU4MDMxNTcsImV4cCI6MjEwMTM3OTE1N30.7a9GWKXsAHop_fp4-XUSeDW3QALthLM6sJzRhOdo1n8'

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey)