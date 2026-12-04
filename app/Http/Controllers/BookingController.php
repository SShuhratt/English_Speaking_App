<?php

namespace App\Http\Controllers;

use App\Models\Appointment;
use App\Models\User;
use App\Services\BookingService;
use App\Services\SlotService;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class BookingController extends Controller
{
    public function __construct(
        protected BookingService $bookingService
    ) {}

    /**
     * Book appointment
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'teacher_id' => ['required', 'uuid', 'exists:users,id'],
            'pupil_id' => ['required', 'uuid', 'exists:users,id'],
            'start_at' => ['required', 'date'],
            'end_at' => ['required', 'date', 'after:start_at'],
            'notes' => ['nullable', 'string'],
            'topics' => ['required', 'array', 'min:1'],
            'topics.*' => ['required', 'string', 'max:255'],
            'is_trial' => ['nullable', 'boolean'],
            'duration_minutes' => ['nullable', 'integer', 'in:20,30,45,60,90,120'],
            'voucher_id' => ['nullable', 'uuid', 'exists:user_discount_vouchers,id'],
            'voucher_code' => ['nullable', 'string', 'max:64'],
            'partner_voucher_code' => ['nullable', 'string', 'max:64'],
            'promo_code' => ['nullable', 'string', 'max:64'],
        ]);

        try {
            $appointment = $this->bookingService->book(
                pupil: User::findOrFail($validated['pupil_id']),
                teacher: User::findOrFail($validated['teacher_id']),
                startAt: $validated['start_at'],
                endAt: $validated['end_at'],
                meta: [
                    'notes' => $validated['notes'] ?? null,
                    'topics' => $validated['topics'],
                    'is_trial' => $validated['is_trial'] ?? false,
                    'duration_minutes' => $validated['duration_minutes'] ?? null,
                    'discount_voucher_id' => $validated['voucher_id'] ?? null,
                    'discount_voucher_code' => $validated['voucher_code'] ?? null,
                    'partner_voucher_code' => $validated['partner_voucher_code'] ?? null,
                    'promo_code' => $validated['promo_code'] ?? null,
                ]
            );

            return response()->json([
                'message' => 'Appointment booked successfully',
                'data' => $appointment,
            ], 201);
        } catch (ValidationException $e) {
            return response()->json([
                'message' => $e->getMessage(),
                'errors' => $e->errors(),
            ], 422);
        } catch (\Exception $e) {
            return response()->json([
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Get availability view (delegated)
     */
    public function availableSlots(Request $request, string $teacherId)
    {
        $request->validate([
            'date' => ['required', 'date'],
        ]);

        $slots = $this->bookingService->getAvailableSlots(
            teacherId: $teacherId,
            date: $request->date
        );

        return response()->json($slots);
    }

    public function cancel(Request $request, string $id)
    {
        $validated = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:1000'],
        ]);

        try {
            $appointment = $this->bookingService->cancel($id, $validated['reason'], $request->user()->id);

            return response()->json([
                'message' => 'Appointment cancelled',
                'data' => $appointment,
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Delete appointment after expiration
     */
    public function destroy(Request $request, string $id)
    {
        $user = $request->user();
        $appointment = Appointment::findOrFail($id);

        // Ensure user is authorized
        if ($appointment->pupil_id !== $user->id && $appointment->teacher_id !== $user->id) {
            abort(403, 'Unauthorized');
        }

        // Ensure it is expired
        if ($appointment->end_at->isFuture()) {
            return response()->json([
                'message' => 'Cannot delete active or upcoming appointments.',
            ], 400);
        }

        $appointment->delete();

        return response()->json([
            'message' => 'Appointment deleted successfully',
        ]);
    }

    public function slots(Request $request, string $teacherId)
    {
        $request->validate([
            'date' => ['required', 'date'],
        ]);

        $slots = app(SlotService::class)->getAvailableSlots(
            $teacherId,
            $request->date
        );

        return response()->json([
            'teacher_id' => $teacherId,
            'date' => $request->date,
            'slots' => $slots,
        ]);
    }
}
