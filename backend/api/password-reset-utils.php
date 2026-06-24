<?php
declare(strict_types=1);

require_once __DIR__ . '/smtp-config.php';

use PHPMailer\PHPMailer\PHPMailer;

require_once __DIR__ . '/../../src/PHPMailer-master/src/Exception.php';
require_once __DIR__ . '/../../src/PHPMailer-master/src/PHPMailer.php';
require_once __DIR__ . '/../../src/PHPMailer-master/src/SMTP.php';

function password_reset_smtp_config(): array
{
    return [
        'host' => defined('SMTP_HOST') ? SMTP_HOST : '',
        'port' => defined('SMTP_PORT') ? (int)SMTP_PORT : 587,
        'username' => defined('SMTP_USERNAME') ? SMTP_USERNAME : '',
        'password' => defined('SMTP_PASSWORD') ? preg_replace('/\s+/', '', (string)SMTP_PASSWORD) : '',
        'from_email' => defined('SMTP_FROM_EMAIL') ? SMTP_FROM_EMAIL : '',
        'from_name' => defined('SMTP_FROM_NAME') ? SMTP_FROM_NAME : 'REGION X MGB',
        'encryption' => strtolower((string)(defined('SMTP_ENCRYPTION') ? SMTP_ENCRYPTION : 'tls')),
    ];
}

function is_local_password_reset_environment(): bool
{
    $values = [
        (string)($_SERVER['HTTP_HOST'] ?? ''),
        (string)($_SERVER['SERVER_NAME'] ?? ''),
        (string)($_SERVER['REMOTE_ADDR'] ?? ''),
    ];

    foreach ($values as $value) {
        $normalized = strtolower(trim($value));

        if (
            $normalized === 'localhost'
            || $normalized === '127.0.0.1'
            || $normalized === '::1'
            || str_starts_with($normalized, 'localhost:')
            || str_starts_with($normalized, '127.0.0.1:')
            || str_starts_with($normalized, '[::1]:')
        ) {
            return true;
        }
    }

    return false;
}

function password_reset_store(): array
{
    if (!isset($_SESSION['password_reset_codes']) || !is_array($_SESSION['password_reset_codes'])) {
        $_SESSION['password_reset_codes'] = [];
    }

    return $_SESSION['password_reset_codes'];
}

function password_reset_request_log(): array
{
    if (!isset($_SESSION['password_reset_request_log']) || !is_array($_SESSION['password_reset_request_log'])) {
        $_SESSION['password_reset_request_log'] = [];
    }

    return $_SESSION['password_reset_request_log'];
}

function password_reset_code_expiry_minutes(): int
{
    return max(1, (int)(defined('CODE_EXPIRY_MINUTES') ? CODE_EXPIRY_MINUTES : 10));
}

function password_reset_max_attempts(): int
{
    return max(1, (int)(defined('MAX_RESET_ATTEMPTS') ? MAX_RESET_ATTEMPTS : 3));
}

function password_reset_rate_limit_window_seconds(): int
{
    return max(1, (int)(defined('RATE_LIMIT_HOURS') ? RATE_LIMIT_HOURS : 1)) * 3600;
}

function trim_password_reset_request_log(array $timestamps): array
{
    $cutoff = time() - password_reset_rate_limit_window_seconds();

    return array_values(array_filter(
        $timestamps,
        static fn (mixed $timestamp): bool => (int)$timestamp >= $cutoff
    ));
}

function password_reset_request_is_rate_limited(int $userId): bool
{
    $log = password_reset_request_log();
    $timestamps = trim_password_reset_request_log($log[$userId] ?? []);

    $log[$userId] = $timestamps;
    $_SESSION['password_reset_request_log'] = $log;

    return count($timestamps) >= password_reset_max_attempts();
}

function record_password_reset_request(int $userId): void
{
    $log = password_reset_request_log();
    $timestamps = trim_password_reset_request_log($log[$userId] ?? []);
    $timestamps[] = time();
    $log[$userId] = $timestamps;
    $_SESSION['password_reset_request_log'] = $log;
}

function find_user_by_reset_identifier(PDO $pdo, string $identifier): ?array
{
    $statement = $pdo->prepare(
        'SELECT id, username, email, status_id
         FROM users
         WHERE (username = :username_identifier OR email = :email_identifier)
           AND is_archived = 0
         LIMIT 1'
    );
    $statement->execute([
        ':username_identifier' => $identifier,
        ':email_identifier' => $identifier,
    ]);
    $user = $statement->fetch();

    return $user ?: null;
}

function generate_password_reset_code(): string
{
    return str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
}

function store_password_reset_code(int $userId, string $code, ?int $expiresInMinutes = null): void
{
    $expiresInMinutes = $expiresInMinutes ?? password_reset_code_expiry_minutes();
    $store = password_reset_store();
    $store[$userId] = [
        'code_hash' => password_hash($code, PASSWORD_DEFAULT),
        'expires_at' => time() + ($expiresInMinutes * 60),
    ];
    $_SESSION['password_reset_codes'] = $store;
}

function delete_password_reset_code(int $userId): void
{
    $store = password_reset_store();
    unset($store[$userId]);
    $_SESSION['password_reset_codes'] = $store;
}

function find_matching_password_reset_code(int $userId, string $code): bool
{
    $store = password_reset_store();
    $entry = $store[$userId] ?? null;

    if (!is_array($entry)) {
        return false;
    }

    if ((int)($entry['expires_at'] ?? 0) < time()) {
        delete_password_reset_code($userId);
        return false;
    }

    return password_verify($code, (string)($entry['code_hash'] ?? ''));
}

function consume_password_reset_code(int $userId): void
{
    delete_password_reset_code($userId);
}

function password_reset_escape_html(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
}

function password_reset_embed_logo(PHPMailer $mail): ?string
{
    $logoPath = realpath(__DIR__ . '/../../public/mgb.png');

    if (!is_string($logoPath) || $logoPath === '' || !is_file($logoPath)) {
        return null;
    }

    $contentId = 'mgb-hris-logo';

    try {
        $mail->addEmbeddedImage($logoPath, $contentId, 'mgb.png', PHPMailer::ENCODING_BASE64, 'image/png');
        return $contentId;
    } catch (Throwable) {
        return null;
    }
}

function password_reset_subject(): string
{
    $configuredSubject = trim((string)(defined('EMAIL_SUBJECT') ? EMAIL_SUBJECT : ''));

    if ($configuredSubject === '' || strcasecmp($configuredSubject, 'REGION X MGB') === 0) {
        return 'REGION X MGB | HRIS Password Reset Code';
    }

    return $configuredSubject;
}

function hris_email_base_label(): string
{
    $configuredSubject = trim((string)(defined('EMAIL_SUBJECT') ? EMAIL_SUBJECT : ''));

    return $configuredSubject !== '' ? $configuredSubject : 'REGION X MGB';
}

