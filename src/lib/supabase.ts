import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL  ||  'https://uxxlkcejbnlhltfaaheo.supabase.co'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY  ||  ''

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey)