import React, { useState, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert, Modal, TextInput, ScrollView,
  KeyboardAvoidingView, Platform, Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { supabase } from '../../utils/supabase';

const MAX_CLUBS = 14;

const CLUB_TYPES   = ['Driver', 'Wood', 'Hybrid', 'Iron', 'Wedge', 'Putter'];
const BRANDS       = ['Callaway', 'TaylorMade', 'Titleist', 'Ping', 'Cobra', 'Mizuno', 'Srixon', 'PXG', 'Cleveland', 'Other'];
const FLEX_OPTIONS = ['Regular', 'Stiff', 'X-Stiff', 'Senior', 'Ladies'];
const IRON_NUMBERS = ['2', '3', '4', '5', '6', '7', '8', '9'];
const WEDGE_TYPES  = ['PW', 'GW', 'SW', 'LW', '48°', '50°', '52°', '54°', '56°', '58°', '60°'];

interface Club {
  id: string;
  club_type: string;
  brand: string;
  model: string;
  specs: string | null;
  created_at: string;
}

interface FormState {
  club_type: string;
  brand: string;
  model: string;
  shaftFlex: string;
  ironNumber: string;
  wedgeType: string;
  loft: string;
}

const EMPTY_FORM: FormState = {
  club_type: 'Driver',
  brand: 'Callaway',
  model: '',
  shaftFlex: 'Stiff',
  ironNumber: '7',
  wedgeType: 'SW',
  loft: '',
};

function buildSpecs(form: FormState): string | null {
  if (form.club_type === 'Putter') return null;
  if (form.club_type === 'Iron')
    return `${form.ironNumber}-Iron / ${form.shaftFlex}`;
  if (form.club_type === 'Wedge')
    return `${form.wedgeType} / ${form.shaftFlex}`;
  if (form.club_type === 'Driver' || form.club_type === 'Wood')
    return form.loft.trim() ? `${form.loft.trim()}° / ${form.shaftFlex}` : form.shaftFlex;
  // Hybrid and anything else
  return form.shaftFlex;
}

function parseSpecs(specs: string | null, clubType: string): Partial<FormState> {
  if (!specs) return {};
  const [first = '', second = ''] = specs.split(' / ');
  const flex = FLEX_OPTIONS.includes(second) ? second : 'Stiff';
  if (clubType === 'Iron') {
    const m = first.match(/^(\d+)-Iron$/);
    return { ironNumber: m?.[1] ?? '7', shaftFlex: flex };
  }
  if (clubType === 'Wedge')
    return { wedgeType: WEDGE_TYPES.includes(first) ? first : 'SW', shaftFlex: flex };
  if (clubType === 'Driver' || clubType === 'Wood') {
    const m = first.match(/^([\d.]+)°$/);
    return { loft: m?.[1] ?? '', shaftFlex: flex };
  }
  // Hybrid: specs is just the flex string
  return { shaftFlex: FLEX_OPTIONS.includes(first) ? first : 'Stiff' };
}

function ClubCard({ item, onEdit, onDelete }: { item: Club; onEdit: () => void; onDelete: () => void }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardAccent} />
      <View style={styles.cardBody}>
        <View style={styles.cardTop}>
          <View style={styles.cardMeta}>
            <View style={styles.typeBadge}>
              <Text style={styles.typeBadgeText}>{item.club_type}</Text>
            </View>
            {item.specs ? <Text style={styles.specsText}>{item.specs}</Text> : null}
          </View>
          <View style={styles.cardActions}>
            <TouchableOpacity style={styles.editBtn} onPress={onEdit} hitSlop={8}>
              <Text style={styles.editBtnText}>Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.deleteBtn} onPress={onDelete} hitSlop={8}>
              <Text style={styles.deleteBtnText}>✕</Text>
            </TouchableOpacity>
          </View>
        </View>
        <Text style={styles.clubName}>{item.brand} {item.model}</Text>
      </View>
    </View>
  );
}

