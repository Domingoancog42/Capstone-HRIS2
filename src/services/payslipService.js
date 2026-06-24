import api from "./api";

export async function fetchPayslipData() {
  const response = await api.get("/payslip.php");
  return response.data;
}
