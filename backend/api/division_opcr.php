<?php
declare(strict_types=1);

require_once __DIR__ . '/connection-pdo.php';

$sessionUser = require_session_user();

function division_opcr_text(mixed $value): string
{
    return trim((string)($value ?? ''));
}

function division_opcr_int(mixed $value): int
{
    return (int)($value ?? 0);
}

function division_opcr_nullable_text(mixed $value): ?string
{
    $text = division_opcr_text($value);
    return $text === '' ? null : $text;
}

function division_opcr_request_body(): array
{
    $contentType = strtolower((string)($_SERVER['CONTENT_TYPE'] ?? ''));

    if (strpos($contentType, 'multipart/form-data') === 0) {
        return $_POST;
    }

    return read_json_body();
}

function division_opcr_can_manage_all(array $sessionUser): bool
{
    return in_array(hris_user_role_key($sessionUser), ['admin', 'hrhead', 'hrstaff'], true);
}

function division_opcr_can_submit_own(array $sessionUser): bool
{
    return in_array(hris_user_role_key($sessionUser), ['hrhead', 'regionaldirector', 'chief'], true);
}

function division_opcr_require_manager(array $sessionUser): void
{
    if (!division_opcr_can_manage_all($sessionUser)) {
        json_response([
            'success' => false,
            'message' => 'Only administrators and HR users can manage Division OPCR assignments.',
        ], 403);
    }
}

function division_opcr_require_access(array $sessionUser): void
{
    if (!division_opcr_can_manage_all($sessionUser) && !division_opcr_can_submit_own($sessionUser)) {
        json_response([
            'success' => false,
            'message' => 'You do not have access to OPCR records.',
        ], 403);
    }
}

function division_opcr_table_exists(PDO $pdo, string $table): bool
{
    $statement = $pdo->query('SHOW TABLES LIKE ' . $pdo->quote($table));
    return $statement !== false && $statement->fetch() !== false;
}

function division_opcr_column_exists(PDO $pdo, string $column): bool
{
    $statement = $pdo->query('SHOW COLUMNS FROM division_opcr_assignments LIKE ' . $pdo->quote($column));
    return $statement !== false && $statement->fetch() !== false;
}

function division_opcr_ensure_column(PDO $pdo, string $column, string $definition): void
{
    if (!division_opcr_column_exists($pdo, $column)) {
        $pdo->exec("ALTER TABLE division_opcr_assignments ADD COLUMN {$column} {$definition}");
    }
}