function hris_configured_mailer(): PHPMailer
{
    $config = password_reset_smtp_config();

    if (
        $config['host'] === '' ||
        $config['username'] === '' ||
        $config['password'] === '' ||
        $config['from_email'] === ''
    ) {
        throw new RuntimeException('SMTP is not configured. Set SMTP_* values in smtp-config.php or your server environment.');
    }

    $mail = new PHPMailer(true);
    $mail->isSMTP();
    $mail->Host = $config['host'];
    $mail->SMTPAuth = true;
    $mail->Username = $config['username'];
    $mail->Password = $config['password'];
    $mail->Port = $config['port'];
    $mail->Timeout = 15;
    $mail->Timelimit = 15;
    $mail->SMTPKeepAlive = false;

    if ($config['encryption'] === 'ssl' || $config['encryption'] === 'smtps') {
        $mail->SMTPSecure = PHPMailer::ENCRYPTION_SMTPS;
    } elseif ($config['encryption'] === 'none' || $config['encryption'] === '') {
        $mail->SMTPSecure = false;
        $mail->SMTPAutoTLS = false;
    } else {
        $mail->SMTPSecure = PHPMailer::ENCRYPTION_STARTTLS;
    }

    $mail->setFrom($config['from_email'], $config['from_name']);
    $mail->CharSet = 'UTF-8';
    $mail->isHTML(true);

    return $mail;
}

function hris_format_human_date(?string $value): string
{
    $text = trim((string)($value ?? ''));

    if ($text === '') {
        return 'Not specified';
    }

    $date = DateTimeImmutable::createFromFormat('Y-m-d', $text);

    if ($date instanceof DateTimeImmutable && $date->format('Y-m-d') === $text) {
        return $date->format('F j, Y');
    }

    return $text;
}

function password_reset_html_body(string $username, string $code, int $expiresInMinutes, ?string $logoContentId = null): string
{
    $escapedUsername = password_reset_escape_html($username);
    $escapedCode = password_reset_escape_html($code);
    $expiresText = $expiresInMinutes . ' minute' . ($expiresInMinutes === 1 ? '' : 's');
    $logoMarkup = $logoContentId !== null
        ? '<img src="cid:' . password_reset_escape_html($logoContentId) . '" alt="MGB Logo" width="60" height="60" style="display:block; width:60px; height:60px; border:0; border-radius:50%;" />'
        : '<div style="width:60px; height:60px; border-radius:50%; background:#ffffff; color:#0b3323; font-size:22px; font-weight:700; line-height:60px; text-align:center;">MGB</div>';

    return implode('', [
        '<!DOCTYPE html>',
        '<html lang="en">',
        '<head>',
        '<meta charset="UTF-8" />',
        '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
        '<title>HRIS Password Reset Code</title>',
        '</head>',
        '<body style="margin:0; padding:0; background-color:#eef4f0; font-family:Arial, Helvetica, sans-serif; color:#1f2937;">',
        '<div style="display:none; max-height:0; overflow:hidden; opacity:0;">',
        'Use your 6-digit HRIS password reset code to regain access to the MGB HRIS Portal.',
        '</div>',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#eef4f0; margin:0; padding:24px 12px;">',
        '<tr>',
        '<td align="center">',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:640px; background-color:#ffffff; border-radius:24px; overflow:hidden; box-shadow:0 12px 40px rgba(15, 23, 42, 0.10);">',
        '<tr>',
        '<td style="background-color:#0b3323; padding:0;">',
        '<div style="height:8px; background-color:#0d47a1;"></div>',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">',
        '<tr>',
        '<td style="padding:28px 32px 24px 32px;">',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">',
        '<tr>',
        '<td style="vertical-align:middle; width:76px;">',
        $logoMarkup,
        '</td>',
        '<td style="vertical-align:middle; padding-left:18px;">',
        '<div style="font-size:12px; letter-spacing:2px; text-transform:uppercase; color:#cce3d4; font-weight:700;">Authorized Access</div>',
        '<div style="font-size:28px; line-height:34px; font-weight:800; color:#ffffff; margin-top:6px;">MGB HRIS Portal</div>',
        '<div style="font-size:14px; line-height:22px; color:#d8f0e0; margin-top:8px;">Region X Mines and Geosciences Bureau password recovery</div>',
        '</td>',
        '</tr>',
        '</table>',
        '</td>',
        '</tr>',
        '</table>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:36px 32px 12px 32px;">',
        '<div style="font-size:18px; line-height:28px; color:#111827;">Hello <span style="font-weight:700; color:#0d47a1;">', $escapedUsername, '</span>,</div>',
        '<div style="font-size:16px; line-height:28px; color:#374151; margin-top:18px;">Use this 6-digit code to reset your HRIS password.</div>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:8px 32px 12px 32px;">',
        '<div style="border:1px solid #d7e5dc; border-radius:22px; background:linear-gradient(135deg, #f8fbf8 0%, #eef7f1 100%); padding:24px; text-align:center;">',
        '<div style="font-size:12px; line-height:18px; letter-spacing:2px; text-transform:uppercase; color:#5f7a67; font-weight:700;">Reset Code</div>',
        '<div style="font-size:38px; line-height:44px; letter-spacing:8px; font-weight:800; color:#1f2937; margin-top:12px;">', $escapedCode, '</div>',
        '<div style="font-size:14px; line-height:22px; color:#4b5563; margin-top:14px;">This code expires in <strong>', password_reset_escape_html($expiresText), '</strong>.</div>',
        '</div>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:12px 32px 0 32px;">',
        '<div style="border-left:4px solid #0d47a1; background-color:#f8fafc; border-radius:16px; padding:16px 18px;">',
        '<div style="font-size:14px; line-height:24px; color:#334155;">After resetting your password, return to the <strong>MGB HRIS Portal</strong> and sign in with your new password.</div>',
        '</div>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:24px 32px 12px 32px;">',
        '<div style="font-size:14px; line-height:24px; color:#4b5563;">If you did not request a password reset, you can safely ignore this email.</div>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:20px 32px 32px 32px;">',
        '<div style="height:1px; background-color:#e5e7eb;"></div>',
        '<div style="font-size:12px; line-height:20px; color:#6b7280; margin-top:18px;">DENR - Mines and Geosciences Bureau Region X</div>',
        '<div style="font-size:12px; line-height:20px; color:#94a3b8;">This is an automated security message from the HRIS password recovery service.</div>',
        '</td>',
        '</tr>',
        '</table>',
        '</td>',
        '</tr>',
        '</table>',
        '</body>',
        '</html>',
    ]);
}

function password_reset_text_body(string $username, string $code, int $expiresInMinutes): string
{
    $expiresText = $expiresInMinutes . ' minute' . ($expiresInMinutes === 1 ? '' : 's');

    return "REGION X MGB - MGB HRIS Portal\n"
        . "Hello {$username},\n\n"
        . "Use this 6-digit code to reset your HRIS password: {$code}\n"
        . "This code expires in {$expiresText}.\n\n"
        . "After resetting your password, return to the MGB HRIS Portal and sign in with your new password.\n\n"
        . "If you did not request this, you can ignore this email.";
}

function leave_request_rejection_subject(): string
{
    return hris_email_base_label() . ' | Leave Request Rejected';
}

