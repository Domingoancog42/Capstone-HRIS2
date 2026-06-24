<?php
declare(strict_types=1);

require_once __DIR__ . '/connection-pdo.php';

$sessionUser = require_session_user();

function opcr_template_text(mixed $value): string
{
    return trim((string)($value ?? ''));
}

function opcr_template_office_division_text(mixed $value): string
{
    if (!is_array($value)) {
        return opcr_template_text($value);
    }

    $divisions = [];
    foreach ($value as $division) {
        $divisionText = opcr_template_text($division);

        if ($divisionText !== '' && !in_array($divisionText, $divisions, true)) {
            $divisions[] = $divisionText;
        }
    }

    return implode("\n", $divisions);
}

function opcr_template_category_from_office_division(string $officeDivision): string
{
    $parts = preg_split('/\r?\n/', $officeDivision) ?: [];
    $category = opcr_template_text($parts[0] ?? $officeDivision);

    return substr($category !== '' ? $category : $officeDivision, 0, 150);
}

function opcr_template_require_admin(array $sessionUser): void
{
    if (!in_array(hris_user_role_key($sessionUser), ['admin', 'hrhead', 'hrstaff'], true)) {
        json_response([
            'success' => false,
            'message' => 'Only administrators and HR users can manage OPCR templates.',
        ], 403);
    }
}

function opcr_template_ensure_table(PDO $pdo): void
{
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS opcr_templates (
            template_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            template_name VARCHAR(150) NOT NULL,
            category VARCHAR(150) NOT NULL,
            office_division TEXT NOT NULL,
            year_semester VARCHAR(100) NOT NULL DEFAULT "",
            template_status VARCHAR(50) NOT NULL DEFAULT "Active",
            output TEXT NOT NULL,
            success_indicator TEXT NOT NULL,
            budget DECIMAL(12,2) NULL,
            is_archived TINYINT(1) NOT NULL DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (template_id),
            KEY idx_opcr_templates_name (template_name),
            KEY idx_opcr_templates_category (category),
            KEY idx_opcr_templates_is_archived (is_archived)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    opcr_template_ensure_text_column($pdo, 'office_division', 'AFTER category');
    opcr_template_ensure_column($pdo, 'year_semester', 'VARCHAR(100) NOT NULL DEFAULT "" AFTER office_division');
    opcr_template_ensure_column($pdo, 'template_status', 'VARCHAR(50) NOT NULL DEFAULT "Active" AFTER year_semester');
    opcr_template_ensure_column($pdo, 'budget', 'DECIMAL(12,2) NULL AFTER success_indicator');
}

function opcr_template_column_exists(PDO $pdo, string $column): bool
{
    $statement = $pdo->query('SHOW COLUMNS FROM opcr_templates LIKE ' . $pdo->quote($column));
    return $statement !== false && $statement->fetch() !== false;
}

function opcr_template_ensure_column(PDO $pdo, string $column, string $definition): void
{
    if (!opcr_template_column_exists($pdo, $column)) {
        $pdo->exec("ALTER TABLE opcr_templates ADD COLUMN {$column} {$definition}");
    }
}

function opcr_template_ensure_text_column(PDO $pdo, string $column, string $placement): void
{
    if (!opcr_template_column_exists($pdo, $column)) {
        $pdo->exec("ALTER TABLE opcr_templates ADD COLUMN {$column} TEXT NULL {$placement}");
        $pdo->exec("UPDATE opcr_templates SET {$column} = '' WHERE {$column} IS NULL");
        $pdo->exec("ALTER TABLE opcr_templates MODIFY COLUMN {$column} TEXT NOT NULL");
        return;
    }

    $statement = $pdo->query('SHOW COLUMNS FROM opcr_templates LIKE ' . $pdo->quote($column));
    $columnDefinition = $statement !== false ? $statement->fetch() : null;
    $columnType = strtolower((string)($columnDefinition['Type'] ?? ''));
    $columnNull = strtoupper((string)($columnDefinition['Null'] ?? ''));

    if (strpos($columnType, 'text') === false || $columnNull === 'YES') {
        $pdo->exec("UPDATE opcr_templates SET {$column} = '' WHERE {$column} IS NULL");
        $pdo->exec("ALTER TABLE opcr_templates MODIFY COLUMN {$column} TEXT NOT NULL");
    }
}

function opcr_template_list(PDO $pdo): void
{
    $statement = $pdo->query(
        'SELECT
            template_id AS templateId,
            template_name AS templateName,
            category,
            office_division AS officeDivision,
            year_semester AS yearSemester,
            template_status AS status,
            output,
            success_indicator AS successIndicator,
            budget,
            is_archived AS isArchived,
            created_at AS createdAt,
            updated_at AS updatedAt
         FROM opcr_templates
         WHERE is_archived = 0
         ORDER BY category ASC, template_id DESC'
    );

    json_response([
        'success' => true,
        'templates' => $statement->fetchAll(),
    ]);
}

function opcr_template_validated_payload(array $body): array
{
    $templateName = opcr_template_text($body['templateName'] ?? $body['template_name'] ?? '');
    $officeDivision = opcr_template_office_division_text($body['officeDivision'] ?? $body['office_division'] ?? $body['category'] ?? '');
    $yearSemester = opcr_template_text($body['yearSemester'] ?? $body['year_semester'] ?? '');
    $status = opcr_template_text($body['status'] ?? $body['template_status'] ?? '');
    $output = opcr_template_text($body['output'] ?? '');
    $successIndicator = opcr_template_text($body['successIndicator'] ?? $body['success_indicator'] ?? '');
    $budgetText = opcr_template_text($body['budget'] ?? '');

    $errors = [];
    if ($templateName === '') {
        $errors[] = 'Template name is required.';
    }
    if ($officeDivision === '') {
        $errors[] = 'Office/Division is required.';
    }
    if ($yearSemester === '') {
        $errors[] = 'Year/Semester is required.';
    }
    if ($status === '') {
        $errors[] = 'Status is required.';
    }
    if ($output === '') {
        $errors[] = 'Program/Output is required.';
    }
    if ($successIndicator === '') {
        $errors[] = 'Success indicator is required.';
    }
    if ($budgetText !== '' && (!is_numeric($budgetText) || (float)$budgetText < 0)) {
        $errors[] = 'Budget must be a valid amount.';
    }

    if ($errors !== []) {
        json_response([
            'success' => false,
            'message' => implode(' ', $errors),
        ], 422);
    }

    return [
        'templateName' => $templateName,
        'category' => opcr_template_category_from_office_division($officeDivision),
        'officeDivision' => $officeDivision,
        'yearSemester' => $yearSemester,
        'status' => $status,
        'output' => $output,
        'successIndicator' => $successIndicator,
        'budget' => $budgetText === '' ? null : number_format((float)$budgetText, 2, '.', ''),
    ];
}

function opcr_template_create(PDO $pdo): void
{
    $payload = opcr_template_validated_payload(read_json_body());

    $statement = $pdo->prepare(
        'INSERT INTO opcr_templates (
            template_name,
            category,
            office_division,
            year_semester,
            template_status,
            output,
            success_indicator,
            budget
         )
         VALUES (
            :template_name,
            :category,
            :office_division,
            :year_semester,
            :template_status,
            :output,
            :success_indicator,
            :budget
         )'
    );
    $statement->execute([
        ':template_name' => $payload['templateName'],
        ':category' => $payload['category'],
        ':office_division' => $payload['officeDivision'],
        ':year_semester' => $payload['yearSemester'],
        ':template_status' => $payload['status'],
        ':output' => $payload['output'],
        ':success_indicator' => $payload['successIndicator'],
        ':budget' => $payload['budget'],
    ]);

    json_response([
        'success' => true,
        'message' => 'OPCR template saved successfully.',
        'templateId' => (int)$pdo->lastInsertId(),
    ], 201);
}

