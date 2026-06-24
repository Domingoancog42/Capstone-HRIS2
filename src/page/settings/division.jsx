import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Archive,
  Building2,
  ChevronDown,
  ClipboardList,
  Database,
  Download,
  Eye,
  FileText,
  KeyRound,
  LockKeyhole,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  RotateCcw,
  Trash2,
  UnlockKeyhole,
  UserRoundCog,
} from "lucide-react";
import Swal from "sweetalert2";
import "sweetalert2/dist/sweetalert2.min.css";
import { toast } from "react-hot-toast";
import Button from "../../components/UI/button";
import Card, {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/UI/card";
import InputField from "../../components/UI/InputField";
import Modal from "../../components/UI/modal";
import Table from "../../components/UI/table";
import Pagination from "../../components/leave/Pagination";
import {
  archiveDesignation,
  archiveDivision,
  createManualBackup,
  deleteBackupRecord,
  downloadBackupRecord,
  getBackupData,
  getAuditLogs,
  getSettings,
  saveBackupSettings,
  savePermissionSettings,
  saveDesignation,
  saveDivision,
  saveLeaveType,
  saveSecurityPolicySettings,
  saveSecuritySettings,
  saveSystemConfiguration,
  unlockLockedAccount,
  restoreDesignation,
  restoreDivision,
} from "../../services/api";

const tabs = [
  { key: "organizationStructure", label: "Organization Structure", icon: Building2 },
  { key: "leaveType", label: "Leave Type", icon: FileText },
  { key: "captcha", label: "Math Captcha", icon: ShieldCheck },
  { key: "permissions", label: "Permission", icon: KeyRound },
  { key: "auditLogs", label: "Audit Logs", icon: ClipboardList },
  { key: "backupData", label: "Backup & Data", icon: Database },
  { key: "systemConfiguration", label: "System Configuration", icon: Settings2 },
  { key: "securitySettings", label: "Security Settings", icon: LockKeyhole },
];

const auditRangeOptions = [
  { value: "7d", label: "Last 7d" },
  { value: "30d", label: "Last 30d" },
  { value: "90d", label: "Last 90d" },
  { value: "all", label: "All time" },
];

const auditPageSizeOptions = [10, 25, 50, 100];
const organizationRowsPerPage = 8;

const backupScheduleOptions = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

const defaultBackupSettings = {
  automaticEnabled: false,
  schedule: "daily",
  backupPath: "",
  backupDateTime: "",
  lastAutomaticBackupAt: "",
};

const workWeekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const systemProfileOptions = ["Production", "Staging", "Development"];

const defaultSystemConfiguration = {
  companyName: "Human Resources Information System",
  companyAddress: "Mines Geosciences Bureau, DENR Region X",
  systemProfile: "Production",
  developedBy: "",
  workWeek: ["Mon", "Tue", "Wed", "Thu", "Fri"],
  totalWorkHoursPerDay: "12",
  overtimeRules: {
    regularOvertimePercent: "125",
    restDayOvertimePercent: "130",
    specialHolidayOvertimePercent: "150",
    regularHolidayOvertimePercent: "200",
  },
  undertimeRules: {
    enabled: true,
    gracePeriodMinutes: "0",
    deductionPerHour: "100.00",
  },
};

const overtimeRuleFields = [
  { key: "regularOvertimePercent", label: "Regular Overtime (%)" },
  { key: "restDayOvertimePercent", label: "Rest day Overtime (%)" },
  { key: "specialHolidayOvertimePercent", label: "Special Holiday Overtime (%)" },
  { key: "regularHolidayOvertimePercent", label: "Regular Holiday Overtime (%)" },
];

const defaultAuditPagination = {
  page: 1,
  perPage: 25,
  total: 0,
  totalPages: 1,
  from: 0,
  to: 0,
};

const securityPolicyFields = [
  {
    key: "maximumPasswordLength",
    label: "Maximum Password Length",
    helper: "Default 64. Allowed range: 6 to 256 characters.",
    min: 6,
    max: 256,
    defaultValue: 64,
  },
  {
    key: "passwordExpiryDays",
    label: "Password Expiry (days)",
    helper: "Default 90. Set to 0 to disable password expiry entirely.",
    min: 0,
    max: 3650,
    defaultValue: 90,
  },
  {
    key: "sessionTimeoutMinutes",
    label: "Session Timeout (minutes)",
    helper: "Default 30. Minimum 1. Users are signed out automatically after inactivity.",
    min: 1,
    max: 1440,
    defaultValue: 30,
  },
  {
    key: "lockoutFailedAttempts",
    label: "Lockout After Failed Attempts",
    helper: "Default 5. Accounts lock after this many consecutive failed logins.",
    min: 1,
    max: 20,
    defaultValue: 5,
  },
  {
    key: "lockoutDurationMinutes",
    label: "Lockout Duration (minutes)",
    helper: "Default 15. Locked accounts unlock automatically after this duration.",
    min: 1,
    max: 1440,
    defaultValue: 15,
  },
];

const permissionRoles = [
  { key: "admin", label: "Admin", description: "Full access across the system." },
  { key: "hrhead", label: "HR Head", description: "Oversees HR operations and approvals." },
  { key: "hrstaff", label: "HR Staff", description: "Handles employee records, leave, and reports." },
  { key: "chief", label: "Chief", description: "Manages division-level requests and team visibility." },
  { key: "regionaldirector", label: "Regional Director", description: "Approves regional actions and reviews analytics." },
  { key: "employee", label: "Employee", description: "Uses self-service requests, records, and profile tools." },
];

const permissionActions = [
  { key: "view", label: "View" },
  { key: "create", label: "Create" },
  { key: "edit", label: "Edit" },
  { key: "delete", label: "Delete" },
  { key: "approve", label: "Approve" },
  { key: "export", label: "Export" },
];

const permissionSections = [
  {
    title: "Core Access",
    items: [
      {
        key: "dashboard",
        label: "Dashboard Access",
        description: "Open the role home page.",
        defaultActions: ["view"],
      },
      {
        key: "profile",
        label: "My Profile",
        description: "View and update personal account information.",
        defaultActions: ["view", "edit"],
      },
      {
        key: "serviceRecord",
        label: "Service Record",
        description: "View and update the employee service record.",
        defaultActions: ["view", "edit"],
      },
      {
        key: "users",
        label: "User Management",
        description: "View and manage system users.",
        defaultActions: ["view", "create", "edit", "delete"],
      },
      {
        key: "permissions",
        label: "Permissions",
        description: "Configure access rules for each role.",
        defaultActions: ["view", "edit"],
      },
      {
        key: "settings",
        label: "Settings",
        description: "Update system settings and preferences.",
        defaultActions: ["view", "edit"],
      },
      {
        key: "auditLogs",
        label: "Audit Logs",
        description: "Review system activity and security events.",
        defaultActions: ["view"],
      },
      {
        key: "calendar",
        label: "Calendar",
        description: "View holidays, events, and schedule references.",
        defaultActions: ["view"],
      },
    ],
  },
  {
    title: "Workspace Access",
    items: [
      {
        key: "employees",
        label: "Employee Management",
        description: "Create, edit, and review employee records.",
        defaultActions: ["view", "create", "edit", "delete"],
      },
      {
        key: "attendance",
        label: "Attendance",
        description: "Review attendance logs, DTR records, and adjustments.",
        defaultActions: ["view", "create", "edit", "approve", "export"],
      },
      {
        key: "leave",
        label: "Leave Management",
        description: "Manage leave, travel order, pass slip, and CTO records.",
        defaultActions: ["view", "create", "edit", "approve", "export"],
      },
      {
        key: "leaveBalance",
        label: "Leave Balance",
        description: "View and update employee leave credits.",
        defaultActions: ["view", "edit"],
      },
      {
        key: "payroll",
        label: "Payroll",
        description: "Prepare payroll, payslips, deductions, and releases.",
        defaultActions: ["view", "create", "edit", "export"],
      },
      {
        key: "reports",
        label: "Reports",
        description: "Generate and export HRIS operational reports.",
        defaultActions: ["view", "export"],
      },
      {
        key: "payslip",
        label: "Payslip",
        description: "View generated payslip records.",
        defaultActions: ["view"],
      },
      {
        key: "rewards",
        label: "Rewards",
        description: "View employee rewards and recognition records.",
        defaultActions: ["view"],
      },
    ],
  },
];

const permissionItems = permissionSections.flatMap((section) => section.items);

const rolePermissionAccess = {
  admin: "all",
  hrhead: [
    "dashboard",
    "profile",
    "serviceRecord",
    "users",
    "permissions",
    "auditLogs",
    "calendar",
    "employees",
    "attendance",
    "leave",
    "leaveBalance",
    "payroll",
    "reports",
  ],
  hrstaff: [
    "dashboard",
    "profile",
    "serviceRecord",
    "calendar",
    "employees",
    "attendance",
    "leave",
    "leaveBalance",
    "reports",
  ],
  chief: [
    "dashboard",
    "profile",
    "serviceRecord",
    "calendar",
    "attendance",
    "leave",
    "reports",
  ],
  regionaldirector: [
    "dashboard",
    "profile",
    "serviceRecord",
    "calendar",
    "leave",
    "reports",
    "auditLogs",
  ],
  employee: [
    "dashboard",
    "profile",
    "serviceRecord",
    "calendar",
    "attendance",
    "leave",
    "payslip",
    "rewards",
  ],
};

function isPermissionModuleEnabledByDefault(roleKey, moduleKey) {
  const access = rolePermissionAccess[roleKey] || [];

  return access === "all" || access.includes(moduleKey);
}

function createDefaultPermissionTemplates() {
  return permissionRoles.reduce((templates, role) => {
    templates[role.key] = {
      enabled: true,
      modules: permissionItems.reduce((modules, item) => {
        const enabled = isPermissionModuleEnabledByDefault(role.key, item.key);

        modules[item.key] = {
          enabled,
          actions: enabled ? item.defaultActions : [],
        };

        return modules;
      }, {}),
    };

    return templates;
  }, {});
}

function normalizePermissionTemplates(templates = {}) {
  const defaults = createDefaultPermissionTemplates();

  return permissionRoles.reduce((normalizedTemplates, role) => {
    const sourceRole = templates?.[role.key] || {};
    const sourceModules = sourceRole.modules || {};

    normalizedTemplates[role.key] = {
      enabled: sourceRole.enabled !== false,
      modules: permissionItems.reduce((modules, item) => {
        const defaultModule = defaults[role.key].modules[item.key];
        const sourceModule = sourceModules[item.key] || {};
        const allowedActionKeys = new Set(item.defaultActions);
        const sourceActions = Array.isArray(sourceModule.actions) ? sourceModule.actions : defaultModule.actions;
        const actions = sourceActions.filter((action) => allowedActionKeys.has(action));

        modules[item.key] = {
          enabled: typeof sourceModule.enabled === "boolean" ? sourceModule.enabled : defaultModule.enabled,
          actions,
        };

        return modules;
      }, {}),
    };

    return normalizedTemplates;
  }, {});
}

function countEnabledPermissions(roleTemplate = {}) {
  if (roleTemplate.enabled === false) {
    return 0;
  }

  return Object.values(roleTemplate.modules || {}).reduce((total, modulePermission) => (
    modulePermission.enabled ? total + 1 + (modulePermission.actions?.length || 0) : total
  ), 0);
}

function permissionActionsLabel(actions = []) {
  if (!actions.length) {
    return "No access";
  }

  return actions
    .map((actionKey) => permissionActions.find((action) => action.key === actionKey)?.label || actionKey)
    .join(", ");
}

function securityPolicyFormFromSettings(settings = {}) {
  return securityPolicyFields.reduce((form, field) => {
    const rawValue = settings[field.key];
    const value =
      rawValue !== undefined && rawValue !== null && Number.isFinite(Number(rawValue))
        ? Number(rawValue)
        : field.defaultValue;

    return {
      ...form,
      [field.key]: String(value),
    };
  }, {});
}

function systemConfigText(value, fallback = "") {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function systemConfigNumberString(value, fallback, decimals = null) {
  const number = Number(value);

  if (!Number.isFinite(number)) {
    return String(fallback);
  }

  return decimals === null ? String(value) : number.toFixed(decimals);
}

function systemConfigurationFormFromSettings(settings = {}) {
  const sourceOvertime = settings.overtimeRules || {};
  const sourceUndertime = settings.undertimeRules || {};
  const selectedWorkDays = Array.isArray(settings.workWeek)
    ? settings.workWeek.filter((day) => workWeekDays.includes(day))
    : [];
  const systemProfile = systemProfileOptions.includes(settings.systemProfile)
    ? settings.systemProfile
    : defaultSystemConfiguration.systemProfile;

  return {
    companyName: systemConfigText(settings.companyName, defaultSystemConfiguration.companyName),
    companyAddress: systemConfigText(settings.companyAddress, defaultSystemConfiguration.companyAddress),
    systemProfile,
    developedBy: String(settings.developedBy ?? defaultSystemConfiguration.developedBy),
    workWeek: selectedWorkDays.length ? selectedWorkDays : defaultSystemConfiguration.workWeek,
    totalWorkHoursPerDay: systemConfigNumberString(
      settings.totalWorkHoursPerDay,
      defaultSystemConfiguration.totalWorkHoursPerDay
    ),
    overtimeRules: {
      regularOvertimePercent: systemConfigNumberString(
        sourceOvertime.regularOvertimePercent,
        defaultSystemConfiguration.overtimeRules.regularOvertimePercent
      ),
      restDayOvertimePercent: systemConfigNumberString(
        sourceOvertime.restDayOvertimePercent,
        defaultSystemConfiguration.overtimeRules.restDayOvertimePercent
      ),
      specialHolidayOvertimePercent: systemConfigNumberString(
        sourceOvertime.specialHolidayOvertimePercent,
        defaultSystemConfiguration.overtimeRules.specialHolidayOvertimePercent
      ),
      regularHolidayOvertimePercent: systemConfigNumberString(
        sourceOvertime.regularHolidayOvertimePercent,
        defaultSystemConfiguration.overtimeRules.regularHolidayOvertimePercent
      ),
    },
    undertimeRules: {
      enabled: sourceUndertime.enabled !== false,
      gracePeriodMinutes: systemConfigNumberString(
        sourceUndertime.gracePeriodMinutes,
        defaultSystemConfiguration.undertimeRules.gracePeriodMinutes
      ),
      deductionPerHour: systemConfigNumberString(
        sourceUndertime.deductionPerHour,
        defaultSystemConfiguration.undertimeRules.deductionPerHour,
        2
      ),
    },
  };
}

function parseAuditDate(value) {
  const date = new Date(String(value || "").replace(" ", "T"));
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatAuditTime(value) {
  const date = parseAuditDate(value);

  return date
    ? new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date)
    : "N/A";
}

function formatAuditDate(value) {
  const date = parseAuditDate(value);

  return date
    ? new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
    }).format(date)
    : "";
}

