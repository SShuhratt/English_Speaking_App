<?php

use App\Http\Middleware\CapturePartnerAttribution;
use App\Http\Middleware\EnsureAdmin;
use App\Http\Middleware\EnsureMonetizationFeatureEnabled;
use App\Http\Middleware\EnsurePartner;
use App\Http\Middleware\EnsurePupil;
use App\Http\Middleware\EnsureSuperAdmin;
use App\Http\Middleware\EnsureTeacher;
use App\Http\Middleware\HandleAppearance;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\SetLocale;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        channels: __DIR__.'/../routes/channels.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->trustProxies(at: '*');

        $middleware->encryptCookies(except: ['appearance', 'sidebar_state', 'locale']);

        $middleware->validateCsrfTokens(except: [
            'telegram/*',
        ]);

        $middleware->alias([
            'teacher' => EnsureTeacher::class,
            'pupil' => EnsurePupil::class,
            'admin' => EnsureAdmin::class,
            'partner' => EnsurePartner::class,
            'super_admin' => EnsureSuperAdmin::class,
            'monetization.feature' => EnsureMonetizationFeatureEnabled::class,
        ]);

        $middleware->web(append: [
            SetLocale::class,
            CapturePartnerAttribution::class,
            HandleAppearance::class,
            HandleInertiaRequests::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
    })->create();
