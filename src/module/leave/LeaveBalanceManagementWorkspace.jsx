import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  ChevronsUpDown,
  FileClock,
  FolderSync,
  History,
  MoreHorizontal,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  X,
} from "lucide-react";
import { Toaster, toast } from "react-hot-toast";
import Swal from "sweetalert2";
import "sweetalert2/dist/sweetalert2.min.css";
import EmployeeSearchSelect from "../../components/leave/EmployeeSearchSelect";
import Pagination from "../../components/leave/Pagination";
import { LEAVE_REQUESTS_CHANGED_EVENT } from "../../services/leaveService";
import {
  fetchLeaveBalanceHistory,
  fetchLeaveBalanceRows,
  resetEmployeeLeaveCredits,
  saveLeaveBalance,
} from "../../services/leaveCreditService";

const TABLE_BALANCE_COLUMNS = [
  { key: "VL", label: "Vacation Leave Balance" },
  { key: "SL", label: "Sick Leave Balance" },
  { key: "SPL", label: "Special Leave Balance" },
  { key: "FL", label: "Force Leave Balance" },
  { key: "SOPL", label: "Solo Parent Leave" },
  { key: "STL", label: "Study Leave" },
  { key: "MLPL", label: "Maternity/Paternity Leave" },
];

const LEAVE_TYPE_OPTIONS = [
  { code: "VL", label: "Vacation Leave" },
  { code: "SL", label: "Sick Leave" },
  { code: "SPL", label: "Special Privilege Leave" },
  { code: "FL", label: "Forced Leave" },
  { code: "SOPL", label: "Solo Parent Leave" },
  { code: "STL", label: "Study Leave" },
  { code: "ML", label: "Maternity Leave" },
  { code: "PL", label: "Paternity Leave" },
];

const sortableColumns = {
  employeeName: "Employee Name",
  employeeId: "Employee ID",
  division: "Division",
  position: "Position",
  VL: "Vacation Leave Balance",
  SL: "Sick Leave Balance",
  SPL: "Special Leave Balance",
  FL: "Force Leave Balance",
  SOPL: "Solo Parent Leave",
  STL: "Study Leave",
  MLPL: "Maternity/Paternity Leave",
  lastUpdated: "Last Updated",
};

function formatBalanceValue(value) {
  const numericValue = Number(value) || 0;
  return numericValue.toFixed(2).replace(/\.00$/, "");
}

function formatDateTime(value) {
  if (!value) {
    return "Never";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Never";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function formatDateOnly(value) {
  if (!value) {
    return "Not set";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Not set";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  }).format(date);
}

function normalizeBalanceRecord(balance = {}) {
  return {
    code: String(balance.code || "").trim(),
    type: String(balance.type || "").trim(),
    total: Number(balance.total) || 0,
    used: Number(balance.used) || 0,
    remaining: Number(balance.remaining) || 0,
  };
}

function getBalanceRecord(row, code) {
  if (!row) {
    return normalizeBalanceRecord({ code });
  }

  return normalizeBalanceRecord(row.balanceMap?.[code]);
}

function getCombinedParentalBalance(row) {
  const maternity = getBalanceRecord(row, "ML");
  const paternity = getBalanceRecord(row, "PL");

  return {
    maternity,
    paternity,
    total: maternity.total + paternity.total,
    used: maternity.used + paternity.used,
    remaining: maternity.remaining + paternity.remaining,
  };
}

function getBalanceHealth(balance) {
  const remaining = Number(balance?.remaining) || 0;
  const total = Number(balance?.total) || 0;

  if (remaining <= 0) {
    return {
      tone: "depleted",
      label: "Depleted",
      amountClass: "border-rose-200 bg-rose-50 text-rose-700",
      badgeClass: "bg-rose-600 text-white",
    };
  }

  const lowThreshold = total > 0 ? Math.min(3, total * 0.25) : 3;
  if (remaining <= lowThreshold) {
    return {
      tone: "low",
      label: "Low",
      amountClass: "border-amber-200 bg-amber-50 text-amber-700",
      badgeClass: "bg-amber-500 text-slate-950",
    };
  }

  return {
    tone: "healthy",
    label: "Healthy",
    amountClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
    badgeClass: "bg-emerald-600 text-white",
  };
}

function getRowFocusBalance(row, leaveTypeCode = "") {
  if (!leaveTypeCode) {
    return null;
  }

  if (leaveTypeCode === "MLPL") {
    return getCombinedParentalBalance(row);
  }

  return getBalanceRecord(row, leaveTypeCode);
}

function getSortValue(row, sortKey) {
  switch (sortKey) {
    case "employeeName":
    case "employeeId":
    case "division":
    case "position":
      return String(row?.[sortKey] || "").toLowerCase();
    case "lastUpdated":
      return new Date(row?.lastUpdated || 0).getTime();
    case "MLPL":
      return getCombinedParentalBalance(row).remaining;
    case "VL":
    case "SL":
    case "SPL":
    case "FL":
    case "SOPL":
    case "STL":
      return getBalanceRecord(row, sortKey).remaining;
    default:
      return String(row?.employeeName || "").toLowerCase();
  }
}

function sortRows(rows, sortBy, sortDirection) {
  const direction = sortDirection === "asc" ? 1 : -1;

  return [...rows].sort((left, right) => {
    const leftValue = getSortValue(left, sortBy);
    const rightValue = getSortValue(right, sortBy);

    if (typeof leftValue === "number" || typeof rightValue === "number") {
      return ((Number(leftValue) || 0) - (Number(rightValue) || 0)) * direction;
    }

    return String(leftValue).localeCompare(String(rightValue), undefined, {
      sensitivity: "base",
    }) * direction;
  });
}

function FloatingCardModal({
  open = false,
  title = "",
  description = "",
  maxWidthClassName = "max-w-3xl",
  onClose,
  children,
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!open) {
      setVisible(false);
      return undefined;
    }

    const frame = window.requestAnimationFrame(() => setVisible(true));
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, open]);

  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 sm:p-6" role="dialog" aria-modal="true">
      <button
        type="button"
        aria-label="Close modal"
        onClick={onClose}
        className={`absolute inset-0 bg-slate-950/55 backdrop-blur-sm transition-opacity duration-300 ${
          visible ? "opacity-100" : "opacity-0"
        }`}
      />

      <div
        className={`relative z-10 w-full ${maxWidthClassName} overflow-hidden rounded-[30px] border border-emerald-100 bg-white shadow-2xl transition-all duration-300 ${
          visible ? "translate-y-0 scale-100 opacity-100" : "translate-y-6 scale-95 opacity-0"
        }`}
      >
        <div className="border-b border-slate-200 bg-gradient-to-r from-emerald-50 via-white to-teal-50 px-5 py-4 sm:px-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="m-0 text-lg font-semibold text-slate-950">{title}</h2>
              <p className="m-0 mt-1 text-sm text-slate-500">{description}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="grid h-10 w-10 place-items-center rounded-2xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {children}
      </div>
    </div>
  );
}

