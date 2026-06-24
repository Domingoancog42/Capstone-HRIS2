import React, { useCallback, useEffect, useState } from "react";
import { Archive, CheckCircle2, Eye, FileUp, Pencil } from "lucide-react";
import { toast } from "react-hot-toast";
import Button from "../../../components/UI/button";
import Card, {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../../components/UI/card";
import Modal from "../../../components/UI/modal";
import Table from "../../../components/UI/table";
import {
  archiveDivisionOpcr,
  getBackendAssetUrl,
  getDivisionOpcrAssignments,
  submitDivisionOpcr,
  updateDivisionOpcrProgress,
} from "../../../services/api";

const initialEditForm = {
  assignmentId: "",
  actualAccomplishment: "",
  remarks: "",
};

const initialSubmitForm = {
  assignmentId: "",
  actualAccomplishment: "",
  q1: "",
  e2: "",
  t3: "",
  remarks: "",
  verificationFile: null,
};

const scoreFields = [
  { key: "q1", recordKey: "q1Rating", label: "Q1" },
  { key: "e2", recordKey: "e2Rating", label: "E2" },
  { key: "t3", recordKey: "t3Rating", label: "T3" },
  { key: "a4", recordKey: "a4Rating", label: "A4" },
];

const selfRatingInputFields = scoreFields.filter((field) => field.key !== "a4");

function formatRating(value) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue.toFixed(2) : "-";
}

function formatPeriod(record = {}) {
  return [record.period, record.semester].filter(Boolean).join(" / ") || "-";
}

function isValidSelfRating(value) {
  const text = String(value || "").trim();
  if (text === "" || !/^\d(?:\.\d{0,2})?$/.test(text)) {
    return false;
  }

  const numericValue = Number(text);
  return Number.isFinite(numericValue) && numericValue >= 1 && numericValue <= 5;
}

function calculateA4Rating(form) {
  const ratings = selfRatingInputFields.map((field) => form[field.key]);
  if (!ratings.every(isValidSelfRating)) {
    return "";
  }

  const average = ratings.reduce((sum, value) => sum + Number(value), 0) / ratings.length;
  return average.toFixed(2);
}

