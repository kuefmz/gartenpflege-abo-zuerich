import { z } from 'zod';

export const enquirySchema = z.object({
  postcode: z.string().regex(/^\d{4}$/, 'Gültige Schweizer PLZ erforderlich'),
  municipality: z.string().trim().min(2).max(80),
  gardenSize: z.enum(['under100', '100-300', '301-600', 'over600', 'unknown']),
  tasks: z.array(z.enum(['lawn','hedges','weeding','pruning','leaves','other'])).min(1).max(6),
  frequency: z.enum(['weekly','biweekly','monthly','seasonal','unsure']),
  notes: z.string().trim().max(1000).default(''),
  fullName: z.string().trim().min(2).max(120),
  contactMethod: z.enum(['email','phone']),
  contact: z.string().trim().min(6).max(160),
  privacyAccepted: z.literal('yes'),
  website: z.string().max(0).default('')
}).superRefine((data, ctx) => {
  if (data.contactMethod === 'email' && !z.string().email().safeParse(data.contact).success) {
    ctx.addIssue({ code: 'custom', message: 'Ungültige E-Mail-Adresse', path: ['contact'] });
  }
  if (data.contactMethod === 'phone' && !/^\+?[0-9 ()\-]{8,25}$/.test(data.contact)) {
    ctx.addIssue({ code: 'custom', message: 'Ungültige Telefonnummer', path: ['contact'] });
  }
});
export type Enquiry = z.infer<typeof enquirySchema>;
