import axios from "axios";
import {
  publishAutoRefresh,
  shouldPublishAutoRefreshForRequest,
  topicFromRequestUrl,
} from "../components/auto/autorefreshconfig";

export const API_BASE_URL =
  process.env.REACT_APP_API_BASE_URL || "http://localhost/Capstone2/frontend/backend/api";
export const AUTH_SESSION_EXPIRED_EVENT = "hris:auth-session-expired";

export function getBackendAssetUrl(path = "") {
  const cleanPath = String(path || "").replace(/^\/+/, "");
  if (!cleanPath) {
    return "";
  }

  if (/^https?:\/\//i.test(cleanPath)) {
    return cleanPath;
  }

  return `${API_BASE_URL.replace(/\/api\/?$/i, "")}/${cleanPath}`;
}

const AUTH_EXEMPT_ENDPOINTS = [
  "/login.php",
  "/forgot_password.php",
  "/reset_password.php",
  "/public_settings.php",
];

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

const NOTIFICATIONS_CHANGED_EVENT = "hris:notifications:changed";

function notifyNotificationsChangedEvent() {
  if (typeof window === "undefined") {
    return;
  }

  window.dispatchEvent(new CustomEvent(NOTIFICATIONS_CHANGED_EVENT));
}

let clientHintsPromise = null;

function clientHintHeaders() {
  if (typeof navigator === "undefined" || !navigator.userAgentData?.getHighEntropyValues) {
    return Promise.resolve({});
  }

  if (!clientHintsPromise) {
    clientHintsPromise = navigator.userAgentData
      .getHighEntropyValues(["platform", "platformVersion"])
      .then((hints) => ({
        ...(hints.platform ? { "X-Client-Platform": hints.platform } : {}),
        ...(hints.platformVersion ? { "X-Client-Platform-Version": hints.platformVersion } : {}),
      }))
      .catch(() => ({}));
  }

  return clientHintsPromise;
}

api.interceptors.request.use(async (config) => {
  const headers = await clientHintHeaders();
  config.headers = config.headers || {};

  Object.entries(headers).forEach(([key, value]) => {
    if (value) {
      config.headers[key] = value;
    }
  });

  return config;
});

api.interceptors.response.use(
  (response) => {
    if (shouldPublishAutoRefreshForRequest(response.config)) {
      publishAutoRefresh({
        dispatchLegacy: false,
        method: response.config?.method,
        source: "api",
        status: response.status,
        topic: topicFromRequestUrl(response.config?.url),
        url: response.config?.url,
      });
    }

    return response;
  },
  (error) => {
    const status = error?.response?.status;
    const requestUrl = String(error?.config?.url || "");
    const isAuthExemptRequest = AUTH_EXEMPT_ENDPOINTS.some((endpoint) => requestUrl.includes(endpoint));

    if (
      status === 401
      && !isAuthExemptRequest
      && typeof window !== "undefined"
    ) {
      window.dispatchEvent(new CustomEvent(AUTH_SESSION_EXPIRED_EVENT));
    }

    return Promise.reject(error);
  }
);

export const login = async (credentials) => {
  const response = await api.post("/login.php", credentials);
  return response.data;
};

export const logout = async () => {
  const response = await api.post("/logout.php");
  return response.data;
};

export const refreshSession = async () => {
  const response = await api.get("/session.php");
  return response.data;
};

export const forgotPassword = async (payload) => {
  const response = await api.post("/forgot_password.php", payload);
  return response.data;
};

export const resetPassword = async (payload) => {
  const response = await api.post("/reset_password.php", payload);
  return response.data;
};

export const getEmployeeOptions = async () => {
  const response = await api.get("/employee.php", { params: { options: 1 } });
  return response.data;
};

export const getEmployees = async () => {
  const response = await api.get("/employee.php");
  return response.data;
};

export const getArchivedEmployees = async () => {
  const response = await api.get("/employee.php", { params: { archived: 1 } });
  return response.data;
};

export const getEmployeeIpcrRecords = async () => {
  const response = await api.get("/employee_ipcr.php");
  return response.data;
};

