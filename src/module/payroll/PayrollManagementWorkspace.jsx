import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Circle,
  Filter,
  Plus,
  Search,
} from "lucide-react";
import { faBoxArchive, faEye, faMoneyBillWave, faPen } from "@fortawesome/free-solid-svg-icons";
import Swal from "sweetalert2";
import "sweetalert2/dist/sweetalert2.min.css";
import { toast } from "react-hot-toast";
import ActionIconButton from "../../components/UI/ActionIconButton";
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
import EmployeeSearchSelect from "../../components/leave/EmployeeSearchSelect";
import {
  archivePayrollRecord,
  createPayroll,
  fetchPayrollRecords,
  markPayrollPaid,
  previewPayroll,
  updatePayroll,
} from "../../services/payrollService";
import { fetchCashAdvanceRequests } from "../../services/cashAdvanceService";
import { fetchPassSlips } from "../../services/passSlipService";
import { fetchOvertimeRequests } from "../../services/overtimeService";
import { resolveBackendAssetUrl } from "../../utils/backendAssetUrl";

const currencyFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const numberFormatter = new Intl.NumberFormat("en-US");
const amountFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const PAYROLL_VIEWS = {
  generate: {
    title: "Generate Payroll",
    description: "Create payroll batches, review computed totals, and manage active payroll processing in one government HRIS workspace.",
    showCreate: true,
    emptyTitle: "No payroll records yet",
    emptyMessage: "Create the first payroll record to start building the payroll registry.",
  },
  records: {
    title: "Payslip",
    description: "Review generated payslip entries, monitor statuses, and keep payroll details searchable and organized.",
    showCreate: false,
    emptyTitle: "No payslip records found",
    emptyMessage: "Payslip records will appear here after the first payroll is created.",
  },
  archived: {
    title: "Archived Payroll",
    description: "View archived payroll records kept for historical reference and audit review.",
    showCreate: false,
    emptyTitle: "No archived payroll records",
    emptyMessage: "Archived payroll items will be listed here once records are archived.",
  },
};

const PAY_PERIOD_OPTIONS = ["1st Half", "2nd Half", "Monthly"];
const DEFAULT_ROWS_PER_PAGE = 8;
const DEFAULT_PERA_AMOUNT = 2000;
const WORKING_DAYS_PER_MONTH = 22;
const WORKING_HOURS_PER_DAY = 8;
const REGULAR_OVERTIME_MULTIPLIER = 1.25;
const GENERATED_EMPLOYMENT_TYPE_OPTIONS = ["JO", "Contractual", "Regular"];

function emptyGeneratedPayrollState() {
  return {
    payPeriod: "",
    startDate: "",
    endDate: "",
    search: "",
    division: "",
    employmentType: "",
  };
}

function resolvePeraAmount(value) {
  const parsed = Number.parseFloat(String(value ?? ""));
  return Number.isFinite(parsed) ? parsed : DEFAULT_PERA_AMOUNT;
}

function inferPayPeriod(startDate, endDate) {
  if (!startDate || !endDate || startDate > endDate) {
    return "";
  }

  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return "";
  }

  if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
    if (start.getDate() >= 16) {
      return "2nd Half";
    }

    if (end.getDate() <= 15) {
      return "1st Half";
    }
  }

  const differenceInDays = Math.round((end.getTime() - start.getTime()) / 86400000);
  if (differenceInDays >= 27) {
    return "Monthly";
  }

  return start.getDate() >= 16 ? "2nd Half" : end.getDate() <= 15 ? "1st Half" : "Monthly";
}

function formatDateInput(year, monthIndex, day) {
  const month = String(monthIndex + 1).padStart(2, "0");
  const date = String(day).padStart(2, "0");
  return `${year}-${month}-${date}`;
}

function getReferenceMonth(value) {
  const fallback = new Date();
  const date = value ? new Date(`${value}T00:00:00`) : fallback;

  return Number.isNaN(date.getTime())
    ? { year: fallback.getFullYear(), monthIndex: fallback.getMonth() }
    : { year: date.getFullYear(), monthIndex: date.getMonth() };
}

function getPayPeriodDateRange(period, referenceDate) {
  const { year, monthIndex } = getReferenceMonth(referenceDate);
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();

  if (period === "1st Half") {
    return {
      startDate: formatDateInput(year, monthIndex, 1),
      endDate: formatDateInput(year, monthIndex, Math.min(15, lastDay)),
    };
  }

  if (period === "2nd Half") {
    return {
      startDate: formatDateInput(year, monthIndex, Math.min(16, lastDay)),
      endDate: formatDateInput(year, monthIndex, lastDay),
    };
  }

  if (period === "Monthly") {
    return {
      startDate: formatDateInput(year, monthIndex, 1),
      endDate: formatDateInput(year, monthIndex, lastDay),
    };
  }

  return {};
}

function normalizeEmploymentTypeLabel(value) {
  const normalized = String(value ?? "").trim().toLowerCase();

  if (!normalized) {
    return "";
  }

  if (normalized === "jo" || normalized === "job order") {
    return "JO";
  }

  if (normalized === "contractual") {
    return "Contractual";
  }

  if (normalized === "regular") {
    return "Regular";
  }

  return String(value ?? "").trim();
}

function emptyFormState(defaults = {}) {
  const peraAmount = resolvePeraAmount(defaults.pera);

  return {
    employeeRecordId: "",
    employeeId: "",
    employeeName: "",
    designation: "",
    division: "",
    basicSalary: "",
    payPeriod: "",
    startDate: "",
    endDate: "",
    overtimeHours: "0",
    overtimeRate: "0",
    overtimePay: "0",
    pera: String(peraAmount),
    travelAllowance: "0",
    salaryAdjustment: "0",
    otherAllowances: "0",
    lateDeduction: "0",
    absenceDeduction: "0",
    undertimeDeduction: "0",
    withholdingTax: "0",
    sss: "0",
    gsis: "0",
    hdmf: "0",
    phic: "0",
    manualCashAdvanceAdjustment: "0",
    laptopLoan: "0",
    otherDeductions: "0",
    bonusAmount: "0",
    status: "Draft",
    notes: "",
  };
}