function leave_request_rejection_html_body(
    string $employeeName,
    string $leaveType,
    string $division,
    string $startDate,
    string $endDate,
    string $numberOfDays,
    string $reason,
    string $rejectedNote,
    ?string $logoContentId = null
): string {
    $escapedEmployeeName = password_reset_escape_html($employeeName);
    $escapedLeaveType = password_reset_escape_html($leaveType);
    $escapedDivision = password_reset_escape_html($division !== '' ? $division : 'Not specified');
    $escapedStartDate = password_reset_escape_html(hris_format_human_date($startDate));
    $escapedEndDate = password_reset_escape_html(hris_format_human_date($endDate));
    $escapedNumberOfDays = password_reset_escape_html($numberOfDays !== '' ? $numberOfDays : 'Not specified');
    $escapedReason = nl2br(password_reset_escape_html($reason !== '' ? $reason : 'No leave reason was provided.'), false);
    $escapedRejectedNote = nl2br(password_reset_escape_html($rejectedNote), false);
    $logoMarkup = $logoContentId !== null
        ? '<img src="cid:' . password_reset_escape_html($logoContentId) . '" alt="MGB Logo" width="60" height="60" style="display:block; width:60px; height:60px; border:0; border-radius:50%;" />'
        : '<div style="width:60px; height:60px; border-radius:50%; background:#ffffff; color:#0b3323; font-size:22px; font-weight:700; line-height:60px; text-align:center;">MGB</div>';

    return implode('', [
        '<!DOCTYPE html>',
        '<html lang="en">',
        '<head>',
        '<meta charset="UTF-8" />',
        '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
        '<title>Leave Request Rejected</title>',
        '</head>',
        '<body style="margin:0; padding:0; background-color:#eef4f0; font-family:Arial, Helvetica, sans-serif; color:#1f2937;">',
        '<div style="display:none; max-height:0; overflow:hidden; opacity:0;">',
        'Your leave request has been reviewed and marked as rejected in the MGB HRIS Portal.',
        '</div>',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#eef4f0; margin:0; padding:24px 12px;">',
        '<tr>',
        '<td align="center">',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:640px; background-color:#ffffff; border-radius:24px; overflow:hidden; box-shadow:0 12px 40px rgba(15, 23, 42, 0.10);">',
        '<tr>',
        '<td style="background-color:#0b3323; padding:0;">',
        '<div style="height:8px; background-color:#0d47a1;"></div>',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">',
        '<tr>',
        '<td style="padding:28px 32px 24px 32px;">',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">',
        '<tr>',
        '<td style="vertical-align:middle; width:76px;">',
        $logoMarkup,
        '</td>',
        '<td style="vertical-align:middle; padding-left:18px;">',
        '<div style="font-size:12px; letter-spacing:2px; text-transform:uppercase; color:#cce3d4; font-weight:700;">Authorized Access</div>',
        '<div style="font-size:28px; line-height:34px; font-weight:800; color:#ffffff; margin-top:6px;">MGB HRIS Portal</div>',
        '<div style="font-size:14px; line-height:22px; color:#d8f0e0; margin-top:8px;">Region X Mines and Geosciences Bureau leave request update</div>',
        '</td>',
        '</tr>',
        '</table>',
        '</td>',
        '</tr>',
        '</table>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:36px 32px 12px 32px;">',
        '<div style="font-size:18px; line-height:28px; color:#111827;">Hello <span style="font-weight:700; color:#0d47a1;">', $escapedEmployeeName, '</span>,</div>',
        '<div style="font-size:16px; line-height:28px; color:#374151; margin-top:18px;">Your leave request has been reviewed and was not approved at this time.</div>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:8px 32px 12px 32px;">',
        '<div style="border:1px solid #d7e5dc; border-radius:22px; background:linear-gradient(135deg, #f8fbf8 0%, #eef7f1 100%); padding:24px; text-align:center;">',
        '<div style="font-size:12px; line-height:18px; letter-spacing:2px; text-transform:uppercase; color:#5f7a67; font-weight:700;">Leave Request Update</div>',
        '<div style="display:inline-block; margin-top:12px; padding:6px 14px; border-radius:999px; background-color:#fee2e2; color:#991b1b; font-size:12px; line-height:18px; font-weight:700; letter-spacing:1.6px; text-transform:uppercase;">Rejected</div>',
        '<div style="font-size:14px; line-height:24px; color:#4b5563; margin-top:14px;">Administrative note from the reviewer</div>',
        '<div style="font-size:22px; line-height:32px; color:#1f2937; margin-top:12px; font-weight:800;">', $escapedRejectedNote, '</div>',
        '</div>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:18px 32px 0 32px;">',
        '<div style="border-left:4px solid #0d47a1; background-color:#f8fafc; border-radius:16px; padding:16px 18px;">',
        '<div style="font-size:12px; line-height:18px; letter-spacing:1.6px; text-transform:uppercase; color:#475569; font-weight:700;">Request Summary</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155; margin-top:10px;"><strong>Leave Type:</strong> ', $escapedLeaveType, '</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155;"><strong>Division:</strong> ', $escapedDivision, '</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155;"><strong>Start Date:</strong> ', $escapedStartDate, '</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155;"><strong>End Date:</strong> ', $escapedEndDate, '</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155;"><strong>Number of Days:</strong> ', $escapedNumberOfDays, '</div>',
        '<div style="font-size:12px; line-height:18px; letter-spacing:1.6px; text-transform:uppercase; color:#475569; font-weight:700; margin-top:16px;">Submitted Reason</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155; margin-top:10px;">', $escapedReason, '</div>',
        '</div>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:24px 32px 12px 32px;">',
        '<div style="font-size:14px; line-height:24px; color:#4b5563;">Please sign in to the <strong>MGB HRIS Portal</strong> if you need to review your request details or coordinate with your supervisor or HR office.</div>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:20px 32px 32px 32px;">',
        '<div style="height:1px; background-color:#e5e7eb;"></div>',
        '<div style="font-size:12px; line-height:20px; color:#6b7280; margin-top:18px;">DENR - Mines and Geosciences Bureau Region X</div>',
        '<div style="font-size:12px; line-height:20px; color:#94a3b8;">This is an automated notification from the HRIS leave request workflow.</div>',
        '</td>',
        '</tr>',
        '</table>',
        '</td>',
        '</tr>',
        '</table>',
        '</body>',
        '</html>',
    ]);
}

function leave_request_rejection_text_body(
    string $employeeName,
    string $leaveType,
    string $division,
    string $startDate,
    string $endDate,
    string $numberOfDays,
    string $reason,
    string $rejectedNote
): string {
    return "REGION X MGB - Leave Request Rejected\n"
        . "Hello {$employeeName},\n\n"
        . "Your leave request has been reviewed and was not approved at this time.\n\n"
        . "Administrative note: {$rejectedNote}\n\n"
        . "Leave type: {$leaveType}\n"
        . "Division: " . ($division !== '' ? $division : 'Not specified') . "\n"
        . "Start date: " . hris_format_human_date($startDate) . "\n"
        . "End date: " . hris_format_human_date($endDate) . "\n"
        . "Number of days: " . ($numberOfDays !== '' ? $numberOfDays : 'Not specified') . "\n"
        . "Submitted reason: " . ($reason !== '' ? $reason : 'No leave reason was provided.') . "\n\n"
        . "Please sign in to the MGB HRIS Portal if you need to review your request details or coordinate with your supervisor or HR office.";
}

