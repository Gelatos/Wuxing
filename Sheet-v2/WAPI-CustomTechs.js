// Techniques the player makes on the Actions page (buildCustomTechniques, WuxGS-Base.js). Each is
// a row of RepeatingCustomTech holding one JSON "spec" in Action_SetData: the same columns
// data/Techniques.json has. build() turns a spec into technique data exactly as the generator
// does for a row of that file, so a custom technique shows and rolls like a built-in one.
// Used by the generator (the form's options), the sheet workers and the API.
var WuxCustomTechs = WuxCustomTechs || (function () {
    'use strict';

    const source = "Custom";
    const effectCount = 8;
    const format = 2;

    // The spec's columns, in the order TechniqueData.importSheets reads them. "0" is a select's
    // unset choice. number: 0 when unset, otherwise text.
    const columns = [
        {key: "affinity"}, {key: "tier", number: true}, {key: "action"}, {key: "keywords"}, {key: "impacts"},
        {key: "qi", number: true}, {key: "magic", number: true}, {key: "boon", number: true}, {key: "limits"},
        {key: "skill"}, {key: "adv", number: true}, {key: "range", text: true}, {key: "target"}, {key: "size", number: true},
        {key: "requirement", text: true}, {key: "itemTraits"}, {key: "trigger", text: true}, {key: "flavor", text: true},
        {key: "coreDefense"}
    ];
    // The keywords are checkboxes instead of a field.
    const formColumns = columns.filter(column => column.key !== "keywords");
    const defaults = {tier: "1", action: "Quick", range: "1", target: "Target", size: "1"};

    // What an effect can do. key: its type and subtype, joined by "-".
    // what: the field its D_Effect comes from; amount: whether it has one; param: the field that
    // is added to the subtype ("Status:Aflame").
    // The stylesheet shows the fields each one uses (WCSS-Footer.css, "Custom technique form").
    // By category (the form's first list), then subcategory (the headings of its second).
    const groups = [
        {key: "Written", title: "Written effect", subgroups: [
            {title: "", kinds: [
                {key: "Text-", title: "Written effect", what: "text"}
            ]}
        ]},
        {key: "Damage", title: "Damage", subgroups: [
            {title: "Damage", kinds: [
                {key: "Damage-", title: "Damage", what: "damage", amount: true},
                {key: "Damage-Status", title: "Damage if the target has a status", what: "damage", amount: true, param: "status"},
                {key: "Damage-Cond", title: "Damage if you have a status", what: "damage", amount: true, param: "status"},
                {key: "Damage-Burst Damage", title: "Damage per rank of your Burst", what: "damage", amount: true},
                {key: "Break-", title: "Damage to objects only", fixed: "Tension", amount: true}
            ]},
            {title: "Loss", kinds: [
                {key: "HP-", title: "Lose HP", what: "damage", amount: true},
                {key: "WILL-", title: "Lose Will", amount: true},
                {key: "Vitality-Remove", title: "Lose Vitality", amount: true}
            ]}
        ]},
        {key: "Healing", title: "Healing and Qi", subgroups: [
            {title: "Heal", kinds: [
                {key: "HP-Heal", title: "Heal HP", amount: true},
                {key: "HP-Surge", title: "Spend a Surge to heal HP", amount: true},
                {key: "WILL-Heal", title: "Heal Will", amount: true},
                {key: "Wounds-Heal", title: "Heal Wounds", amount: true}
            ]},
            {title: "Gain", kinds: [
                {key: "Qi-", title: "Gain Qi", amount: true},
                {key: "Surge-Heal", title: "Gain Surges", amount: true},
                {key: "Vitality-Heal", title: "Gain Vitality", amount: true}
            ]}
        ]},
        {key: "Status", title: "Statuses", subgroups: [
            {title: "Give", kinds: [
                {key: "Status-Add", title: "Add a status", what: "status", amount: true, optionalAmount: true},
                {key: "Status-Set", title: "Set a status to a rank", what: "status", amount: true, optionalAmount: true},
                {key: "Status-Focus", title: "Status while you keep focus", what: "status", amount: true, optionalAmount: true},
                {key: "Status-Self", title: "Status aimed at you", what: "status"},
                {key: "Status-Choose", title: "Status aimed at a character you choose", what: "status"},
                {key: "Status-Trigger", title: "Trigger a status", what: "status"}
            ]},
            {title: "Remove", kinds: [
                {key: "Status-Remove", title: "Remove a status", what: "status"},
                {key: "Status-Remove Any", title: "Remove any one condition"},
                {key: "Status-Remove All", title: "Remove all conditions"},
                {key: "Status-Remove Will", title: "Remove all emotions"}
            ]}
        ]},
        {key: "Movement", title: "Movement", subgroups: [
            {title: "Move", kinds: [
                {key: "Move-", title: "Move", what: "text", amount: true},
                {key: "Move-FreeMove", title: "Free Move", what: "text", amount: true},
                {key: "Move-Jump", title: "Jump", what: "text", amount: true, optionalAmount: true},
                {key: "Move-Fly", title: "Fly", what: "text", amount: true},
                {key: "Move-Sneak", title: "Sneak", amount: true},
                {key: "Move-Teleport", title: "Teleport", what: "text", amount: true},
                {key: "Move-Temporal", title: "Temporal movement", amount: true}
            ]},
            {title: "Force", kinds: [
                {key: "Move-Pushed", title: "Push", what: "text", amount: true},
                {key: "Move-Pulled", title: "Pull", what: "text", amount: true},
                {key: "Move-ForceMove", title: "Force Move", what: "text", amount: true},
                {key: "Move-Fall", title: "Fall"}
            ]}
        ]},
        {key: "Area", title: "Terrain and structures", subgroups: [
            {title: "Terrain", kinds: [
                {key: "Terrain-Add", title: "Add terrain", what: "terrain"},
                {key: "Terrain-Remove", title: "Remove terrain", what: "terrain"}
            ]},
            {title: "Structures", kinds: [
                {key: "Structure-Count", title: "Create structures", what: "text", amount: true},
                {key: "Structure-Dimensions", title: "Structure size", what: "text"},
                {key: "Structure-HP", title: "Structure HP", what: "text", amount: true},
                {key: "Structure-Armor", title: "Structure Armor", what: "text", amount: true}
            ]},
            {title: "Illusions", kinds: [
                {key: "Illusion-Focus", title: "Illusion", what: "text"}
            ]}
        ]},
        {key: "Stats", title: "Stats (Passive or Boost)", subgroups: [
            {title: "", kinds: [
                {key: "Boost-", title: "Raise a stat", what: "stat", amount: true},
                {key: "Boost-Penalty", title: "Lower a stat", what: "stat", amount: true},
                {key: "Boost-Set", title: "Set a stat", what: "stat", amount: true}
            ]}
        ]},
        {key: "Social", title: "Social", subgroups: [
            {title: "Impatience and Favor", kinds: [
                {key: "Impatience-", title: "Gain Impatience", amount: true},
                {key: "Impatience-Heal", title: "Lose Impatience", amount: true},
                {key: "Favor-", title: "Gain Favor", amount: true}
            ]},
            {title: "Requests", kinds: [
                {key: "Request-", title: "Request check", amount: true},
                {key: "Request-Bargain", title: "Request check with a bargain", amount: true}
            ]},
            {title: "Influences", kinds: [
                {key: "Influence-Adjust", title: "Raise or lower an influence"},
                {key: "Influence-Reveal", title: "Reveal an influence"},
                {key: "Influence-Add", title: "Add an influence", what: "text", param: "severity"}
            ]}
        ]},
        {key: "Focus", title: "Focus and Tempo", subgroups: [
            {title: "", kinds: [
                {key: "BreakFocus-", title: "End a technique the target focuses on"},
                {key: "FreeFocus-Transmute", title: "Keep a Transmute focus for free"},
                {key: "FreeFocus-Materialize", title: "Keep a Materialize focus for free"},
                {key: "CallAssist-", title: "Target may use a Tempo action"}
            ]}
        ]}
    ];
    const getGroupKinds = group => group.subgroups.flatMap(subgroup => subgroup.kinds);
    const kinds = groups.flatMap(getGroupKinds);
    // The form's fold-away areas, by the suffix that keeps each one open ("on"). They start closed.
    const folds = ["_opencosts", "_opentraits"];
    // When an effect happens, by its Defense column.
    const times = [
        {key: "0", title: "Always"},
        {key: "Core", title: "On a passed check"},
        {key: "WillBreak", title: "On a Will Break"},
        {key: "TechOnEndFocus", title: "When focus ends"},
        {key: "TechOnTurn", title: "When your turn ends"},
        {key: "TechOnRound", title: "Next round start"}
    ];
    // The difficulties of a check that isn't against a defense: the DC is CR + bonus. The balance
    // check (TechniqueAssessment, setDefenseModifier) calls up to CR + 9 easy and CR + 13 on hard.
    const difficulties = [
        {key: "VeryEasyDC", title: "Very Easy DC", bonus: 6},
        {key: "EasyDC", title: "Easy DC", bonus: 9},
        {key: "AverageDC", title: "Average DC", bonus: 11},
        {key: "HardDC", title: "Hard DC", bonus: 13},
        {key: "VeryHardDC", title: "Very Hard DC", bonus: 16}
    ];
    // A checkbox each. Truehit is an accuracy (impacts), not one of these.
    const keywords = ["OnEnter"]
        .map(key => ({key: key, suffix: `_kw${key.toLowerCase().replace("-", "")}`}));

    // The usual amounts to choose from, by what is measured; the first is the default. "custom"
    // opens the formula field, "none" is no amount. kinds: the effects that use the list.
    const potencyAmounts = [["Potency", "1 Potency"]].concat([2, 3, 4, 5, 6, 7].map(count => [`Potency*${count}`, `${count} Potency`]));
    const getNumbers = (numbers, unit) => numbers.map(number => [`${number}`, unit == undefined ? `${number}` : `${number} ${unit}${number === 1 ? "" : "s"}`]);
    const amountLists = [
        {key: "damage", options: potencyAmounts.concat([["Edge", "Edge"], ["none", "Only extra dice"]]),
            kinds: ["Damage-", "Damage-Status", "Damage-Cond", "Damage-Burst Damage", "Break-", "HP-", "WILL-"]},
        {key: "heal", options: potencyAmounts.slice(0, 4).concat([["Edge", "Edge"], ["none", "Only extra dice"]]),
            kinds: ["HP-Heal", "WILL-Heal"]},
        {key: "surge", options: [["TargetHV", "Target's Regen Value"]].concat(potencyAmounts.slice(0, 4), [["none", "Only extra dice"]]),
            kinds: ["HP-Surge"]},
        {key: "count", options: getNumbers([1, 2, 3, 4, 5]),
            kinds: ["Wounds-Heal", "Surge-Heal", "Vitality-Heal", "Vitality-Remove", "Qi-", "Impatience-", "Impatience-Heal", "Structure-Count"]},
        {key: "favor", options: getNumbers([1, 2, 3]).concat(potencyAmounts.slice(0, 3), [["Edge", "Edge"], ["none", "Only extra dice"]]),
            kinds: ["Favor-"]},
        {key: "request", options: [["TargetFavor", "Target's Favor"], ["CR", "CR"], ["Edge", "Edge"], ["none", "Only extra dice"]],
            kinds: ["Request-", "Request-Bargain"]},
        {key: "rank", options: [["none", "No rank"]].concat(getNumbers([1, 2, 3, 4, 5, 10])),
            kinds: ["Status-Add", "Status-Set", "Status-Focus"]},
        {key: "speed", options: getNumbers([1, 2, 3, 4, 5], "space").concat([["Cmb_Mv", "Base Speed"], ["Cmb_MvDash", "Dash Speed"]]),
            kinds: ["Move-", "Move-FreeMove", "Move-Fly", "Move-Sneak", "Move-Teleport", "Move-Temporal"]},
        {key: "jump", options: getNumbers([1, 2, 3, 4], "space").concat([["Cmb_MvDash", "Dash Speed"], ["none", "Height only"]]),
            kinds: ["Move-Jump"]},
        {key: "push", options: getNumbers([1, 2, 3, 4, 5], "space"),
            kinds: ["Move-Pushed", "Move-Pulled", "Move-ForceMove"]},
        {key: "structure", options: getNumbers([5, 10, 15, 20, 30]),
            kinds: ["Structure-HP", "Structure-Armor"]},
        {key: "stat", options: getNumbers([1, 2, 3, 5, 10]).concat([["CR", "CR"], ["SB_LowDef", "Small Bonus"], ["SB_MedDef", "Average Bonus"], ["SB_GoodDef", "Good Bonus"]]),
            kinds: ["Boost-", "Boost-Penalty", "Boost-Set"]}
    ].map(list => ({key: list.key, kinds: list.kinds, options: list.options.concat([["custom", "Custom"]]).map(option => ({key: option[0], title: option[1]}))}));
    const whats = ["damage", "status", "terrain", "stat", "text"];
    const params = ["status", "severity"];
    const effectFields = ["when", "who", "kind", "dice", "die", "amount"]
        .concat(whats.map(what => `what${what}`), params.map(param => `if${param}`), amountLists.map(list => `amt${list.key}`));

    // Stats that became Potency, for techniques made before it.
    const potencyNames = ["Power", "Accuracy", "Artistry", "Charisma"];

    const isDefined = name => name !== "" && WuxDef.Get(name).name === name;
    const isUnset = value => value == undefined || value === "" || value === "0" || value === 0;
    // Roll20 can report a text field left blank as "0". Only a range and a jump's height mean it.
    const isBlankText = (key, value) => `${value}`.trim() === "0" && !["range", "Jump"].includes(key);
    const asText = value => isUnset(value) ? "" : `${value}`;
    // Without the characters that would end a roll template field or the chat button's data early.
    const clean = function (text) {
        return `${text == undefined ? "" : text}`.replace(/\s*[\r\n]+\s*/g, " ").replace(/{/g, "(").replace(/}/g, ")")
            .replace(/\$\$+/g, "$").replace(/%%+/g, "%").replace(/&&+/g, "&").replace(/<<+/g, "<").replace(/>>+/g, ">")
            // These two would run into the marks that stand for a quote and a colon.
            .trim().replace(/%(?=$|")/g, " percent").replace(/&(?=:)/g, "and");
    };

    // The tone's element, "0" without one. It is saved as a Soc-<Element> keyword but has its own
    // field, shown for a Social or Aside technique (the only ones a tone counts on:
    // TechniqueDisplayData.isSocialAction).
    const tonePrefix = "Soc-";
    const getToneElement = spec => (getKeywords(spec).find(word => word.startsWith(tonePrefix)) || `${tonePrefix}0`).slice(tonePrefix.length);
    // "Social" was a keyword until the action type took over: left out of techniques saved with it.
    const getKeywords = spec => `${spec.keywords || ""}`.split(";").map(word => word.trim()).filter(word => word !== "" && word !== "Social");
    const getKind = key => kinds.find(kind => kind.key === key),
        getGroupKey = function (kindKey) {
            let group = groups.find(group => getGroupKinds(group).some(kind => kind.key === kindKey));
            return group != undefined ? group.key : "0";
        },
        // The kind an effect has once its category is changed: the one it had if that is in the
        // category, otherwise the category's first.
        getKindInGroup = function (groupKey, kindKey) {
            let group = groups.find(group => group.key === groupKey);
            if (group == undefined) {
                return "0";
            }
            return getGroupKey(kindKey) === groupKey ? kindKey : getGroupKinds(group)[0].key;
        },
        getEffectKey = effect => `${effect.type || "Text"}-${(effect.subType || "").split(":")[0]}`,

        // Terms of an amount that name nothing: "Potency*3; Foo" gives ["Foo"].
        getUnknownTerms = function (formula) {
            return `${formula}`.split(";").map(term => term.trim()).filter(function (term) {
                if (term === "") {
                    return false;
                }
                let [name, multiplier, extra] = term.split("$")[0].split("*").map(part => part.trim());
                if (extra != undefined || (multiplier != undefined && isNaN(multiplier) && !isDefined(multiplier))) {
                    return true;
                }
                return !/^[-+]?\d+(\.\d+)?$/.test(name) && !name.split(":")[0].split("%").every(isDefined);
            });
        },

        // A penalty's amount is stored below zero: "1; Edge" gives "-1; Edge*-1".
        getNegative = function (formula) {
            return formula.split(";").map(term => term.trim()).filter(term => term !== "").map(function (term) {
                let [name, multiplier] = term.split("*").map(part => part.trim());
                if (multiplier == undefined && !isNaN(name)) {
                    return `${-Math.abs(name)}`;
                }
                return isNaN(multiplier == undefined ? 1 : multiplier) ? term : `${name}*${-Math.abs(multiplier == undefined ? 1 : multiplier)}`;
            }).join("; ");
        },

        getAmountList = kindKey => amountLists.find(list => list.kinds.includes(kindKey)),
        // The choice that gives a formula: "custom" if none does.
        getAmountOption = function (kindKey, formula) {
            let list = getAmountList(kindKey);
            let isPenalty = kindKey === "Boost-Penalty";
            let clear = text => text.replace(/\s/g, "");
            // Damage and Favor with nothing written are 1 Potency; "0" is what leaves only the dice.
            let isPotency = ["Damage", "Favor"].includes(kindKey.split("-")[0]);
            if (formula === "" || (formula === "0" && isPotency)) {
                formula = formula === "" && isPotency ? "Potency" : "none";
            }
            let option = list.options.find(option => clear(isPenalty && option.key !== "custom" ? getNegative(option.key) : option.key) === clear(formula));
            return option != undefined ? option.key : "custom";
        },
        // What the form's choice of amount writes in the spec.
        getAmountFormula = function (kindKey, option, customFormula) {
            let list = getAmountList(kindKey);
            let choice = isUnset(option) ? list.options[0].key : option;
            if (choice === "none") {
                return ["Damage", "Favor"].includes(kindKey.split("-")[0]) ? "0" : "";
            }
            let formula = choice === "custom" ? clean(customFormula) : choice;
            return kindKey === "Boost-Penalty" ? getNegative(formula) : formula;
        },

        // The number a check's difficulty stands for at the technique's CR; a defense as it is.
        getCheckDefense = function (spec) {
            let difficulty = difficulties.find(difficulty => difficulty.key === spec.coreDefense);
            return difficulty != undefined ? `${difficulty.bonus + (parseInt(spec.tier) || 0)}` : spec.coreDefense;
        },
        // The form's choice for a spec's check: a DC written as a number is the closest difficulty.
        getCheckOption = function (spec) {
            if (isUnset(spec.coreDefense) || isNaN(spec.coreDefense)) {
                return asText(spec.coreDefense) || "0";
            }
            let getDistance = difficulty => Math.abs(difficulty.bonus + (parseInt(spec.tier) || 0) - parseInt(spec.coreDefense));
            return difficulties.reduce((closest, difficulty) => getDistance(difficulty) < getDistance(closest) ? difficulty : closest).key;
        },

        // The technique data of a spec.
        build = function (spec) {
            let effects = spec.effects.length > 0 ? spec.effects : [{}];
            let getEffectRow = effect => [effect.defense, effect.target, effect.type, effect.subType, effect.dVal, effect.dType,
                `${effect.formula || ""}`.split(";").filter(term => getUnknownTerms(term).length === 0).join(";"), effect.effect, ""]
                .map(value => value == undefined ? "" : value);
            let row = columns.map(column => isUnset(spec[column.key]) && !column.text ? "" : spec[column.key]);
            row[columns.findIndex(column => column.key === "coreDefense")] = asText(getCheckDefense(spec));
            // The generated groups sit between the action and the keywords.
            row.splice(3, 0, "");
            let technique = new TechniqueData([spec.name, source, "", spec.version].concat(row, getEffectRow(effects[0])));
            effects.slice(1).forEach(function (effect) {
                technique.importEffectsFromTechnique(new TechniqueData([spec.name].concat(Array(23).fill(""), getEffectRow(effect))));
            });
            technique.isCustom = true;
            // Through JSON, as the built-in techniques are.
            technique = new TechniqueData(JSON.parse(JSON.stringify(technique)));
            technique.customSpec = spec;
            return technique;
        },

        // A stored formula back as its text. Formulas saved by the spreadsheet have only workers.
        getFormulaText = function (formula) {
            if (formula == undefined) {
                return "";
            }
            if (typeof formula !== "object") {
                return `${formula}`;
            }
            return (formula.workers || []).map(function (worker) {
                let names = [].concat(worker.definitionName).filter(name => !isUnset(name))
                    .map(name => potencyNames.includes(name) && !isDefined(name) ? "Potency" : name);
                let term = names.length > 0 ? names.join("%") : `${worker.value || 0}`;
                return `${term}${worker.multiplier != undefined && worker.multiplier != 1 ? `*${worker.multiplier}` : ""}${worker.max > 0 ? `$${worker.max}` : ""}`;
            }).filter(term => term !== "0").join("; ");
        },

        // The spec of a technique made with the spreadsheet, whose row held the technique data itself.
        fromTechniqueJson = function (json) {
            let spec = {format: format, name: clean(json.name), version: "3.0", effects: [], isOld: true};
            let cost = `${json.resourceCost || ""}`;
            let getCost = function (pattern) {
                let found = cost.match(pattern);
                return found == null ? 0 : parseInt(found[1]);
            };
            let traits = `${json.traits || ""}`.split(";").map(trait => trait.trim().replace("Trait_", "")).filter(trait => trait !== "");
            let isImpact = trait => ["Accurate", "Truehit", "AP", "Brutal"].includes(trait);
            let values = {
                affinity: json.affinity, tier: json.tier, action: json.action,
                keywords: json.forms != undefined ? json.forms : traits.filter(trait => !isImpact(trait)).join("; "),
                impacts: json.impacts != undefined ? json.impacts : traits.filter(isImpact).join("; "),
                qi: json.en != undefined ? json.en : getCost(/(\d+)\s*(?:EN|Qi)\b/i),
                magic: parseInt(json.willPower) > 0 || getCost(/(\d+)\s*WILL\b/i) > 0 ? 1 : 0,
                boon: json.boon, limits: json.limits, skill: json.skill, adv: json.hasAdv, range: json.range, target: json.target,
                size: json.size, requirement: json.requirement, itemTraits: json.itemTraits, trigger: json.trigger,
                flavor: json.flavorText, coreDefense: `${json.coreDefense || ""}`.replace("Def_", "")
            };
            columns.forEach(function (column) {
                let value = values[column.key];
                // A range of "0" is centered on the user.
                spec[column.key] = column.number ? (parseInt(value) || 0) : clean(column.text ? value : asText(value));
            });

            let stored = json.effects != undefined && json.effects.values != undefined ? json.effects : {values: {}};
            (stored.keys || Object.keys(stored.values)).map(key => stored.values[key]).forEach(function (effect) {
                let defense = `${effect.defense || ""}`.trim();
                if (/^(Def_|\d+$)/.test(defense)) {
                    // Each effect once named the defense it was checked against.
                    spec.coreDefense = spec.coreDefense || defense.replace("Def_", "");
                    defense = "Core";
                }
                else if (defense === "OnEndFocus") {
                    defense = "TechOnEndFocus";
                }
                else if (defense === "TechOnEnter") {
                    spec.keywords = spec.keywords.includes("OnEnter") ? spec.keywords : ["OnEnter", spec.keywords].filter(word => word !== "").join("; ");
                    defense = "";
                }
                let what = `${effect.effect || ""}`;
                let type = `${effect.type || ""}`.trim();
                if (type === "EN") {
                    type = "Qi";
                }
                // HP loss was once how damage was written.
                else if (json.forms == undefined && type === "HP" && isUnset(effect.subType) && what.startsWith("Dmg_") && what !== "Dmg_") {
                    type = "Damage";
                }
                let formula = getFormulaText(effect.formula);
                spec.effects.push({
                    defense: defense, target: asText(effect.target), type: type, subType: asText(effect.subType),
                    dVal: asText(effect.dVal), dType: asText(effect.dType),
                    // Blank would mean Potency.
                    formula: formula === "" && ["Damage", "Favor"].includes(type) ? "0" : formula,
                    effect: clean(["Damage", "HP", "Status", "Terrain"].includes(type) ? what.replace(/^(Dmg|Stat|Ter)_/, "") : what)
                });
            });
            if (!isUnset(json.endEffectConditionName)) {
                spec.effects.push({defense: json.endEffectConditionName, effect: clean(json.endEffectConditionEffect)});
            }
            // Older Will costs followed other rules, so only a newer one can tell that it is doubled.
            // It may also be the single cost from before Will and its costs were lowered.
            if (json.forms != undefined && spec.magic === 1) {
                let tier = parseInt(json.tier) || 0;
                let olderCost = 5 * (json.action === "Full" || json.action === "Social" ? 3 * tier : Math.round(1.5 * tier));
                let willCost = parseInt(json.willPower);
                if (willCost > build(spec).willPower && willCost !== olderCost) {
                    spec.magic = 2;
                }
            }
            return spec;
        },

        // A row's spec, whichever way it was stored; undefined if it can't be read.
        parse = function (text) {
            let json;
            try {
                json = JSON.parse(text);
            } catch (e) {
                return undefined;
            }
            if (json == undefined || typeof json !== "object" || isUnset(json.name)) {
                return undefined;
            }
            let spec = json.format === format && Array.isArray(json.effects) ? json : fromTechniqueJson(json);
            columns.filter(column => column.text && isBlankText(column.key, spec[column.key])).forEach(column => spec[column.key] = "");
            spec.effects.filter(effect => isBlankText(effect.subType, effect.effect)).forEach(effect => effect.effect = "");
            return spec;
        },
        // The name, or if a built-in technique or one of the names given has it, one that is free.
        getFreeName = function (name, usedNames) {
            let isUsed = option => WuxTechs.Get(option) != undefined || usedNames.includes(option);
            let free = isUsed(name) ? `${name} (Custom)` : name;
            for (let i = 2; isUsed(free); i++) {
                free = `${name} (Custom ${i})`;
            }
            return free;
        },
        // The techniques of every row's stored text.
        getTechniques = function (texts) {
            let names = [];
            let techniques = [];
            texts.map(parse).filter(spec => spec != undefined).forEach(function (spec) {
                let name = getFreeName(spec.name, names);
                names.push(name);
                try {
                    techniques.push(build(Object.assign({}, spec, {name: name})));
                } catch (e) {
                    Debug.LogError(`Custom technique ${spec.name} could not be built: ${e.message}`);
                }
            });
            return techniques;
        },
        // A fresh copy of a technique, built-in or custom.
        copy = function (technique) {
            return technique.customSpec != undefined ? build(technique.customSpec) : WuxTechs.Get(technique.name);
        },
        // API: a technique by name, among the character's own if it isn't a built-in one.
        find = function (charId, name) {
            let technique = WuxTechs.Get(name);
            if (technique != undefined || charId == undefined || charId === "") {
                return technique;
            }
            let start = `${WuxDef.GetVariable("RepeatingCustomTech")}_`.toLowerCase();
            let end = `_${WuxDef.GetVariable("Action_SetData")}`.toLowerCase();
            let texts = findObjs({_characterid: charId, _type: "attribute"}).filter(function (attribute) {
                let attributeName = attribute.get("name").toLowerCase();
                return attributeName.startsWith(start) && attributeName.endsWith(end);
            }).map(attribute => attribute.get("current"));
            return getTechniques(texts).find(custom => custom.name === name);
        },

        // What stops a spec from being saved, one sentence; "" if nothing does.
        getError = function (spec) {
            if (spec.name === "") {
                return "Give the technique a name.";
            }
            if (spec.action === "") {
                return "Choose an action type.";
            }
            if (spec.range !== "" && !/^(\d+(-\d+)?|Self|\d+ \w+)$/i.test(spec.range)) {
                return "Write the range as one number (1) or two (2-5).";
            }
            for (let i = 0; i < Math.min(spec.effects.length, effectCount); i++) {
                let effect = spec.effects[i];
                let label = `Effect ${i + 1}`;
                let kind = getKind(getEffectKey(effect));
                let unknown = getUnknownTerms(effect.formula || "");
                if (unknown.length > 0) {
                    return `${label}: the amount can't use "${unknown[0]}". Try 10, Potency*3, Edge or CR*4, with ; between them.`;
                }
                if (effect.defense.startsWith("TechOn") && effect.type !== "") {
                    return `${label}: "${times.find(time => time.key === effect.defense).title}" only takes a written effect.`;
                }
                if (kind == undefined) {
                    continue;
                }
                // Text is only extra words for anything but a written effect.
                if (kind.what != undefined && isUnset(effect.effect) && (kind.what !== "text" || effect.type === "")) {
                    return `${label}: ${kind.what === "text" ? "write what it does" : `choose the ${kind.what === "damage" ? "damage type" : kind.what}`}.`;
                }
                if (kind.param != undefined && isUnset(effect.subType.split(":")[1])) {
                    return `${label}: choose the ${kind.param} it needs.`;
                }
                if (kind.amount && !kind.optionalAmount && effect.dVal === "" && effect.formula === "" && !["Damage", "Favor"].includes(effect.type)) {
                    return `${label}: choose an amount.`;
                }
                if (effect.type === "Boost" && !["Passive", "Boost"].includes(spec.action)) {
                    return `${label}: only Passive and Boost techniques can change a stat.`;
                }
            }
            if (spec.effects.some(effect => effect.defense === "Core") && spec.coreDefense === "") {
                return spec.skill === "" ? "An effect needs a passed check: choose a Skill and what to check against." : "Choose what to check against.";
            }
            if (spec.effects.filter(effect => effect.defense === "WillBreak").length > 1) {
                return "A technique can only have one Will Break effect.";
            }
            return "";
        },

        // The form's attributes (suffix: "_name", "_e1kind"...).
        getVariable = function (suffix) {
            return WuxDef.GetVariable("CustomTech", suffix);
        },
        getFieldSuffixes = function () {
            let suffixes = ["_name", "_tone"].concat(formColumns.map(column => `_${column.key.toLowerCase()}`), keywords.map(keyword => keyword.suffix));
            for (let i = 1; i <= effectCount; i++) {
                effectFields.forEach(field => suffixes.push(`_e${i}${field}`));
            }
            return suffixes;
        },
        // What the form shows for a spec, or for a new technique without one.
        toFields = function (spec) {
            let fields = {_name: spec != undefined ? spec.name : ""};
            formColumns.forEach(function (column) {
                let value = (spec != undefined ? spec : defaults)[column.key];
                fields[`_${column.key.toLowerCase()}`] = column.text ? `${value == undefined ? "" : value}` : asText(value) || "0";
            });
            if (spec != undefined) {
                fields._coredefense = getCheckOption(spec);
            }
            let words = spec != undefined ? getKeywords(spec) : [];
            keywords.forEach(keyword => fields[keyword.suffix] = words.includes(keyword.key) ? "on" : "0");
            fields._tone = spec != undefined ? getToneElement(spec) : "0";
            folds.forEach(suffix => fields[suffix] = "0");
            for (let i = 1; i <= effectCount; i++) {
                let effect = spec != undefined ? spec.effects[i - 1] : undefined;
                let set = function (field, value) {
                    fields[`_e${i}${field}`] = value;
                };
                effectFields.forEach(field => set(field, "0"));
                amountLists.forEach(list => set(`amt${list.key}`, list.options[0].key));
                set("group", "0");
                set("open", "0");
                set("whattext", "");
                set("amount", "");
                if (effect == undefined) {
                    continue;
                }
                let key = getEffectKey(effect);
                let kind = getKind(key) || {};
                let param = (effect.subType || "").split(":")[1];
                set("kind", key);
                set("group", getGroupKey(key));
                set("when", effect.defense || "0");
                set("who", effect.target || "0");
                set("dice", effect.dVal || "0");
                set("die", isUnset(effect.dVal) || `${effect.dType}` === "6" ? "0" : asText(effect.dType) || "0");
                if (kind.amount) {
                    let formula = `${effect.formula || ""}`;
                    let option = getAmountOption(key, formula);
                    set(`amt${getAmountList(key).key}`, option);
                    set("amount", option === "custom" ? formula : "");
                }
                set(`what${kind.what || "text"}`, asText(effect.effect) || (kind.what == undefined || kind.what === "text" ? "" : "0"));
                if (param != undefined) {
                    set(`if${kind.param || "status"}`, param);
                }
            }
            return fields;
        },
        // The spec the form holds. old: the technique being edited, if any, for its version and
        // any effects past the ones the form shows.
        fromFields = function (getField, old) {
            let spec = {format: format, name: clean(asText(getField("_name"))), version: "3.1", effects: []};
            if (old != undefined) {
                spec.version = `3.${(parseInt(`${old.version}`.split(".")[1]) || 0) + 1}`;
            }
            formColumns.forEach(function (column) {
                let value = getField(`_${column.key.toLowerCase()}`);
                if (column.text && isBlankText(column.key, value)) {
                    value = "";
                }
                spec[column.key] = column.number ? Math.max(0, parseInt(value) || 0) : clean(column.text ? value : asText(value));
            });
            // Without a skill there is no check.
            if (spec.skill === "") {
                spec.coreDefense = "";
            }
            let words = keywords.filter(keyword => getField(keyword.suffix) === "on").map(keyword => keyword.key);
            if (!isUnset(getField("_tone"))) {
                words.push(`${tonePrefix}${getField("_tone")}`);
            }
            if (old != undefined) {
                // Any the form has no field for.
                words = words.concat(getKeywords(old).filter(word => !word.startsWith(tonePrefix) && !keywords.some(keyword => keyword.key === word)));
            }
            spec.keywords = words.join("; ");
            for (let i = 1; i <= effectCount; i++) {
                let get = field => getField(`_e${i}${field}`);
                let key = get("kind");
                if (isUnset(key)) {
                    continue;
                }
                let kind = getKind(key) || {what: "text", amount: true};
                let type = key.slice(0, key.indexOf("-"));
                let subType = key.slice(key.indexOf("-") + 1);
                let dVal = kind.amount ? Math.max(0, parseInt(get("dice")) || 0) : 0;
                let what = kind.fixed || "";
                if (kind.what != undefined) {
                    what = clean(isBlankText(subType, get(`what${kind.what}`)) ? "" : get(`what${kind.what}`));
                }
                spec.effects.push({
                    defense: asText(get("when")), target: asText(get("who")), type: type === "Text" ? "" : type,
                    subType: kind.param != undefined ? `${subType}:${asText(get(`if${kind.param}`))}` : subType,
                    dVal: dVal > 0 ? `${dVal}` : "", dType: dVal > 0 ? asText(get("die")) || "6" : "",
                    formula: kind.amount && getAmountList(key) != undefined ? getAmountFormula(key, get(`amt${getAmountList(key).key}`), get("amount")) : "",
                    effect: what
                });
            }
            if (old != undefined) {
                spec.effects = spec.effects.concat(old.effects.slice(effectCount));
            }
            return spec;
        },

        // The line under its name in the list of custom techniques.
        getSummary = function (spec) {
            return [`CR ${spec.tier}`, spec.action.replace(/([a-z])([A-Z])/g, "$1 $2"), spec.skill.split(":")[0]]
                .filter(part => part !== "").join(" - ");
        },
        getNote = function (spec) {
            return spec.isOld ? "Made under older rules. Check its numbers." : "0";
        };

    return {
        Source: source,
        EffectCount: effectCount,
        Groups: groups,
        GetKindInGroup: getKindInGroup,
        Times: times,
        Difficulties: difficulties,
        Keywords: keywords,
        AmountLists: amountLists,
        Build: build,
        Parse: parse,
        Copy: copy,
        Find: find,
        GetTechniques: getTechniques,
        GetFreeName: getFreeName,
        GetError: getError,
        GetVariable: getVariable,
        GetFieldSuffixes: getFieldSuffixes,
        ToFields: toFields,
        FromFields: fromFields,
        GetSummary: getSummary,
        GetNote: getNote
    };
}());
