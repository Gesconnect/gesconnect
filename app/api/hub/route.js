// Relais du Hub Gesconnect : chaque app envoie ici son résumé horaire (avec son jeton),
// et le relais le transmet à la base du Hub. Aucune clé secrète ici : seulement l'adresse et la clé publique du Hub,
// réglées dans Vercel (variables HUB_URL et HUB_CLE_PUBLIQUE).
export const dynamic = 'force-dynamic'

export async function POST(req) {
  const url = process.env.HUB_URL
  const cle = process.env.HUB_CLE_PUBLIQUE
  if (!url || !cle) return Response.json({ ok: false, motif: 'hub non configuré' }, { status: 503 })

  const texte = await req.text()
  if (texte.length > 150000) return Response.json({ ok: false, motif: 'résumé trop gros' }, { status: 413 })
  let corps
  try {
    corps = JSON.parse(texte)
  } catch {
    return Response.json({ ok: false, motif: 'envoi illisible' }, { status: 400 })
  }

  const r = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/hub_recevoir`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: cle },
    body: JSON.stringify({ p_app: corps.app ?? null, p_jeton: corps.jeton ?? null, p_resume: corps.resume ?? null }),
    cache: 'no-store',
  })
  const reponse = await r.text()
  return new Response(reponse, { status: r.status, headers: { 'Content-Type': 'application/json' } })
}

export async function GET() {
  return Response.json({ ok: true, service: 'Relais du Hub Gesconnect' })
}
