export const ADMIN_PDGA = "90265";

export function isAdminPdga(value?: string | null) {
  return (value ?? "").replace(/\D/g, "") === ADMIN_PDGA;
}
