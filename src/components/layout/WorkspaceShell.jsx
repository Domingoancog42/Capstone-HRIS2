import React, { useMemo, useState } from "react";
import Breadcrumbs from "../breadcrumbs/breadcrumbs";
import Header from "../navigation/Header";
import Sidebar from "../navigation/Sidebar";
import { getProfilePathForRole } from "../../utils/roleRoutes";

const crimsonSidebarNavigationStyle = {
  activeItem: "border-white bg-white text-[#B21F1F] shadow-md",
  inactiveItem: "border-transparent text-white hover:bg-white/10 hover:text-white",
  activeChild: "border-white bg-white text-[#B21F1F] shadow-sm",
  inactiveChild: "border-transparent text-red-50 hover:bg-white/10 hover:text-white",
};

export default function WorkspaceShell({
  user,
  onLogout,
  currentPath,
  onNavigate,
  navigationItems,
  portalLabel,
  pageTitle,
  pageDescription,
  hidePageIntro = false,
  breadcrumbs = [],
  contentClassName = "mx-auto max-w-7xl p-6",
  children,
}) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const settingsPath = useMemo(
    () => navigationItems.find((item) => item.key === "settings")?.path || null,
    [navigationItems]
  );
  const profilePath = useMemo(
    () => getProfilePathForRole(user?.roleKey || user?.role),
    [user?.role, user?.roleKey]
  );
  return (
    <div className="min-h-screen bg-slate-50">
      <Header
        user={user}
        onOpenProfile={profilePath && onNavigate ? () => onNavigate(profilePath) : undefined}
        onOpenSettings={settingsPath && onNavigate ? () => onNavigate(settingsPath) : undefined}
        onLogout={onLogout}
        onNavigate={onNavigate}
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={() => setSidebarCollapsed((collapsed) => !collapsed)}
      />
      <Sidebar
        user={user}
        onLogout={onLogout}
        navigationItems={navigationItems}
        activePath={currentPath}
        onNavigate={onNavigate}
        portalLabel={portalLabel}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((collapsed) => !collapsed)}
        variant="crimson"
        navigationStyle={crimsonSidebarNavigationStyle}
      />

      <main className={`pt-16 transition-all duration-300 ${sidebarCollapsed ? "ml-20" : "ml-64"}`}>
        <div className={contentClassName}>
          <Breadcrumbs items={breadcrumbs} onNavigate={onNavigate} className="mb-4 w-full" />

          {!hidePageIntro ? (
            <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:flex-row lg:items-end lg:justify-between">
              <div>
                {portalLabel ? (
                  <p className="m-0 text-xs font-semibold uppercase tracking-[0.16em] text-[#B21F1F]">
                    {portalLabel}
                  </p>
                ) : null}
                <h1 className={`${portalLabel ? "mt-2" : "mt-0"} text-3xl font-semibold text-slate-900`}>{pageTitle}</h1>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">{pageDescription}</p>
              </div>
            </div>
          ) : null}

          {children}
        </div>
      </main>
    </div>
  );
}
