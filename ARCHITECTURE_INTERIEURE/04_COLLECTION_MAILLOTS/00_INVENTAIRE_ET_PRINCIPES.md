# Collection de maillots — inventaire et principes

## Inventaire (✅ confirmé)
| Catégorie | Nb | Détail |
|---|---|---|
| Maillots personnels | 4 | à détailler (club, n°, saison) ❓ |
| Maillots de joueurs | 8 (+1 bientôt) | à détailler ❓ |
| **Total** | **12 → 13** | |

Cadre : 50 × 70 cm ✅ (cadre extérieur ou intérieur ? ❓)

## Combien d'espace faut-il ? (calcul, cadre portrait 50×70, écart 8 cm, marges ≥ 20 cm)
Largeur d'un bloc = n·50 + (n−1)·8 ; hauteur = r·70 + (r−1)·8.

| Composition | Cadres | Bloc L × H (cm) | Mur minimal conseillé |
|---|---|---|---|
| 6 × 2 | 12 | 388 × 148 | ≈ 430 × 200 |
| 7 × 2 (1 place libre) | 14 | 398 × 148 | ≈ 440 × 200 — **couvre 13 + 1 futur** |
| 5 × 3 | 15 | 282 × 226 | ≈ 330 × 270 (plafond > 2,60 m requis) |
| 4 × 3 | 12 | 224 × 226 | ≈ 270 × 270 |
| 4 × 2 | 8 | 224 × 148 | ≈ 270 × 200 |

**Constat à confirmer avec tes cotes** : un mur de ~3 m ne contient qu'environ 8 cadres en grille. Pour 13 maillots il faut soit un mur d'environ 4,4 m, soit un plafond ≥ 2,70 m (grille 5×3), soit **répartir** sur deux murs (ex. 4 personnels sur le mur principal + joueurs sur un second mur ou en frise au-dessus du lit).

## Pistes de composition à chiffrer dès que les cotes sont connues
1. **Grille unique** alignée : sobre, très « galerie ».
2. **Deux blocs** : personnels (passe-partout/liseré différent) vs joueurs.
3. **Frise horizontale** au-dessus du lit/bureau : 1 ligne, centre à ~145–150 cm.
4. **Grille + étagère** (picture ledge) : maillots les plus récents posés/changeables.

Distinction perso / joueurs : couleur de passe-partout, ligne de cadres décalée, cadre noir vs chêne, ou petit liseré LED sous les 4 maillots perso.

## Éclairage (à préciser selon le mur)
Rail de spots orientables 2700–3000 K, IRC > 90, à ~30° d'incidence, 40–60 cm devant le mur ; verre anti-reflet ou verre musée pour éviter les reflets des fenêtres.

## Outil
`../outils/mur_cadres.py` — voir l'en-tête du script. Exemple :
`python3 outils/mur_cadres.py --largeur <L> --hauteur <H> --svg-dir 06_PLANS_2D/chambre`
