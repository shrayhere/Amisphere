import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
});

const isJunkText = (text) => {
    if (!text) return false;
    const str = String(text);
    return (
        /e2e/i.test(str) ||
        /live prod/i.test(str) ||
        /live verification/i.test(str) ||
        /\b\d{10,}\b/.test(str) || // long timestamp number (10+ digits)
        str.includes('AVL Trees Live E2E') ||
        str.includes('Need clarification on AVL rotation') ||
        str.includes('Verified end-to-end Supabase request')
    );
};

async function run() {
    const dryRun = !process.argv.includes('--delete');
    console.log(dryRun ? '--- DRY RUN (no deletes) ---' : '--- DELETING JUNK TEST DATA ---');

    const { data: notices, error: nErr } = await supabase.from('notices').select('id, title, content, created_at');
    if (nErr) throw nErr;
    const junkNotices = (notices || []).filter((n) => isJunkText(n.title) || isJunkText(n.content));
    console.log(`Notices matched (${junkNotices.length}):`);
    junkNotices.forEach((n) => console.log(`  [notice] ${n.id} | "${n.title}" | ${n.created_at}`));

    const { data: notes, error: ntErr } = await supabase.from('notes').select('id, topic, subject, created_at');
    if (ntErr) throw ntErr;
    const junkNotes = (notes || []).filter((n) => isJunkText(n.topic) || isJunkText(n.subject));
    console.log(`Notes matched (${junkNotes.length}):`);
    junkNotes.forEach((n) => console.log(`  [note] ${n.id} | "${n.topic}" (${n.subject}) | ${n.created_at}`));

    const { data: requests, error: rErr } = await supabase.from('requests').select('id, type, message, status, created_at');
    if (rErr) throw rErr;
    const junkRequests = (requests || []).filter((r) => isJunkText(r.message) || isJunkText(r.type));
    console.log(`Requests matched (${junkRequests.length}):`);
    junkRequests.forEach((r) => console.log(`  [request] ${r.id} | ${r.status} | "${r.message}"`));

    if (dryRun) {
        console.log('Re-run with --delete to remove these rows.');
        return;
    }

    if (junkNotices.length > 0) {
        const { error } = await supabase.from('notices').delete().in('id', junkNotices.map((n) => n.id));
        if (error) throw error;
    }
    if (junkNotes.length > 0) {
        const { error } = await supabase.from('notes').delete().in('id', junkNotes.map((n) => n.id));
        if (error) throw error;
    }
    if (junkRequests.length > 0) {
        const { error } = await supabase.from('requests').delete().in('id', junkRequests.map((r) => r.id));
        if (error) throw error;
    }

    console.log('Cleanup complete.');
}

run().catch((err) => {
    console.error('Cleanup failed:', err.message);
    process.exit(1);
});
