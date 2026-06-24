<?php
declare(strict_types=1);

require_once __DIR__ . '/connection-pdo.php';

$sessionUser = require_session_user();
$roleKey = hris_user_role_key($sessionUser);

if (!in_array($roleKey, ['admin', 'administrator'], true)) {
    json_response([
        'success' => false,
        'message' => 'Only administrators can access reports.',
    ], 403);
}

date_default_timezone_set('Asia/Manila');

function reports_text(mixed $value): string
{
    return trim((string)($value ?? ''));
}

function reports_date_or_null(mixed $value): ?string
{
    $value = reports_text($value);

    if ($value === '') {
        return null;
    }

    $date = DateTimeImmutable::createFromFormat('Y-m-d', $value);
    return $date && $date->format('Y-m-d') === $value ? $value : null;
}

function reports_date_window(string $range, ?string $customStart, ?string $customEnd): array
{
    $today = new DateTimeImmutable('today');
    $range = strtolower($range);

    $start = $today->modify('-29 days');
    $end = $today;
    $label = 'Last 30 Days';

    if ($range === 'today') {
        $start = $today;
        $end = $today;
        $label = 'Today';
    } elseif ($range === 'last7') {
        $start = $today->modify('-6 days');
        $label = 'Last 7 Days';
    } elseif ($range === 'thismonth') {
        $start = $today->modify('first day of this month');
        $end = $today;
        $label = 'This Month';
    } elseif ($range === 'lastmonth') {
        $start = $today->modify('first day of last month');
        $end = $today->modify('last day of last month');
        $label = 'Last Month';
    } elseif ($range === 'thisyear') {
        $start = $today->setDate((int)$today->format('Y'), 1, 1);
        $end = $today;
        $label = 'This Year';
    } elseif ($range === 'custom') {
        $startValue = reports_date_or_null($customStart);
        $endValue = reports_date_or_null($customEnd);

        if ($startValue === null || $endValue === null) {
            json_response([
                'success' => false,
                'message' => 'Please provide a valid custom start and end date.',
            ], 422);
        }

        $start = new DateTimeImmutable($startValue);
        $end = new DateTimeImmutable($endValue);
        $label = 'Custom Range';
    }

    if ($start > $end) {
        json_response([
            'success' => false,
            'message' => 'Start date must be before or equal to end date.',
        ], 422);
    }

    return [
        'key' => $range,
        'label' => $label,
        'start' => $start->format('Y-m-d'),
        'end' => $end->format('Y-m-d'),
    ];
}

function reports_columns(array $pairs): array
{
    return array_map(
        static fn (array $pair): array => ['key' => $pair[0], 'label' => $pair[1]],
        $pairs
    );
}

