import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/Card';
import EmptyState from '../../components/EmptyState';
import { FaCalendarAlt, FaClock, FaMapMarkerAlt } from 'react-icons/fa';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_LABELS = {
    Mon: 'Monday',
    Tue: 'Tuesday',
    Wed: 'Wednesday',
    Thu: 'Thursday',
    Fri: 'Friday',
    Sat: 'Saturday'
};

const StudentTimetable = () => {
    const { user } = useAuth();
    const { data, loading } = useData();

    const slots = (data.timetable || []).filter(
        (t) => !user?.classId || t.classId === user.classId
    );

    const getDaySlots = (day) =>
        slots
            .filter((s) => s.day === day)
            .sort((a, b) => new Date(`1970/01/01 ${a.time}`) - new Date(`1970/01/01 ${b.time}`));

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-2xl font-bold text-text-primary flex items-center gap-2">
                    <FaCalendarAlt className="text-accent-gold" /> Weekly Timetable
                </h2>
                <p className="text-text-muted">
                    Class schedule for {user?.classId ? `Class ${user.classId}` : 'your enrolled classes'}
                </p>
            </div>

            {loading && slots.length === 0 ? (
                <Card>
                    <CardContent className="py-12 text-center text-neutral-500">
                        Loading timetable...
                    </CardContent>
                </Card>
            ) : slots.length === 0 ? (
                <Card>
                    <CardContent className="py-12">
                        <EmptyState
                            title="No timetable slots found"
                            message="Your weekly timetable will appear once classes are scheduled."
                            variant="folder"
                        />
                    </CardContent>
                </Card>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {DAYS.map((day) => {
                        const daySlots = getDaySlots(day);
                        if (daySlots.length === 0) return null;
                        return (
                            <Card key={day}>
                                <CardHeader>
                                    <CardTitle className="text-lg">{DAY_LABELS[day] || day}</CardTitle>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    {daySlots.map((slot) => (
                                        <div
                                            key={slot.id}
                                            className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-100 space-y-1.5"
                                        >
                                            <div className="flex items-center justify-between text-xs font-semibold text-indigo-700">
                                                <span className="inline-flex items-center gap-1.5">
                                                    <FaClock /> {slot.time}
                                                </span>
                                                <span className="px-2 py-0.5 rounded bg-white border border-indigo-200">
                                                    {slot.classId}
                                                </span>
                                            </div>
                                            <p className="font-bold text-neutral-900 text-sm">{slot.subject}</p>
                                            <p className="text-xs text-neutral-600 flex items-center gap-1.5">
                                                <FaMapMarkerAlt className="text-neutral-400" /> {slot.room}
                                            </p>
                                        </div>
                                    ))}
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default StudentTimetable;
