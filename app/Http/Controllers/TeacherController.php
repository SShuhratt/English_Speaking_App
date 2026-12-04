<?php

namespace App\Http\Controllers;

use App\Models\PupilPackage;
use App\Models\TeacherPackage;
use App\Models\TeacherProfile;
use App\Models\User;
use App\Models\UserDiscountVoucher;
use App\Services\PromoCodeService;
use App\Services\SlotService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;

class TeacherController extends Controller
{
    /**
     * List all teachers for pupils with filtering (all, verified, new, unverified)
     */
    /**
     * List all teachers for pupils with filtering and sorting options
     */
    public function index(Request $request, SlotService $slotService)
    {
        [$query, $filters] = $this->buildTeachersQuery($request);

        $teachers = $query->paginate(12)->withQueryString();

        $teachers->getCollection()->transform(function ($teacher) use ($slotService) {
            $teacher->next_slot = $slotService->getNextAvailableSlot($teacher->id);
            $teacher->is_new = $teacher->created_at >= now()->subDays(7);

            return $teacher;
        });

        return Inertia::render('pupil/teachers', [
            'teachers' => $teachers,
            'currentFilters' => $filters,
            'currentFilter' => $filters['status'],
        ]);
    }

    /**
     * Show teacher profile page for pupil
     */
    public function show($id)
    {
        if (! Str::isUuid($id)) {
            abort(404);
        }

        $teacher = User::where('id', $id)
            ->where('role', 'teacher')
            ->with([
                'teacherProfile',
                'feedbacks' => function ($query) {
                    $query->whereHas('author', function ($q) {
                        $q->where('role', 'pupil');
                    })->with('author');
                },
            ])
            ->firstOrFail();

        $teacher->is_new = $teacher->created_at >= now()->subDays(7);

        $currentUser = auth()->user();
        $isPrivileged = $currentUser && ($currentUser->role === 'admin' || $currentUser->id === $teacher->id);

        if (! $isPrivileged && (! $teacher->teacherProfile || ! $teacher->teacherProfile->is_verified)) {
            abort(404);
        }

        if (! $isPrivileged) {
            $teacher->makeHidden(['phone_number', 'telegram_chat_id']);
        }

        if (! $isPrivileged && $teacher->teacherProfile) {
            $certs = $teacher->teacherProfile->certificates;
            if (is_string($certs)) {
                $certs = json_decode($certs, true) ?? [];
            }
            if (is_array($certs)) {
                $visibleCerts = [];
                foreach ($certs as $cert) {
                    if (is_array($cert) && ($cert['status'] ?? 'pending') === 'verified') {
                        $visibleCerts[] = $cert;
                    }
                }
                $teacher->teacherProfile->certificates = $visibleCerts;
            }
        }

        $hasEligibleTrial = ! $currentUser || ! $currentUser->hasBookedWithTeacher($teacher->id);
        $hourlyRate = (float) ($teacher->teacherProfile?->price ?? 0);
        $trialPrice = $hourlyRate > 0 ? (int) (round(($hourlyRate / 3) / 1000) * 1000) : 0;

        $conversationStats = TeacherProfile::getConversationStats($teacher->id);

        $packages = TeacherPackage::where('teacher_id', $teacher->id)
            ->where('is_active', true)
            ->orderBy('total_hours', 'asc')
            ->get();

        $activePupilPackage = null;
        $activePupilPackages = [];
        $totalActivePackageMinutes = 0;
        $pendingPupilPackage = null;

        if ($currentUser && $currentUser->role === 'pupil') {
            $activePupilPackages = PupilPackage::where('pupil_id', $currentUser->id)
                ->where('teacher_id', $teacher->id)
                ->where('status', 'active')
                ->where('payment_status', 'paid')
                ->where('remaining_minutes', '>', 0)
                ->orderBy('created_at', 'asc')
                ->get();

            $totalActivePackageMinutes = $activePupilPackages->sum('remaining_minutes');

            if ($activePupilPackages->isNotEmpty()) {
                $firstPackage = $activePupilPackages->first();
                $activePupilPackage = clone $firstPackage;
                $activePupilPackage->remaining_minutes = $totalActivePackageMinutes;
                $activePupilPackage->total_packages_count = $activePupilPackages->count();
            }

            $pendingPupilPackage = PupilPackage::where('pupil_id', $currentUser->id)
                ->where('teacher_id', $teacher->id)
                ->where('payment_status', 'verifying')
                ->latest()
                ->first();
        }

        $vouchers = $currentUser
            ? UserDiscountVoucher::where('user_id', $currentUser->id)
                ->where('is_redeemed', false)
                ->latest()
                ->get(['id', 'voucher_code', 'discount_percent'])
            : [];

        $sharedPromoCodes = $currentUser
            ? app(PromoCodeService::class)->getSharedPromosForPupilAndTeacher($currentUser, $teacher)
            : [];

        return Inertia::render('pupil/teacher-profile', [
            'teacher' => $teacher,
            'hasEligibleTrial' => $hasEligibleTrial,
            'trialPrice' => $trialPrice,
            'conversationStats' => $conversationStats,
            'packages' => $packages,
            'activePupilPackage' => $activePupilPackage,
            'activePupilPackages' => $activePupilPackages,
            'totalActivePackageMinutes' => $totalActivePackageMinutes,
            'pendingPupilPackage' => $pendingPupilPackage,
            'vouchers' => $vouchers,
            'sharedPromoCodes' => $sharedPromoCodes,
        ]);
    }

