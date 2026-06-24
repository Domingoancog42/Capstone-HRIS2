import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Archive, Download, Eye, FileText, Pencil, Plus, Search, X } from "lucide-react";
import { toast } from "react-hot-toast";
import Button from "../../components/UI/button";
import Card, {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/UI/card";
import EmployeeSearchSelect from "../../components/leave/EmployeeSearchSelect";
import InputField from "../../components/UI/InputField";
import Modal from "../../components/UI/modal";
import Table from "../../components/UI/table";
import {
  API_BASE_URL,
  archiveEmployeeIpcr,
  createEmployeeIpcr,
  getBackendAssetUrl,
  getEmployeeIpcrRecords,
  getEmployees,
  getIpcrTemplates,
  updateEmployeeIpcr,
} from "../../services/api";

const initialForm = {
  ipcrId: "",
  employeeId: "",
  periodFrom: "",
  periodTo: "",
  templateId: "",
  output: "",
  successIndicator: "",
};

const IPCR_ROWS_PER_PAGE_OPTIONS = [10, 50, 100];
const DEFAULT_IPCR_ROWS_PER_PAGE = 10;

function splitIpcrRows(value) {
  const rows = String(value || "")
    .split(/\r?\n/)
    .map((row) => row.trim())
    .filter(Boolean);

  return rows.length > 0 ? rows : ["-"];
}

function buildIpcrKpiRows(record = {}) {
  const outputs = splitIpcrRows(record.output);
  const successIndicators = splitIpcrRows(record.successIndicator);
  const accomplishments = splitIpcrRows(record.actualAccomplishment);
  const remarks = splitIpcrRows(record.remarks);
  const rowCount = Math.max(outputs.length, successIndicators.length, accomplishments.length, remarks.length, 1);
  const qRating = formatIpcrScore(record.q1Rating);
  const eRating = formatIpcrScore(record.e2Rating);
  const tRating = formatIpcrScore(record.t3Rating);
  const aRating = formatIpcrScore(record.a4Rating || record.finalRating);

  return Array.from({ length: rowCount }, (_item, index) => ({
    output: outputs.length === 1 ? outputs[0] : outputs[index] || "-",
    successIndicator: successIndicators.length === 1 ? successIndicators[0] : successIndicators[index] || "-",
    accomplishment: accomplishments.length === 1 ? accomplishments[0] : accomplishments[index] || "-",
    q: qRating,
    e: eRating,
    t: tRating,
    a: aRating,
    remarks: remarks.length === 1 ? remarks[0] : remarks[index] || "-",
  }));
}

function formatDate(value) {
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

function formatSubmittedDate(value) {
  const normalizedValue = String(value || "").replace(" ", "T");
  return formatDate(normalizedValue);
}

function formatIpcrScore(value) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue.toFixed(2) : "-";
}

function hasSubmittedIpcr(record = {}) {
  return Boolean(String(record.submittedAt || "").trim());
}

function getIpcrStatus(record = {}) {
  return hasSubmittedIpcr(record) ? "Submitted" : "Assigned";
}

function getIpcrProgress(record = {}) {
  return hasSubmittedIpcr(record) ? "Completed" : "In Progress";
}

function getIpcrFinalRating(record = {}) {
  return formatIpcrScore(record.a4Rating || record.finalRating);
}

function getRecordDivision(record = {}) {
  return String(record.division || "Unassigned").trim() || "Unassigned";
}

function getVerificationDownloadUrl(record = {}) {
  if (!record.ipcrId) {
    return "";
  }

  const url = new URL(`${API_BASE_URL.replace(/\/+$/, "")}/employee_ipcr.php`, window.location.origin);
  url.searchParams.set("action", "downloadVerification");
  url.searchParams.set("ipcrId", String(record.ipcrId));
  return url.toString();
}

function isImageVerificationFile(value) {
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(String(value || ""));
}

function isPdfVerificationFile(value) {
  return /\.pdf$/i.test(String(value || ""));
}

const ipcrBorder = "1.5px solid #000";
const ipcrTableStyle = {
  width: "100%",
  minWidth: 1040,
  borderCollapse: "collapse",
  tableLayout: "fixed",
  fontFamily: "Arial, sans-serif",
  color: "#111827",
};
const ipcrCellStyle = (extra = {}) => ({
  border: ipcrBorder,
  padding: "5px 6px",
  verticalAlign: "top",
  fontSize: 11,
  lineHeight: 1.45,
  whiteSpace: "pre-wrap",
  wordBreak: "break-word",
  ...extra,
});
const ipcrHeaderStyle = (extra = {}) => ({
  ...ipcrCellStyle({
    background: "#b8d4f1",
    fontWeight: "bold",
    textAlign: "center",
    verticalAlign: "middle",
    whiteSpace: "normal",
    ...extra,
  }),
});

function getIpcrFinalAverage(rows, record = {}) {
  const averageValues = rows
    .map((row) => Number(row.a))
    .filter((value) => Number.isFinite(value));

  if (averageValues.length > 0) {
    return (averageValues.reduce((sum, value) => sum + value, 0) / averageValues.length).toFixed(2);
  }

  return formatIpcrScore(record.a4Rating || record.finalRating);
}

function formatIpcrFormPeriod(record = {}) {
  const from = record.periodFrom ? new Date(`${record.periodFrom}T00:00:00`) : null;
  const to = record.periodTo ? new Date(`${record.periodTo}T00:00:00`) : null;

  if (
    !from
    || !to
    || Number.isNaN(from.getTime())
    || Number.isNaN(to.getTime())
  ) {
    return `${formatDate(record.periodFrom)} - ${formatDate(record.periodTo)}`.toUpperCase();
  }

  const fromMonth = from.toLocaleString("en-US", { month: "long" }).toUpperCase();
  const toMonth = to.toLocaleString("en-US", { month: "long" }).toUpperCase();
  const fromYear = from.getFullYear();
  const toYear = to.getFullYear();

  if (fromYear === toYear) {
    return `${fromMonth} TO ${toMonth} ${toYear}`;
  }

  return `${fromMonth} ${fromYear} TO ${toMonth} ${toYear}`;
}

const ipcrFormInputStyle = (extra = {}) => ({
  border: "none",
  outline: "none",
  background: "transparent",
  width: "100%",
  padding: 0,
  resize: "none",
  fontFamily: "Arial, Helvetica, sans-serif",
  fontSize: 11,
  color: "#111827",
  ...extra,
});

function IpcrFormValue({ value, style = {} }) {
  return (
    <input
      readOnly
      value={value || ""}
      style={ipcrFormInputStyle(style)}
    />
  );
}

function IpcrFormText({ value, minHeight = 48, style = {} }) {
  return (
    <textarea
      readOnly
      value={value || ""}
      style={ipcrFormInputStyle({ minHeight, ...style })}
    />
  );
}

function IpcrFormPreview({ record, rows }) {
  const finalAverage = getIpcrFinalAverage(rows, record);
  const period = formatIpcrFormPeriod(record);
  const bureau = "MINES AND GEOSCIENCES BUREAU REGIONAL OFFICE NO. X";
  const scoreColumns = ["q", "e", "t", "a"];

  return (
    <div className="overflow-x-auto rounded-2xl bg-white p-4">
      <div style={{ width: 1400, margin: "0 auto", fontFamily: "Arial, Helvetica, sans-serif" }}>
        <table style={{ ...ipcrTableStyle, minWidth: 1400 }}>
          <tbody>
            <tr>
              <td colSpan={4} style={ipcrCellStyle({ textAlign: "center", fontWeight: "bold", fontSize: 14 })}>
                INDIVIDUAL PERFORMANCE COMMITMENT AND REVIEW (IPCR)
              </td>
            </tr>
            <tr>
              <td colSpan={3} style={ipcrCellStyle({ fontSize: 12, lineHeight: 1.55 })}>
                I,{" "}
                <span style={{ display: "inline-block", minWidth: 220, fontWeight: "bold", textDecoration: "underline" }}>
                  {record.employeeName || "Unknown employee"}
                </span>{" "}
                of the{" "}
                <span style={{ display: "inline-block", minWidth: 160, fontWeight: "bold", textDecoration: "underline" }}>
                  {record.division || "Unassigned"}
                </span>{" "}
                of the{" "}
                <span style={{ display: "inline-block", minWidth: 340, fontWeight: "bold", textDecoration: "underline" }}>
                  {bureau}
                </span>
                , commit to deliver and agree to be rated on the attainment of the following targets in accordance
                with the indicated measures for the period{" "}
                <span style={{ display: "inline-block", minWidth: 160, fontWeight: "bold", textDecoration: "underline" }}>
                  {period}
                </span>
                .
              </td>
              <td style={ipcrCellStyle({ textAlign: "center" })}>
                <div style={{ fontWeight: "bold", textDecoration: "underline" }}>
                  {record.employeeName || "Unknown employee"}
                </div>
                <div>Ratee</div>
                <div style={{ marginTop: 10 }}>Date: <span>{formatDate(record.periodFrom)}</span></div>
              </td>
            </tr>
            <tr>
              <td style={ipcrHeaderStyle({ background: "#d7a6cf" })}>Reviewed by:</td>
              <td style={ipcrHeaderStyle({ background: "#d7a6cf" })}>Date</td>
              <td style={ipcrHeaderStyle({ background: "#d7a6cf" })}>Approved by:</td>
              <td style={ipcrHeaderStyle({ background: "#d7a6cf" })}>Date</td>
            </tr>
            <tr>
              <td style={ipcrCellStyle({ textAlign: "center" })}>
                <IpcrFormValue value={record.reviewedBy || ""} style={{ textAlign: "center", fontWeight: "bold" }} />
                <IpcrFormValue value={record.reviewedByRole || ""} style={{ textAlign: "center", fontSize: 11 }} />
              </td>
              <td style={ipcrCellStyle({ textAlign: "center" })}>
                <IpcrFormValue value={record.reviewedDate || ""} style={{ textAlign: "center" }} />
              </td>
              <td style={ipcrCellStyle({ textAlign: "center" })}>
                <IpcrFormValue value={record.approvedBy || ""} style={{ textAlign: "center", fontWeight: "bold" }} />
                <IpcrFormValue value={record.approvedByRole || ""} style={{ textAlign: "center", fontSize: 11 }} />
              </td>
              <td style={ipcrCellStyle({ textAlign: "center" })}>
                <IpcrFormValue value={record.approvedDate || ""} style={{ textAlign: "center" }} />
              </td>
            </tr>
          </tbody>
        </table>

        <table style={{ ...ipcrTableStyle, minWidth: 1400, marginTop: 0 }}>
          <thead>
            <tr>
              <th style={ipcrHeaderStyle({ width: "15%" })}>OUTPUT</th>
              <th style={ipcrHeaderStyle({ width: "20%" })}>
                SUCCESS INDICATOR<br />(Target + Measure)
              </th>
              <th style={ipcrHeaderStyle({ width: "25%" })}>Actual Accomplishments</th>
              <th style={ipcrHeaderStyle({ width: "5%" })}>Q1</th>
              <th style={ipcrHeaderStyle({ width: "5%" })}>E2</th>
              <th style={ipcrHeaderStyle({ width: "5%" })}>T3</th>
              <th style={ipcrHeaderStyle({ width: "5%" })}>A4</th>
              <th style={ipcrHeaderStyle({ width: "15%" })}>Remarks</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={8} style={ipcrCellStyle({ background: "#e6e6e6", fontWeight: "bold" })}>
                PROGRAMS/OPERATIONS
              </td>
            </tr>
            {rows.map((row, index) => (
              <tr key={`ipcr-form-row-${index}`}>
                <td style={ipcrCellStyle({ fontSize: 10 })}>
                  <IpcrFormText value={row.output} style={{ fontSize: 10 }} />
                </td>
                <td style={ipcrCellStyle({ fontSize: 10 })}>
                  <IpcrFormText value={row.successIndicator} style={{ fontSize: 10 }} />
                </td>
                <td style={ipcrCellStyle({ fontSize: 10 })}>
                  <IpcrFormText value={row.accomplishment} style={{ fontSize: 10 }} />
                </td>
                {scoreColumns.map((field) => (
                  <td key={field} style={ipcrCellStyle({ textAlign: "center" })}>
                    <IpcrFormValue value={row[field]} style={{ textAlign: "center" }} />
                  </td>
                ))}
                <td style={ipcrCellStyle({ fontSize: 10 })}>
                  <IpcrFormText value={row.remarks} style={{ fontSize: 10 }} />
                </td>
              </tr>
            ))}
            <tr>
              <td style={ipcrCellStyle({ fontWeight: "bold" })}>Final Average Rating</td>
              <td style={ipcrCellStyle()} />
              <td style={ipcrCellStyle()} />
              <td style={ipcrCellStyle()} />
              <td style={ipcrCellStyle()} />
              <td style={ipcrCellStyle({ textAlign: "center", fontWeight: "bold" })}>{finalAverage}</td>
              <td style={ipcrCellStyle()} />
              <td style={ipcrCellStyle()} />
            </tr>
            <tr>
              <td colSpan={8} style={ipcrCellStyle({ background: "#e6e6e6", fontWeight: "bold" })}>
                Comments and Recommendations for Development Purposes
              </td>
            </tr>
            <tr>
              <td colSpan={8} style={ipcrCellStyle({ minHeight: 42 })}>
                <IpcrFormText value={record.comments || ""} minHeight={42} />
              </td>
            </tr>
          </tbody>
        </table>

        <table style={{ ...ipcrTableStyle, minWidth: 1400, marginTop: 0, fontSize: 12 }}>
          <thead>
            <tr>
              <th style={ipcrHeaderStyle({ width: "30%" })}>
                Discussed with:<br />(DATE)
              </th>
              <th style={ipcrHeaderStyle({ width: "10%" })}>Date</th>
              <th style={ipcrHeaderStyle({ width: "30%" })}>
                Assessed by:<br />(DATE)
              </th>
              <th style={ipcrHeaderStyle({ width: "10%" })}>Date</th>
              <th style={ipcrHeaderStyle({ width: "20%" })}>
                Final Rating by:<br />(DATE)
              </th>
              <th style={ipcrHeaderStyle({ width: "10%" })}>Date</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={ipcrCellStyle({ textAlign: "center" })}>
                <div style={{ marginTop: 25, fontWeight: "bold" }}>{record.employeeName || ""}</div>
                <div style={{ fontWeight: "bold" }}>{record.designation || ""}</div>
              </td>
              <td style={ipcrCellStyle()} />
              <td style={ipcrCellStyle({ textAlign: "center" })}>
                <div style={{ fontSize: 11, marginBottom: 10 }}>
                  I certify that I discussed my assessment of the performance with the employee.
                </div>
              </td>
              <td style={ipcrCellStyle()} />
              <td style={ipcrCellStyle({ textAlign: "center" })} />
              <td style={ipcrCellStyle()} />
            </tr>
          </tbody>
        </table>

        <div style={{ fontFamily: "Arial, Helvetica, sans-serif", fontSize: 11, marginTop: 5 }}>
          Legend: 1 - Quantity, 2 - Efficiency, 3 - Timeliness, 4 - Average
        </div>
      </div>
    </div>
  );
}

function VerificationViewerCard({ record, onClose }) {
  if (!record) {
    return null;
  }

  const previewUrl = getBackendAssetUrl(record.verificationFilePath);
  const downloadUrl = getVerificationDownloadUrl(record);
  const fileName = record.verificationFileName || "Uploaded verification file";
  const previewKey = previewUrl || fileName;
  const imagePreview = isImageVerificationFile(previewKey);
  const pdfPreview = isPdfVerificationFile(previewKey);

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 sm:p-6" role="dialog" aria-modal="true">
      <button
        type="button"
        aria-label="Close verification preview"
        className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-5xl overflow-hidden rounded-[28px] border border-white/20 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h3 className="m-0 text-lg font-semibold text-slate-950">Mode of Verification</h3>
            <p className="m-0 mt-1 text-sm font-semibold text-slate-700">{record.employeeName || "Unknown employee"}</p>
            <p className="m-0 mt-1 break-all text-sm text-slate-500">{fileName}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {downloadUrl ? (
              <a
                href={downloadUrl}
                download={fileName}
                className="inline-flex min-h-9 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
              >
                <Download size={14} />
                Download
              </a>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
              aria-label="Close verification preview"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="max-h-[78vh] overflow-auto bg-slate-100 p-4 sm:p-5">
          {imagePreview ? (
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-3">
              <img
                src={previewUrl}
                alt={fileName}
                className="max-h-[68vh] w-full rounded-2xl object-contain"
              />
            </div>
          ) : pdfPreview ? (
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white">
              <iframe
                src={previewUrl}
                title={fileName}
                className="h-[70vh] w-full border-0"
              />
            </div>
          ) : (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center">
              <p className="m-0 text-sm font-semibold text-slate-800">Preview is not available for this file type.</p>
              <p className="m-0 mt-2 text-sm text-slate-500">Download the file to review it.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function AssignIpcr() {
  const [records, setRecords] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [ipcrTemplates, setIpcrTemplates] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState("create");
  const [form, setForm] = useState(initialForm);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [viewTarget, setViewTarget] = useState(null);
  const [formViewTarget, setFormViewTarget] = useState(null);
  const [verificationViewTarget, setVerificationViewTarget] = useState(null);
  const [divisionFilter, setDivisionFilter] = useState("");
  const [dateFromFilter, setDateFromFilter] = useState("");
  const [dateToFilter, setDateToFilter] = useState("");
  const [rowsPerPage, setRowsPerPage] = useState(DEFAULT_IPCR_ROWS_PER_PAGE);
  const [currentPage, setCurrentPage] = useState(1);
  const [saving, setSaving] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const [employeeResult, ipcrResult, templateResult] = await Promise.all([
        getEmployees(),
        getEmployeeIpcrRecords(),
        getIpcrTemplates(),
      ]);

      setEmployees(Array.isArray(employeeResult?.employees) ? employeeResult.employees : []);
      setRecords(Array.isArray(ipcrResult?.records) ? ipcrResult.records : []);
      setIpcrTemplates(Array.isArray(templateResult?.templates) ? templateResult.templates : []);
      setError("");
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to load Employee IPCR records.";
      setError(message);
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const activeEmployees = useMemo(
    () => employees.filter((employee) => String(employee.status || "Active").toLowerCase() !== "inactive"),
    [employees]
  );

  const employeeOptions = useMemo(
    () =>
      activeEmployees
        .filter((employee) => employee.fullName || employee.firstName || employee.lastName)
        .map((employee) => ({
          employeeRecordId: employee.id,
          employeeId: employee.employeeId,
          employeeName: employee.fullName || `${employee.firstName || ""} ${employee.lastName || ""}`.trim(),
          division: employee.department || employee.division || "",
        }))
        .filter((employee) => employee.employeeRecordId && employee.employeeName)
        .sort((left, right) => left.employeeName.localeCompare(right.employeeName)),
    [activeEmployees]
  );

  const selectedEmployee = useMemo(
    () => employeeOptions.find((employee) => String(employee.employeeRecordId) === String(form.employeeId)) || null,
    [employeeOptions, form.employeeId]
  );

  const selectedIpcrTemplate = useMemo(
    () => ipcrTemplates.find((template) => String(template.templateId) === String(form.templateId)) || null,
    [form.templateId, ipcrTemplates]
  );

  const formViewKpiRows = useMemo(
    () => buildIpcrKpiRows(formViewTarget || {}),
    [formViewTarget]
  );

  const divisionOptions = useMemo(
    () =>
      Array.from(new Set(records.map((record) => getRecordDivision(record))))
        .filter(Boolean)
        .sort((left, right) => left.localeCompare(right)),
    [records]
  );

  const filteredRecords = useMemo(() => {
    const searchText = query.trim().toLowerCase();
    return records.filter((record) => {
      const matchesDivision = !divisionFilter || getRecordDivision(record) === divisionFilter;
      if (!matchesDivision) {
        return false;
      }

      const periodFrom = String(record.periodFrom || "");
      const periodTo = String(record.periodTo || "");
      const matchesDateFrom = !dateFromFilter || (periodFrom && periodFrom >= dateFromFilter);
      const matchesDateTo = !dateToFilter || (periodTo && periodTo <= dateToFilter);
      if (!matchesDateFrom || !matchesDateTo) {
        return false;
      }

      if (!searchText) {
        return true;
      }

      return [
        record.employeeName,
        record.employeeCode,
        record.division,
        record.output,
        record.successIndicator,
        record.periodFrom,
        record.periodTo,
      ].some((value) => String(value || "").toLowerCase().includes(searchText));
    });
  }, [dateFromFilter, dateToFilter, divisionFilter, query, records]);

  const totalPages = Math.max(1, Math.ceil(filteredRecords.length / rowsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRecords = useMemo(() => {
    const startIndex = (safePage - 1) * rowsPerPage;
    return filteredRecords.slice(startIndex, startIndex + rowsPerPage);
  }, [filteredRecords, rowsPerPage, safePage]);

  useEffect(() => {
    setCurrentPage((page) => Math.min(Math.max(1, page), totalPages));
  }, [totalPages]);

  const verificationRecords = useMemo(
    () =>
      records
        .filter((record) => String(record.verificationFilePath || "").trim())
        .sort((left, right) => {
          const leftTime = new Date(String(left.submittedAt || "").replace(" ", "T")).getTime();
          const rightTime = new Date(String(right.submittedAt || "").replace(" ", "T")).getTime();
          return (Number.isFinite(rightTime) ? rightTime : 0) - (Number.isFinite(leftTime) ? leftTime : 0);
        }),
    [records]
  );

  const columns = [
    {
      key: "rowNumber",
      header: "#",
      render: (_row, index) => (safePage - 1) * rowsPerPage + index + 1,
      cellClassName: "font-semibold text-slate-700",
    },
    {
      key: "name",
      header: "Name",
      render: (row) => (
        <div>
          <p className="m-0 font-semibold text-slate-900">{row.employeeName || "Unknown employee"}</p>
        </div>
      ),
    },
    { key: "division", header: "Division", render: (row) => row.division || "Unassigned" },
    {
      key: "period",
      header: "Period",
      render: (row) => `${formatDate(row.periodFrom)} - ${formatDate(row.periodTo)}`,
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
          hasSubmittedIpcr(row)
            ? "bg-emerald-50 text-emerald-700"
            : "bg-amber-50 text-amber-700"
        }`}
        >
          {getIpcrStatus(row)}
        </span>
      ),
    },
    {
      key: "progress",
      header: "Progress",
      render: (row) => getIpcrProgress(row),
    },
    {
      key: "finalRating",
      header: "Final Rating",
      render: (row) => getIpcrFinalRating(row),
      cellClassName: "font-semibold text-slate-900",
    },
    {
      key: "actions",
      header: "Actions",
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" icon={Eye} onClick={() => openViewModal(row)} disabled={saving}>
            View
          </Button>
          <Button size="sm" variant="secondary" icon={FileText} onClick={() => openFormViewModal(row)} disabled={saving}>
            View Form
          </Button>
          <Button size="sm" variant="secondary" icon={Pencil} onClick={() => openEditModal(row)} disabled={saving}>
            Edit
          </Button>
          <Button size="sm" variant="danger" icon={Archive} onClick={() => handleArchiveIpcr(row)} disabled={saving}>
            Archive
          </Button>
        </div>
      ),
    },
  ];

  const openCreateModal = () => {
    setForm(initialForm);
    setModalMode("create");
    setModalOpen(true);
  };

  const openViewModal = (record) => {
    setViewTarget(record);
    setViewModalOpen(true);
  };

  const openFormViewModal = (record) => {
    setFormViewTarget(record);
  };

  const openEditModal = (record) => {
    setForm({
      ipcrId: record.ipcrId || "",
      employeeId: record.employeeRecordId || "",
      periodFrom: record.periodFrom || "",
      periodTo: record.periodTo || "",
      templateId: "",
      output: record.output || "",
      successIndicator: record.successIndicator || "",
    });
    setModalMode("edit");
    setModalOpen(true);
  };

  const closeViewModal = () => {
    setViewModalOpen(false);
    setViewTarget(null);
  };

  const closeFormViewModal = () => {
    setFormViewTarget(null);
  };

  const closeModal = () => {
    if (saving) {
      return;
    }

    setModalOpen(false);
    setModalMode("create");
    setForm(initialForm);
  };

  const openVerificationFile = (record) => {
    const url = getBackendAssetUrl(record.verificationFilePath);
    if (!url) {
      toast.error("Verification file is not available.");
      return;
    }

    setVerificationViewTarget(record);
  };

  const handleFormChange = (field) => (event) => {
    setForm((current) => ({
      ...current,
      [field]: event.target.value,
    }));
  };

  const handleEmployeeChange = (employee) => {
    setForm((current) => ({
      ...current,
      employeeId: String(employee.employeeRecordId || ""),
    }));
  };

  const handleSaveIpcr = async () => {
    setSaving(true);

    try {
      if (modalMode === "create" && !selectedIpcrTemplate) {
        toast.error("Select an IPCR template.");
        return;
      }

      const payload = {
        ipcrId: Number(form.ipcrId),
        employeeId: Number(form.employeeId),
        periodFrom: form.periodFrom,
        periodTo: form.periodTo,
        output: modalMode === "create" ? selectedIpcrTemplate.output : form.output,
        successIndicator: modalMode === "create" ? selectedIpcrTemplate.successIndicator : form.successIndicator,
      };
      const result = modalMode === "edit"
        ? await updateEmployeeIpcr(payload)
        : await createEmployeeIpcr(payload);

      toast.success(result.message || (modalMode === "edit" ? "Employee IPCR updated." : "Employee IPCR created."));
      setModalOpen(false);
      setModalMode("create");
      setForm(initialForm);
      await loadWorkspace();
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to create Employee IPCR.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveIpcr = async (record) => {
    const confirmed = window.confirm(`Archive IPCR for ${record.employeeName || "this employee"}?`);
    if (!confirmed) {
      return;
    }

    setSaving(true);
    try {
      const result = await archiveEmployeeIpcr(record.ipcrId);
      toast.success(result.message || "Employee IPCR archived.");
      await loadWorkspace();
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to archive Employee IPCR.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] xl:items-start">
        <Card className="min-w-0 w-full">
          <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle>IPCR</CardTitle>
              <CardDescription>
                Create Employee IPCR records by employee, covered period, output, and success indicator.
              </CardDescription>
              {error ? (
                <p className="m-0 mt-2 text-sm font-semibold text-rose-700">{error}</p>
              ) : null}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Button icon={Plus} onClick={openCreateModal} disabled={Boolean(error)}>
                Create Employee IPCR
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-[minmax(260px,1fr)_170px_170px_220px_160px] 2xl:items-end">
              <InputField
                label="Search IPCR"
                name="ipcrSearch"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search name, employee ID, division, or period"
                icon={Search}
              />

              <InputField
                label="Date From"
                name="ipcrDateFromFilter"
                type="date"
                value={dateFromFilter}
                onChange={(event) => {
                  setDateFromFilter(event.target.value);
                  setCurrentPage(1);
                }}
              />

              <InputField
                label="Date To"
                name="ipcrDateToFilter"
                type="date"
                value={dateToFilter}
                onChange={(event) => {
                  setDateToFilter(event.target.value);
                  setCurrentPage(1);
                }}
              />

              <div className="w-full">
                <label htmlFor="ipcrDivisionFilter" className="mb-2 block text-sm font-semibold text-slate-700">
                  Division
                </label>
                <select
                  id="ipcrDivisionFilter"
                  value={divisionFilter}
                  onChange={(event) => {
                    setDivisionFilter(event.target.value);
                    setCurrentPage(1);
                  }}
                  className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none"
                >
                  <option value="">All divisions</option>
                  {divisionOptions.map((division) => (
                    <option key={division} value={division}>{division}</option>
                  ))}
                </select>
              </div>

              <div className="w-full">
                <label htmlFor="ipcrRowsPerPage" className="mb-2 block text-sm font-semibold text-slate-700">
                  Rows Per Page
                </label>
                <select
                  id="ipcrRowsPerPage"
                  value={rowsPerPage}
                  onChange={(event) => {
                    setRowsPerPage(Number(event.target.value) || DEFAULT_IPCR_ROWS_PER_PAGE);
                    setCurrentPage(1);
                  }}
                  className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none"
                >
                  {IPCR_ROWS_PER_PAGE_OPTIONS.map((value) => (
                    <option key={value} value={value}>{value}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-slate-200">
              <Table
                columns={columns}
                data={paginatedRecords}
                rowKey="ipcrId"
                emptyMessage={loading ? "Loading Employee IPCR records..." : "No Employee IPCR records found."}
                tableClassName="min-w-[1120px]"
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="m-0 text-sm text-slate-600">
                Showing {filteredRecords.length === 0 ? 0 : (safePage - 1) * rowsPerPage + 1}
                -{Math.min(safePage * rowsPerPage, filteredRecords.length)} of {filteredRecords.length}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={safePage === 1}
                  onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                >
                  Previous
                </Button>
                <span className="text-sm font-semibold text-slate-700">Page {safePage} of {totalPages}</span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={safePage === totalPages}
                  onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0 w-full xl:sticky xl:top-6">
          <CardHeader>
            <div>
              <CardTitle>Mode of Verification</CardTitle>
              <CardDescription>
                Submitted employee files.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-hidden rounded-xl border border-slate-200">
              {verificationRecords.length > 0 ? (
                <div className="max-h-[640px] overflow-y-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr>
                        <th className="border-b border-slate-200 bg-slate-50 px-3 py-3 text-left text-[0.72rem] font-extrabold uppercase text-slate-700">
                          Name
                        </th>
                        <th className="w-24 border-b border-slate-200 bg-slate-50 px-3 py-3 text-right text-[0.72rem] font-extrabold uppercase text-slate-700">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {verificationRecords.map((record, index) => (
                        <tr key={record.ipcrId || `${record.employeeRecordId}-${index}`} className="transition hover:bg-slate-50">
                          <td className="border-b border-slate-200 px-3 py-3 align-middle">
                            <p className="m-0 truncate text-sm font-semibold text-slate-900" title={record.employeeName || "Unknown employee"}>
                              {record.employeeName || "Unknown employee"}
                            </p>
                            <p className="m-0 mt-1 text-xs text-slate-500">
                              {formatSubmittedDate(record.submittedAt)}
                            </p>
                          </td>
                          <td className="border-b border-slate-200 px-3 py-3 text-right align-middle">
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={Eye}
                              className="min-w-[78px]"
                              onClick={() => openVerificationFile(record)}
                            >
                              View
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                  {loading ? "Loading verification files..." : "No uploaded verification files found."}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Modal
        open={modalOpen}
        title={modalMode === "edit" ? "Edit Employee IPCR" : "Create Employee IPCR"}
        maxWidth="max-w-[620px]"
        onClose={closeModal}
        footer={(
          <>
            <Button variant="secondary" onClick={closeModal} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={handleSaveIpcr} loading={saving}>
              {modalMode === "edit" ? "Save Changes" : "Create Employee IPCR"}
            </Button>
          </>
        )}
      >
        <div className="grid gap-4">
          <label>
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">Employee Name</span>
            <EmployeeSearchSelect
              employeeOptions={employeeOptions}
              selectedEmployee={selectedEmployee}
              onSelect={handleEmployeeChange}
              disabled={employeeOptions.length === 0}
            />
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              label="Period From"
              name="ipcrPeriodFrom"
              type="date"
              value={form.periodFrom}
              onChange={handleFormChange("periodFrom")}
            />
            <InputField
              label="Period To"
              name="ipcrPeriodTo"
              type="date"
              value={form.periodTo}
              onChange={handleFormChange("periodTo")}
            />
          </div>

          {modalMode === "create" ? (
            <div>
              <label htmlFor="ipcrTemplateSelect" className="mb-2 block text-sm font-semibold text-slate-700">
                IPCR Template
              </label>
              <select
                id="ipcrTemplateSelect"
                value={form.templateId}
                onChange={handleFormChange("templateId")}
                className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
              >
                <option value="">Select IPCR template</option>
                {ipcrTemplates.map((template) => (
                  <option key={template.templateId} value={template.templateId}>
                    {template.templateName || "Untitled template"}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={viewModalOpen}
        title="View Employee IPCR"
        maxWidth="max-w-6xl"
        contentClassName="bg-slate-100"
        onClose={closeViewModal}
        footer={(
          <Button variant="secondary" onClick={closeViewModal}>
            Close
          </Button>
        )}
      >
        {viewTarget ? (
          <div className="grid gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <h3 className="m-0 text-sm font-semibold text-slate-950">Employee Information</h3>
              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold uppercase text-slate-500">Name</dt>
                  <dd className="m-0 mt-1 text-sm font-semibold text-slate-900">{viewTarget.employeeName || "Unknown employee"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase text-slate-500">Division</dt>
                  <dd className="m-0 mt-1 text-sm text-slate-900">{viewTarget.division || "Unassigned"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase text-slate-500">Review Period</dt>
                  <dd className="m-0 mt-1 text-sm text-slate-900">
                    {formatDate(viewTarget.periodFrom)} - {formatDate(viewTarget.periodTo)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase text-slate-500">Status</dt>
                  <dd className="m-0 mt-1 text-sm text-slate-900">
                    {getIpcrStatus(viewTarget)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase text-slate-500">Progress</dt>
                  <dd className="m-0 mt-1 text-sm text-slate-900">{getIpcrProgress(viewTarget)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase text-slate-500">Final Rating</dt>
                  <dd className="m-0 mt-1 text-sm font-semibold text-slate-900">{getIpcrFinalRating(viewTarget)}</dd>
                </div>
              </dl>
            </div>

          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(formViewTarget)}
        title="IPCR Form"
        maxWidth="max-w-[96vw]"
        contentClassName="bg-slate-100"
        onClose={closeFormViewModal}
        footer={(
          <Button variant="secondary" onClick={closeFormViewModal}>
            Close
          </Button>
        )}
      >
        {formViewTarget ? (
          <IpcrFormPreview record={formViewTarget} rows={formViewKpiRows} />
        ) : null}
      </Modal>

      <VerificationViewerCard
        record={verificationViewTarget}
        onClose={() => setVerificationViewTarget(null)}
      />

    </>
  );
}
