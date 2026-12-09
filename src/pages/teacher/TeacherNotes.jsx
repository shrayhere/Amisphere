import React, { useState, useRef } from 'react';
import { toast } from 'react-toastify';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { supabase } from '../../lib/supabase';
import { FaMagic, FaSpinner, FaCheckCircle, FaBookOpen, FaFilePdf, FaEdit, FaExclamationTriangle, FaRobot } from 'react-icons/fa';

const TeacherNotes = () => {
    const { user } = useAuth();
    const { data, addNote, publishNote, loading: dataLoading } = useData();

    const [subject, setSubject] = useState('');
    const [topic, setTopic] = useState('');
    const [roughNotes, setRoughNotes] = useState('');
    const [format, setFormat] = useState('quiz');
    const [level, setLevel] = useState('diploma');
    const [fileName, setFileName] = useState('');
    const [isGenerating, setIsGenerating] = useState(false);
    const [aiError, setAiError] = useState('');
    const [remainingToday, setRemainingToday] = useState(null);
    const [isAiGenerated, setIsAiGenerated] = useState(false);

    // Editable note state
    const [summary, setSummary] = useState('');
    const [pointsText, setPointsText] = useState('');
    const [questionsText, setQuestionsText] = useState('');
    const [editorOpen, setEditorOpen] = useState(false);
    const fileInputRef = useRef(null);

    const teacherData = data.teacherData?.[user.id] || {};
    const classSubjects = teacherData.classes?.map((c) => c.subject) || [];
    const profileSubjects = Array.isArray(user?.subjects) ? user.subjects : [];
    const uniqueSubjects = [...new Set([...classSubjects, ...profileSubjects].filter(Boolean))];

    const myNotes = (data.notes || []).filter((n) => n.authorId === user.id);

    const handleFileChange = (e) => {
        if (e.target.files?.[0]) {
            setFileName(e.target.files[0].name);
        }
    };

    const handleOpenManualEditor = () => {
        setAiError('');
        setIsAiGenerated(false);
        if (!editorOpen) {
            setSummary(roughNotes || '');
            setPointsText('');
            setQuestionsText('');
        }
        setEditorOpen(true);
    };

    const handleGenerateAI = async () => {
        if (!subject || !topic.trim()) {
            toast.error('Please select a subject and enter a topic.');
            return;
        }

        setIsGenerating(true);
        setAiError('');

        try {
            const { data: resData, error } = await supabase.functions.invoke('generate-notes', {
                body: {
                    subject,
                    topic: topic.trim(),
                    roughNotes: roughNotes.trim(),
                    format,
                    level
                }
            });

            if (error) {
                let friendlyMsg = 'AI generator is busy, try again later';
                try {
                    const errBody = await error.context?.json();
                    if (errBody?.error) friendlyMsg = errBody.error;
                } catch {
                    // keep default friendly fallback
                }
                setAiError(friendlyMsg);
                toast.error(friendlyMsg);
                // Keep manual editor accessible so faculty is never blocked
                setEditorOpen(true);
                return;
            }

            if (!resData?.notes) {
                const fallback = 'AI generator is busy, try again later';
                setAiError(fallback);
                toast.error(fallback);
                setEditorOpen(true);
                return;
            }

            setSummary(resData.notes.summary || '');
            setPointsText((resData.notes.points || []).join('\n'));
            setQuestionsText((resData.notes.questions || []).join('\n'));
            if (typeof resData.remaining === 'number') {
                setRemainingToday(resData.remaining);
            }
            setIsAiGenerated(true);
            setEditorOpen(true);
            toast.success('AI draft generated — review and edit before sharing.');
        } catch {
            const fallback = 'AI generator is busy, try again later';
            setAiError(fallback);
            toast.error(fallback);
            setEditorOpen(true);
        } finally {
            setIsGenerating(false);
        }
    };

    const handleSave = async (publishImmediately) => {
        if (!subject || !topic.trim() || !summary.trim()) {
            toast.error('Subject, topic, and note content are required.');
            return;
        }

        const content = {
            summary: summary.trim(),
            points: pointsText
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean),
            questions: questionsText
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean),
            aiGenerated: isAiGenerated
        };

        await addNote({
            subject,
            topic: topic.trim(),
            content,
            fileUrl: fileName.trim(),
            isPublished: publishImmediately,
            authorId: user.id
        });

        setTopic('');
        setRoughNotes('');
        setFileName('');
        setSummary('');
        setPointsText('');
        setQuestionsText('');
        setIsAiGenerated(false);
        setEditorOpen(false);
        setAiError('');
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    return (
        <div className="max-w-6xl mx-auto space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h1 className="text-2xl font-bold text-text-primary flex items-center gap-2">
                    <FaBookOpen className="text-accent-gold" /> Smart Notes Generator
                </h1>
                {remainingToday !== null && (
                    <span className="text-xs font-semibold px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100 w-fit">
                        AI Generations Left Today: {remainingToday}/10
                    </span>
                )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Left: Input & Library */}
                <div className="space-y-6">
                    <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm space-y-4">
                        <h3 className="font-bold text-lg text-neutral-900">Create or Generate Notes</h3>

                        <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-1">Subject</label>
                            <select
                                className="w-full p-3 border border-neutral-200 rounded-xl bg-white text-neutral-900 outline-none focus:ring-2 focus:ring-indigo-500/20"
                                value={subject}
                                onChange={(e) => setSubject(e.target.value)}
                            >
                                <option value="">Select Subject...</option>
                                {uniqueSubjects.map((s) => (
                                    <option key={s} value={s}>{s}</option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-1">Topic Name</label>
                            <input
                                className="w-full p-3 border border-neutral-200 rounded-xl text-neutral-900 outline-none focus:ring-2 focus:ring-indigo-500/20"
                                placeholder="e.g. Normalization in DBMS"
                                value={topic}
                                onChange={(e) => setTopic(e.target.value)}
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="block text-sm font-medium text-neutral-700 mb-1">Format</label>
                                <select
                                    className="w-full p-3 border border-neutral-200 rounded-xl bg-white text-neutral-900 outline-none focus:ring-2 focus:ring-indigo-500/20"
                                    value={format}
                                    onChange={(e) => setFormat(e.target.value)}
                                >
                                    <option value="summary">Summary</option>
                                    <option value="detailed">Detailed Notes</option>
                                    <option value="quiz">Key Points + 5 Quiz Questions</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-neutral-700 mb-1">Level</label>
                                <select
                                    className="w-full p-3 border border-neutral-200 rounded-xl bg-white text-neutral-900 outline-none focus:ring-2 focus:ring-indigo-500/20"
                                    value={level}
                                    onChange={(e) => setLevel(e.target.value)}
                                >
                                    <option value="diploma">Diploma</option>
                                    <option value="btech">B.Tech</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-1">
                                Rough Notes / Syllabus Line <span className="text-neutral-400 font-normal">(Optional)</span>
                            </label>
                            <textarea
                                rows={3}
                                className="w-full p-3 border border-neutral-200 rounded-xl text-neutral-900 outline-none focus:ring-2 focus:ring-indigo-500/20 resize-none"
                                placeholder="Paste syllabus points or rough lecture notes..."
                                value={roughNotes}
                                onChange={(e) => setRoughNotes(e.target.value)}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-neutral-700 mb-1">
                                Reference Material / File Name <span className="text-neutral-400 font-normal">(Optional)</span>
                            </label>
                            <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                    type="text"
                                    className="flex-1 p-2.5 border border-neutral-200 rounded-xl text-sm text-neutral-900 outline-none focus:ring-2 focus:ring-indigo-500/20"
                                    placeholder="https://... or lecture-notes.pdf"
                                    value={fileName}
                                    onChange={(e) => setFileName(e.target.value)}
                                />
                                <label
                                    htmlFor="pdf-upload"
                                    className="cursor-pointer inline-flex items-center justify-center gap-2 px-3 py-2.5 border border-neutral-200 rounded-xl text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
                                >
                                    <FaFilePdf className="text-red-500" /> Attach PDF
                                </label>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".pdf"
                                    onChange={handleFileChange}
                                    className="hidden"
                                    id="pdf-upload"
                                />
                            </div>
                        </div>

                        {aiError && (
                            <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-3 text-xs flex items-start gap-2">
                                <FaExclamationTriangle className="mt-0.5 flex-shrink-0 text-amber-600" />
                                <div>
                                    <p className="font-semibold">{aiError}</p>
                                    <p className="mt-0.5 text-amber-700">You can still write and save notes manually in the editor on the right.</p>
                                </div>
                            </div>
                        )}

                        <div className="flex flex-col sm:flex-row gap-3 pt-1">
                            <button
                                onClick={handleGenerateAI}
                                disabled={isGenerating || !subject || !topic.trim()}
                                className={`flex-1 py-3.5 px-4 rounded-xl font-bold text-white flex justify-center items-center gap-2 transition shadow-lg
                                    ${isGenerating || !subject || !topic.trim()
                                        ? 'bg-neutral-300 cursor-not-allowed text-neutral-500 shadow-none'
                                        : 'bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 shadow-indigo-200'
                                    }`}
                            >
                                {isGenerating ? <><FaSpinner className="animate-spin" /> Generating with AI...</> : <><FaMagic /> Generate with AI</>}
                            </button>
                            <button
                                type="button"
                                onClick={handleOpenManualEditor}
                                className="py-3.5 px-4 rounded-xl font-semibold text-neutral-700 border border-neutral-300 hover:bg-neutral-50 flex items-center justify-center gap-2 transition"
                            >
                                <FaEdit /> Write Manually
                            </button>
                        </div>
                    </div>

                    {/* Faculty Notes Library */}
                    <div className="bg-white p-6 rounded-2xl border border-neutral-200 shadow-sm">
                        <h3 className="font-bold text-lg mb-4 text-neutral-900">Your Library ({myNotes.length})</h3>
                        <div className="space-y-3">
                            {dataLoading && myNotes.length === 0 ? (
                                <p className="text-neutral-400 text-sm">Loading notes...</p>
                            ) : myNotes.length === 0 ? (
                                <p className="text-neutral-400 text-sm">No notes saved yet.</p>
                            ) : (
                                myNotes.map((note) => (
                                    <div key={note.id} className="p-4 border border-neutral-100 rounded-xl hover:bg-neutral-50 transition flex justify-between items-center gap-3">
                                        <div className="min-w-0">
                                            <h4 className="font-bold text-neutral-800 truncate">{note.topic}</h4>
                                            <p className="text-xs text-neutral-500">
                                                {note.subject} • {note.isPublished ? <span className="text-green-600 font-bold">Published</span> : 'Draft'}
                                            </p>
                                        </div>
                                        {!note.isPublished && (
                                            <button
                                                onClick={() => publishNote(note.id)}
                                                className="text-xs bg-black text-white px-3 py-1.5 rounded-lg hover:bg-neutral-800 flex-shrink-0"
                                            >
                                                Publish
                                            </button>
                                        )}
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>

                {/* Right: Editable Preview / Manual Editor */}
                <div className="bg-neutral-50 border border-neutral-200 rounded-2xl p-6 sm:p-8 min-h-[580px] flex flex-col">
                    {!editorOpen ? (
                        <div className="m-auto text-center text-neutral-400 max-w-xs">
                            <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl">
                                <FaMagic />
                            </div>
                            <p className="text-sm font-medium text-neutral-600">
                                Enter a topic and click <strong>Generate with AI</strong> or <strong>Write Manually</strong> to compose and publish study notes.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-5 flex-1 flex flex-col">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-3">
                                <div>
                                    <span className="text-xs font-bold text-indigo-600 tracking-wider uppercase">
                                        {subject || 'Subject'} • {level === 'btech' ? 'B.Tech' : 'Diploma'}
                                    </span>
                                    <h2 className="text-xl font-bold text-neutral-900 mt-0.5">{topic || 'Untitled Note'}</h2>
                                </div>
                                {isAiGenerated && (
                                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                        <FaRobot /> AI-generated – review before sharing
                                    </span>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 mb-1.5">
                                    Summary / Explanation
                                </label>
                                <textarea
                                    rows={4}
                                    className="w-full p-3 bg-white border border-neutral-200 rounded-xl text-sm text-neutral-800 outline-none focus:ring-2 focus:ring-indigo-500/20"
                                    placeholder="Write or edit the topic summary..."
                                    value={summary}
                                    onChange={(e) => setSummary(e.target.value)}
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 mb-1.5">
                                    Key Points <span className="font-normal text-neutral-400">(one per line)</span>
                                </label>
                                <textarea
                                    rows={5}
                                    className="w-full p-3 bg-white border border-neutral-200 rounded-xl text-sm text-neutral-800 outline-none focus:ring-2 focus:ring-indigo-500/20"
                                    placeholder="Key point 1&#10;Key point 2"
                                    value={pointsText}
                                    onChange={(e) => setPointsText(e.target.value)}
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-neutral-500 mb-1.5">
                                    Practice / Quiz Questions <span className="font-normal text-neutral-400">(one per line)</span>
                                </label>
                                <textarea
                                    rows={4}
                                    className="w-full p-3 bg-white border border-neutral-200 rounded-xl text-sm text-neutral-800 outline-none focus:ring-2 focus:ring-indigo-500/20"
                                    placeholder="Question 1&#10;Question 2"
                                    value={questionsText}
                                    onChange={(e) => setQuestionsText(e.target.value)}
                                />
                            </div>

                            <div className="pt-4 mt-auto border-t border-neutral-200 flex flex-col sm:flex-row gap-3">
                                <button
                                    type="button"
                                    onClick={() => handleSave(false)}
                                    className="flex-1 py-3 px-4 border border-neutral-300 bg-white text-neutral-800 rounded-xl font-semibold hover:bg-neutral-100 transition"
                                >
                                    Save as Draft
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleSave(true)}
                                    className="flex-1 py-3 px-4 bg-neutral-900 text-white rounded-xl font-bold hover:bg-black transition flex justify-center items-center gap-2"
                                >
                                    <FaCheckCircle /> Save as Note & Publish
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default TeacherNotes;