function reports_definitions(): array
{
    $employeeName = 'TRIM(CONCAT(e.first_name, " ", COALESCE(e.middle_name, ""), " ", e.last_name))';

    return [
        'employee-list' => [
            'label' => 'Employee List',
            'description' => 'Complete employee master list filtered by hiring or creation date.',
            'requiredTables' => ['employees', 'divisions', 'designations'],
            'dateExpression' => 'COALESCE(e.date_hired, DATE(e.created_at))',
            'searchExpressions' => ['e.employee_id', $employeeName, 'd.name', 'des.name', 'e.email', 'e.status'],
            'columns' => reports_columns([
                ['employeeId', 'Employee ID'],
                ['employeeName', 'Employee Name'],
                ['division', 'Division'],
                ['position', 'Position'],
                ['email', 'Email'],
                ['status', 'Status'],
                ['dateHired', 'Hired Date'],
            ]),
            'sql' => 'SELECT
                    e.id,
                    e.employee_id AS employeeId,
                    ' . $employeeName . ' AS employeeName,
                    d.name AS division,
                    des.name AS position,
                    e.email,
                    e.status,
                    e.date_hired AS dateHired
                FROM employees e
                LEFT JOIN divisions d ON d.id = e.division_id
                LEFT JOIN designations des ON des.id = e.designation_id
                WHERE e.is_archived = 0',
            'orderBy' => 'employeeName ASC',
        ],
        'attendance-report' => [
            'label' => 'Attendance Report',
            'description' => 'Daily attendance summaries with time in, time out, total hours, and attendance status.',
            'requiredTables' => ['attendance_daily_records', 'employees', 'divisions'],
            'dateExpression' => 'adr.attendance_date',
            'searchExpressions' => [$employeeName, 'd.name', 'adr.status', 'adr.attendance_date'],
            'columns' => reports_columns([
                ['employeeName', 'Employee Name'],
                ['division', 'Division'],
                ['date', 'Date'],
                ['timeIn', 'Time In'],
                ['timeOut', 'Time Out'],
                ['totalHours', 'Total Hours'],
                ['status', 'Status'],
            ]),
            'sql' => 'SELECT
                    adr.id,
                    ' . $employeeName . ' AS employeeName,
                    d.name AS division,
                    adr.attendance_date AS date,
                    IFNULL(DATE_FORMAT(adr.time_in, "%l:%i %p"), "N/A") AS timeIn,
                    IFNULL(DATE_FORMAT(adr.time_out, "%l:%i %p"), "N/A") AS timeOut,
                    ROUND(adr.total_minutes / 60, 2) AS totalHours,
                    adr.status
                FROM attendance_daily_records adr
                INNER JOIN employees e ON e.id = adr.employee_id
                LEFT JOIN divisions d ON d.id = e.division_id',
            'orderBy' => 'adr.attendance_date DESC, employeeName ASC',
        ],
        'leave-report' => [
            'label' => 'Leave Report',
            'description' => 'Leave applications, leave type, covered dates, total days, and approval status.',
            'requiredTables' => ['leave_requests', 'leave_types', 'employees'],
            'dateExpression' => 'lr.start_date',
            'searchExpressions' => [$employeeName, 'lt.name', 'lr.status', 'lr.reason'],
            'columns' => reports_columns([
                ['employeeName', 'Employee Name'],
                ['leaveType', 'Leave Type'],
                ['startDate', 'Start Date'],
                ['endDate', 'End Date'],
                ['days', 'Days'],
                ['status', 'Status'],
            ]),
            'sql' => 'SELECT
                    lr.leave_request_id AS id,
                    ' . $employeeName . ' AS employeeName,
                    lt.name AS leaveType,
                    lr.start_date AS startDate,
                    lr.end_date AS endDate,
                    lr.total_days AS days,
                    lr.status
                FROM leave_requests lr
                INNER JOIN employees e ON e.id = lr.employee_id
                INNER JOIN leave_types lt ON lt.leave_type_id = lr.leave_type_id',
            'orderBy' => 'lr.start_date DESC, employeeName ASC',
        ],
        'overtime-report' => [
            'label' => 'Overtime Report',
            'description' => 'Filed overtime requests with division, overtime date, requested hours, and approval status.',
            'requiredTables' => ['overtime', 'employees', 'divisions'],
            'dateExpression' => 'o.work_date',
            'searchExpressions' => [$employeeName, 'd.name', 'o.reason', 'o.status'],
            'columns' => reports_columns([
                ['employeeName', 'Employee Name'],
                ['division', 'Division'],
                ['overtimeDate', 'Overtime Date'],
                ['hours', 'Hours'],
                ['approvalStatus', 'Approval Status'],
            ]),
            'sql' => 'SELECT
                    o.overtime_id AS id,
                    ' . $employeeName . ' AS employeeName,
                    d.name AS division,
                    o.work_date AS overtimeDate,
                    o.hour_requested AS hours,
                    o.status AS approvalStatus
                FROM overtime o
                INNER JOIN employees e ON e.id = o.employee_id
                LEFT JOIN divisions d ON d.id = e.division_id',
            'orderBy' => 'o.work_date DESC, employeeName ASC',
        ],
        'cto-report' => [
            'label' => 'Compensatory Time Off (CTO) Report',
            'description' => 'Compensatory time off requests with covered dates, applied hours, and status.',
            'requiredTables' => ['compensatory', 'employees', 'divisions'],
            'dateExpression' => 'c.start_date',
            'searchExpressions' => [$employeeName, 'd.name', 'c.status', 'c.remarks'],
            'columns' => reports_columns([
                ['employeeName', 'Employee Name'],
                ['division', 'Division'],
                ['startDate', 'Start Date'],
                ['endDate', 'End Date'],
                ['hours', 'Hours'],
                ['status', 'Status'],
            ]),
            'sql' => 'SELECT
                    c.id,
                    ' . $employeeName . ' AS employeeName,
                    d.name AS division,
                    c.start_date AS startDate,
                    c.end_date AS endDate,
                    c.hours_applied AS hours,
                    c.status
                FROM compensatory c
                INNER JOIN employees e ON e.id = c.employee_id
                LEFT JOIN divisions d ON d.id = e.division_id',
            'orderBy' => 'c.start_date DESC, employeeName ASC',
        ],
        'payroll-report' => [
            'label' => 'Payroll Report',
            'description' => 'Payroll summaries including gross pay, deductions, net pay, and payroll status.',
            'requiredTables' => ['Payroll', 'employees', 'divisions'],
            'dateExpression' => 'p.payroll_date',
            'searchExpressions' => [$employeeName, 'd.name', 'p.status', 'p.payroll_date'],
            'columns' => reports_columns([
                ['employeeName', 'Employee Name'],
                ['division', 'Division'],
                ['payrollDate', 'Payroll Date'],
                ['grossPay', 'Gross Pay'],
                ['totalDeduction', 'Total Deduction'],
                ['netPay', 'Net Pay'],
                ['status', 'Status'],
            ]),
            'sql' => 'SELECT
                    p.payroll_id AS id,
                    ' . $employeeName . ' AS employeeName,
                    d.name AS division,
                    p.payroll_date AS payrollDate,
                    p.gross_pay AS grossPay,
                    p.total_deduction AS totalDeduction,
                    p.net_pay AS netPay,
                    p.status
                FROM Payroll p
                LEFT JOIN employees e ON e.id = p.employee_id
                LEFT JOIN divisions d ON d.id = e.division_id',
            'orderBy' => 'p.payroll_date DESC, employeeName ASC',
        ],
        'performance-evaluation-report' => [
            'label' => 'Performance Evaluation Report',
            'description' => 'Division performance evaluation assignments and ratings.',
            'requiredTables' => ['division_opcr_assignments'],
            'dateExpression' => 'doa.created_at',
            'searchExpressions' => ['doa.opcr_no', 'doa.division', 'doa.period', 'doa.assignment_status', 'doa.prepared_by'],
            'columns' => reports_columns([
                ['opcrNo', 'OPCR No.'],
                ['division', 'Division'],
                ['period', 'Period'],
                ['semester', 'Semester'],
                ['preparedBy', 'Prepared By'],
                ['status', 'Status'],
                ['finalRating', 'Final Rating'],
            ]),
            'sql' => 'SELECT
                    doa.assignment_id AS id,
                    doa.opcr_no AS opcrNo,
                    doa.division,
                    doa.period,
                    doa.semester,
                    doa.prepared_by AS preparedBy,
                    doa.assignment_status AS status,
                    doa.final_rating AS finalRating
                FROM division_opcr_assignments doa
                WHERE doa.is_archived = 0',
            'orderBy' => 'doa.created_at DESC, doa.assignment_id DESC',
        ],
        'ipcr-report' => [
            'label' => 'IPCR Report',
            'description' => 'Employee IPCR records, review period, submission date, remarks, and final rating.',
            'requiredTables' => ['ipcr', 'employees', 'divisions'],
            'dateExpression' => 'COALESCE(DATE(i.submitted_at), i.period_to)',
            'searchExpressions' => [$employeeName, 'd.name', 'i.output', 'i.remarks'],
            'columns' => reports_columns([
                ['employeeName', 'Employee Name'],
                ['division', 'Division'],
                ['periodFrom', 'Period From'],
                ['periodTo', 'Period To'],
                ['submittedAt', 'Submitted At'],
                ['finalRating', 'Final Rating'],
                ['remarks', 'Remarks'],
            ]),
            'sql' => 'SELECT
                    i.ipcr_id AS id,
                    ' . $employeeName . ' AS employeeName,
                    d.name AS division,
                    i.period_from AS periodFrom,
                    i.period_to AS periodTo,
                    i.submitted_at AS submittedAt,
                    i.final_rating AS finalRating,
                    i.remarks
                FROM ipcr i
                INNER JOIN employees e ON e.id = i.employee_id
                LEFT JOIN divisions d ON d.id = e.division_id
                WHERE i.is_archived = 0',
            'orderBy' => 'COALESCE(i.submitted_at, i.period_to) DESC, employeeName ASC',
        ],
        'rewards-recognition-report' => [
            'label' => 'Rewards & Recognition Report',
            'description' => 'Rewards and recognition records will appear here when the rewards database tables are added.',
            'requiredTables' => ['employee_rewards'],
            'dateExpression' => 'er.awarded_at',
            'searchExpressions' => ['er.employee_name', 'er.award_name', 'er.category', 'er.status'],
            'columns' => reports_columns([
                ['employeeName', 'Employee Name'],
                ['recognition', 'Recognition'],
                ['category', 'Category'],
                ['awardDate', 'Award Date'],
                ['status', 'Status'],
            ]),
            'sql' => 'SELECT er.id, er.employee_name AS employeeName, er.award_name AS recognition, er.category, er.awarded_at AS awardDate, er.status FROM employee_rewards er',
            'orderBy' => 'er.awarded_at DESC',
        ],
        'loyalty-awards-report' => [
            'label' => 'Loyalty Awards Report',
            'description' => 'Loyalty award approvals, granted milestones, certificate numbers, and employee service recognition history.',
            'requiredTables' => ['loyalty_awards', 'employees', 'divisions'],
            'dateExpression' => 'COALESCE(la.awarded_at, DATE(la.approved_at), DATE(la.submitted_at), DATE(la.created_at))',
            'searchExpressions' => ['e.employee_id', $employeeName, 'd.name', 'la.award_level', 'la.status', 'la.certificate_number'],
            'columns' => reports_columns([
                ['employeeId', 'Employee ID'],
                ['employeeName', 'Employee Name'],
                ['division', 'Division'],
                ['serviceYears', 'Service Years'],
                ['award', 'Award'],
                ['awardDate', 'Award Date'],
                ['status', 'Status'],
                ['certificateNumber', 'Certificate No.'],
            ]),
            'sql' => 'SELECT
                    la.id,
                    e.employee_id AS employeeId,
                    ' . $employeeName . ' AS employeeName,
                    d.name AS division,
                    la.milestone_years AS serviceYears,
                    la.award_level AS award,
                    COALESCE(la.awarded_at, DATE(la.approved_at), DATE(la.submitted_at), DATE(la.created_at)) AS awardDate,
                    CASE
                        WHEN la.status = "pending_approval" THEN "Eligible"
                        WHEN la.status = "awarded" THEN "Awarded"
                        WHEN la.status = "rejected" THEN "Rejected"
                        ELSE la.status
                    END AS status,
                    la.certificate_number AS certificateNumber
                FROM loyalty_awards la
                INNER JOIN employees e ON e.id = la.employee_id
                LEFT JOIN divisions d ON d.id = e.division_id',
            'orderBy' => 'COALESCE(la.awarded_at, DATE(la.approved_at), DATE(la.submitted_at), DATE(la.created_at)) DESC, employeeName ASC',
        ],
        'training-seminars-report' => [
            'label' => 'Training & Seminars Report',
            'description' => 'Training and seminar records will appear here when the training database table is added.',
            'requiredTables' => ['training_seminars'],
            'dateExpression' => 'ts.start_date',
            'searchExpressions' => ['ts.employee_name', 'ts.title', 'ts.provider', 'ts.status'],
            'columns' => reports_columns([
                ['employeeName', 'Employee Name'],
                ['trainingTitle', 'Training/Seminar'],
                ['provider', 'Provider'],
                ['startDate', 'Start Date'],
                ['endDate', 'End Date'],
                ['status', 'Status'],
            ]),
            'sql' => 'SELECT ts.id, ts.employee_name AS employeeName, ts.title AS trainingTitle, ts.provider, ts.start_date AS startDate, ts.end_date AS endDate, ts.status FROM training_seminars ts',
            'orderBy' => 'ts.start_date DESC',
        ],
        'department-division-report' => [
            'label' => 'Department/Division Report',
            'description' => 'Division-level employee counts and active roster coverage.',
            'requiredTables' => ['divisions', 'employees', 'designations'],
            'dateExpression' => null,
            'searchExpressions' => ['d.name', 'd.code'],
            'columns' => reports_columns([
                ['division', 'Division'],
                ['code', 'Code'],
                ['employees', 'Employees'],
                ['activeEmployees', 'Active Employees'],
                ['positions', 'Positions'],
            ]),
            'sql' => 'SELECT
                    d.id,
                    d.name AS division,
                    d.code,
                    COUNT(DISTINCT e.id) AS employees,
                    SUM(CASE WHEN e.status = "Active" THEN 1 ELSE 0 END) AS activeEmployees,
                    COUNT(DISTINCT des.id) AS positions
                FROM divisions d
                LEFT JOIN employees e ON e.division_id = d.id AND e.is_archived = 0
                LEFT JOIN designations des ON des.division_id = d.id AND des.is_archived = 0
                GROUP BY d.id, d.name, d.code',
            'orderBy' => 'd.name ASC',
            'isAggregate' => true,
            'filterBefore' => ' GROUP BY ',
        ],
    ];
}

