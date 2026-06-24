import React, { useCallback, useEffect, useMemo, useState } from "react";
import Swal from "sweetalert2";
import { Search } from "lucide-react";
import { CERTIFICATE_BUILDER_PREFILL_KEY, CERTIFICATE_SAMPLE_EMPLOYEE_NAME } from "./CertificateBuilderWorkspace";
import {
  faCheck,
  faClockRotateLeft,
  faEye,
  faPen,
  faPrint,
} from "@fortawesome/free-solid-svg-icons";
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
import {
  generateLoyaltyCertificate,
  getLoyaltyAwardHistory,
  getLoyaltyAwards,
  submitLoyaltyAward,
} from "../../services/api";

const EMPTY_ARRAY = [];
const STATUS_OPTIONS = ["Not Eligible", "Upcoming", "Eligible", "Awarded"];

function formatDate(value) {
  if (!value) {
    return "N/A";
  }

  const date = new Date(String(value).replace(" ", "T"));
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  }).format(date);
}

function normalizeText(value) {
  return String(value || "").trim().toLowerCase();
}

function statusBadgeClasses(status = "") {
  const token = normalizeText(status);

  if (token === "awarded") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }

  if (token === "eligible") {
    return "border-blue-200 bg-blue-50 text-blue-700";
  }

  if (token === "upcoming") {
    return "border-amber-200 bg-amber-50 text-amber-800";
  }

  if (token === "pending approval") {
    return "border-violet-200 bg-violet-50 text-violet-700";
  }

  return "border-slate-200 bg-slate-50 text-slate-600";
}


