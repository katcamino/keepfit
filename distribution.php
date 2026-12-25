<?php
declare(strict_types=1);

const DISTRIBUTION_VERSION = '3.0';

function distributionProfile(array $record): array {
    $answers = $record['answers'] ?? [];
    $profile = [];
    foreach (questionnaireDirections($answers) as $season => $goal) {
        $route = $answers['habit_route'][$season] ?? null;
        $habits = [];
        $action = '';
        if ($route && !empty($route['use_tracker'])) {
            foreach (trackerHabits($route) as $habit) {
                $id = $habit['id'];
                // Known free-text equivalent in the meal setting category.
                $habits[] = $habit['name'] === 'Сервировать стол' ? 'personal-table-setting' : $id;
                if ($habit['scored']) $action = trim($record['plan'][$season][$id]['action'] ?? '');
            }
        } elseif (!$route) {
            $habits = array_slice(array_values($answers['personal_habits'][$season] ?? []), 0, 3);
        }
        if (is_string($goal) && str_ends_with($goal, 'satisfied')) $goal = null;
        $profile[$season] = [$goal, $habits, $action];
    }
    return $profile;
}

function habitAffinity(string $a, string $b): float {
    if ($a === $b) return 1.0;
    static $map = null;
    if ($map === null) {
        // Catalog IDs, strongest relation first. A habit can belong to several sets.
        $map = [];
        $relations = [
            85 => [
                'recovery-sleep-2 recovery-sleep-1', 'movement-daily-3 movement-daily-4',
                'table-setting variety-4', 'weight-3 healthier-1', 'movement-sport-4 movement-training-5',
                'recovery-stress-4 recovery-stress-2', 'variety-2 weight-4',
                'movement-sport-2 movement-training-6',
            ],
            65 => [
                'recovery-sleep-1 recovery-sleep-2 recovery-sleep-3',
                'recovery-stress-3 recovery-stress-4 recovery-stress-2',
                'recovery-stress-4 recovery-stress-1 recovery-stress-5',
                'recovery-rest-1 recovery-rest-2 recovery-rest-3 recovery-rest-4 recovery-rest-5 recovery-stress-5',
                'movement-daily-1 movement-daily-2 movement-daily-3 movement-daily-4',
                'movement-sport-1 movement-sport-2 movement-sport-3 movement-sport-4 movement-sport-5 movement-training-5',
                'movement-training-1 movement-training-2 movement-training-3 movement-training-4 movement-training-6',
                'movement-sport-2 movement-training-6 movement-training-5',
                'weight-2 weight-4 weight-1 healthier-4', 'healthier-5 weight-1 variety-1',
                'variety-2 variety-3 table-setting variety-4', 'weight-3 healthier-1 healthier-3',
            ],
            35 => [
                'recovery-stress-1 recovery-stress-2 recovery-stress-3 recovery-stress-4 recovery-stress-5 recovery-rest-1 recovery-rest-2 recovery-rest-3 recovery-rest-4 recovery-rest-5',
                'recovery-stress-1 recovery-stress-5 recovery-sleep-1 recovery-sleep-2 recovery-sleep-3',
                'movement-daily-1 movement-daily-2 movement-daily-3 movement-daily-4 movement-sport-1 movement-training-3 movement-sport-2 movement-training-6',
                'movement-sport-4 movement-sport-3 movement-sport-1 movement-training-4 movement-training-3 movement-training-2 movement-training-1 movement-sport-2 movement-training-6 movement-training-5',
                'weight-2 healthier-2 healthier-5 weight-4 weight-3 weight-1 healthier-1 healthier-4 healthier-3',
                'variety-2 healthier-5 weight-4 variety-1 variety-3 table-setting healthier-4 variety-4',
            ],
        ];
        foreach ($relations as $weight => $sets) {
            foreach ($sets as $set) {
                $ids = explode(' ', $set);
                foreach ($ids as $x) foreach ($ids as $y) $map["personal-$x"]["personal-$y"] ??= $weight / 100;
            }
        }
    }
    return $map[$a][$b] ?? 0.0;
}

// At most three choices per season. Match each choice at most once.
function matchedHabits(array $a, array $b, int $i = 0): float {
    if ($i >= count($a)) return 0.0;
    $best = 0.0;
    foreach ($b as $j => $id) {
        $weight = $i === 0 && $j === 0 ? 55 : ($i === 0 || $j === 0 ? 30 : 20 / (count($a) - 1));
        $rest = $b;
        unset($rest[$j]);
        $best = max($best, $weight * habitAffinity($a[$i], $id) + matchedHabits($a, $rest, $i + 1));
    }
    return $best;
}

function seasonCompatibility(array $left, array $right): ?float {
    [$goal, $a, $action] = $left;
    [$other, $b, $second] = $right;
    if (count($a) > count($b)) [$a, $b] = [$b, $a];
    $weight = !$a ? 0 : (count($a) > 1 ? 75 : 55);
    $points = matchedHabits($a, $b);
    if ($goal !== null && $other !== null) {
        $weight += 20;
        if ($goal === $other) $points += 20;
    }
    if ($action !== '' && $second !== '') {
        $weight += 5;
        if ($action === $second) $points += 5;
    }
    return $weight ? $points / $weight : null;
}

