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

const STUDENT_NAMES = [
    'Ananya Verma',
    'Rohan Mehta',
    'Priya Nair',
    'Kabir Malhotra',
    'Sneha Kulkarni',
    'Aarav Sharma',
    'Ishita Patel',
    'Vivaan Joshi',
    'Diya Sengupta',
    'Arjun Deshmukh'
];

const TEACHERS = [
    { login_id: 'FAC001', full_name: 'Prof. Vikramaditya Rao', email: 'vikramaditya.rao@ami.edu', designation: 'Senior Professor', experience: '9 Years', subjects: ['Data Structures', 'Web Technologies'] },
    { login_id: 'FAC002', full_name: 'Dr. Meera Krishnan', email: 'meera.krishnan@ami.edu', designation: 'Associate Professor', experience: '7 Years', subjects: ['Java Programming'] },
    { login_id: 'FAC003', full_name: 'Prof. Siddharth Kapoor', email: 'siddharth.kapoor@ami.edu', designation: 'Assistant Professor', experience: '5 Years', subjects: ['Python Programming'] },
    { login_id: 'FAC004', full_name: 'Dr. Neha Chatterjee', email: 'neha.chatterjee@ami.edu', designation: 'Senior Professor', experience: '8 Years', subjects: ['Database Management Systems'] }
];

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
    ...TEACHERS.map((t) => ({
        ...t,
        role: 'teacher',
        department: 'CSE'
    })),
    ...STUDENT_NAMES.map((fullName, i) => ({
        login_id: `DIP2024STU${String(i + 1).padStart(3, '0')}`,
        role: 'student',
        full_name: fullName,
        email: `dip2024stu${String(i + 1).padStart(3, '0')}@ami.edu`,
        department: 'Computer Science',
        course: 'Diploma in CS',
        semester: '4th',
        batch: '2024-2027',
        class_id: i < 5 ? 'C1' : 'C2',
        subjects: ['Data Structures', 'Web Technologies', 'Java Programming', 'Python Programming', 'Database Management Systems']
    }))
];

function pastDateISO(daysAgo) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - daysAgo);
    return d.toISOString().slice(0, 10);
}