export const createEmployeeIpcr = async (payload) => {
  const response = await api.post("/employee_ipcr.php", payload);
  return response.data;
};

export const updateEmployeeIpcr = async (payload) => {
  const response = await api.put("/employee_ipcr.php", payload);
  return response.data;
};

export const updateEmployeeIpcrProgress = async (payload) => {
  const response = await api.put("/employee_ipcr.php", {
    action: "progress",
    ...payload,
  });
  return response.data;
};

export const submitEmployeeIpcr = async (payload) => {
  const formData = new FormData();
  formData.append("action", "submit");

  Object.entries(payload || {}).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") {
      return;
    }

    if (key === "verificationFile" && typeof File !== "undefined" && value instanceof File) {
      formData.append(key, value);
      return;
    }

    formData.append(key, typeof value === "string" ? value : String(value));
  });

  const response = await api.post("/employee_ipcr.php", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
  return response.data;
};

export const rateEmployeeIpcr = async (ipcrId, finalRating) => {
  const response = await api.put("/employee_ipcr.php", {
    action: "rate",
    ipcrId,
    finalRating,
  });
  return response.data;
};

export const archiveEmployeeIpcr = async (ipcrId) => {
  const response = await api.delete("/employee_ipcr.php", { data: { ipcrId } });
  return response.data;
};

export const getIpcrTemplates = async () => {
  const response = await api.get("/ipcr_template.php");
  return response.data;
};

export const createIpcrTemplate = async (payload) => {
  const response = await api.post("/ipcr_template.php", payload);
  return response.data;
};

export const updateIpcrTemplate = async (payload) => {
  const response = await api.put("/ipcr_template.php", payload);
  return response.data;
};

export const getOpcrTemplates = async () => {
  const response = await api.get("/opcr_template.php");
  return response.data;
};

export const createOpcrTemplate = async (payload) => {
  const response = await api.post("/opcr_template.php", payload);
  return response.data;
};

export const updateOpcrTemplate = async (payload) => {
  const response = await api.put("/opcr_template.php", payload);
  return response.data;
};

export const getDivisionOpcrAssignments = async (params = {}) => {
  const response = await api.get("/division_opcr.php", { params });
  return response.data;
};

export const createDivisionOpcrAssignment = async (payload) => {
  const response = await api.post("/division_opcr.php", payload);
  return response.data;
};

export const updateDivisionOpcrAssignment = async (payload) => {
  const response = await api.put("/division_opcr.php", {
    action: "update",
    ...payload,
  });
  return response.data;
};

export const updateDivisionOpcrProgress = async (payload) => {
  const response = await api.put("/division_opcr.php", {
    action: "progress",
    ...payload,
  });
  return response.data;
};

export const submitDivisionOpcr = async (payload) => {
  const formData = new FormData();
  formData.append("action", "submit");

  Object.entries(payload || {}).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") {
      return;
    }

    if (key === "verificationFile" && typeof File !== "undefined" && value instanceof File) {
      formData.append(key, value);
      return;
    }

    formData.append(key, typeof value === "string" ? value : String(value));
  });

  const response = await api.post("/division_opcr.php", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
  return response.data;
};

export const archiveDivisionOpcr = async (assignmentId) => {
  const response = await api.delete("/division_opcr.php", { data: { assignmentId } });
  return response.data;
};

export const createEmployee = async (employee) => {
  const response = await api.post("/employee.php", employee);
  notifyNotificationsChangedEvent();
  return response.data;
};

export const updateEmployee = async (id, employee) => {
  const response = await api.put("/employee.php", { ...employee, id });
  notifyNotificationsChangedEvent();
  return response.data;
};

function dataUrlToBlob(dataUrl) {
  const match = String(dataUrl || "").match(/^data:([^;,]+)?(;base64)?,(.*)$/);

  if (!match) {
    throw new Error("Invalid profile image data.");
  }

  const mimeType = match[1] || "application/octet-stream";
  const encodedValue = match[3] || "";
  const binary = match[2] ? window.atob(encodedValue) : decodeURIComponent(encodedValue);
  const bytes = new Uint8Array(binary.length);

  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }

  return new Blob([bytes], { type: mimeType });
}

