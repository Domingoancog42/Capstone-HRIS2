import React from "react";

const variantClasses = {
  primary:
    "border-[#B21F1F] bg-[#B21F1F] text-white hover:border-[#971919] hover:bg-[#971919] dark:border-[#21c45d] dark:bg-[#21c45d] dark:hover:border-[#18a84c] dark:hover:bg-[#18a84c]",
  secondary:
    "border-[#e5c2c2] bg-white text-[#B21F1F] hover:border-[#d79f9f] hover:bg-[#fdf2f2] dark:border-[#14532d] dark:bg-[#0f172a] dark:text-[#bbf7d0] dark:hover:border-[#21c45d] dark:hover:bg-[#13221a]",
  ghost: "border-transparent bg-transparent text-[#B21F1F] hover:bg-[#fdf2f2] dark:text-[#21c45d] dark:hover:bg-[#21c45d]/10",
  danger: "border-[#B21F1F] bg-[#B21F1F] text-white hover:border-[#971919] hover:bg-[#971919]",
  icon:
    "border-[#e5c2c2] bg-white text-[#B21F1F] hover:border-[#d79f9f] hover:bg-[#fdf2f2] dark:border-[#14532d] dark:bg-[#0f172a] dark:text-[#21c45d] dark:hover:border-[#21c45d] dark:hover:bg-[#13221a] px-0",
};

const sizeClasses = {
  md: "min-h-[42px] px-4 text-base",
  sm: "min-h-9 px-3 text-sm",
};

export default function Button({
  children,
  type = "button",
  variant = "primary",
  size = "md",
  icon: Icon,
  loading = false,
  fullWidth = false,
  className = "",
  disabled,
  ...props
}) {
  const classes = [
    "inline-flex items-center justify-center gap-2 rounded-lg border font-semibold leading-none transition focus:outline-none focus:ring-2 focus:ring-[#B21F1F]/20 dark:focus:ring-[#21c45d]/20 disabled:cursor-not-allowed disabled:opacity-70",
    variantClasses[variant] || variantClasses.primary,
    sizeClasses[size] || sizeClasses.md,
    fullWidth ? "w-full" : "",
    variant === "icon" ? "w-[38px]" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button type={type} className={classes} disabled={disabled || loading} {...props}>
      {loading ? <span aria-hidden="true">...</span> : null}
      {!loading && Icon ? <Icon size={18} /> : null}
      {children ? <span>{children}</span> : null}
    </button>
  );
}

