import React, { useEffect, useMemo, useState } from "react";
import { Download, Eye, FileText, Search } from "lucide-react";
import { toast } from "react-hot-toast";
import Button from "../../components/UI/button";
import Card, {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/UI/card";
import { fetchPayslipData } from "../../services/payslipService";

const DEFAULT_PERA_AMOUNT = 2000;
const WORKING_DAYS_PER_MONTH = 22;
const DEFAULT_CONTRACT_DAYS = 12;

const moneyFormatter = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const contractDeductionLabels = [
  "Overpayment",
  "Late/UT",
  "Pass Slip",
  "Tax",
  "PhilHealth",
  "PhilHealth Differential",
  "Pag-IBIG",
  "MP2",
  "Pag-IBIG MPL",
  "MGB Coop Loan",
];

const regularDeductionLabels = [
  "GSIS",
  "PAG-IBIG",
  "PAG-IBIG MP2",
  "PHILHEALTH",
  "W-TAX",
  "GSIS CONSO LOAN",
  "GSIS POLICY LOAN",
  "GSIS EMERGENCY LOAN",
  "GSIS UOLI (1)",
  "GSIS UOLI (2)",
  "GSIS UOLI LOAN (1)",
  "GSIS UOLI LOAN (2)",
  "GSIS HOUSING LOAN",
  "GSIS EDUCATIONAL LOAN",
  "GSIS Computer Loan",
  "GSIS MPL",
  "GSIS GFAL",
  "PAG-IBIG HOUSING LOAN",
  "PAG-IBIG MPL",
  "LBP Salary Loan",
  "COLA DISALLOWANCE",
  "PRAISE DISALLOWANCE",
  "ENRP MOWEL",
  "UCPB SALARY LOAN",
  "MG BEA - 10",
];

function parseAmount(value) {
  const parsed = Number.parseFloat(String(value ?? "").replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatAmount(value) {
  return moneyFormatter.format(parseAmount(value));
}

function formatDate(value) {
  if (!value) {
    return "N/A";
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }

  return parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function normalizeEmploymentType(value) {
  const normalized = String(value ?? "").trim().toLowerCase();

  if (normalized === "jo" || normalized === "job order") {
    return "JO";
  }

  if (normalized === "contractual") {
    return "Contractual";
  }

  if (normalized === "regular") {
    return "Regular";
  }

  return "";
}

function normalizeEmployee(employee = {}) {
  const id = String(employee.id ?? employee.employeeRecordId ?? employee.employeeId ?? "").trim();
  const fullName = String(employee.fullName ?? employee.employeeName ?? "").trim();
  const paidPayrollId = String(employee.paidPayrollId ?? "").trim();
  const paidPayrollStatus = String(employee.paidPayrollStatus ?? "").trim();

  return {
    id,
    employeeId: String(employee.employeeId ?? "").trim(),
    fullName,
    department: String(employee.department ?? employee.division ?? "").trim(),
    position: String(employee.position ?? employee.designation ?? "").trim(),
    employmentType: normalizeEmploymentType(employee.employmentStatus ?? employee.employmentType),
    basicSalary: String(employee.basicSalary ?? "").trim(),
    salaryRate: String(employee.salaryRate ?? "").trim(),
    paidPayrollId,
    paidPayrollDate: String(employee.paidPayrollDate ?? "").trim(),
    paidPayrollStatus,
    paidGrossPay: String(employee.paidGrossPay ?? "").trim(),
    paidTotalDeduction: String(employee.paidTotalDeduction ?? "").trim(),
    paidNetPay: String(employee.paidNetPay ?? "").trim(),
    isPaid: paidPayrollId !== "" || paidPayrollStatus.toLowerCase() === "paid",
  };
}

function mergeEmployees(localEmployees, apiEmployees) {
  const employeeMap = new Map();

  [...localEmployees, ...apiEmployees].forEach((employee) => {
    const normalized = normalizeEmployee(employee);
    const key = normalized.id || normalized.employeeId || normalized.fullName;

    if (key) {
      employeeMap.set(key, {
        ...(employeeMap.get(key) || {}),
        ...normalized,
      });
    }
  });

  return Array.from(employeeMap.values()).sort((left, right) =>
    String(left.fullName || "").localeCompare(String(right.fullName || ""))
  );
}

function formatHalfMonthPeriod() {
  const now = new Date();
  const month = now.toLocaleString("en-US", { month: "long" });
  const year = now.getFullYear();
  const lastDay = new Date(year, now.getMonth() + 1, 0).getDate();

  return now.getDate() <= 15
    ? `${month} 1-15, ${year}`
    : `${month} 16-${lastDay}, ${year}`;
}

function formatMonthlyPeriod() {
  const now = new Date();
  const month = now.toLocaleString("en-US", { month: "long" });
  const year = now.getFullYear();
  const lastDay = new Date(year, now.getMonth() + 1, 0).getDate();

  return `${month} 1-${lastDay}, ${year}`;
}

function splitMonthlyPeriod() {
  const now = new Date();
  const month = now.toLocaleString("en-US", { month: "long" });
  const year = now.getFullYear();
  const lastDay = new Date(year, now.getMonth() + 1, 0).getDate();

  return {
    first: `${month} 1-15`,
    second: `${month} 16-${lastDay}`,
    year,
  };
}

function createContractDeductions() {
  return contractDeductionLabels.reduce((items, label) => ({
    ...items,
    [label]: "-",
  }), {});
}

function createRegularDeductions() {
  return regularDeductionLabels.map((label) => ({
    label,
    value: label === "MG BEA - 10" ? "250.00" : "0.00",
  }));
}

function buildContractPayslip(employee) {
  const salaryAmount = parseAmount(employee.basicSalary);
  const dailyRate = String(employee.salaryRate).toLowerCase().includes("daily")
    ? salaryAmount
    : salaryAmount / WORKING_DAYS_PER_MONTH;
  const safeDailyRate = dailyRate > 0 ? dailyRate : 0;
  const baseSalary = safeDailyRate * DEFAULT_CONTRACT_DAYS;
  const premiumRate = safeDailyRate * 0.2;
  const premiumTotal = premiumRate * DEFAULT_CONTRACT_DAYS;
  const computedGrossTotal = baseSalary + premiumTotal;
  const paidGrossPay = parseAmount(employee.paidGrossPay);
  const paidTotalDeduction = parseAmount(employee.paidTotalDeduction);
  const paidNetPay = parseAmount(employee.paidNetPay);
  const grossTotal = paidGrossPay > 0 ? paidGrossPay : computedGrossTotal;

  return {
    period: formatHalfMonthPeriod(),
    employeeName: employee.fullName || "Selected Employee",
    days: String(DEFAULT_CONTRACT_DAYS),
    dailyRate: formatAmount(safeDailyRate),
    baseSalary: formatAmount(baseSalary),
    premiumRate: formatAmount(premiumRate),
    premiumTotal: formatAmount(premiumTotal),
    additionalSalary: "0.00",
    additionalTotal: "-",
    grossTotal: formatAmount(grossTotal),
    totalDeductions: paidTotalDeduction > 0 ? formatAmount(paidTotalDeduction) : "-",
    netTotal: paidNetPay > 0 ? formatAmount(paidNetPay) : formatAmount(grossTotal),
    certifiedBy: "DULCE A. GUALBERTO",
    certifiedByTitle: "Administrative Officer IV / OIC, Finance Section",
  };
}

function buildRegularPayslip(employee, peraAmount) {
  const monthlySalary = parseAmount(employee.basicSalary);
  const pera = parseAmount(peraAmount || DEFAULT_PERA_AMOUNT);
  const paidGrossPay = parseAmount(employee.paidGrossPay);
  const paidTotalDeduction = parseAmount(employee.paidTotalDeduction);
  const paidNetPay = parseAmount(employee.paidNetPay);
  const grossTotal = paidGrossPay > 0 ? paidGrossPay : monthlySalary + pera;
  const period = splitMonthlyPeriod();
  const halfAmount = grossTotal / 2;

  return {
    period: formatMonthlyPeriod(),
    employeeNo: employee.employeeId || employee.id || "",
    employeeName: employee.fullName || "Selected Employee",
    monthlySalary: formatAmount(monthlySalary),
    acaPera: formatAmount(pera),
    grossTotal: formatAmount(grossTotal),
    totalDeductions: formatAmount(paidTotalDeduction),
    netTakeHome: paidNetPay > 0 ? formatAmount(paidNetPay) : formatAmount(grossTotal - paidTotalDeduction),
    period1Label: period.first,
    period1Amount: formatAmount(halfAmount),
    period2Label: period.second,
    period2Amount: formatAmount(halfAmount),
    certifiedBy: "",
    certifiedByTitle: "Administrative Officer IV/OIC, Finance Section",
  };
}

function buildPayslipDownloadHtml(employee, peraAmount) {
  const isRegular = employee.employmentType === "Regular";
  const title = isRegular ? "Regular Payslip" : "Job Order / Contractual Salary Slip";
  const rows = isRegular
    ? [
        ["Employee No.", employee.employeeId || employee.id || ""],
        ["Employee Name", employee.fullName || ""],
        ["Employment Type", employee.employmentType || ""],
        ["Division", employee.department || ""],
        ["Designation", employee.position || ""],
        ["Payroll Date", formatDate(employee.paidPayrollDate)],
        ["Monthly Salary", buildRegularPayslip(employee, peraAmount).monthlySalary],
        ["ACA/PERA", buildRegularPayslip(employee, peraAmount).acaPera],
        ["Gross Pay", formatAmount(employee.paidGrossPay)],
        ["Total Deductions", formatAmount(employee.paidTotalDeduction)],
        ["Net Take Home Pay", formatAmount(employee.paidNetPay)],
      ]
    : [
        ["Employee Name", employee.fullName || ""],
        ["Employment Type", employee.employmentType || ""],
        ["Division", employee.department || ""],
        ["Designation", employee.position || ""],
        ["Payroll Date", formatDate(employee.paidPayrollDate)],
        ["Daily/Basic Rate", formatAmount(employee.basicSalary)],
        ["Gross Pay", formatAmount(employee.paidGrossPay)],
        ["Total Deductions", formatAmount(employee.paidTotalDeduction)],
        ["Net Total", formatAmount(employee.paidNetPay)],
      ];

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(title)}</title>
    <style>
      body { font-family: Arial, sans-serif; color: #0f172a; margin: 32px; }
      .slip { max-width: 720px; margin: 0 auto; border: 1px solid #cbd5e1; padding: 28px; }
      h1 { text-align: center; font-size: 18px; margin: 0; text-transform: uppercase; }
      h2 { text-align: center; font-size: 15px; margin: 4px 0 24px; }
      table { width: 100%; border-collapse: collapse; margin-top: 20px; }
      td { border-bottom: 1px solid #e2e8f0; padding: 10px 8px; font-size: 13px; }
      td:first-child { color: #475569; font-weight: 700; width: 42%; }
      .net { font-weight: 700; color: #0f766e; }
      .footer { margin-top: 28px; text-align: center; font-size: 12px; color: #475569; }
    </style>
  </head>
  <body>
    <div class="slip">
      <h1>Mines and Geosciences Bureau</h1>
      <h2>Regional Office No. X - ${escapeHtml(title)}</h2>
      <table>
        <tbody>
          ${rows.map(([label, value]) => `
            <tr>
              <td>${escapeHtml(label)}</td>
              <td class="${String(label).toLowerCase().includes("net") ? "net" : ""}">${escapeHtml(value)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
      <div class="footer">Generated from the HRIS employee payslip workspace.</div>
    </div>
  </body>
</html>`;
}

function InlineSlipInput({ value, onChange, style }) {
  return (
    <input
      style={style}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function ContractualSalarySlip({ data, deductions, onDataChange, onDeductionChange }) {
  const inputStyle = (extra = {}) => ({
    border: "none",
    borderBottom: "1px solid #bbb",
    outline: "none",
    background: "transparent",
    fontFamily: "Arial, sans-serif",
    fontSize: "14px",
    ...extra,
  });

  const styles = {
    card: {
      fontFamily: "Arial, sans-serif",
      background: "#fff",
      width: "500px",
      maxWidth: "100%",
      margin: "0 auto",
      padding: "30px",
      boxShadow: "0 0 10px rgba(0,0,0,0.15)",
      boxSizing: "border-box",
    },
    header: { textAlign: "center", marginBottom: "20px", lineHeight: 1.2 },
    h1: { fontSize: "16px", margin: 0, textTransform: "uppercase" },
    h2: { fontSize: "14px", fontWeight: "bold", margin: "2px 0" },
    period: { fontSize: "12px", marginTop: "10px", textTransform: "uppercase" },
    empName: { fontSize: "16px", fontWeight: "bold", marginBottom: "15px" },
    calcTable: { width: "100%", borderCollapse: "collapse", fontSize: "14px" },
    td: { padding: "2px 0" },
    colQty: { width: "30%", textAlign: "right", paddingRight: "20px" },
    colOp: { width: "5%", textAlign: "center" },
    colVal: { width: "25%", textAlign: "right" },
    colEq: { width: "5%", textAlign: "center" },
    colTotal: { width: "35%", textAlign: "right" },
    dedSection: { marginTop: "10px", fontSize: "13px" },
    dedRow: { display: "flex", justifyContent: "space-between", padding: "1px 0 1px 40px", gap: "16px" },
    totalDed: { textAlign: "center", fontStyle: "italic", marginTop: "10px", paddingRight: "50px" },
    finalContainer: { marginTop: "20px", display: "flex", justifyContent: "flex-end", alignItems: "center" },
    totalLabel: { fontWeight: "bold", fontSize: "16px", marginRight: "40px" },
    totalAmount: {
      fontWeight: "bold",
      fontSize: "16px",
      borderTop: "1px solid black",
      borderBottom: "3px double black",
      padding: "2px 5px",
      minWidth: "100px",
      textAlign: "right",
    },
    footer: { marginTop: "30px", textAlign: "center" },
  };

  return (
    <div style={styles.card}>
      <div style={styles.header}>
        <h1 style={styles.h1}>Mines and Geosciences Bureau</h1>
        <h2 style={styles.h2}>Regional Office No. X</h2>
        <div style={styles.period}>
          Salary of Job Orders and Contractual for the<br />
          period{" "}
          <InlineSlipInput
            style={inputStyle({ fontSize: "12px", width: "180px", textAlign: "center" })}
            value={data.period}
            onChange={(value) => onDataChange("period", value)}
          />
        </div>
      </div>

      <div style={styles.empName}>
        <InlineSlipInput
          style={inputStyle({ fontSize: "16px", fontWeight: "bold", width: "100%" })}
          value={data.employeeName}
          onChange={(value) => onDataChange("employeeName", value)}
        />
      </div>

      <table style={styles.calcTable}>
        <tbody>
          <tr>
            <td style={{ ...styles.td, ...styles.colQty }}>
              <InlineSlipInput style={inputStyle({ width: "40px", textAlign: "right" })} value={data.days} onChange={(value) => onDataChange("days", value)} />
            </td>
            <td style={{ ...styles.td, ...styles.colOp }}>x</td>
            <td style={{ ...styles.td, ...styles.colVal }}>
              <InlineSlipInput style={inputStyle({ width: "80px", textAlign: "right" })} value={data.dailyRate} onChange={(value) => onDataChange("dailyRate", value)} />
            </td>
            <td style={{ ...styles.td, ...styles.colEq }}>=</td>
            <td style={{ ...styles.td, ...styles.colTotal }}>
              <InlineSlipInput style={inputStyle({ width: "90px", textAlign: "right" })} value={data.baseSalary} onChange={(value) => onDataChange("baseSalary", value)} />
            </td>
          </tr>
          <tr>
            <td style={styles.td}>
              Add: <span style={{ paddingLeft: "20px" }}>Premium (20%)</span>
            </td>
            <td style={{ ...styles.td, ...styles.colOp }}>+</td>
            <td style={{ ...styles.td, ...styles.colVal }}>
              <InlineSlipInput style={inputStyle({ width: "80px", textAlign: "right" })} value={data.premiumRate} onChange={(value) => onDataChange("premiumRate", value)} />
            </td>
            <td style={{ ...styles.td, ...styles.colEq }}>=</td>
            <td style={{ ...styles.td, ...styles.colTotal }}>
              <InlineSlipInput style={inputStyle({ width: "90px", textAlign: "right" })} value={data.premiumTotal} onChange={(value) => onDataChange("premiumTotal", value)} />
            </td>
          </tr>
          <tr>
            <td style={styles.td}>
              <span style={{ paddingLeft: "40px" }}>Additional Salary</span>
            </td>
            <td style={{ ...styles.td, ...styles.colOp }}>+</td>
            <td style={{ ...styles.td, ...styles.colVal }}>
              <InlineSlipInput style={inputStyle({ width: "80px", textAlign: "right" })} value={data.additionalSalary} onChange={(value) => onDataChange("additionalSalary", value)} />
            </td>
            <td style={{ ...styles.td, ...styles.colEq }}>=</td>
            <td style={{ ...styles.td, ...styles.colTotal }}>
              <InlineSlipInput style={inputStyle({ width: "90px", textAlign: "right" })} value={data.additionalTotal} onChange={(value) => onDataChange("additionalTotal", value)} />
            </td>
          </tr>
          <tr>
            <td colSpan={4} style={{ ...styles.td, borderTop: "1px solid black" }}></td>
            <td style={{ ...styles.td, ...styles.colTotal, borderTop: "1px solid black", fontWeight: "bold", paddingTop: "5px" }}>
              <InlineSlipInput style={inputStyle({ width: "90px", textAlign: "right", fontWeight: "bold" })} value={data.grossTotal} onChange={(value) => onDataChange("grossTotal", value)} />
            </td>
          </tr>
        </tbody>
      </table>

      <div style={styles.dedSection}>
        <div style={{ fontWeight: "bold" }}>Deductions:</div>
        {Object.entries(deductions).map(([label, value]) => (
          <div key={label} style={styles.dedRow}>
            <span>{label}</span>
            <InlineSlipInput
              style={inputStyle({ width: "80px", textAlign: "right", fontSize: "13px" })}
              value={value}
              onChange={(nextValue) => onDeductionChange(label, nextValue)}
            />
          </div>
        ))}
        <div style={styles.totalDed}>
          Total Deductions{" "}
          <InlineSlipInput
            style={inputStyle({ width: "80px", textAlign: "right", fontSize: "13px" })}
            value={data.totalDeductions}
            onChange={(value) => onDataChange("totalDeductions", value)}
          />
        </div>
      </div>

      <div style={styles.finalContainer}>
        <span style={styles.totalLabel}>Total</span>
        <span style={styles.totalAmount}>
          <InlineSlipInput
            style={inputStyle({ width: "100px", textAlign: "right", fontWeight: "bold", fontSize: "16px" })}
            value={data.netTotal}
            onChange={(value) => onDataChange("netTotal", value)}
          />
        </span>
      </div>

      <div style={styles.footer}>
        <div style={{ marginBottom: "8px" }}>CERTIFIED TRUE AND CORRECT</div>
        <InlineSlipInput
          style={inputStyle({ fontWeight: "bold", textTransform: "uppercase", textAlign: "center", fontSize: "14px", width: "260px" })}
          value={data.certifiedBy}
          onChange={(value) => onDataChange("certifiedBy", value)}
        />
        <br />
        <InlineSlipInput
          style={inputStyle({ fontSize: "14px", textAlign: "center", marginTop: "2px", width: "320px" })}
          value={data.certifiedByTitle}
          onChange={(value) => onDataChange("certifiedByTitle", value)}
        />
      </div>
    </div>
  );
}

function RegularPayslip({ data, deductions, onDataChange, onDeductionChange }) {
  const inputStyle = (extra = {}) => ({
    border: "none",
    outline: "none",
    background: "transparent",
    fontFamily: "Arial, sans-serif",
    fontSize: "11px",
    color: "#333",
    width: "100%",
    padding: 0,
    ...extra,
  });

  const styles = {
    container: {
      fontFamily: "Arial, sans-serif",
      fontSize: "11px",
      color: "#333",
      width: "270px",
      maxWidth: "100%",
      margin: "0 auto",
      border: "1px solid #ccc",
      background: "#f9f9f9",
      padding: "15px",
      boxSizing: "border-box",
    },
    header: {
      textAlign: "center",
      borderBottom: "2px solid #ccc",
      paddingBottom: "8px",
      marginBottom: "8px",
    },
    item: {
      display: "flex",
      justifyContent: "space-between",
      lineHeight: 1.4,
      gap: "8px",
    },
    itemLabel: { width: "60%" },
    itemValue: { textAlign: "right", width: "35%" },
    valueInput: inputStyle({ textAlign: "right", width: "100%" }),
  };

  return (
    <div style={styles.container}>
      <div style={styles.header}>
        <div>Mines and Geosciences Bureau, Regional Office No. X</div>
        <div style={{ fontWeight: "bold", fontSize: "13px", margin: "2px 0" }}>PAYSLIP</div>
        <div>
          For the period{" "}
          <InlineSlipInput style={inputStyle({ fontSize: "11px", width: "130px" })} value={data.period} onChange={(value) => onDataChange("period", value)} />
        </div>
      </div>

      <div style={{ fontWeight: "bold", display: "flex", gap: "4px" }}>
        <InlineSlipInput style={inputStyle({ width: "52px", fontWeight: "bold" })} value={data.employeeNo} onChange={(value) => onDataChange("employeeNo", value)} />
        <InlineSlipInput style={inputStyle({ fontWeight: "bold", flex: 1 })} value={data.employeeName} onChange={(value) => onDataChange("employeeName", value)} />
      </div>

      <div style={{ ...styles.item, marginTop: "10px" }}>
        <span style={styles.itemLabel}>MONTHLY SALARY</span>
        <span style={styles.itemValue}>
          <InlineSlipInput style={styles.valueInput} value={data.monthlySalary} onChange={(value) => onDataChange("monthlySalary", value)} />
        </span>
      </div>
      <div style={styles.item}>
        <span style={styles.itemLabel}>ACA/PERA</span>
        <span style={styles.itemValue}>
          <InlineSlipInput style={styles.valueInput} value={data.acaPera} onChange={(value) => onDataChange("acaPera", value)} />
        </span>
      </div>

      <div style={{ ...styles.item, borderTop: "1px solid #333", paddingTop: "2px", marginTop: "2px", fontWeight: "bold" }}>
        <span style={styles.itemLabel}></span>
        <span style={styles.itemValue}>
          <InlineSlipInput style={{ ...styles.valueInput, fontWeight: "bold", borderBottom: "none" }} value={data.grossTotal} onChange={(value) => onDataChange("grossTotal", value)} />
        </span>
      </div>

      <div style={{ marginTop: "10px" }}>
        <div style={{ fontWeight: "bold", marginBottom: "5px" }}>DEDUCTIONS:</div>
        {deductions.map((deduction, index) => (
          <div key={`${deduction.label}-${index}`} style={styles.item}>
            <span style={styles.itemLabel}>{deduction.label}</span>
            <span style={styles.itemValue}>
              <InlineSlipInput style={styles.valueInput} value={deduction.value} onChange={(value) => onDeductionChange(index, value)} />
            </span>
          </div>
        ))}
      </div>

      <div style={{ ...styles.item, borderTop: "1px solid #333", marginTop: "10px", paddingTop: "5px", fontWeight: "bold" }}>
        <span style={styles.itemLabel}>TOTAL DEDUCTIONS</span>
        <span style={styles.itemValue}>
          <InlineSlipInput style={{ ...styles.valueInput, fontWeight: "bold", borderBottom: "none" }} value={data.totalDeductions} onChange={(value) => onDataChange("totalDeductions", value)} />
        </span>
      </div>

      <div style={{ ...styles.item, borderTop: "1px solid #333", paddingTop: "5px", marginTop: "10px", fontSize: "13px" }}>
        <span style={{ ...styles.itemLabel, fontWeight: "bold" }}>NET TAKE HOME PAY</span>
        <span style={styles.itemValue}>
          <InlineSlipInput style={{ ...styles.valueInput, fontWeight: "bold", fontSize: "14px", borderBottom: "none" }} value={data.netTakeHome} onChange={(value) => onDataChange("netTakeHome", value)} />
        </span>
      </div>

      <div style={{ marginTop: "5px", paddingLeft: "20px" }}>
        <div style={styles.item}>
          <span style={styles.itemLabel}>
            <InlineSlipInput style={inputStyle({ width: "90px" })} value={data.period1Label} onChange={(value) => onDataChange("period1Label", value)} />
          </span>
          <span style={styles.itemValue}>
            <InlineSlipInput style={styles.valueInput} value={data.period1Amount} onChange={(value) => onDataChange("period1Amount", value)} />
          </span>
        </div>
        <div style={styles.item}>
          <span style={styles.itemLabel}>
            <InlineSlipInput style={inputStyle({ width: "90px" })} value={data.period2Label} onChange={(value) => onDataChange("period2Label", value)} />
          </span>
          <span style={styles.itemValue}>
            <InlineSlipInput style={styles.valueInput} value={data.period2Amount} onChange={(value) => onDataChange("period2Amount", value)} />
          </span>
        </div>
      </div>

      <div style={{ textAlign: "center", marginTop: "20px", textTransform: "uppercase", fontSize: "10px", letterSpacing: "0.5px" }}>
        CERTIFIED TRUE AND CORRECT
      </div>
      <div style={{ textAlign: "center", marginTop: "15px" }}>
        <InlineSlipInput
          style={inputStyle({ fontWeight: "bold", textTransform: "uppercase", textAlign: "center", fontSize: "11px", width: "200px" })}
          value={data.certifiedBy}
          onChange={(value) => onDataChange("certifiedBy", value)}
        />
        <br />
        <InlineSlipInput
          style={inputStyle({ textAlign: "center", marginTop: "3px", fontSize: "11px", width: "220px" })}
          value={data.certifiedByTitle}
          onChange={(value) => onDataChange("certifiedByTitle", value)}
        />
      </div>
    </div>
  );
}

export default function PayslipWorkspace({ employees = [], mode = "admin" }) {
  const isEmployeeMode = mode === "employee";
  const [apiEmployees, setApiEmployees] = useState([]);
  const [peraAmount, setPeraAmount] = useState(DEFAULT_PERA_AMOUNT);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [controls, setControls] = useState({
    employeeId: "",
    employmentType: "",
  });
  const [generatedSlip, setGeneratedSlip] = useState(null);
  const [viewedEmployee, setViewedEmployee] = useState(null);
  const [contractData, setContractData] = useState(() => buildContractPayslip({}));
  const [contractDeductions, setContractDeductions] = useState(() => createContractDeductions());
  const [regularData, setRegularData] = useState(() => buildRegularPayslip({}, DEFAULT_PERA_AMOUNT));
  const [regularDeductions, setRegularDeductions] = useState(() => createRegularDeductions());

  useEffect(() => {
    let active = true;

    const loadPayslipData = async () => {
      setLoading(true);
      try {
        const result = await fetchPayslipData();
        if (!active) {
          return;
        }

        setApiEmployees(Array.isArray(result.employees) ? result.employees : []);
        setPeraAmount(parseAmount(result.defaults?.pera || DEFAULT_PERA_AMOUNT));
        setError("");
      } catch (requestError) {
        if (active) {
          setError(requestError.response?.data?.message || "Unable to load payslip data.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadPayslipData();

    return () => {
      active = false;
    };
  }, []);

  const employeeOptions = useMemo(
    () => mergeEmployees(employees, apiEmployees),
    [apiEmployees, employees]
  );
  const paidEmployeeOptions = useMemo(
    () => employeeOptions.filter((employee) => employee.isPaid),
    [employeeOptions]
  );
  const payslipRows = useMemo(() => (
    (isEmployeeMode ? apiEmployees.map(normalizeEmployee) : paidEmployeeOptions)
      .filter((employee) => employee.isPaid)
      .sort((left, right) => String(right.paidPayrollDate || "").localeCompare(String(left.paidPayrollDate || "")))
  ), [apiEmployees, isEmployeeMode, paidEmployeeOptions]);

  const selectedEmployee = useMemo(
    () => paidEmployeeOptions.find((employee) => employee.id === controls.employeeId) || null,
    [controls.employeeId, paidEmployeeOptions]
  );
  const displayEmployee = viewedEmployee || selectedEmployee;
  const employmentTypeOptionsForSelection = useMemo(
    () => (selectedEmployee?.employmentType ? [selectedEmployee.employmentType] : []),
    [selectedEmployee?.employmentType]
  );

  const handleEmployeeChange = (event) => {
    const employeeId = event.target.value;
    const employee = paidEmployeeOptions.find((item) => item.id === employeeId);

    setControls((current) => ({
      ...current,
      employeeId,
      employmentType: employee?.employmentType || "",
    }));
    setViewedEmployee(null);
    setGeneratedSlip(null);
  };

  const handleEmploymentTypeChange = (event) => {
    setControls((current) => ({
      ...current,
      employmentType: event.target.value,
    }));
    setViewedEmployee(null);
    setGeneratedSlip(null);
  };

  const generatePayslipForEmployee = (employee) => {
    if (!employee) {
      toast.error("Select an employee first.");
      return false;
    }

    if (!employee.isPaid) {
      toast.error("Payslip can only be generated after payroll is marked as Paid.");
      return false;
    }

    if (!employee.employmentType) {
      toast.error("This employee has no supported employment status for payslip generation.");
      return false;
    }

    if (employee.employmentType === "Regular") {
      setRegularData(buildRegularPayslip(employee, peraAmount));
      setRegularDeductions(createRegularDeductions());
    } else {
      setContractData(buildContractPayslip(employee));
      setContractDeductions(createContractDeductions());
    }

    setViewedEmployee(employee);
    setGeneratedSlip({
      employeeId: employee.id,
      payrollId: employee.paidPayrollId,
      employmentType: employee.employmentType,
    });

    return true;
  };

  const handleGeneratePayslip = () => {
    generatePayslipForEmployee(selectedEmployee);
  };

  const handleViewPayslip = (employee) => {
    setControls({
      employeeId: employee.id,
      employmentType: employee.employmentType,
    });
    generatePayslipForEmployee(employee);
  };

  const handleDownloadPayslip = (employee) => {
    if (!employee?.isPaid) {
      toast.error("Payslip can only be downloaded after payroll is marked as Paid.");
      return;
    }

    const html = buildPayslipDownloadHtml(employee, peraAmount);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const link = document.createElement("a");
    const safeName = String(employee.fullName || employee.employeeId || "employee")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "employee";
    const payrollDate = String(employee.paidPayrollDate || "payslip").replace(/[^0-9-]/g, "");

    link.href = URL.createObjectURL(blob);
    link.download = `payslip-${safeName}-${payrollDate || employee.paidPayrollId || "record"}.html`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  const updateContractData = (field, value) => {
    setContractData((current) => ({ ...current, [field]: value }));
  };

  const updateContractDeduction = (label, value) => {
    setContractDeductions((current) => ({ ...current, [label]: value }));
  };

  const updateRegularData = (field, value) => {
    setRegularData((current) => ({ ...current, [field]: value }));
  };

  const updateRegularDeduction = (index, value) => {
    setRegularDeductions((current) =>
      current.map((deduction, deductionIndex) =>
        deductionIndex === index ? { ...deduction, value } : deduction
      )
    );
  };

  const showRegularPayslip = generatedSlip?.employmentType === "Regular";
  const canGenerate = Boolean(selectedEmployee?.isPaid && selectedEmployee?.employmentType);

  const renderPayslipRecordsCard = (title, description) => (
    <Card className="overflow-hidden border-slate-200/80 bg-white/95 shadow-sm">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          {description}
        </CardDescription>
        {error ? <p className="m-0 mt-2 text-sm font-semibold text-rose-700">{error}</p> : null}
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="min-w-[1540px] w-full border-collapse text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                {["#", "Payroll Date", "Employee ID", "Name", "Type", "Gross Pay", "Deduction", "Net Pay", "Status", "Actions"].map((header) => (
                  <th key={header} className="border-b border-slate-200 px-4 py-3 text-left font-bold">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 3 }).map((_, index) => (
                  <tr key={index} className="border-b border-slate-100">
                    <td colSpan={10} className="px-4 py-4">
                      <div className="h-5 animate-pulse rounded bg-slate-200" />
                    </td>
                  </tr>
                ))
              ) : payslipRows.length ? (
                payslipRows.map((employee, index) => (
                  <tr key={`${employee.paidPayrollId || employee.id}-${index}`} className="border-b border-slate-100 transition hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-600">{index + 1}</td>
                    <td className="px-4 py-3 text-slate-700">{formatDate(employee.paidPayrollDate)}</td>
                    <td className="px-4 py-3 text-slate-700">{employee.employeeId || "N/A"}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{employee.fullName || "Employee"}</td>
                    <td className="px-4 py-3 text-slate-700">{employee.employmentType || "N/A"}</td>
                    <td className="px-4 py-3 text-slate-700">PHP {formatAmount(employee.paidGrossPay)}</td>
                    <td className="px-4 py-3 text-slate-700">PHP {formatAmount(employee.paidTotalDeduction)}</td>
                    <td className="px-4 py-3 font-semibold text-emerald-700">PHP {formatAmount(employee.paidNetPay)}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                        {employee.paidPayrollStatus || "Paid"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={Eye}
                          onClick={() => handleViewPayslip(employee)}
                        >
                          View
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={Download}
                          onClick={() => handleDownloadPayslip(employee)}
                        >
                          Download
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={10} className="px-4 py-12 text-center">
                    <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-slate-100 text-slate-500">
                      <FileText size={22} />
                    </div>
                    <p className="m-0 mt-3 text-sm font-semibold text-slate-800">No paid payslip records found</p>
                    <p className="m-0 mt-1 text-sm text-slate-500">Payslips will appear after payroll is marked as paid.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      {isEmployeeMode
        ? renderPayslipRecordsCard(
            "My Payslip Records",
            "Available payslips from paid payroll records."
          )
        : null}

      {!isEmployeeMode ? (
      <Card className="overflow-hidden border-slate-200/80 bg-white/95 shadow-sm">
        <CardHeader>
          <CardTitle>Generate Payslip</CardTitle>
          <CardDescription>
            Select a paid employee, then generate the payslip form that matches their employment status.
          </CardDescription>
          {error ? <p className="m-0 mt-2 text-sm font-semibold text-rose-700">{error}</p> : null}
        </CardHeader>
        <CardContent className="space-y-5">
          {loading ? (
            <div className="grid gap-4 md:grid-cols-3">
              <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
              <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
              <div className="h-12 animate-pulse rounded-lg bg-slate-100" />
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(220px,0.8fr)_auto] lg:items-end">
              <div>
                <label htmlFor="payslipEmployee" className="mb-2 block text-sm font-semibold text-slate-700">
                  Select Employee
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                  <select
                    id="payslipEmployee"
                    value={controls.employeeId}
                    onChange={handleEmployeeChange}
                    className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white py-3 pl-10 pr-3.5 text-slate-900 outline-none transition focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
                  >
                    <option value="">Select employee</option>
                    {paidEmployeeOptions.length === 0 ? (
                      <option value="" disabled>No paid employees available</option>
                    ) : null}
                    {paidEmployeeOptions.map((employee) => (
                      <option key={employee.id || employee.employeeId} value={employee.id}>
                        {employee.fullName || employee.employeeId} {employee.employeeId ? `(${employee.employeeId})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="payslipEmploymentType" className="mb-2 block text-sm font-semibold text-slate-700">
                  Select Employment Type
                </label>
                <select
                  id="payslipEmploymentType"
                  value={controls.employmentType}
                  onChange={handleEmploymentTypeChange}
                  disabled={!selectedEmployee}
                  className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none transition focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
                >
                  <option value="">{selectedEmployee ? "No employment status" : "Select employee first"}</option>
                  {employmentTypeOptionsForSelection.map((type) => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </div>

              <Button
                icon={FileText}
                onClick={handleGeneratePayslip}
                disabled={!canGenerate}
                className="min-h-[46px] whitespace-nowrap px-5 text-sm"
              >
                Generate Payslip
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
      ) : null}

      {generatedSlip ? (
        <section className="rounded-2xl border border-slate-200 bg-slate-50 p-4 shadow-sm md:p-6">
          <div className="mb-4 flex flex-col gap-1 md:flex-row md:items-center md:justify-between">
            <div>
              <h3 className="m-0 text-base font-semibold text-slate-900">
                {showRegularPayslip ? "Regular Payslip Form" : "Job Order / Contractual Salary Slip"}
              </h3>
              <p className="m-0 mt-1 text-sm text-slate-500">
                {displayEmployee?.department || "Unassigned division"} {displayEmployee?.position ? `- ${displayEmployee.position}` : ""}
              </p>
            </div>
            <span className="inline-flex w-fit rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-700">
              {generatedSlip.employmentType}
            </span>
          </div>

          <div className="overflow-x-auto rounded-xl bg-white p-4">
            {showRegularPayslip ? (
              <RegularPayslip
                data={regularData}
                deductions={regularDeductions}
                onDataChange={updateRegularData}
                onDeductionChange={updateRegularDeduction}
              />
            ) : (
              <ContractualSalarySlip
                data={contractData}
                deductions={contractDeductions}
                onDataChange={updateContractData}
                onDeductionChange={updateContractDeduction}
              />
            )}
          </div>
        </section>
      ) : (
        <section className="grid min-h-[220px] place-items-center rounded-2xl border border-dashed border-slate-300 bg-white/80 p-8 text-center">
          <div>
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-teal-50 text-teal-700">
              <FileText size={22} />
            </div>
            <h3 className="m-0 mt-4 text-base font-semibold text-slate-900">No payslip generated yet</h3>
            <p className="m-0 mt-2 max-w-md text-sm leading-6 text-slate-500">
              {isEmployeeMode
                ? "Click View from the payslip records table to display the payslip form."
                : "Choose an employee and employment type to display the correct payslip form."}
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
