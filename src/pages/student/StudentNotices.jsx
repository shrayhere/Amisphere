import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { Card, CardContent } from '../../components/Card';
import EmptyState from '../../components/EmptyState';
import { FaBullhorn } from 'react-icons/fa';
import { format } from 'date-fns';

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

const StudentNotices = () => {
    const { user } = useAuth();
    const { data, loading } = useData();

    const notices = (data.notices || [])
        .filter(
            (n) =>
                !user?.classId
                || n.targetClasses?.includes(user.classId)
                || n.targetClasses?.includes('ALL')
        )
        .sort((a, b) => new Date(b.date) - new Date(a.date));

    const isRecent = (dateStr) => (Date.now() - new Date(dateStr).getTime()) <= THREE_DAYS_MS;

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-2xl font-bold text-text-primary flex items-center gap-2">
                    <FaBullhorn className="text-accent-gold" /> Notices & Announcements
                </h2>
                <p className="text-text-muted">Department and class updates</p>
            </div>

            {loading && notices.length === 0 ? (
                <Card>
                    <CardContent className="py-12 text-center text-neutral-500">Loading notices...</CardContent>
                </Card>
            ) : notices.length === 0 ? (
                <Card>
                    <CardContent className="py-12">
                        <EmptyState
                            title="No notices yet"
                            message="Announcements for your class or department will appear here."
                            variant="folder"
                        />
                    </CardContent>
                </Card>
            ) : (
                <div className="space-y-4">
                    {notices.map((notice) => (
                        <Card key={notice.id}>
                            <CardContent className="p-6">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h3 className="text-lg font-bold text-neutral-900">{notice.title}</h3>
                                        {isRecent(notice.date) && (
                                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-green-100 text-green-700">
                                                New
                                            </span>
                                        )}
                                        {notice.targetClasses?.includes('ALL') && (
                                            <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                                                Department-wide
                                            </span>
                                        )}
                                    </div>
                                    <span className="text-xs text-neutral-400">
                                        {format(new Date(notice.date), 'MMM dd, yyyy h:mm a')}
                                    </span>
                                </div>
                                <p className="text-sm text-neutral-700 leading-relaxed whitespace-pre-wrap">{notice.content}</p>
                                <p className="text-xs text-neutral-400 mt-3">Posted by {notice.authorId}</p>
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}
        </div>
    );
};

export default StudentNotices;
