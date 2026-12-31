/**
 * ÉQUIPEMENT
 *
 * Tous les objets d'un héros sont dans system.equipement, rangés par identifiant :
 *   { nom, type, qualite: "0" à "5", bonus, cible, description, droite, gauche, porte }
 * La qualité ne concerne que les armes et les boucliers (voir aQualite).
 *
 * droite / gauche / porte disent où est l'objet. Un objet n'a d'effet que s'il est tenu ou porté :
 *  - arme en main      elle peut attaquer (qualité = dé, bonus = attaque)
 *  - bouclier en main  permet le blocage (qualité = dé) et ajoute son bonus aux boucliers
 *  - armure portée     applique ses valeurs, et ajoute son bonus aux boucliers (plusieurs pièces se cumulent)
 *  - talisman, autre   aucun effet propre
 *
 * « Bonus sur » (cible) existe pour tous les types. Vide, le bonus a l'effet habituel du type, décrit
 * ci-dessus. Rempli, le bonus va sur cette cible à la place, toujours si l'objet est tenu ou porté.
 *
 * Anciens personnages : tant que system.equipement n'existe pas, la liste est reconstruite à partir
 * de system.weapons et system.armor (voir anciensObjets). Elle est enregistrée au premier changement.
 * Les anciennes données ne sont jamais effacées.
 *
 * Pour débugger, dans la console (F12), avec un token sélectionné :
 *   voidHorizonEquipement.getObjets(_token.actor)
 */

/* ---------------------------- Réglages ---------------------------- */

// de : ce que la qualité ajoute à l'attaque (arme) ou au blocage (bouclier).
// Des dés ("2d4"), un nombre fixe ("-6"), ou "" si elle ne change rien.
const QUALITES = [
    { nom: "Brisé",        de: "-6" },
    { nom: "Commun",       de: "" },
    { nom: "De qualité",   de: "1d4" },
    { nom: "Rare",         de: "2d4" },
    { nom: "Exceptionnel", de: "3d4" },
    { nom: "Légendaire",   de: "4d4" }
];

const MAINS = ["droite", "gauche"];
const PARTOUT = ["droite", "gauche", "porte"];

// stat : caractéristique lancée à l'attaque. lieux : icônes utilisables.
// armure : boucliers donnés, effet sur l'Agilité, effet sur le mouvement en mètres (1 case = 1.5m).
const TYPES = {
    strength: { nom: "Arme de force",    groupe: "Armes",    lieux: MAINS, stat: "martialite" },
    agility:  { nom: "Arme d'agilité",   groupe: "Armes",    lieux: MAINS, stat: "agilite" },
    acuite:   { nom: "Arme d'acuité",    groupe: "Armes",    lieux: MAINS, stat: "acuite" },
    shield:   { nom: "Bouclier",         groupe: "Protections", lieux: MAINS },
    tissu:    { nom: "Armure de tissu",  groupe: "Protections", lieux: ["porte"], armure: { boucliers: 0, agilite: 2,  mouvement: 3 } },
    legere:   { nom: "Armure légère",    groupe: "Protections", lieux: ["porte"], armure: { boucliers: 1, agilite: 0,  mouvement: 1.5 } },
    lourde:   { nom: "Armure lourde",    groupe: "Protections", lieux: ["porte"], armure: { boucliers: 2, agilite: -2, mouvement: -1.5 } },
    blindee:  { nom: "Armure blindée",   groupe: "Protections", lieux: ["porte"], armure: { boucliers: 4, agilite: -5, mouvement: -3 } },
    talisman: { nom: "Talisman",         groupe: "Objets",   lieux: PARTOUT },
    autre:    { nom: "Autre",            groupe: "Objets",   lieux: PARTOUT }
};

// Sans armure portée, un personnage a les valeurs du tissu
const SANS_ARMURE = TYPES.tissu.armure;

const PLACES = {
    droite: { nom: "Main droite", icone: '<i class="fas fa-hand-paper"></i><small>D</small>' },
    gauche: { nom: "Main gauche", icone: '<i class="fas fa-hand-paper vh-miroir"></i><small>G</small>' },
    porte:  { nom: "Porté sur soi", icone: '<svg viewBox="0 0 24 24"><path d="M7 2 3.6 4C2.6 7 2.4 9 4 11.2c1 2 1 5 .8 8 4 3 10.4 3 14.4 0-.2-3-.2-6 .8-8C21.6 9 21.4 7 20.4 4L17 2c-.8 3-2.8 4.2-5 4.2S7.8 5 7 2Z"/><path class="trait" d="M12 8.5v11M7 12.5c1.5 1.400 3.500 1.400 5 0 1.5 1.400 3.500 1.400 5 0"/></svg>' }
};