function division_opcr_ensure_table(PDO $pdo): void
{
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS division_opcr_assignments (
            assignment_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            opcr_no VARCHAR(50) NOT NULL,
            template_id INT UNSIGNED NOT NULL,
            employee_id INT UNSIGNED NULL,
            division VARCHAR(150) NOT NULL,
            period VARCHAR(100) NOT NULL,
            semester VARCHAR(50) NOT NULL,
            prepared_by VARCHAR(150) NOT NULL,
            budget DECIMAL(12,2) NULL,
            remarks TEXT NULL,
            actual_accomplishment TEXT NULL,
            assignment_status VARCHAR(50) NOT NULL DEFAULT "Assigned",
            approved_by VARCHAR(150) NULL,
            final_rating DECIMAL(5,2) NULL,
            q1_rating DECIMAL(5,2) NULL,
            e2_rating DECIMAL(5,2) NULL,
            t3_rating DECIMAL(5,2) NULL,
            a4_rating DECIMAL(5,2) NULL,
            mode_of_verification_name VARCHAR(255) NULL,
            mode_of_verification_path VARCHAR(500) NULL,
            mode_of_verification_size INT UNSIGNED NULL,
            submitted_at DATETIME NULL,
            is_archived TINYINT(1) NOT NULL DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (assignment_id),
            UNIQUE KEY uq_division_opcr_no (opcr_no),
            KEY idx_division_opcr_template (template_id),
            KEY idx_division_opcr_employee (employee_id),
            KEY idx_division_opcr_division (division),
            KEY idx_division_opcr_status (assignment_status),
            KEY idx_division_opcr_archived (is_archived)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    division_opcr_ensure_column($pdo, 'employee_id', 'INT UNSIGNED NULL AFTER template_id');
    division_opcr_ensure_column($pdo, 'actual_accomplishment', 'TEXT NULL AFTER remarks');
    division_opcr_ensure_column($pdo, 'q1_rating', 'DECIMAL(5,2) NULL AFTER final_rating');
    division_opcr_ensure_column($pdo, 'e2_rating', 'DECIMAL(5,2) NULL AFTER q1_rating');
    division_opcr_ensure_column($pdo, 't3_rating', 'DECIMAL(5,2) NULL AFTER e2_rating');
    division_opcr_ensure_column($pdo, 'a4_rating', 'DECIMAL(5,2) NULL AFTER t3_rating');
    division_opcr_ensure_column($pdo, 'mode_of_verification_name', 'VARCHAR(255) NULL AFTER a4_rating');
    division_opcr_ensure_column($pdo, 'mode_of_verification_path', 'VARCHAR(500) NULL AFTER mode_of_verification_name');
    division_opcr_ensure_column($pdo, 'mode_of_verification_size', 'INT UNSIGNED NULL AFTER mode_of_verification_path');
    division_opcr_ensure_column($pdo, 'submitted_at', 'DATETIME NULL AFTER mode_of_verification_size');
}

function division_opcr_template_exists(PDO $pdo, int $templateId): bool
{
    if (!division_opcr_table_exists($pdo, 'opcr_templates')) {
        return false;
    }

    $statement = $pdo->prepare('SELECT COUNT(*) FROM opcr_templates WHERE template_id = :template_id AND is_archived = 0');
    $statement->execute([':template_id' => $templateId]);
    return (int)$statement->fetchColumn() > 0;
}

function division_opcr_division_exists(PDO $pdo, string $division): bool
{
    $statement = $pdo->prepare('SELECT COUNT(*) FROM divisions WHERE name = :division');
    $statement->execute([':division' => $division]);
    return (int)$statement->fetchColumn() > 0;
}

function division_opcr_employee(PDO $pdo, int $employeeId): ?array
{
    $statement = $pdo->prepare(
        'SELECT
            e.id,
            e.employee_id AS employeeCode,
            TRIM(CONCAT(e.first_name, " ", COALESCE(e.middle_name, ""), " ", e.last_name)) AS employeeName,
            e.email,
            d.name AS division,
            r.name AS role
         FROM employees e
         LEFT JOIN divisions d ON d.id = e.division_id
         LEFT JOIN users u
            ON u.email COLLATE utf8mb4_unicode_ci = e.email
           AND u.is_archived = 0
         LEFT JOIN roles r ON r.id = u.role_id
         WHERE e.id = :id
           AND e.is_archived = 0
         LIMIT 1'
    );
    $statement->execute([':id' => $employeeId]);
    $employee = $statement->fetch();

    return $employee ?: null;
}

function division_opcr_employee_has_target_role(array $employee): bool
{
    return in_array(hris_normalize_role($employee['role'] ?? ''), ['regionaldirector', 'hrhead', 'chief'], true);
}

function division_opcr_budget(mixed $value): ?string
{
    $text = division_opcr_text($value);

    if ($text === '') {
        return null;
    }

    if (!is_numeric($text) || (float)$text < 0) {
        json_response([
            'success' => false,
            'message' => 'Budget must be a valid amount.',
        ], 422);
    }

    return number_format((float)$text, 2, '.', '');
}

function division_opcr_score(mixed $value, string $label): string
{
    $text = division_opcr_text($value);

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

    return number_format(round($scoreValue, 2), 2, '.', '');
}

function division_opcr_average_score(array $scores): string
{
    $scoreValues = array_map(static fn (string $score): float => (float)$score, $scores);
    $average = array_sum($scoreValues) / count($scoreValues);
    return number_format(round($average, 2), 2, '.', '');
}

function division_opcr_verification_upload(): ?array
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

function store_division_opcr_verification(array $verificationUpload): array
{
    $error = (int)($verificationUpload['error'] ?? UPLOAD_ERR_NO_FILE);
    if ($error !== UPLOAD_ERR_OK) {
        throw new RuntimeException('Unable to upload the Mode of Verification file.');
    }

    $originalName = division_opcr_text($verificationUpload['name'] ?? '');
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

    $uploadDirectory = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'opcr-verifications';
    if (!is_dir($uploadDirectory) && !mkdir($uploadDirectory, 0775, true) && !is_dir($uploadDirectory)) {
        throw new RuntimeException('Unable to prepare the OPCR verification folder.');
    }

    $storedFileName = 'opcr_' . date('Ymd_His') . '_' . bin2hex(random_bytes(8)) . '.' . $extension;
    $absolutePath = $uploadDirectory . DIRECTORY_SEPARATOR . $storedFileName;

    if (!move_uploaded_file($temporaryFile, $absolutePath)) {
        throw new RuntimeException('Unable to save the uploaded Mode of Verification file.');
    }

    return [
        'fileName' => $originalName,
        'filePath' => 'uploads/opcr-verifications/' . rawurlencode($storedFileName),
        'fileSize' => $fileSize,
        'absolutePath' => $absolutePath,
    ];
}

function division_opcr_verification_absolute_path(?string $publicPath): ?string
{
    $path = division_opcr_text($publicPath);
    if ($path === '' || strpos($path, 'uploads/opcr-verifications/') !== 0) {
        return null;
    }

    return dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'opcr-verifications' . DIRECTORY_SEPARATOR . rawurldecode(basename($path));
}

function division_opcr_generate_no(PDO $pdo, string $period): string
{
    $year = date('Y');
    if (preg_match('/\b(19|20)\d{2}\b/', $period, $matches) === 1) {
        $year = $matches[0];
    }

    $prefix = 'OPCR-' . $year . '-';
    $statement = $pdo->prepare('SELECT COUNT(*) FROM division_opcr_assignments WHERE opcr_no LIKE :prefix');
    $statement->execute([':prefix' => $prefix . '%']);
    $nextNumber = (int)$statement->fetchColumn() + 1;

    return $prefix . str_pad((string)$nextNumber, 4, '0', STR_PAD_LEFT);
}

function division_opcr_list(PDO $pdo, array $sessionUser, string $scope = ''): void
{
    division_opcr_require_access($sessionUser);

    $where = 'assignment.is_archived = 0';
    $params = [];
    $roleCanManageAll = division_opcr_can_manage_all($sessionUser);

    if (!$roleCanManageAll || strtolower($scope) === 'mine') {
        $employeeId = hris_session_employee_record_id($pdo, $sessionUser);
        if ($employeeId === null) {
            json_response([
                'success' => true,
                'assignments' => [],
            ]);
        }

        $where .= ' AND assignment.employee_id = :employee_id';
        $params[':employee_id'] = $employeeId;
    }

    $statement = $pdo->prepare(
        'SELECT
            assignment.assignment_id AS assignmentId,
            assignment.opcr_no AS opcrNo,
            assignment.template_id AS templateId,
            template.template_name AS templateName,
            template.output,
            template.success_indicator AS successIndicator,
            assignment.employee_id AS employeeRecordId,
            e.employee_id AS employeeCode,
            TRIM(CONCAT(e.first_name, " ", COALESCE(e.middle_name, ""), " ", e.last_name)) AS employeeName,
            assignment.division,
            d.name AS employeeDivision,
            assignment.period,
            assignment.semester,
            assignment.prepared_by AS preparedBy,
            assignment.budget,
            assignment.remarks,
            assignment.actual_accomplishment AS actualAccomplishment,
            assignment.assignment_status AS status,
            assignment.approved_by AS approvedBy,
            assignment.final_rating AS finalRating,
            assignment.q1_rating AS q1Rating,
            assignment.e2_rating AS e2Rating,
            assignment.t3_rating AS t3Rating,
            assignment.a4_rating AS a4Rating,
            assignment.mode_of_verification_name AS verificationFileName,
            assignment.mode_of_verification_path AS verificationFilePath,
            assignment.mode_of_verification_size AS verificationFileSize,
            assignment.submitted_at AS submittedAt,
            assignment.created_at AS createdAt,
            assignment.updated_at AS updatedAt
         FROM division_opcr_assignments assignment
         LEFT JOIN opcr_templates template
            ON template.template_id = assignment.template_id
         LEFT JOIN employees e
            ON e.id = assignment.employee_id
           AND e.is_archived = 0
         LEFT JOIN divisions d
            ON d.id = e.division_id
         WHERE ' . $where . '
         ORDER BY assignment.assignment_id DESC'
    );
    $statement->execute($params);

    json_response([
        'success' => true,
        'assignments' => $statement->fetchAll(),
    ]);
}

function division_opcr_validated_payload(PDO $pdo, array $body): array
{
    $templateId = (int)($body['templateId'] ?? $body['template_id'] ?? 0);
    $employeeId = (int)($body['employeeId'] ?? $body['employeeRecordId'] ?? $body['employee_id'] ?? 0);
    $employee = $employeeId > 0 ? division_opcr_employee($pdo, $employeeId) : null;
    $division = division_opcr_text($body['division'] ?? '');
    $period = division_opcr_text($body['period'] ?? '');
    $semester = division_opcr_text($body['semester'] ?? '');
    $preparedBy = division_opcr_text($body['preparedBy'] ?? $body['prepared_by'] ?? '');
    $budget = division_opcr_budget($body['budget'] ?? '');
    $remarks = division_opcr_nullable_text($body['remarks'] ?? '');

    if ($division === '' && $employee !== null) {
        $division = division_opcr_text($employee['division'] ?? '');
    }

    $errors = [];
    if ($templateId <= 0 || !division_opcr_template_exists($pdo, $templateId)) {
        $errors[] = 'Select OPCR Template is required.';
    }
    if ($employeeId <= 0) {
        $errors[] = 'Employee is required.';
    } elseif ($employee === null) {
        $errors[] = 'Selected employee was not found.';
    } elseif (!division_opcr_employee_has_target_role($employee)) {
        $errors[] = 'Select a Regional Director, HR Head, or Chief employee.';
    }
    if ($division === '') {
        $errors[] = 'Division is required.';
    } elseif (!division_opcr_division_exists($pdo, $division)) {
        $errors[] = 'Selected division was not found.';
    }
    if ($period === '') {
        $errors[] = 'Period is required.';
    }
    if ($semester === '') {
        $errors[] = 'Semester is required.';
    }
    if ($preparedBy === '') {
        $errors[] = 'Prepared By is required.';
    }

    if ($errors !== []) {
        json_response([
            'success' => false,
            'message' => implode(' ', $errors),
        ], 422);
    }

    return [
        'templateId' => $templateId,
        'employeeId' => $employeeId,
        'division' => $division,
        'period' => $period,
        'semester' => $semester,
        'preparedBy' => $preparedBy,
        'budget' => $budget,
        'remarks' => $remarks,
    ];
}

function division_opcr_create(PDO $pdo): void
{
    $payload = division_opcr_validated_payload($pdo, read_json_body());
    $opcrNo = division_opcr_generate_no($pdo, $payload['period']);

    $statement = $pdo->prepare(
        'INSERT INTO division_opcr_assignments (
            opcr_no,
            template_id,
            employee_id,
            division,
            period,
            semester,
            prepared_by,
            budget,
            remarks,
            assignment_status
         )
         VALUES (
            :opcr_no,
            :template_id,
            :employee_id,
            :division,
            :period,
            :semester,
            :prepared_by,
            :budget,
            :remarks,
            "Assigned"
         )'
    );
    $statement->execute([
        ':opcr_no' => $opcrNo,
        ':template_id' => $payload['templateId'],
        ':employee_id' => $payload['employeeId'],
        ':division' => $payload['division'],
        ':period' => $payload['period'],
        ':semester' => $payload['semester'],
        ':prepared_by' => $payload['preparedBy'],
        ':budget' => $payload['budget'],
        ':remarks' => $payload['remarks'],
    ]);

    json_response([
        'success' => true,
        'message' => 'Division OPCR created successfully.',
        'assignmentId' => (int)$pdo->lastInsertId(),
        'opcrNo' => $opcrNo,
    ], 201);
}

