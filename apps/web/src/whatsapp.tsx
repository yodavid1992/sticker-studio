import { useEffect, useState } from 'react'
import { Check, Clipboard, MessageCircle, ShieldCheck } from 'lucide-react'
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString } from 'libphonenumber-js/max'
import type { CountryCode } from 'libphonenumber-js'
import { useTranslation } from 'react-i18next'
import type { Delivery, Result, WhatsAppView } from '../../../packages/shared/index.ts'
import { canonicalPhoneInput } from '../../../packages/shared/phone.ts'
import { api, assetUrl } from './api.ts'
import { Dialog } from './components.tsx'
import { errorKey } from './i18n.ts'

type Capabilities = { whatsapp: boolean; send: boolean }
const countries = getCountries()
const flag = (country: string) => String.fromCodePoint(...Array.from(country, letter => 127397 + letter.charCodeAt(0)))
function initialRegion(): CountryCode {
  const region = new Intl.Locale(navigator.language).region as CountryCode
  return countries.includes(region) ? region : 'US'
}
function parse(value: string, country: CountryCode) {
  const phone = parsePhoneNumberFromString(canonicalPhoneInput(value), { defaultCountry: country, extract: false })
  return phone?.isValid() ? phone.number : undefined
}
function PhoneInput({ id, value, change, country, select, disabled }: {
  id: string; value: string; change(value: string): void; country: CountryCode; select(country: CountryCode): void; disabled?: boolean
}) {
  const { t, i18n } = useTranslation()
  const names = new Intl.DisplayNames([i18n.resolvedLanguage || 'en'], { type: 'region' })
  return <div className="phone">
    <select aria-label={i18n.resolvedLanguage === 'es' ? 'País' : 'Country'} disabled={disabled} value={country}
      onChange={event => select(event.target.value as CountryCode)}>
      {countries.map(value => <option key={value} value={value}>{flag(value)} +{getCountryCallingCode(value)} · {names.of(value)}</option>)}
    </select>
    <input aria-label={t(id)} type="tel" autoComplete="off" value={value} disabled={disabled}
      onChange={event => change(event.target.value)} placeholder={t(id)} />
  </div>
}

