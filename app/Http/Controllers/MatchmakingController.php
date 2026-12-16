<?php

namespace App\Http\Controllers;

use App\Models\Conversation;
use App\Models\ConversationEndorsement;
use App\Models\PupilProfile;
use App\Models\User;
use App\Services\GamificationService;
use App\Services\MatchmakingService;
use App\Services\P2pQuotaService;
use App\Services\TenantContext;
use App\Services\TopicService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Redis;

class MatchmakingController extends Controller
{
    /**
     * Create a new controller instance.
     */
    public function __construct(
        protected MatchmakingService $matchmakingService,
        protected P2pQuotaService $p2pQuotaService,
    ) {}

    /**
     * Get the pupil's current daily P2P speaking quota summary.
     */
    public function quota(Request $request): JsonResponse
    {
        return response()->json(
            $this->p2pQuotaService->checkAllowance($request->user())
        );
    }

    /**
     * Get available matchmaking topics.
     */
    public function topics(): JsonResponse
    {
        return response()->json(TopicService::getAll());
    }

    /**
     * Join the matchmaking queue.
     */
    public function join(Request $request): JsonResponse
    {
        $allowance = $this->p2pQuotaService->checkAllowance($request->user());
        if (! $allowance['allowed']) {
            return response()->json([
                'status' => 'quota_exceeded',
                'message' => 'You have reached your daily peer speaking limit. Activate a Partner Pass for unlimited practice.',
                'quota' => $allowance,
            ], 429);
        }

        $userId = (string) auth()->id();
        $topic = (string) $request->input('topic', 'free_talk');
        $tenantContext = app(TenantContext::class);
        $tenantNamespace = $tenantContext->usesCenterOnlyMatchmaking() ? $tenantContext->id() : null;
        $result = $this->matchmakingService->enterQueue($userId, $topic, $tenantNamespace);
        $result['quota'] = $allowance;

        return response()->json($result);
    }

    /**
     * Leave the matchmaking queue.
     */
    public function leave(Request $request): JsonResponse
    {
        $userId = (string) auth()->id();
        $tenantContext = app(TenantContext::class);
        $tenantNamespace = $tenantContext->usesCenterOnlyMatchmaking() ? $tenantContext->id() : null;
        $this->matchmakingService->leaveQueue($userId, $tenantNamespace);
        $this->matchmakingService->setPupilOffline($userId);

        return response()->json(['status' => 'left']);
    }

    /**
     * Check if there is an active speaking session for the user.
     */
    public function activeSession(Request $request): JsonResponse
    {
        $userId = (string) $request->user()->id;
        $sessionJson = Redis::get("active_speaking_session:{$userId}");

        if (! $sessionJson) {
            return response()->json(['active' => false]);
        }

        $session = json_decode($sessionJson, true);

        if (! is_array($session) || empty($session['room_id']) || empty($session['partner_id'])) {
            Redis::del("active_speaking_session:{$userId}");

            return response()->json(['active' => false]);
        }

        $partnerId = (string) $session['partner_id'];

        // Automatically clean up stale sessions if partner has disconnected (>30s)
        if (! Redis::exists("speaking_heartbeat:{$partnerId}")) {
            Redis::del("active_speaking_session:{$userId}");
            Redis::del("active_speaking_session:{$partnerId}");

            return response()->json(['active' => false]);
        }

        $partner = User::find($partnerId);
        if (! $partner) {
            Redis::del("active_speaking_session:{$userId}");

            return response()->json(['active' => false]);
        }

        return response()->json([
            'active' => true,
            'room_id' => $session['room_id'],
            'partner_id' => $partnerId,
            'partner_name' => $partner->full_name ?: 'Speaking Partner',
            'topic' => $session['topic'] ?? 'free_talk',
        ]);
    }

    /**
     * Endorse speaking partner and submit karma tags.
     */
    public function endorse(Request $request): JsonResponse
    {
        $giverId = (string) auth()->id();
        $receiverId = (string) $request->input('receiver_id');
        $tags = (array) $request->input('tags', []);
        $durationSeconds = (int) $request->input('duration_seconds', 0);
        $conversationId = $request->input('conversation_id');
        $talkTimeRatio = $request->has('talk_time_ratio') ? (int) $request->input('talk_time_ratio') : null;

        if (! $receiverId || $giverId === $receiverId) {
            return response()->json(['error' => 'Invalid endorsement.'], 400);
        }

        $topic = $request->input('topic');
        if (! $topic && $conversationId) {
            $conv = Conversation::find($conversationId);
            $topic = $conv?->topic;
        }

        $isChallengeTopic = TopicService::isChallenge($topic);
        $balancedBonus = ($durationSeconds >= 60 && $talkTimeRatio !== null && $talkTimeRatio >= 40 && $talkTimeRatio <= 60);
        $challengeBonus = ($durationSeconds >= 60 && $isChallengeTopic);

        ConversationEndorsement::create([
            'conversation_id' => $conversationId,
            'giver_id' => $giverId,
            'receiver_id' => $receiverId,
            'tags' => $tags,
            'talk_time_ratio' => $talkTimeRatio,
            'balanced_bonus_awarded' => $balancedBonus,
            'is_challenge_session' => $isChallengeTopic,
            'challenge_bonus_awarded' => $challengeBonus,
        ]);

        // Karma & Referral logic: if call was healthy (>= 60s)
        if ($durationSeconds >= 60) {
            $receiverProfile = PupilProfile::where('user_id', $receiverId)->first();
            if ($receiverProfile) {
                $newScore = min(100, ($receiverProfile->karma_score ?? 100) + 2);
                $receiverProfile->update(['karma_score' => $newScore]);
            }

            $giverProfile = PupilProfile::where('user_id', $giverId)->first();
            if ($giverProfile) {
                $newScore = min(100, ($giverProfile->karma_score ?? 100) + 2);
                $giverProfile->update(['karma_score' => $newScore]);
            }

            // Award referral rewards for newly completed first sessions
            GamificationService::checkAndAwardReferralReward($giverId, $conversationId);
            GamificationService::checkAndAwardReferralReward($receiverId, $conversationId);
        }

        return response()->json([
            'status' => 'endorsed',
            'balanced_bonus' => $balancedBonus,
            'challenge_bonus' => $challengeBonus,
        ]);
    }

