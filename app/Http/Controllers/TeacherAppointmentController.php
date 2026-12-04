<?php

namespace App\Http\Controllers;

use App\Events\BookingUpdated;
use App\Models\Appointment;
use App\Models\GroupSession;
use App\Notifications\ConversationStartedNotification;
use App\Services\BookingService;
use App\Services\GamificationService;
use App\Services\GoogleCalendarService;
use App\Services\PromoCodeService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;

class TeacherAppointmentController extends Controller
{
    public function __construct(
        protected BookingService $bookingService,
        protected GoogleCalendarService $googleCalendar
    ) {}

    /**
     * List teacher appointments (Booking Requests - ONLY pending)
     */
    public function index(Request $request)
    {
        $appointments = Appointment::where('teacher_id', $request->user()->id)
            ->where('status', 'pending')
            ->with(['pupil', 'cancelledBy'])
            ->latest()
            ->paginate();

        if ($request->wantsJson() && ! $request->hasHeader('X-Inertia')) {
            return response()->json($appointments);
        }

        return Inertia::render('teacher/appointments', [
            'appointments' => $appointments,
            'assignedPromoCodes' => app(PromoCodeService::class)->getAssignedPromosForTeacher($request->user()),
        ]);
    }

    /**
     * Show teacher schedule
     */
    public function schedule(Request $request)
    {
        $appointments = Appointment::where('teacher_id', $request->user()->id)
            ->where('status', 'confirmed')
            ->where('end_at', '>', now())
            ->with(['pupil', 'cancelledBy'])
            ->orderBy('start_at', 'asc')
            ->get();

        return Inertia::render('teacher/schedule', [
            'appointments' => $appointments,
        ]);
    }

    /**
     * Show teacher sessions (All non-pending: upcoming, completed, cancelled, rejected)
     */
    public function sessions(Request $request)
    {
        $teacherId = $request->user()->id;

        $appointments = Appointment::where('teacher_id', $teacherId)
            ->where('status', '!=', 'pending')
            ->with(['pupil', 'feedbacks', 'cancelledBy', 'assessment'])
            ->latest()
            ->paginate();

        $groupSessions = GroupSession::where('teacher_id', $teacherId)
            ->with(['enrollments.pupil:id,full_name,email,avatar'])
            ->orderByDesc('start_at')
            ->get()
            ->map(function (GroupSession $session) {
                $session->occupied_seats = $session->occupiedSeatsCount();
                $session->available_seats = $session->availableSeatsCount();

                return $session;
            });

        $activeAppointments = Appointment::where('teacher_id', $teacherId)
            ->whereIn('status', ['pending', 'accepted', 'confirmed'])
            ->where('end_at', '>=', now())
            ->get(['id', 'start_at', 'end_at', 'status']);

        return Inertia::render('teacher/sessions', [
            'appointments' => $appointments,
            'groupSessions' => $groupSessions,
            'activeAppointments' => $activeAppointments,
        ]);
    }

    /**
     * Submit 30-second post-lesson assessment (4 rubric sliders: Fluency, Lexical, Grammar, Pronunciation).
     */
    public function assess(Request $request, string $id)
    {
        $validated = $request->validate([
            'fluency_score' => ['required', 'numeric', 'min:1.0', 'max:9.0'],
            'lexical_score' => ['required', 'numeric', 'min:1.0', 'max:9.0'],
            'grammar_score' => ['required', 'numeric', 'min:1.0', 'max:9.0'],
            'pronunciation_score' => ['required', 'numeric', 'min:1.0', 'max:9.0'],
            'teacher_notes' => ['nullable', 'string', 'max:1000'],
        ]);

        try {
            $assessment = GamificationService::submitAppointmentAssessment($request->user(), $id, $validated);

            return response()->json([
                'message' => 'Assessment submitted successfully.',
                'assessment' => $assessment,
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Approve appointment
     */
    public function approve(Request $request, string $id)
    {
        try {
            $appointment = $this->bookingService->approve($id, $request->user()->id);

            return response()->json([
                'message' => 'Appointment approved',
                'data' => $appointment,
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Reject appointment
     */
    public function reject(Request $request, string $id)
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:1000'],
        ]);

        try {
            $appointment = $this->bookingService->reject($id, $validated['reason'], $request->user()->id);

            return response()->json([
                'message' => 'Appointment rejected',
                'data' => $appointment,
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Start conversation and generate Google Meet link
     */
    public function start(Request $request, string $id)
    {
        $appointment = Appointment::with('pupil')->findOrFail($id);

        if ($appointment->teacher_id !== $request->user()->id) {
            abort(403, 'Unauthorized');
        }

        if ($appointment->end_at->isPast()) {
            abort(403, 'Meeting has expired');
        }

        $teacher = $request->user();

        if (! $teacher->google_connected || ! $teacher->google_refresh_token) {
            return response()->json([
                'message' => 'Please connect your Google Calendar first to generate a live Google Meet link.',
                'requires_google_calendar' => true,
                'connect_url' => '/auth/google?calendar=1',
            ], 422);
        }

        $needsLink = ! $appointment->google_meet_link ||
                     str_contains($appointment->google_meet_link, 'mock-') ||
                     ! $appointment->google_event_id;

        if ($needsLink) {
            try {
                $event = $this->googleCalendar->createEvent($teacher, [
                    'title' => "English Practice: {$teacher->full_name} & {$appointment->pupil->full_name}",
                    'description' => '1-on-1 English speaking session on English Speaking Platform.',
                    'start' => $appointment->start_at->toIso8601String(),
                    'end' => $appointment->end_at->toIso8601String(),
                    'organizer_email' => $teacher->email,
                    'attendees' => [
                        ['email' => $teacher->email, 'responseStatus' => 'accepted'],
                        ['email' => $appointment->pupil->email],
                    ],
                ]);

                $appointment->update([
                    'google_event_id' => $event['event_id'],
                    'google_meet_link' => $event['meet_link'],
                ]);
            } catch (\Exception $e) {
                Log::error("Failed to generate Google Meet link during start for appointment {$appointment->id}: ".$e->getMessage());

                $freshTeacher = $teacher->fresh();
                $isPermanentlyDisconnected = ! $freshTeacher->google_connected || ! $freshTeacher->google_refresh_token;

                if ($isPermanentlyDisconnected) {
                    return response()->json([
                        'message' => 'Your Google Calendar connection has expired or was revoked. Please reconnect your Google Calendar and try again.',
                        'requires_google_calendar' => true,
                        'connect_url' => '/auth/google?calendar=1',
                    ], 422);
                }

                return response()->json([
                    'message' => 'Failed to generate Google Meet link due to a temporary service issue. Please try again.',
                    'requires_google_calendar' => false,
                ], 422);
            }
        }

        // Always mark the meeting as started when the teacher initiates it
        $appointment->update([
            'meeting_started' => true,
        ]);

        if (! $appointment->reminder_started_sent_at) {
            $appointment->update([
                'reminder_started_sent_at' => now(),
            ]);
            try {
                $appointment->pupil?->notify(new ConversationStartedNotification($appointment));
            } catch (\Throwable $e) {
                Log::error('Failed to notify pupil on meeting start: '.$e->getMessage());
            }
        }

        try {
            BookingUpdated::dispatch($appointment->fresh());
        } catch (\Exception $e) {
            Log::error('Failed to broadcast booking update on starting conversation: '.$e->getMessage());
        }

        return response()->json([
            'message' => 'Conversation started',
            'google_meet_link' => $appointment->google_meet_link,
        ]);
    }
}
