
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCheck } from "@fortawesome/free-solid-svg-icons";
import {
  Bell,
  ExternalLink,
  Eye,
  Inbox,
  Loader2,
  X,
} from "lucide-react";
import Button from "../UI/button";
import Modal from "../UI/modal";
import NotificationBadge from "../UI/NotificationBadge";
import {
  fetchNotifications,
  formatNotificationDateTime,
  formatNotificationRelativeTime,
  getNotificationRoute,
  getNotificationTypeLabel,
  getNotificationsCenterPath,
  markAllNotificationsRead,
  markNotificationRead,
  NOTIFICATION_BELL_POLL_INTERVAL_MS,
  NOTIFICATIONS_CHANGED_EVENT,
} from "../../services/notificationService";
import { normalizeRole } from "../../utils/roleRoutes";

function buildNotificationSnippet(message, maxLength = 120) {
  const normalized = String(message || "").replace(/\s+/g, " ").trim();

  if (!normalized) {
    return "No message provided.";
  }

  if (normalized.length <= maxLength) {
    return normalized;
  }

  return `${normalized.slice(0, Math.max(0, maxLength - 3))}...`;
}

function NotificationStatusChip({ isRead }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
        isRead
          ? "bg-slate-100 text-slate-600"
          : "bg-emerald-100 text-emerald-700"
      }`}
    >
      {isRead ? "Read" : "Unread"}
    </span>
  );
}

function BeatCheckIcon() {
  return <FontAwesomeIcon icon={faCheck} beat className="text-[14px]" aria-hidden="true" />;
}

export default function NotificationBell({ user, onNavigate, onOpen }) {
  const roleKey = normalizeRole(user?.roleKey || user?.role);
  const centerPath = getNotificationsCenterPath(roleKey);
  const rootRef = useRef(null);
  const mountedRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailNotification, setDetailNotification] = useState(null);
  const [busyNotificationId, setBusyNotificationId] = useState(0);
  const [markAllLoading, setMarkAllLoading] = useState(false);
  const shouldShakeBell = unreadCount > 0 && !open;

  const loadNotifications = useCallback(
    async ({ silent = false } = {}) => {
      if (!silent) {
        setLoading(true);
        setError("");
      }

      try {
        const response = await fetchNotifications({
          page: 1,
          perPage: 8,
        });

        if (!mountedRef.current) {
          return;
        }

        setNotifications(Array.isArray(response.notifications) ? response.notifications : []);
        setUnreadCount(Number(response.unreadCount) || 0);
        setError("");
      } catch (fetchError) {
        if (!mountedRef.current) {
          return;
        }

        setError("Unable to load notifications right now.");
      } finally {
        if (!mountedRef.current) {
          return;
        }

        if (!silent) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications, roleKey, user?.id]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    void loadNotifications({ silent: true });
    return undefined;
  }, [loadNotifications, open]);

  useEffect(() => {
    const handleRefresh = () => {
      void loadNotifications({ silent: true });
    };

    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, handleRefresh);
    window.addEventListener("focus", handleRefresh);
    const refreshIntervalId = window.setInterval(handleRefresh, NOTIFICATION_BELL_POLL_INTERVAL_MS);

    return () => {
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, handleRefresh);
      window.removeEventListener("focus", handleRefresh);
      window.clearInterval(refreshIntervalId);
    };
  }, [loadNotifications]);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("touchstart", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
    };
  }, []);

  const navigateTo = useCallback(
    (path) => {
      if (!path) {
        return;
      }

      if (onNavigate) {
        onNavigate(path);
        return;
      }

      if (typeof window !== "undefined") {
        window.location.assign(path);
      }
    },
    [onNavigate]
  );

  const closeDropdown = () => {
    setOpen(false);
  };

  const openDropdown = () => {
    onOpen?.();
    setOpen(true);
  };

  const handleToggle = () => {
    if (open) {
      closeDropdown();
      return;
    }

    openDropdown();
  };

  const handleMarkAllRead = async () => {
    if (!unreadCount || markAllLoading) {
      return;
    }

    setMarkAllLoading(true);

    try {
      await markAllNotificationsRead();
      await loadNotifications({ silent: true });
    } finally {
      if (mountedRef.current) {
        setMarkAllLoading(false);
      }
    }
  };

  const markNotificationReadOnly = async (notification) => {
    if (!notification || busyNotificationId === notification.id || notification.isRead) {
      return;
    }

    setBusyNotificationId(notification.id);

    try {
      await markNotificationRead(notification.id);
      await loadNotifications({ silent: true });
      if (mountedRef.current) {
        setDetailNotification((current) =>
          current && current.id === notification.id
            ? { ...current, isRead: true }
            : current
        );
      }
    } finally {
      if (mountedRef.current) {
        setBusyNotificationId(0);
      }
    }
  };

  const handleOpenNotification = async (notification) => {
    if (!notification) {
      return;
    }

    closeDropdown();
    onOpen?.();
    setDetailNotification(notification);
    setDetailOpen(true);

    if (!notification.isRead) {
      await markNotificationReadOnly(notification);
    }
  };

  const handleOpenRelatedPage = () => {
    const route = getNotificationRoute(detailNotification || {}, roleKey);

    if (!route) {
      return;
    }

    setDetailOpen(false);
    setDetailNotification(null);
    closeDropdown();
    navigateTo(route);
  };

  const handleViewAll = () => {
    closeDropdown();
    setDetailOpen(false);
    setDetailNotification(null);
    navigateTo(centerPath);
  };

  const latestNotifications = useMemo(() => notifications.slice(0, 8), [notifications]);
  const detailRoute = detailNotification ? getNotificationRoute(detailNotification, roleKey) : "";

  return (
    <div ref={rootRef} className="relative notification-bell">
      <div className="relative">
        <button
          type="button"
          aria-label="Notifications"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={handleToggle}
          className={`inline-flex h-10 w-10 items-center justify-center rounded-lg border transition ${
            open
              ? "border-[#B21F1F]/25 bg-[#B21F1F]/10 text-[#B21F1F]"
              : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white"
          }`}
        >
          <motion.span
            aria-hidden="true"
            className="inline-flex origin-top"
            animate={
              shouldShakeBell
                ? {
                    rotate: [0, -12, 12, -10, 10, 0],
                    x: [0, -1, 1, -1, 1, 0],
                  }
                : { rotate: 0, x: 0 }
            }
            transition={
              shouldShakeBell
                ? {
                    duration: 0.9,
                    repeat: Infinity,
                    repeatDelay: 2.5,
                    ease: "easeInOut",
                  }
                : {
                    duration: 0.15,
                  }
            }
          >
            <Bell size={18} />
          </motion.span>
        </button>
        <NotificationBadge count={unreadCount} tone="bell" />
      </div>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="notification-bell-panel absolute right-0 top-[calc(100%+12px)] z-50 w-[390px] max-w-[calc(100vw-1rem)] overflow-hidden rounded-[1.6rem] border border-slate-200 bg-white shadow-[0_24px_64px_rgba(15,23,42,0.18)]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-4">
              <div>
                <p className="m-0 text-sm font-semibold uppercase tracking-[0.16em] text-[#B21F1F]">
                  Notifications
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  {unreadCount > 0
                    ? `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}`
                    : "All notifications are read"}
                </p>
              </div>

              <Button
                type="button"
                size="sm"
                variant="ghost"
                icon={BeatCheckIcon}
                onClick={handleMarkAllRead}
                disabled={!unreadCount || markAllLoading}
                className="shrink-0"
              >
                {markAllLoading ? "Saving..." : "Mark All as Read"}
              </Button>
            </div>

            <div className="max-h-[28rem] overflow-y-auto">
              {error ? (
                <div className="border-b border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  {error}
                </div>
              ) : null}

              {loading && latestNotifications.length === 0 ? (
                <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-slate-500">
                  <Loader2 size={16} className="animate-spin text-[#B21F1F]" />
                  Loading notifications...
                </div>
              ) : null}

              {!loading && latestNotifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                  <span className="grid h-14 w-14 place-items-center rounded-full bg-slate-100 text-slate-400">
                    <Inbox size={24} />
                  </span>
                  <p className="mt-4 text-base font-semibold text-slate-900">No notifications yet</p>
                  <p className="mt-2 text-sm leading-6 text-slate-500">
                    New alerts will appear here as soon as they are created.
                  </p>
                </div>
              ) : null}

              {latestNotifications.map((notification) => {
                const typeLabel = notification.typeLabel || getNotificationTypeLabel(notification.type);
                const isBusy = busyNotificationId === notification.id;

                return (
                  <div
                    key={notification.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      void handleOpenNotification(notification);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        void handleOpenNotification(notification);
                      }
                    }}
                    className={`border-b border-slate-100 px-4 py-4 text-left transition hover:bg-slate-50 ${
                      notification.isRead ? "bg-white" : "bg-[#fff7f7]"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                          notification.isRead ? "bg-slate-300" : "bg-emerald-500"
                        }`}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-[#B21F1F]/10 px-2 py-0.5 text-[11px] font-semibold text-[#B21F1F]">
                                {typeLabel}
                              </span>
                              <NotificationStatusChip isRead={notification.isRead} />
                            </div>
                            <p className="mt-2 text-sm font-semibold leading-5 text-slate-950">
                              {notification.title || "Notification"}
                            </p>
                          </div>

                          <span className="shrink-0 whitespace-nowrap text-[11px] text-slate-400">
                            {formatNotificationRelativeTime(notification.createdAt)}
                          </span>
                        </div>

                        <p className="mt-2 text-sm leading-6 text-slate-600">
                          {buildNotificationSnippet(notification.message)}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            icon={Eye}
                            onClick={(event) => {
                              event.stopPropagation();
                              void handleOpenNotification(notification);
                            }}
                            disabled={isBusy}
                          >
                            View
                          </Button>

                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            icon={BeatCheckIcon}
                            onClick={(event) => {
                              event.stopPropagation();
                              void markNotificationReadOnly(notification);
                            }}
                            disabled={isBusy || notification.isRead}
                            className="border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:border-slate-200 disabled:bg-slate-50 disabled:text-slate-400"
                          >
                            Mark as Read
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="border-t border-slate-200 p-4">
              <Button
                type="button"
                fullWidth
                variant="primary"
                icon={Bell}
                onClick={handleViewAll}
              >
                View All Notifications
              </Button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <Modal
        open={detailOpen}
        title={detailNotification?.title || "Notification Details"}
        maxWidth="max-w-[680px]"
        onClose={() => {
          setDetailOpen(false);
          setDetailNotification(null);
        }}
        footer={(
          <div className="flex flex-wrap items-center justify-end gap-3">
            {detailRoute ? (
              <Button
                type="button"
                variant="secondary"
                icon={ExternalLink}
                onClick={handleOpenRelatedPage}
              >
                Open Related Page
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              icon={X}
              onClick={() => {
                setDetailOpen(false);
                setDetailNotification(null);
              }}
            >
              Close
            </Button>
          </div>
        )}
      >
        {detailNotification ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#B21F1F]/10 px-3 py-1 text-xs font-semibold text-[#B21F1F]">
                {detailNotification.typeLabel || getNotificationTypeLabel(detailNotification.type)}
              </span>
              <NotificationStatusChip isRead={detailNotification.isRead} />
              {detailRoute ? (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                  Related page available
                </span>
              ) : null}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="m-0 text-sm font-semibold text-slate-900">Message</p>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-600">
                {detailNotification.message || "No message provided."}
              </p>
            </div>

            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="text-sm font-semibold text-slate-500">Date</dt>
                <dd className="m-0 mt-1 text-sm text-slate-900">
                  {formatNotificationDateTime(detailNotification.createdAt) || "Unknown"}
                </dd>
              </div>
            </dl>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
