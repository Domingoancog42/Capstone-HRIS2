import React, { useEffect, useState } from "react";
import {
  Award,
  BriefcaseBusiness,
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
import { getEmployees } from "../../services/api";
import TeamOverview from "./teamoverview";

function ChiefOvertimeWorkspace({ user }) {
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
        description="File, review, and monitor division overtime requests."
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
        { label: "Role scope", helper: "Chief access remains limited to division-safe records and review workflows.", value: "Scoped" },
        { label: "Reporting", helper: "Use Reports and Leave Management for operational visibility.", value: "Available" },
      ],
    },
  ];
}

const navigationItems = [
  { type: "section", label: "Main" },
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, path: "/chief/dashboard" },
  { key: "employees", label: "Employees", icon: Users, path: "/chief/employees" },
  { type: "section", label: "Communication" },
  { key: "messages", label: "Messages", icon: MessageCircle, path: "/chief/messages" },
  { key: "notifications", label: "Notifications", path: "/chief/notifications", hidden: true },
  { type: "section", label: "Masterfiles" },
  {
    key: "rewards",
    label: "Rewards & Recognition",
    icon: Award,
    path: "/chief/rewards",
    children: [
      { key: "loyaltyAwards", label: "Loyalty Awards", path: "/chief/rewards/loyalty-awards" },
      { key: "certificates", label: "Certificates", path: "/chief/rewards/certificates" },
    ],
  },
  {
    key: "attendance",
    label: "Attendance",
    icon: ClipboardCheck,
    path: "/chief/attendance/overtime",
    children: [
      { key: "overtime", label: "Overtime", path: "/chief/attendance/overtime" },
    ],
  },
  {
    key: "leave",
    label: "Leave Management",
    icon: CalendarRange,
    path: "/chief/leave",
    children: [
      { key: "leave", label: "Leave", path: "/chief/leave", exact: true },
      { key: "travel", label: "Travel Order", path: "/chief/leave/travel-order" },
      { key: "cto", label: "Compensatory Time Off", path: "/chief/leave/compensatory-time-off" },
      { key: "passSlip", label: "Pass Slips", path: "/chief/leave/pass-slips" },
    ],
  },
  {
    key: "payroll",
    label: "Payroll",
    icon: FileText,
    path: "/chief/payroll/generate",
    children: [
      { key: "payrollGenerate", label: "Generate Payroll", path: "/chief/payroll/generate" },
      { key: "payrollRecords", label: "Payslip", path: "/chief/payroll/payslip" },
      { key: "payrollLoan", label: "Loan", path: "/chief/payroll/loan" },
      { key: "payrollCashAdvance", label: "Cash Advance", path: "/chief/payroll/cash-advance" },
    ],
  },
  {
    key: "performance",
    label: "Performance",
    icon: LineChart,
    path: "/chief/performance",
    children: [
      { key: "assignEmployeeIpcr", label: "IPCR", path: "/chief/performance/employee-ipcr" },
      { key: "ipcrTemplates", label: "Templates", path: "/chief/performance/ipcr-templates" },
      { key: "assignDivisionOpcr", label: "OPCR", path: "/chief/performance/division-opcr" },
    ],
  },
  { type: "section", label: "Reports & Analytics" },
  { key: "reports", label: "Reports", icon: FileText, path: "/chief/reports" },
  { key: "team", label: "Team Overview", icon: Users, path: "/chief/team", hidden: true },
  { key: "legacyAttendance", label: "Attendance", icon: ClipboardCheck, path: "/chief/attendance", hidden: true },
];

