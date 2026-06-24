import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  Award,
  BadgeCheck,
  Building2,
  CalendarRange,
  ClipboardCheck,
  FileText,
  LayoutDashboard,
  LineChart,
  MessageCircle,
  Users,
} from "lucide-react";
import DashboardWelcomeBanner from "../../components/dashboard/DashboardWelcomeBanner";
import RoleWorkspacePage from "../../components/layout/RoleWorkspacePage";
import LeaveDashboard from "../../module/leave/LeaveDashboard";
import AttendanceManagementWorkspace from "../../module/attendance/AttendanceManagementWorkspace";
import OvertimeWorkspace from "../../module/overtime/Overtime";
import EmployeeOpcrWorkspace from "../../module/performance/OPCR Management/EmployeeOpcrWorkspace";
import BubbleChat from "../../components/bubble_chat/bubble_chat";
import AdminStatCard from "../../components/dashboard/AdminStatCard";
import AnalyticsBarChart from "../../components/chart/barchart";
import AnalyticsPieChart from "../../components/chart/piechart";
import { getEmployees } from "../../services/api";

const navigationItems = [
  { type: "section", label: "Main" },
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, path: "/regionaldirector/dashboard" },
  { key: "employees", label: "Employees", icon: Users, path: "/regionaldirector/employees" },
  { type: "section", label: "Communication" },
  { key: "messages", label: "Messages", icon: MessageCircle, path: "/regionaldirector/messages" },
  { key: "notifications", label: "Notifications", path: "/regionaldirector/notifications", hidden: true },
  { type: "section", label: "Masterfiles" },
  {
    key: "rewards",
    label: "Rewards & Recognition",
    icon: Award,
    path: "/regionaldirector/rewards",
    children: [
      { key: "loyaltyAwards", label: "Loyalty Awards", path: "/regionaldirector/rewards/loyalty-awards" },
      { key: "certificates", label: "Certificates", path: "/regionaldirector/rewards/certificates" },
    ],
  },
  {
    key: "attendance",
    label: "Attendance",
    icon: ClipboardCheck,
    path: "/regionaldirector/attendance/overtime",
    children: [
      { key: "overtime", label: "Overtime", path: "/regionaldirector/attendance/overtime" },
    ],
  },
  {
    key: "leave",
    label: "Leave Management",
    icon: CalendarRange,
    path: "/regionaldirector/leave",
    children: [
      { key: "leave", label: "Leave", path: "/regionaldirector/leave", exact: true },
      { key: "travel", label: "Travel Order", path: "/regionaldirector/leave/travel-order" },
      { key: "cto", label: "Compensatory Time Off", path: "/regionaldirector/leave/compensatory-time-off" },
      { key: "passSlip", label: "Pass Slips", path: "/regionaldirector/leave/pass-slips" },
    ],
  },
  {
    key: "payroll",
    label: "Payroll",
    icon: FileText,
    path: "/regionaldirector/payroll/generate",
    children: [
      { key: "payrollGenerate", label: "Generate Payroll", path: "/regionaldirector/payroll/generate" },
      { key: "payrollRecords", label: "Payslip", path: "/regionaldirector/payroll/payslip" },
      { key: "payrollLoan", label: "Loan", path: "/regionaldirector/payroll/loan" },
      { key: "payrollCashAdvance", label: "Cash Advance", path: "/regionaldirector/payroll/cash-advance" },
    ],
  },
  {
    key: "performance",
    label: "Performance",
    icon: LineChart,
    path: "/regionaldirector/performance",
    children: [
      { key: "assignEmployeeIpcr", label: "IPCR", path: "/regionaldirector/performance/employee-ipcr" },
      { key: "ipcrTemplates", label: "Templates", path: "/regionaldirector/performance/ipcr-templates" },
      { key: "assignDivisionOpcr", label: "OPCR", path: "/regionaldirector/performance/division-opcr" },
    ],
  },
  { type: "section", label: "Reports & Analytics" },
  { key: "reports", label: "Reports", icon: FileText, path: "/regionaldirector/reports" },
  { key: "legacyAttendance", label: "Attendance", icon: ClipboardCheck, path: "/regionaldirector/attendance", hidden: true },
];

