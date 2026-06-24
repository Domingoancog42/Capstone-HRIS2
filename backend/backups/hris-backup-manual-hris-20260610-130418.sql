-- HRIS database backup
-- Database: hris
-- Generated at: 2026-06-10 13:04:18

SET FOREIGN_KEY_CHECKS = 0;
SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";


-- ------------------------------------------------------------
-- Table structure for `allowance`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `allowance`;
CREATE TABLE `allowance` (
  `allowance_id` int(11) NOT NULL AUTO_INCREMENT,
  `allowance_name` varchar(50) NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  PRIMARY KEY (`allowance_id`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO `allowance` (`allowance_id`, `allowance_name`, `amount`) VALUES
('1', 'PERA', '2000.00'),
('2', 'PRATA', '1500.00'),
('3', 'MA', '1000.00'),
('4', 'CA', '800.00'),
('5', 'SA', '1200.00');


-- ------------------------------------------------------------
-- Table structure for `application_settings`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `application_settings`;
CREATE TABLE `application_settings` (
  `setting_key` varchar(100) NOT NULL,
  `setting_value` text NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `application_settings` (`setting_key`, `setting_value`, `created_at`, `updated_at`) VALUES
('login_captcha_enabled', '1', '2026-06-06 14:34:06', '2026-06-06 14:34:06'),
('loyalty_upcoming_threshold_months', '6', '2026-06-06 14:34:06', '2026-06-06 14:34:06'),
('payroll_meta:1', '{\"employeeId\":\"EMP2026-0001\",\"employeeName\":\"Dodongs Estrada Ancog\",\"designation\":\"Engineer\",\"division\":\"Geosciences\",\"employmentType\":\"Regular\",\"basicSalary\":123123,\"salaryRate\":\"Monthly\",\"payPeriod\":\"Monthly\",\"startDate\":\"2026-06-01\",\"endDate\":\"2026-06-30\",\"overtimeHours\":0,\"overtimeRate\":0,\"overtimePay\":0,\"notes\":null,\"totals\":{\"basicSalary\":123123,\"totalAllowance\":2000,\"grossPay\":125123,\"totalDeduction\":0,\"netPay\":125123}}', '2026-06-10 18:28:06', '2026-06-10 18:28:06'),
('security_lockout_duration_minutes', '15', '2026-06-06 14:34:06', '2026-06-06 14:34:06'),
('security_lockout_failed_attempts', '5', '2026-06-06 14:34:06', '2026-06-06 14:34:06'),
('security_maximum_password_length', '64', '2026-06-06 14:34:06', '2026-06-06 14:34:06'),
('security_password_expiry_days', '90', '2026-06-06 14:34:06', '2026-06-06 14:34:06'),
('security_session_timeout_minutes', '30', '2026-06-06 14:34:06', '2026-06-06 14:34:06');


-- ------------------------------------------------------------
-- Table structure for `approval_hierarchy`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `approval_hierarchy`;
CREATE TABLE `approval_hierarchy` (
  `approval_hierarchy_id` int(11) NOT NULL AUTO_INCREMENT,
  `division_id` int(10) unsigned NOT NULL,
  `level` int(11) NOT NULL,
  `role_label` varchar(100) NOT NULL,
  `approver_id` int(10) unsigned NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`approval_hierarchy_id`),
  UNIQUE KEY `uq_hierarchy` (`division_id`,`level`),
  KEY `fk_hier_approver` (`approver_id`),
  CONSTRAINT `fk_hier_approver` FOREIGN KEY (`approver_id`) REFERENCES `employees` (`id`),
  CONSTRAINT `fk_hier_division` FOREIGN KEY (`division_id`) REFERENCES `divisions` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- Table structure for `attendance_adjustments`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `attendance_adjustments`;
CREATE TABLE `attendance_adjustments` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `attendance_daily_record_id` int(10) unsigned DEFAULT NULL,
  `employee_id` int(10) unsigned NOT NULL,
  `attendance_date` date NOT NULL,
  `requested_time_in` datetime DEFAULT NULL,
  `requested_time_out` datetime DEFAULT NULL,
  `reason` text NOT NULL,
  `status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `requested_by_user_id` int(10) unsigned DEFAULT NULL,
  `reviewed_by_user_id` int(10) unsigned DEFAULT NULL,
  `reviewed_at` datetime DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_attendance_adjustments_employee_date` (`employee_id`,`attendance_date`),
  KEY `idx_attendance_adjustments_status` (`status`),
  KEY `idx_attendance_adjustments_record` (`attendance_daily_record_id`),
  KEY `idx_attendance_adjustments_requested_by` (`requested_by_user_id`),
  KEY `idx_attendance_adjustments_reviewed_by` (`reviewed_by_user_id`),
  CONSTRAINT `fk_attendance_adjustments_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`),
  CONSTRAINT `fk_attendance_adjustments_record` FOREIGN KEY (`attendance_daily_record_id`) REFERENCES `attendance_daily_records` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_attendance_adjustments_requested_by` FOREIGN KEY (`requested_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_attendance_adjustments_reviewed_by` FOREIGN KEY (`reviewed_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- Table structure for `attendance_daily_records`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `attendance_daily_records`;
CREATE TABLE `attendance_daily_records` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `employee_id` int(10) unsigned NOT NULL,
  `attendance_date` date NOT NULL,
  `time_in` datetime DEFAULT NULL,
  `time_out` datetime DEFAULT NULL,
  `total_minutes` int(10) unsigned NOT NULL DEFAULT 0,
  `late_minutes` int(10) unsigned NOT NULL DEFAULT 0,
  `undertime_minutes` int(10) unsigned NOT NULL DEFAULT 0,
  `status` varchar(30) NOT NULL DEFAULT 'Incomplete',
  `source` enum('import','manual','adjusted') NOT NULL DEFAULT 'import',
  `updated_by_user_id` int(10) unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_attendance_daily_employee_date` (`employee_id`,`attendance_date`),
  KEY `idx_attendance_daily_date` (`attendance_date`),
  KEY `idx_attendance_daily_status` (`status`),
  KEY `idx_attendance_daily_updated_by` (`updated_by_user_id`),
  CONSTRAINT `fk_attendance_daily_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`),
  CONSTRAINT `fk_attendance_daily_updated_by` FOREIGN KEY (`updated_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `attendance_daily_records` (`id`, `employee_id`, `attendance_date`, `time_in`, `time_out`, `total_minutes`, `late_minutes`, `undertime_minutes`, `status`, `source`, `updated_by_user_id`, `created_at`, `updated_at`) VALUES
('1', '1', '2026-05-04', '2026-05-04 08:14:05', '2026-05-04 17:16:44', '478', '21', '0', 'Late', 'import', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('2', '1', '2026-05-05', '2026-05-05 08:07:05', '2026-05-05 17:14:37', '488', '15', '0', 'Late', 'import', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('3', '1', '2026-05-06', '2026-05-06 07:56:50', '2026-05-06 17:16:13', '498', '7', '0', 'Late', 'import', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('4', '1', '2026-05-07', '2026-05-07 07:54:29', '2026-05-07 16:57:45', '470', '13', '2', 'Late / Undertime', 'import', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('5', '1', '2026-05-11', '2026-05-11 08:07:00', '2026-05-11 17:12:05', '486', '13', '0', 'Late', 'import', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('6', '1', '2026-05-12', '2026-05-12 08:04:33', '2026-05-12 17:06:08', '474', '13', '0', 'Late', 'import', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('7', '1', '2026-05-13', '2026-05-13 07:56:58', '2026-05-13 17:00:32', '473', '9', '0', 'Late', 'import', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('8', '1', '2026-05-14', '2026-05-14 08:11:11', '2026-05-14 17:10:43', '479', '11', '3', 'Late / Undertime', 'import', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('9', '1', '2026-05-18', '2026-05-18 07:59:39', '2026-05-18 17:11:25', '481', '5', '4', 'Late / Undertime', 'import', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('10', '1', '2026-05-19', '2026-05-19 07:56:57', '2026-05-19 17:03:34', '481', '1', '3', 'Late / Undertime', 'import', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('11', '1', '2026-05-20', '2026-05-20 08:02:52', '2026-05-20 16:56:08', '461', '12', '3', 'Late / Undertime', 'import', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('12', '1', '2026-05-21', '2026-05-21 08:13:55', '2026-05-21 16:58:07', '455', '21', '1', 'Late / Undertime', 'import', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('13', '1', '2026-05-25', '2026-05-25 08:07:20', '2026-05-25 17:03:07', '483', '9', '0', 'Late', 'import', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('14', '1', '2026-05-26', '2026-05-26 08:17:52', '2026-05-26 17:04:00', '474', '17', '0', 'Late', 'import', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('15', '1', '2026-05-27', '2026-05-27 08:08:53', '2026-05-27 17:07:21', '472', '9', '3', 'Late / Undertime', 'import', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('16', '1', '2026-05-28', '2026-05-28 08:16:51', '2026-05-28 17:06:34', '467', '24', '0', 'Late', 'import', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52');


-- ------------------------------------------------------------
-- Table structure for `attendance_logs`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `attendance_logs`;
CREATE TABLE `attendance_logs` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `employee_id` int(10) unsigned NOT NULL,
  `punch_at` datetime NOT NULL,
  `punch_type` enum('time_in','time_out') NOT NULL,
  `raw_state` varchar(20) DEFAULT NULL,
  `source` varchar(50) NOT NULL DEFAULT 'csv',
  `created_by_user_id` int(10) unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_attendance_logs_punch` (`employee_id`,`punch_at`,`punch_type`),
  KEY `idx_attendance_logs_employee_date` (`employee_id`,`punch_at`),
  KEY `idx_attendance_logs_created_by` (`created_by_user_id`),
  CONSTRAINT `fk_attendance_logs_created_by` FOREIGN KEY (`created_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_attendance_logs_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=65 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `attendance_logs` (`id`, `employee_id`, `punch_at`, `punch_type`, `raw_state`, `source`, `created_by_user_id`, `created_at`, `updated_at`) VALUES
('1', '1', '2026-05-04 08:14:05', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('2', '1', '2026-05-04 12:03:46', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('3', '1', '2026-05-04 13:07:33', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('4', '1', '2026-05-04 17:16:44', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('5', '1', '2026-05-05 08:07:05', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('6', '1', '2026-05-05 12:10:12', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('7', '1', '2026-05-05 13:08:46', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('8', '1', '2026-05-05 17:14:37', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('9', '1', '2026-05-06 07:56:50', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('10', '1', '2026-05-06 12:06:52', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('11', '1', '2026-05-06 13:07:55', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('12', '1', '2026-05-06 17:16:13', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('13', '1', '2026-05-07 07:54:29', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('14', '1', '2026-05-07 12:00:54', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('15', '1', '2026-05-07 13:13:21', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('16', '1', '2026-05-07 16:57:45', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('17', '1', '2026-05-11 08:07:00', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('18', '1', '2026-05-11 12:08:13', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('19', '1', '2026-05-11 13:06:59', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('20', '1', '2026-05-11 17:12:05', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('21', '1', '2026-05-12 08:04:33', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('22', '1', '2026-05-12 12:01:38', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('23', '1', '2026-05-12 13:09:03', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('24', '1', '2026-05-12 17:06:08', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('25', '1', '2026-05-13 07:56:58', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('26', '1', '2026-05-13 12:00:47', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('27', '1', '2026-05-13 13:09:38', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('28', '1', '2026-05-13 17:00:32', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('29', '1', '2026-05-14 08:11:11', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('30', '1', '2026-05-14 11:56:07', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('31', '1', '2026-05-14 12:55:10', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('32', '1', '2026-05-14 17:10:43', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('33', '1', '2026-05-18 07:59:39', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('34', '1', '2026-05-18 11:55:24', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('35', '1', '2026-05-18 13:05:08', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('36', '1', '2026-05-18 17:11:25', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('37', '1', '2026-05-19 07:56:57', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('38', '1', '2026-05-19 11:56:40', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('39', '1', '2026-05-19 13:01:28', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('40', '1', '2026-05-19 17:03:34', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('41', '1', '2026-05-20 08:02:52', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('42', '1', '2026-05-20 11:59:22', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('43', '1', '2026-05-20 13:10:59', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('44', '1', '2026-05-20 16:56:08', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('45', '1', '2026-05-21 08:13:55', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('46', '1', '2026-05-21 11:59:38', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('47', '1', '2026-05-21 13:08:07', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('48', '1', '2026-05-21 16:58:07', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('49', '1', '2026-05-25 08:07:20', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('50', '1', '2026-05-25 12:10:51', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('51', '1', '2026-05-25 13:02:54', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('52', '1', '2026-05-25 17:03:07', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('53', '1', '2026-05-26 08:17:52', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('54', '1', '2026-05-26 12:06:11', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('55', '1', '2026-05-26 12:57:32', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('56', '1', '2026-05-26 17:04:00', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('57', '1', '2026-05-27 08:08:53', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('58', '1', '2026-05-27 11:56:21', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('59', '1', '2026-05-27 13:01:24', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('60', '1', '2026-05-27 17:07:21', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('61', '1', '2026-05-28 08:16:51', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('62', '1', '2026-05-28 12:07:24', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('63', '1', '2026-05-28 13:08:52', 'time_in', '1 0 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52'),
('64', '1', '2026-05-28 17:06:34', 'time_out', '1 1 1 0', 'csv', '1', '2026-06-06 14:40:52', '2026-06-06 14:40:52');


-- ------------------------------------------------------------
-- Table structure for `audit_logs`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `audit_logs`;
CREATE TABLE `audit_logs` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned DEFAULT NULL,
  `action` varchar(150) NOT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `location` varchar(255) DEFAULT NULL,
  `device` varchar(120) DEFAULT NULL,
  `browser` varchar(120) DEFAULT NULL,
  `os` varchar(120) DEFAULT NULL,
  `actor_id` int(10) unsigned DEFAULT NULL,
  `actor_name` varchar(255) DEFAULT NULL,
  `actor_role` varchar(100) DEFAULT NULL,
  `category` varchar(80) DEFAULT NULL,
  `entity_type` varchar(100) DEFAULT NULL,
  `entity_id` varchar(100) DEFAULT NULL,
  `summary` text DEFAULT NULL,
  `details_json` longtext DEFAULT NULL,
  `user_agent` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_audit_logs_user_id` (`user_id`),
  KEY `idx_audit_logs_action` (`action`),
  KEY `idx_audit_logs_category` (`category`),
  KEY `idx_audit_logs_created_at` (`created_at`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `audit_logs` (`id`, `user_id`, `action`, `ip_address`, `location`, `device`, `browser`, `os`, `actor_id`, `actor_name`, `actor_role`, `category`, `entity_type`, `entity_id`, `summary`, `details_json`, `user_agent`, `created_at`) VALUES
('1', '1', 'logout.success', '2001:4455:4a2:a900:111b:f9e0:c933:a331', 'Cagayan de Oro, Northern Mindanao, Philippines', 'Desktop', 'Chrome', 'Windows 11', '1', 'admin', 'Admin', 'auth', 'user', '1', 'A user signed out.', '{\"username\":\"admin\",\"network\":{\"ip\":\"2001:4455:4a2:a900:111b:f9e0:c933:a331\",\"network\":\"2001:4455:400::/40\",\"version\":\"IPv6\",\"city\":\"Cagayan de Oro\",\"region\":\"Northern Mindanao\",\"country\":\"PH\",\"country_name\":\"Philippines\",\"postal\":\"9000\",\"latitude\":8.4817,\"longitude\":124.6467,\"timezone\":\"Asia/Manila\",\"utc_offset\":\"+0800\",\"asn\":\"AS9299\",\"org\":\"Philippine Long Distance Telephone Company\",\"detected_request_ip\":\"::1\",\"ip_resolution\":\"localhost_public_ip_fallback\"}}', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36', '2026-06-06 15:16:15'),
('2', '1', 'login.success', '2001:4455:4a2:a900:111b:f9e0:c933:a331', 'Cagayan de Oro, Northern Mindanao, Philippines', 'Desktop', 'Chrome', 'Windows 11', '1', 'admin', 'Admin', 'auth', 'user', '1', 'A user signed in successfully.', '{\"username\":\"admin\",\"network\":{\"ip\":\"2001:4455:4a2:a900:111b:f9e0:c933:a331\",\"network\":\"2001:4455:400::/40\",\"version\":\"IPv6\",\"city\":\"Cagayan de Oro\",\"region\":\"Northern Mindanao\",\"country\":\"PH\",\"country_name\":\"Philippines\",\"postal\":\"9000\",\"latitude\":8.4817,\"longitude\":124.6467,\"timezone\":\"Asia/Manila\",\"utc_offset\":\"+0800\",\"asn\":\"AS9299\",\"org\":\"Philippine Long Distance Telephone Company\",\"detected_request_ip\":\"::1\",\"ip_resolution\":\"localhost_public_ip_fallback\"}}', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36', '2026-06-06 15:22:15'),
('3', '1', 'logout.success', '2001:4455:4a2:a900:111b:f9e0:c933:a331', 'Cagayan de Oro, Northern Mindanao, Philippines', 'Desktop', 'Chrome', 'Windows 11', '1', 'admin', 'Admin', 'auth', 'user', '1', 'A user signed out.', '{\"username\":\"admin\",\"network\":{\"ip\":\"2001:4455:4a2:a900:111b:f9e0:c933:a331\",\"network\":\"2001:4455:400::/40\",\"version\":\"IPv6\",\"city\":\"Cagayan de Oro\",\"region\":\"Northern Mindanao\",\"country\":\"PH\",\"country_name\":\"Philippines\",\"postal\":\"9000\",\"latitude\":8.4817,\"longitude\":124.6467,\"timezone\":\"Asia/Manila\",\"utc_offset\":\"+0800\",\"asn\":\"AS9299\",\"org\":\"Philippine Long Distance Telephone Company\",\"detected_request_ip\":\"::1\",\"ip_resolution\":\"localhost_public_ip_fallback\"}}', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36', '2026-06-06 15:33:29'),
('4', NULL, 'login.failed', '2001:4455:4a2:a900:111b:f9e0:c933:a331', 'Cagayan de Oro, Northern Mindanao, Philippines', 'Desktop', 'Chrome', 'Windows 11', NULL, NULL, NULL, 'auth', 'login_identifier', 'sad', 'A login attempt failed for an unknown account.', '{\"identifier\":\"sad\",\"network\":{\"ip\":\"2001:4455:4a2:a900:111b:f9e0:c933:a331\",\"network\":\"2001:4455:400::/40\",\"version\":\"IPv6\",\"city\":\"Cagayan de Oro\",\"region\":\"Northern Mindanao\",\"country\":\"PH\",\"country_name\":\"Philippines\",\"postal\":\"9000\",\"latitude\":8.4817,\"longitude\":124.6467,\"timezone\":\"Asia/Manila\",\"utc_offset\":\"+0800\",\"asn\":\"AS9299\",\"org\":\"Philippine Long Distance Telephone Company\",\"detected_request_ip\":\"::1\",\"ip_resolution\":\"localhost_public_ip_fallback\"}}', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36', '2026-06-06 15:42:37'),
('5', '1', 'login.failed', '2001:4455:4a2:a900:111b:f9e0:c933:a331', 'Cagayan de Oro, Northern Mindanao, Philippines', 'Desktop', 'Chrome', 'Windows 11', '1', 'admin', 'Admin', 'auth', 'user', '1', 'A login attempt failed.', '{\"username\":\"admin\",\"network\":{\"ip\":\"2001:4455:4a2:a900:111b:f9e0:c933:a331\",\"network\":\"2001:4455:400::/40\",\"version\":\"IPv6\",\"city\":\"Cagayan de Oro\",\"region\":\"Northern Mindanao\",\"country\":\"PH\",\"country_name\":\"Philippines\",\"postal\":\"9000\",\"latitude\":8.4817,\"longitude\":124.6467,\"timezone\":\"Asia/Manila\",\"utc_offset\":\"+0800\",\"asn\":\"AS9299\",\"org\":\"Philippine Long Distance Telephone Company\",\"detected_request_ip\":\"::1\",\"ip_resolution\":\"localhost_public_ip_fallback\"}}', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36', '2026-06-06 15:43:14'),
('6', '1', 'login.failed', '2001:4455:4a2:a900:111b:f9e0:c933:a331', 'Cagayan de Oro, Northern Mindanao, Philippines', 'Desktop', 'Chrome', 'Windows 11', '1', 'admin', 'Admin', 'auth', 'user', '1', 'A login attempt failed.', '{\"username\":\"admin\",\"network\":{\"ip\":\"2001:4455:4a2:a900:111b:f9e0:c933:a331\",\"network\":\"2001:4455:400::/40\",\"version\":\"IPv6\",\"city\":\"Cagayan de Oro\",\"region\":\"Northern Mindanao\",\"country\":\"PH\",\"country_name\":\"Philippines\",\"postal\":\"9000\",\"latitude\":8.4817,\"longitude\":124.6467,\"timezone\":\"Asia/Manila\",\"utc_offset\":\"+0800\",\"asn\":\"AS9299\",\"org\":\"Philippine Long Distance Telephone Company\",\"detected_request_ip\":\"::1\",\"ip_resolution\":\"localhost_public_ip_fallback\"}}', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36', '2026-06-06 15:46:44'),
('7', '1', 'login.success', '2001:4455:4a2:a900:111b:f9e0:c933:a331', 'Cagayan de Oro, Northern Mindanao, Philippines', 'Desktop', 'Chrome', 'Windows 11', '1', 'admin', 'Admin', 'auth', 'user', '1', 'A user signed in successfully.', '{\"username\":\"admin\",\"network\":{\"ip\":\"2001:4455:4a2:a900:111b:f9e0:c933:a331\",\"network\":\"2001:4455:400::/40\",\"version\":\"IPv6\",\"city\":\"Cagayan de Oro\",\"region\":\"Northern Mindanao\",\"country\":\"PH\",\"country_name\":\"Philippines\",\"postal\":\"9000\",\"latitude\":8.4817,\"longitude\":124.6467,\"timezone\":\"Asia/Manila\",\"utc_offset\":\"+0800\",\"asn\":\"AS9299\",\"org\":\"Philippine Long Distance Telephone Company\",\"detected_request_ip\":\"::1\",\"ip_resolution\":\"localhost_public_ip_fallback\"}}', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36', '2026-06-06 15:48:40'),
('8', '1', 'logout.success', '2001:4455:4a2:a900:111b:f9e0:c933:a331', 'Cagayan de Oro, Northern Mindanao, Philippines', 'Desktop', 'Chrome', 'Windows 11', '1', 'admin', 'Admin', 'auth', 'user', '1', 'A user signed out.', '{\"username\":\"admin\",\"network\":{\"ip\":\"2001:4455:4a2:a900:111b:f9e0:c933:a331\",\"network\":\"2001:4455:400::/40\",\"version\":\"IPv6\",\"city\":\"Cagayan de Oro\",\"region\":\"Northern Mindanao\",\"country\":\"PH\",\"country_name\":\"Philippines\",\"postal\":\"9000\",\"latitude\":8.4817,\"longitude\":124.6467,\"timezone\":\"Asia/Manila\",\"utc_offset\":\"+0800\",\"asn\":\"AS9299\",\"org\":\"Philippine Long Distance Telephone Company\",\"detected_request_ip\":\"::1\",\"ip_resolution\":\"localhost_public_ip_fallback\"}}', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36', '2026-06-06 15:48:47'),
('9', '1', 'login.success', '2001:4455:4a2:a900:111b:f9e0:c933:a331', 'Cagayan de Oro, Northern Mindanao, Philippines', 'Desktop', 'Chrome', 'Windows 11', '1', 'admin', 'Admin', 'auth', 'user', '1', 'A user signed in successfully.', '{\"username\":\"admin\",\"network\":{\"ip\":\"2001:4455:4a2:a900:111b:f9e0:c933:a331\",\"network\":\"2001:4455:400::/40\",\"version\":\"IPv6\",\"city\":\"Cagayan de Oro\",\"region\":\"Northern Mindanao\",\"country\":\"PH\",\"country_name\":\"Philippines\",\"postal\":\"9000\",\"latitude\":8.4817,\"longitude\":124.6467,\"timezone\":\"Asia/Manila\",\"utc_offset\":\"+0800\",\"asn\":\"AS9299\",\"org\":\"Philippine Long Distance Telephone Company\",\"detected_request_ip\":\"::1\",\"ip_resolution\":\"localhost_public_ip_fallback\"}}', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36', '2026-06-06 15:49:53'),
('10', '1', 'login.success', '2001:4455:4a2:a900:fd05:d595:9827:ad0e', 'Cagayan de Oro, Northern Mindanao, Philippines', 'Desktop', 'Chrome', 'Windows 11', '1', 'admin', 'Admin', 'auth', 'user', '1', 'A user signed in successfully.', '{\"username\":\"admin\",\"network\":{\"ip\":\"2001:4455:4a2:a900:fd05:d595:9827:ad0e\",\"network\":\"2001:4455:400::/40\",\"version\":\"IPv6\",\"city\":\"Cagayan de Oro\",\"region\":\"Northern Mindanao\",\"country\":\"PH\",\"country_name\":\"Philippines\",\"postal\":\"9000\",\"latitude\":8.4817,\"longitude\":124.6467,\"timezone\":\"Asia/Manila\",\"utc_offset\":\"+0800\",\"asn\":\"AS9299\",\"org\":\"Philippine Long Distance Telephone Company\",\"detected_request_ip\":\"::1\",\"ip_resolution\":\"localhost_public_ip_fallback\"}}', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36', '2026-06-10 18:22:49');


-- ------------------------------------------------------------
-- Table structure for `backup_history`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `backup_history`;
CREATE TABLE `backup_history` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `backup_type` enum('Manual','Automatic') NOT NULL DEFAULT 'Manual',
  `file_name` varchar(255) NOT NULL,
  `file_path` text NOT NULL,
  `file_size` bigint(20) unsigned NOT NULL DEFAULT 0,
  `status` enum('Completed','Failed','Deleted') NOT NULL DEFAULT 'Completed',
  `error_message` text DEFAULT NULL,
  `created_by_user_id` int(10) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `deleted_at` datetime DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_backup_history_created_at` (`created_at`),
  KEY `idx_backup_history_type` (`backup_type`),
  KEY `idx_backup_history_status` (`status`),
  KEY `idx_backup_history_created_by` (`created_by_user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- Table structure for `compensatory`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `compensatory`;
CREATE TABLE `compensatory` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `employee_id` int(10) unsigned NOT NULL,
  `hours_applied` decimal(4,2) NOT NULL,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `status` enum('Pending','Approved','Rejected','Cancelled') NOT NULL DEFAULT 'Pending',
  `approved_by` int(10) unsigned DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `rejected_note` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_compensatory_employee_id` (`employee_id`),
  KEY `idx_compensatory_status` (`status`),
  KEY `idx_compensatory_start_date` (`start_date`),
  KEY `idx_compensatory_end_date` (`end_date`),
  KEY `idx_compensatory_approved_by` (`approved_by`),
  CONSTRAINT `fk_compensatory_approved_by` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_compensatory_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`),
  CONSTRAINT `chk_compensatory_hours` CHECK (`hours_applied` > 0 and `hours_applied` <= 4.00)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- Table structure for `deductioncategory`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `deductioncategory`;
CREATE TABLE `deductioncategory` (
  `deduction_category_id` int(11) NOT NULL AUTO_INCREMENT,
  `category_name` varchar(50) NOT NULL,
  PRIMARY KEY (`deduction_category_id`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO `deductioncategory` (`deduction_category_id`, `category_name`) VALUES
('1', 'PHIC'),
('2', 'GSIS'),
('3', 'HDMF'),
('4', 'Withholding Tax'),
('5', 'Late Deduction'),
('6', 'Absence Deduction');


-- ------------------------------------------------------------
-- Table structure for `deductiontype`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `deductiontype`;
CREATE TABLE `deductiontype` (
  `deduction_type_id` int(11) NOT NULL AUTO_INCREMENT,
  `deduction_category_id` int(11) NOT NULL,
  `deduction_name` varchar(100) NOT NULL,
  PRIMARY KEY (`deduction_type_id`),
  KEY `deduction_category_id` (`deduction_category_id`),
  CONSTRAINT `deductiontype_ibfk_1` FOREIGN KEY (`deduction_category_id`) REFERENCES `deductioncategory` (`deduction_category_id`)
) ENGINE=InnoDB AUTO_INCREMENT=14 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO `deductiontype` (`deduction_type_id`, `deduction_category_id`, `deduction_name`) VALUES
('1', '1', 'Contribution'),
('2', '2', 'L&R'),
('3', '2', 'Emergency Loan'),
('4', '2', 'Policy Loan'),
('5', '2', 'GFAL'),
('6', '2', 'MPL'),
('7', '2', 'MPL Lite'),
('8', '2', 'CPL'),
('9', '3', 'Premium'),
('10', '3', 'MPL'),
('11', '3', 'Calamity Loan'),
('12', '3', 'Housing Loan'),
('13', '3', 'MP2');


-- ------------------------------------------------------------
-- Table structure for `designations`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `designations`;
CREATE TABLE `designations` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `division_id` int(10) unsigned NOT NULL,
  `name` varchar(100) NOT NULL,
  `is_archived` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_designations_division_id` (`division_id`),
  CONSTRAINT `fk_designations_division` FOREIGN KEY (`division_id`) REFERENCES `divisions` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=39 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `designations` (`id`, `division_id`, `name`, `is_archived`, `created_at`) VALUES
('1', '1', 'System Administrator', '0', '2026-06-06 14:34:07'),
('2', '2', 'Accountant', '0', '2026-06-06 14:34:07'),
('3', '2', 'Accounting Clerk', '0', '2026-06-06 14:34:07'),
('4', '2', 'Accounting supervisor', '0', '2026-06-06 14:34:07'),
('5', '2', 'Administrative aide', '0', '2026-06-06 14:34:07'),
('6', '2', 'Administrative assistant', '0', '2026-06-06 14:34:07'),
('7', '2', 'Administrative Assistant I', '0', '2026-06-06 14:34:07'),
('8', '2', 'Administrative Assistant II', '0', '2026-06-06 14:34:07'),
('9', '2', 'Administrative Assistant III', '0', '2026-06-06 14:34:07'),
('10', '2', 'Chief administrative officer', '0', '2026-06-06 14:34:07'),
('11', '2', 'HR Officer', '0', '2026-06-06 14:34:07'),
('12', '2', 'Hr staff', '0', '2026-06-06 14:34:07'),
('13', '2', 'Support Staff', '0', '2026-06-06 14:34:07'),
('14', '3', 'Administrative Assistant I', '0', '2026-06-06 14:34:07'),
('15', '3', 'Cartographer II', '0', '2026-06-06 14:34:07'),
('16', '3', 'Division chief', '0', '2026-06-06 14:34:07'),
('17', '3', 'Engineer', '0', '2026-06-06 14:34:07'),
('18', '3', 'Field Staff', '0', '2026-06-06 14:34:07'),
('19', '3', 'Science Research Specialist II', '0', '2026-06-06 14:34:07'),
('20', '3', 'Unit Head', '0', '2026-06-06 14:34:07'),
('21', '4', 'Administrative Assistant I', '0', '2026-06-06 14:34:07'),
('22', '4', 'division chief', '0', '2026-06-06 14:34:07'),
('23', '4', 'Engineer', '0', '2026-06-06 14:34:07'),
('24', '4', 'Engineer V', '0', '2026-06-06 14:34:07'),
('25', '4', 'field staff', '0', '2026-06-06 14:34:07'),
('26', '4', 'unit head', '0', '2026-06-06 14:34:07'),
('27', '5', 'Administrative Assistant I', '0', '2026-06-06 14:34:07'),
('28', '5', 'division chief', '0', '2026-06-06 14:34:07'),
('29', '5', 'Engineer', '0', '2026-06-06 14:34:07'),
('30', '5', 'Engineer V', '0', '2026-06-06 14:34:07'),
('31', '5', 'field staff', '0', '2026-06-06 14:34:07'),
('32', '5', 'unit head', '0', '2026-06-06 14:34:07'),
('33', '6', 'administrative assistant', '0', '2026-06-06 14:34:07'),
('34', '6', 'Administrative Assistant I', '0', '2026-06-06 14:34:07'),
('35', '6', 'assistant regional director', '0', '2026-06-06 14:34:07'),
('36', '6', 'OIC Regional Director', '0', '2026-06-06 14:34:07'),
('37', '6', 'regional director', '0', '2026-06-06 14:34:07'),
('38', '6', 'support staff', '0', '2026-06-06 14:34:07');


-- ------------------------------------------------------------
-- Table structure for `division_opcr_assignments`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `division_opcr_assignments`;
CREATE TABLE `division_opcr_assignments` (
  `assignment_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `opcr_no` varchar(50) NOT NULL,
  `template_id` int(10) unsigned NOT NULL,
  `division` varchar(150) NOT NULL,
  `period` varchar(100) NOT NULL,
  `semester` varchar(50) NOT NULL,
  `prepared_by` varchar(150) NOT NULL,
  `budget` decimal(12,2) DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `assignment_status` varchar(50) NOT NULL DEFAULT 'Assigned',
  `approved_by` varchar(150) DEFAULT NULL,
  `final_rating` decimal(5,2) DEFAULT NULL,
  `is_archived` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`assignment_id`),
  UNIQUE KEY `uq_division_opcr_no` (`opcr_no`),
  KEY `idx_division_opcr_template` (`template_id`),
  KEY `idx_division_opcr_division` (`division`),
  KEY `idx_division_opcr_status` (`assignment_status`),
  KEY `idx_division_opcr_archived` (`is_archived`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- Table structure for `divisions`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `divisions`;
CREATE TABLE `divisions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `code` varchar(20) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  UNIQUE KEY `uq_divisions_name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `divisions` (`id`, `name`, `code`, `created_at`, `updated_at`) VALUES
('1', 'Administration', 'ADMIN', '2026-06-06 14:34:07', '2026-06-06 14:34:07'),
('2', 'Finance & Administrative Management', 'FAM', '2026-06-06 14:34:07', '2026-06-06 14:34:07'),
('3', 'Geosciences', 'GEOSCI', '2026-06-06 14:34:07', '2026-06-06 14:34:07'),
('4', 'Mine Management Division', 'MMD', '2026-06-06 14:34:07', '2026-06-06 14:34:07'),
('5', 'Mine Safety, Environment and Social Development Division', 'MSESDD', '2026-06-06 14:34:07', '2026-06-06 14:34:07'),
('6', 'Office of the Regional Director', 'ORD', '2026-06-06 14:34:07', '2026-06-06 14:34:07');


-- ------------------------------------------------------------
-- Table structure for `employees`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `employees`;
CREATE TABLE `employees` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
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
  `division_id` int(10) unsigned NOT NULL,
  `designation_id` int(10) unsigned NOT NULL,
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
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_employees_employee_id` (`employee_id`),
  UNIQUE KEY `uq_employees_email` (`email`),
  KEY `idx_employees_division_id` (`division_id`),
  KEY `idx_employees_designation_id` (`designation_id`),
  CONSTRAINT `fk_employees_designation_id` FOREIGN KEY (`designation_id`) REFERENCES `designations` (`id`),
  CONSTRAINT `fk_employees_division_id` FOREIGN KEY (`division_id`) REFERENCES `divisions` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO `employees` (`id`, `employee_id`, `first_name`, `middle_name`, `last_name`, `date_of_birth`, `address`, `city`, `province`, `zip_code`, `gender`, `email`, `phone`, `profile_image`, `e_signature`, `division_id`, `designation_id`, `basic_salary`, `salary_rate`, `date_hired`, `status`, `is_archived`, `employment_status`, `pwd`, `civil_status`, `spouse_name`, `spouse_occupation`, `father_name`, `mother_name`, `highest_education`, `school_name`, `education_course`, `year_graduated`, `emergency_contact_name`, `emergency_contact_relationship`, `emergency_contact_phone`, `emergency_contact_address`, `height`, `weight`, `blood_type`, `emp_gsis_id_no`, `emp_pagibig_id_no`, `emp_philhealth_id_no`, `tin_no`, `created_at`, `updated_at`) VALUES
('1', 'EMP2026-0001', 'Dodongs', 'Estrada', 'Ancog', '2004-01-06', 'Don Mariano Marcos (Pob.)', 'Jaen', 'Nueva Ecija', '3109', 'Male', 'dodong123vx@gmail.com', '09180000200', 'uploads/profile-images/profile_20260606_083946_08d3f11a2e08deb6.png', NULL, '3', '17', '123123.00', 'Monthly', '2026-06-06', 'Active', '0', 'Regular', '0', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-06-06 14:39:42', '2026-06-06 15:22:40');


-- ------------------------------------------------------------
-- Table structure for `holidays`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `holidays`;
CREATE TABLE `holidays` (
  `holidays_id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `holiday_date` date NOT NULL,
  `type` enum('regular','special_non_working','special_working') NOT NULL DEFAULT 'regular',
  `is_recurring` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`holidays_id`),
  UNIQUE KEY `holiday_date` (`holiday_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- Table structure for `ipcr`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `ipcr`;
CREATE TABLE `ipcr` (
  `ipcr_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `employee_id` int(10) unsigned NOT NULL,
  `period_from` date NOT NULL,
  `period_to` date NOT NULL,
  `output` text DEFAULT NULL,
  `success_indicator` text DEFAULT NULL,
  `actual_accomplishment` text DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `final_rating` decimal(5,2) DEFAULT NULL,
  `q1_rating` decimal(5,2) DEFAULT NULL,
  `e2_rating` decimal(5,2) DEFAULT NULL,
  `t3_rating` decimal(5,2) DEFAULT NULL,
  `a4_rating` decimal(5,2) DEFAULT NULL,
  `mode_of_verification_name` varchar(255) DEFAULT NULL,
  `mode_of_verification_path` varchar(500) DEFAULT NULL,
  `mode_of_verification_size` int(10) unsigned DEFAULT NULL,
  `submitted_at` datetime DEFAULT NULL,
  `is_archived` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`ipcr_id`),
  KEY `idx_ipcr_employee_id` (`employee_id`),
  KEY `idx_ipcr_is_archived` (`is_archived`),
  KEY `idx_ipcr_period` (`period_from`,`period_to`),
  CONSTRAINT `fk_ipcr_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `ipcr` (`ipcr_id`, `employee_id`, `period_from`, `period_to`, `output`, `success_indicator`, `actual_accomplishment`, `remarks`, `final_rating`, `q1_rating`, `e2_rating`, `t3_rating`, `a4_rating`, `mode_of_verification_name`, `mode_of_verification_path`, `mode_of_verification_size`, `submitted_at`, `is_archived`) VALUES
('1', '1', '2026-06-06', '2026-06-08', 'asdasd', 'dsasda\nasdasd', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '0');


-- ------------------------------------------------------------
-- Table structure for `ipcr_templates`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `ipcr_templates`;
CREATE TABLE `ipcr_templates` (
  `template_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `template_name` varchar(150) NOT NULL,
  `category` varchar(150) NOT NULL,
  `output` text NOT NULL,
  `success_indicator` text NOT NULL,
  `is_archived` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`template_id`),
  KEY `idx_ipcr_templates_name` (`template_name`),
  KEY `idx_ipcr_templates_category` (`category`),
  KEY `idx_ipcr_templates_is_archived` (`is_archived`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `ipcr_templates` (`template_id`, `template_name`, `category`, `output`, `success_indicator`, `is_archived`, `created_at`, `updated_at`) VALUES
('1', 'sad', 'adsada', 'asdasd', 'dsasda\nasdasd', '0', '2026-06-06 16:01:24', '2026-06-06 16:01:24');


-- ------------------------------------------------------------
-- Table structure for `leave_approvals`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `leave_approvals`;
CREATE TABLE `leave_approvals` (
  `leave_approvals_id` int(11) NOT NULL AUTO_INCREMENT,
  `leave_request_id` int(11) NOT NULL,
  `level` int(11) NOT NULL,
  `approver_id` int(10) unsigned NOT NULL,
  `role_label` varchar(100) NOT NULL,
  `status` enum('pending','reviewed','approved','rejected') NOT NULL DEFAULT 'pending',
  `remarks` text DEFAULT NULL,
  `acted_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`leave_approvals_id`),
  UNIQUE KEY `uq_approval` (`leave_request_id`,`level`),
  KEY `fk_appr_approver` (`approver_id`),
  CONSTRAINT `fk_appr_approver` FOREIGN KEY (`approver_id`) REFERENCES `employees` (`id`),
  CONSTRAINT `fk_appr_request` FOREIGN KEY (`leave_request_id`) REFERENCES `leave_requests` (`leave_request_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- Table structure for `leave_attachments`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `leave_attachments`;
CREATE TABLE `leave_attachments` (
  `leave_attachments_id` int(11) NOT NULL AUTO_INCREMENT,
  `leave_request_id` int(11) NOT NULL,
  `file_name` varchar(255) NOT NULL,
  `file_path` varchar(500) NOT NULL,
  `file_size` int(11) DEFAULT NULL,
  `uploaded_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`leave_attachments_id`),
  KEY `fk_attach_request` (`leave_request_id`),
  CONSTRAINT `fk_attach_request` FOREIGN KEY (`leave_request_id`) REFERENCES `leave_requests` (`leave_request_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- Table structure for `leave_credits`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `leave_credits`;
CREATE TABLE `leave_credits` (
  `leave_credits_id` int(11) NOT NULL AUTO_INCREMENT,
  `employee_id` int(10) unsigned NOT NULL,
  `leave_type_id` int(11) NOT NULL,
  `year` year(4) NOT NULL,
  `total_credits` decimal(6,2) NOT NULL DEFAULT 0.00,
  `used_credits` decimal(6,2) NOT NULL DEFAULT 0.00,
  `remaining_credits` decimal(6,2) GENERATED ALWAYS AS (`total_credits` - `used_credits`) STORED,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`leave_credits_id`),
  UNIQUE KEY `uq_credits` (`employee_id`,`leave_type_id`,`year`),
  KEY `fk_credits_leavetype` (`leave_type_id`),
  CONSTRAINT `fk_credits_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`),
  CONSTRAINT `fk_credits_leavetype` FOREIGN KEY (`leave_type_id`) REFERENCES `leave_types` (`leave_type_id`)
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `leave_credits` (`leave_credits_id`, `employee_id`, `leave_type_id`, `year`, `total_credits`, `used_credits`, `remaining_credits`, `created_at`, `updated_at`) VALUES
('1', '1', '1', '2026', '15.00', '0.00', '15.00', '2026-06-06 14:39:42', '2026-06-06 14:39:42'),
('2', '1', '2', '2026', '15.00', '0.00', '15.00', '2026-06-06 14:39:42', '2026-06-06 14:39:42'),
('3', '1', '3', '2026', '105.00', '0.00', '105.00', '2026-06-06 14:39:42', '2026-06-06 14:39:42'),
('4', '1', '4', '2026', '7.00', '0.00', '7.00', '2026-06-06 14:39:42', '2026-06-06 14:39:42'),
('5', '1', '5', '2026', '3.00', '0.00', '3.00', '2026-06-06 14:39:42', '2026-06-06 14:39:42'),
('6', '1', '6', '2026', '5.00', '0.00', '5.00', '2026-06-06 14:39:42', '2026-06-06 14:39:42'),
('7', '1', '7', '2026', '0.00', '0.00', '0.00', '2026-06-06 14:39:42', '2026-06-06 14:39:42'),
('8', '1', '9', '2026', '7.00', '0.00', '7.00', '2026-06-06 14:39:42', '2026-06-06 14:39:42');


-- ------------------------------------------------------------
-- Table structure for `leave_requests`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `leave_requests`;
CREATE TABLE `leave_requests` (
  `leave_request_id` int(11) NOT NULL AUTO_INCREMENT,
  `employee_id` int(10) unsigned NOT NULL,
  `leave_type_id` int(11) NOT NULL,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `total_days` decimal(5,2) NOT NULL,
  `reason` text DEFAULT NULL,
  `rejected_note` text DEFAULT NULL,
  `reviewed_by_employee_id` int(10) unsigned DEFAULT NULL,
  `approved_by_employee_id` int(10) unsigned DEFAULT NULL,
  `status` enum('pending','reviewed','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
  `current_level` int(11) NOT NULL DEFAULT 1,
  `requested_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`leave_request_id`),
  KEY `fk_req_employee` (`employee_id`),
  KEY `fk_req_reviewed_by_employee` (`reviewed_by_employee_id`),
  KEY `fk_req_approved_by_employee` (`approved_by_employee_id`),
  KEY `fk_req_leavetype` (`leave_type_id`),
  CONSTRAINT `fk_req_approved_by_employee` FOREIGN KEY (`approved_by_employee_id`) REFERENCES `employees` (`id`),
  CONSTRAINT `fk_req_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`),
  CONSTRAINT `fk_req_leavetype` FOREIGN KEY (`leave_type_id`) REFERENCES `leave_types` (`leave_type_id`),
  CONSTRAINT `fk_req_reviewed_by_employee` FOREIGN KEY (`reviewed_by_employee_id`) REFERENCES `employees` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- Table structure for `leave_types`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `leave_types`;
CREATE TABLE `leave_types` (
  `leave_type_id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `code` varchar(20) NOT NULL,
  `description` text DEFAULT NULL,
  `max_days_per_year` decimal(5,2) DEFAULT NULL,
  `is_with_pay` tinyint(1) NOT NULL DEFAULT 1,
  `requires_approval` tinyint(1) NOT NULL DEFAULT 1,
  `requires_attachment` tinyint(1) NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`leave_type_id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=18 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `leave_types` (`leave_type_id`, `name`, `code`, `description`, `max_days_per_year`, `is_with_pay`, `requires_approval`, `requires_attachment`, `is_active`, `created_at`) VALUES
('1', 'Vacation Leave', 'VL', NULL, '15.00', '1', '1', '0', '1', '2026-06-06 14:34:07'),
('2', 'Sick Leave', 'SL', NULL, '15.00', '1', '1', '1', '1', '2026-06-06 14:34:07'),
('3', 'Maternity Leave', 'ML', NULL, '105.00', '1', '1', '1', '1', '2026-06-06 14:34:07'),
('4', 'Paternity Leave', 'PL', NULL, '7.00', '1', '1', '1', '1', '2026-06-06 14:34:07'),
('5', 'Special Privilege Leave', 'SPL', NULL, '3.00', '1', '1', '0', '1', '2026-06-06 14:34:07'),
('6', 'Forced Leave', 'FL', NULL, '5.00', '1', '1', '0', '1', '2026-06-06 14:34:07'),
('7', 'Study Leave', 'STL', NULL, NULL, '1', '1', '1', '1', '2026-06-06 14:34:07'),
('8', 'Mandatory/Forced Leave', 'MFL', NULL, '5.00', '1', '1', '0', '1', '2026-06-06 14:34:07'),
('9', 'Solo Parent Leave', 'SOPL', NULL, '7.00', '1', '1', '1', '1', '2026-06-06 14:34:07'),
('10', '10-Day VAWC Leave', 'VAWC', NULL, '10.00', '1', '1', '1', '1', '2026-06-06 14:34:07'),
('11', 'Rehabilitation Privilege', 'RP', NULL, '180.00', '1', '1', '1', '1', '2026-06-06 14:34:07'),
('12', 'Special Leave Benefits for Women', 'SLBW', NULL, '60.00', '1', '1', '1', '1', '2026-06-06 14:34:07'),
('13', 'Special Emergency (Calamity) Leave', 'SECL', NULL, '5.00', '1', '1', '1', '1', '2026-06-06 14:34:07'),
('14', 'Adoption Leave', 'AL', NULL, '60.00', '1', '1', '1', '1', '2026-06-06 14:34:07'),
('15', 'Rehabilitation Leave', 'RL', NULL, NULL, '1', '1', '1', '1', '2026-06-06 14:34:07'),
('16', 'Leave Without Pay', 'LWOP', NULL, NULL, '0', '1', '0', '1', '2026-06-06 14:34:07'),
('17', 'Terminal Leave', 'TL', NULL, NULL, '1', '1', '1', '1', '2026-06-06 14:34:07');


-- ------------------------------------------------------------
-- Table structure for `loyalty_award_history`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `loyalty_award_history`;
CREATE TABLE `loyalty_award_history` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `loyalty_award_id` int(10) unsigned DEFAULT NULL,
  `employee_id` int(10) unsigned NOT NULL,
  `action` varchar(80) NOT NULL,
  `from_status` varchar(40) DEFAULT NULL,
  `to_status` varchar(40) DEFAULT NULL,
  `summary` text DEFAULT NULL,
  `details_json` longtext DEFAULT NULL,
  `actor_user_id` int(10) unsigned DEFAULT NULL,
  `actor_name` varchar(255) DEFAULT NULL,
  `actor_role` varchar(100) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_loyalty_award_history_award_id` (`loyalty_award_id`),
  KEY `idx_loyalty_award_history_employee_id` (`employee_id`),
  KEY `idx_loyalty_award_history_action` (`action`),
  KEY `idx_loyalty_award_history_created_at` (`created_at`),
  KEY `fk_loyalty_award_history_actor` (`actor_user_id`),
  CONSTRAINT `fk_loyalty_award_history_actor` FOREIGN KEY (`actor_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_loyalty_award_history_award` FOREIGN KEY (`loyalty_award_id`) REFERENCES `loyalty_awards` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_loyalty_award_history_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- Table structure for `loyalty_awards`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `loyalty_awards`;
CREATE TABLE `loyalty_awards` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `employee_id` int(10) unsigned NOT NULL,
  `milestone_years` int(10) unsigned NOT NULL,
  `award_level` varchar(120) NOT NULL,
  `status` varchar(40) NOT NULL DEFAULT 'pending_approval',
  `submitted_by_user_id` int(10) unsigned DEFAULT NULL,
  `submitted_at` datetime DEFAULT NULL,
  `approved_by_user_id` int(10) unsigned DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `rejected_by_user_id` int(10) unsigned DEFAULT NULL,
  `rejected_at` datetime DEFAULT NULL,
  `rejection_reason` text DEFAULT NULL,
  `awarded_at` date DEFAULT NULL,
  `certificate_number` varchar(80) DEFAULT NULL,
  `certificate_generated_at` datetime DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_loyalty_awards_employee_milestone` (`employee_id`,`milestone_years`),
  KEY `idx_loyalty_awards_employee_id` (`employee_id`),
  KEY `idx_loyalty_awards_status` (`status`),
  KEY `idx_loyalty_awards_milestone_years` (`milestone_years`),
  KEY `idx_loyalty_awards_awarded_at` (`awarded_at`),
  KEY `fk_loyalty_awards_submitted_by` (`submitted_by_user_id`),
  KEY `fk_loyalty_awards_approved_by` (`approved_by_user_id`),
  KEY `fk_loyalty_awards_rejected_by` (`rejected_by_user_id`),
  CONSTRAINT `fk_loyalty_awards_approved_by` FOREIGN KEY (`approved_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_loyalty_awards_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`),
  CONSTRAINT `fk_loyalty_awards_rejected_by` FOREIGN KEY (`rejected_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_loyalty_awards_submitted_by` FOREIGN KEY (`submitted_by_user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- Table structure for `messages`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `messages`;
CREATE TABLE `messages` (
  `Message_ID` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `sender_id` int(10) unsigned NOT NULL,
  `receiver_id` int(10) unsigned NOT NULL,
  `message_text` text NOT NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`Message_ID`),
  KEY `idx_messages_sender_receiver` (`sender_id`,`receiver_id`),
  KEY `idx_messages_receiver_read` (`receiver_id`,`is_read`),
  KEY `idx_messages_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- Table structure for `opcr_templates`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `opcr_templates`;
CREATE TABLE `opcr_templates` (
  `template_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `template_name` varchar(150) NOT NULL,
  `category` varchar(150) NOT NULL,
  `office_division` text NOT NULL,
  `year_semester` varchar(100) NOT NULL DEFAULT '',
  `template_status` varchar(50) NOT NULL DEFAULT 'Active',
  `output` text NOT NULL,
  `success_indicator` text NOT NULL,
  `budget` decimal(12,2) DEFAULT NULL,
  `is_archived` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`template_id`),
  KEY `idx_opcr_templates_name` (`template_name`),
  KEY `idx_opcr_templates_category` (`category`),
  KEY `idx_opcr_templates_is_archived` (`is_archived`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- Table structure for `overtime`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `overtime`;
CREATE TABLE `overtime` (
  `overtime_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `employee_id` int(10) unsigned NOT NULL,
  `work_date` date NOT NULL,
  `hour_requested` decimal(5,2) NOT NULL,
  `request_date` datetime NOT NULL,
  `reason` varchar(255) DEFAULT NULL,
  `status` enum('Pending','Approved','Rejected','Cancelled') NOT NULL DEFAULT 'Pending',
  `duration` decimal(5,2) NOT NULL,
  `approved_by` int(10) unsigned DEFAULT NULL,
  `approved_at` timestamp NULL DEFAULT NULL,
  `created_by` int(10) unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`overtime_id`),
  KEY `idx_overtime_employee_id` (`employee_id`),
  KEY `idx_overtime_status` (`status`),
  KEY `idx_overtime_work_date` (`work_date`),
  KEY `idx_overtime_approved_by` (`approved_by`),
  KEY `idx_overtime_created_by` (`created_by`),
  CONSTRAINT `fk_overtime_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `overtime` (`overtime_id`, `employee_id`, `work_date`, `hour_requested`, `request_date`, `reason`, `status`, `duration`, `approved_by`, `approved_at`, `created_by`, `created_at`) VALUES
('1', '1', '2026-06-10', '22.00', '2026-06-10 18:30:36', 'ASD', 'Pending', '22.00', NULL, NULL, '1', '2026-06-10 18:30:36');


-- ------------------------------------------------------------
-- Table structure for `pass_slip`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `pass_slip`;
CREATE TABLE `pass_slip` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `employee_id` int(10) unsigned NOT NULL,
  `pass_date` date NOT NULL,
  `departure_time` time NOT NULL,
  `time_returned` time NOT NULL,
  `destination` varchar(255) NOT NULL,
  `purpose` text DEFAULT NULL,
  `status` enum('Pending','Approved','Rejected','Returned') NOT NULL DEFAULT 'Pending',
  `approved_by` int(10) unsigned DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_pass_slip_employee_id` (`employee_id`),
  KEY `idx_pass_slip_status` (`status`),
  KEY `idx_pass_slip_pass_date` (`pass_date`),
  KEY `idx_pass_slip_approved_by` (`approved_by`),
  CONSTRAINT `fk_pass_slip_approved_by` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`),
  CONSTRAINT `fk_pass_slip_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;


-- ------------------------------------------------------------
-- Table structure for `payroll`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `payroll`;
CREATE TABLE `payroll` (
  `payroll_id` int(11) NOT NULL AUTO_INCREMENT,
  `employee_id` int(11) NOT NULL,
  `payroll_date` date DEFAULT NULL,
  `status` varchar(20) DEFAULT NULL,
  `gross_pay` decimal(10,2) DEFAULT NULL,
  `total_allowance` decimal(10,2) DEFAULT NULL,
  `total_deduction` decimal(10,2) DEFAULT NULL,
  `net_pay` decimal(10,2) DEFAULT NULL,
  PRIMARY KEY (`payroll_id`),
  KEY `employee_id` (`employee_id`),
  CONSTRAINT `payroll_ibfk_1` FOREIGN KEY (`employee_id`) REFERENCES `employee` (`employee_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO `payroll` (`payroll_id`, `employee_id`, `payroll_date`, `status`, `gross_pay`, `total_allowance`, `total_deduction`, `net_pay`) VALUES
('1', '1', '2026-06-30', 'Draft', '125123.00', '2000.00', '0.00', '125123.00');


-- ------------------------------------------------------------
-- Table structure for `payrollallowance`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `payrollallowance`;
CREATE TABLE `payrollallowance` (
  `payroll_allowance_id` int(11) NOT NULL AUTO_INCREMENT,
  `payroll_id` int(11) NOT NULL,
  `allowance_id` int(11) NOT NULL,
  PRIMARY KEY (`payroll_allowance_id`),
  KEY `payroll_id` (`payroll_id`),
  KEY `allowance_id` (`allowance_id`),
  CONSTRAINT `payrollallowance_ibfk_1` FOREIGN KEY (`payroll_id`) REFERENCES `payroll` (`payroll_id`),
  CONSTRAINT `payrollallowance_ibfk_2` FOREIGN KEY (`allowance_id`) REFERENCES `allowance` (`allowance_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO `payrollallowance` (`payroll_allowance_id`, `payroll_id`, `allowance_id`) VALUES
('1', '1', '1');


-- ------------------------------------------------------------
-- Table structure for `payrolldeduction`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `payrolldeduction`;
CREATE TABLE `payrolldeduction` (
  `payroll_deduction_id` int(11) NOT NULL AUTO_INCREMENT,
  `payroll_id` int(11) NOT NULL,
  `deduction_type_id` int(11) NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  PRIMARY KEY (`payroll_deduction_id`),
  KEY `payroll_id` (`payroll_id`),
  KEY `deduction_type_id` (`deduction_type_id`),
  CONSTRAINT `payrolldeduction_ibfk_1` FOREIGN KEY (`payroll_id`) REFERENCES `payroll` (`payroll_id`),
  CONSTRAINT `payrolldeduction_ibfk_2` FOREIGN KEY (`deduction_type_id`) REFERENCES `deductiontype` (`deduction_type_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;


-- ------------------------------------------------------------
-- Table structure for `roles`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `roles`;
CREATE TABLE `roles` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_roles_name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `roles` (`id`, `name`, `created_at`) VALUES
('1', 'Admin', '2026-06-06 14:34:07'),
('2', 'Regionaldirector', '2026-06-06 14:34:07'),
('3', 'HRHead', '2026-06-06 14:34:07'),
('4', 'HRStaff', '2026-06-06 14:34:07'),
('5', 'Chief', '2026-06-06 14:34:07'),
('6', 'Employee', '2026-06-06 14:34:07');


-- ------------------------------------------------------------
-- Table structure for `status`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `status`;
CREATE TABLE `status` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(50) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_status_name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `status` (`id`, `name`, `created_at`) VALUES
('1', 'Active', '2026-06-06 14:34:07'),
('2', 'Inactive', '2026-06-06 14:34:07');


-- ------------------------------------------------------------
-- Table structure for `tblrole`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `tblrole`;
CREATE TABLE `tblrole` (
  `role_id` int(11) NOT NULL AUTO_INCREMENT,
  `role_code` varchar(50) NOT NULL,
  `role_name` varchar(100) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`role_id`),
  UNIQUE KEY `uniq_role_code` (`role_code`)
) ENGINE=InnoDB AUTO_INCREMENT=36 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `tblrole` (`role_id`, `role_code`, `role_name`, `is_active`, `created_at`) VALUES
('1', 'employee', 'Employee', '1', '2026-06-06 15:15:47'),
('2', 'hr', 'HR', '1', '2026-06-06 15:15:47'),
('3', 'hr_staff', 'HR Staff', '1', '2026-06-06 15:15:47'),
('4', 'supervisor', 'Supervisor', '1', '2026-06-06 15:15:47'),
('5', 'admin', 'Admin', '1', '2026-06-06 15:15:47'),
('6', 'regional_director', 'Regional Director', '1', '2026-06-06 15:15:47'),
('7', 'chief_division', 'Chief Division', '1', '2026-06-06 15:15:47');


-- ------------------------------------------------------------
-- Table structure for `travel_orders`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `travel_orders`;
CREATE TABLE `travel_orders` (
  `travel_order_id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `employee_id` int(10) unsigned NOT NULL,
  `destination` varchar(255) NOT NULL,
  `purpose` varchar(255) DEFAULT NULL,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL,
  `assistance_labor` varchar(255) DEFAULT NULL,
  `appropriations` varchar(255) DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `rejected_note` text DEFAULT NULL,
  `approved_by_employee_id` int(10) unsigned DEFAULT NULL,
  `status` enum('pending','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`travel_order_id`),
  KEY `idx_travel_orders_employee_id` (`employee_id`),
  KEY `idx_travel_orders_status` (`status`),
  KEY `idx_travel_orders_start_date` (`start_date`),
  KEY `idx_travel_orders_approved_by_employee_id` (`approved_by_employee_id`),
  CONSTRAINT `fk_travel_orders_approved_by_employee` FOREIGN KEY (`approved_by_employee_id`) REFERENCES `employees` (`id`),
  CONSTRAINT `fk_travel_orders_employee` FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ------------------------------------------------------------
-- Table structure for `users`
-- ------------------------------------------------------------

DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `username` varchar(100) NOT NULL,
  `email` varchar(150) NOT NULL,
  `password_hash` varchar(255) DEFAULT NULL,
  `role_id` int(10) unsigned NOT NULL,
  `status_id` int(10) unsigned NOT NULL,
  `must_change_password` tinyint(1) NOT NULL DEFAULT 0,
  `password_changed_at` timestamp NULL DEFAULT current_timestamp(),
  `failed_login_attempts` int(10) unsigned NOT NULL DEFAULT 0,
  `locked_until` datetime DEFAULT NULL,
  `is_archived` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_username` (`username`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_role_id` (`role_id`),
  KEY `idx_users_status_id` (`status_id`),
  CONSTRAINT `fk_users_role_id` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`),
  CONSTRAINT `fk_users_status_id` FOREIGN KEY (`status_id`) REFERENCES `status` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `users` (`id`, `username`, `email`, `password_hash`, `role_id`, `status_id`, `must_change_password`, `password_changed_at`, `failed_login_attempts`, `locked_until`, `is_archived`, `created_at`) VALUES
('1', 'admin', 'admin@hris.local', '$2y$10$djPltHvczb/rdPoqeYMs3.SpY7ShHFIo8UtT1grsJXCh0EUO3b4zy', '1', '1', '0', '2026-06-06 14:34:07', '0', NULL, '0', '2026-06-06 14:34:07'),
('2', 'Dodongs Estrada Ancog', 'dodong123vx@gmail.com', '$2y$10$Extg0qJcxt1CHEPu5LSXIex9iscGTClJrJkxWn.WIP6EO3CYcgQfG', '6', '1', '1', '2026-06-06 14:39:42', '0', NULL, '0', '2026-06-06 14:39:42');


SET FOREIGN_KEY_CHECKS = 1;
-- End of HRIS database backup
