/**
 * DÉFENSE ET CLASSE D'ARMURE (C.A.)
 *
 * Règle : la première fois qu'un héros est attaqué dans un tour (= un round),
 * il peut tenter une esquive, une parade ou un blocage. Le résultat du jet
 * devient sa C.A. jusqu'à la fin du round.
 *
 *   C.A. = jet de défense + Résistance
 *
 * La Résistance est un simple bonus, à +0 au départ : la valeur saisie
 * sur la fiche (system.resistance.value) + les traits « Résistance ».
 * Elle compte pour toutes les défenses. L'armure n'y ajoute rien : elle donne des boucliers.
 * Il n'y a pas de C.A. de base : sans défense, seule la Résistance compte.
 *
 * On peut se défendre à tout moment, même sans être attaqué, et relancer autant
 * qu'on veut (erreur, raison narrative) : le dernier jet remplace le précédent.
 *  - en combat : la défense s'applique d'office aux attaques du round. Une relance
 *    recalcule aussi la dernière attaque du round, pas les précédentes ;
 *  - hors combat : elle reste jusqu'au jet suivant ou au début d'un combat.
 * Un clic sur le résultat, dans la fiche, efface la défense.
 *
 * Où sont les données :
 *  - actor.flags.voidHorizon.garde      la défense en cours { valeur, type, combat, round }
 *  - message.flags.voidHorizon.attaque  sur la carte d'attaque { total, cibles }
 *  - message.flags.voidHorizon.reponse  sur la carte de défense { resolutions }
 *
 * Rien n'est effacé en fin de round : une garde dont le numéro de round n'est
 * plus celui du combat est simplement ignorée (voir getGarde).
 *
 * Pour débugger, dans la console (F12), avec un token sélectionné :
 *   voidHorizonDefense.getResistance(_token.actor) bonus de Résistance
 *   voidHorizonDefense.getCA(_token.actor)        C.A. appliquée maintenant
 *   voidHorizonDefense.getGarde(_token.actor)     défense en cours, ou null
 */

const ID = "voidHorizon";

/* ---------------------------- Réglages ---------------------------- */

const DEGRES = { "2d4": 1, "3d4": 2, "4d4": 3, "5d4": 4, "6d4": 5, "7d4": 6 };
const DES_UNSAFE = { "2d4": "1d12", "3d4": "1d16", "4d4": "1d20", "5d4": "1d24", "6d4": "1d28", "7d4": "1d32" };
const DES_QUALITE = { "0": "1d4", "1": "1d6", "2": "1d8", "3": "1d10", "4": "1d12", "5": "1d20" };

const DEFENSES = {
    dodge:  { nom: "Esquive", icone: "fa-running",    stat: "agilite",    label: "Agilité",    bonus: "bonusEsquive" },
    parade: { nom: "Parade",  icone: "fa-hand-paper", stat: "martialite", label: "Martialité", bonus: "bonusParade" },
    block:  { nom: "Blocage", icone: "fa-shield-alt", stat: "martialite", label: "Martialité", bonus: "bonusBlocage" }
};

/* ------------------------------ Calculs ------------------------------ */

function bonusTraits(actor, cible) {
    return Object.values(actor.system.traits ?? {})
        .filter(t => t?.bonusTarget === cible)
        .reduce((somme, t) => somme + (parseInt(t.bonusValue) || 0), 0);
}

/** Effet de l'armure sur l'esquive : le même que sur l'Agilité (table ARMURES de scripts/heros-sheet.js). */
const armureEsquive = actor => globalThis.voidHorizonFiche.getArmure(actor).agilite;

/** Bonus propre à une défense : traits, plus l'armure pour l'esquive. */
function bonusDefense(actor, cible) {
    return bonusTraits(actor, cible) + (cible === "bonusEsquive" ? armureEsquive(actor) : 0);
}

function getBoucliers(actor) {
    const armes = actor.system.weapons ?? {};
    return [armes.primary, armes.secondary].filter(a => a?.type === "shield");
}

/** Bonus de Résistance d'un héros : valeur de la fiche + traits « Résistance ». */
export function getResistance(actor) {
    return (parseInt(actor.system.resistance?.value) || 0) + bonusTraits(actor, "resistance");
}

