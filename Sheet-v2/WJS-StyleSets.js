// Shared by the sheet worker and the sheet generator (build/manifest.mjs lists it in
// both), so the Styles page is built from the same style-to-skill mapping the worker
// uses to check what a character can learn.
// Styles as the learned unit: each style is a TechAutoFilter definition (not a
// BaseGroup category) whose Description holds its technique rule, for example
// "group:Style_PreciseBlade". Learning a style grants every technique its rule
// matches. The style catalog's own buttons (openStyleFilterTechniqueInspection,
// Worker-InspectPopup.js) parse the same rules with ParseRules.
var WuxStyleSets = WuxStyleSets || (function () {
    'use strict';

    let styleCache = undefined;
    let techniqueToStyle = undefined;
    let skillGroupCache = undefined;
    let styleSkillCache = undefined;
    let stylesBySkill = undefined;
    let perkStyleKeys = undefined;
    // The skill groups whose skills hold styles, and the name General styles go under.
    const STYLE_SKILL_SECTIONS = ["ActiveSkills", "SocialSkills"];
    const GENERAL_STYLE_SKILL = "General";
    // The style popup's Learned tab, in place of a skill title (Worker-InspectPopup.js).
    const LEARNED_STYLES_TAB = "Learned";

    const
        // "key:value1, value2; key2:value3" on the first line: "," ORs values of
        // one rule, ";" ANDs rules together. Keys are WuxTechs filter properties.
        // Later lines are the style's description (getStyleDescription).
        parseRules = function (description) {
            let filters = [];
            if (description == undefined || description === "") {
                return filters;
            }
            let rules = description.split("\n")[0].split(";");
            for (let rule of rules) {
                rule = rule.trim();
                if (rule === "") continue;
                let colonIndex = rule.indexOf(":");
                if (colonIndex === -1) continue;
                let key = rule.substring(0, colonIndex).trim();
                let values = rule.substring(colonIndex + 1).split(",").map(v => v.trim()).filter(v => v !== "");
                if (values.length === 0) continue;
                filters.push(new DatabaseFilterData(key, values.length === 1 ? values[0] : values));
            }
            return filters;
        },

        // The weapon a style's techniques use (the first weapon ItemTrait among
        // them), as its trait title, or "" for an unarmed or magic style.
        getWeapon = function (key) {
            let traits = ["LightBlade", "HeavyBlade", "Hammer", "Polearm", "Whip", "Bow", "Handgun", "Longshot", "ThrownBlade"].map(name => `Trait_${name}`);
            for (let technique of getAllTechniques(key)) {
                let found = (technique.itemTraits || "").split(";").map(part => part.trim()).find(part => traits.includes(part));
                if (found != undefined) return WuxDef.GetTitle(found);
            }
            return "";
        },

        // A style's player-facing description: its Description after the rules line.
        getStyleDescription = function (description) {
            if (description == undefined) return "";
            return description.split("\n").slice(1).join(" ").trim();
        },

        // A style's techniques: every matched one that belongs to a style.
        findTechniques = function (filters) {
            return WuxTechs.Filter([...filters, new DatabaseFilterData("style", "Style")])
                .filter(technique => technique != undefined && technique.techSet == "Style");
        },

        // Style keys (or anything with one, through getKey) in list order: categories in data
        // order, then weapon type, then the level of the style's lowest technique, then title.
        sortStyles = function (items, getKey) {
            loadStyles();
            let order = [...styleCache.keys()];
            let rank = item => order.indexOf(getKey == undefined ? item : getKey(item));
            return [...items].sort((a, b) => rank(a) - rank(b));
        },

        // Puts styleCache in list order. Weapon types keep the order they first appear in.
        sortStyleCache = function () {
            let categories = [], weapons = [];
            let place = (list, value) => {
                if (!list.includes(value)) list.push(value);
                return list.indexOf(value);
            };
            let entries = [...styleCache.values()].map(style => {
                let tiers = getAllTechniques(style.key).map(technique => parseInt(technique.tier)).filter(tier => !isNaN(tier));
                return {
                    style: style,
                    category: place(categories, style.category),
                    weapon: place(weapons, getWeapon(style.key)),
                    tier: tiers.length > 0 ? Math.min(...tiers) : 0
                };
            });
            entries.sort((a, b) => a.category - b.category || a.weapon - b.weapon || a.tier - b.tier
                || (a.style.title < b.style.title ? -1 : a.style.title > b.style.title ? 1 : 0));
            styleCache = new Map(entries.map(entry => [entry.style.key, entry.style]));
        },

        loadStyles = function () {
            if (styleCache != undefined) {
                return;
            }
            styleCache = new Map();
            techniqueToStyle = new Map();
            let definitions = WuxDef.Filter([new DatabaseFilterData("group", "TechAutoFilter")]);
            for (let definition of definitions) {
                if (definition.subGroup === "BaseGroup") continue;
                let filters = parseRules(definition.getDescription());
                if (filters.length === 0) continue;
                let techniqueNames = [...new Set(findTechniques(filters).map(technique => technique.name))];

                let style = {
                    key: definition.name,
                    title: definition.getTitle(),
                    category: definition.subGroup,
                    description: getStyleDescription(definition.getDescription()),
                    filters: filters,
                    techniqueNames: techniqueNames
                };
                styleCache.set(style.key, style);
                techniqueNames.forEach(function (name) {
                    if (!techniqueToStyle.has(name)) techniqueToStyle.set(name, style.key);
                });
            }
            sortStyleCache();
        },

        getAll = function () {
            loadStyles();
            return [...styleCache.values()];
        },

        get = function (key) {
            loadStyles();
            return styleCache.get(key);
        },

        // Styles only an Awakening perk grants (a perk's Style): never listed on the
        // Styles page or in the style catalog, and never bought with style points.
        isPerkStyle = function (key) {
            if (perkStyleKeys == undefined) {
                loadStyles();
                perkStyleKeys = new Set();
                if (typeof WuxPerks !== "undefined") {
                    WuxPerks.Iterate(function (perk) {
                        if (perk.style == undefined || perk.style === "") return;
                        let match = [...styleCache.values()].find(entry => entry.title === perk.style);
                        if (match != undefined) perkStyleKeys.add(match.key);
                    });
                }
            }
            return perkStyleKeys.has(key);
        },

        // A style's key from its title (an Awakening perk's Style), or undefined.
        getKeyByTitle = function (title) {
            loadStyles();
            let style = [...styleCache.values()].find(entry => entry.title === title);
            return style != undefined ? style.key : undefined;
        },

        isStyleKey = function (name) {
            loadStyles();
            return styleCache.has(name);
        },

        // The style that grants a technique, or undefined.
        getKeyForTechnique = function (techniqueName) {
            loadStyles();
            return techniqueToStyle.get(techniqueName);
        },

        // A name from the style catalog's selection: a style key, or a technique
        // name standing in for its style.
        resolveKey = function (name) {
            return isStyleKey(name) ? name : getKeyForTechnique(name);
        },

        getAllTechniques = function (key) {
            let style = get(key);
            return style == undefined ? [] : style.techniqueNames.map(name => WuxTechs.Get(name)).filter(technique => technique != undefined);
        },

        // Whether any of a style's techniques need no magic at all: no affinity, no Will cost
        // (the technique data's Is Magic column) and not made with a Magic skill.
        hasNonMagicTechnique = function (key) {
            let magicSkills = WuxDef.Filter([new DatabaseFilterData("group", "Skill"), new DatabaseFilterData("subGroup", "Magic")])
                .map(definition => definition.getTitle());
            return getAllTechniques(key).some(technique => (technique.affinity || "").trim() === ""
                && !(parseInt(technique.willPower) > 0) && !magicSkills.includes((technique.skill || "").trim()));
        },

        // The text a learned style's row and the catalog's Selected sidebar show
        // under its name: its category, then one technique per line.
        describe = function (key) {
            let style = get(key);
            if (style == undefined) {
                return "";
            }
            let lines = [style.category];
            getAllTechniques(key).forEach(function (technique) {
                let level = Format.GetLevelPrerequisites(technique.tier);
                let affinity = technique.affinity !== "" ? ` · ${technique.affinity.split(";").map(s => s.trim()).join("/")}` : "";
                lines.push(`${technique.name} (Level ${level > 0 ? level : 1}${affinity})`);
            });
            return lines.join("\n");
        }
        ,

        // The skills a style sorts under on the Styles page: the Active and Social
        // skills (the SkillGroup definitions under ActiveSkills and SocialSkills)
        // that any of its techniques use. A style none of them use (no skill, or
        // only a World skill such as Resonance) is a General style.
        // getSkillGroups lists those skill groups in page order, each with its
        // skills: [{group: definition, skills: [definition, ...]}, ...].
        getSkillGroups = function () {
            if (skillGroupCache != undefined) {
                return skillGroupCache;
            }
            let skillDefinitions = WuxDef.Filter([new DatabaseFilterData("group", "Skill")]);
            skillGroupCache = [];
            STYLE_SKILL_SECTIONS.forEach(function (sectionName) {
                WuxDef.Filter([new DatabaseFilterData("group", "SkillGroup"), new DatabaseFilterData("subGroup", sectionName)]).forEach(function (groupDefinition) {
                    let skills = [];
                    skillDefinitions.forEach(function (skillDefinition) {
                        if (skillDefinition.subGroup === groupDefinition.getTitle() && !skills.some(skill => skill.getTitle() === skillDefinition.getTitle())) {
                            skills.push(skillDefinition);
                        }
                    });
                    if (skills.length > 0) {
                        skillGroupCache.push({group: groupDefinition, skills: skills});
                    }
                });
            });
            return skillGroupCache;
        },

        getStyleSkillDefinitions = function () {
            return getSkillGroups().flatMap(entry => entry.skills);
        },

        loadSkills = function () {
            if (styleSkillCache != undefined) {
                return;
            }
            loadStyles();
            let skillTitles = getStyleSkillDefinitions().map(definition => definition.getTitle());
            styleSkillCache = new Map();
            stylesBySkill = new Map();
            skillTitles.concat([GENERAL_STYLE_SKILL]).forEach(title => stylesBySkill.set(title, []));
            styleCache.forEach(function (style, key) {
                let used = new Set();
                getAllTechniques(key).forEach(function (technique) {
                    let skill = technique.skill != undefined ? technique.skill.trim() : "";
                    if (skill !== "") used.add(skill);
                });
                let skills = skillTitles.filter(title => used.has(title));
                styleSkillCache.set(key, skills);
                if (isPerkStyle(key)) return;
                (skills.length > 0 ? skills : [GENERAL_STYLE_SKILL]).forEach(title => stylesBySkill.get(title).push(key));
            });
        },

        // The skill titles a style sorts under, in page order ([] for a General style).
        getSkills = function (key) {
            loadSkills();
            return styleSkillCache.has(key) ? styleSkillCache.get(key) : [];
        },

        // The style keys under a skill title (or GENERAL_STYLE_SKILL), in list order (sortStyleCache).
        getStylesForSkill = function (skillTitle) {
            loadSkills();
            return stylesBySkill.has(skillTitle) ? stylesBySkill.get(skillTitle) : [];
        },

        // Whether a character with these skill titles taken can learn the style: a
        // General style always, any other once one of its skills is taken.
        canLearn = function (key, takenSkillTitles) {
            let skills = getSkills(key);
            return skills.length === 0 || skills.some(title => takenSkillTitles.has(title));
        }
        ;

    return {
        ParseRules: parseRules,
        GetAll: getAll,
        Sort: sortStyles,
        GetWeapon: getWeapon,
        Get: get,
        IsStyleKey: isStyleKey,
        GetKeyByTitle: getKeyByTitle,
        IsPerkStyle: isPerkStyle,
        GetKeyForTechnique: getKeyForTechnique,
        ResolveKey: resolveKey,
        GetAllTechniques: getAllTechniques,
        HasNonMagicTechnique: hasNonMagicTechnique,
        Describe: describe,
        GetSkillGroups: getSkillGroups,
        GetStyleSkillDefinitions: getStyleSkillDefinitions,
        GetSkills: getSkills,
        GetStylesForSkill: getStylesForSkill,
        CanLearn: canLearn,
        General: GENERAL_STYLE_SKILL,
        Learned: LEARNED_STYLES_TAB
    };
}());