function reports_table_exists(PDO $pdo, string $tableName): bool
{
    $statement = $pdo->prepare(
        'SELECT COUNT(*)
         FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = :table_name'
    );
    $statement->execute([':table_name' => $tableName]);

    return (int)$statement->fetchColumn() > 0;
}

function reports_required_tables_exist(PDO $pdo, array $definition): bool
{
    foreach ($definition['requiredTables'] ?? [] as $tableName) {
        if (!reports_table_exists($pdo, (string)$tableName)) {
            return false;
        }
    }

    return true;
}

function reports_add_filters(array $definition, array $dateWindow, string $search): array
{
    $sql = $definition['sql'];
    $params = [];
    $whereClauses = [];

    if (!empty($definition['dateExpression'])) {
        $whereClauses[] = 'DATE(' . $definition['dateExpression'] . ') BETWEEN :start_date AND :end_date';
        $params[':start_date'] = $dateWindow['start'];
        $params[':end_date'] = $dateWindow['end'];
    }

    if ($search !== '') {
        $searchClauses = [];
        foreach ($definition['searchExpressions'] ?? [] as $index => $expression) {
            $placeholder = ':search_' . $index;
            $searchClauses[] = 'LOWER(CAST(' . $expression . ' AS CHAR)) LIKE ' . $placeholder;
            $params[$placeholder] = '%' . strtolower($search) . '%';
        }

        if ($searchClauses !== []) {
            $whereClauses[] = '(' . implode(' OR ', $searchClauses) . ')';
        }
    }

    if ($whereClauses !== []) {
        $filterBefore = reports_text($definition['filterBefore'] ?? '');

        if ($filterBefore !== '' && stripos($sql, $filterBefore) !== false) {
            $insertAt = stripos($sql, $filterBefore);
            $before = substr($sql, 0, $insertAt);
            $after = substr($sql, $insertAt);
            $before .= stripos($before, ' WHERE ') === false ? ' WHERE ' : ' AND ';
            $sql = $before . implode(' AND ', $whereClauses) . $after;
        } else {
            $sql .= stripos($sql, ' WHERE ') === false ? ' WHERE ' : ' AND ';
            $sql .= implode(' AND ', $whereClauses);
        }
    }

    if (!empty($definition['orderBy'])) {
        $sql .= ' ORDER BY ' . $definition['orderBy'];
    }

    return [$sql, $params];
}

