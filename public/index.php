<?php
declare(strict_types=1);
date_default_timezone_set('Europe/Moscow');
require __DIR__ . '/../storage.php';
require __DIR__ . '/../pulse.php';
require __DIR__ . '/../habit-route.php';
require __DIR__ . '/../seasons.php';

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (pulseMode()) {
    if (!str_starts_with($path, '/keepfit/')) {
        http_response_code(404);
        exit;
    }
    $path = substr($path, strlen('/keepfit'));
    header('Referrer-Policy: no-referrer');
}

if ($path === '/api/health') {
    try {
        if (pulseMode()) {
            $ready = pulseDb()->query('SELECT 1 FROM keepfit_state WHERE id = 1')->fetchColumn();
            if ($ready === false) {
                reply(['status' => 'unavailable'], 503);
            }
        } else {
            db();
        }
        reply(['status' => 'ok']);
    } catch (Throwable $error) {
        reply(['status' => 'unavailable'], 503);
    }
}

if (str_starts_with($path, '/api/')) {
    if (pulseMode()) {
        session_name('keepfit_session');
        session_set_cookie_params(['path' => '/keepfit/', 'secure' => true, 'httponly' => true, 'samesite' => 'Lax']);
        header('Cache-Control: no-store');
    }
    set_exception_handler(function (Throwable $error): never {
        error_log('Keepfit request failed: ' . get_class($error));
        reply(['error' => 'Внутренняя ошибка сервиса'], 500);
    });
    ini_set('session.use_strict_mode', '1');
    if (!@session_start()) {
        reply(['error' => 'Не удалось открыть сессию'], 503);
    }
}
if(!function_exists('mb_strlen')){function mb_strlen(string $s):int{return preg_match_all('/./us',$s);}}
if(!function_exists('mb_substr')){function mb_substr(string $s,int $start,?int $length=null):string{return implode('',array_slice(preg_split('//u',$s,-1,PREG_SPLIT_NO_EMPTY),$start,$length));}}
function reply($data,int $code=200):never{http_response_code($code);header('Content-Type: application/json; charset=utf-8');echo json_encode($data,JSON_UNESCAPED_UNICODE);exit;}
function user(array $d): ?array {
    $uid = $_SESSION['uid'] ?? null;
    if (!is_string($uid) || $uid === '') {
        return null;
    }
    foreach ($d['users'] as $user) {
        if (($user['id'] ?? null) === $uid) {
            return $user;
        }
    }
    return null;
}
function seasonKey(array $d):string {
    $season = (string)($d['season'] ?? 'Питание');
    if (preg_match('/восстанов/iu', $season)) return 'recovery';
    if (preg_match('/движ/iu', $season)) return 'movement';
    return 'nutrition';
}
function habits(array $d, string $id, ?string $season = null): array {
    $season ??= seasonKey($d);
    if (empty($d['questionnaires'][$id])) return [];
    $answers = $d['questionnaires'][$id]['answers'] ?? [];
    $route = $answers['habit_route'][$season] ?? null;
    if ($route !== null) {
        return trackerHabits($route);
    }

    // Older questionnaires used personal habits, daily actions or numbered goals.
    $catalog=['nutrition'=>['Есть больше овощей и фруктов','Поддерживать водный баланс','Собирать сбалансированную тарелку','Есть больше домашней еды','Выстроить комфортный режим питания','Сократить то, чего хочется есть меньше','Есть осознанно','Разнообразить питание','Разобраться со своим питанием'],'recovery'=>['Достаточно спать','Выстроить режим сна','Устраивать digital sunset','Создать вечерний ритуал восстановления','Учиться расслабляться в течение дня','Добавить больше движения и свежего воздуха','Регулярно бывать на природе','Учиться отключаться от работы','Планировать личное восстановление'],'movement'=>['Больше двигаться в течение дня','Не засиживаться на работе','Добавить ежедневную разминку','Развивать силу','Развивать гибкость и мобильность','Заботиться о спине и осанке','Добавлять интенсивную нагрузку','Выбрать свой вид спорта','Поставить спортивную цель','Найти свой формат активного отдыха']];
    if (!empty($answers['personal_habits'][$season])) {
    $out=[];
    foreach($answers['personal_habits'][$season] as $index=>$habitId){
        $out[]=['id'=>'personal-'.$habitId,'name'=>$answers['personal_habit_labels'][$season][$index],'scored'=>$index===0];
    }
    return $out;
}if(isset($answers['daily_actions'][$season]))return [['id'=>(string)($answers['goals'][$season][0]??1),'name'=>$answers['daily_actions'][$season]]];$goals=$answers['goals'][$season]??[];$out=[];foreach($goals as $i){$i=(int)$i;$name=$catalog[$season][$i-1]??null;if(!$name)continue;if(!empty($answers['daily_actions'][$season]))$name=$answers['daily_actions'][$season];if($i===count($catalog[$season]))$name=trim((string)($answers['custom_goals'][$season]??''))?:$name;$out[]=['id'=>(string)$i,'name'=>$name];}if(!$out){foreach($d['users'] as $u)if($u['id']===$id){$out[]=['id'=>'legacy','name'=>($u['goal']??'')?:'Ежедневная привычка'];break;}}return $out;}
function activeTrackerHabits(array $data, string $uid, string $season): array {
    $items = habits($data, $uid, $season);
    $record = $data['questionnaires'][$uid] ?? [];
    if (!$items || !$record) return $items;
    foreach (MARATHON_SEASONS as $origin => $_) {
        if ($origin === $season) break;
        foreach (habits($data, $uid, $origin) as $habit) {
            $id = $habit['id'];
            if (!empty($record['excluded_maintenance'][$origin][$id][$season])) continue;
            $items[] = ['id'=>"keep-$origin-$id", 'name'=>$habit['name'], 'scored'=>false,
                'origin'=>$origin, 'source_id'=>$id];
        }
    }
    return $items;
}

function configuredSeasonStart(array $data, string $season): ?DateTimeImmutable {
    $currentStart = $season === seasonKey($data) ? ($data['season_start_date'] ?? '') : '';
    foreach ([$currentStart, $data['season_start_dates'][$season] ?? ''] as $value) {
        $date = substr(trim((string)$value), 0, 10);
        $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $date);
        if ($parsed && $parsed->format('Y-m-d') === $date) return $parsed;
    }
    return null;
}
// The tracker, score and calendar share the same inclusive 21-day window.
function seasonWindow(array $data, string $season): array {
    $today = new DateTimeImmutable('today');
    $configured = configuredSeasonStart($data, $season);
    // Keep the existing rolling practice window until the schedule is configured.
    $start = $configured ?? $today->modify('-20 days');
    $end = $start->modify('+20 days');
    $dates = [];
    for ($day = $start; $day <= $end; $day = $day->modify('+1 day')) {
        $dates[$day->format('Y-m-d')] = [
            'date' => $day->format('Y-m-d'),
            'weekday' => (int)$day->format('N'),
            'future' => $day > $today,
        ];
    }
    return [
        'configured' => $configured !== null,
        'start' => array_key_first($dates),
        'edit_start' => max($start, $today->modify('-2 days'))->format('Y-m-d'),
        'end' => array_key_last($dates),
        'closed' => $today > $end,
        'day' => max(0, min(21, (int)$start->diff($today)->format('%r%a') + 1)),
        'dates' => $dates,
    ];
}

function memberResult(array $data, string $id, string $season, array $window, array $checks): array {
    $habits = habits($data, $id, $season);
    $scored = [];
    foreach ($habits as $habit) {
        if ($habit['scored'] ?? true) $scored[$habit['id']] = true;
    }
    $count = count($scored);
    $legacy = !isset($data['questionnaires'][$id]['answers']['habit_route'][$season]);
    $fallback = $legacy ? ($habits[0]['id'] ?? '') : '';
    $byDate = [];
    foreach ($checks as $check) {
        $date = $check['date'] ?? '';
        if ($window['dates'][$date]['future'] ?? true) continue;
        if (($check['season'] ?? ($legacy ? seasonKey($data) : '')) !== $season) continue;
        $habit = $check['habit'] ?? $fallback;
        // The last saved answer replaces any earlier answer for this cell.
        if (isset($scored[$habit])) $byDate[$date][$habit] = !empty($check['done']);
    }
    $marks = [];
    $successful = $completed = 0;
    foreach ($byDate as $date => $answers) {
        $done = count(array_filter($answers));
        $completed += $done;
        if ($done) $successful++;
        $marks[$date] = match (true) {
            $done === $count => 'done',
            $done > 0 => 'partial',
            count($answers) === $count => 'missed',
            default => 'unmarked',
        };
    }
    return [
        'tracking' => $count > 0,
        'percent' => $count ? 100 * $completed / (21 * $count) : 0,
        'days' => $successful,
        'marks' => $marks,
    ];
}

function teamCalendar(array $data, string $team, array $checksByUser, array $results): array {
    if ($team === '') return [];
    $seasons = [];
    foreach (['nutrition', 'movement', 'recovery'] as $key) {
        $window = seasonWindow($data, $key);
        $marks = [];
        if ($window['configured']) {
            foreach ($data['users'] as $member) {
                if (($member['team'] ?? '') !== $team || $member['role'] === 'admin') continue;
                $id = $member['id'];
                $result = $data['season_results'][$key]['members'][$id] ?? ($key === seasonKey($data)
                    ? $results[$id] : memberResult($data, $id, $key, $window, $checksByUser[$id] ?? []));
                if ($result['marks']) $marks[$id] = $result['marks'];
            }
        }
        $seasons[] = [
            'key' => $key,
            'days' => $window['configured'] ? array_values($window['dates']) : [],
            'marks' => (object)$marks,
        ];
    }
    return $seasons;
}

function achievements(int $days): array {
    $out = [];
    foreach ([1=>'🌱',7=>'⚡',10=>'🎯',14=>'📅',21=>'🏆'] as $target => $emoji) {
        $out[] = ['days'=>$target, 'emoji'=>$emoji, 'unlocked'=>$days >= $target];
    }
    return $out;
}

function teamStandings(array $data, array $results): array {
    $scores = [];
    foreach ($data['users'] as $member) {
        if ($member['role'] === 'admin' || empty($member['team'])) continue;
        $result = $results[$member['id']];
        // Opting out is different from tracking with zero successful days.
        if ($result['tracking']) $scores[$member['team']][] = $result['percent'];
    }
    $teams = [];
    foreach ($data['teams'] as $name) {
        $values = $scores[$name] ?? [];
        $percent = $values ? array_sum($values) / count($values) : 0;
        $teams[] = [
            'name' => $name,
            'display_name' => $data['team_display_names'][$name] ?? $name,
            'tracking_count' => count($values),
            'percent' => $percent,
            'progress' => (int)round($percent),
        ];
    }
    rankSeasonRows($teams);
    return array_values($teams);
}
function teamNames():array{return ['Бирюзовая','Синяя','Зеленая','Красная','Желтая','Оранжевая','Фиолетовая','Розовая','Белая','Бордовая'];}
function pitStopTeams(): array {
    $colors = ['#89dacf','#839fff','#87c982','#f37e78','#eed46f','#f4ac68','#b99af4','#ed9fc4','#edf2f2','#ca7995'];
    $names = teamNames();
    return array_map(fn($id) => ['id' => $id, 'name' => $names[$id - 1], 'color' => $colors[$id - 1]],
        [10, 1, 2, 3, 4, 9, 8, 7, 6, 5]);
}

