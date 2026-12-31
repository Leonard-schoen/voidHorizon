/**
 * ÉQUIPEMENT
 *
 * Tous les objets d'un héros sont dans system.equipement, rangés par identifiant :
 *   { nom, type, qualite: "0" à "5", bonus, cible, description, droite, gauche, porte }
 *
 * droite / gauche / porte disent où est l'objet. Un objet n'a d'effet que s'il est tenu ou porté :
 *  - arme en main      elle peut attaquer (qualité = dé, bonus = attaque)
 *  - bouclier en main  permet le blocage (qualité = dé) et ajoute son bonus aux boucliers
 *  - armure portée     applique ses valeurs, et ajoute son bonus aux boucliers
 *  - talisman, autre   tenu ou porté, ajoute son bonus à la cible choisie
 *
 * Anciens personnages : tant que system.equipement n'existe pas, la liste est reconstruite à partir
 * de system.weapons et system.armor (voir anciensObjets). Elle est enregistrée au premier changement.
 * Les anciennes données ne sont jamais effacées.
 *
 * Pour débugger, dans la console (F12), avec un token sélectionné :
 *   voidHorizonEquipement.getObjets(_token.actor)
 */

/* ---------------------------- Réglages ---------------------------- */

const QUALITES = [
    { nom: "Brisé",        de: "1d4" },
    { nom: "Commun",       de: "1d6" },
    { nom: "De qualité",   de: "1d8" },
    { nom: "Rare",         de: "1d10" },
    { nom: "Exceptionnel", de: "1d12" },
    { nom: "Légendaire",   de: "1d20" }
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
    talisman: { nom: "Talisman",         groupe: "Objets",   lieux: PARTOUT, cible: true },
    autre:    { nom: "Autre",            groupe: "Objets",   lieux: PARTOUT, cible: true }
};

// Sans armure portée, un personnage a les valeurs du tissu
const SANS_ARMURE = TYPES.tissu.armure;

const PLACES = {
    droite: { nom: "Main droite", icone: '<i class="fas fa-hand-paper"></i><small>D</small>' },
    gauche: { nom: "Main gauche", icone: '<i class="fas fa-hand-paper vh-miroir"></i><small>G</small>' },
    porte:  { nom: "Porté sur soi", icone: '<svg viewBox="0 0 24 24"><path d="M7 2 3.6 4C2.6 7 2.4 9 4 11.2c1 2 1 5 .8 8 4 3 10.4 3 14.4 0-.2-3-.2-6 .8-8C21.6 9 21.4 7 20.4 4L17 2c-.8 3-2.8 4.2-5 4.2S7.8 5 7 2Z"/><path class="trait" d="M12 8.5v11M7 12.5c1.5 1.400 3.500 1.400 5 0 1.5 1.400 3.500 1.400 5 0"/></svg>' }
};

const AIDES = {
    Armes: "Le bonus s'ajoute à l'attaque. La qualité donne le dé en plus.",
    shield: "Le bonus s'ajoute au blocage et donne autant de boucliers. La qualité donne le dé de blocage.",
    armure: "Le bonus donne des boucliers en plus de ceux de l'armure. La qualité est indicative.",
    Objets: "Le bonus s'applique à la cible choisie, tant que l'objet est tenu ou porté. La qualité est indicative."
};

/* ------------------------------ Lecture ------------------------------ */

const nombre = n => parseInt(n) || 0;
const signe = n => (n < 0 ? `${n}` : `+${n}`);
const enMain = o => Boolean(o.droite || o.gauche);
const actif = o => enMain(o) || Boolean(o.porte);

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
            nom: arme.name || TYPES[type].nom, type, qualite: String(arme.rank ?? "0"), bonus: nombre(arme.bonus),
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

const armurePortee = actor => getObjets(actor).find(o => o.porte && TYPES[o.type].armure);

/** Valeurs de l'armure portée : { boucliers, agilite, mouvement }. */
export function getArmure(actor) {
    const armure = armurePortee(actor);
    return armure ? TYPES[armure.type].armure : SANS_ARMURE;
}

