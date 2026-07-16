import { createClient } from '@supabase/supabase-js'

// Replace these with your actual Supabase project credentials
const supabaseUrl = 'https://atlmnqispyzhsahahpjy.supabase.co'
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF0bG1ucWlzcHl6aHNhaGFocGp5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAzNTk3NDgsImV4cCI6MjA5NTkzNTc0OH0.KHLII6-SBTzmF4OAHV6iKTn0YpfJmHOjSmIw5KJVOh8'

export const supabase = createClient(supabaseUrl, supabaseAnonKey)