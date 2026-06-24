import React, { useEffect, useMemo, useState } from "react";
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  ClipboardList,
  FileText,
  LayoutDashboard,
  XCircle,
} from "lucide-react";
import Card, {
  CardContent,
} from "../../components/UI/card";
import DashboardWelcomeBanner from "../../components/dashboard/DashboardWelcomeBanner";
import RoleWorkspacePage from "../../components/layout/RoleWorkspacePage";
import EmployeeLeaveWorkspace from "../../module/leave/EmployeeLeaveWorkspace";
import AttendanceManagementWorkspace from "../../module/attendance/AttendanceManagementWorkspace";
import PayslipWorkspace from "../../module/payroll/PayslipWorkspace";
import EmployeeIpcrWorkspace from "../../module/performance/EmployeeIpcrWorkspace";
import {
  LEAVE_REQUESTS_CHANGED_EVENT,
  fetchLeaveCredits,
  fetchLeaveRequests,
} from "../../services/leaveService";
import {
  isPendingRequestStatus,
  matchesUserRecordScope,
  normalizeLeaveStatus,
} from "../../utils/leaveHelpers";

const numberFormatter = new Intl.NumberFormat("en-US");
const monthFormatter = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
});

const dayLabels = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

function formatBalanceValue(value) {
  const numericValue = Number(value);
  return Number.isFinite(numericValue) ? numericValue.toFixed(2) : "0.00";
}

function isSameMonth(value, referenceDate) {
  const parsed = new Date(value || "");

  return !Number.isNaN(parsed.getTime())
    && parsed.getFullYear() === referenceDate.getFullYear()
    && parsed.getMonth() === referenceDate.getMonth();
}

function isSameDay(left, right) {
  return left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate();
}

function buildMonthCells(viewDate) {
  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];

  for (let index = 0; index < firstDay; index += 1) {
    cells.push({ key: `blank-${index}`, empty: true });
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({
      key: `day-${day}`,
      day,
      date: new Date(year, month, day),
    });
  }

  return cells;
}

