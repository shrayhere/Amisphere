import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

// Load .env.local without requiring external dotenv package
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
        if (!(key in process.env)) {
            process.env[key] = val;
        }
    }
}

loadEnvFile(path.join(rootDir, '.env.local'));

const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
});

const DEMO_PASSWORD = 'Amisphere@2026';
const toDemoEmail = (loginId) => `${loginId.toLowerCase()}@amisphere.demo`;

const TEACHER_SUBJECTS = ['Data Structures', 'Web Dev', 'Java', 'Python'];

const USERS = [
    {
        login_id: 'HOD001',
        role: 'hod',
        full_name: 'Dr. R.K. Gupta',
        email: 'hod.cse@ami.edu',
        department: 'CSE',
        designation: 'Head of Department',
        experience: '15 Years',
        subjects: ['Algorithms', 'System Design']
    },
    ...Array.from({ length: 4 }, (_, i) => ({
        login_id: `FAC00${i + 1}`,
        role: 'teacher',
        full_name: `Faculty ${i + 1}`,
        email: `faculty${i + 1}@ami.edu`,
        department: 'CSE',
        designation: 'Senior Professor',
        experience: `${i + 2} Years`,
        subjects: i === 0 ? ['Data Structures', 'Web Dev'] : [TEACHER_SUBJECTS[i]]
    })),
    ...Array.from({ length: 10 }, (_, i) => ({
        login_id: `DIP2024STU${String(i + 1).padStart(3, '0')}`,
        role: 'student',
        full_name: `Student ${i + 1}`,
        email: `student${i + 1}@ami.edu`,
        department: 'Computer Science',
        course: 'Diploma in CS',
        semester: '4th',
        batch: '2024-2027',
        class_id: i < 5 ? 'C1' : 'C2',
        subjects: ['Data Structures', 'Web Dev', 'Java Programming', 'Web Technologies', 'Python', 'Networking', 'Communication Skills']
    }))
];

async function ensureAuthUser(existingByEmail, userDef) {
    const authEmail = toDemoEmail(userDef.login_id);
    const existing = existingByEmail.get(authEmail);

    if (existing) {
        const { data, error } = await supabase.auth.admin.updateUserById(existing.id, {
            password: DEMO_PASSWORD,
            email_confirm: true,
            user_metadata: {
                login_id: userDef.login_id,
                role: userDef.role,
                full_name: userDef.full_name
            }
        });
        if (error) throw new Error(`Failed updating auth user ${userDef.login_id}: ${error.message}`);
        return data.user.id;
    }

    const { data, error } = await supabase.auth.admin.createUser({
        email: authEmail,
        password: DEMO_PASSWORD,
        email_confirm: true,
        user_metadata: {
            login_id: userDef.login_id,
            role: userDef.role,
            full_name: userDef.full_name
        }
    });
    if (error) throw new Error(`Failed creating auth user ${userDef.login_id}: ${error.message}`);
    return data.user.id;
}