function division_opcr_update_assignment(PDO $pdo, array $body): void
{
    $assignmentId = division_opcr_int($body['assignmentId'] ?? $body['assignment_id'] ?? 0);
    if ($assignmentId <= 0 || division_opcr_find($pdo, $assignmentId) === null) {
        json_response([
            'success' => false,
            'message' => 'OPCR record was not found.',
        ], 404);
    }

    $payload = division_opcr_validated_payload($pdo, $body);

    $statement = $pdo->prepare(
        'UPDATE division_opcr_assignments
         SET template_id = :template_id,
             employee_id = :employee_id,
             division = :division,
             period = :period,
             semester = :semester,
             prepared_by = :prepared_by,
             budget = :budget,
             remarks = :remarks
         WHERE assignment_id = :assignment_id
           AND is_archived = 0'
    );
    $statement->execute([
        ':template_id' => $payload['templateId'],
        ':employee_id' => $payload['employeeId'],
        ':division' => $payload['division'],
        ':period' => $payload['period'],
        ':semester' => $payload['semester'],
        ':prepared_by' => $payload['preparedBy'],
        ':budget' => $payload['budget'],
        ':remarks' => $payload['remarks'],
        ':assignment_id' => $assignmentId,
    ]);

    json_response([
        'success' => true,
        'message' => 'Division OPCR updated successfully.',
    ]);
}

