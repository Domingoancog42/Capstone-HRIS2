import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Download,
  FileText,
  Search,
} from "lucide-react";
import Button from "../../components/UI/button";
import Card, {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/UI/card";
import InputField from "../../components/UI/InputField";
import { exportReportData, getReportData } from "../../services/api";

const DATE_RANGE_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "last7", label: "Last 7 Days" },
  { value: "last30", label: "Last 30 Days" },
  { value: "thisMonth", label: "This Month" },
  { value: "lastMonth", label: "Last Month" },
  { value: "thisYear", label: "This Year" },
  { value: "custom", label: "Custom Range" },
];

const REPORT_TYPE_OPTIONS = [
  { value: "attendance-report", label: "Attendance Report" },
  { value: "leave-report", label: "Leave Report" },
  { value: "overtime-report", label: "Overtime Report" },
  { value: "cto-report", label: "Compensatory Time Off (CTO) Report" },
  { value: "payroll-report", label: "Payroll Report" },
  { value: "performance-evaluation-report", label: "Performance Evaluation Report" },
  { value: "ipcr-report", label: "IPCR Report" },
  { value: "rewards-recognition-report", label: "Rewards & Recognition Report" },
  { value: "loyalty-awards-report", label: "Loyalty Awards Report" },
  { value: "training-seminars-report", label: "Training & Seminars Report" },
  { value: "department-division-report", label: "Department/Division Report" },
];

const EXPORT_OPTIONS = [
  { value: "pdf", label: "PDF" },
  { value: "xlsx", label: "Excel (.xlsx)" },
  { value: "csv", label: "CSV" },
];

const EMPTY_ARRAY = [];
const DEFAULT_ROWS_PER_PAGE = 10;

function localDateString(date = new Date()) {
  const offsetMs = date.getTimezoneOffset() * 60 * 1000;
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 10);
}