function parseAmount(value) {
  if (value === null || value === undefined || value === "") {
    return 0;
  }

  const parsed = Number.parseFloat(String(value).replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function roundAmount(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round((amount + Number.EPSILON) * 100) / 100 : 0;
}

function calculateMonthlyHourlyRate(monthlySalary) {
  const salary = parseAmount(monthlySalary);
  return salary > 0 ? salary / WORKING_DAYS_PER_MONTH / WORKING_HOURS_PER_DAY : 0;
}

function calculateWithholdingTax(monthlyTaxableIncome) {
  const income = parseAmount(monthlyTaxableIncome);

  if (income <= 20833) {
    return 0;
  }

  if (income <= 33332) {
    return roundAmount((income - 20833) * 0.20);
  }

  if (income <= 66666) {
    return roundAmount(2500 + ((income - 33333) * 0.25));
  }

  if (income <= 166666) {
    return roundAmount(10833 + ((income - 66667) * 0.30));
  }

  if (income <= 666666) {
    return roundAmount(40833 + ((income - 166667) * 0.32));
  }

  return roundAmount(200833 + ((income - 666667) * 0.35));
}

function normalizeDateKey(value) {
  const text = String(value || "").trim();
  const isoMatch = text.match(/^(\d{4}-\d{2}-\d{2})/);

  if (isoMatch) {
    return isoMatch[1];
  }

  const date = new Date(text);
  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function isDateWithinRange(value, startDate, endDate) {
  const dateKey = normalizeDateKey(value);
  return Boolean(dateKey && startDate && endDate && dateKey >= startDate && dateKey <= endDate);
}

function isApprovedStatus(status) {
  return String(status || "").trim().toLowerCase() === "approved";
}

function timeToMinutes(value) {
  const [hours = "0", minutes = "0"] = String(value || "").split(":");
  const hourValue = Number.parseInt(hours, 10);
  const minuteValue = Number.parseInt(minutes, 10);

  if (!Number.isFinite(hourValue) || !Number.isFinite(minuteValue)) {
    return null;
  }

  return (hourValue * 60) + minuteValue;
}

function calculatePassSlipHours(record = {}) {
  const departure = timeToMinutes(record.departureTime);
  const returned = timeToMinutes(record.timeReturned);

  if (departure === null || returned === null || returned <= departure) {
    return 0;
  }

  return roundAmount((returned - departure) / 60);
}

function getApprovedPassSlipHours(records = [], employeeRecordId, startDate, endDate) {
  const employeeKey = String(employeeRecordId || "");

  if (!employeeKey || !startDate || !endDate) {
    return 0;
  }

  return records.reduce((total, record) => {
    if (
      String(record.employeeRecordId || "") !== employeeKey
      || !isApprovedStatus(record.status)
      || !isDateWithinRange(record.passDate || record.dateFiled, startDate, endDate)
    ) {
      return total;
    }

    return total + calculatePassSlipHours(record);
  }, 0);
}

function getApprovedOvertimeHours(records = [], employeeRecordId, startDate, endDate) {
  const employeeKey = String(employeeRecordId || "");

  if (!employeeKey || !startDate || !endDate) {
    return 0;
  }

  return records.reduce((total, record) => {
    if (
      String(record.employeeRecordId || "") !== employeeKey
      || !isApprovedStatus(record.status)
      || !isDateWithinRange(record.workDate || record.overtimeDate || record.dateFiled, startDate, endDate)
    ) {
      return total;
    }

    return total + parseAmount(record.hourRequested ?? record.overtimeHours ?? record.hoursWorked ?? record.duration);
  }, 0);
}

function calculateAutomaticPayrollValues(form, passSlipRecords = [], overtimeRecords = []) {
  const hourlyRate = calculateMonthlyHourlyRate(form.basicSalary);
  const overtimeHours = roundAmount(getApprovedOvertimeHours(
    overtimeRecords,
    form.employeeRecordId,
    form.startDate,
    form.endDate
  ));
  const overtimeRate = roundAmount(hourlyRate * REGULAR_OVERTIME_MULTIPLIER);
  const undertimeHours = roundAmount(getApprovedPassSlipHours(
    passSlipRecords,
    form.employeeRecordId,
    form.startDate,
    form.endDate
  ));

  return {
    hourlyRate: roundAmount(hourlyRate),
    overtimeHours,
    overtimeRate,
    overtimePay: roundAmount(overtimeHours * hourlyRate * REGULAR_OVERTIME_MULTIPLIER),
    undertimeHours,
    undertimeDeduction: roundAmount(undertimeHours * hourlyRate),
    withholdingTax: calculateWithholdingTax(form.basicSalary),
  };
}

function formatAmountInput(value) {
  const parsed = parseAmount(value);
  return String(parsed);
}

function formatCurrency(value) {
  return currencyFormatter.format(parseAmount(value));
}

function formatPayrollAmount(value) {
  return amountFormatter.format(parseAmount(value));
}

function formatPayrollHours(value) {
  const hours = parseAmount(value);
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(2);
}

function formatPayrollMinutes(value) {
  const minutes = parseAmount(value);
  return Number.isInteger(minutes) ? String(minutes) : minutes.toFixed(2);
}

function formatMonthDayYear(value) {
  if (!value) {
    return "N/A";
  }

  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) {
    return "N/A";
  }

  return date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function formatPayrollPeriodRange(record = {}) {
  const start = record.startDate ? new Date(`${record.startDate}T00:00:00`) : null;
  const end = record.endDate ? new Date(`${record.endDate}T00:00:00`) : null;

  if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return buildPeriodLabel(record);
  }

  const startText = start.toLocaleDateString("en-US", { month: "long", day: "numeric" });
  const sameYear = start.getFullYear() === end.getFullYear();
  const endText = end.toLocaleDateString("en-US", {
    month: sameYear && start.getMonth() === end.getMonth() ? undefined : "long",
    day: "numeric",
    year: "numeric",
  });

  return `${startText} \u2192 ${endText}`;
}

function formatProcessedDate(value) {
  if (!value) {
    return "N/A";
  }

  const normalizedValue = String(value).includes("T") ? value : String(value).replace(" ", "T");
  const date = new Date(normalizedValue);

  if (Number.isNaN(date.getTime())) {
    return formatMonthDayYear(value);
  }

  const hasTime = /\d{1,2}:\d{2}/.test(String(value));
  const dateText = date.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  if (!hasTime) {
    return dateText;
  }

  const timeText = date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).toLowerCase().replace(" ", "");

  return `${dateText} ${timeText}`;
}

function getPayrollDayCount(record = {}) {
  if (!record.startDate || !record.endDate) {
    return 0;
  }

  const start = new Date(`${record.startDate}T00:00:00`);
  const end = new Date(`${record.endDate}T00:00:00`);

  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return 0;
  }

  return Math.round((end.getTime() - start.getTime()) / 86400000);
}

function getPayrollIdLabel(record = {}) {
  const id = Number(record.id);
  return Number.isFinite(id) && id > 0 ? `PR-${String(id).padStart(3, "0")}` : "N/A";
}

function getOtherDeductionTotal(record = {}) {
  return parseAmount(record.manualCashAdvanceAdjustment)
    + parseAmount(record.laptopLoan)
    + parseAmount(record.otherDeductions)
    + parseAmount(record.additionalDeductionsTotal);
}

function getCustomDeductionItems(record = {}) {
  const knownNames = new Set([
    "Late Deduction",
    "Absence Deduction",
    "Undertime Deduction",
    "Withholding Tax",
    "SSS",
    "GSIS",
    "HDMF",
    "Pag-IBIG",
    "PHIC",
    "PhilHealth",
    "Manual Cash Advance Adjustment",
    "Laptop Loan",
    "Other Deductions",
  ]);

  return Array.isArray(record.deductionItems)
    ? record.deductionItems.filter((item) => !knownNames.has(item.name) && parseAmount(item.amount) > 0)
    : [];
}

function statusBadgeClasses(status) {
  switch (status) {
    case "Paid":
      return "border border-emerald-200 bg-emerald-50 text-emerald-700";
    case "Pending":
      return "border border-amber-200 bg-amber-50 text-amber-700";
    case "Archived":
      return "border border-rose-200 bg-rose-50 text-rose-700";
    default:
      return "border border-slate-200 bg-slate-100 text-slate-700";
  }
}

function buildPeriodLabel(record) {
  if (record.periodLabel) {
    return record.periodLabel;
  }

  if (!record.payPeriod) {
    return "Unspecified period";
  }

  return `${record.payPeriod} (${record.startDate || "N/A"} to ${record.endDate || "N/A"})`;
}

function buildFormState(record, defaults = {}) {
  if (!record) {
    return emptyFormState(defaults);
  }

  const peraAmount = parseAmount(record.pera) > 0
    ? parseAmount(record.pera)
    : resolvePeraAmount(defaults.pera);

  return {
    employeeRecordId: String(record.employeeRecordId || ""),
    employeeId: record.employeeId || "",
    employeeName: record.employeeName || "",
    designation: record.designation || "",
    division: record.division || "",
    basicSalary: record.basicSalary ? String(record.basicSalary) : "",
    payPeriod: record.payPeriod || "",
    startDate: record.startDate || "",
    endDate: record.endDate || "",
    overtimeHours: formatAmountInput(record.overtimeHours),
    overtimeRate: formatAmountInput(record.overtimeRate),
    overtimePay: formatAmountInput(record.overtimePay),
    pera: formatAmountInput(peraAmount),
    travelAllowance: formatAmountInput(record.travelAllowance),
    salaryAdjustment: formatAmountInput(record.salaryAdjustment),
    otherAllowances: formatAmountInput(record.otherAllowances),
    lateDeduction: formatAmountInput(record.lateDeduction),
    absenceDeduction: formatAmountInput(record.absenceDeduction),
    undertimeDeduction: formatAmountInput(record.undertimeDeduction),
    withholdingTax: formatAmountInput(record.withholdingTax),
    sss: formatAmountInput(record.sss),
    gsis: formatAmountInput(record.gsis),
    hdmf: formatAmountInput(record.hdmf),
    phic: formatAmountInput(record.phic),
    manualCashAdvanceAdjustment: formatAmountInput(record.manualCashAdvanceAdjustment),
    laptopLoan: formatAmountInput(record.laptopLoan),
    otherDeductions: formatAmountInput(record.otherDeductions),
    bonusAmount: formatAmountInput(record.bonusAmount),
    status: record.status || "Draft",
    notes: record.notes || "",
  };
}

function computeSummary(form) {
  const basicSalary = parseAmount(form.basicSalary);
  const overtimePay = parseAmount(form.overtimePay);
  const totalAllowance =
    overtimePay
    + parseAmount(form.pera)
    + parseAmount(form.travelAllowance)
    + parseAmount(form.salaryAdjustment)
    + parseAmount(form.otherAllowances)
    + parseAmount(form.bonusAmount);
  const grossPay = basicSalary + totalAllowance;
  const totalDeduction =
    parseAmount(form.lateDeduction)
    + parseAmount(form.absenceDeduction)
    + parseAmount(form.undertimeDeduction)
    + parseAmount(form.withholdingTax)
    + parseAmount(form.sss)
    + parseAmount(form.gsis)
    + parseAmount(form.hdmf)
    + parseAmount(form.phic)
    + parseAmount(form.manualCashAdvanceAdjustment)
    + parseAmount(form.laptopLoan)
    + parseAmount(form.otherDeductions);
  const netPay = grossPay - totalDeduction;

  return {
    basicSalary,
    overtimePay,
    totalAllowance,
    grossPay,
    totalDeduction,
    netPay,
  };
}

function buildPayload(form) {
  return {
    employeeRecordId: Number(form.employeeRecordId) || 0,
    payPeriod: form.payPeriod,
    startDate: form.startDate,
    endDate: form.endDate,
    overtimeHours: parseAmount(form.overtimeHours),
    overtimeRate: parseAmount(form.overtimeRate),
    pera: resolvePeraAmount(form.pera),
    travelAllowance: parseAmount(form.travelAllowance),
    salaryAdjustment: parseAmount(form.salaryAdjustment),
    otherAllowances: parseAmount(form.otherAllowances),
    lateDeduction: parseAmount(form.lateDeduction),
    absenceDeduction: parseAmount(form.absenceDeduction),
    undertimeDeduction: parseAmount(form.undertimeDeduction),
    withholdingTax: parseAmount(form.withholdingTax),
    sss: parseAmount(form.sss),
    gsis: parseAmount(form.gsis),
    hdmf: parseAmount(form.hdmf),
    phic: parseAmount(form.phic),
    manualCashAdvanceAdjustment: parseAmount(form.manualCashAdvanceAdjustment),
    laptopLoan: parseAmount(form.laptopLoan),
    otherDeductions: parseAmount(form.otherDeductions),
    bonusAmount: parseAmount(form.bonusAmount),
    status: form.status,
    notes: form.notes.trim(),
  };
}

