import { z } from "zod";

const orgProfileFields = {
  headline: z.string().max(200).trim().optional(),
  about: z.string().max(5000).trim().optional(),
  experienceYears: z.number().int().min(0).max(150).optional(),
  specializations: z.array(z.string()).optional(),
  languages: z.array(z.string()).optional(),
  addressLine: z.string().trim().optional(),
  city: z.string().trim().optional(),
  state: z.string().trim().optional(),
  country: z.string().trim().optional(),
  pincode: z.string().trim().optional(),
  contactPhone: z.string().min(7).max(15).trim().optional(),
  contactEmail: z.string().email("Enter a valid email").trim().toLowerCase().optional(),
  showContactToBuyers: z.boolean().optional(),
  isAvailable: z.boolean().optional(),
  responseTimeMinutes: z.number().int().min(0).optional(),
  availabilityDetails: z.record(z.string(), z.any()).optional(),
  locations: z.array(z.any()).optional(),
  achievements: z.array(z.any()).optional(),
  socialLinks: z.array(z.any()).optional(),
  leadPreferences: z.record(z.string(), z.any()).optional(),
};

const orgBusinessFields = {
  description: z.string().max(5000).trim().optional(),
  website: z.string().url("Enter a valid website URL").trim().optional(),
  registrationNumber: z.string().trim().max(100).optional(),
  gstNumber: z.string().trim().max(20).optional(),
  panNumber: z.string().trim().max(20).optional(),
  yearEstablished: z.number().int().min(1800).max(2100).optional(),
  employeeCount: z.number().int().min(1).optional(),
};

export const createOrganizationSchema = z.object({
  name: z
    .string()
    .min(2, "Organization name must be at least 2 characters")
    .max(200, "Organization name must be at most 200 characters")
    .trim(),
  reraNumber: z.string().trim().max(50).optional(),
  categoryId: z.string().uuid("Invalid category"),
  ...orgBusinessFields,
  ...orgProfileFields,
});

export const updateOrganizationSchema = z
  .object({
    name: z.string().min(2).max(200).trim().optional(),
    reraNumber: z.string().trim().max(50).optional(),
    categoryId: z.string().uuid("Invalid category").optional(),
    ...orgBusinessFields,
    ...orgProfileFields,
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "Provide at least one field to update",
  });

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;
