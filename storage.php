<?php
declare(strict_types=1);

const DATA_DIR = __DIR__ . '/data';
const DB = DATA_DIR . '/store.json';

function pulseMode(): bool {
    // Password login is reserved for the local PHP development server.
    if (PHP_SAPI === 'cli') return getenv('KEEPFIT_PULSE') === '1';
    return PHP_SAPI !== 'cli-server'
        || !in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true)
        || getenv('KEEPFIT_PULSE') === '1';
}

function pulseDb(): PDO {
    static $connection;
    return $connection ??= new PDO(
        'mysql:host=' . (getenv('MARIADB_HOST') ?: 'bgp-mariadb')
        . ';port=' . (getenv('MARIADB_PORT') ?: '3306')
        . ';dbname=' . (getenv('MARIADB_DB') ?: 'bgp') . ';charset=utf8mb4',
        (string)getenv('MARIADB_USER'),
        (string)getenv('MARIADB_PASSWORD'),
        [PDO::ATTR_TIMEOUT => 5, PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
    );
}

function db(bool $write = false): array {
    if (pulseMode()) {
        $connection = pulseDb();
        if ($write) {
            $connection->beginTransaction();
        }
        $payload = $connection->query(
            'SELECT payload FROM keepfit_state WHERE id = 1' . ($write ? ' FOR UPDATE' : '')
        )->fetchColumn();
        if ($payload === false) {
            throw new RuntimeException('Keepfit schema has not been initialized');
        }
        return json_decode($payload, true, 512, JSON_THROW_ON_ERROR);
    }

    if ($write) {
        // Keep the lock across both the read and the write.
        lockLocalStore();
    }
    return json_decode(file_get_contents(DB), true, 512, JSON_THROW_ON_ERROR);
}

function lockLocalStore(): void {
    static $lock;
    if (!$lock) {
        $lock = fopen(DB . '.lock', 'c');
        if (!$lock || !flock($lock, LOCK_EX)) {
            throw new RuntimeException('Could not lock Keepfit storage');
        }
    }
}

function save(array $data): void {
    $flags = JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR;
    if (pulseMode()) {
        $payload = json_encode($data, $flags);
        $connection = pulseDb();
        $connection->prepare('UPDATE keepfit_state SET payload = ? WHERE id = 1')->execute([$payload]);
        $connection->commit();
        return;
    }
    $payload = json_encode($data, $flags | JSON_PRETTY_PRINT);
    $temp = DB . '.tmp.' . bin2hex(random_bytes(5));
    try {
        if (file_put_contents($temp, $payload) !== strlen($payload) || !rename($temp, DB)) {
            throw new RuntimeException('Could not save Keepfit data');
        }
    } finally {
        if (is_file($temp)) {
            unlink($temp);
        }
    }
}