function buildGeneratedPayrollPayload(employee, generatedPayroll, defaults = {}, approvedCashAdvanceAmount = 0) {
  return {
    employeeRecordId: Number(employee?.employeeRecordId) || 0,
    payPeriod: generatedPayroll.payPeriod || inferPayPeriod(generatedPayroll.startDate, generatedPayroll.endDate),
    startDate: generatedPayroll.startDate,
    endDate: generatedPayroll.endDate,
    overtimeHours: 0,
    overtimeRate: 0,
    overtimePay: 0,
    pera: resolvePeraAmount(defaults.pera),
    travelAllowance: 0,
    salaryAdjustment: 0,
    otherAllowances: 0,
    lateDeduction: 0,
    absenceDeduction: 0,
    undertimeDeduction: 0,
    withholdingTax: 0,
    sss: 0,
    gsis: 0,
    hdmf: 0,
    phic: 0,
    manualCashAdvanceAdjustment: parseAmount(approvedCashAdvanceAmount),
    laptopLoan: 0,
    otherDeductions: 0,
    bonusAmount: 0,
    status: "Draft",
    notes: "",
  };
}

function SectionCard({ title, children }) {
  return (
    <div className="space-y-3">
      <div className="border-b border-slate-200 pb-2">
        <h3 className="m-0 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-700">{title}</h3>
      </div>
      <div className="grid gap-3">{children}</div>
    </div>
  );
}

function SummaryRow({ label, value, valueClassName = "", strong = false }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-200 py-2.5 last:border-b-0 last:pb-0">
      <span className="text-sm text-slate-600">{label}</span>
      <span className={`text-sm ${strong ? "font-bold text-slate-900" : "font-semibold text-slate-700"} ${valueClassName}`.trim()}>
        {value}
      </span>
    </div>
  );
}

