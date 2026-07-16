import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import { supabase } from '../utils/supabase';

// ── Domain types ──
type SwingStatus = 'pending' | 'PROCESSING' | 'COMPLETE' | 'ERROR';

interface SwingRow {
  id: string;
  user_id: string;
  video_url: string | null;
  club: string | null;
  status: SwingStatus;
  telemetry_data: any; // Kept as 'any' to allow safe runtime parsing
  created_at: string;
}

const SPEEDS = [1.0, 0.5, 0.25];

export default function SwingAnalysisDashboard({ swingId: targetSwingId }: { swingId?: string }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [swingData, setSwingData] = useState<SwingRow | null>(null);
  const [activeComponent, setActive] = useState<string>('Posture');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speedIndex, setSpeedIndex] = useState(0);

  const currentSwingId = useRef<string | null>(null);
  useEffect(() => { currentSwingId.current = swingData?.id ?? null; }, [swingData]);

  // ── VIDEO PLAYBACK FIX ──
  const videoSource = swingData?.video_url ?? null;
  const player = useVideoPlayer(videoSource, (p) => { 
    p.loop = true; 
    p.play(); // Natively auto-plays the moment the video is ready
  });

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUserId(user?.id ?? null);
    });
  }, []);

  const fetchLatestSwing = useCallback(async (uid: string) => {
    try {
      const query = supabase.from('swings').select('*').eq('user_id', uid);
      const { data, error } = await (
        targetSwingId
          ? query.eq('id', targetSwingId).maybeSingle()
          : query.order('created_at', { ascending: false }).limit(1).maybeSingle()
      );

      if (error) throw error;

      setSwingData(data as SwingRow | null);
      setQueryError(null);

      if (data?.telemetry_data?.breakdowns?.length) {
        setActive(data.telemetry_data.breakdowns[0].component);
      }
    } catch (err: any) {
      console.error('[Dashboard] fetchLatestSwing error:', err.message);
      setQueryError(err.message as string);
    } finally {
      setLoading(false);
    }
  }, [targetSwingId]);

  useEffect(() => {
    if (!userId) return;
    fetchLatestSwing(userId);

    // Skip realtime when viewing a pinned historical swing — it's already COMPLETE
    if (targetSwingId) return;

    const channel = supabase
      .channel(`swings:user:${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'swings', filter: `user_id=eq.${userId}` },
        (payload) => {
          const newRow = payload.new as SwingRow;
          console.log('[Dashboard] New swing detected:', newRow.id);
          setSwingData(newRow);
          setQueryError(null);
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'swings', filter: `user_id=eq.${userId}` },
        (payload) => {
          const updated = payload.new as SwingRow;
          if (updated.id !== currentSwingId.current) return;

          console.log('[Dashboard] AI update received — status:', updated.status);
          setSwingData(updated);

          if (updated.status === 'COMPLETE' || updated.status === 'completed') {
            const firstBreakdown = updated.telemetry_data?.breakdowns?.[0];
            if (firstBreakdown) setActive(firstBreakdown.component);
          }
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [userId, fetchLatestSwing, targetSwingId]);

  const togglePlayPause = () => {
    if (player.playing) {
      player.pause();
      setIsPlaying(false);
    } else {
      player.play();
      setIsPlaying(true);
    }
  };

  const cycleSpeed = () => {
    const next = (speedIndex + 1) % SPEEDS.length;
    setSpeedIndex(next);
    player.playbackRate = SPEEDS[next];
  };

  const onRefresh = useCallback(async () => {
    if (!userId) return;
    setRefreshing(true);
    await fetchLatestSwing(userId);
    setRefreshing(false);
  }, [userId, fetchLatestSwing]);

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#10b981" />
      </View>
    );
  }

  if (queryError) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorText}>Failed to load swing data.</Text>
        <Text style={[styles.errorText, { fontSize: 12, marginTop: 8, opacity: 0.6 }]}>{queryError}</Text>
      </View>
    );
  }

  if (!swingData) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.loadingText}>No swings yet.</Text>
        <Text style={[styles.errorText, { fontSize: 13, marginTop: 8 }]}>Record your first swing in the Swing Lab tab.</Text>
      </View>
    );
  }

  const isInProgress = swingData.status === 'pending' || swingData.status === 'PROCESSING';
  const isError = swingData.status === 'ERROR';

  // ── BULLETPROOF DATA PARSING ──
  const telemetry = swingData.telemetry_data ?? {};
  const estimatedMetrics = telemetry.estimated_metrics ?? {};
  const coaching = telemetry.coaching_assessment ?? {};
  
  const equipment = telemetry.equipment_insight ?? {};
  const breakdowns = Array.isArray(telemetry.breakdowns) ? telemetry.breakdowns : [];
  const strengths = Array.isArray(telemetry.strengths) ? telemetry.strengths : [];
  const faults = Array.isArray(telemetry.faults) ? telemetry.faults : [];

  const formatSmash = (val: any) => {
    if (!val) return '--';
    const num = Number(val);
    return isNaN(num) ? '--' : num.toFixed(2);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView 
        style={styles.container} 
        contentContainerStyle={styles.contentContainer}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#10b981" colors={['#10b981']} />}
      >
        {/* ── VIDEO ANCHOR ── */}
        <View style={styles.videoWrapper}>
          {videoSource ? (
            <VideoView
              player={player}
              style={styles.video}
              allowsFullscreen
              allowsPictureInPicture
              contentFit="cover"
            />
          ) : (
            <View style={[styles.video, { justifyContent: 'center', alignItems: 'center' }]}>
              <ActivityIndicator color="#10b981" size="large" />
            </View>
          )}

          {/* PGA score badge — top-left, clear of control bar */}
          {!isInProgress && !isError && (
            <View style={styles.overlayScore}>
              <Text style={styles.scoreText}>{coaching.score ?? '--'}</Text>
              <Text style={styles.scoreLabel}>{coaching.score_label ?? 'Awaiting'}</Text>
            </View>
          )}

          {/* Custom playback control bar */}
          {videoSource && (
            <View style={styles.controlBar}>
              <TouchableOpacity onPress={togglePlayPause} style={styles.controlButton} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Text style={styles.controlIcon}>{isPlaying ? '⏸' : '▶'}</Text>
              </TouchableOpacity>
              <View style={styles.controlDivider} />
              <TouchableOpacity onPress={cycleSpeed} style={styles.speedButton} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Text style={styles.speedLabel}>SPEED</Text>
                <Text style={styles.speedValue}>{SPEEDS[speedIndex]}x</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* ── CONDITIONAL BODY ── */}
        {isError ? (
          <View style={styles.pendingStateContainer}>
            <Text style={[styles.pendingStateTitle, { color: '#ef4444' }]}>Analysis Failed</Text>
            <Text style={styles.pendingStateSub}>Something went wrong processing your {swingData.club ?? 'swing'}. Pull down to refresh or re-record.</Text>
          </View>
        ) : isInProgress ? (
          <View style={styles.pendingStateContainer}>
            <ActivityIndicator size="large" color="#10b981" style={styles.pendingSpinner} />
            <Text style={styles.pendingStateTitle}>AI Analysis in Progress...</Text>
            <Text style={styles.pendingStateSub}>Calculating biomechanics and kinetic metrics for your {swingData.club ?? 'swing'}. This will take just a moment.</Text>
          </View>
        ) : (
          <View>
            {/* HARDWARE HUD */}
            <View style={styles.hudContainer}>
              <Text style={styles.sectionTitle}>Hardware Telemetry</Text>
              <View style={styles.telemetryGrid}>
                {[
                  { label: 'Spine Angle',   value: estimatedMetrics.spineAngle ? `${estimatedMetrics.spineAngle}°` : '--', color: '#00FF66', sub: 'Posture' },
                  { label: 'Hip Rotation',  value: estimatedMetrics.hipRotation ? `${estimatedMetrics.hipRotation}°` : '--', color: '#00FF66', sub: 'Clearance' },
                  { label: 'Shoulder Turn', value: estimatedMetrics.shoulderTurn ? `${estimatedMetrics.shoulderTurn}°` : '--', color: '#00FF66', sub: 'Rotation' },
                  { label: 'Swing Speed',  value: estimatedMetrics.swing_speed ? `${estimatedMetrics.swing_speed} mph` : '--', color: '#f1f5f9' },
                  { label: 'Ball Speed',   value: estimatedMetrics.ball_speed ? `${estimatedMetrics.ball_speed} mph` : '--', color: '#f1f5f9' },
                  { label: 'Smash Factor', value: formatSmash(estimatedMetrics.smash_factor), color: '#34d399', sub: 'Efficiency' },
                  { label: 'Tempo Ratio',  value: estimatedMetrics.tempo ? `${estimatedMetrics.tempo}` : '--', color: '#60a5fa', sub: 'Ideal is 3.0:1' },
                ].map((metric, idx) => (
                  <View key={idx} style={styles.metricCard}>
                    <Text style={styles.metricLabel}>{metric.label}</Text>
                    <View style={styles.metricValueRow}>
                      <Text style={[styles.metricValue, { color: metric.color }]}>{metric.value}</Text>
                    </View>
                    {metric.sub && <Text style={styles.metricSub}>{metric.sub}</Text>}
                  </View>
                ))}
              </View>
            </View>

            {/* AI COACH ASSESSMENT */}
            <View style={styles.assessmentCard}>
              <Text style={styles.sectionTitle}>AI Coach Assessment</Text>
              {coaching.ai_coach_assessment ? (
                <Text style={styles.assessmentText}>{coaching.ai_coach_assessment}</Text>
              ) : (
                <Text style={styles.assessmentPlaceholder}>No assessment available for this swing.</Text>
              )}
            </View>

            {/* EQUIPMENT OPTIMIZER */}
            {equipment.insight_text ? (
              <View style={styles.auditCard}>
                <Text style={styles.sectionTitle}>Equipment Optimizer</Text>
                {equipment.shaft_flex_recommendation && (
                  <View style={styles.equipRow}>
                    <Text style={styles.equipLabel}>Shaft Flex</Text>
                    <Text style={styles.equipValue}>{equipment.shaft_flex_recommendation}</Text>
                  </View>
                )}
                {equipment.driver_config_recommendation && (
                  <View style={styles.equipRow}>
                    <Text style={styles.equipLabel}>Driver Config</Text>
                    <Text style={styles.equipValue}>{equipment.driver_config_recommendation}</Text>
                  </View>
                )}
                {equipment.ball_spec_recommendation && (
                  <View style={styles.equipRow}>
                    <Text style={styles.equipLabel}>Ball Spec</Text>
                    <Text style={styles.equipValue}>{equipment.ball_spec_recommendation}</Text>
                  </View>
                )}
                <View style={styles.equipInsightBox}>
                  <Text style={styles.equipInsightText}>{equipment.insight_text}</Text>
                </View>
              </View>
            ) : null}

            {/* STRENGTHS */}
            {strengths.length > 0 && (
              <View style={styles.auditCard}>
                <Text style={styles.strengthsHeader}>WHAT YOU'RE DOING WELL</Text>
                {strengths.map((s: any, i: number) => (
                  <View key={i} style={styles.insightRow}>
                    <View style={styles.insightIconGreen}>
                      <Text style={styles.insightIconText}>✓</Text>
                    </View>
                    <View style={styles.insightBody}>
                      <Text style={styles.insightTitle}>{s.title}</Text>
                      <Text style={styles.insightDesc}>{s.description}</Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* FAULTS */}
            {faults.length > 0 && (
              <View style={styles.auditCard}>
                <Text style={styles.faultsHeader}>PRIORITY FAULTS</Text>
                {faults.map((f: any, i: number) => (
                  <View key={i} style={styles.insightRow}>
                    <View style={styles.insightIconAmber}>
                      <Text style={styles.insightIconText}>!</Text>
                    </View>
                    <View style={styles.insightBody}>
                      <Text style={styles.insightTitle}>{f.title}</Text>
                      <Text style={styles.insightDesc}>{f.description}</Text>
                      {f.drill ? (
                        <View style={styles.drillBox}>
                          <Text style={styles.drillTitle}>Drill</Text>
                          <Text style={styles.drillText}>{f.drill}</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.focusBoxes}>
              <View style={styles.focusBox}>
                <Text style={styles.focusTitleAmber}>Weekly Priority</Text>
                <Text style={styles.focusText}>{coaching.weekly_priority_text ?? 'Upload more swings to generate priorities.'}</Text>
              </View>
              <View style={styles.focusBox}>
                <Text style={styles.focusTitleBlue}>Pro Swing Cue</Text>
                <Text style={styles.focusText}>"{coaching.pro_cue ?? 'Maintain posture.'}"</Text>
              </View>
            </View>

            <View style={styles.auditCard}>
              <Text style={styles.sectionTitle}>Biomechanical Breakdown</Text>

              {breakdowns.length === 0 ? (
                <View style={styles.bioUnavailableCard}>
                  <Text style={styles.bioUnavailableTitle}>Biomechanical Data Unavailable</Text>
                  <Text style={styles.bioUnavailableSub}>
                    Ensure your full body and club are clearly visible in the video.
                  </Text>
                </View>
              ) : (
                <>
                  <View style={styles.tabRowWrapper}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
                      {breakdowns.map((b: any) => (
                        <TouchableOpacity
                          key={b.component || Math.random().toString()}
                          onPress={() => setActive(b.component)}
                          style={[styles.tabButton, activeComponent === b.component && styles.tabButtonActive]}
                        >
                          <Text
                            style={[styles.tabText, activeComponent === b.component && styles.tabTextActive]}
                            numberOfLines={1}
                            ellipsizeMode="tail"
                          >
                            {b.component.length > 20 ? `${b.component.substring(0, 20)}...` : b.component}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </View>

                  {breakdowns
                    .filter((b: any) => b.component === activeComponent)
                    .map((b: any, index: number) => (
                      <View key={index} style={styles.breakdownContent}>
                        <View style={styles.scoreRow}>
                          <Text style={styles.componentScoreLabel}>Component Score</Text>
                          <Text style={styles.componentScoreValue}>{b.score ?? 0} / 100</Text>
                        </View>
                        <View style={styles.progressBarBg}>
                          <View style={[styles.progressBarFill, { width: `${b.score ?? 0}%` }]} />
                        </View>
                        <View style={styles.feedbackBox}>
                          <Text style={styles.feedbackText}>{b.feedback}</Text>
                        </View>
                        {b.pro_tip ? (
                          <View style={styles.proTipBox}>
                            <Text style={styles.proTipLabel}>PRO TIP:</Text>
                            <Text style={styles.proTipText}>{b.pro_tip}</Text>
                          </View>
                        ) : null}
                      </View>
                    ))}
                </>
              )}
            </View>

          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  centerContainer: { flex: 1, backgroundColor: '#020617', alignItems: 'center', justifyContent: 'center' },
  loadingText: { color: '#10b981', marginTop: 16, fontSize: 16, fontWeight: '600' },
  errorText: { color: '#ef4444', fontSize: 16, fontWeight: '500', textAlign: 'center', marginHorizontal: 20 },
  safeArea: { flex: 1, backgroundColor: '#020617' },
  container: { flex: 1 },
  contentContainer: { paddingBottom: 40 },
  videoWrapper: { width: '100%', aspectRatio: 16 / 9, backgroundColor: '#0f172a', position: 'relative', marginBottom: 16 },
  video: { flex: 1, width: '100%', height: '100%' },
  // Score badge moved to top-left to stay clear of the bottom control bar
  overlayScore: { position: 'absolute', top: 12, left: 12, backgroundColor: 'rgba(2, 6, 23, 0.85)', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8, borderLeftWidth: 3, borderLeftColor: '#00FF66' },
  scoreText: { color: '#f1f5f9', fontSize: 24, fontWeight: '900' },
  scoreLabel: { color: '#00FF66', fontSize: 10, textTransform: 'uppercase', letterSpacing: 1, fontWeight: '700' },
  // Custom playback control bar
  controlBar: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 48, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, backgroundColor: 'rgba(2, 6, 23, 0.75)' },
  controlButton: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  controlIcon: { color: '#f1f5f9', fontSize: 18 },
  controlDivider: { width: 1, height: 20, backgroundColor: '#1e293b', marginHorizontal: 12 },
  speedButton: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, justifyContent: 'center' },
  speedLabel: { color: '#64748b', fontSize: 9, fontWeight: '700', letterSpacing: 1 },
  speedValue: { color: '#00FF66', fontSize: 14, fontWeight: '900' },
  // Biomechanical empty state
  assessmentCard: { backgroundColor: '#1e293b', borderRadius: 16, padding: 20, marginHorizontal: 16, marginBottom: 16 },
  assessmentText: { color: '#cbd5e1', fontSize: 14, lineHeight: 24, letterSpacing: 0.1 },
  assessmentPlaceholder: { color: '#475569', fontSize: 13, fontStyle: 'italic' },
  bioUnavailableCard: { backgroundColor: 'rgba(2, 6, 23, 0.5)', borderWidth: 1, borderColor: '#1e293b', borderRadius: 12, padding: 20, alignItems: 'center' },
  bioUnavailableTitle: { color: '#f1f5f9', fontSize: 14, fontWeight: '700', marginBottom: 8, textAlign: 'center' },
  bioUnavailableSub: { color: '#64748b', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  pendingStateContainer: { padding: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0f172a', marginHorizontal: 16, borderRadius: 16, borderWidth: 1, borderColor: '#1e293b', marginTop: 20 },
  pendingSpinner: { marginBottom: 16 },
  pendingStateTitle: { color: '#f1f5f9', fontSize: 18, fontWeight: 'bold', marginBottom: 8 },
  pendingStateSub: { color: '#94a3b8', fontSize: 14, textAlign: 'center', lineHeight: 22 },
  hudContainer: { paddingHorizontal: 16, marginBottom: 16 },
  telemetryGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  metricCard: { width: '48%', backgroundColor: '#0f172a', borderColor: '#1e293b', borderWidth: 1, borderRadius: 12, padding: 16, marginBottom: 12, alignItems: 'center' },
  metricLabel: { color: '#94a3b8', fontSize: 10, fontWeight: '600', textTransform: 'uppercase', marginBottom: 8 },
  metricValueRow: { flexDirection: 'row', alignItems: 'baseline' },
  metricValue: { fontSize: 22, fontWeight: 'bold' },
  metricSub: { color: '#64748b', fontSize: 10, marginTop: 4 },
  focusBoxes: { flexDirection: 'column', gap: 12, paddingHorizontal: 16, marginBottom: 20 },
  focusBox: { backgroundColor: 'rgba(2, 6, 23, 0.5)', borderColor: 'rgba(30, 41, 59, 0.6)', borderWidth: 1, borderRadius: 12, padding: 12 },
  focusTitleAmber: { color: '#fbbf24', fontSize: 10, fontWeight: '700', textTransform: 'uppercase', marginBottom: 4 },
  focusTitleBlue: { color: '#60a5fa', fontSize: 10, fontWeight: '700', textTransform: 'uppercase', marginBottom: 4 },
  focusText: { color: '#cbd5e1', fontSize: 13, lineHeight: 18 },
  auditCard: { backgroundColor: '#0f172a', borderColor: '#1e293b', borderWidth: 1, borderRadius: 16, padding: 20, marginHorizontal: 16, marginBottom: 16 },
  sectionTitle: { color: '#f1f5f9', fontSize: 18, fontWeight: 'bold', marginBottom: 16 },
  
  // FIXED TAB STYLES
  tabRowWrapper: { borderBottomWidth: 1, borderBottomColor: '#1e293b', marginBottom: 16 },
  tabRow: { flexDirection: 'row', paddingBottom: 4 },
  tabButton: { paddingVertical: 8, paddingHorizontal: 16, marginRight: 8, backgroundColor: '#0f172a', borderRadius: 8, borderWidth: 1, borderColor: '#1e293b' },
  tabButtonActive: { borderColor: '#34d399', backgroundColor: 'rgba(52, 211, 153, 0.1)' },
  tabText: { color: '#94a3b8', fontSize: 13, fontWeight: '600' },
  tabTextActive: { color: '#34d399', fontWeight: '800' },
  
  breakdownContent: { marginTop: 8 },
  scoreRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  componentScoreLabel: { color: '#94a3b8', fontSize: 13, fontWeight: '500' },
  componentScoreValue: { color: '#34d399', fontSize: 16, fontWeight: 'bold' },
  progressBarBg: { width: '100%', height: 8, backgroundColor: '#020617', borderRadius: 4, borderWidth: 1, borderColor: '#1e293b', overflow: 'hidden', marginBottom: 16 },
  progressBarFill: { height: '100%', backgroundColor: '#10b981', borderRadius: 4 },
  feedbackBox: { backgroundColor: 'rgba(2, 6, 23, 0.4)', borderColor: 'rgba(30, 41, 59, 0.4)', borderWidth: 1, borderRadius: 12, padding: 16 },
  feedbackText: { color: '#cbd5e1', fontSize: 13, lineHeight: 20 },
  proTipBox: { flexDirection: 'row', alignItems: 'flex-start', backgroundColor: 'rgba(14, 165, 233, 0.08)', borderWidth: 1, borderColor: '#0ea5e9', borderRadius: 10, padding: 12, marginTop: 10, gap: 6 },
  proTipLabel: { color: '#0ea5e9', fontSize: 11, fontWeight: '900', letterSpacing: 0.5, marginTop: 1 },
  proTipText: { color: '#bae6fd', fontSize: 13, lineHeight: 19, flex: 1 },
  strengthsHeader: { color: '#34d399', fontSize: 12, fontWeight: '700', marginBottom: 12 },
  faultsHeader: { color: '#fbbf24', fontSize: 12, fontWeight: '700', marginBottom: 12 },
  // Equipment Optimizer
  equipRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#1e293b' },
  equipLabel: { color: '#64748b', fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, flex: 1 },
  equipValue: { color: '#f1f5f9', fontSize: 13, flex: 2, textAlign: 'right', lineHeight: 18 },
  equipInsightBox: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#1e293b' },
  equipInsightText: { color: '#94a3b8', fontSize: 13, lineHeight: 20 },
  // Strengths & Faults rows
  insightRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 16 },
  insightIconGreen: { width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(0, 255, 102, 0.15)', borderWidth: 1, borderColor: '#00FF66', justifyContent: 'center', alignItems: 'center', marginRight: 12, marginTop: 1 },
  insightIconAmber: { width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(251, 191, 36, 0.15)', borderWidth: 1, borderColor: '#fbbf24', justifyContent: 'center', alignItems: 'center', marginRight: 12, marginTop: 1 },
  insightIconText: { fontSize: 11, fontWeight: '900', color: '#f1f5f9' },
  insightBody: { flex: 1 },
  insightTitle: { color: '#f1f5f9', fontSize: 14, fontWeight: '700', marginBottom: 4 },
  insightDesc: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
  drillBox: { backgroundColor: '#020617', borderColor: 'rgba(245, 158, 11, 0.2)', borderWidth: 1, borderRadius: 10, padding: 12, marginTop: 10 },
  drillTitle: { color: '#fbbf24', fontSize: 12, fontWeight: 'bold', marginBottom: 4 },
  drillText: { color: '#cbd5e1', fontSize: 12, lineHeight: 18 }
});