// defaut : où va le bonus quand « Bonus sur » n'est pas choisi. aide : texte sous le formulaire.
const FAMILLES = {
    arme:     { defaut: "Attaque", aide: "Le bonus s'applique quand l'arme est en main. La qualité modifie l'attaque : -6 si elle est brisée, rien si elle est commune, puis +1d4 par niveau." },
    bouclier: { defaut: "Blocage et boucliers", aide: "Le bonus s'applique quand le bouclier est en main. La qualité modifie le blocage : -6 s'il est brisé, rien s'il est commun, puis +1d4 par niveau." },
    armure:   { defaut: "Boucliers", aide: "Le bonus s'applique quand l'armure est portée. Plusieurs armures se cumulent : plus de boucliers, mais plus de malus." },
    objet:    { defaut: "Aucun", aide: "Le bonus s'applique quand l'objet est tenu ou porté." }
};
/** Types dont la qualité compte : les armes (attaque) et les boucliers (blocage). */
const aQualite = cle => Boolean(TYPES[cle].stat) || cle === "shield";
const getFamille = cle => FAMILLES[TYPES[cle].stat ? "arme" : cle === "shield" ? "bouclier" : TYPES[cle].armure ? "armure" : "objet"];

/* ------------------------------ Lecture ------------------------------ */

const nombre = n => parseInt(n) || 0;
const signe = n => (n < 0 ? `${n}` : `+${n}`);
const enMain = o => Boolean(o.droite || o.gauche);
const actif = o => enMain(o) || Boolean(o.porte);
/** Bonus qui garde l'effet habituel du type : 0 si « Bonus sur » l'envoie ailleurs. */
const bonusPropre = o => (o.cible ? 0 : nombre(o.bonus));

/** Objets d'un personnage d'avant l'inventaire. Les emplacements restés vides sont ignorés. */
function anciensObjets(actor) {
    const { weapons = {}, armor } = actor.system;
    const objets = {};
    for (const [emplacement, main] of [["primary", "droite"], ["secondary", "gauche"]]) {
        const arme = weapons?.[emplacement];
        if (!arme) continue;
        const vide = !arme.name && !arme.description && !nombre(arme.bonus) && !nombre(arme.rank) && arme.type === "strength";
        if (vide) continue;
        const type = TYPES[arme.type] ? arme.type : "strength";
        objets[`ancien_${emplacement}`] = {
            nom: arme.name || TYPES[type].nom, type, qualite: String(arme.rank ?? "1"), bonus: nombre(arme.bonus),
            cible: "", description: arme.description ?? "", [main]: true
        };
    }
    if (armor && TYPES[armor.type]?.armure && (armor.type !== "tissu" || armor.name || armor.description)) {
        objets.ancien_armure = {
            nom: armor.name || TYPES[armor.type].nom, type: armor.type, qualite: "1", bonus: 0,
            cible: "", description: armor.description ?? "", porte: true
        };
    }
    return objets;
}

const getEquipement = actor => actor.system.equipement ?? anciensObjets(actor);

/** Tous les objets du héros, dans l'ordre d'ajout. Un objet supprimé vaut null dans les données. */
export function getObjets(actor) {
    if (actor.type === "npc") return [];
    return Object.entries(getEquipement(actor))
        .filter(([, o]) => o && TYPES[o.type])
        .map(([id, o]) => ({ ...o, id }));
}

const armuresPortees = actor => getObjets(actor).filter(o => o.porte && TYPES[o.type].armure);

/**
 * Effet de toutes les armures portées : { boucliers, agilite, mouvement }.
 * On part des valeurs « sans armure », et chaque pièce y ajoute son écart avec elles. Donc :
 *  - une seule pièce donne exactement les valeurs de la table TYPES
 *  - chaque pièce en plus donne ses boucliers, mais alourdit (légère : -2 en Agilité et -1 case)
 *  - le tissu ne pèse rien, et en empiler ne rapporte rien
 */
export function getArmure(actor) {
    const total = { ...SANS_ARMURE };
    for (const piece of armuresPortees(actor)) {
        const valeurs = TYPES[piece.type].armure;
        for (const cle of Object.keys(total)) total[cle] += valeurs[cle] - SANS_ARMURE[cle];
    }
    return total;
}

/** Boucliers tenus en main. Leur bonus est celui qui compte au blocage. */
export const getBoucliers = actor => getObjets(actor)
    .filter(o => o.type === "shield" && enMain(o))
    .map(o => ({ ...o, bonus: bonusPropre(o), cible: "" }));

/** Points de boucliers venant de l'équipement : armures portées (et leurs bonus) + bonus des boucliers en main. */
export function getBoucliersEquipement(actor) {
    return [...armuresPortees(actor), ...getBoucliers(actor)]
        .reduce((total, o) => total + bonusPropre(o), getArmure(actor).boucliers);
}

