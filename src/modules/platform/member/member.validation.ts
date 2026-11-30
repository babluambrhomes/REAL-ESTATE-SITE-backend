import { z } from "zod";
import {
  OWNER_ONLY_PLATFORM_PERMISSION_KEYS,
  PLATFORM_PERMISSION_KEYS,
} from "../../../seed/permissions.catalog";

const platformPermissionKeys = z
  .array(
    z
      .string()
      .refine((key) => PLATFORM_PERMISSION_KEYS.has(key), {
        message: "Unknown platform permission",
      })
      .refine((key) => !OWNER_ONLY_PLATFORM_PERMISSION_KEYS.has(key), {
        message: "Reserved for the platform owner",
      })
  )
  .min(1, "Select at least one permission")
  .max(PLATFORM_PERMISSION_KEYS.size, "Unknown platform permission");

export const listPlatformMembersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: z.enum(["PENDING", "ACTIVE", "SUSPENDED", "REMOVED"]).optional(),
});

export const invitePlatformEmployeeSchema = z.object({
  email: z.string().email("Enter a valid email").trim().toLowerCase(),
  phone: z.string().min(7).max(15).trim().optional(),
  permissions: platformPermissionKeys,
  expiresInHours: z.number().int().min(1).max(720).optional(),
});

export const updateEmployeePermissionsSchema = z.object({
  permissions: platformPermissionKeys,
});

export const updatePlatformMemberStatusSchema = z.object({
  status: z.enum(["ACTIVE", "SUSPENDED"]),
});

export const acceptPlatformInvitationSchema = z.object({
  token: z.string().min(16, "Invitation token is required").trim(),
});

export type ListPlatformMembersQueryInput = z.infer<typeof listPlatformMembersQuerySchema>;
export type InvitePlatformEmployeeInput = z.infer<typeof invitePlatformEmployeeSchema>;
export type UpdateEmployeePermissionsInput = z.infer<typeof updateEmployeePermissionsSchema>;
export type UpdatePlatformMemberStatusInput = z.infer<typeof updatePlatformMemberStatusSchema>;
export type AcceptPlatformInvitationInput = z.infer<typeof acceptPlatformInvitationSchema>;
