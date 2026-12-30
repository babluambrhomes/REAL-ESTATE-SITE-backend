import { z } from "zod";

export const autocompleteLocationQuerySchema = z.object({
  q: z.string().trim().min(2).max(200),
});

export type AutocompleteLocationQueryInput = z.infer<typeof autocompleteLocationQuerySchema>;
