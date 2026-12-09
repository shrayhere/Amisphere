import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DataProvider } from './context/DataContext';
import LoginPage from './pages/LoginPage';
import LoadingSpinner from './components/LoadingSpinner';
import { FaHome, FaCalendarCheck, FaMoneyBillWave, FaBook, FaStickyNote, FaEdit, FaHeadset, FaChalkboardTeacher, FaUsers, FaCalendarAlt, FaBullhorn } from 'react-icons/fa';

const DashboardLayout = lazy(() => import('./layouts/DashboardLayout'));
const StudentDashboard = lazy(() => import('./pages/student/StudentDashboard'));
const StudentAttendance = lazy(() => import('./pages/student/StudentAttendance'));
const StudentFees = lazy(() => import('./pages/student/StudentFees'));
const StudentCourses = lazy(() => import('./pages/student/StudentCourses'));
const StudentNotes = lazy(() => import('./pages/student/StudentNotes'));
const StudentTimetable = lazy(() => import('./pages/student/StudentTimetable'));
const StudentNotices = lazy(() => import('./pages/student/StudentNotices'));
const StudentExams = lazy(() => import('./pages/student/StudentExams'));
const StudentSupport = lazy(() => import('./pages/student/StudentSupport'));
const StudentProfile = lazy(() => import('./pages/student/StudentProfile'));

const TeacherLayout = lazy(() => import('./pages/teacher/TeacherLayout'));
const TeacherDashboard = lazy(() => import('./pages/teacher/TeacherDashboard'));
const TeacherProfile = lazy(() => import('./pages/teacher/TeacherProfile'));
const TeacherRequests = lazy(() => import('./pages/teacher/TeacherRequests'));
const TeacherTimetable = lazy(() => import('./pages/teacher/TeacherTimetable'));
const TeacherNotes = lazy(() => import('./pages/teacher/TeacherNotes'));
const TeacherNotices = lazy(() => import('./pages/teacher/TeacherNotices'));
const TeacherClassDetail = lazy(() => import('./pages/teacher/TeacherClassDetail'));
const TeacherClasses = lazy(() => import('./pages/teacher/TeacherClasses'));
const TeacherCalendar = lazy(() => import('./pages/teacher/TeacherCalendar'));

const HODDashboard = lazy(() => import('./pages/hod/HODDashboard'));
const HODTeachers = lazy(() => import('./pages/hod/HODTeachers'));
const HODClasses = lazy(() => import('./pages/hod/HODClasses'));
const HODApprovals = lazy(() => import('./pages/hod/HODApprovals'));
const HODNotices = lazy(() => import('./pages/hod/HODNotices'));
const HODReports = lazy(() => import('./pages/hod/HODReports'));
const HODProfile = lazy(() => import('./pages/hod/HODProfile'));

const RouteLoader = () => (
    <div className="min-h-screen bg-dark-950 flex items-center justify-center">
        <LoadingSpinner text="Loading view..." />
    </div>
);

// Protected Route Wrapper
const ProtectedRoute = ({ children, allowedRole }) => {
    const { user } = useAuth();
    if (!user) return <Navigate to="/" replace />;
    if (allowedRole && user.role !== allowedRole) {
        return (
            <div className="min-h-screen bg-dark-950 flex items-center justify-center p-6">
                <div className="glass-card p-8 max-w-md text-center space-y-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-danger">403 — Not Allowed</p>
                    <h1 className="text-2xl font-bold text-text-primary">Access Restricted</h1>
                    <p className="text-sm text-text-muted">
                        Signed in as <span className="font-semibold text-text-primary">{user.name} ({user.role})</span>. You do not have permission to view this page.
                    </p>
                    <a
                        href={`/${user.role}`}
                        className="inline-block px-5 py-2.5 bg-gradient-gold text-dark-900 font-semibold rounded-lg text-sm"
                    >
                        Go to My Dashboard
                    </a>
                </div>
            </div>
        );
    }
    return children;
};

