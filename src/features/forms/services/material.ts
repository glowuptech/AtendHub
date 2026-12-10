export const formMaterialBucket = "form-materials";
export const formMaterialLimit = 4 * 1024 * 1024;

export function materialBelongsTo(path: string, organizationId: string, clientId: string) {
  return path.startsWith(`${organizationId}/${clientId}/`) &&
    /^[a-f0-9-]{36}\.pdf$/.test(path.split("/")[2] ?? "") &&
    path.split("/").length === 3;
}
