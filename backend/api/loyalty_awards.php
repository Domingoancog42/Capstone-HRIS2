<?php
declare(strict_types=1);

require_once __DIR__ . '/connection-pdo.php';

$sessionUser = require_session_user();

if (!in_array(hris_user_role_key($sessionUser), ['admin', 'hrhead', 'hrstaff'], true)) {
    json_response([
        'success' => false,
        'message' => 'Only administrators and HR users can manage loyalty awards.',
    ], 403);
}

date_default_timezone_set('Asia/Manila');

const LOYALTY_THRESHOLD_SETTING_KEY = 'loyalty_upcoming_threshold_months';

function loyalty_text(mixed $value): string
{
    return trim((string)($value ?? ''));
}

function loyalty_milestones(): array
{
    return [3, 5, 10, 15, 20, 25, 30, 35, 40];
}

function loyalty_award_level(int $years): string
{
    return $years . '-Year Loyalty Award';
}

function loyalty_status_label(string $status): string
{
    return match (strtolower($status)) {
        'pending_approval' => 'Eligible',
        'awarded' => 'Awarded',
        'rejected' => 'Rejected',
        default => 'Not Eligible',
    };
}

function loyalty_status_token(string $label): string
{
    $normalized = strtolower(str_replace([' ', '-'], '_', trim($label)));

    return match ($normalized) {
        'pending', 'pendingapproval', 'pending_approval' => 'eligible',
        'award', 'awarded' => 'awarded',
        'reject', 'rejected' => 'rejected',
        default => $normalized,
    };
}

function loyalty_date(?string $value): ?DateTimeImmutable
{
    $value = loyalty_text($value);
    if ($value === '') {
        return null;
    }

    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value, new DateTimeZone('Asia/Manila'));

    return $date && $date->format('Y-m-d') === $value ? $date : null;
}

function loyalty_months_until(DateTimeImmutable $start, DateTimeImmutable $end): int
{
    if ($end <= $start) {
        return 0;
    }

    $diff = $start->diff($end);

    return ($diff->y * 12) + $diff->m + ($diff->d > 0 ? 1 : 0);
}

function loyalty_service_summary(?string $dateHired, DateTimeImmutable $today): array
{
    $hiredAt = loyalty_date($dateHired);

    if ($hiredAt === null) {
        return [
            'hireDate' => null,
            'years' => 0,
            'months' => 0,
            'totalMonths' => 0,
            'label' => 'Date hired missing',
        ];
    }

    if ($hiredAt > $today) {
        return [
            'hireDate' => $hiredAt,
            'years' => 0,
            'months' => 0,
            'totalMonths' => 0,
            'label' => 'Starts ' . $hiredAt->format('Y-m-d'),
        ];
    }

    $diff = $hiredAt->diff($today);
    $totalMonths = ($diff->y * 12) + $diff->m;
    $label = $diff->y . ' yr' . ($diff->y === 1 ? '' : 's');

    if ($diff->m > 0) {
        $label .= ' ' . $diff->m . ' mo' . ($diff->m === 1 ? '' : 's');
    }

    return [
        'hireDate' => $hiredAt,
        'years' => $diff->y,
        'months' => $diff->m,
        'totalMonths' => $totalMonths,
        'label' => $label,
    ];
}

