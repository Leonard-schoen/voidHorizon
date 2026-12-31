/**
 * FACTIONS
 *
 * Tout ce qui dépend de la faction d'un héros part de cette table : la liste déroulante, le blason et les couleurs.
 *
 *  - principale   titres, cadres, points de rang, boutons pleins
 *  - secondaire   boutons survolés, bonus, traits sous les titres, onglets Équipement / Traits / Compétences
 *
 * Changer une couleur : modifier la ligne, c'est tout.
 * Ajouter une faction : ajouter une ligne, et déposer le blason dans assets/crests/<clé>.png.
 * La clé (à gauche) est enregistrée dans les personnages : ne pas la renommer.
 *
 * La principale doit être assez foncée : elle sert de texte sur le parchemin et de fond sous du texte blanc.
 * voidHorizonFactions.verifier() dans la console (F12) signale celles qui sont trop claires.
 * La secondaire est libre : si elle est claire (un jaune), les textes sont ajustés tout seuls (voir getFaction).
 *
 * Les couleurs arrivent dans le CSS par des variables posées sur la fiche (voir heros-sheet.html) :
 *   --vh-principale, --vh-secondaire (traits, fonds), --vh-secondaire-texte (textes), --vh-sur-secondaire (texte
 *   posé sur un fond secondaire). Leurs valeurs par défaut sont en haut de heros-sheet.css.
 */

const FACTIONS = {
    "caradoc":        { nom: "Compagnie Caradoc", principale: "#771717", secondaire: "#cfc421" },
    "sauvignon":      { nom: "Sauvignon",         principale: "#201e7c", secondaire: "#cfc421" },
    "banniere-rouge": { nom: "Bannière rouge",    principale: "#a31515", secondaire: "#3b3b45" },
    "banniere-verte": { nom: "Bannière verte",    principale: "#1f5a32", secondaire: "#7a5200" },
    "caradocce":      { nom: "Caradocce",         principale: "#7a3412", secondaire: "#1f5560" },
    "PA":             { nom: "Port Amethyste",    principale: "#5b2d8c", secondaire: "#0f5c66" }
};

const PAR_DEFAUT = "caradoc";

const getCle = actor => {
    const cle = actor?.system?.faction?.value;
    return FACTIONS[cle] ? cle : PAR_DEFAUT;
};

const PARCHEMIN = "#dcdad0"; // beige moyen du fond de la fiche
const LISIBLE = 4.5;         // contraste minimum recommandé pour un texte

/** Contraste entre deux couleurs, de 1 (identiques) à 21 (noir sur blanc). En dessous de 4.5, un texte se lit mal. */
function contraste(a, b) {
    const luminosite = hex => {
        const [r, v, bl] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
            .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * v + 0.0722 * bl;
    };
    const [clair, fonce] = [luminosite(a), luminosite(b)].sort((x, y) => y - x);
    return (clair + 0.05) / (fonce + 0.05);
}

/** Même teinte, assombrie juste assez pour se lire sur le parchemin. Inchangée si elle est déjà lisible. */
function assombrir(hex) {
    let couleur = hex;
    while (contraste(couleur, PARCHEMIN) < LISIBLE) {
        couleur = "#" + [1, 3, 5].map(i => Math.floor(parseInt(couleur.slice(i, i + 2), 16) * 0.95).toString(16).padStart(2, "0")).join("");
    }
    return couleur;
}

/** Faction d'un héros : { cle, nom, principale, secondaire, secondaireTexte, surSecondaire }. */
export function getFaction(actor) {
    const cle = getCle(actor);
    const faction = FACTIONS[cle];
    return {
        cle, ...faction,
        secondaireTexte: assombrir(faction.secondaire),
        // Texte sur un fond secondaire : blanc s'il se lit, sinon la couleur principale, sinon presque noir
        surSecondaire: ["#ffffff", faction.principale].find(c => contraste(c, faction.secondaire) >= LISIBLE) ?? "#1a1a1a"
    };
}

/** Lisibilité de chaque couleur sur le parchemin. Affiche un tableau dans la console. */
export function verifier() {
    const lignes = Object.values(FACTIONS).flatMap(f => ["principale", "secondaire"].map(role => {
        const note = contraste(f[role], PARCHEMIN);
        const avis = note >= LISIBLE ? "ok" : role === "secondaire" ? `ok, textes en ${assombrir(f[role])}` : "trop claire";
        return { faction: f.nom, role, couleur: f[role], contraste: note.toFixed(1), avis };
    }));
    console.table(lignes);
    return lignes;
}

Hooks.once("init", () => {
    Handlebars.registerHelper("getFaction", getFaction);
    Handlebars.registerHelper("getFactions", actor => Object.entries(FACTIONS)
        .map(([cle, { nom }]) => ({ cle, nom, choisie: cle === getCle(actor) })));
});

globalThis.voidHorizonFactions = { getFaction, verifier };
