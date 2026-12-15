<?php

namespace App\Services;

class TopicService
{
    /**
     * In-memory cache of the IELTS Speaking Assistant topic catalog indexed by topic ID.
     *
     * @var array<string, array<string, mixed>>|null
     */
    private static ?array $topicsById = null;

    /**
     * Minimal fallback topic in case the JSON catalog is unavailable.
     *
     * @var array<string, mixed>
     */
    private const FALLBACK_FREE_TALK = [
        'id' => 'free_talk',
        'part' => 'general',
        'category' => 'general',
        'category_key' => 'topics.cat_general',
        'title_key' => 'topics.free_talk_title',
        'default_title' => 'Free Talk & Casual Conversation',
        'prompt_key' => 'topics.free_talk_prompt',
        'default_prompt' => 'Speak freely about your day, personal interests, or any topic of mutual curiosity.',
        'bullets_keys' => [
            'topics.free_talk_b1',
            'topics.free_talk_b2',
            'topics.free_talk_b3',
        ],
        'default_bullets' => [
            'Break the ice with a warm introduction',
            'Ask open-ended follow-up questions',
            'Share a real personal story or opinion',
        ],
        'tips' => [],
        'vocabulary' => [],
        'questions' => [],
    ];

    /**
     * Load and index topics from resources/data/ielts_speaking_topics.json.
     *
     * @return array<string, array<string, mixed>>
     */
    private static function loadCatalog(): array
    {
        if (self::$topicsById !== null) {
            return self::$topicsById;
        }

        $path = base_path('resources/data/ielts_speaking_topics.json');
        $indexed = [];

        if (is_file($path)) {
            $raw = file_get_contents($path);
            if ($raw !== false) {
                $decoded = json_decode($raw, true);
                if (is_array($decoded)) {
                    foreach ($decoded as $topic) {
                        if (is_array($topic) && ! empty($topic['id']) && is_string($topic['id'])) {
                            $indexed[$topic['id']] = $topic;
                        }
                    }
                }
            }
        }

        if (! isset($indexed['free_talk'])) {
            $indexed = ['free_talk' => self::FALLBACK_FREE_TALK] + $indexed;
        }

        self::$topicsById = $indexed;

        return self::$topicsById;
    }

    /**
     * Get all available speaking topics.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function getAll(): array
    {
        return array_values(self::loadCatalog());
    }

    /**
     * Find a topic by its key or return default free talk.
     *
     * @return array<string, mixed>
     */
    public static function find(?string $key): array
    {
        $catalog = self::loadCatalog();

        if ($key && isset($catalog[$key])) {
            return $catalog[$key];
        }

        return $catalog['free_talk'];
    }

    /**
     * Check if a given topic key is a challenge topic.
     */
    public static function isChallenge(?string $key): bool
    {
        if (! $key) {
            return false;
        }

        $topic = self::find($key);

        return ! empty($topic['is_challenge']);
    }

    /**
     * Get challenge bonus XP for a topic.
     */
    public static function getChallengeBonus(?string $key): int
    {
        if (! self::isChallenge($key)) {
            return 0;
        }

        $topic = self::find($key);

        return (int) ($topic['challenge_bonus_xp'] ?? 25);
    }
}
