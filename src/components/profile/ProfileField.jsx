import React from "react";

export default function ProfileField({
  label,
  name,
  value,
  onChange,
  required = false,
  error = "",
  helper = "",
  placeholder = "",
  type = "text",
  as = "input",
  options = [],
  rows = 4,
  readOnly = false,
  className = "",
}) {
  const baseClasses = `profile-field-input w-full rounded-2xl border bg-white px-4 py-3 text-sm text-slate-900 outline-none transition ${
    readOnly
      ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-500"
      : error
        ? "border-[#B21F1F] focus:border-[#971919] focus:ring-2 focus:ring-[#B21F1F]/10"
        : "border-[#e5c2c2] focus:border-[#B21F1F] focus:ring-2 focus:ring-[#B21F1F]/10"
  } ${className}`.trim();

  const labelNode = (
    <label htmlFor={name} className="profile-field-label mb-2 block text-sm font-semibold text-slate-700">
      {label}
      {required ? <span className="profile-field-required ml-1 text-[#B21F1F]">*</span> : null}
    </label>
  );

  return (
    <div className="profile-field w-full">
      {labelNode}
      {as === "textarea" ? (
        <textarea
          id={name}
          name={name}
          rows={rows}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          readOnly={readOnly}
          disabled={readOnly}
          className={`${baseClasses} resize-y`}
        />
      ) : null}

      {as === "select" ? (
        <select
          id={name}
          name={name}
          value={value}
          onChange={onChange}
          disabled={readOnly}
          className={baseClasses}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : null}

      {as === "input" ? (
        <input
          id={name}
          name={name}
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          readOnly={readOnly}
          disabled={readOnly}
          className={baseClasses}
        />
      ) : null}

      {helper ? <p className="profile-field-helper m-0 mt-2 text-xs text-slate-500">{helper}</p> : null}
      {error ? <p className="profile-field-error m-0 mt-2 text-xs font-semibold text-[#971919]">{error}</p> : null}
    </div>
  );
}
