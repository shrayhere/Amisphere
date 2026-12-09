import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { StatCard } from '../../components/StatCard';
import ExamSchedule from '../../components/ExamSchedule';
import { FaUserGraduate, FaChalkboardTeacher, FaClipboardList, FaArrowRight, FaChartLine, FaCalendarCheck, FaExclamationTriangle, FaBullhorn, FaUndo } from 'react-icons/fa';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const HODDashboard = () => {
    const { user } = useAuth();
    const { data, addExam, updateExam, deleteExam, publishExams, resetDemoData } = useData();
    const navigate = useNavigate();
    const [resetting, setResetting] = useState(false);

    const handleResetDemo = async () => {
        if (!window.confirm('Reset attendance, notices, notes, marks, and requests back to initial demo state?')) {
            return;
        }
        setResetting(true);
        try {
            await resetDemoData();
        } finally {
            setResetting(false);
        }
    };

    const deptTeachers = data.users.filter(u => u.role === 'teacher' && u.department === user.department);
    const allTeachers = deptTeachers.length > 0 ? deptTeachers : data.users.filter(u => u.role === 'teacher');
    const deptStudents = data.users.filter(u => u.role === 'student');

    // Compute department average attendance % and students below 75% from Supabase `attendance`
    let totalPresent = 0;
    let totalHeld = 0;
    let studentsBelow75 = 0;
    deptStudents.forEach((stu) => {
        const att = data.studentData?.[stu.id]?.attendance || {};
        const entries = Object.values(att).filter(a => (a?.total || 0) > 0);
        const stuPresent = entries.reduce((s, a) => s + a.present, 0);
        const stuTotal = entries.reduce((s, a) => s + a.total, 0);
        totalPresent += stuPresent;
        totalHeld += stuTotal;
        if (stuTotal > 0 && Math.round((stuPresent / stuTotal) * 100) < 75) {
            studentsBelow75 += 1;
        }
    });
    const deptAvgAttendance = totalHeld > 0 ? Math.round((totalPresent / totalHeld) * 100) : null;

    // Pending requests (student->teacher/HOD + teacher->HOD)
    const pendingRequests = (data.requests || []).filter(r => r.status.includes('Pending')).length
        + (data.hodRequests || []).filter(r => (r.status || '').toLowerCase() === 'pending').length;

    // Notices posted within the past 7 days
    const nowMs = Date.now();
    const noticesThisWeek = (data.notices || []).filter(n => (nowMs - new Date(n.date).getTime()) <= SEVEN_DAYS_MS).length;

    return (
        <div className="space-y-8">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-text-primary mb-2">Department Overview</h1>
                    <p className="text-text-muted">Computer Science & Engineering</p>
                </div>
                <div className="flex flex-wrap gap-3">
                    {user?.id === 'HOD001' && (
                        <button
                            onClick={handleResetDemo}
                            disabled={resetting}
                            className="px-4 py-2.5 bg-red-50 text-red-700 border border-red-200 rounded-xl hover:bg-red-100 transition-all flex items-center gap-2 text-sm font-semibold disabled:opacity-50"
                        >
                            <FaUndo /> {resetting ? 'Resetting...' : 'Reset demo data'}
                        </button>
                    )}
                    <button
                        onClick={() => navigate('/hod/reports')}
                        className="px-5 py-2.5 bg-neutral-900 text-white rounded-xl shadow-lg hover:bg-neutral-800 transition-all flex items-center gap-2"
                    >
                        <FaChartLine /> View Reports
                    </button>
                </div>
            </div>

            {/* Scale-up Animation Container */}
            <div className="animate-scale-in">
                {/* Stats Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <StatCard
                        title="Total Students"
                        value={deptStudents.length}
                        icon={FaUserGraduate}
                        iconBgColor="bg-blue-100"
                        iconColor="text-blue-600"
                    />
                    <div
                        onClick={() => navigate('/hod/teachers')}
                        className="cursor-pointer transition-transform hover:-translate-y-1 block"
                    >
                        <StatCard
                            title="Faculty Members"
                            value={allTeachers.length}
                            icon={FaChalkboardTeacher}
                            iconBgColor="bg-purple-100"
                            iconColor="text-purple-600"
                        />
                    </div>
                    <div
                        onClick={() => navigate('/hod/approvals')}
                        className="cursor-pointer transition-transform hover:-translate-y-1 block"
                    >
                        <StatCard
                            title="Pending Requests"
                            value={pendingRequests}
                            icon={FaClipboardList}
                            iconBgColor="bg-orange-100"
                            iconColor="text-orange-600"
                        />
                    </div>
                    <StatCard
                        title="Dept. Avg Attendance"
                        value={deptAvgAttendance !== null ? `${deptAvgAttendance}%` : 'No data'}
                        icon={FaCalendarCheck}
                        iconBgColor="bg-emerald-100"
                        iconColor="text-emerald-600"
                    />
                    <StatCard
                        title="Students Below 75%"
                        value={studentsBelow75}
                        icon={FaExclamationTriangle}
                        iconBgColor={studentsBelow75 > 0 ? 'bg-red-100' : 'bg-green-100'}
                        iconColor={studentsBelow75 > 0 ? 'text-red-600' : 'text-green-600'}
                    />
                    <StatCard
                        title="Notices This Week"
                        value={noticesThisWeek}
                        icon={FaBullhorn}
                        iconBgColor="bg-indigo-100"
                        iconColor="text-indigo-600"
                    />
                </div>
            </div>

            {/* Live Department Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Class-wise Attendance & Marks Overview */}
                <div className="bg-white rounded-2xl shadow-sm border border-neutral-200 p-8">
                    <div className="flex justify-between items-center mb-6">
                        <h3 className="font-bold text-lg text-neutral-800">Class Attendance Summary</h3>
                        <button
                            onClick={() => navigate('/hod/classes')}
                            className="text-xs font-semibold text-indigo-600 hover:underline"
                        >
                            View Classes →
                        </button>
                    </div>

                    <div className="space-y-5">
                        <div>
                            <div className="flex justify-between text-sm mb-2">
                                <span className="text-neutral-500">Overall Department Attendance</span>
                                <span className="font-bold text-neutral-800">
                                    {deptAvgAttendance !== null ? `${deptAvgAttendance}%` : 'No classes marked yet'}
                                </span>
                            </div>
                            <div className="w-full bg-neutral-100 h-2.5 rounded-full overflow-hidden">
                                <div className="bg-emerald-500 h-full rounded-full" style={{ width: `${deptAvgAttendance ?? 0}%` }}></div>
                            </div>
                        </div>

                        {(data.classes || []).filter((c) => deptStudents.some((s) => s.classId === c.id)).map((cls) => {
                            const clsStudents = deptStudents.filter((s) => s.classId === cls.id);
                            let cPresent = 0;
                            let cTotal = 0;
                            clsStudents.forEach((s) => {
                                const entry = data.studentData?.[s.id]?.attendance?.[cls.subject];
                                if (entry?.total) {
                                    cPresent += entry.present;
                                    cTotal += entry.total;
                                }
                            });
                            const clsPct = cTotal > 0 ? Math.round((cPresent / cTotal) * 100) : null;
                            return (
                                <div key={cls.id}>
                                    <div className="flex justify-between text-sm mb-1.5">
                                        <span className="text-neutral-700 font-medium">{cls.subject} ({cls.id})</span>
                                        <span className="font-bold text-neutral-800">{clsPct !== null ? `${clsPct}%` : 'No data'}</span>
                                    </div>
                                    <div className="w-full bg-neutral-100 h-2 rounded-full overflow-hidden">
                                        <div className="bg-indigo-600 h-full rounded-full" style={{ width: `${clsPct ?? 0}%` }}></div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* Recent Escalated Requests & Notices */}
                <div className="bg-white rounded-2xl shadow-sm border border-neutral-200 p-8 flex flex-col">
                    <h3 className="font-bold text-lg text-neutral-800 mb-6">Recent Department Activity</h3>
                    <div className="flex-1 space-y-3">
                        {(data.requests || []).slice(0, 2).map((req) => (
                            <div
                                key={req.id}
                                onClick={() => navigate('/hod/approvals')}
                                className="flex gap-4 items-start p-4 hover:bg-neutral-50 rounded-xl transition-colors cursor-pointer border border-neutral-100"
                            >
                                <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center text-orange-600 shrink-0">
                                    <FaClipboardList />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="font-semibold text-neutral-800 text-sm truncate">
                                        {req.type} — {req.fromName} · {req.fromId}
                                    </p>
                                    <p className="text-xs text-neutral-500 mt-0.5 truncate">{req.content}</p>
                                </div>
                                <span className="text-[10px] bg-neutral-100 px-2 py-1 rounded text-neutral-600 whitespace-nowrap">{req.status}</span>
                            </div>
                        ))}

                        {(data.notices || []).slice(0, 2).map((n) => (
                            <div
                                key={n.id}
                                onClick={() => navigate('/hod/notices')}
                                className="flex gap-4 items-start p-4 hover:bg-neutral-50 rounded-xl transition-colors cursor-pointer border border-neutral-100"
                            >
                                <div className="w-10 h-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-600 shrink-0">
                                    <FaBullhorn />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="font-semibold text-neutral-800 text-sm truncate">{n.title}</p>
                                    <p className="text-xs text-neutral-500 mt-0.5 truncate">{n.content}</p>
                                </div>
                                <span className="text-[10px] bg-indigo-50 px-2 py-1 rounded text-indigo-700 whitespace-nowrap">{n.authorId}</span>
                            </div>
                        ))}
                    </div>

                    <button
                        onClick={() => navigate('/hod/teachers')}
                        className="w-full py-3 mt-6 border border-neutral-200 rounded-xl font-semibold text-neutral-600 hover:bg-neutral-50 hover:text-indigo-600 transition-all flex items-center justify-center gap-2 group"
                    >
                        Go to Faculty Management <FaArrowRight className="group-hover:translate-x-1 transition-transform" />
                    </button>
                </div>
            </div>

            {/* Exam Schedule Management */}
            <ExamSchedule
                exams={data.examSchedule || []}
                isPublished={data.examPublished}
                onPublish={publishExams}
                onSave={updateExam}
                onAdd={addExam}
                onDelete={deleteExam}
            />
        </div>
    );
};

export default HODDashboard;
