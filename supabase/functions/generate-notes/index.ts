import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const DAILY_LIMIT = 10;
const FRIENDLY_ERROR = 'AI generator is busy, try again later';
const GEMINI_MODELS = ['gemini-flash-lite-latest', 'gemini-3.1-flash-lite-preview', 'gemini-flash-latest'];

function jsonResponse(body, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
}

function buildPrompt({ subject, topic, roughNotes, format, level }) {
    const levelLabel = level === 'btech' ? 'B.Tech undergraduate engineering' : 'Diploma in Computer Science';
    const formatInstruction =
        format === 'detailed'
            ? 'Write thorough, well-structured study notes with clear explanations in "summary", 6 to 8 detailed bullet takeaways in "points", and 3 practice questions in "questions".'
            : format === 'quiz'
                ? 'Write a concise topic overview in "summary", 5 key points in "points", and exactly 5 quiz questions (each with a short answer hint) in "questions".'
                : 'Write a crisp 2-3 sentence summary in "summary", 4 to 5 key takeaways in "points", and 2 quick self-check questions in "questions".';

    return [
        `You are an academic teaching assistant preparing study notes for ${levelLabel} students.`,
        `Subject: ${subject || 'Computer Science'}`,
        `Topic: ${topic}`,
        roughNotes ? `Faculty rough notes / syllabus reference:\n${roughNotes}` : '',
        formatInstruction,
        'Return ONLY valid JSON with this exact shape: {"summary": string, "points": string[], "questions": string[]}. Keep total response concise and under 900 words.'
    ]
        .filter(Boolean)
        .join('\n\n');
}

async function callGemini(apiKey, prompt) {
    let lastStatus = 500;
    for (const model of GEMINI_MODELS) {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                    temperature: 0.4,
                    maxOutputTokens: 2048,
                    responseMimeType: 'application/json'
                }
            })
        });

        if (res.ok) {
            const payload = await res.json();
            const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (!rawText) {
                throw new Error('Empty model response');
            }
            const cleanJson = rawText
                .trim()
                .replace(/^```(?:json)?\s*/i, '')
                .replace(/\s*```$/i, '')
                .trim();
            const parsed = JSON.parse(cleanJson);
            return {
                summary: String(parsed.summary || '').trim(),
                points: Array.isArray(parsed.points) ? parsed.points.map((p) => String(p).trim()).filter(Boolean) : [],
                questions: Array.isArray(parsed.questions) ? parsed.questions.map((q) => String(q).trim()).filter(Boolean) : []
            };
        }

        lastStatus = res.status;
        // Try fallback model only if model ID returned 404
        if (res.status !== 404) {
            break;
        }
    }
    const err = new Error(FRIENDLY_ERROR);
    err.status = lastStatus === 429 ? 429 : 502;
    throw err;
}

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: corsHeaders });
    }
    if (req.method !== 'POST') {
        return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
        return jsonResponse({ error: FRIENDLY_ERROR }, 500);
    }

    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
        return jsonResponse({ error: 'Authentication required.' }, 401);
    }

    // 1. Verify caller JWT
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
        auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: authData, error: authErr } = await userClient.auth.getUser();
    if (authErr || !authData?.user) {
        return jsonResponse({ error: 'Invalid or expired session.' }, 401);
    }

    // 2. Verify faculty role via profiles table
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false }
    });

    const { data: profile, error: profErr } = await adminClient
        .from('profiles')
        .select('id, role')
        .eq('id', authData.user.id)
        .single();

    if (profErr || !profile || profile.role !== 'teacher') {
        return jsonResponse({ error: 'Only faculty members can generate AI notes.' }, 403);
    }

    // 3. Parse and validate body
    let body;
    try {
        body = await req.json();
    } catch {
        return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
    }

    const topic = String(body?.topic || '').trim().slice(0, 200);
    const subject = String(body?.subject || '').trim().slice(0, 120);
    const roughNotes = String(body?.roughNotes || '').trim().slice(0, 2000);
    const format = ['summary', 'detailed', 'quiz'].includes(body?.format) ? body.format : 'summary';
    const level = ['diploma', 'btech'].includes(body?.level) ? body.level : 'diploma';

    if (!topic) {
        return jsonResponse({ error: 'Topic is required.' }, 400);
    }

    // 4. Check Gemini secret (before consuming quota)
    const geminiKey = Deno.env.get('GEMINI_API_KEY');
    if (!geminiKey) {
        return jsonResponse({ error: FRIENDLY_ERROR, reason: 'missing_key' }, 503);
    }

    // 5. Check daily limit (10 generations per teacher per UTC day)
    const today = new Date().toISOString().slice(0, 10);
    const { data: usageRow } = await adminClient
        .from('note_generations')
        .select('count')
        .eq('teacher_id', profile.id)
        .eq('day', today)
        .maybeSingle();

    const currentCount = usageRow?.count ?? 0;
    if (currentCount >= DAILY_LIMIT) {
        return jsonResponse(
            {
                error: `Daily limit of ${DAILY_LIMIT} AI generations reached. You can still write and save notes manually.`,
                remaining: 0
            },
            429
        );
    }

    // 6. Call Gemini Flash free tier
    try {
        const prompt = buildPrompt({ subject, topic, roughNotes, format, level });
        const generated = await callGemini(geminiKey, prompt);

        const nextCount = currentCount + 1;
        await adminClient.from('note_generations').upsert(
            { teacher_id: profile.id, day: today, count: nextCount },
            { onConflict: 'teacher_id,day' }
        );

        return jsonResponse({
            notes: generated,
            remaining: Math.max(0, DAILY_LIMIT - nextCount),
            aiGenerated: true
        });
    } catch (err) {
        const status = err?.status === 429 ? 429 : 502;
        return jsonResponse({ error: FRIENDLY_ERROR }, status);
    }
});
