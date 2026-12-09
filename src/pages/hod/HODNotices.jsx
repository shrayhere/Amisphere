import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/EmptyState';
import { FaBullhorn, FaPen, FaPaperPlane } from 'react-icons/fa';
import { format } from 'date-fns';

const HODNotices = () => {
    const { user } = useAuth();
    const { data, postNotice, loading } = useData();
    const [title, setTitle] = useState('');
    const [content, setContent] = useState('');
    const [targetClass, setTargetClass] = useState('ALL');
    const [submitting, setSubmitting] = useState(false);

    const classes = data.classes || [];
    const notices = [...(data.notices || [])].sort((a, b) => new Date(b.date) - new Date(a.date));

    const handlePublish = async (e) => {
        e.preventDefault();
        if (!title.trim() || !content.trim()) return;
        setSubmitting(true);
        try {
            await postNotice({
                title: title.trim(),
                content: content.trim(),
                targetClasses: [targetClass],
                authorId: user.id
            });
            setTitle('');
            setContent('');
            setTargetClass('ALL');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="max-w-4xl mx-auto space-y-8">
            <div>
                <h1 className="text-3xl font-bold text-text-primary mb-2">Department Notices</h1>
                <p className="text-text-muted">Post department-wide or class-specific announcements</p>
            </div>

            <Card>
                <h3 className="text-xl font-bold text-text-primary mb-6 flex items-center gap-3">
                    <div className="w-10 h-10 bg-accent-gold/20 rounded-xl flex items-center justify-center">
                        <FaPen className="text-accent-gold" />
                    </div>
                    Publish New Notice
                </h3>
                <form onSubmit={handlePublish} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-secondary mb-2">Title</label>
                            <Input
                                placeholder="e.g. Department Hackathon Briefing"
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                required
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-secondary mb-2">Audience</label>
                            <select
                                className="w-full px-4 py-2.5 bg-dark-800 text-text-primary rounded-xl border border-dark-700 focus:outline-none focus:border-accent-gold"
                                value={targetClass}
                                onChange={(e) => setTargetClass(e.target.value)}
                            >
                                <option value="ALL">All Students & Faculty (Department-wide)</option>
                                {classes.map((cls) => (
                                    <option key={cls.id} value={cls.id}>{cls.name} ({cls.subject})</option>
                                ))}
                            </select>
                        </div>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-text-secondary mb-2">Message</label>
                        <textarea
                            className="w-full px-4 py-3 bg-dark-800 text-text-primary rounded-xl border border-dark-700 focus:outline-none focus:border-accent-gold h-32 resize-none placeholder-text-muted"
                            placeholder="Write your announcement..."
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            required
                        />
                    </div>
                    <div className="flex justify-end">
                        <Button type="submit" variant="primary" disabled={submitting} className="gap-2">
                            <FaPaperPlane /> {submitting ? 'Publishing...' : 'Publish Notice'}
                        </Button>
                    </div>
                </form>
            </Card>

            <div className="space-y-4">
                <h3 className="text-xl font-bold text-text-primary">All Notices ({notices.length})</h3>
                {loading && notices.length === 0 ? (
                    <Card><p className="text-text-muted text-sm py-4">Loading notices...</p></Card>
                ) : notices.length === 0 ? (
                    <EmptyState title="No Notices" message="Published department notices will appear here." variant="folder" />
                ) : (
                    <div className="grid gap-4">
                        {notices.map((notice) => (
                            <Card key={notice.id} hover>
                                <div className="flex justify-between items-start gap-4">
                                    <div className="flex-1">
                                        <h4 className="text-lg font-bold text-text-primary mb-1">{notice.title}</h4>
                                        <div className="flex flex-wrap items-center gap-2 mb-3 text-xs">
                                            <span className="px-2.5 py-0.5 bg-dark-800 rounded-md text-text-secondary">
                                                {notice.targetClasses?.includes('ALL') ? 'Department-wide' : (notice.targetClasses || []).join(', ')}
                                            </span>
                                            <span className="text-text-muted">
                                                • {notice.authorId} • {format(new Date(notice.date), 'MMM dd, yyyy h:mm a')}
                                            </span>
                                        </div>
                                        <p className="text-text-secondary text-sm whitespace-pre-wrap">{notice.content}</p>
                                    </div>
                                    <div className="w-10 h-10 bg-accent-gold/20 rounded-xl flex items-center justify-center flex-shrink-0">
                                        <FaBullhorn className="text-accent-gold" />
                                    </div>
                                </div>
                            </Card>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
};

export default HODNotices;
