import { useEffect, useState } from 'react';
import { Head } from '@inertiajs/react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import '@/types/telegram.d';
import convomateLogo from '../../../images/logo-nz.png';
import convomateRays from '../../../images/logo-nz-rays.png';

interface TelegramWelcomeProps {
    botUsername?: string;
}

export default function TelegramWelcome({
    botUsername = 'EnglishSpeakingBot',
}: TelegramWelcomeProps) {
    const [activeTab, setActiveTab] = useState<'register' | 'link'>('register');
    const [telegramName, setTelegramName] = useState<string>('');
    const [telegramUsername, setTelegramUsername] = useState<string>('');
    const [initData, setInitData] = useState<string>('');

    // Google handoff state
    const [googleLoading, setGoogleLoading] = useState<boolean>(false);
    const [googleError, setGoogleError] = useState<string>('');
    const [googleHandoffUrl, setGoogleHandoffUrl] = useState<string | null>(null);
    const [checkingReturn, setCheckingReturn] = useState<boolean>(false);

    // Quick Sign-Up state
    const [name, setName] = useState<string>('');
    const [email, setEmail] = useState<string>('');
    const [role, setRole] = useState<'pupil' | 'teacher'>('pupil');
    const [level, setLevel] = useState<string>('pre-intermediate');
    const [age, setAge] = useState<string>('20');
    const [phoneNumber, setPhoneNumber] = useState<string>('');
    const [regProcessing, setRegProcessing] = useState<boolean>(false);
    const [regError, setRegError] = useState<string>('');

    // Link Account state
    const [linkStep, setLinkStep] = useState<'email' | 'code'>('email');
    const [linkEmail, setLinkEmail] = useState<string>('');
    const [linkCode, setLinkCode] = useState<string>('');
    const [linkProcessing, setLinkProcessing] = useState<boolean>(false);
    const [linkError, setLinkError] = useState<string>('');
    const [linkSuccess, setLinkSuccess] = useState<string>('');
    const [isTelegramEnv, setIsTelegramEnv] = useState<boolean>(true);

    useEffect(() => {
        if (typeof window === 'undefined') return;

        const webApp = window.Telegram?.WebApp;
        if (webApp && webApp.initData) {
            setInitData(webApp.initData);
            setIsTelegramEnv(true);

            const user = webApp.initDataUnsafe?.user;
            if (user) {
                const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ');
                setTelegramName(fullName || user.first_name || '');
                setName(fullName || user.first_name || '');
                if (user.username) {
                    setTelegramUsername(user.username);
                }
            }
        } else {
            setIsTelegramEnv(false);
        }
    }, []);

    const handleQuickRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setRegError('');

        if (!initData) {
            setRegError('Please open this page inside Telegram (@EnglishSpeakingBot) for Quick Sign-Up, or use standard Web Sign-Up.');
            return;
        }

        setRegProcessing(true);

        try {
            const res = await fetch('/telegram/quick-register', {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
                body: JSON.stringify({
                    initData,
                    name: name.trim(),
                    email: email.trim(),
                    role,
                    level,
                    age: parseInt(age, 10) || 20,
                    phone_number: phoneNumber.trim(),
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                setRegError(data.error || 'Failed to complete registration. Please check your information.');
                setRegProcessing(false);
                return;
            }

            if (data.status === 'authenticated') {
                try {
                    sessionStorage.removeItem('convomate_tma_auth_hash');
                } catch {
                    // Ignore storage restrictions
                }
                window.location.href = data.redirect || '/dashboard';
            }
        } catch {
            setRegError('Network error. Please try again.');
            setRegProcessing(false);
        }
    };

    const handleSendLinkCode = async (e: React.FormEvent) => {
        e.preventDefault();
        setLinkError('');
        setLinkSuccess('');

        if (!initData) {
            setLinkError('Please open this page inside Telegram (@EnglishSpeakingBot) to link your Telegram account.');
            return;
        }

        setLinkProcessing(true);

        try {
            const res = await fetch('/telegram/send-link-code', {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
                body: JSON.stringify({
                    initData,
                    email: linkEmail.trim(),
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                setLinkError(data.error || 'Failed to send verification code.');
                setLinkProcessing(false);
                return;
            }

            setLinkSuccess(`Verification code sent to ${data.email}. Check your inbox or spam folder.`);
            setLinkStep('code');
            setLinkProcessing(false);
        } catch {
            setLinkError('Network error. Please try again.');
            setLinkProcessing(false);
        }
    };

    const handleVerifyLinkCode = async (e: React.FormEvent) => {
        e.preventDefault();
        setLinkError('');
        setLinkProcessing(true);

        try {
            const res = await fetch('/telegram/verify-link-code', {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
                body: JSON.stringify({
                    initData,
                    email: linkEmail.trim(),
                    code: linkCode.trim(),
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                setLinkError(data.error || 'Invalid or expired verification code.');
                setLinkProcessing(false);
                return;
            }

            if (data.status === 'authenticated') {
                try {
                    sessionStorage.removeItem('convomate_tma_auth_hash');
                } catch {
                    // Ignore storage restrictions
                }
                window.location.href = data.redirect || '/dashboard';
            }
        } catch {
            setLinkError('Network error. Please try again.');
            setLinkProcessing(false);
        }
    };

    const openExternalGoogleUrl = (url: string) => {
        const webApp = window.Telegram?.WebApp;
        if (webApp?.openLink) {
            webApp.openLink(url, { try_instant_view: false });
        } else {
            window.open(url, '_blank', 'noopener,noreferrer');
        }
    };

    const handleContinueWithGoogle = async () => {
        setGoogleError('');

        if (!initData) {
            window.location.href = '/auth/google';
            return;
        }

        setGoogleLoading(true);

        try {
            const res = await fetch('/telegram/google-handoff', {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
                body: JSON.stringify({ initData }),
            });

            const data = await res.json();

            if (!res.ok) {
                setGoogleError(data.error || 'Could not start Google sign-in. Please try again.');
                setGoogleLoading(false);
                return;
            }

            if (data.status === 'authenticated' && data.redirect) {
                try {
                    sessionStorage.removeItem('convomate_tma_auth_hash');
                } catch {
                    // Ignore storage restrictions
                }
                window.location.href = data.redirect;
                return;
            }

            if (data.auth_url) {
                setGoogleHandoffUrl(data.auth_url);
                openExternalGoogleUrl(data.auth_url);
            }
        } catch {
            setGoogleError('Network error starting Google sign-in. Please try again.');
        } finally {
            setGoogleLoading(false);
        }
    };

    const handleCheckGoogleReturn = async () => {
        if (!initData) {
            return;
        }

        setCheckingReturn(true);
        setGoogleError('');

        try {
            const res = await fetch('/telegram/auth', {
                method: 'POST',
                credentials: 'include',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                },
                body: JSON.stringify({ initData }),
            });

            const data = await res.json();

            if (res.ok && (data.status === 'authenticated' || data.status === 'linked') && data.redirect) {
                try {
                    sessionStorage.removeItem('convomate_tma_auth_hash');
                } catch {
                    // Ignore storage restrictions
                }
                window.location.href = data.redirect;
                return;
            }

            setGoogleError('Still waiting — finish signing in with Google in your browser first, then tap Continue.');
        } catch {
            setGoogleError('Network error. Please try again.');
        } finally {
            setCheckingReturn(false);
        }
    };

    const levels = [
        { id: 'beginner', label: 'Beginner (A1-A2)' },
        { id: 'pre-intermediate', label: 'Intermediate (B1-B2)' },
        { id: 'upper-intermediate', label: 'Upper-Intermediate' },
        { id: 'advanced', label: 'Advanced (C1-C2)' },
        { id: 'ielts_band', label: 'IELTS Preparation' },
    ];

    return (
        <>
            <Head title="Welcome to ConvoMate" />

            <div className="min-h-screen bg-gradient-to-b from-brand-cream/40 via-background to-background text-foreground flex flex-col items-center justify-start p-4 sm:p-6 select-none">
                {/* Header Branding */}
                <div className="w-full max-w-md text-center pt-3 pb-4">
                    <div className="relative inline-flex items-center justify-center w-20 h-20 mb-3">
                        <img
                            src={convomateRays}
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none h-full w-full object-contain select-none"
                        />
                        <img
                            src={convomateLogo}
                            alt="ConvoMate"
                            className="absolute left-1/2 top-1/2 w-[64%] h-[64%] -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-sm animate-spin-y"
                        />
                    </div>
                    <h1 className="text-2xl font-extrabold tracking-tight text-foreground font-display">
                        ConvoMate
                    </h1>
                    <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                        {telegramName ? `Welcome, ${telegramName}!` : 'Live 1-on-1 English Speaking Practice'}
                    </p>
                    {telegramUsername && (
                        <span className="inline-block text-[11px] font-medium text-sky-600 dark:text-sky-400 mt-0.5">
                            @{telegramUsername}
                        </span>
                    )}
                </div>

                {/* Main Card */}
                <div className="w-full max-w-md bg-card/90 backdrop-blur-sm border border-border/80 rounded-2xl shadow-lg p-5">
                    {!isTelegramEnv && (
                        <div className="mb-4 rounded-2xl border border-sky-500/20 bg-sky-50 dark:bg-sky-950/30 p-3 text-xs text-sky-900 dark:text-sky-200 flex flex-col gap-1">
                            <span className="font-semibold">Visiting outside Telegram?</span>
                            <span>
                                This page is designed for the Telegram Mini App. Open it via{' '}
                                <a href={`https://t.me/${botUsername}`} target="_blank" rel="noopener noreferrer" className="font-bold underline hover:text-sky-700">
                                    @{botUsername}
                                </a>{' '}
                                or continue using our{' '}
                                <a href="/login" className="underline font-bold hover:text-sky-700">
                                    Web Login
                                </a>{' '}
                                or{' '}
                                <a href="/register" className="underline font-bold hover:text-sky-700">
                                    Web Sign-Up
                                </a>.
                            </span>
                        </div>
                    )}

                    {/* Mode Toggle Tabs */}
                    <div className="grid grid-cols-2 p-1 bg-muted/70 rounded-xl mb-5 text-sm font-semibold">
                        <button
                            type="button"
                            onClick={() => {
                                setActiveTab('register');
                                setRegError('');
                            }}
                            className={`py-2 text-center rounded-lg transition-all ${
                                activeTab === 'register'
                                    ? 'bg-background text-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            Quick Sign-Up
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setActiveTab('link');
                                setLinkError('');
                            }}
                            className={`py-2 text-center rounded-lg transition-all ${
                                activeTab === 'link'
                                    ? 'bg-background text-foreground shadow-sm'
                                    : 'text-muted-foreground hover:text-foreground'
                            }`}
                        >
                            Link Account
                        </button>
                    </div>

                    {/* Tab 1: Quick Sign-Up (New User) */}
                    {activeTab === 'register' && (
                        <form onSubmit={handleQuickRegister} className="space-y-4">
                            <div className="text-xs text-muted-foreground bg-brand-cream/50 dark:bg-muted/40 p-3 rounded-2xl border border-brand-brown/10">
                                Start practicing in 30 seconds. No password needed — Telegram is your secure sign-in key!
                            </div>

                            {regError && (
                                <div className="p-3 text-xs rounded-xl bg-destructive/10 text-destructive border border-destructive/20 font-medium">
                                    {regError}
                                </div>
                            )}

                            <div>
                                <Label htmlFor="reg-name" className="text-xs font-semibold">
                                    Your Full Name
                                </Label>
                                <Input
                                    id="reg-name"
                                    type="text"
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="e.g. Alex Johnson"
                                    className="mt-1"
                                />
                            </div>

                            <div>
                                <Label htmlFor="reg-email" className="text-xs font-semibold">
                                    Email Address
                                </Label>
                                <Input
                                    id="reg-email"
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="name@example.com"
                                    className="mt-1"
                                />
                            </div>

                            <div>
                                <Label className="text-xs font-semibold block mb-1.5">
                                    I want to join as:
                                </Label>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setRole('pupil')}
                                        className={`py-2 px-3 text-xs font-semibold rounded-xl border transition-all text-center ${
                                            role === 'pupil'
                                                ? 'border-brand-brown bg-brand-brown text-white shadow-sm'
                                                : 'border-input bg-background text-muted-foreground hover:text-foreground'
                                        }`}
                                    >
                                        Learner / Pupil
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setRole('teacher')}
                                        className={`py-2 px-3 text-xs font-semibold rounded-xl border transition-all text-center ${
                                            role === 'teacher'
                                                ? 'border-brand-brown bg-brand-brown text-white shadow-sm'
                                                : 'border-input bg-background text-muted-foreground hover:text-foreground'
                                        }`}
                                    >
                                        Speaking Tutor
                                    </button>
                                </div>
                            </div>

                            {role === 'pupil' && (
                                <div>
                                    <Label className="text-xs font-semibold block mb-1.5">
                                        Your Speaking Goal / Level
                                    </Label>
                                    <div className="grid grid-cols-1 gap-1.5">
                                        {levels.map((lvl) => (
                                            <button
                                                key={lvl.id}
                                                type="button"
                                                onClick={() => setLevel(lvl.id)}
                                                className={`py-2 px-3 text-left text-xs font-medium rounded-xl border transition-all flex items-center justify-between ${
                                                    level === lvl.id
                                                        ? 'border-sky-500 bg-sky-50 dark:bg-sky-950/40 text-sky-950 dark:text-sky-200'
                                                        : 'border-input bg-background text-muted-foreground hover:text-foreground'
                                                }`}
                                            >
                                                <span>{lvl.label}</span>
                                                {level === lvl.id && (
                                                    <span className="w-2 h-2 rounded-full bg-sky-500"></span>
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <Label htmlFor="reg-age" className="text-xs font-semibold">
                                        Age
                                    </Label>
                                    <Input
                                        id="reg-age"
                                        type="text"
                                        inputMode="numeric"
                                        pattern="[0-9]*"
                                        value={age}
                                        onWheel={(e) => e.currentTarget.blur()}
                                        onChange={(e) => {
                                            const raw = e.target.value.replace(/\D/g, '');
                                            if (raw === '' || (parseInt(raw, 10) <= 100 && raw.length <= 3)) {
                                                setAge(raw);
                                            }
                                        }}
                                        className="mt-1"
                                    />
                                </div>
                                <div>
                                    <Label htmlFor="reg-phone" className="text-xs font-semibold">
                                        Phone (Optional)
                                    </Label>
                                    <Input
                                        id="reg-phone"
                                        type="tel"
                                        placeholder="+998 90 123 45 67"
                                        value={phoneNumber}
                                        onChange={(e) => setPhoneNumber(e.target.value)}
                                        className="mt-1"
                                    />
                                </div>
                            </div>

                            <Button
                                type="submit"
                                disabled={regProcessing || !email.trim() || !name.trim()}
                                className="w-full mt-2 py-5 font-bold text-sm bg-brand-brown hover:bg-brand-brown/90 text-white rounded-xl shadow-md transition-all cursor-pointer"
                            >
                                {regProcessing && <Spinner />}
                                Start Practicing
                            </Button>
                        </form>
                    )}

                    {/* Tab 2: Link Existing Account (For Email & Google Users) */}
                    {activeTab === 'link' && (
                        <div className="space-y-4">
                            <div className="text-xs text-muted-foreground bg-muted/50 p-3 rounded-2xl border border-border">
                                Already registered on ConvoMate or signed in with Google? Enter your email to verify with a fast 6-digit code.
                            </div>

                            {linkError && (
                                <div className="p-3 text-xs rounded-xl bg-destructive/10 text-destructive border border-destructive/20 font-medium">
                                    {linkError}
                                </div>
                            )}

                            {linkSuccess && (
                                <div className="p-3 text-xs rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-500/20 font-medium">
                                    {linkSuccess}
                                </div>
                            )}

                            {linkStep === 'email' ? (
                                <form onSubmit={handleSendLinkCode} className="space-y-4">
                                    <div>
                                        <Label htmlFor="link-email" className="text-xs font-semibold">
                                            ConvoMate Account Email
                                        </Label>
                                        <Input
                                            id="link-email"
                                            type="email"
                                            required
                                            value={linkEmail}
                                            onChange={(e) => setLinkEmail(e.target.value)}
                                            placeholder="your-email@gmail.com"
                                            className="mt-1"
                                            autoFocus
                                        />
                                    </div>

                                    <Button
                                        type="submit"
                                        disabled={linkProcessing || !linkEmail.trim()}
                                        className="w-full py-5 font-bold text-sm bg-brand-brown hover:bg-brand-brown/90 text-white rounded-xl shadow-md transition-all cursor-pointer"
                                    >
                                        {linkProcessing && <Spinner />}
                                        Send 6-Digit Code
                                    </Button>
                                </form>
                            ) : (
                                <form onSubmit={handleVerifyLinkCode} className="space-y-4">
                                    <div>
                                        <div className="flex items-center justify-between">
                                            <Label htmlFor="link-code" className="text-xs font-semibold">
                                                Enter 6-Digit Verification Code
                                            </Label>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setLinkStep('email');
                                                    setLinkCode('');
                                                    setLinkError('');
                                                }}
                                                className="text-[11px] text-sky-600 hover:underline"
                                            >
                                                Change email
                                            </button>
                                        </div>
                                        <Input
                                            id="link-code"
                                            type="text"
                                            inputMode="numeric"
                                            maxLength={6}
                                            required
                                            value={linkCode}
                                            onChange={(e) => setLinkCode(e.target.value.replace(/\D/g, ''))}
                                            placeholder="123456"
                                            className="mt-1 tracking-widest text-center text-xl font-bold font-mono py-5"
                                            autoFocus
                                        />
                                    </div>

                                    <Button
                                        type="submit"
                                        disabled={linkProcessing || linkCode.length < 6}
                                        className="w-full py-5 font-bold text-sm bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl shadow-md transition-all cursor-pointer"
                                    >
                                        {linkProcessing && <Spinner />}
                                        Verify & Open Dashboard
                                    </Button>

                                    <div className="text-center pt-1">
                                        <button
                                            type="button"
                                            disabled={linkProcessing}
                                            onClick={handleSendLinkCode}
                                            className="text-xs text-muted-foreground hover:text-foreground underline"
                                        >
                                            Didn't receive the code? Send again
                                        </button>
                                    </div>
                                </form>
                            )}
                        </div>
                    )}

                    {/* Optional Google Sign-In (opens safely in system browser inside Telegram) */}
                    <div className="mt-5 pt-4 border-t border-border/70 space-y-3">
                        <div className="relative flex items-center">
                            <div className="flex-grow border-t border-border/70"></div>
                            <span className="mx-3 flex-shrink text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                                Or continue with
                            </span>
                            <div className="flex-grow border-t border-border/70"></div>
                        </div>

                        {googleError && (
                            <div className="p-2.5 text-xs rounded-xl bg-destructive/10 text-destructive border border-destructive/20 font-medium">
                                {googleError}
                            </div>
                        )}

                        {googleHandoffUrl && (
                            <div className="rounded-xl border border-emerald-500/25 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 text-xs space-y-2.5">
                                <p className="font-medium text-emerald-950 dark:text-emerald-100">
                                    Complete Google Sign-In in your browser, then return here — ConvoMate will connect automatically.
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    <Button
                                        type="button"
                                        size="sm"
                                        disabled={checkingReturn}
                                        onClick={handleCheckGoogleReturn}
                                        className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                                    >
                                        {checkingReturn && <Spinner />}
                                        Continue to ConvoMate
                                    </Button>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => openExternalGoogleUrl(googleHandoffUrl)}
                                        className="text-xs cursor-pointer"
                                    >
                                        Reopen Browser
                                    </Button>
                                </div>
                            </div>
                        )}

                        <button
                            type="button"
                            disabled={googleLoading}
                            onClick={handleContinueWithGoogle}
                            className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-input bg-background px-4 py-2.5 text-sm font-semibold text-foreground shadow-sm transition-all hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {googleLoading ? (
                                <Spinner />
                            ) : (
                                <svg
                                    className="h-5 w-5"
                                    viewBox="0 0 24 24"
                                    xmlns="http://www.w3.org/2000/svg"
                                >
                                    <path
                                        d="M21.35,11.1H12v2.7h5.38c-0.24,1.28 -0.96,2.37 -2.04,3.1l3.18,2.48c1.86,-1.72 2.93,-4.25 2.93,-7.22C21.45,11.77 21.41,11.41 21.35,11.1z"
                                        fill="#4285f4"
                                    />
                                    <path
                                        d="M12,20.62c2.6,0 4.78,-0.86 6.37,-2.34l-3.18,-2.48c-0.88,0.59 -2.01,0.94 -3.19,0.94c-2.45,0 -4.53,-1.66 -5.27,-3.9L3.48,16.27c1.61,3.19 4.91,5.35 8.52,5.35z"
                                        fill="#34a853"
                                    />
                                    <path
                                        d="M6.73,12.84c-0.19,-0.57 -0.3,-1.18 -0.3,-1.81s0.11,-1.24 0.3,-1.81L3.48,6.48C2.75,7.93 2.33,9.57 2.33,11.03c0,1.46 0.42,3.1 1.15,4.55L6.73,12.84z"
                                        fill="#fbbc05"
                                    />
                                    <path
                                        d="M12,5.92c1.41,0 2.68,0.49 3.68,1.44l2.76,-2.76C16.77,3.1 14.6,2.38 12,2.38C8.39,2.38 5.09,4.54 3.48,7.73l3.25,2.51c0.74,-2.24 2.82,-3.9 5.27,-3.9z"
                                        fill="#ea4335"
                                    />
                                </svg>
                            )}
                            Continue with Google
                        </button>
                    </div>
                </div>

                {/* Footer terms */}
                <div className="text-[11px] text-muted-foreground text-center mt-6">
                    By continuing, you agree to ConvoMate's{' '}
                    <a href="/terms" className="underline hover:text-foreground">Terms of Service</a>
                    {' '}and{' '}
                    <a href="/privacy" className="underline hover:text-foreground">Privacy Policy</a>.
                </div>
            </div>
        </>
    );
}

TelegramWelcome.layout = (page: React.ReactNode) => page;

