import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, ChevronDown, LogOut, Settings, User } from "lucide-react";
import Swal from "sweetalert2";
import "sweetalert2/dist/sweetalert2.min.css";
import { logout } from "../../services/api";
import { getRoleLabel } from "../../utils/roleRoutes";
import { resolveBackendAssetUrl } from "../../utils/backendAssetUrl";
import NotificationBell from "../notification/NotificationBell";
import { ThemeToggleButton, isDarkThemeEnabled } from "../darkmode/darkmodetoggle";
import { DashCalendarWidget } from "./DashCalendarWidget";

function AccountMenuAction({
  icon: Icon,
  label,
  onClick,
  tone = "default",
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left text-sm font-medium transition ${
        tone === "danger"
          ? "text-rose-600 hover:bg-rose-50"
          : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
      }`}
    >
      <span
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
          tone === "danger" ? "bg-rose-50 text-rose-600" : "bg-slate-100 text-slate-600"
        }`}
      >
        <Icon size={17} />
      </span>
      <span>{label}</span>
    </button>
  );
}

export default function Header({
  user,
  onOpenProfile,
  onOpenSettings,
  onLogout,
  onNavigate,
  sidebarCollapsed = false,
}) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const headerActionsRef = useRef(null);
  const userName = user?.full_name || user?.username || "Admin";
  const userRole = getRoleLabel(user?.role || "Administrator");
  const designation = user?.designation || "Not assigned";
  const profileImageUrl = resolveBackendAssetUrl(user?.profile_image || user?.profileImage);
  const initials = userName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((name) => name.charAt(0).toUpperCase())
    .join("") || "A";

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (headerActionsRef.current && !headerActionsRef.current.contains(event.target)) {
        setCalendarOpen(false);
        setProfileOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  useEffect(() => {
    if (!calendarOpen && !profileOpen) {
      return undefined;
    }

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        setCalendarOpen(false);
        setProfileOpen(false);
      }
    };

    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("keydown", handleEscape);
    };
  }, [calendarOpen, profileOpen]);

  const handleLogout = async () => {
    const darkMode = isDarkThemeEnabled();
    const confirmation = await Swal.fire({
      title: "Log out?",
      text: "You will be signed out of the HRIS workspace.",
      icon: "warning",
      iconColor: darkMode ? "#fb923c" : undefined,
      showCancelButton: true,
      confirmButtonText: "Log Out",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#e11d48",
      cancelButtonColor: darkMode ? "#475569" : "#64748b",
      background: darkMode ? "#0f172a" : undefined,
      color: darkMode ? "#e2e8f0" : undefined,
      reverseButtons: true,
      allowOutsideClick: false,
      allowEscapeKey: true,
      customClass: {
        popup: darkMode ? "rounded-[1.4rem] border border-slate-700 bg-slate-900 shadow-2xl" : "rounded-[1.4rem]",
        title: darkMode ? "text-slate-100" : "text-slate-900",
        htmlContainer: darkMode ? "text-slate-300" : "text-slate-600",
      },
    });

    if (!confirmation.isConfirmed) {
      return;
    }

    Swal.fire({
      title: "Signing out...",
      text: "Please wait.",
      allowOutsideClick: false,
      allowEscapeKey: false,
      showConfirmButton: false,
      background: darkMode ? "#0f172a" : undefined,
      color: darkMode ? "#e2e8f0" : undefined,
      customClass: {
        popup: darkMode ? "rounded-[1.4rem] border border-slate-700 bg-slate-900 shadow-2xl" : "rounded-[1.4rem]",
        title: darkMode ? "text-slate-100" : "text-slate-900",
        htmlContainer: darkMode ? "text-slate-300" : "text-slate-600",
      },
      didOpen: () => {
        Swal.showLoading();
      },
    });

    try {
      await logout();
    } finally {
      Swal.close();
      onLogout?.();
    }
  };

  return (
    <>
      <header className="fixed inset-x-0 top-0 z-40 h-16 border-b border-slate-200 bg-white transition-colors duration-300">
        <div ref={headerActionsRef} className="flex h-full items-center justify-between gap-3 px-4 sm:px-6">
          <div className={`flex min-w-0 flex-1 items-center transition-all duration-300 ${sidebarCollapsed ? "ml-[8rem]" : "ml-[19rem]"}`}>
            <span className="truncate text-sm font-semibold text-slate-900 sm:text-base">
              Mines and Geosciences Bureau
            </span>
          </div>
          <div className="flex shrink-0 items-center justify-end gap-2">
            <ThemeToggleButton />
            <NotificationBell
              user={user}
              onNavigate={onNavigate}
              onOpen={() => {
                setCalendarOpen(false);
                setProfileOpen(false);
              }}
            />
            <div className="relative">
              <button
                aria-label="Open calendar widget"
                aria-expanded={calendarOpen}
                aria-haspopup="dialog"
                type="button"
                onClick={() => {
                  setCalendarOpen((open) => !open);
                  setProfileOpen(false);
                }}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border transition ${
                  calendarOpen
                    ? "border-teal-300 bg-teal-50 text-teal-800"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white"
                }`}
              >
                <CalendarDays size={18} />
              </button>

              <AnimatePresence>
                {calendarOpen ? (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute right-0 top-[calc(100%+12px)] z-50 origin-top-right"
                  >
                    <DashCalendarWidget />
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>

            <div className="relative">
              <button
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                type="button"
                onClick={() => {
                  setProfileOpen((open) => !open);
                  setCalendarOpen(false);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2 pr-3 text-left text-slate-700 transition hover:border-slate-300 hover:bg-white"
              >
                <span className="grid h-7 w-7 place-items-center overflow-hidden rounded-full bg-[#B21F1F] text-xs font-bold text-white">
                  {profileImageUrl ? (
                    <img src={profileImageUrl} alt={userName} className="h-full w-full object-cover" />
                  ) : (
                    initials
                  )}
                </span>
                <span className="hidden min-w-0 sm:block">
                  <strong className="block max-w-28 truncate text-sm font-semibold text-slate-900">
                    {user?.username || "Admin"}
                  </strong>
                  <span className="block max-w-28 truncate text-[11px] text-slate-500">{userRole}</span>
                </span>
                <ChevronDown
                  size={14}
                  className={`transition-transform duration-200 ${profileOpen ? "rotate-180" : ""}`}
                />
              </button>

              <AnimatePresence>
                {profileOpen ? (
                  <motion.div
                    role="menu"
                    initial={{ opacity: 0, y: -8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.98 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute right-0 top-[calc(100%+12px)] z-50 w-[300px] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white shadow-[0_24px_64px_rgba(15,23,42,0.18)]"
                  >
                    <div className="h-14 bg-[linear-gradient(135deg,#B21F1F_0%,#971919_52%,#6f1313_100%)]" />
                    <div className="relative px-5 pb-3">
                      <div className="-mt-9 flex flex-col items-center text-center">
                        <span className="grid h-20 w-20 place-items-center overflow-hidden rounded-full border-4 border-white bg-white text-xl font-bold text-[#B21F1F] shadow-lg">
                          {profileImageUrl ? (
                            <img src={profileImageUrl} alt={userName} className="h-full w-full object-cover" />
                          ) : (
                            initials
                          )}
                        </span>
                        <p className="mt-4 max-w-[220px] text-lg font-semibold leading-7 text-slate-900">
                          Welcome {userName}
                        </p>
                        <p className="mt-2 text-sm text-slate-500">Designation: {designation}</p>
                        {user?.must_change_password ? (
                          <span className="mt-3 inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                            Password update required
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-5 border-t border-slate-200 pt-3">
                        {onOpenProfile ? (
                          <AccountMenuAction
                            icon={User}
                            label="Profile"
                            onClick={() => {
                              setProfileOpen(false);
                              onOpenProfile();
                            }}
                          />
                        ) : null}

                        {onOpenSettings ? (
                          <AccountMenuAction
                            icon={Settings}
                            label="Settings"
                            onClick={() => {
                              setProfileOpen(false);
                              onOpenSettings();
                            }}
                          />
                        ) : null}
                      </div>

                      <div className="mt-3 border-t border-slate-200 pt-3">
                        <AccountMenuAction
                          icon={LogOut}
                          label="Log Out"
                          tone="danger"
                          onClick={() => {
                            setProfileOpen(false);
                            void handleLogout();
                          }}
                        />
                      </div>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </header>
    </>
  );
}