function division_opcr_find(PDO $pdo, int $assignmentId): ?array
{
    $statement = $pdo->prepare('SELECT * FROM division_opcr_assignments WHERE assignment_id = :assignment_id AND is_archived = 0 LIMIT 1');
    $statement->execute([':assignment_id' => $assignmentId]);
    $row = $statement->fetch();

    return $row ?: null;
}

function division_opcr_find_accessible(PDO $pdo, array $sessionUser, int $assignmentId): ?array
{
    $row = division_opcr_find($pdo, $assignmentId);
    if ($row === null) {
        return null;
    }

    if (division_opcr_can_manage_all($sessionUser)) {
        return $row;
    }

    if (!division_opcr_can_submit_own($sessionUser)) {
        return null;
    }

    $employeeId = hris_session_employee_record_id($pdo, $sessionUser);
    return $employeeId !== null && (int)($row['employee_id'] ?? 0) === $employeeId ? $row : null;
}

function division_opcr_update_progress(PDO $pdo, array $body, array $sessionUser): void
{
    $assignmentId = division_opcr_int($body['assignmentId'] ?? $body['assignment_id'] ?? 0);
    if ($assignmentId <= 0 || division_opcr_find_accessible($pdo, $sessionUser, $assignmentId) === null) {
        json_response([
            'success' => false,
            'message' => 'OPCR record was not found.',
        ], 404);
    }

    $actualAccomplishment = division_opcr_nullable_text($body['actualAccomplishment'] ?? $body['actual_accomplishment'] ?? null);
    $remarks = division_opcr_nullable_text($body['remarks'] ?? null);

    $statement = $pdo->prepare(
        'UPDATE division_opcr_assignments
         SET actual_accomplishment = :actual_accomplishment,
             remarks = :remarks
         WHERE assignment_id = :assignment_id
           AND is_archived = 0'
    );
    $statement->execute([
        ':actual_accomplishment' => $actualAccomplishment,
        ':remarks' => $remarks,
        ':assignment_id' => $assignmentId,
    ]);

    json_response([
        'success' => true,
        'message' => 'OPCR updated successfully.',
    ]);
}

