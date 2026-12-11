import React from 'react';
import { Head, Link } from '@inertiajs/react';
import { AlertCircle, CheckCircle2, ExternalLink } from 'lucide-react';
import convomateLogo from '../../../images/logo-nz.png';
import convomateRays from '../../../images/logo-nz-rays.png';

interface GoogleConnectedProps {
    botUsername?: string;
    telegramLinked: boolean;
    telegramUsername?: string | null;
    userEmail?: string | null;
    error?: string | null;
    success?: string | null;
}

export default function TelegramGoogleConnected({
    botUsername = 'EnglishSpeakingBot',
    telegramLinked,
    telegramUsername,
    userEmail,
    error,
    success,
}: GoogleConnectedProps) {
    const botUrl = `https://t.me/${botUsername}`;

    return (
        <>
            <Head title="Return to Telegram — ConvoMate" />

            <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-brand-cream/40 via-background to-background p-4 text-foreground sm:p-6">
                <div className="mb-4 text-center">
                    <div className="relative inline-flex h-16 w-16 items-center justify-center">
                        <img
                            src={convomateRays}
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none h-full w-full object-contain select-none"
                        />
                        <img
                            src={convomateLogo}
                            alt="ConvoMate"
                            className="absolute top-1/2 left-1/2 h-[64%] w-[64%] -translate-x-1/2 -translate-y-1/2 object-contain"
                        />
                    </div>
                </div>

                <div className="w-full max-w-md space-y-5 rounded-2xl border border-border/80 bg-card/95 p-6 text-center shadow-lg">
                    {error ? (
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                            <AlertCircle className="h-6 w-6" />
                        </div>
                    ) : (
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="h-6 w-6" />
                        </div>
                    )}

                    <div className="space-y-1.5">
                        <h1 className="font-display text-xl font-extrabold tracking-tight text-foreground">
                            {error
                                ? 'Could Not Link Telegram'
                                : telegramLinked
                                  ? 'Google & Telegram Connected!'
                                  : 'Signed In With Google'}
                        </h1>
                        <p className="text-sm text-muted-foreground">
                            {error ||
                                success ||
                                'Your account is ready. Return to Telegram to continue inside the Mini App automatically.'}
                        </p>
                    </div>

                    {(userEmail || telegramUsername) && (
                        <div className="rounded-xl border border-border/70 bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground space-y-1">
                            {userEmail && (
                                <div>
                                    Google account:{' '}
                                    <span className="font-semibold text-foreground">{userEmail}</span>
                                </div>
                            )}
                            {telegramUsername && (
                                <div>
                                    Telegram:{' '}
                                    <span className="font-semibold text-sky-600 dark:text-sky-400">
                                        @{telegramUsername}
                                    </span>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="space-y-2.5 pt-1">
                        <a
                            href={botUrl}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1E2A5A] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#1E2A5A]/90 dark:bg-brand-yellow dark:text-[#061445]"
                        >
                            <span>Return to Telegram (@{botUsername})</span>
                            <ExternalLink className="h-4 w-4" />
                        </a>

                        <Link
                            href="/dashboard"
                            className="inline-flex w-full items-center justify-center rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-foreground transition hover:bg-muted/60"
                        >
                            Continue in Browser
                        </Link>
                    </div>
                </div>
            </div>
        </>
    );
}

TelegramGoogleConnected.layout = (page: React.ReactNode) => page;

