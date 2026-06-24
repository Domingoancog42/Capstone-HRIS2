import React, { useEffect, useMemo, useState } from "react";
import { Toaster, toast } from "react-hot-toast";
import {
  Plus,
  Search,
} from "lucide-react";
import { faEye, faPen, faUserPlus } from "@fortawesome/free-solid-svg-icons";
import ActionIconButton from "../../components/UI/ActionIconButton";
import Button from "../../components/UI/button";
import Card, {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/UI/card";
import InputField from "../../components/UI/InputField";
import Modal from "../../components/UI/modal";
import Table from "../../components/UI/table";
import CreateEmployee from "../../page/Admin/create_employee";
import {
  createEmployee,
  getEmployeeOptions,
  getEmployees,
  getUsers,
  updateEmployee,
  updateEmployeeProfileImage,
} from "../../services/api";
import { resolveBackendAssetUrl } from "../../utils/backendAssetUrl";
import { getRoleLabel, normalizeRole } from "../../utils/roleRoutes";

const DEFAULT_EMPLOYEE_ROWS_PER_PAGE = 10;
const EMPLOYEE_MANAGEMENT_FORM_ID = "employee-management-form";
const HEADER_TOASTER_PROPS = {
  position: "top-right",
  containerStyle: { top: 72, right: 24, zIndex: 99999 },
  toastOptions: { duration: 4500 },
};

const employeeCurrencyFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function buildNextEmployeeId(employees) {
  const year = new Date().getFullYear();
  const prefix = `EMP${year}-`;
  const maxNumber = employees.reduce((max, employee) => {
    const employeeId = String(employee.employeeId || "");

    if (!employeeId.startsWith(prefix)) {
      return max;
    }

    const numericPart = Number.parseInt(employeeId.slice(prefix.length), 10);
    return Number.isNaN(numericPart) ? max : Math.max(max, numericPart);
  }, 0);

  return `${prefix}${String(maxNumber + 1).padStart(4, "0")}`;
}

function resolveEmployeeInitials(employee) {
  const name = String(employee?.fullName || employee?.email || "Employee").trim();
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "E"
  );
}

function renderEmployeeIdBlock(employeeId) {
  const value = String(employeeId || "").trim();
  const match = value.match(/^(.*-)([^-]+)$/);

  if (!match) {
    return <span className="font-semibold text-slate-900">{value || "N/A"}</span>;
  }

  return (
    <div className="max-w-[92px] whitespace-normal text-sm font-semibold leading-6 text-slate-900">
      <span className="block">{match[1]}</span>
      <span className="block">{match[2]}</span>
    </div>
  );
}

function renderEmployeeNameBlock(employee) {
  const firstLine = [employee?.firstName, employee?.middleName]
    .filter(Boolean)
    .join(" ")
    .trim();
  const lastName = String(employee?.lastName || "").trim();
  const fallbackName = String(employee?.fullName || "").trim() || "N/A";

  if (!firstLine || !lastName) {
    return (
      <div className="max-w-[150px] whitespace-normal text-sm leading-6 text-slate-900">
        {fallbackName}
      </div>
    );
  }

  return (
    <div className="max-w-[150px] whitespace-normal text-sm leading-6 text-slate-900">
      <span className="block">{firstLine}</span>
      <span className="block">{lastName}</span>
    </div>
  );
}

function formatCurrencyValue(value) {
  const amount = Number.parseFloat(String(value ?? "").replace(/,/g, ""));
  return employeeCurrencyFormatter.format(Number.isFinite(amount) ? amount : 0);
}