export const updateEmployeeProfileImage = async (employeeId, imageDataUrl = "") => {
  const formData = new FormData();
  formData.append("employeeId", String(employeeId || ""));

  if (imageDataUrl) {
    const profileImageBlob = dataUrlToBlob(imageDataUrl);
    formData.append("profileImage", profileImageBlob, `profile-${employeeId || "employee"}.png`);
  } else {
    formData.append("remove", "1");
  }

  const response = await api.post("/employee_profile_image.php", formData, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });

  return response.data;
};

export const getEmployeeSignature = async (employeeId) => {
  const response = await api.get("/employee_signature.php", {
    params: {
      employeeId,
    },
  });
  return response.data;
};

export const getCurrentEmployeeSignature = async () => {
  const response = await api.get("/employee_signature.php", {
    params: {
      self: 1,
    },
  });
  return response.data;
};

export const updateEmployeeSignature = async (employeeId, signatureDataUrl = "") => {
  const response = await api.put("/employee_signature.php", {
    employeeId,
    signatureDataUrl,
  });
  return response.data;
};

export const deleteEmployee = async (id) => {
  const response = await api.delete("/employee.php", { data: { id } });
  notifyNotificationsChangedEvent();
  return response.data;
};

export const restoreEmployee = async (id) => {
  const response = await api.patch("/employee.php", { id, restore: 1 });
  notifyNotificationsChangedEvent();
  return response.data;
};

export const getUsers = async () => {
  const response = await api.get("/user.php");
  return response.data;
};

export const createUser = async (user) => {
  const response = await api.post("/user.php", user);
  notifyNotificationsChangedEvent();
  return response.data;
};

export const updateUser = async (id, user) => {
  const response = await api.put("/user.php", { ...user, id });
  notifyNotificationsChangedEvent();
  return response.data;
};

export const archiveUser = async (id) => {
  const response = await api.delete("/user.php", { data: { id } });
  notifyNotificationsChangedEvent();
  return response.data;
};

export const getChat = async (contactId = "") => {
  const response = await api.get("/chat.php", {
    params: contactId ? { contactId } : {},
  });
  return response.data;
};

export const sendChatMessage = async (receiverId, messageText) => {
  const response = await api.post("/chat.php", {
    receiverId,
    messageText,
  });
  return response.data;
};

export const getSettings = async () => {
  const response = await api.get("/settings.php");
  return response.data;
};

export const getAuditLogs = async (params = {}) => {
  const response = await api.get("/audit_logs.php", { params });
  return response.data;
};

export const getReportData = async (params = {}) => {
  const response = await api.get("/reports.php", { params });
  return response.data;
};

export const getLoyaltyAwards = async () => {
  const response = await api.get("/loyalty_awards.php");
  return response.data;
};

export const getLoyaltyAwardHistory = async (employeeRecordId) => {
  const response = await api.get("/loyalty_awards.php", {
    params: {
      history: 1,
      employeeRecordId,
    },
  });
  return response.data;
};

export const submitLoyaltyAward = async (payload) => {
  const response = await api.post("/loyalty_awards.php", {
    action: "submit_award",
    ...payload,
  });
  return response.data;
};


export const saveLoyaltyAwardSettings = async (thresholdMonths) => {
  const response = await api.post("/loyalty_awards.php", {
    action: "settings",
    thresholdMonths,
  });
  return response.data;
};

export const generateLoyaltyCertificate = async (awardId) => {
  const response = await api.post("/loyalty_awards.php", {
    action: "generate_certificate",
    awardId,
  });
  return response.data;
};

export const exportLoyaltyAwards = async (params = {}) => {
  const response = await api.get("/loyalty_awards.php", {
    params,
    responseType: "blob",
  });
  const disposition = response.headers?.["content-disposition"] || "";
  const filenameMatch = disposition.match(/filename="?([^"]+)"?/i);

  return {
    blob: response.data,
    filename: filenameMatch?.[1] || `loyalty-awards-${new Date().toISOString().slice(0, 10)}`,
  };
};

