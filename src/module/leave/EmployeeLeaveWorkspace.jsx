import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ClipboardList,
  Clock3,
  FilePenLine,
  Filter,
  Plane,
  Search,
} from "lucide-react";
import { Toaster, toast } from "react-hot-toast";
import NotificationBadge from "../../components/UI/NotificationBadge";
import LeaveRequestModal from "../../components/leave/LeaveRequestModal";
import LeaveStatusBadge from "../../components/leave/LeaveStatusBadge";
import Pagination from "../../components/leave/Pagination";
import { LEAVE_STATUSES, LEAVE_TYPES } from "../../data/leaveTypes";
import {
  LEAVE_REQUESTS_CHANGED_EVENT,
  fetchLeaveCredits,
  fetchLeaveRequests,
  fileLeaveRequest,
} from "../../services/leaveService";
import { fetchTravelOrders } from "../../services/travelOrderService";
import { fetchPassSlips } from "../../services/passSlipService";
import { fetchCompensatoryRequests } from "../../services/compensatoryService";
import PassSlipWorkspace from "../passslip/PassSlipWorkspace";
import TravelOrderWorkspace from "../travel/TravelOrderWorkspace";
import CompensatoryWorkspace from "../compensatory/CompensatoryWorkspace";
import OvertimeWorkspace from "../overtime/Overtime";
import {
  countPendingRecords,
  formatDateDisplay,
  formatDurationLabel,
  matchesUserRecordScope,
  normalizeLeaveStatus,
} from "../../utils/leaveHelpers";
import { getLeaveReasonDisplay } from "../../utils/leaveRequestDetails";

const requestTabs = [
  { key: "leave", label: "Leave Request", icon: FilePenLine },
  { key: "travel", label: "Travel Order", icon: Plane },
  { key: "passSlip", label: "Pass Slips", icon: ClipboardList },
  { key: "cto", label: "Compensatory Time Off", icon: Clock3 },
  { key: "overtime", label: "Overtime", icon: Clock3 },
];

const initialModulePendingCounts = {
  travel: 0,
  passSlip: 0,
  cto: 0,
  overtime: 0,
};

const leaveBalanceCards = [
  { type: "Vacation Leave", tone: "from-teal-600 to-cyan-600" },
  { type: "Sick Leave", tone: "from-sky-600 to-indigo-600" },
];

function formatCreditValue(value) {
  const numericValue = Number(value);

  if (!Number.isFinite(numericValue)) {
    return "0";
  }

  return Number.isInteger(numericValue)
    ? String(numericValue)
    : numericValue.toFixed(2).replace(/\.?0+$/, "");
}

