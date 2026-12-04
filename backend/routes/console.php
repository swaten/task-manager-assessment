<?php

use Illuminate\Support\Facades\Schedule;

// Housekeeping: drop expired Sanctum tokens (access + refresh) once a day.
Schedule::command('sanctum:prune-expired --hours=24')->daily();