export const exportReportData = async (params = {}) => {
  const response = await api.get("/reports.php", {
    params,
    responseType: "blob",
  });
  const disposition = response.headers?.["content-disposition"] || "";
  const filenameMatch = disposition.match(/filename="?([^"]+)"?/i);

  return {
    blob: response.data,
    filename: filenameMatch?.[1] || `hris-report-${new Date().toISOString().slice(0, 10)}`,
  };
};

export const getPublicSettings = async () => {
  const response = await api.get("/public_settings.php");
  return response.data;
};

export const saveDivision = async (division) => {
  const method = division.id ? "put" : "post";
  const response = await api[method]("/settings.php", {
    type: "division",
    ...division,
  });
  return response.data;
};

export const saveDesignation = async (designation) => {
  const method = designation.id ? "put" : "post";
  const response = await api[method]("/settings.php", {
    type: "designation",
    ...designation,
  });
  return response.data;
};

export const archiveDivision = async (id) => {
  const response = await api.put("/settings.php", {
    type: "division",
    action: "archive",
    id,
  });
  return response.data;
};

export const restoreDivision = async (id) => {
  const response = await api.put("/settings.php", {
    type: "division",
    action: "restore",
    id,
  });
  return response.data;
};

export const archiveDesignation = async (id) => {
  const response = await api.put("/settings.php", {
    type: "designation",
    action: "archive",
    id,
  });
  return response.data;
};

export const restoreDesignation = async (id) => {
  const response = await api.put("/settings.php", {
    type: "designation",
    action: "restore",
    id,
  });
  return response.data;
};

export const saveLeaveType = async (leaveType) => {
  const response = await api.post("/settings.php", {
    type: "leave_type",
    ...leaveType,
  });
  return response.data;
};

export const saveSecuritySettings = async (security) => {
  const response = await api.put("/settings.php", {
    type: "security",
    ...security,
  });
  return response.data;
};

export const saveSecurityPolicySettings = async (security) => {
  const response = await api.put("/settings.php", {
    type: "security_policy",
    ...security,
  });
  return response.data;
};

export const unlockLockedAccount = async (id) => {
  const response = await api.put("/settings.php", {
    type: "unlock_account",
    id,
  });
  return response.data;
};

export const savePermissionSettings = async (permissions) => {
  const response = await api.put("/settings.php", {
    type: "permissions",
    permissions,
  });
  return response.data;
};

export const saveSystemConfiguration = async (systemConfiguration) => {
  const response = await api.put("/settings.php", {
    type: "system_configuration",
    ...systemConfiguration,
  });
  return response.data;
};

export const downloadDatabaseBackup = async () => {
  const response = await api.get("/backup.php", {
    params: { action: "download" },
    responseType: "blob",
  });
  const disposition = response.headers?.["content-disposition"] || "";
  const filenameMatch = disposition.match(/filename="?([^"]+)"?/i);

  return {
    blob: response.data,
    filename: filenameMatch?.[1] || `hris-backup-${new Date().toISOString().slice(0, 10)}.sql`,
  };
};

export const getBackupData = async () => {
  const response = await api.get("/backup.php", {
    params: { action: "settings" },
  });
  return response.data;
};

export const saveBackupSettings = async (settings) => {
  const response = await api.put("/backup.php", {
    action: "settings",
    ...settings,
  });
  return response.data;
};

export const createManualBackup = async (settings = {}) => {
  const response = await api.post("/backup.php", {
    action: "manual",
    backupDateTime: settings.backupDateTime || "",
  });
  return response.data;
};

export const downloadBackupRecord = async (id) => {
  const response = await api.get("/backup.php", {
    params: {
      action: "download",
      id,
    },
    responseType: "blob",
  });
  const disposition = response.headers?.["content-disposition"] || "";
  const filenameMatch = disposition.match(/filename="?([^"]+)"?/i);

  return {
    blob: response.data,
    filename: filenameMatch?.[1] || `hris-backup-${id || new Date().toISOString().slice(0, 10)}.sql`,
  };
};

export const deleteBackupRecord = async (id) => {
  const response = await api.delete("/backup.php", {
    data: { id },
  });
  return response.data;
};

export default api;
