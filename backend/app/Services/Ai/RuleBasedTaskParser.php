<?php

namespace App\Services\Ai;

use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Throwable;

/**
 * Offline fallback for the AI parser: keyword + date-phrase heuristics.
 * Keeps the "describe a task" feature usable without an API key (and makes it testable).
 */
class RuleBasedTaskParser
{
    private const HIGH = ['urgent', 'urgently', 'asap', 'critical', 'blocker', 'immediately', 'high priority', 'important'];
    private const LOW = ['low priority', 'someday', 'whenever', 'nice to have', 'no rush', 'not urgent'];

    private const WEEKDAYS = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun';
    private const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';

    /** @return array{title:string, description:string, priority:string, status:string, due_date:?string} */
    public function parse(string $text): array
    {
        $text = trim(preg_replace('/\s+/', ' ', $text) ?? $text);
        $lower = Str::lower($text);

        [$dueDate, $datePhrase] = $this->extractDate($lower);

        return [
            'title' => $this->title($text, $datePhrase),
            'description' => $text,
            'priority' => $this->priority($lower),
            'status' => $this->status($lower),
            'due_date' => $dueDate,
        ];
    }

    private function priority(string $lower): string
    {
        // "not urgent" must win over "urgent", so check LOW first.
        foreach (self::LOW as $word) {
            if (str_contains($lower, $word)) {
                return 'low';
            }
        }
        foreach (self::HIGH as $word) {
            if (preg_match('/\b'.preg_quote($word, '/').'\b/', $lower)) {
                return 'high';
            }
        }

        return 'medium';
    }

    private function status(string $lower): string
    {
        if (preg_match('/\b(already (done|finished|completed)|is done|completed)\b/', $lower)) {
            return 'done';
        }
        if (preg_match('/\b(started|working on|in progress|halfway|ongoing)\b/', $lower)) {
            return 'in-progress';
        }

        return 'todo';
    }

    /** @return array{0: ?string, 1: ?string} [Y-m-d, matched phrase] */
    private function extractDate(string $lower): array
    {
        $today = Carbon::today();
        $w = self::WEEKDAYS;
        $m = self::MONTHS;

        $patterns = [
            '/\b(?:by |on |due )?day after tomorrow\b/' => fn () => $today->copy()->addDays(2),
            '/\b(?:by |on |due )?tomorrow\b/' => fn () => $today->copy()->addDay(),
            '/\b(?:by |due )?(?:today|tonight|eod|end of (?:the )?day)\b/' => fn () => $today->copy(),
            '/\b(?:by |due )?end of (?:the )?week\b/' => fn () => $today->copy()->endOfWeek(Carbon::FRIDAY),
            '/\b(?:by |due )?next week\b/' => fn () => $today->copy()->next(Carbon::MONDAY),
            '/\b(?:by |due )?end of (?:the )?month\b/' => fn () => $today->copy()->endOfMonth(),
            '/\bin (\d{1,3}) (day|days|week|weeks)\b/' => fn ($mt) => str_starts_with($mt[2], 'week')
                ? $today->copy()->addWeeks((int) $mt[1])
                : $today->copy()->addDays((int) $mt[1]),
            '/\b(\d{4})-(\d{2})-(\d{2})\b/' => fn ($mt) => Carbon::createFromFormat('!Y-m-d', $mt[0]),
            '/\b(?:by |on |due )?(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4})\b/' => fn ($mt) => Carbon::createFromFormat(
                '!d/m/Y', sprintf('%02d/%02d/%s', $mt[1], $mt[2], strlen($mt[3]) === 2 ? '20'.$mt[3] : $mt[3])
            ),
            "/\\b(?:by |on |due )?(\\d{1,2})(?:st|nd|rd|th)? ($m)\\b/" => fn ($mt) => $this->upcoming($mt[1].' '.$mt[2]),
            "/\\b(?:by |on |due )?($m) (\\d{1,2})(?:st|nd|rd|th)?\\b/" => fn ($mt) => $this->upcoming($mt[2].' '.$mt[1]),
            "/\\b(?:by |on |due |this )?(next )?($w)\\b/" => fn ($mt) => $this->weekday($mt[2], $mt[1] !== ''),
        ];

        foreach ($patterns as $regex => $resolver) {
            if (preg_match($regex, $lower, $match)) {
                try {
                    $date = $resolver($match);
                    if ($date instanceof Carbon) {
                        return [$date->toDateString(), $match[0]];
                    }
                } catch (Throwable) {
                    // unparseable phrase — keep looking
                }
            }
        }

        return [null, null];
    }

    /** "15 dec" -> the next 15 Dec that is today or later. */
    private function upcoming(string $dayMonth): Carbon
    {
        $date = Carbon::parse($dayMonth.' '.Carbon::today()->year)->startOfDay();

        return $date->lt(Carbon::today()) ? $date->addYear() : $date;
    }

    private function weekday(string $name, bool $next): Carbon
    {
        $full = [
            'mon' => 'monday', 'tue' => 'tuesday', 'tues' => 'tuesday', 'wed' => 'wednesday',
            'thu' => 'thursday', 'thur' => 'thursday', 'thurs' => 'thursday',
            'fri' => 'friday', 'sat' => 'saturday', 'sun' => 'sunday',
        ][$name] ?? $name;

        // strtotime("friday") = today if it is Friday, otherwise the coming Friday.
        $date = Carbon::parse($full)->startOfDay();

        // "next friday" = the Friday of the following week.
        return $next ? $date->addWeek() : $date;
    }

    private function title(string $text, ?string $datePhrase): string
    {
        // First sentence, without the date phrase and filler like "remind me to".
        $first = preg_split('/(?<=[.!?])\s+|\n/', $text)[0] ?? $text;
        if ($datePhrase) {
            $first = preg_replace('/\s*'.preg_quote(trim($datePhrase), '/').'\b/i', '', $first) ?? $first;
        }
        $first = preg_replace('/^(please |pls |remind me to |i need to |need to |we need to |todo:?\s*|task:?\s*)/i', '', trim($first)) ?? $first;
        $first = preg_replace('/\b(urgent(ly)?|asap|high priority|low priority)\b[,!:]?\s*/i', '', $first) ?? $first;
        $first = trim($first, " \t,.:;-!");

        return Str::ucfirst(Str::limit($first !== '' ? $first : $text, 80, ''));
    }
}
