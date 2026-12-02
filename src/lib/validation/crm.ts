import { z } from 'zod';
import { phone10Schema } from './auth';

export const optionalPhoneSchema = z
  .union([phone10Schema, z.literal(''), z.null(), z.undefined()])
  .transform((v) => (typeof v === 'string' && v.trim().length > 0 ? v.trim() : null));

export const createSiteSchema = z.object({
  name: z.string().trim().min(1, 'Site ya party ka naam daalein'),
  name_source: z.enum(['architect', 'client']),
  is_name_temporary: z.boolean().default(false),
  location: z.string().trim().min(1, 'Location daalein'),
  landmark: z.string().trim().optional().nullable(),
  construction_stage_id: z.string().optional().nullable(),
  assigned_to: z.string().optional().nullable(),
  remarks: z.string().trim().optional().nullable(),
  first_follow_up_date: z.string().optional().nullable(),
  architect_name: z.string().trim().optional(),
  architect_phone: optionalPhoneSchema,
  client_name: z.string().trim().optional(),
  client_phone: optionalPhoneSchema,
  carpenter_name: z.string().trim().optional(),
  carpenter_phone: optionalPhoneSchema,
});

export const logVisitSchema = z.object({
  site_id: z.string().min(1),
  visit_date: z.string().min(10),
  result: z.string().trim().min(1, 'Visit result chunein'),
  discussion: z.string().trim().optional().nullable(),
  product_req: z.string().trim().optional().nullable(),
  thickness_spec: z.string().trim().optional().nullable(),
  approx_qty: z.string().trim().optional().nullable(),
  rate_discussed: z.string().trim().optional().nullable(),
  construction_stage_id: z.string().optional().nullable(),
  milestone_1_contact: z.boolean().optional(),
  milestone_2_visit: z.boolean().default(true),
  milestone_3_needs: z.boolean().optional(),
  milestone_4_quote: z.boolean().optional(),
  next_action: z.string().trim().optional().nullable(),
  next_date: z.string().optional().nullable(),
  remarks: z.string().trim().optional().nullable(),
});

export const logCallSchema = z.object({
  site_id: z.string().min(1),
  call_date: z.string().min(10),
  call_result: z.enum(['baat_hui', 'nahi_uthaya', 'callback', 'not_interested']),
  remarks: z.string().trim().optional().nullable(),
  next_date: z.string().optional().nullable(),
});

export const rescheduleSchema = z.object({
  follow_up_id: z.string().min(1),
  new_date: z.string().min(10),
  new_time: z.string().optional().nullable(),
  certainty: z.enum(['tentative', 'confirmed']),
  reason: z.string().trim().min(1, 'Reschedule ka reason daalein'),
});

export const expectedOrderSchema = z.object({
  site_id: z.string().min(1),
  product: z.string().trim().min(1, 'Product daalein'),
  approx_qty: z.string().trim().optional().nullable(),
  expected_date: z.string().min(10),
  notes: z.string().trim().optional().nullable(),
});

export const verifyOrderSchema = z.object({
  order_id: z.string().min(1),
  order_number: z.string().trim().min(1, 'Order number daalein'),
  order_date: z.string().min(10),
  value_inr: z.coerce.number().positive('Value 0 se zyada honi chahiye'),
});

export const logMeetingSchema = z.object({
  architect_id: z.string().min(1),
  meeting_date: z.string().min(10),
  accompanied_by: z.string().trim().optional().nullable(),
  outcome: z.enum(['relationship_visit', 'new_site_referral', 'no_meeting']),
  discussion: z.string().trim().optional().nullable(),
  next_date: z.string().optional().nullable(),
});

export const promisedActionSchema = z.object({
  architect_id: z.string().min(1),
  title: z.string().trim().min(1, 'Action likhein'),
  due_date: z.string().min(10),
});

export const fuelEntrySchema = z.object({
  entry_date: z.string().min(10),
  day_type: z.enum(['working', 'holiday', 'leave', 'absent', 'no_travel']),
  start_km: z.coerce.number().int().nonnegative().nullable().optional(),
  end_km: z.coerce.number().int().nonnegative().nullable().optional(),
  remarks: z.string().trim().optional().nullable(),
});

export const fuelPaymentSchema = z.object({
  salesman_id: z.string().min(1),
  payment_date: z.string().min(10),
  amount_inr: z.coerce.number(),
  entry_type: z.enum(['payment', 'adjustment']),
  mode: z.enum(['cash', 'upi', 'other']),
  reference: z.string().trim().optional().nullable(),
  adjustment_reason: z.string().trim().optional().nullable(),
  remarks: z.string().trim().optional().nullable(),
});