function PillRow<T extends string>({
  label, options, selected, onSelect,
}: { label: string; options: T[]; selected: T; onSelect: (v: T) => void }) {
  return (
    <>
      <Text style={styles.formLabel}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.pillRow}>
        {options.map((opt) => (
          <TouchableOpacity
            key={opt}
            style={[styles.pill, selected === opt && styles.pillActive]}
            onPress={() => onSelect(opt)}
          >
            <Text style={[styles.pillText, selected === opt && styles.pillTextActive]}>{opt}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </>
  );
}

export default function MyBagScreen() {
  const [clubs, setClubs]       = useState<Club[]>([]);
  const [loading, setLoading]   = useState(true);
  const [saving, setSaving]     = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm]         = useState<FormState>(EMPTY_FORM);

  const set = <K extends keyof FormState>(key: K, val: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: val }));

  const fetchClubs = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data, error } = await supabase
        .from('user_clubs')
        .select('id, club_type, brand, model, specs, created_at')
        .eq('user_id', user.id)
        .order('created_at', { ascending: true });
      if (error) throw error;
      setClubs((data as Club[]) ?? []);
    } catch (err: any) {
      Alert.alert('Error', err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      fetchClubs();
    }, [fetchClubs])
  );

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowModal(true);
  };

  const openEdit = (club: Club) => {
    setEditingId(club.id);
    setForm({
      ...EMPTY_FORM,
      club_type: club.club_type,
      brand: club.brand,
      model: club.model,
      ...parseSpecs(club.specs, club.club_type),
    });
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingId(null);
  };

  const handleSave = async () => {
    if (!form.model.trim()) {
      Alert.alert('Missing Info', 'Please enter the club model.');
      return;
    }
    setSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');

      const payload = {
        club_type: form.club_type,
        brand: form.brand,
        model: form.model.trim(),
        specs: buildSpecs(form),
      };

      if (editingId) {
        const { error } = await supabase
          .from('user_clubs')
          .update(payload)
          .eq('id', editingId)
          .eq('user_id', user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('user_clubs')
          .insert([{ ...payload, user_id: user.id }]);
        if (error) throw error;
      }

      closeModal();
      await fetchClubs();
    } catch (err: any) {
      Alert.alert('Save Failed', err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (club: Club) => {
    Alert.alert(
      'Remove Club',
      `Remove ${club.brand} ${club.model} from your bag?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              const { data: { user } } = await supabase.auth.getUser();
              if (!user) return;
              const { error } = await supabase
                .from('user_clubs')
                .delete()
                .eq('id', club.id)
                .eq('user_id', user.id);
              if (error) throw error;
              await fetchClubs();
            } catch (err: any) {
              Alert.alert('Delete Failed', err.message);
            }
          },
        },
      ]
    );
  };

  const atLimit = clubs.length >= MAX_CLUBS;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>My Bag</Text>
          <Text style={styles.headerSub}>{clubs.length} / {MAX_CLUBS} clubs</Text>
        </View>
        <TouchableOpacity
          style={[styles.addButton, atLimit && styles.addButtonDisabled]}
          onPress={openAdd}
          disabled={atLimit}
          activeOpacity={0.8}
        >
          <Text style={[styles.addButtonText, atLimit && styles.addButtonTextDisabled]}>
            + Add Club
          </Text>
        </TouchableOpacity>
      </View>

      {atLimit && (
        <View style={styles.limitBanner}>
          <Text style={styles.limitBannerText}>PGA Tour Limit Reached (14/14)</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#00FF66" />
        </View>
      ) : (
        <FlatList
          data={clubs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={clubs.length === 0 ? styles.emptyContainer : styles.listContent}
          renderItem={({ item }) => (
            <ClubCard
              item={item}
              onEdit={() => openEdit(item)}
              onDelete={() => handleDelete(item)}
            />
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>Bag is Empty</Text>
              <Text style={styles.emptySub}>Add up to 14 clubs to build your PGA-legal bag.</Text>
            </View>
          }
        />
      )}

      <Modal visible={showModal} animationType="slide" transparent onRequestClose={closeModal}>
        <Pressable style={styles.modalOverlay} onPress={closeModal}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.modalTitle}>
                  {editingId ? 'Edit Club' : 'Add Club'}
                </Text>

                {/* Club Type */}
                <PillRow
                  label="Club Type"
                  options={CLUB_TYPES}
                  selected={form.club_type}
                  onSelect={(v) => set('club_type', v)}
                />

                {/* Brand */}
                <PillRow
                  label="Brand"
                  options={BRANDS}
                  selected={form.brand}
                  onSelect={(v) => set('brand', v)}
                />

                {/* Model */}
                <Text style={styles.formLabel}>Model</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g., Paradym, TSR3, CB"
                  placeholderTextColor="#475569"
                  value={form.model}
                  onChangeText={(v) => set('model', v)}
                  returnKeyType="done"
                />

                {/* Iron Number selector */}
                {form.club_type === 'Iron' && (
                  <PillRow
                    label="Iron Number"
                    options={IRON_NUMBERS}
                    selected={form.ironNumber}
                    onSelect={(v) => set('ironNumber', v)}
                  />
                )}

                {/* Wedge Type selector */}
                {form.club_type === 'Wedge' && (
                  <PillRow
                    label="Wedge Type / Loft"
                    options={WEDGE_TYPES}
                    selected={form.wedgeType}
                    onSelect={(v) => set('wedgeType', v)}
                  />
                )}

                {/* Loft input for Driver / Wood */}
                {(form.club_type === 'Driver' || form.club_type === 'Wood') && (
                  <>
                    <Text style={styles.formLabel}>Loft (°)</Text>
                    <TextInput
                      style={[styles.input, styles.inputNarrow]}
                      placeholder="e.g., 10.5"
                      placeholderTextColor="#475569"
                      keyboardType="decimal-pad"
                      value={form.loft}
                      onChangeText={(v) => set('loft', v)}
                      returnKeyType="done"
                    />
                  </>
                )}

                {/* Shaft Flex — hidden for Putter */}
                {form.club_type !== 'Putter' && (
                  <PillRow
                    label="Shaft Flex"
                    options={FLEX_OPTIONS}
                    selected={form.shaftFlex}
                    onSelect={(v) => set('shaftFlex', v)}
                  />
                )}

                {/* Specs preview */}
                {form.club_type !== 'Putter' && (
                  <View style={styles.specsPreview}>
                    <Text style={styles.specsPreviewLabel}>Saves as</Text>
                    <Text style={styles.specsPreviewValue}>{buildSpecs(form)}</Text>
                  </View>
                )}

                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.cancelBtn} onPress={closeModal}>
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
                    onPress={handleSave}
                    disabled={saving}
                  >
                    {saving
                      ? <ActivityIndicator color="#020617" size="small" />
                      : <Text style={styles.saveBtnText}>{editingId ? 'Save Changes' : 'Add to Bag'}</Text>
                    }
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </KeyboardAvoidingView>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#020617' },
  center:   { flex: 1, justifyContent: 'center', alignItems: 'center' },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 16,
  },
  headerTitle: { color: '#f1f5f9', fontSize: 24, fontWeight: '900', letterSpacing: 0.3 },
  headerSub:   { color: '#64748b', fontSize: 13, marginTop: 2 },

  addButton: {
    backgroundColor: '#00FF66',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 10,
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addButtonDisabled:     { backgroundColor: '#1e293b' },
  addButtonText:         { color: '#020617', fontSize: 14, fontWeight: '800' },
  addButtonTextDisabled: { color: '#475569' },

  limitBanner: {
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: 'rgba(251,191,36,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.3)',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  limitBannerText: { color: '#fbbf24', fontSize: 13, fontWeight: '700', textAlign: 'center' },

  listContent:    { paddingHorizontal: 16, paddingBottom: 32 },
  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty:          { alignItems: 'center', paddingHorizontal: 40 },
  emptyTitle:     { color: '#f1f5f9', fontSize: 18, fontWeight: '700', marginBottom: 8 },
  emptySub:       { color: '#64748b', fontSize: 14, textAlign: 'center', lineHeight: 20 },

  card: {
    flexDirection: 'row',
    backgroundColor: '#1e293b',
    borderRadius: 14,
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#334155',
  },
  cardAccent: { width: 4, backgroundColor: '#00FF66' },
  cardBody:   { flex: 1, padding: 14 },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  cardMeta:    { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  typeBadge: {
    backgroundColor: 'rgba(0,255,102,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(0,255,102,0.3)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  typeBadgeText: { color: '#00FF66', fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  specsText:     { color: '#64748b', fontSize: 12, flexShrink: 1 },

  cardActions: { flexDirection: 'row', gap: 8 },
  editBtn: {
    backgroundColor: '#334155',
    borderRadius: 6,
    paddingVertical: 5,
    paddingHorizontal: 12,
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  editBtnText:   { color: '#94a3b8', fontSize: 12, fontWeight: '700' },
  deleteBtn: {
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.25)',
    borderRadius: 6,
    paddingVertical: 5,
    paddingHorizontal: 12,
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteBtnText: { color: '#ef4444', fontSize: 13, fontWeight: '800' },
  clubName:      { color: '#f1f5f9', fontSize: 16, fontWeight: '700' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalSheet: {
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingBottom: Platform.OS === 'ios' ? 40 : 24,
    maxHeight: '92%',
  },
  modalTitle: { color: '#f1f5f9', fontSize: 20, fontWeight: '900', marginBottom: 20 },

  formLabel: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 8,
  },
  pillRow: { marginBottom: 16 },
  pill: {
    backgroundColor: '#020617',
    borderColor: '#1e293b',
    borderWidth: 1,
    borderRadius: 20,
    paddingVertical: 8,
    paddingHorizontal: 16,
    marginRight: 8,
    minHeight: 44,
    justifyContent: 'center',
  },
  pillActive:         { backgroundColor: '#00FF66', borderColor: '#00FF66' },
  pillText:           { color: '#94a3b8', fontSize: 13, fontWeight: '600' },
  pillTextActive:     { color: '#020617', fontWeight: '800' },

  input: {
    backgroundColor: '#020617',
    borderColor: '#1e293b',
    borderWidth: 1,
    borderRadius: 10,
    color: '#f1f5f9',
    padding: 14,
    fontSize: 14,
    marginBottom: 16,
    minHeight: 44,
  },
  inputNarrow: { width: 120 },

  specsPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(0,255,102,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(0,255,102,0.2)',
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 20,
  },
  specsPreviewLabel: { color: '#64748b', fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 },
  specsPreviewValue: { color: '#00FF66', fontSize: 13, fontWeight: '700' },

  modalActions:  { flexDirection: 'row', gap: 12, marginTop: 4 },
  cancelBtn: {
    flex: 1,
    backgroundColor: '#1e293b',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    minHeight: 44,
    justifyContent: 'center',
  },
  cancelBtnText: { color: '#94a3b8', fontSize: 14, fontWeight: '700' },
  saveBtn: {
    flex: 2,
    backgroundColor: '#00FF66',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    minHeight: 44,
    justifyContent: 'center',
  },
  saveBtnDisabled: { opacity: 0.5 },
  saveBtnText:     { color: '#020617', fontSize: 14, fontWeight: '800' },
});