function send_leave_request_rejection_email(
    string $recipientEmail,
    string $employeeName,
    string $leaveType,
    string $division,
    string $startDate,
    string $endDate,
    string $numberOfDays,
    string $reason,
    string $rejectedNote
): void {
    $mail = hris_configured_mailer();
    $mail->addAddress($recipientEmail);
    $mail->Subject = leave_request_rejection_subject();
    $logoContentId = password_reset_embed_logo($mail);
    $mail->Body = leave_request_rejection_html_body(
        $employeeName,
        $leaveType,
        $division,
        $startDate,
        $endDate,
        $numberOfDays,
        $reason,
        $rejectedNote,
        $logoContentId
    );
    $mail->AltBody = leave_request_rejection_text_body(
        $employeeName,
        $leaveType,
        $division,
        $startDate,
        $endDate,
        $numberOfDays,
        $reason,
        $rejectedNote
    );
    $mail->send();
}

function travel_order_rejection_subject(): string
{
    return hris_email_base_label() . ' | Travel Order Rejected';
}

function travel_order_rejection_html_body(
    string $employeeName,
    string $division,
    string $destination,
    string $purpose,
    string $startDate,
    string $endDate,
    string $assistanceLabor,
    string $appropriations,
    string $remarks,
    string $rejectedNote,
    ?string $logoContentId = null
): string {
    $escapedEmployeeName = password_reset_escape_html($employeeName);
    $escapedDivision = password_reset_escape_html($division !== '' ? $division : 'Not specified');
    $escapedDestination = password_reset_escape_html($destination !== '' ? $destination : 'Not specified');
    $escapedPurpose = nl2br(password_reset_escape_html($purpose !== '' ? $purpose : 'No travel purpose was provided.'), false);
    $escapedStartDate = password_reset_escape_html(hris_format_human_date($startDate));
    $escapedEndDate = password_reset_escape_html(hris_format_human_date($endDate));
    $escapedAssistanceLabor = password_reset_escape_html($assistanceLabor !== '' ? $assistanceLabor : 'Not specified');
    $escapedAppropriations = nl2br(password_reset_escape_html($appropriations !== '' ? $appropriations : 'Not specified'), false);
    $escapedRemarks = nl2br(password_reset_escape_html($remarks !== '' ? $remarks : 'No additional remarks were provided.'), false);
    $escapedRejectedNote = nl2br(password_reset_escape_html($rejectedNote), false);
    $logoMarkup = $logoContentId !== null
        ? '<img src="cid:' . password_reset_escape_html($logoContentId) . '" alt="MGB Logo" width="60" height="60" style="display:block; width:60px; height:60px; border:0; border-radius:50%;" />'
        : '<div style="width:60px; height:60px; border-radius:50%; background:#ffffff; color:#0b3323; font-size:22px; font-weight:700; line-height:60px; text-align:center;">MGB</div>';

    return implode('', [
        '<!DOCTYPE html>',
        '<html lang="en">',
        '<head>',
        '<meta charset="UTF-8" />',
        '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
        '<title>Travel Order Rejected</title>',
        '</head>',
        '<body style="margin:0; padding:0; background-color:#eef4f0; font-family:Arial, Helvetica, sans-serif; color:#1f2937;">',
        '<div style="display:none; max-height:0; overflow:hidden; opacity:0;">',
        'Your travel order has been reviewed and marked as rejected in the MGB HRIS Portal.',
        '</div>',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#eef4f0; margin:0; padding:24px 12px;">',
        '<tr>',
        '<td align="center">',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:640px; background-color:#ffffff; border-radius:24px; overflow:hidden; box-shadow:0 12px 40px rgba(15, 23, 42, 0.10);">',
        '<tr>',
        '<td style="background-color:#0b3323; padding:0;">',
        '<div style="height:8px; background-color:#0d47a1;"></div>',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">',
        '<tr>',
        '<td style="padding:28px 32px 24px 32px;">',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">',
        '<tr>',
        '<td style="vertical-align:middle; width:76px;">',
        $logoMarkup,
        '</td>',
        '<td style="vertical-align:middle; padding-left:18px;">',
        '<div style="font-size:12px; letter-spacing:2px; text-transform:uppercase; color:#cce3d4; font-weight:700;">Authorized Access</div>',
        '<div style="font-size:28px; line-height:34px; font-weight:800; color:#ffffff; margin-top:6px;">MGB HRIS Portal</div>',
        '<div style="font-size:14px; line-height:22px; color:#d8f0e0; margin-top:8px;">Region X Mines and Geosciences Bureau travel order update</div>',
        '</td>',
        '</tr>',
        '</table>',
        '</td>',
        '</tr>',
        '</table>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:36px 32px 12px 32px;">',
        '<div style="font-size:18px; line-height:28px; color:#111827;">Hello <span style="font-weight:700; color:#0d47a1;">', $escapedEmployeeName, '</span>,</div>',
        '<div style="font-size:16px; line-height:28px; color:#374151; margin-top:18px;">Your travel order has been reviewed and was not approved at this time.</div>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:8px 32px 12px 32px;">',
        '<div style="border:1px solid #d7e5dc; border-radius:22px; background:linear-gradient(135deg, #f8fbf8 0%, #eef7f1 100%); padding:24px; text-align:center;">',
        '<div style="font-size:12px; line-height:18px; letter-spacing:2px; text-transform:uppercase; color:#5f7a67; font-weight:700;">Travel Order Update</div>',
        '<div style="display:inline-block; margin-top:12px; padding:6px 14px; border-radius:999px; background-color:#fee2e2; color:#991b1b; font-size:12px; line-height:18px; font-weight:700; letter-spacing:1.6px; text-transform:uppercase;">Rejected</div>',
        '<div style="font-size:14px; line-height:24px; color:#4b5563; margin-top:14px;">Administrative note from the reviewer</div>',
        '<div style="font-size:22px; line-height:32px; color:#1f2937; margin-top:12px; font-weight:800;">', $escapedRejectedNote, '</div>',
        '</div>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:18px 32px 0 32px;">',
        '<div style="border-left:4px solid #0d47a1; background-color:#f8fafc; border-radius:16px; padding:16px 18px;">',
        '<div style="font-size:12px; line-height:18px; letter-spacing:1.6px; text-transform:uppercase; color:#475569; font-weight:700;">Request Summary</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155; margin-top:10px;"><strong>Destination:</strong> ', $escapedDestination, '</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155;"><strong>Division:</strong> ', $escapedDivision, '</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155;"><strong>Start Date:</strong> ', $escapedStartDate, '</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155;"><strong>End Date:</strong> ', $escapedEndDate, '</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155;"><strong>Assistance or Labor:</strong> ', $escapedAssistanceLabor, '</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155;"><strong>Appropriations:</strong> ', $escapedAppropriations, '</div>',
        '<div style="font-size:12px; line-height:18px; letter-spacing:1.6px; text-transform:uppercase; color:#475569; font-weight:700; margin-top:16px;">Purpose of Travel</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155; margin-top:10px;">', $escapedPurpose, '</div>',
        '<div style="font-size:12px; line-height:18px; letter-spacing:1.6px; text-transform:uppercase; color:#475569; font-weight:700; margin-top:16px;">Submitted Remarks</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155; margin-top:10px;">', $escapedRemarks, '</div>',
        '</div>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:24px 32px 12px 32px;">',
        '<div style="font-size:14px; line-height:24px; color:#4b5563;">Please sign in to the <strong>MGB HRIS Portal</strong> if you need to review your travel order details or coordinate with your supervisor or HR office.</div>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:20px 32px 32px 32px;">',
        '<div style="height:1px; background-color:#e5e7eb;"></div>',
        '<div style="font-size:12px; line-height:20px; color:#6b7280; margin-top:18px;">DENR - Mines and Geosciences Bureau Region X</div>',
        '<div style="font-size:12px; line-height:20px; color:#94a3b8;">This is an automated notification from the HRIS travel order workflow.</div>',
        '</td>',
        '</tr>',
        '</table>',
        '</td>',
        '</tr>',
        '</table>',
        '</body>',
        '</html>',
    ]);
}

