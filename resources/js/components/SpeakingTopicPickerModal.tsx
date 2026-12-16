import React, { useEffect, useMemo, useState } from 'react';
import {
    ArrowLeft,
    BookOpen,
    Check,
    ChevronDown,
    ChevronRight,
    ChevronUp,
    Lightbulb,
    MessageSquare,
    Mic,
    Search,
    Sparkles,
    Star,
    X,
} from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';

export interface TopicQuestion {
    q: string;
    hints: string[];
    sample_answer: string;
}

export interface TopicVocabItem {
    phrase: string;
    meaning: string;
}

export interface SpeakingTopicItem {
    id: string;
    part?: 'part1' | 'part2' | 'part3' | 'general';
    category: string;
    category_key: string;
    title_key: string;
    default_title: string;
    prompt_key: string;
    default_prompt: string;
    bullets_keys: string[];
    default_bullets: string[];
    is_challenge?: boolean;
    challenge_bonus_xp?: number;
    tips?: string[];
    vocabulary?: TopicVocabItem[];
    questions?: TopicQuestion[];
}

type HubSection = 'part1' | 'part2' | 'part3' | 'bookmarks';

const BOOKMARKS_STORAGE_KEY = 'convomate_speaking_topic_bookmarks_v1';

const PART_STYLES: Record<
    'part1' | 'part2' | 'part3' | 'general',
    {
        color: string;
        badgeBg: string;
        badgeText: string;
        label: string;
        subtitle: string;
    }
> = {
    part1: {
        color: '#8ED33C',
        badgeBg: 'bg-[#8ED33C]/15',
        badgeText: 'text-[#4B7A14] dark:text-[#A9E85B]',
        label: 'IELTS Part 1',
        subtitle: 'Introduction & Interview',
    },
    part2: {
        color: '#61C2E4',
        badgeBg: 'bg-[#61C2E4]/15',
        badgeText: 'text-[#18769A] dark:text-[#7FD3F0]',
        label: 'IELTS Part 2',
        subtitle: 'Cue Card (1–2 min talk)',
    },
    part3: {
        color: '#F59B38',
        badgeBg: 'bg-[#F59B38]/15',
        badgeText: 'text-[#A85A0B] dark:text-[#FFBA6B]',
        label: 'IELTS Part 3',
        subtitle: 'Two-Way Discussion',
    },
    general: {
        color: '#1E2A5A',
        badgeBg: 'bg-[#1E2A5A]/10 dark:bg-[#F7DE8B]/15',
        badgeText: 'text-[#1E2A5A] dark:text-[#F7DE8B]',
        label: 'Free Talk',
        subtitle: 'Casual Conversation',
    },
};

export function resolveTopicText(
    key: string | undefined,
    fallback: string,
    t: (k: string) => string,
): string {
    if (!key) return fallback;
    return t(key) || fallback;
}

export function resolveTopicPart(topic: SpeakingTopicItem): 'part1' | 'part2' | 'part3' | 'general' {
    if (topic.part) return topic.part;
    if (topic.category === 'ielts_part1') return 'part1';
    if (topic.category === 'ielts_part2' || topic.category === 'career') return 'part2';
    if (topic.category === 'ielts_part3') return 'part3';
    return 'general';
}

