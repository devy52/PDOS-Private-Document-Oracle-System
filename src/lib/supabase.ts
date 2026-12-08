import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const supabaseUrl = 'https://uxxlkcejbnlhltfaaheo.supabase.co'
const supabaseAnonKey = 'SupaBase Anon Key'

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey)
