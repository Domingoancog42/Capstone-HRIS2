import React from "react";

const currencyFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function hasValue(value) {
  return String(value ?? "").trim() !== "";
}

function displayValue(value, fallback = "Not recorded") {
  return hasValue(value) ? String(value).trim() : fallback;
}

function formatDate(value) {
  if (!hasValue(value)) {
    return "Not recorded";
  }

  const parsed = new Date(`${value}T00:00:00`);

  if (Number.isNaN(parsed.getTime())) {
    return displayValue(value);
  }

  return dateFormatter.format(parsed);
}

function formatSalary(value) {
  const amount = Number(value);

  if (!Number.isFinite(amount) || amount <= 0) {
    return "Not recorded";
  }

  return currencyFormatter.format(amount);
}

function formatTenure(dateHired) {
  if (!hasValue(dateHired)) {
    return "Not recorded";
  }

  const startDate = new Date(`${dateHired}T00:00:00`);

  if (Number.isNaN(startDate.getTime())) {
    return "Not recorded";
  }

  const today = new Date();
  let years = today.getFullYear() - startDate.getFullYear();
  let months = today.getMonth() - startDate.getMonth();

  if (today.getDate() < startDate.getDate()) {
    months -= 1;
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const parts = [];
  if (years > 0) {
    parts.push(`${years} year${years === 1 ? "" : "s"}`);
  }
  if (months > 0 || parts.length === 0) {
    parts.push(`${months} month${months === 1 ? "" : "s"}`);
  }

  return parts.join(", ");
}

function DetailItem({ label, value }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
      <p className="m-0 text-xs font-bold uppercase text-slate-500">{label}</p>
      <p className="m-0 mt-2 text-sm font-semibold text-slate-950">{value}</p>
    </div>
  );
}

export default function ServiceRecordSection({ values }) {
  const serviceRows = [
    {
      id: "current",
      from: formatDate(values.dateHired),
      to: "Present",
      designation: displayValue(values.position),
      status: displayValue(values.employmentStatus || values.status),
      salary: formatSalary(values.basicSalary),
      station: displayValue(values.department),
      branch: "Mines and Geosciences Bureau",
      remarks: displayValue(values.status, "Active"),
    },
  ];

  return (
    <section className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="border-b border-slate-100 pb-4">
        <h3 className="m-0 text-lg font-semibold text-slate-950">Service Record</h3>
        <p className="m-0 mt-2 max-w-3xl text-sm leading-6 text-slate-500">
          Current appointment details and length of service based on the employee master record.
        </p>
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <DetailItem label="Employee ID" value={displayValue(values.employeeId, "Not linked")} />
        <DetailItem label="Date Hired" value={formatDate(values.dateHired)} />
        <DetailItem label="Length of Service" value={formatTenure(values.dateHired)} />
        <DetailItem label="Current Status" value={displayValue(values.status)} />
      </div>

      <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200">
        <div className="overflow-x-auto">
          <table className="min-w-[1120px] w-full border-collapse">
            <thead className="bg-slate-50">
              <tr>
                {["From", "To", "Designation", "Status", "Salary", "Station / Division", "Branch", "Remarks"].map((header) => (
                  <th key={header} className="border-b border-slate-200 px-4 py-3 text-left text-xs font-bold uppercase text-slate-600">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {serviceRows.map((row) => (
                <tr key={row.id} className="border-b border-slate-100">
                  <td className="px-4 py-3 text-sm text-slate-700">{row.from}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{row.to}</td>
                  <td className="px-4 py-3 text-sm font-semibold text-slate-900">{row.designation}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{row.status}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{row.salary}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{row.station}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{row.branch}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{row.remarks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
