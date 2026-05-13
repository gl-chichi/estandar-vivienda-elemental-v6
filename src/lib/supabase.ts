import { createClient } from '@supabase/supabase-js';

// Sanitize URL: Remove trailing slashes and /rest/v1 if present to avoid "Invalid path" errors
const sanitizeSupabaseUrl = (url: string = '') => {
  return url
    .trim()
    .replace(/\/rest\/v1\/?$/, '') 
    .replace(/\/+$/, '');
};

const supabaseUrl = sanitizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL);
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Supabase credentials are missing. Please check your .env file or Secrets panel.');
}

// Ensure valid URL and key are provided before initialization to avoid "supabaseUrl is required" crash
export const supabase = createClient(
  supabaseUrl || 'https://placeholder-url.supabase.co',
  supabaseAnonKey || 'placeholder-key'
);
