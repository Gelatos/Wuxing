// Shared by the sheet generator and the API (build/manifest.mjs lists it in both): what each drink
// and drug does once it is used, and what poisons do. Use on the Inventory page posts !useitem, which puts a lasting one
// in the sidebar's Active Effects until End, or the GM's Rest, takes it off (WAPI-Adventure.js).
// The API's checks read what is active through ActiveEffects (WAPI-Target.js).
//
// An item without an entry here (every alcohol) has no Use button. The button's styles name the
// items too (.wuxGearUse, WCSS-Footer.css), so add a new one there as well. Each effect:
//   lasts      - how long, as shown; the player or GM ends it, as Roll20 has no clock
//   text       - what it does, as shown
//   skills     - Advantage on the user's own checks by skill, Disadvantage when negative
//   against    - the same for techniques used against them
//   requests   - what every request check made of them gains
//   blocks     - statuses they can't gain
//   holdsOff   - a status that has no effect on them
//   leaves     - a status they have when it ends, and leavesText saying so
//   removes    - statuses of this type can be removed when it is used; with no lasts, that is all
//
// antidote: the highest DC of poison it ends. It too is used on a token.
//
// Poisons aren't here: each gives the illness of its name, from the Illnesses tab of the data editor,
// which puts together symptoms from the Symptoms tab (WuxIllnesses, generated). Use asks for a token,
// whose character can resist (Poisons, WAPI-Target.js). They see only the symptoms until someone
// finds out what it is. In both tabs ";" separates the entries of a list.
//   Illnesses: DC         - for resisting, examining and curing it
//              Lasts      - as shown
//              Rests      - how many of the GM's Rests it lasts; empty, until it is cured
//              Looks Like - what it is called until someone finds out: Poisoned, Ill
//              Symptoms   - what it starts with
//              Cycle      - what it causes from a later rest on, in place of what it caused before,
//                           in as many steps as wanted: "3: Weak limbs; 7: Weak limbs, Wasting away"
//   Symptoms:  Skills, Skills Against Them - as skills and against above: "Charm -1; Cook -2"
//              Requests, Blocks            - as above
//              Status       - statuses they have in a battle
//              Exhausts     - they are Exhausted, and resting doesn't remove it
//              Keeps Wounds - resting doesn't heal their Wounds
// A symptom counts once, however many illnesses give it.
var WuxActiveEffects = WuxActiveEffects || (function () {
    'use strict';

    const makeCaffeine = name => ({name: name, lasts: "1 hour", holdsOff: "Stat_Exhausted",
        text: "Exhausted has no effect on you while this lasts."});

    const EFFECTS = [
        {name: "Jazz", lasts: "Until morning", skills: {Rationalize: 1, Analyze: 1},
            text: "+1 Advantage on Rationalize and Analyze checks. You can skip one night's sleep.",
            leaves: "Stat_Exhausted", leavesText: "Exhausted until a full night's sleep"},
        {name: "Swing", lasts: "2 hours", skills: {Notice: -1}, requests: 5, blocks: ["Stat_Angered", "Stat_Frightened"],
            text: "You can't become Angered or Frightened. Requests made of you gain +5. +1 Disadvantage on Notice checks."},
        {name: "Rhythm", lasts: "2 hours", skills: {Musicianship: 1, Inspire: 1},
            text: "+1 Advantage on Musicianship and Inspire checks. Reminder: you can't hide or go unnoticed."},
        {name: "Dixie", lasts: "2 hours", skills: {Empathy: -1, Charm: -1}, against: {Demoralize: -2},
            text: "+1 Disadvantage on Empathy and Charm checks. Demoralize checks against you have +2 Disadvantage. Reminder: so do checks to read your emotions or catch you in a lie."},
        makeCaffeine("Cacao Drink"),
        makeCaffeine("Coffee"),
        makeCaffeine("Jade Tea"),
        {name: "Victoria Tea", removes: "Emotion", text: "You can lose any of your emotions."},

        {name: "Antidote", antidote: 14,
            text: "Ends every poison of DC 14 or less. The next check to cure a stronger poison has +1 Advantage."}
    ];

    const
        getAll = function () {
            return EFFECTS.concat(WuxIllnesses.Illnesses);
        },

        get = function (name) {
            return getAll().find(effect => effect.name === name);
        },

        // Those that stay active after use.
        getLasting = function () {
            return getAll().filter(effect => effect.lasts != undefined);
        },

        getPoisons = function () {
            return WuxIllnesses.Illnesses;
        },

        // A poison as it is after this many rests: the effect with its symptoms then, and their
        // names (feels) and texts as shown. Any other effect stays as it is.
        getStage = function (effect, rests) {
            if (effect.poison == undefined) return effect;
            let symptoms = effect.poison.stages.filter(entry => entry.from <= rests).pop().symptoms.map(getSymptom);
            return Object.assign({}, effect, {
                symptoms: symptoms,
                feels: symptoms.map(symptom => symptom.name).join(", "),
                text: symptoms.map(symptom => symptom.text).join(" ")
            });
        },

        getSymptom = function (name) {
            return WuxIllnesses.Symptoms.find(symptom => symptom.name === name);
        },

        // The ending of Gear_ActiveEffect's name that holds whether this one is active, "on" or "0".
        // Without an ending it holds whether any is.
        getSuffix = function (effect) {
            return effect.name.toLowerCase().replace(/[^a-z]/g, "");
        }
    ;
    return {
        Get: get,
        GetAll: getAll,
        GetLasting: getLasting,
        GetPoisons: getPoisons,
        GetStage: getStage,
        GetSymptoms: () => WuxIllnesses.Symptoms,
        GetSuffix: getSuffix
    };
}());