function formatDateValue(value) {
  if (!value) {
    return "N/A";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
}

export default function EmployeeManagementWorkspace({
  allowAccountCreation = false,
}) {
  const [employees, setEmployees] = useState([]);
  const [employeeQuery, setEmployeeQuery] = useState("");
  const [employeeDivisionFilter, setEmployeeDivisionFilter] = useState("");
  const [employeeRowsPerPage, setEmployeeRowsPerPage] = useState(DEFAULT_EMPLOYEE_ROWS_PER_PAGE);
  const [currentPage, setCurrentPage] = useState(1);
  const [employeeOptions, setEmployeeOptions] = useState({ divisions: [], designations: [], roles: [] });
  const [employeeError, setEmployeeError] = useState("");
  const [employeeSaving, setEmployeeSaving] = useState(false);
  const [employeeLoading, setEmployeeLoading] = useState(true);
  const [employeeModalOpen, setEmployeeModalOpen] = useState(false);
  const [employeeViewOpen, setEmployeeViewOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [viewingEmployee, setViewingEmployee] = useState(null);

  useEffect(() => {
    let mounted = true;

    const loadEmployees = async () => {
      setEmployeeLoading(true);

      try {
        const [employeesResult, optionsResult, usersResult] = await Promise.all([
          getEmployees(),
          getEmployeeOptions(),
          getUsers(),
        ]);

        if (!mounted) {
          return;
        }

        setEmployees(employeesResult.employees || []);
        setEmployeeOptions({
          divisions: optionsResult.divisions || [],
          designations: optionsResult.designations || [],
          roles: (usersResult.roles || []).map((role) => ({
            ...role,
            key: normalizeRole(role.name),
            label: getRoleLabel(role.name),
          })),
        });
        setEmployeeError("");
      } catch (error) {
        if (!mounted) {
          return;
        }

        setEmployeeError(error.response?.data?.message || "Unable to load employee records.");
      } finally {
        if (mounted) {
          setEmployeeLoading(false);
        }
      }
    };

    loadEmployees();

    return () => {
      mounted = false;
    };
  }, []);

  const filteredEmployees = useMemo(() => {
    const search = employeeQuery.trim().toLowerCase();

    return employees.filter((employee) => {
      const matchesSearch = !search || [
        employee.employeeId,
        employee.fullName,
        employee.department,
        employee.position,
        employee.status,
      ]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(search));
      const matchesDivision = !employeeDivisionFilter || employee.department === employeeDivisionFilter;
      return matchesSearch && matchesDivision;
    });
  }, [employeeDivisionFilter, employeeQuery, employees]);

  const employeeDivisionOptions = useMemo(
    () => Array.from(new Set(employees.map((item) => item.department).filter(Boolean))).sort(),
    [employees]
  );

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / employeeRowsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const nextEmployeeId = useMemo(() => buildNextEmployeeId(employees), [employees]);

  const paginatedEmployees = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * employeeRowsPerPage;
    return filteredEmployees.slice(startIndex, startIndex + employeeRowsPerPage);
  }, [employeeRowsPerPage, filteredEmployees, safeCurrentPage]);

  const employeeColumns = [
    {
      key: "index",
      header: "No.",
      headerClassName: "w-[72px]",
      cellClassName: "w-[72px]",
      render: (_row, index) => (
        <span className="font-medium text-slate-700">
          {(safeCurrentPage - 1) * employeeRowsPerPage + index + 1}
        </span>
      ),
    },
    {
      key: "employeeId",
      header: "Employee ID",
      headerClassName: "w-[124px]",
      cellClassName: "w-[124px]",
      render: (row) => renderEmployeeIdBlock(row.employeeId),
    },
    {
      key: "fullName",
      header: "Full Name",
      headerClassName: "w-[160px]",
      cellClassName: "w-[160px]",
      render: (row) => renderEmployeeNameBlock(row),
    },
    {
      key: "department",
      header: "Division",
      headerClassName: "w-[320px]",
      cellClassName: "w-[320px]",
      render: (row) => (
        <div className="max-w-[320px] whitespace-normal text-sm leading-7 text-slate-900">
          {row.department || "N/A"}
        </div>
      ),
    },
    {
      key: "position",
      header: "Position",
      headerClassName: "w-[170px]",
      cellClassName: "w-[170px]",
      render: (row) => (
        <div className="max-w-[170px] whitespace-normal text-sm leading-7 text-slate-900">
          {row.position || "N/A"}
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      headerClassName: "w-[92px]",
      cellClassName: "w-[92px]",
      render: (row) => (
        <span
          className={`inline-flex min-h-7 items-center rounded-full px-2.5 text-sm font-semibold ${
            row.status === "Active"
              ? "bg-emerald-50 text-emerald-700"
              : row.status === "On Leave"
                ? "bg-amber-50 text-amber-700"
                : "bg-slate-100 text-slate-700"
          }`}
        >
          {row.status}
        </span>
      ),
    },
    {
      key: "basicSalary",
      header: "Salary",
      headerClassName: "w-[150px]",
      cellClassName: "w-[150px]",
      render: (row) => (
        <span className="font-semibold text-slate-800">{formatCurrencyValue(row.basicSalary)}</span>
      ),
    },
    {
      key: "dateHired",
      header: "Hired Date",
      headerClassName: "w-[132px]",
      cellClassName: "w-[132px]",
      render: (row) => formatDateValue(row.dateHired),
    },
    {
      key: "actions",
      header: "Actions",
      headerClassName: "w-[132px]",
      cellClassName: "w-[132px]",
      render: (row) => (
        <div className="flex items-center gap-2">
          {allowAccountCreation ? (
            <ActionIconButton
              label="Create account"
              icon={faUserPlus}
              tone="approve"
            />
          ) : null}
          <ActionIconButton
            label="View employee"
            icon={faEye}
            tone="view"
            onClick={() => {
              setViewingEmployee(row);
              setEmployeeViewOpen(true);
            }}
          />
          <ActionIconButton
            label="Edit employee"
            icon={faPen}
            tone="edit"
            onClick={() => {
              setEditingEmployee(row);
              setEmployeeModalOpen(true);
            }}
          />
        </div>
      ),
    },
  ];

  const closeEmployeeModal = () => {
    setEmployeeModalOpen(false);
    setEditingEmployee(null);
  };

  const handleSaveEmployee = async (employeeData) => {
    setEmployeeSaving(true);
    setEmployeeError("");
    const {
      profileImageDataUrl = "",
      removeProfileImage = false,
      ...employeePayload
    } = employeeData;
    const isEditingEmployee = Boolean(editingEmployee);

    try {
      const result = isEditingEmployee
        ? await updateEmployee(editingEmployee.id, employeePayload)
        : await createEmployee(employeePayload);
      let savedEmployee = result.employee;
      let profileImageWarning = "";

      if (savedEmployee?.id && (profileImageDataUrl || removeProfileImage)) {
        try {
          const imageResult = await updateEmployeeProfileImage(savedEmployee.id, profileImageDataUrl);
          savedEmployee = imageResult.employee || savedEmployee;
        } catch (imageError) {
          profileImageWarning =
            imageError.response?.data?.message
            || imageError.message
            || "Unable to save the profile image.";
        }
      }

      setEmployees((current) => {
        if (isEditingEmployee) {
          return current.map((employee) => (
            employee.id === savedEmployee.id ? savedEmployee : employee
          ));
        }

        return [savedEmployee, ...current];
      });

      closeEmployeeModal();
      if (profileImageWarning) {
        const message = `Employee saved, but ${profileImageWarning}`;
        setEmployeeError(message);
        toast.error(message);
      } else {
        toast.success(isEditingEmployee ? "Employee edited successfully." : "Employee created successfully.");
      }
    } catch (error) {
      const message = error.response?.data?.message || "Unable to save employee.";
      setEmployeeError(message);
      toast.error(message);
    } finally {
      setEmployeeSaving(false);
    }
  };

  return (
    <>
      <Toaster {...HEADER_TOASTER_PROPS} />
      <Card className="w-full overflow-hidden">
        <CardHeader className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <CardTitle>Employees</CardTitle>
            <CardDescription>
              Manage your employee master list, basic details, and active records.
            </CardDescription>
            {employeeError ? (
              <p className="m-0 mt-2 text-sm font-semibold text-rose-700">{employeeError}</p>
            ) : null}
          </div>
          <div>
            <Button
              variant="primary"
              icon={Plus}
              onClick={() => {
                setEditingEmployee(null);
                setEmployeeModalOpen(true);
              }}
            >
              Add New Employee
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div>
            <p className="m-0 text-sm font-semibold text-slate-900">Filter Employees</p>
            <p className="m-0 mt-1 text-sm text-slate-500">
              Search employees, narrow by division, and choose how many rows to show.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <InputField
              label="Search Employee"
              name="employeeSearch"
              value={employeeQuery}
              onChange={(event) => {
                setEmployeeQuery(event.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search employees"
              icon={Search}
              aria-label="Search employees"
              className="w-full sm:w-[320px]"
            />
            <div className="w-full sm:w-[220px]">
              <label htmlFor="employeeDivisionFilter" className="mb-2 block text-sm font-semibold text-slate-700">
                Division
              </label>
              <select
                id="employeeDivisionFilter"
                value={employeeDivisionFilter}
                onChange={(event) => {
                  setEmployeeDivisionFilter(event.target.value);
                  setCurrentPage(1);
                }}
                className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none"
              >
                <option value="">All divisions</option>
                {employeeDivisionOptions.map((division) => (
                  <option key={division} value={division}>{division}</option>
                ))}
              </select>
            </div>
            <div className="w-full sm:w-[180px]">
              <label htmlFor="employeeRowsPerPage" className="mb-2 block text-sm font-semibold text-slate-700">
                Rows Per Page
              </label>
              <select
                id="employeeRowsPerPage"
                value={employeeRowsPerPage}
                onChange={(event) => {
                  setEmployeeRowsPerPage(Number(event.target.value) || DEFAULT_EMPLOYEE_ROWS_PER_PAGE);
                  setCurrentPage(1);
                }}
                className="min-h-[46px] w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-slate-900 outline-none"
              >
                {[5, 10, 15, 20, 25].map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200">
            <Table
              columns={employeeColumns}
              data={paginatedEmployees}
              emptyMessage={employeeLoading ? "Loading employee records..." : "No employee records found."}
              tableClassName="min-w-[1680px]"
              stickyHeader
            />
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-600">
              Showing{" "}
              {filteredEmployees.length === 0 ? 0 : (safeCurrentPage - 1) * employeeRowsPerPage + 1}
              {" "}-{" "}
              {Math.min(safeCurrentPage * employeeRowsPerPage, filteredEmployees.length)}
              {" "}of {filteredEmployees.length}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={safeCurrentPage === 1}
                onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
              >
                Previous
              </Button>
              <span className="text-sm font-semibold text-slate-700">
                Page {safeCurrentPage} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={safeCurrentPage === totalPages}
                onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Modal
        open={employeeModalOpen}
        title={editingEmployee ? "Edit Employee" : "Add New Employee"}
        maxWidth="max-w-[1120px]"
        onClose={closeEmployeeModal}
        footer={(
          <>
            <Button variant="ghost" onClick={closeEmployeeModal} disabled={employeeSaving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form={EMPLOYEE_MANAGEMENT_FORM_ID}
              disabled={employeeSaving}
            >
              {employeeSaving ? "Saving..." : editingEmployee ? "Save Changes" : "Create Employee"}
            </Button>
          </>
        )}
      >
        <CreateEmployee
          formId={EMPLOYEE_MANAGEMENT_FORM_ID}
          initialValues={editingEmployee}
          options={employeeOptions}
          nextEmployeeId={nextEmployeeId}
          onCancel={closeEmployeeModal}
          onSubmit={handleSaveEmployee}
          submitLabel={employeeSaving ? "Saving..." : editingEmployee ? "Save Changes" : "Create Employee"}
          showActions={false}
          submitting={employeeSaving}
        />
      </Modal>

      <Modal
        open={employeeViewOpen}
        title="Employee Details"
        maxWidth="max-w-[880px]"
        onClose={() => {
          setEmployeeViewOpen(false);
          setViewingEmployee(null);
        }}
        footer={(
          <Button
            variant="primary"
            onClick={() => {
              setEmployeeViewOpen(false);
              setViewingEmployee(null);
            }}
          >
            Close
          </Button>
        )}
      >
        {viewingEmployee ? (
          <div className="space-y-5">
            <div className="flex justify-center">
              <div className="grid h-28 w-28 place-items-center overflow-hidden rounded-full border border-slate-200 bg-slate-100 text-2xl font-bold text-slate-500 shadow-sm">
                {resolveBackendAssetUrl(viewingEmployee.profileImage) ? (
                  <img
                    src={resolveBackendAssetUrl(viewingEmployee.profileImage)}
                    alt={viewingEmployee.fullName || "Employee profile"}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{resolveEmployeeInitials(viewingEmployee)}</span>
                )}
              </div>
            </div>

            <dl className="grid gap-3 sm:grid-cols-2">
              <div><dt className="text-sm font-semibold text-slate-500">Employee ID</dt><dd className="m-0 text-slate-900">{viewingEmployee.employeeId || "N/A"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Full Name</dt><dd className="m-0 text-slate-900">{viewingEmployee.fullName || "N/A"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Email</dt><dd className="m-0 text-slate-900">{viewingEmployee.email || "N/A"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Phone</dt><dd className="m-0 text-slate-900">{viewingEmployee.phone || "N/A"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Division</dt><dd className="m-0 text-slate-900">{viewingEmployee.department || "N/A"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Position</dt><dd className="m-0 text-slate-900">{viewingEmployee.position || "N/A"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Status</dt><dd className="m-0 text-slate-900">{viewingEmployee.status || "N/A"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Employment Status</dt><dd className="m-0 text-slate-900">{viewingEmployee.employmentStatus || "N/A"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Date of Birth</dt><dd className="m-0 text-slate-900">{viewingEmployee.dateOfBirth || "N/A"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Date Hired</dt><dd className="m-0 text-slate-900">{viewingEmployee.dateHired || "N/A"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Salary Rate</dt><dd className="m-0 text-slate-900">{viewingEmployee.salaryRate || "N/A"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Basic Salary</dt><dd className="m-0 text-slate-900">{viewingEmployee.basicSalary || "N/A"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Address</dt><dd className="m-0 text-slate-900">{viewingEmployee.address || "N/A"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">City</dt><dd className="m-0 text-slate-900">{viewingEmployee.city || "N/A"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Province</dt><dd className="m-0 text-slate-900">{viewingEmployee.province || "N/A"}</dd></div>
              <div><dt className="text-sm font-semibold text-slate-500">Zip Code</dt><dd className="m-0 text-slate-900">{viewingEmployee.zipCode || "N/A"}</dd></div>
            </dl>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
