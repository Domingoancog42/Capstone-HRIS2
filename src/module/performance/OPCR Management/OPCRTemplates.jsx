import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, Pencil, Plus } from "lucide-react";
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
import { createOpcrTemplate, getOpcrTemplates, getSettings, updateOpcrTemplate } from "../../../services/api";

const initialTemplateForm = {
  templateId: "",
  templateName: "",
  officeDivision: "",
  yearSemester: "",
  status: "Active",
  output: "",
  successIndicators: [""],
};

function splitTemplateRows(value) {
  const rows = String(value || "")
    .split(/\r?\n/)
    .map((row) => row.trim())
    .filter(Boolean);

  return rows.length > 0 ? rows : [""];
}

function uniqueOfficeDivisions(values) {
  const seen = new Set();

  return values
    .map((division) => division.trim())
    .filter((division) => {
      const key = division.toLowerCase();

      if (!key || seen.has(key)) {
        return false;
      }

      seen.add(key);
      return true;
    });
}

function splitOfficeDivisions(value, knownDivisions = []) {
  if (Array.isArray(value)) {
    return uniqueOfficeDivisions(value.map((division) => String(division || "")));
  }

  const text = String(value || "").trim();

  if (!text) {
    return [];
  }

  if (text.includes("\n")) {
    return uniqueOfficeDivisions(text.split(/\r?\n/));
  }

  const knownMatches = uniqueOfficeDivisions(knownDivisions.map((division) => String(division || "")))
    .map((division) => ({
      division,
      index: text.toLowerCase().indexOf(division.toLowerCase()),
    }))
    .filter((match) => match.index >= 0)
    .sort((left, right) => left.index - right.index || right.division.length - left.division.length);

  return knownMatches.length > 0 ? knownMatches.map((match) => match.division) : [text];
}

function joinOfficeDivisions(values) {
  return uniqueOfficeDivisions(values.map((division) => String(division || ""))).join("\n");
}

function formatOfficeDivisions(values) {
  return uniqueOfficeDivisions(values.map((division) => String(division || "")))
    .join(", ");
}

function toggleOfficeDivisionSelection(currentValue, divisionName, knownDivisions = []) {
  const selectedDivisions = splitOfficeDivisions(currentValue, knownDivisions);
  const selectedKey = String(divisionName || "").trim().toLowerCase();

  if (!selectedKey) {
    return joinOfficeDivisions(selectedDivisions);
  }

  const isSelected = selectedDivisions.some((division) => division.toLowerCase() === selectedKey);

  if (isSelected) {
    return joinOfficeDivisions(selectedDivisions.filter((division) => division.toLowerCase() !== selectedKey));
  }

  return joinOfficeDivisions([...selectedDivisions, divisionName]);
}

