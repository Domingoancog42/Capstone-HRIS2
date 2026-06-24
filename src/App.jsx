import React, { useCallback, useEffect, useState } from "react";
import Swal from "sweetalert2";
import "sweetalert2/dist/sweetalert2.min.css";
import Login from "./components/UI_Login/login";
import AdminDashboard from "./page/Admin/AdminDashboard";
import ChiefDashboard from "./page/Chief/chiefdashboard";
import EmployeeDashboard from "./page/Employee/employeedashboard";
import HrheadDashboard from "./page/HRHead/Hrheaddashboard";
import HrstaffDashboard from "./page/HRStaff/Hrstaffdashboard";
import RegionalDashboard from "./page/Regionaldirector/RegionalDashboard";
import {
  getDefaultPathForRole,
  isPathAllowedForRole,
  normalizePath,
  normalizeRole,
  normalizeUser,
  MANAGED_USER_ROLE_KEYS,
  readStoredUser,
  SESSION_USER_KEY,
} from "./utils/roleRoutes";
import { AUTH_SESSION_EXPIRED_EVENT, getPublicSettings, logout, refreshSession } from "./services/api";
import { applyTheme, initializeTheme } from "./components/darkmode/darkmodetoggle";

const supportedRoles = ["admin", ...MANAGED_USER_ROLE_KEYS];
const SESSION_TIMEOUT_WARNING_SECONDS = 30;

function sessionTimeoutWarningHtml(seconds) {
  return `
    <div style="display:grid; gap:14px; color:#4b5563; font-size:17px; line-height:1.5;">
      <p style="margin:0;">You have been inactive for a while.</p>
      <p style="margin:0;">Your session will end in <strong id="session-timeout-countdown">${seconds}</strong> seconds.</p>
    </div>
  `;
}

