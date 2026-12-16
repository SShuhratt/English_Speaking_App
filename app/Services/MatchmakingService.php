<?php

namespace App\Services;

use App\Events\UserMatched;
use App\Models\Conversation;
use App\Models\User;
use Illuminate\Support\Facades\Redis;

class MatchmakingService
{
    private const QUEUE_KEY = 'speaking_matchmaking_queue';

    /**
     * Resolve Redis queue keys for either the global pool or a center-scoped tenant pool.
     *
     * @return array{0: string, 1: string}
     */
    private function resolveQueueKeys(?string $tenantNamespace = null): array
    {
        if ($tenantNamespace !== null && $tenantNamespace !== '') {
            $base = self::QUEUE_KEY.':tenant:'.$tenantNamespace;

            return [$base, $base.'_low'];
        }

        return [self::QUEUE_KEY, self::QUEUE_KEY.'_low'];
    }

    /**
     * Enter the matchmaking queue.
     */
    public function enterQueue(string $userId, ?string $topicKey = null, ?string $tenantNamespace = null): array
    {
        [$primaryQueue, $lowQueue] = $this->resolveQueueKeys($tenantNamespace);

        // Prevent duplicate instances of this user in both global and tenant queues
        Redis::lrem(self::QUEUE_KEY, 0, $userId);
        Redis::lrem(self::QUEUE_KEY.'_low', 0, $userId);
        if ($primaryQueue !== self::QUEUE_KEY) {
            Redis::lrem($primaryQueue, 0, $userId);
            Redis::lrem($lowQueue, 0, $userId);
            Redis::setex("speaking_queue_tenant:{$userId}", 300, (string) $tenantNamespace);
        } else {
            Redis::del("speaking_queue_tenant:{$userId}");
        }

        if ($topicKey) {
            Redis::setex("speaking_queue_topic:{$userId}", 300, $topicKey);
        } else {
            Redis::del("speaking_queue_topic:{$userId}");
        }

        // Retrieve partner: first from standard/high-priority queue, then from low-priority queue
        $partnerId = Redis::lpop($primaryQueue) ?: Redis::lpop($lowQueue);

        if ($partnerId) {
            $partnerId = (string) $partnerId;

            // Prevent self-matching
            if ($partnerId === $userId) {
                $karma = (int) (User::find($userId)?->pupilProfile?->karma_score ?? 100);
                if ($karma < 70) {
                    Redis::rpush($lowQueue, $userId);
                } else {
                    Redis::rpush($primaryQueue, $userId);
                }

                return ['status' => 'waiting'];
            }

            // Determine active conversation topic
            $partnerTopic = Redis::get("speaking_queue_topic:{$partnerId}");
            Redis::del("speaking_queue_topic:{$partnerId}");
            Redis::del("speaking_queue_topic:{$userId}");
            Redis::del("speaking_queue_tenant:{$partnerId}");
            Redis::del("speaking_queue_tenant:{$userId}");

            $activeTopic = ($topicKey && $topicKey !== 'free_talk') ? $topicKey : ($partnerTopic ?: 'free_talk');

            // Create a unique matching room identifier (sorted alphabetically)
            $ids = [$userId, $partnerId];
            sort($ids);
            $roomId = "room_{$ids[0]}_{$ids[1]}";

            // Save active session for both matched users in Redis
            $session1 = json_encode(['room_id' => $roomId, 'partner_id' => $partnerId, 'topic' => $activeTopic]);
            $session2 = json_encode(['room_id' => $roomId, 'partner_id' => $userId, 'topic' => $activeTopic]);

            Redis::setex("active_speaking_session:{$userId}", 3600, $session1);
            Redis::setex("active_speaking_session:{$partnerId}", 3600, $session2);

            // Set heartbeat active for both users on match initiation
            Redis::setex("speaking_heartbeat:{$userId}", 30, 'active');
            Redis::setex("speaking_heartbeat:{$partnerId}", 30, 'active');

            // Record conversation in database for streak & activity history
            try {
                Conversation::create([
                    'pupil_id' => $userId,
                    'teacher_id' => $partnerId,
                    'topic' => $activeTopic,
                    'started_at' => now(),
                ]);
            } catch (\Exception $e) {
                logger()->error("Failed to create peer conversation record: {$e->getMessage()}");
            }

            // Broadcast matching status immediately
            try {
                broadcast(new UserMatched($userId, $partnerId, $roomId, $activeTopic));
                broadcast(new UserMatched($partnerId, $userId, $roomId, $activeTopic));
            } catch (\Exception $e) {
                logger()->error("Matchmaking broadcast failed for users {$userId} & {$partnerId}: ".$e->getMessage());
            }

            return [
                'status' => 'matched',
                'room_id' => $roomId,
                'partner_id' => $partnerId,
                'topic' => $activeTopic,
            ];
        }

        // Add the current user to queue based on karma score (lower priority if < 70)
        $karma = (int) (User::find($userId)?->pupilProfile?->karma_score ?? 100);
        if ($karma < 70) {
            Redis::rpush($lowQueue, $userId);
        } else {
            Redis::rpush($primaryQueue, $userId);
        }

        return ['status' => 'waiting'];
    }

