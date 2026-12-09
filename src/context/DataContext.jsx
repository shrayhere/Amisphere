import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { toast } from 'react-toastify';
import { supabase } from '../lib/supabase';

const DataContext = createContext();

export const useData = () => useContext(DataContext);

const EMPTY_DATA = {
    users: [],
    classes: [],
    requests: [],
    examSchedule: [],
    examPublished: false,
    studentData: {},
    teacherData: {},
    attendanceRegisters: {},
    notices: [],
    notes: [],
    marks: {},
    hodRequests: [],
    timetable: []
};

// Purely decorative per-student demo data (fees, CGPA history, summer semester)
// kept as local sample data until dedicated backend tables are added for these modules.
const getDecorativeStudentData = () => ({
    fees: {
        total: 50000,
        paid: 30000,
        pending: 20000,
        nextDueDate: '2027-01-10',
        semester: '4th',
        payments: [
            { date: '2026-08-20', amount: 30000, status: 'Paid', receipt: 'RCP-2026-001' }
        ]
    },
    cgpaHistory: [
        { semester: 'Sem 1', cgpa: 7.8 },
        { semester: 'Sem 2', cgpa: 8.0 },
        { semester: 'Sem 3', cgpa: 8.5 },
        { semester: 'Sem 4', cgpa: 8.2 }
    ],
    summerSemester: {
        eligible: true,
        coursesAvailable: ['Advanced Python', 'Cloud Fundamentals'],
        status: 'Not Enrolled'
    }
});

// Purely decorative per-teacher demo data (salary summary)
// kept as local sample data until a payroll table is added.
const getDecorativeTeacherData = () => ({
    salary: {
        basic: 45000,
        allowance: 15000,
        total: 60000,
        history: [
            { month: 'November 2026', amount: 60000, status: 'Credited', date: '2026-11-30' },
            { month: 'October 2026', amount: 60000, status: 'Credited', date: '2026-10-31' }
        ]
    }
});

