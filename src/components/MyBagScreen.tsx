import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Modal, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../utils/supabase'; 

// GUARANTEED DEVELOPMENT BYPASS ID
const DEV_DUMMY_ID = '00000000-0000-0000-0000-000000000000';

const CLUB_TYPES = [
  'Driver', 'Fairway Wood', 'Hybrid', 'Iron Set', 'Driving Iron', 'Individual Iron', 'Wedge', 'Putter'
];

const MANUFACTURERS = [
  'Callaway', 'Titleist', 'TaylorMade', 'PING', 'Cobra', 'Mizuno', 'PXG', 'Srixon', 'Cleveland', 'Wilson',
  'Odyssey', 'Scotty Cameron', 'Bettinardi', 'L.A.B. Golf', 'Evnroll', 'Miura', 'Other'
];

export default function MyBagScreen() {
  const [clubs, setClubs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalVisible, setModalVisible] = useState(false);
  
  const [clubType, setClubType] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [shaftFlex, setShaftFlex] = useState('');
  const [loft, setLoft] = useState('');

  useEffect(() => {
    fetchMyBag();
  }, []);

  const fetchMyBag = async () => {
    try {
      setLoading(true);
      const { data: { user } } = await supabase.auth.getUser();
      
      // Forces the exact same ID for reading
      const currentUserId = user ? user.id : DEV_DUMMY_ID;

      const { data, error } = await supabase
        .from('user_bags')
        .select('*')
        .eq('user_id', currentUserId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setClubs(data || []);
    } catch (error: any) {
      console.error('Error fetching bag:', error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAddClub = async () => {
    if (!clubType || !make || !model) {
      Alert.alert('Required Fields', 'Please select a Club Type, select a Manufacturer, and type in the Model.');
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      // Forces the exact same ID for writing
      const currentUserId = user ? user.id : DEV_DUMMY_ID;

      const newClub = {
        user_id: currentUserId,
        club_type: clubType,
        make: make,
        model: model,
        shaft_flex: shaftFlex || null,
        loft: loft ? parseFloat(loft) : null,
      };

      const { error } = await supabase.from('user_bags').insert([newClub]);
      if (error) throw error;

      setClubType('');
      setMake('');
      setModel('');
      setShaftFlex('');
      setLoft('');
      setModalVisible(false);
      
      fetchMyBag();
    } catch (error: any) {
      console.error('Error adding club:', error.message);
    }
  };

  const deleteClub = async (id: string) => {
    try {
      const { error } = await supabase.from('user_bags').delete().eq('id', id);
      if (error) throw error;
      fetchMyBag();
    } catch (error: any) {
      console.error('Error deleting club:', error.message);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>MY BAG</Text>
        <TouchableOpacity style={styles.addButton} onPress={() => setModalVisible(true)}>
          <Text style={styles.addButtonText}>+ ADD CLUB</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#10b981" />
        </View>
      ) : (
        <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer}>
          {clubs.length === 0 ? (
            <View style={styles.emptyStateContainer}>
              <Text style={styles.emptyStateText}>Your bag is empty.</Text>
              <Text style={styles.emptyStateSubtext}>Add your equipment to personalize your SwingPro AI analysis.</Text>
            </View>
          ) : (
            clubs.map((club) => (
              <View key={club.id} style={styles.clubCard}>
                <View style={styles.clubHeader}>
                  <Text style={styles.clubType}>{club.club_type}</Text>
                  <TouchableOpacity onPress={() => deleteClub(club.id)}>
                    <Text style={styles.deleteText}>REMOVE</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.clubMakeModel}>{club.make} {club.model}</Text>
                
                <View style={styles.specsRow}>
                  {club.shaft_flex && (
                    <View style={styles.specBadge}>
                      <Text style={styles.specBadgeText}>FLEX: {club.shaft_flex}</Text>
                    </View>
                  )}
                  {club.loft && (
                    <View style={styles.specBadge}>
                      <Text style={styles.specBadgeText}>LOFT: {club.loft}°</Text>
                    </View>
                  )}
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}

      <Modal visible={isModalVisible} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add New Equipment</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Text style={styles.closeText}>CANCEL</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              
              <Text style={styles.inputLabel}>Club Type</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                {CLUB_TYPES.map(type => (
                  <TouchableOpacity 
                    key={type} 
                    style={[styles.chip, clubType === type && styles.chipActive]}
                    onPress={() => setClubType(type)}
                  >
                    <Text style={[styles.chipText, clubType === type && styles.chipTextActive]}>{type}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={styles.inputLabel}>Manufacturer</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                {MANUFACTURERS.map(brand => (
                  <TouchableOpacity 
                    key={brand} 
                    style={[styles.chip, make === brand && styles.chipActive]}
                    onPress={() => setMake(brand)}
                  >
                    <Text style={[styles.chipText, make === brand && styles.chipTextActive]}>{brand}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={styles.inputLabel}>Model (e.g., Paradym Ai Smoke, Phantom X 5.5)</Text>
              <TextInput style={styles.input} placeholderTextColor="#64748b" placeholder="Type Model Name" value={model} onChangeText={setModel} />

              <Text style={styles.inputLabel}>Shaft Flex (Optional)</Text>
              <TextInput style={styles.input} placeholderTextColor="#64748b" placeholder="e.g., Stiff, X-Stiff, Regular" value={shaftFlex} onChangeText={setShaftFlex} />

              <Text style={styles.inputLabel}>Loft in Degrees (Optional)</Text>
              <TextInput style={styles.input} placeholderTextColor="#64748b" placeholder="e.g., 10.5" keyboardType="numeric" value={loft} onChangeText={setLoft} />

              <TouchableOpacity style={styles.submitButton} onPress={handleAddClub}>
                <Text style={styles.submitButtonText}>SAVE TO BAG</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#020617' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: '#1e293b' },
  headerTitle: { color: '#f1f5f9', fontSize: 24, fontWeight: '900', letterSpacing: 1 },
  addButton: { backgroundColor: 'rgba(16, 185, 129, 0.1)', borderColor: '#10b981', borderWidth: 1, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8 },
  addButtonText: { color: '#10b981', fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { flex: 1 },
  contentContainer: { padding: 16, paddingBottom: 40 },
  emptyStateContainer: { marginTop: 60, alignItems: 'center', paddingHorizontal: 20 },
  emptyStateText: { color: '#f1f5f9', fontSize: 18, fontWeight: 'bold', marginBottom: 8 },
  emptyStateSubtext: { color: '#94a3b8', fontSize: 14, textAlign: 'center', lineHeight: 22 },
  clubCard: { backgroundColor: '#0f172a', borderColor: '#1e293b', borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 16 },
  clubHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  clubType: { color: '#10b981', fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
  deleteText: { color: '#ef4444', fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },
  clubMakeModel: { color: '#f1f5f9', fontSize: 20, fontWeight: '800', marginBottom: 12 },
  specsRow: { flexDirection: 'row', gap: 8 },
  specBadge: { backgroundColor: '#020617', borderColor: '#334155', borderWidth: 1, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  specBadgeText: { color: '#cbd5e1', fontSize: 10, fontWeight: '600', textTransform: 'uppercase' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.9)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#0f172a', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, minHeight: '85%', borderColor: '#1e293b', borderWidth: 1 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  modalTitle: { color: '#f1f5f9', fontSize: 20, fontWeight: 'bold' },
  closeText: { color: '#94a3b8', fontSize: 12, fontWeight: 'bold', letterSpacing: 1 },
  inputLabel: { color: '#94a3b8', fontSize: 12, fontWeight: '600', marginBottom: 12, textTransform: 'uppercase' },
  chipScroll: { marginBottom: 24 },
  chip: { backgroundColor: '#020617', borderColor: '#1e293b', borderWidth: 1, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, marginRight: 8, height: 40, justifyContent: 'center' },
  chipActive: { backgroundColor: 'rgba(16, 185, 129, 0.15)', borderColor: '#10b981' },
  chipText: { color: '#94a3b8', fontSize: 13, fontWeight: '600' },
  chipTextActive: { color: '#10b981', fontWeight: '800' },
  input: { backgroundColor: '#020617', borderColor: '#1e293b', borderWidth: 1, borderRadius: 8, color: '#f1f5f9', padding: 14, fontSize: 16, marginBottom: 20 },
  submitButton: { backgroundColor: '#10b981', padding: 16, borderRadius: 8, alignItems: 'center', marginTop: 10, marginBottom: 40 },
  submitButtonText: { color: '#020617', fontSize: 14, fontWeight: '800', letterSpacing: 1 },
});