// The Change Job popup (printJobSwapOverlay, WuxGS-Base.js; WuxWorkerJobs.OpenJobSwap): the stats
// it compares and where it keeps them. These are the stats a job's Boost techniques raise.
var WuxJobSwap = WuxJobSwap || (function () {
    'use strict';

    const groups = [
        {titleName: "Title_DerivedSurvival", stats: ["HP", "WILL", "Cmb_HV"]},
        {titleName: "Title_DerivedMovement", stats: ["StartQi", "Cmb_Mv", "Cmb_MvDash"]},
        {titleName: "Defense", stats: ["Def_Brace", "Def_Warding", "Def_Evasion", "Def_Resolve", "Def_Logic", "Def_Insight", "Cmb_PsycheResist"]}
    ];

    var
        // part: "old", "new", "diff" ("+4") or "dir" ("up", "down", or "0" for no change).
        getStatSuffix = function (statName, part) {
            return `_${statName.toLowerCase().replace("_", "")}${part}`;
        },
        getStats = function () {
            return groups.flatMap(group => group.stats);
        },
        // The attribute holding the stat: a resource (HP, Will) is compared by its max.
        getStatVariable = function (statName) {
            let definition = WuxDef.Get(statName);
            return definition.isResource ? definition.getVariable(WuxDef._max) : definition.getVariable();
        };

    return {
        Groups: groups,
        GetStatSuffix: getStatSuffix,
        GetStats: getStats,
        GetStatVariable: getStatVariable
    };
}());