    /**
     * Leave the matchmaking queue.
     */
    public function leaveQueue(string $userId, ?string $tenantNamespace = null): void
    {
        Redis::lrem(self::QUEUE_KEY, 0, $userId);
        Redis::lrem(self::QUEUE_KEY.'_low', 0, $userId);

        $storedTenant = Redis::get("speaking_queue_tenant:{$userId}");
        $effectiveTenant = $tenantNamespace ?: ($storedTenant ? (string) $storedTenant : null);
        if ($effectiveTenant) {
            [$primaryQueue, $lowQueue] = $this->resolveQueueKeys($effectiveTenant);
            Redis::lrem($primaryQueue, 0, $userId);
            Redis::lrem($lowQueue, 0, $userId);
        }

        Redis::del("speaking_queue_tenant:{$userId}");
        Redis::del("speaking_queue_topic:{$userId}");

        $sessionJson = Redis::get("active_speaking_session:{$userId}");
        if ($sessionJson) {
            $session = json_decode($sessionJson, true);
            $partnerId = $session['partner_id'];

            Redis::del("active_speaking_session:{$userId}");
            Redis::del("active_speaking_session:{$partnerId}");
            Redis::del("speaking_heartbeat:{$userId}");
            Redis::del("speaking_heartbeat:{$partnerId}");
            $this->clearDirectRequestsBetween($userId, (string) $partnerId);
        }
    }

    /**
     * Mark a pupil as active/online on the speaking page.
     */
    public function setPupilOnline(string $userId): void
    {
        Redis::zadd('speaking_online_pupils', time(), $userId);
        Redis::zremrangebyscore('speaking_online_pupils', '-inf', time() - 35);
    }

    /**
     * Mark a pupil as offline from the speaking page.
     */
    public function setPupilOffline(string $userId): void
    {
        Redis::zrem('speaking_online_pupils', $userId);
    }

    /**
     * Get list of other online pupils.
     */
    public function getOnlinePupils(string $currentUserId): array
    {
        Redis::zremrangebyscore('speaking_online_pupils', '-inf', time() - 35);
        $onlineIds = Redis::zrange('speaking_online_pupils', 0, -1);
        $onlineIds = array_diff($onlineIds, [$currentUserId]);

        if (empty($onlineIds)) {
            return [];
        }

        return User::whereIn('id', $onlineIds)
            ->where('role', 'pupil')
            ->with('pupilProfile')
            ->get()
            ->map(fn ($u) => [
                'id' => $u->id,
                'name' => $u->full_name,
                'headline' => $u->pupilProfile?->headline ?? '',
                'target_overall_band' => $u->pupilProfile?->target_overall_band ?? '',
                'target_speaking_band' => $u->pupilProfile?->target_speaking_band ?? '',
                'avatar_url' => $u->avatar,
            ])
            ->toArray();
    }

    /**
     * Send direct speaking request to a pupil.
     */
    public function sendDirectRequest(string $senderId, string $receiverId): void
    {
        $now = time();
        Redis::hset("speaking_direct_requests:{$receiverId}", $senderId, $now);
        Redis::expire("speaking_direct_requests:{$receiverId}", 60);

        Redis::hset("speaking_outgoing_requests:{$senderId}", $receiverId, $now);
        Redis::expire("speaking_outgoing_requests:{$senderId}", 60);
    }

    /**
     * Clear any pending direct requests between two pupils in both directions.
     */
    public function clearDirectRequestsBetween(string $userA, string $userB): void
    {
        Redis::hdel("speaking_direct_requests:{$userA}", $userB);
        Redis::hdel("speaking_direct_requests:{$userB}", $userA);
        Redis::hdel("speaking_outgoing_requests:{$userA}", $userB);
        Redis::hdel("speaking_outgoing_requests:{$userB}", $userA);
    }