// Menu Configs
const MENUS = {
    student: [
        { path: '/student', label: 'Dashboard', icon: <FaHome /> },
        { path: '/student/attendance', label: 'Attendance', icon: <FaCalendarCheck /> },
        { path: '/student/timetable', label: 'Timetable', icon: <FaCalendarAlt /> },
        { path: '/student/courses', label: 'Courses', icon: <FaBook /> },
        { path: '/student/notes', label: 'Notes', icon: <FaStickyNote /> },
        { path: '/student/notices', label: 'Notices', icon: <FaBullhorn /> },
        { path: '/student/exams', label: 'Exams', icon: <FaEdit /> },
        { path: '/student/fees', label: 'Fees', icon: <FaMoneyBillWave /> },
        { path: '/student/support', label: 'Support & Request', icon: <FaHeadset /> },
    ],
    teacher: [
        { path: '/teacher', label: 'Dashboard', icon: <FaHome /> },
        { path: '/teacher/requests', label: 'Student Requests', icon: <FaHeadset /> },
        { path: '/teacher/classes', label: 'My Classes', icon: <FaChalkboardTeacher /> },
    ],
    hod: [
        { path: '/hod', label: 'Dashboard', icon: <FaHome /> },
        { path: '/hod/classes', label: 'Classes', icon: <FaChalkboardTeacher /> },
        { path: '/hod/teachers', label: 'Teachers', icon: <FaUsers /> },
        { path: '/hod/approvals', label: 'Approvals', icon: <FaCalendarCheck /> },
        { path: '/hod/notices', label: 'Notices', icon: <FaBullhorn /> },
        { path: '/hod/reports', label: 'Reports', icon: <FaBook /> },
    ]
};

const App = () => {
    return (
        <DataProvider>
            <AuthProvider>
                <Suspense fallback={<RouteLoader />}>
                    <Routes>
                        <Route path="/" element={<LoginPage />} />

                        {/* Student Routes */}
                        <Route path="/student" element={
                            <ProtectedRoute allowedRole="student">
                                <DashboardLayout menuItems={MENUS.student} />
                            </ProtectedRoute>
                        }>
                            <Route index element={<StudentDashboard />} />
                            <Route path="attendance" element={<StudentAttendance />} />
                            <Route path="fees" element={<StudentFees />} />
                            <Route path="courses" element={<StudentCourses />} />
                            <Route path="timetable" element={<StudentTimetable />} />
                            <Route path="notices" element={<StudentNotices />} />
                            <Route path="notes" element={<StudentNotes />} />
                            <Route path="exams" element={<StudentExams />} />
                            <Route path="support" element={<StudentSupport />} />
                            <Route path="profile" element={<StudentProfile />} />
                        </Route>

                        {/* Teacher Routes */}
                        <Route path="/teacher" element={
                            <ProtectedRoute allowedRole="teacher">
                                <TeacherLayout />
                            </ProtectedRoute>
                        }>
                            <Route index element={<TeacherDashboard />} />
                            <Route path="requests" element={<TeacherRequests />} />
                            <Route path="calendar" element={<TeacherCalendar />} />
                            <Route path="classes" element={<TeacherClasses />} />
                            <Route path="classes/:classId" element={<TeacherClassDetail />} />
                            <Route path="timetable" element={<TeacherTimetable />} />
                            <Route path="notes" element={<TeacherNotes />} />
                            <Route path="notices" element={<TeacherNotices />} />
                            <Route path="profile" element={<TeacherProfile />} />
                        </Route>

                        {/* HOD Routes */}
                        <Route path="/hod" element={
                            <ProtectedRoute allowedRole="hod">
                                <DashboardLayout menuItems={MENUS.hod} />
                            </ProtectedRoute>
                        }>
                            <Route index element={<HODDashboard />} />
                            <Route path="classes" element={<HODClasses />} />
                            <Route path="teachers" element={<HODTeachers />} />
                            <Route path="approvals" element={<HODApprovals />} />
                            <Route path="notices" element={<HODNotices />} />
                            <Route path="reports" element={<HODReports />} />
                            <Route path="profile" element={<HODProfile />} />
                        </Route>

                    </Routes>
                </Suspense>
                <ToastContainer position="top-right" theme="dark" autoClose={3000} />
            </AuthProvider>
        </DataProvider>
    );
};

export default App;