function formatBackupId(row = {}) {
  const id = Number(row.id);
  return Number.isFinite(id) && id > 0 ? `BKP-${String(id).padStart(4, "0")}` : "N/A";
}

function formatBackupDateTime(value) {
  const date = parseAuditDate(value);

  return date
    ? new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(date)
    : "N/A";
}

function formatLockRemaining(seconds) {
  const totalSeconds = Math.max(0, Number(seconds) || 0);

  if (totalSeconds <= 0) {
    return "Less than 1 minute";
  }

  const totalMinutes = Math.ceil(totalSeconds / 60);

  if (totalMinutes < 60) {
    return `${totalMinutes} minute${totalMinutes === 1 ? "" : "s"}`;
  }

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const hourText = `${hours} hour${hours === 1 ? "" : "s"}`;

  if (minutes === 0) {
    return hourText;
  }

  return `${hourText} ${minutes} minute${minutes === 1 ? "" : "s"}`;
}

function formatBackupDateTimeInput(value) {
  const date = parseAuditDate(value);

  if (!date) {
    return "";
  }

  const pad = (part) => String(part).padStart(2, "0");

  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("-") + `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function normalizeBackupSettings(settings = {}) {
  return {
    ...defaultBackupSettings,
    ...settings,
    backupDateTime: formatBackupDateTimeInput(settings.backupDateTime),
  };
}

function formatFileSize(value) {
  const bytes = Number(value) || 0;

  if (bytes <= 0) {
    return "0 B";
  }

  const units = ["B", "KB", "MB", "GB"];
  const unitIndex = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const amount = bytes / (1024 ** unitIndex);

  return `${amount.toFixed(unitIndex === 0 ? 0 : 2)} ${units[unitIndex]}`;
}

function backupStatusClass(status) {
  switch (String(status || "").toLowerCase()) {
    case "completed":
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
    case "deleted":
      return "border-slate-200 bg-slate-100 text-slate-700";
    case "failed":
      return "border-rose-200 bg-rose-50 text-rose-700";
    default:
      return "border-amber-200 bg-amber-50 text-amber-700";
  }
}

function organizationRecordIsArchived(record = {}) {
  return Number(record.is_archived ?? record.isArchived ?? 0) === 1;
}

function organizationStatusClass(record = {}) {
  return organizationRecordIsArchived(record)
    ? "border-slate-200 bg-slate-100 text-slate-700"
    : "border-emerald-200 bg-emerald-50 text-emerald-700";
}

export default function DivisionSettings({ onSettingsChange }) {
  const [activeTab, setActiveTab] = useState("organizationStructure");
  const [divisions, setDivisions] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [divisionQuery, setDivisionQuery] = useState("");
  const [designationQuery, setDesignationQuery] = useState("");
  const [leaveTypeQuery, setLeaveTypeQuery] = useState("");
  const [divisionModalOpen, setDivisionModalOpen] = useState(false);
  const [designationModalOpen, setDesignationModalOpen] = useState(false);
  const [leaveTypeModalOpen, setLeaveTypeModalOpen] = useState(false);
  const [editingDivision, setEditingDivision] = useState(null);
  const [editingDesignation, setEditingDesignation] = useState(null);
  const [divisionName, setDivisionName] = useState("");
  const [divisionDescription, setDivisionDescription] = useState("");
  const [designationName, setDesignationName] = useState("");
  const [designationDivisionId, setDesignationDivisionId] = useState("");
  const [leaveTypeName, setLeaveTypeName] = useState("");
  const [leaveTypeCode, setLeaveTypeCode] = useState("");
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [loginCaptchaEnabled, setLoginCaptchaEnabled] = useState(true);
  const [securityMessage, setSecurityMessage] = useState("");
  const [securitySaving, setSecuritySaving] = useState(false);
  const [securityPolicyForm, setSecurityPolicyForm] = useState(() => securityPolicyFormFromSettings());
  const [securityPolicyErrors, setSecurityPolicyErrors] = useState({});
  const [securityPolicyMessage, setSecurityPolicyMessage] = useState("");
  const [securityPolicySaving, setSecurityPolicySaving] = useState(false);
  const [lockedAccounts, setLockedAccounts] = useState([]);
  const [unlockingAccountId, setUnlockingAccountId] = useState("");
  const [systemConfigForm, setSystemConfigForm] = useState(() => systemConfigurationFormFromSettings());
  const [systemConfigErrors, setSystemConfigErrors] = useState({});
  const [systemConfigMessage, setSystemConfigMessage] = useState("");
  const [systemConfigSaving, setSystemConfigSaving] = useState(false);
  const [permissionTemplates, setPermissionTemplates] = useState(() => createDefaultPermissionTemplates());
  const [permissionUserCounts, setPermissionUserCounts] = useState({});
  const [permissionMessage, setPermissionMessage] = useState("");
  const [permissionSavingRole, setPermissionSavingRole] = useState("");
  const [expandedPermissionRows, setExpandedPermissionRows] = useState({});
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditSearchInput, setAuditSearchInput] = useState("");
  const [auditSearch, setAuditSearch] = useState("");
  const [auditDateRange, setAuditDateRange] = useState("30d");
  const [auditPageSize, setAuditPageSize] = useState(25);
  const [auditPage, setAuditPage] = useState(1);
  const [auditPagination, setAuditPagination] = useState(defaultAuditPagination);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditMessage, setAuditMessage] = useState("");
  const [divisionPage, setDivisionPage] = useState(1);
  const [designationPage, setDesignationPage] = useState(1);
  const [backupDataLoading, setBackupDataLoading] = useState(false);
  const [backupSettingsSaving, setBackupSettingsSaving] = useState(false);
  const [backupManualLoading, setBackupManualLoading] = useState(false);
  const [backupActionId, setBackupActionId] = useState("");
  const [backupMessage, setBackupMessage] = useState("");
  const [backupSettings, setBackupSettings] = useState(defaultBackupSettings);
  const [backupHistory, setBackupHistory] = useState([]);
  const [viewingBackup, setViewingBackup] = useState(null);

  const loadSettings = useCallback(async () => {
    try {
      const result = await getSettings();
      const nextSecurityPolicy = securityPolicyFormFromSettings(result.security || {});
      const nextPermissionTemplates = normalizePermissionTemplates(result.permissions?.templates || {});
      const nextSystemConfiguration = systemConfigurationFormFromSettings(result.systemConfiguration || {});

      setDivisions(result.divisions || []);
      setDesignations(result.designations || []);
      setLeaveTypes(result.leaveTypes || []);
      setDivisionPage(1);
      setDesignationPage(1);
      setLoginCaptchaEnabled(result.security?.loginCaptchaEnabled !== false);
      setLockedAccounts(Array.isArray(result.lockedAccounts) ? result.lockedAccounts : []);
      setSecurityPolicyForm(nextSecurityPolicy);
      setSecurityPolicyErrors({});
      setSystemConfigForm(nextSystemConfiguration);
      setSystemConfigErrors({});
      setSystemConfigMessage("");
      setPermissionTemplates(nextPermissionTemplates);
      setPermissionUserCounts(result.permissions?.activeUserCounts || {});
      setPermissionMessage("");
      onSettingsChange?.({
        divisions: result.divisions || [],
        designations: result.designations || [],
        leaveTypes: result.leaveTypes || [],
        security: {
          loginCaptchaEnabled: result.security?.loginCaptchaEnabled !== false,
          ...securityPolicyFields.reduce((settings, field) => ({
            ...settings,
            [field.key]: Number(nextSecurityPolicy[field.key]),
          }), {}),
        },
        permissions: {
          templates: nextPermissionTemplates,
          activeUserCounts: result.permissions?.activeUserCounts || {},
        },
        systemConfiguration: result.systemConfiguration || nextSystemConfiguration,
      });
      setMessage("");
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to load settings.");
    }
  }, [onSettingsChange]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const loadBackupData = useCallback(async () => {
    setBackupDataLoading(true);
    setBackupMessage("");

    try {
      const result = await getBackupData();
      setBackupSettings(normalizeBackupSettings(result.settings || {}));
      setBackupHistory(Array.isArray(result.history) ? result.history : []);
    } catch (error) {
      setBackupMessage(error.response?.data?.message || "Unable to load backup data.");
      setBackupHistory([]);
    } finally {
      setBackupDataLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "backupData") {
      loadBackupData();
    }
  }, [activeTab, loadBackupData]);

  const loadAuditLogs = useCallback(async (overrides = {}) => {
    const params = {
      search: auditSearch,
      range: auditDateRange,
      page: auditPage,
      perPage: auditPageSize,
      ...overrides,
    };

    setAuditLoading(true);
    setAuditMessage("");

    try {
      const result = await getAuditLogs(params);
      const pagination = result.pagination || {};
      const nextPagination = {
        page: Number(pagination.page || params.page || 1),
        perPage: Number(pagination.perPage || params.perPage || 25),
        total: Number(pagination.total || 0),
        totalPages: Number(pagination.totalPages || 1),
        from: Number(pagination.from || 0),
        to: Number(pagination.to || 0),
      };

      setAuditLogs(result.auditLogs || []);
      setAuditPagination(nextPagination);

      if (nextPagination.page !== auditPage) {
        setAuditPage(nextPagination.page);
      }

      return result;
    } catch (error) {
      setAuditLogs([]);
      setAuditPagination({
        ...defaultAuditPagination,
        perPage: auditPageSize,
      });
      setAuditMessage(error.response?.data?.message || "Unable to load audit logs.");
      return null;
    } finally {
      setAuditLoading(false);
    }
  }, [auditDateRange, auditPage, auditPageSize, auditSearch]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setAuditPage(1);
      setAuditSearch(auditSearchInput.trim());
    }, 350);

    return () => window.clearTimeout(timeout);
  }, [auditSearchInput]);

  useEffect(() => {
    loadAuditLogs();
  }, [loadAuditLogs]);

  const activeDivisions = useMemo(
    () => divisions.filter((division) => !organizationRecordIsArchived(division)),
    [divisions]
  );

  const editableDesignationDivisionOptions = useMemo(() => {
    const options = [...activeDivisions];
    const currentDivisionId = String(designationDivisionId || "");

    if (editingDesignation?.division_id) {
      const currentDivision = divisions.find(
        (division) => String(division.id) === String(editingDesignation.division_id)
      );

      if (
        currentDivision
        && !options.some((division) => String(division.id) === String(currentDivision.id))
      ) {
        options.unshift(currentDivision);
      }
    } else if (currentDivisionId) {
      const currentDivision = divisions.find((division) => String(division.id) === currentDivisionId);

      if (
        currentDivision
        && !options.some((division) => String(division.id) === String(currentDivision.id))
      ) {
        options.unshift(currentDivision);
      }
    }

    return options;
  }, [activeDivisions, designationDivisionId, divisions, editingDesignation?.division_id]);

  const filteredDivisions = useMemo(() => {
    const search = divisionQuery.trim().toLowerCase();
    const results = !search
      ? divisions
      : divisions.filter((division) =>
        [
          division.name,
          division.description,
          division.code,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(search))
      );

    return results;
  }, [divisionQuery, divisions]);

  const filteredDesignations = useMemo(() => {
    const search = designationQuery.trim().toLowerCase();
    const results = !search
      ? designations
      : designations.filter((designation) =>
        [designation.name, designation.division_name]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(search))
      );

    return results;
  }, [designationQuery, designations]);

  const divisionTotalPages = Math.max(1, Math.ceil(filteredDivisions.length / organizationRowsPerPage));
  const designationTotalPages = Math.max(1, Math.ceil(filteredDesignations.length / organizationRowsPerPage));
  const visibleDivisions = filteredDivisions.slice(
    (Math.min(divisionPage, divisionTotalPages) - 1) * organizationRowsPerPage,
    Math.min(divisionPage, divisionTotalPages) * organizationRowsPerPage
  );
  const visibleDesignations = filteredDesignations.slice(
    (Math.min(designationPage, designationTotalPages) - 1) * organizationRowsPerPage,
    Math.min(designationPage, designationTotalPages) * organizationRowsPerPage
  );

  useEffect(() => {
    setDivisionPage((current) => Math.min(Math.max(1, current), divisionTotalPages));
  }, [divisionTotalPages]);

  useEffect(() => {
    setDesignationPage((current) => Math.min(Math.max(1, current), designationTotalPages));
  }, [designationTotalPages]);

  const filteredLeaveTypes = useMemo(() => {
    const search = leaveTypeQuery.trim().toLowerCase();
    if (!search) {
      return leaveTypes;
    }

    return leaveTypes.filter((leaveType) =>
      [leaveType.name, leaveType.code, leaveType.description]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(search))
    );
  }, [leaveTypeQuery, leaveTypes]);

  const openDivisionModal = (division = null) => {
    setEditingDivision(division);
    setDivisionName(division?.name || "");
    setDivisionDescription(division?.description || "");
    setErrors({});
    setDivisionModalOpen(true);
  };

  const openDesignationModal = (designation = null) => {
    setEditingDesignation(designation);
    setDesignationName(designation?.name || "");
    setDesignationDivisionId(String(designation?.division_id || ""));
    setErrors({});
    setDesignationModalOpen(true);
  };

  const openLeaveTypeModal = () => {
    setLeaveTypeName("");
    setLeaveTypeCode("");
    setErrors({});
    setLeaveTypeModalOpen(true);
  };

  const handleSaveDivision = async (event) => {
    event.preventDefault();

    if (!divisionName.trim()) {
      setErrors({ divisionName: "Division name is required." });
      return;
    }

    setSaving(true);
    try {
      const result = await saveDivision({
        id: editingDivision?.id,
        name: divisionName.trim(),
        description: divisionDescription.trim(),
      });
      setDivisions(result.divisions || []);
      setDesignations(result.designations || []);
      onSettingsChange?.({
        divisions: result.divisions || [],
        designations: result.designations || [],
      });
      setDivisionModalOpen(false);
      setEditingDivision(null);
      setDivisionName("");
      setDivisionDescription("");
      toast.success(editingDivision ? "Division updated successfully." : "Division added successfully.");
    } catch (error) {
      const message = error.response?.data?.message || "Unable to save division.";
      setErrors({ divisionName: message });
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDesignation = async (event) => {
    event.preventDefault();
    const nextErrors = {};

    if (!designationName.trim()) {
      nextErrors.designationName = "Designation name is required.";
    }
    if (!designationDivisionId) {
      nextErrors.designationDivisionId = "Division is required.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      const result = await saveDesignation({
        id: editingDesignation?.id,
        name: designationName.trim(),
        divisionId: designationDivisionId,
      });
      setDivisions(result.divisions || []);
      setDesignations(result.designations || []);
      onSettingsChange?.({
        divisions: result.divisions || [],
        designations: result.designations || [],
      });
      setDesignationModalOpen(false);
      setEditingDesignation(null);
      setDesignationName("");
      setDesignationDivisionId("");
      toast.success(editingDesignation ? "Designation updated successfully." : "Designation added successfully.");
    } catch (error) {
      const message = error.response?.data?.message || "Unable to save designation.";
      setErrors(
        message.toLowerCase().includes("division")
          ? { designationDivisionId: message }
          : { designationName: message }
      );
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveDivision = async (division) => {
    if (!division?.id) {
      return;
    }

    const designationCount = designations.filter(
      (designation) => String(designation.division_id) === String(division.id)
    ).length;
    const confirmation = await Swal.fire({
      title: "Archive division?",
      text: designationCount
        ? `This will archive ${designationCount} designation${designationCount === 1 ? "" : "s"} under this division.`
        : "This division will be archived.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Archive",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
      focusCancel: true,
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    try {
      const result = await archiveDivision(division.id);
      setDivisions(result.divisions || []);
      setDesignations(result.designations || []);
      onSettingsChange?.({
        divisions: result.divisions || [],
        designations: result.designations || [],
      });
      toast.success("Division archived successfully. Its designations were archived too.");
    } catch (error) {
      const message = error.response?.data?.message || "Unable to archive division.";
      toast.error(message);
    }
  };

  const handleRestoreDivision = async (division) => {
    if (!division?.id) {
      return;
    }

    const confirmation = await Swal.fire({
      title: "Restore division?",
      text: "The division will be made active again.",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Restore",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#0f766e",
      cancelButtonColor: "#64748b",
      focusCancel: true,
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    try {
      const result = await restoreDivision(division.id);
      setDivisions(result.divisions || []);
      setDesignations(result.designations || []);
      onSettingsChange?.({
        divisions: result.divisions || [],
        designations: result.designations || [],
      });
      toast.success("Division restored successfully. Restore designations as needed.");
    } catch (error) {
      const message = error.response?.data?.message || "Unable to restore division.";
      toast.error(message);
    }
  };

  const handleArchiveDesignation = async (designation) => {
    if (!designation?.id) {
      return;
    }

    const confirmation = await Swal.fire({
      title: "Archive designation?",
      text: `Archive ${designation.name || "this designation"}?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Archive",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
      focusCancel: true,
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    try {
      const result = await archiveDesignation(designation.id);
      setDivisions(result.divisions || []);
      setDesignations(result.designations || []);
      onSettingsChange?.({
        divisions: result.divisions || [],
        designations: result.designations || [],
      });
      toast.success("Designation archived successfully.");
    } catch (error) {
      const message = error.response?.data?.message || "Unable to archive designation.";
      toast.error(message);
    }
  };

  const handleRestoreDesignation = async (designation) => {
    if (!designation?.id) {
      return;
    }

    if (Number(designation.division_is_archived ?? 0) === 1) {
      toast.error("Restore the division before restoring this designation.");
      return;
    }

    const confirmation = await Swal.fire({
      title: "Restore designation?",
      text: `Restore ${designation.name || "this designation"}?`,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Restore",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#0f766e",
      cancelButtonColor: "#64748b",
      focusCancel: true,
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    try {
      const result = await restoreDesignation(designation.id);
      setDivisions(result.divisions || []);
      setDesignations(result.designations || []);
      onSettingsChange?.({
        divisions: result.divisions || [],
        designations: result.designations || [],
      });
      toast.success("Designation restored successfully.");
    } catch (error) {
      const message = error.response?.data?.message || "Unable to restore designation.";
      toast.error(message);
    }
  };

  const handleSaveLeaveType = async (event) => {
    event.preventDefault();
    const nextErrors = {};

    if (!leaveTypeName.trim()) {
      nextErrors.leaveTypeName = "Leave type name is required.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      const result = await saveLeaveType({
        name: leaveTypeName.trim(),
        code: leaveTypeCode.trim(),
      });
      setDivisions(result.divisions || []);
      setDesignations(result.designations || []);
      setLeaveTypes(result.leaveTypes || []);
      onSettingsChange?.({
        divisions: result.divisions || [],
        designations: result.designations || [],
        leaveTypes: result.leaveTypes || [],
      });
      setLeaveTypeModalOpen(false);
      setLeaveTypeName("");
      setLeaveTypeCode("");
      setMessage("");
      toast.success("Leave type added successfully.");
    } catch (error) {
      setErrors({ leaveTypeName: error.response?.data?.message || "Unable to save leave type." });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleLoginCaptcha = async () => {
    const nextEnabledState = !loginCaptchaEnabled;

    setSecuritySaving(true);
    try {
      const result = await saveSecuritySettings({
        loginCaptchaEnabled: nextEnabledState,
      });
      setDivisions(result.divisions || []);
      setDesignations(result.designations || []);
      setLoginCaptchaEnabled(result.security?.loginCaptchaEnabled !== false);
      setLockedAccounts(Array.isArray(result.lockedAccounts) ? result.lockedAccounts : []);
      onSettingsChange?.({
        divisions: result.divisions || [],
        designations: result.designations || [],
        security: result.security || {},
      });
      setMessage("");
      setSecurityMessage(
        nextEnabledState
          ? "Math captcha is now enabled on the login page."
          : "Math captcha is now disabled on the login page."
      );
    } catch (error) {
      setSecurityMessage(error.response?.data?.message || "Unable to update login security settings.");
    } finally {
      setSecuritySaving(false);
    }
  };

  const updateSecurityPolicyField = (fieldKey) => (event) => {
    setSecurityPolicyForm((current) => ({
      ...current,
      [fieldKey]: event.target.value,
    }));
    setSecurityPolicyErrors((current) => ({ ...current, [fieldKey]: "" }));
    setSecurityPolicyMessage("");
  };

  const validateSecurityPolicyForm = () => {
    const nextErrors = {};
    const payload = {};

    securityPolicyFields.forEach((field) => {
      const rawValue = String(securityPolicyForm[field.key] ?? "").trim();

      if (!/^\d+$/.test(rawValue)) {
        nextErrors[field.key] = `${field.label} must be a whole number.`;
        return;
      }

      const value = Number.parseInt(rawValue, 10);

      if (value < field.min || value > field.max) {
        nextErrors[field.key] = `${field.label} must be between ${field.min} and ${field.max}.`;
        return;
      }

      payload[field.key] = value;
    });

    setSecurityPolicyErrors(nextErrors);

    return {
      isValid: Object.keys(nextErrors).length === 0,
      payload,
    };
  };

  const handleSaveSecurityPolicy = async (event) => {
    event.preventDefault();

    const validation = validateSecurityPolicyForm();

    if (!validation.isValid) {
      return;
    }

    setSecurityPolicySaving(true);
    setSecurityPolicyMessage("");

    try {
      const result = await saveSecurityPolicySettings(validation.payload);
      setDivisions(result.divisions || []);
      setDesignations(result.designations || []);
      setSecurityPolicyForm(securityPolicyFormFromSettings(result.security || {}));
      setLoginCaptchaEnabled(result.security?.loginCaptchaEnabled !== false);
      setLockedAccounts(Array.isArray(result.lockedAccounts) ? result.lockedAccounts : []);
      onSettingsChange?.({
        divisions: result.divisions || [],
        designations: result.designations || [],
        security: result.security || {},
      });
      setSecurityPolicyErrors({});
      setSecurityPolicyMessage("Security settings saved successfully.");
      toast.success("Security settings saved successfully.");
    } catch (error) {
      setSecurityPolicyMessage(error.response?.data?.message || "Unable to update security settings.");
    } finally {
      setSecurityPolicySaving(false);
    }
  };

  const updateSystemConfigField = (field) => (event) => {
    setSystemConfigForm((current) => ({
      ...current,
      [field]: event.target.value,
    }));
    setSystemConfigErrors((current) => ({ ...current, [field]: "" }));
    setSystemConfigMessage("");
  };

  const updateSystemConfigNestedField = (section, field) => (event) => {
    setSystemConfigForm((current) => ({
      ...current,
      [section]: {
        ...current[section],
        [field]: event.target.value,
      },
    }));
    setSystemConfigErrors((current) => ({ ...current, [field]: "" }));
    setSystemConfigMessage("");
  };

  const handleToggleSystemWorkDay = (day) => {
    setSystemConfigForm((current) => {
      const selectedDays = new Set(current.workWeek || []);

      if (selectedDays.has(day)) {
        selectedDays.delete(day);
      } else {
        selectedDays.add(day);
      }

      return {
        ...current,
        workWeek: workWeekDays.filter((workDay) => selectedDays.has(workDay)),
      };
    });
    setSystemConfigErrors((current) => ({ ...current, workWeek: "" }));
    setSystemConfigMessage("");
  };

  const handleToggleUndertimeDeduction = (event) => {
    setSystemConfigForm((current) => ({
      ...current,
      undertimeRules: {
        ...current.undertimeRules,
        enabled: event.target.checked,
      },
    }));
    setSystemConfigMessage("");
  };

  const validateSystemConfigurationForm = () => {
    const nextErrors = {};
    const companyName = String(systemConfigForm.companyName || "").trim();
    const companyAddress = String(systemConfigForm.companyAddress || "").trim();
    const developedBy = String(systemConfigForm.developedBy || "").trim();
    const selectedWorkDays = workWeekDays.filter((day) => systemConfigForm.workWeek?.includes(day));

    const parseNumberField = (key, label, value, minimum, maximum, integer = false) => {
      const rawValue = String(value ?? "").trim();

      if (!rawValue) {
        nextErrors[key] = `${label} is required.`;
        return null;
      }

      const parsedValue = Number(rawValue);

      if (!Number.isFinite(parsedValue) || (integer && !Number.isInteger(parsedValue))) {
        nextErrors[key] = `${label} must be a valid number.`;
        return null;
      }

      if (parsedValue < minimum || parsedValue > maximum) {
        nextErrors[key] = `${label} must be between ${minimum} and ${maximum}.`;
        return null;
      }

      return integer ? Math.trunc(parsedValue) : parsedValue;
    };

    if (!companyName) {
      nextErrors.companyName = "Company name is required.";
    }

    if (!companyAddress) {
      nextErrors.companyAddress = "Company address is required.";
    }

    if (!systemProfileOptions.includes(systemConfigForm.systemProfile)) {
      nextErrors.systemProfile = "Select a valid system profile.";
    }

    if (!selectedWorkDays.length) {
      nextErrors.workWeek = "Select at least one work day.";
    }

    const totalWorkHoursPerDay = parseNumberField(
      "totalWorkHoursPerDay",
      "Total work hours",
      systemConfigForm.totalWorkHoursPerDay,
      1,
      24
    );
    const overtimeRules = {
      regularOvertimePercent: parseNumberField(
        "regularOvertimePercent",
        "Regular overtime",
        systemConfigForm.overtimeRules.regularOvertimePercent,
        0,
        500
      ),
      restDayOvertimePercent: parseNumberField(
        "restDayOvertimePercent",
        "Rest day overtime",
        systemConfigForm.overtimeRules.restDayOvertimePercent,
        0,
        500
      ),
      specialHolidayOvertimePercent: parseNumberField(
        "specialHolidayOvertimePercent",
        "Special holiday overtime",
        systemConfigForm.overtimeRules.specialHolidayOvertimePercent,
        0,
        500
      ),
      regularHolidayOvertimePercent: parseNumberField(
        "regularHolidayOvertimePercent",
        "Regular holiday overtime",
        systemConfigForm.overtimeRules.regularHolidayOvertimePercent,
        0,
        500
      ),
    };
    const undertimeRules = {
      enabled: Boolean(systemConfigForm.undertimeRules.enabled),
      gracePeriodMinutes: parseNumberField(
        "gracePeriodMinutes",
        "Undertime grace period",
        systemConfigForm.undertimeRules.gracePeriodMinutes,
        0,
        240,
        true
      ),
      deductionPerHour: parseNumberField(
        "deductionPerHour",
        "Undertime deduction",
        systemConfigForm.undertimeRules.deductionPerHour,
        0,
        999999
      ),
    };

    setSystemConfigErrors(nextErrors);

    return {
      isValid: Object.keys(nextErrors).length === 0,
      payload: {
        companyName,
        companyAddress,
        systemProfile: systemConfigForm.systemProfile,
        developedBy,
        workWeek: selectedWorkDays,
        totalWorkHoursPerDay,
        overtimeRules,
        undertimeRules,
      },
    };
  };

  const handleSaveSystemConfiguration = async (event) => {
    event.preventDefault();

    const validation = validateSystemConfigurationForm();

    if (!validation.isValid) {
      return;
    }

    setSystemConfigSaving(true);
    setSystemConfigMessage("");

    try {
      const result = await saveSystemConfiguration(validation.payload);
      const nextSecurityPolicy = securityPolicyFormFromSettings(result.security || {});
      const nextPermissionTemplates = normalizePermissionTemplates(result.permissions?.templates || {});
      const nextSystemConfiguration = systemConfigurationFormFromSettings(
        result.systemConfiguration || validation.payload
      );

      setDivisions(result.divisions || []);
      setDesignations(result.designations || []);
      setLoginCaptchaEnabled(result.security?.loginCaptchaEnabled !== false);
      setSecurityPolicyForm(nextSecurityPolicy);
      setPermissionTemplates(nextPermissionTemplates);
      setPermissionUserCounts(result.permissions?.activeUserCounts || {});
      setSystemConfigForm(nextSystemConfiguration);
      setSystemConfigErrors({});
      setSystemConfigMessage("System settings saved successfully.");
      onSettingsChange?.({
        divisions: result.divisions || [],
        designations: result.designations || [],
        security: result.security || {},
        permissions: {
          templates: nextPermissionTemplates,
          activeUserCounts: result.permissions?.activeUserCounts || {},
        },
        systemConfiguration: result.systemConfiguration || validation.payload,
      });
      toast.success("System settings saved successfully.");
    } catch (error) {
      setSystemConfigMessage(error.response?.data?.message || "Unable to save system settings.");
    } finally {
      setSystemConfigSaving(false);
    }
  };

  const updatePermissionRole = (roleKey, updater) => {
    setPermissionTemplates((current) => {
      const normalizedCurrent = normalizePermissionTemplates(current);
      const currentRole = normalizedCurrent[roleKey];

      return {
        ...normalizedCurrent,
        [roleKey]: updater(currentRole),
      };
    });
    setPermissionMessage("");
  };

  const handleTogglePermissionRole = (roleKey) => {
    updatePermissionRole(roleKey, (roleTemplate) => ({
      ...roleTemplate,
      enabled: !roleTemplate.enabled,
    }));
  };

  const handleTogglePermissionModule = (roleKey, moduleKey) => {
    const permissionItem = permissionItems.find((item) => item.key === moduleKey);

    if (!permissionItem) {
      return;
    }

    updatePermissionRole(roleKey, (roleTemplate) => {
      const currentModule = roleTemplate.modules[moduleKey] || { enabled: false, actions: [] };
      const enabled = !currentModule.enabled;

      return {
        ...roleTemplate,
        modules: {
          ...roleTemplate.modules,
          [moduleKey]: {
            enabled,
            actions: enabled ? (currentModule.actions?.length ? currentModule.actions : permissionItem.defaultActions) : [],
          },
        },
      };
    });
  };

  const handleTogglePermissionAction = (roleKey, moduleKey, actionKey) => {
    const permissionItem = permissionItems.find((item) => item.key === moduleKey);

    if (!permissionItem || !permissionItem.defaultActions.includes(actionKey)) {
      return;
    }

    updatePermissionRole(roleKey, (roleTemplate) => {
      const currentModule = roleTemplate.modules[moduleKey] || { enabled: false, actions: [] };
      const actionSet = new Set(currentModule.actions || []);

      if (actionSet.has(actionKey)) {
        actionSet.delete(actionKey);
      } else {
        actionSet.add(actionKey);
      }

      const actions = permissionItem.defaultActions.filter((action) => actionSet.has(action));

      return {
        ...roleTemplate,
        modules: {
          ...roleTemplate.modules,
          [moduleKey]: {
            enabled: actions.length > 0 || currentModule.enabled,
            actions,
          },
        },
      };
    });
  };

  const handleTogglePermissionActionsPanel = (roleKey, moduleKey) => {
    const rowKey = `${roleKey}:${moduleKey}`;

    setExpandedPermissionRows((current) => ({
      ...current,
      [rowKey]: !current[rowKey],
    }));
  };

  const handleSavePermissionRole = async (roleKey) => {
    const roleLabel = permissionRoles.find((role) => role.key === roleKey)?.label || "Role";

    setPermissionSavingRole(roleKey);
    setPermissionMessage("");

    try {
      const result = await savePermissionSettings(normalizePermissionTemplates(permissionTemplates));
      const nextPermissionTemplates = normalizePermissionTemplates(result.permissions?.templates || {});

      setDivisions(result.divisions || []);
      setDesignations(result.designations || []);
      setPermissionTemplates(nextPermissionTemplates);
      setPermissionUserCounts(result.permissions?.activeUserCounts || {});
      onSettingsChange?.({
        divisions: result.divisions || [],
        designations: result.designations || [],
        security: result.security || {},
        permissions: {
          templates: nextPermissionTemplates,
          activeUserCounts: result.permissions?.activeUserCounts || {},
        },
      });
      setPermissionMessage(`${roleLabel} permissions saved successfully.`);
    } catch (error) {
      setPermissionMessage(error.response?.data?.message || "Unable to save permission settings.");
    } finally {
      setPermissionSavingRole("");
    }
  };

  const handleAuditDateRangeChange = (event) => {
    setAuditDateRange(event.target.value);
    setAuditPage(1);
  };

  const handleAuditPageSizeChange = (event) => {
    setAuditPageSize(Number(event.target.value));
    setAuditPage(1);
  };

  const handleAuditPreviousPage = () => {
    setAuditPage((currentPage) => Math.max(1, currentPage - 1));
  };

  const handleAuditNextPage = () => {
    setAuditPage((currentPage) => Math.min(auditPagination.totalPages || 1, currentPage + 1));
  };

  const downloadBlob = (result) => {
    const url = window.URL.createObjectURL(result.blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = result.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const updateBackupSetting = (field) => (event) => {
    const value = event.target.type === "checkbox" ? event.target.checked : event.target.value;
    setBackupSettings((current) => ({
      ...current,
      [field]: value,
    }));
    setBackupMessage("");
  };

  const handleSaveBackupSettings = async (event) => {
    event.preventDefault();

    if (!String(backupSettings.backupPath || "").trim()) {
      setBackupMessage("Backup file path is required.");
      return;
    }

    const confirmation = await Swal.fire({
      title: "Save Backup Settings?",
      text: "Apply the backup schedule, file path, and backup date/time changes?",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Save Settings",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#0f766e",
      cancelButtonColor: "#64748b",
      focusCancel: true,
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    setBackupSettingsSaving(true);
    setBackupMessage("");

    try {
      const result = await saveBackupSettings(backupSettings);
      setBackupSettings(normalizeBackupSettings(result.settings || {}));
      setBackupHistory(Array.isArray(result.history) ? result.history : []);
      setBackupMessage(result.message || "Backup settings saved successfully.");
      toast.success(result.message || "Backup settings saved successfully.");
    } catch (error) {
      setBackupMessage(error.response?.data?.message || "Unable to save backup settings.");
    } finally {
      setBackupSettingsSaving(false);
    }
  };

  const handleCreateManualBackup = async () => {
    setBackupManualLoading(true);
    setBackupMessage("");
    const toastId = toast.loading("Creating manual backup...");

    try {
      const result = await createManualBackup(backupSettings);
      setBackupSettings(normalizeBackupSettings(result.settings || backupSettings));
      setBackupHistory(Array.isArray(result.history) ? result.history : []);
      setBackupMessage(result.message || "Manual backup created successfully.");
      toast.success(result.message || "Manual backup created successfully.", { id: toastId });
      setAuditPage(1);
      await loadAuditLogs({ page: 1 });
    } catch (error) {
      const message = error.response?.data?.message || "Unable to create manual backup.";
      setBackupMessage(message);
      toast.error(message, { id: toastId });
    } finally {
      setBackupManualLoading(false);
    }
  };

  const handleDownloadBackup = async (record) => {
    if (!record?.id) {
      return;
    }

    setBackupActionId(`download:${record.id}`);
    setBackupMessage("");

    try {
      const result = await downloadBackupRecord(record.id);
      downloadBlob(result);
      setBackupMessage(`Backup downloaded: ${result.filename}`);
      setAuditPage(1);
      await loadAuditLogs({ page: 1 });
    } catch (error) {
      setBackupMessage(error.response?.data?.message || "Unable to download backup file.");
    } finally {
      setBackupActionId("");
    }
  };

  const handleDeleteBackup = async (record) => {
    if (!record?.id) {
      return;
    }

    const confirmation = await Swal.fire({
      title: "Delete Backup?",
      text: `Delete ${record.fileName || "this backup file"} from storage?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
      focusCancel: true,
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    setBackupActionId(`delete:${record.id}`);
    setBackupMessage("");

    try {
      const result = await deleteBackupRecord(record.id);
      setBackupHistory(Array.isArray(result.history) ? result.history : []);
      setBackupSettings(normalizeBackupSettings(result.settings || backupSettings));
      setBackupMessage(result.message || "Backup deleted successfully.");
      toast.success(result.message || "Backup deleted successfully.");
    } catch (error) {
      setBackupMessage(error.response?.data?.message || "Unable to delete backup.");
    } finally {
      setBackupActionId("");
    }
  };

  const handleUnlockAccount = async (account) => {
    if (!account?.id) {
      return;
    }

    const accountLabel = account.username || account.email || "this account";
    const confirmation = await Swal.fire({
      title: "Unlock Account?",
      text: `Unlock ${accountLabel} and clear failed login attempts?`,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Unlock",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#0f766e",
      cancelButtonColor: "#64748b",
      focusCancel: true,
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    setUnlockingAccountId(String(account.id));

    try {
      const result = await unlockLockedAccount(account.id);
      setLockedAccounts(Array.isArray(result.lockedAccounts) ? result.lockedAccounts : []);
      setAuditLogs(result.auditLogs || []);
      toast.success(`${accountLabel} unlocked successfully.`);
    } catch (error) {
      toast.error(error.response?.data?.message || "Unable to unlock account.");
    } finally {
      setUnlockingAccountId("");
    }
  };

  const divisionColumns = [
    {
      key: "name",
      header: "Division Name",
      render: (row) => <span className="font-semibold text-slate-900">{row.name}</span>,
    },
    {
      key: "description",
      header: "Description",
      render: (row) => (
        <div>
          <p className="m-0 max-w-[320px] truncate text-sm text-slate-700" title={row.description || "No description provided."}>
            {row.description || "No description provided."}
          </p>
          {row.code ? (
            <p className="m-0 mt-1 text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">
              Code: {row.code}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${organizationStatusClass(row)}`}>
          {organizationRecordIsArchived(row) ? "Archived" : "Active"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (row) => (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon={Pencil} onClick={() => openDivisionModal(row)}>
            Edit
          </Button>
          {organizationRecordIsArchived(row) ? (
            <Button variant="secondary" size="sm" icon={RotateCcw} onClick={() => handleRestoreDivision(row)}>
              Restore
            </Button>
          ) : (
            <Button variant="danger" size="sm" icon={Archive} onClick={() => handleArchiveDivision(row)}>
              Archive
            </Button>
          )}
        </div>
      ),
    },
  ];

  const designationColumns = [
    {
      key: "name",
      header: "Designation Name",
      render: (row) => <span className="font-semibold text-slate-900">{row.name}</span>,
    },
    {
      key: "division_name",
      header: "Assigned Division",
      render: (row) => (
        <div>
          <p className="m-0 font-semibold text-slate-900">{row.division_name || "Unassigned"}</p>
          {Number(row.division_is_archived ?? 0) === 1 ? (
            <p className="m-0 mt-1 text-xs font-semibold uppercase tracking-[0.08em] text-amber-600">
              Archived division
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${organizationStatusClass(row)}`}>
          {organizationRecordIsArchived(row) ? "Archived" : "Active"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (row) => (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon={Pencil} onClick={() => openDesignationModal(row)}>
            Edit
          </Button>
          {organizationRecordIsArchived(row) ? (
            <Button
              variant="secondary"
              size="sm"
              icon={RotateCcw}
              onClick={() => handleRestoreDesignation(row)}
              disabled={Number(row.division_is_archived ?? 0) === 1}
            >
              Restore
            </Button>
          ) : (
            <Button variant="danger" size="sm" icon={Archive} onClick={() => handleArchiveDesignation(row)}>
              Archive
            </Button>
          )}
        </div>
      ),
    },
  ];

  const leaveTypeColumns = [
    {
      key: "name",
      header: "Leave Type",
      render: (row) => (
        <div>
          <p className="m-0 font-semibold text-slate-900">{row.name}</p>
          {row.description ? (
            <p className="m-0 mt-1 max-w-[320px] truncate text-xs text-slate-500">{row.description}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "code",
      header: "Code",
      render: (row) => (
        <span className="inline-flex min-h-7 items-center rounded-full bg-slate-100 px-2.5 font-mono text-xs font-semibold text-slate-700">
          {row.code || "N/A"}
        </span>
      ),
    },
    {
      key: "maxDaysPerYear",
      header: "Max Days/Year",
      render: (row) => {
        const value = Number(row.maxDaysPerYear);
        return Number.isFinite(value) && value > 0 ? value.toFixed(2) : "No yearly cap";
      },
    },
    {
      key: "isWithPay",
      header: "With Pay",
      render: (row) => (Number(row.isWithPay) === 1 ? "Yes" : "No"),
    },
    {
      key: "requiresAttachment",
      header: "Attachment",
      render: (row) => (Number(row.requiresAttachment) === 1 ? "Required" : "Not required"),
    },
    {
      key: "isActive",
      header: "Status",
      render: (row) => (
        <span
          className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${
            Number(row.isActive) === 1
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-slate-200 bg-slate-50 text-slate-600"
          }`}
        >
          {Number(row.isActive) === 1 ? "Active" : "Inactive"}
        </span>
      ),
    },
  ];

  const lockedAccountColumns = [
    {
      key: "account",
      header: "Account",
      render: (row) => {
        const displayName = row.employeeName || row.username || "Unknown account";
        const detail = row.email || row.employeeId || row.username || "N/A";

        return (
          <div>
            <p className="m-0 font-semibold text-slate-900">{displayName}</p>
            <p className="m-0 mt-1 text-xs text-slate-500">{detail}</p>
            {row.division || row.designation ? (
              <p className="m-0 mt-1 max-w-[260px] truncate text-xs text-slate-400">
                {[row.designation, row.division].filter(Boolean).join(" - ")}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "role",
      header: "Role",
      render: (row) => row.role || "N/A",
    },
    {
      key: "failedLoginAttempts",
      header: "Failed Logins",
      render: (row) => (
        <span className="inline-flex min-h-7 items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700">
          {Number(row.failedLoginAttempts) || 0}
        </span>
      ),
    },
    {
      key: "lockedUntil",
      header: "Locked Until",
      render: (row) => (
        <div>
          <p className="m-0 font-semibold text-slate-900">{formatBackupDateTime(row.lockedUntil)}</p>
          <p className="m-0 mt-1 text-xs text-slate-500">{formatLockRemaining(row.secondsRemaining)} left</p>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (row) => (
        <Button
          variant="secondary"
          size="sm"
          icon={UnlockKeyhole}
          loading={unlockingAccountId === String(row.id)}
          onClick={() => handleUnlockAccount(row)}
        >
          Unlock
        </Button>
      ),
    },
  ];

  const auditLogColumns = [
    {
      key: "userId",
      header: "User",
      render: (row) => {
        const userName = row.userName || row.actorName || "Unknown user";
        const userEmail = row.userEmail || "";

        return (
          <div>
            <p className="m-0 font-semibold text-slate-900">{userName}</p>
            {userEmail ? (
              <p className="m-0 mt-1 text-xs text-slate-500">{userEmail}</p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "time",
      header: "Time",
      render: (row) => (
        <div>
          <p className="m-0 font-semibold text-slate-900">{formatAuditTime(row.createdAt)}</p>
          {formatAuditDate(row.createdAt) ? (
            <p className="m-0 mt-1 text-xs text-slate-500">{formatAuditDate(row.createdAt)}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (row) => (
        <div>
          <p className="m-0 font-semibold text-slate-900">{row.action || "N/A"}</p>
          {row.summary ? (
            <p className="m-0 mt-1 max-w-[260px] truncate text-xs text-slate-500">{row.summary}</p>
          ) : null}
        </div>
      ),
    },
    {
      key: "ipAddress",
      header: "IP Address",
      cellClassName: "font-mono text-xs text-slate-700",
      render: (row) => row.ipAddress || "N/A",
    },
    {
      key: "location",
      header: "Location",
      render: (row) => (
        <span className="block max-w-[240px] truncate text-sm text-slate-700" title={row.location || "Unknown"}>
          {row.location || "Unknown"}
        </span>
      ),
    },
    {
      key: "device",
      header: "Device",
      render: (row) => row.device || "Unknown",
    },
    {
      key: "browser",
      header: "Browser",
      render: (row) => row.browser || "Unknown",
    },
    {
      key: "os",
      header: "OS",
      render: (row) => row.os || "Unknown",
    },
  ];

  const backupHistoryColumns = [
    {
      key: "id",
      header: "Backup ID",
      render: (row) => <span className="font-semibold text-slate-900">{formatBackupId(row)}</span>,
    },
    {
      key: "backupDateTime",
      header: "Backup Date/Time",
      render: (row) => formatBackupDateTime(row.backupDateTime),
    },
    {
      key: "backupType",
      header: "Backup Type",
      render: (row) => row.backupType || "Manual",
    },
    {
      key: "fileName",
      header: "File Name",
      render: (row) => (
        <span className="block max-w-[260px] truncate font-semibold text-slate-900" title={row.fileName || "N/A"}>
          {row.fileName || "N/A"}
        </span>
      ),
    },
    {
      key: "filePath",
      header: "File Path",
      render: (row) => (
        <span className="block max-w-[320px] truncate text-sm text-slate-600" title={row.filePath || "N/A"}>
          {row.filePath || "N/A"}
        </span>
      ),
    },
    {
      key: "fileSize",
      header: "File Size",
      render: (row) => formatFileSize(row.fileSize),
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${backupStatusClass(row.status)}`}>
          {row.status || "Completed"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      headerClassName: "text-center",
      cellClassName: "whitespace-nowrap",
      render: (row) => {
        const unavailable = row.status === "Deleted" || row.status === "Failed";

        return (
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" size="sm" icon={Eye} onClick={() => setViewingBackup(row)}>
              View
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={Download}
              loading={backupActionId === `download:${row.id}`}
              disabled={unavailable}
              onClick={() => handleDownloadBackup(row)}
            >
              Download
            </Button>
            <Button
              variant="danger"
              size="sm"
              icon={Trash2}
              loading={backupActionId === `delete:${row.id}`}
              disabled={row.status === "Deleted"}
              onClick={() => handleDeleteBackup(row)}
            >
              Delete
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="grid w-full gap-5">
      <Card className="shadow-sm">
        <CardHeader className="gap-4">
          <div>
            <CardTitle>Settings</CardTitle>
            <CardDescription>Manage organization setup and security controls.</CardDescription>
            {message ? <p className="m-0 mt-2 text-sm font-semibold text-rose-700">{message}</p> : null}
          </div>
          <div className="flex flex-wrap gap-2 rounded-2xl bg-slate-100 p-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`relative inline-flex min-h-11 transform-gpu items-center gap-2 overflow-hidden rounded-xl px-4 text-sm font-semibold transition duration-200 ease-out hover:-translate-y-0.5 hover:shadow-sm active:scale-[0.98] ${
                    active
                      ? "text-[#B21F1F]"
                      : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="settings-active-tab"
                      className="absolute inset-0 rounded-xl bg-white shadow-sm"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    />
                  ) : null}
                  <Icon size={17} className="relative z-10" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </CardHeader>
      </Card>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 12, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.99 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="transform-gpu"
        >
      {activeTab === "organizationStructure" ? (
        <Card className="overflow-hidden shadow-sm">
          <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle>Organization Structure</CardTitle>
              <CardDescription>Manage Divisions and Designations in one location.</CardDescription>
            </div>
            <span className="inline-flex w-fit rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">
              {activeDivisions.length} active division{activeDivisions.length === 1 ? "" : "s"}
            </span>
          </CardHeader>
          <CardContent className="grid gap-4 xl:grid-cols-2">
            <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-5">
                <div className="flex items-start gap-3">
                  <div className="grid h-11 w-11 place-items-center rounded-2xl bg-teal-50 text-teal-700">
                    <Building2 size={18} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="m-0 text-lg font-semibold text-slate-950">Division Management</h3>
                    <p className="m-0 mt-1 text-sm leading-6 text-slate-600">
                      View, search, archive, and restore divisions without leaving this page.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <InputField
                    name="divisionSearch"
                    value={divisionQuery}
                    onChange={(event) => {
                      setDivisionQuery(event.target.value);
                      setDivisionPage(1);
                    }}
                    placeholder="Search divisions"
                    icon={Search}
                    aria-label="Search divisions"
                    className="w-full sm:flex-1"
                  />
                  <Button icon={Plus} onClick={() => openDivisionModal()}>
                    Add Division
                  </Button>
                </div>
              </div>
              <div className="px-5 py-5">
                <Table
                  columns={divisionColumns}
                  data={visibleDivisions}
                  emptyMessage="No divisions found."
                  tableClassName="min-w-[980px]"
                  className="rounded-2xl border border-slate-200"
                  stickyHeader
                />
                <div className="mt-4">
                  <Pagination
                    currentPage={Math.min(divisionPage, divisionTotalPages)}
                    totalPages={divisionTotalPages}
                    onPageChange={setDivisionPage}
                  />
                </div>
              </div>
            </section>

            <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-5">
                <div className="flex items-start gap-3">
                  <div className="grid h-11 w-11 place-items-center rounded-2xl bg-blue-50 text-blue-700">
                    <UserRoundCog size={18} />
                  </div>
                  <div className="min-w-0">
                    <h3 className="m-0 text-lg font-semibold text-slate-950">Designation Management</h3>
                    <p className="m-0 mt-1 text-sm leading-6 text-slate-600">
                      View, search, archive, and restore designations while keeping each role linked to a division.
                    </p>
                    {activeDivisions.length === 0 ? (
                      <p className="m-0 mt-2 text-sm font-semibold text-amber-700">
                        Restore a division before creating a new designation.
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <InputField
                    name="designationSearch"
                    value={designationQuery}
                    onChange={(event) => {
                      setDesignationQuery(event.target.value);
                      setDesignationPage(1);
                    }}
                    placeholder="Search designations"
                    icon={Search}
                    aria-label="Search designations"
                    className="w-full sm:flex-1"
                  />
                  <Button
                    icon={Plus}
                    onClick={() => openDesignationModal()}
                    disabled={activeDivisions.length === 0}
                  >
                    Add Designation
                  </Button>
                </div>
              </div>
              <div className="px-5 py-5">
                <Table
                  columns={designationColumns}
                  data={visibleDesignations}
                  emptyMessage="No designations found."
                  tableClassName="min-w-[1020px]"
                  className="rounded-2xl border border-slate-200"
                  stickyHeader
                />
                <div className="mt-4">
                  <Pagination
                    currentPage={Math.min(designationPage, designationTotalPages)}
                    totalPages={designationTotalPages}
                    onPageChange={setDesignationPage}
                  />
                </div>
              </div>
            </section>
          </CardContent>
        </Card>
      ) : null}

      {activeTab === "leaveType" ? (
        <Card className="overflow-hidden shadow-sm">
          <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle>Leave Type Management</CardTitle>
              <CardDescription>Maintain the leave types available for employee leave requests.</CardDescription>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <InputField
                name="leaveTypeSearch"
                value={leaveTypeQuery}
                onChange={(event) => setLeaveTypeQuery(event.target.value)}
                placeholder="Search leave types"
                icon={Search}
                aria-label="Search leave types"
                className="w-full sm:w-[320px]"
              />
              <Button icon={Plus} onClick={openLeaveTypeModal}>
                Add New Leave Type
              </Button>
            </div>
          </CardHeader>
          <CardContent className="overflow-hidden">
            <Table
              columns={leaveTypeColumns}
              data={filteredLeaveTypes}
              rowKey="id"
              emptyMessage="No leave types found."
              tableClassName="min-w-[1120px]"
              className="rounded-2xl border border-slate-200"
            />
          </CardContent>
        </Card>
      ) : null}

      {activeTab === "captcha" ? (
        <Card className="shadow-sm">
          <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle>Login Security</CardTitle>
              <CardDescription>
                Control whether the login page requires a math captcha before users can sign in.
              </CardDescription>
            </div>
            <div
              className={`inline-flex min-h-10 items-center rounded-full px-3 py-1 text-sm font-semibold ${
                loginCaptchaEnabled
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-amber-50 text-amber-800"
              }`}
            >
              {loginCaptchaEnabled ? "Captcha Enabled" : "Captcha Disabled"}
            </div>
          </CardHeader>
          <CardContent className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <p className="m-0 text-base font-semibold text-slate-900">
                Login math verification
              </p>
              <p className="m-0 mt-2 text-sm leading-6 text-slate-600">
                When enabled, users must answer the math captcha on the login page before access is granted.
              </p>
              {securityMessage ? (
                <p className="m-0 mt-3 text-sm font-semibold text-slate-700">{securityMessage}</p>
              ) : null}
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={loginCaptchaEnabled}
              disabled={securitySaving}
              onClick={handleToggleLoginCaptcha}
              className={[
                "inline-flex min-h-[46px] min-w-[190px] items-center justify-between gap-3 rounded-full border px-2 py-1 text-sm font-semibold shadow-sm transition focus:outline-none focus:ring-2 focus:ring-[#B21F1F]/20 disabled:cursor-not-allowed disabled:opacity-70",
                loginCaptchaEnabled
                  ? "border-[#B21F1F] bg-[#B21F1F] text-white hover:bg-[#971919]"
                  : "border-[#e5c2c2] bg-white text-[#B21F1F] hover:border-[#d79f9f] hover:bg-[#fdf2f2]",
              ].join(" ")}
            >
              <span className="px-3">
                {securitySaving ? "Saving..." : loginCaptchaEnabled ? "Enabled" : "Disabled"}
              </span>
              <span
                className={[
                  "grid h-9 w-9 place-items-center rounded-full bg-white text-xs font-bold shadow transition",
                  loginCaptchaEnabled ? "text-[#B21F1F]" : "text-[#B21F1F]",
                ].join(" ")}
                aria-hidden="true"
              >
                {loginCaptchaEnabled ? "ON" : "OFF"}
              </span>
            </button>
          </CardContent>
        </Card>
      ) : null}

      {activeTab === "permissions" ? (
        <div className="grid gap-4">
          <Card className="shadow-sm">
            <CardHeader className="flex flex-col gap-2 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <CardTitle>Permission Templates</CardTitle>
                <CardDescription>
                  Configure which role templates can access each HRIS module and action.
                </CardDescription>
                {permissionMessage ? (
                  <p className="m-0 mt-2 text-sm font-semibold text-slate-700">{permissionMessage}</p>
                ) : null}
              </div>
              <span className="inline-flex w-fit rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">
                {permissionRoles.length} role templates
              </span>
            </CardHeader>
          </Card>

          <section className="grid gap-4 xl:grid-cols-2 2xl:grid-cols-3">
            {permissionRoles.map((role) => {
              const roleTemplate = permissionTemplates[role.key] || createDefaultPermissionTemplates()[role.key];
              const enabledCount = countEnabledPermissions(roleTemplate);
              const activeUserCount = permissionUserCounts[role.key] || 0;
              const roleDisabled = roleTemplate.enabled === false;

              return (
                <div
                  key={role.key}
                  className={`overflow-hidden rounded-[1.35rem] border bg-white shadow-sm ${
                    roleDisabled ? "border-slate-200 opacity-75" : "border-slate-200"
                  }`}
                >
                  <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-4 py-4">
                    <div className="min-w-0">
                      <h3 className="m-0 text-lg font-semibold text-slate-950">{role.label}</h3>
                      <p className="m-0 mt-2 text-sm leading-6 text-slate-600">{role.description}</p>
                      <p className="m-0 mt-2 text-xs font-semibold text-slate-500">
                        {activeUserCount} active {activeUserCount === 1 ? "user inherits" : "users inherit"} this template.
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                      {enabledCount} enabled
                    </span>
                  </div>

                  <div className="flex justify-end gap-2 border-b border-slate-200 bg-slate-50/70 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleTogglePermissionRole(role.key)}
                      className={`inline-flex min-h-10 items-center rounded-lg border px-4 text-sm font-semibold transition ${
                        roleDisabled
                          ? "border-[#e5c2c2] bg-[#fff5f5] text-[#B21F1F] hover:bg-[#fdf2f2]"
                          : "border-[#d79f9f] bg-[#fff1f1] text-[#B21F1F] hover:bg-[#fde9e9]"
                      }`}
                    >
                      {roleDisabled ? "Enable" : "Disable"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSavePermissionRole(role.key)}
                      disabled={permissionSavingRole === role.key}
                      className="inline-flex min-h-10 items-center rounded-lg border border-[#B21F1F] bg-[#B21F1F] px-4 text-sm font-semibold text-white transition hover:border-[#971919] hover:bg-[#971919] disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      {permissionSavingRole === role.key ? "Saving..." : "Save"}
                    </button>
                  </div>

                  <div className="max-h-[520px] overflow-y-auto px-4 py-4">
                    {permissionSections.map((section) => (
                      <div className="mb-5 last:mb-0" key={`${role.key}-${section.title}`}>
                        <p className="m-0 mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-500">
                          {section.title}
                        </p>

                        <div className="grid gap-2">
                          {section.items.map((item) => {
                            const modulePermission = roleTemplate.modules?.[item.key] || {
                              enabled: false,
                              actions: [],
                            };
                            const rowKey = `${role.key}:${item.key}`;
                            const actionsOpen = Boolean(expandedPermissionRows[rowKey]);
                            const enabled = roleTemplate.enabled !== false && modulePermission.enabled;
                            const actionsLabel = permissionActionsLabel(enabled ? modulePermission.actions : []);
                            const canExpandActions = item.defaultActions.length > 1;

                            return (
                              <div
                                key={rowKey}
                                className={`rounded-2xl border px-3 py-3 transition ${
                                  enabled
                                    ? "border-slate-200 bg-white"
                                    : "border-slate-200 bg-slate-50"
                                }`}
                              >
                                <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
                                  <div className="flex min-w-0 items-start gap-3">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(modulePermission.enabled)}
                                      disabled={roleDisabled}
                                      onChange={() => handleTogglePermissionModule(role.key, item.key)}
                                      className="mt-1 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 disabled:cursor-not-allowed"
                                      aria-label={`${role.label} ${item.label}`}
                                    />
                                    <div className="min-w-0">
                                      <p className="m-0 text-sm font-semibold text-slate-950">{item.label}</p>
                                      <p className="m-0 mt-1 text-sm leading-5 text-slate-600">{item.description}</p>
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                                    <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-600">
                                      {enabled ? "Enabled" : "Disabled"}
                                    </span>
                                    <span
                                      className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                                        enabled
                                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                          : "border-emerald-100 bg-emerald-50 text-emerald-700"
                                      }`}
                                    >
                                      {actionsLabel}
                                    </span>
                                    {canExpandActions ? (
                                      <button
                                        type="button"
                                        disabled={roleDisabled || !modulePermission.enabled}
                                        onClick={() => handleTogglePermissionActionsPanel(role.key, item.key)}
                                        className="inline-flex min-h-9 items-center gap-2 rounded-full border border-[#e5c2c2] bg-white px-3 text-xs font-semibold uppercase tracking-[0.06em] text-[#B21F1F] transition hover:border-[#d79f9f] hover:bg-[#fdf2f2] disabled:cursor-not-allowed disabled:opacity-50"
                                      >
                                        Show Actions
                                        <ChevronDown
                                          size={15}
                                          className={`transition-transform ${actionsOpen ? "rotate-180" : ""}`}
                                        />
                                      </button>
                                    ) : null}
                                  </div>
                                </div>

                                {actionsOpen && canExpandActions ? (
                                  <div className="mt-3 grid gap-2 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-3">
                                    {item.defaultActions.map((actionKey) => {
                                      const actionLabel = permissionActions.find((action) => action.key === actionKey)?.label || actionKey;
                                      const checked = modulePermission.actions?.includes(actionKey);

                                      return (
                                        <label
                                          className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700"
                                          key={`${rowKey}-${actionKey}`}
                                        >
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            disabled={roleDisabled || !modulePermission.enabled}
                                            onChange={() => handleTogglePermissionAction(role.key, item.key, actionKey)}
                                            className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 disabled:cursor-not-allowed"
                                          />
                                          {actionLabel}
                                        </label>
                                      );
                                    })}
                                  </div>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </section>
        </div>
      ) : null}

      {activeTab === "auditLogs" ? (
        <Card className="shadow-sm">
          <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle>Audit Logs</CardTitle>
              <CardDescription>
                Review login, logout, and system activity captured by the HRIS audit log table.
              </CardDescription>
            </div>
            <span className="inline-flex w-fit rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">
              {auditPagination.total} records
            </span>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative w-full sm:w-[260px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                  <input
                    type="search"
                    value={auditSearchInput}
                    onChange={(event) => setAuditSearchInput(event.target.value)}
                    placeholder="Search user, action, device..."
                    className="min-h-9 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pl-9 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                    aria-label="Search audit logs"
                  />
                </div>
                <select
                  value={auditDateRange}
                  onChange={handleAuditDateRangeChange}
                  className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  aria-label="Audit log date range"
                >
                  {auditRangeOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <select
                  value={auditPageSize}
                  onChange={handleAuditPageSizeChange}
                  className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  aria-label="Audit logs per page"
                >
                  {auditPageSizeOptions.map((pageSize) => (
                    <option key={pageSize} value={pageSize}>
                      {pageSize} / page
                    </option>
                  ))}
                </select>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={RefreshCw}
                  loading={auditLoading}
                  onClick={() => loadAuditLogs()}
                >
                  Refresh
                </Button>
              </div>
              {auditMessage ? (
                <p className="m-0 text-sm font-semibold text-rose-700">{auditMessage}</p>
              ) : null}
            </div>
            <Table
              columns={auditLogColumns}
              data={auditLogs}
              rowKey="id"
              emptyMessage={auditLoading ? "Loading audit logs..." : "No audit log entries found."}
              stickyHeader
              tableClassName="min-w-[1180px]"
              className="max-h-[620px] rounded-2xl border border-slate-200"
            />
            <div className="flex flex-col gap-3 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
              <p className="m-0 font-semibold">
                Showing {auditPagination.from}-{auditPagination.to} of {auditPagination.total}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={auditLoading || auditPagination.page <= 1}
                  onClick={handleAuditPreviousPage}
                >
                  Previous
                </Button>
                <span className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-700">
                  Page {auditPagination.page} of {auditPagination.totalPages}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={auditLoading || auditPagination.page >= auditPagination.totalPages}
                  onClick={handleAuditNextPage}
                >
                  Next
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {activeTab === "backupData" ? (
        <div className="grid gap-4">
          <Card className="shadow-sm">
            <form onSubmit={handleSaveBackupSettings}>
              <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <CardTitle>Backup & Data</CardTitle>
                  <CardDescription>
                    Configure automatic database backups and create immediate manual backups.
                  </CardDescription>
                  {backupMessage ? (
                    <p className="m-0 mt-2 text-sm font-semibold text-slate-700">{backupMessage}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    icon={RefreshCw}
                    loading={backupDataLoading}
                    onClick={loadBackupData}
                  >
                    Refresh
                  </Button>
                  <Button type="submit" icon={Save} loading={backupSettingsSaving}>
                    Save Settings
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="grid gap-4 lg:grid-cols-[220px_220px_240px_minmax(0,1fr)]">
                <label className="flex min-h-[46px] items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 text-sm font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={Boolean(backupSettings.automaticEnabled)}
                    onChange={updateBackupSetting("automaticEnabled")}
                    className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-200"
                  />
                  Automatic Backup
                </label>
                <div>
                  <label htmlFor="backupSchedule" className="mb-2 block text-sm font-semibold text-slate-700">
                    Backup Schedule
                  </label>
                  <select
                    id="backupSchedule"
                    value={backupSettings.schedule || "daily"}
                    onChange={updateBackupSetting("schedule")}
                    className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
                  >
                    {backupScheduleOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
                <InputField
                  label="Backup Date/Time"
                  name="backupDateTime"
                  type="datetime-local"
                  value={backupSettings.backupDateTime || ""}
                  onChange={updateBackupSetting("backupDateTime")}
                />
                <InputField
                  label="Backup File Path"
                  name="backupPath"
                  value={backupSettings.backupPath || ""}
                  onChange={updateBackupSetting("backupPath")}
                  placeholder="C:\\xampp\\htdocs\\Capstone2\\backend\\backups"
                  required
                />
              </CardContent>
            </form>
          </Card>

          <Card className="shadow-sm">
            <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <CardTitle>Backup History</CardTitle>
                <CardDescription>
                  Completed manual and automatic backups are listed with their storage details.
                </CardDescription>
              </div>
              <Button icon={PlayCircle} loading={backupManualLoading} onClick={handleCreateManualBackup}>
                Manual Backup
              </Button>
            </CardHeader>
            <CardContent className="grid gap-4">
              <Table
                columns={backupHistoryColumns}
                data={backupHistory}
                rowKey="id"
                emptyMessage={backupDataLoading ? "Loading backup history..." : "No backup history found."}
                stickyHeader
                tableClassName="min-w-[1460px]"
                className="max-h-[620px] rounded-2xl border border-slate-200"
              />
            </CardContent>
          </Card>
        </div>
      ) : null}

      {activeTab === "systemConfiguration" ? (
        <Card className="shadow-sm">
          <form onSubmit={handleSaveSystemConfiguration}>
            <CardHeader>
              <div>
                <CardTitle>System Configuration</CardTitle>
                {systemConfigMessage ? (
                  <p className="m-0 mt-2 text-sm font-semibold text-slate-700">{systemConfigMessage}</p>
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="grid gap-4 lg:grid-cols-2">
                <section className="rounded-lg border border-slate-200 bg-white p-5">
                  <h3 className="m-0 text-sm font-bold text-slate-800">General</h3>
                  <div className="mt-4 grid gap-3">
                    <InputField
                      label="Company name"
                      name="companyName"
                      value={systemConfigForm.companyName}
                      onChange={updateSystemConfigField("companyName")}
                      error={systemConfigErrors.companyName}
                    />
                    <InputField
                      label="Company address"
                      name="companyAddress"
                      value={systemConfigForm.companyAddress}
                      onChange={updateSystemConfigField("companyAddress")}
                      error={systemConfigErrors.companyAddress}
                    />
                    <div>
                      <label htmlFor="systemProfile" className="mb-2 block text-sm font-semibold text-slate-700">
                        System Profile
                      </label>
                      <select
                        id="systemProfile"
                        value={systemConfigForm.systemProfile}
                        onChange={updateSystemConfigField("systemProfile")}
                        className={`min-h-[46px] w-full rounded-lg border bg-white px-3.5 py-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 ${
                          systemConfigErrors.systemProfile ? "border-rose-600" : "border-slate-200"
                        }`}
                      >
                        {systemProfileOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                      {systemConfigErrors.systemProfile ? (
                        <p className="mt-1.5 text-sm text-rose-700">{systemConfigErrors.systemProfile}</p>
                      ) : null}
                    </div>
                    <InputField
                      label="Developed By"
                      name="developedBy"
                      value={systemConfigForm.developedBy}
                      onChange={updateSystemConfigField("developedBy")}
                      error={systemConfigErrors.developedBy}
                    />
                  </div>
                </section>

                <section className="rounded-lg border border-slate-200 bg-white p-5">
                  <h3 className="m-0 text-sm font-bold text-slate-800">Work Schedule</h3>
                  <div className="mt-4 grid gap-4">
                    <div>
                      <p className="m-0 mb-2 text-sm font-semibold text-slate-700">Work week</p>
                      <div className="flex flex-wrap gap-x-4 gap-y-2">
                        {workWeekDays.map((day) => (
                          <label
                            key={day}
                            className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700"
                          >
                            <input
                              type="checkbox"
                              checked={systemConfigForm.workWeek.includes(day)}
                              onChange={() => handleToggleSystemWorkDay(day)}
                              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                            <span>{day}</span>
                          </label>
                        ))}
                      </div>
                      {systemConfigErrors.workWeek ? (
                        <p className="mt-1.5 text-sm text-rose-700">{systemConfigErrors.workWeek}</p>
                      ) : null}
                    </div>
                    <InputField
                      label="Total work hours (per day)"
                      name="totalWorkHoursPerDay"
                      type="number"
                      min="1"
                      max="24"
                      step="0.25"
                      value={systemConfigForm.totalWorkHoursPerDay}
                      onChange={updateSystemConfigField("totalWorkHoursPerDay")}
                      error={systemConfigErrors.totalWorkHoursPerDay}
                    />
                  </div>
                </section>

                <section className="rounded-lg border border-slate-200 bg-white p-5">
                  <h3 className="m-0 text-sm font-bold text-slate-800">Overtime Rules</h3>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {overtimeRuleFields.map((field) => (
                      <div key={field.key}>
                        <label htmlFor={field.key} className="mb-2 block text-sm font-semibold text-slate-700">
                          {field.label}
                        </label>
                        <div
                          className={`flex min-h-[46px] items-center rounded-lg border bg-white ${
                            systemConfigErrors[field.key] ? "border-rose-600" : "border-slate-200"
                          }`}
                        >
                          <input
                            id={field.key}
                            type="number"
                            min="0"
                            max="500"
                            step="0.01"
                            value={systemConfigForm.overtimeRules[field.key]}
                            onChange={updateSystemConfigNestedField("overtimeRules", field.key)}
                            className="min-w-0 flex-1 rounded-l-lg bg-transparent px-3.5 py-3 text-slate-900 outline-none"
                          />
                          <span className="px-3 text-sm font-semibold text-slate-500">%</span>
                        </div>
                        {systemConfigErrors[field.key] ? (
                          <p className="mt-1.5 text-sm text-rose-700">{systemConfigErrors[field.key]}</p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-lg border border-slate-200 bg-white p-5">
                  <h3 className="m-0 text-sm font-bold text-slate-800">Undertime Rules</h3>
                  <div className="mt-4 grid gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={systemConfigForm.undertimeRules.enabled}
                        onChange={handleToggleUndertimeDeduction}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>Enable undertime deduction</span>
                    </label>
                    <InputField
                      label="Undertime grace period (minutes)"
                      name="gracePeriodMinutes"
                      type="number"
                      min="0"
                      max="240"
                      step="1"
                      value={systemConfigForm.undertimeRules.gracePeriodMinutes}
                      onChange={updateSystemConfigNestedField("undertimeRules", "gracePeriodMinutes")}
                      error={systemConfigErrors.gracePeriodMinutes}
                    />
                    <InputField
                      label="Undertime deduction (per hour)"
                      name="deductionPerHour"
                      type="number"
                      min="0"
                      step="0.01"
                      value={systemConfigForm.undertimeRules.deductionPerHour}
                      onChange={updateSystemConfigNestedField("undertimeRules", "deductionPerHour")}
                      error={systemConfigErrors.deductionPerHour}
                    />
                  </div>
                </section>
              </div>

              <div className="flex justify-end">
                <Button type="submit" icon={Save} loading={systemConfigSaving}>
                  Save System Settings
                </Button>
              </div>
            </CardContent>
          </form>
        </Card>
      ) : null}

      {activeTab === "securitySettings" ? (
        <div className="grid gap-6">
          <Card className="shadow-sm">
            <form onSubmit={handleSaveSecurityPolicy}>
              <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div>
                  <CardTitle>Security Settings</CardTitle>
                  <CardDescription>Configure password, session, and account lockout rules.</CardDescription>
                  {securityPolicyMessage ? (
                    <p className="m-0 mt-2 text-sm font-semibold text-slate-700">{securityPolicyMessage}</p>
                  ) : null}
                </div>
                <Button type="submit" icon={Save} loading={securityPolicySaving}>
                  Save Settings
                </Button>
              </CardHeader>
              <CardContent className="grid gap-3">
                {securityPolicyFields.map((field) => (
                  <div
                    className={`grid gap-4 rounded-2xl border bg-slate-50 p-5 sm:grid-cols-[minmax(0,1fr)_190px] sm:items-center ${
                      securityPolicyErrors[field.key] ? "border-rose-200" : "border-slate-200"
                    }`}
                    key={field.key}
                  >
                    <div>
                      <label
                        htmlFor={field.key}
                        className="block text-sm font-semibold text-slate-900"
                      >
                        {field.label}
                      </label>
                      <p className="m-0 mt-2 text-sm leading-6 text-slate-600">{field.helper}</p>
                      {securityPolicyErrors[field.key] ? (
                        <p className="m-0 mt-2 text-sm font-semibold text-rose-700">
                          {securityPolicyErrors[field.key]}
                        </p>
                      ) : null}
                    </div>
                    <input
                      id={field.key}
                      type="number"
                      min={field.min}
                      max={field.max}
                      step="1"
                      value={securityPolicyForm[field.key] ?? ""}
                      onChange={updateSecurityPolicyField(field.key)}
                      className={`min-h-[46px] w-full rounded-lg border bg-white px-3.5 py-3 text-sm font-semibold text-slate-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 ${
                        securityPolicyErrors[field.key] ? "border-rose-400" : "border-slate-200"
                      }`}
                    />
                  </div>
                ))}
              </CardContent>
            </form>
          </Card>

          <Card className="shadow-sm">
            <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <CardTitle>Locked Accounts</CardTitle>
                <CardDescription>Accounts appear here only while failed login attempts have locked them.</CardDescription>
              </div>
              <span className="inline-flex min-h-8 items-center rounded-full border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-700">
                {lockedAccounts.length} locked
              </span>
            </CardHeader>
            <CardContent>
              <Table
                columns={lockedAccountColumns}
                data={lockedAccounts}
                emptyMessage="No accounts are currently locked from failed logins."
              />
            </CardContent>
          </Card>
        </div>
      ) : null}
        </motion.div>
      </AnimatePresence>

      <Modal
        open={Boolean(viewingBackup)}
        title="Backup Details"
        onClose={() => setViewingBackup(null)}
        maxWidth="max-w-2xl"
        footer={<Button variant="secondary" onClick={() => setViewingBackup(null)}>Close</Button>}
      >
        {viewingBackup ? (
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-semibold text-slate-500">Backup ID</dt>
              <dd className="m-0 mt-1 font-semibold text-slate-950">{formatBackupId(viewingBackup)}</dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-slate-500">Status</dt>
              <dd className="m-0 mt-1">
                <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${backupStatusClass(viewingBackup.status)}`}>
                  {viewingBackup.status || "Completed"}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-slate-500">Backup Date/Time</dt>
              <dd className="m-0 mt-1 text-slate-950">{formatBackupDateTime(viewingBackup.backupDateTime)}</dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-slate-500">Backup Type</dt>
              <dd className="m-0 mt-1 text-slate-950">{viewingBackup.backupType || "Manual"}</dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-slate-500">File Name</dt>
              <dd className="m-0 mt-1 break-words text-slate-950">{viewingBackup.fileName || "N/A"}</dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-slate-500">File Size</dt>
              <dd className="m-0 mt-1 text-slate-950">{formatFileSize(viewingBackup.fileSize)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-sm font-semibold text-slate-500">File Path</dt>
              <dd className="m-0 mt-1 break-words text-slate-950">{viewingBackup.filePath || "N/A"}</dd>
            </div>
            {viewingBackup.errorMessage ? (
              <div className="sm:col-span-2">
                <dt className="text-sm font-semibold text-slate-500">Error</dt>
                <dd className="m-0 mt-1 break-words text-rose-700">{viewingBackup.errorMessage}</dd>
              </div>
            ) : null}
          </dl>
        ) : null}
      </Modal>

      <Modal
        open={leaveTypeModalOpen}
        title="Add Leave Type"
        onClose={() => setLeaveTypeModalOpen(false)}
      >
        <form className="grid gap-5" onSubmit={handleSaveLeaveType}>
          <InputField
            label="Leave Type Name"
            name="leaveTypeName"
            value={leaveTypeName}
            onChange={(event) => {
              setLeaveTypeName(event.target.value);
              setErrors((current) => ({ ...current, leaveTypeName: "" }));
            }}
            placeholder="Enter leave type name"
            error={errors.leaveTypeName}
          />
          <InputField
            label="Code"
            name="leaveTypeCode"
            value={leaveTypeCode}
            onChange={(event) => {
              setLeaveTypeCode(event.target.value.toUpperCase());
              setErrors((current) => ({ ...current, leaveTypeCode: "" }));
            }}
            placeholder="Auto-generated if blank"
            error={errors.leaveTypeCode}
          />
          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <Button type="button" variant="ghost" onClick={() => setLeaveTypeModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save Leave Type
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={divisionModalOpen}
        title={editingDivision ? "Edit Division" : "Add Division"}
        onClose={() => setDivisionModalOpen(false)}
      >
        <form className="grid gap-5" onSubmit={handleSaveDivision}>
          <InputField
            label="Division Name"
            name="divisionName"
            value={divisionName}
            onChange={(event) => {
              setDivisionName(event.target.value);
              setErrors((current) => ({ ...current, divisionName: "" }));
            }}
            placeholder="Enter division name"
            error={errors.divisionName}
          />
          <div>
            <label htmlFor="divisionDescription" className="mb-2 block text-sm font-semibold text-slate-700">
              Description
            </label>
            <textarea
              id="divisionDescription"
              name="divisionDescription"
              value={divisionDescription}
              onChange={(event) => {
                setDivisionDescription(event.target.value);
              }}
              placeholder="Describe the division's purpose or coverage"
              rows={4}
              className="min-h-[110px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:ring-2 focus:ring-teal-100"
            />
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <Button type="button" variant="ghost" onClick={() => setDivisionModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingDivision ? "Save Changes" : "Save Division"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={designationModalOpen}
        title={editingDesignation ? "Edit Designation" : "Add Designation"}
        onClose={() => setDesignationModalOpen(false)}
      >
        <form className="grid gap-5" onSubmit={handleSaveDesignation}>
          <InputField
            label="Designation Name"
            name="designationName"
            value={designationName}
            onChange={(event) => {
              setDesignationName(event.target.value);
              setErrors((current) => ({ ...current, designationName: "" }));
            }}
            placeholder="Enter designation name"
            error={errors.designationName}
          />
          <div>
            <label htmlFor="designationDivisionId" className="mb-2 block text-sm font-semibold text-slate-700">
              Division
            </label>
            <select
              id="designationDivisionId"
              value={designationDivisionId}
              onChange={(event) => {
                setDesignationDivisionId(event.target.value);
                setErrors((current) => ({ ...current, designationDivisionId: "" }));
              }}
            className={`min-h-[46px] w-full rounded-lg border bg-white px-3.5 py-3 text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 ${
                errors.designationDivisionId ? "border-rose-600" : "border-slate-200"
              }`}
            >
              <option value="">Select division</option>
              {editableDesignationDivisionOptions.map((division) => {
                const archived = organizationRecordIsArchived(division);
                const isCurrentSelection = String(division.id) === String(designationDivisionId || "");

                return (
                  <option
                    key={division.id}
                    value={division.id}
                    disabled={archived && !isCurrentSelection}
                  >
                    {division.name}{archived ? " (Archived)" : ""}
                  </option>
                );
              })}
            </select>
            {editableDesignationDivisionOptions.length === 0 ? (
              <p className="mt-1.5 text-sm text-amber-700">
                Restore a division before creating or editing a designation.
              </p>
            ) : null}
            {editingDesignation && Number(
              editableDesignationDivisionOptions.find(
                (division) => String(division.id) === String(designationDivisionId || "")
              )?.is_archived ?? 0
            ) === 1 ? (
              <p className="mt-1.5 text-sm text-amber-700">
                This designation is currently assigned to an archived division. Select an active division before saving.
              </p>
            ) : null}
            {errors.designationDivisionId ? (
              <p className="mt-1.5 text-sm text-rose-700">{errors.designationDivisionId}</p>
            ) : null}
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <Button type="button" variant="ghost" onClick={() => setDesignationModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingDesignation ? "Save Changes" : "Save Designation"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
