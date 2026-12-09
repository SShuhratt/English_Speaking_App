import React from 'react';
import { Form, Head, Link, router, usePage } from '@inertiajs/react';
import {
    Trash2,
    FileText,
    ExternalLink,
    Award,
    Plus,
    Lock,
    Upload,
    Play,
    Crown,
    Building2,
} from 'lucide-react';
import { toast } from 'sonner';
import ProfileController from '@/actions/App/Http/Controllers/Settings/ProfileController';
import { applyCode } from '@/actions/App/Http/Controllers/PartnerAttributionController';
import {
    purchaseRetail,
    redeemCode,
    uploadReceipt,
} from '@/actions/App/Http/Controllers/PartnerPassController';
import DeleteUser from '@/components/delete-user';
import GoogleCalendarSettingsCard from '@/components/settings/GoogleCalendarSettingsCard';
import LearningCenterField, {
    type LearningCenterChoice,
    type LearningCenterOption,
} from '@/components/settings/LearningCenterField';
import TelegramSettingsCard from '@/components/settings/TelegramSettingsCard';
import InputError from '@/components/input-error';
import { edit } from '@/routes/profile';
import { send } from '@/routes/verification';
import type { Auth } from '@/types';
import { useTranslation } from '@/hooks/use-translation';
import {
    CertificateInputCard,
    CertificateData,
} from '@/components/certificates/CertificateInputCard';
import { CertificatePreviewModal } from '@/components/certificates/CertificatePreviewModal';
import { getDefaultLanguageForExam, validateCertificateScores } from '@/config/certificates';

export const COUNTRY_OPTIONS = [
    { code: 'UZ', flag: '🇺🇿', nameKey: 'countries.uz', defaultName: 'Uzbekistan' },
    { code: 'KZ', flag: '🇰🇿', nameKey: 'countries.kz', defaultName: 'Kazakhstan' },
    { code: 'KG', flag: '🇰🇬', nameKey: 'countries.kg', defaultName: 'Kyrgyzstan' },
    { code: 'TJ', flag: '🇹🇯', nameKey: 'countries.tj', defaultName: 'Tajikistan' },
    { code: 'TM', flag: '🇹🇲', nameKey: 'countries.tm', defaultName: 'Turkmenistan' },
    { code: 'TR', flag: '🇹🇷', nameKey: 'countries.tr', defaultName: 'Turkey' },
    { code: 'GB', flag: '🇬🇧', nameKey: 'countries.gb', defaultName: 'United Kingdom' },
    { code: 'US', flag: '🇺🇸', nameKey: 'countries.us', defaultName: 'United States' },
    { code: 'CA', flag: '🇨🇦', nameKey: 'countries.ca', defaultName: 'Canada' },
    { code: 'AU', flag: '🇦🇺', nameKey: 'countries.au', defaultName: 'Australia' },
    { code: 'DE', flag: '🇩🇪', nameKey: 'countries.de', defaultName: 'Germany' },
    { code: 'FR', flag: '🇫🇷', nameKey: 'countries.fr', defaultName: 'France' },
    { code: 'KR', flag: '🇰🇷', nameKey: 'countries.kr', defaultName: 'South Korea' },
    { code: 'JP', flag: '🇯🇵', nameKey: 'countries.jp', defaultName: 'Japan' },
    { code: 'CN', flag: '🇨🇳', nameKey: 'countries.cn', defaultName: 'China' },
    { code: 'IN', flag: '🇮🇳', nameKey: 'countries.in', defaultName: 'India' },
    { code: 'AE', flag: '🇦🇪', nameKey: 'countries.ae', defaultName: 'United Arab Emirates' },
    { code: 'SA', flag: '🇸🇦', nameKey: 'countries.sa', defaultName: 'Saudi Arabia' },
    { code: 'RU', flag: '🇷🇺', nameKey: 'countries.ru', defaultName: 'Russian Federation' },
    { code: 'GL', flag: '🌐', nameKey: 'countries.gl', defaultName: 'Global Citizen' },
];

export const getSmartDefaultCountry = (existing?: string): string => {
    if (existing) return existing;
    if (typeof navigator !== 'undefined' && navigator.language) {
        const lang = navigator.language.toLowerCase();
        if (lang.includes('uz')) return 'UZ';
        if (lang.includes('ru')) return 'RU';
        if (lang.includes('en-us')) return 'US';
        if (lang.includes('en-gb')) return 'GB';
        if (lang.includes('tr')) return 'TR';
        if (lang.includes('kz')) return 'KZ';
    }
    return 'UZ';
};

type PageProps = {
    auth: Auth & {
        user: {
            role: 'teacher' | 'pupil';
            avatar?: string;
            gender?: string;
            learning_center_id?: string | null;
            learning_center_status?: string | null;
            other_learning_center_name?: string | null;
            is_learning_center_locked?: boolean;
            learning_center?: {
                id: string;
                name: string;
                partner_code?: string;
            } | null;
            teacher_profile?: {
                is_verified?: boolean;
                age?: number;
                phone_number?: string;
                experience_years?: string;
                workplace?: string;
                overall_level?: string;
                speaking_band?: number;
                country_code?: string;
                city?: string;
                certificates?:
                    | Array<{
                          title: string;
                          file_url: string;
                          file_name?: string;
                          status?: string;
                      }>
                    | string[];
                labels?: string[];
                headline?: string;
                bio?: string;
                intro_video_url?: string;
                price?: number;
                accepts_institutional_vouchers?: boolean;
            };
            pupil_profile?: {
                age?: number;
                phone_number?: string;
                level?: string;
                country_code?: string;
                city?: string;
                certificates?:
                    | Array<{
                          title: string;
                          file_url: string;
                          file_name?: string;
                          status?: string;
                      }>
                    | string[];
                headline?: string;
                bio?: string;
                target_overall_band?: string | number;
                target_speaking_band?: string | number;
                labels?: string[];
            };
            availabilities?: Array<{
                day_of_week: string;
                start_time: string;
                end_time: string;
            }>;
        };
    };
};