function downloadBlob(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

function sortValue(value) {
  if (value === null || value === undefined || value === "N/A") {
    return "";
  }

  if (typeof value === "number") {
    return value;
  }

  const text = String(value);
  const number = Number(text.replace(/,/g, ""));
  return Number.isFinite(number) && text.trim() !== "" ? number : text.toLowerCase();
}

function compareRows(key, direction) {
  return (left, right) => {
    const leftValue = sortValue(left[key]);
    const rightValue = sortValue(right[key]);

    if (typeof leftValue === "number" && typeof rightValue === "number") {
      return direction === "asc" ? leftValue - rightValue : rightValue - leftValue;
    }

    return direction === "asc"
      ? String(leftValue).localeCompare(String(rightValue), undefined, { numeric: true })
      : String(rightValue).localeCompare(String(leftValue), undefined, { numeric: true });
  };
}

function statusBadgeClasses(value = "") {
  const token = String(value).trim().toLowerCase();

  if (["approved", "active", "paid", "present", "completed"].includes(token)) {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }

  if (["pending", "reviewed", "draft", "assigned"].includes(token)) {
    return "border-amber-200 bg-amber-50 text-amber-800";
  }

  if (["rejected", "inactive", "absent", "cancelled", "archived"].includes(token)) {
    return "border-rose-200 bg-rose-50 text-rose-700";
  }

  return "border-slate-200 bg-slate-50 text-slate-700";
}

function ReportCell({ column, row }) {
  const value = row[column.key] ?? "N/A";
  const isStatus = /status/i.test(column.key);
  const isAmount = /(pay|salary|deduction|amount|net|gross)/i.test(column.key);

  if (isStatus) {
    return (
      <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${statusBadgeClasses(value)}`}>
        {value}
      </span>
    );
  }

  return (
    <span className={isAmount ? "font-semibold text-slate-900" : "text-slate-700"}>
      {value}
    </span>
  );
}

function SortIcon({ active, direction }) {
  if (!active) {
    return <ArrowUpDown size={14} className="text-slate-400" />;
  }

  return direction === "asc"
    ? <ArrowUp size={14} className="text-[#990000]" />
    : <ArrowDown size={14} className="text-[#990000]" />;
}

export default function AdminReports({ showSummary = true }) {
  const today = useMemo(() => localDateString(), []);
  const [filters, setFilters] = useState({
    dateRange: "last30",
    reportType: "attendance-report",
    exportAs: "csv",
    customStart: today,
    customEnd: today,
  });
  const [search, setSearch] = useState("");
  const [rowsPerPage, setRowsPerPage] = useState(DEFAULT_ROWS_PER_PAGE);
  const [currentPage, setCurrentPage] = useState(1);
  const [sortConfig, setSortConfig] = useState({ key: "", direction: "asc" });
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  const requestParams = useMemo(() => ({
    dateRange: filters.dateRange,
    reportType: filters.reportType,
    search,
    ...(filters.dateRange === "custom"
      ? {
          customStart: filters.customStart,
          customEnd: filters.customEnd,
        }
      : {}),
  }), [filters.customEnd, filters.customStart, filters.dateRange, filters.reportType, search]);

  useEffect(() => {
    let active = true;

    if (filters.dateRange === "custom" && (!filters.customStart || !filters.customEnd)) {
      setError("Please select both start and end dates for the custom range.");
      return undefined;
    }

    setLoading(true);
    setError("");

    getReportData(requestParams)
      .then((payload) => {
        if (!active) {
          return;
        }

        setReport(payload.report || null);
        setCurrentPage(1);
      })
      .catch((requestError) => {
        if (!active) {
          return;
        }

        setError(requestError.response?.data?.message || "Unable to generate the selected report.");
        setReport(null);
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [filters.customEnd, filters.customStart, filters.dateRange, requestParams]);

  useEffect(() => {
    setCurrentPage(1);
    setSortConfig({ key: "", direction: "asc" });
  }, [filters.reportType]);

  const columns = report?.columns || EMPTY_ARRAY;
  const rows = report?.rows || EMPTY_ARRAY;
  const sortedRows = useMemo(() => {
    if (!sortConfig.key) {
      return rows;
    }

    return [...rows].sort(compareRows(sortConfig.key, sortConfig.direction));
  }, [rows, sortConfig.direction, sortConfig.key]);
  const totalPages = Math.max(1, Math.ceil(sortedRows.length / rowsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedRows = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * rowsPerPage;
    return sortedRows.slice(startIndex, startIndex + rowsPerPage);
  }, [rowsPerPage, safeCurrentPage, sortedRows]);
  const showingStart = sortedRows.length === 0 ? 0 : (safeCurrentPage - 1) * rowsPerPage + 1;
  const showingEnd = Math.min(safeCurrentPage * rowsPerPage, sortedRows.length);
  const maxDistribution = Math.max(...(report?.summary?.distribution || []).map((item) => Number(item.value) || 0), 1);

  const updateFilter = (name, value) => {
    setFilters((current) => ({
      ...current,
      [name]: value,
    }));
    setCurrentPage(1);
  };

  const handleSort = (columnKey) => {
    setSortConfig((current) => {
      if (current.key !== columnKey) {
        return { key: columnKey, direction: "asc" };
      }

      return {
        key: columnKey,
        direction: current.direction === "asc" ? "desc" : "asc",
      };
    });
  };

  const handleExport = async () => {
    setExporting(true);
    setError("");

    try {
      const result = await exportReportData({
        ...requestParams,
        exportAs: filters.exportAs,
      });
      downloadBlob(result.blob, result.filename);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to export the selected report.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="m-0 text-2xl font-semibold text-slate-900">Reports</h1>
        <p className="mt-2 text-sm text-slate-500">
          Generate, review, and export filtered HRIS records across employees, attendance, leave, payroll, performance, and recognition.
        </p>
      </div>

      <Card className="w-full">
        <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1fr_1.4fr_1fr_auto] xl:items-end">
          <div>
            <label htmlFor="reportDateRange" className="mb-2 block text-xs font-bold uppercase tracking-[0.12em] text-slate-500">
              Date Range
            </label>
            <select
              id="reportDateRange"
              value={filters.dateRange}
              onChange={(event) => updateFilter("dateRange", event.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none"
            >
              {DATE_RANGE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="reportType" className="mb-2 block text-xs font-bold uppercase tracking-[0.12em] text-slate-500">
              Report Type
            </label>
            <select
              id="reportType"
              value={filters.reportType}
              onChange={(event) => updateFilter("reportType", event.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none"
            >
              {REPORT_TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="reportExportAs" className="mb-2 block text-xs font-bold uppercase tracking-[0.12em] text-slate-500">
              Export As
            </label>
            <select
              id="reportExportAs"
              value={filters.exportAs}
              onChange={(event) => updateFilter("exportAs", event.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none"
            >
              {EXPORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>

          <Button icon={Download} onClick={handleExport} loading={exporting} disabled={loading || !report}>
            Export
          </Button>
        </CardContent>

        {filters.dateRange === "custom" ? (
          <CardContent className="grid gap-3 border-t border-slate-200 pt-4 md:grid-cols-2">
            <InputField
              label="Start Date"
              name="reportCustomStart"
              type="date"
              value={filters.customStart}
              onChange={(event) => updateFilter("customStart", event.target.value)}
            />
            <InputField
              label="End Date"
              name="reportCustomEnd"
              type="date"
              value={filters.customEnd}
              onChange={(event) => updateFilter("customEnd", event.target.value)}
            />
          </CardContent>
        ) : null}
      </Card>

      {error ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
          {error}
        </div>
      ) : null}

      {showSummary ? (
        <Card className="w-full">
          <CardHeader>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div>
                <CardTitle>{report?.label || "Report Summary"}</CardTitle>
                <CardDescription>
                  {report?.summary?.description || "Select filters to generate a report summary."}
                </CardDescription>
              </div>
              <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-700">
                <FileText size={16} />
                Total Records: {report?.summary?.totalRecords ?? 0}
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 xl:grid-cols-[1fr_1.2fr]">
            <div className="grid gap-3 sm:grid-cols-2">
              {(report?.summary?.keyStatistics || []).map((item) => (
                <div key={`${item.label}-${item.value}`} className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                  <p className="m-0 text-xs font-bold uppercase tracking-[0.12em] text-slate-500">{item.label}</p>
                  <strong className="mt-2 block text-lg font-semibold text-slate-900">{item.value}</strong>
                </div>
              ))}
              {loading ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500">
                  Generating report summary...
                </div>
              ) : null}
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center gap-2">
                <BarChart3 size={17} className="text-[#990000]" />
                <p className="m-0 text-sm font-semibold text-slate-900">Key Statistics Chart</p>
              </div>
              {(report?.summary?.distribution || []).length > 0 ? (
                <div className="space-y-3">
                  {report.summary.distribution.map((item) => (
                    <div key={item.label}>
                      <div className="mb-1 flex items-center justify-between gap-3 text-xs font-semibold text-slate-600">
                        <span className="truncate">{item.label}</span>
                        <span>{item.value}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-[#990000]"
                          style={{ width: `${Math.max(8, (Number(item.value) / maxDistribution) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                  No chart data available for the selected report window.
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card className="w-full">
        <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <CardTitle>Report Data</CardTitle>
            <CardDescription>
              Showing filtered results only. Sorting applies to the current generated report.
            </CardDescription>
          </div>
          <div className="flex w-full flex-col gap-3 sm:flex-row lg:w-auto lg:items-end">
            <InputField
              label="Search"
              name="reportSearch"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search report records"
              icon={Search}
              className="w-full sm:w-[280px]"
            />
            <div className="w-full sm:w-[150px]">
              <label htmlFor="reportRowsPerPage" className="mb-2 block text-sm font-semibold text-slate-700">
                Rows
              </label>
              <select
                id="reportRowsPerPage"
                value={rowsPerPage}
                onChange={(event) => {
                  setRowsPerPage(Number(event.target.value) || DEFAULT_ROWS_PER_PAGE);
                  setCurrentPage(1);
                }}
                className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none"
              >
                {[10, 25, 50, 100].map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="overflow-hidden rounded-xl border border-slate-200">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse">
                <thead>
                  <tr>
                    {columns.map((column) => (
                      <th key={column.key} className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-left align-middle text-xs font-extrabold uppercase text-slate-700">
                        <button
                          type="button"
                          onClick={() => handleSort(column.key)}
                          className="inline-flex w-full items-center justify-between gap-2 text-left"
                        >
                          <span>{column.label}</span>
                          <SortIcon active={sortConfig.key === column.key} direction={sortConfig.direction} />
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={Math.max(columns.length, 1)} className="border-b border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
                        Generating report data...
                      </td>
                    </tr>
                  ) : paginatedRows.length > 0 ? (
                    paginatedRows.map((row, index) => (
                      <tr key={row.id ?? `${safeCurrentPage}-${index}`} className="transition hover:bg-slate-50">
                        {columns.map((column) => (
                          <td key={column.key} className="border-b border-slate-200 px-4 py-3.5 align-middle text-sm">
                            <ReportCell column={column} row={row} />
                          </td>
                        ))}
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={Math.max(columns.length, 1)} className="border-b border-slate-200 px-4 py-6 text-center text-sm text-slate-500">
                        No records found for the selected filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="m-0 text-sm text-slate-600">
              Showing {showingStart}-{showingEnd} of {sortedRows.length} records
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={safeCurrentPage === 1}
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
              >
                Previous
              </Button>
              <span className="text-sm font-semibold text-slate-700">
                Page {safeCurrentPage} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={safeCurrentPage === totalPages}
                onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
