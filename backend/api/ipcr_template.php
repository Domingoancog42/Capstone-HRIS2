<?php
declare(strict_types=1);

require_once __DIR__ . '/connection-pdo.php';

$sessionUser = require_session_user();

function ipcr_template_text(mixed $value): string
{
    return trim((string)($value ?? ''));
}

function ipcr_template_table_exists(PDO $pdo): bool
{
    $statement = $pdo->query("SHOW TABLES LIKE 'ipcr_templates'");
    return $statement !== false && $statement->fetch() !== false;
}

function ipcr_template_require_table(PDO $pdo): void
{
    if (!ipcr_template_table_exists($pdo)) {
        json_response([
            'success' => false,
            'message' => 'IPCR template table is not installed. Import the ipcr_templates table from backend/database/hris.sql first.',
        ], 503);
    }
}

function ipcr_template_missing_columns(PDO $pdo): array
{
    $columns = $pdo->query('SHOW COLUMNS FROM ipcr_templates')->fetchAll(PDO::FETCH_COLUMN);
    $availableColumns = array_flip(array_map('strtolower', $columns ?: []));
    $requiredColumns = [
        'template_id',
        'template_name',
        'category',
        'output',
        'success_indicator',
        'is_archived',
        'created_at',
        'updated_at',
    ];

    return array_values(array_filter(
        $requiredColumns,
        static fn (string $column): bool => !isset($availableColumns[$column])
    ));
}

function ipcr_template_require_schema(PDO $pdo): void
{
    ipcr_template_require_table($pdo);

    $missingColumns = ipcr_template_missing_columns($pdo);
    if ($missingColumns !== []) {
        json_response([
            'success' => false,
            'message' => 'IPCR template table is missing columns: ' . implode(', ', $missingColumns) . '. Import the latest ipcr_templates table definition from backend/database/hris.sql.',
        ], 503);
    }
}

function ipcr_template_require_admin(array $sessionUser): void
{
    if (!in_array(hris_user_role_key($sessionUser), ['admin', 'hrhead', 'hrstaff'], true)) {
        json_response([
            'success' => false,
            'message' => 'Only administrators and HR users can manage IPCR templates.',
        ], 403);
    }
}

function ipcr_template_list(PDO $pdo): void
{
    $statement = $pdo->query(
        'SELECT
            template_id AS templateId,
            template_name AS templateName,
            category,
            output,
            success_indicator AS successIndicator,
            is_archived AS isArchived,
            created_at AS createdAt,
            updated_at AS updatedAt
         FROM ipcr_templates
         WHERE is_archived = 0
         ORDER BY category ASC, template_id DESC'
    );

    json_response([
        'success' => true,
        'templates' => $statement->fetchAll(),
    ]);
}

function ipcr_template_validated_payload(array $body): array
{
    $templateName = ipcr_template_text($body['templateName'] ?? $body['template_name'] ?? '');
    $category = ipcr_template_text($body['category'] ?? '');
    $output = ipcr_template_text($body['output'] ?? '');
    $successIndicator = ipcr_template_text($body['successIndicator'] ?? $body['success_indicator'] ?? '');

    $errors = [];
    if ($templateName === '') {
        $errors[] = 'Template name is required.';
    }
    if ($category === '') {
        $errors[] = 'Category is required.';
    }
    if ($output === '') {
        $errors[] = 'Output is required.';
    }
    if ($successIndicator === '') {
        $errors[] = 'Success indicator is required.';
    }

    if ($errors !== []) {
        json_response([
            'success' => false,
            'message' => implode(' ', $errors),
        ], 422);
    }

    return [
        'templateName' => $templateName,
        'category' => $category,
        'output' => $output,
        'successIndicator' => $successIndicator,
    ];
}

function ipcr_template_create(PDO $pdo): void
{
    $payload = ipcr_template_validated_payload(read_json_body());

    $statement = $pdo->prepare(
        'INSERT INTO ipcr_templates (template_name, category, output, success_indicator)
         VALUES (:template_name, :category, :output, :success_indicator)'
    );
    $statement->execute([
        ':template_name' => $payload['templateName'],
        ':category' => $payload['category'],
        ':output' => $payload['output'],
        ':success_indicator' => $payload['successIndicator'],
    ]);

    json_response([
        'success' => true,
        'message' => 'IPCR template saved successfully.',
        'templateId' => (int)$pdo->lastInsertId(),
    ], 201);
}

function ipcr_template_find(PDO $pdo, int $templateId): ?array
{
    $statement = $pdo->prepare('SELECT * FROM ipcr_templates WHERE template_id = :template_id AND is_archived = 0 LIMIT 1');
    $statement->execute([':template_id' => $templateId]);
    $row = $statement->fetch();

    return $row ?: null;
}

function ipcr_template_update(PDO $pdo): void
{
    $body = read_json_body();
    $templateId = (int)($body['templateId'] ?? $body['template_id'] ?? 0);

    if ($templateId <= 0 || ipcr_template_find($pdo, $templateId) === null) {
        json_response([
            'success' => false,
            'message' => 'IPCR template was not found.',
        ], 404);
    }

    $payload = ipcr_template_validated_payload($body);
    $statement = $pdo->prepare(
        'UPDATE ipcr_templates
         SET template_name = :template_name,
             category = :category,
             output = :output,
             success_indicator = :success_indicator
         WHERE template_id = :template_id
           AND is_archived = 0'
    );
    $statement->execute([
        ':template_name' => $payload['templateName'],
        ':category' => $payload['category'],
        ':output' => $payload['output'],
        ':success_indicator' => $payload['successIndicator'],
        ':template_id' => $templateId,
    ]);

    json_response([
        'success' => true,
        'message' => 'IPCR template updated successfully.',
    ]);
}

ipcr_template_require_admin($sessionUser);
ipcr_template_require_schema($pdo);

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        ipcr_template_list($pdo);
    }

    if ($method === 'POST') {
        ipcr_template_create($pdo);
    }

    if ($method === 'PUT') {
        ipcr_template_update($pdo);
    }

    json_response([
        'success' => false,
        'message' => 'Method not allowed.',
    ], 405);
} catch (Throwable $exception) {
    error_log('IPCR template API error: ' . $exception->getMessage());
    json_response([
        'success' => false,
        'message' => 'Unable to process IPCR template request.',
    ], 500);
}
