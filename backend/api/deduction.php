<?php
declare(strict_types=1);

require_once __DIR__ . '/connection-pdo.php';

$sessionUser = require_session_user();
$roleKey = hris_user_role_key($sessionUser);

if (!in_array($roleKey, ['admin', 'hrhead'], true)) {
    json_response([
        'success' => false,
        'message' => 'Only administrators and HR Head can manage payroll deductions.',
    ], 403);
}

const DEDUCTION_EDITABLE_PAYROLL_STATUSES = ['Draft', 'Pending'];

function deduction_text(mixed $value): string
{
    return trim((string)($value ?? ''));
}

function deduction_int(mixed $value): int
{
    return (int)($value ?? 0);
}

function deduction_decimal(mixed $value, string $label = 'Amount'): float
{
    if ($value === null || $value === '') {
        return 0.0;
    }

    if (!is_numeric($value)) {
        json_response([
            'success' => false,
            'message' => $label . ' must be numeric.',
        ], 422);
    }

    $amount = round((float)$value, 2);
    if ($amount < 0) {
        json_response([
            'success' => false,
            'message' => $label . ' cannot be negative.',
        ], 422);
    }

    return $amount;
}

function deduction_decimal_string(float $value): string
{
    return number_format($value, 2, '.', '');
}

function deduction_rate_string(float $value): string
{
    return number_format($value, 4, '.', '');
}

function deduction_bool_value(mixed $value, bool $default = false): bool
{
    if ($value === null || $value === '') {
        return $default;
    }

    if (is_bool($value)) {
        return $value;
    }

    return in_array(strtolower(trim((string)$value)), ['1', 'true', 'yes', 'on'], true);
}

function deduction_table_exists(PDO $pdo, string $table): bool
{
    $statement = $pdo->prepare(
        'SELECT COUNT(*)
         FROM INFORMATION_SCHEMA.TABLES
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = :table_name'
    );
    $statement->execute([':table_name' => $table]);

    return (int)$statement->fetchColumn() > 0;
}

function deduction_column_exists(PDO $pdo, string $table, string $column): bool
{
    return hris_database_column_exists($pdo, $table, $column);
}

