Hors reseau : file d'attente des dispensations et copie locale des produits

- Nouveau src/horsReseau.js : file d'attente des dispensations sur l'appareil (par utilisateur), copie locale de la liste des produits, envoi dans l'ordre avec identifiant unique par dispensation.
- Nouveau src/components/FileHorsReseau.jsx : bandeau "Hors reseau", dispensations en attente d'envoi, refus du serveur avec leur motif, bouton "Envoyer maintenant".
- Ecran de dispensation : sans reseau, la dispensation est gardee sur l'appareil avec sa date reelle et le panier est vide ; envoi automatique au retour du reseau ; la liste des produits est reprise de la copie locale.
- Un envoi repete avec le meme identifiant ne cree pas de doublon (protection cote serveur deja en production).
- Avec reseau, le fonctionnement reste identique.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_011G5RXT41HsfapkyqFabbLw