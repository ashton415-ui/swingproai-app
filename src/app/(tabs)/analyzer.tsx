import React, { useState, useRef, useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Alert, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { useRouter, useFocusEffect } from 'expo-router';
import { Accelerometer } from 'expo-sensors';
import * as ImagePicker from 'expo-image-picker';
import { Video as VideoCompressor } from 'react-native-compressor';
import { supabase } from '../../utils/supabase';

const { width, height } = Dimensions.get('window');

export default function AnalyzerScreen() {
  const router = useRouter();
  const cameraRef = useRef<any>(null);
  
  // Permissions
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [micPermission, requestMicPermission] = useMicrophonePermissions();

  // Core State
  const [isRecording, setIsRecording] = useState(false);
  const [clubs, setClubs] = useState<any[]>([]);
  const [selectedClub, setSelectedClub] = useState<any>(null);
  const [loadingBag, setLoadingBag] = useState(true);

  // Sensor State
  const [sensorData, setSensorData] = useState({ x: 0, y: 0, z: 0 });

  // Dynamic UI Variables
  const isPutting = selectedClub?.club_type === 'Putter';
  const labTitle = isPutting ? 'Putting Lab' : 'Swing Lab';
  const activeColor = isPutting ? '#06b6d4' : '#00FF66';
  const slopeDegree = (sensorData.x * 90).toFixed(1);

  // 1. Fetch User's Bag
  useFocusEffect(
    useCallback(() => {
      let isActive = true;
      const fetchMyBag = async () => {
        try {
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) return;

          // Removed the lazy created_at order to allow premium client-side sorting
          const { data, error } = await supabase
            .from('user_clubs') // <--- Correct table
            .select('*');

          if (error) throw error;

          if (isActive) {
            // Premium Golf Bag Sorting Logic (Bulletproofed)
            const sortOrder: Record<string, number> = { 
              'driver': 1, 
              'fairway wood': 2, 
              'hybrid': 3, 
              'iron': 4, 
              'wedge': 5, 
              'putter': 6 
            };
            
            const sortedBag = (data || []).sort((a, b) => {
              // Safely lowercase the club type to catch database formatting errors
              const typeA = (a.club_type || '').toLowerCase();
              const typeB = (b.club_type || '').toLowerCase();

              const weightA = sortOrder[typeA] || 99;
              const weightB = sortOrder[typeB] || 99;
              
              // If they are the same club type (e.g., two Irons), sort by model number numerically
              if (weightA === weightB) {
                return (a.model || '').localeCompare((b.model || ''), undefined, { numeric: true, sensitivity: 'base' });
              }
              return weightA - weightB;
            });

            setClubs(sortedBag);
            if (sortedBag.length > 0 && !selectedClub) {
              setSelectedClub(sortedBag[0]);
            }
          }
        } catch (error: any) {
          console.error('Error fetching bag for camera:', error.message);
        } finally {
          if (isActive) setLoadingBag(false);
        }
      };

      fetchMyBag();
      return () => { isActive = false; };
    }, [selectedClub])
  );

  // 2. Spatial Computing Sensors
  useEffect(() => {
    let subscription: any;
    
    if (isPutting) {
      Accelerometer.setUpdateInterval(100);
      subscription = Accelerometer.addListener(data => {
        setSensorData(data);
      });
    } else {
      setSensorData({ x: 0, y: 0, z: 0 }); 
    }

    return () => {
      if (subscription) subscription.remove();
    };
  }, [isPutting]);

  if (!cameraPermission || !micPermission) {
    return <View style={styles.container}><ActivityIndicator size="large" color="#00FF66" /></View>;
  }

  if (!cameraPermission.granted || !micPermission.granted) {
    return (
      <SafeAreaView style={styles.permissionContainer}>
        <Text style={styles.permissionText}>We need your permission to use the camera and microphone.</Text>
        <TouchableOpacity style={styles.permissionButton} onPress={() => {
          requestCameraPermission();
          requestMicPermission();
        }}>
          <Text style={styles.permissionButtonText}>Grant Permissions</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  // --- RECORDING LOGIC ---
  const toggleRecord = async () => {
    if (!cameraRef.current) return;
    if (!selectedClub) {
      Alert.alert('No Club Selected', 'Please select a club from your bag before recording.');
      return;
    }

    if (isRecording) {
      cameraRef.current.stopRecording();
      setIsRecording(false);
    } else {
      setIsRecording(true);
      try {
        const video = await cameraRef.current.recordAsync({
          maxDuration: 60,
          codec: 'avc1', // iOS H.264; Android records H.264 by default
        });
        const compressed = await VideoCompressor.compress(video.uri, {
          compressionMethod: 'manual',
          resolution: 720,
          bitrate: 2500000, // 2.5 Mbps — safe for Gemini File API upload
        });
        router.push({
          pathname: '/ActiveProcessingScreen',
          params: {
            videoUri: compressed,
            clubId: selectedClub.id,
            clubType: selectedClub.club_type,
            recordedSlope: isPutting ? slopeDegree : null,
          }
        });
      } catch (error) {
        console.error("Recording error:", error);
        setIsRecording(false);
      }
    }
  };

  // --- UPLOAD LOGIC ---
  const pickVideo = async () => {
    if (!selectedClub) {
      Alert.alert('No Club Selected', 'Please select a club from your bag before uploading.');
      return;
    }

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Videos, // Android-safe enum
        allowsEditing: true,
        quality: 1,
      });

      if (!result.canceled) {
        const compressed = await VideoCompressor.compress(result.assets[0].uri, {
          compressionMethod: 'manual',
          resolution: 720,
          bitrate: 2500000,
        });
        router.push({
          pathname: '/ActiveProcessingScreen',
          params: {
            videoUri: compressed,
            clubId: selectedClub.id,
            clubType: selectedClub.club_type,
            recordedSlope: isPutting ? slopeDegree : null,
          }
        });
      }
    } catch (error) {
      console.error("Upload error:", error);
      Alert.alert("Upload Failed", "There was an issue opening your gallery.");
    }
  };

  return (
    <View style={styles.container}>
      
      {/* SIBLING: CameraView is now standalone to fix child-component warnings */}
      <CameraView
        style={StyleSheet.absoluteFillObject}
        ref={cameraRef}
        mode="video"
        videoQuality="1080p"
      />

      {/* OVERLAYS PLACED AS SIBLINGS */}
      {isPutting && (
        <View style={styles.spatialGridContainer} pointerEvents="none">
          <View style={[styles.gridLine, styles.gridLineVertical, { left: width / 3, borderColor: activeColor }]} />
          <View style={[styles.gridLine, styles.gridLineVertical, { left: (width / 3) * 2, borderColor: activeColor }]} />
          <View style={[styles.gridLine, styles.gridLineHorizontal, { top: height / 3, borderColor: activeColor }]} />
          <View style={[styles.gridLine, styles.gridLineHorizontal, { top: (height / 3) * 2, borderColor: activeColor }]} />
          <View style={[styles.crosshair, { borderColor: activeColor }]} />
        </View>
      )}

      {/* pointerEvents="box-none" allows underlying camera interaction */}
      <SafeAreaView style={styles.overlay} pointerEvents="box-none">
        
        {/* HEADER */}
        <View style={styles.headerRow} pointerEvents="none">
          <View style={[styles.badge, { borderColor: activeColor }]}>
            <Text style={[styles.badgeText, { color: activeColor }]}>{labTitle}</Text>
          </View>
        </View>

        {isPutting && (
          <View style={[styles.floatingTelemetry, { borderColor: activeColor }]} pointerEvents="none">
            <Text style={[styles.telemetryLabel, { color: activeColor }]}>SLOPE</Text>
            <Text style={styles.telemetryValue}>{Math.abs(parseFloat(slopeDegree))}°</Text>
          </View>
        )}

        {/* BOTTOM CONTROLS - pointerEvents added to fix Android swipe bug */}
        <View style={styles.bottomControls} pointerEvents="auto">
          
          <View style={styles.carouselContainer}>
            {loadingBag ? (
              <ActivityIndicator color="#00FF66" />
            ) : clubs.length === 0 ? (
              <Text style={styles.noClubsText}>Go to 'My Bag' to add clubs</Text>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                {clubs.map((club) => {
                  const isSelected = selectedClub?.id === club.id;
                  return (
                    <TouchableOpacity
                      key={club.id}
                      style={[
                        styles.clubPill,
                        isSelected && { backgroundColor: activeColor, borderColor: activeColor }
                      ]}
                      onPress={() => setSelectedClub(club)}
                    >
                      <Text style={[
                        styles.clubPillText,
                        isSelected && styles.clubPillTextActive
                      ]}>
                        {club.brand} {club.model} {club.specs ? club.specs.split(' / ')[0] : ''}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>

          {/* ACTION BUTTONS ROW */}
          <View style={styles.actionRow}>
            
            <TouchableOpacity style={styles.uploadButton} onPress={pickVideo}>
              <Text style={styles.uploadButtonText}>UPLOAD</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={[styles.recordButtonOuter, isRecording && styles.recordingOuter]} 
              onPress={toggleRecord}
            >
              <View style={[styles.recordButtonInner, isRecording && styles.recordingInner]} />
            </TouchableOpacity>

            <View style={styles.spacer} />

          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#020617' },
  permissionContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#020617', padding: 20 },
  permissionText: { color: '#f1f5f9', textAlign: 'center', marginBottom: 20, fontSize: 16 },
  permissionButton: { backgroundColor: '#00FF66', padding: 16, borderRadius: 8 },
  permissionButtonText: { color: '#020617', fontWeight: 'bold' },
  
  overlay: { flex: 1, justifyContent: 'space-between' },
  
  headerRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', padding: 20, marginTop: 10 },
  badge: { borderWidth: 1, paddingVertical: 6, paddingHorizontal: 16, borderRadius: 20, backgroundColor: 'rgba(2, 6, 23, 0.7)' },
  badgeText: { fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1, fontSize: 12 },
  
  floatingTelemetry: { position: 'absolute', bottom: 200, right: 20, backgroundColor: 'rgba(2, 6, 23, 0.7)', borderWidth: 1, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16, alignItems: 'center' },
  telemetryLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 2 },
  telemetryValue: { color: '#f1f5f9', fontSize: 18, fontWeight: '900', fontVariant: ['tabular-nums'] },
  
  spatialGridContainer: { ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center', zIndex: 0 },
  gridLine: { position: 'absolute', borderWidth: 0.5, opacity: 0.3 },
  gridLineVertical: { top: 0, bottom: 0, width: 1 },
  gridLineHorizontal: { left: 0, right: 0, height: 1 },
  crosshair: { width: 20, height: 20, borderWidth: 1, opacity: 0.5, borderRadius: 10 },
  
  bottomControls: { height: 180, justifyContent: 'flex-start', alignItems: 'center', backgroundColor: 'rgba(2, 6, 23, 0.5)', paddingTop: 10 },
  
  carouselContainer: { height: 60, width: '100%', marginBottom: 15 },
  scrollContent: { paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center' },
  clubPill: { backgroundColor: 'rgba(15, 23, 42, 0.8)', borderColor: '#1e293b', borderWidth: 1, borderRadius: 20, paddingVertical: 10, paddingHorizontal: 20, marginRight: 12 },
  clubPillText: { color: '#94a3b8', fontWeight: '700', fontSize: 13 },
  clubPillTextActive: { color: '#020617', fontWeight: '900' },
  noClubsText: { color: '#f1f5f9', textAlign: 'center', width: '100%', marginTop: 15, fontStyle: 'italic' },
  
  actionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', paddingHorizontal: 40 },
  
  uploadButton: { 
    backgroundColor: 'rgba(15, 23, 42, 0.8)', 
    borderColor: '#1e293b', 
    borderWidth: 1, 
    borderRadius: 20, 
    paddingVertical: 12,
    paddingHorizontal: 24,
    justifyContent: 'center',
    alignItems: 'center'
  },
  uploadButtonText: { color: '#f1f5f9', fontWeight: 'bold', fontSize: 14 },
  
  recordButtonOuter: { width: 70, height: 70, borderRadius: 35, borderWidth: 4, borderColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.3)' },
  recordingOuter: { borderColor: '#ef4444' },
  recordButtonInner: { width: 54, height: 54, borderRadius: 27, backgroundColor: '#ef4444' },
  recordingInner: { borderRadius: 8, width: 28, height: 28 },
  
  spacer: { width: 80 }
});