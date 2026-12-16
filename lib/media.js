// Vrais écrans des applications (captures des stores) et courtes vidéos : public/apps/ecrans et public/videos.
// Élicole n'a pas encore de captures : sa page garde la démo dessinée.
export const MEDIA = {
  cheptelio: ['Votre ferme d’un coup d’œil', 'Le ramassage des œufs', 'Le troupeau', 'L’argent de la ferme'],
  maquis360: ['La salle', 'La commande', 'L’argent du jour', 'Le rapport de clôture'],
  quinca360: ['La caisse', 'L’accueil du patron', 'Le stock', 'Les rapports'],
  amicalo: ['Votre association', 'Encaisser une cotisation', 'Les cotisations', 'La réunion'],
  monarche: ['L’accueil du pasteur', 'L’agenda', 'Les membres', 'Les quêtes'],
  geshote: ['Le planning', 'Les réservations', 'Le ménage', 'Le restaurant'],
  plantatio: ['L’accueil', 'Les pesées', 'La paie', 'Le bilan'],
  rue360: ['Reçu aujourd’hui', 'Les versements', 'Le véhicule', 'Le relevé du mois'],
  gymnaso: ['La journée de l’accueil', 'L’entrée par QR code', 'La caisse', 'Les cours'],
  metre60: ['L’accueil de l’atelier', 'Les mesures', 'La commande', 'Le travail de l’atelier'],
}

export function getMedia(slug) {
  const shots = MEDIA[slug]
  if (!shots) return null
  return {
    video: `/videos/${slug}.mp4`,
    poster: `/videos/${slug}.webp`,
    shots: shots.map((alt, i) => ({ src: `/apps/ecrans/${slug}-${i + 1}.webp`, alt })),
  }
}