function profileCompatibility(array $a, array $b): float {
    $sum = $count = 0;
    foreach ($a as $season => $left) {
        $score = seasonCompatibility($left, $b[$season]);
        if ($score === null) continue;
        $sum += $score;
        $count++;
    }
    return $count ? $sum / $count : 0.0;
}

function distributionObjective(array $means, array $minimums): float {
    return 0.60 * array_sum($means) / count($means) + 0.25 * min($minimums)
        - 0.15 * (max($means) - min($means));
}

// Use cached sums for unchanged members when evaluating one replacement.
function replacementStats(array $members, array $sums, int $out, int $in, array &$matrix): array {
    $size = count($members) - 1;
    if (!$size) return [0, 0];
    $incoming = $total = 0.0;
    $minimum = INF;
    foreach ($members as $id) {
        if ($id === $out) continue;
        $incoming += $matrix[$in][$id];
        $sum = $sums[$id] - $matrix[$out][$id] + $matrix[$in][$id];
        $minimum = min($minimum, $sum);
        $total += $sum;
    }
    return [($total + $incoming) / ($size * ($size + 1)), min($minimum, $incoming) / $size];
}

// Seed a group with one participant, then add the closest remaining profiles.
function seedTeams(array $order, int $count, array &$matrix): array {
    $n = count($order);
    $left = array_fill_keys($order, 0.0);
    $teams = [];
    for ($k = 0; $k < $count; $k++) {
        $size = intdiv($n, $count) + (int)($k < $n % $count);
        $next = array_key_first($left);
        $team = [];
        while (count($team) < $size) {
            $id = $next;
            $team[] = $id;
            unset($left[$id]);
            $max = -INF;
            foreach ($left as $candidate => $sum) {
                $sum = (count($team) === 1 ? 0 : $sum) + $matrix[$id][$candidate];
                $left[$candidate] = $sum;
                if ($sum > $max) {
                    $max = $sum;
                    $next = $candidate;
                }
            }
        }
        $teams[] = $team;
    }
    return $teams;
}

function optimizeTeams(array $profiles, int $count): array {
    $n = count($profiles);
    $order = range(0, $n - 1);
    if ($count === 1) return [$order];
    $matrix = [];
    foreach ($profiles as $i => $profile) {
        for ($j = 0; $j < $i; $j++) {
            $matrix[$i][$j] = $matrix[$j][$i] = profileCompatibility($profile, $profiles[$j]);
        }
    }
    $best = -INF;
    // Local repeatable sequence for PHP 8.1 without affecting global random state.
    $seed = 42;
    $pick = static function (int $limit) use (&$seed): int {
        $seed = ($seed * 48271) % 2147483647;
        return $seed % $limit;
    };
    // Bound the number of member comparisons per request. Keep small draws exhaustive per round.
    $size = (int)ceil($n / $count);
    $starts = max(1, min(24, intdiv(80000, $n * $n)));
    $rounds = min(100, 2 * $n);
    $budget = max(1, intdiv(12000000, $starts * $rounds * $size));
    for ($run = 0; $run < $starts; $run++) {
        $groups = array_fill(0, $count, []);
        if ($run) {
            for ($i = $n - 1; $i > 0; $i--) {
                $j = $pick($i + 1);
                [$order[$i], $order[$j]] = [$order[$j], $order[$i]];
            }
        }
        if ($run % 2 === 0) {
            $groups = seedTeams($order, $count, $matrix);
        } else {
            foreach ($order as $i => $id) $groups[$i % $count][] = $id;
        }
        for ($round = 0; $round <= $rounds; $round++) {
            $sums = $means = $minimums = [];
            foreach ($groups as $k => $members) {
                $scores = [];
                foreach ($members as $x) {
                    $sums[$x] = 0.0;
                    foreach ($members as $y) if ($x !== $y) $sums[$x] += $matrix[$x][$y];
                    $scores[] = $sums[$x] / max(1, count($members) - 1);
                }
                $means[$k] = array_sum($scores) / count($scores);
                $minimums[$k] = min($scores);
            }
            $value = distributionObjective($means, $minimums);
            if ($value > $best + 1e-10) {
                $best = $value;
                $winner = $groups;
            }
            if ($round === $rounds) break;
            $swap = null;
            foreach (teamSwapCandidates($groups, $budget, $pick) as [$a, $i, $b, $j]) {
                $x = $groups[$a][$i];
                $y = $groups[$b][$j];
                $m = $means;
                $l = $minimums;
                [$m[$a], $l[$a]] = replacementStats($groups[$a], $sums, $x, $y, $matrix);
                [$m[$b], $l[$b]] = replacementStats($groups[$b], $sums, $y, $x, $matrix);
                $candidate = distributionObjective($m, $l);
                if ($candidate > $value + 1e-10) {
                    $value = $candidate;
                    $swap = [$a, $i, $b, $j];
                }
            }
            if (!$swap) break;
            [$a, $i, $b, $j] = $swap;
            [$groups[$a][$i], $groups[$b][$j]] = [$groups[$b][$j], $groups[$a][$i]];
        }
    }
    return $winner;
}

