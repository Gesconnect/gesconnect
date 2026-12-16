'use client'

import { useEffect, useRef, useState } from 'react'

// Courte vidéo de l'application + ses vrais écrans.
// La vidéo ne se charge que lorsqu'elle arrive à l'écran, et jamais toute seule
// si le téléphone est en mode économie de données ou sur un réseau lent : on touche alors « Lire ».
export default function AppReel({ name, video, poster, shots }) {
  const ref = useRef(null)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    const v = ref.current
    if (!v) return
    const c = navigator.connection || {}
    const light = c.saveData || /(^|-)2g$/.test(c.effectiveType || '') || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (light || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().then(() => setPlaying(true)).catch(() => {})
      else { v.pause(); setPlaying(false) }
    }, { threshold: 0.5 })
    io.observe(v)
    return () => io.disconnect()
  }, [])

  function toggle() {
    const v = ref.current
    if (!v) return
    if (v.paused) v.play().then(() => setPlaying(true)).catch(() => {})
    else { v.pause(); setPlaying(false) }
  }

  return (
    <div className="reel">
      <div className="reel__video">
        <video ref={ref} src={video} poster={poster} muted playsInline loop preload="none" width="540" height="960" aria-label={`${name} en vidéo : les principaux écrans de l’application`} />
        <button type="button" className={`reel__play${playing ? ' is-on' : ''}`} onClick={toggle} aria-label={playing ? 'Mettre la vidéo en pause' : 'Lire la vidéo'}>
          {playing ? (
            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
          ) : (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>
          )}
          <span>{playing ? 'Pause' : 'Lire'}</span>
        </button>
      </div>
      <ul className="reel__shots">
        {shots.map((s) => (
          <li key={s.src}>
            <img src={s.src} alt={`${name} : ${s.alt}`} width="360" height="780" loading="lazy" decoding="async" />
            <span>{s.alt}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