export default function App() {
  const [user, setUser] = useState(readStoredUser);
  const [currentPath, setCurrentPath] = useState(() => normalizePath(window.location.pathname));
  const [sessionTimeoutMinutes, setSessionTimeoutMinutes] = useState(30);

  useEffect(() => {
    const handlePopState = () => setCurrentPath(normalizePath(window.location.pathname));

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const navigate = useCallback((path, { replace = false } = {}) => {
    const nextPath = normalizePath(path);

    if (window.location.pathname !== nextPath) {
      if (replace) {
        window.history.replaceState({}, "", nextPath);
      } else {
        window.history.pushState({}, "", nextPath);
      }
    }

    setCurrentPath(nextPath);
  }, []);

  const handleLogin = (nextUser) => {
    const normalizedUser = normalizeUser(nextUser);
    window.localStorage.setItem(SESSION_USER_KEY, JSON.stringify(normalizedUser));
    initializeTheme();
    setUser(normalizedUser);
    navigate(getDefaultPathForRole(normalizedUser?.roleKey), { replace: true });
  };

  const handleLogout = useCallback(() => {
    window.localStorage.removeItem(SESSION_USER_KEY);
    applyTheme("light");
    setUser(null);
    navigate("/", { replace: true });
  }, [navigate]);

  useEffect(() => {
    const handleSessionExpired = () => {
      handleLogout();
    };

    window.addEventListener(AUTH_SESSION_EXPIRED_EVENT, handleSessionExpired);

    return () => {
      window.removeEventListener(AUTH_SESSION_EXPIRED_EVENT, handleSessionExpired);
    };
  }, [handleLogout]);

  useEffect(() => {
    if (!user) {
      return undefined;
    }

    let mounted = true;

    getPublicSettings()
      .then((result) => {
        if (!mounted) {
          return;
        }

        const timeout = Number(result.security?.sessionTimeoutMinutes || result.sessionTimeoutMinutes);
        setSessionTimeoutMinutes(Number.isFinite(timeout) && timeout > 0 ? timeout : 30);
      })
      .catch(() => {
        if (mounted) {
          setSessionTimeoutMinutes(30);
        }
      });

    return () => {
      mounted = false;
    };
  }, [user]);

  useEffect(() => {
    if (!user) {
      return undefined;
    }

    const timeoutMs = Math.max(1, Number(sessionTimeoutMinutes) || 30) * 60 * 1000;
    const warningMs = Math.min(SESSION_TIMEOUT_WARNING_SECONDS * 1000, Math.max(1000, timeoutMs));
    const warningDelayMs = Math.max(0, timeoutMs - warningMs);
    const activityEvents = ["click", "keydown", "mousemove", "scroll", "touchstart"];
    let warningTimerId = null;
    let countdownIntervalId = null;
    let warningVisible = false;
    let expired = false;
    let cleanedUp = false;
    let lastSessionRefreshAt = Date.now();

    const clearWarningTimer = () => {
      if (warningTimerId !== null) {
        window.clearTimeout(warningTimerId);
        warningTimerId = null;
      }
    };

    const clearCountdownTimer = () => {
      if (countdownIntervalId !== null) {
        window.clearInterval(countdownIntervalId);
        countdownIntervalId = null;
      }
    };

    const expireSession = () => {
      if (expired) {
        return;
      }

      expired = true;
      clearWarningTimer();
      clearCountdownTimer();
      logout().catch(() => {});
      if (!cleanedUp) {
        handleLogout();
      }
    };

    const refreshBackendSessionAfterActivity = () => {
      const now = Date.now();
      const refreshIntervalMs = Math.min(60_000, Math.max(10_000, Math.floor(timeoutMs / 4)));

      if (now - lastSessionRefreshAt < refreshIntervalMs) {
        return;
      }

      lastSessionRefreshAt = now;
      refreshSession().catch(() => {});
    };

    const scheduleWarning = () => {
      clearWarningTimer();
      warningTimerId = window.setTimeout(() => {
        if (expired || cleanedUp || warningVisible) {
          return;
        }

        warningVisible = true;

        Swal.fire({
          title: "Session timeout warning",
          html: sessionTimeoutWarningHtml(Math.ceil(warningMs / 1000)),
          icon: "warning",
          showCancelButton: true,
          confirmButtonText: "Stay Logged In",
          cancelButtonText: "Log Out",
          confirmButtonColor: "#2563eb",
          cancelButtonColor: "#6b7280",
          allowOutsideClick: false,
          allowEscapeKey: false,
          timer: warningMs,
          timerProgressBar: true,
          didOpen: () => {
            const updateCountdown = () => {
              const secondsLeft = Math.max(0, Math.ceil((Swal.getTimerLeft() || 0) / 1000));
              const countdownElement = document.getElementById("session-timeout-countdown");

              if (countdownElement) {
                countdownElement.textContent = String(secondsLeft);
              }
            };

            updateCountdown();
            countdownIntervalId = window.setInterval(updateCountdown, 250);
          },
          willClose: () => {
            clearCountdownTimer();
          },
          customClass: {
            popup: "rounded-[0.35rem]",
            title: "text-slate-700",
          },
        }).then(async (result) => {
          warningVisible = false;

          if (cleanedUp || expired) {
            return;
          }

          if (result.isConfirmed) {
            try {
              await refreshSession();
              scheduleWarning();
            } catch {
              expireSession();
            }
            return;
          }

          expireSession();
        });
      }, warningDelayMs);
    };

    const resetTimer = () => {
      if (expired || warningVisible) {
        return;
      }

      refreshBackendSessionAfterActivity();
      scheduleWarning();
    };

    activityEvents.forEach((eventName) => {
      window.addEventListener(eventName, resetTimer, { passive: true });
    });
    scheduleWarning();

    return () => {
      cleanedUp = true;
      clearWarningTimer();
      clearCountdownTimer();

      if (warningVisible) {
        Swal.close();
      }

      activityEvents.forEach((eventName) => {
        window.removeEventListener(eventName, resetTimer);
      });
    };
  }, [handleLogout, sessionTimeoutMinutes, user]);

  const handleUserChange = useCallback((nextUser) => {
    const normalizedUser = normalizeUser(nextUser);
    window.localStorage.setItem(SESSION_USER_KEY, JSON.stringify(normalizedUser));
    initializeTheme();
    setUser(normalizedUser);
  }, []);

  useEffect(() => {
    if (!user) {
      if (currentPath !== "/") {
        navigate("/", { replace: true });
      }
      return;
    }

    if (!supportedRoles.includes(normalizeRole(user.roleKey || user.role))) {
      handleLogout();
      return;
    }

    if (!isPathAllowedForRole(currentPath, user.roleKey)) {
      navigate(getDefaultPathForRole(user.roleKey), { replace: true });
    }
  }, [currentPath, handleLogout, navigate, user]);

  let content = null;

  if (!user) {
    content = <Login onLogin={handleLogin} />;
  } else if (isPathAllowedForRole(currentPath, user.roleKey)) {
    switch (normalizeRole(user.roleKey || user.role)) {
      case "admin":
        content = (
          <AdminDashboard
            user={user}
            onLogout={handleLogout}
            currentPath={currentPath}
            onNavigate={navigate}
            onUserChange={handleUserChange}
          />
        );
        break;
      case "chief":
        content = (
          <ChiefDashboard
            user={user}
            onLogout={handleLogout}
            currentPath={currentPath}
            onNavigate={navigate}
            onUserChange={handleUserChange}
          />
        );
        break;
      case "employee":
        content = (
          <EmployeeDashboard
            user={user}
            onLogout={handleLogout}
            currentPath={currentPath}
            onNavigate={navigate}
            onUserChange={handleUserChange}
          />
        );
        break;
      case "regionaldirector":
        content = (
          <RegionalDashboard
            user={user}
            onLogout={handleLogout}
            currentPath={currentPath}
            onNavigate={navigate}
            onUserChange={handleUserChange}
          />
        );
        break;
      case "hrhead":
        content = (
          <HrheadDashboard
            user={user}
            onLogout={handleLogout}
            currentPath={currentPath}
            onNavigate={navigate}
            onUserChange={handleUserChange}
          />
        );
        break;
      case "hrstaff":
        content = (
          <HrstaffDashboard
            user={user}
            onLogout={handleLogout}
            currentPath={currentPath}
            onNavigate={navigate}
            onUserChange={handleUserChange}
          />
        );
        break;
      default:
        content = null;
    }
  }

  return content;
}



