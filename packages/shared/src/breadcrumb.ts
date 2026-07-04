import { z } from "zod";

export const BreadcrumbSchema = z.object({
  id: z.string().uuid(),
  timestamp: z.number().int().nonnegative(),
  label: z.string().min(1).max(500),
  kind: z.enum(["click", "route_change", "form_submit", "manual"]),
  data: z.record(z.string(), z.unknown()).optional()
});

export type Breadcrumb = z.infer<typeof BreadcrumbSchema>;
