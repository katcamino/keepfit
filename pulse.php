<?php
declare(strict_types=1);

function pulseRequest(string $route, string $token): array {
    $origin = getenv('PULSE_CORE_URL') ?: 'http://bgp-core:8000';
    $request = curl_init(rtrim($origin, '/') . $route);
    curl_setopt_array($request, [
        CURLOPT_HTTPHEADER => ['X-Token: ' . $token, 'Accept: application/json'],
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 5,
    ]);
    $body = curl_exec($request);
    $code = curl_getinfo($request, CURLINFO_RESPONSE_CODE);
    if ($code === 401 || $code === 403) {
        unset($_SESSION['pulse_token'], $_SESSION['uid']);
        reply(['error' => 'Откройте сервис из каталога Pulse'], $code);
    }
    $result = is_string($body) ? json_decode($body, true) : null;
    if ($code !== 200 || !is_array($result)) {
        reply(['error' => 'Проверка доступа в Pulse временно недоступна'], 503);
    }
    return $result;
}

function pulseIdentity(mixed $token): array {
    if (!is_string($token) || !preg_match('/\A[a-f0-9]{64}\z/', $token)) {
        reply(['error' => 'Откройте сервис из каталога Pulse'], 401);
    }
    $profile = pulseRequest('/api/auth/me', $token);
    foreach (['id', 'login', 'name'] as $field) {
        if (!is_string($profile[$field] ?? null) || trim($profile[$field]) === '') {
            reply(['error' => 'Pulse вернул неполный профиль'], 503);
        }
    }
    foreach (pulseRequest('/api/services', $token) as $service) {
        if (($service['url'] ?? null) === 'keepfit' && !empty($service['enabled']) && empty($service['coming_soon'])) {
            return $profile;
        }
    }
    unset($_SESSION['pulse_token'], $_SESSION['uid']);
    reply(['error' => 'У вашей учетной записи нет доступа к сервису в Pulse'], 403);
}

function linkPulseUser(array &$data, array $profile, bool $create): ?string {
    $workplace = [];
    foreach (['city', 'department'] as $field) {
        if (!array_key_exists($field, $profile)) continue;
        $value = $profile[$field];
        if (is_array($value)) $value = $value['name'] ?? '';
        $workplace[$field] = is_string($value) ? trim($value) : '';
    }
    $admins = array_map('trim', explode(',', (string)getenv('KEEPFIT_PULSE_ADMIN_IDS')));
    $role = in_array($profile['id'], $admins, true) ? 'admin' : 'user';
    foreach ($data['users'] as &$user) {
        if (($user['pulse_id'] ?? null) === $profile['id']) {
            $user['role'] = $role;
            $user = $workplace + $user;
            return $user['id'];
        }
    }
    if (!$create) {
        return null;
    }
    $id = 'pulse_' . hash('sha256', $profile['id']);
    $data['users'][] = $workplace + [
        'id' => $id,
        'pulse_id' => $profile['id'],
        'login' => $profile['login'],
        'name' => $profile['name'],
        'role' => $role,
        'team' => '',
        'goal' => '',
        'chances' => 0,
    ];
    return $id;
}
