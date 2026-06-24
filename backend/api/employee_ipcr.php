<?php
declare(strict_types=1);

require_once __DIR__ . '/connection-pdo.php';

$sessionUser = require_session_user();

function employee_ipcr_text(mixed $value): string
{
    return trim((string)($value ?? ''));
}

function employee_ipcr_int(mixed $value): int
{
    return (int)($value ?? 0);
}

function employee_ipcr_nullable_text(mixed $value): ?string
{
    $text = employee_ipcr_text($value);
    return $text === '' ? null : $text;
}

function employee_ipcr_request_body(): array
{
    $contentType = strtolower((string)($_SERVER['CONTENT_TYPE'] ?? ''));

    if (strpos($contentType, 'multipart/form-data') === 0) {
        return $_POST;
    }

    return read_json_body();
}

function employee_ipcr_table_exists(PDO $pdo): bool
{
    $statement = $pdo->query("SHOW TABLES LIKE 'ipcr'");
    return $statement !== false && $statement->fetch() !== false;
}

function employee_ipcr_require_table(PDO $pdo): void
{
    if (!employee_ipcr_table_exists($pdo)) {
        json_response([
            'success' => false,
            'message' => 'Employee IPCR table is not installed. Import the ipcr table from backend/database/hris.sql first.',
        ], 503);
    }
}

function employee_ipcr_missing_columns(PDO $pdo): array
{
    $columns = $pdo->query('SHOW COLUMNS FROM ipcr')->fetchAll(PDO::FETCH_COLUMN);
    $availableColumns = array_flip(array_map('strtolower', $columns ?: []));
    $requiredColumns = [
        'ipcr_id',
        'employee_id',
        'period_from',
        'period_to',
        'output',
        'success_indicator',
        'actual_accomplishment',
        'remarks',
        'final_rating',
        'is_archived',
    ];

    return array_values(array_filter(
        $requiredColumns,
        static fn (string $column): bool => !isset($availableColumns[$column])
    ));
}

function employee_ipcr_require_schema(PDO $pdo): void
{
    employee_ipcr_require_table($pdo);

    $missingColumns = employee_ipcr_missing_columns($pdo);
    if ($missingColumns !== []) {
        json_response([
            'success' => false,
            'message' => 'Employee IPCR table is missing columns: ' . implode(', ', $missingColumns) . '. Import the latest ipcr table definition from backend/database/hris.sql.',
        ], 503);
    }
}

function employee_ipcr_column_exists(PDO $pdo, string $column): bool
{
    $statement = $pdo->query('SHOW COLUMNS FROM ipcr LIKE ' . $pdo->quote($column));
    return $statement !== false && $statement->fetch() !== false;
}

function employee_ipcr_column_definition(PDO $pdo, string $column): ?array
{
    $statement = $pdo->query('SHOW COLUMNS FROM ipcr LIKE ' . $pdo->quote($column));
    if ($statement === false) {
        return null;
    }

    $definition = $statement->fetch(PDO::FETCH_ASSOC);
    return is_array($definition) ? $definition : null;
}

function employee_ipcr_ensure_decimal_score_column(PDO $pdo, string $column, string $afterColumn): void
{
    if (!employee_ipcr_column_exists($pdo, $column)) {
        $pdo->exec("ALTER TABLE ipcr ADD COLUMN `{$column}` DECIMAL(5,2) NULL AFTER `{$afterColumn}`");
        return;
    }

    $definition = employee_ipcr_column_definition($pdo, $column);
    $type = strtolower((string)($definition['Type'] ?? ''));
    if ($type !== 'decimal(5,2)') {
        $pdo->exec("ALTER TABLE ipcr MODIFY COLUMN `{$column}` DECIMAL(5,2) NULL");
    }
}

