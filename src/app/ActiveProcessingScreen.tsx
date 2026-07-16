import React, { useEffect, useState, useRef } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../lib/supabase';
import { useRouter, useLocalSearchParams } from 'expo-router';
import {
  uploadFileToStorage,
  UploadAuthError,
  UploadFailedError,
} from '../utils/uploader';
import {
  callAnalysisWorker,
  WorkerNotConfiguredError,
  WorkerRequestError,
  SwingWorkerPayload,
  DrillWorkerPayload,
} from '../utils/workerClient';

export default function ActiveProcessingScreen() {
  const router = useRouter();

  // 1. Added drillId to parameters
  const { videoUri, clubId, clubType, recordedSlope, drillId } = useLocalSearchParams();

  const [loadingText, setLoadingText] = useState('Securing video stream...');
  const hasTriggeredUpload = useRef(false);
  const textIntervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    // 2. Identify if this is a drill or a standard swing
    const isDrill = !!drillId;

    const stages = isDrill
      ? [
          'Securing drill video...',
          'Uploading compressed binary...',
          'Loading PGA AI verification...',
          'Analyzing body mechanics...',
        ]
      : [
          'Securing video stream...',
          'Uploading compressed binary...',
          'Syncing equipment data...',
          'Handing off to AI Engine...',
        ];

    let step = 0;
    textIntervalRef.current = setInterval(() => {
      step = (step + 1) % stages.length;
      setLoadingText(stages[step]);
    }, 1500);

    const orchestrateAnalysis = async () => {
      if (hasTriggeredUpload.current) return;
      hasTriggeredUpload.current = true;

      try {
        console.log('[PIPE] Step 1: Resolving authenticated session...');
        const { data: { session } } = await supabase.auth.getSession();

        if (!session?.access_token || !session.user) {
          if (textIntervalRef.current) clearInterval(textIntervalRef.current);
          setLoadingText('Your session has expired. Please sign in again.');
          return;
        }

        const userId = session.user.id;
        const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

        if (!anonKey) {
          console.error('[PIPE] Missing EXPO_PUBLIC_SUPABASE_ANON_KEY configuration.');
          if (textIntervalRef.current) clearInterval(textIntervalRef.current);
          setLoadingText('Upload is temporarily unavailable. Please try again later.');
          return;
        }

        const fileName = `${userId}/${Date.now()}.mp4`;

        // 3. Dynamically route to the correct Supabase bucket
        const bucketName = isDrill ? 'drill_videos' : 'swing-videos';

        console.log(`[PIPE] Step 2 & 3: Streaming native video to ${bucketName} bucket...`);

        await uploadFileToStorage({
          bucket: bucketName,
          path: fileName,
          fileUri: videoUri as string,
          mimeType: 'video/mp4',
          accessToken: session.access_token,
          apiKey: anonKey,
        });

        console.log('[PIPE] Native stream complete!');

        let swingRecordId: string | null = null;
        let clubEquipment: { make: string; model: string; shaft_flex: string | null; loft: number | null } | null = null;

        // 4. Bypass swing record creation if it's a drill
        if (!isDrill) {
          console.log('[PIPE] Step 4: Generating signed playback URL...');
          const { data: signedUrlData, error: signedUrlError } = await supabase.storage
            .from('swing-videos')
            .createSignedUrl(fileName, 604800);

          if (signedUrlError || !signedUrlData) throw signedUrlError ?? new Error('Signed URL generation failed');
          const videoStorageUrl = signedUrlData.signedUrl;

          console.log('[PIPE] Step 4.5: Fetching brand specifications...');
          if (clubId) {
            const { data } = await supabase
              .from('user_equipment')
              .select('make, model, shaft_flex, loft')
              .eq('id', clubId)
              .maybeSingle();
            clubEquipment = data;
          }

          // 5. FIX: Intelligently append "Hybrid" or "Wood" to ensure it shows up in UI
          let brandString = (clubType as string) || 'Unknown Club';
          if (clubEquipment) {
            const baseName = `${clubEquipment.make} ${clubEquipment.model}`.trim();
            const safeType = clubType ? String(clubType).trim() : '';

            if (safeType && !baseName.toLowerCase().includes(safeType.toLowerCase())) {
              brandString = `${baseName} ${safeType}`;
            } else {
              brandString = baseName;
            }
          }

          console.log(`[PIPE] Step 5: Creating pending record: "${brandString}"`);
          const { data: swingRecord, error: insertError } = await supabase
            .from('swings')
            .insert([{
              user_id: userId,
              club: brandString,
              video_url: videoStorageUrl,
              status: 'pending',
            }])
            .select()
            .single();

          if (insertError) throw insertError;
          swingRecordId = swingRecord.id;
        }

        console.log('[PIPE] Step 6: Handing off to AI Worker...');

        // 6. Format the specific payload based on Drill vs Swing
        const payload: SwingWorkerPayload | DrillWorkerPayload = isDrill
          ? {
              drillId,
              userId,
              storagePath: fileName,
            }
          : {
              swingId: swingRecordId as string,
              storagePath: fileName,
              equipmentContext: clubEquipment ? {
                make: clubEquipment.make,
                model: clubEquipment.model,
                club_type: clubType,
                shaft_flex: clubEquipment.shaft_flex,
                loft: clubEquipment.loft,
              } : { club_type: clubType },
              slope: recordedSlope ? parseFloat(recordedSlope as string) : null,
            };

        try {
          await callAnalysisWorker(payload);
        } catch (workerError) {
          if (workerError instanceof WorkerNotConfiguredError || workerError instanceof WorkerRequestError) {
            if (textIntervalRef.current) clearInterval(textIntervalRef.current);
            setLoadingText(
              isDrill
                ? 'Verification service is temporarily unavailable. Your video has been saved.'
                : 'Analysis service is temporarily unavailable. Your swing has been saved.'
            );
            return;
          }
          throw workerError;
        }

        console.log('[PIPE] Step 7: Handoff successful.');

        if (textIntervalRef.current) clearInterval(textIntervalRef.current);
        setLoadingText(isDrill ? 'Verification running in background...' : 'Analysis running in background...');

        setTimeout(() => {
          router.replace('/(tabs)');
        }, 1500);

      } catch (error: any) {
        console.error('CRITICAL PIPELINE BREAKDOWN:', error?.message ?? error);
        if (textIntervalRef.current) clearInterval(textIntervalRef.current);

        if (error instanceof UploadAuthError) {
          setLoadingText('Your session has expired. Please sign in again.');
        } else if (error instanceof UploadFailedError) {
          setLoadingText('Error pushing video to cloud storage.');
        } else {
          setLoadingText('Upload failed. Please try again.');
        }
      }
    };

    orchestrateAnalysis();

    return () => {
      if (textIntervalRef.current) clearInterval(textIntervalRef.current);
    };
  }, [clubId, clubType, recordedSlope, videoUri, drillId, router]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#00FF66" style={styles.spinner} />
        <Text style={styles.title}>SwingProAI</Text>
        <Text style={styles.subtitle}>{loadingText}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#020617' },
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  spinner: { marginBottom: 24 },
  title: { color: '#00FF66', fontSize: 24, fontWeight: 'bold', marginBottom: 16, letterSpacing: 1 },
  subtitle: { color: '#f1f5f9', fontSize: 16, textAlign: 'center', height: 24 },
});