function reports_fetch_rows(PDO $pdo, array $definition, array $dateWindow, string $search): array
{
    if (!reports_required_tables_exist($pdo, $definition)) {
        return [];
    }

    [$sql, $params] = reports_add_filters($definition, $dateWindow, $search);
    $statement = $pdo->prepare($sql);
    $statement->execute($params);

    return array_map(static function (array $row): array {
        foreach ($row as $key => $value) {
            if ($value === null) {
                $row[$key] = 'N/A';
            }
        }

        return $row;
    }, $statement->fetchAll());
}

function reports_numeric_sum(array $rows, array $keys): ?float
{
    $total = 0.0;
    $found = false;

    foreach ($rows as $row) {
        foreach ($keys as $key) {
            if (isset($row[$key]) && is_numeric($row[$key])) {
                $total += (float)$row[$key];
                $found = true;
                break;
            }
        }
    }

    return $found ? round($total, 2) : null;
}

function reports_distinct_count(array $rows, array $keys): int
{
    $values = [];

    foreach ($rows as $row) {
        foreach ($keys as $key) {
            $value = reports_text($row[$key] ?? '');
            if ($value !== '' && $value !== 'N/A') {
                $values[strtolower($value)] = true;
                break;
            }
        }
    }

    return count($values);
}

function reports_distribution(array $rows): array
{
    $key = null;
    foreach (['status', 'approvalStatus', 'division'] as $candidate) {
        foreach ($rows as $row) {
            if (isset($row[$candidate]) && reports_text($row[$candidate]) !== '') {
                $key = $candidate;
                break 2;
            }
        }
    }

    if ($key === null) {
        return [];
    }

    $counts = [];
    foreach ($rows as $row) {
        $label = reports_text($row[$key] ?? 'Unspecified');
        $label = $label === '' ? 'Unspecified' : $label;
        $counts[$label] = ($counts[$label] ?? 0) + 1;
    }

    arsort($counts);
    $distribution = [];
    foreach (array_slice($counts, 0, 6, true) as $label => $value) {
        $distribution[] = [
            'label' => $label,
            'value' => $value,
        ];
    }

    return $distribution;
}

