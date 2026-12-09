import { z } from 'zod';

const ClientEnvSchema = z.object({
  VITE_API_BASE_URL: z.string().default(''),
});

export const clientEnv = ClientEnvSchema.parse(import.meta.env);
