import { z } from 'zod';
import { api } from './client';

/** The same list as ContactTopics in the API. */
export const CONTACT_TOPICS = ['sales', 'support', 'billing', 'privacy', 'complaint', 'other'] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

export const isContactTopic = (value: unknown): value is ContactTopic =>
  CONTACT_TOPICS.some((topic) => topic === value);

/** Messages are keys into the contact copy, so one schema serves both languages. */
export type ContactErrorKey = 'required' | 'tooLong' | 'tooShort' | 'email';
const message = (key: ContactErrorKey) => key;

const required = (max: number) =>
  z.string().trim().min(1, message('required')).max(max, message('tooLong'));

/** The same limits as SendContactMessageRequestValidator in the API. */
export const contactSchema = z.object({
  fullName: required(200),
  email: required(256).pipe(z.email(message('email'))),
  phoneNumber: z.string().trim().max(50, message('tooLong')),
  companyName: z.string().trim().max(200, message('tooLong')),
  topic: z.enum(CONTACT_TOPICS),
  message: required(4000).pipe(z.string().min(10, message('tooShort'))),
});
export type ContactForm = z.infer<typeof contactSchema>;

export const contact = {
  send: ({ phoneNumber, companyName, ...form }: ContactForm) =>
    api.post<{ reference: string }>('/public/contact', {
      ...form,
      phoneNumber: phoneNumber || null,
      companyName: companyName || null,
    }),
};