/** Boucliers tenus en main. */
export const getBoucliers = actor => getObjets(actor).filter(o => o.type === "shield" && enMain(o));

/** Points de boucliers venant de l'équipement : armure portée (et son bonus) + bonus des boucliers en main. */
export function getBoucliersEquipement(actor) {
    return getArmure(actor).boucliers + nombre(armurePortee(actor)?.bonus)
        + getBoucliers(actor).reduce((total, b) => total + nombre(b.bonus), 0);
}

/** Bonus des talismans et autres objets actifs sur une cible (même cibles que les traits). */
export function bonusObjets(actor, cible) {
    return getObjets(actor)
        .filter(o => TYPES[o.type].cible && o.cible === cible && actif(o))
        .reduce((total, o) => total + nombre(o.bonus), 0);
}

export const getDeQualite = qualite => QUALITES[nombre(qualite)]?.de ?? "1d4";

/** Une arme prête à attaquer, ou null si elle n'est pas en main. */
export function getArme(actor, id) {
    const o = getObjets(actor).find(objet => objet.id === id);
    const stat = o && TYPES[o.type].stat;
    return stat && enMain(o) ? { ...o, stat, de: getDeQualite(o.qualite) } : null;
}

/** Plages d'attaque d'une arme : caractéristique + dé de qualité + bonus. */
function plages(actor, o) {
    const { rang, bonus } = voidHorizonFiche.getCaracteristique(actor, TYPES[o.type].stat);
    const fixe = nombre(bonus) + nombre(o.bonus);
    const faces = nombre(getDeQualite(o.qualite).split("d")[1]);
    const plage = (min, max) => `${Math.max(1, min + 1 + fixe)}-${Math.max(1, max + faces + fixe)}`;
    return { safe: plage(rang + 1, 4 * (rang + 1)), unsafe: plage(1, 8 + 4 * rang) };
}

/* ------------------------------ Affichage ------------------------------ */

/** Ce que la fiche affiche pour chaque objet. */
function pourAffichage(actor) {
    return getObjets(actor).map(o => {
        const type = TYPES[o.type];
        const bonus = nombre(o.bonus);
        const effets = [];
        if (type.armure) {
            const { boucliers, agilite, mouvement } = type.armure;
            effets.push(`${boucliers + bonus} bouclier${boucliers + bonus > 1 ? "s" : ""}`, `${signe(agilite)} Agilité`, `${signe(mouvement / 1.5)} case${Math.abs(mouvement) > 1.5 ? "s" : ""}`);
        } else if (type.cible) {
            if (bonus && o.cible) effets.push(`${signe(bonus)} ${voidHorizonFiche.getNomBonus(o.cible)}`);
        } else if (bonus) {
            effets.push(`${signe(bonus)} ${type.stat ? "à l'attaque" : "au blocage et aux boucliers"}`);
        }
        return {
            ...o, actif: actif(o), typeNom: type.nom,
            qualiteNom: QUALITES[nombre(o.qualite)]?.nom, qualite: nombre(o.qualite),
            de: type.stat || o.type === "shield" ? getDeQualite(o.qualite) : "",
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
    Handlebars.registerHelper("aBouclier", actor => getBoucliers(actor).length > 0);
    Handlebars.registerHelper("getQualites", () => QUALITES.map((q, i) => ({ ...q, cle: i })));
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
        for (const autre of Object.values(objets)) {
            if (!autre || autre === objet) continue;
            if (lieu !== "porte") autre[lieu] = false;                                        // une main ne tient qu'un objet
            else if (TYPES[objet.type].armure && TYPES[autre.type]?.armure) autre.porte = false; // une seule armure
        }
        if (lieu === "porte") objet.droite = objet.gauche = false;
        else objet.porte = false;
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
    if (!TYPES[objet.type].cible) objet.cible = "";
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
        const cle = champ("type").val();
        const type = TYPES[cle];
        champ("cible").closest(".trait-field").toggle(Boolean(type.cible));
        champ("aide").text(AIDES[cle] ?? (type.armure ? AIDES.armure : AIDES[type.groupe]));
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