function pitStopAssignment(array $data, array $user): ?array {
    $distribution = $data['distribution'] ?? [];
    if (($distribution['status'] ?? '') !== 'approved' || empty($user['team'])) return null;
    foreach (pitStopTeams() as $team) {
        if ($team['name'] !== $user['team']) continue;
        // Existing approved distributions may predate the reveal token.
        $revision = $distribution['reveal_token'] ?? hash('sha256', json_encode($distribution));
        return ['team_id' => $team['id'], 'revision' => $revision];
    }
    return null;
}
function questionnaireConfig(array $d):array{return array_merge(['closes_at'=>null,'assignment_finalized'=>false],$d['questionnaire_config']??[]);}
// Store only unique screens and forward transitions, independently of editable answers.
function recordQuestionnaireVisit(array &$data, string $id, array $input, bool $submitted, ?string $previousActivity): void {
    $visit = $data['questionnaire_visits'][$id] ?? ['screens' => []];
    $last = $submitted ? 'review' : ($input['position'] ?? null);
    $valid = static fn($key) => is_string($key) && preg_match(
        '/\A(?:garage|habits-(?:nutrition|movement|recovery)|(?:nutrition|movement|recovery)(?:-[1-6]-[0-9])?|experience|description|expert|review)\z/', $key
    );
    if (!$valid($last)) return;
    if ($previousActivity && strtotime($previousActivity) <= time() - 1800) {
        $visit['returns'] = ($visit['returns'] ?? 0) + 1;
    }
    // A queued autosave can be superseded. Merge the client's cumulative progress.
    if (is_array($input['screens'] ?? null)) {
        foreach ($input['screens'] as $key => $advanced) {
            if ($valid($key) && is_bool($advanced) && $key !== 'review') {
                $visit['screens'][$key] = !empty($visit['screens'][$key]) || $advanced;
            }
        }
    }
    $visit['screens'][$last] = $submitted || !empty($visit['screens'][$last]);
    // Cumulative counters make retries and superseded autosaves idempotent.
    if (is_array($input['screen_ms'] ?? null)) {
        foreach ($input['screen_ms'] as $key => $ms) {
            if (isset($visit['screens'][$key]) && is_int($ms) && $ms > 0 && $ms <= 86400000) {
                $visit['screen_ms'][$key] = max($visit['screen_ms'][$key] ?? 0, $ms);
            }
        }
    }
    $advanced = $input['last_advanced'] ?? null;
    if ($valid($advanced) && !empty($visit['screens'][$advanced])) $visit['last_advanced'] = $advanced;
    $visit['last'] = $last;
    $data['questionnaire_visits'][$id] = $visit;
}

function questionnaireVisit(array $data, string $id): array {
    $completed = isset($data['questionnaires'][$id]);
    $draft = $data['questionnaire_drafts'][$id] ?? [];
    $visit = $data['questionnaire_visits'][$id] ?? [];
    // For older records only the saved position or submission is known.
    $last = $completed ? 'review' : ($visit['last'] ?? $draft['position'] ?? null);
    return [
        'last' => $last,
        'screens' => $visit['screens'] ?? ($last ? [$last => $completed] : []),
        'interrupted' => !$completed && $last && strtotime($draft['updated_at'] ?? '') <= time() - 1800,
    ];
}

function participantHabits(array $data, string $id): array {
    $seasons = [];
    foreach (MARATHON_SEASONS as $key => $_) {
        $seasons[$key] = activeTrackerHabits($data, $id, $key);
    }
    return $seasons;
}

function recordHabitChanges(array &$data, string $id, array $before): void {
    $changes = [];
    foreach (participantHabits($data, $id) as $key => $items) {
        $old = array_column($before[$key], null, 'id');
        $new = array_column($items, null, 'id');
        foreach (array_keys($old + $new) as $habit) {
            $from = $old[$habit] ?? null;
            $to = $new[$habit] ?? null;
            if ($from !== $to) $changes[] = ['season'=>$key, 'from'=>$from, 'to'=>$to];
        }
    }
    if ($changes) {
        $data['questionnaires'][$id]['habit_history'][] = ['at'=>date(DATE_ATOM), 'changes'=>$changes];
    }
}

function participantSummary(array $data, string $id): array {
    $record = $data['questionnaires'][$id] ?? null;
    $answers = $record['answers'] ?? $data['questionnaire_drafts'][$id]['answers'] ?? [];
    $directions = questionnaireDirections($answers);
    $counts = [];
    $labels = [];
    $configured = 0;
    foreach (MARATHON_SEASONS as $key => $title) {
        $route = $answers['habit_route'][$key] ?? null;
        if ($record) {
            $items = habits($data, $id, $key);
            foreach ($items as $item) {
                if ($item['id'] === 'legacy') continue;
                $labels[$key][] = str_starts_with($item['id'], 'personal-custom-')
                    ? 'Своё направление' : $item['name'];
            }
            $main = count(array_filter($items, fn($item) => $item['scored'] ?? true));
            $counts[$key] = [$main, count($items) - $main];
            if ($key === 'nutrition') {
                foreach ($items as $item) {
                    if (preg_match('/\S/u', $record['plan'][$key][$item['id']]['action'] ?? '')) $configured++;
                }
            }
        } else {
            // Draft routes have selection IDs but no validated tracker snapshot yet.
            $ids = is_array($route['ids'] ?? null) ? array_diff(array_filter($route['ids'], 'is_string'), ['no-tracker']) : [];
            $main = (int)in_array($route['primary'] ?? null, $ids, true);
            $counts[$key] = [$main, count($ids) - $main];
        }
    }
    $total = array_sum($counts['nutrition']);
    $visit = questionnaireVisit($data, $id);
    return [
        'directions' => $directions,
        'habit_labels' => $labels,
        'habit_counts' => $counts,
        'configured_actions' => $configured,
        'ready' => $record && $total > 0 && $configured === $total,
        'visit' => $visit,
        'screen_ms' => $data['questionnaire_visits'][$id]['screen_ms'] ?? [],
        'returns' => $data['questionnaire_visits'][$id]['returns'] ?? 0,
        'last_activity' => $record['submitted_at'] ?? $data['questionnaire_drafts'][$id]['updated_at'] ?? null,
        'last_advanced' => $data['questionnaire_visits'][$id]['last_advanced'] ?? array_key_last(array_filter($visit['screens'])),
    ];
}

const QUESTIONNAIRE_EDIT_DEADLINES_ENABLED = false;

function questionnaireStatus(array $d,array $u):array {
    $q=$d['questionnaires'][$u['id']]??null;
    $draft=$d['questionnaire_drafts'][$u['id']]??null;
    $cfg=questionnaireConfig($d);
    $deadline=$q && QUESTIONNAIRE_EDIT_DEADLINES_ENABLED ? strtotime($q['submitted_at'])+72*3600 : null;
    $now=time();
    $registrationDeadline=empty($cfg['closes_at']) ? false : strtotime($cfg['closes_at']);
    $global=$registrationDeadline!==false&&$registrationDeadline<=$now;
    if (($d['distribution']['status'] ?? '') === 'approved') $global = true;
    $locked = [];
    $planHabits = [];
    $preparation = $q['preparation'] ?? [];
    if ($q) {
        foreach (marathonCalendar($d)['items'] as $key => $item) {
            $planHabits[$key] = habits($d, $u['id'], $key);
            if (($global && $key === array_key_first(MARATHON_SEASONS))
                || in_array($item['status'], ['active','finished'], true)
                || isset($d['season_results'][$key])) $locked[] = $key;
            // Older confirmations covered goals only, before participants could set daily actions.
            elseif ($planHabits[$key] && !isset($q['plan'])) unset($preparation['goal']);
        }
    }
    if ($deadline!==null&&$registrationDeadline!==false) {
        $deadline=min($deadline,$registrationDeadline);
    }
    return [
        'completed'=>(bool)$q,
        'preparation'=>$preparation,
        'plan_habits'=>$planHabits,
        'excluded_maintenance'=>$q['excluded_maintenance'] ?? [],
        'plan'=>$q['plan']??[],
        'submitted_at'=>$q['submitted_at']??null,
        'answers'=>$q['answers']??($draft['answers']??null),
        'draft'=>!$q&&!!$draft,
        'draft_answers'=>$q ? ($draft['answers']??null) : null,
        'draft_position'=>$draft['position']??null,
        'screen_ms'=>$q ? [] : ($d['questionnaire_visits'][$u['id']]['screen_ms'] ?? []),
        'draft_edit'=>$draft['edit']??null,
        'draft_no_experience'=>$draft['no_experience']??null,
        'draft_changed_at'=>$draft['changed_at']??0,
        'draft_generation'=>($cfg['draft_generation']??'initial').':'.($q['revision']??$q['updated_at']??'new'),
        'locked_seasons'=>$locked,
        'can_edit'=>!$global && ($deadline===null || $now<$deadline),
        'globally_closed'=>$global,
        'seconds_to_close'=>$registrationDeadline===false ? null : max(0, $registrationDeadline-$now),
        'edit_deadline'=>$deadline===null ? null : date(DATE_ATOM,$deadline)
    ];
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

function distributionDirections(array $d, string $id): array {
    $directions = questionnaireDirections($d['questionnaires'][$id]['answers'] ?? []);
    return array_filter($directions, 'is_string');
}

function directionSimilarity(array $a, array $b): float {
    return count(array_intersect_assoc($a, $b)) / count(MARATHON_SEASONS);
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
        $sum = $pairs = $achievements = 0;
        foreach ($group as $id) {
            $directions = distributionDirections($d, $id);
            foreach ($previous as $other) {
                $sum += directionSimilarity($directions, $other);
                $pairs++;
            }
            $previous[] = $directions;
            $answers = $d['questionnaires'][$id]['answers'] ?? [];
            if (!empty($answers['achievement_categories']) || trim((string)($answers['achievement_description'] ?? '')) !== '') {
                $achievements++;
            }
        }
        $result[] = [
            'team_id' => $index + 1,
            'member_ids' => $group,
            'average_direction_similarity' => $pairs ? $sum / $pairs : null,
            'achievements_count' => $achievements,
        ];
    }
    return $result;
}

const DISTRIBUTION_VERSION = '2.0';

function distributionSignature(array $d): string {
    $records = [];
    foreach (distributionMembers($d) as $id) $records[$id] = distributionDirections($d, $id);
    return hash('sha256', json_encode([DISTRIBUTION_VERSION, $records], JSON_THROW_ON_ERROR));
}