const numberFormatter = new Intl.NumberFormat("en-US");
const PIE_COLORS = ["#0f766e", "#0ea5e9", "#f59e0b", "#10b981", "#334155"];

function RegionalOvertimeWorkspace({ user }) {
  const [employees, setEmployees] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const loadEmployees = async () => {
      try {
        const result = await getEmployees();
        if (!active) {
          return;
        }

        setEmployees(Array.isArray(result?.employees) ? result.employees : []);
        setError("");
      } catch (requestError) {
        if (active) {
          setEmployees([]);
          setError(requestError.response?.data?.message || "Unable to load employee options for overtime.");
        }
      }
    };

    void loadEmployees();

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-4">
      {error ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
          {error}
        </div>
      ) : null}
      <OvertimeWorkspace
        user={user}
        employees={employees}
        title="Overtime Management"
        description="File, review, and monitor regional overtime requests."
        submitLabel="File Overtime Request"
      />
    </div>
  );
}

function moduleCards(description) {
  return [
    {
      title: "Role Workspace",
      description,
      items: [
        { label: "Dashboard aligned", helper: "This section follows the Admin sidebar structure for consistent navigation.", value: "Ready" },
        { label: "Regional scope", helper: "Regional Director access remains limited to review and visibility workflows.", value: "Scoped" },
        { label: "Reporting", helper: "Use Reports and Leave Management for regional operating signals.", value: "Available" },
      ],
    },
  ];
}

function RegionalDirectorOverview({ user }) {
  const statCards = [
    {
      label: "Pending Approvals",
      value: numberFormatter.format(9),
      icon: ClipboardCheck,
      accent: "from-teal-500 via-teal-600 to-emerald-500",
      iconTone: "bg-gradient-to-br from-teal-500 to-emerald-600",
      glow: "bg-teal-200",
    },
    {
      label: "Reviewed Leaves",
      value: numberFormatter.format(18),
      icon: BadgeCheck,
      accent: "from-sky-500 via-sky-600 to-cyan-500",
      iconTone: "bg-gradient-to-br from-sky-500 to-cyan-600",
      glow: "bg-sky-200",
    },
    {
      label: "Travel Orders",
      value: numberFormatter.format(7),
      icon: FileText,
      accent: "from-amber-400 via-amber-500 to-orange-500",
      iconTone: "bg-gradient-to-br from-amber-400 to-orange-500",
      glow: "bg-amber-200",
    },
    {
      label: "Division",
      value: numberFormatter.format(4),
      icon: Building2,
      accent: "from-indigo-500 via-sky-600 to-cyan-500",
      iconTone: "bg-gradient-to-br from-indigo-500 to-sky-600",
      glow: "bg-indigo-200",
    },
    {
      label: "Resolution Rate",
      value: "91%",
      icon: Activity,
      accent: "from-emerald-500 via-emerald-600 to-lime-500",
      iconTone: "bg-gradient-to-br from-emerald-500 to-lime-600",
      glow: "bg-emerald-200",
    },
  ];

  const barDatasets = [
    {
      id: "approvals",
      label: "Approval Workload",
      shortLabel: "Approvals",
      description: "Monthly regional action volume for leave, travel, and pass slip requests.",
      xKey: "month",
      data: [
        { month: "Jan", leave: 21, travel: 8, passSlip: 14 },
        { month: "Feb", leave: 24, travel: 9, passSlip: 12 },
        { month: "Mar", leave: 19, travel: 11, passSlip: 16 },
        { month: "Apr", leave: 27, travel: 10, passSlip: 15 },
        { month: "May", leave: 23, travel: 7, passSlip: 13 },
        { month: "Jun", leave: 25, travel: 12, passSlip: 17 },
      ],
      bars: [
        { dataKey: "leave", name: "Leave", color: "#0f766e" },
        { dataKey: "travel", name: "Travel", color: "#0ea5e9" },
        { dataKey: "passSlip", name: "Pass Slip", color: "#f59e0b" },
      ],
    },
    {
      id: "turnaround",
      label: "Turnaround Time",
      shortLabel: "Turnaround",
      description: "Average completion speed by division against the regional review target.",
      xKey: "division",
      data: [
        { division: "Finance", withinTarget: 92, delayed: 8 },
        { division: "Admin", withinTarget: 88, delayed: 12 },
        { division: "Mine Safety", withinTarget: 95, delayed: 5 },
        { division: "Monitoring", withinTarget: 90, delayed: 10 },
      ],
      yAxisFormatter: (value) => `${value}%`,
      valueFormatter: (value) => `${value}%`,
      bars: [
        { dataKey: "withinTarget", name: "Within target", color: "#10b981" },
        { dataKey: "delayed", name: "Delayed", color: "#f59e0b" },
      ],
    },
  ];

  const pieDatasets = [
    {
      id: "status",
      label: "Approval Status",
      shortLabel: "Status",
      description: "Current distribution of items routed for regional director visibility.",
      centerLabel: "Items",
      data: [
        { name: "Pending", value: 9, color: PIE_COLORS[2] },
        { name: "Reviewed", value: 18, color: PIE_COLORS[0] },
        { name: "Approved", value: 31, color: PIE_COLORS[3] },
        { name: "Returned", value: 4, color: PIE_COLORS[4] },
      ],
    },
    {
      id: "division",
      label: "Division Distribution",
      shortLabel: "Division",
      description: "Requests grouped by accountable division.",
      centerLabel: "Requests",
      data: [
        { name: "Finance", value: 16, color: PIE_COLORS[0] },
        { name: "Admin", value: 12, color: PIE_COLORS[1] },
        { name: "Mine Safety", value: 19, color: PIE_COLORS[2] },
        { name: "Monitoring", value: 15, color: PIE_COLORS[3] },
      ],
    },
  ];

  const welcomeName = user?.full_name || user?.username || "Regional Director";

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <DashboardWelcomeBanner name={welcomeName} />

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((stat, index) => (
          <AdminStatCard key={stat.label} stat={stat} index={index} />
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.08 }}
        >
          <AnalyticsBarChart
            title="Regional Operations"
            description="Compare regional approval workload and turnaround time."
            datasets={barDatasets}
          />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.12 }}
        >
          <AnalyticsPieChart
            title="Workforce Distribution"
            description="Review regional requests by status and accountable division."
            datasets={pieDatasets}
          />
        </motion.div>
      </div>

    </div>
  );
}

