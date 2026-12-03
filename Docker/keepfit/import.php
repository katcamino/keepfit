<?php
declare(strict_types=1);

require __DIR__ . '/../../storage.php';

if (PHP_SAPI !== 'cli' || !pulseMode()) {
    exit(1);
}
try {
    $incoming = json_decode(stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
    foreach (['users', 'teams', 'checks', 'metrics', 'experts', 'notices', 'draw'] as $key) {
        if (!is_array($incoming[$key] ?? null)) {
            throw new RuntimeException("Invalid field: " . $key);
        }
    }
    $linked = [];
    foreach ($incoming['users'] as &$user) {
        unset($user['password']);
        if (isset($user['pulse_id'])) {
            $id = $user['pulse_id'];
            if (!is_string($id) || trim($id) !== $id || $id === '' || isset($linked[$id])) {
                throw new RuntimeException('Invalid or duplicate pulse_id');
            }
            $linked[$id] = true;
        }
    }
    unset($user);
    $current = db(true);
    if ($current['users'] || !empty($current['legacy_imported'])) {
        throw new RuntimeException('Import is available only before the first login or import');
    }
    $incoming['legacy_imported'] = true;
    save($incoming);
    fwrite(STDOUT, "Keepfit data imported.\n");
} catch (Throwable $error) {
    fwrite(STDERR, "Keepfit import failed. Check the source JSON, database and current state.\n");
    exit(1);
}