function travel_order_rejection_text_body(
    string $employeeName,
    string $division,
    string $destination,
    string $purpose,
    string $startDate,
    string $endDate,
    string $assistanceLabor,
    string $appropriations,
    string $remarks,
    string $rejectedNote
): string {
    return hris_email_base_label() . " - Travel Order Rejected\n"
        . "Hello {$employeeName},\n\n"
        . "Your travel order has been reviewed and was not approved at this time.\n\n"
        . "Administrative note: {$rejectedNote}\n\n"
        . "Destination: " . ($destination !== '' ? $destination : 'Not specified') . "\n"
        . "Division: " . ($division !== '' ? $division : 'Not specified') . "\n"
        . "Start date: " . hris_format_human_date($startDate) . "\n"
        . "End date: " . hris_format_human_date($endDate) . "\n"
        . "Assistance or labor: " . ($assistanceLabor !== '' ? $assistanceLabor : 'Not specified') . "\n"
        . "Appropriations: " . ($appropriations !== '' ? $appropriations : 'Not specified') . "\n"
        . "Purpose of travel: " . ($purpose !== '' ? $purpose : 'No travel purpose was provided.') . "\n"
        . "Submitted remarks: " . ($remarks !== '' ? $remarks : 'No additional remarks were provided.') . "\n\n"
        . "Please sign in to the MGB HRIS Portal if you need to review your travel order details or coordinate with your supervisor or HR office.";
}

function send_travel_order_rejection_email(
    string $recipientEmail,
    string $employeeName,
    string $division,
    string $destination,
    string $purpose,
    string $startDate,
    string $endDate,
    string $assistanceLabor,
    string $appropriations,
    string $remarks,
    string $rejectedNote
): void {
    $mail = hris_configured_mailer();
    $mail->addAddress($recipientEmail);
    $mail->Subject = travel_order_rejection_subject();
    $logoContentId = password_reset_embed_logo($mail);
    $mail->Body = travel_order_rejection_html_body(
        $employeeName,
        $division,
        $destination,
        $purpose,
        $startDate,
        $endDate,
        $assistanceLabor,
        $appropriations,
        $remarks,
        $rejectedNote,
        $logoContentId
    );
    $mail->AltBody = travel_order_rejection_text_body(
        $employeeName,
        $division,
        $destination,
        $purpose,
        $startDate,
        $endDate,
        $assistanceLabor,
        $appropriations,
        $remarks,
        $rejectedNote
    );
    $mail->send();
}

function compensatory_rejection_subject(): string
{
    return hris_email_base_label() . ' | Compensatory Request Rejected';
}

