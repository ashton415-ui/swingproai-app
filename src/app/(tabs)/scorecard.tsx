import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, KeyboardAvoidingView, Platform, Alert, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { supabase } from '../../utils/supabase';

interface FormState {
  courseName: string;
  totalScore: string;
  totalPutts: string;
  girPercentage: string;
  fairwaysHit: string;
}

const EMPTY_FORM: FormState = {
  courseName: '',
  totalScore: '',
  totalPutts: '',
  girPercentage: '',
  fairwaysHit: '',
};

function Field({
  label, value, onChangeText, placeholder, keyboardType = 'default', hint,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  keyboardType?: 'default' | 'numeric';
  hint?: string;
}) {
  return (
    <View style={styles.fieldWrapper}>
      <View style={styles.fieldHeader}>
        <Text style={styles.fieldLabel}>{label}</Text>
        {hint ? <Text style={styles.fieldHint}>{hint}</Text> : null}
      </View>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#475569"
        keyboardType={keyboardType}
        returnKeyType="done"
        selectTextOnFocus
      />
    </View>
  );
}

export default function ScorecardScreen() {
  const router = useRouter();
  const [form, setForm]     = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const set = (key: keyof FormState) => (val: string) =>
    setForm((f) => ({ ...f, [key]: val }));

  const handleSave = async () => {
    if (!form.courseName.trim()) {
      Alert.alert('Missing Field', 'Course Name is required.');
      return;
    }
    if (!form.totalScore.trim()) {
      Alert.alert('Missing Field', 'Total Score is required.');
      return;
    }

    const score = parseInt(form.totalScore, 10);
    if (isNaN(score) || score < 1) {
      Alert.alert('Invalid Score', 'Please enter a valid Total Score.');
      return;
    }

    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated. Please sign in again.');

      const { error } = await supabase.from('rounds').insert([{
        user_id:        user.id,
        course_name:    form.courseName.trim(),
        total_score:    score,
        total_putts:    parseInt(form.totalPutts, 10)    || 0,
        gir_percentage: parseInt(form.girPercentage, 10) || 0,
        fairways_hit:   parseInt(form.fairwaysHit, 10)   || 0,
      }]);

      if (error) throw error;

      Alert.alert(
        'Round Saved',
        `${form.courseName.trim()} — ${score} strokes logged.`,
        [{
          text: 'View Dashboard',
          onPress: () => {
            setForm(EMPTY_FORM);
            router.replace('/(tabs)');
          },
        }],
      );
    } catch (err: any) {
      Alert.alert('Save Failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Log Round</Text>
            <Text style={styles.headerSub}>Manual scorecard entry</Text>
          </View>

          {/* Course Info card */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Course Info</Text>
            <Field
              label="Course Name"
              value={form.courseName}
              onChangeText={set('courseName')}
              placeholder="e.g., Pebble Beach"
            />
          </View>

          {/* Score card */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Score</Text>
            <Field
              label="Total Score"
              value={form.totalScore}
              onChangeText={set('totalScore')}
              placeholder="e.g., 82"
              keyboardType="numeric"
              hint="Required"
            />
            <Field
              label="Total Putts"
              value={form.totalPutts}
              onChangeText={set('totalPutts')}
              placeholder="e.g., 33"
              keyboardType="numeric"
            />
          </View>

          {/* Stat Tracking card */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Stat Tracking</Text>
            <Field
              label="GIR %"
              value={form.girPercentage}
              onChangeText={set('girPercentage')}
              placeholder="e.g., 44"
              keyboardType="numeric"
              hint="Greens in Regulation"
            />
            <Field
              label="Fairways Hit"
              value={form.fairwaysHit}
              onChangeText={set('fairwaysHit')}
              placeholder="e.g., 9"
              keyboardType="numeric"
            />
          </View>

          {/* Save button */}
          <TouchableOpacity
            style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
            onPress={handleSave}
            disabled={saving}
            activeOpacity={0.85}
          >
            {saving
              ? <ActivityIndicator color="#020617" />
              : <Text style={styles.saveBtnText}>Save Round</Text>
            }
          </TouchableOpacity>

          <Text style={styles.footerNote}>
            iGolf course linking and automatic handicap calculation coming in v2.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea:      { flex: 1, backgroundColor: '#020617' },
  flex:          { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 48 },

  header: { paddingTop: 8, paddingBottom: 24 },
  headerTitle: { color: '#f1f5f9', fontSize: 24, fontWeight: '900', letterSpacing: 0.3 },
  headerSub:   { color: '#64748b', fontSize: 13, marginTop: 3 },

  card: {
    backgroundColor: '#0f172a',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  cardTitle: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 18,
  },

  fieldWrapper: { marginBottom: 16 },
  fieldHeader:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 },
  fieldLabel:   { color: '#cbd5e1', fontSize: 14, fontWeight: '600' },
  fieldHint:    { color: '#00FF66', fontSize: 11, fontWeight: '700' },

  input: {
    backgroundColor: '#020617',
    borderWidth: 1,
    borderColor: '#1e293b',
    borderRadius: 10,
    color: '#f1f5f9',
    fontSize: 16,
    padding: 14,
    minHeight: 50,
  },

  saveBtn: {
    backgroundColor: '#00FF66',
    borderRadius: 14,
    padding: 18,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 16,
    minHeight: 56,
    justifyContent: 'center',
  },
  saveBtnDisabled: { opacity: 0.5 },
  saveBtnText:     { color: '#020617', fontSize: 16, fontWeight: '900', letterSpacing: 0.3 },

  footerNote: {
    color: '#334155',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
});