function DashboardStatCard({ icon: Icon, label, value, helper, tone, loading }) {
  return (
    <Card className={`overflow-hidden border bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md ${tone.border}`}>
      <CardContent className="min-h-[154px] px-5 py-4">
        <div className="flex items-center gap-3">
          <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl border ${tone.icon}`}>
            <Icon size={16} />
          </div>
          <p className="m-0 text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500">{label}</p>
        </div>
        <div className="mt-5 text-center">
          {loading ? <div className="mx-auto h-9 w-16 animate-pulse rounded-lg bg-slate-200" /> : (
            <strong className="text-4xl font-semibold text-slate-900">{value}</strong>
          )}
          <p className="m-0 mt-3 text-sm text-slate-600">{helper}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function EmployeeDashboardCalendar() {
  const today = useMemo(() => new Date(), []);
  const [viewDate, setViewDate] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const cells = useMemo(() => buildMonthCells(viewDate), [viewDate]);
  const monthLabel = useMemo(() => monthFormatter.format(viewDate), [viewDate]);

  const changeMonth = (offset) => {
    setViewDate((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1));
  };

  return (
    <Card className="overflow-hidden border-slate-200/80 bg-white shadow-sm">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="m-0 text-[11px] font-bold uppercase tracking-[0.18em] text-rose-700">Calendar</p>
            <h3 className="m-0 mt-2 text-base font-semibold text-slate-950">{monthLabel}</h3>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => changeMonth(-1)}
              className="grid h-9 w-9 place-items-center rounded-xl border border-sky-100 bg-sky-50 text-slate-600 transition hover:border-sky-200 hover:bg-sky-100"
              aria-label="Previous month"
            >
              <ChevronLeft size={17} />
            </button>
            <button
              type="button"
              onClick={() => changeMonth(1)}
              className="grid h-9 w-9 place-items-center rounded-xl border border-sky-100 bg-sky-50 text-slate-600 transition hover:border-sky-200 hover:bg-sky-100"
              aria-label="Next month"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-7 gap-2">
          {dayLabels.map((day) => (
            <div key={day} className="pb-3 text-center text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              {day}
            </div>
          ))}
          {cells.map((cell) => {
            if (cell.empty) {
              return <div key={cell.key} className="min-h-[42px]" />;
            }

            const isToday = isSameDay(cell.date, today);

            return (
              <button
                key={cell.key}
                type="button"
                className={`min-h-[40px] rounded-xl border text-sm font-semibold transition hover:-translate-y-0.5 hover:shadow-sm ${
                  isToday
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : "border-slate-200 bg-slate-50 text-slate-900 hover:border-slate-300"
                }`}
              >
                {cell.day}
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function LeaveBalanceSummary({ leaveCredits, loading }) {
  const getCredit = (type, code) => (
    leaveCredits.find((credit) => credit.type === type || String(credit.code || "").toUpperCase() === code) || {}
  );
  const balances = [
    {
      label: "Vacation Leave",
      credit: getCredit("Vacation Leave", "VL"),
      icon: CalendarDays,
    },
    {
      label: "Sick Leave",
      credit: getCredit("Sick Leave", "SL"),
      icon: CalendarClock,
    },
  ];

  return (
    <Card className="overflow-hidden border-slate-200/80 bg-white shadow-sm">
      <CardContent className="p-5">
        <p className="m-0 text-[11px] font-bold uppercase tracking-[0.18em] text-rose-700">Leave Balance</p>
        <h3 className="m-0 mt-2 text-base font-semibold text-slate-950">Summary</h3>

        <div className="mt-4 space-y-3">
          {balances.map(({ label, credit, icon: Icon }) => (
            <div key={label} className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-4">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-emerald-100 bg-emerald-50 text-emerald-700">
                <Icon size={17} />
              </div>
              <div>
                <p className="m-0 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">{label}</p>
                {loading ? (
                  <div className="mt-2 h-7 w-20 animate-pulse rounded-lg bg-slate-200" />
                ) : (
                  <strong className="mt-1 block text-2xl font-semibold leading-none text-slate-900">
                    {formatBalanceValue(credit.remaining)}
                  </strong>
                )}
                <p className="m-0 mt-1 text-xs text-slate-500">
                  {formatBalanceValue(credit.total)} total | {formatBalanceValue(credit.used)} used
                </p>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function EmployeeDashboardOverview({ user }) {
  const [leaveCredits, setLeaveCredits] = useState([]);
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const loadDashboard = async () => {
      setLoading(true);

      try {
        const [creditResult, requestResult] = await Promise.allSettled([
          fetchLeaveCredits(),
          fetchLeaveRequests(),
        ]);

        if (!active) {
          return;
        }

        setLeaveCredits(
          creditResult.status === "fulfilled" && Array.isArray(creditResult.value?.credits?.balances)
            ? creditResult.value.credits.balances
            : []
        );
        setLeaveRequests(
          requestResult.status === "fulfilled" && Array.isArray(requestResult.value?.requests)
            ? requestResult.value.requests.filter((request) => matchesUserRecordScope(request, user))
            : []
        );
        setError(
          creditResult.status === "rejected" || requestResult.status === "rejected"
            ? "Some dashboard data could not be loaded."
            : ""
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadDashboard();
    window.addEventListener(LEAVE_REQUESTS_CHANGED_EVENT, loadDashboard);

    return () => {
      active = false;
      window.removeEventListener(LEAVE_REQUESTS_CHANGED_EVENT, loadDashboard);
    };
  }, [user]);

  const requestStats = useMemo(() => {
    const now = new Date();
    const approved = leaveRequests.filter((request) => normalizeLeaveStatus(request.status) === "Approved").length;
    const rejected = leaveRequests.filter((request) => {
      const status = normalizeLeaveStatus(request.status);
      return status === "Rejected" || status === "Cancelled";
    }).length;
    const filedThisMonth = leaveRequests.filter((request) => isSameMonth(request.dateFiled || request.startDate, now)).length;
    const approvalRate = leaveRequests.length > 0 ? Math.round((approved / leaveRequests.length) * 100) : 0;

    return {
      total: leaveRequests.length,
      filedThisMonth,
      pending: leaveRequests.filter((request) => isPendingRequestStatus(request.status)).length,
      approved,
      rejected,
      approvalRate,
    };
  }, [leaveRequests]);
  const welcomeName = user?.full_name || user?.username || "Employee";

  return (
    <div className="mx-auto max-w-none space-y-5">
      <DashboardWelcomeBanner name={welcomeName} />

      {error ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
          {error}
        </div>
      ) : null}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <DashboardStatCard
          icon={ClipboardList}
          label="My Requests"
          value={numberFormatter.format(requestStats.total)}
          helper={`${numberFormatter.format(requestStats.filedThisMonth)} filed this month`}
          tone={{ border: "border-slate-200", icon: "border-slate-200 bg-slate-50 text-slate-600" }}
          loading={loading}
        />
        <DashboardStatCard
          icon={Clock3}
          label="Pending"
          value={numberFormatter.format(requestStats.pending)}
          helper="Requests still waiting for review"
          tone={{ border: "border-amber-200", icon: "border-amber-200 bg-amber-50 text-amber-700" }}
          loading={loading}
        />
        <DashboardStatCard
          icon={CheckCircle2}
          label="Approved"
          value={numberFormatter.format(requestStats.approved)}
          helper={`${requestStats.approvalRate}% approval rate`}
          tone={{ border: "border-emerald-200", icon: "border-emerald-200 bg-emerald-50 text-emerald-700" }}
          loading={loading}
        />
        <DashboardStatCard
          icon={XCircle}
          label="Rejected"
          value={numberFormatter.format(requestStats.rejected)}
          helper={`${numberFormatter.format(requestStats.rejected)} rejected/cancelled request(s)`}
          tone={{ border: "border-rose-200", icon: "border-rose-200 bg-rose-50 text-rose-700" }}
          loading={loading}
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-[1fr_1fr]">
        <EmployeeDashboardCalendar />
        <LeaveBalanceSummary leaveCredits={leaveCredits} loading={loading} />
      </section>
    </div>
  );
}

const navigationItems = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, path: "/employee/dashboard" },
  { key: "attendance", label: "Attendance", icon: Clock3, path: "/employee/attendance" },
  { key: "leave", label: "Leave Request", icon: CalendarClock, path: "/employee/leave-request" },
  { key: "notifications", label: "Notifications", path: "/employee/notifications", hidden: true },
  { key: "ipcr", label: "My IPCR", icon: ClipboardList, path: "/employee/ipcr" },
  { key: "payslip", label: "Payslip", icon: FileText, path: "/employee/payslip" },
];

const modules = {
  dashboard: {
    title: "Employee Dashboard",
    description: "Keep track of your requests, attendance, payslips, and profile details in one place.",
    hidePageIntro: true,
    render: ({ user }) => <EmployeeDashboardOverview user={user} />,
  },
  profile: {
    title: "Profile",
    description: "A quick view of the information linked to your HRIS account.",
    cards: [
      {
        title: "Account Profile",
        description: "Core identity and employment details",
        items: [
          { label: "Full name", helper: props => props, value: "" },
        ],
      },
    ],
  },
  leave: {
    title: "Leave Request",
    description: "Prepare, submit, and monitor leave requests from your employee workspace.",
    render: ({ user }) => <EmployeeLeaveWorkspace user={user} />,
  },
  payslip: {
    title: "Payslip",
    description: "Generate and review your available payslip based on paid payroll records.",
    hidePageIntro: true,
    render: () => <PayslipWorkspace mode="employee" />,
  },
  attendance: {
    title: "My Attendance",
    description: "View personal attendance logs, DTR forms, printable records, and daily log history.",
    hidePageIntro: true,
    render: ({ user }) => <AttendanceManagementWorkspace user={user} mode="employee" />,
  },
  ipcr: {
    title: "My IPCR",
    description: "View and update your Individual Performance Commitment and Review records.",
    hidePageIntro: true,
    render: () => <EmployeeIpcrWorkspace />,
  },
  rewards: {
    title: "Rewards",
    description: "Review recognitions and contributions recorded for your profile.",
    table: {
      title: "Recognition History",
      description: "Recent rewards and acknowledgements.",
      columns: [
        { key: "award", header: "Reward", render: (row) => row.award },
        { key: "date", header: "Date", render: (row) => row.date },
        { key: "source", header: "Source", render: (row) => row.source },
      ],
      rows: [
        { id: 1, award: "Service Excellence", date: "2026-03-15", source: "HR Head Office" },
        { id: 2, award: "Attendance Milestone", date: "2026-01-28", source: "Division Office" },
        { id: 3, award: "Team Support Citation", date: "2025-12-10", source: "Chief" },
      ],
    },
  },
};

export default function EmployeeDashboard(props) {
  const profileModule = {
    ...modules.profile,
    cards: [
      {
        title: "Account Profile",
        description: "Core identity and employment details",
        items: [
          { label: "Full name", helper: "Employee record linked to your login.", value: props.user?.full_name || "N/A" },
          { label: "Email", helper: "Primary email used for HRIS notifications.", value: props.user?.email || "N/A" },
          { label: "Division", helper: "Current division assignment.", value: props.user?.division || "Unassigned" },
        ],
      },
    ],
  };

  return (
    <RoleWorkspacePage
      {...props}
      portalLabel=""
      navigationItems={navigationItems}
      modules={{ ...modules, profile: profileModule }}
    />
  );
}
