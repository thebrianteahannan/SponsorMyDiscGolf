export const ADMIN_PDGA = "90265";

export function isAdminPdga(value?: string | null) {
  const number = (value ?? "").replace(/\D/g, "");
  return number === ADMIN_PDGA || number === "0";
}