function PayrollStatusBadge({ status, compact = false }) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-semibold ${
        compact ? "min-h-6 px-2 text-[10px] leading-none" : "min-h-7 px-2.5 text-sm"
      } ${statusBadgeClasses(status)}`}
    >
      {status}
    </span>
  );
}

function resolveEmployeeInitials(employee) {
  const source = String(employee?.employeeName || employee?.fullName || employee?.employeeId || "").trim();

  if (!source) {
    return "E";
  }

  const parts = source.split(/\s+/).filter(Boolean);

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }

  return `${parts[0]?.[0] || ""}${parts[parts.length - 1]?.[0] || ""}`.toUpperCase();
}

function GeneratedPayrollEmployeeCard({ employee, selected = false, onToggle }) {
  const avatarUrl = resolveBackendAssetUrl(employee.profileImage);

  return (
    <label className="group relative block cursor-pointer">
      <input
        type="checkbox"
        checked={selected}
        onChange={() => onToggle(employee.employeeRecordId)}
        className="sr-only"
      />

      <div
        className={`relative overflow-hidden rounded-2xl border px-4 py-4 pr-14 transition duration-200 ${
          selected
            ? "border-[#e0b2b2] bg-[#fff5f5] shadow-[0_12px_30px_rgba(178,31,31,0.08)]"
            : "border-slate-200 bg-white shadow-sm hover:-translate-y-0.5 hover:border-[#e5c2c2] hover:bg-slate-50 hover:shadow-md"
        }`}
      >
        <div className="absolute inset-y-0 right-0 w-1.5 bg-gradient-to-b from-[#B21F1F] via-[#d34a4a] to-[#7f1010]" />

        <div className="flex items-start gap-3">
          <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-[#B21F1F] to-[#7f1010] text-sm font-bold text-white ring-2 ring-white">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={employee.employeeName || "Employee profile"}
                className="h-full w-full object-cover"
              />
            ) : (
              <span>{resolveEmployeeInitials(employee)}</span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h4 className="m-0 truncate text-sm font-semibold text-slate-950">
                  {employee.employeeName || "Employee"}
                </h4>
                <p className="m-0 mt-1 truncate text-xs text-slate-500">
                  {employee.employeeId || "N/A"}
                </p>
              </div>

              <span
                className={`mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition ${
                  selected
                    ? "border-[#B21F1F] bg-[#B21F1F] text-white"
                    : "border-slate-200 bg-white text-slate-300 group-hover:border-[#d9a3a3] group-hover:text-[#B21F1F]"
                }`}
                aria-hidden="true"
              >
                {selected ? <CheckCircle2 size={19} /> : <Circle size={19} />}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                {employee.division || "Unassigned division"}
              </span>
              <span className="inline-flex items-center rounded-full bg-[#fff1f1] px-2.5 py-1 text-[11px] font-semibold text-[#B21F1F]">
                {employee.employmentType || "Employee"}
              </span>
            </div>
          </div>
        </div>
      </div>
    </label>
  );
}

function LoadingState() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Card key={index} className="overflow-hidden border-slate-200/80 bg-white/90 shadow-sm">
            <CardContent className="space-y-4 p-6">
              <div className="h-11 w-11 animate-pulse rounded-2xl bg-slate-100" />
              <div className="h-4 w-24 animate-pulse rounded-full bg-slate-100" />
              <div className="h-8 w-28 animate-pulse rounded-full bg-slate-200" />
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden border-slate-200/80 bg-white/90 shadow-sm">
        <CardHeader>
          <div className="h-6 w-44 animate-pulse rounded-full bg-slate-100" />
          <div className="mt-3 h-4 w-72 animate-pulse rounded-full bg-slate-100" />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="h-12 animate-pulse rounded-2xl bg-slate-100" />
            ))}
          </div>
          <div className="overflow-hidden rounded-2xl border border-slate-200">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="h-14 animate-pulse border-b border-slate-200 bg-white last:border-b-0" />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function PayrollManagementWorkspace({
  employees = [],
  view = "generate",
}) {
  const pageConfig = PAYROLL_VIEWS[view] || PAYROLL_VIEWS.generate;
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [divisionFilter, setDivisionFilter] = useState("");
  const [periodFilter, setPeriodFilter] = useState("");
  const [rowsPerPage, setRowsPerPage] = useState(DEFAULT_ROWS_PER_PAGE);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortConfig] = useState({ key: "payrollId", direction: "asc" });
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [generateModalOpen, setGenerateModalOpen] = useState(false);
  const [processingGeneratedPayroll, setProcessingGeneratedPayroll] = useState(false);
  const [generatedPayroll, setGeneratedPayroll] = useState(() => emptyGeneratedPayrollState());
  const [selectedGeneratedEmployeeIds, setSelectedGeneratedEmployeeIds] = useState([]);
  const [payrollPreviewRecords, setPayrollPreviewRecords] = useState([]);
  const [payrollPreviewLoading, setPayrollPreviewLoading] = useState(false);
  const [payrollPreviewError, setPayrollPreviewError] = useState("");
  const [cashAdvanceRequests, setCashAdvanceRequests] = useState([]);
  const [passSlipRecords, setPassSlipRecords] = useState([]);
  const [overtimeRequests, setOvertimeRequests] = useState([]);
  const [editingRecord, setEditingRecord] = useState(null);
  const [allowanceDefaults, setAllowanceDefaults] = useState(() => ({ pera: DEFAULT_PERA_AMOUNT }));
  const [form, setForm] = useState(() => emptyFormState({ pera: DEFAULT_PERA_AMOUNT }));
  const [viewRecord, setViewRecord] = useState(null);
  const [confirmAction, setConfirmAction] = useState(null);

  const employeeOptions = useMemo(
    () =>
      employees.map((employee) => ({
        employeeRecordId: employee.id,
        employeeId: employee.employeeId || employee.employee_id || "",
        employeeName: employee.fullName || employee.employeeName || "Employee",
        designation: employee.position || employee.designation || "",
        division: employee.department || employee.division || "",
        employmentType: normalizeEmploymentTypeLabel(employee.employmentStatus || employee.employmentType),
        basicSalary: employee.basicSalary,
        profileImage: employee.profileImage || employee.profile_image || "",
      })),
    [employees]
  );
  const sortedEmployeeOptions = useMemo(
    () => [...employeeOptions].sort((left, right) => String(left.employeeName || "").localeCompare(String(right.employeeName || ""))),
    [employeeOptions]
  );
  const employeeDivisionOptions = useMemo(
    () => Array.from(new Set(sortedEmployeeOptions.map((employee) => employee.division).filter(Boolean))).sort(),
    [sortedEmployeeOptions]
  );
  const selectedGeneratedEmployeeIdSet = useMemo(
    () => new Set(selectedGeneratedEmployeeIds.map((id) => String(id))),
    [selectedGeneratedEmployeeIds]
  );
  const filteredGeneratedEmployees = useMemo(() => {
    const search = generatedPayroll.search.trim().toLowerCase();

    return sortedEmployeeOptions.filter((employee) => {
      const matchesSearch = !search || [
        employee.employeeName,
        employee.employeeId,
        employee.division,
        employee.employmentType,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(search));
      const matchesDivision = !generatedPayroll.division || employee.division === generatedPayroll.division;
      const matchesEmploymentType = !generatedPayroll.employmentType || employee.employmentType === generatedPayroll.employmentType;

      return matchesSearch && matchesDivision && matchesEmploymentType;
    });
  }, [generatedPayroll.division, generatedPayroll.employmentType, generatedPayroll.search, sortedEmployeeOptions]);
  const allGeneratedEmployeesSelected = filteredGeneratedEmployees.length > 0
    && filteredGeneratedEmployees.every((employee) => selectedGeneratedEmployeeIdSet.has(String(employee.employeeRecordId)));

  const approvedCashAdvanceByEmployeeId = useMemo(() => {
    const totals = new Map();

    cashAdvanceRequests.forEach((request) => {
      if (request.status !== "Approved" || request.isArchived) {
        return;
      }

      const employeeRecordId = String(request.employeeRecordId || "");
      if (!employeeRecordId) {
        return;
      }

      totals.set(employeeRecordId, (totals.get(employeeRecordId) || 0) + parseAmount(request.amount));
    });

    return totals;
  }, [cashAdvanceRequests]);

  const approvedCashAdvanceAmountForEmployee = useCallback(
    (employeeRecordId) => approvedCashAdvanceByEmployeeId.get(String(employeeRecordId || "")) || 0,
    [approvedCashAdvanceByEmployeeId]
  );

  const payrollPreviewTotals = useMemo(
    () => payrollPreviewRecords.reduce(
      (totals, record) => ({
        grossPay: totals.grossPay + parseAmount(record.grossPay),
        totalDeduction: totals.totalDeduction + parseAmount(record.totalDeduction),
        netPay: totals.netPay + parseAmount(record.netPay),
      }),
      { grossPay: 0, totalDeduction: 0, netPay: 0 }
    ),
    [payrollPreviewRecords]
  );

  const summary = useMemo(() => computeSummary(form), [form]);

  useEffect(() => {
    setForm((current) => {
      const computed = calculateAutomaticPayrollValues(current, passSlipRecords, overtimeRequests);
      const nextValues = {
        overtimeHours: formatAmountInput(computed.overtimeHours),
        overtimeRate: formatAmountInput(computed.overtimeRate),
        overtimePay: formatAmountInput(computed.overtimePay),
        undertimeDeduction: formatAmountInput(computed.undertimeDeduction),
        withholdingTax: formatAmountInput(computed.withholdingTax),
      };

      if (
        current.overtimeHours === nextValues.overtimeHours
        && current.overtimeRate === nextValues.overtimeRate
        && current.overtimePay === nextValues.overtimePay
        && current.undertimeDeduction === nextValues.undertimeDeduction
        && current.withholdingTax === nextValues.withholdingTax
      ) {
        return current;
      }

      return {
        ...current,
        ...nextValues,
      };
    });
  }, [
    form.basicSalary,
    form.employeeRecordId,
    form.endDate,
    form.startDate,
    overtimeRequests,
    passSlipRecords,
  ]);

  useEffect(() => {
    let active = true;

    const loadRecords = async () => {
      setLoading(true);
      try {
        const result = await fetchPayrollRecords();
        if (!active) {
          return;
        }

        setRecords(Array.isArray(result.records) ? result.records : []);
        setAllowanceDefaults({
          pera: resolvePeraAmount(result.defaults?.pera),
        });
        setError("");

        const [cashAdvanceResult, passSlipResult, overtimeResult] = await Promise.allSettled([
          fetchCashAdvanceRequests({ approved: 1 }),
          fetchPassSlips(),
          fetchOvertimeRequests(),
        ]);

        if (active) {
          setCashAdvanceRequests(
            cashAdvanceResult.status === "fulfilled" && Array.isArray(cashAdvanceResult.value.records)
              ? cashAdvanceResult.value.records
              : []
          );
          setPassSlipRecords(
            passSlipResult.status === "fulfilled" && Array.isArray(passSlipResult.value.records)
              ? passSlipResult.value.records
              : []
          );
          setOvertimeRequests(
            overtimeResult.status === "fulfilled" && Array.isArray(overtimeResult.value.records)
              ? overtimeResult.value.records
              : []
          );
        }
      } catch (requestError) {
        if (active) {
          setError(requestError.response?.data?.message || "Unable to load payroll records.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadRecords();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!generateModalOpen) {
      return undefined;
    }

    const payPeriod = generatedPayroll.payPeriod || inferPayPeriod(generatedPayroll.startDate, generatedPayroll.endDate);

    if (!generatedPayroll.startDate || !generatedPayroll.endDate || !payPeriod || selectedGeneratedEmployeeIds.length === 0) {
      setPayrollPreviewRecords([]);
      setPayrollPreviewError("");
      setPayrollPreviewLoading(false);
      return undefined;
    }

    let active = true;
    setPayrollPreviewLoading(true);
    setPayrollPreviewError("");

    const timeoutId = window.setTimeout(async () => {
      try {
        const result = await previewPayroll({
          employeeIds: selectedGeneratedEmployeeIds.map((id) => Number(id)).filter(Boolean),
          payPeriod,
          startDate: generatedPayroll.startDate,
          endDate: generatedPayroll.endDate,
        });

        if (!active) {
          return;
        }

        setPayrollPreviewRecords(Array.isArray(result.records) ? result.records : []);
        setPayrollPreviewError(
          Array.isArray(result.errors) && result.errors.length > 0
            ? `${result.errors.length} preview calculation${result.errors.length === 1 ? "" : "s"} failed.`
            : ""
        );
      } catch (requestError) {
        if (active) {
          setPayrollPreviewRecords([]);
          setPayrollPreviewError(requestError.response?.data?.message || "Unable to calculate payroll preview.");
        }
      } finally {
        if (active) {
          setPayrollPreviewLoading(false);
        }
      }
    }, 300);

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [
    generateModalOpen,
    generatedPayroll.endDate,
    generatedPayroll.payPeriod,
    generatedPayroll.startDate,
    selectedGeneratedEmployeeIds,
  ]);

  const viewScopedRecords = useMemo(() => {
    if (view === "archived") {
      return records.filter((record) => record.status === "Archived");
    }

    return records.filter((record) => record.status !== "Archived");
  }, [records, view]);

  const divisions = useMemo(
    () => Array.from(new Set(records.map((record) => record.division).filter(Boolean))).sort(),
    [records]
  );

  const periodOptions = useMemo(
    () => Array.from(new Set(records.map((record) => record.payPeriod).filter(Boolean))),
    [records]
  );

  const filteredRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return viewScopedRecords.filter((record) => {
      const matchesSearch = !query || [
        record.employeeId,
        record.employeeName,
        record.designation,
        record.division,
      ]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
      const matchesStatus = !statusFilter || record.status === statusFilter;
      const matchesDivision = !divisionFilter || record.division === divisionFilter;
      const matchesPeriod = !periodFilter || record.payPeriod === periodFilter;

      return matchesSearch && matchesStatus && matchesDivision && matchesPeriod;
    });
  }, [divisionFilter, periodFilter, searchQuery, statusFilter, viewScopedRecords]);

  const sortedRecords = useMemo(() => {
    const items = [...filteredRecords];
    const { key, direction } = sortConfig;

    const valueFor = (record) => {
      switch (key) {
        case "payrollId":
        case "id":
          return Number(record.id) || 0;
        case "grossPay":
        case "totalDeduction":
        case "netPay":
          return parseAmount(record[key]);
        case "payrollDate":
          return record.payrollDate || "";
        case "periodLabel":
          return buildPeriodLabel(record);
        default:
          return String(record[key] || "").toLowerCase();
      }
    };

    items.sort((left, right) => {
      const leftValue = valueFor(left);
      const rightValue = valueFor(right);

      if (typeof leftValue === "number" && typeof rightValue === "number") {
        return direction === "asc" ? leftValue - rightValue : rightValue - leftValue;
      }

      const comparison = String(leftValue).localeCompare(String(rightValue), undefined, { numeric: true, sensitivity: "base" });
      return direction === "asc" ? comparison : -comparison;
    });

    return items;
  }, [filteredRecords, sortConfig]);

  const totalPages = Math.max(1, Math.ceil(sortedRecords.length / rowsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedRecords = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * rowsPerPage;
    return sortedRecords.slice(startIndex, startIndex + rowsPerPage);
  }, [rowsPerPage, safeCurrentPage, sortedRecords]);

  const openCreateModal = () => {
    setEditingRecord(null);
    setForm(emptyFormState(allowanceDefaults));
    setFormOpen(true);
  };

  const openGenerateModal = () => {
    setGeneratedPayroll(emptyGeneratedPayrollState());
    setSelectedGeneratedEmployeeIds([]);
    setPayrollPreviewRecords([]);
    setPayrollPreviewError("");
    setGenerateModalOpen(true);
  };

  const closeFormModal = () => {
    if (saving) {
      return;
    }

    setFormOpen(false);
    setEditingRecord(null);
    setForm(emptyFormState(allowanceDefaults));
  };

  const closeGenerateModal = (force = false) => {
    if (processingGeneratedPayroll && !force) {
      return;
    }

    setGenerateModalOpen(false);
    setGeneratedPayroll(emptyGeneratedPayrollState());
    setSelectedGeneratedEmployeeIds([]);
    setPayrollPreviewRecords([]);
    setPayrollPreviewError("");
  };

  const applyEmployeeSelection = (employee) => {
    const approvedCashAdvanceAmount = approvedCashAdvanceAmountForEmployee(employee.employeeRecordId);

    setForm((current) => ({
      ...current,
      employeeRecordId: String(employee.employeeRecordId || ""),
      employeeId: employee.employeeId || "",
      employeeName: employee.employeeName || "",
      designation: employee.designation || "",
      division: employee.division || "",
      basicSalary: employee.basicSalary ? String(employee.basicSalary) : "",
      manualCashAdvanceAdjustment: String(approvedCashAdvanceAmount),
    }));
  };

  const handleMarkPaidClick = useCallback(async (record) => {
    if (!record || record.status === "Paid" || record.status === "Archived") {
      return;
    }

    const confirmation = await Swal.fire({
      title: "Mark Payroll as Paid?",
      text: `Once confirmed, ${record.employeeName || "this payroll record"}'s payroll becomes read-only and can no longer be edited.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Yes, mark paid",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#990000",
      cancelButtonColor: "#64748b",
      reverseButtons: true,
      focusCancel: true,
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    try {
      Swal.fire({
        title: "Marking paid...",
        text: "Please wait while the payroll status is updated.",
        allowOutsideClick: false,
        allowEscapeKey: false,
        didOpen: () => {
          Swal.showLoading();
        },
      });

      const result = await markPayrollPaid(record.id);
      if (result?.record) {
        setRecords((current) => current.map((item) => (item.id === result.record.id ? result.record : item)));
      }

      await Swal.fire({
        title: "Payroll Marked Paid",
        text: result?.message || "Payroll record marked as paid.",
        icon: "success",
        confirmButtonColor: "#0f766e",
      });
    } catch (requestError) {
      await Swal.fire({
        title: "Update Failed",
        text: requestError.response?.data?.message || "Unable to update payroll status.",
        icon: "error",
        confirmButtonColor: "#dc2626",
      });
    }
  }, []);

  const columns = useMemo(
    () => {
      const compactHeaderClassName = "px-2 py-2 text-[10px]";
      const compactCellClassName = "px-2 py-2 text-[11px] leading-4";
      const compactAmountCellClassName = `${compactCellClassName} whitespace-nowrap`;

      return [
        {
          key: "payrollId",
          header: "Payroll ID",
          headerClassName: `${compactHeaderClassName} w-[110px]`,
          cellClassName: `${compactCellClassName} max-w-[110px] whitespace-nowrap`,
          render: (row) => {
            const payrollIdLabel = getPayrollIdLabel(row);
            return (
              <span className="block truncate font-semibold text-slate-900" title={payrollIdLabel}>
                {payrollIdLabel}
              </span>
            );
          },
        },
        {
          key: "employeeName",
          header: "Employee",
          headerClassName: `${compactHeaderClassName} w-[170px]`,
          cellClassName: `${compactCellClassName} max-w-[170px]`,
          render: (row) => (
            <div className="min-w-0">
              <span className="block truncate font-semibold text-slate-900" title={row.employeeName || "N/A"}>
                {row.employeeName || "N/A"}
              </span>
            </div>
          ),
        },
        {
          key: "employeeId",
          header: "Employee ID",
          headerClassName: `${compactHeaderClassName} w-[105px]`,
          cellClassName: `${compactCellClassName} max-w-[105px] whitespace-nowrap`,
          render: (row) => <span className="block truncate" title={row.employeeId || "N/A"}>{row.employeeId || "N/A"}</span>,
        },
        {
          key: "designation",
          header: "Designation",
          headerClassName: `${compactHeaderClassName} w-[150px]`,
          cellClassName: `${compactCellClassName} max-w-[150px]`,
          render: (row) => <span className="block truncate" title={row.designation || "N/A"}>{row.designation || "N/A"}</span>,
        },
        {
          key: "periodLabel",
          header: "Period",
          headerClassName: `${compactHeaderClassName} w-[170px]`,
          cellClassName: `${compactCellClassName} max-w-[170px]`,
          render: (row) => <span className="block truncate" title={buildPeriodLabel(row)}>{buildPeriodLabel(row)}</span>,
        },
        {
          key: "grossPay",
          header: "Gross (Before Attendance)",
          headerClassName: `${compactHeaderClassName} w-[150px]`,
          cellClassName: compactAmountCellClassName,
          render: (row) => formatCurrency(row.grossPay),
        },
        {
          key: "totalDeduction",
          header: "Deductions",
          headerClassName: `${compactHeaderClassName} w-[110px]`,
          cellClassName: compactAmountCellClassName,
          render: (row) => formatCurrency(row.totalDeduction),
        },
        {
          key: "netPay",
          header: "Net Pay",
          headerClassName: `${compactHeaderClassName} w-[110px]`,
          cellClassName: compactAmountCellClassName,
          render: (row) => <span className="font-semibold text-slate-900">{formatCurrency(row.netPay)}</span>,
        },
        {
          key: "status",
          header: "Status",
          headerClassName: `${compactHeaderClassName} w-[100px]`,
          cellClassName: `${compactCellClassName} text-center`,
          render: (row) => <PayrollStatusBadge status={row.status} compact />,
        },
        {
          key: "actions",
          header: "Actions",
          headerClassName: `${compactHeaderClassName} w-[150px] text-center`,
          cellClassName: `${compactCellClassName} whitespace-nowrap`,
          render: (row) => (
            <div className="flex flex-nowrap items-center justify-end gap-1">
              {row.status !== "Archived" ? (
                <ActionIconButton
                  label="Mark payroll as paid"
                  icon={faMoneyBillWave}
                  tone="approve"
                  className="h-7 w-7"
                  disabled={row.status === "Paid"}
                  onClick={() => handleMarkPaidClick(row)}
                />
              ) : null}
              <ActionIconButton
                label="View payroll record"
                icon={faEye}
                tone="view"
                className="h-7 w-7"
                onClick={() => setViewRecord(row)}
              />
              {row.status !== "Archived" ? (
                <>
                  <ActionIconButton
                    label="Edit payroll record"
                    icon={faPen}
                    tone="edit"
                    className="h-7 w-7"
                    disabled={!row.isEditable}
                    onClick={() => {
                      setEditingRecord(row);
                      setForm(buildFormState(row, allowanceDefaults));
                      setFormOpen(true);
                    }}
                  />
                  <ActionIconButton
                    label="Archive payroll record"
                    icon={faBoxArchive}
                    tone="archive"
                    className="h-7 w-7"
                    onClick={() => setConfirmAction({ type: "archive", record: row })}
                  />
                </>
              ) : null}
            </div>
          ),
        },
      ];
    },
    [allowanceDefaults, handleMarkPaidClick]
  );

  const handleSave = async () => {
    if (!form.employeeRecordId || !form.payPeriod || !form.startDate || !form.endDate) {
      toast.error("Complete the employee and pay period details first.");
      return;
    }

    setSaving(true);
    try {
      const payload = buildPayload(form);
      const result = editingRecord
        ? await updatePayroll(editingRecord.id, payload)
        : await createPayroll(payload);

      setRecords((current) => {
        if (editingRecord) {
          return current.map((record) => (record.id === result.record.id ? result.record : record));
        }

        return [result.record, ...current];
      });

      toast.success(result.message || (editingRecord ? "Payroll updated." : "Payroll created."));
      closeFormModal();
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || "Unable to save payroll record.");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleGeneratedEmployee = (employeeRecordId) => {
    const normalizedId = String(employeeRecordId || "");

    setSelectedGeneratedEmployeeIds((current) => (
      current.some((id) => String(id) === normalizedId)
        ? current.filter((id) => String(id) !== normalizedId)
        : [...current, normalizedId]
    ));
  };

  const handleToggleAllGeneratedEmployees = () => {
    if (allGeneratedEmployeesSelected) {
      const visibleIds = new Set(filteredGeneratedEmployees.map((employee) => String(employee.employeeRecordId)));
      setSelectedGeneratedEmployeeIds((current) => current.filter((id) => !visibleIds.has(String(id))));
      return;
    }

    setSelectedGeneratedEmployeeIds((current) => {
      const next = new Set(current.map((id) => String(id)));
      filteredGeneratedEmployees.forEach((employee) => {
        next.add(String(employee.employeeRecordId));
      });
      return Array.from(next);
    });
  };

  const handleProcessGeneratedPayroll = async () => {
    if (!generatedPayroll.startDate || !generatedPayroll.endDate) {
      toast.error("Select the payroll start and end dates first.");
      return;
    }

    if (generatedPayroll.startDate > generatedPayroll.endDate) {
      toast.error("Pay period end must be on or after the start date.");
      return;
    }

    if (selectedGeneratedEmployeeIds.length === 0) {
      toast.error("Select at least one employee to continue.");
      return;
    }

    const payPeriod = generatedPayroll.payPeriod || inferPayPeriod(generatedPayroll.startDate, generatedPayroll.endDate);
    if (!payPeriod) {
      toast.error("Select a pay period or choose dates that match a payroll period.");
      return;
    }

    const duplicateKeys = new Set(
      records
        .filter((record) => record.status !== "Archived")
        .map((record) => `${record.employeeRecordId}|${record.startDate}|${record.endDate}`)
    );

    const selectedEmployees = sortedEmployeeOptions.filter((employee) =>
      selectedGeneratedEmployeeIdSet.has(String(employee.employeeRecordId))
    );

    let duplicateCount = 0;
    let failureCount = 0;
    let lastFailureMessage = "";
    const createdRecords = [];

    setProcessingGeneratedPayroll(true);
    const processToastId = toast.loading("Processing payroll...");
    try {
      for (const employee of selectedEmployees) {
        const duplicateKey = `${employee.employeeRecordId}|${generatedPayroll.startDate}|${generatedPayroll.endDate}`;
        if (duplicateKeys.has(duplicateKey)) {
          duplicateCount += 1;
          continue;
        }

        try {
          const result = await createPayroll({
            ...buildGeneratedPayrollPayload(
              employee,
              generatedPayroll,
              allowanceDefaults,
              approvedCashAdvanceAmountForEmployee(employee.employeeRecordId)
            ),
            payPeriod,
          });

          if (result?.record) {
            createdRecords.push(result.record);
            duplicateKeys.add(duplicateKey);
          }
        } catch (requestError) {
          failureCount += 1;
          lastFailureMessage = requestError.response?.data?.message || "Unable to generate one or more payroll records.";
        }
      }

      if (createdRecords.length > 0) {
        setRecords((current) => [...createdRecords, ...current]);
      }

      if (createdRecords.length === 0 && duplicateCount > 0 && failureCount === 0) {
        toast.error("Selected employees already have payroll records for this pay period.", { id: processToastId });
        return;
      }

      if (createdRecords.length > 0) {
        const details = [
          `${createdRecords.length} payroll record${createdRecords.length === 1 ? "" : "s"} generated.`,
          duplicateCount > 0 ? `${duplicateCount} duplicate${duplicateCount === 1 ? "" : "s"} skipped.` : "",
          failureCount > 0 ? `${failureCount} failed.` : "",
        ]
          .filter(Boolean)
          .join(" ");
        toast.success(details, { id: processToastId });
        closeGenerateModal(true);
      }

      if (failureCount > 0) {
        toast.error(lastFailureMessage || "Unable to generate one or more payroll records.", createdRecords.length > 0 ? undefined : { id: processToastId });
      } else if (createdRecords.length === 0) {
        toast.error("No payroll records were generated.", { id: processToastId });
      }
    } catch (requestError) {
      toast.error(requestError?.response?.data?.message || "Unable to process payroll.", { id: processToastId });
    } finally {
      setProcessingGeneratedPayroll(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!confirmAction?.record) {
      return;
    }

    const { type, record } = confirmAction;
    try {
      const result = type === "markPaid"
        ? await markPayrollPaid(record.id)
        : await archivePayrollRecord(record.id);

      setRecords((current) => current.map((item) => (item.id === result.record.id ? result.record : item)));
      toast.success(result.message || "Payroll updated.");
      setConfirmAction(null);
    } catch (requestError) {
      toast.error(requestError.response?.data?.message || "Unable to update payroll status.");
    }
  };

  return (
    <div className="w-full space-y-6">
      {loading ? <LoadingState /> : (
        <>
          <Card className="overflow-hidden border-slate-200/80 bg-white/95 shadow-sm">
            <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <CardTitle>{pageConfig.title} Registry</CardTitle>
                <CardDescription>
                  Search, filter, sort, and manage payroll records from the admin workspace.
                </CardDescription>
                {error ? <p className="m-0 mt-2 text-sm font-semibold text-rose-700">{error}</p> : null}
              </div>
              <div className="flex flex-wrap items-center justify-end gap-3">
                {pageConfig.showCreate ? (
                  <Button
                    variant="primary"
                    onClick={openGenerateModal}
                    className="min-h-[44px] rounded-xl px-4 text-sm"
                  >
                    Generate Payroll
                  </Button>
                ) : null}
                {pageConfig.showCreate ? (
                  <Button
                    variant="secondary"
                    icon={Plus}
                    onClick={openCreateModal}
                    className="h-11 w-11 rounded-xl border-slate-200 bg-white px-0 text-sm text-[#990000] hover:border-slate-300 hover:bg-slate-50"
                    aria-label="Manual Payroll"
                    title="Manual Payroll"
                  />
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                <InputField
                  label="Search Employee"
                  name="payrollSearch"
                  value={searchQuery}
                  onChange={(event) => {
                    setSearchQuery(event.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search employee"
                  icon={Search}
                />

                <div>
                  <label htmlFor="payrollStatusFilter" className="mb-2 block text-sm font-semibold text-slate-700">
                    Payroll Status
                  </label>
                  <select
                    id="payrollStatusFilter"
                    value={statusFilter}
                    onChange={(event) => {
                      setStatusFilter(event.target.value);
                      setCurrentPage(1);
                    }}
                    className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none"
                  >
                    <option value="">All statuses</option>
                    {(view === "archived" ? ["Archived"] : ["Draft", "Pending", "Paid"]).map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="payrollDivisionFilter" className="mb-2 block text-sm font-semibold text-slate-700">
                    Division
                  </label>
                  <select
                    id="payrollDivisionFilter"
                    value={divisionFilter}
                    onChange={(event) => {
                      setDivisionFilter(event.target.value);
                      setCurrentPage(1);
                    }}
                    className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none"
                  >
                    <option value="">All divisions</option>
                    {divisions.map((division) => (
                      <option key={division} value={division}>{division}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="payrollPeriodFilter" className="mb-2 block text-sm font-semibold text-slate-700">
                    Payroll Period
                  </label>
                  <select
                    id="payrollPeriodFilter"
                    value={periodFilter}
                    onChange={(event) => {
                      setPeriodFilter(event.target.value);
                      setCurrentPage(1);
                    }}
                    className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none"
                  >
                    <option value="">All periods</option>
                    {periodOptions.map((period) => (
                      <option key={period} value={period}>{period}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="payrollRowsPerPage" className="mb-2 block text-sm font-semibold text-slate-700">
                    Rows Per Page
                  </label>
                  <select
                    id="payrollRowsPerPage"
                    value={rowsPerPage}
                    onChange={(event) => {
                      setRowsPerPage(Number(event.target.value) || DEFAULT_ROWS_PER_PAGE);
                      setCurrentPage(1);
                    }}
                    className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none"
                  >
                    {[5, 8, 10, 15, 20].map((value) => (
                      <option key={value} value={value}>{value}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-slate-200">
                <Table
                  columns={columns}
                  data={paginatedRecords}
                  emptyMessage={(
                    <div className="py-10 text-center">
                      <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-500">
                        <Filter size={20} />
                      </div>
                      <p className="m-0 mt-3 text-sm font-semibold text-slate-700">No payroll records found</p>
                      <p className="m-0 mt-1 text-sm text-slate-500">
                        Generate payroll or adjust the filters.
                      </p>
                    </div>
                  )}
                  stickyHeader
                  className="max-h-[520px] overflow-y-auto"
                  tableClassName="min-w-[1460px]"
                />
              </div>

              {sortedRecords.length > 0 ? (
                <Pagination
                  currentPage={safeCurrentPage}
                  totalPages={totalPages}
                  onPageChange={setCurrentPage}
                />
              ) : null}
            </CardContent>
          </Card>
        </>
      )}

      <Modal
        open={generateModalOpen}
        title="Generate Payroll"
        onClose={() => closeGenerateModal()}
        maxWidth="max-w-3xl"
        panelClassName="rounded-[26px] border border-slate-200 bg-white shadow-[0_28px_72px_rgba(15,23,42,0.18)]"
        contentClassName="bg-white px-4 py-4 md:px-5 md:py-5"
        footerClassName="bg-white"
        footer={(
          <>
            <Button variant="ghost" onClick={() => closeGenerateModal()} disabled={processingGeneratedPayroll}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={handleProcessGeneratedPayroll}
              loading={processingGeneratedPayroll}
            >
              Process
            </Button>
          </>
        )}
      >
        <div className="space-y-4">
          <p className="m-0 text-sm leading-6 text-slate-600">
            Process monthly payroll for all active employees. The system will automatically calculate salaries based on attendance, overtime, deductions, and loans.
          </p>

          <div>
            <p className="mb-2 text-sm font-semibold text-slate-700">Pay Period</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {PAY_PERIOD_OPTIONS.map((period) => {
                const active = generatedPayroll.payPeriod === period;

                return (
                  <button
                    key={period}
                    type="button"
                    onClick={() => setGeneratedPayroll((current) => ({
                      ...current,
                      payPeriod: period,
                      ...getPayPeriodDateRange(period, current.startDate || current.endDate),
                    }))}
                    className={`min-h-[42px] rounded-xl border px-4 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-red-100 ${
                      active
                        ? "border-[#990000] bg-[#990000] text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    {period}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <InputField
              label="Pay Period Start"
              name="generatedPayrollStart"
              type="date"
              value={generatedPayroll.startDate}
              onChange={(event) => setGeneratedPayroll((current) => ({ ...current, startDate: event.target.value }))}
            />
            <InputField
              label="Pay Period End"
              name="generatedPayrollEnd"
              type="date"
              value={generatedPayroll.endDate}
              onChange={(event) => setGeneratedPayroll((current) => ({ ...current, endDate: event.target.value }))}
            />
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label htmlFor="generatedPayrollEmploymentType" className="mb-2 block text-sm font-semibold text-slate-700">
                Employment Type
              </label>
              <select
                id="generatedPayrollEmploymentType"
                value={generatedPayroll.employmentType}
                onChange={(event) => setGeneratedPayroll((current) => ({ ...current, employmentType: event.target.value }))}
                className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none transition focus:border-[#B21F1F] focus:ring-2 focus:ring-[#B21F1F]/10"
              >
                <option value="">All Types</option>
                {GENERATED_EMPLOYMENT_TYPE_OPTIONS.map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="generatedPayrollDivision" className="mb-2 block text-sm font-semibold text-slate-700">
                Division
              </label>
              <select
                id="generatedPayrollDivision"
                value={generatedPayroll.division}
                onChange={(event) => setGeneratedPayroll((current) => ({ ...current, division: event.target.value }))}
                className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none transition focus:border-[#B21F1F] focus:ring-2 focus:ring-[#B21F1F]/10"
              >
                <option value="">All Division</option>
                {employeeDivisionOptions.map((division) => (
                  <option key={division} value={division}>{division}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <InputField
              label=""
              name="generatedPayrollSearch"
              value={generatedPayroll.search}
              onChange={(event) => setGeneratedPayroll((current) => ({ ...current, search: event.target.value }))}
              placeholder="Search employees"
              icon={Search}
            />
          </div>

          <label className="flex items-center gap-2 border-b border-slate-200 pb-3 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={allGeneratedEmployeesSelected}
              onChange={handleToggleAllGeneratedEmployees}
              className="h-4 w-4 rounded border-slate-300 accent-[#B21F1F] focus:ring-[#B21F1F]/20"
            />
            <span>Select all</span>
          </label>

          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-50/50 p-3">
            <div className="max-h-[360px] space-y-3 overflow-y-auto pr-1">
              {filteredGeneratedEmployees.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-8 text-center text-sm text-slate-500">
                  No employees found for this filter.
                </div>
              ) : filteredGeneratedEmployees.map((employee) => {
                const isSelected = selectedGeneratedEmployeeIdSet.has(String(employee.employeeRecordId));

                return (
                  <GeneratedPayrollEmployeeCard
                    key={employee.employeeRecordId}
                    employee={employee}
                    selected={isSelected}
                    onToggle={handleToggleGeneratedEmployee}
                  />
                );
              })}
            </div>
          </div>

          <p className="m-0 text-sm text-slate-500">
            {numberFormatter.format(selectedGeneratedEmployeeIds.length)} selected
          </p>

          {selectedGeneratedEmployeeIds.length > 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <h3 className="m-0 text-sm font-bold text-slate-950">Payroll Preview</h3>
                  <p className="m-0 mt-1 text-xs text-slate-500">
                    Estimated deductions use the selected period and configured recurring deduction records.
                  </p>
                </div>
                {payrollPreviewLoading ? (
                  <span className="text-xs font-semibold text-slate-500">Calculating...</span>
                ) : null}
              </div>

              {payrollPreviewError ? (
                <p className="m-0 mt-3 text-xs font-semibold text-rose-700">{payrollPreviewError}</p>
              ) : null}

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {[
                  ["Gross", payrollPreviewTotals.grossPay],
                  ["Deductions", payrollPreviewTotals.totalDeduction],
                  ["Net Pay", payrollPreviewTotals.netPay],
                ].map(([label, amount]) => (
                  <div key={label} className="rounded-xl border border-slate-200 bg-white px-3 py-3">
                    <p className="m-0 text-xs font-semibold uppercase text-slate-500">{label}</p>
                    <strong className="mt-1 block text-sm text-slate-950">{formatCurrency(amount)}</strong>
                  </div>
                ))}
              </div>

              {payrollPreviewRecords.length > 0 ? (
                <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  {payrollPreviewRecords.slice(0, 5).map((record) => {
                    const deductionLabels = Array.isArray(record.deductionItems)
                      ? record.deductionItems
                        .filter((item) => parseAmount(item.amount) > 0)
                        .slice(0, 4)
                        .map((item) => `${item.name}: ${formatCurrency(item.amount)}`)
                      : [];

                    return (
                      <div key={record.employeeRecordId} className="grid gap-2 border-b border-slate-100 px-3 py-3 text-xs last:border-b-0 md:grid-cols-[minmax(0,1fr)_auto]">
                        <div className="min-w-0">
                          <p className="m-0 truncate font-semibold text-slate-900">{record.employeeName || "Employee"}</p>
                          <p className="m-0 mt-1 truncate text-slate-500">
                            {deductionLabels.length > 0 ? deductionLabels.join(" | ") : "No configured deductions found"}
                          </p>
                        </div>
                        <div className="text-left md:text-right">
                          <p className="m-0 font-semibold text-rose-700">{formatCurrency(record.totalDeduction)}</p>
                          <p className="m-0 mt-1 text-slate-500">Net {formatCurrency(record.netPay)}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : !payrollPreviewLoading && generatedPayroll.startDate && generatedPayroll.endDate ? (
                <p className="m-0 mt-3 text-xs text-slate-500">No preview rows available yet.</p>
              ) : null}

              {payrollPreviewRecords.length > 5 ? (
                <p className="m-0 mt-3 text-xs text-slate-500">
                  Showing 5 of {numberFormatter.format(payrollPreviewRecords.length)} preview rows.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={formOpen}
        title={editingRecord ? "Edit Payroll" : "Add Payroll"}
        onClose={closeFormModal}
        maxWidth="max-w-4xl"
        panelClassName="rounded-[28px] border border-slate-200 bg-white shadow-[0_28px_72px_rgba(15,23,42,0.18)]"
        contentClassName="bg-white px-5 py-5 md:px-6 md:py-6"
        footerClassName="bg-white"
        footer={(
          <>
            <Button variant="ghost" onClick={closeFormModal}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSave} loading={saving}>
              {editingRecord ? "Save Changes" : "Create Payroll"}
            </Button>
          </>
        )}
      >
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">Employee *</label>
              <EmployeeSearchSelect
                employeeOptions={employeeOptions}
                selectedEmployee={
                  employeeOptions.find((employee) => String(employee.employeeRecordId) === String(form.employeeRecordId))
                  || (form.employeeRecordId
                    ? {
                      employeeRecordId: form.employeeRecordId,
                      employeeId: form.employeeId,
                      employeeName: form.employeeName,
                      designation: form.designation,
                      division: form.division,
                      basicSalary: form.basicSalary,
                    }
                    : null)
                }
                onSelect={applyEmployeeSelection}
                placeholder="Select employee"
              />
            </div>
            <InputField
              label="Basic Salary"
              name="basicSalaryPreview"
              value={form.basicSalary ? formatCurrency(form.basicSalary) : formatCurrency(0)}
              readOnly
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,0.8fr)]">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">Pay Period *</label>
              <div className="flex flex-wrap gap-2">
                {PAY_PERIOD_OPTIONS.map((period) => {
                  const isSelected = form.payPeriod === period;

                  return (
                    <button
                      key={period}
                      type="button"
                      onClick={() => setForm((current) => ({ ...current, payPeriod: period }))}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                        isSelected
                          ? "border-[#B21F1F] bg-[#B21F1F] text-white shadow-sm"
                          : "border-slate-200 bg-white text-slate-600 hover:border-[#d9a3a3] hover:bg-[#fff5f5] hover:text-[#B21F1F]"
                      }`}
                    >
                      {period}
                    </button>
                  );
                })}
              </div>
            </div>
            <InputField
              label="Start"
              name="startDate"
              type="date"
              value={form.startDate}
              onChange={(event) => setForm((current) => ({ ...current, startDate: event.target.value }))}
            />
            <InputField
              label="End"
              name="endDate"
              type="date"
              value={form.endDate}
              onChange={(event) => setForm((current) => ({ ...current, endDate: event.target.value }))}
            />
          </div>

          <SectionCard title="Allowances">
            <div className="grid gap-4 md:grid-cols-2">
              <InputField
                label="PERA"
                name="pera"
                type="number"
                min="0"
                step="0.01"
                value={form.pera}
                readOnly
                inputClassName="cursor-not-allowed text-slate-500"
              />
              <InputField
                label="Approved Overtime Hours"
                name="overtimeHours"
                type="number"
                min="0"
                step="0.01"
                value={form.overtimeHours}
                readOnly
                inputClassName="cursor-not-allowed text-slate-500"
              />
              <InputField
                label="Overtime Rate"
                name="overtimeRate"
                type="number"
                min="0"
                step="0.01"
                value={form.overtimeRate}
                readOnly
                inputClassName="cursor-not-allowed text-slate-500"
              />
              <InputField
                label="Overtime Pay"
                name="overtimePay"
                type="number"
                min="0"
                step="0.01"
                value={form.overtimePay}
                readOnly
                inputClassName="cursor-not-allowed text-slate-500"
              />
              <InputField
                label="Travel Allowance"
                name="travelAllowance"
                type="number"
                min="0"
                step="0.01"
                value={form.travelAllowance}
                onChange={(event) => setForm((current) => ({ ...current, travelAllowance: event.target.value }))}
              />
              <InputField
                label="Salary Adjustment"
                name="salaryAdjustment"
                type="number"
                min="0"
                step="0.01"
                value={form.salaryAdjustment}
                onChange={(event) => setForm((current) => ({ ...current, salaryAdjustment: event.target.value }))}
              />
              <InputField
                label="Other Allowances"
                name="otherAllowances"
                type="number"
                min="0"
                step="0.01"
                value={form.otherAllowances}
                onChange={(event) => setForm((current) => ({ ...current, otherAllowances: event.target.value }))}
              />
            </div>
          </SectionCard>

          <SectionCard title="Attendance Deductions">
            <div className="grid gap-4 md:grid-cols-2">
              <InputField
                label="Late Deduction"
                name="lateDeduction"
                type="number"
                min="0"
                step="0.01"
                value={form.lateDeduction}
                onChange={(event) => setForm((current) => ({ ...current, lateDeduction: event.target.value }))}
              />
              <InputField
                label="Absence Deduction"
                name="absenceDeduction"
                type="number"
                min="0"
                step="0.01"
                value={form.absenceDeduction}
                onChange={(event) => setForm((current) => ({ ...current, absenceDeduction: event.target.value }))}
              />
              <InputField
                label="Undertime Deduction"
                name="undertimeDeduction"
                type="number"
                min="0"
                step="0.01"
                value={form.undertimeDeduction}
                readOnly
                inputClassName="cursor-not-allowed text-slate-500"
              />
            </div>
          </SectionCard>

          <SectionCard title="Government Contributions">
            <div className="grid gap-4 md:grid-cols-2">
              <InputField
                label="Withholding Tax"
                name="withholdingTax"
                type="number"
                min="0"
                step="0.01"
                value={form.withholdingTax}
                readOnly
                inputClassName="cursor-not-allowed text-slate-500"
              />
              <InputField
                label="GSIS"
                name="gsis"
                type="number"
                min="0"
                step="0.01"
                value={form.gsis}
                onChange={(event) => setForm((current) => ({ ...current, gsis: event.target.value }))}
              />
              <InputField
                label="PHIC"
                name="phic"
                type="number"
                min="0"
                step="0.01"
                value={form.phic}
                onChange={(event) => setForm((current) => ({ ...current, phic: event.target.value }))}
              />
              <InputField
                label="HDMF"
                name="hdmf"
                type="number"
                min="0"
                step="0.01"
                value={form.hdmf}
                onChange={(event) => setForm((current) => ({ ...current, hdmf: event.target.value }))}
              />
            </div>
          </SectionCard>

          <SectionCard title="Loan Deductions">
            <div className="grid gap-4 md:grid-cols-2">
              <InputField
                label="Manual Cash Advance Adjustment"
                name="manualCashAdvanceAdjustment"
                type="number"
                min="0"
                step="0.01"
                value={form.manualCashAdvanceAdjustment}
                onChange={(event) => setForm((current) => ({ ...current, manualCashAdvanceAdjustment: event.target.value }))}
              />
              <InputField
                label="Laptop Loan"
                name="laptopLoan"
                type="number"
                min="0"
                step="0.01"
                value={form.laptopLoan}
                onChange={(event) => setForm((current) => ({ ...current, laptopLoan: event.target.value }))}
              />
              <InputField
                label="Other Deductions"
                name="otherDeductions"
                type="number"
                min="0"
                step="0.01"
                value={form.otherDeductions}
                onChange={(event) => setForm((current) => ({ ...current, otherDeductions: event.target.value }))}
              />
            </div>
          </SectionCard>

          <SectionCard title="Bonus">
            <div className="grid gap-4 md:grid-cols-2">
              <InputField
                label="Bonus Amount"
                name="bonusAmount"
                type="number"
                min="0"
                step="0.01"
                value={form.bonusAmount}
                onChange={(event) => setForm((current) => ({ ...current, bonusAmount: event.target.value }))}
              />
            </div>
          </SectionCard>

          <SectionCard title="Summary">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-2">
              <SummaryRow label="Overtime Pay" value={formatCurrency(summary.overtimePay)} />
              <SummaryRow label="Undertime Deduction" value={formatCurrency(form.undertimeDeduction)} valueClassName="text-rose-600" />
              <SummaryRow label="Withholding Tax" value={formatCurrency(form.withholdingTax)} valueClassName="text-rose-600" />
              <SummaryRow label="Gross Pay" value={formatCurrency(summary.grossPay)} />
              <SummaryRow label="Total Deductions" value={formatCurrency(summary.totalDeduction)} valueClassName="text-rose-600" />
              <SummaryRow label="Net Pay" value={formatCurrency(summary.netPay)} strong />
            </div>
          </SectionCard>
        </div>
      </Modal>

      <Modal
        open={Boolean(viewRecord)}
        title="Payroll Summary"
        onClose={() => setViewRecord(null)}
        maxWidth="max-w-2xl"
        panelClassName="border border-slate-200 bg-white shadow-[0_32px_80px_rgba(15,23,42,0.18)]"
        footer={(
          <Button variant="primary" onClick={() => setViewRecord(null)}>
            Close
          </Button>
        )}
      >
        {viewRecord ? (
          <div className="space-y-4 text-sm text-slate-900">
            <div className="space-y-0.5 text-slate-700">
              <p className="m-0">Pay Period: {formatPayrollPeriodRange(viewRecord)}</p>
              <p className="m-0">Total Work Days: {getPayrollDayCount(viewRecord)}</p>
              <p className="m-0">Hourly Rate: {formatCurrency(viewRecord.hourlyRate)}</p>
              <p className="m-0">Total Overtime Hours: {formatPayrollHours(viewRecord.overtimeHours)} hours</p>
              <p className="m-0">Total Late Minutes: {formatPayrollMinutes(viewRecord.attendanceLateMinutes)} minutes</p>
              <p className="m-0">Total Undertime Minutes: {formatPayrollMinutes(viewRecord.attendanceUndertimeMinutes)} minutes</p>
              <p className="m-0">Absent Days: {viewRecord.absenceDays || 0}</p>
              {parseAmount(viewRecord.passSlipHours) > 0 ? (
                <p className="m-0">Total Pass Slip Hours: {formatPayrollHours(viewRecord.passSlipHours)} hours</p>
              ) : null}
            </div>

            <div className="border-t border-slate-200 pt-2">
              <h3 className="m-0 text-sm font-bold text-slate-950">Employee Information</h3>
              <dl className="mt-4 grid grid-cols-[140px_minmax(0,1fr)] gap-x-6 gap-y-2">
                <dt className="text-slate-500">Employee Name:</dt>
                <dd className="m-0 font-medium text-slate-950">{viewRecord.employeeName || "N/A"}</dd>
                <dt className="text-slate-500">Employee ID:</dt>
                <dd className="m-0 text-slate-950">{viewRecord.employeeId || "N/A"}</dd>
                <dt className="text-slate-500">Employment Type:</dt>
                <dd className="m-0 text-slate-950">{normalizeEmploymentTypeLabel(viewRecord.employmentType) || "N/A"}</dd>
                <dt className="text-slate-500">Payroll ID:</dt>
                <dd className="m-0 text-slate-950">{getPayrollIdLabel(viewRecord)}</dd>
                <dt className="text-slate-500">Processed Date:</dt>
                <dd className="m-0 text-slate-950">{formatProcessedDate(viewRecord.payrollDate)}</dd>
              </dl>
            </div>

            <div className="grid gap-8 border-t border-slate-200 pt-3 md:grid-cols-2">
              <div>
                <h3 className="m-0 text-sm font-bold text-slate-950">Earnings</h3>
                <div className="mt-2 space-y-2">
                  {[
                    ["Basic Salary", viewRecord.basicSalary],
                    ["PERA", DEFAULT_PERA_AMOUNT],
                    ["Overtime Pay", viewRecord.overtimePay],
                  ].map(([label, amount]) => (
                    <div key={label} className="grid grid-cols-[1fr_auto] gap-4">
                      <span>{label}</span>
                      <span className="tabular-nums">{formatPayrollAmount(amount)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="m-0 text-sm font-bold text-slate-950">Deductions</h3>
                <div className="mt-2 space-y-2">
                  {[
                    ["GSIS", viewRecord.gsis],
                    ["HDMF", viewRecord.hdmf],
                    ["PHIC", viewRecord.phic],
                    ["Withholding Tax", viewRecord.withholdingTax],
                    ["Late Deductions", viewRecord.lateDeduction],
                    ["Undertime Deductions", viewRecord.undertimeDeduction],
                    ["Absent Deductions", viewRecord.absenceDeduction],
                    ["Other Deductions", getOtherDeductionTotal(viewRecord)],
                  ].map(([label, amount]) => (
                    <div key={label} className="grid grid-cols-[1fr_auto] gap-4">
                      <span>{label}</span>
                      <span className="tabular-nums">{formatPayrollAmount(amount)}</span>
                    </div>
                  ))}
                  {getCustomDeductionItems(viewRecord).map((item) => (
                    <div key={`${item.name}-${item.amount}`} className="grid grid-cols-[1fr_auto] gap-4">
                      <span>{item.name}</span>
                      <span className="tabular-nums">{formatPayrollAmount(item.amount)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t border-slate-200 py-4">
              <div className="flex items-center justify-between gap-4 font-bold">
                <span>Gross Pay</span>
                <span className="tabular-nums">{formatPayrollAmount(viewRecord.grossPay)}</span>
              </div>
              <div className="flex items-center justify-between gap-4 font-bold">
                <span>Total Deductions</span>
                <span className="tabular-nums">{formatPayrollAmount(viewRecord.totalDeduction)}</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-4 text-lg font-extrabold text-emerald-700">
              <span>NET PAY</span>
              <span className="tabular-nums">{formatPayrollAmount(viewRecord.netPay)}</span>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(confirmAction)}
        title={confirmAction?.type === "markPaid" ? "Mark Payroll as Paid" : "Archive Payroll"}
        onClose={() => setConfirmAction(null)}
        maxWidth="max-w-[520px]"
        footer={(
          <>
            <Button variant="ghost" onClick={() => setConfirmAction(null)}>
              Cancel
            </Button>
            <Button variant={confirmAction?.type === "markPaid" ? "primary" : "danger"} onClick={handleConfirmAction}>
              {confirmAction?.type === "markPaid" ? "Confirm Payment" : "Archive Record"}
            </Button>
          </>
        )}
      >
        <p className="m-0 text-sm leading-7 text-slate-600">
          {confirmAction?.type === "markPaid"
            ? "Once marked as paid, the payroll record becomes read-only and can no longer be edited."
            : "Archived payroll records remain viewable for audit purposes but are removed from the active payroll registry."}
        </p>
      </Modal>
    </div>
  );
}