/** Bonus des objets tenus ou portés sur une cible (même cibles que les traits). */
export function bonusObjets(actor, cible) {
    return getObjets(actor)
        .filter(o => o.cible === cible && actif(o))
        .reduce((total, o) => total + nombre(o.bonus), 0);
}

/** Ce que la qualité ajoute au jet : "2d4", "-6" ou "" (voir QUALITES). */
export const getDeQualite = qualite => QUALITES[nombre(qualite)]?.de ?? "";
/** Le même, avec son signe, pour l'affichage : "+2d4", "-6" ou "". */
const texteQualite = qualite => getDeQualite(qualite).replace(/^(?=\d)/, "+");

/** Une arme prête à attaquer, ou null si elle n'est pas en main. */
export function getArme(actor, id) {
    const o = getObjets(actor).find(objet => objet.id === id);
    const stat = o && TYPES[o.type].stat;
    return stat && enMain(o) ? { ...o, bonus: bonusPropre(o), stat, de: getDeQualite(o.qualite) } : null;
}

/** Plages d'attaque d'une arme : caractéristique + qualité + bonus, jamais sous 1. */
function plages(actor, o) {
    const { rang, bonus } = voidHorizonFiche.getCaracteristique(actor, TYPES[o.type].stat);
    const fixe = nombre(bonus) + bonusPropre(o);
    // "2d4" → nb = 2, faces = 4 (de 2 à 8). "-6" → nb = -6, faces = 1 (toujours -6). "" → 0
    const [nb, faces = 1] = getDeQualite(o.qualite).split("d").map(nombre);
    const plage = (min, max) => `${Math.max(1, min + nb + fixe)}-${Math.max(1, max + nb * faces + fixe)}`;
    return { safe: plage(rang + 1, 4 * (rang + 1)), unsafe: plage(1, 8 + 4 * rang) };
}

/* ------------------------------ Affichage ------------------------------ */

/** Effets d'une armure, en texte : ["2 boucliers", "-2 Agilité", "-1 case"]. */
function textesArmure({ boucliers, agilite, mouvement }, bonus = 0) {
    const points = boucliers + bonus;
    const cases = mouvement / 1.5;
    return [`${points} bouclier${points > 1 ? "s" : ""}`, `${signe(agilite)} Agilité`, `${signe(cases)} case${Math.abs(cases) > 1 ? "s" : ""}`];
}

/** Total affiché au-dessus de la liste quand plusieurs armures sont portées. */
function totalArmures(actor) {
    const pieces = armuresPortees(actor);
    if (pieces.length < 2) return null;
    return { nombre: pieces.length, effets: textesArmure(getArmure(actor), pieces.reduce((total, o) => total + bonusPropre(o), 0)) };
}

/** Ce que la fiche affiche pour chaque objet. */
function pourAffichage(actor) {
    return getObjets(actor).map(o => {
        const type = TYPES[o.type];
        const bonus = nombre(o.bonus);
        const effets = [];
        if (type.armure) effets.push(...textesArmure(type.armure, bonusPropre(o)));
        if (bonus && o.cible) effets.push(`${signe(bonus)} ${voidHorizonFiche.getNomBonus(o.cible)}`);
        else if (bonus && type.stat) effets.push(`${signe(bonus)} à l'attaque`);
        else if (bonus && o.type === "shield") effets.push(`${signe(bonus)} au blocage et aux boucliers`);
        return {
            ...o, actif: actif(o), typeNom: type.nom,
            qualiteNom: aQualite(o.type) ? QUALITES[nombre(o.qualite)]?.nom : "",
            qualite: nombre(o.qualite), de: texteQualite(o.qualite),
            effets, attaque: type.stat && enMain(o) ? plages(actor, o) : null,
            places: Object.entries(PLACES).map(([cle, place]) => ({
                cle, icone: place.icone, on: Boolean(o[cle]), possible: type.lieux.includes(cle),
                aide: type.lieux.includes(cle) ? (o[cle] ? `${place.nom} : cliquer pour ranger` : place.nom) : `${place.nom} : impossible pour ce type d'objet`
            }))
        };
    });
}

Hooks.once("init", () => {
    Handlebars.registerHelper("getObjets", pourAffichage);
    Handlebars.registerHelper("getTotalArmures", totalArmures);
    Handlebars.registerHelper("aBouclier", actor => getBoucliers(actor).length > 0);
    Handlebars.registerHelper("getQualites", () => QUALITES.map((q, i) => ({ nom: q.nom, de: texteQualite(i), cle: i })));
    Handlebars.registerHelper("getTypesObjet", () => {
        const groupes = {};
        for (const [cle, { nom, groupe }] of Object.entries(TYPES)) (groupes[groupe] ??= []).push({ cle, nom });
        return Object.entries(groupes).map(([nom, types]) => ({ nom, types }));
    });
});

