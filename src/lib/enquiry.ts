import { z } from 'zod';

function isSwissPhone(value: string) {
  if (!/^[0-9+ ().-]{8,25}$/.test(value)) return false;
  const compact = value.replace(/^(\+41|0041)\s*\(0\)/, '$1').replace(/[ ().-]/g, '');
  return /^(?:0|\+41|0041)[1-9]\d{8}$/.test(compact);
}

export const enquirySchema = z.object({
  postcode: z.string().regex(/^[1-9]\d{3}$/, 'Gültige Schweizer PLZ erforderlich'),
  municipality: z.string().trim().min(2).max(80),
  gardenSize: z.enum(['under100', '100-300', '301-600', 'over600', 'unknown']),
  tasks: z.array(z.enum(['lawn','hedges','weeding','pruning','leaves','other'])).min(1).max(6).refine((items) => new Set(items).size === items.length),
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
  if (data.contactMethod === 'phone' && !isSwissPhone(data.contact)) {
    ctx.addIssue({ code: 'custom', message: 'Ungültige Telefonnummer', path: ['contact'] });
  }
});
export type Enquiry = z.infer<typeof enquirySchema>;