function loyalty_ensure_schema(PDO $pdo): void
{
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS loyalty_awards (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            employee_id INT UNSIGNED NOT NULL,
            milestone_years INT UNSIGNED NOT NULL,
            award_level VARCHAR(120) NOT NULL,
            status VARCHAR(40) NOT NULL DEFAULT "awarded",
            submitted_by_user_id INT UNSIGNED NULL,
            submitted_at DATETIME NULL,
            approved_by_user_id INT UNSIGNED NULL,
            approved_at DATETIME NULL,
            rejected_by_user_id INT UNSIGNED NULL,
            rejected_at DATETIME NULL,
            rejection_reason TEXT NULL,
            awarded_at DATE NULL,
            certificate_number VARCHAR(80) NULL,
            certificate_generated_at DATETIME NULL,
            remarks TEXT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uq_loyalty_awards_employee_milestone (employee_id, milestone_years),
            KEY idx_loyalty_awards_employee_id (employee_id),
            KEY idx_loyalty_awards_status (status),
            KEY idx_loyalty_awards_milestone_years (milestone_years),
            KEY idx_loyalty_awards_awarded_at (awarded_at),
            CONSTRAINT fk_loyalty_awards_employee
                FOREIGN KEY (employee_id) REFERENCES employees(id),
            CONSTRAINT fk_loyalty_awards_submitted_by
                FOREIGN KEY (submitted_by_user_id) REFERENCES users(id)
                ON DELETE SET NULL,
            CONSTRAINT fk_loyalty_awards_approved_by
                FOREIGN KEY (approved_by_user_id) REFERENCES users(id)
                ON DELETE SET NULL,
            CONSTRAINT fk_loyalty_awards_rejected_by
                FOREIGN KEY (rejected_by_user_id) REFERENCES users(id)
                ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS loyalty_award_history (
            id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            loyalty_award_id INT UNSIGNED NULL,
            employee_id INT UNSIGNED NOT NULL,
            action VARCHAR(80) NOT NULL,
            from_status VARCHAR(40) NULL,
            to_status VARCHAR(40) NULL,
            summary TEXT NULL,
            details_json LONGTEXT NULL,
            actor_user_id INT UNSIGNED NULL,
            actor_name VARCHAR(255) NULL,
            actor_role VARCHAR(100) NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            KEY idx_loyalty_award_history_award_id (loyalty_award_id),
            KEY idx_loyalty_award_history_employee_id (employee_id),
            KEY idx_loyalty_award_history_action (action),
            KEY idx_loyalty_award_history_created_at (created_at),
            CONSTRAINT fk_loyalty_award_history_award
                FOREIGN KEY (loyalty_award_id) REFERENCES loyalty_awards(id)
                ON DELETE SET NULL,
            CONSTRAINT fk_loyalty_award_history_employee
                FOREIGN KEY (employee_id) REFERENCES employees(id),
            CONSTRAINT fk_loyalty_award_history_actor
                FOREIGN KEY (actor_user_id) REFERENCES users(id)
                ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    if (hris_get_application_setting($pdo, LOYALTY_THRESHOLD_SETTING_KEY, '') === '') {
        hris_store_integer_application_setting($pdo, LOYALTY_THRESHOLD_SETTING_KEY, 6);
    }
}

function loyalty_threshold_months(PDO $pdo): int
{
    return hris_get_integer_application_setting($pdo, LOYALTY_THRESHOLD_SETTING_KEY, 6, 1, 24);
}

function loyalty_actor_name(array $user): string
{
    return loyalty_text($user['full_name'] ?? '') !== ''
        ? loyalty_text($user['full_name'])
        : loyalty_text($user['username'] ?? 'Administrator');
}

function loyalty_add_history(
    PDO $pdo,
    ?int $awardId,
    int $employeeId,
    string $action,
    ?string $fromStatus,
    ?string $toStatus,
    string $summary,
    array $details,
    array $user
): void {
    $statement = $pdo->prepare(
        'INSERT INTO loyalty_award_history
            (loyalty_award_id, employee_id, action, from_status, to_status, summary, details_json,
             actor_user_id, actor_name, actor_role)
         VALUES
            (:loyalty_award_id, :employee_id, :action, :from_status, :to_status, :summary, :details_json,
             :actor_user_id, :actor_name, :actor_role)'
    );

    $statement->execute([
        ':loyalty_award_id' => $awardId,
        ':employee_id' => $employeeId,
        ':action' => $action,
        ':from_status' => $fromStatus,
        ':to_status' => $toStatus,
        ':summary' => $summary,
        ':details_json' => json_encode($details, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) ?: '{}',
        ':actor_user_id' => (int)($user['id'] ?? 0) ?: null,
        ':actor_name' => loyalty_actor_name($user),
        ':actor_role' => loyalty_text($user['role'] ?? 'Administrator'),
    ]);
}

function loyalty_write_audit(PDO $pdo, array $user, string $action, string $summary, array $details = []): void
{
    try {
        write_auth_audit($pdo, $user, $action, $summary, [
            'category' => 'loyalty_awards',
            ...$details,
        ]);
    } catch (Throwable $exception) {
        // Award workflows should continue even if the optional audit write fails.
    }
}

function loyalty_fetch_employees(PDO $pdo): array
{
    $statement = $pdo->query(
        'SELECT
            e.id,
            e.employee_id AS employeeId,
            TRIM(CONCAT(e.first_name, " ", COALESCE(e.middle_name, ""), " ", e.last_name)) AS employeeName,
            e.first_name AS firstName,
            e.middle_name AS middleName,
            e.last_name AS lastName,
            e.email,
            e.date_hired AS dateHired,
            e.status AS employmentStatus,
            d.name AS division,
            d.id AS divisionId,
            des.name AS position
         FROM employees e
         LEFT JOIN divisions d ON d.id = e.division_id
         LEFT JOIN designations des ON des.id = e.designation_id
         WHERE e.is_archived = 0
         ORDER BY employeeName ASC'
    );

    return $statement->fetchAll();
}

function loyalty_fetch_awards(PDO $pdo): array
{
    $statement = $pdo->query(
        'SELECT
            la.id,
            la.employee_id AS employeeRecordId,
            la.milestone_years AS milestoneYears,
            la.award_level AS awardLevel,
            la.status,
            la.submitted_at AS submittedAt,
            la.approved_at AS approvedAt,
            la.rejected_at AS rejectedAt,
            la.rejection_reason AS rejectionReason,
            la.awarded_at AS awardedAt,
            la.certificate_number AS certificateNumber,
            la.certificate_generated_at AS certificateGeneratedAt,
            la.remarks,
            la.created_at AS createdAt,
            la.updated_at AS updatedAt
         FROM loyalty_awards la
         ORDER BY la.milestone_years DESC, la.updated_at DESC'
    );

    $awards = [];
    foreach ($statement->fetchAll() as $row) {
        $employeeId = (int)$row['employeeRecordId'];
        $milestone = (int)$row['milestoneYears'];
        $awards[$employeeId][$milestone] = [
            ...$row,
            'id' => (int)$row['id'],
            'employeeRecordId' => $employeeId,
            'milestoneYears' => $milestone,
            'status' => loyalty_status_token($row['status']),
            'statusLabel' => loyalty_status_label($row['status']),
        ];
    }

    return $awards;
}

function loyalty_employee_record(array $employee, array $employeeAwards, int $thresholdMonths, DateTimeImmutable $today): array
{
    $service = loyalty_service_summary($employee['dateHired'] ?? null, $today);
    $hireDate = $service['hireDate'];
    $milestones = loyalty_milestones();
    $reachedMilestones = [];
    $nextMilestone = null;
    $nextMilestoneDate = null;
    $monthsUntilNext = null;

    if ($hireDate instanceof DateTimeImmutable) {
        foreach ($milestones as $milestone) {
            $milestoneDate = $hireDate->modify('+' . $milestone . ' years');

            if ($milestoneDate <= $today) {
                $reachedMilestones[] = $milestone;
                continue;
            }

            if ($nextMilestone === null) {
                $nextMilestone = $milestone;
                $nextMilestoneDate = $milestoneDate;
                $monthsUntilNext = loyalty_months_until($today, $milestoneDate);
            }
        }
    }

    $eligibleMilestone = null;
    $latestAwarded = null;

    foreach (array_reverse($reachedMilestones) as $milestone) {
        $award = $employeeAwards[$milestone] ?? null;
        $awardStatus = loyalty_status_token($award['status'] ?? '');

        if ($awardStatus === 'awarded' && $latestAwarded === null) {
            $latestAwarded = $award;
        }

        if ($awardStatus !== 'awarded' && $eligibleMilestone === null) {
            $eligibleMilestone = $milestone;
        }
    }

    $status = 'Not Eligible';
    $statusKey = 'not_eligible';
    $award = null;
    $milestoneForAction = $nextMilestone;
    if ($eligibleMilestone !== null) {
        $status = 'Eligible';
        $statusKey = 'eligible';
        $award = $employeeAwards[$eligibleMilestone] ?? null;
        $milestoneForAction = $eligibleMilestone;
    } elseif ($latestAwarded !== null) {
        $status = 'Awarded';
        $statusKey = 'awarded';
        $award = $latestAwarded;
        $milestoneForAction = (int)$latestAwarded['milestoneYears'];
    } elseif ($nextMilestone !== null && $monthsUntilNext !== null && $monthsUntilNext <= $thresholdMonths) {
        $status = 'Upcoming';
        $statusKey = 'upcoming';
        $milestoneForAction = $nextMilestone;
    }

    $displayNextMilestone = $nextMilestone !== null
        ? $nextMilestone . ' Years'
        : ($milestoneForAction !== null ? $milestoneForAction . ' Years' : 'Completed all milestones');

    if (!$hireDate instanceof DateTimeImmutable) {
        $displayNextMilestone = 'Date hired missing';
    }

    if ($statusKey === 'eligible' && $milestoneForAction !== null) {
        $displayNextMilestone = $milestoneForAction . ' Years';
    }

    $awardLevel = $milestoneForAction !== null ? loyalty_award_level((int)$milestoneForAction) : 'N/A';

    return [
        'id' => (int)$employee['id'],
        'employeeRecordId' => (int)$employee['id'],
        'employeeId' => $employee['employeeId'] ?? '',
        'employeeName' => $employee['employeeName'] ?? '',
        'division' => $employee['division'] ?? 'Unassigned',
        'divisionId' => $employee['divisionId'] !== null ? (int)$employee['divisionId'] : null,
        'position' => $employee['position'] ?? '',
        'dateHired' => $employee['dateHired'] ?? null,
        'yearsOfService' => $service['label'],
        'yearsOfServiceValue' => round(((int)$service['totalMonths']) / 12, 2),
        'serviceYears' => (int)$service['years'],
        'serviceMonths' => (int)$service['months'],
        'serviceTotalMonths' => (int)$service['totalMonths'],
        'nextMilestone' => $displayNextMilestone,
        'nextMilestoneYears' => $nextMilestone,
        'nextMilestoneDate' => $nextMilestoneDate?->format('Y-m-d'),
        'monthsUntilNextMilestone' => $monthsUntilNext,
        'milestoneYears' => $milestoneForAction,
        'awardLevel' => $awardLevel,
        'status' => $status,
        'statusKey' => $statusKey,
        'awardId' => $award['id'] ?? null,
        'awardStatus' => $award['status'] ?? null,
        'submittedAt' => $award['submittedAt'] ?? null,
        'approvedAt' => $award['approvedAt'] ?? null,
        'awardedAt' => $award['awardedAt'] ?? null,
        'rejectedAt' => $award['rejectedAt'] ?? null,
        'rejectionReason' => $award['rejectionReason'] ?? null,
        'certificateNumber' => $award['certificateNumber'] ?? null,
        'certificateGeneratedAt' => $award['certificateGeneratedAt'] ?? null,
        'employee' => [
            'id' => (int)$employee['id'],
            'employeeId' => $employee['employeeId'] ?? '',
            'fullName' => $employee['employeeName'] ?? '',
            'firstName' => $employee['firstName'] ?? '',
            'middleName' => $employee['middleName'] ?? '',
            'lastName' => $employee['lastName'] ?? '',
            'email' => $employee['email'] ?? '',
            'department' => $employee['division'] ?? '',
            'divisionId' => $employee['divisionId'] !== null ? (int)$employee['divisionId'] : null,
            'position' => $employee['position'] ?? '',
            'dateHired' => $employee['dateHired'] ?? '',
            'status' => $employee['employmentStatus'] ?? 'Active',
        ],
    ];
}

function loyalty_records(PDO $pdo): array
{
    $thresholdMonths = loyalty_threshold_months($pdo);
    $awards = loyalty_fetch_awards($pdo);
    $today = new DateTimeImmutable('today', new DateTimeZone('Asia/Manila'));
    $records = [];

    foreach (loyalty_fetch_employees($pdo) as $employee) {
        $employeeId = (int)$employee['id'];
        $records[] = loyalty_employee_record($employee, $awards[$employeeId] ?? [], $thresholdMonths, $today);
    }

    return $records;
}

function loyalty_summary(array $records): array
{
    $currentYear = (new DateTimeImmutable('today'))->format('Y');
    $grantedThisYear = 0;

    foreach ($records as $record) {
        $awardedAt = loyalty_text($record['awardedAt'] ?? '');
        if ($awardedAt !== '' && substr($awardedAt, 0, 4) === $currentYear) {
            $grantedThisYear++;
        }
    }

    return [
        'totalEmployees' => count($records),
        'upcoming' => count(array_filter($records, static fn (array $record): bool => $record['statusKey'] === 'upcoming')),
        'eligible' => count(array_filter($records, static fn (array $record): bool => $record['statusKey'] === 'eligible')),
        'pendingApproval' => 0,
        'awardsGrantedThisYear' => $grantedThisYear,
    ];
}

function loyalty_list(PDO $pdo): void
{
    $records = loyalty_records($pdo);

    json_response([
        'success' => true,
        'records' => $records,
        'summary' => loyalty_summary($records),
        'milestones' => loyalty_milestones(),
        'thresholdMonths' => loyalty_threshold_months($pdo),
    ]);
}

function loyalty_record_matches_filter(array $record, array $filters): bool
{
    $search = strtolower(loyalty_text($filters['search'] ?? ''));
    if ($search !== '') {
        $haystack = strtolower(implode(' ', [
            $record['employeeId'] ?? '',
            $record['employeeName'] ?? '',
            $record['division'] ?? '',
            $record['awardLevel'] ?? '',
            $record['status'] ?? '',
        ]));

        if (!str_contains($haystack, $search)) {
            return false;
        }
    }

    foreach ([
        'division' => 'division',
        'awardLevel' => 'awardLevel',
        'status' => 'status',
    ] as $filterKey => $recordKey) {
        $filterValue = loyalty_text($filters[$filterKey] ?? '');
        if ($filterValue !== '' && strcasecmp((string)($record[$recordKey] ?? ''), $filterValue) !== 0) {
            return false;
        }
    }

    return true;
}

function loyalty_filtered_records(PDO $pdo, array $filters): array
{
    $records = array_values(array_filter(
        loyalty_records($pdo),
        static fn (array $record): bool => loyalty_record_matches_filter($record, $filters)
    ));

    $sort = strtolower(loyalty_text($filters['sort'] ?? 'years_desc'));
    usort($records, static function (array $left, array $right) use ($sort): int {
        $comparison = ((int)$left['serviceTotalMonths']) <=> ((int)$right['serviceTotalMonths']);
        return $sort === 'years_asc' ? $comparison : -$comparison;
    });

    return $records;
}

function loyalty_export_columns(): array
{
    return [
        ['key' => 'employeeId', 'label' => 'Employee ID'],
        ['key' => 'employeeName', 'label' => 'Employee Name'],
        ['key' => 'division', 'label' => 'Division'],
        ['key' => 'dateHired', 'label' => 'Date Hired'],
        ['key' => 'yearsOfService', 'label' => 'Years of Service'],
        ['key' => 'nextMilestone', 'label' => 'Next Milestone'],
        ['key' => 'awardLevel', 'label' => 'Award Level'],
        ['key' => 'status', 'label' => 'Status'],
        ['key' => 'certificateNumber', 'label' => 'Certificate Number'],
    ];
}

function loyalty_export_filename(string $extension): string
{
    return 'loyalty-awards-' . date('Y-m-d') . '.' . $extension;
}

function loyalty_stream_csv(array $records): void
{
    header_remove('Content-Type');
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . loyalty_export_filename('csv') . '"');

    $output = fopen('php://output', 'wb');
    fputcsv($output, array_column(loyalty_export_columns(), 'label'));

    foreach ($records as $record) {
        fputcsv($output, array_map(
            static fn (array $column): string => loyalty_text($record[$column['key']] ?? ''),
            loyalty_export_columns()
        ));
    }

    fclose($output);
    exit;
}

function loyalty_html_escape(mixed $value): string
{
    return htmlspecialchars(loyalty_text($value), ENT_QUOTES, 'UTF-8');
}

function loyalty_stream_excel(array $records): void
{
    header_remove('Content-Type');
    header('Content-Type: application/vnd.ms-excel; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . loyalty_export_filename('xls') . '"');

    echo '<table border="1"><thead><tr>';
    foreach (loyalty_export_columns() as $column) {
        echo '<th>' . loyalty_html_escape($column['label']) . '</th>';
    }
    echo '</tr></thead><tbody>';

    foreach ($records as $record) {
        echo '<tr>';
        foreach (loyalty_export_columns() as $column) {
            echo '<td>' . loyalty_html_escape($record[$column['key']] ?? '') . '</td>';
        }
        echo '</tr>';
    }

    echo '</tbody></table>';
    exit;
}

function loyalty_pdf_escape(string $value): string
{
    return str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $value);
}

function loyalty_pdf_build(array $lines): string
{
    $content = "BT\n/F1 10 Tf\n50 780 Td\n14 TL\n";
    foreach ($lines as $line) {
        $content .= '(' . loyalty_pdf_escape($line) . ") Tj\nT*\n";
    }
    $content .= "ET";

    $objects = [
        1 => '<< /Type /Catalog /Pages 2 0 R >>',
        2 => '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        3 => '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
        4 => '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
        5 => '<< /Length ' . strlen($content) . " >>\nstream\n" . $content . "\nendstream",
    ];

    $pdf = "%PDF-1.4\n";
    $offsets = [];
    foreach ($objects as $id => $body) {
        $offsets[$id] = strlen($pdf);
        $pdf .= $id . " 0 obj\n" . $body . "\nendobj\n";
    }

    $xrefOffset = strlen($pdf);
    $pdf .= "xref\n0 6\n0000000000 65535 f \n";
    for ($id = 1; $id <= 5; $id++) {
        $pdf .= sprintf("%010d 00000 n \n", $offsets[$id] ?? 0);
    }
    $pdf .= "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" . $xrefOffset . "\n%%EOF";

    return $pdf;
}

function loyalty_stream_pdf(array $records): void
{
    $lines = [
        'Loyalty Awards Report',
        'Generated: ' . date('Y-m-d H:i'),
        'Total Records: ' . count($records),
        '',
    ];

    foreach (array_slice($records, 0, 45) as $record) {
        $lines[] = sprintf(
            '%s | %s | %s | %s | %s',
            loyalty_text($record['employeeId'] ?? ''),
            loyalty_text($record['employeeName'] ?? ''),
            loyalty_text($record['yearsOfService'] ?? ''),
            loyalty_text($record['awardLevel'] ?? ''),
            loyalty_text($record['status'] ?? '')
        );
    }

    if (count($records) > 45) {
        $lines[] = 'Additional rows omitted from PDF preview. Export Excel for the complete table.';
    }

    $pdf = loyalty_pdf_build($lines);
    header_remove('Content-Type');
    header('Content-Type: application/pdf');
    header('Content-Disposition: attachment; filename="' . loyalty_export_filename('pdf') . '"');
    header('Content-Length: ' . strlen($pdf));
    echo $pdf;
    exit;
}

function loyalty_export(PDO $pdo): void
{
    $format = strtolower(loyalty_text($_GET['exportAs'] ?? $_GET['export'] ?? 'csv'));
    $records = loyalty_filtered_records($pdo, $_GET);

    if ($format === 'pdf') {
        loyalty_stream_pdf($records);
    }

    if (in_array($format, ['xlsx', 'xls', 'excel'], true)) {
        loyalty_stream_excel($records);
    }

    loyalty_stream_csv($records);
}

function loyalty_fetch_employee(PDO $pdo, int $employeeId): ?array
{
    $statement = $pdo->prepare(
        'SELECT id, employee_id AS employeeId,
                TRIM(CONCAT(first_name, " ", COALESCE(middle_name, ""), " ", last_name)) AS employeeName,
                date_hired AS dateHired
         FROM employees
         WHERE id = :id
           AND is_archived = 0
         LIMIT 1'
    );
    $statement->execute([':id' => $employeeId]);
    $employee = $statement->fetch();

    return $employee ?: null;
}

function loyalty_require_milestone(mixed $value): int
{
    $milestone = filter_var($value, FILTER_VALIDATE_INT);

    if ($milestone === false || !in_array((int)$milestone, loyalty_milestones(), true)) {
        json_response([
            'success' => false,
            'message' => 'Please select a valid loyalty award milestone.',
        ], 422);
    }

    return (int)$milestone;
}

function loyalty_assert_employee_reached_milestone(array $employee, int $milestone): void
{
    $hiredAt = loyalty_date($employee['dateHired'] ?? null);
    if ($hiredAt === null) {
        json_response([
            'success' => false,
            'message' => 'The employee has no valid Date Hired record.',
        ], 422);
    }

    $milestoneDate = $hiredAt->modify('+' . $milestone . ' years');
    $today = new DateTimeImmutable('today', new DateTimeZone('Asia/Manila'));

    if ($milestoneDate > $today) {
        json_response([
            'success' => false,
            'message' => 'The employee has not reached this loyalty award milestone yet.',
        ], 422);
    }
}

function loyalty_fetch_award(PDO $pdo, int $awardId): ?array
{
    $statement = $pdo->prepare(
        'SELECT
            la.*,
            e.employee_id AS employeeCode,
            TRIM(CONCAT(e.first_name, " ", COALESCE(e.middle_name, ""), " ", e.last_name)) AS employeeName,
            e.date_hired AS dateHired,
            d.name AS division,
            des.name AS position
         FROM loyalty_awards la
         INNER JOIN employees e ON e.id = la.employee_id
         LEFT JOIN divisions d ON d.id = e.division_id
         LEFT JOIN designations des ON des.id = e.designation_id
         WHERE la.id = :id
         LIMIT 1'
    );
    $statement->execute([':id' => $awardId]);
    $award = $statement->fetch();

    return $award ?: null;
}

function loyalty_submit_award(PDO $pdo, array $body, array $user): void
{
    $employeeId = (int)($body['employeeRecordId'] ?? 0);
    $milestone = loyalty_require_milestone($body['milestoneYears'] ?? null);
    $employee = loyalty_fetch_employee($pdo, $employeeId);

    if ($employee === null) {
        json_response([
            'success' => false,
            'message' => 'Employee record not found.',
        ], 404);
    }

    loyalty_assert_employee_reached_milestone($employee, $milestone);

    $existingStatement = $pdo->prepare(
        'SELECT * FROM loyalty_awards WHERE employee_id = :employee_id AND milestone_years = :milestone_years LIMIT 1'
    );
    $existingStatement->execute([
        ':employee_id' => $employeeId,
        ':milestone_years' => $milestone,
    ]);
    $existing = $existingStatement->fetch();

    if ($existing && loyalty_status_token($existing['status']) === 'awarded') {
        json_response([
            'success' => false,
            'message' => 'This loyalty award has already been granted.',
        ], 409);
    }

    $pdo->beginTransaction();
    try {
        $awardLevel = loyalty_award_level($milestone);
        $previousStatus = $existing ? loyalty_status_token($existing['status']) : null;
        $awardId = 0;

        if ($existing) {
            $awardId = (int)$existing['id'];
            $certificateNumber = loyalty_text($existing['certificate_number'] ?? '');
            if ($certificateNumber === '') {
                $certificateNumber = 'LOY-' . date('Y') . '-' . str_pad((string)$milestone, 2, '0', STR_PAD_LEFT) . '-' . str_pad((string)$awardId, 5, '0', STR_PAD_LEFT);
            }

            $statement = $pdo->prepare(
                'UPDATE loyalty_awards
                 SET award_level = :award_level,
                     status = "awarded",
                     submitted_by_user_id = :submitted_by_user_id,
                     submitted_at = NOW(),
                     approved_by_user_id = :approved_by_user_id,
                     approved_at = NOW(),
                     awarded_at = COALESCE(awarded_at, CURRENT_DATE),
                     rejected_by_user_id = NULL,
                     rejected_at = NULL,
                     rejection_reason = NULL,
                     certificate_number = :certificate_number,
                     remarks = :remarks
                 WHERE id = :id'
            );
            $statement->execute([
                ':award_level' => $awardLevel,
                ':submitted_by_user_id' => (int)($user['id'] ?? 0) ?: null,
                ':approved_by_user_id' => (int)($user['id'] ?? 0) ?: null,
                ':certificate_number' => $certificateNumber,
                ':remarks' => loyalty_text($body['remarks'] ?? ''),
                ':id' => $awardId,
            ]);
        } else {
            $statement = $pdo->prepare(
                'INSERT INTO loyalty_awards
                    (employee_id, milestone_years, award_level, status, submitted_by_user_id, submitted_at,
                     approved_by_user_id, approved_at, awarded_at, remarks)
                 VALUES
                    (:employee_id, :milestone_years, :award_level, "awarded", :submitted_by_user_id, NOW(),
                     :approved_by_user_id, NOW(), CURRENT_DATE, :remarks)'
            );
            $statement->execute([
                ':employee_id' => $employeeId,
                ':milestone_years' => $milestone,
                ':award_level' => $awardLevel,
                ':submitted_by_user_id' => (int)($user['id'] ?? 0) ?: null,
                ':approved_by_user_id' => (int)($user['id'] ?? 0) ?: null,
                ':remarks' => loyalty_text($body['remarks'] ?? ''),
            ]);
            $awardId = (int)$pdo->lastInsertId();
            $certificateNumber = 'LOY-' . date('Y') . '-' . str_pad((string)$milestone, 2, '0', STR_PAD_LEFT) . '-' . str_pad((string)$awardId, 5, '0', STR_PAD_LEFT);

            $certificateStatement = $pdo->prepare(
                'UPDATE loyalty_awards SET certificate_number = :certificate_number WHERE id = :id'
            );
            $certificateStatement->execute([
                ':certificate_number' => $certificateNumber,
                ':id' => $awardId,
            ]);
        }

        loyalty_add_history(
            $pdo,
            $awardId,
            $employeeId,
            'awarded',
            $previousStatus,
            'awarded',
            $awardLevel . ' recorded as awarded.',
            ['milestoneYears' => $milestone, 'certificateNumber' => $certificateNumber],
            $user
        );

        $pdo->commit();
    } catch (Throwable $exception) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $exception;
    }

    loyalty_write_audit($pdo, $user, 'loyalty_award.awarded', loyalty_award_level($milestone) . ' recorded as awarded.', [
        'employeeId' => $employee['employeeId'] ?? $employeeId,
        'milestoneYears' => $milestone,
    ]);

    json_response([
        'success' => true,
        'message' => 'Loyalty award recorded as awarded.',
        'records' => loyalty_records($pdo),
    ]);
}
function loyalty_update_settings(PDO $pdo, array $body, array $user): void
{
    $threshold = filter_var($body['thresholdMonths'] ?? null, FILTER_VALIDATE_INT);

    if ($threshold === false) {
        json_response([
            'success' => false,
            'message' => 'Upcoming threshold must be a whole number of months.',
        ], 422);
    }

    $threshold = max(1, min(24, (int)$threshold));
    hris_store_integer_application_setting($pdo, LOYALTY_THRESHOLD_SETTING_KEY, $threshold);

    loyalty_write_audit($pdo, $user, 'loyalty_award.settings_updated', 'Loyalty award threshold updated.', [
        'thresholdMonths' => $threshold,
    ]);

    json_response([
        'success' => true,
        'message' => 'Upcoming threshold updated.',
        'thresholdMonths' => $threshold,
        'records' => loyalty_records($pdo),
    ]);
}

