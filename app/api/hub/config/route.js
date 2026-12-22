// Adresse et clé publique de la base du Hub, lues par la page gesconnect.com/hub.
// La clé publique ne donne accès à rien sans connexion : les données sont protégées par les règles de la base.
export const dynamic = 'force-dynamic'

export async function GET() {
  const url = process.env.HUB_URL || null
  const cle = process.env.HUB_CLE_PUBLIQUE || null
  return Response.json({ url, cle }, { headers: { 'Cache-Control': 'no-store' } })
}
