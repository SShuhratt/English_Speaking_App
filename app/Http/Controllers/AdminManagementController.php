<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class AdminManagementController extends Controller
{
    /**
     * Display admin accounts (strictly restricted to Super-Admin).
     */
    public function index(): Response
    {
        $admins = User::where('role', 'admin')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (User $admin) => [
                'id' => $admin->id,
                'full_name' => $admin->full_name ?: $admin->email,
                'email' => $admin->email,
                'created_at' => $admin->created_at?->toIso8601String(),
                'is_super_admin' => $admin->isSuperAdmin(),
            ])
            ->values();

        return Inertia::render('admin/admins', [
            'admins' => $admins,
            'superAdminEmail' => config('app.super_admin_email'),
        ]);
    }

    /**
     * Create a new admin user with email and password.
     */
    public function store(Request $request): RedirectResponse
    {
        $request->merge([
            'email' => strtolower(trim((string) $request->input('email', ''))),
        ]);

        $validated = $request->validate([
            'full_name' => ['nullable', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique('users', 'email')],
            'password' => ['required', 'string', 'min:8'],
        ]);

        $email = $validated['email'];
        $fullName = trim((string) ($validated['full_name'] ?? ''));
        if ($fullName === '') {
            $fullName = Str::headline(Str::before($email, '@')) ?: 'Admin';
        }

        $admin = User::create([
            'full_name' => $fullName,
            'email' => $email,
            'password' => Hash::make($validated['password']),
            'role' => 'admin',
            'has_password' => true,
        ]);

        $admin->forceFill([
            'email_verified_at' => now(),
        ])->save();

        return back()->with('success', "Admin account {$admin->email} created successfully.");
    }

    /**
     * Remove an admin account (cannot delete the Super-Admin or oneself).
     */
    public function destroy(Request $request, User $user): RedirectResponse
    {
        if ($user->role !== 'admin') {
            return back()->with('error', 'Only admin accounts can be removed here.');
        }

        if ($user->id === $request->user()?->id || $user->isSuperAdmin()) {
            return back()->with('error', 'The Super-Admin account cannot be deleted.');
        }

        $email = $user->email;
        $user->delete();

        return back()->with('success', "Admin account {$email} has been removed.");
    }
}