function loyalty_generate_certificate(PDO $pdo, array $body, array $user): void
{
    $awardId = (int)($body['awardId'] ?? 0);
    $award = $awardId > 0 ? loyalty_fetch_award($pdo, $awardId) : null;

    if ($award === null) {
        json_response([
            'success' => false,
            'message' => 'Loyalty award record not found.',
        ], 404);
    }

    if (loyalty_status_token($award['status']) !== 'awarded') {
        json_response([
            'success' => false,
            'message' => 'Certificate can only be generated for awarded records.',
        ], 422);
    }

    $certificateNumber = loyalty_text($award['certificate_number'] ?? '');
    if ($certificateNumber === '') {
        $certificateNumber = 'LOY-' . date('Y') . '-' . str_pad((string)$award['milestone_years'], 2, '0', STR_PAD_LEFT) . '-' . str_pad((string)$awardId, 5, '0', STR_PAD_LEFT);
    }

    $statement = $pdo->prepare(
        'UPDATE loyalty_awards
         SET certificate_number = :certificate_number,
             certificate_generated_at = NOW()
         WHERE id = :id'
    );
    $statement->execute([
        ':certificate_number' => $certificateNumber,
        ':id' => $awardId,
    ]);

    loyalty_add_history(
        $pdo,
        $awardId,
        (int)$award['employee_id'],
        'certificate_generated',
        loyalty_status_token($award['status']),
        loyalty_status_token($award['status']),
        $award['award_level'] . ' certificate generated.',
        ['certificateNumber' => $certificateNumber],
        $user
    );

    json_response([
        'success' => true,
        'message' => 'Certificate details generated.',
        'certificate' => [
            'certificateNumber' => $certificateNumber,
            'employeeName' => $award['employeeName'],
            'employeeId' => $award['employeeCode'],
            'division' => $award['division'],
            'position' => $award['position'],
            'dateHired' => $award['dateHired'],
            'milestoneYears' => (int)$award['milestone_years'],
            'awardLevel' => $award['award_level'],
            'awardedAt' => $award['awarded_at'] ?: date('Y-m-d'),
        ],
        'records' => loyalty_records($pdo),
    ]);
}

