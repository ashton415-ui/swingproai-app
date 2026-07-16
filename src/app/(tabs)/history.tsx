import React, { useState, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity,
  StyleSheet, ActivityIndicator, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { supabase } from '../../utils/supabase';

interface SwingHistoryRow {
  id: string;
  club: string | null;
  status: string;
  created_at: string;
  telemetry_data: any;
}

function getTier(score: number | null): { label: string; color: string; bg: string } {
  if (score === null) return { label: '—', color: '#64748b', bg: 'rgba(100,116,139,0.15)' };
  if (score > 85)    return { label: 'Eagle', color: '#fbbf24', bg: 'rgba(251,191,36,0.12)' };
  if (score >= 70)   return { label: 'Birdie', color: '#60a5fa', bg: 'rgba(96,165,250,0.12)' };
  return                    { label: 'Par',    color: '#94a3b8', bg: 'rgba(148,163,184,0.12)' };
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  });
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', {
    hour: 'numeric', minute: '2-digit', hour12: true,
  });
}

function SwingCard({ item, onPress }: { item: SwingHistoryRow; onPress: () => void }) {
  const score = item.telemetry_data?.coaching_assessment?.score ?? null;
  const tier  = getTier(score);

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.75}>
      {/* Left accent bar */}
      <View style={[styles.accentBar, { backgroundColor: tier.color }]} />

      <View style={styles.cardBody}>
        {/* Top row: club + tier badge */}
        <View style={styles.cardHeader}>
          <Text style={styles.clubName}>{item.club ?? 'Unknown Club'}</Text>
          <View style={[styles.tierBadge, { backgroundColor: tier.bg, borderColor: tier.color }]}>
            <Text style={[styles.tierText, { color: tier.color }]}>{tier.label}</Text>
          </View>
        </View>

        {/* Bottom row: date/time + score */}
        <View style={styles.cardFooter}>
          <View>
            <Text style={styles.dateText}>{formatDate(item.created_at)}</Text>
            <Text style={styles.timeText}>{formatTime(item.created_at)}</Text>
          </View>
          <View style={styles.scoreBlock}>
            <Text style={styles.scoreNumber}>{score ?? '--'}</Text>
            <Text style={styles.scoreUnit}>/ 100</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

export default function SwingHistoryScreen() {
  const router = useRouter();
  const [swings, setSwings]     = useState<SwingHistoryRow[]>([]);
  const [loading, setLoading]   = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError]       = useState<string | null>(null);

  const fetchHistory = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const { data, error: qErr } = await supabase
        .from('swings')
        .select('id, club, status, created_at, telemetry_data')
        .eq('user_id', user.id)
        .eq('status', 'COMPLETE')
        .order('created_at', { ascending: false });

      if (qErr) throw qErr;
      setSwings(data as SwingHistoryRow[] ?? []);
      setError(null);
    } catch (err: any) {
      setError(err.message as string);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      fetchHistory();
    }, [fetchHistory])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchHistory();
  };

  const handlePress = (swingId: string) => {
    router.push({ pathname: '/(tabs)', params: { swingId } });
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#00FF66" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Failed to load history.</Text>
        <Text style={styles.errorSub}>{error}</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Swing History</Text>
        <Text style={styles.headerSub}>{swings.length} completed analysis{swings.length !== 1 ? 'es' : ''}</Text>
      </View>

      <FlatList
        data={swings}
        keyExtractor={(item) => item.id}
        contentContainerStyle={swings.length === 0 ? styles.emptyContainer : styles.listContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#00FF66" colors={['#00FF66']} />
        }
        renderItem={({ item }) => (
          <SwingCard item={item} onPress={() => handlePress(item.id)} />
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>No Swings Yet</Text>
            <Text style={styles.emptySub}>Record your first swing in the Swing Lab tab.</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea:  { flex: 1, backgroundColor: '#020617' },
  center:    { flex: 1, backgroundColor: '#020617', justifyContent: 'center', alignItems: 'center' },
  errorText: { color: '#ef4444', fontSize: 16, fontWeight: '600', marginBottom: 6 },
  errorSub:  { color: '#64748b', fontSize: 13, textAlign: 'center', paddingHorizontal: 32 },

  header: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16 },
  headerTitle: { color: '#f1f5f9', fontSize: 24, fontWeight: '900', letterSpacing: 0.3 },
  headerSub:   { color: '#64748b', fontSize: 13, marginTop: 2 },

  listContent: { paddingHorizontal: 16, paddingBottom: 32 },

  card: {
    flexDirection: 'row',
    backgroundColor: '#1e293b',
    borderRadius: 14,
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#334155',
  },
  accentBar: { width: 4 },
  cardBody:  { flex: 1, padding: 16 },

  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  clubName:   { color: '#f1f5f9', fontSize: 15, fontWeight: '700' },

  tierBadge: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 3 },
  tierText:  { fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },

  cardFooter:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  dateText:    { color: '#94a3b8', fontSize: 13, fontWeight: '500' },
  timeText:    { color: '#64748b', fontSize: 11, marginTop: 2 },

  scoreBlock:  { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  scoreNumber: { color: '#00FF66', fontSize: 28, fontWeight: '900', fontVariant: ['tabular-nums'] },
  scoreUnit:   { color: '#475569', fontSize: 12, fontWeight: '600' },

  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty:      { alignItems: 'center', paddingHorizontal: 40 },
  emptyTitle: { color: '#f1f5f9', fontSize: 18, fontWeight: '700', marginBottom: 8 },
  emptySub:   { color: '#64748b', fontSize: 14, textAlign: 'center', lineHeight: 20 },
});
