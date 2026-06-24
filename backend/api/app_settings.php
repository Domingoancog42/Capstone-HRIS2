<?php
declare(strict_types=1);

function hris_ensure_application_settings_table(PDO $pdo): void
{
    static $ensured = false;

    if ($ensured) {
        return;
    }

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS application_settings (
            setting_key VARCHAR(100) NOT NULL,
            setting_value TEXT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (setting_key)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    $ensured = true;
}

function hris_ensure_audit_logs_table(PDO $pdo): void
{
    static $ensured = false;

    if ($ensured) {
        return;
    }

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS audit_logs (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            user_id INT UNSIGNED NULL,
            action VARCHAR(150) NOT NULL,
            ip_address VARCHAR(45) NULL,
            location VARCHAR(255) NULL,
            device VARCHAR(120) NULL,
            browser VARCHAR(120) NULL,
            os VARCHAR(120) NULL,
            actor_id INT UNSIGNED NULL,
            actor_name VARCHAR(255) NULL,
            actor_role VARCHAR(100) NULL,
            category VARCHAR(80) NULL,
            entity_type VARCHAR(100) NULL,
            entity_id VARCHAR(100) NULL,
            summary TEXT NULL,
            details_json LONGTEXT NULL,
            user_agent TEXT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            KEY idx_audit_logs_user_id (user_id),
            KEY idx_audit_logs_action (action),
            KEY idx_audit_logs_category (category),
            KEY idx_audit_logs_created_at (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    $columns = [
        'user_id' => 'INT UNSIGNED NULL AFTER id',
        'action' => 'VARCHAR(150) NOT NULL DEFAULT "" AFTER user_id',
        'ip_address' => 'VARCHAR(45) NULL AFTER action',
        'location' => 'VARCHAR(255) NULL AFTER ip_address',
        'device' => 'VARCHAR(120) NULL AFTER location',
        'browser' => 'VARCHAR(120) NULL AFTER device',
        'os' => 'VARCHAR(120) NULL AFTER browser',
        'actor_id' => 'INT UNSIGNED NULL AFTER os',
        'actor_name' => 'VARCHAR(255) NULL AFTER actor_id',
        'actor_role' => 'VARCHAR(100) NULL AFTER actor_name',
        'category' => 'VARCHAR(80) NULL AFTER actor_role',
        'entity_type' => 'VARCHAR(100) NULL AFTER category',
        'entity_id' => 'VARCHAR(100) NULL AFTER entity_type',
        'summary' => 'TEXT NULL AFTER entity_id',
        'details_json' => 'LONGTEXT NULL AFTER summary',
        'user_agent' => 'TEXT NULL AFTER details_json',
        'created_at' => 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER user_agent',
    ];

    foreach ($columns as $column => $definition) {
        if (!hris_database_column_exists($pdo, 'audit_logs', $column)) {
            $pdo->exec("ALTER TABLE audit_logs ADD COLUMN {$column} {$definition}");
        }
    }

    $ensured = true;
}

function hris_get_application_setting(PDO $pdo, string $key, string $default = ''): string
{
    hris_ensure_application_settings_table($pdo);

    $statement = $pdo->prepare(
        'SELECT setting_value
         FROM application_settings
         WHERE setting_key = :setting_key
         LIMIT 1'
    );
    $statement->execute([
        ':setting_key' => $key,
    ]);

    $value = $statement->fetchColumn();

    return $value === false ? $default : (string)$value;
}

function hris_get_boolean_application_setting(PDO $pdo, string $key, bool $default = false): bool
{
    $value = strtolower(trim(hris_get_application_setting($pdo, $key, $default ? '1' : '0')));

    return in_array($value, ['1', 'true', 'yes', 'on'], true);
}

function hris_get_integer_application_setting(PDO $pdo, string $key, int $default, int $minimum, int $maximum): int
{
    $value = hris_get_application_setting($pdo, $key, (string)$default);
    $number = filter_var($value, FILTER_VALIDATE_INT);

    if ($number === false) {
        return $default;
    }

    return max($minimum, min($maximum, (int)$number));
}

function hris_store_boolean_application_setting(PDO $pdo, string $key, mixed $value): void
{
    hris_ensure_application_settings_table($pdo);

    $normalized = filter_var($value, FILTER_VALIDATE_BOOLEAN, FILTER_NULL_ON_FAILURE);
    $settingValue = $normalized === null ? '0' : ($normalized ? '1' : '0');

    $statement = $pdo->prepare(
        'INSERT INTO application_settings (setting_key, setting_value)
         VALUES (:setting_key, :setting_value)
         ON DUPLICATE KEY UPDATE
            setting_value = VALUES(setting_value),
            updated_at = CURRENT_TIMESTAMP'
    );
    $statement->execute([
        ':setting_key' => $key,
        ':setting_value' => $settingValue,
    ]);
}

function hris_store_application_setting(PDO $pdo, string $key, string $value): void
{
    hris_ensure_application_settings_table($pdo);

    $statement = $pdo->prepare(
        'INSERT INTO application_settings (setting_key, setting_value)
         VALUES (:setting_key, :setting_value)
         ON DUPLICATE KEY UPDATE
            setting_value = VALUES(setting_value),
            updated_at = CURRENT_TIMESTAMP'
    );
    $statement->execute([
        ':setting_key' => $key,
        ':setting_value' => $value,
    ]);
}

function hris_store_integer_application_setting(PDO $pdo, string $key, int $value): void
{
    hris_store_application_setting($pdo, $key, (string)$value);
}

function hris_security_setting_definitions(): array
{
    return [
        'maximumPasswordLength' => [
            'key' => 'security_maximum_password_length',
            'default' => 64,
            'min' => 6,
            'max' => 256,
            'label' => 'Maximum password length',
        ],
        'passwordExpiryDays' => [
            'key' => 'security_password_expiry_days',
            'default' => 90,
            'min' => 0,
            'max' => 3650,
            'label' => 'Password expiry days',
        ],
        'sessionTimeoutMinutes' => [
            'key' => 'security_session_timeout_minutes',
            'default' => 30,
            'min' => 1,
            'max' => 1440,
            'label' => 'Session timeout minutes',
        ],
        'lockoutFailedAttempts' => [
            'key' => 'security_lockout_failed_attempts',
            'default' => 5,
            'min' => 1,
            'max' => 20,
            'label' => 'Lockout failed attempts',
        ],
        'lockoutDurationMinutes' => [
            'key' => 'security_lockout_duration_minutes',
            'default' => 15,
            'min' => 1,
            'max' => 1440,
            'label' => 'Lockout duration minutes',
        ],
    ];
}

function hris_security_settings(PDO $pdo): array
{
    $settings = [];

    foreach (hris_security_setting_definitions() as $name => $definition) {
        $settings[$name] = hris_get_integer_application_setting(
            $pdo,
            $definition['key'],
            $definition['default'],
            $definition['min'],
            $definition['max']
        );
    }

    return $settings;
}

function hris_normalize_security_settings_payload(array $body): array
{
    $settings = [];
    $errors = [];

    foreach (hris_security_setting_definitions() as $name => $definition) {
        $rawValue = $body[$name] ?? $definition['default'];
        $number = filter_var($rawValue, FILTER_VALIDATE_INT);

        if ($number === false) {
            $errors[] = $definition['label'] . ' must be a whole number.';
            continue;
        }

        $number = (int)$number;

        if ($number < $definition['min'] || $number > $definition['max']) {
            $errors[] = sprintf(
                '%s must be between %d and %d.',
                $definition['label'],
                $definition['min'],
                $definition['max']
            );
            continue;
        }

        $settings[$name] = $number;
    }

    return [
        'settings' => $settings,
        'errors' => $errors,
    ];
}

function hris_store_security_settings(PDO $pdo, array $settings): void
{
    $definitions = hris_security_setting_definitions();

    foreach ($settings as $name => $value) {
        if (!isset($definitions[$name])) {
            continue;
        }

        hris_store_integer_application_setting($pdo, $definitions[$name]['key'], (int)$value);
    }
}

function hris_password_length_error(PDO $pdo, string $password, int $minimumLength = 6): ?string
{
    $maximumLength = hris_security_settings($pdo)['maximumPasswordLength'];
    $length = strlen($password);

    if ($length < $minimumLength) {
        return 'Password must be at least ' . $minimumLength . ' characters.';
    }

    if ($length > $maximumLength) {
        return 'Password must not exceed ' . $maximumLength . ' characters.';
    }

    return null;
}

function hris_database_column_exists(PDO $pdo, string $table, string $column): bool
{
    $statement = $pdo->prepare(
        'SELECT COUNT(*)
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = :table_name
           AND COLUMN_NAME = :column_name'
    );
    $statement->execute([
        ':table_name' => $table,
        ':column_name' => $column,
    ]);

    return (int)$statement->fetchColumn() > 0;
}

function hris_ensure_organization_structure_columns(PDO $pdo): void
{
    static $ensured = false;

    if ($ensured) {
        return;
    }

    if (!hris_database_column_exists($pdo, 'divisions', 'description')) {
        $pdo->exec(
            'ALTER TABLE divisions
             ADD COLUMN description TEXT NULL AFTER name'
        );
    }

    if (!hris_database_column_exists($pdo, 'divisions', 'is_archived')) {
        $pdo->exec(
            'ALTER TABLE divisions
             ADD COLUMN is_archived TINYINT(1) NOT NULL DEFAULT 0 AFTER description'
        );
    }

    if (!hris_database_column_exists($pdo, 'designations', 'is_archived')) {
        $pdo->exec(
            'ALTER TABLE designations
             ADD COLUMN is_archived TINYINT(1) NOT NULL DEFAULT 0 AFTER name'
        );
    }

    $pdo->exec('UPDATE divisions SET is_archived = 0 WHERE is_archived IS NULL');
    $pdo->exec('UPDATE designations SET is_archived = 0 WHERE is_archived IS NULL');

    $ensured = true;
}

function hris_ensure_user_security_columns(PDO $pdo): void
{
    static $ensured = false;

    if ($ensured) {
        return;
    }

    if (!hris_database_column_exists($pdo, 'users', 'password_changed_at')) {
        $pdo->exec(
            'ALTER TABLE users
             ADD COLUMN password_changed_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP
             AFTER must_change_password'
        );
    }

    if (!hris_database_column_exists($pdo, 'users', 'failed_login_attempts')) {
        $pdo->exec(
            'ALTER TABLE users
             ADD COLUMN failed_login_attempts INT UNSIGNED NOT NULL DEFAULT 0
             AFTER password_changed_at'
        );
    }

    if (!hris_database_column_exists($pdo, 'users', 'locked_until')) {
        $pdo->exec(
            'ALTER TABLE users
             ADD COLUMN locked_until DATETIME NULL DEFAULT NULL
             AFTER failed_login_attempts'
        );
    }

    $pdo->exec('UPDATE users SET password_changed_at = CURRENT_TIMESTAMP WHERE password_changed_at IS NULL');

    $ensured = true;
}

function hris_datetime_timestamp(mixed $value): ?int
{
    $text = trim((string)($value ?? ''));

    if ($text === '') {
        return null;
    }

    $timestamp = strtotime($text);

    return $timestamp === false ? null : $timestamp;
}

function hris_password_has_expired(PDO $pdo, mixed $passwordChangedAt): bool
{
    $expiryDays = hris_security_settings($pdo)['passwordExpiryDays'];

    if ($expiryDays <= 0) {
        return false;
    }

    $changedAt = hris_datetime_timestamp($passwordChangedAt);

    if ($changedAt === null) {
        return false;
    }

    return $changedAt + ($expiryDays * 86400) < time();
}

require_once __DIR__ . '/audit_logs_helper.php';
