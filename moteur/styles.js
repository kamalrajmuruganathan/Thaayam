/**
 * Styles de pions à débloquer avec la progression (niveau ou trophées). Le style choisi décore les pions
 * du joueur de cet appareil. decorPion() donne les formes à dessiner par-dessus le disque du pion
 * (même dessin sur le site et dans l'appli).
 */
import { niveauDe, TROPHEES } from './progression.js';

export const STYLES_PIONS = [
  { cle: 'spClassique', icone: '⚪', niveau: 1 },
  { cle: 'spGemme', icone: '💎', niveau: 3 },
  { cle: 'spAnneau', icone: '⭕', niveau: 5 },
  { cle: 'spEtoile', icone: '⭐', niveau: 8 },
  { cle: 'spCouronne', icone: '👑', niveau: 12 },
  { cle: 'spSoleil', icone: '☀️', trophees: 8 },
];

/** Styles avec leur état : [{ ...style, debloque }]. */
export function stylesPions(progression) {
  const niveau = niveauDe(progression ? progression.xp : 0).niveau;
  const trophees = progression ? TROPHEES.filter((t) => progression.trophees && progression.trophees[t.cle]).length : 0;
  return STYLES_PIONS.map((s) => ({ ...s, debloque: s.trophees ? trophees >= s.trophees : niveau >= s.niveau }));
}

/** Style utilisable : celui demandé s'il est débloqué, sinon le classique. */
export function styleValide(cle, progression) {
  const s = stylesPions(progression).find((x) => x.cle === cle);
  return s && s.debloque ? s.cle : 'spClassique';
}

const r2 = (x) => Math.round(x * 100) / 100;
/** Polygone en étoile : n branches, rayons extérieur / intérieur. */
function etoile(cx, cy, n, re, ri, rotation = -Math.PI / 2) {
  const pts = [];
  for (let i = 0; i < 2 * n; i++) {
    const a = rotation + (i * Math.PI) / n;
    const r = i % 2 ? ri : re;
    pts.push(`${r2(cx + r * Math.cos(a))},${r2(cy + r * Math.sin(a))}`);
  }
  return pts.join(' ');
}

/**
 * Formes à dessiner sur un pion de centre (cx, cy) et de rayon r :
 * [{ type: 'polygon', points, fill, stroke, largeur } | { type: 'circle', cx, cy, r, fill, stroke, largeur }].
 */
export function decorPion(cle, cx, cy, r) {
  const blanc = 'rgba(255,255,255,0.85)';
  const ombre = 'rgba(0,0,0,0.35)';
  switch (cle) {
    case 'spGemme':
      return [{ type: 'polygon', points: `${r2(cx)},${r2(cy - r * 0.6)} ${r2(cx + r * 0.45)},${r2(cy)} ${r2(cx)},${r2(cy + r * 0.6)} ${r2(cx - r * 0.45)},${r2(cy)}`,
        fill: 'rgba(255,255,255,0.55)', stroke: blanc, largeur: r * 0.08 }];
    case 'spAnneau':
      return [{ type: 'circle', cx, cy, r: r * 0.58, fill: 'none', stroke: blanc, largeur: r * 0.16 },
        { type: 'circle', cx, cy, r: r * 0.2, fill: blanc, stroke: 'none', largeur: 0 }];
    case 'spEtoile':
      return [{ type: 'polygon', points: etoile(cx, cy, 5, r * 0.65, r * 0.27), fill: blanc, stroke: ombre, largeur: r * 0.05 }];
    case 'spCouronne': {
      const h = r * 0.5; const l = r * 0.62;
      const pts = [[-l, h * 0.6], [-l, -h * 0.5], [-l * 0.5, h * 0.05], [0, -h * 0.75], [l * 0.5, h * 0.05], [l, -h * 0.5], [l, h * 0.6]]
        .map(([x, y]) => `${r2(cx + x)},${r2(cy + y)}`).join(' ');
      return [{ type: 'polygon', points: pts, fill: '#ffd54a', stroke: ombre, largeur: r * 0.06 }];
    }
    case 'spSoleil':
      return [{ type: 'polygon', points: etoile(cx, cy, 8, r * 0.72, r * 0.42), fill: '#ffd54a', stroke: ombre, largeur: r * 0.04 },
        { type: 'circle', cx, cy, r: r * 0.3, fill: '#fff3c4', stroke: 'none', largeur: 0 }];
    default:
      return [];
  }
}
