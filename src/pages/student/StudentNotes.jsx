import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/Card';
import { Badge } from '../../components/Badge';
import EmptyState from '../../components/EmptyState';
import { FaBookOpen, FaFilePdf, FaExternalLinkAlt, FaDownload } from 'react-icons/fa';
import { format } from 'date-fns';

const StudentNotes = () => {
    const { user } = useAuth();
    const { data } = useData();
    const [selectedSubject, setSelectedSubject] = useState('All');

    const studentInfo = data.studentData?.[user.id] || {};
    const subjectSet = new Set(
        [
            ...(user?.subjects || []),
            ...(studentInfo.subjects || []),
            ...(studentInfo.courses || []).map((c) => c.name)
        ]
            .filter(Boolean)
            .map((s) => s.toLowerCase())
    );

    const publishedNotes = (data.notes || [])
        .filter((n) => n.isPublished === true)
        .filter((n) => subjectSet.size === 0 || subjectSet.has((n.subject || '').toLowerCase()))
        .sort((a, b) => new Date(b.date) - new Date(a.date));

    const availableSubjects = ['All', ...new Set(publishedNotes.map((n) => n.subject).filter(Boolean))];
    const visibleNotes = selectedSubject === 'All'
        ? publishedNotes
        : publishedNotes.filter((n) => n.subject === selectedSubject);

    const isHttpUrl = (val) => typeof val === 'string' && /^https?:\/\//i.test(val.trim());

    const handleDownloadNote = (note) => {
        const contentObj = typeof note.content === 'object' && note.content !== null ? note.content : null;
        const lines = [
            `${note.subject} — ${note.topic}`,
            `Author: ${note.authorId}`,
            `Date: ${format(new Date(note.date), 'MMM dd, yyyy')}`,
            '',
            contentObj ? (contentObj.summary || '') : String(note.content || ''),
            ...(contentObj?.points?.length ? ['', 'Key Takeaways:', ...contentObj.points.map((p, i) => `${i + 1}. ${p}`)] : []),
            ...(contentObj?.questions?.length ? ['', 'Practice Questions:', ...contentObj.questions.map((q, i) => `Q${i + 1}: ${q}`)] : [])
        ];
        const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${(note.topic || 'notes').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-text-primary flex items-center gap-2">
                        <FaBookOpen className="text-accent-gold" /> Course Notes
                    </h2>
                    <p className="text-text-muted">Published study materials for your subjects</p>
                </div>

                {availableSubjects.length > 1 && (
                    <div className="flex flex-wrap gap-2">
                        {availableSubjects.map((subj) => (
                            <button
                                key={subj}
                                onClick={() => setSelectedSubject(subj)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                    selectedSubject === subj
                                        ? 'bg-indigo-600 text-white'
                                        : 'bg-white border border-neutral-200 text-neutral-600 hover:bg-neutral-50'
                                }`}
                            >
                                {subj}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {/* Notes List */}
            {visibleNotes.length === 0 ? (
                <Card>
                    <CardContent className="py-12">
                        <EmptyState
                            title="No notes published yet"
                            message="Published notes from your faculty will appear here automatically."
                            variant="folder"
                        />
                    </CardContent>
                </Card>
            ) : (
                <div className="grid grid-cols-1 gap-6">
                    {visibleNotes.map((note) => {
                        const contentObj = typeof note.content === 'object' && note.content !== null ? note.content : null;
                        const fileLink = note.fileUrl || note.fileName;

                        return (
                            <Card key={note.id}>
                                <CardHeader>
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div>
                                            <div className="flex items-center gap-2 mb-1">
                                                <Badge variant="primary">{note.subject}</Badge>
                                                <span className="text-xs text-neutral-400">
                                                    {format(new Date(note.date), 'MMM dd, yyyy')} • By {note.authorId}
                                                </span>
                                            </div>
                                            <CardTitle className="text-lg">{note.topic}</CardTitle>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                            {fileLink && (
                                                isHttpUrl(fileLink) ? (
                                                    <a
                                                        href={fileLink}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold transition-colors w-fit"
                                                    >
                                                        <FaFilePdf /> Open Material <FaExternalLinkAlt size={10} />
                                                    </a>
                                                ) : (
                                                    <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-neutral-100 text-neutral-700 text-xs font-medium w-fit">
                                                        <FaFilePdf className="text-red-500" /> {fileLink}
                                                    </span>
                                                )
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => handleDownloadNote(note)}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 text-white hover:bg-black text-xs font-semibold transition-colors"
                                            >
                                                <FaDownload size={10} /> Download
                                            </button>
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    {contentObj ? (
                                        <>
                                            {contentObj.summary && (
                                                <p className="text-sm text-neutral-700 leading-relaxed border-l-4 border-indigo-200 pl-3">
                                                    {contentObj.summary}
                                                </p>
                                            )}
                                            {Array.isArray(contentObj.points) && contentObj.points.length > 0 && (
                                                <div>
                                                    <h4 className="text-xs font-bold uppercase tracking-wider text-neutral-500 mb-2">
                                                        Key Takeaways
                                                    </h4>
                                                    <ul className="space-y-1.5 text-sm text-neutral-700">
                                                        {contentObj.points.map((pt, idx) => (
                                                            <li key={idx} className="flex items-start gap-2">
                                                                <span className="text-indigo-600 font-bold">•</span>
                                                                <span>{pt}</span>
                                                            </li>
                                                        ))}
                                                    </ul>
                                                </div>
                                            )}
                                            {Array.isArray(contentObj.questions) && contentObj.questions.length > 0 && (
                                                <div className="bg-indigo-50/50 rounded-xl p-4 border border-indigo-100">
                                                    <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-700 mb-2">
                                                        Practice Questions
                                                    </h4>
                                                    <div className="space-y-1.5">
                                                        {contentObj.questions.map((q, idx) => (
                                                            <p key={idx} className="text-xs text-indigo-900 font-medium">
                                                                Q{idx + 1}: {q}
                                                            </p>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                        <p className="text-sm text-neutral-700 whitespace-pre-wrap">{String(note.content || '')}</p>
                                    )}
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default StudentNotes;