function division_opcr_submit(PDO $pdo, array $body, array $sessionUser, ?array $verificationUpload): void
{
    $assignmentId = division_opcr_int($body['assignmentId'] ?? $body['assignment_id'] ?? 0);
    $existingRecord = $assignmentId > 0 ? division_opcr_find_accessible($pdo, $sessionUser, $assignmentId) : null;

    if ($existingRecord === null) {
        json_response([
            'success' => false,
            'message' => 'OPCR record was not found.',
        ], 404);
    }

    $actualAccomplishment = division_opcr_nullable_text($body['actualAccomplishment'] ?? $body['actual_accomplishment'] ?? null);
    if ($actualAccomplishment === null) {
        json_response([
            'success' => false,
            'message' => 'Actual accomplishment is required.',
        ], 422);
    }

    $remarks = division_opcr_nullable_text($body['remarks'] ?? null);
    $q1Rating = division_opcr_score($body['q1'] ?? $body['q1Rating'] ?? $body['q1_rating'] ?? null, 'Q1');
    $e2Rating = division_opcr_score($body['e2'] ?? $body['e2Rating'] ?? $body['e2_rating'] ?? null, 'E2');
    $t3Rating = division_opcr_score($body['t3'] ?? $body['t3Rating'] ?? $body['t3_rating'] ?? null, 'T3');
    $a4Rating = division_opcr_average_score([$q1Rating, $e2Rating, $t3Rating]);

    $verificationName = $existingRecord['mode_of_verification_name'] ?? null;
    $verificationPath = $existingRecord['mode_of_verification_path'] ?? null;
    $verificationSize = $existingRecord['mode_of_verification_size'] ?? null;
    $storedVerification = null;

    if ($verificationUpload !== null) {
        try {
            $storedVerification = store_division_opcr_verification($verificationUpload);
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
            'UPDATE division_opcr_assignments
             SET actual_accomplishment = :actual_accomplishment,
                 q1_rating = :q1_rating,
                 e2_rating = :e2_rating,
                 t3_rating = :t3_rating,
                 a4_rating = :a4_rating,
                 final_rating = :final_rating,
                 remarks = :remarks,
                 assignment_status = "Submitted",
                 mode_of_verification_name = :mode_of_verification_name,
                 mode_of_verification_path = :mode_of_verification_path,
                 mode_of_verification_size = :mode_of_verification_size,
                 submitted_at = NOW()
             WHERE assignment_id = :assignment_id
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
            ':assignment_id' => $assignmentId,
        ]);
    } catch (Throwable $exception) {
        if (is_array($storedVerification) && is_file((string)$storedVerification['absolutePath'])) {
            @unlink((string)$storedVerification['absolutePath']);
        }

        throw $exception;
    }

    if (is_array($storedVerification)) {
        $previousPath = division_opcr_verification_absolute_path($existingRecord['mode_of_verification_path'] ?? null);
        if ($previousPath !== null && is_file($previousPath)) {
            @unlink($previousPath);
        }
    }

    json_response([
        'success' => true,
        'message' => 'OPCR submitted successfully.',
    ]);
}

