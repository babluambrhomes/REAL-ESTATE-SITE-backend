import prisma from "../../../config/prisma";
import { ApiError } from "../../../utils";
import { PermissionScope } from "../../../generated/prisma/enums";

const loadOrgPermissionIndex = async (): Promise<
  Map<string, { id: string }>
> => {
  const permissions = await prisma.permission.findMany({
    where: { scope: PermissionScope.ORGANIZATION },
    select: { id: true, resource: true, action: true },
  });

  return new Map(
    permissions.map((p) => [`${p.resource}:${p.action}`, { id: p.id }])
  );
};

const resolveRolePermissionIds = async (keys: string[]): Promise<string[]> => {
  const index = await loadOrgPermissionIndex();
  const ids: string[] = [];
  const missing: string[] = [];

  for (const key of new Set(keys)) {
    const match = index.get(key);
    if (match) ids.push(match.id);
    else missing.push(key);
  }

  if (missing.length > 0) {
    throw new ApiError(
      503,
      `Permissions missing from database (${missing.join(", ")}). Run the RBAC seed first: npm run prisma:seed`
    );
  }

  return ids;
};

export { loadOrgPermissionIndex, resolveRolePermissionIds };
