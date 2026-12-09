import React from 'react';
import { useData } from '../../context/DataContext';
import EmptyState from '../../components/EmptyState';
import { FaChalkboardTeacher, FaUsers, FaClock, FaMapMarkerAlt } from 'react-icons/fa';

const HODClasses = () => {
    const { data, loading } = useData();
    const classes = data.classes || [];
    const users = data.users || [];

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-3xl font-bold text-text-primary mb-2">Department Classes</h1>
                <p className="text-text-muted">Assigned faculty, schedules, and enrolled student rosters</p>
            </div>

            {loading && classes.length === 0 ? (
                <div className="bg-white rounded-2xl p-10 text-center text-neutral-500 border border-neutral-200">
                    Loading classes...
                </div>
            ) : classes.length === 0 ? (
                <div className="bg-white rounded-2xl p-10 border border-neutral-200">
                    <EmptyState title="No classes found" message="Classes added to the department will appear here." variant="folder" />
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {classes.map((cls) => {
                        const teacher = users.find((u) => u.id === cls.teacherId);
                        const roster = users
                            .filter((u) => u.role === 'student' && u.classId === cls.id)
                            .sort((a, b) => a.id.localeCompare(b.id));

                        return (
                            <div key={cls.id} className="bg-white rounded-2xl border border-neutral-200 shadow-sm p-6 space-y-4">
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div>
                                        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                                            {cls.id}
                                        </span>
                                        <h2 className="text-xl font-bold text-neutral-900 mt-2">{cls.subject}</h2>
                                        <p className="text-sm text-neutral-500">{cls.name}</p>
                                    </div>
                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-neutral-100 text-neutral-700">
                                        <FaUsers /> {roster.length} Students
                                    </span>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-neutral-600 bg-neutral-50 p-3 rounded-xl border border-neutral-100">
                                    <span className="flex items-center gap-1.5">
                                        <FaChalkboardTeacher className="text-indigo-500" />
                                        {teacher ? `${teacher.name} · ${teacher.id}` : cls.teacherId}
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                        <FaClock className="text-indigo-500" /> {cls.scheduleTime || 'TBD'}
                                    </span>
                                    <span className="flex items-center gap-1.5">
                                        <FaMapMarkerAlt className="text-indigo-500" /> {cls.room || 'TBD'}
                                    </span>
                                </div>

                                <div>
                                    <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-400 mb-2">
                                        Enrolled Students
                                    </h3>
                                    {roster.length === 0 ? (
                                        <p className="text-xs text-neutral-400 italic">No students assigned to this section.</p>
                                    ) : (
                                        <div className="flex flex-wrap gap-2">
                                            {roster.map((stu) => (
                                                <span
                                                    key={stu.id}
                                                    className="text-xs px-2.5 py-1 rounded-lg bg-neutral-100 text-neutral-800 font-medium"
                                                >
                                                    {stu.name} · <span className="font-mono text-neutral-500">{stu.id}</span>
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default HODClasses;
