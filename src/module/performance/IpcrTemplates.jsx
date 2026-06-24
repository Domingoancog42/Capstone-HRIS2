import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, Pencil, Plus } from "lucide-react";
import { toast } from "react-hot-toast";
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
import { createIpcrTemplate, getIpcrTemplates, updateIpcrTemplate } from "../../services/api";
import OPCRTemplates from "./OPCR Management/OPCRTemplates";

const initialTemplateForm = {
  templateId: "",
  templateName: "",
  category: "",
  output: "",
  successIndicators: [""],
};

function splitKpiRows(value) {
  const rows = String(value || "")
    .split(/\r?\n/)
    .map((row) => row.trim())
    .filter(Boolean);

  return rows.length > 0 ? rows : [""];
}

function countKpis(template) {
  return splitKpiRows(template?.successIndicator).filter(Boolean).length;
}

function buildTemplateForm(template = {}) {
  return {
    templateId: template.templateId || "",
    templateName: template.templateName || "",
    category: template.category || "",
    output: template.output || "",
    successIndicators: splitKpiRows(template.successIndicator),
  };
}

export default function IpcrTemplates() {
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

  const loadTemplates = useCallback(async () => {
    setLoading(true);

    try {
      const result = await getIpcrTemplates();
      setTemplates(Array.isArray(result?.templates) ? result.templates : []);
      setError("");
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to load IPCR templates.";
      setTemplates([]);
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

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
      key: "kpiCount",
      header: "KPI Count",
      render: (row) => countKpis(row),
    },
    {
      key: "status",
      header: "Status",
      render: () => (
        <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
          Active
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
  ], []);

  const openEditModal = (template) => {
    setForm(buildTemplateForm(template));
    setEditModalOpen(true);
  };

  const openCreateModal = () => {
    setCreateForm(initialTemplateForm);
    setCreateModalOpen(true);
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

  const handleFormChange = (field) => (event) => {
    setForm((current) => ({
      ...current,
      [field]: event.target.value,
    }));
  };

  const handleCreateFormChange = (field) => (event) => {
    setCreateForm((current) => ({
      ...current,
      [field]: event.target.value,
    }));
  };

  const handleCreateKpiChange = (index) => (event) => {
    const value = event.target.value;

    setCreateForm((current) => ({
      ...current,
      successIndicators: (current.successIndicators.length > 0 ? current.successIndicators : [""]).map((indicator, indicatorIndex) => (
        indicatorIndex === index ? value : indicator
      )),
    }));
  };

  const handleKpiChange = (index) => (event) => {
    const value = event.target.value;

    setForm((current) => ({
      ...current,
      successIndicators: current.successIndicators.map((indicator, indicatorIndex) => (
        indicatorIndex === index ? value : indicator
      )),
    }));
  };

  const handleAddCreateKpiRow = () => {
    setCreateForm((current) => ({
      ...current,
      successIndicators: [...(current.successIndicators.length > 0 ? current.successIndicators : [""]), ""],
    }));
  };

  const handleAddKpiRow = () => {
    setForm((current) => ({
      ...current,
      successIndicators: [...current.successIndicators, ""],
    }));
  };

  const handleCreateTemplate = async () => {
    setCreating(true);

    try {
      const payload = {
        templateName: createForm.templateName,
        category: createForm.category,
        output: createForm.output,
        successIndicator: createForm.successIndicators
          .map((indicator) => indicator.trim())
          .filter(Boolean)
          .join("\n"),
      };
      const result = await createIpcrTemplate(payload);
      toast.success(result.message || "IPCR template saved.");
      setCreateModalOpen(false);
      setCreateForm(initialTemplateForm);
      await loadTemplates();
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to save IPCR template.";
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
        category: form.category,
        output: form.output,
        successIndicator: form.successIndicators
          .map((indicator) => indicator.trim())
          .filter(Boolean)
          .join("\n"),
      };
      const result = await updateIpcrTemplate(payload);
      toast.success(result.message || "IPCR template updated.");
      setEditModalOpen(false);
      setForm(initialTemplateForm);
      await loadTemplates();
    } catch (requestError) {
      const message = requestError.response?.data?.message || "Unable to update IPCR template.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const viewKpis = splitKpiRows(viewTarget?.successIndicator).filter(Boolean);

  return (
    <>
      <section className="grid gap-4 xl:grid-cols-2">
        <Card className="h-full w-full">
          <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div>
              <CardTitle>IPCR Templates</CardTitle>
              <CardDescription>
                Review and maintain reusable IPCR templates and KPI rows.
              </CardDescription>
              {error ? (
                <p className="m-0 mt-2 text-sm font-semibold text-rose-700">{error}</p>
              ) : null}
            </div>
            <Button icon={Plus} onClick={openCreateModal}>
              IPCR Template
            </Button>
          </CardHeader>
          <CardContent>
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <Table
                columns={columns}
                data={templates}
                rowKey="templateId"
                emptyMessage={loading ? "Loading IPCR templates..." : "No IPCR templates found."}
                tableClassName="min-w-[760px]"
              />
            </div>
          </CardContent>
        </Card>

        <OPCRTemplates />
      </section>

      <Modal
        open={Boolean(viewTarget)}
        title="View IPCR Template"
        maxWidth="max-w-[680px]"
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
              <p className="m-0 mt-1 text-xs text-slate-500">{viewTarget.category || "Uncategorized"}</p>
            </div>
            <div>
              <p className="m-0 text-xs font-semibold uppercase text-slate-500">Output</p>
              <p className="m-0 mt-1 whitespace-pre-wrap text-sm text-slate-900">{viewTarget.output || "-"}</p>
            </div>
            <div>
              <p className="m-0 text-xs font-semibold uppercase text-slate-500">KPI Rows</p>
              {viewKpis.length > 0 ? (
                <div className="mt-2 grid gap-2">
                  {viewKpis.map((kpi, index) => (
                    <div key={`${kpi}-${index}`} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900">
                      <span className="font-semibold text-slate-500">KPI {index + 1}: </span>
                      {kpi}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="m-0 mt-1 text-sm text-slate-900">-</p>
              )}
            </div>
            <div>
              <p className="m-0 text-xs font-semibold uppercase text-slate-500">Status</p>
              <p className="m-0 mt-1 text-sm text-slate-900">Active</p>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={createModalOpen}
        title="IPCR Template"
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
        <div className="grid gap-4">
          <InputField
            label="Template Name"
            name="ipcrTemplateName"
            value={createForm.templateName || ""}
            onChange={handleCreateFormChange("templateName")}
            placeholder="Enter template name"
          />

          <InputField
            label="Category"
            name="ipcrTemplateCategory"
            value={createForm.category}
            onChange={handleCreateFormChange("category")}
            placeholder="Enter category"
          />

          <label>
            <span className="mb-2 block text-sm font-semibold text-slate-700">Output</span>
            <textarea
              value={createForm.output}
              onChange={handleCreateFormChange("output")}
              placeholder="Enter output"
              rows={4}
              className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
            />
          </label>

          <div>
            <span className="mb-2 block text-sm font-semibold text-slate-700">Success Indicator</span>
            <div className="space-y-3">
              {createForm.successIndicators.map((indicator, index) => (
                <label key={`template-kpi-${index}`} className="block rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <span className="mb-2 block text-xs font-semibold uppercase text-slate-500">
                    KPI Row {index + 1}
                  </span>
                  <textarea
                    value={indicator}
                    onChange={handleCreateKpiChange(index)}
                    placeholder="Enter success indicator"
                    rows={3}
                    className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
                  />
                </label>
              ))}

              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={Plus}
                onClick={handleAddCreateKpiRow}
                disabled={creating}
              >
                Add KPI Row
              </Button>
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={editModalOpen}
        title="Edit IPCR Template"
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
        <div className="grid gap-4">
          <InputField
            label="Template Name"
            name="editIpcrTemplateName"
            value={form.templateName}
            onChange={handleFormChange("templateName")}
            placeholder="Enter template name"
          />

          <InputField
            label="Category"
            name="editIpcrTemplateCategory"
            value={form.category}
            onChange={handleFormChange("category")}
            placeholder="Enter category"
          />

          <label>
            <span className="mb-2 block text-sm font-semibold text-slate-700">Output</span>
            <textarea
              value={form.output}
              onChange={handleFormChange("output")}
              placeholder="Enter output"
              rows={4}
              className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
            />
          </label>

          <div>
            <span className="mb-2 block text-sm font-semibold text-slate-700">Success Indicator</span>
            <div className="space-y-3">
              {form.successIndicators.map((indicator, index) => (
                <label key={`edit-template-kpi-${index}`} className="block rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <span className="mb-2 block text-xs font-semibold uppercase text-slate-500">
                    KPI Row {index + 1}
                  </span>
                  <textarea
                    value={indicator}
                    onChange={handleKpiChange(index)}
                    placeholder="Enter success indicator"
                    rows={3}
                    className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
                  />
                </label>
              ))}

              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={Plus}
                onClick={handleAddKpiRow}
                disabled={saving}
              >
                Add KPI Row
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    </>
  );
}