function teamSwapCandidates(array $groups, int $budget, Closure $pick): Generator {
    $n = array_sum(array_map('count', $groups));
    if ($n * ($n - 1) / 2 <= $budget) {
        foreach ($groups as $a => $left) {
            for ($b = $a + 1; $b < count($groups); $b++) {
                foreach ($left as $i => $_) foreach ($groups[$b] as $j => $_other) yield [$a, $i, $b, $j];
            }
        }
        return;
    }
    for ($k = 0; $k < $budget; $k++) {
        $a = $pick(count($groups));
        $b = ($a + 1 + $pick(count($groups) - 1)) % count($groups);
        yield [$a, $pick(count($groups[$a])), $b, $pick(count($groups[$b]))];
    }
}


function questionnaireDirections(array $answers): array {
    $directions = [];
    foreach (MARATHON_SEASONS as $key => $_) {
        $intent = $answers[$key . '_intent'] ?? $answers['habit_route'][$key]['goal'] ?? null;
        $legacy = $answers['goals'][$key][0] ?? null;
        // Numeric answers keep legacy forms eligible and readable in the survey.
        $directions[$key] = is_string($intent) && $intent !== '' ? $intent : (is_int($legacy) ? $legacy : null);
    }
    return $directions;
}

function distributionMembers(array $d): array {
    $ids = [];
    foreach ($d['users'] as $user) {
        $id = $user['id'];
        if (($user['role'] ?? '') === 'admin' || ($user['participating'] ?? true) === false) continue;
        $answers = $d['questionnaires'][$id]['answers'] ?? [];
        if (!in_array(null, questionnaireDirections($answers), true)) $ids[] = (string)$id;
    }
    sort($ids, SORT_STRING);
    return $ids;
}

function distributionStats(array $d, array $groups): array {
    $result = [];
    foreach ($groups as $index => $group) {
        $previous = [];
        $sum = $pairs = $achievements = $directionSum = 0;
        foreach ($group as $id) {
            $profile = distributionProfile($d['questionnaires'][$id] ?? []);
            foreach ($previous as $other) {
                $sum += profileCompatibility($profile, $other);
                foreach ($profile as $season => [$goal]) {
                    if (is_string($goal) && $goal === $other[$season][0]) $directionSum++;
                }
                $pairs++;
            }
            $previous[] = $profile;
            $answers = $d['questionnaires'][$id]['answers'] ?? [];
            if (!empty($answers['achievement_categories']) || trim((string)($answers['achievement_description'] ?? '')) !== '') {
                $achievements++;
            }
        }
        $result[] = [
            'team_id' => $index + 1,
            'member_ids' => $group,
            'average_direction_similarity' => $pairs ? $directionSum / ($pairs * count(MARATHON_SEASONS)) : null,
            'compatibility' => $pairs ? $sum / $pairs : null,
            'achievements_count' => $achievements,
        ];
    }
    return $result;
}

function distributionSignature(array $d): string {
    $records = [];
    foreach (distributionMembers($d) as $id) $records[$id] = distributionProfile($d['questionnaires'][$id] ?? []);
    return hash('sha256', json_encode([DISTRIBUTION_VERSION, $records], JSON_THROW_ON_ERROR));
}

function buildDistribution(array $d, int $teamCount = 10): array {
    $ids = distributionMembers($d);
    $n = count($ids);
    if ($teamCount === 1 && $n !== 1) throw new RuntimeException('Для одной команды нужна ровно одна корректная анкета. Сейчас: '.$n);
    if (!in_array($teamCount, [1,2,7,10], true)) throw new RuntimeException('Выберите 1, 2, 7 или 10 команд');
    if ($n < $teamCount) throw new RuntimeException('Для '.$teamCount.' команд требуется минимум '.$teamCount.' участников с корректными анкетами. Сейчас: '.$n);
    $profiles = array_map(fn($id) => distributionProfile($d['questionnaires'][$id]), $ids);
    $groups = [];
    foreach (optimizeTeams($profiles, $teamCount) as $indices) {
        $group = array_map(fn($i) => $ids[$i], $indices);
        sort($group, SORT_STRING);
        $groups[] = $group;
    }
    return [
        'distribution_id'=>1, 'status'=>'draft', 'team_count'=>$teamCount,
        'algorithm_version'=>DISTRIBUTION_VERSION, 'created_at'=>date(DATE_ATOM), 'approved_at'=>null,
        'source_signature'=>distributionSignature($d), 'teams'=>distributionStats($d, $groups),
    ];
}

function distributionView(array $d):array{$dist=$d['distribution']??null;if(!$dist)return ['status'=>'not_started','stale'=>false,'teams'=>[]];$groups=array_map(fn($x)=>$x['member_ids'],$dist['teams']);$dist['teams']=distributionStats($d,$groups);$dist['stale']=$dist['status']==='draft'&&($dist['source_signature']??'')!==distributionSignature($d);return $dist;}