function certificateHtml(certificate) {
  const certificateNumber = certificate.certificateNumber || "Preview";
  const awardedAt = formatDate(certificate.awardedAt || new Date().toISOString().slice(0, 10));

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${certificate.awardLevel || "Loyalty Award"} - ${certificate.employeeName || "Employee"}</title>
  <style>
    @page { size: landscape; margin: 18mm; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Georgia, "Times New Roman", serif; color: #111827; background: #f8fafc; }
    .certificate { min-height: 100vh; display: grid; place-items: center; padding: 28px; }
    .panel { width: 100%; max-width: 980px; min-height: 620px; border: 12px solid #990000; background: #fff; padding: 54px; text-align: center; outline: 2px solid #d4af37; outline-offset: -28px; }
    .agency { font: 700 14px Arial, sans-serif; letter-spacing: 0.18em; text-transform: uppercase; color: #475569; }
    h1 { margin: 30px 0 8px; font-size: 52px; letter-spacing: 0.04em; color: #990000; }
    .subtitle { margin: 0; font: 700 18px Arial, sans-serif; letter-spacing: 0.14em; text-transform: uppercase; color: #b45309; }
    .presented { margin: 52px 0 16px; font: 16px Arial, sans-serif; color: #475569; }
    .name { margin: 0; font-size: 42px; font-weight: 700; border-bottom: 2px solid #cbd5e1; display: inline-block; padding: 0 40px 10px; }
    .copy { max-width: 740px; margin: 28px auto 0; font-size: 20px; line-height: 1.65; }
    .meta { display: flex; justify-content: space-between; gap: 24px; margin-top: 58px; font: 13px Arial, sans-serif; color: #475569; }
    .signature { margin-top: 68px; display: flex; justify-content: center; }
    .signature div { width: 280px; border-top: 1px solid #334155; padding-top: 10px; font: 700 14px Arial, sans-serif; text-transform: uppercase; }
    @media print { body { background: #fff; } .certificate { padding: 0; } }
  </style>
</head>
<body>
  <main class="certificate">
    <section class="panel">
      <p class="agency">Mines and Geosciences Bureau Human Resource Information System</p>
      <h1>Certificate</h1>
      <p class="subtitle">${certificate.awardLevel || "Loyalty Award"}</p>
      <p class="presented">Presented to</p>
      <p class="name">${certificate.employeeName || "Employee"}</p>
      <p class="copy">In grateful recognition of ${certificate.milestoneYears || ""} years of dedicated government service and continued commitment to public service excellence.</p>
      <div class="signature"><div>Authorized Approver</div></div>
      <div class="meta">
        <span>Certificate No. ${certificateNumber}</span>
        <span>Date Granted: ${awardedAt}</span>
      </div>
    </section>
  </main>
</body>
</html>`;
}

function certificateFromRecord(record, certificate = {}) {
  return {
    certificateNumber: certificate.certificateNumber || record.certificateNumber || "",
    employeeName: certificate.employeeName || record.employeeName,
    employeeId: certificate.employeeId || record.employeeId,
    division: certificate.division || record.division,
    position: certificate.position || record.position,
    dateHired: certificate.dateHired || record.dateHired,
    milestoneYears: certificate.milestoneYears || record.milestoneYears,
    awardLevel: certificate.awardLevel || record.awardLevel,
    awardedAt: certificate.awardedAt || record.awardedAt || new Date().toISOString().slice(0, 10),
  };
}

function certificatePrefillFromRecord(record, certificate = {}) {
  const resolved = certificateFromRecord(record, certificate);

  return {
    layoutId: "loyalty-award",
    template: "loyalty-award",
    employeeName: CERTIFICATE_SAMPLE_EMPLOYEE_NAME,
    awardName: resolved.awardLevel,
    awardLevel: resolved.awardLevel,
    department: resolved.division,
    division: resolved.division,
    dateIssued: resolved.awardedAt,
    awardedAt: resolved.awardedAt,
    certificateNumber: resolved.certificateNumber,
  };
}

function loyaltyCertificateBuilderPath() {
  if (typeof window === "undefined") {
    return "/admin/rewards/certificates";
  }

  const pathname = window.location.pathname.toLowerCase();

  if (pathname.startsWith("/hrhead")) {
    return "/hrhead/rewards/certificates";
  }

  if (pathname.startsWith("/hrstaff")) {
    return "/hrstaff/rewards/certificates";
  }

  return "/admin/rewards/certificates";
}

function navigateToCertificateBuilder(onNavigate) {
  const path = loyaltyCertificateBuilderPath();

  if (typeof onNavigate === "function") {
    onNavigate(path);
    return;
  }

  if (typeof window !== "undefined") {
    window.history.pushState({}, "", path);
    window.dispatchEvent(new Event("popstate"));
  }
}

function openCertificatePrint(certificate) {
  const printWindow = window.open("", "_blank", "noopener,noreferrer,width=1100,height=780");
  if (!printWindow) {
    return;
  }

  printWindow.document.write(certificateHtml(certificate));
  printWindow.document.close();
  printWindow.focus();
  window.setTimeout(() => {
    printWindow.print();
  }, 300);
}

function sortRecords(records) {
  return [...records].sort((left, right) => {
    const leftMonths = Number(left.serviceTotalMonths) || 0;
    const rightMonths = Number(right.serviceTotalMonths) || 0;

    return rightMonths - leftMonths;
  });
}

export default function LoyaltyAwardsWorkspace({ onEditEmployee, onNavigate }) {
  const [records, setRecords] = useState(EMPTY_ARRAY);
  const [milestones, setMilestones] = useState(EMPTY_ARRAY);
  const [filters, setFilters] = useState({
    search: "",
    division: "",
    awardLevel: "",
    status: "",
  });
  const [loading, setLoading] = useState(true);
  const [actionKey, setActionKey] = useState("");
  const [error, setError] = useState("");
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [historyRecord, setHistoryRecord] = useState(null);
  const [historyRows, setHistoryRows] = useState(EMPTY_ARRAY);
  const [historyLoading, setHistoryLoading] = useState(false);

  const hydratePayload = useCallback((payload) => {
    if (Array.isArray(payload.records)) {
      setRecords(payload.records);
    }
    if (Array.isArray(payload.milestones)) {
      setMilestones(payload.milestones);
    }
  }, []);

  const loadAwards = useCallback(() => {
    setLoading(true);
    setError("");

    getLoyaltyAwards()
      .then(hydratePayload)
      .catch((requestError) => {
        setError(requestError.response?.data?.message || "Unable to load loyalty awards.");
      })
      .finally(() => setLoading(false));
  }, [hydratePayload]);

  useEffect(() => {
    loadAwards();
  }, [loadAwards]);

  const divisionOptions = useMemo(() => {
    const divisions = new Set();
    records.forEach((record) => {
      if (record.division) {
        divisions.add(record.division);
      }
    });
    return [...divisions].sort((left, right) => left.localeCompare(right));
  }, [records]);

  const awardLevelOptions = useMemo(() => (
    milestones.map((milestone) => `${milestone}-Year Loyalty Award`)
  ), [milestones]);

  const filteredRecords = useMemo(() => {
    const search = normalizeText(filters.search);
    const filtered = records.filter((record) => {
      if (search) {
        const haystack = normalizeText([
          record.employeeId,
          record.employeeName,
          record.division,
          record.awardLevel,
          record.status,
        ].join(" "));

        if (!haystack.includes(search)) {
          return false;
        }
      }

      if (filters.division && record.division !== filters.division) {
        return false;
      }

      if (filters.awardLevel && record.awardLevel !== filters.awardLevel) {
        return false;
      }

      if (filters.status && record.status !== filters.status) {
        return false;
      }

      return true;
    });

    return sortRecords(filtered);
  }, [filters, records]);

  const updateFilter = (name, value) => {
    setFilters((current) => ({ ...current, [name]: value }));
  };

  const refreshFromPayload = (payload) => {
    hydratePayload(payload);
    setError("");
  };

  const handleAward = async (record) => {
    const confirmation = await Swal.fire({
      title: "Mark as awarded?",
      text: `${record.employeeName} will be recorded as awarded for ${record.awardLevel}.`,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Award",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#990000",
      cancelButtonColor: "#64748b",
      reverseButtons: true,
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    setActionKey(`award-${record.awardId || record.employeeRecordId}`);
    setError("");

    try {
      const payload = await submitLoyaltyAward({
        employeeRecordId: record.employeeRecordId,
        milestoneYears: record.milestoneYears,
      });
      refreshFromPayload(payload);
      await Swal.fire("Awarded", payload.message || "Loyalty award recorded.", "success");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to record loyalty award.");
    } finally {
      setActionKey("");
    }
  };

  const certificateForRecord = async (record) => {
    if (!record.awardId) {
      return certificateFromRecord(record);
    }

    const payload = await generateLoyaltyCertificate(record.awardId);
    if (payload.records) {
      refreshFromPayload(payload);
    }

    return certificateFromRecord(record, payload.certificate || {});
  };

  const handlePrintCertificate = async (record) => {
    setActionKey(`print-${record.awardId || record.employeeRecordId}`);
    setError("");

    try {
      const certificate = await certificateForRecord(record);
      openCertificatePrint(certificate);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to generate certificate details.");
    } finally {
      setActionKey("");
    }
  };

  const handleCreateCertificate = async (record) => {
    setActionKey(`certificate-${record.awardId || record.employeeRecordId}`);
    setError("");

    try {
      const certificate = await certificateForRecord(record);
      const prefill = certificatePrefillFromRecord(record, certificate);

      if (typeof window !== "undefined") {
        window.localStorage.setItem(CERTIFICATE_BUILDER_PREFILL_KEY, JSON.stringify(prefill));
      }

      navigateToCertificateBuilder(onNavigate);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to open certificate maker.");
    } finally {
      setActionKey("");
    }
  };

  const openHistory = async (record) => {
    setHistoryRecord(record);
    setHistoryRows(EMPTY_ARRAY);
    setHistoryLoading(true);

    try {
      const payload = await getLoyaltyAwardHistory(record.employeeRecordId);
      setHistoryRows(payload.history || EMPTY_ARRAY);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load loyalty award history.");
    } finally {
      setHistoryLoading(false);
    }
  };
  const renderActions = (record) => {
    const actionId = record.awardId || record.employeeRecordId;
    const isActionLoading = (name) => actionKey === `${name}-${actionId}`;

    return (
      <div className="flex flex-wrap items-center gap-2">
        <ActionIconButton
          label="View loyalty award"
          icon={faEye}
          tone="view"
          onClick={() => setSelectedRecord(record)}
        />

        {record.status === "Upcoming" ? (
          <ActionIconButton
            label="Edit employee"
            icon={faPen}
            tone="edit"
            onClick={() => onEditEmployee?.(record.employee)}
            disabled={!onEditEmployee}
          />
        ) : null}

        {record.status === "Eligible" ? (
          <ActionIconButton
            label={isActionLoading("award") ? "Awarding" : "Awarded"}
            icon={faCheck}
            tone="approve"
            onClick={() => handleAward(record)}
            disabled={isActionLoading("award")}
          />
        ) : null}

        {record.status === "Awarded" ? (
          <>
            <ActionIconButton
              label={isActionLoading("print") ? "Preparing certificate" : "Print certificate"}
              icon={faPrint}
              tone="print"
              onClick={() => handlePrintCertificate(record)}
              disabled={isActionLoading("print")}
            />
            <ActionIconButton
              label={isActionLoading("certificate") ? "Opening certificate maker" : "Create certificate"}
              icon={faPen}
              tone="edit"
              onClick={() => handleCreateCertificate(record)}
              disabled={isActionLoading("certificate")}
            />
            <ActionIconButton
              label="View history"
              icon={faClockRotateLeft}
              tone="review"
              onClick={() => openHistory(record)}
            />
          </>
        ) : null}
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <Card className="w-full">
        <CardHeader>
          <div>
            <CardTitle>Loyalty Awards</CardTitle>
            <CardDescription>
              Employee service milestones are calculated from Date Hired and award workflow records.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-[1.3fr_1fr_1fr_1fr] xl:items-end">
            <InputField
              label="Search Employee"
              name="loyaltySearch"
              value={filters.search}
              onChange={(event) => updateFilter("search", event.target.value)}
              placeholder="Search employee"
              icon={Search}
            />

            <div>
              <label htmlFor="loyaltyDivision" className="mb-2 block text-sm font-semibold text-slate-700">
                Division
              </label>
              <select
                id="loyaltyDivision"
                value={filters.division}
                onChange={(event) => updateFilter("division", event.target.value)}
                className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none"
              >
                <option value="">All divisions</option>
                {divisionOptions.map((division) => (
                  <option key={division} value={division}>{division}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="loyaltyAwardLevel" className="mb-2 block text-sm font-semibold text-slate-700">
                Award Level
              </label>
              <select
                id="loyaltyAwardLevel"
                value={filters.awardLevel}
                onChange={(event) => updateFilter("awardLevel", event.target.value)}
                className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none"
              >
                <option value="">All award levels</option>
                {awardLevelOptions.map((awardLevel) => (
                  <option key={awardLevel} value={awardLevel}>{awardLevel}</option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="loyaltyStatus" className="mb-2 block text-sm font-semibold text-slate-700">
                Status
              </label>
              <select
                id="loyaltyStatus"
                value={filters.status}
                onChange={(event) => updateFilter("status", event.target.value)}
                className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none"
              >
                <option value="">All statuses</option>
                {STATUS_OPTIONS.map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
            </div>

          </div>

          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
              {error}
            </div>
          ) : null}

          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1240px] border-collapse">
                <thead>
                  <tr>
                    {[
                      "Employee ID",
                      "Employee Name",
                      "Division",
                      "Date Hired",
                      "Years of Service",
                      "Next Milestone",
                      "Award Level",
                      "Status",
                      "Actions",
                    ].map((header) => (
                      <th key={header} className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-left align-middle text-xs font-extrabold uppercase tracking-[0.04em] text-slate-700">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="border-b border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
                        Loading loyalty awards...
                      </td>
                    </tr>
                  ) : filteredRecords.length > 0 ? (
                    filteredRecords.map((record) => (
                      <tr key={record.employeeRecordId} className="transition hover:bg-slate-50">
                        <td className="border-b border-slate-200 px-4 py-3.5 text-sm font-semibold text-slate-900">{record.employeeId}</td>
                        <td className="border-b border-slate-200 px-4 py-3.5 text-sm text-slate-700">{record.employeeName}</td>
                        <td className="border-b border-slate-200 px-4 py-3.5 text-sm text-slate-700">{record.division || "N/A"}</td>
                        <td className="border-b border-slate-200 px-4 py-3.5 text-sm text-slate-700">{formatDate(record.dateHired)}</td>
                        <td className="border-b border-slate-200 px-4 py-3.5 text-sm font-semibold text-slate-900">{record.yearsOfService}</td>
                        <td className="border-b border-slate-200 px-4 py-3.5 text-sm text-slate-700">{record.nextMilestone}</td>
                        <td className="border-b border-slate-200 px-4 py-3.5 text-sm text-slate-700">{record.awardLevel}</td>
                        <td className="border-b border-slate-200 px-4 py-3.5">
                          <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${statusBadgeClasses(record.status)}`}>
                            {record.status}
                          </span>
                        </td>
                        <td className="border-b border-slate-200 px-4 py-3.5">{renderActions(record)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={9} className="border-b border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
                        No loyalty award records found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </CardContent>
      </Card>

      <Modal
        open={Boolean(selectedRecord)}
        title="Loyalty Award Details"
        maxWidth="max-w-[720px]"
        onClose={() => setSelectedRecord(null)}
        footer={(
          <Button variant="secondary" onClick={() => setSelectedRecord(null)}>
            Close
          </Button>
        )}
      >
        {selectedRecord ? (
          <dl className="grid gap-4 sm:grid-cols-2">
            {[
              ["Employee ID", selectedRecord.employeeId],
              ["Employee Name", selectedRecord.employeeName],
              ["Division", selectedRecord.division],
              ["Date Hired", formatDate(selectedRecord.dateHired)],
              ["Years of Service", selectedRecord.yearsOfService],
              ["Next Milestone", selectedRecord.nextMilestone],
              ["Award Level", selectedRecord.awardLevel],
              ["Status", selectedRecord.status],
              ["Submitted At", formatDate(selectedRecord.submittedAt)],
              ["Approved At", formatDate(selectedRecord.approvedAt)],
              ["Awarded At", formatDate(selectedRecord.awardedAt)],
              ["Certificate No.", selectedRecord.certificateNumber || "N/A"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                <dt className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">{label}</dt>
                <dd className="m-0 mt-1 text-sm font-semibold text-slate-900">{value || "N/A"}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(historyRecord)}
        title="Loyalty Award History"
        maxWidth="max-w-[760px]"
        onClose={() => setHistoryRecord(null)}
        footer={(
          <Button variant="secondary" onClick={() => setHistoryRecord(null)}>
            Close
          </Button>
        )}
      >
        <div className="space-y-3">
          {historyRecord ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="m-0 text-sm font-semibold text-slate-900">{historyRecord.employeeName}</p>
              <p className="m-0 mt-1 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{historyRecord.employeeId}</p>
            </div>
          ) : null}

          {historyLoading ? (
            <div className="rounded-lg border border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
              Loading history...
            </div>
          ) : historyRows.length > 0 ? (
            historyRows.map((item) => (
              <div key={item.id} className="rounded-lg border border-slate-200 bg-white px-4 py-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="m-0 text-sm font-semibold text-slate-900">{item.summary || item.action}</p>
                    <p className="m-0 mt-1 text-xs text-slate-500">
                      {item.actorName || "System"} - {formatDate(item.createdAt)}
                    </p>
                  </div>
                  <span className="inline-flex w-fit rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-600">
                    {item.toStatus || item.action}
                  </span>
                </div>
              </div>
            ))
          ) : (
            <div className="rounded-lg border border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
              No history records found.
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