export default function EmployeeOpcrWorkspace({
  title = "My OPCR",
  description = "View and update your OPCR accomplishments, remarks, and submissions.",
}) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [viewTarget, setViewTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState(initialEditForm);
  const [submitTarget, setSubmitTarget] = useState(null);
  const [submitForm, setSubmitForm] = useState(initialSubmitForm);
  const [saving, setSaving] = useState(false);

  const loadRecords = useCallback(async () => {
    setLoading(true);

    try {
      const result = await getDivisionOpcrAssignments({ scope: "mine" });
      setRecords(Array.isArray(result?.assignments) ? result.assignments : []);
      setError("");
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to load your OPCR records.";
      setRecords([]);
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  const openEditModal = (record) => {
    setEditTarget(record);
    setEditForm({
      assignmentId: record.assignmentId || "",
      actualAccomplishment: record.actualAccomplishment || "",
      remarks: record.remarks || "",
    });
  };

  const closeEditModal = () => {
    if (saving) {
      return;
    }

    setEditTarget(null);
    setEditForm(initialEditForm);
  };

  const openSubmitModal = (record) => {
    setSubmitTarget(record);
    setSubmitForm({
      assignmentId: record.assignmentId || "",
      actualAccomplishment: record.actualAccomplishment || "",
      q1: record.q1Rating || "",
      e2: record.e2Rating || "",
      t3: record.t3Rating || "",
      remarks: record.remarks || "",
      verificationFile: null,
    });
  };

  const closeSubmitModal = () => {
    if (saving) {
      return;
    }

    setSubmitTarget(null);
    setSubmitForm(initialSubmitForm);
  };

  const handleEditChange = (field) => (event) => {
    setEditForm((current) => ({
      ...current,
      [field]: event.target.value,
    }));
  };

  const handleSubmitFormChange = (field) => (event) => {
    setSubmitForm((current) => ({
      ...current,
      [field]: event.target.value,
    }));
  };

  const handleSubmitScoreChange = (field) => (event) => {
    const value = event.target.value;
    if (value !== "" && !isValidSelfRating(value)) {
      return;
    }

    setSubmitForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const handleVerificationFileChange = (event) => {
    const [file] = Array.from(event.target.files || []);

    if (file && file.size > 10 * 1024 * 1024) {
      toast.error("Mode of Verification file must be 10 MB or smaller.");
      event.target.value = "";
      return;
    }

    setSubmitForm((current) => ({
      ...current,
      verificationFile: file || null,
    }));
  };

  const handleSaveProgress = async () => {
    setSaving(true);

    try {
      const result = await updateDivisionOpcrProgress(editForm);
      toast.success(result.message || "OPCR updated.");
      setEditTarget(null);
      setEditForm(initialEditForm);
      await loadRecords();
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to update OPCR.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitOpcr = async () => {
    if (!String(submitForm.actualAccomplishment || "").trim()) {
      toast.error("Enter an actual accomplishment before submitting.");
      return;
    }

    const missingScore = selfRatingInputFields.find((field) => !String(submitForm[field.key] || "").trim());
    if (missingScore) {
      toast.error(`Enter a ${missingScore.label} rating from 1.00 to 5.00.`);
      return;
    }

    const invalidScore = selfRatingInputFields.find((field) => !isValidSelfRating(submitForm[field.key]));
    if (invalidScore) {
      toast.error(`Enter a valid ${invalidScore.label} rating from 1.00 to 5.00.`);
      return;
    }

    const a4Rating = calculateA4Rating(submitForm);

    setSaving(true);

    try {
      await submitDivisionOpcr({ ...submitForm, a4: a4Rating });
      toast.success("OPCR submitted.");
      setSubmitTarget(null);
      setSubmitForm(initialSubmitForm);
      await loadRecords();
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to submit OPCR.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async (record) => {
    const confirmed = window.confirm("Archive this OPCR record?");
    if (!confirmed) {
      return;
    }

    setSaving(true);

    try {
      const result = await archiveDivisionOpcr(record.assignmentId);
      toast.success(result.message || "OPCR archived.");
      await loadRecords();
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to archive OPCR.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: "opcrNo",
      header: "OPCR No",
      render: (row) => row.opcrNo || "-",
    },
    {
      key: "output",
      header: "Output",
      render: (row) => <span className="whitespace-pre-wrap">{row.output || row.templateName || "-"}</span>,
    },
    {
      key: "successIndicator",
      header: "Success Indicator",
      render: (row) => <span className="whitespace-pre-wrap">{row.successIndicator || "-"}</span>,
    },
    {
      key: "period",
      header: "Period",
      render: (row) => formatPeriod(row),
    },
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
    {
      key: "finalRating",
      header: "Final Rating",
      render: (row) => formatRating(row.finalRating),
      cellClassName: "font-semibold text-slate-900",
    },
    {
      key: "action",
      header: "Action",
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" icon={Eye} onClick={() => setViewTarget(row)} disabled={saving}>
            View
          </Button>
          <Button size="sm" variant="secondary" icon={Pencil} onClick={() => openEditModal(row)} disabled={saving}>
            Edit
          </Button>
          <Button size="sm" icon={CheckCircle2} onClick={() => openSubmitModal(row)} disabled={saving}>
            Submit
          </Button>
          <Button size="sm" variant="danger" icon={Archive} onClick={() => handleArchive(row)} disabled={saving}>
            Archive
          </Button>
        </div>
      ),
    },
  ];

  const calculatedA4Rating = calculateA4Rating(submitForm);

  return (
    <>
      <Card className="w-full">
        <CardHeader>
          <div>
            <CardTitle>{title}</CardTitle>
            <CardDescription>{description}</CardDescription>
            {error ? (
              <p className="m-0 mt-2 text-sm font-semibold text-rose-700">{error}</p>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <Table
              columns={columns}
              data={records}
              rowKey="assignmentId"
              emptyMessage={loading ? "Loading your OPCR records..." : "No OPCR records found."}
              tableClassName="min-w-[1180px]"
            />
          </div>
        </CardContent>
      </Card>

      <Modal
        open={Boolean(viewTarget)}
        title="View My OPCR"
        maxWidth="max-w-[720px]"
        onClose={() => setViewTarget(null)}
        footer={(
          <Button variant="secondary" onClick={() => setViewTarget(null)}>
            Close
          </Button>
        )}
      >
        {viewTarget ? (
          <div className="grid gap-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="m-0 text-sm font-semibold text-slate-900">{viewTarget.employeeName || "My OPCR"}</p>
              <p className="m-0 mt-1 text-xs text-slate-500">
                {viewTarget.opcrNo || "OPCR"} | {formatPeriod(viewTarget)} | Final Rating: {formatRating(viewTarget.finalRating)}
              </p>
            </div>

            <div className="grid gap-4">
              <div>
                <p className="m-0 text-xs font-semibold uppercase text-slate-500">Output</p>
                <p className="m-0 mt-1 whitespace-pre-wrap text-sm text-slate-900">{viewTarget.output || "-"}</p>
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
                <p className="m-0 text-xs font-semibold uppercase text-slate-500">Self Rating</p>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {scoreFields.map((field) => (
                    <div key={`view-${field.key}`} className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                      <p className="m-0 text-[11px] font-semibold uppercase text-slate-500">{field.label}</p>
                      <p className="m-0 mt-1 text-sm font-semibold text-slate-900">{formatRating(viewTarget[field.recordKey])}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <p className="m-0 text-xs font-semibold uppercase text-slate-500">Remarks</p>
                <p className="m-0 mt-1 whitespace-pre-wrap text-sm text-slate-900">{viewTarget.remarks || "-"}</p>
              </div>
              <div>
                <p className="m-0 text-xs font-semibold uppercase text-slate-500">Mode of Verification</p>
                {viewTarget.verificationFilePath ? (
                  <a
                    className="mt-1 inline-flex text-sm font-semibold text-teal-700 hover:text-teal-800"
                    href={getBackendAssetUrl(viewTarget.verificationFilePath)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {viewTarget.verificationFileName || "View uploaded file"}
                  </a>
                ) : (
                  <p className="m-0 mt-1 text-sm text-slate-900">-</p>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(submitTarget)}
        title="Submit My OPCR"
        maxWidth="max-w-[720px]"
        onClose={closeSubmitModal}
        footer={(
          <>
            <Button variant="secondary" onClick={closeSubmitModal} disabled={saving}>
              Cancel
            </Button>
            <Button icon={CheckCircle2} onClick={handleSubmitOpcr} loading={saving}>
              Submit
            </Button>
          </>
        )}
      >
        <div className="grid gap-4">
          {submitTarget ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="m-0 text-sm font-semibold text-slate-900">{submitTarget.output || submitTarget.templateName || "My OPCR"}</p>
              <p className="m-0 mt-1 text-xs text-slate-500">{submitTarget.successIndicator || "Success indicator"}</p>
            </div>
          ) : null}

          <label>
            <span className="mb-2 block text-sm font-semibold text-slate-700">Actual Accomplishment</span>
            <textarea
              value={submitForm.actualAccomplishment}
              onChange={handleSubmitFormChange("actualAccomplishment")}
              placeholder="Enter actual accomplishment"
              rows={4}
              className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
            />
          </label>

          <div>
            <span className="mb-2 block text-sm font-semibold text-slate-700">Self Rating</span>
            <div className="grid gap-3 sm:grid-cols-4">
              {selfRatingInputFields.map((field) => (
                <label key={`submit-score-${field.key}`}>
                  <span className="mb-1.5 block text-xs font-semibold uppercase text-slate-500">{field.label}</span>
                  <input
                    type="number"
                    min="1"
                    max="5"
                    step="0.01"
                    inputMode="decimal"
                    value={submitForm[field.key]}
                    onChange={handleSubmitScoreChange(field.key)}
                    placeholder="1.00-5.00"
                    className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
                  />
                </label>
              ))}
              <label>
                <span className="mb-1.5 block text-xs font-semibold uppercase text-slate-500">A4</span>
                <input
                  type="text"
                  value={calculatedA4Rating}
                  readOnly
                  placeholder="Auto"
                  className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3 font-semibold text-slate-900 outline-none placeholder:text-slate-400"
                />
              </label>
            </div>
          </div>

          <label>
            <span className="mb-2 block text-sm font-semibold text-slate-700">Remarks</span>
            <textarea
              value={submitForm.remarks}
              onChange={handleSubmitFormChange("remarks")}
              placeholder="Enter remarks"
              rows={3}
              className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
            />
          </label>

          <div>
            <span className="mb-2 block text-sm font-semibold text-slate-700">Mode of Verification / Optional</span>
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50">
                <FileUp size={15} />
                Upload File
                <input
                  type="file"
                  accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
                  className="hidden"
                  onChange={handleVerificationFileChange}
                />
              </label>
              <p className="m-0 mt-2 truncate text-xs text-slate-500">
                {submitForm.verificationFile?.name || submitTarget?.verificationFileName || "No file selected"}
              </p>
              <p className="m-0 mt-1 text-[11px] text-slate-400">
                Supported formats: images, PDF, Word, Excel, PowerPoint, TXT, CSV. Max 10 MB.
              </p>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(editTarget)}
        title="Edit My OPCR"
        maxWidth="max-w-[620px]"
        onClose={closeEditModal}
        footer={(
          <>
            <Button variant="secondary" onClick={closeEditModal} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={handleSaveProgress} loading={saving}>
              Save Changes
            </Button>
          </>
        )}
      >
        <div className="grid gap-4">
          <label>
            <span className="mb-2 block text-sm font-semibold text-slate-700">Actual Accomplishment</span>
            <textarea
              value={editForm.actualAccomplishment}
              onChange={handleEditChange("actualAccomplishment")}
              placeholder="Enter actual accomplishment"
              rows={4}
              className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
            />
          </label>

          <label>
            <span className="mb-2 block text-sm font-semibold text-slate-700">Remarks</span>
            <textarea
              value={editForm.remarks}
              onChange={handleEditChange("remarks")}
              placeholder="Enter remarks"
              rows={3}
              className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
            />
          </label>
        </div>
      </Modal>
    </>
  );
}
