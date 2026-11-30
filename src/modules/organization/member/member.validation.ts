import { z } from "zod";
import {
  OWNER_ONLY_ORG_PERMISSION_KEYS,
  ORGANIZATION_PERMISSION_KEYS,
} from "../../../seed/permissions.catalog";

export const listMembersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: z.enum(["PENDING", "ACTIVE", "SUSPENDED", "REMOVED"]).optional(),
});

export const updateMemberSchema = z
  .object({
    roleId: z.string().uuid("Invalid role").optional(),
    status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
  })
  .refine((d) => d.roleId !== undefined || d.status !== undefined, {
    message: "Provide roleId or status to update",
  });

export const inviteMemberSchema = z
  .object({
    email: z.string().email("Enter a valid email").trim().toLowerCase(),
    phone: z.string().min(7).max(15).trim().optional(),
    roleId: z.string().uuid("Invalid role").optional(),
    roleName: z.string().trim().min(1).max(100).optional(),
    expiresInHours: z.number().int().min(1).max(720).optional(),
  })
  .refine((data) => Boolean(data.roleId || data.roleName), {
    message: "Select a role for this invitation",
    path: ["roleId"],
  });

export const acceptInvitationSchema = z.object({
  token: z.string().min(16, "Invitation token is required").trim(),
});

const rolePermissionKeys = z
  .array(
    z
      .string()
      .refine((key) => ORGANIZATION_PERMISSION_KEYS.has(key), {
        message: "Unknown organization permission",
      })
      .refine((key) => !OWNER_ONLY_ORG_PERMISSION_KEYS.has(key), {
        message: "Reserved for the organization owner",
      })
  )
  .min(1, "A role must grant at least one permission")
  .max(ORGANIZATION_PERMISSION_KEYS.size, "Unknown organization permission");

const roleNameField = z
  .string()
  .min(2, "Role name must be at least 2 characters")
  .max(100, "Role name must be at most 100 characters")
  .trim()
  .refine((name) => name.toLowerCase() !== "owner", {
    message: "Owner is a reserved role name",
  });

export const createRoleSchema = z.object({
  roleName: roleNameField,
  description: z.string().max(500).trim().optional(),
  permissions: rolePermissionKeys,
});

export const updateRoleSchema = z
  .object({
    roleName: roleNameField.optional(),
    description: z.string().max(500).trim().optional(),
    permissions: rolePermissionKeys.optional(),
  })
  .refine((d) => d.roleName !== undefined || d.description !== undefined || d.permissions !== undefined, {
    message: "Provide at least one field to update",
  });

export type ListMembersQueryInput = z.infer<typeof listMembersQuerySchema>;
export type UpdateMemberInput = z.infer<typeof updateMemberSchema>;
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;