function BalanceStatusBadge({ balance }) {
  const health = getBalanceHealth(balance);

  if (health.tone === "healthy") {
    return null;
  }

  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${health.badgeClass}`}>
      {health.label}
    </span>
  );
}

function BalanceCell({ balance }) {
  const health = getBalanceHealth(balance);

  return (
    <div className="space-y-1">
      <div className={`inline-flex min-h-8 items-center rounded-xl border px-2.5 text-xs font-semibold ${health.amountClass}`}>
        {formatBalanceValue(balance.remaining)} day{Number(balance.remaining) === 1 ? "" : "s"}
      </div>
      <div className="text-[11px] text-slate-500">
        Used {formatBalanceValue(balance.used)} / Total {formatBalanceValue(balance.total)}
      </div>
      <BalanceStatusBadge balance={balance} />
    </div>
  );
}

function CombinedParentalBalanceCell({ row }) {
  const combined = getCombinedParentalBalance(row);
  const health = getBalanceHealth(combined);

  return (
    <div className="space-y-1">
      <div className={`inline-flex min-h-8 items-center rounded-xl border px-2.5 text-xs font-semibold ${health.amountClass}`}>
        M {formatBalanceValue(combined.maternity.remaining)} / P {formatBalanceValue(combined.paternity.remaining)}
      </div>
      <div className="text-[11px] text-slate-500">
        Total {formatBalanceValue(combined.remaining)} day{Number(combined.remaining) === 1 ? "" : "s"}
      </div>
      <BalanceStatusBadge balance={combined} />
    </div>
  );
}

function LeaveBalanceEditorModal({
  open = false,
  mode = "update",
  employeeRows = [],
  defaultEmployeeRecordId = null,
  defaultLeaveTypeCode = "",
  updatedBy = "",
  saving = false,
  onClose,
  onSave,
}) {
  const employeeOptions = useMemo(
    () =>
      employeeRows.map((row) => ({
        employeeRecordId: row.employeeRecordId,
        employeeId: row.employeeId,
        employeeName: row.employeeName,
        division: row.division,
      })),
    [employeeRows]
  );

  const [form, setForm] = useState({
    employeeRecordId: "",
    leaveTypeCode: "",
    newBalance: "",
    effectiveDate: "",
    remarks: "",
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (!open) {
      setErrors({});
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    setForm({
      employeeRecordId: defaultEmployeeRecordId ? String(defaultEmployeeRecordId) : "",
      leaveTypeCode: defaultLeaveTypeCode || "",
      newBalance: "",
      effectiveDate: today,
      remarks: "",
    });
    setErrors({});
  }, [defaultEmployeeRecordId, defaultLeaveTypeCode, open]);

  const selectedEmployee = useMemo(
    () => employeeOptions.find((employee) => String(employee.employeeRecordId) === String(form.employeeRecordId)) || null,
    [employeeOptions, form.employeeRecordId]
  );

  const selectedRow = useMemo(
    () => employeeRows.find((row) => String(row.employeeRecordId) === String(form.employeeRecordId)) || null,
    [employeeRows, form.employeeRecordId]
  );

  const currentBalance = useMemo(() => {
    if (!selectedRow || !form.leaveTypeCode) {
      return 0;
    }

    return getBalanceRecord(selectedRow, form.leaveTypeCode).remaining;
  }, [form.leaveTypeCode, selectedRow]);

  useEffect(() => {
    if (!open) {
      return;
    }

    setForm((current) => {
      if (!current.leaveTypeCode || current.newBalance !== "") {
        return current;
      }

      return {
        ...current,
        newBalance: String(currentBalance),
      };
    });
  }, [currentBalance, open]);

  const handleSubmit = async (event) => {
    event.preventDefault();

    const nextErrors = {};

    if (!form.employeeRecordId) {
      nextErrors.employeeRecordId = "Employee is required.";
    }
    if (!form.leaveTypeCode) {
      nextErrors.leaveTypeCode = "Leave type is required.";
    }
    if (form.newBalance === "" || Number.isNaN(Number(form.newBalance)) || Number(form.newBalance) < 0) {
      nextErrors.newBalance = "Provide a valid non-negative balance.";
    }
    if (!form.effectiveDate) {
      nextErrors.effectiveDate = "Effective date is required.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    const selectedLeaveType = LEAVE_TYPE_OPTIONS.find((item) => item.code === form.leaveTypeCode);
    const confirmation = await Swal.fire({
      title: `${mode === "set" ? "Set" : "Update"} Leave Balance?`,
      text: `Apply ${selectedLeaveType?.label || "leave balance"} for ${selectedEmployee?.employeeName || "this employee"}?`,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Save balance",
      cancelButtonText: "Review first",
      confirmButtonColor: "#0f766e",
      cancelButtonColor: "#64748b",
      reverseButtons: true,
      focusCancel: true,
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    await onSave?.({
      action: mode,
      employeeRecordId: Number(form.employeeRecordId),
      leaveTypeCode: form.leaveTypeCode,
      currentBalance,
      newBalance: Number(form.newBalance),
      effectiveDate: form.effectiveDate,
      remarks: form.remarks.trim(),
    });
  };

  const inputClassName = "min-h-[46px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100";
  const errorClassName = "mt-1 text-xs text-rose-600";

  return (
    <FloatingCardModal
      open={open}
      onClose={onClose}
      title={mode === "set" ? "Set Leave Balance" : "Update Leave Balance"}
      description="Adjust employee leave credits with a clean audit-friendly workflow."
      maxWidthClassName="max-w-4xl"
    >
      <form onSubmit={handleSubmit}>
        <div className="max-h-[78vh] overflow-y-auto px-5 py-5 sm:px-6">
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="rounded-3xl border border-emerald-100 bg-emerald-50/70 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                <UserRound size={16} />
                <span>Employee</span>
              </div>
              <div className="mt-3">
                <EmployeeSearchSelect
                  employeeOptions={employeeOptions}
                  selectedEmployee={selectedEmployee}
                  onSelect={(employee) => {
                    setForm((current) => ({
                      ...current,
                      employeeRecordId: String(employee.employeeRecordId),
                    }));
                    setErrors((current) => ({ ...current, employeeRecordId: "" }));
                  }}
                  placeholder="Search employee..."
                />
                {errors.employeeRecordId ? <p className={errorClassName}>{errors.employeeRecordId}</p> : null}
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label>
                  <span className="block text-sm font-semibold text-slate-700">Leave Type</span>
                  <select
                    value={form.leaveTypeCode}
                    onChange={(event) => {
                      setForm((current) => ({ ...current, leaveTypeCode: event.target.value }));
                      setErrors((current) => ({ ...current, leaveTypeCode: "" }));
                    }}
                    className={`${inputClassName} mt-2`}
                  >
                    <option value="">Select leave type</option>
                    {LEAVE_TYPE_OPTIONS.map((type) => (
                      <option key={type.code} value={type.code}>{type.label}</option>
                    ))}
                  </select>
                  {errors.leaveTypeCode ? <p className={errorClassName}>{errors.leaveTypeCode}</p> : null}
                </label>

                <label>
                  <span className="block text-sm font-semibold text-slate-700">Current Balance</span>
                  <input
                    readOnly
                    value={`${formatBalanceValue(currentBalance)} days`}
                    className={`${inputClassName} mt-2 bg-slate-50 text-slate-600`}
                  />
                </label>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ShieldCheck size={16} />
                <span>Balance Details</span>
              </div>

              <div className="mt-4 grid gap-4">
                <label>
                  <span className="block text-sm font-semibold text-slate-700">New Balance</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.newBalance}
                    onChange={(event) => {
                      setForm((current) => ({ ...current, newBalance: event.target.value }));
                      setErrors((current) => ({ ...current, newBalance: "" }));
                    }}
                    className={`${inputClassName} mt-2`}
                    placeholder="Enter updated balance"
                  />
                  {errors.newBalance ? <p className={errorClassName}>{errors.newBalance}</p> : null}
                </label>

                <label>
                  <span className="block text-sm font-semibold text-slate-700">Effective Date</span>
                  <input
                    type="date"
                    value={form.effectiveDate}
                    onChange={(event) => {
                      setForm((current) => ({ ...current, effectiveDate: event.target.value }));
                      setErrors((current) => ({ ...current, effectiveDate: "" }));
                    }}
                    className={`${inputClassName} mt-2`}
                  />
                  {errors.effectiveDate ? <p className={errorClassName}>{errors.effectiveDate}</p> : null}
                </label>

                <label>
                  <span className="block text-sm font-semibold text-slate-700">Remarks / Notes</span>
                  <textarea
                    rows={4}
                    value={form.remarks}
                    onChange={(event) => setForm((current) => ({ ...current, remarks: event.target.value }))}
                    className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
                    placeholder="Add a short explanation for this change"
                  />
                </label>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="m-0 text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Updated By</p>
                  <p className="m-0 mt-2 text-sm font-semibold text-slate-900">{updatedBy || "HR Head"}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-end sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-11 items-center justify-center rounded-2xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Close
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-11 items-center justify-center rounded-2xl bg-emerald-700 px-4 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving..." : mode === "set" ? "Set Balance" : "Update Balance"}
          </button>
        </div>
      </form>
    </FloatingCardModal>
  );
}

function LeaveBalanceHistoryModal({
  open = false,
  loading = false,
  row = null,
  history = null,
  onClose,
}) {
  const logs = history?.logs || [];
  const snapshot = history?.snapshot || [];

  return (
    <FloatingCardModal
      open={open}
      onClose={onClose}
      title="Leave Balance History"
      description="Review current leave credit records and recent update activity for the selected employee."
      maxWidthClassName="max-w-5xl"
    >
      <div className="max-h-[78vh] overflow-y-auto px-5 py-5 sm:px-6">
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <div className="rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-white p-4 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
              <History size={16} />
              <span>Employee Summary</span>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <p className="m-0 text-xs uppercase tracking-[0.16em] text-slate-500">Employee</p>
                <p className="m-0 mt-1 text-sm font-semibold text-slate-950">{row?.employeeName || "Unavailable"}</p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="m-0 text-xs uppercase tracking-[0.16em] text-slate-500">Employee ID</p>
                  <p className="m-0 mt-1 text-sm font-semibold text-slate-900">{row?.employeeId || "N/A"}</p>
                </div>
                <div>
                  <p className="m-0 text-xs uppercase tracking-[0.16em] text-slate-500">Division</p>
                  <p className="m-0 mt-1 text-sm font-semibold text-slate-900">{row?.division || "N/A"}</p>
                </div>
              </div>
              <div>
                <p className="m-0 text-xs uppercase tracking-[0.16em] text-slate-500">Latest Balance Update</p>
                <p className="m-0 mt-1 text-sm font-semibold text-slate-900">{formatDateTime(row?.lastUpdated)}</p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <FolderSync size={16} />
                <span>Current Leave Credit Snapshot</span>
              </div>
              <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200">
                <div className="overflow-x-auto">
                  <table className="min-w-full border-collapse">
                    <thead className="bg-slate-50">
                      <tr>
                        {["Leave Type", "Total", "Used", "Remaining", "Updated"].map((header) => (
                          <th key={header} className="border-b border-slate-200 px-3 py-3 text-left text-xs font-bold uppercase text-slate-600">
                            {header}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {snapshot.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                            No leave credit snapshot is available yet.
                          </td>
                        </tr>
                      ) : snapshot.map((item) => (
                        <tr key={item.code} className="border-b border-slate-100">
                          <td className="px-3 py-3 text-sm font-semibold text-slate-900">{item.type}</td>
                          <td className="px-3 py-3 text-sm text-slate-700">{formatBalanceValue(item.total)}</td>
                          <td className="px-3 py-3 text-sm text-slate-700">{formatBalanceValue(item.used)}</td>
                          <td className="px-3 py-3 text-sm text-slate-700">{formatBalanceValue(item.remaining)}</td>
                          <td className="px-3 py-3 text-sm text-slate-500">{formatDateTime(item.updatedAt || row?.lastUpdated)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <FileClock size={16} />
                <span>Audit Trail</span>
              </div>
              <div className="mt-4 space-y-3">
                {loading ? (
                  Array.from({ length: 3 }).map((_, index) => (
                    <div key={index} className="animate-pulse rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      <div className="h-4 w-40 rounded bg-slate-200" />
                      <div className="mt-3 h-3 w-full rounded bg-slate-200" />
                      <div className="mt-2 h-3 w-2/3 rounded bg-slate-200" />
                    </div>
                  ))
                ) : logs.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
                    <p className="m-0 text-sm font-semibold text-slate-700">No audit log entries available</p>
                    <p className="m-0 mt-2 text-sm text-slate-500">
                      This database setup does not currently have stored leave balance history entries for this employee.
                    </p>
                  </div>
                ) : logs.map((log, index) => (
                  <article key={`${log.createdAt}-${index}`} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="m-0 text-sm font-semibold text-slate-950">{log.summary || "Leave balance update"}</p>
                      <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-600">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>
                    <p className="m-0 mt-2 text-sm text-slate-600">
                      {log.actorName || "Unknown"}{log.actorRole ? ` • ${log.actorRole}` : ""}
                    </p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {log.details?.leaveTypeName ? (
                        <div className="rounded-xl bg-white px-3 py-2 text-sm text-slate-700">
                          <strong className="text-slate-900">Leave Type:</strong> {log.details.leaveTypeName}
                        </div>
                      ) : null}
                      {log.details?.effectiveDate ? (
                        <div className="rounded-xl bg-white px-3 py-2 text-sm text-slate-700">
                          <strong className="text-slate-900">Effective:</strong> {formatDateOnly(log.details.effectiveDate)}
                        </div>
                      ) : null}
                      {typeof log.details?.previousRemaining !== "undefined" ? (
                        <div className="rounded-xl bg-white px-3 py-2 text-sm text-slate-700">
                          <strong className="text-slate-900">Previous Balance:</strong> {formatBalanceValue(log.details.previousRemaining)}
                        </div>
                      ) : null}
                      {typeof log.details?.newRemaining !== "undefined" ? (
                        <div className="rounded-xl bg-white px-3 py-2 text-sm text-slate-700">
                          <strong className="text-slate-900">New Balance:</strong> {formatBalanceValue(log.details.newRemaining)}
                        </div>
                      ) : null}
                    </div>
                    {log.details?.remarks ? (
                      <p className="m-0 mt-3 rounded-2xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-600">
                        {log.details.remarks}
                      </p>
                    ) : null}
                  </article>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </FloatingCardModal>
  );
}

export default function LeaveBalanceManagementWorkspace({
  user,
  allowActions = true,
  showEmployeeIdColumn = true,
  showRowNumberColumn = false,
}) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [filters, setFilters] = useState({
    search: "",
    division: "",
    employmentStatus: "",
    leaveType: "",
    rowsPerPage: "10",
  });
  const [sortBy, setSortBy] = useState("employeeName");
  const [sortDirection, setSortDirection] = useState("asc");
  const [currentPage, setCurrentPage] = useState(1);
  const [openActionMenuId, setOpenActionMenuId] = useState(null);
  const [editorState, setEditorState] = useState({
    open: false,
    mode: "update",
    employeeRecordId: null,
    leaveTypeCode: "",
  });
  const [historyState, setHistoryState] = useState({
    open: false,
    row: null,
    loading: false,
    history: null,
  });

  const currentYear = new Date().getFullYear();
  const updaterName = String(user?.full_name || user?.username || "HR Head").trim();

  const loadRows = useCallback(async () => {
    setLoading(true);

    try {
      const result = await fetchLeaveBalanceRows(currentYear);
      setRows(result.rows || []);
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || "Unable to load leave balances.");
    } finally {
      setLoading(false);
    }
  }, [currentYear]);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  useEffect(() => {
    const handleRefresh = () => {
      void loadRows();
    };

    window.addEventListener(LEAVE_REQUESTS_CHANGED_EVENT, handleRefresh);

    return () => {
      window.removeEventListener(LEAVE_REQUESTS_CHANGED_EVENT, handleRefresh);
    };
  }, [loadRows]);

  useEffect(() => {
    if (openActionMenuId === null) {
      return undefined;
    }

    const handleClick = () => setOpenActionMenuId(null);
    window.addEventListener("click", handleClick);

    return () => window.removeEventListener("click", handleClick);
  }, [openActionMenuId]);

  const divisionOptions = useMemo(
    () =>
      Array.from(
        new Set(rows.map((row) => String(row.division || "").trim()).filter(Boolean))
      ).sort((left, right) => left.localeCompare(right)),
    [rows]
  );

  const employmentStatusOptions = useMemo(
    () =>
      Array.from(
        new Set(
          rows
            .map((row) => String(row.employmentStatus || row.status || "").trim())
            .filter(Boolean)
        )
      ).sort((left, right) => left.localeCompare(right)),
    [rows]
  );

  const filteredRows = useMemo(() => {
    const search = filters.search.trim().toLowerCase();

    return rows.filter((row) => {
      const matchesSearch = !search || [
        row.employeeName,
        row.employeeId,
        row.division,
        row.position,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(search));

      const matchesDivision = !filters.division || row.division === filters.division;
      const rowEmploymentStatus = String(row.employmentStatus || row.status || "").trim();
      const matchesEmploymentStatus = !filters.employmentStatus || rowEmploymentStatus === filters.employmentStatus;

      const focusBalance = getRowFocusBalance(row, filters.leaveType);
      const matchesLeaveType = !filters.leaveType || (
        Number(focusBalance?.total || 0) > 0
        || Number(focusBalance?.used || 0) > 0
        || Number(focusBalance?.remaining || 0) > 0
      );

      return matchesSearch && matchesDivision && matchesEmploymentStatus && matchesLeaveType;
    });
  }, [filters, rows]);

  const sortedRows = useMemo(() => sortRows(filteredRows, sortBy, sortDirection), [filteredRows, sortBy, sortDirection]);

  const pageSize = Number(filters.rowsPerPage) || 10;
  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = sortedRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  useEffect(() => {
    setCurrentPage(1);
  }, [filters.search, filters.division, filters.employmentStatus, filters.leaveType, filters.rowsPerPage, sortBy, sortDirection]);

  const summary = useMemo(() => {
    let lowCount = 0;
    let depletedCount = 0;

    rows.forEach((row) => {
      TABLE_BALANCE_COLUMNS.forEach((column) => {
        const balance = column.key === "MLPL" ? getCombinedParentalBalance(row) : getBalanceRecord(row, column.key);
        const health = getBalanceHealth(balance);

        if (health.tone === "low") {
          lowCount += 1;
        }
        if (health.tone === "depleted") {
          depletedCount += 1;
        }
      });
    });

    return {
      totalEmployees: rows.length,
      lowCount,
      depletedCount,
    };
  }, [rows]);

  const selectedHistoryRow = historyState.row;
  const visibleLeadColumns = 1 + (showEmployeeIdColumn ? 1 : 0) + (showRowNumberColumn ? 1 : 0) + 2;
  const tableColumnCount = visibleLeadColumns + TABLE_BALANCE_COLUMNS.length + 1 + (allowActions ? 1 : 0);

  const handleSort = (columnKey) => {
    if (sortBy === columnKey) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setSortBy(columnKey);
    setSortDirection("asc");
  };

  const openEditor = (mode, row) => {
    setOpenActionMenuId(null);
    setEditorState({
      open: true,
      mode,
      employeeRecordId: row?.employeeRecordId || null,
      leaveTypeCode: filters.leaveType || "VL",
    });
  };

  const openHistory = async (row) => {
    setOpenActionMenuId(null);
    setHistoryState({
      open: true,
      row,
      loading: true,
      history: null,
    });

    try {
      const result = await fetchLeaveBalanceHistory(row.employeeRecordId, currentYear, filters.leaveType || "");
      setHistoryState({
        open: true,
        row,
        loading: false,
        history: result.history || { logs: [], snapshot: [] },
      });
    } catch (error) {
      setHistoryState({
        open: true,
        row,
        loading: false,
        history: { logs: [], snapshot: [] },
      });
      toast.error(error?.response?.data?.message || error?.message || "Unable to load leave balance history.");
    }
  };

  const handleSaveBalance = async (payload) => {
    setSaving(true);

    try {
      const result = await saveLeaveBalance({
        action: payload.action,
        employeeRecordId: payload.employeeRecordId,
        leaveTypeCode: payload.leaveTypeCode,
        newBalance: payload.newBalance,
        effectiveDate: payload.effectiveDate,
        remarks: payload.remarks,
        year: currentYear,
      });

      setRows(result.rows || []);
      setEditorState({
        open: false,
        mode: "update",
        employeeRecordId: null,
        leaveTypeCode: "",
      });

      if (historyState.open && historyState.row?.employeeRecordId === payload.employeeRecordId) {
        const updatedRow = (result.rows || []).find((row) => row.employeeRecordId === payload.employeeRecordId) || historyState.row;
        setHistoryState({
          open: true,
          row: updatedRow,
          loading: false,
          history: result.history || historyState.history,
        });
      }

      toast.success(result.message || "Leave balance saved successfully.");
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || "Unable to save the leave balance.");
    } finally {
      setSaving(false);
    }
  };

  const handleResetBalances = async (row) => {
    setOpenActionMenuId(null);

    const confirmation = await Swal.fire({
      title: "Reset Leave Credits?",
      text: `Reset the tracked leave balances for ${row.employeeName} to their default yearly values?`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Yes, reset credits",
      cancelButtonText: "Keep current balances",
      confirmButtonColor: "#0f766e",
      cancelButtonColor: "#64748b",
      reverseButtons: true,
      focusCancel: true,
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    try {
      const result = await resetEmployeeLeaveCredits(
        row.employeeRecordId,
        currentYear,
        new Date().toISOString().slice(0, 10),
        "Reset from HR Head leave balance workspace."
      );

      setRows(result.rows || []);

      if (historyState.open && historyState.row?.employeeRecordId === row.employeeRecordId) {
        const updatedRow = (result.rows || []).find((item) => item.employeeRecordId === row.employeeRecordId) || row;
        setHistoryState({
          open: true,
          row: updatedRow,
          loading: false,
          history: result.history || historyState.history,
        });
      }

      toast.success(result.message || "Leave credits reset successfully.");
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || "Unable to reset leave credits.");
    }
  };

  return (
    <section className="space-y-6">
      <Toaster position="top-right" />

      <section className="overflow-hidden rounded-[30px] border border-emerald-100 bg-white shadow-sm">
        <div className="grid gap-4 bg-emerald-50/60 p-4 sm:grid-cols-2 xl:grid-cols-3 sm:p-5">
          <article className="rounded-3xl border border-emerald-100 bg-white p-4 shadow-sm">
            <p className="m-0 text-sm font-semibold text-slate-500">Employees Tracked</p>
            <div className="mt-3 flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-2xl bg-emerald-700 text-white">
                <UserRound size={18} />
              </div>
              <strong className="text-2xl font-semibold text-slate-950">{summary.totalEmployees}</strong>
            </div>
          </article>

          <article className="rounded-3xl border border-amber-100 bg-white p-4 shadow-sm">
            <p className="m-0 text-sm font-semibold text-slate-500">Low Balances</p>
            <div className="mt-3 flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-2xl bg-amber-500 text-slate-950">
                <AlertTriangle size={18} />
              </div>
              <strong className="text-2xl font-semibold text-slate-950">{summary.lowCount}</strong>
            </div>
          </article>

          <article className="rounded-3xl border border-rose-100 bg-white p-4 shadow-sm">
            <p className="m-0 text-sm font-semibold text-slate-500">Depleted Balances</p>
            <div className="mt-3 flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-2xl bg-rose-600 text-white">
                <ShieldCheck size={18} />
              </div>
              <strong className="text-2xl font-semibold text-slate-950">{summary.depletedCount}</strong>
            </div>
          </article>
        </div>
      </section>

      <section className="rounded-[30px] border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-5 sm:px-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h3 className="m-0 text-lg font-semibold text-slate-950">Employee Leave Credit Registry</h3>
              <p className="m-0 mt-1 text-sm text-slate-500">
                Search, filter, sort, and update leave balances for active employee records.
              </p>
            </div>
          </div>

          <div className="mt-5 grid gap-3 xl:grid-cols-[1.25fr_220px_220px_220px_140px]">
            <label className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input
                value={filters.search}
                onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))}
                placeholder="Search employee name or ID"
                className="min-h-11 w-full rounded-2xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
              />
            </label>

            <select
              value={filters.division}
              onChange={(event) => setFilters((current) => ({ ...current, division: event.target.value }))}
              className="min-h-11 rounded-2xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
            >
              <option value="">All divisions</option>
              {divisionOptions.map((division) => (
                <option key={division} value={division}>{division}</option>
              ))}
            </select>

            <select
              value={filters.employmentStatus}
              onChange={(event) => setFilters((current) => ({ ...current, employmentStatus: event.target.value }))}
              className="min-h-11 rounded-2xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
            >
              <option value="">All employment statuses</option>
              {employmentStatusOptions.map((status) => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>

            <select
              value={filters.leaveType}
              onChange={(event) => setFilters((current) => ({ ...current, leaveType: event.target.value }))}
              className="min-h-11 rounded-2xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
            >
              <option value="">All leave types</option>
              {LEAVE_TYPE_OPTIONS.map((type) => (
                <option key={type.code} value={type.code}>{type.label}</option>
              ))}
            </select>

            <select
              value={filters.rowsPerPage}
              onChange={(event) => setFilters((current) => ({ ...current, rowsPerPage: event.target.value }))}
              className="min-h-11 rounded-2xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100"
            >
              <option value="5">5 rows</option>
              <option value="10">10 rows</option>
              <option value="20">20 rows</option>
              <option value="50">50 rows</option>
            </select>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <SlidersHorizontal size={14} />
            <span>Sortable columns, action dropdowns, and color-coded balances are enabled.</span>
          </div>
        </div>

        <div className="px-5 py-5 sm:px-6">
          <div className="rounded-[26px] border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="min-w-[1900px] w-full border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-50">
                  <tr>
                    {[
                      ...(showRowNumberColumn ? [{ key: "rowNumber", label: "#" }] : []),
                      { key: "employeeName", label: "Employee Name" },
                      ...(showEmployeeIdColumn ? [{ key: "employeeId", label: "Employee ID" }] : []),
                      { key: "division", label: "Division" },
                      { key: "position", label: "Position" },
                      ...TABLE_BALANCE_COLUMNS,
                      { key: "lastUpdated", label: "Last Updated" },
                    ].map((column) => {
                      const isSortable = Object.prototype.hasOwnProperty.call(sortableColumns, column.key);
                      const isActive = sortBy === column.key;

                      return (
                        <th
                          key={column.key}
                          className="border-b border-slate-200 px-3 py-3 text-left text-xs font-bold uppercase text-slate-600"
                        >
                          {isSortable ? (
                            <button
                              type="button"
                              onClick={() => handleSort(column.key)}
                              className="inline-flex items-center gap-1 font-bold uppercase tracking-wide text-slate-600 transition hover:text-slate-900"
                            >
                              <span>{column.label}</span>
                              <ChevronsUpDown size={13} className={isActive ? "text-emerald-700" : "text-slate-400"} />
                            </button>
                          ) : column.label}
                        </th>
                      );
                    })}
                    {allowActions ? (
                      <th className="border-b border-slate-200 px-3 py-3 text-left text-xs font-bold uppercase text-slate-600">
                        Actions
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    Array.from({ length: 6 }).map((_, index) => (
                      <tr key={index} className="animate-pulse border-b border-slate-100">
                        <td colSpan={tableColumnCount} className="px-4 py-4">
                          <div className="h-9 rounded-2xl bg-slate-200" />
                        </td>
                      </tr>
                    ))
                  ) : paginatedRows.length === 0 ? (
                    <tr>
                      <td colSpan={tableColumnCount} className="px-4 py-14 text-center">
                        <div className="mx-auto grid h-14 w-14 place-items-center rounded-3xl bg-emerald-50 text-emerald-700">
                          <FolderSync size={24} />
                        </div>
                        <p className="m-0 mt-4 text-base font-semibold text-slate-800">No leave balance records found</p>
                        <p className="m-0 mt-2 text-sm text-slate-500">
                          Adjust the filters or refresh the registry to load employee leave credit records.
                        </p>
                      </td>
                    </tr>
                  ) : paginatedRows.map((row, index) => (
                    <tr key={row.employeeRecordId} className="border-b border-slate-100 align-top transition hover:bg-emerald-50/35">
                      {showRowNumberColumn ? (
                        <td className="px-3 py-4 text-sm font-semibold text-slate-600">
                          {(safePage - 1) * pageSize + index + 1}
                        </td>
                      ) : null}
                      <td className="px-3 py-4 text-sm text-slate-900">
                        <div className="font-semibold">{row.employeeName}</div>
                      </td>
                      {showEmployeeIdColumn ? (
                        <td className="px-3 py-4 text-sm text-slate-700">{row.employeeId || "N/A"}</td>
                      ) : null}
                      <td className="px-3 py-4 text-sm text-slate-700">{row.division || "Unassigned"}</td>
                      <td className="px-3 py-4 text-sm text-slate-700">{row.position || "Not set"}</td>
                      <td className="px-3 py-4"><BalanceCell balance={getBalanceRecord(row, "VL")} /></td>
                      <td className="px-3 py-4"><BalanceCell balance={getBalanceRecord(row, "SL")} /></td>
                      <td className="px-3 py-4"><BalanceCell balance={getBalanceRecord(row, "SPL")} /></td>
                      <td className="px-3 py-4"><BalanceCell balance={getBalanceRecord(row, "FL")} /></td>
                      <td className="px-3 py-4"><BalanceCell balance={getBalanceRecord(row, "SOPL")} /></td>
                      <td className="px-3 py-4"><BalanceCell balance={getBalanceRecord(row, "STL")} /></td>
                      <td className="px-3 py-4"><CombinedParentalBalanceCell row={row} /></td>
                      <td className="px-3 py-4 text-sm text-slate-600">{formatDateTime(row.lastUpdated)}</td>
                      {allowActions ? (
                        <td className="px-3 py-4">
                          <div className="relative" onClick={(event) => event.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => setOpenActionMenuId((current) => (current === row.employeeRecordId ? null : row.employeeRecordId))}
                              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                            >
                              <MoreHorizontal size={16} />
                              Actions
                              <ChevronDown size={14} className={openActionMenuId === row.employeeRecordId ? "rotate-180 transition-transform" : "transition-transform"} />
                            </button>

                            {openActionMenuId === row.employeeRecordId ? (
                              <div className="absolute right-0 top-[calc(100%+0.5rem)] z-30 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
                                <button
                                  type="button"
                                  onClick={() => openEditor("set", row)}
                                  className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-semibold text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-800"
                                >
                                  <ShieldCheck size={16} />
                                  Set Balance
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditor("update", row)}
                                  className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-semibold text-slate-700 transition hover:bg-emerald-50 hover:text-emerald-800"
                                >
                                  <FolderSync size={16} />
                                  Update Balance
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openHistory(row)}
                                  className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                                >
                                  <History size={16} />
                                  View History
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleResetBalances(row)}
                                  className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
                                >
                                  <RotateCcw size={16} />
                                  Reset Leave Credits
                                </button>
                              </div>
                            ) : null}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="m-0 text-sm text-slate-500">
              Showing {sortedRows.length === 0 ? 0 : (safePage - 1) * pageSize + 1} to {Math.min(safePage * pageSize, sortedRows.length)} of {sortedRows.length} employee balance records
            </p>
            <Pagination currentPage={safePage} totalPages={totalPages} onPageChange={setCurrentPage} />
          </div>
        </div>
      </section>

      <LeaveBalanceEditorModal
        open={editorState.open}
        mode={editorState.mode}
        employeeRows={rows}
        defaultEmployeeRecordId={editorState.employeeRecordId}
        defaultLeaveTypeCode={editorState.leaveTypeCode}
        updatedBy={updaterName}
        saving={saving}
        onClose={() => setEditorState({ open: false, mode: "update", employeeRecordId: null, leaveTypeCode: "" })}
        onSave={handleSaveBalance}
      />

      <LeaveBalanceHistoryModal
        open={historyState.open}
        loading={historyState.loading}
        row={selectedHistoryRow}
        history={historyState.history}
        onClose={() => setHistoryState({ open: false, row: null, loading: false, history: null })}
      />
    </section>
  );
}