export const DataProvider = ({ children }) => {
    const [data, setData] = useState(EMPTY_DATA);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);

    // Keep lookup refs for mapping between UI codes (STUC1001, login_id) and Supabase UUIDs
    const metaRef = useRef({
        profileByUid: new Map(),
        profileByLoginId: new Map(),
        classById: new Map(),
        studentsByClass: new Map(),
        currentUid: null,
        currentRole: null
    });

    const loadData = useCallback(async (showLoadingToast = false) => {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) {
            setData(EMPTY_DATA);
            metaRef.current = {
                profileByUid: new Map(),
                profileByLoginId: new Map(),
                classById: new Map(),
                studentsByClass: new Map(),
                currentUid: null,
                currentRole: null
            };
            return;
        }

        setLoading(true);
        setError(null);
        const toastId = showLoadingToast ? toast.loading('Syncing campus data...') : null;

        try {
            const [
                profilesRes,
                classesRes,
                attendanceRes,
                noticesRes,
                notesRes,
                marksRes,
                examsRes,
                requestsRes,
                hodRequestsRes,
                timetableRes
            ] = await Promise.all([
                supabase.from('profiles').select('*'),
                supabase.from('classes').select('*'),
                supabase.from('attendance').select('*'),
                supabase.from('notices').select('*').order('created_at', { ascending: false }),
                supabase.from('notes').select('*').order('created_at', { ascending: false }),
                supabase.from('marks').select('*'),
                supabase.from('exams').select('*').order('date', { ascending: true }),
                supabase.from('requests').select('*').order('created_at', { ascending: false }),
                supabase.from('hod_requests').select('*').order('created_at', { ascending: false }),
                supabase.from('timetable').select('*')
            ]);

            const firstError = [
                profilesRes,
                classesRes,
                attendanceRes,
                noticesRes,
                notesRes,
                marksRes,
                examsRes,
                requestsRes,
                hodRequestsRes,
                timetableRes
            ].find((r) => r.error)?.error;

            if (firstError) {
                throw new Error(firstError.message);
            }

            const profiles = profilesRes.data || [];
            const classes = classesRes.data || [];
            const attendanceRows = attendanceRes.data || [];
            const noticeRows = noticesRes.data || [];
            const noteRows = notesRes.data || [];
            const markRows = marksRes.data || [];
            const examRows = examsRes.data || [];
            const requestRows = requestsRes.data || [];
            const hodRequestRows = hodRequestsRes.data || [];
            const timetableRows = timetableRes.data || [];

            const profileByUid = new Map(profiles.map((p) => [p.id, p]));
            const profileByLoginId = new Map(profiles.map((p) => [p.login_id, p]));
            const classById = new Map(classes.map((c) => [c.id, c]));

            const studentsByClass = new Map();
            profiles
                .filter((p) => p.role === 'student' && p.class_id)
                .sort((a, b) => a.login_id.localeCompare(b.login_id))
                .forEach((stu) => {
                    if (!studentsByClass.has(stu.class_id)) {
                        studentsByClass.set(stu.class_id, []);
                    }
                    studentsByClass.get(stu.class_id).push(stu);
                });

            const currentProfile = profileByUid.get(session.user.id);
            const currentRole = currentProfile?.role || null;

            metaRef.current = {
                profileByUid,
                profileByLoginId,
                classById,
                studentsByClass,
                currentUid: session.user.id,
                currentRole
            };

            const users = profiles.map((p) => ({
                id: p.login_id,
                uid: p.id,
                name: p.full_name,
                role: p.role,
                email: p.email || '',
                department: p.department || 'CSE',
                designation: p.designation || '',
                experience: p.experience || '',
                course: p.course || 'Diploma in CS',
                semester: p.semester || '4th',
                batch: p.batch || '2024-2027',
                classId: p.class_id || null,
                subjects: p.subjects || []
            }));

            // Build attendanceRegisters keyed by student login_id: { [classId]: { [date]: { [DIP2024STU006]: status } } }
            const attendanceRegisters = {};
            for (const row of attendanceRows) {
                const loginId = profileByUid.get(row.student_id)?.login_id;
                if (!loginId) continue;
                if (!attendanceRegisters[row.class_id]) attendanceRegisters[row.class_id] = {};
                if (!attendanceRegisters[row.class_id][row.date]) attendanceRegisters[row.class_id][row.date] = {};
                attendanceRegisters[row.class_id][row.date][loginId] = row.status;
            }

            // Build marks keyed by student login_id: { [classId]: { [examId]: { [DIP2024STU006]: marks } } }
            const marks = {};
            for (const row of markRows) {
                const loginId = profileByUid.get(row.student_id)?.login_id;
                if (!loginId) continue;
                if (!marks[row.class_id]) marks[row.class_id] = {};
                if (!marks[row.class_id][row.exam_id]) marks[row.class_id][row.exam_id] = {};
                marks[row.class_id][row.exam_id][loginId] = row.marks;
            }

            const examSchedule = examRows.map((e) => ({
                id: e.id,
                subject: e.subject,
                date: e.date,
                time: e.time,
                room: e.room,
                is_published: e.is_published
            }));

            const examPublished =
                currentRole === 'student'
                    ? examSchedule.some((e) => e.is_published)
                    : examSchedule.length > 0 && examSchedule.every((e) => e.is_published);

            const notices = noticeRows.map((n) => ({
                id: n.id,
                title: n.title,
                content: n.content,
                targetClasses: n.target_classes || [],
                authorId: profileByUid.get(n.author_id)?.login_id || n.author_id,
                date: n.created_at
            }));

            const notes = noteRows.map((n) => ({
                id: n.id,
                subject: n.subject,
                topic: n.topic,
                content: n.content,
                fileUrl: n.file_url || '',
                fileName: n.file_url || '',
                isPublished: n.is_published,
                authorId: profileByUid.get(n.author_id)?.login_id || n.author_id,
                date: n.created_at
            }));

            const requests = requestRows.map((r) => {
                const stu = profileByUid.get(r.student_id);
                const teacher = r.teacher_id ? profileByUid.get(r.teacher_id) : null;
                return {
                    id: r.id,
                    fromId: stu?.login_id || r.student_id,
                    fromName: stu?.full_name || 'Student',
                    teacherId: teacher?.login_id || null,
                    teacherName: teacher?.full_name || 'Faculty',
                    toRole: 'teacher',
                    type: r.type,
                    content: r.message,
                    status: r.status,
                    comment: r.hod_comment || r.teacher_comment || '',
                    teacherComment: r.teacher_comment || '',
                    hodComment: r.hod_comment || '',
                    timestamp: r.created_at,
                    updatedAt: r.updated_at
                };
            });

            const hodRequests = hodRequestRows.map((r) => ({
                id: r.id,
                teacherId: profileByUid.get(r.teacher_id)?.login_id || r.teacher_id,
                type: r.type,
                status: r.status,
                message: r.message,
                date: r.created_at
            }));

            const timetable = timetableRows.map((t) => ({
                id: t.id,
                day: t.day,
                time: t.time,
                subject: t.subject,
                classId: t.class_id,
                room: t.room
            }));

            const gradeFromPct = (pct) => {
                if (pct >= 90) return 'A+';
                if (pct >= 80) return 'A';
                if (pct >= 70) return 'B+';
                if (pct >= 60) return 'B';
                if (pct >= 50) return 'C';
                return 'F';
            };

            // Build studentData per student profile from live Supabase tables
            const studentData = {};
            profiles
                .filter((p) => p.role === 'student')
                .forEach((stu) => {
                    const deco = getDecorativeStudentData();
                    const stuAttendanceRows = attendanceRows
                        .filter((r) => r.student_id === stu.id)
                        .sort((a, b) => new Date(b.date) - new Date(a.date));
                    const attendanceBySubject = {};
                    const attendanceHistory = [];

                    for (const row of stuAttendanceRows) {
                        const subj = classById.get(row.class_id)?.subject || row.class_id;
                        attendanceHistory.push({
                            id: row.id,
                            date: row.date,
                            classId: row.class_id,
                            subject: subj,
                            status: row.status
                        });
                        if (!attendanceBySubject[subj]) {
                            attendanceBySubject[subj] = { present: 0, total: 0, percentage: 0 };
                        }
                        attendanceBySubject[subj].total += 1;
                        if (row.status === 'Present') {
                            attendanceBySubject[subj].present += 1;
                        }
                    }

                    Object.values(attendanceBySubject).forEach((entry) => {
                        entry.percentage = entry.total > 0 ? Math.round((entry.present / entry.total) * 100) : 0;
                    });

                    const classSlots = timetable.filter((t) => t.classId === stu.class_id);
                    const enrolledClass = stu.class_id ? classById.get(stu.class_id) : null;
                    const advisorProfile = enrolledClass?.teacher_id ? profileByUid.get(enrolledClass.teacher_id) : null;
                    const courses = enrolledClass
                        ? [
                            {
                                code: enrolledClass.id,
                                name: enrolledClass.subject,
                                faculty: advisorProfile?.full_name || advisorProfile?.login_id || 'Faculty',
                                facultyId: advisorProfile?.login_id || '',
                                credits: 4,
                                schedule: classSlots.length > 0
                                    ? `${classSlots.map((s) => s.day).join(', ')} ${enrolledClass.schedule_time || classSlots[0].time}`
                                    : (enrolledClass.schedule_time || 'Mon, Wed 10:00 AM'),
                                room: enrolledClass.room || 'Lab 1'
                            }
                        ]
                        : [];

                    // Real marks entered by teachers in the `marks` table (out of 50 in MarksTab)
                    const stuMarkRows = markRows.filter((m) => m.student_id === stu.id);
                    const realResults = stuMarkRows.map((m) => {
                        const maxMarks = 50;
                        const numericMarks = Number(m.marks);
                        const pct = (numericMarks / maxMarks) * 100;
                        return {
                            id: m.id,
                            semester: m.exam_id,
                            subject: classById.get(m.class_id)?.subject || m.class_id,
                            marks: numericMarks,
                            maxMarks,
                            grade: gradeFromPct(pct),
                            credits: 4
                        };
                    });

                    const computedCgpa = realResults.length > 0
                        ? Number((realResults.reduce((sum, r) => sum + (r.marks / r.maxMarks) * 10, 0) / realResults.length).toFixed(2))
                        : null;

                    const realNotifications = noticeRows.slice(0, 5).map((n) => ({
                        id: n.id,
                        title: n.title,
                        message: n.content,
                        date: n.created_at,
                        type: 'info'
                    }));

                    studentData[stu.login_id] = {
                        course: stu.course || 'Diploma in CS',
                        semester: stu.semester || '4th',
                        classId: stu.class_id || null,
                        subjects: stu.subjects || [],
                        attendance: attendanceBySubject,
                        attendanceHistory,
                        courses,
                        exams: {
                            upcoming: examSchedule.filter((e) => e.is_published),
                            results: realResults,
                            cgpa: computedCgpa,
                            cgpaHistory: deco.cgpaHistory
                        },
                        fees: deco.fees,
                        notifications: realNotifications,
                        facultyGuide: advisorProfile
                            ? {
                                name: advisorProfile.full_name,
                                email: advisorProfile.email || '',
                                office: enrolledClass?.room ? `CSE Dept · ${enrolledClass.room}` : 'CSE Department',
                                hours: 'Mon-Fri, 3PM - 5PM'
                            }
                            : {
                                name: 'CSE Department Office',
                                email: 'hod.cse@ami.edu',
                                office: 'CSE Block',
                                hours: 'Mon-Fri, 10AM - 4PM'
                            },
                        summerSemester: deco.summerSemester
                    };
                });

            // Build teacherData per teacher profile
            const teacherData = {};
            profiles
                .filter((p) => p.role === 'teacher')
                .forEach((teacher) => {
                    const deco = getDecorativeTeacherData();
                    const assignedClasses = classes
                        .filter((c) => c.teacher_id === teacher.id)
                        .map((c) => {
                            const roster = (studentsByClass.get(c.id) || []).map((s) => ({
                                id: s.login_id,
                                name: s.full_name,
                                email: s.email || ''
                            }));
                            return {
                                id: c.id,
                                name: c.name,
                                subject: c.subject,
                                students: roster.length,
                                studentList: roster,
                                time: c.schedule_time || '10:00 AM',
                                room: c.room || 'Lab 1'
                            };
                        });
                    const classIds = new Set(assignedClasses.map((c) => c.id));
                    const teacherTimetable = timetable.filter((t) => classIds.has(t.classId));

                    teacherData[teacher.login_id] = {
                        classes: assignedClasses,
                        timetable: teacherTimetable,
                        salary: deco.salary,
                        exams: {
                            invigilation: examSchedule.map((e) => ({ date: e.date, time: e.time, room: e.room })),
                            evaluation: {
                                pending: requestRows.filter((r) => r.teacher_id === teacher.id && r.status === 'Pending Teacher').length,
                                completed: markRows.filter((m) => classIds.has(m.class_id)).length,
                                subject: assignedClasses[0]?.subject || 'Assigned Courses'
                            }
                        }
                    };
                });

            setData({
                users,
                classes: classes.map((c) => ({
                    id: c.id,
                    name: c.name,
                    subject: c.subject,
                    scheduleTime: c.schedule_time,
                    room: c.room,
                    teacherId: profileByUid.get(c.teacher_id)?.login_id || c.teacher_id
                })),
                requests,
                examSchedule,
                examPublished,
                studentData,
                teacherData,
                attendanceRegisters,
                notices,
                notes,
                marks,
                hodRequests,
                timetable
            });

            if (toastId) {
                toast.update(toastId, {
                    render: 'Campus data synced.',
                    type: 'success',
                    isLoading: false,
                    autoClose: 1500
                });
            }
        } catch (err) {
            console.error('Failed to load Supabase data:', err);
            setError(err.message);
            if (toastId) {
                toast.update(toastId, {
                    render: `Failed to load data: ${err.message}`,
                    type: 'error',
                    isLoading: false,
                    autoClose: 4000
                });
            } else {
                toast.error(`Failed to load data: ${err.message}`);
            }
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData(false);

        let syncTimer = null;
        const scheduleSync = () => {
            if (syncTimer) clearTimeout(syncTimer);
            syncTimer = setTimeout(() => {
                loadData(false);
            }, 250);
        };

        // Supabase Realtime listener across campus tables
        const realtimeTables = [
            'attendance',
            'notices',
            'notes',
            'marks',
            'exams',
            'requests',
            'hod_requests',
            'timetable',
            'classes'
        ];

        const channel = supabase.channel('amisphere-live');
        realtimeTables.forEach((table) => {
            channel.on(
                'postgres_changes',
                { event: '*', schema: 'public', table },
                scheduleSync
            );
        });
        channel.subscribe();

        // Fallback refetch on window focus / tab visibility for instant cross-tab updates
        const handleFocus = () => loadData(false);
        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                loadData(false);
            }
        };
        window.addEventListener('focus', handleFocus);
        document.addEventListener('visibilitychange', handleVisibility);

        const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
            if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
                loadData(false);
            } else if (event === 'SIGNED_OUT') {
                setData(EMPTY_DATA);
            }
        });

        return () => {
            if (syncTimer) clearTimeout(syncTimer);
            supabase.removeChannel(channel);
            window.removeEventListener('focus', handleFocus);
            document.removeEventListener('visibilitychange', handleVisibility);
            subscription.unsubscribe();
        };
    }, [loadData]);

    const runMutation = async (pendingMsg, successMsg, fn) => {
        const toastId = toast.loading(pendingMsg);
        try {
            await fn();
            await loadData(false);
            toast.update(toastId, {
                render: successMsg,
                type: 'success',
                isLoading: false,
                autoClose: 2500
            });
        } catch (err) {
            console.error(pendingMsg, err);
            setError(err.message);
            toast.update(toastId, {
                render: err.message || 'Operation failed.',
                type: 'error',
                isLoading: false,
                autoClose: 4000
            });
        }
    };

    const addRequest = async (req) => {
        await runMutation('Submitting request...', 'Request submitted!', async () => {
            const uid = metaRef.current.currentUid;
            const studentProfile = metaRef.current.profileByUid.get(uid);
            const studentClass = studentProfile?.class_id ? metaRef.current.classById.get(studentProfile.class_id) : null;
            const { error: err } = await supabase.from('requests').insert({
                student_id: uid,
                teacher_id: studentClass?.teacher_id || null,
                type: req.type,
                message: req.content,
                status: req.status || 'Pending Teacher'
            });
            if (err) throw new Error(err.message);
        });
    };

    const updateRequestStatus = async (reqId, newStatus, comment = '') => {
        await runMutation('Updating request...', `Request ${newStatus}!`, async () => {
            const role = metaRef.current.currentRole;
            const updatePayload = {
                status: newStatus,
                updated_at: new Date().toISOString()
            };
            if (role === 'hod') {
                updatePayload.hod_comment = comment;
            } else {
                updatePayload.teacher_comment = comment;
            }
            const { error: err } = await supabase
                .from('requests')
                .update(updatePayload)
                .eq('id', reqId);
            if (err) throw new Error(err.message);
        });
    };

    const addExam = async (exam) => {
        await runMutation('Adding exam...', 'Exam added to schedule!', async () => {
            const { error: err } = await supabase.from('exams').insert({
                subject: exam.subject,
                date: exam.date,
                time: exam.time,
                room: exam.room,
                is_published: false
            });
            if (err) throw new Error(err.message);
        });
    };

    const updateExam = async (updatedExam) => {
        await runMutation('Updating exam...', 'Exam updated!', async () => {
            const { error: err } = await supabase
                .from('exams')
                .update({
                    subject: updatedExam.subject,
                    date: updatedExam.date,
                    time: updatedExam.time,
                    room: updatedExam.room
                })
                .eq('id', updatedExam.id);
            if (err) throw new Error(err.message);
        });
    };

    const deleteExam = async (examId) => {
        await runMutation('Deleting exam...', 'Exam removed.', async () => {
            const { error: err } = await supabase
                .from('exams')
                .delete()
                .eq('id', examId);
            if (err) throw new Error(err.message);
        });
    };

    const publishExams = async () => {
        await runMutation('Publishing exam datesheet...', 'Exam datesheet published to students!', async () => {
            const { error: err } = await supabase
                .from('exams')
                .update({ is_published: true })
                .eq('is_published', false);
            if (err) throw new Error(err.message);
        });
    };

    const updateAttendance = async (classId, date, attendanceMap) => {
        await runMutation('Saving attendance...', `Attendance saved for ${date}!`, async () => {
            const classStudents = metaRef.current.studentsByClass.get(classId) || [];
            if (classStudents.length === 0) {
                throw new Error('No students enrolled in this class.');
            }
            const markedBy = metaRef.current.currentUid;
            const rows = classStudents.map((stu, idx) => {
                const stuCode = `STU${classId}${String(idx + 1).padStart(3, '0')}`;
                const status = attendanceMap[stu.login_id] || attendanceMap[stuCode] || 'Present';
                return {
                    class_id: classId,
                    date,
                    student_id: stu.id,
                    status,
                    marked_by: markedBy
                };
            });
            const { error: err } = await supabase
                .from('attendance')
                .upsert(rows, { onConflict: 'class_id,date,student_id' });
            if (err) throw new Error(err.message);
        });
    };

    const postNotice = async (notice) => {
        await runMutation('Publishing notice...', 'Notice published!', async () => {
            const { error: err } = await supabase.from('notices').insert({
                title: notice.title,
                content: notice.content,
                target_classes: notice.targetClasses || [],
                author_id: metaRef.current.currentUid
            });
            if (err) throw new Error(err.message);
        });
    };

    const updateMarks = async (classId, examId, marksMap) => {
        await runMutation('Saving marks...', 'Marks saved!', async () => {
            const classStudents = metaRef.current.studentsByClass.get(classId) || [];
            const rows = [];
            classStudents.forEach((stu, idx) => {
                const stuCode = `STU${classId}${String(idx + 1).padStart(3, '0')}`;
                const rawVal = marksMap[stu.login_id] ?? marksMap[stuCode];
                if (rawVal !== undefined && rawVal !== '') {
                    rows.push({
                        class_id: classId,
                        exam_id: examId,
                        student_id: stu.id,
                        marks: Number(rawVal),
                        updated_at: new Date().toISOString()
                    });
                }
            });
            if (rows.length === 0) return;
            const { error: err } = await supabase
                .from('marks')
                .upsert(rows, { onConflict: 'class_id,exam_id,student_id' });
            if (err) throw new Error(err.message);
        });
    };

    const sendHODRequest = async (req) => {
        await runMutation('Sending request to HOD...', 'Request sent to HOD!', async () => {
            const { error: err } = await supabase.from('hod_requests').insert({
                teacher_id: metaRef.current.currentUid,
                type: req.type || 'General',
                message: req.message,
                status: req.status || 'Pending'
            });
            if (err) throw new Error(err.message);
        });
    };

    const addNote = async (note) => {
        await runMutation('Saving note...', 'Note saved to library!', async () => {
            const { error: err } = await supabase.from('notes').insert({
                subject: note.subject,
                topic: note.topic,
                content: note.content,
                file_url: note.fileUrl || note.fileName || '',
                is_published: Boolean(note.isPublished),
                author_id: metaRef.current.currentUid
            });
            if (err) throw new Error(err.message);
        });
    };

    const publishNote = async (noteId) => {
        await runMutation('Publishing note...', 'Note published to students!', async () => {
            const { error: err } = await supabase
                .from('notes')
                .update({ is_published: true })
                .eq('id', noteId);
            if (err) throw new Error(err.message);
        });
    };

    const resetDemoData = async () => {
        await runMutation('Resetting demo data...', 'Demo data reset to defaults!', async () => {
            const { error: err } = await supabase.rpc('reset_demo_data');
            if (err) throw new Error(err.message);
        });
    };

    return (
        <DataContext.Provider value={{
            data,
            loading,
            error,
            addRequest,
            updateRequestStatus,
            addExam,
            updateExam,
            deleteExam,
            publishExams,
            updateAttendance,
            postNotice,
            updateMarks,
            sendHODRequest,
            addNote,
            publishNote,
            resetDemoData
        }}>
            {children}
        </DataContext.Provider>
    );
};
