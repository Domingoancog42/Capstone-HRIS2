import React from "react";

export default function Table({
  columns = [],
  data = [],
  rowKey = "id",
  emptyMessage = "No records found.",
  className = "",
  tableClassName = "",
  stickyHeader = false,
}) {
  return (
    <div className={`overflow-x-auto ${className}`.trim()}>
      <table className={`min-w-[760px] w-full border-collapse ${tableClassName}`.trim()}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.key}
                className={`border-b border-slate-200 bg-slate-50 px-4 py-3 text-left align-middle text-[0.82rem] font-extrabold uppercase text-slate-700 ${
                  stickyHeader ? "sticky top-0 z-10" : ""
                } ${column.headerClassName || ""}`.trim()}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.length > 0 ? (
            data.map((row, index) => (
              <tr key={row[rowKey] ?? index} className="transition hover:bg-slate-50">
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={`border-b border-slate-200 px-4 py-3.5 align-middle ${column.cellClassName || ""}`.trim()}
                  >
                    {column.render ? column.render(row, index) : row[column.key]}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td
                colSpan={columns.length || 1}
                className="border-b border-slate-200 px-4 py-3.5 text-center text-slate-500"
              >
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