function compensatory_rejection_html_body(
    string $employeeName,
    string $division,
    string $hoursApplied,
    string $startDate,
    string $endDate,
    string $remarks,
    string $rejectedNote,
    ?string $logoContentId = null
): string {
    $escapedEmployeeName = password_reset_escape_html($employeeName);
    $escapedDivision = password_reset_escape_html($division !== '' ? $division : 'Not specified');
    $escapedHoursApplied = password_reset_escape_html($hoursApplied !== '' ? $hoursApplied : 'Not specified');
    $escapedStartDate = password_reset_escape_html(hris_format_human_date($startDate));
    $escapedEndDate = password_reset_escape_html(hris_format_human_date($endDate));
    $escapedRemarks = nl2br(password_reset_escape_html($remarks !== '' ? $remarks : 'No additional remarks were provided.'), false);
    $escapedRejectedNote = nl2br(password_reset_escape_html($rejectedNote), false);
    $logoMarkup = $logoContentId !== null
        ? '<img src="cid:' . password_reset_escape_html($logoContentId) . '" alt="MGB Logo" width="60" height="60" style="display:block; width:60px; height:60px; border:0; border-radius:50%;" />'
        : '<div style="width:60px; height:60px; border-radius:50%; background:#ffffff; color:#0b3323; font-size:22px; font-weight:700; line-height:60px; text-align:center;">MGB</div>';

    return implode('', [
        '<!DOCTYPE html>',
        '<html lang="en">',
        '<head>',
        '<meta charset="UTF-8" />',
        '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
        '<title>Compensatory Request Rejected</title>',
        '</head>',
        '<body style="margin:0; padding:0; background-color:#eef4f0; font-family:Arial, Helvetica, sans-serif; color:#1f2937;">',
        '<div style="display:none; max-height:0; overflow:hidden; opacity:0;">',
        'Your compensatory time off request has been reviewed and marked as rejected in the MGB HRIS Portal.',
        '</div>',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#eef4f0; margin:0; padding:24px 12px;">',
        '<tr>',
        '<td align="center">',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:640px; background-color:#ffffff; border-radius:24px; overflow:hidden; box-shadow:0 12px 40px rgba(15, 23, 42, 0.10);">',
        '<tr>',
        '<td style="background-color:#0b3323; padding:0;">',
        '<div style="height:8px; background-color:#0d47a1;"></div>',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">',
        '<tr>',
        '<td style="padding:28px 32px 24px 32px;">',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">',
        '<tr>',
        '<td style="vertical-align:middle; width:76px;">',
        $logoMarkup,
        '</td>',
        '<td style="vertical-align:middle; padding-left:18px;">',
        '<div style="font-size:12px; letter-spacing:2px; text-transform:uppercase; color:#cce3d4; font-weight:700;">Authorized Access</div>',
        '<div style="font-size:28px; line-height:34px; font-weight:800; color:#ffffff; margin-top:6px;">MGB HRIS Portal</div>',
        '<div style="font-size:14px; line-height:22px; color:#d8f0e0; margin-top:8px;">Region X Mines and Geosciences Bureau compensatory request update</div>',
        '</td>',
        '</tr>',
        '</table>',
        '</td>',
        '</tr>',
        '</table>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:36px 32px 12px 32px;">',
        '<div style="font-size:18px; line-height:28px; color:#111827;">Hello <span style="font-weight:700; color:#0d47a1;">', $escapedEmployeeName, '</span>,</div>',
        '<div style="font-size:16px; line-height:28px; color:#374151; margin-top:18px;">Your compensatory time off request has been reviewed and was not approved at this time.</div>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:8px 32px 12px 32px;">',
        '<div style="border:1px solid #d7e5dc; border-radius:22px; background:linear-gradient(135deg, #f8fbf8 0%, #eef7f1 100%); padding:24px; text-align:center;">',
        '<div style="font-size:12px; line-height:18px; letter-spacing:2px; text-transform:uppercase; color:#5f7a67; font-weight:700;">Compensatory Request Update</div>',
        '<div style="display:inline-block; margin-top:12px; padding:6px 14px; border-radius:999px; background-color:#fee2e2; color:#991b1b; font-size:12px; line-height:18px; font-weight:700; letter-spacing:1.6px; text-transform:uppercase;">Rejected</div>',
        '<div style="font-size:14px; line-height:24px; color:#4b5563; margin-top:14px;">Administrative note from the reviewer</div>',
        '<div style="font-size:22px; line-height:32px; color:#1f2937; margin-top:12px; font-weight:800;">', $escapedRejectedNote, '</div>',
        '</div>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:18px 32px 0 32px;">',
        '<div style="border-left:4px solid #0d47a1; background-color:#f8fafc; border-radius:16px; padding:16px 18px;">',
        '<div style="font-size:12px; line-height:18px; letter-spacing:1.6px; text-transform:uppercase; color:#475569; font-weight:700;">Request Summary</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155; margin-top:10px;"><strong>Hours Applied:</strong> ', $escapedHoursApplied, '</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155;"><strong>Division:</strong> ', $escapedDivision, '</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155;"><strong>Inclusive Start Date:</strong> ', $escapedStartDate, '</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155;"><strong>Inclusive End Date:</strong> ', $escapedEndDate, '</div>',
        '<div style="font-size:12px; line-height:18px; letter-spacing:1.6px; text-transform:uppercase; color:#475569; font-weight:700; margin-top:16px;">Submitted Remarks</div>',
        '<div style="font-size:14px; line-height:24px; color:#334155; margin-top:10px;">', $escapedRemarks, '</div>',
        '</div>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:24px 32px 12px 32px;">',
        '<div style="font-size:14px; line-height:24px; color:#4b5563;">Please sign in to the <strong>MGB HRIS Portal</strong> if you need to review your compensatory request details or coordinate with your supervisor or HR office.</div>',
        '</td>',
        '</tr>',
        '<tr>',
        '<td style="padding:20px 32px 32px 32px;">',
        '<div style="height:1px; background-color:#e5e7eb;"></div>',
        '<div style="font-size:12px; line-height:20px; color:#6b7280; margin-top:18px;">DENR - Mines and Geosciences Bureau Region X</div>',
        '<div style="font-size:12px; line-height:20px; color:#94a3b8;">This is an automated notification from the HRIS compensatory request workflow.</div>',
        '</td>',
        '</tr>',
        '</table>',
        '</td>',
        '</tr>',
        '</table>',
        '</body>',
        '</html>',
    ]);
}

function compensatory_rejection_text_body(
    string $employeeName,
    string $division,
    string $hoursApplied,
    string $startDate,
    string $endDate,
    string $remarks,
    string $rejectedNote
): string {
    return hris_email_base_label() . " - Compensatory Request Rejected\n"
        . "Hello {$employeeName},\n\n"
        . "Your compensatory time off request has been reviewed and was not approved at this time.\n\n"
        . "Administrative note: {$rejectedNote}\n\n"
        . "Hours applied: " . ($hoursApplied !== '' ? $hoursApplied : 'Not specified') . "\n"
        . "Division: " . ($division !== '' ? $division : 'Not specified') . "\n"
        . "Inclusive start date: " . hris_format_human_date($startDate) . "\n"
        . "Inclusive end date: " . hris_format_human_date($endDate) . "\n"
        . "Submitted remarks: " . ($remarks !== '' ? $remarks : 'No additional remarks were provided.') . "\n\n"
        . "Please sign in to the MGB HRIS Portal if you need to review your compensatory request details or coordinate with your supervisor or HR office.";
}

function send_compensatory_rejection_email(
    string $recipientEmail,
    string $employeeName,
    string $division,
    string $hoursApplied,
    string $startDate,
    string $endDate,
    string $remarks,
    string $rejectedNote
): void {
    $mail = hris_configured_mailer();
    $mail->addAddress($recipientEmail);
    $mail->Subject = compensatory_rejection_subject();
    $logoContentId = password_reset_embed_logo($mail);
    $mail->Body = compensatory_rejection_html_body(
        $employeeName,
        $division,
        $hoursApplied,
        $startDate,
        $endDate,
        $remarks,
        $rejectedNote,
        $logoContentId
    );
    $mail->AltBody = compensatory_rejection_text_body(
        $employeeName,
        $division,
        $hoursApplied,
        $startDate,
        $endDate,
        $remarks,
        $rejectedNote
    );
    $mail->send();
}

function employee_account_activation_subject(): string
{
    return 'Mines and Geosciences Bureau | Employee Account Activation';
}

function employee_account_activation_login_url(): string
{
    $configuredUrl = trim((string)(defined('HRIS_LOGIN_URL') ? HRIS_LOGIN_URL : (getenv('HRIS_LOGIN_URL') ?: '')));

    if ($configuredUrl !== '') {
        return $configuredUrl;
    }

    $origin = trim((string)($_SERVER['HTTP_ORIGIN'] ?? ''));

    if ($origin !== '' && preg_match('#^https?://#i', $origin) === 1) {
        return rtrim($origin, '/') . '/';
    }

    $host = trim((string)($_SERVER['HTTP_HOST'] ?? ''));

    if ($host !== '') {
        $isSecure = (!empty($_SERVER['HTTPS']) && strtolower((string)$_SERVER['HTTPS']) !== 'off')
            || (string)($_SERVER['SERVER_PORT'] ?? '') === '443';
        return ($isSecure ? 'https' : 'http') . '://' . $host;
    }

    return 'https://your-hris-domain.com';
}

function employee_account_activation_value(mixed $value, string $fallback = 'Not specified'): string
{
    $text = trim((string)($value ?? ''));

    return $text !== '' ? $text : $fallback;
}

function employee_account_activation_role_label(mixed $value): string
{
    $text = trim((string)($value ?? 'Employee'));
    $token = preg_replace('/[^a-z]/', '', strtolower($text));

    return match ($token) {
        'regionaldirector', 'regionaldir' => 'Regional Director',
        'hrhead' => 'HR Head',
        'hrstaff' => 'HR Staff',
        'chief' => 'Chief',
        'admin', 'administrator', 'superadmin' => 'Admin',
        'employee', '' => 'Employee',
        default => $text,
    };
}

