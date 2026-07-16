import { supabase } from '../lib/supabase';
import * as FileSystem from 'expo-file-system/legacy';
import { Video } from 'react-native-compressor';

export async function uploadSwingVideo(videoUri: string) {
  try {
    console.log(`[Uploader] Starting pre-upload AI compression...`);

    // 1. Compress the video: tuned specifically for computer vision
    const compressedUri = await Video.compress(
      videoUri,
      {
        compressionMethod: 'manual',
        bitrate: 8000000, // 8 Mbps: Maintains crisp 1080p lines, drops heavy background bloat
        maxSize: 1920, // Locks the resolution bounds
      },
      (progress) => {
        console.log(`[Uploader] Compression Progress: ${(progress * 100).toFixed(0)}%`);
      }
    );

    console.log(`[Uploader] Compression complete. Handing off to network manager...`);

    // 2. Get the authenticated session
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

    // 3. Prepare the file metadata using the COMPRESSED file
    const fileExt = compressedUri.split('.').pop() || 'mp4';
    const fileName = `swing_${Date.now()}.${fileExt}`;
    
    // 4. Construct the Supabase REST API endpoint
    const uploadUrl = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/swing-videos/raw/${fileName}`;
    
    // 5. Execute the Native Binary Upload
    const response = await FileSystem.uploadAsync(
      uploadUrl,
      compressedUri, 
      {
        httpMethod: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': `video/${fileExt}`,
        },
        uploadType: 0,
      }
    );

    // 6. Verify the native response
    if (response.status !== 200 && response.status !== 201) {
      throw new Error(`Supabase rejected upload: ${response.body}`);
    }

    console.log(`[Uploader] Success! File saved as: raw/${fileName}`);
    
    // ==============================================================================
    // 6.5 CREATE THE DATABASE ROW (Now returning the UUID)
    // ==============================================================================
    console.log(`[Uploader] Creating database record for worker analysis...`);
    
    // Construct the public URL format that matches your database history
    const fullVideoUrl = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/public/swing-videos/raw/${fileName}`;
    
    const { data: dbData, error: dbError } = await supabase
      .from('swings')
      .insert([
        {
          // Fallback to the bypass UUID to prevent Postgres errors if user is not logged in
          user_id: session?.user?.id || '00000000-0000-0000-0000-000000000000', 
          video_url: fullVideoUrl,
          status: 'PROCESSING'
        }
      ])
      .select('id') // <--- CRUCIAL: Ask Supabase for the new ID
      .single();

    if (dbError) {
      console.error('[Uploader] CRITICAL: Database insert failed!', dbError.message);
      throw new Error(`Database insert failed: ${dbError.message}`);
    }
    
    // 7. Housekeeping: Delete the temporary compressed file from Android's cache
    await FileSystem.deleteAsync(compressedUri, { idempotent: true });

    // 8. Return the UUID (This is what analyzer.tsx sends to the AI Worker)
    return dbData.id;

  } catch (error) {
    console.error('[Uploader] Pipeline failed:', error);
    throw error;
  }
}