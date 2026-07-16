import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const ACCENT = '#00FF66';
const BG = '#121212';
const SURFACE = '#1A1A1A';
const BORDER = '#2A2A2A';
const TEXT_PRIMARY = '#FFFFFF';
const TEXT_SECONDARY = '#888888';

const PLANNED_SYSTEMS = [
  {
    name: 'GPS Tracking & Live Positioning',
    desc: 'Real-time golfer location overlaid on per-course SVG maps',
  },
  {
    name: 'Topographic Undulation Grids',
    desc: 'Per-green slope contour rendering with break-line vectors',
  },
  {
    name: 'AR Target Projection Logic',
    desc: 'Augmented reality pin and hazard overlays via device camera',
  },
  {
    name: 'Hazard & Boundary Engine',
    desc: 'Dynamic OB, water, and bunker proximity alerts',
  },
  {
    name: 'Wind Vector & Elevation Delta',
    desc: 'Environmental modifiers piped into shot-distance calculations',
  },
];

export default function CourseHubScreen() {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <Text style={styles.headerEyebrow}>SwingProAI</Text>
        <Text style={styles.headerTitle}>Course Hub</Text>
        <Text style={styles.headerSubtitle}>Map & Green Engine</Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 24 },
        ]}
        showsVerticalScrollIndicator={false}>

        <View style={styles.placeholder}>
          <Text style={styles.placeholderGlyph}>⛳</Text>
          <Text style={styles.placeholderTitle}>Map & Green Engine Idle</Text>
          <Text style={styles.placeholderBody}>
            This is the future home for GPS tracking, topographic undulation grids,
            and AR target projection logic — the full suite of spatial course
            intelligence for SwingProAI.
          </Text>
        </View>

        <View style={styles.systemList}>
          <Text style={styles.sectionLabel}>PLANNED SYSTEMS</Text>
          {PLANNED_SYSTEMS.map((system, index) => (
            <View key={index} style={styles.systemRow}>
              <View style={styles.systemDot} />
              <View style={styles.systemText}>
                <Text style={styles.systemName}>{system.name}</Text>
                <Text style={styles.systemDesc}>{system.desc}</Text>
              </View>
            </View>
          ))}
        </View>

        <View style={styles.statusBadge}>
          <View style={styles.statusDot} />
          <Text style={styles.statusLabel}>ENGINE STATUS: IDLE</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: BG,
  },
  header: {
    paddingHorizontal: 24,
    paddingBottom: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: BORDER,
  },
  headerEyebrow: {
    color: ACCENT,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  headerTitle: {
    color: TEXT_PRIMARY,
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    color: TEXT_SECONDARY,
    fontSize: 14,
    marginTop: 2,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 24,
    gap: 24,
  },
  placeholder: {
    borderWidth: 1.5,
    borderColor: BORDER,
    borderStyle: 'dashed',
    borderRadius: 16,
    padding: 32,
    alignItems: 'center',
    backgroundColor: SURFACE,
    gap: 12,
  },
  placeholderGlyph: {
    fontSize: 48,
  },
  placeholderTitle: {
    color: TEXT_PRIMARY,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.3,
  },
  placeholderBody: {
    color: TEXT_SECONDARY,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 22,
  },
  systemList: {
    gap: 10,
  },
  sectionLabel: {
    color: ACCENT,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  systemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: SURFACE,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: BORDER,
  },
  systemDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: ACCENT,
    marginTop: 4,
    flexShrink: 0,
  },
  systemText: {
    flex: 1,
    gap: 3,
  },
  systemName: {
    color: TEXT_PRIMARY,
    fontSize: 14,
    fontWeight: '600',
  },
  systemDesc: {
    color: TEXT_SECONDARY,
    fontSize: 12,
    lineHeight: 18,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 100,
    borderWidth: 1,
    borderColor: BORDER,
    alignSelf: 'center',
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#444444',
  },
  statusLabel: {
    color: TEXT_SECONDARY,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
});
