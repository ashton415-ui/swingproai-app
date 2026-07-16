import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    const payload = await req.json()
    const bucketName = payload.record.bucket_id
    const filePath = payload.record.name 
    
    if (bucketName !== 'swing-videos') {
      return new Response(JSON.stringify({ message: 'Ignored: Not the swing-videos bucket.' }), { status: 200 })
    }

    // Analysis is handled by the Cloud Run worker, which the mobile app calls directly
    // after upload. Returning 200 here acknowledges the storage event without creating
    // a duplicate swings row or conflicting with the worker's telemetry_data write.
    return new Response(JSON.stringify({ message: 'Deferred to worker pipeline.' }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })

    const userId = filePath.split('/')[0]
    
    const geminiApiKey = Deno.env.get('GEMINI_API_KEY')
    if (!geminiApiKey) throw new Error("Missing GEMINI_API_KEY")

    console.log(`[Processing] Securely downloading video from Supabase Storage...`)
    
    const { data: videoBlob, error: downloadError } = await supabaseAdmin.storage
      .from('swing-videos')
      .download(filePath)

    if (downloadError || !videoBlob) {
      throw new Error(`Supabase Download Error: ${downloadError?.message || 'Empty file received.'}`)
    }

    if (videoBlob.size === 0) {
      throw new Error("Downloaded video file is 0 bytes. The upload may have failed or the file is corrupted.")
    }

    console.log(`[Processing] Successfully downloaded. Uploading ${videoBlob.size} bytes to Gemini File API...`)
    const uploadUrl = `https://generativelanguage.googleapis.com/upload/v1beta/files?uploadType=media&key=${geminiApiKey}`
    const uploadRes = await fetch(uploadUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'video/mp4' },
      body: videoBlob
    })

    if (!uploadRes.ok) {
      const errText = await uploadRes.text()
      throw new Error(`Gemini File Upload Error: ${errText}`)
    }

    const uploadData = await uploadRes.json()
    const fileUri = uploadData.file.uri
    const fileName = uploadData.file.name

    console.log(`[Processing] Upload successful. Waiting for video processing to complete...`)

    let fileState = uploadData.file.state
    let attempts = 0
    while (fileState === 'PROCESSING' && attempts < 15) {
      await new Promise(resolve => setTimeout(resolve, 2000))
      const checkRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/${fileName}?key=${geminiApiKey}`)
      const checkData = await checkRes.json()
      fileState = checkData.state
      attempts++
    }

    if (fileState !== 'ACTIVE') {
      throw new Error(`Video processing timed out or failed. Final state: ${fileState}`)
    }

    console.log(`[Processing] Video is ACTIVE. Requesting AI Analysis...`)

    // Corrected to your provisioned model: gemini-3.5-flash
    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${geminiApiKey}`
    
    const geminiResponse = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: "Analyze this golf swing video. You must provide a comprehensive biomechanical review. Breakdown the posture, plane, and impact quality. Detail key strengths, core faults, and assign a total swing performance score between 1 and 100. Assign a rating tier label ('Par', 'Birdie', or 'Eagle'). Estimate the swing speed (mph), ball speed (mph), and calculate the smash factor based on visual mechanics. Provide the exact layout requested." },
            { fileData: { mimeType: "video/mp4", fileUri: fileUri } }
          ]
        }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: {
            type: "OBJECT",
            properties: {
              club: { type: "STRING" },
              score: { type: "INTEGER" },
              score_label: { type: "STRING" },
              tempo_ratio: { type: "NUMBER" },
              swing_speed_mph: { type: "INTEGER" },
              ball_speed_mph: { type: "INTEGER" },
              smash_factor: { type: "NUMBER" },
              ai_coach_assessment: { type: "STRING" },
              pro_cue: { type: "STRING" },
              weekly_priority_text: { type: "STRING" },
              breakdowns: {
                type: "ARRAY",
                items: {
                  type: "OBJECT",
                  properties: {
                    component: { type: "STRING" }, 
                    score: { type: "INTEGER" },
                    feedback: { type: "STRING" }
                  }
                }
              },
              strengths: { type: "ARRAY", items: { type: "OBJECT", properties: { title: { type: "STRING" }, description: { type: "STRING" } } } },
              faults: { type: "ARRAY", items: { type: "OBJECT", properties: { title: { type: "STRING" }, description: { type: "STRING" }, drill: { type: "STRING" } } } }
            },
            required: ["club", "score", "score_label", "tempo_ratio", "swing_speed_mph", "ball_speed_mph", "smash_factor", "ai_coach_assessment", "breakdowns", "strengths", "faults"]
          }
        }
      })
    })

    if (!geminiResponse.ok) {
      const errText = await geminiResponse.text()
      throw new Error(`Gemini API Error: ${errText}`)
    }

    const geminiData = await geminiResponse.json()
    
    // Bulletproof JSON Sanitization
    let rawText = geminiData.candidates[0].content.parts[0].text;
    rawText = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
    const aiResult = JSON.parse(rawText);

    const { data: { publicUrl } } = supabaseAdmin.storage
      .from('swing-videos')
      .getPublicUrl(filePath)

    // Database Insert
    const { data: swingRecord, error: swingError } = await supabaseAdmin
      .from('swings')
      .insert({
        user_id: userId,
        video_url: publicUrl,
        club: aiResult.club || 'Unknown',
        status: 'COMPLETE',
        score: aiResult.score,
        score_label: aiResult.score_label,
        tempo_ratio: aiResult.tempo_ratio,
        swing_speed_mph: aiResult.swing_speed_mph,
        ball_speed_mph: aiResult.ball_speed_mph,
        smash_factor: aiResult.smash_factor,
        ai_coach_assessment: aiResult.ai_coach_assessment,
        pro_cue: aiResult.pro_cue,
        weekly_priority_text: aiResult.weekly_priority_text
      })
      .select()
      .single()

    if (swingError) throw swingError

    const swingId = swingRecord.id

    if (aiResult.breakdowns && aiResult.breakdowns.length > 0) {
      const formattedBreakdowns = aiResult.breakdowns.map((b: any) => ({ ...b, swing_id: swingId }))
      await supabaseAdmin.from('swing_breakdowns').insert(formattedBreakdowns)
    }

    if (aiResult.strengths && aiResult.strengths.length > 0) {
      const formattedStrengths = aiResult.strengths.map((s: any) => ({ ...s, swing_id: swingId }))
      await supabaseAdmin.from('swing_strengths').insert(formattedStrengths)
    }

    if (aiResult.faults && aiResult.faults.length > 0) {
      const formattedFaults = aiResult.faults.map((f: any) => ({ ...f, swing_id: swingId }))
      await supabaseAdmin.from('swing_faults').insert(formattedFaults)
    }

    return new Response(JSON.stringify({ success: true, swing_id: swingId }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })

  } catch (err: any) {
    console.error('[Error] Function processing failed:', err.message)
    return new Response(JSON.stringify({ error: err.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 500,
    })
  }
})