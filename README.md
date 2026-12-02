# AmbuLink — Test PFE ING-02

Ce test extrait le nom de l’entreprise, le matricule fiscal et l’adresse à partir de deux fiches fictives. L’une est en français et l’autre en arabe. Les données servent uniquement à l’exercice.

| Fiche française | Fiche arabe |
| --- | --- |
| ![Fiche fictive en français](fixtures/fiche-fr.png) | ![Fiche fictive en arabe](fixtures/fiche-ar.png) |
| [Résultat JSON FR](results/fr.json) | [Résultat JSON AR](results/ar.json) |

## Lancer le test

Avec Node.js 22 ou supérieur, depuis la racine du dépôt :

```sh
npm ci
npm run evaluate
```

Les modèles Tesseract `fra`, `ara` et `eng` sont téléchargés au premier lancement puis mis en cache. Pour exécuter le test hors ligne, définir `OCR_MODEL_DIR` avec le chemin d’un dossier contenant ces trois fichiers `.traineddata` issus de [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast/tree/923915d4ced2a7235221788285785a29c4a42d4a). L’évaluation régénère les fichiers du dossier `results`.

Pour traiter une fiche seule :

```sh
npm run ocr -- ar fixtures/fiche-ar.png
```

## Démarche

1. Les trois zones de texte sont définies sur le format des fiches (1 120 × 620 pixels). Le recadrage isole les valeurs des libellés. Les zones sont converties en niveaux de gris, puis le contraste est ajusté.
2. Tesseract lit chaque zone en mode ligne unique. Le modèle `fra` ou `ara` lit le nom et l’adresse. Le modèle `eng` lit le matricule, qui utilise des lettres et chiffres latins sur les deux fiches.
3. Le texte est normalisé en Unicode NFC. Les marques de direction sont retirées et les espaces consécutifs sont regroupés. Le résultat est exporté en JSON UTF-8. Une zone vide donne `null`.
4. L’évaluation compare chaque valeur à une référence indépendante du code d’extraction. Un champ est correct lorsque sa valeur normalisée correspond exactement à la référence. Le même test est répété sur les deux images après flou gaussien (σ = 1,5) et compression JPEG (qualité 32).

## Résultats et difficultés

| Entrée | Français | Arabe | Total |
| --- | ---: | ---: | ---: |
| Fiches PNG d’origine | 3/3 | 2/3 | 5/6 (83,3 %) |
| Copies JPEG dégradées | 3/3 | 2/3 | 5/6 (83,3 %) |

Sur la fiche arabe, l’OCR se trompe sur le numéro de rue et lit la virgule comme un point. Sur la copie JPEG, le numéro lu mélange aussi les deux systèmes de chiffres. Lors d’un essai avec le modèle arabe seul, le matricule est mal lu. Le modèle anglais le restitue correctement. Les valeurs obtenues et les écarts exacts figurent dans [l’évaluation détaillée](results/evaluation.json).

Le score mesure deux fiches synthétiques alignées sur un gabarit fixe. Pour étendre le test à d’autres mises en page, je commencerais par détecter les zones de texte et je ferais valider les numéros ambigus avant l’enregistrement.