function reports_summary(array $definition, array $rows, array $dateWindow): array
{
    $totalRecords = count($rows);
    $keyStatistics = [
        ['label' => 'Date Range', 'value' => $dateWindow['label']],
        ['label' => 'From', 'value' => $dateWindow['start']],
        ['label' => 'To', 'value' => $dateWindow['end']],
    ];

    $uniqueEmployees = reports_distinct_count($rows, ['employeeId', 'employeeName']);
    if ($uniqueEmployees > 0) {
        $keyStatistics[] = ['label' => 'Unique Employees', 'value' => number_format($uniqueEmployees)];
    }

    $totalHours = reports_numeric_sum($rows, ['totalHours', 'hours']);
    if ($totalHours !== null) {
        $keyStatistics[] = ['label' => 'Total Hours', 'value' => number_format($totalHours, 2)];
    }

    $totalDays = reports_numeric_sum($rows, ['days']);
    if ($totalDays !== null) {
        $keyStatistics[] = ['label' => 'Total Days', 'value' => number_format($totalDays, 2)];
    }

    $netPay = reports_numeric_sum($rows, ['netPay']);
    if ($netPay !== null) {
        $keyStatistics[] = ['label' => 'Net Pay Total', 'value' => 'PHP ' . number_format($netPay, 2)];
    }

    return [
        'totalRecords' => $totalRecords,
        'keyStatistics' => $keyStatistics,
        'description' => $definition['description'],
        'distribution' => reports_distribution($rows),
    ];
}