const modules = {
  dashboard: {
    title: "Chief Dashboard",
    description: "Track division output, pending approvals, and staffing priorities from one operational view.",
    render: ({ user }) => (
      <DashboardWelcomeBanner name={user?.full_name || user?.username || "Chief"} />
    ),
    metrics: [
      { label: "Team Members", value: "24", helper: "Employees currently assigned to this division.", icon: Users, tone: "bg-teal-700" },
      { label: "Pending Reviews", value: "7", helper: "Requests waiting for chief action.", icon: ClipboardCheck, tone: "bg-sky-700" },
      { label: "Priority Tasks", value: "3", helper: "Division initiatives on the current sprint.", icon: BriefcaseBusiness, tone: "bg-emerald-700" },
      { label: "Coverage", value: "96%", helper: "Attendance and staffing readiness this week.", icon: BriefcaseBusiness, tone: "bg-amber-700" },
    ],
    cards: [
      {
        title: "Immediate Focus",
        description: "What needs attention today",
        icon: ClipboardCheck,
        tone: "bg-slate-900",
        items: [
          { label: "Approve leave endorsements", helper: "2 requests are due before the next payroll cut-off.", value: "2 due" },
          { label: "Review team notes", helper: "Mid-cycle coaching summaries are waiting for sign-off.", value: "4 drafts" },
          { label: "Update staffing brief", helper: "Regional office requested an updated resource snapshot.", value: "1 brief" },
        ],
      },
      {
        title: "Division Health",
        description: "Operational signals for the week",
        icon: BriefcaseBusiness,
        tone: "bg-teal-700",
        items: [
          { label: "Attendance variance", helper: "No critical staffing gaps recorded in the last 5 workdays.", value: "Low" },
          { label: "Escalations", helper: "Most employee issues have been resolved within SLA.", value: "1 open" },
          { label: "Training progress", helper: "Mandatory policy refreshers remain on track.", value: "88%" },
        ],
      },
    ],
  },
  leave: {
    title: "Leave",
    description: "Review leave requests, travel orders, pass slips, and compensatory time off records from the chief workspace.",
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
    description: "Review submitted travel orders from the chief workspace.",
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
    description: "Review compensatory time off requests from the chief workspace.",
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
    description: "Review pass slip records from the chief workspace.",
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
    description: "Monitor division attendance, missing logs, DTR records, and daily status trends.",
    hidePageIntro: true,
    render: ({ user }) => <AttendanceManagementWorkspace user={user} mode="chief" />,
  },
  legacyAttendance: {
    title: "Attendance Monitoring",
    description: "Monitor division attendance, missing logs, DTR records, and daily status trends.",
    hidePageIntro: true,
    render: ({ user }) => <AttendanceManagementWorkspace user={user} mode="chief" />,
  },
  overtime: {
    title: "Overtime Management",
    description: "File, review, and monitor division overtime requests.",
    hidePageIntro: true,
    render: ({ user }) => <ChiefOvertimeWorkspace user={user} />,
  },
  employees: {
    title: "Employees",
    description: "Monitor workload and visibility across direct reports.",
    hidePageIntro: true,
    render: ({ user }) => <TeamOverview user={user} />,
  },
  messages: {
    title: "Messages",
    description: "Coordinate division conversations and employee communication.",
    hidePageIntro: true,
    render: ({ user }) => <BubbleChat user={user} />,
  },
  team: {
    title: "Team Overview",
    description: "Monitor workload and visibility across direct reports.",
    hidePageIntro: true,
    render: ({ user }) => <TeamOverview user={user} />,
  },
  rewards: {
    title: "Rewards & Recognition",
    description: "Review recognition-related workspace links.",
    cards: moduleCards("Recognition records remain governed by HR/Admin workflows."),
  },
  loyaltyAwards: {
    title: "Loyalty Awards",
    description: "Review loyalty award context for your division.",
    cards: moduleCards("Loyalty award processing remains governed by HR/Admin workflows."),
  },
  certificates: {
    title: "Certificates",
    description: "Review certificate context for your division.",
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
    description: "Review chief-level reports and division operating signals.",
    cards: moduleCards("Reports are aligned with the Admin sidebar grouping for consistent scanning."),
  },
};

export default function ChiefDashboard(props) {
  return (
    <RoleWorkspacePage
      {...props}
      portalLabel="Chief Workspace"
      navigationItems={navigationItems}
      modules={modules}
      contentClassName="space-y-4 p-6"
    />
  );
}