async function seed() {
    console.log('Listing existing Supabase Auth users...');
    const { data: listData, error: listError } = await supabase.auth.admin.listUsers({
        page: 1,
        perPage: 1000
    });
    if (listError) throw new Error(`listUsers failed: ${listError.message}`);

    const existingByEmail = new Map(
        (listData?.users || []).map((u) => [u.email?.toLowerCase(), u])
    );

    const uidByLoginId = new Map();
    for (const userDef of USERS) {
        const uid = await ensureAuthUser(existingByEmail, userDef);
        uidByLoginId.set(userDef.login_id, uid);
    }
    console.log(`Synced ${uidByLoginId.size} auth accounts.`);

    // 1. Upsert HOD and Teachers first (classes.teacher_id references profiles.id)
    const staffProfiles = USERS.filter((u) => u.role !== 'student').map((u) => ({
        id: uidByLoginId.get(u.login_id),
        login_id: u.login_id,
        role: u.role,
        full_name: u.full_name,
        email: u.email,
        department: u.department,
        designation: u.designation,
        experience: u.experience,
        subjects: u.subjects,
        class_id: null
    }));

    const { error: staffErr } = await supabase
        .from('profiles')
        .upsert(staffProfiles, { onConflict: 'id' });
    if (staffErr) throw new Error(`Staff profile upsert failed: ${staffErr.message}`);

    // 2. Upsert Classes linking teachers
    const classes = [
        {
            id: 'C1',
            name: 'B.Tech CSE 2nd Yr',
            subject: 'Data Structures',
            schedule_time: '10:00 AM',
            room: 'Lab 1',
            teacher_id: uidByLoginId.get('FAC001')
        },
        {
            id: 'C2',
            name: 'Diploma CS 3rd Yr',
            subject: 'Web Dev',
            schedule_time: '02:00 PM',
            room: 'Lab 2',
            teacher_id: uidByLoginId.get('FAC001')
        },
        {
            id: 'C3',
            name: 'Diploma CS 4th Sem',
            subject: 'Java Programming',
            schedule_time: '11:00 AM',
            room: 'Room 101',
            teacher_id: uidByLoginId.get('FAC002')
        },
        {
            id: 'C4',
            name: 'Diploma CS 4th Sem',
            subject: 'Python',
            schedule_time: '09:00 AM',
            room: 'Room 102',
            teacher_id: uidByLoginId.get('FAC003')
        },
        {
            id: 'C5',
            name: 'Diploma CS 4th Sem',
            subject: 'Networking',
            schedule_time: '03:00 PM',
            room: 'Lab 3',
            teacher_id: uidByLoginId.get('FAC004')
        }
    ];

    const { error: classesErr } = await supabase
        .from('classes')
        .upsert(classes, { onConflict: 'id' });
    if (classesErr) throw new Error(`Classes upsert failed: ${classesErr.message}`);

    // 3. Upsert Students (profiles.class_id references classes.id)
    const studentProfiles = USERS.filter((u) => u.role === 'student').map((u) => ({
        id: uidByLoginId.get(u.login_id),
        login_id: u.login_id,
        role: u.role,
        full_name: u.full_name,
        email: u.email,
        department: u.department,
        course: u.course,
        semester: u.semester,
        batch: u.batch,
        class_id: u.class_id,
        subjects: u.subjects
    }));

    const { error: studentErr } = await supabase
        .from('profiles')
        .upsert(studentProfiles, { onConflict: 'id' });
    if (studentErr) throw new Error(`Student profile upsert failed: ${studentErr.message}`);
    console.log('Upserted 15 profiles and 5 classes.');

    // 4. Upsert Timetable with deterministic UUIDs so re-runs are idempotent
    const timetable = [
        { id: '00000000-0000-4000-8000-000000000101', day: 'Mon', time: '10:00 AM', subject: 'Data Structures', class_id: 'C1', room: 'Lab 1' },
        { id: '00000000-0000-4000-8000-000000000102', day: 'Mon', time: '02:00 PM', subject: 'Web Dev', class_id: 'C2', room: 'Lab 2' },
        { id: '00000000-0000-4000-8000-000000000103', day: 'Wed', time: '10:00 AM', subject: 'Data Structures', class_id: 'C1', room: 'Lab 1' },
        { id: '00000000-0000-4000-8000-000000000104', day: 'Thu', time: '02:00 PM', subject: 'Web Dev', class_id: 'C2', room: 'Lab 2' },
        { id: '00000000-0000-4000-8000-000000000105', day: 'Fri', time: '09:00 AM', subject: 'Data Structures', class_id: 'C1', room: 'Room 101' },
        { id: '00000000-0000-4000-8000-000000000106', day: 'Tue', time: '11:00 AM', subject: 'Java Programming', class_id: 'C3', room: 'Room 101' },
        { id: '00000000-0000-4000-8000-000000000107', day: 'Thu', time: '09:00 AM', subject: 'Python', class_id: 'C4', room: 'Room 102' },
        { id: '00000000-0000-4000-8000-000000000108', day: 'Fri', time: '03:00 PM', subject: 'Networking', class_id: 'C5', room: 'Lab 3' }
    ];

    const { error: ttErr } = await supabase
        .from('timetable')
        .upsert(timetable, { onConflict: 'id' });
    if (ttErr) throw new Error(`Timetable upsert failed: ${ttErr.message}`);
    console.log('Upserted 8 timetable slots.');

    // 5. Upsert Exams with deterministic UUIDs
    const exams = [
        { id: '00000000-0000-4000-8000-000000000201', subject: 'Java Programming', date: '2026-05-10', time: '10:00 AM', room: 'Exam Hall A', is_published: true },
        { id: '00000000-0000-4000-8000-000000000202', subject: 'Web Technologies', date: '2026-05-12', time: '10:00 AM', room: 'Exam Hall B', is_published: true },
        { id: '00000000-0000-4000-8000-000000000203', subject: 'Data Structures', date: '2026-05-15', time: '02:00 PM', room: 'Exam Hall A', is_published: false }
    ];

    const { error: examsErr } = await supabase
        .from('exams')
        .upsert(exams, { onConflict: 'id' });
    if (examsErr) throw new Error(`Exams upsert failed: ${examsErr.message}`);
    console.log('Upserted 3 exams.');

    console.log('Seed completed successfully! Shared demo password:', DEMO_PASSWORD);
}

seed().catch((err) => {
    console.error('Seed failed:', err.message);
    process.exit(1);
});
