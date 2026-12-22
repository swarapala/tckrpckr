import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://puotoeaxtkymqpzkvjbk.supabase.co'
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB1b3RvZWF4dGt5bXFwemt2amJrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyMjc3ODAsImV4cCI6MjA4ODgwMzc4MH0.ym1-hwjKwr_sTyqCmSKpeTO9Zc-1Gx02b4BK27yqqyM'

// An expired email link comes back with the reason in the address. Read before the client tidies it away.
export const emailLinkFailed = new URLSearchParams(window.location.hash.slice(1)).has('error')

export const supabase = createClient(supabaseUrl, supabaseAnonKey)