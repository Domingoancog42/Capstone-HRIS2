import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Archive, Eye, FileText, Pencil, Plus, X } from "lucide-react";
import { toast } from "react-hot-toast";
import Button from "../../../components/UI/button";
import Card, {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../../components/UI/card";
import InputField from "../../../components/UI/InputField";
import Modal from "../../../components/UI/modal";
import Table from "../../../components/UI/table";
import {
  archiveDivisionOpcr,
  createDivisionOpcrAssignment,
  getBackendAssetUrl,
  getDivisionOpcrAssignments,
  getEmployees,
  getOpcrTemplates,
  getSettings,
  getUsers,
  updateDivisionOpcrAssignment,
} from "../../../services/api";

const initialForm = {
  assignmentId: "",
  templateId: "",
  employeeId: "",
  division: "",
  period: "",
  semester: "",
  budget: "",
  remarks: "",
};

const HIDDEN_PREPARED_BY_VALUE = "N/A";
const TARGET_OPCR_ROLE_KEYS = new Set(["regionaldirector", "hrhead", "chief"]);
const selectClassName = "min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500";

function normalizeText(value) {
  return String(value || "").trim();
}

function uniqueTextValues(values) {
  const seen = new Set();

  return values
    .map((value) => normalizeText(value))
    .filter((value) => {
      const key = value.toLowerCase();

      if (!key || seen.has(key)) {
        return false;
      }

      seen.add(key);
      return true;
    });
}

function splitOfficeDivisions(value, knownDivisions = []) {
  const text = normalizeText(value);

  if (!text) {
    return [];
  }

  if (text.includes("\n")) {
    return uniqueTextValues(text.split(/\r?\n/));
  }

  const knownMatches = uniqueTextValues(knownDivisions)
    .map((division) => ({
      division,
      index: text.toLowerCase().indexOf(division.toLowerCase()),
    }))
    .filter((match) => match.index >= 0)
    .sort((left, right) => left.index - right.index || right.division.length - left.division.length);

  return knownMatches.length > 0 ? knownMatches.map((match) => match.division) : [text];
}

function sameText(left, right) {
  return normalizeText(left).toLowerCase() === normalizeText(right).toLowerCase();
}

function normalizeRoleKey(value) {
  const token = String(value || "").toLowerCase().replace(/[^a-z]/g, "");

  if (token === "regionaldir") {
    return "regionaldirector";
  }

  return token;
}

function deriveTemplatePeriod(template = {}) {
  const yearSemester = normalizeText(template.yearSemester);
  const yearMatch = yearSemester.match(/\b(?:19|20)\d{2}\b/);
  const semesterMatch = yearSemester.match(/\b(1st|2nd|first|second)\s+semester\b/i);
  const rawSemester = normalizeText(semesterMatch?.[0]);

  return {
    period: yearMatch?.[0] || "",
    semester: rawSemester
      .replace(/^first/i, "1st")
      .replace(/^second/i, "2nd"),
  };
}

function formatPeriod(record = {}) {
  return [record.period, record.semester].map(normalizeText).filter(Boolean).join(" / ") || "-";
}

function formatRating(value) {
  const rating = Number(value);
  return Number.isFinite(rating) ? rating.toFixed(2) : "-";
}

function formatSubmittedDate(value) {
  if (!value) {
    return "Not submitted";
  }

  const date = new Date(String(value).replace(" ", "T"));
  if (Number.isNaN(date.getTime())) {
    return "Not submitted";
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  }).format(date);
}

function employeeDisplayName(employee = {}) {
  return employee.fullName || `${employee.firstName || ""} ${employee.lastName || ""}`.trim();
}

const opcrFormCellStyle = {
  border: "2px solid #000",
  padding: 6,
  verticalAlign: "top",
  fontSize: 12,
  lineHeight: 1.35,
  color: "#111827",
};