function employee_ipcr_ensure_submission_columns(PDO $pdo): void
{
    employee_ipcr_ensure_decimal_score_column($pdo, 'q1_rating', 'final_rating');
    employee_ipcr_ensure_decimal_score_column($pdo, 'e2_rating', 'q1_rating');
    employee_ipcr_ensure_decimal_score_column($pdo, 't3_rating', 'e2_rating');
    employee_ipcr_ensure_decimal_score_column($pdo, 'a4_rating', 't3_rating');

    if (!employee_ipcr_column_exists($pdo, 'mode_of_verification_name')) {
        $pdo->exec('ALTER TABLE ipcr ADD COLUMN mode_of_verification_name VARCHAR(255) NULL AFTER remarks');
    }

    if (!employee_ipcr_column_exists($pdo, 'mode_of_verification_path')) {
        $pdo->exec('ALTER TABLE ipcr ADD COLUMN mode_of_verification_path VARCHAR(500) NULL AFTER mode_of_verification_name');
    }

    if (!employee_ipcr_column_exists($pdo, 'mode_of_verification_size')) {
        $pdo->exec('ALTER TABLE ipcr ADD COLUMN mode_of_verification_size INT UNSIGNED NULL AFTER mode_of_verification_path');
    }

    if (!employee_ipcr_column_exists($pdo, 'submitted_at')) {
        $pdo->exec('ALTER TABLE ipcr ADD COLUMN submitted_at DATETIME NULL AFTER mode_of_verification_size');
    }
}

function employee_ipcr_require_admin(array $sessionUser): void
{
    if (!in_array(hris_user_role_key($sessionUser), ['admin', 'hrhead', 'hrstaff'], true)) {
        json_response([
            'success' => false,
            'message' => 'Only administrators and HR users can manage Employee IPCR assignments.',
        ], 403);
    }
}

function employee_ipcr_can_manage_all(array $sessionUser): bool
{
    return in_array(hris_user_role_key($sessionUser), ['admin', 'hrhead', 'hrstaff'], true);
}

function employee_ipcr_session_employee_id(PDO $pdo, array $sessionUser): ?int
{
    return hris_session_employee_record_id($pdo, $sessionUser);
}

function employee_ipcr_date_or_null(mixed $value): ?string
{
    $text = employee_ipcr_text($value);
    if ($text === '') {
        return null;
    }

    $date = DateTimeImmutable::createFromFormat('Y-m-d', $text);
    return $date instanceof DateTimeImmutable && $date->format('Y-m-d') === $text ? $text : null;
}

function employee_ipcr_final_rating(mixed $value): ?string
{
    $text = employee_ipcr_text($value);
    if ($text === '') {
        return null;
    }

    if (!is_numeric($text)) {
        json_response([
            'success' => false,
            'message' => 'Final rating must be numeric.',
        ], 422);
    }

    $rating = round((float)$text, 2);
    if ($rating < 0 || $rating > 5) {
        json_response([
            'success' => false,
            'message' => 'Final rating must be from 0 to 5.',
        ], 422);
    }

    return number_format($rating, 2, '.', '');
}

function employee_ipcr_score(mixed $value, string $label): string
{
    $text = employee_ipcr_text($value);

    if ($text === '' || !is_numeric($text)) {
        json_response([
            'success' => false,
            'message' => $label . ' must be a number from 1.00 to 5.00.',
        ], 422);
    }

    $scoreValue = (float)$text;
    if ($scoreValue < 1 || $scoreValue > 5) {
        json_response([
            'success' => false,
            'message' => $label . ' must be a number from 1.00 to 5.00.',
        ], 422);
    }

    $score = round($scoreValue, 2);
    return number_format($score, 2, '.', '');
}

function employee_ipcr_average_score(array $scores): string
{
    $scoreValues = array_map(static fn (string $score): float => (float)$score, $scores);
    $average = array_sum($scoreValues) / count($scoreValues);
    return number_format(round($average, 2), 2, '.', '');
}

function employee_ipcr_employee_exists(PDO $pdo, int $employeeId): bool
{
    $statement = $pdo->prepare('SELECT COUNT(*) FROM employees WHERE id = :id AND is_archived = 0');
    $statement->execute([':id' => $employeeId]);
    return (int)$statement->fetchColumn() > 0;
}

function employee_ipcr_verification_upload(): ?array
{
    if (!isset($_FILES['verificationFile']) || !is_array($_FILES['verificationFile'])) {
        return null;
    }

    $file = $_FILES['verificationFile'];
    $error = (int)($file['error'] ?? UPLOAD_ERR_NO_FILE);

    if ($error === UPLOAD_ERR_NO_FILE) {
        return null;
    }

    return $file;
}

