import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ClipboardCheck,
  CalendarRange,
  ChevronDown,
  Award,
  FileText,
  LayoutDashboard,
  LineChart,
  Menu,
  MessageCircle,
  ShieldCheck,
  Users,
} from "lucide-react";
import NotificationBadge from "../UI/NotificationBadge";
import {
  fetchLeaveRequests,
  LEAVE_REQUESTS_CHANGED_EVENT,
} from "../../services/leaveService";
import { fetchTravelOrders } from "../../services/travelOrderService";
import { fetchPassSlips } from "../../services/passSlipService";
import { fetchCompensatoryRequests } from "../../services/compensatoryService";
import { fetchOvertimeRequests } from "../../services/overtimeService";
import {
  canViewAllLeaves,
  countPendingRecords,
  matchesUserRecordScope,
} from "../../utils/leaveHelpers";
import { getRoleLabel } from "../../utils/roleRoutes";
import { resolveBackendAssetUrl } from "../../utils/backendAssetUrl";

const defaultNavigationItems = [
  { type: "section", label: "Main" },
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard, path: "/admin/dashboard" },
  { key: "employees", label: "Employees", icon: Users, path: "/admin/employees" },
  { type: "section", label: "Communication" },
  { key: "messages", label: "Messages", icon: MessageCircle, path: "/admin/messages" },
  { key: "notifications", label: "Notifications", path: "/admin/notifications", hidden: true },
  { type: "section", label: "Masterfiles" },
  {
    key: "rewards",
    label: "Rewards & Recognition",
    icon: Award,
    path: "/admin/rewards",
    children: [
      { key: "loyaltyAwards", label: "Loyalty Awards", path: "/admin/rewards/loyalty-awards" },
      { key: "certificates", label: "Certificates", path: "/admin/rewards/certificates" },
    ],
  },
  {
    key: "attendance",
    label: "Attendance",
    icon: ClipboardCheck,
    path: "/admin/attendance",
    children: [
      { key: "attendance", label: "Import Attendance", path: "/admin/attendance", exact: true },
      { key: "overtime", label: "Overtime", path: "/admin/attendance/overtime" },
    ],
  },
  {
    key: "leave",
    label: "Leave Management",
    icon: CalendarRange,
    path: "/admin/leave",
    children: [
      { key: "leave", label: "Leave", path: "/admin/leave", exact: true },
      { key: "travel", label: "Travel Order", path: "/admin/leave/travel-order" },
      { key: "cto", label: "Compensatory Time Off", path: "/admin/leave/compensatory-time-off" },
      { key: "passSlip", label: "Pass Slips", path: "/admin/leave/pass-slips" },
    ],
  },
  {
    key: "payroll",
    label: "Payroll",
    icon: FileText,
    path: "/admin/payroll",
    children: [
      { key: "payrollGenerate", label: "Generate Payroll", path: "/admin/payroll/generate" },
      { key: "payrollRecords", label: "Payslip", path: "/admin/payroll/payslip" },
      { key: "payrollLoan", label: "Loan", path: "/admin/payroll/loan" },
      { key: "payrollCashAdvance", label: "Cash Advance", path: "/admin/payroll/cash-advance" },
    ],
  },
  {
    key: "performance",
    label: "Performance",
    icon: LineChart,
    path: "/admin/performance",
    children: [
      { key: "assignEmployeeIpcr", label: "IPCR", path: "/admin/performance/employee-ipcr" },
      { key: "ipcrTemplates", label: "Templates", path: "/admin/performance/ipcr-templates" },
      { key: "assignDivisionOpcr", label: "OPCR", path: "/admin/performance/division-opcr" },
    ],
  },
  { type: "section", label: "Reports & Analytics" },
  { key: "reports", label: "Reports", icon: FileText, path: "/admin/reports" },
];

const emptyLeavePendingCounts = {
  leave: 0,
  travel: 0,
  overtime: 0,
  cto: 0,
  passSlip: 0,
};

const defaultNavigationStyle = {
  activeItem: "border-transparent bg-teal-700 text-white shadow-md",
  inactiveItem: "border-transparent text-slate-700 hover:bg-slate-50 hover:text-slate-900",
  activeChild: "border-transparent bg-teal-700 text-white shadow-sm",
  inactiveChild: "border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900",
};

