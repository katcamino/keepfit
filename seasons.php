<?php
declare(strict_types=1);

const MARATHON_SEASONS = [
    'nutrition' => 'Питание',
    'movement' => 'Движение',
    'recovery' => 'Восстановление',
];

// The first season is shown before launch. During a break the last season stays read-only.
function marathonCalendar(array $data): array {
    $today = date('Y-m-d');
    $items = [];
    $current = 'nutrition';
    $next = null;
    $previousEnd = null;
    $complete = true;
    foreach (MARATHON_SEASONS as $key => $title) {
        $date = configuredSeasonStart($data, $key);
        $start = $date?->format('Y-m-d');
        $end = $date?->modify('+20 days')->format('Y-m-d');
        if (!$start || ($previousEnd && $start <= $previousEnd)) $complete = false;
        $previousEnd = $end;
        $status = !$start ? 'unset' : ($today < $start ? 'planned' : ($today > $end ? 'finished' : 'active'));
        if ($start && $start <= $today) $current = $key;
        if ($status === 'planned' && !$next) $next = $key;
        $items[$key] = compact('title', 'start', 'end', 'status');
    }
    $phase = $items[$current]['status'];
    if ($phase === 'finished' && $next) $phase = 'break';
    return [
        'scheduled' => $complete, 'items' => $items, 'current' => $complete ? $current : seasonKey($data),
        'phase' => $complete ? $phase : 'manual', 'next' => $complete ? $next : null,
        'timezone' => date_default_timezone_get(),
        'revision' => hash('sha256', json_encode(array_column($items, 'start'))),
    ];
}

function setMarathonDates(array &$data, array $input): void {
    $calendar = marathonCalendar($data);
    if (($input['revision'] ?? null) !== $calendar['revision']) {
        reply(['error'=>'Расписание изменилось. Обновите страницу.'], 409);
    }
    $starts = [];
    $today = date('Y-m-d');
    $unlock = ($input['unlock'] ?? false) === true;
    $previousEnd = null;
    foreach (MARATHON_SEASONS as $key => $title) {
        $value = $input['starts'][$key] ?? null;
        $date = is_string($value) && preg_match('/^[1-9]\d{3}-\d{2}-\d{2}$/D', $value)
            ? DateTimeImmutable::createFromFormat('!Y-m-d', $value) : false;
        if (!$date || $date->format('Y-m-d') !== $value || $value > '9999-12-11') {
            reply(['error'=>"Укажите корректную дату начала сезона «{$title}»."], 422);
        }
        $old = $calendar['items'][$key]['start'];
        if ($calendar['scheduled'] && $old !== $value) {
            if ($old <= $today && !$unlock) {
                reply(['error'=>'Сначала отмените фиксацию дат начавшихся сезонов.'], 409);
            }
            if ($old > $today && $value < $today) {
                reply(['error'=>'Новая дата будущего сезона должна быть не раньше сегодняшней.'], 409);
            }
        }
        if ($previousEnd && $value <= $previousEnd) {
            reply(['error'=>"Сезон «{$title}» должен начаться после окончания предыдущего сезона."], 422);
        }
        $previousEnd = $date->modify('+20 days')->format('Y-m-d');
        $starts[$key] = $value;
    }
    // Rebuild only affected snapshots, keeping other seasons' original rosters.
    $rebuild = [];
    foreach ($starts as $key => $start) {
        if ($calendar['items'][$key]['start'] !== $start && isset($data['season_results'][$key])) {
            $rebuild[$key] = true;
        }
    }
    // A single date from the legacy manual mode must not follow the active season.
    unset($data['season_start_date']);
    $data['season_start_dates'] = $starts;
    advanceMarathon($data, marathonCalendar($data), $rebuild);
}

function rankSeasonRows(array &$rows): void {
    uasort($rows, fn($a, $b) => ($b['progress'] <=> $a['progress'])
        ?: (empty($a['tracking_count']) <=> empty($b['tracking_count'])));
    $previous = null;
    $index = 0;
    foreach ($rows as &$row) {
        $row['place'] = null;
        if (!$row['tracking_count']) continue;
        $index++;
        if ($row['progress'] !== $previous) $place = $index;
        $row['place'] = $place;
        $previous = $row['progress'];
    }
    unset($row);
}