function checklistId(prefix, value) {
  const suffix = String(value || "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();

  return `${prefix}-${suffix || "division"}`;
}

function buildTemplateForm(template = {}) {
  return {
    templateId: template.templateId || "",
    templateName: template.templateName || "",
    officeDivision: template.officeDivision || template.category || "",
    yearSemester: template.yearSemester || "",
    status: template.status || "Active",
    output: template.output || "",
    successIndicators: splitTemplateRows(template.successIndicator),
  };
}

function buildPreviewRows(template = {}) {
  const outputs = splitTemplateRows(template.output);
  const successIndicators = splitTemplateRows(template.successIndicator);
  const rowCount = Math.max(outputs.length, successIndicators.length, 1);

  return Array.from({ length: rowCount }, (_item, index) => ({
    output: outputs.length === 1 ? outputs[0] : outputs[index] || "",
    successIndicator: successIndicators.length === 1 ? successIndicators[0] : successIndicators[index] || "",
  }));
}

export default function OPCRTemplates() {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [viewTarget, setViewTarget] = useState(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState(initialTemplateForm);
  const [creating, setCreating] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [form, setForm] = useState(initialTemplateForm);
  const [saving, setSaving] = useState(false);
  const [divisionOptions, setDivisionOptions] = useState([]);
  const [divisionLoading, setDivisionLoading] = useState(true);
  const [divisionError, setDivisionError] = useState("");

  const loadTemplates = useCallback(async () => {
    setLoading(true);

    try {
      const result = await getOpcrTemplates();
      setTemplates(Array.isArray(result?.templates) ? result.templates : []);
      setError("");
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to load OPCR templates.";
      setTemplates([]);
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const loadDivisions = useCallback(async () => {
    setDivisionLoading(true);

    try {
      const result = await getSettings();
      const nextDivisions = Array.from(new Set((result?.divisions || [])
        .map((division) => String(division?.name || "").trim())
        .filter(Boolean)));

      setDivisionOptions(nextDivisions);
      setDivisionError("");
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to load divisions.";
      setDivisionOptions([]);
      setDivisionError(message);
    } finally {
      setDivisionLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDivisions();
  }, [loadDivisions]);

  const columns = useMemo(() => [
    {
      key: "rowNumber",
      header: "#",
      render: (_row, index) => index + 1,
      cellClassName: "font-semibold text-slate-700",
    },
    {
      key: "templateName",
      header: "Template Name",
      render: (row) => row.templateName || "Untitled template",
      cellClassName: "font-semibold text-slate-900",
    },
    {
      key: "officeDivision",
      header: "Office/Division",
      render: (row) => {
        const divisions = splitOfficeDivisions(row.officeDivision || row.category, divisionOptions);
        const label = formatOfficeDivisions(divisions);

        return label ? (
          <span className="block max-w-[260px] truncate" title={label}>
            {label}
          </span>
        ) : "-";
      },
    },
    {
      key: "yearSemester",
      header: "Year/Semester",
      render: (row) => row.yearSemester || "-",
    },
    {
      key: "status",
      header: "Status",
      render: (row) => (
        <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
          {row.status || "Active"}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" icon={Eye} onClick={() => setViewTarget(row)}>
            View
          </Button>
          <Button size="sm" icon={Pencil} onClick={() => openEditModal(row)}>
            Edit
          </Button>
        </div>
      ),
    },
  ], [divisionOptions]);

  const previewRows = buildPreviewRows(viewTarget || {});

  const openCreateModal = () => {
    setCreateForm(initialTemplateForm);
    setCreateModalOpen(true);
  };

  const openEditModal = (template) => {
    setForm(buildTemplateForm(template));
    setEditModalOpen(true);
  };

  const closeCreateModal = () => {
    if (creating) {
      return;
    }

    setCreateModalOpen(false);
    setCreateForm(initialTemplateForm);
  };

  const closeEditModal = () => {
    if (saving) {
      return;
    }

    setEditModalOpen(false);
    setForm(initialTemplateForm);
  };

  const handleCreateFormChange = (field) => (event) => {
    setCreateForm((current) => ({
      ...current,
      [field]: event.target.value,
    }));
  };

  const handleFormChange = (field) => (event) => {
    setForm((current) => ({
      ...current,
      [field]: event.target.value,
    }));
  };

  const handleCreateIndicatorChange = (index) => (event) => {
    const value = event.target.value;

    setCreateForm((current) => ({
      ...current,
      successIndicators: (current.successIndicators.length > 0 ? current.successIndicators : [""]).map((indicator, indicatorIndex) => (
        indicatorIndex === index ? value : indicator
      )),
    }));
  };

  const handleIndicatorChange = (index) => (event) => {
    const value = event.target.value;

    setForm((current) => ({
      ...current,
      successIndicators: current.successIndicators.map((indicator, indicatorIndex) => (
        indicatorIndex === index ? value : indicator
      )),
    }));
  };

  const handleAddCreateIndicatorRow = () => {
    setCreateForm((current) => ({
      ...current,
      successIndicators: [...(current.successIndicators.length > 0 ? current.successIndicators : [""]), ""],
    }));
  };

  const handleAddIndicatorRow = () => {
    setForm((current) => ({
      ...current,
      successIndicators: [...current.successIndicators, ""],
    }));
  };

  const handleCreateDivisionToggle = (divisionName) => {
    setCreateForm((current) => ({
      ...current,
      officeDivision: toggleOfficeDivisionSelection(current.officeDivision, divisionName, divisionOptions),
    }));
  };

  const handleDivisionToggle = (divisionName) => {
    setForm((current) => ({
      ...current,
      officeDivision: toggleOfficeDivisionSelection(current.officeDivision, divisionName, divisionOptions),
    }));
  };

  const handleCreateTemplate = async () => {
    setCreating(true);

    try {
      const payload = {
        templateName: createForm.templateName,
        officeDivision: splitOfficeDivisions(createForm.officeDivision, divisionOptions),
        yearSemester: createForm.yearSemester,
        status: createForm.status,
        output: createForm.output,
        successIndicator: createForm.successIndicators
          .map((indicator) => indicator.trim())
          .filter(Boolean)
          .join("\n"),
      };
      const result = await createOpcrTemplate(payload);
      toast.success(result.message || "OPCR template saved.");
      setCreateModalOpen(false);
      setCreateForm(initialTemplateForm);
      await loadTemplates();
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to save OPCR template.";
      toast.error(message);
    } finally {
      setCreating(false);
    }
  };

  const handleSaveTemplate = async () => {
    setSaving(true);

    try {
      const payload = {
        templateId: Number(form.templateId),
        templateName: form.templateName,
        officeDivision: splitOfficeDivisions(form.officeDivision, divisionOptions),
        yearSemester: form.yearSemester,
        status: form.status,
        output: form.output,
        successIndicator: form.successIndicators
          .map((indicator) => indicator.trim())
          .filter(Boolean)
          .join("\n"),
      };
      const result = await updateOpcrTemplate(payload);
      toast.success(result.message || "OPCR template updated.");
      setEditModalOpen(false);
      setForm(initialTemplateForm);
      await loadTemplates();
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to update OPCR template.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const renderTemplateFields = (state, onFieldChange, onDivisionToggle, onIndicatorChange, onAddIndicatorRow, disabled = false) => {
    const selectedDivisions = splitOfficeDivisions(state.officeDivision, divisionOptions);
    const availableDivisions = Array.from(new Set([...divisionOptions, ...selectedDivisions])).filter(Boolean);
    const divisionPrefix = `${state.templateId || "create"}OpcrDivision`;

    return (
      <div className="grid gap-4">
        <InputField
          label="Template Name"
          name={`${state.templateId || "create"}OpcrTemplateName`}
          value={state.templateName || ""}
          onChange={onFieldChange("templateName")}
          placeholder="Enter template name"
          disabled={disabled}
        />

        <div>
          <span className="mb-2 block text-sm font-semibold text-slate-700">Office/Division</span>
          <div className="rounded-lg border border-slate-200 bg-white p-3">
            {divisionLoading ? (
              <p className="m-0 text-sm text-slate-500">Loading divisions...</p>
            ) : availableDivisions.length > 0 ? (
              <div className="grid max-h-52 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {availableDivisions.map((division) => {
                  const isSelected = selectedDivisions.some((selected) => selected.toLowerCase() === division.toLowerCase());
                  const inputId = checklistId(divisionPrefix, division);

                  return (
                    <label
                      key={`${divisionPrefix}-${division}`}
                      htmlFor={inputId}
                      className={`flex min-h-[44px] cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 text-sm transition ${
                        isSelected
                          ? "border-teal-300 bg-teal-50 text-teal-800"
                          : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300"
                      }`}
                    >
                      <input
                        id={inputId}
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => onDivisionToggle(division)}
                        disabled={disabled}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                      <span className="leading-5">{division}</span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="m-0 text-sm text-slate-500">No divisions found.</p>
            )}
            {divisionError ? (
              <p className="m-0 mt-2 text-sm font-semibold text-rose-700">{divisionError}</p>
            ) : null}
          </div>
          <p className="m-0 mt-2 text-xs text-slate-500">
            {selectedDivisions.length > 0 ? `${selectedDivisions.length} selected: ${formatOfficeDivisions(selectedDivisions)}` : "Select one or more divisions."}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <InputField
            label="Year/Semester"
            name={`${state.templateId || "create"}OpcrYearSemester`}
            value={state.yearSemester}
            onChange={onFieldChange("yearSemester")}
            placeholder="e.g. 2026 / 1st Semester"
            disabled={disabled}
          />

          <div>
            <label htmlFor={`${state.templateId || "create"}OpcrStatus`} className="mb-2 block text-sm font-semibold text-slate-700">
              Status
            </label>
            <select
              id={`${state.templateId || "create"}OpcrStatus`}
              value={state.status}
              onChange={onFieldChange("status")}
              disabled={disabled}
              className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
            >
              <option value="Active">Active</option>
              <option value="Draft">Draft</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>

        <label>
          <span className="mb-2 block text-sm font-semibold text-slate-700">Program/Output</span>
          <textarea
            value={state.output}
            onChange={onFieldChange("output")}
            placeholder="Enter output"
            rows={4}
            disabled={disabled}
            className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
          />
        </label>

        <div>
          <span className="mb-2 block text-sm font-semibold text-slate-700">Success Indicator</span>
          <div className="space-y-3">
            {state.successIndicators.map((indicator, index) => (
              <label key={`opcr-template-indicator-${state.templateId || "create"}-${index}`} className="block rounded-lg border border-slate-200 bg-slate-50 p-3">
                <span className="mb-2 block text-xs font-semibold uppercase text-slate-500">
                  KPI Row {index + 1}
                </span>
                <textarea
                  value={indicator}
                  onChange={onIndicatorChange(index)}
                  placeholder="Enter success indicator"
                  rows={3}
                  disabled={disabled}
                  className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                />
              </label>
            ))}

            <Button
              type="button"
              variant="secondary"
              size="sm"
              icon={Plus}
              onClick={onAddIndicatorRow}
              disabled={disabled}
            >
              Add KPI Row
            </Button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <Card className="h-full w-full">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle>OPCR Templates</CardTitle>
            <CardDescription>
              Maintain division OPCR templates using an output and success indicator format.
            </CardDescription>
            {error ? (
              <p className="m-0 mt-2 text-sm font-semibold text-rose-700">{error}</p>
            ) : null}
          </div>
          <Button icon={Plus} onClick={openCreateModal}>
            OPCR Template
          </Button>
        </CardHeader>
        <CardContent>
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <Table
              columns={columns}
              data={templates}
              rowKey="templateId"
              emptyMessage={loading ? "Loading OPCR templates..." : "No OPCR templates found."}
              tableClassName="min-w-[920px]"
            />
          </div>
        </CardContent>
      </Card>

      <Modal
        open={Boolean(viewTarget)}
        title="View OPCR Template"
        maxWidth="max-w-[760px]"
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
              <p className="m-0 text-sm font-semibold text-slate-900">{viewTarget.templateName || "Untitled template"}</p>
              <p className="m-0 mt-1 text-xs text-slate-500">
                {formatOfficeDivisions(splitOfficeDivisions(viewTarget.officeDivision || viewTarget.category, divisionOptions)) || "Office/Division not set"}
              </p>
            </div>

            <dl className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                <dt className="text-xs font-semibold uppercase text-slate-500">Year/Semester</dt>
                <dd className="m-0 mt-1 text-sm text-slate-900">{viewTarget.yearSemester || "-"}</dd>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                <dt className="text-xs font-semibold uppercase text-slate-500">Status</dt>
                <dd className="m-0 mt-1 text-sm text-slate-900">{viewTarget.status || "Active"}</dd>
              </div>
            </dl>

            <div className="overflow-hidden rounded-lg border border-slate-300">
              <div className="grid grid-cols-2 border-b border-slate-300 bg-slate-100 text-xs font-extrabold uppercase text-slate-700">
                <div className="border-r border-slate-300 px-3 py-2">Program/Output</div>
                <div className="px-3 py-2">Success Indicator</div>
              </div>
              {previewRows.map((row, index) => (
                <div key={`opcr-preview-${index}`} className="grid min-h-[64px] grid-cols-2 border-b border-slate-200 last:border-b-0">
                  <div className="whitespace-pre-wrap border-r border-slate-200 px-3 py-3 text-sm text-slate-900">
                    {row.output || "-"}
                  </div>
                  <div className="whitespace-pre-wrap px-3 py-3 text-sm text-slate-900">
                    {row.successIndicator || "-"}
                  </div>
                </div>
              ))}
            </div>

          </div>
        ) : null}
      </Modal>

      <Modal
        open={createModalOpen}
        title="OPCR Template"
        maxWidth="max-w-[620px]"
        onClose={closeCreateModal}
        footer={(
          <>
            <Button variant="secondary" onClick={closeCreateModal} disabled={creating}>
              Cancel
            </Button>
            <Button onClick={handleCreateTemplate} loading={creating}>
              Save Template
            </Button>
          </>
        )}
      >
        {renderTemplateFields(createForm, handleCreateFormChange, handleCreateDivisionToggle, handleCreateIndicatorChange, handleAddCreateIndicatorRow, creating)}
      </Modal>

      <Modal
        open={editModalOpen}
        title="Edit OPCR Template"
        maxWidth="max-w-[620px]"
        onClose={closeEditModal}
        footer={(
          <>
            <Button variant="secondary" onClick={closeEditModal} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={handleSaveTemplate} loading={saving}>
              Save Changes
            </Button>
          </>
        )}
      >
        {renderTemplateFields(form, handleFormChange, handleDivisionToggle, handleIndicatorChange, handleAddIndicatorRow, saving)}
      </Modal>
    </>
  );
}
