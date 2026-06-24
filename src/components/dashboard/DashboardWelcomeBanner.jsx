import React from "react";
import { motion } from "framer-motion";
import { Clock3, UserRound } from "lucide-react";

const welcomeTimestampFormatter = new Intl.DateTimeFormat("en-US", {
  month: "numeric",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
});

export default function DashboardWelcomeBanner({ name, timestamp = new Date(), className = "" }) {
  const displayName = String(name || "User").trim() || "User";
  const resolvedTimestamp = timestamp instanceof Date ? timestamp : new Date(timestamp);
  const displayTimestamp = Number.isNaN(resolvedTimestamp.getTime())
    ? ""
    : welcomeTimestampFormatter.format(resolvedTimestamp);

  return (
    <motion.section
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className={`dashboard-welcome-banner relative overflow-hidden rounded-[2rem] bg-[linear-gradient(135deg,#b21f1f_0%,#cf1c4c_52%,#e63a61_100%)] px-6 py-7 text-white shadow-[0_18px_40px_rgba(178,31,31,0.28)] sm:px-8 sm:py-8 ${className}`.trim()}
    >
      <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-white/10" />
      <div className="pointer-events-none absolute -bottom-20 -right-12 h-72 w-72 rounded-full bg-white/10" />
      <div className="pointer-events-none absolute right-6 top-6 h-16 w-16 rounded-full border border-white/10 bg-white/5" />

      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-6">
        <div className="grid h-24 w-24 shrink-0 place-items-center rounded-full bg-white/15 text-white shadow-inner ring-1 ring-white/10 backdrop-blur-sm sm:h-28 sm:w-28">
          <UserRound size={42} strokeWidth={2.2} aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="m-0 text-3xl font-semibold leading-tight tracking-tight text-white sm:text-4xl">
            Welcome, {displayName}
          </h1>

          <div className="mt-3 inline-flex max-w-full items-center gap-2 rounded-full bg-white/12 px-4 py-2 text-sm font-medium text-white/95 backdrop-blur-sm">
            <Clock3 size={18} className="shrink-0" aria-hidden="true" />
            <span className="truncate">{displayTimestamp}</span>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