/* ------------------------------ Modification ------------------------------ */

// La liste complète est toujours enregistrée : c'est ce qui convertit les anciens personnages
const enregistrer = (actor, objets) => actor.update({ "system.equipement": objets });

const copie = actor => foundry.utils.deepClone(getEquipement(actor));

/** Clic sur une icône : prend, porte ou range l'objet. */
export async function changerPlace(actor, id, lieu) {
    const objets = copie(actor);
    const objet = objets[id];
    if (!objet || !TYPES[objet.type].lieux.includes(lieu)) return;
    const prendre = !objet[lieu];
    if (prendre) {
        if (lieu === "porte") {
            objet.droite = objet.gauche = false; // aucune limite au nombre d'objets portés
        } else {
            objet.porte = false;
            for (const autre of Object.values(objets)) if (autre && autre !== objet) autre[lieu] = false; // une main ne tient qu'un objet
        }
    }
    objet[lieu] = prendre;
    await enregistrer(actor, objets);
}

export async function supprimerObjet(actor, id) {
    const objets = copie(actor);
    objets[id] = null;
    await enregistrer(actor, objets);
}

/** Crée un objet (sans id) ou modifie celui dont l'id est donné. */
export async function enregistrerObjet(actor, donnees, id = null) {
    const objets = copie(actor);
    const objet = { droite: false, gauche: false, porte: false, ...(objets[id] ?? {}), ...donnees };
    // Le type a pu changer : on libère les places devenues impossibles
    for (const lieu of Object.keys(PLACES)) if (!TYPES[objet.type].lieux.includes(lieu)) objet[lieu] = false;
    if (!aQualite(objet.type)) objet.qualite = "1"; // sans effet : on remet Commun
    objets[id ?? `objet_${foundry.utils.randomID()}`] = objet;
    await enregistrer(actor, objets);
}

/* ------------------------------ Formulaire ------------------------------ */

/** Branche les boutons de l'onglet Équipement. Appelé par HeroSheet.activateListeners. */
export function activerListeners(fiche, html) {
    const actor = fiche.actor;
    const formulaire = html.find("#objet-form-container");
    const champ = nom => html.find(`#objet-${nom}`);
    const idObjet = event => event.currentTarget.closest("[data-objet]").dataset.objet;
    let idEdite = null;

    const adapter = () => {
        const { defaut, aide } = getFamille(champ("type").val());
        champ("qualite").closest(".trait-field").toggle(aQualite(champ("type").val()));
        champ("cible").find('option[value=""]').text(defaut);
        champ("aide").text(aide);
    };
    const ouvrir = (id, o) => {
        idEdite = id;
        formulaire.find("h4").text(id ? "Modifier l'objet" : "Nouvel objet");
        for (const nom of ["nom", "type", "qualite", "bonus", "cible", "description"]) champ(nom).val(o[nom] ?? "");
        adapter();
        formulaire.show();
        champ("nom").focus();
    };

    html.find("#objet-ajouter").click(() => ouvrir(null, { type: "strength", qualite: "1", bonus: 0 }));
    html.find(".vh-objet-editer").click(event => {
        const id = idObjet(event);
        const o = getObjets(actor).find(objet => objet.id === id);
        if (o) ouvrir(id, { ...o, qualite: String(nombre(o.qualite)) });
    });
    champ("type").change(adapter);
    html.find("#objet-annuler").click(() => formulaire.hide());
    html.find("#objet-enregistrer").click(async () => {
        const nom = String(champ("nom").val()).trim();
        if (!nom) return ui.notifications.warn("Donne un nom à l'objet.");
        const donnees = {
            nom, type: champ("type").val(), qualite: champ("qualite").val(), bonus: nombre(champ("bonus").val()),
            cible: champ("cible").val() ?? "", description: String(champ("description").val()).trim()
        };
        formulaire.hide();
        await enregistrerObjet(actor, donnees, idEdite);
    });

    html.find(".vh-place").click(event => changerPlace(actor, idObjet(event), event.currentTarget.dataset.place));
    html.find(".vh-objet-supprimer").click(event => {
        const id = idObjet(event);
        const nom = getObjets(actor).find(o => o.id === id)?.nom ?? "";
        const texte = document.createElement("p");
        texte.textContent = `Supprimer « ${nom} » ?`;
        Dialog.confirm({ title: "Supprimer un objet", content: texte.outerHTML, yes: () => supprimerObjet(actor, id), defaultYes: false });
    });
}

// Les fiches sont aussi chargées en scripts classiques : elles passent par cette variable globale
globalThis.voidHorizonEquipement = {
    getObjets, getArmure, getArme, getBoucliers, getBoucliersEquipement, bonusObjets, getDeQualite,
    changerPlace, enregistrerObjet, supprimerObjet, activerListeners
};