const modules = {
  dashboard: {
    title: "Regional Director Dashboard",
    description: "Review approvals, monitor regional operations, and keep leadership visibility high across divisions.",
    hidePageIntro: true,
    render: ({ user }) => <RegionalDirectorOverview user={user} />,
  },
  leave: {
    title: "Leave",
    description: "Monitor leave requests, travel orders, pass slips, and compensatory time off records from the regional director workspace.",
    hidePageIntro: true,
    render: ({ user }) => (
      <LeaveDashboard
        user={user}
        leaveRequestLayout="management"
        activeView="leave"
        showRequestTabs={false}
      />
    ),
  },
  travel: {
    title: "Travel Order",
    description: "Monitor travel orders from the regional director workspace.",
    hidePageIntro: true,
    render: ({ user }) => (
      <LeaveDashboard
        user={user}
        leaveRequestLayout="management"
        activeView="travel"
        showRequestTabs={false}
      />
    ),
  },
  cto: {
    title: "Compensatory Time Off",
    description: "Monitor compensatory time off records from the regional director workspace.",
    hidePageIntro: true,
    render: ({ user }) => (
      <LeaveDashboard
        user={user}
        leaveRequestLayout="management"
        activeView="cto"
        showRequestTabs={false}
      />
    ),
  },
  passSlip: {
    title: "Pass Slips",
    description: "Monitor pass slip records from the regional director workspace.",
    hidePageIntro: true,
    render: ({ user }) => (
      <LeaveDashboard
        user={user}
        leaveRequestLayout="management"
        activeView="passSlip"
        showRequestTabs={false}
      />
    ),
  },
  attendance: {
    title: "Attendance Monitoring",
    description: "Review regional attendance logs, missing records, summaries, and printable DTR reports.",
    hidePageIntro: true,
    render: ({ user }) => <AttendanceManagementWorkspace user={user} mode="regionaldirector" />,
  },
  legacyAttendance: {
    title: "Attendance Monitoring",
    description: "Review regional attendance logs, missing records, summaries, and printable DTR reports.",
    hidePageIntro: true,
    render: ({ user }) => <AttendanceManagementWorkspace user={user} mode="regionaldirector" />,
  },
  overtime: {
    title: "Overtime Management",
    description: "File, review, and monitor regional overtime requests.",
    hidePageIntro: true,
    render: ({ user }) => <RegionalOvertimeWorkspace user={user} />,
  },
  employees: {
    title: "Employees",
    description: "Review regional employee visibility and staffing context.",
    cards: moduleCards("Employee management remains governed by HR/Admin workflows."),
  },
  messages: {
    title: "Messages",
    description: "Coordinate regional conversations and employee communication.",
    hidePageIntro: true,
    render: ({ user }) => <BubbleChat user={user} />,
  },
  rewards: {
    title: "Rewards & Recognition",
    description: "Review recognition-related workspace links.",
    cards: moduleCards("Recognition records remain governed by HR/Admin workflows."),
  },
  loyaltyAwards: {
    title: "Loyalty Awards",
    description: "Review loyalty award context for the region.",
    cards: moduleCards("Loyalty award processing remains governed by HR/Admin workflows."),
  },
  certificates: {
    title: "Certificates",
    description: "Review certificate context for the region.",
    cards: moduleCards("Certificate preparation remains governed by HR/Admin workflows."),
  },
  payrollGenerate: {
    title: "Generate Payroll",
    description: "Review payroll workspace availability.",
    cards: moduleCards("Payroll generation remains governed by HR/Admin workflows."),
  },
  payrollRecords: {
    title: "Payslip",
    description: "Review payroll record workspace availability.",
    cards: moduleCards("Payslip management remains governed by HR/Admin workflows."),
  },
  payrollLoan: {
    title: "Loan",
    description: "Review loan workspace availability.",
    cards: moduleCards("Loan request review remains governed by HR workflows."),
  },
  payrollCashAdvance: {
    title: "Cash Advance",
    description: "Review cash advance workspace availability.",
    cards: moduleCards("Cash advance processing remains governed by HR/Admin workflows."),
  },
  performance: {
    title: "Performance",
    description: "Review performance workspace links.",
    cards: moduleCards("Performance assignment remains governed by HR/Admin workflows."),
  },
  assignEmployeeIpcr: {
    title: "IPCR",
    description: "Review Employee IPCR workspace availability.",
    cards: moduleCards("Employee IPCR assignment remains governed by HR/Admin workflows."),
  },
  ipcrTemplates: {
    title: "Templates",
    description: "Review performance template workspace availability.",
    cards: moduleCards("Template maintenance remains governed by HR/Admin workflows."),
  },
  assignDivisionOpcr: {
    title: "OPCR",
    description: "View and submit assigned OPCR accomplishments and verification documents.",
    hidePageIntro: true,
    render: () => <EmployeeOpcrWorkspace />,
  },
  reports: {
    title: "Reports",
    description: "Review regional reports and operating signals.",
    hidePageIntro: true,
    render: ({ user }) => <RegionalDirectorOverview user={user} />,
  },
  analytics: {
    title: "Regional Analytics",
    description: "A compact view of workforce activity across the region.",
    cards: [
      {
        title: "Analytics Highlights",
        description: "Current regional snapshots",
        items: [
          { label: "Approval turnaround", helper: "Regional median dropped by 0.6 days this month.", value: "Improving" },
          { label: "Absence trend", helper: "Absence volume is steady compared to last cycle.", value: "Stable" },
          { label: "Division compliance", helper: "Most units remain above 90% completion.", value: "3 of 4" },
        ],
      },
    ],
  },
};

export default function RegionalDashboard(props) {
  return (
    <RoleWorkspacePage
      {...props}
      portalLabel="Regional Director Workspace"
      navigationItems={navigationItems}
      modules={modules}
      contentClassName="space-y-4 p-6"
    />
  );
}