export default function EmployeeLeaveWorkspace({ user }) {
  const [activeTab, setActiveTab] = useState("leave");
  const [requests, setRequests] = useState([]);
  const [leaveCredits, setLeaveCredits] = useState([]);
  const [modulePendingCounts, setModulePendingCounts] = useState(initialModulePendingCounts);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [query, setQuery] = useState("");
  const [leaveType, setLeaveType] = useState("");
  const [status, setStatus] = useState("");
  const [rowsPerPage, setRowsPerPage] = useState("5");
  const [currentPage, setCurrentPage] = useState(1);
  const leavePendingCount = useMemo(() => countPendingRecords(requests), [requests]);

  const updateModulePendingCount = (moduleKey, count) => {
    setModulePendingCounts((current) =>
      current[moduleKey] === count ? current : { ...current, [moduleKey]: count }
    );
  };

  const loadLeaveWorkspace = useCallback(async () => {
    setLoading(true);
    const [requestResult, creditResult] = await Promise.allSettled([
      fetchLeaveRequests(),
      fetchLeaveCredits(),
    ]);

    try {
      if (requestResult.status === "fulfilled") {
        setRequests((requestResult.value.requests || []).filter((request) => matchesUserRecordScope(request, user)));
      } else {
        toast.error(requestResult.reason?.response?.data?.message || "Unable to load leave history.");
      }

      if (creditResult.status === "fulfilled") {
        setLeaveCredits(creditResult.value?.credits?.balances || []);
      } else {
        setLeaveCredits([]);
        toast.error(creditResult.reason?.response?.data?.message || "Unable to load leave credits.");
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  const loadModulePendingCounts = useCallback(async () => {
    setModulePendingCounts({ ...initialModulePendingCounts });

    const [travelResult, passSlipResult, compensatoryResult] = await Promise.allSettled([
      fetchTravelOrders(),
      fetchPassSlips(),
      fetchCompensatoryRequests(),
    ]);

    setModulePendingCounts({
      travel:
        travelResult.status === "fulfilled"
          ? countPendingRecords(
            (travelResult.value.requests || []).filter((request) => matchesUserRecordScope(request, user))
          )
          : 0,
      passSlip:
        passSlipResult.status === "fulfilled"
          ? countPendingRecords(
            (passSlipResult.value.records || []).filter((record) => matchesUserRecordScope(record, user))
          )
          : 0,
      cto:
        compensatoryResult.status === "fulfilled"
          ? countPendingRecords(
            (compensatoryResult.value.records || []).filter((record) => matchesUserRecordScope(record, user))
          )
          : 0,
    });
  }, [user]);

  useEffect(() => {
    const handleRefresh = async () => {
      await Promise.allSettled([
        loadLeaveWorkspace(),
        loadModulePendingCounts(),
      ]);
    };

    void handleRefresh();
    window.addEventListener(LEAVE_REQUESTS_CHANGED_EVENT, handleRefresh);

    return () => {
      window.removeEventListener(LEAVE_REQUESTS_CHANGED_EVENT, handleRefresh);
    };
  }, [loadLeaveWorkspace, loadModulePendingCounts]);

  const filteredRequests = useMemo(() => {
    const search = query.trim().toLowerCase();

    return requests.filter((request) => {
      const displayReason = getLeaveReasonDisplay(request.reason, request.leaveType);
      const matchesSearch = !search || [
        request.leaveType,
        displayReason,
        request.status,
      ].filter(Boolean).some((value) => String(value).toLowerCase().includes(search));
      const matchesType = !leaveType || request.leaveType === leaveType;
      const matchesStatus = !status || normalizeLeaveStatus(request.status) === status;

      return matchesSearch && matchesType && matchesStatus;
    });
  }, [leaveType, query, requests, status]);

  const balanceCards = useMemo(
    () =>
      leaveBalanceCards.map((card) => {
        const matchedBalance = leaveCredits.find((balance) => balance.type === card.type);

        return {
          ...card,
          remaining: matchedBalance?.remaining ?? 15,
          used: matchedBalance?.used ?? 0,
          total: matchedBalance?.total ?? 15,
        };
      }),
    [leaveCredits]
  );

  const pageSize = Number(rowsPerPage) || 5;
  const totalPages = Math.max(1, Math.ceil(filteredRequests.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRequests = filteredRequests.slice((safePage - 1) * pageSize, safePage * pageSize);

  useEffect(() => {
    setCurrentPage(1);
  }, [leaveType, query, rowsPerPage, status]);

  const handleSubmitRequest = async (payload) => {
    setSubmitting(true);
    try {
      const result = await fileLeaveRequest(payload);
      setRequests((current) => [result.request, ...current]);
      toast.success("Leave request submitted successfully.");
      setModalOpen(false);
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || "Unable to submit leave request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="employee-leave-workspace space-y-5">
      <Toaster position="top-right" />

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap gap-2 bg-slate-100 p-1">
          {requestTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            const pendingCount = tab.key === "leave" ? leavePendingCount : modulePendingCounts[tab.key] || 0;

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                aria-label={pendingCount > 0 ? `${tab.label}, ${pendingCount} pending` : tab.label}
                className={`relative inline-flex min-h-11 items-center gap-2 rounded-xl px-4 pr-10 text-sm font-semibold transition ${
                  active
                    ? "bg-white text-teal-800 shadow-sm"
                    : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
                }`}
              >
                <NotificationBadge count={pendingCount} />
                <Icon size={17} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {activeTab === "leave" ? (
        <>
      <section className="grid gap-4 md:grid-cols-2">
        {balanceCards.map((card) => (
          <article key={card.type} className="overflow-hidden rounded-2xl border border-white/60 bg-white shadow-sm">
            <div className={`h-1.5 bg-gradient-to-r ${card.tone}`} />
            <div className="p-4">
              <p className="m-0 text-sm font-semibold text-slate-500">{card.type}</p>
              <div className="mt-3 flex items-end justify-between gap-3">
                <strong className="text-2xl font-semibold text-slate-950">{formatCreditValue(card.remaining)}</strong>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  {formatCreditValue(card.used)} used of {formatCreditValue(card.total)}
                </span>
              </div>
              <p className="m-0 mt-2 text-xs text-slate-500">Remaining days</p>
            </div>
          </article>
        ))}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="m-0 text-base font-semibold text-slate-950">Leave History</h3>
            <p className="m-0 mt-1 text-sm text-slate-500">Search, filter, and monitor your submitted leave requests.</p>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
          >
            <FilePenLine size={16} />
            File Leave Request
          </button>
        </div>

        <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_180px_160px_140px]">
          <label className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search leave history"
              className="min-h-11 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-sm outline-none transition focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
            />
          </label>
          <select
            value={leaveType}
            onChange={(event) => setLeaveType(event.target.value)}
            className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
          >
            <option value="">All leave types</option>
            {LEAVE_TYPES.map((type) => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
          >
            <option value="">All statuses</option>
            {LEAVE_STATUSES.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
          <select
            value={rowsPerPage}
            onChange={(event) => setRowsPerPage(event.target.value)}
            className="min-h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition focus:border-teal-400 focus:ring-2 focus:ring-teal-100"
          >
            <option value="5">5 rows</option>
            <option value="10">10 rows</option>
            <option value="20">20 rows</option>
          </select>
        </div>

        <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200">
          <div className="overflow-x-auto">
            <table className="min-w-[820px] w-full border-collapse">
              <thead className="bg-slate-50">
                <tr>
                  {["#", "Leave Type", "Date Range", "Days", "Status", "Reason"].map((header) => (
                    <th key={header} className="border-b border-slate-200 px-3 py-3 text-left text-xs font-bold uppercase text-slate-600">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 4 }).map((_, index) => (
                    <tr key={index} className="animate-pulse border-b border-slate-100">
                      <td colSpan={6} className="px-3 py-3">
                        <div className="h-5 rounded bg-slate-200" />
                      </td>
                    </tr>
                  ))
                ) : paginatedRequests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center">
                      <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-500">
                        <Filter size={20} />
                      </div>
                      <p className="m-0 mt-3 text-sm font-semibold text-slate-700">No leave requests found</p>
                      <p className="m-0 mt-1 text-sm text-slate-500">File a request or adjust your filters to see history.</p>
                    </td>
                  </tr>
                ) : (
                  paginatedRequests.map((request, index) => (
                    <tr key={request.id} className="border-b border-slate-100 transition hover:bg-slate-50">
                      <td className="px-3 py-3 text-sm font-semibold text-slate-600">
                        {(safePage - 1) * pageSize + index + 1}
                      </td>
                      <td className="px-3 py-3 text-sm text-slate-800">{request.leaveType}</td>
                      <td className="px-3 py-3 text-sm text-slate-600">
                        {formatDateDisplay(request.startDate)} - {formatDateDisplay(request.endDate)}
                      </td>
                      <td className="px-3 py-3 text-sm text-slate-600">{formatDurationLabel(request.numberOfDays)}</td>
                      <td className="px-3 py-3"><LeaveStatusBadge status={request.status} /></td>
                      <td className="max-w-[260px] truncate px-3 py-3 text-sm text-slate-600">{getLeaveReasonDisplay(request.reason, request.leaveType) || "No reason provided"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="m-0 text-sm text-slate-500">
            Showing {filteredRequests.length === 0 ? 0 : (safePage - 1) * pageSize + 1} to {Math.min(safePage * pageSize, filteredRequests.length)} of {filteredRequests.length} requests
          </p>
          <Pagination currentPage={safePage} totalPages={totalPages} onPageChange={setCurrentPage} />
        </div>
      </section>

      <LeaveRequestModal
        open={modalOpen}
        user={user}
        leaveTypes={LEAVE_TYPES}
        isSubmitting={submitting}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSubmitRequest}
      />
        </>
      ) : activeTab === "travel" ? (
        <TravelOrderWorkspace
          user={user}
          title="Travel Order Requests"
          description="Submit travel orders and monitor the status of each official trip request."
          submitLabel="Submit Travel Order"
          onPendingCountChange={(count) => updateModulePendingCount("travel", count)}
        />
      ) : activeTab === "passSlip" ? (
        <PassSlipWorkspace
          user={user}
          title="Pass Slip Requests"
          description="Submit pass slips and monitor the status of your outgoing requests."
          submitLabel="Submit Pass Slip"
          showDivisionFilter={false}
          onPendingCountChange={(count) => updateModulePendingCount("passSlip", count)}
        />
      ) : activeTab === "cto" ? (
        <CompensatoryWorkspace
          user={user}
          title="Compensatory Time Off Requests"
          description="Submit compensatory time off requests and track their status in real time."
          submitLabel="Submit Compensatory Time Off"
          showEmployeeFilter={false}
          onPendingCountChange={(count) => updateModulePendingCount("cto", count)}
        />
      ) : activeTab === "overtime" ? (
        <OvertimeWorkspace
          user={user}
          title="Overtime Requests"
          description="Submit overtime requests and track their status in real time."
          submitLabel="Submit Overtime Request"
          showEmployeeFilter={false}
        />
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-500">
            {(() => {
              const ActiveIcon = requestTabs.find((tab) => tab.key === activeTab)?.icon || FilePenLine;
              return <ActiveIcon size={22} />;
            })()}
          </div>
          <h3 className="m-0 mt-4 text-base font-semibold text-slate-950">
            {requestTabs.find((tab) => tab.key === activeTab)?.label}
          </h3>
          <p className="m-0 mt-1 text-sm text-slate-500">No records found.</p>
        </section>
      )}
    </div>
  );
}