function opcr_template_find(PDO $pdo, int $templateId): ?array
{
    $statement = $pdo->prepare('SELECT * FROM opcr_templates WHERE template_id = :template_id AND is_archived = 0 LIMIT 1');
    $statement->execute([':template_id' => $templateId]);
    $row = $statement->fetch();

    return $row ?: null;
}

function opcr_template_update(PDO $pdo): void
{
    $body = read_json_body();
    $templateId = (int)($body['templateId'] ?? $body['template_id'] ?? 0);

    if ($templateId <= 0 || opcr_template_find($pdo, $templateId) === null) {
        json_response([
            'success' => false,
            'message' => 'OPCR template was not found.',
        ], 404);
    }

    $payload = opcr_template_validated_payload($body);
    $statement = $pdo->prepare(
        'UPDATE opcr_templates
         SET template_name = :template_name,
             category = :category,
             office_division = :office_division,
             year_semester = :year_semester,
             template_status = :template_status,
             output = :output,
             success_indicator = :success_indicator,
             budget = :budget
         WHERE template_id = :template_id
           AND is_archived = 0'
    );
    $statement->execute([
        ':template_name' => $payload['templateName'],
        ':category' => $payload['category'],
        ':office_division' => $payload['officeDivision'],
        ':year_semester' => $payload['yearSemester'],
        ':template_status' => $payload['status'],
        ':output' => $payload['output'],
        ':success_indicator' => $payload['successIndicator'],
        ':budget' => $payload['budget'],
        ':template_id' => $templateId,
    ]);

    json_response([
        'success' => true,
        'message' => 'OPCR template updated successfully.',
    ]);
}

opcr_template_require_admin($sessionUser);
opcr_template_ensure_table($pdo);

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        opcr_template_list($pdo);
    }

    if ($method === 'POST') {
        opcr_template_create($pdo);
    }

    if ($method === 'PUT') {
        opcr_template_update($pdo);
    }

    json_response([
        'success' => false,
        'message' => 'Method not allowed.',
    ], 405);
} catch (Throwable $exception) {
    error_log('OPCR template API error: ' . $exception->getMessage());
    json_response([
        'success' => false,
        'message' => 'Unable to process OPCR template request.',
    ], 500);
}
