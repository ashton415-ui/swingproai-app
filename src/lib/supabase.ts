import { AppState, Platform } from 'react-native';
import 'react-native-url-polyfill/auto';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';

// The adapter to route Supabase storage through Expo's encrypted native storage
const ExpoSecureStoreAdapter = {
  getItem: (key: string) => {
    return SecureStore.getItemAsync(key);
  },
  setItem: (key: string, value: string) => {
    SecureStore.setItemAsync(key, value);
  },
  removeItem: (key: string) => {
    SecureStore.deleteItemAsync(key);
  },
};

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

export class SupabaseConfigError extends Error {
  constructor(message = 'Supabase environment configuration is missing.') {
    super(message);
    this.name = 'SupabaseConfigError';
  }
}

// Inert placeholder — not a real Supabase project. Used only so the client can be
// constructed without crashing the module on import when configuration is missing.
// Callers must check `isSupabaseConfigured` before performing any auth/storage/db
// call; the app's root layout gates all navigation on that flag so this client is
// never expected to be reached while unconfigured.
const INERT_URL = 'https://not-configured.invalid';
const INERT_KEY = 'not-configured';

export const supabase = createClient(
  isSupabaseConfigured ? (supabaseUrl as string) : INERT_URL,
  isSupabaseConfigured ? (supabaseKey as string) : INERT_KEY,
  {
    auth: {
      ...(Platform.OS !== 'web' ? { storage: ExpoSecureStoreAdapter } : {}),
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  }
);

// Tells Supabase to refresh the secure token whenever the app is brought to the foreground
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (!isSupabaseConfigured) return;
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}