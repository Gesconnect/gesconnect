'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { METIERS, METIER_ORDER } from '@/lib/home'
import { waLink } from '@/lib/site'
import { track } from '@/lib/track'

// Haut de l'accueil : le visiteur choisit son métier (dans la barre du bas ou directement sur un écran),
// et le haut de page prend les couleurs, le message et la démo de l'application.
// Sur grand écran, la même application s'affiche à l'identique sur l'ordinateur, la tablette et le téléphone.
// items : [{ key, name, short, icon }] fourni par la page (évite d'embarquer toutes les données des apps).

function Go({ href, className, children, onClick }) {
  if (href.startsWith('/')) return <Link href={href} className={className} onClick={onClick}>{children}</Link>
  return <a href={href} className={className} onClick={onClick}>{children}</a>
}

function BarIcon({ kind }) {
  return (
    <span className="appsbar__ico" aria-hidden="true">
      {kind === 'building' ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16" /><path d="M16 9h2a2 2 0 0 1 2 2v10" /><path d="M2 21h20M8 7h4M8 11h4M8 15h4" /></svg>
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
      )}
    </span>
  )
}

// Barre d'état du téléphone et de la tablette (heure, réseau, batterie), barre du navigateur sur l'ordinateur.
function StatusBar({ device }) {
  return (
    <div className="scr__status" aria-hidden="true">
      <span>9:41</span>
      <span className="scr__sys">
        {device === 'phone' ? (
          <svg width="16" height="10" viewBox="0 0 16 10" fill="currentColor"><rect x="0" y="7" width="3" height="3" rx="1" /><rect x="4.3" y="5" width="3" height="5" rx="1" /><rect x="8.6" y="2.5" width="3" height="7.5" rx="1" /><rect x="12.9" y="0" width="3" height="10" rx="1" /></svg>
        ) : null}
        <svg width="14" height="10" viewBox="0 0 14 10" fill="currentColor"><path d="M7 2.2c2 0 3.8.8 5.1 2.1l1-1A8.6 8.6 0 0 0 7 .8 8.6 8.6 0 0 0 .9 3.3l1 1A7.2 7.2 0 0 1 7 2.2zm0 2.9c1.2 0 2.3.5 3.1 1.3l1-1A5.8 5.8 0 0 0 7 3.7a5.8 5.8 0 0 0-4.1 1.7l1 1A4.4 4.4 0 0 1 7 5.1zm0 2.8c.5 0 .9.2 1.2.5L7 9.6 5.8 8.4c.3-.3.7-.5 1.2-.5z" /></svg>
        <i className="scr__bat"><b /></i>
      </span>
    </div>
  )
}

function Chrome({ url }) {
  return (
    <div className="scr__chrome" aria-hidden="true">
      <i /><i /><i />
      <span><svg width="8" height="9" viewBox="0 0 8 10" fill="currentColor"><path d="M1.5 4.5V3a2.5 2.5 0 0 1 5 0v1.5H7a1 1 0 0 1 1 1V9a1 1 0 0 1-1 1H1a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1h.5zm1.2 0h2.6V3a1.3 1.3 0 0 0-2.6 0v1.5z" /></svg>{url}</span>
    </div>
  )
}