function division_opcr_archive(PDO $pdo, array $body, array $sessionUser): void
{
    $assignmentId = division_opcr_int($body['assignmentId'] ?? $body['assignment_id'] ?? 0);
    if ($assignmentId <= 0 || division_opcr_find_accessible($pdo, $sessionUser, $assignmentId) === null) {
        json_response([
            'success' => false,
            'message' => 'OPCR record was not found.',
        ], 404);
    }

    $statement = $pdo->prepare('UPDATE division_opcr_assignments SET is_archived = 1 WHERE assignment_id = :assignment_id');
    $statement->execute([':assignment_id' => $assignmentId]);

    json_response([
        'success' => true,
        'message' => 'OPCR archived successfully.',
    ]);
}

division_opcr_ensure_table($pdo);

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        division_opcr_list($pdo, $sessionUser, division_opcr_text($_GET['scope'] ?? ''));
    }

    if ($method === 'POST') {
        $body = division_opcr_request_body();
        $action = division_opcr_text($body['action'] ?? '');

        if ($action === 'submit') {
            division_opcr_submit($pdo, $body, $sessionUser, division_opcr_verification_upload());
        }

        division_opcr_require_manager($sessionUser);
        division_opcr_create($pdo);
    }

    if ($method === 'PUT') {
        $body = division_opcr_request_body();
        $action = division_opcr_text($body['action'] ?? 'progress');

        if ($action === 'update') {
            division_opcr_require_manager($sessionUser);
            division_opcr_update_assignment($pdo, $body);
        }

        if ($action === 'progress') {
            division_opcr_update_progress($pdo, $body, $sessionUser);
        }

        json_response([
            'success' => false,
            'message' => 'Unsupported OPCR update action.',
        ], 422);
    }

    if ($method === 'DELETE') {
        division_opcr_archive($pdo, read_json_body(), $sessionUser);
    }

    json_response([
        'success' => false,
        'message' => 'Method not allowed.',
    ], 405);
} catch (Throwable $exception) {
    error_log('Division OPCR API error: ' . $exception->getMessage());
    json_response([
        'success' => false,
        'message' => 'Unable to process Division OPCR request.',
    ], 500);
}
