import React from 'react';
import { useData } from '../../context/DataContext';
import { Badge } from '../../components/Badge';
import EmptyState from '../../components/EmptyState';
import { FaDownload } from 'react-icons/fa';

const HODReports = () => {
    const { data, loading } = useData();
    const students = (data.users || [])
        .filter((u) => u.role === 'student')
        .sort((a, b) => a.id.localeCompare(b.id));

    const rows = students.map((stu) => {
        const sData = data.studentData?.[stu.id] || {};
        const attEntries = Object.values(sData.attendance || {}).filter((a) => (a?.total || 0) > 0);
        const present = attEntries.reduce((sum, a) => sum + a.present, 0);
        const total = attEntries.reduce((sum, a) => sum + a.total, 0);
        const attendancePct = total > 0 ? Math.round((present / total) * 100) : null;

        const results = sData.exams?.results || [];
        const avgMarks = results.length > 0
            ? Math.round(results.reduce((sum, r) => sum + (r.marks / (r.maxMarks || 50)) * 100, 0) / results.length)
            : null;

        return {
            id: stu.id,
            name: stu.name,
            classId: stu.classId || '-',
            present,
            total,
            attendancePct,
            assessmentsCount: results.length,
            avgMarks
        };
    });

    const handleDownloadCsv = () => {
        const header = ['Student ID', 'Name', 'Class', 'Present', 'Total Classes', 'Attendance %', 'Assessments', 'Avg Marks %'];
        const csvLines = [
            header.join(','),
            ...rows.map((r) => [
                r.id,
                `"${r.name}"`,
                r.classId,
                r.present,
                r.total,
                r.attendancePct !== null ? r.attendancePct : 'N/A',
                r.assessmentsCount,
                r.avgMarks !== null ? r.avgMarks : 'N/A'
            ].join(','))
        ];
        const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'amisphere-department-report.csv';
        link.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-text-primary mb-1">Attendance & Marks Reports</h1>
                    <p className="text-text-muted">Live student performance summary across all classes</p>
                </div>
                {rows.length > 0 && (
                    <button
                        onClick={handleDownloadCsv}
                        className="px-4 py-2.5 bg-neutral-900 text-white rounded-xl hover:bg-neutral-800 transition flex items-center gap-2 text-sm font-semibold w-fit"
                    >
                        <FaDownload /> Export CSV
                    </button>
                )}
            </div>

            {loading && rows.length === 0 ? (
                <div className="bg-white rounded-2xl p-10 text-center text-neutral-500 border border-neutral-200">
                    Loading department report...
                </div>
            ) : rows.length === 0 ? (
                <div className="bg-white rounded-2xl p-10 border border-neutral-200">
                    <EmptyState title="No student records" message="Student attendance and assessment reports will appear here." variant="folder" />
                </div>
            ) : (
                <div className="bg-white rounded-2xl border border-neutral-200 shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm text-left">
                            <thead className="bg-neutral-50 text-neutral-500 font-semibold border-b border-neutral-100">
                                <tr>
                                    <th className="px-5 py-3.5">Student</th>
                                    <th className="px-5 py-3.5">Class</th>
                                    <th className="px-5 py-3.5">Attendance</th>
                                    <th className="px-5 py-3.5">Status</th>
                                    <th className="px-5 py-3.5">Assessments</th>
                                    <th className="px-5 py-3.5 text-right">Avg Score</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-100">
                                {rows.map((r) => (
                                    <tr key={r.id} className="hover:bg-neutral-50">
                                        <td className="px-5 py-3.5 font-medium text-neutral-900">
                                            {r.name} · <span className="font-mono text-xs text-neutral-500">{r.id}</span>
                                        </td>
                                        <td className="px-5 py-3.5 text-neutral-600">{r.classId}</td>
                                        <td className="px-5 py-3.5 text-neutral-700">
                                            {r.attendancePct !== null ? `${r.present}/${r.total} (${r.attendancePct}%)` : 'No classes marked'}
                                        </td>
                                        <td className="px-5 py-3.5">
                                            {r.attendancePct === null ? (
                                                <Badge variant="default">Pending</Badge>
                                            ) : r.attendancePct >= 75 ? (
                                                <Badge variant="success">Eligible</Badge>
                                            ) : (
                                                <Badge variant="danger">Below 75%</Badge>
                                            )}
                                        </td>
                                        <td className="px-5 py-3.5 text-neutral-600">{r.assessmentsCount}</td>
                                        <td className="px-5 py-3.5 text-right font-semibold text-neutral-900">
                                            {r.avgMarks !== null ? `${r.avgMarks}%` : 'N/A'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
};

export default HODReports;