    /**
     * Record a heartbeat from a user and monitor partner connection presence.
     */
    public function heartbeat(Request $request): JsonResponse
    {
        $userId = (string) $request->user()->id;

        // Set user's heartbeat as active for another 30 seconds
        Redis::setex("speaking_heartbeat:{$userId}", 30, 'active');

        // Track presence
        $this->matchmakingService->setPupilOnline($userId);

        // Fetch online users, incoming requests, and active outgoing requests
        $onlinePupils = $this->matchmakingService->getOnlinePupils($userId);
        $incomingRequests = $this->matchmakingService->getIncomingRequests($userId);
        $outgoingRequestIds = $this->matchmakingService->getOutgoingRequestIds($userId);

        // Check if user is in an active session
        $sessionJson = Redis::get("active_speaking_session:{$userId}");
        if ($sessionJson) {
            $session = json_decode($sessionJson, true);
            $partnerId = $session['partner_id'];

            // Check if partner's heartbeat has expired
            if (! Redis::exists("speaking_heartbeat:{$partnerId}")) {
                // Partner has been offline for > 30 seconds, terminate session
                Redis::del("active_speaking_session:{$userId}");
                Redis::del("active_speaking_session:{$partnerId}");

                return response()->json([
                    'status' => 'terminated',
                    'reason' => 'partner_offline',
                    'online_pupils' => $onlinePupils,
                    'incoming_requests' => $incomingRequests,
                    'outgoing_request_ids' => $outgoingRequestIds,
                    'quota' => $this->p2pQuotaService->checkAllowance($request->user()),
                ]);
            }

            $hbKey = "p2p_hb_at:{$userId}";
            $nowTs = now()->timestamp;
            $lastTs = Cache::get($hbKey);
            $elapsed = $lastTs ? max(1, min(15, $nowTs - (int) $lastTs)) : 5;
            Cache::put($hbKey, $nowTs, 60);

            $quota = $this->p2pQuotaService->recordUsageSeconds($request->user(), $elapsed);
            if (! $quota['allowed']) {
                Redis::del("active_speaking_session:{$userId}");
                Redis::del("active_speaking_session:{$partnerId}");

                return response()->json([
                    'status' => 'terminated',
                    'reason' => 'quota_exceeded',
                    'online_pupils' => $onlinePupils,
                    'incoming_requests' => $incomingRequests,
                    'outgoing_request_ids' => $outgoingRequestIds,
                    'quota' => $quota,
                ]);
            }

            return response()->json([
                'status' => 'alive',
                'online_pupils' => $onlinePupils,
                'incoming_requests' => $incomingRequests,
                'quota' => $quota,
            ]);
        }

        return response()->json([
            'status' => 'alive',
            'online_pupils' => $onlinePupils,
            'incoming_requests' => $incomingRequests,
            'outgoing_request_ids' => $outgoingRequestIds,
            'quota' => $this->p2pQuotaService->checkAllowance($request->user()),
        ]);
    }

    /**
     * Send direct speaking request.
     */
    public function sendRequest(Request $request): JsonResponse
    {
        $senderId = (string) auth()->id();
        $receiverId = (string) $request->input('receiver_id');

        if (! $receiverId || $senderId === $receiverId) {
            return response()->json(['error' => 'Invalid receiver.'], 400);
        }

        $this->matchmakingService->sendDirectRequest($senderId, $receiverId);

        return response()->json(['status' => 'requested']);
    }

    /**
     * Accept incoming direct speaking request.
     */
    public function acceptRequest(Request $request): JsonResponse
    {
        $allowance = $this->p2pQuotaService->checkAllowance($request->user());
        if (! $allowance['allowed']) {
            return response()->json([
                'error' => 'You have reached your daily peer speaking limit. Activate a Partner Pass for unlimited practice.',
                'quota' => $allowance,
            ], 429);
        }

        $receiverId = (string) auth()->id();
        $senderId = (string) $request->input('sender_id');

        if (! $senderId) {
            return response()->json(['error' => 'Invalid sender.'], 400);
        }

        $result = $this->matchmakingService->acceptDirectRequest($senderId, $receiverId);

        if (! $result) {
            return response()->json(['error' => 'Sender went offline or request expired.'], 400);
        }

        return response()->json($result);
    }

    /**
     * Decline incoming direct speaking request.
     */
    public function declineRequest(Request $request): JsonResponse
    {
        $receiverId = (string) auth()->id();
        $senderId = (string) $request->input('sender_id');

        if (! $senderId) {
            return response()->json(['error' => 'Invalid sender.'], 400);
        }

        $this->matchmakingService->declineDirectRequest($senderId, $receiverId);

        return response()->json(['status' => 'declined']);
    }
}
