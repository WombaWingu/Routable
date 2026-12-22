import { createClient } from '@supabase/supabase-js'
import { roomy } from './roomy-storage.mjs'

// Its own check asks the browser to keep a new key, so in a full one it forgot who was signed in and showed Welcome.
const storage = globalThis.localStorage && roomy(globalThis.localStorage)

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  { auth: { storage } },
)