const opcrFormHeaderCellStyle = {
  ...opcrFormCellStyle,
  textAlign: "center",
  fontWeight: "bold",
};

function OpcrFormModal({ record, onClose }) {
  if (!record) {
    return null;
  }

  const period = formatPeriod(record);
  const employeeName = record.employeeName || "Unknown employee";
  const bureau = "MINES AND GEOSCIENCES BUREAU REGIONAL OFFICE No. X";
  const output = record.output || record.templateName || "-";
  const successIndicator = record.successIndicator || "-";
  const finalRating = formatRating(record.finalRating || record.a4Rating);

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center p-4 sm:p-6" role="dialog" aria-modal="true">
      <button
        type="button"
        aria-label="Close OPCR form preview"
        className="absolute inset-0 bg-slate-950/55 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative z-10 max-h-[92vh] w-full max-w-7xl overflow-hidden rounded-[28px] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div>
            <h2 className="m-0 text-lg font-semibold text-slate-950">OPCR Form</h2>
            <p className="m-0 mt-1 text-sm text-slate-500">Centered overlay preview of the selected OPCR record.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
          >
            <X size={16} />
          </button>
        </div>

        <div className="max-h-[calc(92vh-74px)] overflow-y-auto bg-slate-100 px-3 py-4 sm:px-6">
          <div className="mx-auto w-full max-w-[1200px]">
            <div className="bg-white p-4 shadow-sm" style={{ minWidth: 1100, fontFamily: "Arial, Helvetica, sans-serif" }}>
              <div style={{ border: "2px solid #000" }}>
                <div style={{ borderBottom: "2px solid #000", padding: 8, textAlign: "center", fontSize: 14, fontWeight: "bold" }}>
                  OFFICE PERFORMANCE COMMITMENT AND REVIEW - MGB REGIONAL OFFICE
                </div>

                <div style={{ display: "flex", borderBottom: "2px solid #000" }}>
                  <div style={{ width: "70%", padding: 14, fontSize: 13, lineHeight: 1.6 }}>
                    I, <strong>{employeeName}</strong>, Head of the <strong>{bureau}</strong>, commit to deliver and agree to be rated
                    on the attainment of the following targets in accordance with the indicated measures for the period{" "}
                    <strong>{period}</strong>.
                  </div>
                  <div style={{ width: "30%", borderLeft: "2px solid #000", padding: 14, textAlign: "center" }}>
                    <div style={{ height: 48 }} />
                    <div style={{ borderTop: "1px solid #000", display: "inline-block", minWidth: 220, paddingTop: 4, fontWeight: "bold" }}>
                      {employeeName}
                    </div>
                    <div>Head of Office</div>
                    <div style={{ marginTop: 10 }}>Date: {formatSubmittedDate(record.submittedAt)}</div>
                  </div>
                </div>

                <div style={{ display: "flex", borderBottom: "2px solid #000" }}>
                  <div style={{ width: "70%", padding: 14, textAlign: "center" }}>
                    Approved by:<br /><br />
                    <strong style={{ textDecoration: "underline" }}>{record.approvedBy || "Regional Director"}</strong>
                    <br />
                    <span>Approving Official</span>
                  </div>
                  <div style={{ width: "30%", borderLeft: "2px solid #000", padding: 14 }}>
                    Date: {record.updatedAt ? formatSubmittedDate(record.updatedAt) : ""}
                  </div>
                </div>

                <div style={{ padding: 10 }}>
                  <div style={{ width: 260, border: "2px solid #000", padding: 8, fontSize: 12, float: "right", marginBottom: 12, display: "flex", gap: 8 }}>
                    <div style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", fontWeight: "bold" }}>RATING SCALE</div>
                    <div>
                      5 - Outstanding<br />
                      4 - Very Satisfactory<br />
                      3 - Satisfactory<br />
                      2 - Unsatisfactory<br />
                      1 - Poor
                    </div>
                  </div>

                  <table style={{ clear: "both", width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
                    <thead>
                      <tr>
                        <th style={{ ...opcrFormHeaderCellStyle, width: "10%" }} rowSpan={2}>OO/PAP</th>
                        <th style={opcrFormHeaderCellStyle} colSpan={2}>Success Indicators</th>
                        <th style={{ ...opcrFormHeaderCellStyle, width: "8%" }} rowSpan={2}>Allotted Budget<br />(MOOE Php '000)</th>
                        <th style={{ ...opcrFormHeaderCellStyle, width: "13%" }} rowSpan={2}>Divisions/Individuals Accountable</th>
                        <th style={{ ...opcrFormHeaderCellStyle, width: "14%" }} rowSpan={2}>Actual Accomp.</th>
                        <th style={opcrFormHeaderCellStyle} colSpan={4}>Rating</th>
                        <th style={{ ...opcrFormHeaderCellStyle, width: "11%" }} rowSpan={2}>Remarks</th>
                      </tr>
                      <tr>
                        <th style={opcrFormHeaderCellStyle}>FY</th>
                        <th style={opcrFormHeaderCellStyle}>Semester</th>
                        <th style={opcrFormHeaderCellStyle}>Q1</th>
                        <th style={opcrFormHeaderCellStyle}>Q2</th>
                        <th style={opcrFormHeaderCellStyle}>Q3</th>
                        <th style={opcrFormHeaderCellStyle}>Q4</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td style={{ ...opcrFormCellStyle, fontWeight: "bold", whiteSpace: "pre-wrap" }}>{output}</td>
                        <td style={{ ...opcrFormCellStyle, whiteSpace: "pre-wrap" }}>{successIndicator}</td>
                        <td style={{ ...opcrFormCellStyle, whiteSpace: "pre-wrap" }}>{successIndicator}</td>
                        <td style={{ ...opcrFormCellStyle, textAlign: "center" }}>{record.budget || ""}</td>
                        <td style={{ ...opcrFormCellStyle, textAlign: "center", whiteSpace: "pre-wrap" }}>{record.division || "-"}</td>
                        <td style={{ ...opcrFormCellStyle, whiteSpace: "pre-wrap" }}>{record.actualAccomplishment || "-"}</td>
                        <td style={{ ...opcrFormCellStyle, textAlign: "center" }}>{formatRating(record.q1Rating)}</td>
                        <td style={{ ...opcrFormCellStyle, textAlign: "center" }}>{formatRating(record.e2Rating)}</td>
                        <td style={{ ...opcrFormCellStyle, textAlign: "center" }}>{formatRating(record.t3Rating)}</td>
                        <td style={{ ...opcrFormCellStyle, textAlign: "center" }}>{formatRating(record.a4Rating)}</td>
                        <td style={{ ...opcrFormCellStyle, whiteSpace: "pre-wrap" }}>{record.remarks || "-"}</td>
                      </tr>
                      <tr>
                        <td colSpan={9} style={{ ...opcrFormCellStyle, fontWeight: "bold" }}>Final Average Rating</td>
                        <td style={{ ...opcrFormCellStyle, textAlign: "center", fontWeight: "bold" }}>{finalRating}</td>
                        <td style={opcrFormCellStyle} />
                      </tr>
                      <tr>
                        <td colSpan={9} style={{ ...opcrFormCellStyle, fontWeight: "bold" }}>Adjectival Rating</td>
                        <td colSpan={2} style={opcrFormCellStyle} />
                      </tr>
                    </tbody>
                  </table>

                  <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", marginTop: 10 }}>
                    <tbody>
                      <tr>
                        <td style={{ ...opcrFormCellStyle, textAlign: "center" }}>
                          Assessed by:<br /><br />
                          <strong>{employeeName}</strong><br />
                          <span>{record.division || "Head of Office"}</span>
                        </td>
                        <td style={{ ...opcrFormCellStyle, textAlign: "center" }}>
                          Reviewed by:<br /><br />
                          <strong>{record.approvedBy || ""}</strong><br />
                          <span>Approving Official</span>
                        </td>
                        <td style={{ ...opcrFormCellStyle, textAlign: "center" }}>
                          Final Rating:<br /><br />
                          <strong>{finalRating}</strong><br />
                          <span>{formatSubmittedDate(record.submittedAt)}</span>
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div style={{ fontSize: 11, marginTop: 8 }}>
                    Legend: 1 - Quantity &nbsp;&nbsp; 2 - Quality &nbsp;&nbsp; 3 - Timeliness &nbsp;&nbsp; 4 - Average
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-900 bg-white px-4 text-sm font-semibold text-slate-900 transition hover:bg-slate-100"
              >
                Close Form
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AssignOPCR() {
  const [assignments, setAssignments] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [users, setUsers] = useState([]);
  const [divisions, setDivisions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState("create");
  const [form, setForm] = useState(initialForm);
  const [viewTarget, setViewTarget] = useState(null);
  const [formViewTarget, setFormViewTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);

    try {
      const [templateResult, settingsResult, employeeResult, userResult, assignmentResult] = await Promise.all([
        getOpcrTemplates(),
        getSettings(),
        getEmployees(),
        getUsers(),
        getDivisionOpcrAssignments(),
      ]);

      setAssignments(Array.isArray(assignmentResult?.assignments) ? assignmentResult.assignments : []);
      setTemplates(Array.isArray(templateResult?.templates) ? templateResult.templates : []);
      setEmployees(Array.isArray(employeeResult?.employees) ? employeeResult.employees : []);
      setUsers(Array.isArray(userResult?.users) ? userResult.users : []);
      setDivisions(uniqueTextValues((settingsResult?.divisions || []).map((division) => division?.name)));
      setError("");
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to load Division OPCR records.";
      setAssignments([]);
      setTemplates([]);
      setEmployees([]);
      setUsers([]);
      setDivisions([]);
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const selectedTemplate = useMemo(
    () => templates.find((template) => String(template.templateId) === String(form.templateId)),
    [form.templateId, templates]
  );

  const userByEmail = useMemo(() => {
    const pairs = users
      .map((user) => [String(user.email || "").trim().toLowerCase(), user])
      .filter(([email]) => email);

    return new Map(pairs);
  }, [users]);

  const employeeOptions = useMemo(
    () =>
      employees
        .filter((employee) => String(employee.status || "Active").toLowerCase() !== "inactive")
        .map((employee) => {
          const emailKey = String(employee.email || "").trim().toLowerCase();
          const linkedUser = emailKey ? userByEmail.get(emailKey) : null;
          return {
            employeeRecordId: employee.id,
            employeeId: employee.employeeId,
            employeeName: employeeDisplayName(employee),
            division: employee.department || employee.division || "",
            role: linkedUser?.role || "",
            roleKey: normalizeRoleKey(linkedUser?.role),
          };
        })
        .filter((employee) => (
          employee.employeeRecordId
          && employee.employeeName
          && TARGET_OPCR_ROLE_KEYS.has(employee.roleKey)
        ))
        .sort((left, right) => left.employeeName.localeCompare(right.employeeName)),
    [employees, userByEmail]
  );

  const selectedEmployee = useMemo(
    () => employeeOptions.find((employee) => String(employee.employeeRecordId) === String(form.employeeId)) || null,
    [employeeOptions, form.employeeId]
  );

  const formDivisionOptions = useMemo(() => {
    const divisionSource = selectedTemplate
      ? splitOfficeDivisions(selectedTemplate.officeDivision || selectedTemplate.category, divisions)
      : divisions;
    const options = divisionSource.length > 0 ? divisionSource : divisions;

    return uniqueTextValues([...options, selectedEmployee?.division]);
  }, [divisions, selectedEmployee, selectedTemplate]);

  const verificationRecords = useMemo(
    () =>
      assignments
        .filter((record) => String(record.verificationFilePath || "").trim())
        .sort((left, right) => {
          const leftTime = new Date(String(left.submittedAt || "").replace(" ", "T")).getTime();
          const rightTime = new Date(String(right.submittedAt || "").replace(" ", "T")).getTime();
          return (Number.isFinite(rightTime) ? rightTime : 0) - (Number.isFinite(leftTime) ? leftTime : 0);
        }),
    [assignments]
  );

  const columns = [
    { key: "opcrNo", header: "OPCR No", render: (row) => row.opcrNo || "-" },
    { key: "employeeName", header: "Employee", render: (row) => row.employeeName || "-" },
    { key: "division", header: "Division", render: (row) => row.division || "-" },
    { key: "period", header: "Period", render: (row) => formatPeriod(row) },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
          String(row.submittedAt || "").trim()
            ? "bg-emerald-50 text-emerald-700"
            : "bg-amber-50 text-amber-700"
        }`}
        >
          {row.status || "Assigned"}
        </span>
      ),
    },
    { key: "approvedBy", header: "Approved By", render: (row) => row.approvedBy || "-" },
    {
      key: "finalRating",
      header: "Final Rating",
      render: (row) => formatRating(row.finalRating),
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
          <Button size="sm" variant="danger" icon={Archive} onClick={() => handleArchiveAssignment(row)} disabled={saving}>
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
  };

  const openFormViewModal = (record) => {
    setFormViewTarget(record);
  };

  const openEditModal = (record) => {
    setForm({
      assignmentId: record.assignmentId || "",
      templateId: record.templateId || "",
      employeeId: record.employeeRecordId || "",
      division: record.division || record.employeeDivision || "",
      period: record.period || "",
      semester: record.semester || "",
      budget: record.budget || "",
      remarks: record.remarks || "",
    });
    setModalMode("edit");
    setModalOpen(true);
  };

  const closeCreateModal = () => {
    if (saving) {
      return;
    }

    setModalOpen(false);
    setModalMode("create");
    setForm(initialForm);
  };

  const closeViewModal = () => {
    setViewTarget(null);
  };

  const closeFormViewModal = () => {
    setFormViewTarget(null);
  };

  const handleFieldChange = (field) => (event) => {
    setForm((current) => ({
      ...current,
      [field]: event.target.value,
    }));
  };

  const handleTemplateChange = (event) => {
    const templateId = event.target.value;
    const nextTemplate = templates.find((template) => String(template.templateId) === String(templateId));
    const nextTemplateDivisions = nextTemplate
      ? splitOfficeDivisions(nextTemplate.officeDivision || nextTemplate.category, divisions)
      : [];
    const nextPeriod = deriveTemplatePeriod(nextTemplate);

    setForm((current) => ({
      ...current,
      templateId,
      division: nextTemplateDivisions.some((division) => sameText(division, current.division))
        ? current.division
        : nextTemplateDivisions.length === 1
          ? nextTemplateDivisions[0]
          : "",
      period: current.period || nextPeriod.period,
      semester: current.semester || nextPeriod.semester,
    }));
  };

  const handleEmployeeChange = (event) => {
    const employeeId = event.target.value;
    const employee = employeeOptions.find((option) => String(option.employeeRecordId) === String(employeeId));

    setForm((current) => ({
      ...current,
      employeeId,
      division: employee?.division || current.division,
    }));
  };

  const handleSaveDivisionOpcr = async () => {
    if (!form.templateId || !form.employeeId || !form.division || !form.period || !form.semester) {
      toast.error("Please complete Select OPCR Template, Employee, Division, Period, and Semester.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        ...form,
        assignmentId: Number(form.assignmentId),
        employeeId: Number(form.employeeId),
        division: form.division || selectedEmployee?.division || "",
        preparedBy: HIDDEN_PREPARED_BY_VALUE,
      };
      const result = modalMode === "edit"
        ? await updateDivisionOpcrAssignment(payload)
        : await createDivisionOpcrAssignment(payload);
      toast.success(result.message || (modalMode === "edit" ? "Division OPCR updated." : "Division OPCR created."));
      setModalOpen(false);
      setModalMode("create");
      setForm(initialForm);
      await loadWorkspace();
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to create Division OPCR.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveAssignment = async (record) => {
    const confirmed = window.confirm(`Archive OPCR ${record.opcrNo || "record"}?`);
    if (!confirmed) {
      return;
    }

    setSaving(true);

    try {
      const result = await archiveDivisionOpcr(record.assignmentId);
      toast.success(result.message || "OPCR archived.");
      await loadWorkspace();
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to archive OPCR.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const openVerificationFile = (record) => {
    const url = getBackendAssetUrl(record.verificationFilePath);
    if (!url) {
      toast.error("Verification file is not available.");
      return;
    }

    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] xl:items-start">
      <Card className="min-w-0 w-full">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle>OPCR</CardTitle>
            <CardDescription>Prepare division OPCR assignment records from the admin workspace.</CardDescription>
            {error ? (
              <p className="m-0 mt-2 text-sm font-semibold text-rose-700">{error}</p>
            ) : null}
          </div>
          <Button icon={Plus} onClick={openCreateModal}>
            Create Division OPCR
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <Table
              columns={columns}
              data={assignments}
              rowKey="assignmentId"
              emptyMessage={loading ? "Loading Division OPCR records..." : "No division OPCR assignments found."}
              tableClassName="min-w-[1280px]"
            />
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
                      <tr key={record.assignmentId || `${record.employeeRecordId}-${index}`} className="transition hover:bg-slate-50">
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
        open={Boolean(viewTarget)}
        title="View Division OPCR"
        maxWidth="max-w-3xl"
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
              <h3 className="m-0 text-sm font-semibold text-slate-950">OPCR Information</h3>
              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-semibold uppercase text-slate-500">OPCR No</dt>
                  <dd className="m-0 mt-1 text-sm font-semibold text-slate-900">{viewTarget.opcrNo || "-"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase text-slate-500">Employee</dt>
                  <dd className="m-0 mt-1 text-sm text-slate-900">{viewTarget.employeeName || "-"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase text-slate-500">Division</dt>
                  <dd className="m-0 mt-1 text-sm text-slate-900">{viewTarget.division || "-"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase text-slate-500">Period</dt>
                  <dd className="m-0 mt-1 text-sm text-slate-900">{formatPeriod(viewTarget)}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase text-slate-500">Status</dt>
                  <dd className="m-0 mt-1 text-sm text-slate-900">{viewTarget.status || "Assigned"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold uppercase text-slate-500">Final Rating</dt>
                  <dd className="m-0 mt-1 text-sm font-semibold text-slate-900">{formatRating(viewTarget.finalRating)}</dd>
                </div>
              </dl>
            </div>

            <div className="grid gap-3">
              <div>
                <p className="m-0 text-xs font-semibold uppercase text-slate-500">Output</p>
                <p className="m-0 mt-1 whitespace-pre-wrap text-sm text-slate-900">{viewTarget.output || viewTarget.templateName || "-"}</p>
              </div>
              <div>
                <p className="m-0 text-xs font-semibold uppercase text-slate-500">Success Indicator</p>
                <p className="m-0 mt-1 whitespace-pre-wrap text-sm text-slate-900">{viewTarget.successIndicator || "-"}</p>
              </div>
              <div>
                <p className="m-0 text-xs font-semibold uppercase text-slate-500">Actual Accomplishment</p>
                <p className="m-0 mt-1 whitespace-pre-wrap text-sm text-slate-900">{viewTarget.actualAccomplishment || "-"}</p>
              </div>
              <div>
                <p className="m-0 text-xs font-semibold uppercase text-slate-500">Remarks</p>
                <p className="m-0 mt-1 whitespace-pre-wrap text-sm text-slate-900">{viewTarget.remarks || "-"}</p>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <OpcrFormModal record={formViewTarget} onClose={closeFormViewModal} />

      <Modal
        open={modalOpen}
        title={modalMode === "edit" ? "Edit Division OPCR" : "Create Division OPCR"}
        maxWidth="max-w-[720px]"
        onClose={closeCreateModal}
        footer={(
          <>
            <Button variant="secondary" onClick={closeCreateModal} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={handleSaveDivisionOpcr} loading={saving}>
              {modalMode === "edit" ? "Save Changes" : "Save Division OPCR"}
            </Button>
          </>
        )}
      >
        <div className="grid gap-4">
          <div>
            <label htmlFor="divisionOpcrTemplate" className="mb-2 block text-sm font-semibold text-slate-700">
              Select OPCR Template
            </label>
            <select
              id="divisionOpcrTemplate"
              value={form.templateId}
              onChange={handleTemplateChange}
              disabled={saving}
              className={selectClassName}
            >
              <option value="">Select OPCR Template</option>
              {templates.map((template) => (
                <option key={template.templateId} value={template.templateId}>
                  {template.templateName || "Untitled OPCR Template"}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="divisionOpcrEmployee" className="mb-2 block text-sm font-semibold text-slate-700">
              Select Employee
            </label>
            <select
              id="divisionOpcrEmployee"
              value={form.employeeId}
              onChange={handleEmployeeChange}
              disabled={saving || employeeOptions.length === 0}
              className={selectClassName}
            >
              <option value="">Select employee</option>
              {employeeOptions.map((employee) => (
                <option key={employee.employeeRecordId} value={employee.employeeRecordId}>
                  {employee.employeeName} - {employee.role || "OPCR"}
                </option>
              ))}
            </select>
            {employeeOptions.length === 0 ? (
              <p className="m-0 mt-2 text-xs font-semibold text-amber-700">
                No active Regional Director, HR Head, or Chief employee accounts found.
              </p>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="divisionOpcrDivision" className="mb-2 block text-sm font-semibold text-slate-700">
                Division
              </label>
              <select
                id="divisionOpcrDivision"
                value={form.division}
                onChange={handleFieldChange("division")}
                disabled={saving}
                className={selectClassName}
              >
                <option value="">Select division</option>
                {formDivisionOptions.map((division) => (
                  <option key={division} value={division}>
                    {division}
                  </option>
                ))}
              </select>
            </div>

            <InputField
              label="Period"
              name="divisionOpcrPeriod"
              value={form.period}
              onChange={handleFieldChange("period")}
              placeholder="e.g. 2026"
              disabled={saving}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="divisionOpcrSemester" className="mb-2 block text-sm font-semibold text-slate-700">
                Semester
              </label>
              <select
                id="divisionOpcrSemester"
                value={form.semester}
                onChange={handleFieldChange("semester")}
                disabled={saving}
                className={selectClassName}
              >
                <option value="">Select semester</option>
                <option value="1st Semester">1st Semester</option>
                <option value="2nd Semester">2nd Semester</option>
              </select>
            </div>

            <InputField
              label="Budget"
              name="divisionOpcrBudget"
              type="number"
              min="0"
              step="0.01"
              value={form.budget}
              onChange={handleFieldChange("budget")}
              placeholder="0.00"
              disabled={saving}
            />
          </div>

          <label>
            <span className="mb-2 block text-sm font-semibold text-slate-700">Remarks</span>
            <textarea
              value={form.remarks}
              onChange={handleFieldChange("remarks")}
              placeholder="Enter remarks"
              rows={4}
              disabled={saving}
              className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
            />
          </label>
        </div>
      </Modal>
    </>
  );
}
