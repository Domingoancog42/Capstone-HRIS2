import api from "./api";
import { notifyNotificationsChanged } from "./notificationService";

export async function fetchPayrollRecords() {
  const response = await api.get("/payroll.php");
  return response.data;
}

export async function createPayroll(payload) {
  const response = await api.post("/payroll.php", payload);
  notifyNotificationsChanged();
  return response.data;
}

export async function previewPayroll(payload) {
  const response = await api.post("/payroll.php", {
    ...payload,
    action: "preview",
  });
  return response.data;
}

export async function updatePayroll(id, payload) {
  const response = await api.put("/payroll.php", {
    ...payload,
    id,
    action: "update",
  });
  notifyNotificationsChanged();
  return response.data;
}

export async function markPayrollPaid(id) {
  const response = await api.put("/payroll.php", {
    id,
    action: "mark_paid",
  });
  notifyNotificationsChanged();
  return response.data;
}

export async function archivePayrollRecord(id) {
  const response = await api.put("/payroll.php", {
    id,
    action: "archive",
  });
  notifyNotificationsChanged();
  return response.data;
}

export async function fetchPayrollDeductionData(params = {}) {
  const response = await api.get("/deduction.php", { params });
  return response.data;
}

export async function createPayrollDeduction(payload) {
  const response = await api.post("/deduction.php", payload);
  return response.data;
}

export async function updatePayrollDeduction(payload) {
  const response = await api.put("/deduction.php", payload);
  return response.data;
}

export async function deletePayrollDeduction(payload) {
  const response = await api.delete("/deduction.php", { data: payload });
  return response.data;
}