    /**
     * Show booking page for a teacher
     */
    public function showBooking(Request $request)
    {
        $teacherId = $request->query('teacher_id');

        if (! $teacherId || ! Str::isUuid($teacherId)) {
            return redirect()->route('pupil.teachers.index');
        }

        $teacher = User::where('id', $teacherId)
            ->where('role', 'teacher')
            ->with('teacherProfile')
            ->first();

        if (! $teacher) {
            return redirect()->route('pupil.teachers.index');
        }

        $currentUser = auth()->user();
        $isPrivileged = $currentUser && ($currentUser->role === 'admin' || $currentUser->id === $teacher->id);

        if (! $isPrivileged && (! $teacher->teacherProfile || ! $teacher->teacherProfile->is_verified)) {
            return redirect()->route('pupil.teachers.index');
        }

        $vouchers = $currentUser
            ? UserDiscountVoucher::where('user_id', $currentUser->id)
                ->where('is_redeemed', false)
                ->latest()
                ->get()
            : [];

        $sharedPromoCodes = $currentUser
            ? app(PromoCodeService::class)->getSharedPromosForPupilAndTeacher($currentUser, $teacher)
            : [];

        return Inertia::render('pupil/booking', [
            'teacher' => $teacher,
            'vouchers' => $vouchers,
            'sharedPromoCodes' => $sharedPromoCodes,
        ]);
    }

    /**
     * Show teacher directory for teacher role with full filtering and sorting options
     */
    public function teacherDirectory(Request $request, SlotService $slotService)
    {
        [$query, $filters] = $this->buildTeachersQuery($request);

        $teachers = $query->paginate(12)->withQueryString();

        $teachers->getCollection()->transform(function ($teacher) use ($slotService) {
            $teacher->next_slot = $slotService->getNextAvailableSlot($teacher->id);
            $teacher->is_new = $teacher->created_at >= now()->subDays(7);

            return $teacher;
        });

        return Inertia::render('teacher/teachers', [
            'teachers' => $teachers,
            'currentFilters' => $filters,
            'currentFilter' => $filters['status'],
        ]);
    }

    /**
     * Build combinable teacher query supporting search by name, status filters, IELTS band sorting, and price sorting
     *
     * @return array{0: Builder, 1: array{status: string, ielts_sort: ?string, price_sort: ?string, search: ?string}}
     */
    private function buildTeachersQuery(Request $request): array
    {
        $status = $request->query('status', $request->query('filter', 'all'));
        $ieltsSort = $request->query('ielts_sort');
        $priceSort = $request->query('price_sort');
        $search = trim((string) $request->query('search', ''));

        // Normalize legacy filter parameters if passed in 'filter' query string
        if ($status === 'ielts_speaking_asc') {
            $ieltsSort = 'asc';
            $status = 'all';
        } elseif ($status === 'ielts_speaking_desc') {
            $ieltsSort = 'desc';
            $status = 'all';
        } elseif ($status === 'price_asc') {
            $priceSort = 'asc';
            $status = 'all';
        } elseif ($status === 'price_desc') {
            $priceSort = 'desc';
            $status = 'all';
        }

        $query = User::where('role', 'teacher')
            ->whereHas('teacherProfile', fn ($q) => $q->where('is_verified', true))
            ->with('teacherProfile');

        // Name Search Filter (case-insensitive)
        if ($search !== '') {
            $driver = $query->getConnection()->getDriverName();
            $likeOp = $driver === 'pgsql' ? 'ilike' : 'like';
            $query->where('users.full_name', $likeOp, "%{$search}%");
        }

        // Status Filter
        if ($status === 'unverified') {
            // Unverified teachers are never shown to pupils or other teachers
            $query->whereRaw('1 = 0');
        } elseif ($status === 'new') {
            $query->where('users.created_at', '>=', now()->subDays(7));
        }

        // Combinable Sorting
        if ($ieltsSort || $priceSort) {
            $query->leftJoin('teacher_profiles', 'users.id', '=', 'teacher_profiles.user_id')
                ->select('users.*');

            if ($ieltsSort) {
                $query->orderBy('teacher_profiles.speaking_band', $ieltsSort);
            }
            if ($priceSort) {
                $query->orderBy('teacher_profiles.price', $priceSort);
            }
        } else {
            $query->orderBy('users.created_at', 'desc');
        }

        return [
            $query,
            [
                'status' => $status,
                'ielts_sort' => $ieltsSort,
                'price_sort' => $priceSort,
                'search' => $search !== '' ? $search : null,
            ],
        ];
    }
}