function store_employee_ipcr_verification(array $verificationUpload): array
{
    $error = (int)($verificationUpload['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($error !== UPLOAD_ERR_OK) {
        throw new RuntimeException('Unable to upload the Mode of Verification file.');
    }

    $originalName = employee_ipcr_text($verificationUpload['name'] ?? '');
    $temporaryFile = (string)($verificationUpload['tmp_name'] ?? '');
    $fileSize = (int)($verificationUpload['size'] ?? 0);
    $extension = strtolower(pathinfo($originalName, PATHINFO_EXTENSION));
    $allowedExtensions = ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv'];

    if ($originalName === '' || $temporaryFile === '') {
        throw new RuntimeException('Uploaded Mode of Verification file is invalid.');
    }

    if ($extension === '' || !in_array($extension, $allowedExtensions, true)) {
        throw new RuntimeException('Unsupported Mode of Verification file type.');
    }

    if ($fileSize <= 0) {
        throw new RuntimeException('Uploaded Mode of Verification file is empty.');
    }

    if ($fileSize > 10 * 1024 * 1024) {
        throw new RuntimeException('Mode of Verification file must be 10 MB or smaller.');
    }

    $uploadDirectory = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'ipcr-verifications';
    if (!is_dir($uploadDirectory) && !mkdir($uploadDirectory, 0775, true) && !is_dir($uploadDirectory)) {
        throw new RuntimeException('Unable to prepare the IPCR verification folder.');
    }

    $storedFileName = 'ipcr_' . date('Ymd_His') . '_' . bin2hex(random_bytes(8)) . '.' . $extension;
    $absolutePath = $uploadDirectory . DIRECTORY_SEPARATOR . $storedFileName;

    if (!move_uploaded_file($temporaryFile, $absolutePath)) {
        throw new RuntimeException('Unable to save the uploaded Mode of Verification file.');
    }

    return [
        'fileName' => $originalName,
        'filePath' => 'uploads/ipcr-verifications/' . rawurlencode($storedFileName),
        'fileSize' => $fileSize,
        'absolutePath' => $absolutePath,
    ];
}

function employee_ipcr_verification_absolute_path(?string $publicPath): ?string
{
    $path = employee_ipcr_text($publicPath);
    if ($path === '' || strpos($path, 'uploads/ipcr-verifications/') !== 0) {
        return null;
    }

    return dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'ipcr-verifications' . DIRECTORY_SEPARATOR . rawurldecode(basename($path));
}

function employee_ipcr_download_verification(PDO $pdo, array $sessionUser): void
{
    $ipcrId = employee_ipcr_int($_GET['ipcrId'] ?? $_GET['ipcr_id'] ?? 0);
    $record = $ipcrId > 0 ? employee_ipcr_find_accessible($pdo, $sessionUser, $ipcrId) : null;

    if ($record === null) {
        json_response([
            'success' => false,
            'message' => 'Employee IPCR record was not found.',
        ], 404);
    }

    $absolutePath = employee_ipcr_verification_absolute_path($record['mode_of_verification_path'] ?? null);
    if ($absolutePath === null || !is_file($absolutePath)) {
        json_response([
            'success' => false,
            'message' => 'Verification file was not found.',
        ], 404);
    }

    $fileName = basename(employee_ipcr_text($record['mode_of_verification_name'] ?? 'verification-file'));
    if ($fileName === '' || $fileName === '.' || $fileName === '..') {
        $fileName = basename($absolutePath);
    }

    $fileSize = filesize($absolutePath);
    $mimeType = 'application/octet-stream';
    if (function_exists('finfo_open')) {
        $fileInfo = finfo_open(FILEINFO_MIME_TYPE);
        if ($fileInfo !== false) {
            $detectedMimeType = finfo_file($fileInfo, $absolutePath);
            finfo_close($fileInfo);

            if (is_string($detectedMimeType) && $detectedMimeType !== '') {
                $mimeType = $detectedMimeType;
            }
        }
    }

    header('Content-Type: ' . $mimeType, true);
    header('Content-Disposition: attachment; filename="' . addcslashes($fileName, "\\\"") . '"', true);
    header('Content-Length: ' . (is_int($fileSize) ? $fileSize : 0), true);
    header('X-Content-Type-Options: nosniff', true);
    readfile($absolutePath);
    exit;
}

function employee_ipcr_list(PDO $pdo, array $sessionUser): void
{
    $where = 'e.is_archived = 0 AND i.is_archived = 0';
    $params = [];

    if (!employee_ipcr_can_manage_all($sessionUser)) {
        $employeeId = employee_ipcr_session_employee_id($pdo, $sessionUser);
        if ($employeeId === null) {
            json_response([
                'success' => true,
                'records' => [],
            ]);
        }

        $where .= ' AND i.employee_id = :employee_id';
        $params[':employee_id'] = $employeeId;
    }

    $statement = $pdo->prepare(
        'SELECT
            i.ipcr_id AS ipcrId,
            i.employee_id AS employeeRecordId,
            i.period_from AS periodFrom,
            i.period_to AS periodTo,
            i.output,
            i.success_indicator AS successIndicator,
            i.actual_accomplishment AS actualAccomplishment,
            i.remarks,
            i.q1_rating AS q1Rating,
            i.e2_rating AS e2Rating,
            i.t3_rating AS t3Rating,
            i.a4_rating AS a4Rating,
            i.mode_of_verification_name AS verificationFileName,
            i.mode_of_verification_path AS verificationFilePath,
            i.mode_of_verification_size AS verificationFileSize,
            i.submitted_at AS submittedAt,
            i.final_rating AS finalRating,
            e.employee_id AS employeeCode,
            TRIM(CONCAT(e.first_name, " ", COALESCE(e.middle_name, ""), " ", e.last_name)) AS employeeName,
            d.name AS division
         FROM ipcr i
         INNER JOIN employees e ON e.id = i.employee_id
         LEFT JOIN divisions d ON d.id = e.division_id
         WHERE ' . $where . '
         ORDER BY i.period_from DESC, i.ipcr_id DESC'
    );
    $statement->execute($params);
    $records = $statement->fetchAll();

    json_response([
        'success' => true,
        'records' => $records,
    ]);
}

function employee_ipcr_create(PDO $pdo, ?array $body = null): void
{
    $body = $body ?? read_json_body();
    $employeeId = employee_ipcr_int($body['employeeId'] ?? $body['employeeRecordId'] ?? 0);
    $periodFrom = employee_ipcr_date_or_null($body['periodFrom'] ?? $body['period_from'] ?? null);
    $periodTo = employee_ipcr_date_or_null($body['periodTo'] ?? $body['period_to'] ?? null);
    $output = employee_ipcr_nullable_text($body['output'] ?? null);
    $successIndicator = employee_ipcr_nullable_text($body['successIndicator'] ?? $body['success_indicator'] ?? null);
    $finalRating = null;

    $errors = [];
    if ($employeeId <= 0) {
        $errors[] = 'Employee is required.';
    } elseif (!employee_ipcr_employee_exists($pdo, $employeeId)) {
        $errors[] = 'Selected employee was not found.';
    }

    if ($periodFrom === null) {
        $errors[] = 'Period from is required.';
    }

    if ($periodTo === null) {
        $errors[] = 'Period to is required.';
    }

    if ($periodFrom !== null && $periodTo !== null && $periodTo < $periodFrom) {
        $errors[] = 'Period to must be on or after period from.';
    }

    if ($output === null) {
        $errors[] = 'Output is required.';
    }

    if ($successIndicator === null) {
        $errors[] = 'Success indicator is required.';
    }

    if ($errors !== []) {
        json_response([
            'success' => false,
            'message' => implode(' ', $errors),
        ], 422);
    }

    $statement = $pdo->prepare(
        'INSERT INTO ipcr (employee_id, period_from, period_to, output, success_indicator, final_rating)
         VALUES (:employee_id, :period_from, :period_to, :output, :success_indicator, :final_rating)'
    );
    $statement->execute([
        ':employee_id' => $employeeId,
        ':period_from' => $periodFrom,
        ':period_to' => $periodTo,
        ':output' => $output,
        ':success_indicator' => $successIndicator,
        ':final_rating' => $finalRating,
    ]);

    json_response([
        'success' => true,
        'message' => 'Employee IPCR created successfully.',
        'ipcrId' => (int)$pdo->lastInsertId(),
    ], 201);
}

function employee_ipcr_find(PDO $pdo, int $ipcrId): ?array
{
    $statement = $pdo->prepare('SELECT * FROM ipcr WHERE ipcr_id = :ipcr_id AND is_archived = 0 LIMIT 1');
    $statement->execute([':ipcr_id' => $ipcrId]);
    $row = $statement->fetch();

    return $row ?: null;
}

function employee_ipcr_find_accessible(PDO $pdo, array $sessionUser, int $ipcrId): ?array
{
    $row = employee_ipcr_find($pdo, $ipcrId);
    if ($row === null) {
        return null;
    }

    if (employee_ipcr_can_manage_all($sessionUser)) {
        return $row;
    }

    $employeeId = employee_ipcr_session_employee_id($pdo, $sessionUser);
    return $employeeId !== null && (int)($row['employee_id'] ?? 0) === $employeeId ? $row : null;
}

function employee_ipcr_update(PDO $pdo, array $body): void
{
    $ipcrId = employee_ipcr_int($body['ipcrId'] ?? $body['ipcr_id'] ?? 0);
    if ($ipcrId <= 0 || employee_ipcr_find($pdo, $ipcrId) === null) {
        json_response([
            'success' => false,
            'message' => 'Employee IPCR record was not found.',
        ], 404);
    }

    $employeeId = employee_ipcr_int($body['employeeId'] ?? $body['employeeRecordId'] ?? 0);
    $periodFrom = employee_ipcr_date_or_null($body['periodFrom'] ?? $body['period_from'] ?? null);
    $periodTo = employee_ipcr_date_or_null($body['periodTo'] ?? $body['period_to'] ?? null);
    $output = employee_ipcr_nullable_text($body['output'] ?? null);
    $successIndicator = employee_ipcr_nullable_text($body['successIndicator'] ?? $body['success_indicator'] ?? null);

    $errors = [];
    if ($employeeId <= 0) {
        $errors[] = 'Employee is required.';
    } elseif (!employee_ipcr_employee_exists($pdo, $employeeId)) {
        $errors[] = 'Selected employee was not found.';
    }
    if ($periodFrom === null) {
        $errors[] = 'Period from is required.';
    }
    if ($periodTo === null) {
        $errors[] = 'Period to is required.';
    }
    if ($periodFrom !== null && $periodTo !== null && $periodTo < $periodFrom) {
        $errors[] = 'Period to must be on or after period from.';
    }
    if ($output === null) {
        $errors[] = 'Output is required.';
    }
    if ($successIndicator === null) {
        $errors[] = 'Success indicator is required.';
    }

    if ($errors !== []) {
        json_response([
            'success' => false,
            'message' => implode(' ', $errors),
        ], 422);
    }

    $statement = $pdo->prepare(
        'UPDATE ipcr
         SET employee_id = :employee_id,
             period_from = :period_from,
             period_to = :period_to,
             output = :output,
             success_indicator = :success_indicator
         WHERE ipcr_id = :ipcr_id
           AND is_archived = 0'
    );
    $statement->execute([
        ':employee_id' => $employeeId,
        ':period_from' => $periodFrom,
        ':period_to' => $periodTo,
        ':output' => $output,
        ':success_indicator' => $successIndicator,
        ':ipcr_id' => $ipcrId,
    ]);

    json_response([
        'success' => true,
        'message' => 'Employee IPCR updated successfully.',
    ]);
}

function employee_ipcr_update_progress(PDO $pdo, array $body, array $sessionUser): void
{
    $ipcrId = employee_ipcr_int($body['ipcrId'] ?? $body['ipcr_id'] ?? 0);
    if ($ipcrId <= 0 || employee_ipcr_find_accessible($pdo, $sessionUser, $ipcrId) === null) {
        json_response([
            'success' => false,
            'message' => 'Employee IPCR record was not found.',
        ], 404);
    }

    $actualAccomplishment = employee_ipcr_nullable_text($body['actualAccomplishment'] ?? $body['actual_accomplishment'] ?? null);
    $remarks = employee_ipcr_nullable_text($body['remarks'] ?? null);

    $statement = $pdo->prepare(
        'UPDATE ipcr
         SET actual_accomplishment = :actual_accomplishment,
             remarks = :remarks
         WHERE ipcr_id = :ipcr_id
           AND is_archived = 0'
    );
    $statement->execute([
        ':actual_accomplishment' => $actualAccomplishment,
        ':remarks' => $remarks,
        ':ipcr_id' => $ipcrId,
    ]);

    json_response([
        'success' => true,
        'message' => 'Employee IPCR updated successfully.',
    ]);
}

function employee_ipcr_submit(PDO $pdo, array $body, array $sessionUser, ?array $verificationUpload): void
{
    $ipcrId = employee_ipcr_int($body['ipcrId'] ?? $body['ipcr_id'] ?? 0);
    $existingRecord = $ipcrId > 0 ? employee_ipcr_find_accessible($pdo, $sessionUser, $ipcrId) : null;

    if ($existingRecord === null) {
        json_response([
            'success' => false,
            'message' => 'Employee IPCR record was not found.',
        ], 404);
    }

    $actualAccomplishment = employee_ipcr_nullable_text($body['actualAccomplishment'] ?? $body['actual_accomplishment'] ?? null);
    if ($actualAccomplishment === null) {
        json_response([
            'success' => false,
            'message' => 'Actual accomplishment is required.',
        ], 422);
    }

    $remarks = employee_ipcr_nullable_text($body['remarks'] ?? null);
    $q1Rating = employee_ipcr_score($body['q1'] ?? $body['q1Rating'] ?? $body['q1_rating'] ?? null, 'Q1');
    $e2Rating = employee_ipcr_score($body['e2'] ?? $body['e2Rating'] ?? $body['e2_rating'] ?? null, 'E2');
    $t3Rating = employee_ipcr_score($body['t3'] ?? $body['t3Rating'] ?? $body['t3_rating'] ?? null, 'T3');
    $a4Rating = employee_ipcr_average_score([$q1Rating, $e2Rating, $t3Rating]);

    $verificationName = $existingRecord['mode_of_verification_name'] ?? null;
    $verificationPath = $existingRecord['mode_of_verification_path'] ?? null;
    $verificationSize = $existingRecord['mode_of_verification_size'] ?? null;
    $storedVerification = null;

    if ($verificationUpload !== null) {
        try {
            $storedVerification = store_employee_ipcr_verification($verificationUpload);
        } catch (RuntimeException $exception) {
            json_response([
                'success' => false,
                'message' => $exception->getMessage(),
            ], 422);
        }

        $verificationName = $storedVerification['fileName'];
        $verificationPath = $storedVerification['filePath'];
        $verificationSize = $storedVerification['fileSize'];
    }

    try {
        $statement = $pdo->prepare(
            'UPDATE ipcr
             SET actual_accomplishment = :actual_accomplishment,
                 q1_rating = :q1_rating,
                 e2_rating = :e2_rating,
                 t3_rating = :t3_rating,
                 a4_rating = :a4_rating,
                 final_rating = :final_rating,
                 remarks = :remarks,
                 mode_of_verification_name = :mode_of_verification_name,
                 mode_of_verification_path = :mode_of_verification_path,
                 mode_of_verification_size = :mode_of_verification_size,
                 submitted_at = NOW()
             WHERE ipcr_id = :ipcr_id
               AND is_archived = 0'
        );
        $statement->execute([
            ':actual_accomplishment' => $actualAccomplishment,
            ':q1_rating' => $q1Rating,
            ':e2_rating' => $e2Rating,
            ':t3_rating' => $t3Rating,
            ':a4_rating' => $a4Rating,
            ':final_rating' => $a4Rating,
            ':remarks' => $remarks,
            ':mode_of_verification_name' => $verificationName,
            ':mode_of_verification_path' => $verificationPath,
            ':mode_of_verification_size' => $verificationSize,
            ':ipcr_id' => $ipcrId,
        ]);
    } catch (Throwable $exception) {
        if (is_array($storedVerification) && is_file((string)$storedVerification['absolutePath'])) {
            @unlink((string)$storedVerification['absolutePath']);
        }

        throw $exception;
    }

    if (is_array($storedVerification)) {
        $previousPath = employee_ipcr_verification_absolute_path($existingRecord['mode_of_verification_path'] ?? null);
        if ($previousPath !== null && is_file($previousPath)) {
            @unlink($previousPath);
        }
    }

    json_response([
        'success' => true,
        'message' => 'Employee IPCR submitted successfully.',
    ]);
}

function employee_ipcr_rate(PDO $pdo, array $body, array $sessionUser): void
{
    $ipcrId = employee_ipcr_int($body['ipcrId'] ?? $body['ipcr_id'] ?? 0);
    if ($ipcrId <= 0 || employee_ipcr_find_accessible($pdo, $sessionUser, $ipcrId) === null) {
        json_response([
            'success' => false,
            'message' => 'Employee IPCR record was not found.',
        ], 404);
    }

    $finalRating = employee_ipcr_final_rating($body['finalRating'] ?? $body['final_rating'] ?? null);
    if ($finalRating === null) {
        json_response([
            'success' => false,
            'message' => 'Final rating is required.',
        ], 422);
    }

    $statement = $pdo->prepare(
        'UPDATE ipcr
         SET final_rating = :final_rating
         WHERE ipcr_id = :ipcr_id
           AND is_archived = 0'
    );
    $statement->execute([
        ':final_rating' => $finalRating,
        ':ipcr_id' => $ipcrId,
    ]);

    json_response([
        'success' => true,
        'message' => 'Employee IPCR rated successfully.',
    ]);
}

function employee_ipcr_archive(PDO $pdo, array $body, array $sessionUser): void
{
    $ipcrId = employee_ipcr_int($body['ipcrId'] ?? $body['ipcr_id'] ?? 0);
    if ($ipcrId <= 0 || employee_ipcr_find_accessible($pdo, $sessionUser, $ipcrId) === null) {
        json_response([
            'success' => false,
            'message' => 'Employee IPCR record was not found.',
        ], 404);
    }

    $statement = $pdo->prepare('UPDATE ipcr SET is_archived = 1 WHERE ipcr_id = :ipcr_id');
    $statement->execute([':ipcr_id' => $ipcrId]);

    json_response([
        'success' => true,
        'message' => 'Employee IPCR archived successfully.',
    ]);
}

employee_ipcr_require_schema($pdo);
employee_ipcr_ensure_submission_columns($pdo);

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        $action = employee_ipcr_text($_GET['action'] ?? '');
        if ($action === 'downloadVerification') {
            employee_ipcr_download_verification($pdo, $sessionUser);
        }

        employee_ipcr_list($pdo, $sessionUser);
    }

    if ($method === 'POST') {
        $body = employee_ipcr_request_body();
        $action = employee_ipcr_text($body['action'] ?? '');

        if ($action === 'submit') {
            employee_ipcr_submit($pdo, $body, $sessionUser, employee_ipcr_verification_upload());
        }

        employee_ipcr_require_admin($sessionUser);
        employee_ipcr_create($pdo, $body);
    }

    if ($method === 'PUT') {
        $body = read_json_body();
        $action = employee_ipcr_text($body['action'] ?? 'update');

        if ($action === 'rate') {
            employee_ipcr_rate($pdo, $body, $sessionUser);
        }

        if ($action === 'progress') {
            employee_ipcr_update_progress($pdo, $body, $sessionUser);
        }

        employee_ipcr_require_admin($sessionUser);
        employee_ipcr_update($pdo, $body);
    }

    if ($method === 'DELETE') {
        employee_ipcr_archive($pdo, read_json_body(), $sessionUser);
    }

    json_response([
        'success' => false,
        'message' => 'Method not allowed.',
    ], 405);
} catch (Throwable $exception) {
    error_log('Employee IPCR API error: ' . $exception->getMessage());
    json_response([
        'success' => false,
        'message' => 'Unable to process Employee IPCR request.',
    ], 500);
}
