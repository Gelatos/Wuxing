class BaseFilteredDefinitions {
    constructor(baseDefinitionName) {
        this.baseDefinition = WuxDef.Get(baseDefinitionName);
        this.definitionDatabase = {};
        this.initializeDatabase();
    }

    initializeDatabase() {}
    
    getKeys() {
        return Object.keys(this.definitionDatabase);
    }
    getDefinitions(key) {
        if (this.definitionDatabase[key] == undefined) {
            return [];
        }
        return this.definitionDatabase[key];
    }
    getAllDefinitions() {
        let definitions = [];
        let keys = this.getKeys();
        for (let i = 0; i < keys.length; i++) {
            let key = keys[i];
            definitions = definitions.concat(this.definitionDatabase[key]);
        }
        return definitions;
    }

    getCompoundVariable (attributeDefinition, suffix) {
        if (this.baseDefinition == undefined) {
            return attributeDefinition.getVariable(suffix);
        }
        return this.baseDefinition.getVariable(`-${attributeDefinition.getVariable(suffix)}`);
    }
    getCompoundAttribute (attributeDefinition, suffix) {
        if (this.baseDefinition == undefined) {
            return attributeDefinition.getVariable(suffix);
        }
        return this.baseDefinition.getAttribute(`-${attributeDefinition.getVariable(suffix)}`);
    }

    getVariables(key, suffix) {
        let output = [];
        this.getDefinitions(key).forEach(definition => {
            output.push(this.getCompoundVariable(definition, suffix));
        });
        return output;
    }
    getAllVariables(suffix) {
        let output = [];
        this.getAllDefinitions().forEach(definition => {
            output.push(this.getCompoundVariable(definition, suffix));
        });
        return output;
    }
    getAttributes(key, suffix) {
        let output = [];
        this.getDefinitions(key).forEach(definition => {
            output.push(this.getCompoundAttribute(definition, suffix));
        });
        return output;
    }
}

class TechniqueFilterDefinitions extends BaseFilteredDefinitions{
    constructor(baseDefinitionName) {
        super(baseDefinitionName);
    }

    initializeDatabase() {
        this.definitionDatabase = {};
        let baseGroupFilters = WuxDef.Filter([
            new DatabaseFilterData("group", "TechFilterType"),
            new DatabaseFilterData("subGroup", "BaseGroup")]);
        for (let i = 0; i < baseGroupFilters.length; i++) {
            this.definitionDatabase[baseGroupFilters[i].name] = WuxDef.Filter([
                new DatabaseFilterData("group", "TechFilterType"),
                new DatabaseFilterData("subGroup", baseGroupFilters[i].getTitle())]);
        }
        this.definitionDatabase["TechFilterType_CombatKeywords"] = WuxDef.Filter([
            new DatabaseFilterData("group", "Trait"),
            new DatabaseFilterData("subGroup", "Combat Keyword")
        ]);
        this.definitionDatabase["TechFilterType_SocialKeywords"] = WuxDef.Filter([
            new DatabaseFilterData("group", "Trait"),
            new DatabaseFilterData("subGroup", "Social Keyword")
        ]);
        this.definitionDatabase["TechFilterType_SupportKeywords"] = WuxDef.Filter([
            new DatabaseFilterData("group", "Trait"),
            new DatabaseFilterData("subGroup", "Support Keyword")
        ]);
        this.definitionDatabase["TechFilterType_UtilityKeywords"] = WuxDef.Filter([
            new DatabaseFilterData("group", "Trait"),
            new DatabaseFilterData("subGroup", "Utility Keyword")
        ]);
        this.definitionDatabase["TechFilterType_Defense"] = WuxDef.Filter(
            new DatabaseFilterData("group", ["Defense", "Sense"]));
        this.definitionDatabase["TechFilterType_DamageType"] = WuxDef.Filter(
            new DatabaseFilterData("group", "DamageType"));

        let statusDefinitions = WuxDef.Filter(
            new DatabaseFilterData("group", "Status"));
        statusDefinitions = statusDefinitions.filter(item => item.canBeFiltered);
        this.definitionDatabase["TechFilterType_StatusGood"] = statusDefinitions.filter(item => item.isBeneficial);
        this.definitionDatabase["TechFilterType_StatusBad"] = statusDefinitions.filter(item => !item.isBeneficial);

        this.definitionDatabase["TechFilterType_WeaponKeywords"] = WuxDef.Filter([
            new DatabaseFilterData("group", "Trait"),
            new DatabaseFilterData("subGroup", ["Martial Trait", "Aim Trait"])
        ]);
        // Only offer skills that at least one technique actually uses as its skill field -
        // any other Skill definition can never match a WuxTechs filter, so it's a dead checkbox.
        let filterableSkillTitles = WuxTechs.GetSortedGroupKeys("skill");
        let isFilterableSkill = skill => filterableSkillTitles.includes(skill.title);
        this.definitionDatabase["TechFilterType_AthleticSkills"] = WuxDef.Filter([
            new DatabaseFilterData("group", "Skill"),
            new DatabaseFilterData("subGroup", ["Athletics"])
        ]).filter(isFilterableSkill);
        this.definitionDatabase["TechFilterType_MagicSkills"] = WuxDef.Filter([
            new DatabaseFilterData("group", "Skill"),
            new DatabaseFilterData("subGroup", ["Magic"])
        ]).filter(isFilterableSkill);
        this.definitionDatabase["TechFilterType_SocialSkills"] = WuxDef.Filter([
            new DatabaseFilterData("group", "Skill"),
            new DatabaseFilterData("subGroup", ["Persuade", "Cunning"])
        ]).filter(isFilterableSkill);
        this.definitionDatabase["TechFilterType_WorldSkills"] = WuxDef.Filter([
            new DatabaseFilterData("group", "Skill"),
            new DatabaseFilterData("subGroup", ["Perception", "Device", "Craft"])
        ]).filter(isFilterableSkill);
        
    }
}

