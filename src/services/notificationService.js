import api from "./api";
import { getProfilePathForRole, normalizeRole } from "../utils/roleRoutes";

export const NOTIFICATIONS_CHANGED_EVENT = "hris:notifications:changed";
export const NOTIFICATION_BELL_POLL_INTERVAL_MS = 30000;

export const NOTIFICATION_TYPE_OPTIONS = [
  { value: "all", label: "All types" },
  { value: "user_created", label: "User Created" },
  { value: "employee_added", label: "Employee Added" },
  { value: "leave_request_submitted", label: "Leave Request Submitted" },
  { value: "leave_request_approved", label: "Leave Request Approved" },
  { value: "leave_request_rejected", label: "Leave Request Rejected" },
  { value: "payroll_generated", label: "Payroll Generated" },
  { value: "attendance_updated", label: "Attendance Updated" },
  { value: "account_activated", label: "Account Activated" },
  { value: "account_deactivated", label: "Account Deactivated" },
  { value: "role_updated", label: "Role Updated" },
  { value: "permission_updated", label: "Permission Updated" },
  { value: "system_alert", label: "System Alerts" },
  { value: "custom", label: "Custom Notifications" },
];

export const NOTIFICATION_STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "unread", label: "Unread" },
  { value: "read", label: "Read" },
];

const relativeTimeFormatter = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const notificationDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});
const notificationTimeFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

function dispatchChangedEvent() {
  if (typeof window === "undefined") {
    return;
  }

  window.dispatchEvent(new CustomEvent(NOTIFICATIONS_CHANGED_EVENT));
}

export function notifyNotificationsChanged() {
  dispatchChangedEvent();
}

export function normalizeNotificationType(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function getNotificationTypeLabel(value) {
  const type = normalizeNotificationType(value);

  switch (type) {
    case "user_created":
      return "User Created";
    case "employee_added":
      return "Employee Added";
    case "leave_request_submitted":
      return "Leave Request Submitted";
    case "leave_request_approved":
      return "Leave Request Approved";
    case "leave_request_rejected":
      return "Leave Request Rejected";
    case "payroll_generated":
      return "Payroll Generated";
    case "attendance_updated":
      return "Attendance Updated";
    case "account_activated":
      return "Account Activated";
    case "account_deactivated":
      return "Account Deactivated";
    case "role_updated":
      return "Role Updated";
    case "permission_updated":
      return "Permission Updated";
    case "system_alert":
      return "System Alerts";
    case "custom":
      return "Custom Notification";
    default:
      return type ? type.replace(/_/g, " ") : "Notification";
  }
}

export function normalizeNotificationRecord(record = {}) {
  return {
    id: Number(record.id ?? record.notificationId ?? 0),
    userId: Number(record.userId ?? record.user_id ?? 0),
    title: String(record.title ?? "").trim(),
    message: String(record.message ?? "").trim(),
    type: normalizeNotificationType(record.type),
    typeLabel: record.typeLabel || getNotificationTypeLabel(record.type),
    isRead: Boolean(Number(record.isRead ?? record.is_read ?? 0)),
    referenceId: String(record.referenceId ?? record.reference_id ?? "").trim(),
    createdAt: String(record.createdAt ?? record.created_at ?? ""),
  };
}

export function formatNotificationRelativeTime(value) {
  const date = new Date(String(value || ""));

  if (Number.isNaN(date.getTime())) {
    return "Unknown time";
  }

  const diffMs = Date.now() - date.getTime();
  if (diffMs < 60_000) {
    return "Just now";
  }

  const diffMinutes = Math.floor(diffMs / 60_000);
  if (diffMinutes < 60) {
    return relativeTimeFormatter.format(-diffMinutes, "minute");
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return relativeTimeFormatter.format(-diffHours, "hour");
  }

  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.floor((startOfToday - startOfTarget) / 86_400_000);

  if (diffDays === 1) {
    return "Yesterday";
  }

  if (diffDays < 7) {
    return relativeTimeFormatter.format(-diffDays, "day");
  }

  return notificationDateFormatter.format(date);
}

export function getNotificationDateGroupLabel(value) {
  const date = new Date(String(value || ""));

  if (Number.isNaN(date.getTime())) {
    return "Earlier";
  }

  const today = new Date();
  const current = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.floor((current - target) / 86_400_000);

  if (diffDays <= 0) {
    return "Today";
  }

  if (diffDays === 1) {
    return "Yesterday";
  }

  if (diffDays < 7) {
    return "This Week";
  }

  if (diffDays < 31) {
    return "This Month";
  }

  return notificationDateFormatter.format(date);
}

export function formatNotificationDateTime(value) {
  const date = new Date(String(value || ""));

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return `${notificationDateFormatter.format(date)} at ${notificationTimeFormatter.format(date)}`;
}

export function getNotificationRoute(notification = {}, roleKey = "") {
  const type = normalizeNotificationType(notification.type);
  const role = normalizeRole(roleKey) || "employee";
  const profilePath = getProfilePathForRole(role);

  switch (type) {
    case "employee_added":
      return role === "admin" ? "/admin/employees" : profilePath;
    case "user_created":
    case "account_activated":
    case "account_deactivated":
    case "role_updated":
    case "permission_updated":
      return role === "admin" ? "/admin/users" : profilePath;
    case "leave_request_submitted":
    case "leave_request_approved":
    case "leave_request_rejected":
      return role === "employee" ? "/employee/leave-request" : `/${role}/leave`;
    case "payroll_generated":
      return role === "employee" ? "/employee/payslip" : `/${role}/payroll/generate`;
    case "attendance_updated":
      return `/${role}/attendance`;
    default:
      return "";
  }
}

export function getNotificationsCenterPath(roleKey = "") {
  const role = normalizeRole(roleKey);

  if (!role) {
    return "/admin/notifications";
  }

  return role === "admin" ? "/admin/notifications" : `/${role}/notifications`;
}

export async function fetchNotifications(params = {}) {
  const response = await api.get("/notifications.php", { params });
  const notifications = Array.isArray(response.data?.notifications)
    ? response.data.notifications.map(normalizeNotificationRecord)
    : [];

  return {
    ...response.data,
    notifications,
  };
}

export async function markNotificationRead(id) {
  const response = await api.post("/notifications.php", {
    action: "mark_read",
    id,
  });
  notifyNotificationsChanged();
  return response.data;
}

export async function markNotificationsRead(ids = []) {
  const response = await api.post("/notifications.php", {
    action: "mark_selected_read",
    ids,
  });
  notifyNotificationsChanged();
  return response.data;
}

export async function markAllNotificationsRead() {
  const response = await api.post("/notifications.php", {
    action: "mark_all_read",
  });
  notifyNotificationsChanged();
  return response.data;
}

export async function createNotification(payload) {
  const response = await api.post("/notifications.php", {
    action: "create",
    ...payload,
  });
  notifyNotificationsChanged();
  return response.data;
}

export async function deleteNotification(id) {
  const response = await api.delete("/notifications.php", {
    data: { id },
  });
  notifyNotificationsChanged();
  return response.data;
}

export async function deleteNotifications(ids = []) {
  const response = await api.delete("/notifications.php", {
    data: { ids },
  });
  notifyNotificationsChanged();
  return response.data;
}
