import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Bouton, Carte, Texte, useCouleurs, useT } from '../ui';
import Jeu from './Jeu';
import { stockage } from '../enLigne';
import { problemesDuJour, verifierProbleme, jourDe } from '../../../moteur/problemes.js';
import { noterProbleme } from '../../../moteur/progression.js';
import { traduireNom } from '../../../moteur/i18n.js';

const copie = (x) => JSON.parse(JSON.stringify(x));

/** Problèmes du jour : trouver le meilleur coup dans 3 positions (les mêmes pour tout le monde). */
export default function Problemes({ surRetour, surReglesJeu }) {
  const c = useCouleurs();
  const t = useT();
  const [jeu, setJeu] = useState(null); // { jour, liste, index, etat, resultat, gain, solutionVue, faits }

  const ouvrir = (base, index) => setJeu({ ...base, index, etat: copie(base.liste[index].etat), resultat: null, gain: null, solutionVue: false });

  useEffect(() => {
    let actif = true;
    // Laisse l'écran « Préparation… » s'afficher avant le calcul (environ 1 seconde)
    const minuteur = setTimeout(async () => {
      const jour = jourDe();
      let liste = null;
      try {
        const garde = JSON.parse((await stockage.lire('thaayam:problemes')) || 'null');
        if (garde && garde.jour === jour && Array.isArray(garde.liste) && garde.liste.length) liste = garde.liste;
      } catch { /* abîmé */ }
      if (!liste) {
        liste = problemesDuJour(jour);
        stockage.ecrire('thaayam:problemes', JSON.stringify({ jour, liste })).catch(() => {});
      }
      let faits = {};
      try { faits = (JSON.parse((await stockage.lire('thaayam:progression')) || 'null') || {}).problemes?.faits || {}; } catch { /* rien */ }
      if (!actif || !liste.length) return;
      const premier = liste.findIndex((p) => !(p.id in faits));
      ouvrir({ jour, liste, faits }, premier < 0 ? 0 : premier);
    }, 30);
    return () => { actif = false; clearTimeout(minuteur); };
  }, []);

  if (!jeu) {
    return (
      <View style={{ gap: 12 }}>
        <Bouton titre={t('retour')} onPress={surRetour} />
        <Carte titre={t('pbTitre')}><Texte attenue>{t('pbChargement')}</Texte></Carte>
      </View>
    );
  }

  const p = jeu.liste[jeu.index];
  const nom = traduireNom(p.etat.joueurs[p.joueur].nom, t);

  async function agir(nouvelEtat) {
    if (jeu.resultat) return;
    const r = verifierProbleme(p, nouvelEtat);
    let gain = null;
    try {
      const avant = JSON.parse((await stockage.lire('thaayam:progression')) || 'null');
      const g = noterProbleme(avant, p.id, jeu.jour, r.bon);
      gain = g.gain;
      await stockage.ecrire('thaayam:progression', JSON.stringify(g.progression));
    } catch { /* stockage indisponible */ }
    setJeu((j) => ({ ...j, etat: nouvelEtat, resultat: r, gain, faits: { ...j.faits, [p.id]: r.bon } }));
  }

  let texte;
  const r = jeu.resultat;
  if (!r) texte = t('pbConsigne', { nom }) + (p.id in jeu.faits ? ` ${t('pbDejaFait')}` : '');
  else {
    texte = r.bon ? t('pbBravo') : t('pbRate');
    if (r.bon && jeu.gain && jeu.gain.xp) texte += ` (+${jeu.gain.xp} XP)`;
    if (!r.bon && r.analyse && r.analyse.motif) texte += ` ${t(r.analyse.motif, { v: r.analyse.valeur })}`;
    if (jeu.gain) {
      jeu.gain.defis.forEach((d) => { texte += ` ${t('gainDefi', { nom: t(d) })}`; });
      jeu.gain.trophees.forEach((x) => { texte += ` ${t('gainTrophee', { nom: t(x) })}`; });
    }
  }
  const dernier = jeu.index + 1 >= jeu.liste.length;
  const couleurBord = !r ? c.accent : r.bon ? '#2ecc71' : '#e67e22';

  const enTete = (
    <View style={{ borderWidth: 2, borderColor: couleurBord, borderRadius: 14, padding: 12, gap: 8, backgroundColor: c.surface }}>
      <Texte style={{ fontWeight: '800', color: c.accent }}>{t('pbTitre')} · {jeu.index + 1} / {jeu.liste.length}</Texte>
      <Texte style={{ fontWeight: '600', lineHeight: 21 }}>{texte}</Texte>
      {r && !r.bon && !jeu.solutionVue ? (
        <Bouton titre={t('pbVoirSolution')} onPress={() => setJeu((j) => ({ ...j, etat: copie(p.etat), solutionVue: true }))} />
      ) : null}
      {r ? <Bouton principal titre={dernier ? t('retour') : t('pbSuivant')} onPress={() => (dernier ? surRetour() : ouvrir(jeu, jeu.index + 1))} /> : null}
    </View>
  );

  return (
    <Jeu etat={jeu.etat} moi={p.joueur} occupe={false} bloque={!!r} message="" surAction={agir} surQuitter={surRetour} surReglesJeu={surReglesJeu}
      enTete={enTete}
      suggestion={jeu.solutionVue && p.meilleur ? { joueur: p.joueur, depuis: p.meilleur.depuis, vers: p.meilleur.vers } : null} />
  );
}