function employee_account_activation_html_body(
    array $employee,
    string $temporaryPassword,
    string $loginUrl,
    ?string $logoContentId = null
): string {
    $employeeName = employee_account_activation_value(
        $employee['employeeName'] ?? $employee['fullName'] ?? $employee['full_name'] ?? $employee['username'] ?? '',
        'Employee'
    );
    $employeeId = employee_account_activation_value($employee['employeeId'] ?? $employee['employee_id'] ?? '');
    $employeeEmail = employee_account_activation_value($employee['employeeEmail'] ?? $employee['email'] ?? '');
    $position = employee_account_activation_value($employee['position'] ?? $employee['designation'] ?? '');
    $division = employee_account_activation_value($employee['division'] ?? $employee['department'] ?? '');
    $accessRole = employee_account_activation_role_label($employee['accessRole'] ?? $employee['role'] ?? 'Employee');
    $organization = 'Mines and Geosciences Bureau';

    $escapedEmployeeName = password_reset_escape_html($employeeName);
    $escapedEmployeeId = password_reset_escape_html($employeeId);
    $escapedEmployeeEmail = password_reset_escape_html($employeeEmail);
    $escapedPosition = password_reset_escape_html($position);
    $escapedDivision = password_reset_escape_html($division);
    $escapedAccessRole = password_reset_escape_html($accessRole);
    $escapedOrganization = password_reset_escape_html($organization);
    $escapedTemporaryPassword = password_reset_escape_html($temporaryPassword);
    $escapedLoginUrl = password_reset_escape_html($loginUrl);
    $logoMarkup = $logoContentId !== null
        ? '<img src="cid:' . password_reset_escape_html($logoContentId) . '" alt="MGB Logo" width="60" height="60" style="display:block; width:60px; height:60px; border:0; border-radius:50%;" />'
        : '<div style="width:60px; height:60px; border-radius:50%; background:#ffffff; color:#0b3323; font-size:22px; font-weight:700; line-height:60px; text-align:center;">MGB</div>';
    $detailRow = static fn (string $label, string $value): string => implode('', [
        '<tr>',
        '<td style="padding:10px 0; color:#64748b; font-size:13px; line-height:20px; width:42%;">', $label, '</td>',
        '<td style="padding:10px 0; color:#111827; font-size:14px; line-height:20px; font-weight:700;">', $value, '</td>',
        '</tr>',
    ]);

    return implode('', [
        '<!DOCTYPE html>',
        '<html lang="en">',
        '<head>',
        '<meta charset="UTF-8" />',
        '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
        '<title>Employee Account Activation</title>',
        '</head>',
        '<body style="margin:0; padding:0; background-color:#eef4f0; font-family:Arial, Helvetica, sans-serif; color:#1f2937;">',
        '<div style="display:none; max-height:0; overflow:hidden; opacity:0;">Your HRIS account is ready. Use your temporary password for first login.</div>',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#eef4f0; margin:0; padding:24px 12px;">',
        '<tr><td align="center">',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:680px; background-color:#ffffff; border-radius:24px; overflow:hidden; box-shadow:0 12px 40px rgba(15, 23, 42, 0.10);">',
        '<tr>',
        '<td style="background-color:#0b3323; padding:0;">',
        '<div style="height:8px; background-color:#0d47a1;"></div>',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">',
        '<tr><td style="padding:28px 32px 24px 32px;">',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr>',
        '<td style="vertical-align:middle; width:76px;">', $logoMarkup, '</td>',
        '<td style="vertical-align:middle; padding-left:18px;">',
        '<div style="font-size:12px; letter-spacing:2px; text-transform:uppercase; color:#cce3d4; font-weight:700;">MINES AND GEOSCIENCES BUREAU</div>',
        '<div style="font-size:26px; line-height:34px; font-weight:800; color:#ffffff; margin-top:6px;">Employee Account Activation</div>',
        '<div style="font-size:14px; line-height:22px; color:#d8f0e0; margin-top:8px;">Your HRIS Account is Ready</div>',
        '</td>',
        '</tr></table>',
        '</td></tr>',
        '</table>',
        '</td>',
        '</tr>',
        '<tr><td style="padding:34px 32px 10px 32px;">',
        '<div style="font-size:16px; line-height:28px; color:#374151;">Welcome to the Mines and Geosciences Bureau Human Resource Information System (HRIS). Your employee account has been successfully created by the HR Administrator, and your temporary login credentials are provided below.</div>',
        '<div style="font-size:18px; line-height:28px; color:#111827; margin-top:22px;">Hello <strong style="color:#0d47a1;">', $escapedEmployeeName, '</strong>,</div>',
        '<div style="font-size:16px; line-height:28px; color:#374151; margin-top:12px;">We are pleased to inform you that your HRIS account has been successfully created. Please use the temporary password below to access the system for the first time. For security purposes, you will be required to change your password upon login.</div>',
        '</td></tr>',
        '<tr><td style="padding:16px 32px 12px 32px;">',
        '<div style="border:1px solid #d7e5dc; border-radius:22px; background-color:#f8fbf8; padding:22px;">',
        '<div style="font-size:12px; line-height:18px; letter-spacing:2px; text-transform:uppercase; color:#5f7a67; font-weight:800;">Account Information</div>',
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-top:12px; border-collapse:collapse;">',
        $detailRow('Employee Name:', $escapedEmployeeName),
        $detailRow('Employee ID:', $escapedEmployeeId),
        $detailRow('Email Address:', $escapedEmployeeEmail),
        $detailRow('Position:', $escapedPosition),
        $detailRow('Division/Section:', $escapedDivision),
        $detailRow('Access Role:', $escapedAccessRole),
        $detailRow('Organization:', $escapedOrganization),
        '</table>',
        '<div style="margin-top:16px; padding:16px; border-radius:16px; background-color:#ffffff; border:1px solid #dbe7df;">',
        '<div style="font-size:12px; line-height:18px; letter-spacing:1.8px; text-transform:uppercase; color:#64748b; font-weight:800;">Temporary Password</div>',
        '<div style="font-size:24px; line-height:32px; color:#111827; font-weight:800; margin-top:8px; word-break:break-all;">', $escapedTemporaryPassword, '</div>',
        '</div>',
        '<div style="font-size:13px; line-height:22px; color:#991b1b; margin-top:14px;"><strong>Important:</strong> This password is valid only for your initial login and must be changed immediately after accessing the system.</div>',
        '</div>',
        '</td></tr>',
        '<tr><td style="padding:16px 32px 10px 32px;">',
        '<div style="border-left:4px solid #0d47a1; background-color:#f8fafc; border-radius:16px; padding:18px;">',
        '<div style="font-size:12px; line-height:18px; letter-spacing:1.8px; text-transform:uppercase; color:#475569; font-weight:800;">Next Steps</div>',
        '<ol style="margin:12px 0 0 20px; padding:0; color:#334155; font-size:14px; line-height:24px;">',
        '<li>Click the login button below or visit the HRIS portal.</li>',
        '<li>Sign in using your registered email address and temporary password.</li>',
        '<li>Create a new secure password.</li>',
        '<li>Complete or review your employee profile information.</li>',
        '<li>Familiarize yourself with the available HRIS features.</li>',
        '</ol>',
        '</div>',
        '</td></tr>',
        '<tr><td align="center" style="padding:18px 32px 12px 32px;">',
        '<a href="', $escapedLoginUrl, '" style="display:inline-block; border-radius:999px; background-color:#0f766e; color:#ffffff; font-size:14px; line-height:18px; font-weight:800; text-decoration:none; padding:14px 24px; letter-spacing:1px; text-transform:uppercase;">Login to HRIS</a>',
        '<div style="font-size:13px; line-height:22px; color:#64748b; margin-top:14px;">Direct Login Link:<br /><a href="', $escapedLoginUrl, '" style="color:#0d47a1; word-break:break-all;">', $escapedLoginUrl, '</a></div>',
        '</td></tr>',
        '<tr><td style="padding:16px 32px 12px 32px;">',
        '<div style="border:1px solid #fde68a; background-color:#fffbeb; border-radius:16px; padding:16px 18px;">',
        '<div style="font-size:12px; line-height:18px; letter-spacing:1.8px; text-transform:uppercase; color:#92400e; font-weight:800;">Security Notice</div>',
        '<div style="font-size:14px; line-height:24px; color:#78350f; margin-top:8px;">The Mines and Geosciences Bureau will never request your password through email, phone call, chat, or text message. Do not share your login credentials with anyone. If you receive suspicious communications regarding your account, please report them to the HR Office immediately.</div>',
        '</div>',
        '</td></tr>',
        '<tr><td style="padding:14px 32px 12px 32px;">',
        '<div style="font-size:14px; line-height:24px; color:#4b5563;">For assistance or technical support, please contact your HR Administrator.</div>',
        '<div style="font-size:13px; line-height:22px; color:#64748b; margin-top:12px;">This is an automated message generated by the Mines and Geosciences Bureau Human Resource Information System (HRIS). Please do not reply to this email.</div>',
        '</td></tr>',
        '<tr><td style="padding:20px 32px 32px 32px;">',
        '<div style="height:1px; background-color:#e5e7eb;"></div>',
        '<div style="font-size:12px; line-height:20px; color:#94a3b8; margin-top:18px;">&copy; 2026 Mines and Geosciences Bureau. All Rights Reserved.</div>',
        '</td></tr>',
        '</table>',
        '</td></tr>',
        '</table>',
        '</body>',
        '</html>',
    ]);
}

