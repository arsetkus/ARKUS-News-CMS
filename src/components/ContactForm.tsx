'use client'

import { useActionState, useState } from 'react'
import { sendContactMessage } from '@/server/contact'

const empty = { name: '', email: '', message: '', terms: false }

export function ContactForm() {
  const [fields, setFields] = useState(empty)
  const [state, action, pending] = useActionState<Awaited<ReturnType<typeof sendContactMessage>>, FormData>(
    async (previous, form) => {
      const result = await sendContactMessage(previous, form)
      if (result.status === 'success') setFields(empty)
      return result
    }, { status: 'idle', message: '' },
  )

  return <form className="contact-form" action={action}>
    <fieldset disabled={pending}>
      <div>
        <label htmlFor="contact-name">Name</label>
        <input id="contact-name" name="name" autoComplete="name" required maxLength={199} value={fields.name}
          onChange={event => setFields({ ...fields, name: event.target.value })} />
      </div>
      <div>
        <label htmlFor="contact-email">Email</label>
        <input id="contact-email" name="email" type="email" autoComplete="email" required maxLength={199} value={fields.email}
          onChange={event => setFields({ ...fields, email: event.target.value })} />
      </div>
      <div className="contact-form-wide">
        <label htmlFor="contact-message">Message</label>
        <textarea id="contact-message" name="message" rows={5} required minLength={5} maxLength={4970} value={fields.message}
          onChange={event => setFields({ ...fields, message: event.target.value })} />
      </div>
      <input type="text" name="website" autoComplete="off" tabIndex={-1} hidden />
      <label className="contact-terms contact-form-wide">
        <input name="terms" type="checkbox" checked={fields.terms} required onChange={event => setFields({ ...fields, terms: event.target.checked })} />
        <span>I agree to the <a href="/terms-conditions" target="_blank" rel="noopener noreferrer">Terms &amp; Conditions</a>.</span>
      </label>
      <div className="contact-form-wide">
        <button type="submit" className="primary-button">{pending ? 'Mengirim…' : 'Send message'}</button>
      </div>
    </fieldset>
    {state.message && <p className="contact-form-status" data-status={state.status}
      role={state.status === 'error' ? 'alert' : 'status'}>{state.message}</p>}
  </form>
}