export default function HomeHero({ items }) {
  const [key, setKey] = useState('general')
  const [step, setStep] = useState(0)
  // Ordinateur et tablette : dessinés seulement sur grand écran (un téléphone n'a pas à les préparer).
  const [big, setBig] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1200px)')
    const on = () => setBig(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  const ref = useRef(null)
  const m = METIERS[key]
  const rows = m.rows || []
  const icons = Object.fromEntries(items.map((i) => [i.key, i.icon]))
  const domains = Object.fromEntries(items.map((i) => [i.key, i.domain]))
  const url = domains[key] || 'gesconnect.com'

  // La démo avance toute seule, une ligne toutes les 0,9 s (tout d'un coup si l'appareil demande moins d'animations).
  useEffect(() => {
    if (!rows.length) return undefined
    const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (calm) { setStep(rows.length + 1); return undefined }
    const id = setInterval(() => setStep((s) => (s > rows.length ? s : s + 1)), 900)
    return () => clearInterval(id)
  }, [key, rows.length])

  function select(next) {
    setKey(next)
    setStep(0)
    track('choix_metier', { metier: next })
    const top = ref.current ? ref.current.getBoundingClientRect().top : 0
    if (top < -40) ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const choose = (k) => select(key === k ? 'general' : k)
  const goHome = () => select('general')

  const t = m.t
  const vars = {
    '--hx-bg': t.bg, '--hx-ink': t.ink, '--hx-muted': t.muted, '--hx-kicker': t.kicker,
    '--hx-accent': t.accent, '--hx-on': t.onAccent, '--hx-line': t.line,
  }
  const screen = m.screen || {}
  const shown = rows.slice(0, Math.min(step, rows.length))
  const gridApps = items.filter((i) => i.icon)

  // Le même écran, affiché dans chaque appareil (téléphone, tablette, ordinateur).
  function screenFor(device) {
    if (key === 'general') {
      return (
        <div className={`scr scr--${device} scr--home`}>
          {device === 'laptop' ? <Chrome url={url} /> : <StatusBar device={device} />}
          <p className="scr__hello">Bonsoir</p>
          <p className="scr__title">Vos applications</p>
          <div className="scr__apps">
            {gridApps.map((i) => (
              <button key={i.key} type="button" className="scr__app" onClick={() => choose(i.key)} tabIndex={device === 'phone' ? 0 : -1}>
                <img src={i.icon} alt="" width="52" height="52" fetchPriority={device === 'phone' ? 'high' : undefined} />
                <span>{i.name}</span>
              </button>
            ))}
            <button type="button" className="scr__app" onClick={() => choose('autre')} tabIndex={device === 'phone' ? 0 : -1}>
              <span className="scr__plus" aria-hidden="true">+</span>
              <span>Votre métier</span>
            </button>
          </div>
          <p className="scr__hint">Touchez une application pour la voir travailler.</p>
        </div>
      )
    }
    return (
      <div className={`scr scr--${device} scr--demo`} style={{ background: screen.bg, color: screen.ink }}>
        {device === 'laptop' ? <Chrome url={url} /> : <StatusBar device={device} />}
        <div className="scr__head">
          <button type="button" className="scr__back" onClick={goHome} aria-label="Revenir à toutes les applications" tabIndex={device === 'phone' ? 0 : -1}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
          </button>
          {icons[key] ? <img src={icons[key]} alt="" width="34" height="34" /> : null}
          <div className="scr__id">
            <small>{screen.sub}</small>
            <strong>{screen.title}</strong>
          </div>
        </div>
        <div className="scr__rows" aria-live={device === 'phone' ? 'polite' : undefined}>
          {shown.map(([k, v]) => (
            <p key={k} className="scr__row" style={{ background: screen.row }}><span>{k}</span><strong>{v}</strong></p>
          ))}
        </div>
        <div className="scr__foot">
          {step > rows.length ? (
            <p className="scr__banner" style={{ background: m.banner.bg, color: m.banner.ink }}><i aria-hidden="true" />{m.banner.text}</p>
          ) : null}
          <button type="button" className="scr__replay" onClick={() => setStep(0)} tabIndex={device === 'phone' ? 0 : -1}>{m.replay}</button>
        </div>
      </div>
    )
  }

  return (
    <div ref={ref}>
      <section className="hx" style={vars}>
        <div className="wrap hx__in">
          <div className="hx__txt">
            {key !== 'general' ? (
              <button type="button" className="hx__back" onClick={goHome}>
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
                Toutes les applications
              </button>
            ) : null}
            <p className="hx__kicker">{m.kicker}</p>
            {m.slogan ? <p className="hx__slogan">{m.slogan}</p> : null}
            <h1 className="h1">{m.title}</h1>
            <p className="lead">{m.lead}</p>
            <div className="btns">
              <Go href={m.ctaHref} className="btn hx__cta">{m.cta}</Go>
              <a className="btn hx__ghost" href={waLink(m.wa)} target="_blank" rel="noopener" onClick={() => track('clic_whatsapp', { section: 'haut', metier: key })}>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-12.5 7.4L3 21l2.1-5.4A8.4 8.4 0 1 1 21 11.5z" /></svg>
                Écrire sur WhatsApp
              </a>
            </div>
            <p className="hx__offer">{m.offer}</p>
          </div>

          <div className="hx__vis">
            <div className="trio">
              {/* Ordinateur portable et tablette : grand écran seulement. Ils affichent le même écran que le téléphone. */}
              {big ? (<>
              <div className="mb" aria-hidden="true">
                <div className="mb__lid">
                  <i className="mb__notch" />
                  <div className="mb__screen">{screenFor('laptop')}</div>
                </div>
                <div className="mb__base"><i /></div>
              </div>
              <div className="tab" aria-hidden="true">
                <i className="tab__cam" />
                <div className="tab__screen">{screenFor('tablet')}</div>
              </div>
              </>) : null}
              <div className="ph">
                <i className="ph__btn ph__btn--l" aria-hidden="true" />
                <i className="ph__btn ph__btn--r" aria-hidden="true" />
                <div className="ph__glass">
                  <i className="ph__island" aria-hidden="true" />
                  <div className="ph__screen">{screenFor('phone')}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <nav className="appsbar" aria-label="Que gérez-vous ?">
        <div className="wrap">
          <p className="appsbar__q">Que gérez-vous ? <span>Touchez votre métier.</span></p>
          <div className="appsbar__in">
            {METIER_ORDER.map((k) => {
              const it = items.find((i) => i.key === k)
              const meta = METIERS[k]
              return (
                <button key={k} type="button" aria-pressed={key === k} onClick={() => choose(k)} style={{ '--bar-accent': meta.t.accent === '#FFFFFF' ? '#0F1E4A' : meta.t.accent }}>
                  {it && it.icon ? <img src={it.icon} alt="" width="36" height="36" /> : <BarIcon kind={meta.icon} />}
                  <span>
                    <strong>{it ? it.name : meta.label}</strong>
                    <small>{it ? it.short : meta.short}</small>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </nav>
    </div>
  )
}
