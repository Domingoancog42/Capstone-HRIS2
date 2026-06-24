<?php
declare(strict_types=1);

require_once __DIR__ . '/connection-pdo.php';

$sessionUser = require_session_user();
$roleKey = hris_user_role_key($sessionUser);

if (!in_array($roleKey, ['admin', 'hrhead', 'employee'], true)) {
    json_response([
        'success' => false,
        'message' => 'You are not allowed to view payslip data.',
    ], 403);
}

require_method('GET');

function payslip_decimal_string(mixed $value): string
{
    if ($value === null || $value === '' || !is_numeric($value)) {
        return '0.00';
    }

    return number_format((float)$value, 2, '.', '');
}

function payslip_lookup_allowance_amount(PDO $pdo, string $allowanceName, float $fallback = 0.0): string
{
    $statement = $pdo->prepare(
        'SELECT amount
         FROM Allowance
         WHERE allowance_name = :allowance_name
         ORDER BY allowance_id DESC
         LIMIT 1'
    );
    $statement->execute([':allowance_name' => $allowanceName]);
    $amount = $statement->fetchColumn();

    if ($amount === false || !is_numeric($amount)) {
        return payslip_decimal_string($fallback);
    }

    return payslip_decimal_string($amount);
}

$params = [];
$employeeScopeSql = '';
$payrollJoinSql = 'LEFT JOIN (
        SELECT p.*
        FROM Payroll p
        INNER JOIN (
            SELECT employee_id, MAX(payroll_id) AS payroll_id
            FROM Payroll
            WHERE status = "Paid"
            GROUP BY employee_id
        ) latest_paid ON latest_paid.payroll_id = p.payroll_id
     ) paid ON paid.employee_id = e.id';
$orderBySql = 'ORDER BY e.last_name ASC, e.first_name ASC, e.id ASC';

if ($roleKey === 'employee') {
    $employeeRecordId = hris_session_employee_record_id($pdo, $sessionUser);

    if ($employeeRecordId === null) {
        json_response([
            'success' => false,
            'message' => 'Signed-in employee record was not found.',
        ], 422);
    }

    $employeeScopeSql = ' AND e.id = :employee_id';
    $params[':employee_id'] = $employeeRecordId;
    $payrollJoinSql = 'INNER JOIN Payroll paid ON paid.employee_id = e.id AND paid.status = "Paid"';
    $orderBySql = 'ORDER BY paid.payroll_date DESC, paid.payroll_id DESC';
}

$statement = $pdo->prepare(
    'SELECT
        e.id,
        e.employee_id AS employeeId,
        TRIM(CONCAT(e.first_name, " ", COALESCE(e.middle_name, ""), " ", e.last_name)) AS fullName,
        d.name AS department,
        des.name AS position,
        e.basic_salary AS basicSalary,
        e.salary_rate AS salaryRate,
        e.employment_status AS employmentStatus,
        paid.payroll_id AS paidPayrollId,
        paid.payroll_date AS paidPayrollDate,
        paid.status AS paidPayrollStatus,
        paid.gross_pay AS paidGrossPay,
        paid.total_deduction AS paidTotalDeduction,
        paid.net_pay AS paidNetPay
     FROM employees e
     LEFT JOIN divisions d ON d.id = e.division_id
     LEFT JOIN designations des ON des.id = e.designation_id
     ' . $payrollJoinSql . '
     WHERE e.is_archived = 0' . $employeeScopeSql . '
     ' . $orderBySql
);
$statement->execute($params);

json_response([
    'success' => true,
    'employees' => $statement->fetchAll(),
    'defaults' => [
        'pera' => payslip_lookup_allowance_amount($pdo, 'PERA', 2000.0),
    ],
]);
