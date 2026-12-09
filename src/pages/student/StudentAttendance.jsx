import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/Card';
import { Badge } from '../../components/Badge';
import { FaCalendarCheck, FaTimes } from 'react-icons/fa';
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from 'recharts';

const StudentAttendance = () => {
    const { user } = useAuth();
    const { data } = useData();

    const studentInfo = data.studentData?.[user.id] || {};
    const attendance = studentInfo.attendance || {};
    const attendanceHistory = studentInfo.attendanceHistory || [];

    // Only include subjects with at least 1 marked class from the `attendance` table
    const subjectEntries = Object.entries(attendance).filter(([, info]) => (info?.total || 0) > 0);
    const hasAttendance = subjectEntries.length > 0;

    // Prepare data for pie chart
    const chartData = subjectEntries.map(([subject, info]) => ({
        name: subject,
        value: info.percentage,
        present: info.present,
        total: info.total
    }));

    const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

    const totalPresent = subjectEntries.reduce((sum, [, info]) => sum + info.present, 0);
    const totalHeld = subjectEntries.reduce((sum, [, info]) => sum + info.total, 0);
    const avgAttendance = totalHeld > 0 ? Math.round((totalPresent / totalHeld) * 100) : null;
    const below75Subjects = subjectEntries.filter(([, info]) => info.percentage < 75).map(([subj]) => subj);

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-bold text-neutral-900">Attendance</h2>
                    <p className="text-neutral-500">Track your class attendance</p>
                </div>
                <div className="text-right">
                    <p className="text-sm text-neutral-500">Overall Attendance</p>
                    {hasAttendance ? (
                        <p className={`text-3xl font-bold ${avgAttendance >= 75 ? 'text-green-600' : 'text-red-600'}`}>
                            {avgAttendance}%
                        </p>
                    ) : (
                        <p className="text-base font-semibold text-neutral-400">No classes marked yet</p>
                    )}
                </div>
            </div>

            {/* Red warning when any subject or overall attendance is below 75% */}
            {hasAttendance && (below75Subjects.length > 0 || avgAttendance < 75) && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
                    <FaTimes className="text-red-600 mt-0.5 flex-shrink-0" />
                    <div>
                        <h4 className="font-semibold text-red-900">Attendance Below 75%</h4>
                        <p className="text-sm text-red-700">
                            {below75Subjects.length > 0
                                ? `Warning: Your attendance is below 75% in ${below75Subjects.join(', ')}. Maintain at least 75% to stay eligible for exams.`
                                : 'You need to maintain at least 75% attendance. Please attend classes regularly.'}
                        </p>
                    </div>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Subject-wise Attendance */}
                <Card>
                    <CardHeader>
                        <CardTitle>Subject-wise Attendance</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {hasAttendance ? (
                            <div className="space-y-4">
                                {subjectEntries.map(([subject, info]) => (
                                    <div key={subject}>
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-sm font-medium text-neutral-900">{subject}</span>
                                            <div className="flex items-center gap-2">
                                                <span className="text-sm text-neutral-500">
                                                    {info.present}/{info.total}
                                                </span>
                                                <Badge variant={info.percentage >= 75 ? 'success' : 'danger'}>
                                                    {info.percentage}%
                                                </Badge>
                                            </div>
                                        </div>
                                        <div className="w-full bg-neutral-200 rounded-full h-2">
                                            <div
                                                className={`h-2 rounded-full ${info.percentage >= 75 ? 'bg-green-500' : 'bg-red-500'}`}
                                                style={{ width: `${info.percentage}%` }}
                                            />
                                        </div>
                                        {info.percentage < 75 && (
                                            <p className="text-xs text-red-600 font-medium mt-1">
                                                Below 75% requirement — attend upcoming classes.
                                            </p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="py-12 text-center text-neutral-500">
                                <FaCalendarCheck className="mx-auto text-3xl text-neutral-300 mb-3" />
                                <p className="font-medium text-neutral-700">No classes marked yet</p>
                                <p className="text-xs text-neutral-400 mt-1">Subject attendance will appear here once faculty marks a session.</p>
                            </div>
                        )}
                    </CardContent>
                </Card>

                {/* Pie Chart */}
                <Card>
                    <CardHeader>
                        <CardTitle>Attendance Distribution</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {hasAttendance ? (
                            <ResponsiveContainer width="100%" height={300}>
                                <PieChart>
                                    <Pie
                                        data={chartData}
                                        cx="50%"
                                        cy="50%"
                                        labelLine={false}
                                        label={({ value }) => `${value}%`}
                                        outerRadius={80}
                                        fill="#8884d8"
                                        dataKey="value"
                                    >
                                        {chartData.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip />
                                    <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-[300px] flex flex-col items-center justify-center text-center text-neutral-400">
                                <p className="text-sm font-medium text-neutral-500">No classes marked yet</p>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Multi-Week Attendance History */}
            {hasAttendance && attendanceHistory.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle>Session History ({attendanceHistory.length} Classes)</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="bg-neutral-50 text-neutral-500 font-semibold border-b border-neutral-100">
                                    <tr>
                                        <th className="px-4 py-2.5">Date</th>
                                        <th className="px-4 py-2.5">Subject</th>
                                        <th className="px-4 py-2.5">Class</th>
                                        <th className="px-4 py-2.5 text-right">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-neutral-100">
                                    {attendanceHistory.map((row) => (
                                        <tr key={row.id || `${row.date}-${row.classId}`} className="hover:bg-neutral-50">
                                            <td className="px-4 py-2.5 font-mono text-xs text-neutral-700">{row.date}</td>
                                            <td className="px-4 py-2.5 font-medium text-neutral-900">{row.subject}</td>
                                            <td className="px-4 py-2.5 text-neutral-500">{row.classId}</td>
                                            <td className="px-4 py-2.5 text-right">
                                                <Badge variant={row.status === 'Present' ? 'success' : 'danger'}>
                                                    {row.status}
                                                </Badge>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Tips */}
            <Card>
                <CardHeader>
                    <CardTitle>
                        <div className="flex items-center gap-2">
                            <FaCalendarCheck className="text-primary-600" />
                            Attendance Tips
                        </div>
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    <ul className="space-y-2 text-sm text-neutral-700">
                        <li className="flex items-start gap-2">
                            <span className="text-primary-600">•</span>
                            Maintain at least 75% attendance to be eligible for exams
                        </li>
                        <li className="flex items-start gap-2">
                            <span className="text-primary-600">•</span>
                            Medical leave applications must be submitted within 3 days
                        </li>
                        <li className="flex items-start gap-2">
                            <span className="text-primary-600">•</span>
                            Contact your faculty for attendance discrepancies
                        </li>
                    </ul>
                </CardContent>
            </Card>
        </div>
    );
};

export default StudentAttendance;