function buildDistribution(array $d, int $teamCount = 10): array {
    $ids = distributionMembers($d);
    $n = count($ids);
    if (!in_array($teamCount, [2,10], true)) throw new RuntimeException('Выберите 2 или 10 команд');
    if ($n < $teamCount) throw new RuntimeException('Для '.$teamCount.' команд требуется минимум '.$teamCount.' участников с корректными анкетами. Сейчас: '.$n);
    $groups = array_fill(0, $teamCount, []);
    $profiles = [];
    foreach ($ids as $i => $id) {
        $groups[$i % $teamCount][] = $id;
        $profiles[$id] = distributionDirections($d, $id);
    }

    // Count matches against each team once per round. Swaps preserve team sizes.
    for ($iteration = 0; $iteration < 100; $iteration++) {
        $counts = [];
        foreach ($groups as $team => $members) {
            foreach ($members as $id) {
                foreach ($profiles[$id] as $season => $choice) {
                    $counts[$team][$season][$choice] = ($counts[$team][$season][$choice] ?? 0) + 1;
                }
            }
        }
        $gain = 0;
        $swap = null;
        for ($a = 0; $a < $teamCount; $a++) {
            for ($b = $a + 1; $b < $teamCount; $b++) {
                foreach ($groups[$a] as $ia => $x) {
                    foreach ($groups[$b] as $ib => $y) {
                        $delta = 0;
                        foreach (MARATHON_SEASONS as $season => $_) {
                            $left = $profiles[$x][$season] ?? null;
                            $right = $profiles[$y][$season] ?? null;
                            if ($left === $right) continue;
                            // Subtract the departing member's own vote from each old count.
                            if ($left !== null) $delta += ($counts[$b][$season][$left] ?? 0) - ($counts[$a][$season][$left] - 1);
                            if ($right !== null) $delta += ($counts[$a][$season][$right] ?? 0) - ($counts[$b][$season][$right] - 1);
                        }
                        if ($delta > $gain) {
                            $gain = $delta;
                            $swap = [$a, $ia, $b, $ib];
                        }
                    }
                }
            }
        }
        if (!$swap) break;
        [$a, $ia, $b, $ib] = $swap;
        [$groups[$a][$ia], $groups[$b][$ib]] = [$groups[$b][$ib], $groups[$a][$ia]];
    }
    foreach ($groups as &$group) sort($group, SORT_STRING);
    unset($group);
    return [
        'distribution_id'=>1, 'status'=>'draft', 'team_count'=>$teamCount,
        'algorithm_version'=>DISTRIBUTION_VERSION, 'created_at'=>date(DATE_ATOM), 'approved_at'=>null,
        'source_signature'=>distributionSignature($d), 'teams'=>distributionStats($d, $groups),
    ];
}

function distributionView(array $d):array{$dist=$d['distribution']??null;if(!$dist)return ['status'=>'not_started','stale'=>false,'teams'=>[]];$groups=array_map(fn($x)=>$x['member_ids'],$dist['teams']);$dist['teams']=distributionStats($d,$groups);$dist['stale']=$dist['status']==='draft'&&($dist['source_signature']??'')!==distributionSignature($d);return $dist;}
function journeySummary(array $data, array $person): array {
    $id = $person['id'];
    $events = $data['journeys'][$id] ?? [];
    $assignment = pitStopAssignment($data, $person);
    $seen = $person['pit_stop_view'] ?? [];
    $current = $assignment && ($seen['revision'] ?? null) === $assignment['revision']
        && ($seen['team_id'] ?? null) === $assignment['team_id'];
    $legacy = $assignment && !empty($data['distribution']['reveal_token'])
        && ($person['distribution_reveal_seen'] ?? '') === $assignment['revision'];
    $prep = isset($data['questionnaires'][$id]) ? questionnaireStatus($data, $person)['preparation'] : [];
    return [
        'events' => array_keys($events['steps'] ?? []),
        'inactive' => ($events['updated'] ?? 0) <= time() - 1800,
        'plan' => !empty($prep['goal']), 'rules' => !empty($prep['rules']),
        'expert' => !empty($data['expert_applications'][$id]),
        'assigned' => (bool)$assignment,
        'pit' => $assignment && ($events['pit'] ?? null) === $assignment,
        'seen' => $current || $legacy,
        'skipped' => $current && ($seen['outcome'] ?? '') === 'skipped',
    ];
}

function expertFields(array $input): array {
    $fields = [];
    foreach (['tags'=>150, 'secondary'=>40] as $key=>$limit) {
        if (!isset($input[$key])) continue;
        if (!is_string($input[$key]) || mb_strlen($input[$key]) > $limit) reply(['error'=>'Проверьте профиль'],422);
        $fields[$key] = trim($input[$key]);
    }
    if (!empty($fields['secondary']) && array_diff(explode(', ', $fields['secondary']), ['Питание','Движение','Восстановление']))
        reply(['error'=>'Проверьте направления'],422);
    return $fields;
}

const EXPERT_PHOTOS = DATA_DIR . '/expert-photos';

function isExpertPhoto($value): bool {
    return is_string($value) && preg_match('/\A[a-f0-9]{32}\.jpg\z/', $value);
}

function saveExpertChanges(array $data, ?string $old, ?string $new = null, ?string $image = null): void {
    if ($new !== null) {
        $prefix = 'data:image/jpeg;base64,';
        if (!$image || strlen($image) > 800000 || !str_starts_with($image, $prefix)) {
            reply(['error'=>'Некорректное фото эксперта'],422);
        }
        $bytes = base64_decode(substr($image, strlen($prefix)), true);
        $size = $bytes ? @getimagesizefromstring($bytes) : false;
        if (!$size || $size[2] !== IMAGETYPE_JPEG || $size[0] !== 512 || $size[1] !== 512 || !str_ends_with($bytes, "\xff\xd9")) {
            reply(['error'=>'Некорректное фото эксперта'],422);
        }
        if (!is_dir(EXPERT_PHOTOS) && !@mkdir(EXPERT_PHOTOS,0700,true) && !is_dir(EXPERT_PHOTOS)) {
            reply(['error'=>'Не удалось сохранить фото'],500);
        }
    }
    try {
        if ($new !== null && file_put_contents(EXPERT_PHOTOS.'/'.$new, $bytes) !== strlen($bytes)) {
            throw new RuntimeException('Could not write expert photo');
        }
        save($data);
    } catch (Throwable $error) {
        if ($new !== null) @unlink(EXPERT_PHOTOS.'/'.$new);
        throw $error;
    }
    if (isExpertPhoto($old) && !in_array($old, array_column($data['experts'],'portrait'), true)) {
        @unlink(EXPERT_PHOTOS.'/'.$old);
    }
    reply(view($data));
}

function expertProfiles(array $data): array {
    // Defaults for the original nine demo profiles only.
    $demo = [
        1 => ['Ольга Смирнова', 'Москва', 'Споры'],
        2 => ['Алексей Кузнецов', 'Пермь', 'M&A'],
        3 => ['Мария Волкова', 'Санкт-Петербург', 'IP'],
        4 => ['Дмитрий Лебедев', 'Москва', 'Недвижимость'],
        5 => ['Елена Никитина', 'Дубай', 'Санкции'],
        6 => ['Сергей Морозов', 'Пермь', 'Споры'],
        7 => ['Ирина Соколова', 'Санкт-Петербург', 'M&A'],
        8 => ['Павел Андреев', 'Москва', 'IP'],
        9 => ['Анна Крылова', 'Дубай', 'Недвижимость'],
    ];
    // Sample stories are never attached to a participant account.
    $stories = [
        1 => ['Рацион, Обеды в офисе, Заготовки','По воскресеньям готовлю основу для пяти разных обедов.','Раньше к среде мне надоедала еда из контейнеров. Теперь запекаю овощи, варю крупу и меняю соусы и начинки. Поделюсь списком покупок и идеями для короткого обеденного перерыва.'],
        2 => ['Снижение веса, Ходьба, Привычки','За год прошёл путь от редких прогулок до ежедневной ходьбы.','Когда решил снизить вес, начал брать завтрак на работу и выходить на одну остановку раньше. Веду дневник прогулок. Расскажу, как возвращался в ритм после командировок.','Движение'],
        3 => ['Стресс, Эмоции, Питание','Полгода веду дневник питания и эмоций.','Заметила, что в дни с плотным графиком часто пропускаю обед. Стала отмечать паузы и настроение. Могу показать свой шаблон дневника и рассказать, что получилось изменить.','Восстановление'],
        4 => ['Бег, Первые 5 км, Тренировки','Начал с минуты бега между прогулками и финишировал на полумарафоне.','Первую пятёрку мы с коллегами готовили вместе. Теперь бегаю три раза в неделю. Расскажу, как выбирал свой первый старт и где найти компанию для пробежек.'],
        5 => ['Ходьба, Активные перерывы','Собрала команду для обеденных прогулок вокруг офиса.','Начали вдвоём с короткого круга после обеда. Сейчас у нас три маршрута разной длины. Поделюсь идеями, как собрать коллег и вписать движение между встречами.'],
        6 => ['Растяжка, Сила, Домашние тренировки','Два года тренируюсь дома с ковриком и парой гантелей.','Начинал с коротких разминок после работы. Теперь чередую силовые занятия с растяжкой. Покажу, как веду журнал тренировок и выбираю занятия для поездок.','Восстановление'],
        7 => ['Сон, Режим дня, Отдых','Наладила режим сна после нескольких месяцев поздних созвонов.','Месяц записывала время отбоя и утреннее самочувствие. Для меня самым сложным было закончить работу вовремя. Поделюсь вечерним распорядком и способом отложить телефон.'],
        8 => ['Стресс, Дыхание, Перерывы','Практикую короткие дыхательные паузы между встречами.','Три года назад попробовал медитацию. Долгие занятия мне не подошли, а пятиминутные паузы прижились. Расскажу, как нахожу для них время даже в дни переговоров.'],
        9 => ['Сон, Йога, Отдых','Уже год заканчиваю день лёгкой йогой без телефона.','В поездках мне было трудно переключаться с работы на отдых. Собрала несколько любимых движений, для которых даже не нужен коврик. Буду рада обменяться вечерними ритуалами.','Движение'],
    ];
    $users = array_column($data['users'], null, 'id');
    $profiles = $data['experts'];
    foreach ($profiles as &$profile) {
        $uid = $profile['user_id'] ?? '';
        if (!$uid && preg_match('/^expert-([1-9])$/D', $profile['id'], $match)) {
            [$name, $city, $department] = $demo[$match[1]];
            if ($profile['name'] === $name) {
                $profile += ['portrait'=>$match[1], 'city'=>$city, 'department'=>$department];
                if (str_starts_with($profile['help'] ?? '', 'вопросами по') || str_starts_with($profile['help'] ?? '', 'вопросами о')) {
                    $story = $stories[$match[1]];
                    $profile += ['tags'=>$story[0], 'competencies'=>$story[2], 'basis'=>'personal', 'secondary'=>$story[3] ?? ''];
                    $profile['help'] = $story[1];
                }
            }
        } elseif ($uid && isset($users[$uid])) {
            $user = $users[$uid];
            $profile += ['city'=>$user['city'] ?? $user['office'] ?? '', 'department'=>$user['department'] ?? ''];
        }
    }
    return $profiles;
}

