<?php
declare(strict_types=1);

// Gmail SMTP Settings
if (!defined('SMTP_HOST')) {
    define('SMTP_HOST', 'smtp.gmail.com');
}

if (!defined('SMTP_PORT')) {
    define('SMTP_PORT', 587);
}

if (!defined('SMTP_ENCRYPTION')) {
    define('SMTP_ENCRYPTION', 'tls');
}

if (!defined('SMTP_USERNAME')) {
    define('SMTP_USERNAME', 'regionx.mgb@gmail.com');
}

if (!defined('SMTP_PASSWORD')) {
    define('SMTP_PASSWORD', 'uqbc rxny fdrx exqr');
}

if (!defined('SMTP_FROM_EMAIL')) {
    define('SMTP_FROM_EMAIL', 'regionx.mgb@gmail.com');
}

if (!defined('SMTP_FROM_NAME')) {
    define('SMTP_FROM_NAME', 'REGION X MGB');
}

// Email Settings
if (!defined('EMAIL_SUBJECT')) {
    define('EMAIL_SUBJECT', 'REGION X MGB');
}

if (!defined('CODE_EXPIRY_MINUTES')) {
    define('CODE_EXPIRY_MINUTES', 10);
}

// Security Settings
if (!defined('MAX_RESET_ATTEMPTS')) {
    define('MAX_RESET_ATTEMPTS', 3);
}

if (!defined('RATE_LIMIT_HOURS')) {
    define('RATE_LIMIT_HOURS', 1);
}

if (!defined('ALLOW_LOCAL_RESET_CODE_FALLBACK')) {
    define('ALLOW_LOCAL_RESET_CODE_FALLBACK', false);
}
