'use server'

import config from '@payload-config'
import { getPayload } from 'payload'
import { z } from 'zod'

type SubscriptionState = { status: 'idle' | 'success' | 'error'; message: string }

const emailAddress = z.string().trim().toLowerCase().max(199).pipe(z.email())
const success: SubscriptionState = { status: 'success', message: 'This email is registered for the newsletter.' }

export async function subscribeNewsletter(_: SubscriptionState, form: FormData): Promise<SubscriptionState> {
  if (form.get('website')) return success
  const email = emailAddress.safeParse(form.get('email'))
  if (!email.success) return { status: 'error', message: 'Enter a valid email address.' }

  try {
    const payload = await getPayload({ config })
    const exists = async () => (await payload.count({
      collection: 'subscribers', where: { email: { equals: email.data } }, overrideAccess: true,
    })).totalDocs > 0
    try {
      if (!(await exists())) {
        await payload.create({ collection: 'subscribers', data: { email: email.data }, overrideAccess: true })
      }
    } catch (error) {
      if (!(await exists())) throw error
    }
    return success
  } catch {
    return { status: 'error', message: 'Could not save your email. Try again shortly.' }
  }
}