export function TopicAssistantContent({
    topic,
    compact = false,
}: {
    topic: SpeakingTopicItem;
    compact?: boolean;
}) {
    const { t } = useTranslation();
    const [openHints, setOpenHints] = useState<Record<number, boolean>>({});
    const [openAnswers, setOpenAnswers] = useState<Record<number, boolean>>({});
    const [showVocab, setShowVocab] = useState<boolean>(!compact);

    useEffect(() => {
        setOpenHints({});
        setOpenAnswers({});
        setShowVocab(!compact);
    }, [topic.id, compact]);

    const questions = topic.questions ?? [];
    const vocabulary = topic.vocabulary ?? [];
    const tips = topic.tips ?? [];

    return (
        <div className="space-y-3.5">
            {/* Prompt overview */}
            <p className="text-xs leading-relaxed font-medium text-[#22284A] dark:text-slate-200">
                {resolveTopicText(topic.prompt_key, topic.default_prompt, t)}
            </p>

            {/* Quick Speaking Tips */}
            {tips.length > 0 && (
                <div className="rounded-2xl border border-amber-200/80 bg-amber-50/70 p-3 dark:border-amber-500/20 dark:bg-amber-500/10">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-amber-900 uppercase dark:text-amber-300">
                        <Lightbulb className="h-3.5 w-3.5" />
                        <span>{t('topics.speaking_tips') || 'Speaking Tips'}</span>
                    </div>
                    <ul className="space-y-1">
                        {tips.map((tip, idx) => (
                            <li
                                key={idx}
                                className="flex items-start gap-2 text-xs leading-relaxed text-amber-950/85 dark:text-amber-100/90"
                            >
                                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                                <span>{tip}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {/* Useful Vocabulary & Idioms */}
            {vocabulary.length > 0 && (
                <div className="rounded-2xl border border-[#E6E9F2] bg-white p-3 dark:border-white/10 dark:bg-white/5">
                    <button
                        type="button"
                        onClick={() => setShowVocab((v) => !v)}
                        className="flex w-full cursor-pointer items-center justify-between text-left"
                    >
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-[#1E2A5A] uppercase dark:text-[#F7DE8B]">
                            <BookOpen className="h-3.5 w-3.5" />
                            <span>
                                {t('topics.useful_vocab') || 'Useful Vocabulary & Idioms'} ({vocabulary.length})
                            </span>
                        </span>
                        {showVocab ? (
                            <ChevronUp className="h-3.5 w-3.5 text-[#6B7394]" />
                        ) : (
                            <ChevronDown className="h-3.5 w-3.5 text-[#6B7394]" />
                        )}
                    </button>
                    {showVocab && (
                        <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                            {vocabulary.map((item, idx) => (
                                <div
                                    key={idx}
                                    className="rounded-lg border border-[#EEF4FB] bg-[#FAFBFD] px-2.5 py-1.5 dark:border-white/10 dark:bg-white/5"
                                >
                                    <div className="text-xs font-bold text-[#1E2A5A] dark:text-[#F7DE8B]">
                                        {item.phrase}
                                    </div>
                                    <div className="text-[11px] text-[#5C6480] dark:text-slate-300">
                                        {item.meaning}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* Questions with Toggleable Hints & Band 8+ Sample Answers */}
            {questions.length > 0 ? (
                <div className="space-y-2.5">
                    <div className="text-[11px] font-extrabold tracking-wide text-[#6B7394] uppercase dark:text-[#A0A0B0]">
                        {t('topics.questions_and_answers') || 'Questions, Hints & Possible Answers'}
                    </div>
                    {questions.map((qItem, idx) => {
                        const hintsOpen = Boolean(openHints[idx]);
                        const answerOpen = Boolean(openAnswers[idx]);
                        return (
                            <div
                                key={idx}
                                className="rounded-2xl border border-[#E6E9F2] bg-white p-3.5 shadow-2xs dark:border-white/10 dark:bg-white/5"
                            >
                                <div className="flex items-start gap-2.5">
                                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1E2A5A] text-[10px] font-black text-[#F7DE8B] dark:bg-[#F7DE8B] dark:text-[#1E2A5A]">
                                        {idx + 1}
                                    </span>
                                    <p className="text-xs leading-relaxed font-bold text-[#1E2A5A] dark:text-white">
                                        {qItem.q}
                                    </p>
                                </div>

                                <div className="mt-2.5 flex flex-wrap gap-2 pl-7">
                                    {qItem.hints.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setOpenHints((prev) => ({
                                                    ...prev,
                                                    [idx]: !prev[idx],
                                                }))
                                            }
                                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                                                hintsOpen
                                                    ? 'border-amber-400 bg-amber-50 text-amber-900 dark:border-amber-400/60 dark:bg-amber-400/15 dark:text-amber-200'
                                                    : 'border-[#E6E9F2] bg-[#FAFBFD] text-[#45464f] hover:border-amber-300 dark:border-white/10 dark:bg-white/5 dark:text-slate-300'
                                            }`}
                                        >
                                            <Lightbulb className="h-3 w-3 text-amber-500" />
                                            <span>{t('topics.hints_btn') || 'Hints & Ideas'}</span>
                                        </button>
                                    )}
                                    {qItem.sample_answer && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setOpenAnswers((prev) => ({
                                                    ...prev,
                                                    [idx]: !prev[idx],
                                                }))
                                            }
                                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                                                answerOpen
                                                    ? 'border-emerald-400 bg-emerald-50 text-emerald-900 dark:border-emerald-400/60 dark:bg-emerald-400/15 dark:text-emerald-200'
                                                    : 'border-[#E6E9F2] bg-[#FAFBFD] text-[#45464f] hover:border-emerald-300 dark:border-white/10 dark:bg-white/5 dark:text-slate-300'
                                            }`}
                                        >
                                            <Sparkles className="h-3 w-3 text-emerald-500" />
                                            <span>{t('topics.sample_answer_btn') || 'Possible Answer'}</span>
                                        </button>
                                    )}
                                </div>

                                {hintsOpen && qItem.hints.length > 0 && (
                                    <div className="mt-2.5 ml-7 rounded-2xl border border-amber-200/70 bg-amber-50/60 p-3 dark:border-amber-500/20 dark:bg-amber-500/10">
                                        <ul className="space-y-1">
                                            {qItem.hints.map((hint, hIdx) => (
                                                <li
                                                    key={hIdx}
                                                    className="flex items-start gap-2 text-[11px] leading-relaxed text-amber-950/90 dark:text-amber-100"
                                                >
                                                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                                                    <span>{hint}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}

                                {answerOpen && qItem.sample_answer && (
                                    <div className="mt-2.5 ml-7 rounded-2xl border border-emerald-200/80 bg-emerald-50/60 p-3 dark:border-emerald-500/20 dark:bg-emerald-500/10">
                                        <div className="mb-1 text-[10px] font-black tracking-wider text-emerald-700 uppercase dark:text-emerald-300">
                                            {t('topics.band8_sample') || 'Band 8+ Possible Answer'}
                                        </div>
                                        <p className="text-xs leading-relaxed text-emerald-950 dark:text-emerald-100">
                                            &ldquo;{qItem.sample_answer}&rdquo;
                                        </p>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="space-y-1.5 pt-1">
                    <span className="text-[10px] font-black tracking-wider text-[#6B7394] uppercase dark:text-[#A0A0B0]">
                        {t('speaking.talking_points') || 'Discussion Ideas'}
                    </span>
                    <ul className="space-y-1.5">
                        {(topic.bullets_keys?.length
                            ? topic.bullets_keys.map((bKey, idx) =>
                                  resolveTopicText(bKey, topic.default_bullets?.[idx] ?? '', t),
                              )
                            : (topic.default_bullets ?? [])
                        ).map((bulletText, idx) => (
                            <li
                                key={idx}
                                className="flex items-start gap-2 text-xs text-[#45464f] dark:text-slate-300"
                            >
                                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#1E2A5A] dark:bg-[#F7DE8B]" />
                                <span>{bulletText}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
}

interface SpeakingTopicPickerModalProps {
    open: boolean;
    topics: SpeakingTopicItem[];
    selectedTopicKey: string;
    onSelect: (topicId: string) => void;
    onClose: () => void;
}

export default function SpeakingTopicPickerModal({
    open,
    topics,
    selectedTopicKey,
    onSelect,
    onClose,
}: SpeakingTopicPickerModalProps) {
    const { t } = useTranslation();
    const [activeSection, setActiveSection] = useState<HubSection | null>(null);
    const [previewTopicId, setPreviewTopicId] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [bookmarks, setBookmarks] = useState<string[]>(() => {
        if (typeof window === 'undefined') return [];
        try {
            const raw = window.localStorage.getItem(BOOKMARKS_STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed.map(String) : [];
        } catch {
            return [];
        }
    });

    useEffect(() => {
        if (!open) {
            setActiveSection(null);
            setPreviewTopicId(null);
            setSearchQuery('');
        }
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [open, onClose]);

    const toggleBookmark = (topicId: string, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        setBookmarks((prev) => {
            const next = prev.includes(topicId)
                ? prev.filter((id) => id !== topicId)
                : [...prev, topicId];
            try {
                window.localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(next));
            } catch {
                // Ignore storage quota errors
            }
            return next;
        });
    };

    const groupedCounts = useMemo(() => {
        const counts = { part1: 0, part2: 0, part3: 0, bookmarks: 0 };
        for (const item of topics) {
            const part = resolveTopicPart(item);
            if (part === 'part1') counts.part1 += 1;
            else if (part === 'part2') counts.part2 += 1;
            else if (part === 'part3') counts.part3 += 1;
            if (bookmarks.includes(item.id)) counts.bookmarks += 1;
        }
        return counts;
    }, [topics, bookmarks]);

    const sectionTopics = useMemo(() => {
        if (!activeSection) return [];
        const base =
            activeSection === 'bookmarks'
                ? topics.filter((item) => bookmarks.includes(item.id))
                : topics.filter((item) => resolveTopicPart(item) === activeSection);

        const q = searchQuery.trim().toLowerCase();
        if (!q) return base;
        return base.filter((item) => {
            const title = resolveTopicText(item.title_key, item.default_title, t).toLowerCase();
            const prompt = resolveTopicText(item.prompt_key, item.default_prompt, t).toLowerCase();
            const questionMatch = (item.questions ?? []).some((qq) =>
                qq.q.toLowerCase().includes(q),
            );
            return title.includes(q) || prompt.includes(q) || questionMatch;
        });
    }, [activeSection, topics, bookmarks, searchQuery, t]);

    const previewTopic = useMemo(
        () => (previewTopicId ? topics.find((item) => item.id === previewTopicId) || null : null),
        [previewTopicId, topics],
    );

    const freeTalkTopic = useMemo(
        () => topics.find((item) => item.id === 'free_talk') || null,
        [topics],
    );

    if (!open) return null;

    const handleBack = () => {
        if (previewTopic) {
            setPreviewTopicId(null);
        } else if (activeSection) {
            setActiveSection(null);
            setSearchQuery('');
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs duration-200 animate-in fade-in sm:p-4"
            onClick={onClose}
        >
            <div
                className="relative flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-[#E6E9F2] bg-white shadow-2xl dark:border-white/10 dark:bg-[#12131e]"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Iconic IELTS Assistant Multi-Color Accent Top Bar */}
                <div className="grid h-1.5 w-full shrink-0 grid-cols-6">
                    <div className="bg-[#C8E03B]" />
                    <div className="bg-[#F263A7]" />
                    <div className="bg-[#7C73E6]" />
                    <div className="bg-[#2A7CC7]" />
                    <div className="bg-[#66C4E8]" />
                    <div className="bg-[#F4DF4E]" />
                </div>

                {/* Modal Header */}
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E6E9F2] px-5 py-4 dark:border-white/10">
                    <div className="flex min-w-0 items-center gap-2.5">
                        {(activeSection || previewTopic) && (
                            <button
                                type="button"
                                onClick={handleBack}
                                aria-label="Back"
                                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#E6E9F2] text-[#1E2A5A] transition hover:bg-[#EEF4FB] dark:border-white/10 dark:text-white dark:hover:bg-white/10"
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </button>
                        )}
                        <div className="min-w-0">
                            <h3 className="truncate text-base font-black text-[#1E2A5A] sm:text-lg dark:text-white">
                                {previewTopic
                                    ? resolveTopicText(previewTopic.title_key, previewTopic.default_title, t)
                                    : activeSection === 'part1'
                                      ? 'IELTS Speaking — Part 1'
                                      : activeSection === 'part2'
                                        ? 'IELTS Speaking — Part 2'
                                        : activeSection === 'part3'
                                          ? 'IELTS Speaking — Part 3'
                                          : activeSection === 'bookmarks'
                                            ? t('topics.bookmarks_title') || 'Bookmarked Topics'
                                            : t('topics.choose_topic') || 'Choose Speaking Topic'}
                            </h3>
                            <p className="truncate text-xs text-[#6B7394] dark:text-[#A0A0B0]">
                                {previewTopic
                                    ? t('topics.detail_subtitle') || 'Questions, speaking hints & Band 8+ answers'
                                    : activeSection
                                      ? t('topics.tap_topic_hint') || 'Tap a topic to view questions, hints & sample answers'
                                      : t('topics.hub_subtitle') || 'IELTS Speaking Part 1–3, bookmarks & free talk'}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Close"
                        className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#6B7394] transition hover:bg-[#EEF4FB] hover:text-[#1E2A5A] dark:hover:bg-white/10 dark:hover:text-white"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {/* Scrollable Body */}
                <div className="flex-1 overflow-y-auto px-5 py-5">
                    {/* VIEW 1: 2x2 IELTS Speaking Assistant Hub */}
                    {!activeSection && !previewTopic && (
                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
                                {/* PART 1 — Lime Green Split Tile */}
                                <button
                                    type="button"
                                    onClick={() => setActiveSection('part1')}
                                    className="group relative grid aspect-[1.06/1] w-full cursor-pointer grid-cols-2 overflow-hidden rounded-2xl border border-[#E6E9F2] bg-[#F7F9FC] shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8ED33C] dark:border-white/10 dark:bg-white/5"
                                >
                                    <div className="flex flex-col items-center justify-center gap-1.5 p-3">
                                        <Mic className="h-11 w-11 text-[#8ED33C] transition-transform duration-150 group-hover:scale-105 sm:h-12 sm:w-12" strokeWidth={2.2} />
                                        <span className="text-[11px] font-bold text-[#6B7394] tabular-nums dark:text-slate-300">
                                            {groupedCounts.part1} {t('topics.topics_count_word') || 'topics'}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-center bg-[#8ED33C] text-white">
                                        <span className="text-5xl font-black tracking-tight sm:text-6xl">1</span>
                                    </div>
                                </button>

                                {/* PART 2 — Sky Blue Split Tile */}
                                <button
                                    type="button"
                                    onClick={() => setActiveSection('part2')}
                                    className="group relative grid aspect-[1.06/1] w-full cursor-pointer grid-cols-2 overflow-hidden rounded-2xl border border-[#E6E9F2] bg-[#F7F9FC] shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#61C2E4] dark:border-white/10 dark:bg-white/5"
                                >
                                    <div className="flex flex-col items-center justify-center gap-1.5 p-3">
                                        <Mic className="h-11 w-11 text-[#61C2E4] transition-transform duration-150 group-hover:scale-105 sm:h-12 sm:w-12" strokeWidth={2.2} />
                                        <span className="text-[11px] font-bold text-[#6B7394] tabular-nums dark:text-slate-300">
                                            {groupedCounts.part2} {t('topics.topics_count_word') || 'topics'}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-center bg-[#61C2E4] text-white">
                                        <span className="text-5xl font-black tracking-tight sm:text-6xl">2</span>
                                    </div>
                                </button>

                                {/* PART 3 — Warm Orange Split Tile */}
                                <button
                                    type="button"
                                    onClick={() => setActiveSection('part3')}
                                    className="group relative grid aspect-[1.06/1] w-full cursor-pointer grid-cols-2 overflow-hidden rounded-2xl border border-[#E6E9F2] bg-[#F7F9FC] shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59B38] dark:border-white/10 dark:bg-white/5"
                                >
                                    <div className="flex flex-col items-center justify-center gap-1.5 p-3">
                                        <Mic className="h-11 w-11 text-[#F59B38] transition-transform duration-150 group-hover:scale-105 sm:h-12 sm:w-12" strokeWidth={2.2} />
                                        <span className="text-[11px] font-bold text-[#6B7394] tabular-nums dark:text-slate-300">
                                            {groupedCounts.part3} {t('topics.topics_count_word') || 'topics'}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-center bg-[#F59B38] text-white">
                                        <span className="text-5xl font-black tracking-tight sm:text-6xl">3</span>
                                    </div>
                                </button>

                                {/* BOOKMARKS — Pink Star Tile */}
                                <button
                                    type="button"
                                    onClick={() => setActiveSection('bookmarks')}
                                    className="group relative flex aspect-[1.06/1] w-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-[#E6E9F2] bg-[#F7F9FC] shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F74E9E] dark:border-white/10 dark:bg-white/5"
                                >
                                    <div className="flex flex-[1.55] w-full items-center justify-center bg-[#F74E9E] text-white">
                                        <Star className="h-12 w-12 fill-white text-white transition-transform duration-150 group-hover:scale-110 sm:h-14 sm:w-14" />
                                    </div>
                                    <div className="flex flex-1 w-full items-center justify-center gap-1.5 px-2">
                                        <span className="text-sm font-bold tracking-tight text-[#3A3E52] sm:text-base dark:text-slate-100">
                                            {t('topics.bookmarks_tile') || 'bookmarks'}
                                        </span>
                                        {groupedCounts.bookmarks > 0 && (
                                            <span className="rounded-full bg-[#F74E9E]/15 px-1.5 py-0.5 text-[10px] font-black text-[#D62A7C] tabular-nums dark:text-[#FF8EC4]">
                                                {groupedCounts.bookmarks}
                                            </span>
                                        )}
                                    </div>
                                </button>
                            </div>

                            {/* Quick Free Talk Option */}
                            {freeTalkTopic && (
                                <div
                                    onClick={() => setPreviewTopicId(freeTalkTopic.id)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            setPreviewTopicId(freeTalkTopic.id);
                                        }
                                    }}
                                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                                        selectedTopicKey === freeTalkTopic.id
                                            ? 'border-[#1E2A5A] bg-[#EEF4FB]/70 dark:border-[#F7DE8B] dark:bg-white/10'
                                            : 'border-[#E6E9F2] bg-[#FAFBFD] hover:border-[#A9C6E8] dark:border-white/10 dark:bg-white/5'
                                    }`}
                                >
                                    <div className="flex min-w-0 items-center gap-3">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1E2A5A] text-[#F7DE8B] dark:bg-[#F7DE8B] dark:text-[#1E2A5A]">
                                            <MessageSquare className="h-5 w-5" />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="truncate text-sm font-extrabold text-[#1E2A5A] dark:text-white">
                                                {resolveTopicText(freeTalkTopic.title_key, freeTalkTopic.default_title, t)}
                                            </div>
                                            <div className="truncate text-[11px] text-[#6B7394] dark:text-[#A0A0B0]">
                                                {t('topics.free_talk_short') || 'Casual icebreakers, hints & sample answers'}
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                        {selectedTopicKey === freeTalkTopic.id && (
                                            <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#1E2A5A] text-white dark:bg-[#F7DE8B] dark:text-[#1E2A5A]">
                                                <Check className="h-3.5 w-3.5" />
                                            </span>
                                        )}
                                        <ChevronRight className="h-4 w-4 text-[#6B7394]" />
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* VIEW 2: Topic List inside Part 1 / Part 2 / Part 3 / Bookmarks */}
                    {activeSection && !previewTopic && (
                        <div className="space-y-3.5">
                            <div className="relative">
                                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6B7394]" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder={t('topics.search_placeholder') || 'Search topics or questions...'}
                                    className="w-full rounded-xl border border-[#E6E9F2] bg-[#FAFBFD] py-2 pr-8 pl-9 text-xs font-medium text-[#1E2A5A] placeholder:text-[#6B7394] focus:border-[#1E2A5A] focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-white"
                                />
                                {searchQuery && (
                                    <button
                                        type="button"
                                        onClick={() => setSearchQuery('')}
                                        className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#6B7394] hover:text-[#1E2A5A]"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>

                            {sectionTopics.length === 0 ? (
                                <div className="rounded-2xl border border-dashed border-[#D5DCEB] bg-[#FAFBFD] p-8 text-center dark:border-white/15 dark:bg-white/5">
                                    <Star className="mx-auto mb-2 h-8 w-8 text-[#F74E9E]/60" />
                                    <p className="text-sm font-bold text-[#1E2A5A] dark:text-white">
                                        {activeSection === 'bookmarks'
                                            ? t('topics.no_bookmarks_title') || 'No bookmarked topics yet'
                                            : t('topics.no_results_title') || 'No matching topics'}
                                    </p>
                                    <p className="mt-1 text-xs text-[#6B7394] dark:text-[#A0A0B0]">
                                        {activeSection === 'bookmarks'
                                            ? t('topics.no_bookmarks_desc') || 'Tap the star icon on any Part 1, 2, or 3 topic to save it here for quick practice.'
                                            : t('topics.no_results_desc') || 'Try a different keyword.'}
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-2.5">
                                    {sectionTopics.map((item) => {
                                        const isSelected = item.id === selectedTopicKey;
                                        const isBookmarked = bookmarks.includes(item.id);
                                        const partKey = resolveTopicPart(item);
                                        const style = PART_STYLES[partKey];
                                        const qCount = item.questions?.length ?? 0;

                                        return (
                                            <div
                                                key={item.id}
                                                onClick={() => setPreviewTopicId(item.id)}
                                                role="button"
                                                tabIndex={0}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' || e.key === ' ') {
                                                        e.preventDefault();
                                                        setPreviewTopicId(item.id);
                                                    }
                                                }}
                                                className={`group flex cursor-pointer items-start justify-between gap-3 rounded-2xl border p-4 transition-all ${
                                                    isSelected
                                                        ? 'border-[#1E2A5A] bg-[#EEF4FB]/60 shadow-xs dark:border-[#F7DE8B] dark:bg-white/10'
                                                        : 'border-[#E6E9F2] bg-white hover:border-[#A9C6E8] dark:border-white/10 dark:bg-white/5 dark:hover:border-white/20'
                                                }`}
                                            >
                                                <div className="min-w-0 flex-1 space-y-1.5">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span
                                                            className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${style.badgeBg} ${style.badgeText}`}
                                                        >
                                                            {style.label}
                                                        </span>
                                                        {item.is_challenge && (
                                                            <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-2 py-0.5 text-[10px] font-black tracking-wider text-white uppercase">
                                                                🔥 {t('topics.challenge_badge') || 'Weekly Challenge (+25 XP)'}
                                                            </span>
                                                        )}
                                                        {qCount > 0 && (
                                                            <span className="text-[11px] font-semibold text-[#6B7394] tabular-nums dark:text-[#A0A0B0]">
                                                                · {qCount} Q &amp; {t('topics.hints_short') || 'Hints'}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <h4 className="text-sm font-extrabold text-[#1E2A5A] dark:text-white">
                                                        {resolveTopicText(item.title_key, item.default_title, t)}
                                                    </h4>
                                                    <p className="line-clamp-2 text-xs text-[#6B7394] dark:text-[#A0A0B0]">
                                                        {resolveTopicText(item.prompt_key, item.default_prompt, t)}
                                                    </p>
                                                </div>

                                                <div className="flex shrink-0 flex-col items-end gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => toggleBookmark(item.id, e)}
                                                        aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark topic'}
                                                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#E6E9F2] bg-white transition hover:border-[#F74E9E] dark:border-white/10 dark:bg-white/5"
                                                    >
                                                        <Star
                                                            className={`h-4 w-4 ${
                                                                isBookmarked
                                                                    ? 'fill-[#F74E9E] text-[#F74E9E]'
                                                                    : 'text-[#9CA3AF]'
                                                            }`}
                                                        />
                                                    </button>
                                                    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#1E2A5A] group-hover:underline dark:text-[#F7DE8B]">
                                                        <span>{t('topics.open_topic') || 'Open'}</span>
                                                        <ChevronRight className="h-3.5 w-3.5" />
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* VIEW 3: Topic Detail (Questions, Hints, Vocabulary & Band 8+ Sample Answers) */}
                    {previewTopic && (
                        <TopicAssistantContent topic={previewTopic} />
                    )}
                </div>

                {/* Sticky Footer CTA when previewing a topic */}
                {previewTopic && (
                    <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[#E6E9F2] bg-[#FAFBFD] px-5 py-3.5 dark:border-white/10 dark:bg-[#161826]">
                        <button
                            type="button"
                            onClick={(e) => toggleBookmark(previewTopic.id, e)}
                            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                                bookmarks.includes(previewTopic.id)
                                    ? 'border-[#F74E9E] bg-[#F74E9E]/10 text-[#D62A7C] dark:text-[#FF8EC4]'
                                    : 'border-[#E6E9F2] bg-white text-[#45464f] hover:border-[#F74E9E] dark:border-white/10 dark:bg-white/5 dark:text-slate-200'
                            }`}
                        >
                            <Star
                                className={`h-4 w-4 ${
                                    bookmarks.includes(previewTopic.id)
                                        ? 'fill-[#F74E9E] text-[#F74E9E]'
                                        : 'text-[#9CA3AF]'
                                }`}
                            />
                            <span>
                                {bookmarks.includes(previewTopic.id)
                                    ? t('topics.bookmarked') || 'Saved'
                                    : t('topics.bookmark_btn') || 'Bookmark'}
                            </span>
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                onSelect(previewTopic.id);
                                onClose();
                            }}
                            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#1E2A5A] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-[#152047] active:scale-[0.98] dark:bg-[#F7DE8B] dark:text-[#1E2A5A]"
                        >
                            <Check className="h-4 w-4" />
                            <span>{t('topics.use_this_topic') || 'Use This Topic'}</span>
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