function view(array $data): array {
    $user = user($data);
    $uid = $user['id'];
    $admin = $user['role'] === 'admin';
    $distribution = $data['distribution'] ?? [];
    $approved = ($distribution['status'] ?? '') === 'approved';
    $team = ($admin || $approved) ? ($user['team'] ?? '') : '';

    $season = seasonKey($data);
    $window = seasonWindow($data, $season);
    $snapshot = $data['season_results'][$season] ?? null;
    $checksByUser = [];
    foreach ($data['checks'] as $check) $checksByUser[$check['user']][] = $check;
    $results = [];
    $people = [];
    $myDirections = array_filter(questionnaireDirections($data['questionnaires'][$uid]['answers'] ?? []));
    foreach ($data['users'] as $person) {
        $id = $person['id'];
        if (!$admin && $person['role'] === 'admin') {
            continue;
        }
        $archived = $snapshot['members'][$id] ?? null;
        $result = $snapshot
            ? ['tracking'=>!empty($archived['tracking_count']), 'days'=>$archived['days'] ?? 0,
               'percent'=>$archived['percent'] ?? 0, 'marks'=>$archived['marks'] ?? []]
            : memberResult($data, $id, $season, $window, $checksByUser[$id] ?? []);
        $results[$id] = $result;
        $entry = [
            'tracking' => $result['tracking'],
            'progress' => (int)round($result['percent']),
            'chances' => (int)($person['chances'] ?? 0),
            'rating_avatar' => $person['rating_avatar'] ?? null,
        ];
        if ($admin || $id === $uid || ($team !== '' && ($person['team'] ?? '') === $team)) {
            $entry['id'] = $id;
            $entry['role'] = $person['role'];
            $entry['name'] = $person['name'];
            $entry['team'] = $person['team'] ?? '';
        }
        if ($team !== '' && ($person['team'] ?? '') === $team && $person['role'] !== 'admin') {
            $directions = array_filter(questionnaireDirections($data['questionnaires'][$id]['answers'] ?? []));
            $entry['team_profile'] = [
                'common_directions' => $myDirections && $directions ? array_intersect_assoc($myDirections, $directions) : null,
                'position' => $person['position'] ?? '',
                'avatar' => $person['avatar'] ?? '',
                'photo' => $person['team_photo'] ?? null,
            ];
        }
        if ($admin) {
            $entry['login'] = $person['login'];
            $entry['city'] = $person['city'] ?? $person['office'] ?? $data['questionnaires'][$id]['answers']['office'] ?? '';
            $entry['department'] = $person['department'] ?? '';
        }
        $people[] = $entry;
    }

    $teams = ($admin || $approved) ? ($snapshot['teams'] ?? teamStandings($data, $results)) : [];
    $ratingHistory = [];
    if ($admin || $approved) {
        $avatars = array_column($data['users'], null, 'id');
        foreach (MARATHON_SEASONS as $key => $title) {
            $past = $data['season_results'][$key] ?? null;
            if (!$past || $key === $season) continue;
            // Only the viewer needs an identity in the anonymous standings.
            $rows = [];
            foreach ($past['members'] as $member) {
                if (!$member['tracking_count']) continue;
                $rows[] = [
                    'id' => $member['id'] === $uid ? $uid : null,
                    'progress' => $member['progress'],
                    'rating_avatar' => $avatars[$member['id']]['rating_avatar'] ?? null,
                ];
            }
            $ratingHistory[$key] = [
                'title' => $title, 'teams' => $past['teams'], 'users' => $rows,
                'my_team' => $past['members'][$uid]['team'] ?? '',
            ];
        }
    }
    $today = date('Y-m-d');
    $mine = $results[$uid];
    $checks = $checksByUser[$uid] ?? [];
    $seasonDay = $window['day'];
    if (!$window['configured']) {
        $first = null;
        foreach ($results as $result) {
            foreach ($result['marks'] as $date => $_) {
                if ($first === null || $date < $first) $first = $date;
            }
        }
        $seasonDay = $first ? (new DateTimeImmutable($first))->diff(new DateTimeImmutable('today'))->days + 1 : 0;
    }
    $currentHabits = activeTrackerHabits($data, $uid, seasonKey($data));
    foreach ($currentHabits as $index => $habit) {
        $entry = $data['questionnaires'][$uid]['plan'][$habit['origin'] ?? seasonKey($data)][$habit['source_id'] ?? $habit['id']] ?? null;
        if ($entry) $currentHabits[$index]['name'] = implode(' · ', array_filter(
            [$entry['action'], $entry['amount'] ?? '', $entry['when'] ?? '', $entry['frequency'] ?? ''], 'strlen'
        ));
    }
    $metrics = array_values(array_filter($data['metrics'], fn($metric) => $metric['user'] === $uid));
    $assignment = $admin ? null : pitStopAssignment($data, $user);
    $view = $user['pit_stop_view'] ?? [];
    $response = [
        'me' => [
            'id' => $uid,
            'name' => $user['name'],
            'role' => $user['role'],
            'team' => $team,
            'goal' => $user['goal'] ?? '',
            'chances' => (int)($user['chances'] ?? 0),
            'rating_avatar' => $user['rating_avatar'] ?? null,
            'progress' => (int)round($mine['percent']),
            'achievements' => achievements($mine['days']),
        ],
        'users' => $people,
        'teams' => $teams,
        'team_display_name' => $data['team_display_names'][$team] ?? $team,
        'team_calendar' => teamCalendar($data, $team, $checksByUser, $results),
        'today' => $today,
        'season_key' => $season,
        'marathon' => marathonCalendar($data),
        'season_history' => personalSeasonHistory($data, $uid),
        'rating_history' => $ratingHistory,
        'seconds_to_midnight' => max(1, strtotime('tomorrow') - time()),
        'season_start_date' => $window['configured'] ? $window['start'] : null,
        'season_day' => $seasonDay,
        'habit_check_start' => $window['start'],
        'habit_edit_start' => $window['edit_start'],
        'habit_check_end' => $window['end'],
        'checks' => $checks,
        'habits' => $currentHabits,
        'successful_days' => $mine['days'],
        'bot_reminder' => $mine['tracking'] && isset($window['dates'][$today]) && !isset($mine['marks'][$today]),
        'metrics' => $metrics,
        'experts' => expertProfiles($data),
        'expert_messages' => array_values(array_filter($data['expert_questions'] ?? [], static fn($m) =>
            $m['from_user'] === $uid || ($m['recipient'] ?? null) === $uid || ($admin && empty($m['recipient'])))),
        'notices' => $data['notices'],
        'season' => $data['season'],
        'draw' => $data['draw'],
        'questionnaire' => questionnaireStatus($data, $user),
        'journey_generation' => $data['questionnaire_config']['draft_generation'] ?? 'initial',
        'expert_application' => $data['expert_applications'][$user['id']] ?? null,
        'expert_draft' => $data['expert_drafts'][$user['id']] ?? null,
        'team_names' => teamNames(),
        'pit_stop_teams' => $admin ? [] : pitStopTeams(),
        'distribution' => $admin ? distributionView($data) : [
            'status' => $distribution['status'] ?? 'not_started',
            'team_id' => $assignment['team_id'] ?? null,
            'revision' => $assignment['revision'] ?? null,
            'reveal_seen' => $assignment !== null && (
                (($view['revision'] ?? null) === $assignment['revision'] && ($view['team_id'] ?? null) === $assignment['team_id'])
                || (!empty($distribution['reveal_token']) && ($user['distribution_reveal_seen'] ?? '') === $distribution['reveal_token'])
            ),
        ],
    ];
    if ($admin) {
        $response['season_reports'] = array_keys($data['season_results'] ?? []);
        $response['expert_applications'] = $data['expert_applications'] ?? [];
        $response['questionnaire_config'] = questionnaireConfig($data);
        $response['questionnaire_statuses'] = array_map(fn($person) => [
            'journey' => journeySummary($data, $person),
            'id' => $person['id'],
            'completed' => !empty($data['questionnaires'][$person['id']]),
            'draft' => !empty($data['questionnaire_drafts'][$person['id']]) && empty($data['questionnaires'][$person['id']]),
            'date' => $data['questionnaires'][$person['id']]['submitted_at'] ?? null,
        ] + participantSummary($data, $person['id']), $data['users']);
    }
    return $response;
}