export function WhatsAppPanel({ result }: { result?: Result }) {
  const { t } = useTranslation()
  const [capabilities, setCapabilities] = useState<Capabilities>()
  const [session, setSession] = useState<WhatsAppView>()
  const [sender, setSender] = useState('')
  const [receiver, setReceiver] = useState('')
  const [senderCountry, setSenderCountry] = useState(initialRegion)
  const [receiverCountry, setReceiverCountry] = useState(initialRegion)
  const [code, setCode] = useState('')
  const [notice, setNotice] = useState(false)
  const [own, setOwn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState<Delivery>()
  const [confirm, setConfirm] = useState(false)
  const [approved, setApproved] = useState(false)
  const [requestKey, setRequestKey] = useState('')
  const [retryable, setRetryable] = useState(false)
  const [copied, setCopied] = useState(false)
  const sendTo = own ? parse(sender, senderCountry) : parse(receiver, receiverCountry)
  const path = session ? '/whatsapp/sessions/' + session.sessionId : ''
  const closed = !session || ['FAILED', 'EXPIRED', 'DISCONNECTED', 'PAIRING_EXPIRED'].includes(session.status)
  const inFlight = message && ['UPLOADING_MEDIA', 'SENDING', 'SERVER_ACKNOWLEDGED'].includes(message.status)
  useEffect(() => { void api<Capabilities>('/capabilities').then(setCapabilities).catch(e => setError(errorKey(e))) }, [])
  useEffect(() => {
    if (!path || closed) return
    const events = new EventSource('/api' + path + '/events')
    events.onmessage = event => {
      const status = JSON.parse(event.data) as { session: WhatsAppView; messages: Delivery[] }
      setSession(status.session)
      if (status.session.status !== 'WAITING_FOR_PAIRING') setCode('')
      setMessage(current => status.messages.find(item => item.messageId === current?.messageId) ?? current)
    }
    return () => events.close()
  }, [path, closed])
  useEffect(() => { setRetryable(false) }, [sendTo, result?.id, session?.sessionId])

  async function pair() {
    const number = parse(sender, senderCountry)
    if (!number) return setError('phoneInvalid')
    setBusy(true); setError(''); setCode(''); setMessage(undefined)
    try {
      const created = await api<WhatsAppView>('/whatsapp/sessions', 'POST', { phoneNumber: number, acknowledged: notice })
      setSession(created)
      try {
        const paired = await api<WhatsAppView & { pairingCode?: string }>('/whatsapp/sessions/' + created.sessionId + '/pairing-code', 'POST')
        setSession(paired)
        setCode(paired.pairingCode || '')
      } catch (e) {
        const current = await api<WhatsAppView>('/whatsapp/sessions/' + created.sessionId).catch(() => created)
        setSession(current)
        throw e
      }
    } catch (e) { setError(errorKey(e)) }
    finally { setBusy(false) }
  }

  async function disconnect() {
    if (!path) return
    setError(''); setCode('')
    try { setSession(await api<WhatsAppView>(path, 'DELETE')) } catch (e) { setError(errorKey(e)) }
  }

  async function send() {
    if (!result || !sendTo || !approved) return
    setBusy(true); setError('')
    try {
      setMessage(await api<Delivery>(path + '/send', 'POST', { stickerId: result.id, recipientPhoneNumber: sendTo, idempotencyKey: requestKey, confirmed: true }))
      setConfirm(false)
      setRetryable(false)
    } catch (e) { setError(errorKey(e)); setRetryable(true) }
    finally { setBusy(false) }
  }

  return <details className="side-card whatsapp" open>
    <summary><MessageCircle size={19}/><strong>WhatsApp</strong><span className={'badge ' + (session?.connected ? 'green' : '')}>{session ? t('states.' + session.status) : t('states.DISCONNECTED')}</span></summary>
    <div className="panel-stack">
      <p className="notice"><ShieldCheck size={17}/>{t('waNotice')}</p>
      {!capabilities?.whatsapp && <p className="quiet">{t('disabledWa')}</p>}
      {error && <p role="alert" className="error">{t(error)}</p>}
      {session?.manualRevoke && <p className="notice">{t('manualRevoke')}</p>}
      {capabilities?.whatsapp && <>
        <label>{t('sender')}</label>
        <PhoneInput id="sender" value={sender} change={setSender} country={senderCountry} select={setSenderCountry} disabled={!closed || busy}/>
        {closed && <>
          <label className="check"><input type="checkbox" checked={notice} onChange={event => setNotice(event.target.checked)}/>{t('waAccept')}</label>
          <button className="button secondary" onClick={() => void pair()} disabled={busy || !notice || !parse(sender, senderCountry)}>{t(busy ? 'working' : 'pair')}</button>
        </>}
        {code && !closed && <div className="pair-code"><span>{t('code')}</span><strong>{code}</strong>
          <button className="icon" aria-label={t('copy')} onClick={() => void navigator.clipboard.writeText(code).then(() => setCopied(true)).catch(() => setError('errorGeneric'))}>{copied ? <Check size={17}/> : <Clipboard size={17}/>}</button></div>}
        {!closed && !session?.connected && <details open={Boolean(code)}><summary>{t('instructions')}</summary>
          <ol className="steps">{[1, 2, 3, 4, 5].map(step => <li key={step}>{t('wa' + step)}</li>)}</ol></details>}
        {session?.connected && <p className="connected"><span/>{t('connected')} · {session.maskedPhoneNumber}</p>}
        {!closed && <button className="mini" onClick={() => void disconnect()}>{t(session?.connected ? 'disconnect' : 'cancel')}</button>}
        <hr/>
        <label>{t('receiver')}</label>
        <PhoneInput id="receiver" value={own ? sender : receiver} change={setReceiver} country={own ? senderCountry : receiverCountry}
          select={setReceiverCountry} disabled={own}/>
        <label className="check"><input type="checkbox" checked={own} onChange={event => setOwn(event.target.checked)}/>{t('own')}</label>
        {!capabilities.send && <small>{t('sendDisabled')}</small>}
        <button className="button secondary" disabled={!session?.connected || !result || !sendTo || !capabilities.send || busy || Boolean(inFlight)}
          onClick={() => { if (!retryable) setRequestKey(crypto.randomUUID()); setApproved(false); setError(''); setConfirm(true) }}>{t('send')}</button>
        {message && <div className="notice" role="status">{t('states.' + message.status)}
          {message.status === 'DELIVERY_UNKNOWN' && <small>{t('receivedUnknown')}</small>}</div>}
      </>}
    </div>
    <Dialog open={confirm} setOpen={setConfirm} title={t('approveSend')}>
      {result && <img className="preview-thumb" src={assetUrl(result.id, 'webp', true)} alt="" />}
      <p>{result && t(result.kind)} · {result?.seconds}s</p>
      <dl className="dialog-details"><dt>{t('sender')}</dt><dd>{session?.maskedPhoneNumber}</dd><dt>{t('receiver')}</dt><dd>{sendTo}</dd></dl>
      <label className="check"><input type="checkbox" checked={approved} onChange={event => setApproved(event.target.checked)}/>{t('authorized')}</label>
      {error && <p role="alert" className="error">{t(error)}</p>}
      <div className="dialog-actions"><button className="button secondary" onClick={() => setConfirm(false)}>{t('cancel')}</button>
        <button className="button primary" onClick={() => void send()} disabled={busy || !approved}>{t('approveSend')}</button></div>
    </Dialog>
  </details>
}
