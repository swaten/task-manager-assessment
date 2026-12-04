<?php

namespace Tests\Unit;

use App\Services\Ai\AiTaskParser;
use App\Services\Ai\RuleBasedTaskParser;
use App\Services\Ai\TaskFieldNormalizer;
use Illuminate\Support\Carbon;
use PHPUnit\Framework\TestCase;
use RuntimeException;

class AiTaskParsingTest extends TestCase
{
    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_normalizer_rejects_invalid_model_values(): void
    {
        $task = (new TaskFieldNormalizer)->normalize([
            'title' => '',
            'priority' => 'URGENT!!',
            'status' => 'in progress',
            'due_date' => '2030-02-31',
        ], 'Buy milk on the way home');

        $this->assertSame('Buy milk on the way home', $task['title']);
        $this->assertSame('medium', $task['priority']);
        $this->assertSame('in-progress', $task['status']);
        $this->assertNull($task['due_date']);
    }

    public function test_json_is_extracted_from_fenced_model_output(): void
    {
        $parser = new AiTaskParser(new RuleBasedTaskParser, new TaskFieldNormalizer);

        $this->assertSame(
            ['title' => 'Ship it'],
            $parser->decodeJson("Sure!\n```json\n{\"title\": \"Ship it\"}\n```")
        );

        $this->expectException(RuntimeException::class);
        $parser->decodeJson('no json here');
    }

    public function test_rule_parser_understands_dates_and_priority(): void
    {
        Carbon::setTestNow('2026-12-02 10:00:00'); // a Wednesday
        $rules = new RuleBasedTaskParser;

        $this->assertSame('2026-12-03', $rules->parse('Send the report tomorrow')['due_date']);
        $this->assertSame('2026-12-04', $rules->parse('Finish slides by friday')['due_date']);
        $this->assertSame('2026-12-07', $rules->parse('Plan sprint in 5 days')['due_date']);
        $this->assertSame('2026-12-25', $rules->parse('Order cake for 25 dec')['due_date']);
        $this->assertNull($rules->parse('Refactor the auth module')['due_date']);

        $this->assertSame('high', $rules->parse('URGENT fix the login bug')['priority']);
        $this->assertSame('low', $rules->parse('Clean up docs, not urgent')['priority']);
        $this->assertSame('Fix the login bug', $rules->parse('Urgent fix the login bug tomorrow')['title']);
    }
}
