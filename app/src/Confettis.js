import React, { useEffect, useMemo, useRef } from 'react';
import { AccessibilityInfo, Animated, View, useWindowDimensions } from 'react-native';

const COULEURS = ['#ffd54a', '#ff4d4d', '#2ecc71', '#5fd4ff', '#ff4fd8', '#ffffff'];

/** Un confetti qui tombe en tournant. */
function Morceau({ gauche, couleur, retard, duree, derive, tours, hauteur, taille }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: duree, delay: retard, useNativeDriver: true }).start();
  }, []);
  return (
    <Animated.View style={{ position: 'absolute', top: -20, left: gauche, width: taille, height: taille * 0.45, backgroundColor: couleur, borderRadius: 2,
      opacity: v.interpolate({ inputRange: [0, 0.05, 0.85, 1], outputRange: [0, 1, 1, 0] }),
      transform: [
        { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, hauteur + 40] }) },
        { translateX: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, derive, derive * 0.4] }) },
        { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${tours * 360}deg`] }) },
      ] }} />
  );
}

/** Pluie de confettis par-dessus tout l'écran (victoire) ; `cle` change à chaque victoire. */
export function CoucheConfettis({ cle, surFin }) {
  const { width, height } = useWindowDimensions();
  const reduit = useRef(false);
  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled?.().then((r) => { reduit.current = r; }).catch(() => {}); }, []);
  useEffect(() => {
    if (!cle) return undefined;
    const id = setTimeout(surFin, 4200);
    return () => clearTimeout(id);
  }, [cle]);
  const morceaux = useMemo(() => (cle ? Array.from({ length: 60 }, (_, i) => ({
    i,
    gauche: Math.random() * width,
    couleur: COULEURS[i % COULEURS.length],
    retard: Math.random() * 700,
    duree: 2200 + Math.random() * 1300,
    derive: (Math.random() - 0.5) * 120,
    tours: 1 + Math.random() * 3,
    taille: 8 + Math.random() * 8,
  })) : []), [cle]);
  if (!cle || reduit.current) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      {morceaux.map((m) => <Morceau key={`${cle}-${m.i}`} {...m} hauteur={height} />)}
    </View>
  );
}
