import { z } from 'zod';

export const phone10Schema = z
  .string()
  .trim()
  .regex(/^[0-9]{10}$/, '10-digit mobile number daalein');

export const loginSchema = z.object({
  email: z.string().trim().email('Sahi email daalein'),
  password: z.string().min(6, 'Kam se kam 6 characters ka password daalein'),
});

export const createUserSchema = z.object({
  full_name: z.string().trim().min(2, 'Poora naam kam se kam 2 letters ka ho'),
  email: z.string().trim().email('Sahi email daalein'),
  phone: phone10Schema.optional().or(z.literal('')),
  password: z.string().min(8, 'Password kam se kam 8 characters ka ho'),
  role: z.enum(['owner', 'salesman']),
  fuel_enabled: z.boolean().default(false),
});

export const updateUserFlagsSchema = z.object({
  user_id: z.string().uuid(),
  is_active: z.boolean().optional(),
  fuel_enabled: z.boolean().optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserFlagsInput = z.infer<typeof updateUserFlagsSchema>;
