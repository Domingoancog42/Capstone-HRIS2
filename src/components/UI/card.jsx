import React from "react";

export default function Card({ children, className = "", as: Component = "section" }) {
  return (
    <Component
      className={`rounded-2xl border border-slate-200 bg-white shadow-sm transition-colors duration-300 ${className}`.trim()}
    >
      {children}
    </Component>
  );
}

export function CardHeader({ children, className = "" }) {
  return (
    <div className={`border-b border-slate-200 p-6 transition-colors duration-300 ${className}`.trim()}>
      {children}
    </div>
  );
}

export function CardTitle({ children, className = "" }) {
  return (
    <h2 className={`m-0 text-xl font-semibold leading-tight text-slate-900 ${className}`.trim()}>
      {children}
    </h2>
  );
}

export function CardDescription({ children, className = "" }) {
  return <p className={`mt-2 text-sm leading-6 text-slate-500 ${className}`.trim()}>{children}</p>;
}

export function CardContent({ children, className = "" }) {
  return <div className={`p-6 transition-colors duration-300 ${className}`.trim()}>{children}</div>;
}

export function CardFooter({ children, className = "" }) {
  return <div className={`p-6 transition-colors duration-300 ${className}`.trim()}>{children}</div>;
}