export default function Profile({
    mustVerifyEmail,
    status,
    activePartnerPass,
    pendingPartnerPass,
    p2pQuota,
    partnerPassPricing,
    learningCenters = [],
}: {
    mustVerifyEmail: boolean;
    status?: string;
    activePartnerPass?: any;
    pendingPartnerPass?: any;
    p2pQuota?: {
        tier?: string;
        unlimited?: boolean;
        daily_limit_minutes?: number | null;
        remaining_minutes?: number | null;
        partner_name?: string | null;
    } | null;
    partnerPassPricing?: {
        partner_pass_b2c_price_uzs: number;
        partner_pass_default_days: number;
    };
    learningCenters?: LearningCenterOption[];
}) {
    const pageProps = usePage<PageProps & { integrations?: { writing_mentor_enabled?: boolean }; payment?: { card_number?: string } }>().props;
    const { auth } = pageProps;

    const initialLcChoice: LearningCenterChoice =
        auth.user.learning_center_status === 'verified' || auth.user.learning_center_status === 'self_reported'
            ? 'partner'
            : auth.user.learning_center_status === 'other'
              ? 'other'
              : auth.user.learning_center_status === 'none'
                ? 'none'
                : '';
    const [lcChoice, setLcChoice] = React.useState<LearningCenterChoice>(initialLcChoice);
    const [lcId, setLcId] = React.useState<string>(auth.user.learning_center_id || '');
    const [lcOtherName, setLcOtherName] = React.useState<string>(auth.user.other_learning_center_name || '');
    const { t, locale } = useTranslation();
    const [selectedCertForPreview, setSelectedCertForPreview] = React.useState<CertificateData | null>(null);
    const [partnerCodeInput, setPartnerCodeInput] = React.useState('');
    const [passCodeInput, setPassCodeInput] = React.useState('');
    const [receiptTextInput, setReceiptTextInput] = React.useState('');
    const [receiptFile, setReceiptFile] = React.useState<File | null>(null);

    const isImageFile = (url: string) => {
        const cleanUrl = url.split('?')[0];
        return /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(cleanUrl);
    };

    const isPdfFile = (url: string) => {
        const cleanUrl = url.split('?')[0];
        return /\.pdf$/i.test(cleanUrl);
    };

    // Helper to safely parse JSON or array values
    const safeParseArray = (raw: any): any[] => {
        if (!raw) return [];
        if (Array.isArray(raw)) return raw;
        if (typeof raw === 'string') {
            try {
                const parsed = JSON.parse(raw);
                return Array.isArray(parsed) ? parsed : [raw];
            } catch {
                return [raw];
            }
        }
        return [];
    };

    // --- Pupil specific logic ---
    const initialPupilCerts = React.useMemo(() => {
        const rawCerts = auth.user.pupil_profile?.certificates ?? [];
        return safeParseArray(rawCerts).map((c: any, index: number) => {
            if (typeof c === 'string') {
                const isUrl = c.startsWith('http') || c.startsWith('/storage');
                return {
                    id: index,
                    title: isUrl ? '' : c,
                    file_url: isUrl ? c : null,
                    file_name: isUrl
                        ? c.includes('/')
                            ? c.substring(c.lastIndexOf('/') + 1)
                            : c
                        : '',
                    status: 'verified',
                };
            }
            return {
                id: index,
                title: String(c?.title ?? ''),
                file_url: c?.file_url ? String(c.file_url) : null,
                file_name: String(c?.file_name ?? ''),
                status: String(c?.status ?? 'pending'),
            };
        });
    }, [auth.user]);

    const [pupilCerts, setPupilCerts] = React.useState(initialPupilCerts);

    const addPupilCertificate = () => {
        setPupilCerts((prev) => [
            ...prev,
            {
                id: Date.now(),
                title: '',
                file_url: null,
                file_name: '',
                status: 'pending',
            },
        ]);
    };

    const updatePupilCertTitle = (index: number, title: string) => {
        setPupilCerts((prev) => {
            const next = [...prev];
            next[index] = { ...next[index], title };
            return next;
        });
    };

    const handlePupilCertFileSelect = (
        index: number,
        e: React.ChangeEvent<HTMLInputElement>,
    ) => {
        const file = e.target.files?.[0];
        if (file) {
            setPupilCerts((prev) => {
                const next = [...prev];
                next[index] = {
                    ...next[index],
                    file_name: file.name,
                    file_url: URL.createObjectURL(file), // Temp preview
                    status: 'pending',
                };
                return next;
            });
        }
    };

    const removePupilCertificate = (index: number) => {
        setPupilCerts((prev) =>
            Array.isArray(prev) ? prev.filter((_, i) => i !== index) : [],
        );
    };

    const [pupilHeadline, setPupilHeadline] = React.useState(
        auth.user.pupil_profile?.headline ?? '',
    );
    const [pupilBio, setPupilBio] = React.useState(
        auth.user.pupil_profile?.bio ?? '',
    );
    const [pupilCountryCode, setPupilCountryCode] = React.useState(
        getSmartDefaultCountry(auth.user.pupil_profile?.country_code),
    );
    const [pupilCity, setPupilCity] = React.useState(
        auth.user.pupil_profile?.city ?? '',
    );
    const [targetOverallBand, setTargetOverallBand] = React.useState(
        auth.user.pupil_profile?.target_overall_band ?? '',
    );
    const [targetSpeakingBand, setTargetSpeakingBand] = React.useState(
        auth.user.pupil_profile?.target_speaking_band ?? '',
    );

    const initialPupilLabels = React.useMemo(() => {
        return safeParseArray(auth.user.pupil_profile?.labels).filter(
            (x): x is string => typeof x === 'string',
        );
    }, [auth.user]);
    const [pupilLabels, setPupilLabels] =
        React.useState<string[]>(initialPupilLabels);

    const togglePupilLabel = (val: string) => {
        setPupilLabels((prev) => {
            const safePrev = Array.isArray(prev) ? prev : [];
            return safePrev.includes(val)
                ? safePrev.filter((x) => x !== val)
                : [...safePrev, val];
        });
    };

    React.useEffect(() => {
        if (typeof window !== 'undefined' && window.location.hash === '#phone') {
            const timer = setTimeout(() => {
                const el = document.getElementById('phone');
                if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    const input = el.querySelector('input');
                    if (input) {
                        input.focus();
                    }
                }
            }, 100);
            return () => clearTimeout(timer);
        }
    }, []);

    // --- Teacher specific logic ---
    const initialTeacherCerts: CertificateData[] = React.useMemo(() => {
        const rawCerts = auth.user.teacher_profile?.certificates ?? [];
        const parsed = safeParseArray(rawCerts);

        const profileOverall = auth.user.teacher_profile?.overall_level
            ? String(auth.user.teacher_profile.overall_level).replace(
                  /[^0-9.]/g,
                  '',
              )
            : '';
        const profileSpeaking = auth.user.teacher_profile?.speaking_band
            ? String(auth.user.teacher_profile.speaking_band)
            : profileOverall;

        if (parsed.length === 0 && (profileOverall || profileSpeaking)) {
            return [
                {
                    id: 0,
                    isExisting: true,
                    type: 'ielts',
                    language: 'english',
                    custom_type_name: '',
                    title: 'IELTS (Academic / General)',
                    overall: profileOverall || profileSpeaking,
                    listening: profileOverall || profileSpeaking,
                    reading: profileOverall || profileSpeaking,
                    writing: profileOverall || profileSpeaking,
                    speaking: profileSpeaking || profileOverall,
                    file_url: null,
                    file_name: '',
                    status: 'verified',
                },
            ];
        }

        return parsed.map((c: any, index: number) => {
            if (typeof c === 'string') {
                const isUrl = c.startsWith('http') || c.startsWith('/storage');
                return {
                    id: index,
                    isExisting: true,
                    type: 'ielts',
                    language: 'english',
                    custom_type_name: '',
                    title: isUrl ? 'IELTS (Academic / General)' : c,
                    overall: profileOverall || profileSpeaking,
                    listening: profileOverall || profileSpeaking,
                    reading: profileOverall || profileSpeaking,
                    writing: profileOverall || profileSpeaking,
                    speaking: profileSpeaking || profileOverall,
                    file_url: isUrl ? c : null,
                    file_name: isUrl
                        ? c.includes('/')
                            ? c.substring(c.lastIndexOf('/') + 1)
                            : c
                        : '',
                    status: 'verified',
                };
            }

            const overallVal =
                String(c?.overall ?? '') || profileOverall || profileSpeaking;
            const speakingVal =
                String(c?.speaking ?? '') || profileSpeaking || overallVal;
            const certType = String(c?.type ?? 'ielts');
            const certLang = String(
                c?.language ?? (getDefaultLanguageForExam(certType) || 'english'),
            );

            return {
                id: index,
                isExisting: true,
                type: certType,
                language: certLang,
                custom_type_name: String(c?.custom_type_name ?? ''),
                custom_language: String(c?.custom_language ?? ''),
                title: String(c?.title ?? ''),
                overall: overallVal,
                listening: String(c?.listening ?? '') || overallVal,
                reading: String(c?.reading ?? '') || overallVal,
                writing: String(c?.writing ?? '') || overallVal,
                speaking: speakingVal,
                sub_scores:
                    c?.sub_scores && typeof c.sub_scores === 'object'
                        ? c.sub_scores
                        : {},
                file_url: c?.file_url ? String(c.file_url) : null,
                file_name: String(c?.file_name ?? ''),
                status: String(c?.status ?? 'pending'),
            };
        });
    }, [auth.user]);

    const [certs, setCerts] = React.useState<CertificateData[]>(initialTeacherCerts);

    React.useEffect(() => {
        setCerts(initialTeacherCerts);
    }, [initialTeacherCerts]);

    const hasCertScoreErrors = React.useMemo(() => {
        return certs.some((c) => !c.isExisting && Object.keys(validateCertificateScores(c, t)).length > 0);
    }, [certs, t]);

    const addCertificate = () => {
        setCerts((prev) => [
            ...prev,
            {
                id: Date.now(),
                isExisting: false, // New certificate: editable scores!
                type: 'ielts',
                language: 'english',
                custom_type_name: '',
                custom_language: '',
                title: 'IELTS (Academic / General)',
                overall: '',
                listening: '',
                reading: '',
                writing: '',
                speaking: '',
                sub_scores: {},
                file_url: null,
                file_name: '',
                status: 'pending',
            },
        ]);
    };

    const updateCertField = (index: number, field: string, value: string) => {
        setCerts((prev) => {
            const next = [...prev];
            next[index] = { ...next[index], [field]: value };
            return next;
        });
    };

    const updateCert = (index: number, updated: CertificateData) => {
        setCerts((prev) => {
            const next = [...prev];
            next[index] = { ...next[index], ...updated };
            return next;
        });
    };

    const handleCertFileSelect = (
        index: number,
        e: React.ChangeEvent<HTMLInputElement>,
    ) => {
        const file = e.target.files?.[0];
        if (file) {
            setCerts((prev) => {
                const next = [...prev];
                next[index] = {
                    ...next[index],
                    file_name: file.name,
                    file_url: URL.createObjectURL(file), // Temp preview
                    status: 'pending',
                };
                return next;
            });
        }
    };

    const removeCertificate = (index: number) => {
        setCerts((prev) => prev.filter((_, i) => i !== index));
    };

    // Avatar preview
    const [avatarPreview, setAvatarPreview] = React.useState(
        auth.user.avatar || '',
    );

    const handleAvatarSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setAvatarPreview(URL.createObjectURL(file));
        }
    };

    // Headline & Bio with char counts
    const [headline, setHeadline] = React.useState(
        auth.user.teacher_profile?.headline ?? '',
    );
    const [bio, setBio] = React.useState(auth.user.teacher_profile?.bio ?? '');
    const [countryCode, setCountryCode] = React.useState(
        getSmartDefaultCountry(auth.user.teacher_profile?.country_code),
    );
    const [city, setCity] = React.useState(
        auth.user.teacher_profile?.city ?? '',
    );

    // Video Upload Preview
    const [videoPreview, setVideoPreview] = React.useState(
        auth.user.teacher_profile?.intro_video_url || '',
    );
    const [videoFileName, setVideoFileName] = React.useState('');
    const [videoError, setVideoError] = React.useState<string | null>(null);
    const [deleteIntroVideo, setDeleteIntroVideo] = React.useState(false);
    const videoInputRef = React.useRef<HTMLInputElement>(null);

    React.useEffect(() => {
        if (!videoFileName) {
            setVideoPreview(auth.user.teacher_profile?.intro_video_url || '');
            setDeleteIntroVideo(false);
        }
    }, [auth.user.teacher_profile?.intro_video_url]);

    const handleVideoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        setVideoError(null);
        if (file) {
            // Check file size (100MB limit = 104,857,600 bytes)
            if (file.size > 100 * 1024 * 1024) {
                setVideoError(
                    `The selected video is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). The maximum allowed size is 100 MB.`,
                );
                if (videoInputRef.current) {
                    videoInputRef.current.value = '';
                }
                return;
            }

            const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
            setVideoFileName(`${file.name} (${sizeMb} MB)`);
            setVideoPreview(URL.createObjectURL(file));
            setDeleteIntroVideo(false);
        }
    };

    const handleRemoveVideo = () => {
        setVideoPreview('');
        setVideoFileName('');
        setVideoError(null);
        setDeleteIntroVideo(true);
        if (videoInputRef.current) {
            videoInputRef.current.value = '';
        }
    };

    // Focus / Labels
    const initialTeacherLabels = React.useMemo(() => {
        return safeParseArray(auth.user.teacher_profile?.labels).filter(
            (x): x is string => typeof x === 'string',
        );
    }, [auth.user]);
    const [labels, setLabels] = React.useState<string[]>(initialTeacherLabels);

    const toggleLabel = (val: string) => {
        setLabels((prev) => {
            const safePrev = Array.isArray(prev) ? prev : [];
            return safePrev.includes(val)
                ? safePrev.filter((x) => x !== val)
                : [...safePrev, val];
        });
    };

    // Hourly Rate
    const [price, setPrice] = React.useState(() => {
        const p = auth.user.teacher_profile?.price;
        if (p === null || p === undefined) {
            return '';
        }
        return String(p).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    });

    const formatPrice = (val: string) => {
        const clean = val.replace(/\D/g, '');
        return clean ? clean.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : '';
    };

    const getInitials = (name: string) => {
        return name
            .split(' ')
            .map((n) => n[0])
            .join('')
            .toUpperCase()
            .substring(0, 2);
    };

    return (
        <>
            <Head title={t('profile.title')} />

            {/* Mockup styles */}

            <h1 className="sr-only">{t('profile.title')}</h1>

            <div className="teacher-settings-container bg-[#FAFBFD] font-sans text-[#22284A] antialiased dark:bg-[#070e24] dark:text-gray-100">
                {/* Embed mockup style definitions cleanly */}
                <style
                    dangerouslySetInnerHTML={{
                        __html: `
                    .teacher-settings-container {
                        --butter: #F7DE8B;
                        --butter-deep: #F0CE5F;
                        --blue: #A9C6E8;
                        --blue-tint: #EEF4FB;
                        --navy: #1E2A5A;
                        --ink: #22284A;
                        --muted: #6B7394;
                        --line: #E6E9F2;
                        --white: #fff;
                        --radius: 22px;
                    }
                    .dark .teacher-settings-container {
                        --butter: #fae18e;
                        --butter-deep: #f0ce5f;
                        --blue: #a9c6e8;
                        --blue-tint: #0d1b3e;
                        --navy: #e2e8f0;
                        --ink: #f1f5f9;
                        --muted: #94a3b8;
                        --line: rgba(255, 255, 255, 0.1);
                        --white: #0d1b3e;
                    }
                    .teacher-settings-container h1, 
                    .teacher-settings-container h2, 
                    .teacher-settings-container h3,
                    .teacher-settings-container .bricolage-font {
                        font-family: 'Bricolage Grotesque', sans-serif !important;
                    }
                    .teacher-settings-container p,
                    .teacher-settings-container label,
                    .teacher-settings-container input,
                    .teacher-settings-container textarea,
                    .teacher-settings-container select,
                    .teacher-settings-container span,
                    .teacher-settings-container button {
                        font-family: 'Schibsted Grotesk', sans-serif !important;
                    }
                    .teacher-settings-container .hero {
                      background: var(--navy); border-radius: var(--radius); padding: 34px 34px 30px;
                      position: relative; overflow: hidden; margin-bottom: 26px;
                    }
                    .dark .teacher-settings-container .hero {
                      background: linear-gradient(135deg, #091334 0%, #0d1b3e 100%) !important;
                      border: 1px solid rgba(255, 255, 255, 0.08);
                    }
                    .teacher-settings-container .hero .eyebrow { color: var(--butter); font-size: 12px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
                    .teacher-settings-container .hero h1 { color: #fff; font-size: 34px; font-weight: 800; letter-spacing: -0.8px; margin-top: 6px; }
                    .teacher-settings-container .hero p { color: var(--blue); font-size: 15px; margin-top: 4px; }
                    .dark .teacher-settings-container .hero p { color: #94a3b8; }
                    .teacher-settings-container .hero .naqsh { position: absolute; right: 22px; top: 50%; transform: translateY(-50%); width: 90px; height: 90px; opacity: .35; }
                    .teacher-settings-container .preview-link {
                      display: inline-flex; align-items: center; gap: 7px; margin-top: 16px;
                      background: rgba(255,255,255,.08); border: 1px solid rgba(169,198,232,.35);
                      color: #fff; font-size: 13px; font-weight: 600; padding: 8px 16px; border-radius: 999px;
                      text-decoration: none; transition: background .15s;
                    }
                    .teacher-settings-container .preview-link:hover { background: rgba(255,255,255,.16); }
                    .teacher-settings-container .preview-link svg { width: 13px; height: 13px; stroke: var(--butter); }
                    .teacher-settings-container .tabs { display: flex; gap: 24px; border-bottom: 1px solid var(--line); margin-bottom: 28px; }
                    .teacher-settings-container .tab {
                      padding: 10px 2px 12px; font-size: 15px; font-weight: 600; color: var(--muted);
                      cursor: pointer; border-bottom: 2.5px solid transparent; margin-bottom: -1px;
                    }
                    .teacher-settings-container .tab.active { color: var(--navy); border-color: var(--butter-deep); }
                    .teacher-settings-container .tab:hover:not(.active) { color: var(--ink); }
                    .dark .teacher-settings-container .tab { color: #94a3b8; }
                    .dark .teacher-settings-container .tab.active { color: #ffffff; border-color: #fae18e; }
                    .dark .teacher-settings-container .tab:hover:not(.active) { color: #f1f5f9; }
                    .teacher-settings-container .sec { margin-bottom: 34px; }
                    .teacher-settings-container .sec-head { margin-bottom: 14px; }
                    .teacher-settings-container .sec-head h2 { font-size: 19px; font-weight: 700; color: var(--navy); letter-spacing: -0.3px; }
                    .dark .teacher-settings-container .sec-head h2 { color: #ffffff; }
                    .teacher-settings-container .sec-head p { font-size: 13.5px; color: var(--muted); margin-top: 3px; }
                    .dark .teacher-settings-container .sec-head p { color: #94a3b8; }
                    .teacher-settings-container .sec-head .req {
                      display: inline-block; font-size: 11px; font-weight: 700; color: var(--navy);
                      background: var(--butter); border-radius: 999px; padding: 3px 10px; margin-left: 8px; vertical-align: 2px;
                    }
                    .dark .teacher-settings-container .sec-head .req { color: #061445; background: #fae18e; }
                    .teacher-settings-container .card {
                      background: #fff; border: 1px solid var(--line); border-radius: var(--radius); padding: 26px;
                    }
                    .dark .teacher-settings-container .card {
                      background: #0d1b3e !important; border-color: rgba(255, 255, 255, 0.1) !important; color: #f1f5f9;
                    }
                    .teacher-settings-container .field { margin-bottom: 20px; }
                    .teacher-settings-container .field:last-child { margin-bottom: 0; }
                    .teacher-settings-container label { display: block; font-size: 14px; font-weight: 700; color: var(--ink); margin-bottom: 7px; }
                    .dark .teacher-settings-container label { color: #e2e8f0; }
                    .teacher-settings-container label .hint { font-weight: 500; color: var(--muted); font-size: 12.5px; margin-left: 6px; }
                    .dark .teacher-settings-container label .hint { color: #94a3b8; }
                    .teacher-settings-container .private-tag {
                      display: inline-flex; align-items: center; gap: 4px; font-size: 11px; font-weight: 700;
                      color: var(--muted); background: #F1F3F8; border-radius: 999px; padding: 3px 9px; margin-left: 8px; vertical-align: 1px;
                    }
                    .dark .teacher-settings-container .private-tag {
                      background: rgba(255, 255, 255, 0.08); color: #94a3b8;
                    }
                    .teacher-settings-container .private-tag svg { width: 10px; height: 10px; stroke: var(--muted); }
                    .dark .teacher-settings-container .private-tag svg { stroke: #94a3b8; }
                    .teacher-settings-container input[type=text],
                    .teacher-settings-container input[type=email],
                    .teacher-settings-container input[type=tel],
                    .teacher-settings-container input[type=number],
                    .teacher-settings-container textarea,
                    .teacher-settings-container select {
                      width: 100%; border: 1px solid var(--line); border-radius: 14px; padding: 13px 16px;
                      font-family: 'Schibsted Grotesk', sans-serif; font-size: 15px; color: var(--ink); background: #fff;
                      transition: border-color .15s, box-shadow .15s;
                    }
                    .dark .teacher-settings-container input[type=text],
                    .dark .teacher-settings-container input[type=email],
                    .dark .teacher-settings-container input[type=tel],
                    .dark .teacher-settings-container input[type=number],
                    .dark .teacher-settings-container textarea,
                    .dark .teacher-settings-container select {
                      background: rgba(255, 255, 255, 0.04) !important;
                      border-color: rgba(255, 255, 255, 0.12) !important;
                      color: #f1f5f9 !important;
                    }
                    .teacher-settings-container input:focus,
                    .teacher-settings-container textarea:focus,
                    .teacher-settings-container select:focus {
                      outline: none; border-color: var(--navy); box-shadow: 0 0 0 3px rgba(169,198,232,.35);
                    }
                    .dark .teacher-settings-container input:focus,
                    .dark .teacher-settings-container textarea:focus,
                    .dark .teacher-settings-container select:focus {
                      border-color: #fae18e !important; box-shadow: 0 0 0 3px rgba(250, 225, 142, 0.2) !important;
                    }
                    .teacher-settings-container input::placeholder,
                    .teacher-settings-container textarea::placeholder { color: #A6ACC4; }
                    .dark .teacher-settings-container input::placeholder,
                    .dark .teacher-settings-container textarea::placeholder { color: #64748b; }
                    .teacher-settings-container textarea { resize: vertical; min-height: 110px; }
                    .teacher-settings-container .char-count { font-size: 12px; color: var(--muted); text-align: right; margin-top: 5px; }
                    .dark .teacher-settings-container .char-count { color: #94a3b8; }
                    .teacher-settings-container .row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
                    @media(max-width:560px){.teacher-settings-container .row2 { grid-template-columns: 1fr; }}
                    .teacher-settings-container .photo-row { display: flex; gap: 20px; align-items: center; }
                    .teacher-settings-container .photo-preview {
                      width: 92px; height: 92px; border-radius: 24px; flex-shrink: 0;
                      background: linear-gradient(135deg, var(--blue), var(--blue-tint));
                      display: flex; align-items: center; justify-content: center;
                      font-family: 'Bricolage Grotesque', sans-serif; font-weight: 800; font-size: 30px; color: var(--navy);
                    }
                    .dark .teacher-settings-container .photo-preview {
                      background: linear-gradient(135deg, rgba(169, 198, 232, 0.2), rgba(13, 27, 62, 0.8));
                      color: #fae18e;
                    }
                    .teacher-settings-container .upload-btn {
                      display: inline-flex; align-items: center; gap: 8px; cursor: pointer;
                      border: 1.5px solid var(--line); border-radius: 999px; padding: 10px 18px;
                      font-size: 13.5px; font-weight: 700; color: var(--navy); background: #fff; transition: border-color .15s;
                    }
                    .teacher-settings-container .upload-btn:hover { border-color: var(--navy); }
                    .teacher-settings-container .upload-btn svg { width: 14px; height: 14px; stroke: var(--navy); }
                    .dark .teacher-settings-container .upload-btn {
                      background: rgba(255, 255, 255, 0.06) !important;
                      border-color: rgba(255, 255, 255, 0.12) !important;
                      color: #f1f5f9 !important;
                    }
                    .dark .teacher-settings-container .upload-btn svg { stroke: #f1f5f9 !important; }
                    .dark .teacher-settings-container .upload-btn:hover { border-color: rgba(255, 255, 255, 0.3) !important; }
                    .teacher-settings-container .photo-note { font-size: 12.5px; color: var(--muted); margin-top: 8px; }
                    .dark .teacher-settings-container .photo-note { color: #94a3b8; }
                    .teacher-settings-container .cert-row {
                      display: grid; grid-template-columns: 1fr auto auto auto; gap: 12px; align-items: center;
                      border: 1px solid var(--line); border-radius: 16px; padding: 12px 14px; margin-bottom: 10px; background: #fff;
                    }
                    .dark .teacher-settings-container .cert-row {
                      background: #0d1b3e !important; border-color: rgba(255, 255, 255, 0.1) !important;
                    }
                    .teacher-settings-container .cert-row input { border: none; padding: 6px 4px; font-weight: 600; }
                    .teacher-settings-container .cert-row input:focus { box-shadow: none; }
                    .dark .teacher-settings-container .cert-row input { color: #f1f5f9 !important; }
                    .teacher-settings-container .cert-status {
                      font-size: 11.5px; font-weight: 700; padding: 5px 11px; border-radius: 999px; white-space: nowrap;
                    }
                    .teacher-settings-container .cert-status.verified { background: var(--butter); color: var(--navy); }
                    .dark .teacher-settings-container .cert-status.verified { background: #fae18e; color: #061445; }
                    .teacher-settings-container .cert-status.pending { background: #F1F3F8; color: var(--muted); }
                    .dark .teacher-settings-container .cert-status.pending { background: rgba(255, 255, 255, 0.08); color: #94a3b8; }
                    .teacher-settings-container .cert-file {
                      font-size: 12.5px; font-weight: 600; color: var(--navy); cursor: pointer; white-space: nowrap;
                      border: 1px solid var(--line); border-radius: 999px; padding: 6px 13px;
                    }
                    .teacher-settings-container .cert-file:hover { border-color: var(--navy); }
                    .dark .teacher-settings-container .cert-file {
                      color: #f1f5f9; border-color: rgba(255, 255, 255, 0.12);
                    }
                    .dark .teacher-settings-container .cert-file:hover { border-color: rgba(255, 255, 255, 0.3); }
                    .teacher-settings-container .add-cert {
                      display: inline-flex; align-items: center; gap: 7px; font-size: 13.5px; font-weight: 700; color: var(--navy);
                      background: none; border: none; cursor: pointer; margin-top: 4px; font-family: inherit;
                    }
                    .teacher-settings-container .add-cert:hover { text-decoration: underline; }
                    .dark .teacher-settings-container .add-cert { color: #fae18e; }
                    .teacher-settings-container .verify-note {
                      margin-top: 14px; font-size: 12.5px; color: var(--muted); background: var(--blue-tint);
                      border-radius: 12px; padding: 11px 14px;
                    }
                    .teacher-settings-container .verify-note b { color: var(--navy); }
                    .dark .teacher-settings-container .verify-note {
                      background: rgba(255, 255, 255, 0.05); color: #94a3b8;
                    }
                    .dark .teacher-settings-container .verify-note b { color: #f1f5f9; }
                    @media(max-width:560px){.teacher-settings-container .cert-row { grid-template-columns: 1fr; gap: 8px; }}
                    .teacher-settings-container .focus-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
                    @media(max-width:560px){.teacher-settings-container .focus-grid { grid-template-columns: 1fr; }}
                    .teacher-settings-container .check {
                      display: flex; align-items: center; gap: 12px; border: 1px solid var(--line); border-radius: 16px;
                      padding: 14px 16px; cursor: pointer; transition: all .15s; background: #fff; user-select: none;
                    }
                    .teacher-settings-container .check:hover { border-color: var(--blue); }
                    .teacher-settings-container .check input { display: none; }
                    .teacher-settings-container .box {
                      width: 22px; height: 22px; border-radius: 7px; border: 1.5px solid #C9CFDE; flex-shrink: 0;
                      display: flex; items-center: center; justify-content: center; transition: all .15s;
                    }
                    .teacher-settings-container .box svg { width: 12px; height: 12px; stroke: #fff; stroke-width: 3; opacity: 0; }
                    .teacher-settings-container .check input:checked ~ .box { background: var(--navy); border-color: var(--navy); }
                    .teacher-settings-container .check input:checked ~ .box svg { opacity: 1; }
                    .teacher-settings-container .check input:checked ~ .check-label { color: var(--navy); }
                    .teacher-settings-container .check.checked { border-color: var(--navy); background: var(--blue-tint); }
                    .teacher-settings-container .check-label { font-size: 14.5px; font-weight: 600; }
                    .dark .teacher-settings-container .check {
                      background: #0d1b3e; border-color: rgba(255, 255, 255, 0.1); color: #f1f5f9;
                    }
                    .dark .teacher-settings-container .check:hover { border-color: rgba(255, 255, 255, 0.25); }
                    .dark .teacher-settings-container .check.checked {
                      border-color: #fae18e; background: rgba(250, 225, 142, 0.08);
                    }
                    .dark .teacher-settings-container .check input:checked ~ .box {
                      background: #fae18e; border-color: #fae18e;
                    }
                    .dark .teacher-settings-container .check input:checked ~ .box svg { stroke: #061445; }
                    .dark .teacher-settings-container .check input:checked ~ .check-label { color: #ffffff; }
                `,
                    }}
                />

                <Form
                    {...ProfileController.update.form()}
                    method="post"
                    encType="multipart/form-data"
                    options={{
                        preserveScroll: true,
                    }}
                    className="mx-auto max-w-[760px] space-y-12 px-4 py-8"
                >
                    {({ processing, errors, progress }) => (
                        <>
                            <input type="hidden" name="_method" value="PATCH" />

                            {/* Redesigned Teacher settings or default pupil view */}
                            {auth.user.role === 'teacher' ? (
                                <>
                                    {/* 1. Basics */}
                                    <div className="space-y-4">
                                        <div>
                                            <h2 className="text-xl font-bold tracking-tight text-[#1E2A5A] dark:text-white">
                                                The basics
                                            </h2>
                                            <p className="text-[13.5px] text-[#6B7394] dark:text-gray-400">
                                                Your name, face, and one line
                                                that makes a student pick you.
                                            </p>
                                        </div>
                                        <div className="space-y-6 rounded-[22px] border border-[#E6E9F2] bg-white p-6 dark:border-white/10 dark:bg-card">
                                            <div className="space-y-2">
                                                <label className="text-sm font-bold text-[#22284A] dark:text-gray-200">
                                                    Profile photo
                                                </label>
                                                <div className="flex items-center gap-5">
                                                    {avatarPreview ? (
                                                        <img
                                                            src={avatarPreview}
                                                            alt="Avatar"
                                                            className="height-[92px] h-[92px] w-[92px] flex-shrink-0 rounded-[24px] border border-[#E6E9F2] object-cover dark:border-white/10"
                                                        />
                                                    ) : (
                                                        <div className="bricolage-font flex h-[92px] w-[92px] flex-shrink-0 items-center justify-center rounded-[24px] bg-gradient-to-br from-[#A9C6E8] to-[#EEF4FB] text-3xl font-bold text-[#1E2A5A] dark:from-[#1E2A5A] dark:to-[#0d1b3e] dark:text-brand-yellow">
                                                            {getInitials(
                                                                auth.user
                                                                    .name || '',
                                                            )}
                                                        </div>
                                                    )}
                                                    <div>
                                                        <label
                                                            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#E6E9F2] bg-white px-[18px] py-2.5 text-[13.5px] font-bold text-[#1E2A5A] transition hover:border-[#1E2A5A] dark:border-white/10 dark:bg-white/5 dark:text-gray-200 dark:hover:border-white/30"
                                                            htmlFor="photo-file"
                                                        >
                                                            <Upload className="h-3.5 w-3.5" />
                                                            Upload photo
                                                        </label>
                                                        <input
                                                            type="file"
                                                            name="avatar"
                                                            id="photo-file"
                                                            accept="image/*"
                                                            hidden
                                                            onChange={
                                                                handleAvatarSelect
                                                            }
                                                        />
                                                        <div className="mt-2 text-[12.5px] text-[#6B7394] dark:text-gray-400">
                                                            A clear, friendly
                                                            photo of your face.
                                                            No logos, no filters
                                                            — students book
                                                            people.
                                                        </div>
                                                        <InputError
                                                            message={
                                                                errors.avatar
                                                            }
                                                            className="mt-1"
                                                        />
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="space-y-1.5">
                                                <label className="text-sm font-bold text-[#22284A] dark:text-gray-200">
                                                    Display name{' '}
                                                    <span className="ml-1.5 text-[12.5px] font-normal text-[#6B7394] dark:text-gray-400">
                                                        shown as first name +
                                                        initial
                                                    </span>
                                                </label>
                                                <input
                                                    type="text"
                                                    name="name"
                                                    defaultValue={
                                                        auth.user.name ||
                                                        auth.user.full_name ||
                                                        ''
                                                    }
                                                    className="w-full rounded-[14px] border border-[#E6E9F2] bg-white px-4 py-3.5 text-base text-[#22284A] transition-all focus:border-[#1E2A5A] focus:ring-3 focus:ring-[#A9C6E8]/35 focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-gray-100 dark:focus:border-brand-yellow dark:focus:ring-brand-yellow/20"
                                                    required
                                                />
                                                <InputError
                                                    message={errors.name}
                                                />
                                            </div>

                                            <div className="space-y-1.5">
                                                <label className="text-sm font-bold text-[#22284A] dark:text-gray-200">
                                                    Headline{' '}
                                                    <span className="ml-1.5 text-[12.5px] font-normal text-[#6B7394] dark:text-gray-400">
                                                        one sentence, shown
                                                        under your name
                                                    </span>
                                                </label>
                                                <input
                                                    type="text"
                                                    name="headline"
                                                    value={headline}
                                                    onChange={(e) =>
                                                        setHeadline(
                                                            e.target.value.substring(
                                                                0,
                                                                90,
                                                             ),
                                                        )
                                                    }
                                                    placeholder="e.g. Helps shy speakers stop translating in their head — and just talk."
                                                    className="w-full rounded-[14px] border border-[#E6E9F2] bg-white px-4 py-3.5 text-base text-[#22284A] transition-all focus:border-[#1E2A5A] focus:ring-3 focus:ring-[#A9C6E8]/35 focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-gray-100 dark:focus:border-brand-yellow dark:focus:ring-brand-yellow/20"
                                                />
                                                <div className="mt-1 text-right text-[12px] text-[#6B7394] dark:text-gray-400">
                                                    {headline.length} / 90
                                                </div>
                                                <InputError
                                                    message={errors.headline}
                                                />
                                            </div>

                                            <div className="space-y-1.5">
                                                <label className="text-sm font-bold text-[#22284A] dark:text-gray-200">
                                                    About you
                                                </label>
                                                <textarea
                                                    name="bio"
                                                    value={bio}
                                                    onChange={(e) =>
                                                        setBio(
                                                            e.target.value.substring(
                                                                0,
                                                                600,
                                                            ),
                                                        )
                                                    }
                                                    placeholder="Why do you teach speaking? What are your sessions actually like? Write how you talk — students can tell."
                                                    className="min-h-[110px] w-full resize-y rounded-[14px] border border-[#E6E9F2] bg-white px-4 py-3.5 text-base text-[#22284A] transition-all focus:border-[#1E2A5A] focus:ring-3 focus:ring-[#A9C6E8]/35 focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-gray-100 dark:focus:border-brand-yellow dark:focus:ring-brand-yellow/20"
                                                />
                                                <div className="mt-1 text-right text-[12px] text-[#6B7394] dark:text-gray-400">
                                                    {bio.length} / 600
                                                </div>
                                                <InputError
                                                    message={errors.bio}
                                                />
                                            </div>

                                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                                <div className="space-y-1.5">
                                                    <label className="text-sm font-bold text-[#22284A] dark:text-gray-200">
                                                        {t('settings.country_label') || 'Country / Nationality'}
                                                    </label>
                                                    <select
                                                        name="country_code"
                                                        value={countryCode}
                                                        onChange={(e) => setCountryCode(e.target.value)}
                                                        className="w-full rounded-[14px] border border-[#E6E9F2] bg-white px-4 py-3.5 text-base text-[#22284A] transition-all focus:border-[#1E2A5A] focus:ring-3 focus:ring-[#A9C6E8]/35 focus:outline-none dark:border-white/10 dark:bg-card dark:text-gray-100 dark:focus:border-brand-yellow dark:focus:ring-brand-yellow/20"
                                                    >
                                                        {COUNTRY_OPTIONS.map((c) => (
                                                            <option key={c.code} value={c.code}>
                                                                {c.flag} {t(c.nameKey) || c.defaultName}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <div className="space-y-1.5">
                                                    <label className="text-sm font-bold text-[#22284A] dark:text-gray-200">
                                                        {t('settings.city_label') || 'City'}
                                                    </label>
                                                    <input
                                                        type="text"
                                                        name="city"
                                                        value={city}
                                                        onChange={(e) => setCity(e.target.value)}
                                                        placeholder={t('settings.city_placeholder') || 'e.g. Tashkent, Samarkand, London'}
                                                        className="w-full rounded-[14px] border border-[#E6E9F2] bg-white px-4 py-3.5 text-base text-[#22284A] transition-all focus:border-[#1E2A5A] focus:ring-3 focus:ring-[#A9C6E8]/35 focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-gray-100 dark:focus:border-brand-yellow dark:focus:ring-brand-yellow/20"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* 2. Contact details (private) */}
                                    <div className="space-y-4 pt-4">
                                        <div>
                                            <h2 className="text-xl font-bold tracking-tight text-[#1E2A5A] dark:text-white">
                                                Contact details
                                            </h2>
                                            <p className="text-[13.5px] text-[#6B7394] dark:text-gray-400">
                                                Never shown to students. Used
                                                only for your account and
                                                verification.
                                            </p>
                                        </div>
                                        <div className="space-y-4 rounded-[22px] border border-[#E6E9F2] bg-white p-6 dark:border-white/10 dark:bg-card">
                                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                                <div className="space-y-1.5">
                                                    <label className="flex items-center gap-2 text-sm font-bold text-[#22284A] dark:text-gray-200">
                                                        Email address
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F3F8] px-2 py-0.5 text-[11px] font-bold text-[#6B7394] dark:bg-white/10 dark:text-gray-400">
                                                            <Lock className="h-2.5 w-2.5" />{' '}
                                                            Private
                                                        </span>
                                                    </label>
                                                    <input
                                                        type="email"
                                                        name="email"
                                                        defaultValue={
                                                            auth.user.email
                                                        }
                                                        className="w-full rounded-[14px] border border-[#E6E9F2] bg-white px-4 py-3.5 text-base text-[#22284A] transition-all focus:border-[#1E2A5A] focus:ring-3 focus:ring-[#A9C6E8]/35 focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-gray-100 dark:focus:border-brand-yellow dark:focus:ring-brand-yellow/20"
                                                        required
                                                    />
                                                    <InputError
                                                        message={errors.email}
                                                    />
                                                </div>
                                                <div id="phone" className="space-y-1.5 scroll-mt-24">
                                                    <label className="flex items-center gap-2 text-sm font-bold text-[#22284A] dark:text-gray-200">
                                                        {t('auth.phone_number') || 'Phone number'}
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F3F8] px-2 py-0.5 text-[11px] font-bold text-[#6B7394] dark:bg-white/10 dark:text-gray-400">
                                                            <Lock className="h-2.5 w-2.5" />{' '}
                                                            Private
                                                        </span>
                                                    </label>
                                                    <input
                                                        type="tel"
                                                        name="phone_number"
                                                        defaultValue={
                                                            auth.user.phone_number ||
                                                            auth.user.teacher_profile?.phone_number ||
                                                            ''
                                                        }
                                                        placeholder="+998 90 123 45 67"
                                                        className="w-full rounded-[14px] border border-[#E6E9F2] bg-white px-4 py-3.5 text-base text-[#22284A] transition-all focus:border-[#1E2A5A] focus:ring-3 focus:ring-[#A9C6E8]/35 focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-gray-100 dark:focus:border-brand-yellow dark:focus:ring-brand-yellow/20"
                                                    />
                                                    <InputError
                                                        message={
                                                             errors.phone_number
                                                        }
                                                    />
                                                </div>
                                            </div>
                                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                                <div className="space-y-1.5">
                                                    <label className="text-sm font-bold text-[#22284A] dark:text-gray-200">
                                                        {t('auth.gender')}
                                                    </label>
                                                    <select
                                                        name="gender"
                                                        defaultValue={String(
                                                            auth.user.gender ===
                                                                'prefer_not_to_say'
                                                                ? ''
                                                                : auth.user
                                                                      .gender ||
                                                                      '',
                                                        )}
                                                        required
                                                        className="w-full rounded-[14px] border border-[#E6E9F2] bg-white px-4 py-3.5 text-base text-[#22284A] transition-all focus:border-[#1E2A5A] focus:ring-3 focus:ring-[#A9C6E8]/35 focus:outline-none dark:border-white/10 dark:bg-card dark:text-gray-100 dark:focus:border-brand-yellow dark:focus:ring-brand-yellow/20"
                                                    >
                                                        {(!auth.user.gender ||
                                                            auth.user.gender ===
                                                                'prefer_not_to_say') && (
                                                            <option
                                                                value=""
                                                                disabled
                                                                hidden
                                                            >
                                                                {t(
                                                                    'auth.select_gender',
                                                                )}
                                                            </option>
                                                        )}
                                                        <option value="male">
                                                            {t(
                                                                'auth.gender_male',
                                                            )}
                                                        </option>
                                                        <option value="female">
                                                            {t(
                                                                'auth.gender_female',
                                                            )}
                                                        </option>
                                                    </select>
                                                    <InputError
                                                        message={errors.gender}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* 3. Credentials */}
                                    <div className="space-y-4 pt-4">
                                        <div>
                                            <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight text-[#1E2A5A] dark:text-white">
                                                Credentials
                                                {auth.user.teacher_profile
                                                    ?.is_verified && (
                                                    <span className="inline-block rounded-full bg-[#F7DE8B] px-2.5 py-0.5 text-[11px] font-bold text-[#1E2A5A] dark:bg-brand-yellow dark:text-[#061445]">
                                                        Verified by ConvoMate
                                                    </span>
                                                )}
                                            </h2>
                                            <p className="text-[13.5px] text-[#6B7394] dark:text-gray-400">
                                                Scores and certificates we check
                                                before showing your profile to
                                                students.
                                            </p>
                                        </div>
                                        <div className="space-y-6 rounded-[22px] border border-[#E6E9F2] bg-white p-6 dark:border-white/10 dark:bg-card">
                                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                                <div className="space-y-1.5">
                                                    <label className="text-sm font-bold text-[#22284A] dark:text-gray-200">
                                                        Teaching experience
                                                    </label>
                                                    <input
                                                        type="text"
                                                        name="experience_years"
                                                        placeholder="e.g. 3 years"
                                                        defaultValue={
                                                            auth.user
                                                                .teacher_profile
                                                                ?.experience_years ||
                                                            ''
                                                        }
                                                        className="w-full rounded-[14px] border border-[#E6E9F2] bg-white px-4 py-3.5 text-base text-[#22284A] transition-all focus:border-[#1E2A5A] focus:ring-3 focus:ring-[#A9C6E8]/35 focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-gray-100 dark:focus:border-brand-yellow dark:focus:ring-brand-yellow/20"
                                                    />
                                                    <InputError
                                                        message={
                                                            errors.experience_years
                                                        }
                                                    />
                                                </div>
                                                <div className="space-y-1.5">
                                                    <label className="text-sm font-bold text-[#22284A] dark:text-gray-200">
                                                        Current workplace{' '}
                                                        <span className="ml-1 text-[12.5px] font-normal text-[#6B7394] dark:text-gray-400">
                                                            optional
                                                        </span>
                                                    </label>
                                                    <input
                                                        type="text"
                                                        name="workplace"
                                                        placeholder="e.g. British Council"
                                                        defaultValue={
                                                            auth.user
                                                                .teacher_profile
                                                                ?.workplace ||
                                                            ''
                                                        }
                                                        className="w-full rounded-[14px] border border-[#E6E9F2] bg-white px-4 py-3.5 text-base text-[#22284A] transition-all focus:border-[#1E2A5A] focus:ring-3 focus:ring-[#A9C6E8]/35 focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-gray-100 dark:focus:border-brand-yellow dark:focus:ring-brand-yellow/20"
                                                    />
                                                    <InputError
                                                        message={
                                                            errors.workplace
                                                        }
                                                    />
                                                </div>
                                            </div>

                                            <LearningCenterField
                                                role="teacher"
                                                centers={learningCenters}
                                                choice={lcChoice}
                                                centerId={lcId}
                                                otherName={lcOtherName}
                                                status={auth.user.learning_center_status}
                                                verifiedCenterName={auth.user.learning_center?.name}
                                                locked={Boolean(auth.user.is_learning_center_locked)}
                                                onChoiceChange={setLcChoice}
                                                onCenterIdChange={setLcId}
                                                onOtherNameChange={setLcOtherName}
                                                errors={{
                                                    learning_center_choice: errors.learning_center_choice,
                                                    learning_center_id: errors.learning_center_id,
                                                    other_learning_center_name: errors.other_learning_center_name,
                                                }}
                                            />

                                            {/* Language Certificates & Scores Section */}
                                            <div className="space-y-4 pt-2">
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <label className="text-base font-extrabold text-[#1E2A5A] dark:text-white">
                                                            Language
                                                            Certificates &
                                                            Scores
                                                        </label>
                                                        <p className="text-xs text-[#6B7394] dark:text-gray-400">
                                                            Provide official
                                                            band scores and
                                                            upload certificate
                                                            document
                                                            credentials.
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={addCertificate}
                                                        className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-[#E6E9F2] bg-white px-3 py-1.5 text-xs font-bold text-[#1E2A5A] transition hover:bg-[#EEF4FB] dark:border-white/10 dark:bg-white/5 dark:text-gray-200 dark:hover:bg-white/10"
                                                    >
                                                        <Plus className="h-3.5 w-3.5" />{' '}
                                                        Add Certificate
                                                    </button>
                                                </div>

                                                {hasCertScoreErrors && (
                                                    <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400">
                                                        {locale === 'uz'
                                                            ? "Iltimos, sertifikatlardagi kiritilgan ballarni tekshiring (ballar maksimal limitdan oshmasligi kerak)."
                                                            : locale === 'ru'
                                                                ? "Пожалуйста, проверьте баллы в сертификатах (баллы не должны превышать установленный лимит)."
                                                                : "Please review certificate scores (scores cannot exceed maximum band limits)."}
                                                    </div>
                                                )}

                                                <div className="space-y-4">
                                                    {certs.map((c, index) => (
                                                        <React.Fragment key={c.id || index}>
                                                            <CertificateInputCard
                                                                index={index}
                                                                cert={c}
                                                                readOnly={Boolean(c.isExisting)}
                                                                fileFieldName={`certificates[${index}][file]`}
                                                                canRemove={true}
                                                                onChange={(updated) => updateCert(index, updated)}
                                                                onRemove={() => removeCertificate(index)}
                                                                onPreview={(certToPreview) => setSelectedCertForPreview(certToPreview)}
                                                            />
                                                            <input
                                                                type="hidden"
                                                                name={`certificates[${index}][isExisting]`}
                                                                value={c.isExisting ? '1' : '0'}
                                                            />
                                                            <input
                                                                type="hidden"
                                                                name={`certificates[${index}][title]`}
                                                                value={c.title || c.custom_type_name || c.type}
                                                            />
                                                            <input
                                                                type="hidden"
                                                                name={`certificates[${index}][file_url]`}
                                                                value={c.file_url || ''}
                                                            />
                                                            <input
                                                                type="hidden"
                                                                name={`certificates[${index}][file_name]`}
                                                                value={c.file_name || ''}
                                                            />
                                                            <input
                                                                type="hidden"
                                                                name={`certificates[${index}][status]`}
                                                                value={c.status || 'pending'}
                                                            />
                                                        </React.Fragment>
                                                    ))}
                                                </div>

                                                <div className="rounded-xl bg-[#EEF4FB] p-3.5 text-[12.5px] text-[#6B7394] select-none dark:bg-white/5 dark:text-gray-400">
                                                    Each certificate is reviewed
                                                    by platform admins within{' '}
                                                    <b className="dark:text-white">2 business days</b>.
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* 4. Intro video */}
                                    <div className="space-y-4 pt-4">
                                        <div>
                                            <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight text-[#1E2A5A] dark:text-white">
                                                Intro video
                                                <span
                                                    className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                                        videoPreview
                                                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                                            : 'bg-[#F7DE8B] text-[#1E2A5A] dark:bg-brand-yellow dark:text-[#061445]'
                                                    }`}
                                                >
                                                    {videoPreview
                                                        ? 'Active'
                                                        : 'Optional / Pending'}
                                                </span>
                                            </h2>
                                            <p className="text-[13.5px] text-[#6B7394] dark:text-gray-400">
                                                The first thing students play.
                                                Unscripted, 30–90 seconds, just
                                                you saying hello.
                                            </p>
                                        </div>
                                        <div className="space-y-4 rounded-[22px] border border-[#E6E9F2] bg-white p-6 dark:border-white/10 dark:bg-card">
                                            <label
                                                htmlFor="video-file"
                                                className="block cursor-pointer rounded-2xl border border-dashed border-[#A9C6E8] bg-[#EEF4FB] p-7 text-center transition hover:bg-[#E3EDF9] dark:border-white/20 dark:bg-white/5 dark:hover:bg-white/10"
                                            >
                                                <div className="mx-auto mb-3 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-[#F7DE8B] text-[#1E2A5A] dark:bg-brand-yellow dark:text-[#061445]">
                                                    <Play className="ml-0.5 h-5 w-5 fill-current" />
                                                </div>
                                                <b className="block text-base text-[#1E2A5A] dark:text-white">
                                                    Upload or record your intro
                                                </b>
                                                <span className="mx-auto mt-1 block max-w-[44ch] text-[13px] text-[#6B7394] dark:text-gray-400">
                                                    MP4 or WebM (H.264 video codec recommended for full browser compatibility), up to 100 MB.
                                                    Phone camera is perfect —
                                                    students trust real over
                                                    polished.
                                                </span>
                                            </label>
                                            <input
                                                type="file"
                                                name="intro_video"
                                                id="video-file"
                                                ref={videoInputRef}
                                                accept="video/mp4,video/webm,video/quicktime,.mov,video/mov"
                                                hidden
                                                onChange={handleVideoSelect}
                                            />
                                            <input
                                                type="hidden"
                                                name="delete_intro_video"
                                                value={deleteIntroVideo ? '1' : '0'}
                                            />
                                            {deleteIntroVideo && !videoPreview && (
                                                <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                                                    Video is marked for removal and will be deleted when you click Save.
                                                </div>
                                            )}
                                            {progress && typeof progress.percentage === 'number' && (
                                                <div className="space-y-2 rounded-2xl border border-blue-200 bg-blue-50/80 p-4 dark:border-blue-500/30 dark:bg-blue-500/10">
                                                    <div className="flex items-center justify-between text-xs font-bold text-[#1E2A5A] dark:text-white">
                                                        <span className="flex items-center gap-2">
                                                            <span className="relative flex h-2 w-2">
                                                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-400 opacity-75"></span>
                                                                <span className="relative inline-flex h-2 w-2 rounded-full bg-blue-600"></span>
                                                            </span>
                                                            Uploading Video
                                                        </span>
                                                        <span className="tabular-nums font-extrabold text-blue-700 dark:text-blue-300">{progress.percentage}%</span>
                                                    </div>
                                                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-blue-100 dark:bg-white/10">
                                                        <div
                                                            className="h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-600 transition-all duration-300 ease-out"
                                                            style={{ width: `${progress.percentage}%` }}
                                                        />
                                                    </div>
                                                    <p className="text-[11.5px] text-[#4A5568] dark:text-gray-400">
                                                        Please stay on this page while your video is transferring.
                                                    </p>
                                                </div>
                                            )}
                                            {videoPreview && (
                                                <div className="space-y-2">
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-xs font-bold text-[#1E2A5A] dark:text-white">
                                                            {videoFileName
                                                                ? `Selected: ${videoFileName}`
                                                                : 'Current Intro Video'}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={handleRemoveVideo}
                                                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600 transition hover:bg-red-100 hover:text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400 dark:hover:bg-red-500/20"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                            Remove video
                                                        </button>
                                                    </div>
                                                    <div className="relative mt-1 aspect-video max-w-sm overflow-hidden rounded-2xl border border-[#E6E9F2] bg-neutral-900 shadow-sm dark:border-white/10">
                                                        <video
                                                            src={videoPreview}
                                                            controls
                                                            className="h-full w-full object-cover"
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                            <div className="text-[13px] text-[#6B7394] dark:text-gray-400">
                                                <b>What works:</b> say your
                                                name, why you teach, and what a
                                                session with you feels like.{' '}
                                                <b>Skip:</b> reading a script,
                                                listing certificates — they're
                                                already on your profile.
                                            </div>
                                            <InputError
                                                message={videoError || errors.intro_video}
                                            />
                                        </div>
                                    </div>

                                    {/* 5. Teaching focus */}
                                    <div className="space-y-4 pt-4">
                                        <div>
                                            <h2 className="text-xl font-bold tracking-tight text-[#1E2A5A] dark:text-white">
                                                What you offer
                                            </h2>
                                            <p className="text-[13.5px] text-[#6B7394] dark:text-gray-400">
                                                Shown as tags on your profile.
                                                Pick only what you genuinely run
                                                sessions for.
                                            </p>
                                        </div>
                                        <div className="rounded-[22px] border border-[#E6E9F2] bg-white p-6 dark:border-white/10 dark:bg-card">
                                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                                {[
                                                    {
                                                        label: 'Freestyle conversation',
                                                        val: 'freestyle',
                                                    },
                                                    {
                                                        label: 'Practice Q&A',
                                                        val: 'practice q&a',
                                                    },
                                                    {
                                                        label: 'IELTS Speaking mock',
                                                        val: 'mock',
                                                    },
                                                    {
                                                        label: 'Job interview prep',
                                                        val: 'job interview prep',
                                                    },
                                                    {
                                                        label: 'Structured lessons',
                                                        val: 'lessons',
                                                    },
                                                    {
                                                        label: 'Business English',
                                                        val: 'business english',
                                                    },
                                                ].map((tag) => {
                                                    const isChecked =
                                                        labels.includes(
                                                            tag.val,
                                                        );
                                                    return (
                                                        <label
                                                            key={tag.val}
                                                            className={`flex cursor-pointer items-center gap-3 rounded-2xl border p-4 transition-all select-none ${
                                                                isChecked
                                                                    ? 'border-[#1E2A5A] bg-[#EEF4FB] dark:border-brand-yellow dark:bg-brand-yellow/10'
                                                                    : 'border-[#E6E9F2] bg-white hover:border-[#A9C6E8] dark:border-white/10 dark:bg-white/5 dark:hover:border-white/20'
                                                            }`}
                                                        >
                                                            <input
                                                                type="checkbox"
                                                                name="labels[]"
                                                                value={tag.val}
                                                                checked={
                                                                    isChecked
                                                                }
                                                                onChange={() =>
                                                                    toggleLabel(
                                                                        tag.val,
                                                                    )
                                                                }
                                                                className="hidden"
                                                            />
                                                            <div
                                                                className={`flex h-[22px] w-[22px] items-center justify-center rounded-md border transition-all ${
                                                                    isChecked
                                                                        ? 'border-[#1E2A5A] bg-[#1E2A5A] dark:border-brand-yellow dark:bg-brand-yellow'
                                                                        : 'border-[#C9CFDE] bg-white dark:border-white/20 dark:bg-transparent'
                                                                }`}
                                                            >
                                                                <svg
                                                                    viewBox="0 0 16 16"
                                                                    fill="none"
                                                                    className={`h-3 w-3 stroke-white dark:stroke-[#061445] stroke-[3px] transition-opacity ${
                                                                        isChecked
                                                                            ? 'opacity-100'
                                                                            : 'opacity-0'
                                                                    }`}
                                                                >
                                                                    <path
                                                                        d="M3 8.5 L6.5 12 L13 4.5"
                                                                        strokeLinecap="round"
                                                                    />
                                                                </svg>
                                                            </div>
                                                            <span className="text-[14.5px] font-bold text-[#22284A] dark:text-white">
                                                                {tag.label}
                                                            </span>
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                            <InputError
                                                message={errors.labels}
                                                className="mt-2"
                                            />
                                        </div>
                                    </div>

                                    {/* 6. Price */}
                                    <div className="space-y-4 pt-4">
                                        <div>
                                            <h2 className="text-xl font-bold tracking-tight text-[#1E2A5A] dark:text-white">
                                                {locale === 'uz'
                                                    ? 'Soatlik narxingiz'
                                                    : locale === 'ru'
                                                      ? 'Ваша почасовая ставка'
                                                      : 'Hourly rate'}
                                            </h2>
                                            <p className="text-[13.5px] text-[#6B7394] dark:text-gray-400">
                                                {locale === 'uz'
                                                    ? '60 daqiqalik dars uchun. Istalgan vaqtda o‘zgartirishingiz mumkin — mavjud bandlovlar o‘z narxini saqlab qoladi.'
                                                    : locale === 'ru'
                                                      ? 'За 60-минутный урок. Вы можете изменить её в любое время — текущие бронирования сохранят прежнюю цену.'
                                                      : 'Per 60-minute session. You can change it anytime — existing bookings keep their price.'}
                                            </p>
                                        </div>
                                        <div className="rounded-[22px] border border-[#E6E9F2] bg-white p-6 dark:border-white/10 dark:bg-card">
                                            <div className="space-y-1.5">
                                                <label className="text-sm font-bold text-[#22284A] dark:text-white">
                                                    {locale === 'uz'
                                                        ? 'Soatlik narx'
                                                        : locale === 'ru'
                                                          ? 'Почасовая ставка'
                                                          : 'Hourly rate'}{' '}
                                                    <span className="ml-1 text-xs font-normal text-[#6B7394] dark:text-gray-400">
                                                        (
                                                        {locale === 'uz'
                                                            ? 'ixtiyoriy'
                                                            : locale === 'ru'
                                                              ? 'необязательно'
                                                              : 'optional'}
                                                        )
                                                    </span>
                                                </label>
                                                <div className="relative">
                                                    <input
                                                        type="text"
                                                        value={price}
                                                        onChange={(e) =>
                                                            setPrice(
                                                                formatPrice(
                                                                    e.target
                                                                        .value,
                                                                ),
                                                            )
                                                        }
                                                        inputMode="numeric"
                                                        placeholder="80 000"
                                                        className="w-full rounded-[14px] border border-[#E6E9F2] bg-white py-3.5 pr-28 pl-4 text-base text-[#22284A] transition-all focus:border-[#1E2A5A] focus:ring-3 focus:ring-[#A9C6E8]/35 focus:outline-none dark:border-white/10 dark:bg-white/5 dark:text-white dark:focus:border-brand-yellow dark:focus:ring-brand-yellow/20"
                                                    />
                                                    <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-[13.5px] font-bold text-[#6B7394] dark:text-gray-400">
                                                        {locale === 'uz'
                                                            ? "so'm / soat"
                                                            : locale === 'ru'
                                                              ? 'сум / час'
                                                              : "so'm / hour"}
                                                    </span>
                                                    <input
                                                        type="hidden"
                                                        name="price"
                                                        value={price.replace(
                                                            /\s/g,
                                                            '',
                                                        )}
                                                    />
                                                </div>
                                                <div className="mt-2 text-[12.5px] text-[#6B7394] select-none dark:text-gray-400">
                                                    {locale === 'uz' ? (
                                                        <>
                                                            Sizning
                                                            darajangizdagi
                                                            o‘qituvchilar
                                                            odatda{' '}
                                                            <b className="dark:text-white">
                                                                80 000 – 120 000
                                                                so‘m
                                                            </b>{' '}
                                                            soatlik haq oladi.
                                                            Yangi o‘qituvchilar
                                                            dastlabki
                                                            fikr-mulohazalarni
                                                            to‘plash uchun
                                                            pastroq narxdan
                                                            boshlashadi.
                                                        </>
                                                    ) : locale === 'ru' ? (
                                                        <>
                                                            Преподаватели с
                                                            вашим уровнем обычно
                                                            берут{' '}
                                                            <b className="dark:text-white">
                                                                80 000 – 120 000
                                                                сум
                                                            </b>{' '}
                                                            в час. Новые
                                                            преподаватели часто
                                                            начинают с меньшей
                                                            суммы для первых
                                                            отзывов.
                                                        </>
                                                    ) : (
                                                        <>
                                                            Most teachers with
                                                            your scores charge{' '}
                                                            <b className="dark:text-white">
                                                                80 000 – 120 000
                                                                so'm
                                                            </b>{' '}
                                                            per hour. New
                                                            teachers often start
                                                            lower to collect
                                                            first reviews.
                                                        </>
                                                    )}
                                                </div>
                                                <InputError
                                                    message={errors.price}
                                                />
                                            </div>
                                        </div>

                                        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/50">
                                            <input
                                                type="hidden"
                                                name="accepts_institutional_vouchers"
                                                value="0"
                                            />
                                            <input
                                                id="accepts_institutional_vouchers"
                                                type="checkbox"
                                                name="accepts_institutional_vouchers"
                                                value="1"
                                                defaultChecked={Boolean(
                                                    auth.user.teacher_profile
                                                        ?.accepts_institutional_vouchers,
                                                )}
                                                className="mt-1 h-4 w-4 rounded border-slate-300"
                                            />
                                            <label
                                                htmlFor="accepts_institutional_vouchers"
                                                className="cursor-pointer text-sm"
                                            >
                                                <div className="font-semibold text-slate-900 dark:text-white">
                                                    Accept Partner Center Bulk Vouchers
                                                </div>
                                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                                    Opt in to receive students booking with prepaid learning center vouchers (within each batch price cap).
                                                </p>
                                            </label>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                // Redesigned Pupil View Layout
                                <>
                                    {/* Eyebrow & Hero Header */}
                                    <div className="hero shadow-md">
                                        <svg
                                            className="naqsh"
                                            viewBox="0 0 80 80"
                                            fill="none"
                                            stroke="#A9C6E8"
                                            strokeWidth="1.1"
                                        >
                                            <path d="M40 6 L52 28 L74 40 L52 52 L40 74 L28 52 L6 40 L28 28 Z" />
                                            <path d="M40 20 L47 33 L60 40 L47 47 L40 60 L33 47 L20 40 L33 33 Z" />
                                            <circle cx="40" cy="40" r="5" />
                                        </svg>
                                        <div className="eyebrow">
                                            Pupil settings
                                        </div>
                                        <h1>Your profile</h1>
                                        <p>
                                            Customize how teachers and
                                            conversation partners see you during
                                            matching.
                                        </p>
                                    </div>

                                    {/* Tabs */}
                                    <div className="tabs">
                                        <Link
                                            href="/settings/profile"
                                            className="tab active"
                                        >
                                            Profile
                                        </Link>
                                        <Link
                                            href="/settings/security"
                                            className="tab"
                                        >
                                            Security
                                        </Link>
                                        <Link
                                            href="/settings/appearance"
                                            className="tab"
                                        >
                                            Appearance
                                        </Link>
                                    </div>

                                    {/* 1. Basics */}
                                    <div className="sec">
                                        <div className="sec-head">
                                            <h2>The basics</h2>
                                            <p>
                                                Your name, photo, and one line
                                                about your conversation style or
                                                goal.
                                            </p>
                                        </div>
                                        <div className="card shadow-sm">
                                            <div className="field">
                                                <label>Profile picture</label>
                                                <div className="photo-row">
                                                    {avatarPreview ? (
                                                        <img
                                                            src={avatarPreview}
                                                            alt="Avatar"
                                                            className="h-[92px] w-[92px] flex-shrink-0 rounded-[24px] border border-[#E6E9F2] object-cover"
                                                        />
                                                    ) : (
                                                        <div className="photo-preview">
                                                            {getInitials(
                                                                auth.user
                                                                    .name ||
                                                                    auth.user
                                                                        .full_name ||
                                                                    '',
                                                            )}
                                                        </div>
                                                    )}
                                                    <div>
                                                        <label
                                                            className="upload-btn"
                                                            htmlFor="photo-file"
                                                        >
                                                            <Upload className="h-3.5 w-3.5" />
                                                            Upload photo
                                                        </label>
                                                        <input
                                                            type="file"
                                                            name="avatar"
                                                            id="photo-file"
                                                            accept="image/*"
                                                            hidden
                                                            onChange={
                                                                handleAvatarSelect
                                                            }
                                                        />
                                                        <div className="photo-note">
                                                            Use a clear picture
                                                            of yourself, or
                                                            choose from our
                                                            default presets.
                                                        </div>
                                                        <InputError
                                                            message={
                                                                errors.avatar
                                                            }
                                                            className="mt-1"
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="field">
                                                <label>
                                                    Display name{' '}
                                                    <span className="hint">
                                                        How teachers and
                                                        partners address you
                                                    </span>
                                                </label>
                                                <input
                                                    type="text"
                                                    name="name"
                                                    defaultValue={
                                                        auth.user.name ||
                                                        auth.user.full_name ||
                                                        ''
                                                    }
                                                    required
                                                />
                                                <InputError
                                                    message={errors.name}
                                                    className="mt-1"
                                                />
                                            </div>
                                            <div className="field">
                                                <label>
                                                    Headline{' '}
                                                    <span className="hint">
                                                        A brief description
                                                        about your learning
                                                        objective
                                                    </span>
                                                </label>
                                                <input
                                                    type="text"
                                                    name="headline"
                                                    placeholder="e.g. Intermediate speaker trying to conquer English-speaking anxiety."
                                                    maxLength={90}
                                                    value={pupilHeadline}
                                                    onChange={(e) =>
                                                        setPupilHeadline(
                                                            e.target.value,
                                                        )
                                                    }
                                                />
                                                <div className="char-count">
                                                    {pupilHeadline.length} / 90
                                                </div>
                                                <InputError
                                                    message={errors.headline}
                                                    className="mt-1"
                                                />
                                            </div>
                                            <div className="field">
                                                <label>About you</label>
                                                <textarea
                                                    name="bio"
                                                    placeholder="Introduce yourself. What are your main struggles in English? What hobbies do you like to talk about?"
                                                    maxLength={600}
                                                    value={pupilBio}
                                                    onChange={(e) =>
                                                        setPupilBio(
                                                            e.target.value,
                                                        )
                                                    }
                                                ></textarea>
                                                <div className="char-count">
                                                    {pupilBio.length} / 600
                                                </div>
                                                <InputError
                                                    message={errors.bio}
                                                    className="mt-1"
                                                />
                                            </div>

                                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                                <div className="field">
                                                    <label>{t('settings.country_label') || 'Country / Nationality'}</label>
                                                    <select
                                                        name="country_code"
                                                        value={pupilCountryCode}
                                                        onChange={(e) => setPupilCountryCode(e.target.value)}
                                                        className="w-full rounded-[14px] border border-[#E6E9F2] bg-white px-4 py-3 text-sm text-[#22284A] focus:border-[#1E2A5A] focus:outline-none dark:border-white/10 dark:bg-card dark:text-gray-100 dark:focus:border-brand-yellow"
                                                    >
                                                        {COUNTRY_OPTIONS.map((c) => (
                                                            <option key={c.code} value={c.code}>
                                                                {c.flag} {t(c.nameKey) || c.defaultName}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>
                                                <div className="field">
                                                    <label>{t('settings.city_label') || 'City'}</label>
                                                    <input
                                                        type="text"
                                                        name="city"
                                                        placeholder={t('settings.city_placeholder') || 'e.g. Tashkent, Samarkand, London'}
                                                        maxLength={100}
                                                        value={pupilCity}
                                                        onChange={(e) => setPupilCity(e.target.value)}
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* 2. Contact details (private) */}
                                    <div className="sec">
                                        <div className="sec-head">
                                            <h2>Contact details</h2>
                                            <p>
                                                Never shown to other students or
                                                teachers. Used strictly for
                                                notifications and
                                                authentication.
                                            </p>
                                        </div>
                                        <div className="card shadow-sm">
                                            <div className="row2 mb-4">
                                                <div className="field">
                                                    <label className="flex items-center gap-2">
                                                        Email address
                                                        <span className="private-tag">
                                                            <Lock className="h-2.5 w-2.5" />{' '}
                                                            Private
                                                        </span>
                                                    </label>
                                                    <input
                                                        type="email"
                                                        name="email"
                                                        defaultValue={
                                                            auth.user.email
                                                        }
                                                        required
                                                    />
                                                    <InputError
                                                        message={errors.email}
                                                        className="mt-1"
                                                    />
                                                </div>
                                                <div id="phone" className="field scroll-mt-24">
                                                    <label className="flex items-center gap-2">
                                                        {t('auth.phone_number') || 'Phone number'}
                                                        <span className="private-tag">
                                                            <Lock className="h-2.5 w-2.5" />{' '}
                                                            Private
                                                        </span>
                                                    </label>
                                                    <input
                                                        type="tel"
                                                        name="phone_number"
                                                        defaultValue={
                                                            auth.user.phone_number ||
                                                            auth.user.pupil_profile?.phone_number ||
                                                            ''
                                                        }
                                                        placeholder="+998 90 123 45 67"
                                                    />
                                                    <InputError
                                                        message={
                                                            errors.phone_number
                                                        }
                                                        className="mt-1"
                                                    />
                                                </div>
                                            </div>
                                            <div className="row2">
                                                <div className="field">
                                                    <label>
                                                        {t('auth.gender')}
                                                    </label>
                                                    <select
                                                        name="gender"
                                                        defaultValue={String(
                                                            auth.user.gender ===
                                                                'prefer_not_to_say'
                                                                ? ''
                                                                : auth.user
                                                                      .gender ||
                                                                      '',
                                                        )}
                                                        required
                                                        className="w-full rounded-[14px] border border-[#E6E9F2] bg-white px-4 py-3.5 text-base text-[#22284A] focus:border-[#1E2A5A] focus:outline-none dark:border-white/10 dark:bg-card dark:text-gray-100 dark:focus:border-brand-yellow"
                                                    >
                                                        {(!auth.user.gender ||
                                                            auth.user.gender ===
                                                                'prefer_not_to_say') && (
                                                            <option
                                                                value=""
                                                                disabled
                                                                hidden
                                                            >
                                                                {t(
                                                                    'auth.select_gender',
                                                                )}
                                                            </option>
                                                        )}
                                                        <option value="male">
                                                            {t(
                                                                'auth.gender_male',
                                                            )}
                                                        </option>
                                                        <option value="female">
                                                            {t(
                                                                'auth.gender_female',
                                                            )}
                                                        </option>
                                                    </select>
                                                    <InputError
                                                        message={errors.gender}
                                                        className="mt-1"
                                                    />
                                                </div>
                                            </div>
                                            <div className="mt-4">
                                                <LearningCenterField
                                                    role="pupil"
                                                    centers={learningCenters}
                                                    choice={lcChoice}
                                                    centerId={lcId}
                                                    otherName={lcOtherName}
                                                    status={auth.user.learning_center_status}
                                                    verifiedCenterName={auth.user.learning_center?.name}
                                                    locked={Boolean(auth.user.is_learning_center_locked)}
                                                    onChoiceChange={setLcChoice}
                                                    onCenterIdChange={setLcId}
                                                    onOtherNameChange={setLcOtherName}
                                                    errors={{
                                                        learning_center_choice: errors.learning_center_choice,
                                                        learning_center_id: errors.learning_center_id,
                                                        other_learning_center_name: errors.other_learning_center_name,
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {/* 3. IELTS Target Metrics */}
                                    <div className="sec">
                                        <div className="sec-head">
                                            <h2>
                                                IELTS Target Metrics{' '}
                                                <span className="req">
                                                    ConvoMate Path
                                                </span>
                                            </h2>
                                            <p>
                                                Your previous target metrics and
                                                certificates checked to optimize
                                                matches.
                                            </p>
                                        </div>
                                        <div className="card shadow-sm">
                                            <div className="row2 mb-6">
                                                <div className="field">
                                                    <label>
                                                        Target IELTS overall
                                                        band
                                                    </label>
                                                    <input
                                                        type="text"
                                                        name="target_overall_band"
                                                        value={
                                                            targetOverallBand
                                                        }
                                                        onChange={(e) =>
                                                            setTargetOverallBand(
                                                                e.target.value,
                                                            )
                                                        }
                                                        inputMode="decimal"
                                                        placeholder="e.g. 7.5"
                                                    />
                                                    <InputError
                                                        message={
                                                            errors.target_overall_band
                                                        }
                                                        className="mt-1"
                                                    />
                                                </div>
                                                <div className="field">
                                                    <label>
                                                        Target Speaking band{' '}
                                                        <span className="hint">
                                                            Matches you with
                                                            optimal peers
                                                        </span>
                                                    </label>
                                                    <input
                                                        type="text"
                                                        name="target_speaking_band"
                                                        value={
                                                            targetSpeakingBand
                                                        }
                                                        onChange={(e) =>
                                                            setTargetSpeakingBand(
                                                                e.target.value,
                                                            )
                                                        }
                                                        inputMode="decimal"
                                                        placeholder="e.g. 7.0"
                                                    />
                                                    <InputError
                                                        message={
                                                            errors.target_speaking_band
                                                        }
                                                        className="mt-1"
                                                    />
                                                </div>
                                            </div>

                                            <div className="field">
                                                <label>
                                                    Diagnostic Test Results /
                                                    Certificates
                                                </label>
                                                {pupilCerts.map(
                                                    (c: any, index: number) => (
                                                        <div
                                                            key={c.id || index}
                                                            className="cert-row shadow-sm"
                                                        >
                                                            <input
                                                                type="text"
                                                                name={`certificates[${index}][title]`}
                                                                value={c.title}
                                                                onChange={(e) =>
                                                                    updatePupilCertTitle(
                                                                        index,
                                                                        e.target
                                                                            .value,
                                                                    )
                                                                }
                                                                placeholder="Certificate title..."
                                                                className="w-full border-none bg-transparent p-1 text-sm font-bold focus:border-none focus:ring-0 focus:outline-none"
                                                                required
                                                            />
                                                            {c.file_url ? (
                                                                <a
                                                                    href={
                                                                        c.file_url
                                                                    }
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="cert-file flex items-center gap-1.5"
                                                                >
                                                                    📎{' '}
                                                                    {c.file_name ||
                                                                        'View file'}
                                                                </a>
                                                            ) : (
                                                                <label
                                                                    className="cert-file flex cursor-pointer items-center gap-1.5"
                                                                    htmlFor={`pupil-file-${index}`}
                                                                >
                                                                    <Upload className="h-3.5 w-3.5" />{' '}
                                                                    Upload
                                                                </label>
                                                            )}
                                                            <input
                                                                type="file"
                                                                id={`pupil-file-${index}`}
                                                                name={`ielts_certificates[${index}]`}
                                                                accept=".pdf,.png,.jpg,.jpeg,.svg,.webp,.gif"
                                                                hidden
                                                                onChange={(e) =>
                                                                    handlePupilCertFileSelect(
                                                                        index,
                                                                        e,
                                                                    )
                                                                }
                                                            />
                                                            <input
                                                                type="hidden"
                                                                name={`certificates[${index}][file_url]`}
                                                                value={
                                                                    c.file_url ||
                                                                    ''
                                                                }
                                                            />
                                                            <input
                                                                type="hidden"
                                                                name={`certificates[${index}][file_name]`}
                                                                value={
                                                                    c.file_name ||
                                                                    ''
                                                                }
                                                            />
                                                            <input
                                                                type="hidden"
                                                                name={`certificates[${index}][status]`}
                                                                value={
                                                                    c.status ||
                                                                    'pending'
                                                                }
                                                            />

                                                            {c.status ===
                                                            'verified' ? (
                                                                <span className="cert-status verified">
                                                                    ✓ Verified
                                                                </span>
                                                            ) : (
                                                                <span className="cert-status pending">
                                                                    Under review
                                                                </span>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    removePupilCertificate(
                                                                        index,
                                                                    )
                                                                }
                                                                className="p-2 text-red-500 transition hover:text-red-700"
                                                            >
                                                                <Trash2 className="h-4 w-4" />
                                                            </button>
                                                        </div>
                                                    ),
                                                )}

                                                <button
                                                    type="button"
                                                    onClick={
                                                        addPupilCertificate
                                                    }
                                                    className="add-cert mt-2 flex items-center gap-1 text-[#1E2A5A] hover:underline"
                                                >
                                                    + Add diagnostic file /
                                                    certificate
                                                </button>
                                                <div className="verify-note">
                                                    Uploading official results
                                                    helps us optimize
                                                    matchmaking parameters to
                                                    pair you with partners of
                                                    complementary fluency bands.
                                                    Verified results display on
                                                    your target charts.
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* 4. Conversational Focus Areas */}
                                    <div className="sec">
                                        <div className="sec-head">
                                            <h2>My conversational goals</h2>
                                            <p>
                                                Shown as profile focus areas.
                                                Select the types of sessions you
                                                want to run.
                                            </p>
                                        </div>
                                        <div className="card shadow-sm">
                                            <div className="focus-grid">
                                                {[
                                                    {
                                                        val: 'freestyle conversation',
                                                        label: 'Freestyle conversation',
                                                    },
                                                    {
                                                        val: 'practice q&a',
                                                        label: 'Practice Q&A',
                                                    },
                                                    {
                                                        val: 'ielts speaking mock',
                                                        label: 'IELTS Speaking mock',
                                                    },
                                                    {
                                                        val: 'job interview prep',
                                                        label: 'Job interview prep',
                                                    },
                                                    {
                                                        val: 'vocabulary expansion',
                                                        label: 'Vocabulary expansion',
                                                    },
                                                    {
                                                        val: 'business english',
                                                        label: 'Business English',
                                                    },
                                                ].map((tag) => {
                                                    const isChecked =
                                                        pupilLabels.includes(
                                                            tag.val,
                                                        );
                                                    return (
                                                        <label
                                                            key={tag.val}
                                                            className={`check ${isChecked ? 'checked' : ''}`}
                                                        >
                                                            <input
                                                                type="checkbox"
                                                                name="labels[]"
                                                                value={tag.val}
                                                                checked={
                                                                    isChecked
                                                                }
                                                                onChange={() =>
                                                                    togglePupilLabel(
                                                                        tag.val,
                                                                    )
                                                                }
                                                                className="hidden"
                                                            />
                                                            <div
                                                                className={`box border transition-all ${
                                                                    isChecked
                                                                        ? 'border-[#1E2A5A] bg-[#1E2A5A]'
                                                                        : 'border-[#C9CFDE]'
                                                                }`}
                                                            >
                                                                <svg
                                                                    viewBox="0 0 16 16"
                                                                    fill="none"
                                                                    strokeLinecap="round"
                                                                    className={`h-3 w-3 stroke-white stroke-[3px] transition-opacity ${
                                                                        isChecked
                                                                            ? 'opacity-100'
                                                                            : 'opacity-0'
                                                                    }`}
                                                                >
                                                                    <path d="M3 8.5 L6.5 12 L13 4.5" />
                                                                </svg>
                                                            </div>
                                                            <span className="check-label">
                                                                {tag.label}
                                                            </span>
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                </>
                            )}

                            {/* Section 3: Verification status warning & Submit action bar */}
                            <div className="mt-8 grid grid-cols-1 gap-8 border-t border-brand-pale-blue/20 pt-8 lg:grid-cols-12 dark:border-white/10">
                                <div className="lg:col-span-4">
                                    {mustVerifyEmail &&
                                        auth.user.email_verified_at ===
                                            null && (
                                            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10">
                                                <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                                                    {t(
                                                        'profile.email_unverified',
                                                    )}{' '}
                                                    <Link
                                                        href={send()}
                                                        as="button"
                                                        className="font-bold text-amber-900 underline transition-colors hover:text-amber-950 dark:text-amber-200 dark:hover:text-amber-100"
                                                    >
                                                        {t(
                                                           'profile.resend_btn',
                                                        )}
                                                    </Link>
                                                </p>
                                                {status ===
                                                    'verification-link-sent' && (
                                                    <div className="mt-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                                                        {t(
                                                            'profile.resend_sent',
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                </div>
                                <div className="flex flex-col items-end gap-3 lg:col-span-8">
                                    {processing && (
                                        <div className="flex w-full items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50/90 p-4 text-blue-900 shadow-sm animate-pulse dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
                                            <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#1E2A5A] border-t-transparent flex-shrink-0 dark:border-white" />
                                            <div className="text-left">
                                                <p className="text-sm font-bold text-[#1E2A5A] dark:text-white">
                                                    Uploading media & saving profile...
                                                </p>
                                                <p className="text-xs text-[#6B7394] dark:text-gray-400">
                                                    Please wait while your files are being uploaded and processed. Do not close or refresh this page.
                                                </p>
                                            </div>
                                        </div>
                                    )}
                                    <div className="flex items-center justify-end gap-4">
                                        <button
                                            type="button"
                                            onClick={() => window.location.reload()}
                                            disabled={processing}
                                            className="cursor-pointer rounded-full border-0 bg-transparent px-8 py-3.5 text-sm font-bold text-[#1E2A5A] transition-all hover:bg-neutral-100 disabled:opacity-50 dark:text-gray-300 dark:hover:bg-white/10"
                                        >
                                            Discard Changes
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={processing || hasCertScoreErrors}
                                            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-full border-0 bg-[#F7DE8B] px-12 py-4 text-sm font-bold text-[#1E2A5A] shadow-lg transition-all duration-200 hover:translate-y-[-2px] hover:shadow-xl active:scale-95 disabled:pointer-events-none disabled:opacity-50 dark:bg-brand-yellow dark:text-[#061445]"
                                            data-test="update-profile-button"
                                        >
                                            {processing ? (
                                                <>
                                                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#1E2A5A] border-t-transparent dark:border-[#061445]" />
                                                    {progress && typeof progress.percentage === 'number' && progress.percentage > 0
                                                        ? `Uploading (${progress.percentage}%)...`
                                                        : 'Saving...'}
                                                </>
                                            ) : (
                                                t('profile.save')
                                            )}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </>
                    )}
                </Form>

                {/* Section: Partner Center & Partner Pass Membership (Pupils) */}
                {auth?.user?.role === 'pupil' && (
                    <div className="mx-auto max-w-[760px] px-4 pb-12">
                        <div className="grid grid-cols-1 gap-8 border-t border-brand-pale-blue/20 pt-12 lg:grid-cols-12 dark:border-white/10">
                            <div className="space-y-2 lg:col-span-4">
                                <h3 className="text-xl font-extrabold text-[#1E2A5A] dark:text-white">
                                    Partner Pass & Center Perk
                                </h3>
                                <p className="text-sm font-medium text-[#6B7394] dark:text-gray-400">
                                    Link your learning center code or activate a monthly Partner Pass for unlimited peer speaking practice.
                                </p>
                            </div>
                            <div className="shadow-ambient space-y-6 rounded-[32px] border border-brand-pale-blue/30 bg-white p-8 lg:col-span-8 dark:border-white/10 dark:bg-card">
                                {/* Current P2P Quota / Membership Tier */}
                                <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#D4E2F4] bg-[#EEF4FB] p-4 sm:flex-row sm:items-center dark:border-white/10 dark:bg-white/5">
                                    <div className="flex items-start gap-3">
                                        <Crown className="mt-0.5 h-5 w-5 text-[#1E2A5A] dark:text-brand-yellow" />
                                        <div>
                                            <div className="text-sm font-bold text-[#1E2A5A] dark:text-white">
                                                {activePartnerPass
                                                    ? 'Partner Pass Active · Unlimited P2P Practice'
                                                    : p2pQuota?.tier === 'partner_attributed'
                                                      ? `${p2pQuota.partner_name || 'Partner Center'} Member · 2x Daily P2P (${p2pQuota.daily_limit_minutes} min/day)`
                                                      : `Standard Plan · ${p2pQuota?.daily_limit_minutes ?? 60} min/day P2P Speaking`}
                                            </div>
                                            <div className="text-xs text-[#6B7394] dark:text-slate-400">
                                                {activePartnerPass
                                                    ? `Expires ${new Date(activePartnerPass.expires_at).toLocaleDateString()}`
                                                    : `Remaining today: ${p2pQuota?.remaining_minutes ?? 60} minutes`}
                                            </div>
                                        </div>
                                    </div>
                                    {pageProps.integrations?.writing_mentor_enabled && (
                                        <a
                                            href="/integrations/writing-mentor/launch"
                                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E2A5A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1E2A5A]/90 dark:bg-brand-yellow dark:text-[#061445]"
                                        >
                                            Open WritingMentor
                                        </a>
                                    )}
                                </div>

                                {/* Activate Partner Pass Code */}
                                <div className="space-y-2">
                                    <label className="text-sm font-bold text-[#1E2A5A] dark:text-white">
                                        Activate Partner Pass Seat Code
                                    </label>
                                    <div className="flex flex-col gap-2 sm:flex-row">
                                        <input
                                            type="text"
                                            value={passCodeInput}
                                            onChange={(e) => setPassCodeInput(e.target.value)}
                                            placeholder="Enter PASS-XXXXXX code"
                                            className="flex-1 rounded-xl border border-[#E6E9F2] bg-[#FAFBFD] px-3.5 py-2.5 text-sm dark:border-white/10 dark:bg-white/5 dark:text-white"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (!passCodeInput.trim()) return;
                                                router.post(
                                                    redeemCode.url(),
                                                    { pass_code: passCodeInput },
                                                    {
                                                        preserveScroll: true,
                                                        onSuccess: () => {
                                                            setPassCodeInput('');
                                                            toast.success('Partner Pass activated!');
                                                        },
                                                        onError: (err: any) =>
                                                            toast.error(err.pass_code || Object.values(err)[0] || 'Invalid code'),
                                                    },
                                                );
                                            }}
                                            className="cursor-pointer rounded-xl bg-[#1E2A5A] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1E2A5A]/90 dark:bg-brand-yellow dark:text-[#061445]"
                                        >
                                            Activate Pass
                                        </button>
                                    </div>
                                </div>

                                {/* Self-Purchase B2C Partner Pass */}
                                {!activePartnerPass && (
                                    <div className="rounded-2xl border border-[#E6E9F2] p-4 dark:border-white/10">
                                        {pendingPartnerPass ? (
                                            <div className="space-y-3">
                                                <div className="text-sm font-bold text-amber-700 dark:text-amber-300">
                                                    Pending Partner Pass Order ·{' '}
                                                    {new Intl.NumberFormat('en-US').format(pendingPartnerPass.gross_amount)} UZS
                                                </div>
                                                <p className="text-xs text-[#6B7394] dark:text-slate-400">
                                                    Transfer to card {pageProps.payment?.card_number || 'provided by ConvoMate'} and upload your receipt or transfer note below.
                                                </p>
                                                <div className="flex flex-col gap-2 sm:flex-row">
                                                    <input
                                                        type="text"
                                                        value={receiptTextInput}
                                                        onChange={(e) => setReceiptTextInput(e.target.value)}
                                                        placeholder="Transfer time / last 4 digits"
                                                        className="flex-1 rounded-xl border border-[#E6E9F2] bg-[#FAFBFD] px-3 py-2 text-xs dark:border-white/10 dark:bg-white/5"
                                                    />
                                                    <input
                                                        type="file"
                                                        accept=".jpg,.jpeg,.png,.webp,.pdf"
                                                        onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
                                                        className="text-xs"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            router.post(
                                                                uploadReceipt.url(pendingPartnerPass.id),
                                                                {
                                                                    receipt_text: receiptTextInput,
                                                                    receipt: receiptFile,
                                                                },
                                                                {
                                                                    forceFormData: true,
                                                                    preserveScroll: true,
                                                                    onSuccess: () => {
                                                                        setReceiptTextInput('');
                                                                        setReceiptFile(null);
                                                                        toast.success('Receipt submitted for confirmation.');
                                                                    },
                                                                    onError: (err: any) =>
                                                                        toast.error(String(Object.values(err)[0] || 'Upload failed')),
                                                                },
                                                            );
                                                        }}
                                                        className="cursor-pointer rounded-xl bg-[#F7DE8B] px-4 py-2 text-xs font-bold text-[#1E2A5A]"
                                                    >
                                                        Submit Receipt
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                                                <div>
                                                    <div className="text-sm font-bold text-[#1E2A5A] dark:text-white">
                                                        Get Unlimited Partner Pass ({partnerPassPricing?.partner_pass_default_days ?? 30} days)
                                                    </div>
                                                    <div className="text-xs text-[#6B7394] dark:text-slate-400">
                                                        {new Intl.NumberFormat('en-US').format(partnerPassPricing?.partner_pass_b2c_price_uzs ?? 30000)} UZS · Unlimited daily P2P speaking sessions
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        router.post(
                                                            purchaseRetail.url(),
                                                            {},
                                                            {
                                                                preserveScroll: true,
                                                                onSuccess: () => toast.success('Partner Pass order created!'),
                                                                onError: (err: any) =>
                                                                    toast.error(String(Object.values(err)[0] || 'Could not start order')),
                                                            },
                                                        )
                                                    }
                                                    className="cursor-pointer rounded-xl bg-[#F7DE8B] px-4 py-2 text-xs font-bold text-[#1E2A5A] hover:bg-[#F0CE5F]"
                                                >
                                                    Buy Partner Pass
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Link Partner Center Promo Code (24h Window) */}
                                <div className="space-y-2 border-t border-[#E6E9F2] pt-4 dark:border-white/10">
                                    <label className="flex items-center gap-1.5 text-sm font-bold text-[#1E2A5A] dark:text-white">
                                        <Building2 className="h-4 w-4" />
                                        Learning Center Promo Code (2x Daily P2P Bonus)
                                    </label>
                                    <div className="flex flex-col gap-2 sm:flex-row">
                                        <input
                                            type="text"
                                            value={partnerCodeInput}
                                            onChange={(e) => setPartnerCodeInput(e.target.value)}
                                            placeholder="Enter center promo code"
                                            className="flex-1 rounded-xl border border-[#E6E9F2] bg-[#FAFBFD] px-3.5 py-2.5 text-sm dark:border-white/10 dark:bg-white/5 dark:text-white"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => {
                                                if (!partnerCodeInput.trim()) return;
                                                router.post(
                                                    applyCode.url(),
                                                    { partner_code: partnerCodeInput },
                                                    {
                                                        preserveScroll: true,
                                                        onSuccess: () => {
                                                            setPartnerCodeInput('');
                                                            toast.success('Account linked to learning center!');
                                                        },
                                                        onError: (err: any) =>
                                                            toast.error(err.partner_code || Object.values(err)[0] || 'Could not apply code'),
                                                    },
                                                );
                                            }}
                                            className="cursor-pointer rounded-xl border border-[#E6E9F2] px-4 py-2.5 text-sm font-bold text-[#1E2A5A] hover:bg-[#EEF4FB] dark:border-white/10 dark:text-white dark:hover:bg-white/10"
                                        >
                                            Link Center
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Section: Connected Services & Notifications */}
                <div className="mx-auto max-w-[760px] px-4 pb-12">
                    <div className="grid grid-cols-1 gap-8 border-t border-brand-pale-blue/20 pt-12 lg:grid-cols-12 dark:border-white/10">
                        <div className="space-y-2 lg:col-span-4">
                            <h3 className="text-xl font-extrabold text-[#1E2A5A] dark:text-white">
                                {t('profile.connected_services') || 'Connected Services'}
                            </h3>
                            <p className="text-sm font-medium text-[#6B7394] dark:text-gray-400">
                                {t('profile.connected_services_desc') ||
                                    'Manage notification channels, Telegram alerts, and calendar synchronization.'}
                            </p>
                        </div>
                        <div className="shadow-ambient space-y-6 rounded-[32px] border border-brand-pale-blue/30 bg-white p-8 lg:col-span-8 dark:border-white/10 dark:bg-card">
                            <TelegramSettingsCard user={auth.user} />
                            {auth?.user?.role === 'teacher' && (
                                <GoogleCalendarSettingsCard user={auth.user} />
                            )}
                        </div>
                    </div>
                </div>

                {/* Section 4: Delete Account */}
                <div className="mx-auto max-w-[760px] px-4 pb-20">
                    <div className="grid grid-cols-1 gap-8 border-t border-brand-pale-blue/20 pt-12 lg:grid-cols-12 dark:border-white/10">
                        <div className="space-y-2 lg:col-span-4">
                            <h3 className="text-xl font-extrabold text-red-600 dark:text-red-400">
                                Delete Account
                            </h3>
                            <p className="text-sm font-medium text-[#6B7394] dark:text-gray-400">
                                Permanently delete your account and all of its
                                resources.
                            </p>
                        </div>
                        <div className="shadow-ambient rounded-[32px] border border-brand-pale-blue/30 bg-white p-8 lg:col-span-8 dark:border-white/10 dark:bg-card">
                            <DeleteUser />
                        </div>
                    </div>
                </div>
            </div>

            <CertificatePreviewModal
                isOpen={Boolean(selectedCertForPreview)}
                onClose={() => setSelectedCertForPreview(null)}
                certificate={selectedCertForPreview}
            />
        </>
    );
}

Profile.layout = {
    breadcrumbs: [
        {
            title: 'Profile settings',
            href: edit(),
        },
    ],
};