function archiveSeason(array $data, string $key, array $item): array {
    $window = seasonWindow($data, $key);
    $checks = [];
    foreach ($data['checks'] as $check) $checks[$check['user']][] = $check;
    $results = $members = [];
    foreach ($data['users'] as $user) {
        if ($user['role'] === 'admin') continue;
        $id = $user['id'];
        $result = memberResult($data, $id, $key, $window, $checks[$id] ?? []);
        $results[$id] = $result;
        $team = $user['team'] ?? '';
        $members[$id] = [
            'id' => $id, 'name' => $user['name'], 'team' => $team,
            'team_name' => $data['team_display_names'][$team] ?? $team,
            'tracking_count' => (int)$result['tracking'], 'days' => $result['days'],
            'percent' => $result['percent'], 'progress' => (int)round($result['percent']),
            'marks' => $result['marks'],
        ];
    }
    rankSeasonRows($members);
    return [
        'title' => $item['title'], 'start' => $item['start'], 'end' => $item['end'],
        'saved_at' => date(DATE_ATOM), 'members' => $members, 'teams' => teamStandings($data, $results),
    ];
}

// Give each tracked season equal weight. Rosters and display names come from the snapshots.
function marathonTotals(array $archive): array {
    $members = $teams = [];
    foreach (array_keys(MARATHON_SEASONS) as $key) {
        foreach ($archive[$key]['members'] as $id => $row) {
            $members[$id] ??= ['id'=>$id, 'name'=>$row['name'], 'days'=>0, 'tracking_count'=>0, 'sum'=>0];
            $members[$id]['days'] += $row['days'];
            $members[$id]['tracking_count'] += $row['tracking_count'];
            $members[$id]['sum'] += $row['percent'];
        }
        foreach ($archive[$key]['teams'] as $row) {
            $id = $row['name'];
            $teams[$id] ??= ['name'=>$id, 'tracking_count'=>0, 'sum'=>0];
            $teams[$id]['display_name'] = $row['display_name'];
            if ($row['tracking_count']) {
                $teams[$id]['tracking_count']++;
                $teams[$id]['sum'] += $row['percent'];
            }
        }
    }
    $finish = static function (array $rows): array {
        foreach ($rows as &$row) {
            $row['progress'] = (int)round($row['sum'] / max(1, $row['tracking_count']));
            unset($row['sum']);
        }
        unset($row);
        rankSeasonRows($rows);
        return $rows;
    };
    return [
        'title'=>'Весь марафон', 'start'=>$archive['nutrition']['start'], 'end'=>$archive['recovery']['end'],
        'saved_at'=>date(DATE_ATOM), 'members'=>$finish($members), 'teams'=>array_values($finish($teams)),
    ];
}

function marathonDue(array $data, array $calendar): bool {
    if (!$calendar['scheduled']) return false;
    if (isset($data['season_start_date'])) return true;
    if (($data['season'] ?? '') !== MARATHON_SEASONS[$calendar['current']]) return true;
    foreach ($calendar['items'] as $key => $item) {
        if ($item['status'] === 'finished' && !isset($data['season_results'][$key])) return true;
    }
    return $calendar['phase'] === 'finished' && !isset($data['season_results']['overall']);
}

function advanceMarathon(array &$data, array $calendar, array $rebuild = []): void {
    // Keep an old single-date override on its original season when switching.
    if (isset($data['season_start_date'])) {
        $key = seasonKey($data);
        $data['season_start_dates'][$key] = $calendar['items'][$key]['start'];
        unset($data['season_start_date']);
    }
    if ($rebuild) unset($data['season_results']['overall']);
    foreach ($calendar['items'] as $key => $item) {
        if (isset($data['season_results'][$key]) && !isset($rebuild[$key])) continue;
        if ($item['status'] !== 'finished') {
            unset($data['season_results'][$key]);
            continue;
        }
        $data['season_results'][$key] = archiveSeason($data, $key, $item);
    }
    $data['season'] = MARATHON_SEASONS[$calendar['current']];
    if ($calendar['phase'] === 'finished') {
        $data['season_results']['overall'] ??= marathonTotals($data['season_results']);
    }
}

// Catch up even after several weeks without a request. Recheck under the storage lock
// before taking snapshots, before any new profile or roster changes are written.
function marathonDb(bool $write): array {
    $data = db($write);
    $calendar = marathonCalendar($data);
    if (!marathonDue($data, $calendar)) return $data;
    if (!$write) {
        $data = db(true);
        $calendar = marathonCalendar($data);
    }
    if (marathonDue($data, $calendar)) {
        advanceMarathon($data, $calendar);
        save($data);
        if ($write) return db(true);
    } elseif (pulseMode()) {
        pulseDb()->commit();
    }
    return $data;
}

function personalSeasonHistory(array $data, string $id): array {
    $history = [];
    foreach ($data['season_results'] ?? [] as $key => $snapshot) {
        $member = $snapshot['members'][$id] ?? null;
        if (!$member) continue;
        $history[$key] = [
            'title'=>$snapshot['title'], 'days'=>$member['days'], 'tracking_count'=>$member['tracking_count'],
            'progress'=>$member['progress'], 'place'=>$member['place'],
        ];
    }
    return $history;
}