function ensure_deduction_schema(PDO $pdo): void
{
    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS DeductionCategory (
            deduction_category_id INT PRIMARY KEY AUTO_INCREMENT,
            category_name VARCHAR(50) NOT NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS DeductionType (
            deduction_type_id INT PRIMARY KEY AUTO_INCREMENT,
            deduction_category_id INT NOT NULL,
            deduction_name VARCHAR(100) NOT NULL,
            default_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
            FOREIGN KEY (deduction_category_id)
                REFERENCES DeductionCategory(deduction_category_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS PayrollDeduction (
            payroll_deduction_id INT PRIMARY KEY AUTO_INCREMENT,
            payroll_id INT NOT NULL,
            deduction_type_id INT NOT NULL,
            amount DECIMAL(10,2) NULL,
            FOREIGN KEY (payroll_id)
                REFERENCES Payroll(payroll_id),
            FOREIGN KEY (deduction_type_id)
                REFERENCES DeductionType(deduction_type_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );

    if (!deduction_column_exists($pdo, 'DeductionType', 'default_amount')) {
        $pdo->exec('ALTER TABLE DeductionType ADD COLUMN default_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00 AFTER deduction_name');
    }

    if (!deduction_column_exists($pdo, 'PayrollDeduction', 'amount')) {
        $pdo->exec('ALTER TABLE PayrollDeduction ADD COLUMN amount DECIMAL(10,2) NULL AFTER deduction_type_id');
    }

    $typeColumns = [
        'calculation_type' => "VARCHAR(20) NOT NULL DEFAULT 'fixed' AFTER default_amount",
        'default_rate' => 'DECIMAL(9,4) NOT NULL DEFAULT 0.0000 AFTER calculation_type',
        'basis' => "VARCHAR(40) NOT NULL DEFAULT 'basic_salary' AFTER default_rate",
        'is_recurring' => 'TINYINT(1) NOT NULL DEFAULT 0 AFTER basis',
        'is_active' => 'TINYINT(1) NOT NULL DEFAULT 1 AFTER is_recurring',
    ];

    foreach ($typeColumns as $column => $definition) {
        if (!deduction_column_exists($pdo, 'DeductionType', $column)) {
            $pdo->exec("ALTER TABLE DeductionType ADD COLUMN {$column} {$definition}");
        }
    }

    $pdo->exec(
        'CREATE TABLE IF NOT EXISTS EmployeeDeduction (
            employee_deduction_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
            employee_id INT UNSIGNED NOT NULL,
            deduction_type_id INT NOT NULL,
            amount DECIMAL(12,2) NULL,
            rate DECIMAL(9,4) NULL,
            calculation_type VARCHAR(20) NOT NULL DEFAULT "fixed",
            basis VARCHAR(40) NOT NULL DEFAULT "basic_salary",
            frequency VARCHAR(30) NOT NULL DEFAULT "monthly",
            effective_start DATE NULL,
            effective_end DATE NULL,
            is_recurring TINYINT(1) NOT NULL DEFAULT 1,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            remarks TEXT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (employee_deduction_id),
            KEY idx_employee_deductions_employee (employee_id),
            KEY idx_employee_deductions_type (deduction_type_id),
            KEY idx_employee_deductions_active (is_active, is_recurring),
            CONSTRAINT fk_employee_deductions_employee
                FOREIGN KEY (employee_id) REFERENCES employees(id),
            CONSTRAINT fk_employee_deductions_type
                FOREIGN KEY (deduction_type_id) REFERENCES DeductionType(deduction_type_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
    );
}

function deduction_seed_defaults(PDO $pdo): void
{
    $defaults = [
        'Government Contributions' => [
            'Withholding Tax',
            'SSS',
            'GSIS',
            'HDMF',
            'Pag-IBIG',
            'PHIC',
            'PhilHealth',
        ],
        'Attendance Deductions' => [
            'Late Deduction',
            'Absence Deduction',
            'Undertime Deduction',
        ],
        'Loan Deductions' => [
            'Manual Cash Advance Adjustment',
            'Laptop Loan',
            'Other Deductions',
            'Emergency Loan',
            'Policy Loan',
            'Consolidated Loan',
            'Salary Loan',
            'Housing Loan',
            'Pension Loan',
            'GSIS Financial Assistance Loan (GFAL)',
            'Multi-Purpose Loan (MPL)',
            'Calamity Loan',
        ],
    ];

    foreach ($defaults as $categoryName => $deductionNames) {
        $categoryId = deduction_resolve_category($pdo, $categoryName);
        foreach ($deductionNames as $deductionName) {
            deduction_resolve_type($pdo, $categoryId, $deductionName, 0.0);
        }
    }
}

function deduction_resolve_category(PDO $pdo, string $categoryName): int
{
    $categoryName = deduction_text($categoryName);
    if ($categoryName === '') {
        json_response([
            'success' => false,
            'message' => 'Deduction category is required.',
        ], 422);
    }

    $statement = $pdo->prepare(
        'SELECT deduction_category_id
         FROM DeductionCategory
         WHERE LOWER(category_name) = LOWER(:category_name)
         ORDER BY deduction_category_id
         LIMIT 1'
    );
    $statement->execute([':category_name' => $categoryName]);
    $categoryId = (int)$statement->fetchColumn();

    if ($categoryId > 0) {
        return $categoryId;
    }

    $insert = $pdo->prepare('INSERT INTO DeductionCategory (category_name) VALUES (:category_name)');
    $insert->execute([':category_name' => $categoryName]);

    return (int)$pdo->lastInsertId();
}

function deduction_category_exists(PDO $pdo, int $categoryId): bool
{
    $statement = $pdo->prepare('SELECT COUNT(*) FROM DeductionCategory WHERE deduction_category_id = :category_id');
    $statement->execute([':category_id' => $categoryId]);

    return (int)$statement->fetchColumn() > 0;
}

function deduction_resolve_type(PDO $pdo, int $categoryId, string $deductionName, float $defaultAmount = 0.0): int
{
    $deductionName = deduction_text($deductionName);
    if ($categoryId <= 0 || !deduction_category_exists($pdo, $categoryId)) {
        json_response([
            'success' => false,
            'message' => 'Deduction category was not found.',
        ], 422);
    }

    if ($deductionName === '') {
        json_response([
            'success' => false,
            'message' => 'Deduction name is required.',
        ], 422);
    }

    $statement = $pdo->prepare(
        'SELECT deduction_type_id
         FROM DeductionType
         WHERE deduction_category_id = :category_id
           AND LOWER(deduction_name) = LOWER(:deduction_name)
         ORDER BY deduction_type_id
         LIMIT 1'
    );
    $statement->execute([
        ':category_id' => $categoryId,
        ':deduction_name' => $deductionName,
    ]);
    $typeId = (int)$statement->fetchColumn();

    if ($typeId > 0) {
        return $typeId;
    }

    $insert = $pdo->prepare(
        'INSERT INTO DeductionType (deduction_category_id, deduction_name, default_amount)
         VALUES (:category_id, :deduction_name, :default_amount)'
    );
    $insert->execute([
        ':category_id' => $categoryId,
        ':deduction_name' => $deductionName,
        ':default_amount' => deduction_decimal_string($defaultAmount),
    ]);

    return (int)$pdo->lastInsertId();
}

function deduction_type_exists(PDO $pdo, int $deductionTypeId): bool
{
    $statement = $pdo->prepare('SELECT COUNT(*) FROM DeductionType WHERE deduction_type_id = :deduction_type_id');
    $statement->execute([':deduction_type_id' => $deductionTypeId]);

    return (int)$statement->fetchColumn() > 0;
}

function deduction_fetch_payroll(PDO $pdo, int $payrollId): ?array
{
    if (!deduction_table_exists($pdo, 'Payroll')) {
        return null;
    }

    $statement = $pdo->prepare('SELECT * FROM Payroll WHERE payroll_id = :payroll_id LIMIT 1');
    $statement->execute([':payroll_id' => $payrollId]);
    $payroll = $statement->fetch();

    return $payroll ?: null;
}

function deduction_require_editable_payroll(PDO $pdo, int $payrollId): array
{
    $payroll = deduction_fetch_payroll($pdo, $payrollId);
    if ($payroll === null) {
        json_response([
            'success' => false,
            'message' => 'Payroll record was not found.',
        ], 404);
    }

    $status = deduction_text($payroll['status'] ?? '');
    if (!in_array($status, DEDUCTION_EDITABLE_PAYROLL_STATUSES, true)) {
        json_response([
            'success' => false,
            'message' => 'Only draft or pending payroll records can have deductions edited.',
        ], 422);
    }

    return $payroll;
}

function deduction_recalculate_payroll(PDO $pdo, int $payrollId): void
{
    $amountExpression = deduction_column_exists($pdo, 'PayrollDeduction', 'amount')
        ? 'COALESCE(pd.amount, dt.default_amount, 0.00)'
        : 'COALESCE(dt.default_amount, 0.00)';

    $statement = $pdo->prepare(
        "SELECT COALESCE(SUM({$amountExpression}), 0.00)
         FROM PayrollDeduction pd
         INNER JOIN DeductionType dt ON dt.deduction_type_id = pd.deduction_type_id
         WHERE pd.payroll_id = :payroll_id"
    );
    $statement->execute([':payroll_id' => $payrollId]);
    $totalDeduction = deduction_decimal($statement->fetchColumn());

    $update = $pdo->prepare(
        'UPDATE Payroll
         SET total_deduction = :total_deduction,
             net_pay = COALESCE(gross_pay, 0.00) + COALESCE(total_allowance, 0.00) - :total_deduction
         WHERE payroll_id = :payroll_id'
    );
    $update->execute([
        ':total_deduction' => deduction_decimal_string($totalDeduction),
        ':payroll_id' => $payrollId,
    ]);
}

function deduction_list_categories(PDO $pdo): array
{
    return $pdo->query(
        'SELECT
            dc.deduction_category_id AS categoryId,
            dc.category_name AS categoryName,
            COUNT(dt.deduction_type_id) AS typeCount
         FROM DeductionCategory dc
         LEFT JOIN DeductionType dt ON dt.deduction_category_id = dc.deduction_category_id
         GROUP BY dc.deduction_category_id, dc.category_name
         ORDER BY dc.category_name ASC'
    )->fetchAll();
}

function deduction_list_types(PDO $pdo, ?int $categoryId = null): array
{
    $where = '';
    $params = [];

    if ($categoryId !== null && $categoryId > 0) {
        $where = 'WHERE dt.deduction_category_id = :category_id';
        $params[':category_id'] = $categoryId;
    }

    $statement = $pdo->prepare(
        'SELECT
            dt.deduction_type_id AS deductionTypeId,
            dt.deduction_category_id AS categoryId,
            dc.category_name AS categoryName,
            dt.deduction_name AS deductionName,
            dt.default_amount AS defaultAmount,
            dt.calculation_type AS calculationType,
            dt.default_rate AS defaultRate,
            dt.basis,
            dt.is_recurring AS isRecurring,
            dt.is_active AS isActive,
            COUNT(pd.payroll_deduction_id) AS usageCount
         FROM DeductionType dt
         INNER JOIN DeductionCategory dc ON dc.deduction_category_id = dt.deduction_category_id
         LEFT JOIN PayrollDeduction pd ON pd.deduction_type_id = dt.deduction_type_id
         ' . $where . '
         GROUP BY dt.deduction_type_id, dt.deduction_category_id, dc.category_name, dt.deduction_name, dt.default_amount,
                  dt.calculation_type, dt.default_rate, dt.basis, dt.is_recurring, dt.is_active
         ORDER BY dc.category_name ASC, dt.deduction_name ASC'
    );
    $statement->execute($params);

    return $statement->fetchAll();
}

function deduction_list_payroll_deductions(PDO $pdo, int $payrollId): array
{
    $amountExpression = deduction_column_exists($pdo, 'PayrollDeduction', 'amount')
        ? 'COALESCE(pd.amount, dt.default_amount, 0.00)'
        : 'COALESCE(dt.default_amount, 0.00)';

    $statement = $pdo->prepare(
        "SELECT
            pd.payroll_deduction_id AS payrollDeductionId,
            pd.payroll_id AS payrollId,
            pd.deduction_type_id AS deductionTypeId,
            dt.deduction_name AS deductionName,
            dc.deduction_category_id AS categoryId,
            dc.category_name AS categoryName,
            {$amountExpression} AS amount
         FROM PayrollDeduction pd
         INNER JOIN DeductionType dt ON dt.deduction_type_id = pd.deduction_type_id
         INNER JOIN DeductionCategory dc ON dc.deduction_category_id = dt.deduction_category_id
         WHERE pd.payroll_id = :payroll_id
         ORDER BY pd.payroll_deduction_id ASC"
    );
    $statement->execute([':payroll_id' => $payrollId]);

    return $statement->fetchAll();
}

function deduction_find_payroll_deduction(PDO $pdo, int $payrollDeductionId): ?array
{
    $statement = $pdo->prepare('SELECT * FROM PayrollDeduction WHERE payroll_deduction_id = :id LIMIT 1');
    $statement->execute([':id' => $payrollDeductionId]);
    $row = $statement->fetch();

    return $row ?: null;
}

function deduction_payload_type(PDO $pdo, array $body): array
{
    $categoryId = deduction_int($body['categoryId'] ?? $body['deductionCategoryId'] ?? $body['deduction_category_id'] ?? 0);
    $categoryName = deduction_text($body['categoryName'] ?? $body['category'] ?? '');
    $deductionName = deduction_text($body['deductionName'] ?? $body['deduction_name'] ?? $body['name'] ?? '');
    $defaultAmount = deduction_decimal($body['defaultAmount'] ?? $body['default_amount'] ?? 0, 'Default amount');
    $calculationType = strtolower(deduction_text($body['calculationType'] ?? $body['calculation_type'] ?? 'fixed'));
    $defaultRate = deduction_decimal($body['defaultRate'] ?? $body['default_rate'] ?? 0, 'Default rate');
    $basis = deduction_text($body['basis'] ?? 'basic_salary') ?: 'basic_salary';
    $isRecurring = deduction_bool_value($body['isRecurring'] ?? $body['is_recurring'] ?? null, false);
    $isActive = deduction_bool_value($body['isActive'] ?? $body['is_active'] ?? null, true);

    if (!in_array($calculationType, ['fixed', 'percentage'], true)) {
        json_response([
            'success' => false,
            'message' => 'Calculation type must be fixed or percentage.',
        ], 422);
    }

    if ($categoryId <= 0 && $categoryName !== '') {
        $categoryId = deduction_resolve_category($pdo, $categoryName);
    }

    if ($categoryId <= 0 || !deduction_category_exists($pdo, $categoryId)) {
        json_response([
            'success' => false,
            'message' => 'Deduction category is required.',
        ], 422);
    }

    if ($deductionName === '') {
        json_response([
            'success' => false,
            'message' => 'Deduction name is required.',
        ], 422);
    }

    return [
        'categoryId' => $categoryId,
        'deductionName' => $deductionName,
        'defaultAmount' => $defaultAmount,
        'calculationType' => $calculationType,
        'defaultRate' => $defaultRate,
        'basis' => $basis,
        'isRecurring' => $isRecurring,
        'isActive' => $isActive,
    ];
}

function deduction_create_category(PDO $pdo, array $body): void
{
    $categoryName = deduction_text($body['categoryName'] ?? $body['category_name'] ?? $body['name'] ?? '');
    $categoryId = deduction_resolve_category($pdo, $categoryName);

    json_response([
        'success' => true,
        'message' => 'Deduction category saved.',
        'categoryId' => $categoryId,
        'categories' => deduction_list_categories($pdo),
    ], 201);
}

function deduction_update_category(PDO $pdo, array $body): void
{
    $categoryId = deduction_int($body['categoryId'] ?? $body['deductionCategoryId'] ?? $body['deduction_category_id'] ?? 0);
    $categoryName = deduction_text($body['categoryName'] ?? $body['category_name'] ?? $body['name'] ?? '');

    if ($categoryId <= 0 || !deduction_category_exists($pdo, $categoryId)) {
        json_response([
            'success' => false,
            'message' => 'Deduction category was not found.',
        ], 404);
    }

    if ($categoryName === '') {
        json_response([
            'success' => false,
            'message' => 'Deduction category is required.',
        ], 422);
    }

    $statement = $pdo->prepare(
        'UPDATE DeductionCategory
         SET category_name = :category_name
         WHERE deduction_category_id = :category_id'
    );
    $statement->execute([
        ':category_name' => $categoryName,
        ':category_id' => $categoryId,
    ]);

    json_response([
        'success' => true,
        'message' => 'Deduction category updated.',
        'categories' => deduction_list_categories($pdo),
    ]);
}

function deduction_create_type(PDO $pdo, array $body): void
{
    $payload = deduction_payload_type($pdo, $body);
    $deductionTypeId = deduction_resolve_type($pdo, $payload['categoryId'], $payload['deductionName'], $payload['defaultAmount']);

    $statement = $pdo->prepare(
        'UPDATE DeductionType
         SET default_amount = :default_amount,
             calculation_type = :calculation_type,
             default_rate = :default_rate,
             basis = :basis,
             is_recurring = :is_recurring,
             is_active = :is_active
         WHERE deduction_type_id = :deduction_type_id'
    );
    $statement->execute([
        ':default_amount' => deduction_decimal_string($payload['defaultAmount']),
        ':calculation_type' => $payload['calculationType'],
        ':default_rate' => deduction_rate_string($payload['defaultRate']),
        ':basis' => $payload['basis'],
        ':is_recurring' => $payload['isRecurring'] ? 1 : 0,
        ':is_active' => $payload['isActive'] ? 1 : 0,
        ':deduction_type_id' => $deductionTypeId,
    ]);

    json_response([
        'success' => true,
        'message' => 'Deduction type saved.',
        'deductionTypeId' => $deductionTypeId,
        'types' => deduction_list_types($pdo),
    ], 201);
}

function deduction_update_type(PDO $pdo, array $body): void
{
    $deductionTypeId = deduction_int($body['deductionTypeId'] ?? $body['deduction_type_id'] ?? 0);
    if ($deductionTypeId <= 0 || !deduction_type_exists($pdo, $deductionTypeId)) {
        json_response([
            'success' => false,
            'message' => 'Deduction type was not found.',
        ], 404);
    }

    $payload = deduction_payload_type($pdo, $body);

    $statement = $pdo->prepare(
        'UPDATE DeductionType
         SET deduction_category_id = :category_id,
             deduction_name = :deduction_name,
             default_amount = :default_amount,
             calculation_type = :calculation_type,
             default_rate = :default_rate,
             basis = :basis,
             is_recurring = :is_recurring,
             is_active = :is_active
         WHERE deduction_type_id = :deduction_type_id'
    );
    $statement->execute([
        ':category_id' => $payload['categoryId'],
        ':deduction_name' => $payload['deductionName'],
        ':default_amount' => deduction_decimal_string($payload['defaultAmount']),
        ':calculation_type' => $payload['calculationType'],
        ':default_rate' => deduction_rate_string($payload['defaultRate']),
        ':basis' => $payload['basis'],
        ':is_recurring' => $payload['isRecurring'] ? 1 : 0,
        ':is_active' => $payload['isActive'] ? 1 : 0,
        ':deduction_type_id' => $deductionTypeId,
    ]);

    json_response([
        'success' => true,
        'message' => 'Deduction type updated.',
        'types' => deduction_list_types($pdo),
    ]);
}

function deduction_create_payroll_deduction(PDO $pdo, array $body): void
{
    $payrollId = deduction_int($body['payrollId'] ?? $body['payroll_id'] ?? 0);
    deduction_require_editable_payroll($pdo, $payrollId);

    $deductionTypeId = deduction_int($body['deductionTypeId'] ?? $body['deduction_type_id'] ?? 0);
    if ($deductionTypeId <= 0) {
        $payload = deduction_payload_type($pdo, $body);
        $deductionTypeId = deduction_resolve_type($pdo, $payload['categoryId'], $payload['deductionName'], $payload['defaultAmount']);
    } elseif (!deduction_type_exists($pdo, $deductionTypeId)) {
        json_response([
            'success' => false,
            'message' => 'Deduction type was not found.',
        ], 422);
    }

    $amount = deduction_decimal($body['amount'] ?? $body['defaultAmount'] ?? 0);

    $statement = $pdo->prepare(
        'INSERT INTO PayrollDeduction (payroll_id, deduction_type_id, amount)
         VALUES (:payroll_id, :deduction_type_id, :amount)'
    );
    $statement->execute([
        ':payroll_id' => $payrollId,
        ':deduction_type_id' => $deductionTypeId,
        ':amount' => deduction_decimal_string($amount),
    ]);

    deduction_recalculate_payroll($pdo, $payrollId);

    json_response([
        'success' => true,
        'message' => 'Payroll deduction added.',
        'payrollDeductionId' => (int)$pdo->lastInsertId(),
        'payrollDeductions' => deduction_list_payroll_deductions($pdo, $payrollId),
    ], 201);
}

function deduction_update_payroll_deduction(PDO $pdo, array $body): void
{
    $payrollDeductionId = deduction_int($body['payrollDeductionId'] ?? $body['payroll_deduction_id'] ?? 0);
    $existing = $payrollDeductionId > 0 ? deduction_find_payroll_deduction($pdo, $payrollDeductionId) : null;

    if ($existing === null) {
        json_response([
            'success' => false,
            'message' => 'Payroll deduction was not found.',
        ], 404);
    }

    $payrollId = (int)($existing['payroll_id'] ?? 0);
    deduction_require_editable_payroll($pdo, $payrollId);

    $deductionTypeId = deduction_int($body['deductionTypeId'] ?? $body['deduction_type_id'] ?? $existing['deduction_type_id'] ?? 0);
    if ($deductionTypeId <= 0 || !deduction_type_exists($pdo, $deductionTypeId)) {
        json_response([
            'success' => false,
            'message' => 'Deduction type was not found.',
        ], 422);
    }

    $amount = deduction_decimal($body['amount'] ?? $existing['amount'] ?? 0);

    $statement = $pdo->prepare(
        'UPDATE PayrollDeduction
         SET deduction_type_id = :deduction_type_id,
             amount = :amount
         WHERE payroll_deduction_id = :payroll_deduction_id'
    );
    $statement->execute([
        ':deduction_type_id' => $deductionTypeId,
        ':amount' => deduction_decimal_string($amount),
        ':payroll_deduction_id' => $payrollDeductionId,
    ]);

    deduction_recalculate_payroll($pdo, $payrollId);

    json_response([
        'success' => true,
        'message' => 'Payroll deduction updated.',
        'payrollDeductions' => deduction_list_payroll_deductions($pdo, $payrollId),
    ]);
}

function deduction_delete_category(PDO $pdo, int $categoryId): void
{
    if ($categoryId <= 0 || !deduction_category_exists($pdo, $categoryId)) {
        json_response([
            'success' => false,
            'message' => 'Deduction category was not found.',
        ], 404);
    }

    $statement = $pdo->prepare('SELECT COUNT(*) FROM DeductionType WHERE deduction_category_id = :category_id');
    $statement->execute([':category_id' => $categoryId]);
    if ((int)$statement->fetchColumn() > 0) {
        json_response([
            'success' => false,
            'message' => 'Deduction category cannot be deleted while deduction types use it.',
        ], 422);
    }

    $delete = $pdo->prepare('DELETE FROM DeductionCategory WHERE deduction_category_id = :category_id');
    $delete->execute([':category_id' => $categoryId]);

    json_response([
        'success' => true,
        'message' => 'Deduction category deleted.',
        'categories' => deduction_list_categories($pdo),
    ]);
}

function deduction_delete_type(PDO $pdo, int $deductionTypeId): void
{
    if ($deductionTypeId <= 0 || !deduction_type_exists($pdo, $deductionTypeId)) {
        json_response([
            'success' => false,
            'message' => 'Deduction type was not found.',
        ], 404);
    }

    $statement = $pdo->prepare('SELECT COUNT(*) FROM PayrollDeduction WHERE deduction_type_id = :deduction_type_id');
    $statement->execute([':deduction_type_id' => $deductionTypeId]);
    if ((int)$statement->fetchColumn() > 0) {
        json_response([
            'success' => false,
            'message' => 'Deduction type cannot be deleted while payroll records use it.',
        ], 422);
    }

    $delete = $pdo->prepare('DELETE FROM DeductionType WHERE deduction_type_id = :deduction_type_id');
    $delete->execute([':deduction_type_id' => $deductionTypeId]);

    json_response([
        'success' => true,
        'message' => 'Deduction type deleted.',
        'types' => deduction_list_types($pdo),
    ]);
}

function deduction_delete_payroll_deduction(PDO $pdo, int $payrollDeductionId): void
{
    $existing = $payrollDeductionId > 0 ? deduction_find_payroll_deduction($pdo, $payrollDeductionId) : null;
    if ($existing === null) {
        json_response([
            'success' => false,
            'message' => 'Payroll deduction was not found.',
        ], 404);
    }

    $payrollId = (int)($existing['payroll_id'] ?? 0);
    deduction_require_editable_payroll($pdo, $payrollId);

    $delete = $pdo->prepare('DELETE FROM PayrollDeduction WHERE payroll_deduction_id = :payroll_deduction_id');
    $delete->execute([':payroll_deduction_id' => $payrollDeductionId]);

    deduction_recalculate_payroll($pdo, $payrollId);

    json_response([
        'success' => true,
        'message' => 'Payroll deduction removed.',
        'payrollDeductions' => deduction_list_payroll_deductions($pdo, $payrollId),
    ]);
}

ensure_deduction_schema($pdo);
deduction_seed_defaults($pdo);

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($method === 'GET') {
        $payrollId = deduction_int($_GET['payrollId'] ?? $_GET['payroll_id'] ?? 0);
        $categoryId = deduction_int($_GET['categoryId'] ?? $_GET['deductionCategoryId'] ?? $_GET['deduction_category_id'] ?? 0);
        $action = deduction_text($_GET['action'] ?? '');

        if ($action === 'categories') {
            json_response([
                'success' => true,
                'categories' => deduction_list_categories($pdo),
            ]);
        }

        if ($action === 'types') {
            json_response([
                'success' => true,
                'types' => deduction_list_types($pdo, $categoryId > 0 ? $categoryId : null),
            ]);
        }

        if ($action === 'payroll' || $payrollId > 0) {
            if ($payrollId <= 0) {
                json_response([
                    'success' => false,
                    'message' => 'Payroll record is required.',
                ], 422);
            }

            json_response([
                'success' => true,
                'payrollDeductions' => deduction_list_payroll_deductions($pdo, $payrollId),
            ]);
        }

        json_response([
            'success' => true,
            'categories' => deduction_list_categories($pdo),
            'types' => deduction_list_types($pdo),
        ]);
    }

    $body = read_json_body();
    $action = deduction_text($body['action'] ?? '');

    if ($method === 'POST') {
        if ($action === 'category') {
            deduction_create_category($pdo, $body);
        }

        if ($action === 'type') {
            deduction_create_type($pdo, $body);
        }

        if ($action === 'payroll' || $action === 'payroll_deduction') {
            deduction_create_payroll_deduction($pdo, $body);
        }

        json_response([
            'success' => false,
            'message' => 'Unsupported deduction create action.',
        ], 422);
    }

    if ($method === 'PUT') {
        if ($action === 'category') {
            deduction_update_category($pdo, $body);
        }

        if ($action === 'type') {
            deduction_update_type($pdo, $body);
        }

        if ($action === 'payroll' || $action === 'payroll_deduction') {
            deduction_update_payroll_deduction($pdo, $body);
        }

        json_response([
            'success' => false,
            'message' => 'Unsupported deduction update action.',
        ], 422);
    }

    if ($method === 'DELETE') {
        $deleteBody = $body ?: read_json_body();
        $deleteAction = deduction_text($deleteBody['action'] ?? $_GET['action'] ?? '');

        if ($deleteAction === 'category') {
            deduction_delete_category($pdo, deduction_int($deleteBody['categoryId'] ?? $_GET['categoryId'] ?? 0));
        }

        if ($deleteAction === 'type') {
            deduction_delete_type($pdo, deduction_int($deleteBody['deductionTypeId'] ?? $_GET['deductionTypeId'] ?? 0));
        }

        if ($deleteAction === 'payroll' || $deleteAction === 'payroll_deduction') {
            deduction_delete_payroll_deduction($pdo, deduction_int($deleteBody['payrollDeductionId'] ?? $_GET['payrollDeductionId'] ?? 0));
        }

        json_response([
            'success' => false,
            'message' => 'Unsupported deduction delete action.',
        ], 422);
    }

    json_response([
        'success' => false,
        'message' => 'Method not allowed.',
    ], 405);
} catch (Throwable $exception) {
    error_log('Deduction API error: ' . $exception->getMessage());
    json_response([
        'success' => false,
        'message' => 'Unable to process deduction request.',
    ], 500);
}
