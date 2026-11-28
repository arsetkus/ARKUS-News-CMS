'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { profileDetailsSchema, profileLinks, type ProfileDetails } from '@/profile-details'
import { imageTypes, uploadPhoto } from './photo-upload'

export function ReporterProfileForm({ initial, initialPhoto, initialURL }: {
  initial: ProfileDetails
  initialPhoto: string | null
  initialURL: string | null
}) {
  const [fields, setFields] = useState(initial)
  const [photoURL, setPhotoURL] = useState(initialPhoto)
  const [profileURL, setProfileURL] = useState(initialURL)
  const [removePhoto, setRemovePhoto] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const change = <K extends keyof ProfileDetails>(name: K, value: ProfileDetails[K]) =>
    setFields(current => ({ ...current, [name]: value }))

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fileInput = event.currentTarget.elements.namedItem('reporter-photo') as HTMLInputElement
    const file = fileInput.files?.[0]
    const parsed = profileDetailsSchema.safeParse(fields)
    setError('')
    setSaved(false)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the profile fields.')
      return
    }
    setBusy(true)
    try {
      const photo = removePhoto ? null : file ? (await uploadPhoto(file, `Photo of ${parsed.data.name}`)).id : undefined
      const response = await fetch('/newsroom/profile/api', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...parsed.data, photo }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Could not save the profile.')
      setPhotoURL(result.photoURL)
      setProfileURL(result.profileURL)
      setFields(current => ({ ...current, whatsapp: result.whatsapp, whatsappPublic: result.whatsappPublic }))
      setRemovePhoto(false)
      fileInput.value = ''
      setSaved(true)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save the profile.')
    } finally {
      setBusy(false)
    }
  }

  return <form className="desk-panel reporter-profile-form" onSubmit={save}>
    {error && <p className="desk-message desk-error" role="alert">{error}</p>}
    {saved && <p className="desk-message" role="status">Profile saved.</p>}
    <fieldset disabled={busy}>
      <label htmlFor="reporter-name">Public name</label>
      <input id="reporter-name" required maxLength={100} value={fields.name} onChange={event => change('name', event.target.value)} />
      <label htmlFor="reporter-photo">Profile photo</label>
      {photoURL && !removePhoto && <img className="public-profile-photo" src={photoURL} alt="Current profile photo" width={136} height={136} />}
      <input type="file" id="reporter-photo" accept={imageTypes} onChange={() => setRemovePhoto(false)} />
      {photoURL && <label className="profile-check">
        <input type="checkbox" checked={removePhoto} onChange={event => setRemovePhoto(event.target.checked)} /> Remove profile photo
      </label>}
      <label htmlFor="reporter-bio">Bio</label>
      <textarea id="reporter-bio" rows={4} maxLength={800} value={fields.bio} onChange={event => change('bio', event.target.value)} />
      <label htmlFor="reporter-wa">WhatsApp number</label>
      <input type="tel" id="reporter-wa" maxLength={40} value={fields.whatsapp} placeholder="+1 202 555 0100"
        onChange={event => change('whatsapp', event.target.value)} />
      <label className="profile-check">
        <input type="checkbox" checked={fields.whatsappPublic}
          onChange={event => change('whatsappPublic', event.target.checked)} /> Show WhatsApp on the public profile
      </label>
      <h2>Social media and website</h2>
      <div className="split-fields">
        {profileLinks.map(([key, label]) => <div key={key}>
          <label htmlFor={`reporter-${key}`}>{label}</label>
          <input type="url" id={`reporter-${key}`} placeholder="https://…" maxLength={500} value={fields[key]}
            onChange={event => change(key, event.target.value)} />
        </div>)}
      </div>
      <div className="desk-actions">
        <button className="primary-button" type="submit">{busy ? 'Menyimpan…' : 'Save profile'}</button>
        {profileURL && <Link className="outline-button" href={profileURL}>View public profile</Link>}
      </div>
    </fieldset>
  </form>
}
