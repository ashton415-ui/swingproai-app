import { useEffect, useState } from 'react';
import { Slot, useRouter, useSegments } from 'expo-router';
import { Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { View, ActivityIndicator, Text } from 'react-native';

export default function RootLayout() {
  const [isInitialized, setIsInitialized] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (!isSupabaseConfigured) {
      // No auth/storage/db access is attempted when configuration is missing.
      setIsInitialized(true);
      return;
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setIsInitialized(true);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    if (!isInitialized) return;

    // True only when the user is on the public /auth screen.
    const onAuthScreen = segments[0] === 'auth';
    // True only when at the bare root "/" (segments is empty before any redirect).
    const onRoot = segments.length === 0;

    if (!session && !onAuthScreen) {
      // No session on any non-public route → gate to auth.
      // Covers: /(tabs)/*, /ActiveProcessingScreen, and /.
      router.replace('/auth');
    } else if (session && (onAuthScreen || onRoot)) {
      // Session exists but stuck on the auth screen or bare root → send to Dashboard.
      router.replace('/(tabs)');
    }

    // All other cases pass through to <Slot /> without interference:
    //   session + /(tabs)/*           → tab navigator renders normally
    //   session + /ActiveProcessingScreen → processing screen renders and runs its pipeline
  }, [session, isInitialized, segments]);

  if (!isSupabaseConfigured) {
    return (
      <View style={{ flex: 1, backgroundColor: '#020617', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <Text style={{ color: '#f1f5f9', fontSize: 16, textAlign: 'center' }}>
          The application is temporarily unavailable.
        </Text>
      </View>
    );
  }

  if (!isInitialized) {
    return (
      <View style={{ flex: 1, backgroundColor: '#020617', justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#00FF66" />
      </View>
    );
  }

  return <Slot />;
}