export default function Sidebar({
  user,
  activeModule = "dashboard",
  onSelectModule,
  navigationItems = defaultNavigationItems,
  activePath = "",
  onNavigate,
  collapsed = false,
  onToggleCollapse,
  navigationStyle = {},
  variant = "default",
}) {
  const [pendingLeaveCount, setPendingLeaveCount] = useState(0);
  const [pendingAttendanceCount, setPendingAttendanceCount] = useState(0);
  const [pendingLeaveCounts, setPendingLeaveCounts] = useState(emptyLeavePendingCounts);
  const [expandedItems, setExpandedItems] = useState({});
  const userName = user?.full_name || user?.username || "Admin";
  const profileImageUrl = resolveBackendAssetUrl(user?.profile_image || user?.profileImage);
  const canViewPendingLeaves = canViewAllLeaves(user);
  const leaveScopeUser = useMemo(
    () => ({
      employee_id: user?.employee_id || "",
      full_name: user?.full_name || "",
      username: user?.username || "",
    }),
    [user?.employee_id, user?.full_name, user?.username]
  );
  const hasLeaveNavigationItem = useMemo(
    () => navigationItems.some((item) => item.key === "leave" && !item.hidden),
    [navigationItems]
  );
  const resolvedNavigationStyle = useMemo(
    () => ({ ...defaultNavigationStyle, ...navigationStyle }),
    [navigationStyle]
  );
  const isCrimson = variant === "crimson";
  const matchesPath = useMemo(
    () => (path) => {
      const current = String(activePath || "").trim();
      if (!path || !current) {
        return false;
      }

      return current === path || current.startsWith(`${path}/`);
    },
    [activePath]
  );

  useEffect(() => {
    setExpandedItems((current) => {
      let hasChanges = false;
      const next = { ...current };

      navigationItems.forEach((item) => {
        if (!item.children?.length) {
          return;
        }

        const hasActiveChild = item.children.some(
          (child) => matchesPath(child.path) || activeModule === child.key
        );

        if (hasActiveChild && !next[item.key]) {
          next[item.key] = true;
          hasChanges = true;
        }
      });

      return hasChanges ? next : current;
    });
  }, [activeModule, matchesPath, navigationItems]);

  const toggleExpandedItem = (itemKey) => {
    setExpandedItems((current) => ({
      ...current,
      [itemKey]: !current[itemKey],
    }));
  };

  const matchesNavigationItem = (item) => {
    if (!item?.path) {
      return false;
    }

    const current = String(activePath || "").trim();

    if (item.exact) {
      return current === item.path;
    }

    return matchesPath(item.path);
  };

  useEffect(() => {
    if (!hasLeaveNavigationItem) {
      setPendingLeaveCount(0);
      setPendingAttendanceCount(0);
      setPendingLeaveCounts(emptyLeavePendingCounts);
      return undefined;
    }

    let active = true;

    const loadPendingLeaveCount = async () => {
      try {
        const [leaveResult, travelResult, passSlipResult, compensatoryResult, overtimeResult] = await Promise.allSettled([
          fetchLeaveRequests(),
          fetchTravelOrders(),
          fetchPassSlips(),
          fetchCompensatoryRequests(),
          fetchOvertimeRequests(),
        ]);

        if (!active) {
          return;
        }

        const scopeRecords = (records = []) =>
          canViewPendingLeaves
            ? records
            : records.filter((record) => matchesUserRecordScope(record, leaveScopeUser));

        const leaveRequests =
          leaveResult.status === "fulfilled" && Array.isArray(leaveResult.value?.requests)
            ? leaveResult.value.requests
            : [];
        const travelRequests =
          travelResult.status === "fulfilled" && Array.isArray(travelResult.value?.requests)
            ? travelResult.value.requests
            : [];
        const passSlips =
          passSlipResult.status === "fulfilled" && Array.isArray(passSlipResult.value?.records)
            ? passSlipResult.value.records
            : [];
        const compensatoryRecords =
          compensatoryResult.status === "fulfilled" && Array.isArray(compensatoryResult.value?.records)
            ? compensatoryResult.value.records
            : [];
        const overtimeRecords =
          overtimeResult.status === "fulfilled" && Array.isArray(overtimeResult.value?.records)
            ? overtimeResult.value.records
            : [];

        const nextPendingCounts = {
          leave: countPendingRecords(scopeRecords(leaveRequests)),
          travel: countPendingRecords(scopeRecords(travelRequests)),
          passSlip: countPendingRecords(scopeRecords(passSlips)),
          cto: countPendingRecords(scopeRecords(compensatoryRecords)),
          overtime: countPendingRecords(scopeRecords(overtimeRecords)),
        };
        const totalPendingLeaveCount = [
          nextPendingCounts.leave,
          nextPendingCounts.travel,
          nextPendingCounts.passSlip,
          nextPendingCounts.cto,
        ].reduce(
          (total, count) => total + count,
          0
        );

        setPendingLeaveCount(totalPendingLeaveCount);
        setPendingAttendanceCount(nextPendingCounts.overtime);
        setPendingLeaveCounts(nextPendingCounts);
      } catch (error) {
        if (active) {
          setPendingLeaveCount(0);
          setPendingAttendanceCount(0);
          setPendingLeaveCounts(emptyLeavePendingCounts);
        }
      }
    };

    const handleRefresh = () => {
      void loadPendingLeaveCount();
    };

    handleRefresh();
    window.addEventListener(LEAVE_REQUESTS_CHANGED_EVENT, handleRefresh);
    window.addEventListener("focus", handleRefresh);
    const refreshIntervalId = window.setInterval(handleRefresh, 30000);

    return () => {
      active = false;
      window.removeEventListener(LEAVE_REQUESTS_CHANGED_EVENT, handleRefresh);
      window.removeEventListener("focus", handleRefresh);
      window.clearInterval(refreshIntervalId);
    };
  }, [
    canViewPendingLeaves,
    hasLeaveNavigationItem,
    leaveScopeUser,
  ]);

  return (
    <aside
      className={`admin-sidebar fixed left-0 top-0 z-50 flex h-screen flex-col overflow-visible border-r transition-all duration-300 ${
        isCrimson ? "border-[#B21F1F] bg-[#B21F1F]" : "border-slate-200 bg-white"
      } ${
        collapsed ? "w-20" : "w-64"
      }`}
    >
      {onToggleCollapse ? (
        <button
          type="button"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          onClick={onToggleCollapse}
          className={`admin-sidebar-collapse absolute left-full top-4 z-20 ml-4 inline-flex h-9 w-9 items-center justify-center rounded-md border border-transparent bg-transparent transition ${
            isCrimson
              ? "text-[#B21F1F] hover:bg-slate-100"
              : "text-slate-700 hover:bg-slate-100"
          }`}
        >
          <Menu size={17} />
        </button>
      ) : null}
      <div className={`admin-sidebar-brand flex items-center justify-center border-b px-3 py-5 ${isCrimson ? "border-white/20" : "border-slate-200"}`}>
        <div className={`admin-sidebar-brand-logo grid place-items-center overflow-hidden rounded-full border border-slate-200 bg-white shadow-sm ${collapsed ? "h-14 w-14" : "h-16 w-16"}`}>
          <img src="/mgb.png" alt="MGB logo" className={collapsed ? "h-11 w-11 object-contain" : "h-14 w-14 object-contain"} />
        </div>
      </div>

      <nav
        className={`admin-sidebar-nav min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain py-4 pr-2 ${collapsed ? "px-2" : "pl-3"} [scrollbar-width:thin]`}
        aria-label="Primary"
      >
        <div className="grid gap-1.5">
        {navigationItems.map((item) => {
          if (item.type === "section") {
            return collapsed ? null : (
              <div key={`section-${item.label}`} className="px-2 pt-3 first:pt-0">
                <p className={`admin-sidebar-section m-0 text-[11px] font-bold uppercase tracking-[0.16em] ${isCrimson ? "text-red-100" : "text-slate-400"}`}>
                  {item.label}
                </p>
              </div>
            );
          }

          if (item.hidden) {
            return null;
          }

          const Icon = item.icon;
          const hasChildren = Array.isArray(item.children) && item.children.length > 0;
          const hasActiveChild = hasChildren
            ? item.children.some((child) => (activePath ? matchesNavigationItem(child) : activeModule === child.key))
            : false;
          const isExpanded = Boolean(expandedItems[item.key]);
          const isActive = hasActiveChild || (activePath ? matchesPath(item.path) : activeModule === item.key);
          const showPendingBadge =
            (item.key === "leave" && pendingLeaveCount > 0)
            || (item.key === "attendance" && pendingAttendanceCount > 0);
          const parentPendingCount = item.key === "attendance" ? pendingAttendanceCount : pendingLeaveCount;

          if (hasChildren) {
            return (
              <div key={item.label} className="space-y-1">
                <button
                  type="button"
                  title={item.label}
                  data-active={isActive}
                  onClick={() => {
                    if (collapsed) {
                      onToggleCollapse?.();
                      setExpandedItems((current) => ({ ...current, [item.key]: true }));
                      return;
                    }
                    toggleExpandedItem(item.key);
                  }}
                  className={`admin-sidebar-item flex min-h-11 w-full transform-gpu items-center ${collapsed ? "justify-center px-0" : "justify-between px-3.5"} gap-3 rounded-2xl border text-sm font-medium transition duration-200 ease-out hover:translate-x-1 hover:shadow-sm active:scale-[0.98] ${
                    isActive
                      ? resolvedNavigationStyle.activeItem
                      : resolvedNavigationStyle.inactiveItem
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon size={17} className="shrink-0" />
                    <span className={`truncate ${collapsed ? "hidden" : ""}`}>{item.label}</span>
                  </span>
                  {collapsed ? null : (
                    <span className="flex shrink-0 items-center gap-2">
                      {showPendingBadge ? (
                        <NotificationBadge
                          count={parentPendingCount}
                          inline
                          className={isActive ? "ring-white/70" : ""}
                        />
                      ) : null}
                      <ChevronDown
                        size={16}
                        className={`transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`}
                      />
                    </span>
                  )}
                </button>

                <AnimatePresence initial={false}>
                  {isExpanded && !collapsed ? (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className={`admin-sidebar-children ml-4 grid gap-1 border-l pl-3 ${isCrimson ? "border-white/25" : "border-slate-200"}`}>
                        {item.children.map((child) => {
                          const childIsActive = activePath ? matchesNavigationItem(child) : activeModule === child.key;
                          const childPendingCount =
                            item.key === "leave" || item.key === "attendance"
                              ? pendingLeaveCounts[child.key] || 0
                              : 0;

                          return (
                            <a
                              href={child.path}
                              key={child.key}
                              data-active={childIsActive}
                              onClick={(event) => {
                                event.preventDefault();
                                if (onNavigate) {
                                  onNavigate(child.path);
                                  return;
                                }

                                onSelectModule?.(child.key);
                              }}
                              className={`admin-sidebar-child flex min-h-10 transform-gpu items-center justify-between gap-2 rounded-xl border px-3 text-sm font-medium transition duration-200 ease-out hover:translate-x-1 hover:shadow-sm active:scale-[0.98] ${
                                childIsActive
                                  ? resolvedNavigationStyle.activeChild
                                  : resolvedNavigationStyle.inactiveChild
                              }`}
                            >
                              <span className="truncate">{child.label}</span>
                              {childPendingCount > 0 ? (
                                <NotificationBadge
                                  count={childPendingCount}
                                  inline
                                  className={childIsActive ? "ring-white/70" : ""}
                                />
                              ) : null}
                            </a>
                          );
                        })}
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            );
          }

          return (
            <a
              href={item.path}
              key={item.label}
              data-active={isActive}
              onClick={(event) => {
                event.preventDefault();
                if (onNavigate) {
                  onNavigate(item.path);
                  return;
                }

                onSelectModule?.(item.key);
              }}
              title={item.label}
              className={`admin-sidebar-item flex min-h-11 transform-gpu items-center ${collapsed ? "justify-center px-0" : "justify-between px-3.5"} gap-3 rounded-2xl border text-sm font-medium transition duration-200 ease-out hover:translate-x-1 hover:shadow-sm active:scale-[0.98] ${
                isActive
                  ? resolvedNavigationStyle.activeItem
                  : resolvedNavigationStyle.inactiveItem
              }`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <Icon size={17} className="shrink-0" />
                <span className={`truncate ${collapsed ? "hidden" : ""}`}>{item.label}</span>
              </span>
              {showPendingBadge && !collapsed ? (
                <NotificationBadge
                  count={parentPendingCount}
                  inline
                  className={isActive ? "ring-white/70" : ""}
                />
              ) : null}
            </a>
          );
        })}
        </div>
      </nav>

      <div className={`admin-sidebar-footer shrink-0 border-t p-4 ${isCrimson ? "border-white/20" : "border-slate-200"} ${collapsed ? "px-3" : ""}`}>
        <div className={`mb-4 flex items-center gap-3 ${collapsed ? "justify-center" : ""}`}>
          <div className={`admin-sidebar-avatar grid h-11 w-11 place-items-center overflow-hidden rounded-2xl ${isCrimson ? "border border-white/20 bg-white/10 text-white" : "bg-slate-100 text-slate-600"}`}>
            {profileImageUrl ? (
              <img src={profileImageUrl} alt={userName} className="h-full w-full object-cover" />
            ) : (
              <ShieldCheck size={20} />
            )}
          </div>
          <div className={`min-w-0 ${collapsed ? "hidden" : ""}`}>
            <strong className={`admin-sidebar-user-name block truncate text-sm font-semibold ${isCrimson ? "text-white" : "text-slate-900"}`}>
              {userName}
            </strong>
            <span className={`admin-sidebar-muted-text block truncate text-xs ${isCrimson ? "text-red-100" : "text-slate-500"}`}>
              {getRoleLabel(user?.role || "Administrator")}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