function employee_account_activation_text_body(array $employee, string $temporaryPassword, string $loginUrl): string
{
    $employeeName = employee_account_activation_value(
        $employee['employeeName'] ?? $employee['fullName'] ?? $employee['full_name'] ?? $employee['username'] ?? '',
        'Employee'
    );
    $employeeId = employee_account_activation_value($employee['employeeId'] ?? $employee['employee_id'] ?? '');
    $employeeEmail = employee_account_activation_value($employee['employeeEmail'] ?? $employee['email'] ?? '');
    $position = employee_account_activation_value($employee['position'] ?? $employee['designation'] ?? '');
    $division = employee_account_activation_value($employee['division'] ?? $employee['department'] ?? '');
    $accessRole = employee_account_activation_role_label($employee['accessRole'] ?? $employee['role'] ?? 'Employee');

    return "MINES AND GEOSCIENCES BUREAU\n\n"
        . "Employee Account Activation\n\n"
        . "Your HRIS Account is Ready\n\n"
        . "Welcome to the Mines and Geosciences Bureau Human Resource Information System (HRIS). Your employee account has been successfully created by the HR Administrator, and your temporary login credentials are provided below.\n\n"
        . "Hello {$employeeName},\n\n"
        . "We are pleased to inform you that your HRIS account has been successfully created. Please use the temporary password below to access the system for the first time. For security purposes, you will be required to change your password upon login.\n\n"
        . "ACCOUNT INFORMATION\n\n"
        . "Employee Name:\n{$employeeName}\n\n"
        . "Employee ID:\n{$employeeId}\n\n"
        . "Email Address:\n{$employeeEmail}\n\n"
        . "Position:\n{$position}\n\n"
        . "Division/Section:\n{$division}\n\n"
        . "Access Role:\n{$accessRole}\n\n"
        . "Organization:\nMines and Geosciences Bureau\n\n"
        . "Temporary Password:\n{$temporaryPassword}\n\n"
        . "Important: This password is valid only for your initial login and must be changed immediately after accessing the system.\n\n"
        . "NEXT STEPS\n\n"
        . "1. Click the login button below or visit the HRIS portal.\n"
        . "2. Sign in using your registered email address and temporary password.\n"
        . "3. Create a new secure password.\n"
        . "4. Complete or review your employee profile information.\n"
        . "5. Familiarize yourself with the available HRIS features.\n\n"
        . "LOGIN TO HRIS\n\n"
        . "Access HRIS:\n{$loginUrl}\n\n"
        . "Direct Login Link:\n{$loginUrl}\n\n"
        . "SECURITY NOTICE\n\n"
        . "The Mines and Geosciences Bureau will never request your password through email, phone call, chat, or text message. Do not share your login credentials with anyone. If you receive suspicious communications regarding your account, please report them to the HR Office immediately.\n\n"
        . "For assistance or technical support, please contact your HR Administrator.\n\n"
        . "This is an automated message generated by the Mines and Geosciences Bureau Human Resource Information System (HRIS). Please do not reply to this email.\n\n"
        . "(c) 2026 Mines and Geosciences Bureau. All Rights Reserved.";
}

function send_employee_account_activation_email(
    string $recipientEmail,
    array $employee,
    string $temporaryPassword,
    ?string $loginUrl = null
): void {
    if (filter_var($recipientEmail, FILTER_VALIDATE_EMAIL) === false) {
        throw new RuntimeException('A valid employee email address is required for account activation email.');
    }

    $resolvedLoginUrl = employee_account_activation_value($loginUrl, employee_account_activation_login_url());
    $employee['employeeEmail'] = $employee['employeeEmail'] ?? $employee['email'] ?? $recipientEmail;

    $mail = hris_configured_mailer();
    $mail->addAddress($recipientEmail);
    $mail->Subject = employee_account_activation_subject();
    $logoContentId = password_reset_embed_logo($mail);
    $mail->Body = employee_account_activation_html_body($employee, $temporaryPassword, $resolvedLoginUrl, $logoContentId);
    $mail->AltBody = employee_account_activation_text_body($employee, $temporaryPassword, $resolvedLoginUrl);
    $mail->send();
}

function send_password_reset_email(string $recipientEmail, string $username, string $code, ?int $expiresInMinutes = null): void
{
    $expiresInMinutes = $expiresInMinutes ?? password_reset_code_expiry_minutes();
    $mail = hris_configured_mailer();
    $mail->addAddress($recipientEmail);
    $mail->Subject = password_reset_subject();
    $logoContentId = password_reset_embed_logo($mail);
    $mail->Body = password_reset_html_body($username, $code, $expiresInMinutes, $logoContentId);
    $mail->AltBody = password_reset_text_body($username, $code, $expiresInMinutes);
    $mail->send();
}
