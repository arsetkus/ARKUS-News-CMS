'use client'

import { useActionState } from 'react'
import { subscribeNewsletter } from '@/server/newsletter'

export function NewsletterForm() {
  const [state, action, pending] = useActionState<Awaited<ReturnType<typeof subscribeNewsletter>>, FormData>(
    subscribeNewsletter, { status: 'idle', message: '' },
  )

  return <form className="footer-newsletter" action={action}>
    <label htmlFor="newsletter-email">Sign up for our newsletter</label>
    <div className="newsletter-fields">
      <input id="newsletter-email" name="email" type="email" autoComplete="email"
        placeholder="Email address" required maxLength={199} aria-invalid={state.status === 'error' || undefined}
        aria-describedby="newsletter-status" />
      <input type="text" name="website" autoComplete="off" tabIndex={-1} hidden />
      <button type="submit" disabled={pending}>{pending ? 'Mendaftar…' : 'Subscribe'}</button>
    </div>
    <p id="newsletter-status" role="status" data-status={state.status}>{state.message}</p>
  </form>
}