function reports_export_filename(string $label, string $extension): string
{
    $slug = strtolower(preg_replace('/[^a-z0-9]+/i', '-', $label));
    $slug = trim((string)$slug, '-');

    return ($slug !== '' ? $slug : 'report') . '-' . date('Y-m-d-His') . '.' . $extension;
}

function reports_cell_value(array $row, string $key): string
{
    $value = $row[$key] ?? '';

    if (is_float($value)) {
        return number_format($value, 2, '.', '');
    }

    return (string)$value;
}

function reports_stream_csv(array $definition, array $rows): void
{
    $filename = reports_export_filename($definition['label'], 'csv');
    header_remove('Content-Type');
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $filename . '"');

    $output = fopen('php://output', 'w');
    fputcsv($output, array_column($definition['columns'], 'label'));

    foreach ($rows as $row) {
        fputcsv($output, array_map(
            static fn (array $column): string => reports_cell_value($row, $column['key']),
            $definition['columns']
        ));
    }

    fclose($output);
    exit;
}

function reports_xml(mixed $value): string
{
    return htmlspecialchars((string)$value, ENT_XML1 | ENT_COMPAT, 'UTF-8');
}

function reports_excel_column(int $index): string
{
    $name = '';

    while ($index >= 0) {
        $name = chr(($index % 26) + 65) . $name;
        $index = intdiv($index, 26) - 1;
    }

    return $name;
}

