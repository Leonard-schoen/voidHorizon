/**
 * FACTIONS
 *
 * Tout ce qui dépend de la faction d'un héros part de cette table : la liste déroulante, le blason et les couleurs.
 *
 *  - principale   titres, cadres, points de rang, boutons pleins, onglet actif
 *  - secondaire   boutons survolés et bonus
 *
 * Changer une couleur : modifier la ligne, c'est tout.
 * Ajouter une faction : ajouter une ligne, et déposer le blason dans assets/crests/<clé>.png.
 * La clé (à gauche) est enregistrée dans les personnages : ne pas la renommer.
 *
 * Choisir des couleurs assez foncées : elles servent de texte sur le parchemin et de fond sous du texte blanc.
 * voidHorizonFactions.verifier() dans la console (F12) signale celles qui sont trop claires.
 *
 * Les couleurs arrivent dans le CSS par deux variables posées sur la fiche (voir heros-sheet.html) :
 *   var(--vh-principale) et var(--vh-secondaire). Leurs valeurs par défaut sont en haut de heros-sheet.css.
 */

const FACTIONS = {
    "caradoc":        { nom: "Compagnie Caradoc", principale: "#800000", secondaire: "#7a5200" },
    "sauvignon":      { nom: "Sauvignon",         principale: "#6b4a00", secondaire: "#5a1f4a" },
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

/** Faction d'un héros : { cle, nom, principale, secondaire }. */
export const getFaction = actor => ({ cle: getCle(actor), ...FACTIONS[getCle(actor)] });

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

/** Lisibilité de chaque couleur sur le parchemin (beige moyen). Affiche un tableau dans la console. */
export function verifier(fond = "#dcdad0") {
    const lignes = Object.values(FACTIONS).flatMap(f => ["principale", "secondaire"].map(role => {
        const note = contraste(f[role], fond);
        return { faction: f.nom, role, couleur: f[role], contraste: note.toFixed(1), avis: note >= 4.5 ? "ok" : "trop claire" };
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