/** Round en cours du combat auquel participe l'acteur, ou null hors combat. */
export function getTour(actor) {
    const combat = game.combats?.find(c => c.started && c.combatants.some(p => p.actor?.uuid === actor.uuid));
    return combat ? { combat: combat.id, round: combat.round } : null;
}

const memeTour = (a, b) => (a?.combat ?? null) === (b?.combat ?? null) && (a?.round ?? null) === (b?.round ?? null);

/** Défense active (de ce round, ou lancée hors combat), ou null. */
export function getGarde(actor) {
    const garde = actor?.flags?.[ID]?.garde;
    return garde && memeTour(garde, getTour(actor)) ? garde : null;
}

/** Efface la défense active : le héros est de nouveau sans défense. */
export async function effacerGarde(actor) {
    if (getGarde(actor)) await actor.unsetFlag(ID, "garde");
}

/** C.A. à appliquer maintenant : fixe pour un PNJ, sinon la défense du round, sinon la Résistance seule. */
export function getCA(actor) {
    if (actor.type === "npc") return parseInt(actor.system.defense?.value ?? 10) || 0;
    return getGarde(actor)?.valeur ?? getResistance(actor);
}

// À égalité, l'attaque touche.
const estTouche = (total, ca) => total >= ca;

function defensesPossibles(actor) {
    return getBoucliers(actor).length ? ["dodge", "parade", "block"] : ["dodge", "parade"];
}

function formuleDefense(actor, type) {
    const def = DEFENSES[type];
    const valeur = actor.system[def.stat]?.value || "2d4";
    const morceaux = [DES_UNSAFE[valeur] ?? valeur];
    const bonus = bonusDefense(actor, def.bonus);
    if (bonus) morceaux.push(bonus);
    if (type === "block") {
        const boucliers = getBoucliers(actor);
        if (boucliers.length) morceaux.push(DES_QUALITE[boucliers[0].rank] ?? "1d4");
        const bonusBouclier = boucliers.reduce((somme, b) => somme + (parseInt(b.bonus) || 0), 0);
        if (bonusBouclier > 0) morceaux.push(bonusBouclier);
    }
    const resistance = getResistance(actor);
    if (resistance) morceaux.push(resistance);
    return morceaux.join(" + ").replaceAll("+ -", "- ");
}

/* ------------------------------ Attaque ------------------------------ */

/**
 * Données à joindre à la carte d'attaque, à partir des tokens ciblés (touche T).
 * Le résultat est fixé tout de suite pour un PNJ ou un héros déjà en défense.
 * Sinon la cible reste « en attente » et la carte affiche les boutons.
 */
export function preparerAttaque(total) {
    const cibles = [...(game.user.targets ?? [])].filter(t => t.actor).map(token => {
        const actor = token.actor;
        const cible = { token: token.document.uuid, acteur: actor.uuid, nom: token.name, tour: getTour(actor) };
        // Hors combat, une défense déjà lancée peut dater : le joueur choisit s'il la garde
        if (actor.type === "npc" || (cible.tour && getGarde(actor))) {
            cible.ca = getCA(actor);
            cible.touche = estTouche(total, cible.ca);
        }
        return cible;
    });
    return { [ID]: { attaque: { total, cibles } } };
}

/** Résultat d'une attaque sur une cible, ou null si la cible n'a pas encore répondu. La dernière réponse l'emporte. */
function trouverResultat(message, cible) {
    let resultat = cible.touche !== undefined ? { ...cible, garde: true } : null;
    for (const m of game.messages) {
        const r = m.flags?.[ID]?.reponse?.resolutions?.find(r => r.attaque === message.id && r.token === cible.token);
        if (r) resultat = r;
    }
    return resultat;
}

/** Dernière attaque du round contre cet acteur, si c'est une défense (et non « Encaisser ») qui y a répondu. */
function derniereAttaqueDefendue(actor, tour) {
    let derniere = null;
    for (const message of game.messages) {
        const attaque = message.flags?.[ID]?.attaque;
        for (const cible of attaque?.cibles ?? []) {
            if (cible.acteur === actor.uuid && memeTour(cible.tour, tour)) derniere = { message, cible, total: attaque.total };
        }
    }
    return derniere && trouverResultat(derniere.message, derniere.cible)?.garde ? derniere : null;
}

