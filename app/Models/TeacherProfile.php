<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Cache;

class TeacherProfile extends Model
{
    use HasFactory, HasUuids;

    protected $fillable = [
        'user_id',
        'age',
        'phone_number',
        'certificates',
        'labels',
        'overall_level',
        'speaking_band',
        'experience_years',
        'workplace',
        'rating_cache',
        'headline',
        'bio',
        'intro_video_url',
        'price',
        'is_verified',
        'accepts_institutional_vouchers',
        'supports_group_sessions',
        'preferred_session_format',
        'visibility_scope',
        'country_code',
        'city',
    ];

    protected $casts = [
        'certificates' => 'array', // Automatically serializes URLs array to JSON string for Postgres
        'labels' => 'array',
        'rating_cache' => 'float',
        'is_verified' => 'boolean',
        'accepts_institutional_vouchers' => 'boolean',
        'supports_group_sessions' => 'boolean',
        'experience_years' => 'integer',
        'age' => 'integer',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function feedbacks()
    {
        return $this->hasMany(Feedback::class, 'teacher_id', 'user_id');
    }

    /**
     * Get completed conversation count and total speaking time stats for a teacher.
     *
     * @return array{total_conversations: int, total_minutes: int, total_time_formatted: string}
     */
    public static function getConversationStats(string $teacherId, bool $useCache = true): array
    {
        $compute = function () use ($teacherId) {
            // 1. Completed/past appointments
            $appointments = Appointment::where('teacher_id', $teacherId)
                ->where(function ($query) {
                    $query->where('status', 'completed')
                        ->orWhere(function ($q) {
                            $q->whereIn('status', ['accepted', 'confirmed'])
                                ->where('end_at', '<=', now());
                        })
                        ->orWhere('meeting_started', true);
                })
                ->get(['start_at', 'end_at', 'duration_minutes']);

            $appointmentMinutes = $appointments->sum(function ($apt) {
                if ($apt->duration_minutes && $apt->duration_minutes > 0) {
                    return $apt->duration_minutes;
                }
                if ($apt->start_at && $apt->end_at) {
                    return max(1, $apt->start_at->diffInMinutes($apt->end_at));
                }

                return 30;
            });

            $appointmentCount = $appointments->count();

            // 2. Standalone conversations (excluding those tied to appointments)
            $conversations = Conversation::where('teacher_id', $teacherId)
                ->whereNull('appointment_id')
                ->whereNotNull('started_at')
                ->get(['started_at', 'ended_at']);

            $conversationMinutes = $conversations->sum(function ($conv) {
                if ($conv->started_at && $conv->ended_at) {
                    return max(1, $conv->started_at->diffInMinutes($conv->ended_at));
                }

                return 15;
            });

            $conversationCount = $conversations->count();

            // 3. Started/completed group sessions hosted by teacher
            $groupSessions = GroupSession::where('teacher_id', $teacherId)
                ->where(function ($query) {
                    $query->where('status', 'completed')
                        ->orWhere(function ($q) {
                            $q->whereIn('status', ['scheduled', 'in_progress'])
                                ->where('end_at', '<=', now())
                                ->where('meeting_started', true);
                        })
                        ->orWhere('meeting_started', true);
                })
                ->get(['start_at', 'end_at', 'duration_minutes']);

            $groupMinutes = $groupSessions->sum(function ($session) {
                if ($session->duration_minutes && $session->duration_minutes > 0) {
                    return $session->duration_minutes;
                }
                if ($session->start_at && $session->end_at) {
                    return max(1, $session->start_at->diffInMinutes($session->end_at));
                }

                return 60;
            });

            $totalConversations = $appointmentCount + $conversationCount + $groupSessions->count();
            $totalMinutes = (int) ($appointmentMinutes + $conversationMinutes + $groupMinutes);

            if ($totalMinutes < 60) {
                $formattedTime = "{$totalMinutes}m";
            } else {
                $hours = intdiv($totalMinutes, 60);
                $mins = $totalMinutes % 60;
                $formattedTime = $mins > 0 ? "{$hours}h {$mins}m" : "{$hours}h";
            }

            return [
                'total_conversations' => $totalConversations,
                'total_minutes' => $totalMinutes,
                'total_time_formatted' => $formattedTime,
            ];
        };

        if (! $useCache) {
            return $compute();
        }

        return Cache::remember("teacher_conv_stats_{$teacherId}", now()->addMinutes(5), $compute);
    }

    /**
     * Clear cached conversation stats for a teacher.
     */
    public static function clearConversationStatsCache(string $teacherId): void
    {
        Cache::forget("teacher_conv_stats_{$teacherId}");
    }
}
