/**
 * Saisons et classement mondial : une saison = un mois (UTC), clé « AAAA-MM », remise à zéro chaque mois.
 * Les points sont comptés par le serveur (RPC thaayam_saison, supabase/thaayam.sql) :
 * partie en ligne gagnée +3, perdue +1 (10 parties comptées par jour) ; partie du jour (1er essai) gagnée +5, perdue +1.
 */
export const POINTS_SAISON = { ligneGagnee: 3, lignePerdue: 1, jourGagne: 5, jourPerdu: 1, partiesParJour: 10 };

/** Première saison (lancement du classement mondial) : on ne remonte pas avant. */
export const SAISON_DEBUT = '2026-12';

const deux = (n) => String(n).padStart(2, '0');

/** Saison d'une date (UTC) : « 2026-12 ». */
export function saisonDe(date = new Date()) {
  return `${date.getUTCFullYear()}-${deux(date.getUTCMonth() + 1)}`;
}

export function saisonValide(cle) {
  return typeof cle === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(cle);
}

/** Saison d'avant (ou d'après avec `pas` = 1). */
export function saisonVoisine(cle, pas = -1) {
  const [a, m] = cle.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 + pas, 1));
  return saisonDe(d);
}

/** { m, a } pour l'affichage « Saison 12/2026 ». */
export function partiesSaison(cle) {
  const [a, m] = cle.split('-').map(Number);
  return { m, a };
}

/** Jours entiers restants avant la fin de la saison (au moins 1 le dernier jour). */
export function joursRestants(date = new Date()) {
  const fin = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
  return Math.max(1, Math.ceil((fin - date.getTime()) / 86400000));
}

/** Badge d'une place en fin de saison : 1er, 2e, 3e, puis top 10 ; null au-delà. */
export function badgeSaison(rang) {
  if (rang === 1) return { emoji: '🥇', cle: 'saBadge1' };
  if (rang === 2) return { emoji: '🥈', cle: 'saBadge2' };
  if (rang === 3) return { emoji: '🥉', cle: 'saBadge3' };
  if (Number.isInteger(rang) && rang >= 4 && rang <= 10) return { emoji: '🏅', cle: 'saBadgeTop' };
  return null;
}

/** Nettoie la réponse du serveur (champs manquants, badges triés du plus récent au plus ancien). */
export function normaliserSaison(r, cle = saisonDe()) {
  const x = r && typeof r === 'object' ? r : {};
  const joueurs = Array.isArray(x.joueurs) ? x.joueurs.filter((j) => j && Number.isInteger(j.rang)) : [];
  const badges = (Array.isArray(x.badges) ? x.badges : [])
    .filter((b) => b && saisonValide(b.saison) && badgeSaison(b.rang))
    .sort((p, q) => (p.saison < q.saison ? 1 : -1));
  return {
    saison: saisonValide(x.saison) ? x.saison : cle,
    actuelle: saisonValide(x.actuelle) ? x.actuelle : saisonDe(),
    total: Number.isInteger(x.total) ? x.total : joueurs.length,
    joueurs,
    moi: x.moi && Number.isInteger(x.moi.rang) ? x.moi : null,
    badges,
  };
}
