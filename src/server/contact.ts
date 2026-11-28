'use server'

import config from '@payload-config'
import { getPayload } from 'payload'
import { z } from 'zod'

type ContactState = { status: 'idle' | 'success' | 'error'; message: string }
const received: ContactState = { status: 'success', message: 'Thank you. The newsroom received your message.' }
const contactForm = z.object({
  name: z.string().trim().min(1, 'Enter your name.').max(199),
  email: z.string().trim().toLowerCase().max(199).pipe(z.email('Enter a valid email address.')),
  message: z.string().trim().min(5, 'Enter a message of at least five characters.').max(4970),
  terms: z.literal('on', { error: 'Accept the terms before sending your message.' }),
})

export async function sendContactMessage(_: ContactState, form: FormData): Promise<ContactState> {
  if (form.get('website')) return received
  const parsed = contactForm.safeParse({
    name: form.get('name'), email: form.get('email'), message: form.get('message'), terms: form.get('terms'),
  })
  if (!parsed.success) return { status: 'error', message: parsed.error.issues[0].message }

  const { name, email, message } = parsed.data
  try {
    const payload = await getPayload({ config })
    const { totalDocs } = await payload.count({
      collection: 'contact-messages', overrideAccess: true,
      where: { and: [{ email: { equals: email } }, { message: { equals: message } },
        { createdAt: { greater_than_equal: new Date(Date.now() - 5 * 60_000).toISOString() } }] },
    })
    if (!totalDocs) await payload.create({ collection: 'contact-messages', overrideAccess: true, data: { name, email, message } })
    return received
  } catch {
    return { status: 'error', message: 'Could not save your message. Try again shortly.' }
  }
}