function reports_worksheet_xml(array $definition, array $rows): string
{
    $xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    $xml .= '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">';
    $xml .= '<sheetData>';
    $rowNumber = 1;

    $writeRow = static function (array $values) use (&$xml, &$rowNumber): void {
        $xml .= '<row r="' . $rowNumber . '">';
        foreach (array_values($values) as $index => $value) {
            $cell = reports_excel_column($index) . $rowNumber;
            $xml .= '<c r="' . $cell . '" t="inlineStr"><is><t>' . reports_xml($value) . '</t></is></c>';
        }
        $xml .= '</row>';
        $rowNumber += 1;
    };

    $writeRow([$definition['label']]);
    $writeRow(['Generated', date('Y-m-d H:i:s')]);
    $writeRow([]);
    $writeRow(array_column($definition['columns'], 'label'));

    foreach ($rows as $row) {
        $writeRow(array_map(
            static fn (array $column): string => reports_cell_value($row, $column['key']),
            $definition['columns']
        ));
    }

    $xml .= '</sheetData></worksheet>';

    return $xml;
}

function reports_stream_xlsx(array $definition, array $rows): void
{
    if (!class_exists(ZipArchive::class)) {
        reports_stream_csv($definition, $rows);
    }

    $filename = reports_export_filename($definition['label'], 'xlsx');
    $tempFile = tempnam(sys_get_temp_dir(), 'hris-report-');
    $zip = new ZipArchive();

    if ($tempFile === false || $zip->open($tempFile, ZipArchive::OVERWRITE) !== true) {
        reports_stream_csv($definition, $rows);
    }

    $zip->addFromString('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>');
    $zip->addFromString('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>');
    $zip->addFromString('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
    $zip->addFromString('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Report" sheetId="1" r:id="rId1"/></sheets></workbook>');
    $zip->addFromString('xl/worksheets/sheet1.xml', reports_worksheet_xml($definition, $rows));
    $zip->addFromString('docProps/core.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>' . reports_xml($definition['label']) . '</dc:title><dc:creator>HRIS</dc:creator></cp:coreProperties>');
    $zip->addFromString('docProps/app.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>HRIS</Application></Properties>');
    $zip->close();

    header_remove('Content-Type');
    header('Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    header('Content-Length: ' . filesize($tempFile));
    readfile($tempFile);
    unlink($tempFile);
    exit;
}

function reports_pdf_escape(string $value): string
{
    $value = str_replace(["\r", "\n"], ' ', $value);
    return str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $value);
}

function reports_pdf_lines(array $definition, array $rows, array $dateWindow): array
{
    $lines = [
        $definition['label'],
        'Generated: ' . date('Y-m-d H:i:s'),
        'Date Range: ' . $dateWindow['label'] . ' (' . $dateWindow['start'] . ' to ' . $dateWindow['end'] . ')',
        'Records: ' . count($rows),
        '',
        implode(' | ', array_column($definition['columns'], 'label')),
        str_repeat('-', 132),
    ];

    foreach ($rows as $row) {
        $values = array_map(
            static fn (array $column): string => reports_cell_value($row, $column['key']),
            $definition['columns']
        );
        $lines[] = substr(implode(' | ', $values), 0, 132);
    }

    if ($rows === []) {
        $lines[] = 'No records found for the selected filters.';
    }

    return $lines;
}

function reports_build_pdf(array $lines): string
{
    $lineChunks = array_chunk($lines, 46);
    $objects = [];
    $objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    $objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>';
    $pageIds = [];
    $nextId = 4;

    foreach ($lineChunks as $chunk) {
        $contentId = $nextId++;
        $pageId = $nextId++;
        $pageIds[] = $pageId;
        $stream = "BT\n/F1 8 Tf\n40 560 Td\n10 TL\n";

        foreach ($chunk as $line) {
            $stream .= '(' . reports_pdf_escape((string)$line) . ") Tj\nT*\n";
        }

        $stream .= "ET\n";
        $objects[$contentId] = "<< /Length " . strlen($stream) . " >>\nstream\n" . $stream . "endstream";
        $objects[$pageId] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 3 0 R >> >> /Contents ' . $contentId . ' 0 R >>';
    }

    $objects[2] = '<< /Type /Pages /Count ' . count($pageIds) . ' /Kids [' . implode(' ', array_map(static fn (int $id): string => $id . ' 0 R', $pageIds)) . '] >>';
    ksort($objects);

    $pdf = "%PDF-1.4\n";
    $offsets = [0 => 0];
    foreach ($objects as $id => $body) {
        $offsets[$id] = strlen($pdf);
        $pdf .= $id . " 0 obj\n" . $body . "\nendobj\n";
    }

    $xrefOffset = strlen($pdf);
    $maxId = max(array_keys($objects));
    $pdf .= "xref\n0 " . ($maxId + 1) . "\n";
    $pdf .= "0000000000 65535 f \n";

    for ($id = 1; $id <= $maxId; $id += 1) {
        $pdf .= sprintf("%010d 00000 n \n", $offsets[$id] ?? 0);
    }

    $pdf .= "trailer\n<< /Size " . ($maxId + 1) . " /Root 1 0 R >>\nstartxref\n" . $xrefOffset . "\n%%EOF";

    return $pdf;
}

function reports_stream_pdf(array $definition, array $rows, array $dateWindow): void
{
    $filename = reports_export_filename($definition['label'], 'pdf');
    $pdf = reports_build_pdf(reports_pdf_lines($definition, $rows, $dateWindow));

    header_remove('Content-Type');
    header('Content-Type: application/pdf');
    header('Content-Disposition: attachment; filename="' . $filename . '"');
    header('Content-Length: ' . strlen($pdf));
    echo $pdf;
    exit;
}

function reports_stream_export(string $format, array $definition, array $rows, array $dateWindow): void
{
    if ($format === 'pdf') {
        reports_stream_pdf($definition, $rows, $dateWindow);
    }

    if ($format === 'xlsx') {
        reports_stream_xlsx($definition, $rows);
    }

    reports_stream_csv($definition, $rows);
}

require_method('GET');

$definitions = reports_definitions();
$reportType = reports_text($_GET['reportType'] ?? 'employee-list');
$dateRange = reports_text($_GET['dateRange'] ?? 'last30');
$search = substr(reports_text($_GET['search'] ?? ''), 0, 120);
$exportFormat = strtolower(reports_text($_GET['exportAs'] ?? $_GET['export'] ?? ''));

if (!isset($definitions[$reportType])) {
    json_response([
        'success' => false,
        'message' => 'Selected report type is invalid.',
    ], 422);
}

if ($exportFormat !== '' && !in_array($exportFormat, ['pdf', 'xlsx', 'csv'], true)) {
    json_response([
        'success' => false,
        'message' => 'Selected export format is invalid.',
    ], 422);
}

$definition = $definitions[$reportType];
$dateWindow = reports_date_window($dateRange, $_GET['customStart'] ?? null, $_GET['customEnd'] ?? null);
$rows = reports_fetch_rows($pdo, $definition, $dateWindow, $search);

if ($exportFormat !== '') {
    reports_stream_export($exportFormat, $definition, $rows, $dateWindow);
}

json_response([
    'success' => true,
    'reportType' => $reportType,
    'report' => [
        'key' => $reportType,
        'label' => $definition['label'],
        'description' => $definition['description'],
        'columns' => $definition['columns'],
        'rows' => $rows,
        'summary' => reports_summary($definition, $rows, $dateWindow),
        'dateRange' => $dateWindow,
    ],
]);