function loyalty_history(PDO $pdo): void
{
    $employeeId = (int)($_GET['employeeRecordId'] ?? 0);

    if ($employeeId <= 0) {
        json_response([
            'success' => false,
            'message' => 'Employee record is required.',
        ], 422);
    }

    $statement = $pdo->prepare(
        'SELECT
            h.id,
            h.loyalty_award_id AS awardId,
            h.employee_id AS employeeRecordId,
            h.action,
            h.from_status AS fromStatus,
            h.to_status AS toStatus,
            h.summary,
            h.details_json AS detailsJson,
            h.actor_name AS actorName,
            h.actor_role AS actorRole,
            h.created_at AS createdAt,
            la.milestone_years AS milestoneYears,
            la.award_level AS awardLevel,
            la.status AS awardStatus,
            la.certificate_number AS certificateNumber
         FROM loyalty_award_history h
         LEFT JOIN loyalty_awards la ON la.id = h.loyalty_award_id
         WHERE h.employee_id = :employee_id
         ORDER BY h.created_at DESC, h.id DESC'
    );
    $statement->execute([':employee_id' => $employeeId]);

    $history = array_map(static function (array $row): array {
        $details = json_decode((string)($row['detailsJson'] ?? '{}'), true);

        return [
            ...$row,
            'id' => (int)$row['id'],
            'awardId' => $row['awardId'] !== null ? (int)$row['awardId'] : null,
            'employeeRecordId' => (int)$row['employeeRecordId'],
            'milestoneYears' => $row['milestoneYears'] !== null ? (int)$row['milestoneYears'] : null,
            'details' => is_array($details) ? $details : [],
        ];
    }, $statement->fetchAll());

    json_response([
        'success' => true,
        'history' => $history,
    ]);
}

loyalty_ensure_schema($pdo);

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET' && isset($_GET['history'])) {
    loyalty_history($pdo);
}

if ($method === 'GET' && (isset($_GET['exportAs']) || isset($_GET['export']))) {
    loyalty_export($pdo);
}

if ($method === 'GET') {
    loyalty_list($pdo);
}

$body = read_json_body();
$action = strtolower(loyalty_text($body['action'] ?? ''));

if ($method === 'POST') {
    match ($action) {
        'submit_award' => loyalty_submit_award($pdo, $body, $sessionUser),
        'settings' => loyalty_update_settings($pdo, $body, $sessionUser),
        'generate_certificate' => loyalty_generate_certificate($pdo, $body, $sessionUser),
        default => json_response([
            'success' => false,
            'message' => 'Unsupported loyalty award action.',
        ], 422),
    };
}

json_response([
    'success' => false,
    'message' => 'Method not allowed.',
], 405);