if (str_starts_with($path, '/api/')) {
    $action = substr($path, 5);
    $post = $_SERVER['REQUEST_METHOD'] === 'POST';
    $write = $post && !in_array($action, ['logout', 'state', 'questionnaire_answers', 'metric_photo'], true);
    if ($post && pulseMode() && !preg_match('~^application/json(?:;|$)~i', $_SERVER['CONTENT_TYPE'] ?? '')) {
        reply(['error' => 'Ожидается JSON'], 415);
    }
    $input = json_decode(file_get_contents('php://input'), true) ?: [];

    if ($action === 'logout' && $post) {
        $_SESSION = [];
        session_destroy();
        reply(['ok' => true]);
    }
    if (pulseMode()) {
        if (in_array($action, ['login', 'user_create'], true)) {
            reply(['error' => 'Учетными записями управляет Pulse'], 403);
        }
        $exchange = $action === 'pulse_login' && $post;
        $token = $exchange ? ($input['token'] ?? null) : ($_SESSION['pulse_token'] ?? null);
        $profile = pulseIdentity($token);
        $d = marathonDb($write);
        $uid = linkPulseUser($d, $profile, $exchange);
        if ($uid === null) {
            reply(['error' => 'Откройте сервис из каталога Pulse'], 401);
        }
        if ($exchange) {
            save($d);
            session_regenerate_id(true);
            $_SESSION['pulse_token'] = $token;
            $_SESSION['uid'] = $uid;
            reply(view($d));
        }
        $_SESSION['uid'] = $uid;
    } else {
        $d = marathonDb($write && $action !== 'login');
        if ($action === 'login' && $post) {
            foreach ($d['users'] as $candidate) {
                if ($candidate['login'] === ($input['login'] ?? '') &&
                    password_verify($input['password'] ?? '', $candidate['password'] ?? '')) {
                    session_regenerate_id(true);
                    $_SESSION['uid'] = $candidate['id'];
                    reply(view($d));
                }
            }
            reply(['error' => 'Неверный логин или пароль'], 401);
        }
    }
    $me = user($d);
    if (!$me) {
        reply(['error' => 'Требуется вход'], 401);
    }
    if ($action === 'state') {
        reply(view($d));
    }
    if ($action === 'journey' && $post) {
        if ($me['role'] === 'admin') reply(['error'=>'Только для участников'], 403);
        if (($input['owner'] ?? null) !== $me['id'] ||
            ($input['generation'] ?? null) !== ($d['questionnaire_config']['draft_generation'] ?? 'initial')) {
            reply(['error'=>'Участник или набор изменился'], 409);
        }
        $steps = $input['steps'] ?? null;
        if (!is_array($steps) || !$steps || count($steps) > 40) reply(['error'=>'Некорректные этапы'], 422);
        $journey = $d['journeys'][$me['id']] ?? [];
        foreach ($steps as $step) {
            if (!is_string($step) || !preg_match('/\A(?:banner[1-6]|cta|start|scene[1-9]|skip[1-9]|card|launch|workshop|home|prep|plan|rules|expert|pit)\z/', $step)) {
                reply(['error'=>'Неизвестный этап'], 422);
            }
            if ($step === 'pit') {
                $assignment = pitStopAssignment($d, $me);
                if ($assignment && $assignment['revision'] === ($input['revision'] ?? null)) $journey['pit'] = $assignment;
            } else {
                $journey['steps'][$step] ??= time();
            }
        }
        $journey['updated'] = time();
        $d['journeys'][$me['id']] = $journey;
        save($d);
        reply(['ok'=>true]);
    }
    if ($action === 'questionnaire_status' && !$post) {
        $status = questionnaireStatus($d, $me);
        reply([
            'owner' => $me['id'],
            'completed' => $status['completed'],
            'globally_closed' => $status['globally_closed'],
            'seconds_to_close' => $status['seconds_to_close'],
            'distribution_status' => $d['distribution']['status'] ?? null,
        ]);
    }
    if ($action === 'questionnaire_export' && !$post) {
        if ($me['role'] !== 'admin') reply(['error'=>'Выгрузка доступна только организаторам.'], 403);
        $rows = [];
        foreach ($d['users'] as $person) {
            $id = $person['id'];
            $record = $d['questionnaires'][$id] ?? null;
            if (!$record || $person['role'] === 'admin') continue;
            $rows[] = [
                'id'=>$id, 'name'=>$person['name'], 'city'=>($person['office'] ?? '') ?: ($person['city'] ?? ''),
                'department'=>$person['department'] ?? '',
                'updated_at'=>$record['updated_at'] ?? $record['submitted_at'] ?? null,
                'answers'=>$record['answers'], 'habits'=>participantHabits($d, $id),
                'plan'=>$record['plan'] ?? [], 'rules'=>!empty($record['preparation']['rules']),
                'expert'=>$d['expert_applications'][$id] ?? null,
            ];
        }
        reply($rows);
    }
    if ($action === 'season_report' && !$post) {
        if ($me['role'] !== 'admin') reply(['error'=>'Итоги доступны только организаторам.'], 403);
        $key = $_GET['season'] ?? '';
        if (!is_string($key) || !isset($d['season_results'][$key])) reply(['error'=>'Итоги еще не готовы.'], 404);
        $report = $d['season_results'][$key];
        $report['members'] = array_values($report['members']);
        reply($report);
    }
    if ($action === 'expert_photo') {
        $id = $_GET['id'] ?? '';
        if (!$post && isExpertPhoto($id)) {
            foreach ($d['experts'] as $expert) {
                if (($expert['portrait'] ?? '') !== $id || ($me['role'] !== 'admin' && !($expert['active'] ?? true))) continue;
                $file = @fopen(EXPERT_PHOTOS.'/'.$id,'rb');
                if (!$file) break;
                header('Content-Type: image/jpeg');
                header('Cache-Control: private, no-store');
                header('X-Content-Type-Options: nosniff');
                fpassthru($file);
                fclose($file);
                exit;
            }
        }
        reply(['error'=>'Фото не найдено'],404);
    }
    if ($action === 'team_photo') {
        $team = $me['team'] ?? '';
        if ($team === '' || $me['role'] === 'admin' || ($d['distribution']['status'] ?? '') !== 'approved') {
            reply(['error' => 'Команда еще не назначена'], 403);
        }
        $dir = DATA_DIR . '/team-photos';
        if (!$post) {
            if ($_SERVER['REQUEST_METHOD'] !== 'GET') reply(['error' => 'Метод не поддерживается'], 405);
            $id = $_GET['id'] ?? '';
            if (is_string($id) && preg_match('/\A[a-f0-9]{32}\.jpg\z/', $id)) {
                foreach ($d['users'] as $member) {
                    if (($member['team'] ?? '') !== $team || ($member['team_photo'] ?? null) !== $id) continue;
                    $file = @fopen($dir . '/' . $id, 'rb');
                    if (!$file) break;
                    header('Content-Type: image/jpeg');
                    header('Cache-Control: private, no-store');
                    header('X-Content-Type-Options: nosniff');
                    fpassthru($file);
                    fclose($file);
                    exit;
                }
            }
            reply(['error' => 'Фото не найдено'], 404);
        }
        $image = $input['image'] ?? '';
        $prefix = 'data:image/jpeg;base64,';
        if (!is_string($image) || strlen($image) > 1600000 || !str_starts_with($image, $prefix)) {
            reply(['error' => 'Некорректное изображение'], 422);
        }
        $bytes = base64_decode(substr($image, strlen($prefix)), true);
        $size = $bytes !== false && $bytes !== '' ? @getimagesizefromstring($bytes) : false;
        if (!$size || $size[2] !== IMAGETYPE_JPEG || $size[0] !== 720 || $size[1] !== 1080) {
            reply(['error' => 'Некорректное изображение'], 422);
        }
        if (!is_dir($dir) && !@mkdir($dir, 0700, true) && !is_dir($dir)) {
            reply(['error' => 'Не удалось сохранить фото'], 500);
        }
        $id = bin2hex(random_bytes(16)) . '.jpg';
        $path = $dir . '/' . $id;
        try {
            if (file_put_contents($path, $bytes) !== strlen($bytes)) {
                throw new RuntimeException('Could not write team photo');
            }
            foreach ($d['users'] as &$member) {
                if ($member['id'] !== $me['id']) continue;
                $member['team_photo'] = $id;
                break;
            }
            unset($member);
            save($d);
        } catch (Throwable $error) {
            if (is_file($path)) @unlink($path);
            throw $error;
        }
        $old = $me['team_photo'] ?? '';
        if (preg_match('/\A[a-f0-9]{32}\.jpg\z/', $old)) @unlink($dir . '/' . $old);
        reply(view($d));
    }
    if ($action === 'team_name' || $action === 'team_chat') {
        $team = $me['team'] ?? '';
        if ($team === '' || $me['role'] === 'admin' || ($d['distribution']['status'] ?? '') !== 'approved') {
            reply(['error' => 'Команда еще не назначена'], 403);
        }
        if ($action === 'team_name') {
            if (!$post) reply(['error' => 'Метод не поддерживается'], 405);
            $name = is_string($input['name'] ?? null) ? trim($input['name']) : '';
            if ($name === '' || mb_strlen($name) > 40) reply(['error' => 'Введите название до 40 символов'], 422);
            $d['team_display_names'][$team] = $name;
            save($d);
            reply(view($d));
        }
        $revision = $d['distribution']['reveal_token'] ?? $d['distribution']['approved_at'] ?? 'legacy';
        $messages = $d['team_chat'][$revision][$team] ?? [];
        if ($post) {
            $message = is_string($input['text'] ?? null) ? trim($input['text']) : '';
            if ($message === '' || mb_strlen($message) > 1000) reply(['error' => 'Введите сообщение до 1000 символов'], 422);
            $messages[] = ['name' => $me['name'], 'text' => $message, 'date' => date(DATE_ATOM)];
            $d['team_chat'][$revision][$team] = array_slice($messages, -100);
            save($d);
        }
        reply(['messages' => array_slice($messages, -100)]);
    }
    if ($me['role'] !== 'admin' && in_array($action, ['check','bot_check','metric','expert_question','expert_self'], true)) {
        if (empty($d['questionnaires'][$me['id']])) reply(['error'=>'Для участия нужна отправленная анкета.'], 403);
        if (($d['distribution']['status'] ?? '') !== 'approved' || empty($me['team'])) {
            reply(['error'=>'Раздел доступен после распределения по командам'], 403);
        }
    }
    if($action==='metric_photo'){$id=(string)($_GET['id']??'');foreach($d['metrics'] as $m)if(($m['user']??'')===$me['id']&&($m['photo']??'')===$id&&preg_match('/^[a-f0-9]{32}\.(jpg|png|webp)$/',$id)){$file=DATA_DIR.'/uploads/'.$id;if(!is_file($file))break;header('Content-Type: '.(new finfo(FILEINFO_MIME_TYPE))->file($file));readfile($file);exit;}reply(['error'=>'Фото не найдено'],404);}if($_SERVER['REQUEST_METHOD']!=='POST')reply(['error'=>'Метод не поддерживается'],405);
if ($action === 'season_schedule' && $me['role'] === 'admin') {
    setMarathonDates($d, $input);
}
elseif ($action === 'rating_avatar') {
    if ($me['role'] === 'admin') reply(['error' => 'Аватар рейтинга доступен участникам'], 403);
    $avatar = $input['avatar'] ?? null;
    if (!is_int($avatar) || $avatar < 0 || $avatar >= 12) reply(['error' => 'Выберите аватар из списка'], 422);
    foreach ($d['users'] as &$person) {
        if ($person['id'] === $me['id']) {
            $person['rating_avatar'] = $avatar;
            break;
        }
    }
    unset($person);
}
elseif ($action === 'preparation_confirm') {
    $status = questionnaireStatus($d, $me);
    if ($me['role'] === 'admin' || !$status['completed']) reply(['error'=>'Сначала заполни анкету.'], 403);
    if (($input['owner'] ?? null) !== $me['id'] || ($input['generation'] ?? null) !== $status['draft_generation']) {
        reply(['error'=>'Анкета изменилась. Обнови страницу.'], 409);
    }
    $task = $input['task'] ?? null;
    if (!in_array($task, ['goal', 'rules', 'prize', 'maintenance'], true)) reply(['error'=>'Неизвестное задание.'], 422);
    if ($task === 'maintenance') {
        $origin = $input['origin'] ?? null;
        $season = $input['season'] ?? null;
        $id = $input['habit'] ?? null;
        $keys = array_keys(MARATHON_SEASONS);
        if (!is_string($origin) || !is_string($season) || empty($status['plan_habits'][$season])
            || !in_array($id, array_column($status['plan_habits'][$origin] ?? [], 'id'), true)
            || array_search($season, $keys, true) <= array_search($origin, $keys, true)
            || !is_bool($input['enabled'] ?? null)) reply(['error'=>'Проверь привычку и сезон.'], 422);
        if (in_array($season, $status['locked_seasons'], true)) reply(['error'=>'Срок изменения сезона истёк.'], 409);
        $beforeHabits = participantHabits($d, $me['id']);
        if ($input['enabled']) {
            unset($d['questionnaires'][$me['id']]['excluded_maintenance'][$origin][$id][$season]);
        } else {
            $d['questionnaires'][$me['id']]['excluded_maintenance'][$origin][$id][$season] = true;
        }
        recordHabitChanges($d, $me['id'], $beforeHabits);
    } elseif ($task === 'goal') {
        $plan = $status['plan'];
        $submitted = $input['plan'] ?? [];
        if (!is_array($submitted)) reply(['error'=>'Проверь план действий.'],422);
        $single = ($input['single'] ?? false) === true;
        if ($single && (count($submitted) !== 1 || !is_array(current($submitted)) || count(current($submitted)) !== 1)) {
            reply(['error'=>'Выбери одно действие.'],422);
        }
        $requiredSeason = null;
        $savedSeason = false;
        foreach ($status['plan_habits'] as $season => $items) {
            if (in_array($season, $status['locked_seasons'], true)) {
                if (isset($submitted[$season])) reply(['error'=>'Редактирование действий этого сезона закрыто. Обнови страницу.'],409);
                continue;
            }
            if (!$items) continue;
            $requiredSeason ??= $season;
            if (!array_key_exists($season, $submitted)) continue;
            foreach ($items as $item) {
                $id = $item['id'];
                if ($single && !array_key_exists($id, $submitted[$season])) continue;
                $savedSeason = true;
                $entry = $submitted[$season][$id] ?? null;
                if (!is_array($entry)) reply(['error'=>'Укажи действие для каждой привычки.'],422);
                // Older clients send a separate amount and optional time.
                $fields = array_key_exists('amount', $entry)
                    ? ['action'=>120, 'amount'=>60, 'when'=>80] : ['action'=>266];
                $frequency = $entry['frequency'] ?? '';
                if (!is_string($frequency) || mb_strlen($frequency) > 80) reply(['error'=>'Проверь периодичность действия.'],422);
                $plan[$season][$id] = trim($frequency) === '' ? [] : ['frequency'=>trim($frequency)];
                foreach ($fields as $field => $limit) {
                    $value = $submitted[$season][$id][$field] ?? '';
                    if (!is_string($value) || mb_strlen($value) > $limit || ($field !== 'when' && !preg_match('/\S/u',$value))) {
                        reply(['error'=>'Укажи действие для каждой привычки.'],422);
                    }
                    $plan[$season][$id][$field] = trim($value);
                }
            }
        }
        if (($requiredSeason || $single) && !$savedSeason) reply(['error'=>'Выбери действия для сезона.'],422);
        $d['questionnaires'][$me['id']]['plan'] = $plan;
        // A direct edit of a later season must not complete the first step.
        $incomplete = $requiredSeason && array_diff(array_column($status['plan_habits'][$requiredSeason], 'id'), array_keys($plan[$requiredSeason] ?? []));
        if ($requiredSeason && ($incomplete || !isset($submitted[$requiredSeason])) && empty($status['preparation']['goal'])) {
            unset($d['questionnaires'][$me['id']]['preparation']['goal']);
        } else {
            $d['questionnaires'][$me['id']]['preparation']['goal'] = true;
        }
    } else {
        $d['questionnaires'][$me['id']]['preparation'][$task] = true;
    }
}
elseif (in_array($action, ['questionnaire_expert', 'questionnaire_expert_draft'], true)) {
    $isDraft = $action === 'questionnaire_expert_draft';
    $id = $me['id'];
    $status = questionnaireStatus($d, $me);
    if ($me['role'] === 'admin' || !$status['completed']) {
        reply(['error' => 'Прием заявок закрыт.'], 403);
    }
    if (($input['owner'] ?? null) !== $me['id'] || ($input['generation'] ?? null) !== $status['draft_generation']) {
        reply(['error' => 'Анкета изменилась. Обнови страницу.'], 409);
    }
    $submittedAt = $d['expert_applications'][$id]['updated_at'] ?? null;
    if (($isDraft || array_key_exists('submittedAt', $input)) && ($input['submittedAt'] ?? null) !== $submittedAt) {
        reply(['error'=>'Заявка уже изменена. Обнови страницу.'], 409);
    }
    $previous = $d['expert_drafts'][$id] ?? null;
    if ($isDraft || isset($input['changed_at'])) {
        $changed = $input['changed_at'] ?? null;
        if (!is_int($changed) || $changed < 1 || $changed > 9007199254740991) {
            reply(['error'=>'Некорректная версия черновика.'], 422);
        }
        if ($changed < ($previous['changed_at'] ?? 0)) {
            reply(['error'=>'На сервере есть более свежий черновик. Обнови страницу.'], 409);
        }
    }
    $application = [];
    foreach ([
        'topics' => ['nutrition', 'movement', 'recovery'],
        'formats' => ['questions', 'materials', 'mic', 'workshop', 'activity', 'community', 'discuss'],
    ] as $field => $allowed) {
        $values = $input[$field] ?? null;
        if (!is_array($values) || (!$isDraft && !$values) || count($values) > count($allowed) ||
            array_filter($values, fn($v) => !in_array($v, $allowed, true)) ||
            count(array_unique($values)) !== count($values)) {
            reply(['error' => 'Проверь выбранные направления и форматы.'], 422);
        }
        $application[$field] = array_values($values);
    }
    foreach (['experience', 'recommendations'] as $field) {
        $value = $input[$field] ?? '';
        if (!is_string($value) || mb_strlen($value) > 2000) reply(['error' => 'Ответ должен быть текстом до 2000 символов.'], 422);
        $application[$field] = $isDraft ? $value : trim($value);
    }
    if ($isDraft) {
        $step = $input['step'] ?? null;
        if (!is_int($step) || $step < 0 || $step > 3) reply(['error'=>'Некорректный шаг анкеты.'], 422);
        $draft = $application + ['step'=>$step, 'changed_at'=>$changed];
        if ($changed === ($previous['changed_at'] ?? null) && $previous !== $draft) {
            reply(['error'=>'Черновик изменился. Обнови страницу.'], 409);
        }
        $d['expert_drafts'][$id] = $draft;
        save($d);
        reply(['expert_draft'=>$draft]);
    }
    if ($application['experience'] === '') reply(['error' => 'Расскажи о своем опыте.'], 422);
    $application['updated_at'] = (new DateTimeImmutable())->format('Y-m-d\TH:i:s.uP');
    $d['expert_applications'][$id] = $application;
    unset($d['expert_drafts'][$id]);
}
elseif ($action === 'distribution_reveal_seen') {
    $assignment = $me['role'] === 'admin' ? null : pitStopAssignment($d, $me);
    if (!$assignment) reply(['error' => 'Команда еще не назначена'], 422);
    if (empty(questionnaireStatus($d, $me)['preparation']['goal'])) {
        reply(['error' => 'Сначала подтверди план ежедневных действий.'], 422);
    }
    if (($input['revision'] ?? null) !== $assignment['revision'] || ($input['team_id'] ?? null) !== $assignment['team_id']) {
        reply(['error' => 'Распределение изменилось. Открой актуальный результат.'], 409);
    }
    $outcome = $input['outcome'] ?? '';
    if (!in_array($outcome, ['completed', 'skipped'], true)) reply(['error' => 'Неверный статус просмотра'], 422);
    foreach ($d['users'] as &$member) {
        if ($member['id'] !== $me['id']) continue;
        $previous = $member['pit_stop_view'] ?? [];
        if (($previous['revision'] ?? null) !== $assignment['revision']
            || ($previous['team_id'] ?? null) !== $assignment['team_id']
            || ($previous['outcome'] ?? null) !== 'completed') {
            $member['pit_stop_view'] = $assignment + ['outcome' => $outcome];
        }
        unset($member['distribution_reveal_seen']);
        break;
    }
    unset($member);
}
elseif($action==='questionnaire_draft'||$action==='questionnaire_save'){$status=questionnaireStatus($d,$me);if($me['role']==='admin')reply(['error'=>'Анкета предназначена участникам'],403);if(!$status['can_edit'])reply(['error'=>$status['globally_closed']?'Регистрация завершена. Обновите страницу.':'Срок редактирования анкеты истек.'],403);$answers=$input['answers']??null;if(!is_array($answers))reply(['error'=>'Некорректные ответы'],422);
if(array_key_exists('generation',$input) && (($input['owner']??null)!==$me['id'] || $input['generation']!==$status['draft_generation'])){
    reply(['error'=>'Анкета изменилась. Откройте ее заново.'],409);
}
$previousActivity = $d['questionnaire_drafts'][$me['id']]['updated_at'] ?? null;
if($action==='questionnaire_draft'){
    $changedAt=$input['changed_at']??(int)floor(microtime(true)*1000);
    if(!is_int($changedAt)||$changedAt<1||$changedAt>9007199254740991)reply(['error'=>'Некорректная версия черновика'],422);
    if($changedAt<$status['draft_changed_at'])reply(['error'=>'Есть более свежий черновик. Откройте анкету заново.'],409);
    $position=$input['position']??null;
    $edit=$input['edit']??null;
    $noExperience=$input['no_experience']??null;
    $draft=[
        'updated_at'=>date(DATE_ATOM),
        'changed_at'=>$changedAt,
        'answers'=>$answers,
        'position'=>is_string($position)&&preg_match('/\A[a-z0-9-]{1,32}\z/',$position) ? $position : null,
        'edit'=>in_array($edit,['nutrition','movement','recovery'],true) ? $edit : null,
        'no_experience'=>is_bool($noExperience) ? $noExperience : null
    ];
    if($changedAt===$status['draft_changed_at']){
        $previous=$d['questionnaire_drafts'][$me['id']];
        $draft['updated_at']=$previous['updated_at'];
        if($draft!==$previous)reply(['error'=>'Есть другой черновик. Откройте анкету заново.'],409);
        $draft['updated_at'] = date(DATE_ATOM);
    }
    $d['questionnaire_drafts'][$me['id']]=$draft;
}
else{
    $beforeHabits = participantHabits($d, $me['id']);
    $habitHistory = $d['questionnaires'][$me['id']]['habit_history'] ?? [];
    $garage=($answers['nutrition_flow']??null)==='garage';
    $garageScenes=$garage&&($answers['garage_scenes']??null)===true;
    $nutritionIntent=$answers['nutrition_intent']??null;
    $catalog=['nutrition'=>6,'recovery'=>5,'movement'=>5];
    if($garage){
        if(!in_array($nutritionIntent,['weight','healthier','variety','satisfied'],true))reply(['error'=>'Выберите ответ о питании'],422);
        unset($catalog['nutrition']);
        if(is_array($answers['goals']??null))unset($answers['goals']['nutrition']);
    }
    $sceneAnswers=[];
    if($garageScenes){
        $sceneAnswers['garage_scenes']=true;
        $sceneChoices=[
            'movement'=>['movement-daily','movement-training','movement-sport','movement-satisfied'],
            'recovery'=>['recovery-sleep','recovery-stress','recovery-rest','recovery-satisfied']
        ];
        foreach($sceneChoices as $key=>$choices){
            $field=$key.'_intent';
            $intent=$answers[$field]??null;
            if(!in_array($intent,$choices,true))reply(['error'=>'Выберите ответ о движении и восстановлении'],422);
            $sceneAnswers[$field]=$intent;
            unset($catalog[$key]);
            if(is_array($answers['goals']??null))unset($answers['goals'][$key]);
            if(is_array($answers['details']??null))unset($answers['details'][$key]);
        }
    }
    if(!is_array($answers['goals']??null))reply(['error'=>'Укажите цели'],422);foreach($catalog as $key=>$max){$vals=$answers['goals'][$key]??null;if(!is_array($vals)||count($vals)!==1||!is_int($vals[0])||$vals[0]<1||$vals[0]>$max)reply(['error'=>'Выберите 1 цель для каждого сезона'],422);}$office=$d['questionnaires'][$me['id']]['answers']['office']??$me['office']??'';$name=$me['name'];
    if ($garageScenes) {
        $previousAnswers = $d['questionnaires'][$me['id']]['answers'] ?? [];
        $expert = $previousAnswers['expert_willingness'] ?? '';
        $ach = $previousAnswers['achievement_categories'] ?? [];
        $description = $previousAnswers['achievement_description'] ?? '';
    } else {
        $expert=$answers['expert_willingness']??'';if(!in_array($expert,['yes','no','depends'],true))reply(['error'=>'Укажите готовность стать экспертом'],422);$ach=$answers['achievement_categories']??[];if(!is_array($ach)||count(array_diff($ach,['nutrition','movement','recovery']))||count($ach)!==count(array_unique($ach)))reply(['error'=>'Некорректные достижения'],422);$description=trim((string)($answers['achievement_description']??''));if(mb_strlen($description)>1000)reply(['error'=>'Описание слишком длинное'],422);if(count($ach)&&!$description)reply(['error'=>'Опишите ваш опыт'],422);
    }
    $actions=['nutrition'=>['Придерживаться индивидуального плана питания с умеренным дефицитом калорий','Собирать хотя бы 1 основной прием пищи по принципу сбалансированной тарелки','Поддерживать достаточное потребление жидкости в течение дня с учетом индивидуальных потребностей','Чередовать привычные продукты и блюда','Придерживаться индивидуального режима питания','Соблюдать выбранное ограничение на сегодня'],'movement'=>['Выполнять индивидуальную цель по количеству шагов или выбранной активности','Делать короткие двигательные перерывы в течение рабочего дня согласно индивидуальной норме','Выполнять выбранную разминку или танцевальную паузу в течение 5–10 минут','Выполнять запланированную тренировку или соблюдать день восстановления согласно индивидуальному плану','Выполнять запланированную тренировку или соблюдать день восстановления согласно индивидуальному плану'],'recovery'=>['Выделять достаточно времени на ночной сон с учетом индивидуальной потребности','Придерживаться выбранного времени отхода ко сну и пробуждения','Откладывать телефон и другие экраны за выбранное время до сна','Проводить время на воздухе и/или на природе','Уделять время 1 из выбранных способов расслабления','Выполнять хотя бы 1 запланированное занятие для отдыха и восстановления']];
    if ($garageScenes) {
        try {
            $sceneAnswers['habit_route'] = validateHabitRoute($answers);
        } catch (InvalidArgumentException $error) {
            reply(['error' => $error->getMessage()], 422);
        }
        $previous = $d['questionnaires'][$me['id']]['answers'] ?? [];
        foreach (['personal_habits', 'personal_habit_labels'] as $field) {
            if (isset($previous[$field])) $sceneAnswers[$field] = $previous[$field];
        }
    }
    $daily=[];foreach(array_keys($catalog) as $key){$idx=$answers['goals'][$key][0]-1;$daily[$key]=$actions[$key][$idx]??'';$v=$answers['details'][$key]??[];if($key==='nutrition'&&$idx===3){$variants=['Попробовать 1 новый для себя ингредиент','Попробовать 1 новое для себя блюдо','Чередовать привычные продукты и блюда','Использовать новое сочетание ингредиентов хотя бы в 1 приеме пищи'];$choices=['Пробовать новые, непривычные для меня ингредиенты','Пробовать новые блюда','Чередовать привычные продукты и блюда','Использовать новые сочетания ингредиентов'];$pos=array_search($v[0]??'', $choices,true);if($pos!==false)$daily[$key]=$variants[$pos];}if($key==='recovery'&&$idx===3){$n=($v[2]??'')==='Другое количество минут'?($v[3]??0):(int)($v[2]??0);if(is_numeric($n)&&$n>0&&$n<=1440)$daily[$key]='Проводить '.(int)$n.' минут на воздухе и/или на природе';}if($key==='recovery'&&$idx===4&&in_array($v[2]??'',['5 минут','10 минут','15 минут','20 минут и более'],true))$daily[$key]='Уделять '.$v[2].' 1 из выбранных способов расслабления';} $first=$d['questionnaires'][$me['id']]['submitted_at']??date(DATE_ATOM);$d['questionnaires'][$me['id']]=['submitted_at'=>$first,'updated_at'=>date(DATE_ATOM),'answers'=>['name'=>$name,'office'=>$office,'goals'=>$answers['goals'],'starting_levels'=>[],'details'=>$answers['details']??[],'daily_actions'=>$daily,'custom_goals'=>[],'achievement_categories'=>array_values($ach),'achievement_description'=>$description,'expert_willingness'=>$expert]];if($garage){$d['questionnaires'][$me['id']]['answers']['nutrition_flow']='garage';$d['questionnaires'][$me['id']]['answers']['nutrition_intent']=$nutritionIntent;$d['questionnaires'][$me['id']]['answers']+=$sceneAnswers;}unset($d['questionnaire_drafts'][$me['id']]);foreach($d['users'] as &$u)if($u['id']===$me['id']){$u['questionnaire_completed']=true;}unset($u);}}
elseif($action==='questionnaire_reset'&&$me['role']==='admin'){if(($input['confirm']??'')!=='СБРОСИТЬ')reply(['error'=>'Подтвердите сброс'],422);$backup=DATA_DIR.'/backup_'.date('Ymd_His').'_'.bin2hex(random_bytes(3)).'.json';if(file_put_contents($backup,json_encode($d,JSON_UNESCAPED_UNICODE|JSON_PRETTY_PRINT))===false)reply(['error'=>'Не удалось создать резервную копию'],500);$d['questionnaires']=[];$d['questionnaire_drafts']=[];unset($d['distribution']);$d['teams']=[];$d['questionnaire_config']['assignment_finalized']=false;foreach($d['users'] as &$u){if(($u['role']??'')!=='admin'){$u['questionnaire_completed']=false;$u['team']='';unset($u['team_assignment_status']);}}unset($u);}
elseif($action==='questionnaire_settings'&&$me['role']==='admin'){$v=trim((string)($input['closes_at']??''));if($v!==''&&(!preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/',$v)||strtotime($v)===false))reply(['error'=>'Некорректная дата закрытия'],422);$d['questionnaire_config']['closes_at']=$v?:null;}
elseif($action==='questionnaire_assign'&&$me['role']==='admin'){if(($d['distribution']['status']??'')==='approved')reply(['error'=>'Распределение утверждено'],403);try{$d['distribution']=buildDistribution($d,(int)($input['team_count']??10));}catch(RuntimeException $e){reply(['error'=>$e->getMessage()],422);}}
elseif($action==='questionnaire_cancel'&&$me['role']==='admin'){
    if(empty($d['distribution'])||!in_array($d['distribution']['status']??'',['draft','approved'],true))reply(['error'=>'Нет распределения для отмены'],422);
    // Сбрасываем только назначения команд. Анкеты, отметки и другие данные сохраняются.
    foreach($d['users'] as &$u){if(($u['role']??'')!=='admin'){$u['team']='';unset($u['team_assignment_status']);}}unset($u);
    $d['teams']=[];
    unset($d['distribution']);
    $d['questionnaire_config']['assignment_finalized']=false;
}
elseif ($action === 'questionnaire_add_member' && $me['role'] === 'admin') {
    $id = (string)($input['id'] ?? '');
    $target = (int)($input['team_id'] ?? 0);
    $dist = $d['distribution'] ?? [];
    $index = array_search($id, array_column($d['users'], 'id'), true);
    if (($dist['status'] ?? '') !== 'approved' || !isset($dist['teams'][$target-1], $d['teams'][$target-1])
        || $index === false || !in_array($id, distributionMembers($d), true)) {
        reply(['error'=>'Проверьте команду и анкету участника.'], 422);
    }
    if (!empty($d['users'][$index]['team']) || in_array($id, array_merge(...array_column($dist['teams'],'member_ids')), true)) {
        reply(['error'=>'Участник уже в команде.'],409);
    }
    $d['distribution']['teams'][$target-1]['member_ids'][] = $id;
    $d['users'][$index]['team'] = $d['teams'][$target-1];
    $d['users'][$index]['team_assignment_status'] = 'approved';
}
elseif($action==='questionnaire_move'&&$me['role']==='admin'){$dist=$d['distribution']??null;if(!$dist||$dist['status']!=='draft')reply(['error'=>'Нет редактируемого черновика'],403);$id=(string)($input['id']??'');$target=(int)($input['team_id']??0);if($target<1||$target>count($dist['teams']))reply(['error'=>'Неверная команда'],422);$found=false;foreach($dist['teams'] as &$t){$idx=array_search($id,$t['member_ids'],true);if($idx!==false){array_splice($t['member_ids'],$idx,1);$found=true;}}unset($t);if(!$found)reply(['error'=>'Участник не найден'],404);$dist['teams'][$target-1]['member_ids'][]=$id;sort($dist['teams'][$target-1]['member_ids']);$d['distribution']=$dist;}
elseif($action==='questionnaire_finalize'&&$me['role']==='admin'){$dist=$d['distribution']??null;if(!$dist||$dist['status']!=='draft')reply(['error'=>'Сначала создайте черновик'],422);if(($dist['source_signature']??'')!==distributionSignature($d))reply(['error'=>'Анкеты изменились. Пересчитайте распределение'],409);$all=array_merge(...array_map(fn($t)=>$t['member_ids'],$dist['teams']));$eligible=distributionMembers($d);sort($all,SORT_STRING);if($all!==$eligible)reply(['error'=>'Состав не соответствует заполненным анкетам'],422);$names=array_slice(teamNames(),0,count($dist['teams']));$d['teams']=$names;foreach($d['users'] as &$u)if(in_array($u['id'],$eligible,true)){$index=array_search($u['id'],array_column($dist['teams'],'member_ids'));foreach($dist['teams'] as $t)if(in_array($u['id'],$t['member_ids'],true)){$u['team']=$names[$t['team_id']-1];$u['team_assignment_status']='approved';break;}}unset($u);$dist['status']='approved';$dist['approved_at']=date(DATE_ATOM);$dist['reveal_token']=bin2hex(random_bytes(12));$d['distribution']=$dist;$d['questionnaire_config']['assignment_finalized']=true;}
elseif ($action === 'questionnaire_answers' && $me['role'] === 'admin') {
    $id = (string)($input['id'] ?? '');
    $completed = isset($d['questionnaires'][$id]);
    $record = $d['questionnaires'][$id] ?? [];
    $details = !empty($input['details']) ? [
        'submitted_at'=>$record['submitted_at'] ?? null,
        'updated_at'=>$completed ? ($record['updated_at'] ?? null) : ($d['questionnaire_drafts'][$id]['updated_at'] ?? null),
        'habits'=>participantHabits($d, $id),
        'plan'=>$record['plan'] ?? [],
        'history'=>$record['habit_history'] ?? [],
        'expert'=>$d['expert_applications'][$id] ?? null,
        'expert_draft'=>$d['expert_drafts'][$id] ?? null,
        'no_experience'=>!$completed && !empty($d['questionnaire_drafts'][$id]['no_experience']),
    ] : [];
    reply([
        'answers' => $d['questionnaires'][$id]['answers'] ?? $d['questionnaire_drafts'][$id]['answers'] ?? null,
        'completed' => $completed,
    ] + $details);
}
elseif ($action === 'check' || $action === 'bot_check') {
    if (isset($input['season']) && $input['season'] !== seasonKey($d)) {
        reply(['error'=>'Сезон сменился. Обновите страницу.'], 409);
    }
    $date = (string)($input['date'] ?? date('Y-m-d'));
    $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $date);
    $window = seasonWindow($d, seasonKey($d));
    if (!$parsed || $parsed->format('Y-m-d') !== $date || $window['closed']
        || ($window['dates'][$date]['future'] ?? true)) {
        reply(['error'=>'Эту дату нельзя выбрать для отметки'], 422);
    }
    if ($date < $window['edit_start']) {
        reply(['error'=>'Отметки можно менять только за сегодня и 2 предыдущих календарных дня.'], 422);
    }
    $season = seasonKey($d);
    $habits = activeTrackerHabits($d, $me['id'], $season);
    $habit = (string)($input['habit'] ?? ($habits[0]['id'] ?? ''));
    if (!in_array($habit, array_column($habits, 'id'), true)) reply(['error'=>'Привычка не найдена'], 422);
    $done = $input['done'] ?? null;
    if (!is_bool($done)) reply(['error'=>'Выберите результат выполнения'], 422);

    $fallback = isset($d['questionnaires'][$me['id']]['answers']['habit_route'][$season]) ? '' : $habits[0]['id'];
    $d['checks'] = array_values(array_filter($d['checks'], fn($check) => !(
        ($check['user'] ?? '') === $me['id'] && ($check['date'] ?? '') === $date
        && ($check['season'] ?? $season) === $season && (string)($check['habit'] ?? $fallback) === $habit
    )));
    $d['checks'][] = ['user'=>$me['id'], 'date'=>$date, 'season'=>$season, 'habit'=>$habit,
        'done'=>$done, 'updated_at'=>date(DATE_ATOM)];
}
elseif($action==='metric'){$type=$input['type']??'';$value=(float)($input['value']??0);if(!in_array($type,['steps','weight'],true)||($type==='steps'&&($value<0||$value>100000||floor($value)!=$value))||($type==='weight'&&($value<25||$value>350)))reply(['error'=>'Проверьте значение'],422);$date=(string)($input['date']??date('Y-m-d'));if(!preg_match('/^\d{4}-\d{2}-\d{2}$/',$date)||$date>date('Y-m-d')||$date<date('Y-m-d',strtotime('-1 day')))reply(['error'=>'Можно изменить только сегодня и вчера'],422);$image=(string)($input['image']??'');$photo='';if($image!==''){if(strlen($image)>5500000||!preg_match('~^data:image/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$~',$image,$m))reply(['error'=>'Изображение слишком большое или неверный формат'],422);$bytes=base64_decode($m[2],true);if($bytes===false||strlen($bytes)>4000000||!in_array((new finfo(FILEINFO_MIME_TYPE))->buffer($bytes),['image/jpeg','image/png','image/webp'],true))reply(['error'=>'Некорректное изображение'],422);$dir=DATA_DIR.'/uploads';if(!is_dir($dir))mkdir($dir,0700,true);$ext=['jpeg'=>'jpg','png'=>'png','webp'=>'webp'][$m[1]];$photo=bin2hex(random_bytes(16)).'.'.$ext;if(file_put_contents($dir.'/'.$photo,$bytes)===false)reply(['error'=>'Ошибка сохранения фото'],500);}$d['metrics']=array_values(array_filter($d['metrics'],fn($x)=>!(($x['user']??'')===$me['id']&&($x['date']??'')===$date&&($x['type']??'')===$type)));$d['metrics'][]=['user'=>$me['id'],'type'=>$type,'value'=>$value,'date'=>$date,'photo'=>$photo,'at'=>date(DATE_ATOM)];}
elseif($action==='user_create'&&$me['role']==='admin'){$login=trim($input['login']??'');$pass=$input['password']??'';if(!preg_match('/^[a-zA-Z0-9_.-]{3,40}$/',$login)||strlen($pass)<8||count(array_filter($d['users'],fn($x)=>$x['login']===$login)))reply(['error'=>'Логин должен быть уникальным (от 3 символов), пароль от 8 символов'],422);$d['users'][]=['id'=>bin2hex(random_bytes(6)),'login'=>$login,'password'=>password_hash($pass,PASSWORD_DEFAULT),'name'=>trim($input['name']??$login),'role'=>'member','team'=>'','city'=>trim((string)($input['city']??'')),'department'=>trim((string)($input['department']??'')),'goal'=>trim($input['goal']??'Пить 8 стаканов воды'),'chances'=>0];}
elseif($action==='assign'&&$me['role']==='admin'){reply(['error'=>'Используйте раздел распределения по командам'],403);}
elseif ($action === 'chances' && $me['role'] === 'admin') {
    if (!empty($d['draw']['finalized'])) reply(['error'=>'Шансы зафиксированы. Сначала отмените финализацию.'],409);
    $id = $input['id'] ?? '';
    $value = $input['value'] ?? null;
    if (!is_int($value) && !is_string($value) || !preg_match('/^[0-7]$/D', (string)$value)) {
        reply(['error'=>'Укажите целое число от 0 до 7'],422);
    }
    $found = false;
    foreach ($d['users'] as $index => $user) {
        if ($user['id'] === $id && $user['role'] !== 'admin') {
            $d['users'][$index]['chances'] = (int)$value;
            $found = true;
            break;
        }
    }
    if (!$found) reply(['error'=>'Участник не найден'],404);
}
elseif($action==='draw'&&$me['role']==='admin'){if(!empty($d['draw']['finalized']))reply(['error'=>'Шансы уже финализированы'],422);$d['draw']['finalized']=true;$d['draw']['date']=date(DATE_ATOM);}
elseif($action==='draw_cancel'&&$me['role']==='admin'){if(empty($d['draw']['finalized']))reply(['error'=>'Шансы еще не финализированы'],422);$d['draw']['finalized']=false;$d['draw']['date']=null;}
elseif ($action === 'expert_question') {
    $id = $input['id'] ?? '';
    $q = trim((string)($input['question'] ?? ''));
    if (mb_strlen($q)<2 || mb_strlen($q)>2000) reply(['error'=>'Сообщение должно содержать от 2 до 2000 символов'],422);
    $profile = array_column($d['experts'], null, 'id')[$id] ?? null;
    if (!$profile || !($profile['active'] ?? true)) reply(['error'=>'Эксперт недоступен'],404);
    $recipient = $profile['user_id'] ?? '';
    if (isset($input['reply'])) {
        $original = array_column($d['expert_questions'] ?? [], null, 'id')[$input['reply']] ?? null;
        if (!$original || $original['expert_id'] !== $id ||
            (($original['recipient'] ?? '') !== $me['id'] && !($me['role']==='admin' && empty($original['recipient']))))
            reply(['error'=>'Сообщение недоступно'],403);
        $recipient = $original['from_user'];
    }
    $d['expert_questions'][] = ['id'=>bin2hex(random_bytes(8)), 'expert_id'=>$id, 'from_user'=>$me['id'],
        'sender'=>$me['name'], 'recipient'=>$recipient, 'question'=>$q, 'created_at'=>date(DATE_ATOM)];
}
elseif ($action === 'expert_self') {
    $id = $input['id'] ?? '';
    foreach ($d['experts'] as $index=>$x) {
        if ($x['id'] !== $id || ($x['user_id'] ?? '') !== $me['id'] || !($x['active'] ?? true)) continue;
        $help = trim((string)($input['help'] ?? ''));
        if (!$help || mb_strlen($help)>600) reply(['error'=>'Описание обязательно, максимум 600 символов'],422);
        $basis = $input['basis'] ?? '';
        if (!in_array($basis,['professional','personal'],true)) reply(['error'=>'Выберите основание экспертности'],422);
        $x['help'] = $help;
        $x['competencies'] = mb_substr(trim((string)($input['competencies'] ?? '')),0,600);
        $x['basis'] = $basis;
        $old = $x['portrait'] ?? null;
        $new = null;
        $portrait = $input['portrait'] ?? 'current';
        if ($portrait === 'upload') $x['portrait'] = $new = bin2hex(random_bytes(16)).'.jpg';
        elseif ($portrait !== 'current') {
            if (!is_string($portrait) || !preg_match('/^[1-9]?$/D', $portrait)) reply(['error'=>'Выберите портрет'],422);
            $x['portrait'] = $portrait;
        }
        $d['experts'][$index] = array_merge($x, expertFields($input));
        saveExpertChanges($d, $old, $new, is_string($input['photo_data'] ?? null) ? $input['photo_data'] : null);
    }
    reply(['error'=>'Недостаточно прав'],403);
}
elseif ($action === 'expert_admin' && $me['role'] === 'admin' && ($input['operation'] ?? '') === 'delete') {
    $id = $input['id'] ?? null;
    if (!is_string($id) || $id === '') reply(['error'=>'Укажите эксперта'], 422);
    $remaining = array_filter($d['experts'], fn($expert) => $expert['id'] !== $id);
    if (count($remaining) === count($d['experts'])) reply(['error'=>'Эксперт не найден'], 404);
    $removed = array_values(array_diff_key($d['experts'], $remaining))[0];
    $d['experts'] = array_values($remaining);
    saveExpertChanges($d, $removed['portrait'] ?? null);
}
elseif ($action === 'expert_admin' && $me['role'] === 'admin') {
    $op=$input['operation']??'';
    $name=trim((string)($input['name']??''));
    $cat=$input['category']??'';
    $help=trim((string)($input['help']??''));
    $uid=(string)($input['user_id']??'');
    $basis=$input['basis']??'';
    if(!$name||mb_strlen($name)>120||!in_array($cat,['Питание','Движение','Восстановление'],true)||!$help||mb_strlen($help)>600||!in_array($basis,['','professional','personal'],true))reply(['error'=>'Проверьте данные эксперта'],422);
    if($uid&&!count(array_filter($d['users'],fn($u)=>$u['id']===$uid&&$u['role']!=='admin')))reply(['error'=>'Пользователь не найден'],422);
    $record=['name'=>$name,'category'=>$cat,'help'=>$help,'user_id'=>$uid,'basis'=>$basis,'competencies'=>mb_substr(trim((string)($input['competencies']??'')),0,600),'active'=>($input['active']??'1')!=='0'];
    $record += expertFields($input);
    foreach (['city','department'] as $field) {
        if (!isset($input[$field])) continue;
        if (!is_string($input[$field]) || mb_strlen($input[$field]) > 120) reply(['error'=>'Проверьте город и подразделение'],422);
        $record[$field] = trim($input[$field]);
    }
    $oldPhoto = $newPhoto = null;
    if (($input['portrait'] ?? '') === 'upload') {
        $record['portrait'] = $newPhoto = bin2hex(random_bytes(16)).'.jpg';
    } elseif (isset($input['portrait'])) {
        if (!is_string($input['portrait']) || !preg_match('/^[1-9]?$/D', $input['portrait'])) reply(['error'=>'Выберите портрет'],422);
        $record['portrait'] = $input['portrait'];
    }
    if ($op === 'create') {
        $record['id'] = 'expert-'.bin2hex(random_bytes(5));
        $d['experts'][] = $record;
    } elseif ($op === 'update') {
        $found = false;
        foreach ($d['experts'] as &$x) {
            if ($x['id'] !== ($input['id'] ?? '')) continue;
            $oldPhoto = $x['portrait'] ?? null;
            $x = array_merge($x, $record);
            $found = true;
            break;
        }
        unset($x);
        if(!$found)reply(['error'=>'Эксперт не найден'],404);
    } else reply(['error'=>'Неизвестная операция'],422);
    saveExpertChanges($d, $oldPhoto, $newPhoto, is_string($input['photo_data'] ?? null) ? $input['photo_data'] : null);
}
elseif($action==='notice'&&$me['role']==='admin'){$text=trim($input['text']??'');if(!$text)reply(['error'=>'Введите текст'],422);array_unshift($d['notices'],['text'=>mb_substr($text,0,500),'date'=>date('d.m.Y')]);}
else reply(['error'=>'Недостаточно прав или неизвестная операция'],403);
if ($action === 'questionnaire_reset') unset($d['questionnaire_visits'], $d['expert_drafts'], $d['journeys']);
if (in_array($action, ['questionnaire_draft', 'questionnaire_save'], true) && !$status['completed']) {
    recordQuestionnaireVisit($d, $me['id'], $input, $action === 'questionnaire_save', $previousActivity);
}
if ($action === 'questionnaire_save') {
    $d['questionnaires'][$me['id']]['revision'] = bin2hex(random_bytes(12));
    // Compare validated answers before committing, including edits opened before midnight.
    $savedAnswers = $d['questionnaires'][$me['id']]['answers'];
    foreach ($status['locked_seasons'] as $key) {
        $changed = ($savedAnswers[$key.'_intent'] ?? null) !== ($status['answers'][$key.'_intent'] ?? null);
        foreach (['goals','details','daily_actions','custom_goals','habit_route','personal_habits','personal_habit_labels'] as $field) {
            if (($savedAnswers[$field][$key] ?? null) !== ($status['answers'][$field][$key] ?? null)) $changed = true;
        }
        if ($changed) reply(['error'=>'Сезон «'.MARATHON_SEASONS[$key].'» уже начался. Обновите страницу, чтобы изменить будущие сезоны.'],409);
    }
    if ($status['completed']) {
        $record = &$d['questionnaires'][$me['id']];
        $record['preparation'] = $status['preparation'];
        $record['plan'] = [];
        $firstSeason = null;
        foreach ($status['plan_habits'] as $season => $previous) {
            $labels = array_column($previous, 'name', 'id');
            foreach (habits($d, $me['id'], $season) as $item) {
                $firstSeason ??= $season;
                $id = $item['id'];
                if (($labels[$id] ?? null) === $item['name'] && !empty($status['excluded_maintenance'][$season][$id])) {
                    $record['excluded_maintenance'][$season][$id] = $status['excluded_maintenance'][$season][$id];
                }
                if (($labels[$id] ?? null) === $item['name'] && isset($status['plan'][$season][$id])) {
                    $record['plan'][$season][$id] = $status['plan'][$season][$id];
                } elseif ($season === $firstSeason && !in_array($season, $status['locked_seasons'], true)) {
                    unset($record['preparation']['goal']);
                }
            }
        }
        unset($record);
    }
    $d['questionnaires'][$me['id']]['habit_history'] = $habitHistory;
    recordHabitChanges($d, $me['id'], $beforeHabits);
}
if($action==='questionnaire_reset')$d['questionnaire_config']['draft_generation']=bin2hex(random_bytes(12));
save($d);reply(view($d));}
if (pulseMode() && !in_array($path, ['/', '/anketa', '/app'], true)) {
    http_response_code(404);
    exit;
}
header('Content-Type: text/html; charset=utf-8');
$shell = file_get_contents(__DIR__ . '/app.html');
$catalog = json_encode(habitRouteCatalog(), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_THROW_ON_ERROR);
echo str_replace('<!-- habit-route-catalog -->', '<script id="habit-route-catalog" type="application/json">' . $catalog . '</script>', $shell);
