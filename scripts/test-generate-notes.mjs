import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadEnvFile(filePath) {
    if (!fs.existsSync(filePath)) return;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx === -1) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
        }
        if (!(key in process.env)) process.env[key] = val;
    }
}

loadEnvFile(path.join(rootDir, '.env.local'));

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const anonKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !anonKey) {
    console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env.local');
    process.exit(1);
}

const mkClient = () => createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function runTests() {
    const fnUrl = `${supabaseUrl}/functions/v1/generate-notes`;

    // Test 1: Unauthenticated request is rejected (401)
    const unauthRes = await fetch(fnUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: anonKey },
        body: JSON.stringify({ topic: 'Normalization in DBMS', format: 'summary', level: 'diploma' })
    });
    assert.equal(unauthRes.status, 401, `Expected 401 for unauthenticated caller, got ${unauthRes.status}`);
    console.log('PASS [1]: Unauthenticated call rejected with 401');

    // Test 2: Student (DIP2024STU006) calling generate-notes is rejected (403)
    const stu = mkClient();
    const { data: stuLogin, error: stuErr } = await stu.auth.signInWithPassword({
        email: 'dip2024stu006@amisphere.demo',
        password: 'Amisphere@2026'
    });
    assert.ifError(stuErr);
    const stuRes = await fetch(fnUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            apikey: anonKey,
            Authorization: `Bearer ${stuLogin.session.access_token}`
        },
        body: JSON.stringify({ topic: 'Normalization in DBMS', format: 'summary', level: 'diploma' })
    });
    assert.equal(stuRes.status, 403, `Expected 403 for student caller, got ${stuRes.status}`);
    console.log('PASS [2]: Student call rejected with 403');

    // Test 3: Faculty (FAC001) calling generate-notes succeeds (200) OR gives friendly fallback if key missing (503) / quota hit (429)
    const fac = mkClient();
    const { data: facLogin, error: facErr } = await fac.auth.signInWithPassword({
        email: 'fac001@amisphere.demo',
        password: 'Amisphere@2026'
    });
    assert.ifError(facErr);
    const facRes = await fetch(fnUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            apikey: anonKey,
            Authorization: `Bearer ${facLogin.session.access_token}`
        },
        body: JSON.stringify({
            subject: 'Database Management Systems',
            topic: 'Normalization in DBMS',
            format: 'quiz',
            level: 'diploma'
        })
    });
    const facBody = await facRes.json();

    if (facRes.status === 200) {
        assert.ok(facBody?.notes?.summary, 'Generated notes must contain summary');
        assert.ok(Array.isArray(facBody?.notes?.points) && facBody.notes.points.length > 0, 'Generated notes must contain points');
        assert.ok(Array.isArray(facBody?.notes?.questions) && facBody.notes.questions.length > 0, 'Generated notes must contain questions');
        console.log('PASS [3]: Faculty generated real AI notes (remaining today:', facBody.remaining, ')');
    } else if (facRes.status === 503 || facRes.status === 429 || facRes.status === 502) {
        assert.ok(
            String(facBody?.error || '').includes('AI generator is busy') || String(facBody?.error || '').includes('Daily limit'),
            `Expected friendly fallback message, got: ${JSON.stringify(facBody)}`
        );
        console.log(`PASS [3-fallback]: Faculty received friendly fallback (${facRes.status}): ${facBody.error}`);
    } else {
        assert.fail(`Unexpected status ${facRes.status}: ${JSON.stringify(facBody)}`);
    }
}

runTests().catch((err) => {
    console.error('TEST FAILED:', err);
    process.exit(1);
});
