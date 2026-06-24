-- ============================================================
-- LEAVE MANAGEMENT SYSTEM - MySQL Database Schema
-- Based on Philippine Government CSC Leave Rules
-- ============================================================

CREATE DATABASE IF NOT EXISTS hris
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_unicode_ci;

USE hris;

SET FOREIGN_KEY_CHECKS = 0;

-- ------------------------------------------------------------
-- 1. DIVISIONS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS divisions (
    id          INT UNSIGNED    NOT NULL AUTO_INCREMENT,
    name        VARCHAR(100)    NOT NULL,
    description TEXT            NULL,
    is_archived TINYINT(1)      NOT NULL DEFAULT 0,
    code        VARCHAR(20)     NOT NULL UNIQUE,
    created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_divisions_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 2. DESIGNATIONS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS designations (
    id              INT UNSIGNED    NOT NULL AUTO_INCREMENT,
    division_id     INT UNSIGNED    NOT NULL,
    name            VARCHAR(100)    NOT NULL,
    is_archived     TINYINT(1)      NOT NULL DEFAULT 0,
    created_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_designations_division_id (division_id),
    CONSTRAINT fk_designations_division
        FOREIGN KEY (division_id) REFERENCES divisions(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 3. ROLES
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS roles (
    id          INT UNSIGNED    NOT NULL AUTO_INCREMENT,
    name        VARCHAR(100)    NOT NULL,
    created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_roles_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 4. STATUS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS status (
    id          INT UNSIGNED    NOT NULL AUTO_INCREMENT,
    name        VARCHAR(50)     NOT NULL,
    created_at  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_status_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 5. APPLICATION SETTINGS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS application_settings (
    setting_key     VARCHAR(100)    NOT NULL,
    setting_value   TEXT            NOT NULL,
    created_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO application_settings (setting_key, setting_value)
VALUES
    ('login_captcha_enabled', '1'),
    ('security_maximum_password_length', '64'),
    ('security_password_expiry_days', '90'),
    ('security_session_timeout_minutes', '30'),
    ('security_lockout_failed_attempts', '5'),
    ('security_lockout_duration_minutes', '15'),
    ('backup_automatic_enabled', '0'),
    ('backup_schedule', 'daily'),
    ('backup_file_path', 'backups'),
    ('backup_date_time', ''),
    ('system_configuration', '{"companyName":"Human Resources Information System","companyAddress":"Mines Geosciences Bureau, DENR Region X","systemProfile":"Production","developedBy":"","workWeek":["Mon","Tue","Wed","Thu","Fri"],"totalWorkHoursPerDay":12,"overtimeRules":{"regularOvertimePercent":125,"restDayOvertimePercent":130,"specialHolidayOvertimePercent":150,"regularHolidayOvertimePercent":200},"undertimeRules":{"enabled":true,"gracePeriodMinutes":0,"deductionPerHour":100}}'),
    ('loyalty_upcoming_threshold_months', '6')
ON DUPLICATE KEY UPDATE setting_value = setting_value;

-- ------------------------------------------------------------
-- 6. AUDIT LOGS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_logs (
    id              INT UNSIGNED    NOT NULL AUTO_INCREMENT,
    user_id         INT UNSIGNED    NULL,
    action          VARCHAR(150)    NOT NULL,
    ip_address      VARCHAR(45)     NULL,
    location        VARCHAR(255)    NULL,
    device          VARCHAR(120)    NULL,
    browser         VARCHAR(120)    NULL,
    os              VARCHAR(120)    NULL,
    actor_id        INT UNSIGNED    NULL,
    actor_name      VARCHAR(255)    NULL,
    actor_role      VARCHAR(100)    NULL,
    category        VARCHAR(80)     NULL,
    entity_type     VARCHAR(100)    NULL,
    entity_id       VARCHAR(100)    NULL,
    summary         TEXT            NULL,
    details_json    LONGTEXT        NULL,
    user_agent      TEXT            NULL,
    created_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_audit_logs_user_id (user_id),
    KEY idx_audit_logs_action (action),
    KEY idx_audit_logs_category (category),
    KEY idx_audit_logs_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS backup_history (
    id                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
    backup_type         ENUM('Manual', 'Automatic') NOT NULL DEFAULT 'Manual',
    file_name           VARCHAR(255) NOT NULL,
    file_path           TEXT NOT NULL,
    file_size           BIGINT UNSIGNED NOT NULL DEFAULT 0,
    status              ENUM('Completed', 'Failed', 'Deleted') NOT NULL DEFAULT 'Completed',
    error_message       TEXT NULL,
    created_by_user_id  INT UNSIGNED NULL,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at          DATETIME NULL,
    updated_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_backup_history_created_at (created_at),
    KEY idx_backup_history_type (backup_type),
    KEY idx_backup_history_status (status),
    KEY idx_backup_history_created_by (created_by_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 7. USERS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    id                      INT UNSIGNED    NOT NULL AUTO_INCREMENT,
    username                VARCHAR(100)    NOT NULL,
    email                   VARCHAR(150)    NOT NULL,
    password_hash           VARCHAR(255)    DEFAULT NULL,
    role_id                 INT UNSIGNED    NOT NULL,
    status_id               INT UNSIGNED    NOT NULL,
    must_change_password    TINYINT(1)      NOT NULL DEFAULT 0,
    password_changed_at     TIMESTAMP       NULL DEFAULT CURRENT_TIMESTAMP,
    failed_login_attempts   INT UNSIGNED    NOT NULL DEFAULT 0,
    locked_until            DATETIME        DEFAULT NULL,
    is_archived             TINYINT(1)      NOT NULL DEFAULT 0,
    created_at              TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_username (username),
    UNIQUE KEY uq_users_email (email),
    KEY idx_users_role_id (role_id),
    KEY idx_users_status_id (status_id),
    CONSTRAINT fk_users_role_id
        FOREIGN KEY (role_id) REFERENCES roles(id),
    CONSTRAINT fk_users_status_id
        FOREIGN KEY (status_id) REFERENCES status(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 8. NOTIFICATIONS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    id              INT UNSIGNED    NOT NULL AUTO_INCREMENT,
    user_id         INT UNSIGNED    NOT NULL,
    title           VARCHAR(180)    NOT NULL,
    message         TEXT            NOT NULL,
    type            VARCHAR(80)     NOT NULL,
    is_read         TINYINT(1)      NOT NULL DEFAULT 0,
    reference_id    VARCHAR(120)    NULL,
    created_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_notifications_user_id (user_id),
    KEY idx_notifications_user_read (user_id, is_read),
    KEY idx_notifications_type (type),
    KEY idx_notifications_created_at (created_at),
    CONSTRAINT fk_notifications_user_id
        FOREIGN KEY (user_id) REFERENCES users(id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 6. EMPLOYEES
-- ------------------------------------------------------------

CREATE TABLE Payroll (
    payroll_id INT PRIMARY KEY AUTO_INCREMENT,
    employee_id INT NOT NULL,
    payroll_date DATE,
    status VARCHAR(20),
    gross_pay DECIMAL(10,2),
    total_allowance DECIMAL(10,2),
    total_deduction DECIMAL(10,2),
    net_pay DECIMAL(10,2),

    FOREIGN KEY (employee_id)
        REFERENCES Employee(employee_id)
);

-- =========================================
-- ALLOWANCE
-- =========================================
CREATE TABLE Allowance (
    allowance_id INT PRIMARY KEY AUTO_INCREMENT,
    allowance_name VARCHAR(50) NOT NULL,
    amount DECIMAL(10,2) NOT NULL
);

-- =========================================
-- PAYROLL ALLOWANCE
-- =========================================
CREATE TABLE PayrollAllowance (
    payroll_allowance_id INT PRIMARY KEY AUTO_INCREMENT,
    payroll_id INT NOT NULL,
    allowance_id INT NOT NULL,

    FOREIGN KEY (payroll_id)
        REFERENCES Payroll(payroll_id),

    FOREIGN KEY (allowance_id)
        REFERENCES Allowance(allowance_id)
);

-- =========================================
-- DEDUCTION CATEGORY
-- =========================================
CREATE TABLE DeductionCategory (
    deduction_category_id INT PRIMARY KEY AUTO_INCREMENT,
    category_name VARCHAR(50) NOT NULL
);

-- =========================================
-- DEDUCTION TYPE
-- =========================================
CREATE TABLE DeductionType (
    deduction_type_id INT PRIMARY KEY AUTO_INCREMENT,
    deduction_category_id INT NOT NULL,
    deduction_name VARCHAR(100) NOT NULL,
    default_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,

    FOREIGN KEY (deduction_category_id)
        REFERENCES DeductionCategory(deduction_category_id)
);

-- =========================================
-- PAYROLL DEDUCTION
-- =========================================
CREATE TABLE PayrollDeduction (
    payroll_deduction_id INT PRIMARY KEY AUTO_INCREMENT,
    payroll_id INT NOT NULL,
    deduction_type_id INT NOT NULL,

    FOREIGN KEY (payroll_id)
        REFERENCES Payroll(payroll_id),

    FOREIGN KEY (deduction_type_id)
        REFERENCES DeductionType(deduction_type_id)
);

-- =========================================
-- INSERT ALLOWANCES
-- =========================================
INSERT INTO Allowance (allowance_name, amount) VALUES
('PERA', 2000.00),
('PRATA', 1500.00),
('MA', 1000.00),
('CA', 800.00),
('SA', 1200.00);

-- =========================================
-- INSERT DEDUCTION CATEGORIES
-- =========================================
INSERT INTO DeductionCategory (category_name) VALUES
('PHIC'),
('GSIS'),
('HDMF'),
('Withholding Tax'),
('Late Deduction'),
('Absence Deduction'),
('Other Deductions');

-- =========================================
-- INSERT DEDUCTION TYPES
-- =========================================

-- PHIC
INSERT INTO DeductionType (deduction_category_id, deduction_name, default_amount) VALUES
(1, 'Contribution', 0.00);

-- GSIS
INSERT INTO DeductionType (deduction_category_id, deduction_name, default_amount) VALUES
(2, 'L&R', 0.00),
(2, 'Emergency Loan', 0.00),
(2, 'Policy Loan', 0.00),
(2, 'GFAL', 0.00),
(2, 'MPL', 0.00),
(2, 'MPL Lite', 0.00),
(2, 'CPL', 0.00);

-- HDMF
INSERT INTO DeductionType (deduction_category_id, deduction_name, default_amount) VALUES
(3, 'Premium', 0.00),
(3, 'MPL', 0.00),
(3, 'Calamity Loan', 0.00),
(3, 'Housing Loan', 0.00),
(3, 'MP2', 0.00),
(3, 'PAG-IBIG MPL', 0.00),
(3, 'PAG-IBIG Home Equity Appreciation Loan (HEAL)', 0.00);

-- Other payroll deductions
INSERT INTO DeductionType (deduction_category_id, deduction_name, default_amount) VALUES
(7, 'LBP Loan', 0.00),
(7, 'Disallowance (COLA)', 0.00),
(7, 'Disallowance (PRAISE)', 0.00),
(7, 'Disallowance (Maternity Leave)', 0.00),
(7, 'ENRP MOWEL', 0.00),
(7, 'DBP Salary Loan', 0.00),
(7, 'UCPB Salary Loan', 0.00),
(7, 'MGBEA-X', 0.00),
(7, 'Family Support (w/ Court Order)', 0.00);

CREATE TABLE IF NOT EXISTS messages (
    Message_ID   INT UNSIGNED NOT NULL AUTO_INCREMENT,
    sender_id    INT UNSIGNED NOT NULL,
    receiver_id  INT UNSIGNED NOT NULL,
    message_text TEXT         NOT NULL,
    is_read      TINYINT(1)   NOT NULL DEFAULT 0,
    created_at   TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (Message_ID),
    KEY idx_messages_sender_receiver (sender_id, receiver_id),
    KEY idx_messages_receiver_read (receiver_id, is_read),
    KEY idx_messages_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE `employees` (
  `id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT,
  `employee_id` varchar(50) NOT NULL,
  `first_name` varchar(100) NOT NULL,
  `middle_name` varchar(100) DEFAULT NULL,
  `last_name` varchar(100) NOT NULL,
  `date_of_birth` date DEFAULT NULL,
  `address` varchar(255) DEFAULT NULL,
  `city` varchar(100) DEFAULT NULL,
  `province` varchar(100) DEFAULT NULL,
  `zip_code` varchar(20) DEFAULT NULL,
  `gender` varchar(30) DEFAULT NULL,
  `email` varchar(150) NOT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `profile_image` varchar(255) DEFAULT NULL,
  `e_signature` longtext DEFAULT NULL,
  `division_id` int(10) UNSIGNED NOT NULL,
  `designation_id` int(10) UNSIGNED NOT NULL,
  `basic_salary` decimal(12,2) DEFAULT NULL,
  `salary_rate` varchar(50) DEFAULT NULL,
  `date_hired` date DEFAULT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'Active',
  `is_archived` tinyint(1) NOT NULL DEFAULT 0,
  `employment_status` varchar(50) DEFAULT NULL,
  `pwd` tinyint(1) NOT NULL DEFAULT 0,
  `civil_status` varchar(50) DEFAULT NULL,
  `spouse_name` varchar(150) DEFAULT NULL,
  `spouse_occupation` varchar(150) DEFAULT NULL,
  `father_name` varchar(150) DEFAULT NULL,
  `mother_name` varchar(150) DEFAULT NULL,
  `highest_education` varchar(150) DEFAULT NULL,
  `school_name` varchar(180) DEFAULT NULL,
  `education_course` varchar(180) DEFAULT NULL,
  `year_graduated` varchar(20) DEFAULT NULL,
  `emergency_contact_name` varchar(150) DEFAULT NULL,
  `emergency_contact_relationship` varchar(100) DEFAULT NULL,
  `emergency_contact_phone` varchar(30) DEFAULT NULL,
  `emergency_contact_address` varchar(255) DEFAULT NULL,
  `height` decimal(5,2) DEFAULT NULL,
  `weight` decimal(5,2) DEFAULT NULL,
  `blood_type` varchar(20) DEFAULT NULL,
  `emp_gsis_id_no` varchar(50) DEFAULT NULL,
  `emp_pagibig_id_no` varchar(50) DEFAULT NULL,
  `emp_philhealth_id_no` varchar(50) DEFAULT NULL,
  `tin_no` varchar(50) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
  ,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_employees_employee_id` (`employee_id`),
  UNIQUE KEY `uq_employees_email` (`email`),
  KEY `idx_employees_division_id` (`division_id`),
  KEY `idx_employees_designation_id` (`designation_id`),
  CONSTRAINT `fk_employees_division_id` FOREIGN KEY (`division_id`) REFERENCES `divisions` (`id`),
  CONSTRAINT `fk_employees_designation_id` FOREIGN KEY (`designation_id`) REFERENCES `designations` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS cash_advance_requests (
    id                   INT UNSIGNED NOT NULL AUTO_INCREMENT,
    employee_id          INT UNSIGNED NOT NULL,
    cash_advance_amount  DECIMAL(12,2) NOT NULL,
    request_date         DATE NOT NULL,
    purpose              VARCHAR(255) NULL,
    deduction_notes      TEXT NULL,
    status               ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
    is_archived          TINYINT(1) NOT NULL DEFAULT 0,
    approved_by_user_id  INT UNSIGNED NULL,
    approved_at          DATETIME NULL,
    rejected_by_user_id  INT UNSIGNED NULL,
    rejected_at          DATETIME NULL,
    created_by_user_id   INT UNSIGNED NULL,
    created_at           TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at           TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_cash_advance_employee_id (employee_id),
    KEY idx_cash_advance_status (status),
    KEY idx_cash_advance_request_date (request_date),
    KEY idx_cash_advance_archived (is_archived),
    KEY idx_cash_advance_created_by (created_by_user_id),
    CONSTRAINT fk_cash_advance_employee
        FOREIGN KEY (employee_id) REFERENCES employees(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS loan_requests (
    id                         INT UNSIGNED NOT NULL AUTO_INCREMENT,
    employee_id                INT UNSIGNED NOT NULL,
    loan_type                  VARCHAR(120) NOT NULL,
    loan_amount                DECIMAL(12,2) NOT NULL,
    repayment_terms            VARCHAR(180) NOT NULL,
    purpose                    TEXT NULL,
    date_filed                 DATE NOT NULL,
    status                     ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
    supporting_document_name   VARCHAR(255) NULL,
    supporting_document_path   VARCHAR(500) NULL,
    supporting_document_size   INT UNSIGNED NULL,
    supporting_document_type   VARCHAR(120) NULL,
    approval_remarks           TEXT NULL,
    approved_by_user_id        INT UNSIGNED NULL,
    approved_at                DATETIME NULL,
    rejected_by_user_id        INT UNSIGNED NULL,
    rejected_at                DATETIME NULL,
    reviewed_by_user_id        INT UNSIGNED NULL,
    reviewed_at                DATETIME NULL,
    created_by_user_id         INT UNSIGNED NULL,
    updated_by_user_id         INT UNSIGNED NULL,
    is_archived                TINYINT(1) NOT NULL DEFAULT 0,
    created_at                 TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at                 TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_loan_requests_employee_id (employee_id),
    KEY idx_loan_requests_status (status),
    KEY idx_loan_requests_loan_type (loan_type),
    KEY idx_loan_requests_date_filed (date_filed),
    KEY idx_loan_requests_archived (is_archived),
    CONSTRAINT fk_loan_requests_employee
        FOREIGN KEY (employee_id) REFERENCES employees(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS loan_request_audit_trail (
    id                INT UNSIGNED NOT NULL AUTO_INCREMENT,
    loan_request_id   INT UNSIGNED NOT NULL,
    actor_user_id     INT UNSIGNED NULL,
    actor_name        VARCHAR(255) NULL,
    actor_role        VARCHAR(100) NULL,
    action            VARCHAR(80) NOT NULL,
    previous_status   ENUM('Pending', 'Approved', 'Rejected') NULL,
    new_status        ENUM('Pending', 'Approved', 'Rejected') NULL,
    remarks           TEXT NULL,
    created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_loan_audit_request_id (loan_request_id),
    KEY idx_loan_audit_created_at (created_at),
    CONSTRAINT fk_loan_audit_request
        FOREIGN KEY (loan_request_id) REFERENCES loan_requests(id)
        ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 6A. LOYALTY AWARDS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS loyalty_awards (
    id                           INT UNSIGNED NOT NULL AUTO_INCREMENT,
    employee_id                  INT UNSIGNED NOT NULL,
    milestone_years              INT UNSIGNED NOT NULL,
    award_level                  VARCHAR(120) NOT NULL,
    status                       VARCHAR(40) NOT NULL DEFAULT 'pending_approval',
    submitted_by_user_id         INT UNSIGNED NULL,
    submitted_at                 DATETIME NULL,
    approved_by_user_id          INT UNSIGNED NULL,
    approved_at                  DATETIME NULL,
    rejected_by_user_id          INT UNSIGNED NULL,
    rejected_at                  DATETIME NULL,
    rejection_reason             TEXT NULL,
    awarded_at                   DATE NULL,
    certificate_number           VARCHAR(80) NULL,
    certificate_generated_at     DATETIME NULL,
    remarks                      TEXT NULL,
    created_at                   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at                   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS loyalty_award_history (
    id                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
    loyalty_award_id    INT UNSIGNED NULL,
    employee_id         INT UNSIGNED NOT NULL,
    action              VARCHAR(80) NOT NULL,
    from_status         VARCHAR(40) NULL,
    to_status           VARCHAR(40) NULL,
    summary             TEXT NULL,
    details_json        LONGTEXT NULL,
    actor_user_id       INT UNSIGNED NULL,
    actor_name          VARCHAR(255) NULL,
    actor_role          VARCHAR(100) NULL,
    created_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 6B. EMPLOYEE IPCR
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ipcr (
    ipcr_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    employee_id INT UNSIGNED NOT NULL,
    period_from DATE NOT NULL,
    period_to DATE NOT NULL,
    output TEXT NULL,
    success_indicator TEXT NULL,
    actual_accomplishment TEXT NULL,
    remarks TEXT NULL,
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
    PRIMARY KEY (ipcr_id),
    KEY idx_ipcr_employee_id (employee_id),
    KEY idx_ipcr_is_archived (is_archived),
    KEY idx_ipcr_period (period_from, period_to),
    CONSTRAINT fk_ipcr_employee FOREIGN KEY (employee_id) REFERENCES employees(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 6B. EMPLOYEE IPCR TEMPLATES
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ipcr_templates (
    template_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    template_name VARCHAR(150) NOT NULL,
    category VARCHAR(150) NOT NULL,
    output TEXT NOT NULL,
    success_indicator TEXT NOT NULL,
    is_archived TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (template_id),
    KEY idx_ipcr_templates_name (template_name),
    KEY idx_ipcr_templates_category (category),
    KEY idx_ipcr_templates_is_archived (is_archived)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 6C. DIVISION OPCR TEMPLATES
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS opcr_templates (
    template_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    template_name VARCHAR(150) NOT NULL,
    category VARCHAR(150) NOT NULL,
    office_division TEXT NOT NULL,
    year_semester VARCHAR(100) NOT NULL DEFAULT '',
    template_status VARCHAR(50) NOT NULL DEFAULT 'Active',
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 6D. DIVISION OPCR ASSIGNMENTS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS division_opcr_assignments (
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
    assignment_status VARCHAR(50) NOT NULL DEFAULT 'Assigned',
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 6E. ATTENDANCE MANAGEMENT
--    CSV punch logs, daily attendance summaries, and adjustments
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS attendance_logs (
    id                  INT UNSIGNED    NOT NULL AUTO_INCREMENT,
    employee_id         INT UNSIGNED    NOT NULL,
    punch_at            DATETIME        NOT NULL,
    punch_type          ENUM('time_in', 'time_out') NOT NULL,
    raw_state           VARCHAR(20)     NULL,
    source              VARCHAR(50)     NOT NULL DEFAULT 'csv',
    created_by_user_id  INT UNSIGNED    NULL,
    created_at          TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_attendance_logs_punch (employee_id, punch_at, punch_type),
    KEY idx_attendance_logs_employee_date (employee_id, punch_at),
    KEY idx_attendance_logs_created_by (created_by_user_id),
    CONSTRAINT fk_attendance_logs_employee
        FOREIGN KEY (employee_id) REFERENCES employees(id),
    CONSTRAINT fk_attendance_logs_created_by
        FOREIGN KEY (created_by_user_id) REFERENCES users(id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance_daily_records (
    id                  INT UNSIGNED    NOT NULL AUTO_INCREMENT,
    employee_id         INT UNSIGNED    NOT NULL,
    attendance_date     DATE            NOT NULL,
    time_in             DATETIME        NULL,
    time_out            DATETIME        NULL,
    total_minutes       INT UNSIGNED    NOT NULL DEFAULT 0,
    late_minutes        INT UNSIGNED    NOT NULL DEFAULT 0,
    undertime_minutes   INT UNSIGNED    NOT NULL DEFAULT 0,
    status              VARCHAR(30)     NOT NULL DEFAULT 'Incomplete',
    source              ENUM('import', 'manual', 'adjusted') NOT NULL DEFAULT 'import',
    updated_by_user_id  INT UNSIGNED    NULL,
    created_at          TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_attendance_daily_employee_date (employee_id, attendance_date),
    KEY idx_attendance_daily_date (attendance_date),
    KEY idx_attendance_daily_status (status),
    KEY idx_attendance_daily_updated_by (updated_by_user_id),
    CONSTRAINT fk_attendance_daily_employee
        FOREIGN KEY (employee_id) REFERENCES employees(id),
    CONSTRAINT fk_attendance_daily_updated_by
        FOREIGN KEY (updated_by_user_id) REFERENCES users(id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS attendance_adjustments (
    id                          INT UNSIGNED    NOT NULL AUTO_INCREMENT,
    attendance_daily_record_id  INT UNSIGNED    NULL,
    employee_id                 INT UNSIGNED    NOT NULL,
    attendance_date             DATE            NOT NULL,
    requested_time_in           DATETIME        NULL,
    requested_time_out          DATETIME        NULL,
    reason                      TEXT            NOT NULL,
    status                      ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
    requested_by_user_id        INT UNSIGNED    NULL,
    reviewed_by_user_id         INT UNSIGNED    NULL,
    reviewed_at                 DATETIME        NULL,
    remarks                     TEXT            NULL,
    created_at                  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at                  TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_attendance_adjustments_employee_date (employee_id, attendance_date),
    KEY idx_attendance_adjustments_status (status),
    KEY idx_attendance_adjustments_record (attendance_daily_record_id),
    KEY idx_attendance_adjustments_requested_by (requested_by_user_id),
    KEY idx_attendance_adjustments_reviewed_by (reviewed_by_user_id),
    CONSTRAINT fk_attendance_adjustments_record
        FOREIGN KEY (attendance_daily_record_id) REFERENCES attendance_daily_records(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_attendance_adjustments_employee
        FOREIGN KEY (employee_id) REFERENCES employees(id),
    CONSTRAINT fk_attendance_adjustments_requested_by
        FOREIGN KEY (requested_by_user_id) REFERENCES users(id)
        ON DELETE SET NULL,
    CONSTRAINT fk_attendance_adjustments_reviewed_by
        FOREIGN KEY (reviewed_by_user_id) REFERENCES users(id)
        ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- ------------------------------------------------------------
-- 7. LEAVE TYPES
--    Based on CSC-prescribed leave types
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leave_types (
    leave_type_id                  INT             NOT NULL AUTO_INCREMENT,
    name                VARCHAR(100)    NOT NULL,
    code                VARCHAR(20)     NOT NULL UNIQUE,  -- e.g. VL, SL, ML, PL, SPL, FL
    description         TEXT            NULL,
    max_days_per_year   DECIMAL(5,2)    NULL,             -- NULL = no yearly cap
    is_with_pay         TINYINT(1)      NOT NULL DEFAULT 1,
    requires_approval   TINYINT(1)      NOT NULL DEFAULT 1,
    requires_attachment TINYINT(1)      NOT NULL DEFAULT 0, -- e.g. SL > 5 days needs med cert
    is_active           TINYINT(1)      NOT NULL DEFAULT 1,
    created_at          TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (leave_type_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 8. LEAVE CREDITS
--    Employee leave balance per year per leave type
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leave_credits (
    leave_credits_id                  INT             NOT NULL AUTO_INCREMENT,
    employee_id         INT UNSIGNED    NOT NULL,
    leave_type_id       INT             NOT NULL,
    year                YEAR            NOT NULL,
    total_credits       DECIMAL(6,2)    NOT NULL DEFAULT 0.00,
    used_credits        DECIMAL(6,2)    NOT NULL DEFAULT 0.00,
    remaining_credits   DECIMAL(6,2)    GENERATED ALWAYS AS (total_credits - used_credits) STORED,
    created_at          TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (leave_credits_id),
    UNIQUE KEY uq_credits (employee_id, leave_type_id, year),
    CONSTRAINT fk_credits_employee   FOREIGN KEY (employee_id)   REFERENCES employees(id),
    CONSTRAINT fk_credits_leavetype  FOREIGN KEY (leave_type_id) REFERENCES leave_types(leave_type_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 9. LEAVE REQUESTS
--    Core application table
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leave_requests (
    leave_request_id              INT             NOT NULL AUTO_INCREMENT,
    employee_id     INT UNSIGNED    NOT NULL,
    leave_type_id   INT             NOT NULL,
    start_date      DATE            NOT NULL,
    end_date        DATE            NOT NULL,
    total_days      DECIMAL(5,2)    NOT NULL,
    reason          TEXT            NULL,
    rejected_note   TEXT            NULL,
    reviewed_by_employee_id INT UNSIGNED NULL,
    approved_by_employee_id INT UNSIGNED NULL,
    status          ENUM(
                        'pending',
                        'reviewed',
                        'approved',
                        'rejected',
                        'cancelled'
                    )               NOT NULL DEFAULT 'pending',
    current_level   INT             NOT NULL DEFAULT 1,  -- which approver level is next
    requested_at    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (leave_request_id),
    CONSTRAINT fk_req_employee   FOREIGN KEY (employee_id)   REFERENCES employees(id),
    CONSTRAINT fk_req_reviewed_by_employee FOREIGN KEY (reviewed_by_employee_id) REFERENCES employees(id),
    CONSTRAINT fk_req_approved_by_employee FOREIGN KEY (approved_by_employee_id) REFERENCES employees(id),
    CONSTRAINT fk_req_leavetype  FOREIGN KEY (leave_type_id) REFERENCES leave_types(leave_type_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 10. APPROVAL HIERARCHY
--    Defines who approves at each level per department
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS approval_hierarchy (
    approval_hierarchy_id              INT             NOT NULL AUTO_INCREMENT,
    division_id   INT UNSIGNED    NOT NULL,
    level           INT             NOT NULL,       -- 1 = Immediate Supervisor, 2 = Division Chief, 3 = HRMO, etc.
    role_label      VARCHAR(100)    NOT NULL,       -- e.g. 'Immediate Supervisor', 'Division Chief', 'HRMO Officer'
    approver_id     INT UNSIGNED    NOT NULL,       -- FK to employees
    is_active       TINYINT(1)      NOT NULL DEFAULT 1,
    created_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (approval_hierarchy_id),
    UNIQUE KEY uq_hierarchy (division_id, level),
    CONSTRAINT fk_hier_division FOREIGN KEY (division_id) REFERENCES divisions(id),
    CONSTRAINT fk_hier_approver   FOREIGN KEY (approver_id)   REFERENCES employees(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 11. LEAVE APPROVALS
--    One row per approver level per leave request
--    Replaces any need for hr_approved, supervisor_approved columns
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leave_approvals (
    leave_approvals_id                  INT             NOT NULL AUTO_INCREMENT,
    leave_request_id    INT             NOT NULL,
    level               INT             NOT NULL,       -- 1, 2, 3 ...
    approver_id         INT UNSIGNED    NOT NULL,
    role_label          VARCHAR(100)    NOT NULL,       -- 'Immediate Supervisor', 'HRMO', etc.
    status              ENUM(
                            'pending',
                            'reviewed',
                            'approved',
                            'rejected'
                        )               NOT NULL DEFAULT 'pending',
    remarks             TEXT            NULL,
    acted_at            TIMESTAMP       NULL,           -- NULL = not yet acted
    created_at          TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (leave_approvals_id),
    UNIQUE KEY uq_approval (leave_request_id, level),
    CONSTRAINT fk_appr_request   FOREIGN KEY (leave_request_id) REFERENCES leave_requests(leave_request_id),
    CONSTRAINT fk_appr_approver  FOREIGN KEY (approver_id)      REFERENCES employees(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 12. LEAVE ATTACHMENTS
--    Supporting documents (e.g. medical certificate for SL)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leave_attachments (
    leave_attachments_id                  INT             NOT NULL AUTO_INCREMENT,
    leave_request_id    INT             NOT NULL,
    file_name           VARCHAR(255)    NOT NULL,
    file_path           VARCHAR(500)    NOT NULL,
    file_size           INT             NULL,           -- in bytes
    uploaded_at         TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (leave_attachments_id),
    CONSTRAINT fk_attach_request FOREIGN KEY (leave_request_id) REFERENCES leave_requests(leave_request_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 13. HOLIDAYS
--    Regular and special non-working holidays (Philippine context)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS holidays (
    holidays_id              INT             NOT NULL AUTO_INCREMENT,
    name            VARCHAR(150)    NOT NULL,
    holiday_date    DATE            NOT NULL UNIQUE,
    type            ENUM('regular','special_non_working','special_working') NOT NULL DEFAULT 'regular',
    is_recurring    TINYINT(1)      NOT NULL DEFAULT 0,  -- 1 = observed every year on same date
    created_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (holidays_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 14. TRAVEL ORDERS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS travel_orders (
    travel_order_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    employee_id INT UNSIGNED NOT NULL,
    destination VARCHAR(255) NOT NULL,
    purpose VARCHAR(255),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    assistance_labor VARCHAR(255),
    appropriations VARCHAR(255),
    remarks TEXT,
    rejected_note TEXT NULL,
    approved_by_employee_id INT UNSIGNED NULL,
    status ENUM('pending', 'approved', 'rejected', 'cancelled') NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (travel_order_id),
    KEY idx_travel_orders_employee_id (employee_id),
    KEY idx_travel_orders_status (status),
    KEY idx_travel_orders_start_date (start_date),
    KEY idx_travel_orders_approved_by_employee_id (approved_by_employee_id),
    CONSTRAINT fk_travel_orders_employee FOREIGN KEY (employee_id) REFERENCES employees(id),
    CONSTRAINT fk_travel_orders_approved_by_employee FOREIGN KEY (approved_by_employee_id) REFERENCES employees(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS pass_slip (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    employee_id INT UNSIGNED NOT NULL,
    pass_date DATE NOT NULL,
    departure_time TIME NOT NULL,
    time_returned TIME NOT NULL,
    destination VARCHAR(255) NOT NULL,
    purpose TEXT,
    status ENUM('Pending', 'Approved', 'Rejected', 'Returned') NOT NULL DEFAULT 'Pending',
    approved_by INT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_pass_slip_employee_id (employee_id),
    KEY idx_pass_slip_status (status),
    KEY idx_pass_slip_pass_date (pass_date),
    KEY idx_pass_slip_approved_by (approved_by),
    CONSTRAINT fk_pass_slip_employee FOREIGN KEY (employee_id) REFERENCES employees(id),
    CONSTRAINT fk_pass_slip_approved_by FOREIGN KEY (approved_by) REFERENCES users(id)
);

-- ------------------------------------------------------------
-- 15. COMPENSATORY TIME OFF
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS compensatory (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    employee_id INT UNSIGNED NOT NULL,
    hours_applied DECIMAL(4,2) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status ENUM('Pending', 'Approved', 'Rejected', 'Cancelled') NOT NULL DEFAULT 'Pending',
    approved_by INT UNSIGNED NULL,
    remarks TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_compensatory_employee_id (employee_id),
    KEY idx_compensatory_status (status),
    KEY idx_compensatory_start_date (start_date),
    KEY idx_compensatory_end_date (end_date),
    KEY idx_compensatory_approved_by (approved_by),
    CONSTRAINT chk_compensatory_hours CHECK (hours_applied > 0 AND hours_applied <= 4.00),
    CONSTRAINT fk_compensatory_employee FOREIGN KEY (employee_id) REFERENCES employees(id),
    CONSTRAINT fk_compensatory_approved_by FOREIGN KEY (approved_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- 16. OVERTIME
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS overtime (
    overtime_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    employee_id INT UNSIGNED NOT NULL,
    work_date DATE NOT NULL,
    hour_requested DECIMAL(5,2) NOT NULL,
    request_date DATETIME NOT NULL,
    reason VARCHAR(255) NULL,
    status ENUM('Pending', 'Approved', 'Rejected', 'Cancelled') NOT NULL DEFAULT 'Pending',
    duration DECIMAL(5,2) NOT NULL,
    approved_by INT UNSIGNED NULL,
    approved_at TIMESTAMP NULL DEFAULT NULL,
    created_by INT UNSIGNED NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (overtime_id),
    KEY idx_overtime_employee_id (employee_id),
    KEY idx_overtime_status (status),
    KEY idx_overtime_work_date (work_date),
    KEY idx_overtime_approved_by (approved_by),
    KEY idx_overtime_created_by (created_by),
    CONSTRAINT fk_overtime_employee FOREIGN KEY (employee_id) REFERENCES employees(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ------------------------------------------------------------
-- SEED DATA: Common CSC Leave Types
-- ------------------------------------------------------------
INSERT IGNORE INTO divisions (id, name, code) VALUES
(1, 'Administration', 'ADMIN');

INSERT IGNORE INTO designations (id, division_id, name, is_archived) VALUES
(1, 1, 'System Administrator', 0);

INSERT IGNORE INTO divisions (id, name, code) VALUES
(2, 'Finance & Administrative Management', 'FAM'),
(3, 'Geosciences', 'GEOSCI'),
(4, 'Mine Management Division', 'MMD'),
(5, 'Mine Safety, Environment and Social Development Division', 'MSESDD'),
(6, 'Office of the Regional Director', 'ORD');

INSERT IGNORE INTO designations (id, division_id, name, is_archived) VALUES
(2, 2, 'Accountant', 0),
(3, 2, 'Accounting Clerk', 0),
(4, 2, 'Accounting supervisor', 0),
(5, 2, 'Administrative aide', 0),
(6, 2, 'Administrative assistant', 0),
(7, 2, 'Administrative Assistant I', 0),
(8, 2, 'Administrative Assistant II', 0),
(9, 2, 'Administrative Assistant III', 0),
(10, 2, 'Chief administrative officer', 0),
(11, 2, 'HR Officer', 0),
(12, 2, 'Hr staff', 0),
(13, 2, 'Support Staff', 0),
(14, 3, 'Administrative Assistant I', 0),
(15, 3, 'Cartographer II', 0),
(16, 3, 'Division chief', 0),
(17, 3, 'Engineer', 0),
(18, 3, 'Field Staff', 0),
(19, 3, 'Science Research Specialist II', 0),
(20, 3, 'Unit Head', 0),
(21, 4, 'Administrative Assistant I', 0),
(22, 4, 'division chief', 0),
(23, 4, 'Engineer', 0),
(24, 4, 'Engineer V', 0),
(25, 4, 'field staff', 0),
(26, 4, 'unit head', 0),
(27, 5, 'Administrative Assistant I', 0),
(28, 5, 'division chief', 0),
(29, 5, 'Engineer', 0),
(30, 5, 'Engineer V', 0),
(31, 5, 'field staff', 0),
(32, 5, 'unit head', 0),
(33, 6, 'administrative assistant', 0),
(34, 6, 'Administrative Assistant I', 0),
(35, 6, 'assistant regional director', 0),
(36, 6, 'OIC Regional Director', 0),
(37, 6, 'regional director', 0),
(38, 6, 'support staff', 0);

INSERT IGNORE INTO roles (id, name) VALUES
(1, 'Admin'),
(2, 'Regionaldirector'),
(3, 'HRHead'),
(4, 'HRStaff'),
(5, 'Chief'),
(6, 'Employee');

INSERT IGNORE INTO status (id, name) VALUES
(1, 'Active'),
(2, 'Inactive');

INSERT IGNORE INTO users (
    id,
    username,
    email,
    password_hash,
    role_id,
    status_id,
    must_change_password,
    is_archived
) VALUES (
    1,
    'admin',
    'admin@hris.local',
    '$2y$10$djPltHvczb/rdPoqeYMs3.SpY7ShHFIo8UtT1grsJXCh0EUO3b4zy',
    1,
    1,
    0,
    0
);




INSERT INTO leave_types (name, code, max_days_per_year, is_with_pay, requires_approval, requires_attachment) VALUES
('Vacation Leave',              'VL',   15.00,  1, 1, 0),
('Sick Leave',                  'SL',   15.00,  1, 1, 1),
('Maternity Leave',             'ML',   105.00, 1, 1, 1),
('Paternity Leave',             'PL',   7.00,   1, 1, 1),
('Special Privilege Leave',     'SPL',  3.00,   1, 1, 0),
('Forced Leave',                'FL',   5.00,   1, 1, 0),
('Study Leave',                 'STL',  NULL,   1, 1, 1),
('Mandatory/Forced Leave',      'MFL',  5.00,   1, 1, 0),
('Solo Parent Leave',           'SOPL', 7.00,   1, 1, 1),
('10-Day VAWC Leave',           'VAWC', 10.00,  1, 1, 1),
('Rehabilitation Privilege',    'RP',   180.00, 1, 1, 1),
('Special Leave Benefits for Women', 'SLBW', 60.00, 1, 1, 1),
('Special Emergency (Calamity) Leave', 'SECL', 5.00, 1, 1, 1),
('Adoption Leave',              'AL',   60.00,  1, 1, 1),
('Rehabilitation Leave',        'RL',   NULL,   1, 1, 1),
('Leave Without Pay',           'LWOP', NULL,   0, 1, 0),
('Terminal Leave',              'TL',   NULL,   1, 1, 1);

SET FOREIGN_KEY_CHECKS = 1;