function pastTimestampISO(daysAgo, hours = 10) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - daysAgo);
    d.setUTCHours(hours, 0, 0, 0);
    return d.toISOString();
}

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

    // 1. Upsert HOD & Teachers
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

    const { error: staffErr } = await supabase.from('profiles').upsert(staffProfiles, { onConflict: 'id' });
    if (staffErr) throw new Error(`Staff profile upsert failed: ${staffErr.message}`);

    // 2. Upsert Classes (all Diploma CS classes properly named)
    const classes = [
        { id: 'C1', name: 'Diploma CS 4th Sem (Sec A)', subject: 'Data Structures', schedule_time: '10:00 AM', room: 'Lab 1', teacher_id: uidByLoginId.get('FAC001') },
        { id: 'C2', name: 'Diploma CS 4th Sem (Sec B)', subject: 'Web Technologies', schedule_time: '02:00 PM', room: 'Lab 2', teacher_id: uidByLoginId.get('FAC001') },
        { id: 'C3', name: 'Diploma CS 4th Sem (Sec A)', subject: 'Java Programming', schedule_time: '11:00 AM', room: 'Room 101', teacher_id: uidByLoginId.get('FAC002') },
        { id: 'C4', name: 'Diploma CS 4th Sem (Sec B)', subject: 'Python Programming', schedule_time: '09:00 AM', room: 'Room 102', teacher_id: uidByLoginId.get('FAC003') },
        { id: 'C5', name: 'Diploma CS 4th Sem (Combined)', subject: 'Database Management Systems', schedule_time: '03:00 PM', room: 'Lab 3', teacher_id: uidByLoginId.get('FAC004') }
    ];

    const { error: classesErr } = await supabase.from('classes').upsert(classes, { onConflict: 'id' });
    if (classesErr) throw new Error(`Classes upsert failed: ${classesErr.message}`);

    // 3. Upsert Students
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

    const { error: studentErr } = await supabase.from('profiles').upsert(studentProfiles, { onConflict: 'id' });
    if (studentErr) throw new Error(`Student profile upsert failed: ${studentErr.message}`);
    console.log('Upserted 15 named profiles and 5 classes.');

    // 4. Upsert Weekly Timetable (Mon-Fri across C1-C5)
    const timetable = [
        { id: '00000000-0000-4000-8000-000000000101', day: 'Mon', time: '10:00 AM', subject: 'Data Structures', class_id: 'C1', room: 'Lab 1' },
        { id: '00000000-0000-4000-8000-000000000102', day: 'Mon', time: '02:00 PM', subject: 'Web Technologies', class_id: 'C2', room: 'Lab 2' },
        { id: '00000000-0000-4000-8000-000000000103', day: 'Tue', time: '10:00 AM', subject: 'Data Structures', class_id: 'C1', room: 'Room 104' },
        { id: '00000000-0000-4000-8000-000000000104', day: 'Tue', time: '11:00 AM', subject: 'Java Programming', class_id: 'C3', room: 'Room 101' },
        { id: '00000000-0000-4000-8000-000000000105', day: 'Wed', time: '10:00 AM', subject: 'Data Structures', class_id: 'C1', room: 'Lab 1' },
        { id: '00000000-0000-4000-8000-000000000106', day: 'Wed', time: '02:00 PM', subject: 'Web Technologies', class_id: 'C2', room: 'Lab 2' },
        { id: '00000000-0000-4000-8000-000000000107', day: 'Thu', time: '09:00 AM', subject: 'Python Programming', class_id: 'C4', room: 'Room 102' },
        { id: '00000000-0000-4000-8000-000000000108', day: 'Thu', time: '02:00 PM', subject: 'Web Technologies', class_id: 'C2', room: 'Lab 2' },
        { id: '00000000-0000-4000-8000-000000000109', day: 'Fri', time: '09:00 AM', subject: 'Data Structures', class_id: 'C1', room: 'Room 101' },
        { id: '00000000-0000-4000-8000-000000000110', day: 'Fri', time: '03:00 PM', subject: 'Database Management Systems', class_id: 'C5', room: 'Lab 3' }
    ];
    const { error: ttErr } = await supabase.from('timetable').upsert(timetable, { onConflict: 'id' });
    if (ttErr) throw new Error(`Timetable upsert failed: ${ttErr.message}`);

    // 5. Upsert Exams (all Jan-Mar 2027)
    const exams = [
        { id: '00000000-0000-4000-8000-000000000201', subject: 'Data Structures', date: '2027-01-18', time: '10:00 AM', room: 'Exam Hall A', is_published: true },
        { id: '00000000-0000-4000-8000-000000000202', subject: 'Web Technologies', date: '2027-01-25', time: '10:00 AM', room: 'Exam Hall B', is_published: true },
        { id: '00000000-0000-4000-8000-000000000203', subject: 'Java Programming', date: '2027-02-04', time: '02:00 PM', room: 'Exam Hall A', is_published: true },
        { id: '00000000-0000-4000-8000-000000000204', subject: 'Python Programming', date: '2027-02-15', time: '10:00 AM', room: 'Exam Hall C', is_published: true },
        { id: '00000000-0000-4000-8000-000000000205', subject: 'Database Management Systems', date: '2027-03-02', time: '02:00 PM', room: 'Exam Hall B', is_published: false }
    ];
    const { error: examsErr } = await supabase.from('exams').upsert(exams, { onConflict: 'id' });
    if (examsErr) throw new Error(`Exams upsert failed: ${examsErr.message}`);

    // 6. Upsert 3-4 weeks of realistic attendance (16 past sessions per class with students, ending yesterday)
    // Target rates: 70%-95%, with STU004 and STU009 deliberately at 69% (<75%) so shortage warnings show
    const attendanceDaysAgo = [25, 24, 22, 21, 18, 17, 15, 14, 11, 10, 8, 7, 5, 4, 2, 1];
    const targetPresentCount = {
        DIP2024STU001: 15, // 94%
        DIP2024STU002: 14, // 88%
        DIP2024STU003: 13, // 81%
        DIP2024STU004: 11, // 69% (<75%)
        DIP2024STU005: 15, // 94%
        DIP2024STU006: 14, // 88% (Aarav Sharma)
        DIP2024STU007: 15, // 94%
        DIP2024STU008: 13, // 81%
        DIP2024STU009: 11, // 69% (<75%)
        DIP2024STU010: 14  // 88%
    };

    const attendanceRows = [];
    const fac001Uid = uidByLoginId.get('FAC001');
    for (const stu of USERS.filter((u) => u.role === 'student')) {
        const stuUid = uidByLoginId.get(stu.login_id);
        const presentQuota = targetPresentCount[stu.login_id] ?? 13;
        attendanceDaysAgo.forEach((daysAgo, idx) => {
            attendanceRows.push({
                class_id: stu.class_id,
                date: pastDateISO(daysAgo),
                student_id: stuUid,
                status: idx < presentQuota ? 'Present' : 'Absent',
                marked_by: fac001Uid
            });
        });
    }

    const { error: attErr } = await supabase
        .from('attendance')
        .upsert(attendanceRows, { onConflict: 'class_id,date,student_id' });
    if (attErr) throw new Error(`Attendance upsert failed: ${attErr.message}`);
    console.log(`Upserted ${attendanceRows.length} attendance rows across 16 sessions.`);

    // 7. Upsert Marks for 3 assessments per class (C1 & C2)
    const assessments = [
        { examId: 'Internal-Assessment-1', baseScores: [45, 41, 38, 32, 46, 44, 47, 39, 34, 42] },
        { examId: 'Mid-Term-Quiz', baseScores: [43, 39, 40, 29, 44, 42, 45, 36, 31, 40] },
        { examId: 'Lab-Evaluation-1', baseScores: [47, 44, 42, 35, 48, 46, 48, 41, 37, 45] }
    ];
    const markRows = [];
    USERS.filter((u) => u.role === 'student').forEach((stu, idx) => {
        const stuUid = uidByLoginId.get(stu.login_id);
        assessments.forEach((a) => {
            markRows.push({
                class_id: stu.class_id,
                exam_id: a.examId,
                student_id: stuUid,
                marks: a.baseScores[idx]
            });
        });
    });

    const { error: marksErr } = await supabase
        .from('marks')
        .upsert(markRows, { onConflict: 'class_id,exam_id,student_id' });
    if (marksErr) throw new Error(`Marks upsert failed: ${marksErr.message}`);
    console.log(`Upserted ${markRows.length} assessment marks.`);

    // 8. Upsert 7 realistic Notices
    const hodUid = uidByLoginId.get('HOD001');
    const fac2Uid = uidByLoginId.get('FAC002');
    const notices = [
        { id: '00000000-0000-4000-8000-000000000301', title: 'DSA Lab Submission Guidelines', content: 'Please upload your Linked List & Stack lab files before Friday 5:00 PM.', target_classes: ['C1'], author_id: fac001Uid, created_at: pastTimestampISO(1, 9) },
        { id: '00000000-0000-4000-8000-000000000302', title: 'React & REST API Workshop', content: 'Sec B practical session on Fetch & Async/Await is scheduled in Lab 2 tomorrow at 2:00 PM.', target_classes: ['C2'], author_id: fac001Uid, created_at: pastTimestampISO(1, 14) },
        { id: '00000000-0000-4000-8000-000000000303', title: 'Internal Assessment 2 Syllabus', content: 'Covers Trees, Graphs, and Hashing. Sample problem set is posted in Course Notes.', target_classes: ['C1', 'C2'], author_id: fac001Uid, created_at: pastTimestampISO(2, 11) },
        { id: '00000000-0000-4000-8000-000000000304', title: '75% Attendance Mandatory Notice', content: 'Students below 75% attendance must meet their faculty advisor before end-semester exams in Jan 2027.', target_classes: ['ALL'], author_id: hodUid, created_at: pastTimestampISO(2, 16) },
        { id: '00000000-0000-4000-8000-000000000305', title: 'Java Mini-Project Team Formation', content: 'Submit your 3-member project group details by next Monday.', target_classes: ['C1', 'C3'], author_id: fac2Uid, created_at: pastTimestampISO(4, 10) },
        { id: '00000000-0000-4000-8000-000000000306', title: 'Winter Semester Exam Datesheet Draft', content: 'Tentative Jan–Mar 2027 exam dates are now published. Check the Exams tab for room allocations.', target_classes: ['ALL'], author_id: hodUid, created_at: pastTimestampISO(5, 13) },
        { id: '00000000-0000-4000-8000-000000000307', title: 'Web Tech Flexbox & Grid Lab Sheet', content: 'Bring your completed responsive navbar exercise to Lab 2.', target_classes: ['C2'], author_id: fac001Uid, created_at: pastTimestampISO(6, 15) }
    ];
    const { error: noticesErr } = await supabase.from('notices').upsert(notices, { onConflict: 'id' });
    if (noticesErr) throw new Error(`Notices upsert failed: ${noticesErr.message}`);

    // 9. Upsert 6 realistic Published Notes
    const fac3Uid = uidByLoginId.get('FAC003');
    const fac4Uid = uidByLoginId.get('FAC004');
    const notes = [
        {
            id: '00000000-0000-4000-8000-000000000401',
            subject: 'Data Structures',
            topic: 'Binary Search Trees & Traversals',
            content: {
                summary: 'Binary Search Trees (BST) maintain sorted order where left descendants are smaller and right descendants are larger than the root.',
                points: ['In-order traversal yields sorted keys in O(n) time.', 'Average search, insert, and delete take O(log n) height time.', 'Skewed trees degrade to O(n); self-balancing trees prevent this.'],
                questions: ['Write recursive vs iterative in-order traversal.', 'Why does deleting a node with two children use the in-order successor?']
            },
            file_url: 'bst-traversals-handbook.pdf',
            is_published: true,
            author_id: fac001Uid,
            created_at: pastTimestampISO(1, 11)
        },
        {
            id: '00000000-0000-4000-8000-000000000402',
            subject: 'Web Technologies',
            topic: 'Modern CSS Grid & Responsive Layouts',
            content: {
                summary: 'CSS Grid provides two-dimensional row and column layout control, ideal for dashboards and card grids across mobile and desktop viewports.',
                points: ['Use grid-template-columns with repeat(auto-fit, minmax(...)) for fluid cards.', 'Combine Tailwind breakpoints (sm, md, lg) for mobile-first stacking.', 'Keep tap targets >= 40px on 375px viewports.'],
                questions: ['When should you pick Flexbox over CSS Grid?', 'How does minmax(280px, 1fr) avoid horizontal overflow?']
            },
            file_url: 'css-grid-cheatsheet.pdf',
            is_published: true,
            author_id: fac001Uid,
            created_at: pastTimestampISO(2, 10)
        },
        {
            id: '00000000-0000-4000-8000-000000000403',
            subject: 'Web Technologies',
            topic: 'Asynchronous JavaScript & Fetch API',
            content: {
                summary: 'Promises and async/await let browser apps run network requests without blocking the UI thread.',
                points: ['Always wrap await fetch() calls in try/catch and check response.ok.', 'Use Promise.all() to run independent API queries in parallel.', 'Handle loading and error states explicitly in React hooks.'],
                questions: ['What happens if you forget await before a Promise?', 'How does Promise.all differ from Promise.allSettled?']
            },
            file_url: 'async-js-guide.pdf',
            is_published: true,
            author_id: fac001Uid,
            created_at: pastTimestampISO(4, 14)
        },
        {
            id: '00000000-0000-4000-8000-000000000404',
            subject: 'Java Programming',
            topic: 'Object-Oriented Principles & Interfaces',
            content: {
                summary: 'Java interfaces define contracts for behavior while supporting polymorphism and loose coupling across classes.',
                points: ['A class can implement multiple interfaces but extend one superclass.', 'Prefer composition and interfaces over deep inheritance hierarchies.', 'Default methods allow backward-compatible interface evolution.'],
                questions: ['Compare abstract classes and interfaces in Java.', 'Why does Java disallow multiple class inheritance?']
            },
            file_url: 'java-oop-notes.pdf',
            is_published: true,
            author_id: fac2Uid,
            created_at: pastTimestampISO(5, 11)
        },
        {
            id: '00000000-0000-4000-8000-000000000405',
            subject: 'Python Programming',
            topic: 'List Comprehensions & Dictionaries',
            content: {
                summary: 'Comprehensions provide concise, readable syntax for transforming sequences and building hash maps in Python.',
                points: ['Dictionary lookups are O(1) average time.', 'Use .get(key, default) to avoid KeyError.', 'Generator expressions save memory on large datasets.'],
                questions: ['Convert a nested loop into a list comprehension.', 'When is a generator preferable to a list?']
            },
            file_url: 'python-collections.pdf',
            is_published: true,
            author_id: fac3Uid,
            created_at: pastTimestampISO(7, 9)
        },
        {
            id: '00000000-0000-4000-8000-000000000406',
            subject: 'Database Management Systems',
            topic: 'SQL Joins, Indexing & Normal Forms',
            content: {
                summary: 'Relational schemas reduce redundancy through normalization (1NF–BCNF) and speed up read queries using B-Tree indexes.',
                points: ['INNER JOIN returns matching rows; LEFT JOIN preserves all left rows.', 'Composite indexes follow the leftmost prefix rule.', 'Row Level Security enforces row access directly inside Postgres.'],
                questions: ['Explain 2NF vs 3NF with an example.', 'Why do writes slow down if a table has too many indexes?']
            },
            file_url: 'dbms-normalization.pdf',
            is_published: true,
            author_id: fac4Uid,
            created_at: pastTimestampISO(8, 12)
        }
    ];
    const { error: notesErr } = await supabase.from('notes').upsert(notes, { onConflict: 'id' });
    if (notesErr) throw new Error(`Notes upsert failed: ${notesErr.message}`);

    // 10. Upsert 5 realistic Student Requests across all states
    const requests = [
        {
            id: '00000000-0000-4000-8000-000000000501',
            student_id: uidByLoginId.get('DIP2024STU006'),
            teacher_id: fac001Uid,
            type: 'Academic Doubt',
            message: 'Could you clarify how CSS Grid auto-fit differs from auto-fill in our responsive card lab?',
            status: 'Pending Teacher',
            teacher_comment: '',
            hod_comment: '',
            created_at: pastTimestampISO(1, 10),
            updated_at: pastTimestampISO(1, 10)
        },
        {
            id: '00000000-0000-4000-8000-000000000502',
            student_id: uidByLoginId.get('DIP2024STU001'),
            teacher_id: fac001Uid,
            type: 'Attendance Correction',
            message: 'I attended the Data Structures makeup lab on Monday morning; requesting attendance update.',
            status: 'Pending Teacher',
            teacher_comment: '',
            hod_comment: '',
            created_at: pastTimestampISO(1, 15),
            updated_at: pastTimestampISO(1, 15)
        },
        {
            id: '00000000-0000-4000-8000-000000000503',
            student_id: uidByLoginId.get('DIP2024STU004'),
            teacher_id: fac001Uid,
            type: 'Leave Application',
            message: 'Medical leave for 3 days due to viral fever (prescription attached at dept office). Requesting condonation.',
            status: 'Pending HOD',
            teacher_comment: 'Verified medical certificate; forwarding to HOD for attendance condonation.',
            hod_comment: '',
            created_at: pastTimestampISO(2, 11),
            updated_at: pastTimestampISO(2, 16)
        },
        {
            id: '00000000-0000-4000-8000-000000000504',
            student_id: uidByLoginId.get('DIP2024STU007'),
            teacher_id: fac001Uid,
            type: 'Document Request',
            message: 'Need bonafide certificate approval for inter-college hackathon registration.',
            status: 'Approved',
            teacher_comment: 'Student attendance is 94%. Recommended for approval.',
            hod_comment: 'Approved. Collect signed letter from CSE office.',
            created_at: pastTimestampISO(4, 9),
            updated_at: pastTimestampISO(3, 14)
        },
        {
            id: '00000000-0000-4000-8000-000000000505',
            student_id: uidByLoginId.get('DIP2024STU009'),
            teacher_id: fac001Uid,
            type: 'Marks Re-evaluation',
            message: 'Requesting re-check of Question 3 in Mid-Term Quiz.',
            status: 'Rejected',
            teacher_comment: 'Reviewed answer sheet with student; step marks already awarded as per rubric.',
            hod_comment: '',
            created_at: pastTimestampISO(5, 11),
            updated_at: pastTimestampISO(4, 16)
        }
    ];
    const { error: reqErr } = await supabase.from('requests').upsert(requests, { onConflict: 'id' });
    if (reqErr) throw new Error(`Requests upsert failed: ${reqErr.message}`);

    console.log('Seed completed successfully! Shared demo password:', DEMO_PASSWORD);
}

seed().catch((err) => {
    console.error('Seed failed:', err.message);
    process.exit(1);
});