/** Attaques de ce round (ou hors combat si tour est null) qui attendent une réponse de cet acteur, dans l'ordre. */
function attaquesEnAttente(actor, tour) {
    const liste = [];
    for (const message of game.messages) {
        const attaque = message.flags?.[ID]?.attaque;
        for (const cible of attaque?.cibles ?? []) {
            if (cible.acteur !== actor.uuid || !memeTour(cible.tour, tour)) continue;
            if (!trouverResultat(message, cible)) liste.push({ message, cible, total: attaque.total });
        }
    }
    return liste;
}

/* ------------------------------ Défense ------------------------------ */

const enCours = new Set(); // évite les doubles clics

// garde : vrai si c'est une défense qui a répondu, faux si la cible a encaissé
const resoudre = ({ message, cible, total }, ca, garde) =>
    ({ attaque: message.id, token: cible.token, nom: cible.nom, total, ca, touche: estTouche(total, ca), garde });

const htmlResultats = resolutions => resolutions.map(r =>
    `<p class="vh-resultat ${r.touche ? "touche" : "rate"}">Attaque à ${r.total} : <strong>${r.touche ? "Touché" : "Raté"}</strong></p>`
).join("");

/**
 * Lance (ou relance) une défense. En combat, le résultat devient la C.A. jusqu'à la fin du round.
 * @param {Actor} actor
 * @param {string} type      "dodge", "parade" ou "block"
 * @param {object} [origine] L'attaque à laquelle on répond, si on vient du chat
 */
export async function defendre(actor, type, origine = null) {
    const def = DEFENSES[type];
    if (!def || enCours.has(actor.uuid)) return;
    enCours.add(actor.uuid);
    try {
        const tour = getTour(actor);
        const relance = Boolean(tour && getGarde(actor));
        const formule = formuleDefense(actor, type);
        const roll = new Roll(formule);
        await roll.evaluate();
        const valeur = Math.max(1, roll.total); // un malus ne fait jamais descendre sous 1

        await actor.setFlag(ID, "garde", {
            valeur, type, combat: tour?.combat ?? null, round: tour?.round ?? null
        });

        // Un seul jet répond à toutes les attaques en attente de ce round
        const attaques = tour ? attaquesEnAttente(actor, tour) : (origine ? [origine] : []);
        if (relance) {
            const derniere = derniereAttaqueDefendue(actor, tour);
            if (derniere) attaques.push(derniere);
        }
        const resolutions = attaques.map(a => resoudre(a, valeur, true));

        const de = roll.dice[0];
        const resultat = de?.results[0]?.result;
        let critique = "";
        if (resultat === 1) critique = '<p class="critical-failure">💥 <strong>ÉCHEC CRITIQUE!</strong></p>';
        else if (resultat === de?.faces) critique = '<p class="critical-success">⭐ <strong>RÉUSSITE CRITIQUE!</strong></p>';

        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            sound: CONFIG.sounds.dice,
            content: `
                <div class="resistance-roll-result vh-defense">
                    <h3><i class="fas ${def.icone}"></i> ${def.nom} : ${valeur}${relance ? " (relance)" : ""}</h3>
                    ${critique}
                    ${htmlResultats(resolutions)}
                    <p class="vh-detail">${def.label} : ${formule}${getResistance(actor) ? " (Résistance comprise)" : ""}</p>
                    <p class="vh-detail">C.A. ${valeur} jusqu'à la ${tour ? "fin du tour" : "prochaine défense"}</p>
                </div>`,
            flags: { [ID]: { reponse: { resolutions } } }
        });
    } catch (error) {
        console.error("voidHorizon | Erreur pendant la défense :", error);
        ui.notifications.error("La défense n'a pas pu être lancée (détail dans la console, F12).");
    } finally {
        enCours.delete(actor.uuid);
    }
}