    /**
     * Get active outgoing direct speaking request receiver IDs for a pupil.
     *
     * @return array<int, string>
     */
    public function getOutgoingRequestIds(string $senderId): array
    {
        $requests = Redis::hgetall("speaking_outgoing_requests:{$senderId}");
        if (empty($requests)) {
            return [];
        }

        $activeReceiverIds = [];
        $now = time();
        foreach ($requests as $receiverId => $timestamp) {
            if ($now - (int) $timestamp > 30) {
                Redis::hdel("speaking_outgoing_requests:{$senderId}", $receiverId);
                Redis::hdel("speaking_direct_requests:{$receiverId}", $senderId);
            } else {
                $activeReceiverIds[] = (string) $receiverId;
            }
        }

        return $activeReceiverIds;
    }

    /**
     * Get active incoming speaking requests for a pupil.
     */
    public function getIncomingRequests(string $receiverId): array
    {
        $requests = Redis::hgetall("speaking_direct_requests:{$receiverId}");
        if (empty($requests)) {
            return [];
        }

        $senderIds = [];
        $now = time();
        foreach ($requests as $senderId => $timestamp) {
            if ($now - (int) $timestamp > 30) {
                Redis::hdel("speaking_direct_requests:{$receiverId}", $senderId);
                Redis::hdel("speaking_outgoing_requests:{$senderId}", $receiverId);
            } else {
                $senderIds[] = $senderId;
            }
        }

        if (empty($senderIds)) {
            return [];
        }

        return User::whereIn('id', $senderIds)
            ->where('role', 'pupil')
            ->with('pupilProfile')
            ->get()
            ->map(fn ($u) => [
                'id' => $u->id,
                'name' => $u->full_name,
                'headline' => $u->pupilProfile?->headline ?? '',
                'target_overall_band' => $u->pupilProfile?->target_overall_band ?? '',
                'target_speaking_band' => $u->pupilProfile?->target_speaking_band ?? '',
                'avatar_url' => $u->avatar,
            ])
            ->toArray();
    }

    /**
     * Decline a direct speaking request.
     */
    public function declineDirectRequest(string $senderId, string $receiverId): void
    {
        Redis::hdel("speaking_direct_requests:{$receiverId}", $senderId);
        Redis::hdel("speaking_outgoing_requests:{$senderId}", $receiverId);
    }

    /**
     * Accept a direct speaking request and establish a match.
     */
    public function acceptDirectRequest(string $senderId, string $receiverId): ?array
    {
        $this->clearDirectRequestsBetween($senderId, $receiverId);

        if (! Redis::zscore('speaking_online_pupils', $senderId)) {
            return null;
        }

        if (Redis::exists("active_speaking_session:{$senderId}") || Redis::exists("active_speaking_session:{$receiverId}")) {
            return null;
        }

        Redis::lrem('speaking_matchmaking_queue', 0, $senderId);
        Redis::lrem('speaking_matchmaking_queue', 0, $receiverId);

        $ids = [$senderId, $receiverId];
        sort($ids);
        $roomId = "room_{$ids[0]}_{$ids[1]}";

        $session1 = json_encode(['room_id' => $roomId, 'partner_id' => $receiverId]);
        $session2 = json_encode(['room_id' => $roomId, 'partner_id' => $senderId]);

        Redis::setex("active_speaking_session:{$senderId}", 3600, $session1);
        Redis::setex("active_speaking_session:{$receiverId}", 3600, $session2);

        Redis::setex("speaking_heartbeat:{$senderId}", 30, 'active');
        Redis::setex("speaking_heartbeat:{$receiverId}", 30, 'active');

        // Record conversation in database for streak & activity history
        try {
            Conversation::create([
                'pupil_id' => $senderId,
                'teacher_id' => $receiverId,
                'started_at' => now(),
            ]);
        } catch (\Exception $e) {
            logger()->error("Failed to create direct request conversation record: {$e->getMessage()}");
        }

        try {
            broadcast(new UserMatched($senderId, $receiverId, $roomId));
            broadcast(new UserMatched($receiverId, $senderId, $roomId));
        } catch (\Exception $e) {
            logger()->error("Matchmaking direct request broadcast failed for users {$senderId} & {$receiverId}: ".$e->getMessage());
        }

        return [
            'status' => 'matched',
            'room_id' => $roomId,
            'partner_id' => $senderId,
        ];
    }
}