class EquipmentFilterDefinitions extends BaseFilteredDefinitions{
    constructor(baseDefinitionName) {
        super(baseDefinitionName);
    }

    initializeDatabase() {
        this.definitionDatabase = {};
        let baseGroupFilters = WuxDef.Filter([
            new DatabaseFilterData("group", "EquipmentFilterType"),
            new DatabaseFilterData("subGroup", "BaseGroup")]);
        for (let i = 0; i < baseGroupFilters.length; i++) {
            this.definitionDatabase[baseGroupFilters[i].name] = WuxDef.Filter([
                new DatabaseFilterData("group", "EquipmentFilterType"),
                new DatabaseFilterData("subGroup", baseGroupFilters[i].getTitle())]);
        }
        this.definitionDatabase["EquipFilter_WeaponKeywords"] = WuxDef.Filter([
            new DatabaseFilterData("group", "Trait"),
            new DatabaseFilterData("subGroup", ["Martial Trait", "Aim Trait"])
        ]);
        this.definitionDatabase["EquipFilter_ToolKeywords"] = WuxDef.Filter([
            new DatabaseFilterData("group", "Trait"),
            new DatabaseFilterData("subGroup", "Tool Trait")
        ]);

    }
}

// The Actions page's technique lists: one repeating section per action type, in the order
// they show. The basic actions are printed into the sheet, ahead of their section's rows. Used by the
// generator (WuxGS-Base.js, WuxGS-Backend.js) and the sheet workers (Worker-Actions.js).
var WuxTechSections = WuxTechSections || (function () {
    'use strict';

    // key: the section's action type; its repeating section is the definition
    //      "RepeatingTech" + key.
    // stages: the stage filters (Turn Start, Combat, Social, Off Turn, Limited) that show it.
    const sections = [
        {key: "TurnStart", stages: ["TurnStart"]},
        {key: "Swift", stages: ["Combat"]},
        {key: "Aside", stages: ["Social"]},
        {key: "Tempo", stages: ["Combat", "Social", "OffTurn"]},
        {key: "Quick", stages: ["Combat"]},
        {key: "Full", stages: ["Combat"]},
        {key: "Social", stages: ["Social"]},
        {key: "Reaction", stages: ["OffTurn"]},
        {key: "Passive", stages: ["TurnStart", "Combat", "Social", "OffTurn"]},
        {key: "Boost", stages: []},
        {key: "Brief", stages: ["Limited"]},
        {key: "Short", stages: ["Limited"]},
        {key: "Long", stages: ["Limited"]},
        {key: "Other", stages: []}
    ];
    const actionAliases = {RoundStart: "TurnStart"};

    // The filter buttons, which are also the values stored for the chosen filter. They
    // are applied entirely by the stylesheet (WCSS-Footer.css, "Technique sections"),
    // so a new or renamed filter needs its rule there too.
    const filterNames = ["All", "Turn Start", "Combat", "Social", "Off Turn", "Limited", "Job", "Styles", "Perks", "Gear"];

    const getKey = function (action) {
            let key = actionAliases[action] || action;
            return sections.some(section => section.key === key) ? key : "Other";
        },
        getSection = function (action) {
            let key = getKey(action);
            return sections.find(section => section.key === key);
        },
        getRepeaterId = function (action) {
            return `RepeatingTech${getKey(action)}`;
        },
        getRepeaterIds = function () {
            return sections.map(section => getRepeaterId(section.key));
        },
        // The classes the stage filters pick a section by.
        getStageClasses = function (action) {
            return getSection(action).stages.map(stage => `wuxTechStage${stage}`).join(" ");
        },

        // The basic actions in the order they show: by action type, then name.
        getBasicTechniques = function () {
            let keys = sections.map(section => section.key);
            return WuxTechs.Filter(new DatabaseFilterData("style", "Basic")).sort((a, b) =>
                keys.indexOf(getKey(a.action)) - keys.indexOf(getKey(b.action)) || a.name.localeCompare(b.name));
        },
        // A basic action's own attribute: "_techrank", "_techrankup", "_techrankdown",
        // "_techcanrankup", "_techshown", "_techunusable" (why it can't be used, or "0") or "_techeffects" (its effects are collapsed).
        getBasicVariable = function (technique, suffix) {
            return technique.createDefinition(WuxDef.Get("Technique")).getVariable(suffix);
        },
        isRankable = function (technique) {
            return Object.keys(technique.enhancementEffects).length > 0;
        },
        // Whether only some characters can use it, so its card waits for the worker to show it.
        isRestricted = function (technique) {
            return technique.affinity !== "" || technique.tier > 1 || (technique.itemTraits != undefined && technique.itemTraits !== "");
        },
        // The highest value among a group of skills ("Any Persuade"), written by the worker
        // for the basic actions that check one.
        getGroupCheckVariable = function (groupName) {
            return WuxDef.GetVariable("Action_BasicTechniques", `_any${groupName.toLowerCase().replace(/[^a-z]/g, "")}`);
        },
        getBasicGroupChecks = function () {
            let groups = getBasicTechniques().map(technique => technique.skill.split(":"))
                .filter(skillData => skillData.length > 1 && skillData[1] === "group")
                .map(skillData => skillData[0].trim());
            return [...new Set(groups)];
        },
        // Whether a section's basic actions are folded away: "on" = folded.
        getBasicFoldVariable = function (action) {
            return WuxDef.GetVariable("Action_BasicTechniques", `_${getKey(action).toLowerCase()}${WuxDef._expand}`);
        },
        // The same for every section that has basic actions.
        getBasicFoldVariables = function () {
            return [...new Set(getBasicTechniques().map(technique => getBasicFoldVariable(technique.action)))];
        },
        // The buttons that unfold or fold them all.
        getBasicFoldButtonVariable = function (isShowing) {
            return WuxDef.GetVariable("Action_BasicTechniques", isShowing ? "_showall" : "_hideall");
        },
        // Whether it is the character's turn, set by the API (setSheetTurn, WAPI-Combat.js): the
        // filter the Next Step button opens ("Combat" or "Social"), or "0".
        getTurnVariable = function () {
            return WuxDef.GetVariable("Action_EndTurn", "_turn");
        },
        // Whose sheet a basic action's roll names (setTechniqueUseRollTemplate's sheetname).
        getSheetNameVariable = function () {
            return WuxDef.GetVariable("Action_BasicTechniques", "_sheetname");
        };

    return {
        Sections: sections,
        FilterNames: filterNames,
        GetRepeaterId: getRepeaterId,
        GetRepeaterIds: getRepeaterIds,
        GetStageClasses: getStageClasses,
        GetBasicTechniques: getBasicTechniques,
        GetBasicVariable: getBasicVariable,
        IsRankable: isRankable,
        IsRestricted: isRestricted,
        GetGroupCheckVariable: getGroupCheckVariable,
        GetBasicGroupChecks: getBasicGroupChecks,
        GetBasicFoldVariable: getBasicFoldVariable,
        GetBasicFoldVariables: getBasicFoldVariables,
        GetBasicFoldButtonVariable: getBasicFoldButtonVariable,
        GetTurnVariable: getTurnVariable,
        GetSheetNameVariable: getSheetNameVariable
    };
}());