/**
 * Répondre sans lancer de dé :
 *  - avec une garde : elle est comparée à l'attaque ;
 *  - sans garde (encaisser) : seule la Résistance compte, la défense reste disponible.
 */
async function encaisser(actor, origine, garde = null) {
    if (enCours.has(actor.uuid)) return;
    enCours.add(actor.uuid);
    try {
        const ca = garde?.valeur ?? getResistance(actor);
        const titre = garde ? `Garde ${DEFENSES[garde.type].nom} : ${ca}` : "Encaisse";
        const resolutions = [resoudre(origine, ca, Boolean(garde))];
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            content: `<div class="resistance-roll-result vh-defense"><h3>${titre}</h3>${htmlResultats(resolutions)}</div>`,
            flags: { [ID]: { reponse: { resolutions } } }
        });
    } finally {
        enCours.delete(actor.uuid);
    }
}

/** Bouton « Encaisser » de la fiche : un clic répond à une seule attaque. */
export async function encaisserDepuisFiche(actor) {
    const tour = getTour(actor);
    const attaques = attaquesEnAttente(actor, tour);
    // En combat, la plus ancienne d'abord. Hors combat, la dernière : les autres peuvent dater.
    const origine = tour ? attaques[0] : attaques.at(-1);
    if (!origine) {
        ui.notifications.info(`Aucune attaque en attente contre ${actor.name}.`);
        return;
    }
    // En combat, une défense déjà faite s'applique d'office
    await encaisser(actor, origine, tour ? getGarde(actor) : null);
}

/* ------------------------ Affichage dans le chat ------------------------ */

function creer(tag, classe, texte) {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texte !== undefined) el.textContent = texte;
    return el;
}

// type donne la couleur : dodge, parade, block ou encaisser (voir heros-sheet.css)
function creerBouton(type, icone, texte, action) {
    const bouton = creer("button", `vh-bouton vh-${type}`);
    bouton.type = "button";
    bouton.append(creer("i", `fas ${icone}`), ` ${texte}`);
    bouton.addEventListener("click", async event => {
        event.preventDefault();
        event.stopPropagation();
        const freres = bouton.parentElement.querySelectorAll("button");
        freres.forEach(b => b.disabled = true);
        try { await action(); } finally { freres.forEach(b => b.disabled = false); }
    });
    return bouton;
}

/** Bloc ajouté sous une carte d'attaque : une ligne par cible. */
function creerBloc(message) {
    const attaque = message.flags[ID].attaque;
    const bloc = creer("div", "vh-combat");
    if (!attaque.cibles?.length) {
        bloc.append(creer("p", "vh-detail", "Aucune cible : cible un token (touche T) avant d'attaquer."));
        return bloc;
    }
    for (const cible of attaque.cibles) {
        const ligne = creer("div", "vh-cible");
        const actor = fromUuidSync(cible.token)?.actor;
        const resultat = trouverResultat(message, cible);
        ligne.append(creer("strong", "", cible.nom));

        if (resultat) {
            // Le chiffre n'est montré qu'au propriétaire, pour ne pas dévoiler la C.A. des PNJ
            const ca = actor?.isOwner ? ` (C.A. ${resultat.ca})` : "";
            ligne.append(creer("span", `vh-resultat ${resultat.touche ? "touche" : "rate"}`, (resultat.touche ? "Touché" : "Raté") + ca));
        } else if (!actor?.isOwner) {
            ligne.append(creer("span", "vh-detail", "choisit sa défense…"));
        } else {
            const origine = { message, cible, total: attaque.total };
            const boutons = creer("div", "vh-boutons");
            const tour = getTour(actor);
            const actuelle = memeTour(cible.tour, tour); // faux si le round est passé
            const garde = actuelle ? getGarde(actor) : null;
            if (actuelle) {
                for (const type of defensesPossibles(actor)) {
                    boutons.append(creerBouton(type, DEFENSES[type].icone, DEFENSES[type].nom, () => defendre(actor, type, origine)));
                }
            }
            if (garde) {
                const { nom, icone } = DEFENSES[garde.type];
                boutons.append(creerBouton(garde.type, icone, `Garder ${nom} : ${garde.valeur}`, () => encaisser(actor, origine, garde)));
            }
            // En combat, une défense déjà lancée s'applique d'office : on ne peut plus encaisser
            if (!(tour && garde)) boutons.append(creerBouton("encaisser", "fa-user", "Encaisser", () => encaisser(actor, origine)));
            ligne.append(boutons);
        }
        bloc.append(ligne);
    }
    return bloc;
}

function rafraichirCarte(id) {
    const message = game.messages.get(id);
    if (!message?.flags?.[ID]?.attaque) return;
    document.querySelectorAll(`[data-message-id="${id}"] .vh-combat`).forEach(el => el.replaceWith(creerBloc(message)));
}

function rafraichirCartes() {
    const ids = new Set([...document.querySelectorAll("[data-message-id] .vh-combat")]
        .map(el => el.closest("[data-message-id]").dataset.messageId));
    ids.forEach(rafraichirCarte);
}

/* ------------------------ Affichage sur les tokens ------------------------ */

function majBadge(token) {
    const garde = token.actor ? getGarde(token.actor) : null;
    let badge = token._vhGarde;
    if (badge?.destroyed) badge = token._vhGarde = null;
    if (!garde) {
        if (badge) badge.visible = false;
        return;
    }
    if (!badge) {
        const Texte = foundry.canvas.containers.PreciseText;
        const style = Texte.getTextStyle({ fontSize: 28, fill: "#ffffff", stroke: "#000000", strokeThickness: 5 });
        badge = token._vhGarde = token.addChild(new Texte("", style));
        badge.eventMode = "none";
    }
    badge.text = `🛡 ${garde.valeur}`;
    badge.position.set(2, 2);
    badge.visible = true;
}

function majBadges() {
    if (canvas?.ready) canvas.tokens.placeables.forEach(majBadge);
}

/** Vide la case Défense des fiches ouvertes quand la défense n'est plus active. */
function majFiches() {
    for (const fiche of Object.values(ui.windows ?? {})) {
        const el = fiche.actor && fiche.element?.[0]?.querySelector(".vh-garde-fiche");
        if (!el || getGarde(fiche.actor)) continue;
        el.className = "resistance-value vh-vide";
        el.textContent = "";
    }
}

function toutRafraichir() {
    majBadges();
    majFiches();
    rafraichirCartes();
}

/* ------------------------------ Hooks ------------------------------ */

Hooks.once("init", () => {
    Handlebars.registerHelper("getResistanceTraits", actor => bonusTraits(actor, "resistance"));
    // Calculé directement depuis les traits (et l'armure pour l'esquive), et toujours affiché avec son signe : +0, +2, -1
    Handlebars.registerHelper("getBonusDefense", (actor, cible) => {
        const bonus = bonusDefense(actor, cible);
        return bonus < 0 ? `${bonus}` : `+${bonus}`;
    });
    Handlebars.registerHelper("getDetailEsquive", actor => `Traits : ${bonusTraits(actor, "bonusEsquive")} / Armure : ${armureEsquive(actor)}`);
    Handlebars.registerHelper("getGarde", actor => {
        const garde = getGarde(actor);
        return garde ? { ...garde, nom: DEFENSES[garde.type]?.nom } : null;
    });
});

// Foundry v13 : html est un élément DOM natif (plus un objet jQuery)
Hooks.on("renderChatMessageHTML", (message, html) => {
    if (!message.flags?.[ID]?.attaque) return;
    (html.querySelector(".message-content") ?? html).append(creerBloc(message));
});

Hooks.on("createChatMessage", message => {
    message.flags?.[ID]?.reponse?.resolutions?.forEach(r => rafraichirCarte(r.attaque));
});

Hooks.on("refreshToken", majBadge);
Hooks.on("canvasReady", majBadges);
for (const hook of ["updateActor", "updateActorDelta", "updateCombat", "deleteCombat", "createCombatant", "deleteCombatant"]) {
    Hooks.on(hook, toutRafraichir);
}

// Les fiches sont aussi chargées en scripts classiques : elles passent par cette variable globale
globalThis.voidHorizonDefense = { getResistance, getCA, getGarde, getTour, preparerAttaque, defendre, encaisserDepuisFiche, effacerGarde };
