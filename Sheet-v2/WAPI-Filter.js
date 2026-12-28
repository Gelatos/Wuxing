// The Actions page's technique lists: one repeating section per action type, in the order
// they show. The basic actions are printed into the sheet, ahead of their section's rows. Used by the
// generator (WuxGS-Base.js, WuxGS-Backend.js), the sheet workers (Worker-Actions.js) and the
// API (WAPI-Combat.js).
var WuxTechSections = WuxTechSections || (function () {
    'use strict';

    // key: the section's action type; its repeating section is the definition
    //      "RepeatingTech" + key.
    // stages: the stage filters (Round Start, Turn Start, Combat, Social, Off Turn, Limited) that show it.
    // actionPoints: what the action costs of the 2 action points in a turn; left out for
    //      action types that don't use them.
    const sections = [
        {key: "RoundStart", stages: ["RoundStart"]},
        {key: "Reaction", stages: ["OffTurn"]},
        {key: "TurnStart", stages: ["TurnStart"]},
        {key: "Swift", stages: ["Combat"], actionPoints: 0},
        {key: "Aside", stages: ["Social"], actionPoints: 0},
        {key: "Tempo", stages: ["Combat", "Social", "OffTurn"], actionPoints: 1},
        {key: "Quick", stages: ["Combat"], actionPoints: 1},
        {key: "Full", stages: ["Combat"], actionPoints: 2},
        {key: "Social", stages: ["Social"], actionPoints: 2},
        {key: "Passive", stages: ["RoundStart", "TurnStart", "Combat", "Social", "OffTurn"]},
        {key: "Boost", stages: []},
        {key: "Brief", stages: ["Limited"]},
        {key: "Short", stages: ["Limited"]},
        {key: "Long", stages: ["Limited"]},
        {key: "Other", stages: []}
    ];

    // The filter buttons, which are also the values stored for the chosen filter. They
    // are applied entirely by the stylesheet (WCSS-Footer.css, "Technique sections"),
    // so a new or renamed filter needs its rule there too.
    const filterNames = ["All", "Round Start", "Turn Start", "Combat", "Social", "Off Turn", "Limited", "Job", "Styles", "Perks", "Gear"];

    // Basic techniques that the Actions page explains as rules of the turn instead of showing a
    // card (buildCallAssist and buildFreeMove, WuxGS-Base.js).
    const ruleTechniques = ["Call Assist", "Free Move"];

    // The filters with a dropdown of what the character has learned (buildPickFilter,
    // WuxGS-Base.js; syncPickFilter, Worker-Actions.js). Everything learned has a slot, the
    // filter's letter and a number up to pickFilterCount, for as long as it is learned, and the
    // flags of its techniques' rows name it. The stylesheet has a rule for each slot
    // (WCSS-Footer.css, "The chosen style or job").
    const pickFilters = [
        {filterName: "Styles", definitionName: "Action_StyleFilter", slot: "s", flagClass: "wuxTechStyle-flag"},
        {filterName: "Job", definitionName: "Action_JobFilter", slot: "j", flagClass: "wuxTechJob-flag"}
    ];
    const pickFilterCount = 40;

    const getKey = function (action) {
            return sections.some(section => section.key === action) ? action : "Other";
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

        // The basic actions with cards, in the order they show: by action type, then name.
        getBasicTechniques = function () {
            let keys = sections.map(section => section.key);
            return WuxTechs.Filter(new DatabaseFilterData("style", "Basic")).filter(technique => !ruleTechniques.includes(technique.name)).sort((a, b) =>
                keys.indexOf(getKey(a.action)) - keys.indexOf(getKey(b.action)) || a.name.localeCompare(b.name));
        },
        // A basic action's own attribute: "_techshown", "_techunusable" (why it can't be used, or "0")
        // or "_techeffects" (its effects are collapsed).
        getBasicVariable = function (technique, suffix) {
            return technique.createDefinition(WuxDef.Get("Technique")).getVariable(suffix);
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
        // Whether the character still has round upkeep, set by the API (setSheetUpkeep,
        // WAPI-Combat.js): "1" or "0".
        getUpkeepVariable = function () {
            return WuxDef.GetVariable("Action_FinishUpkeep", "_pending");
        },
        // Whether the character's turn started with them Injured, set by the API
        // (setSheetInjured, WAPI-Combat.js): "1" or "0".
        getInjuredVariable = function () {
            return WuxDef.GetVariable("Action_FreeMove", "_injured");
        },
        // One of the pickFilters' attributes. suffix: left out, the chosen one's slot, or "0"
        // for All; "_title", what the closed dropdown says; "_open"; "_slots", the slot of each
        // learned style or job; "_name<n>", the title of the nth one listed, or "0"; "_pick<n>",
        // its button, 0 being All.
        getPickVariable = function (pickFilter, suffix) {
            return WuxDef.GetVariable(pickFilter.definitionName, suffix);
        },
        // The Focus Effects area (buildFocusEffects, WuxGS-Base.js), which the API alone fills
        // (FocusEffects, WAPI-Combat.js). suffix: left out, how many there are; "_name<n>", the
        // nth technique, or "0"; "_use<n>", its Use roll; "_type<n>", its action type's title;
        // "_note<n>", the technique that makes the nth free this round, or "0"; "_limit", how many
        // may be in focus; "_cost", the Qi to keep them all up; "_can<n>", the technique
        // that would let the nth be maintained for free, or "0"; "_offers", what this round's Geo
        // Focus and the like allow, as "Transmute:Geo Focus,..."; "_free", the one chosen, as
        // "Mire:Geo Focus".
        getFocusVariable = function (suffix) {
            return WuxDef.GetVariable("Action_FocusEffects", suffix);
        },
        // The Push Through area (buildPushThrough, WuxGS-Base.js), which the API alone fills
        // (Wounds, WAPI-Combat.js). suffix: left out, how many Wounds can still be pushed through
        // this conflict; "_ready", whether one can be right now, "1" or "0".
        getPushVariable = function (suffix) {
            return WuxDef.GetVariable("Action_PushThrough", suffix);
        },
        // The Swift and Aside techniques that give their user Qi for free, which the Actions page
        // also lists above the others (buildQiActions, WuxGS-Base.js).
        isQiAction = function (technique) {
            if (!["Swift", "Aside"].includes(technique.action) || technique.getQi() > 0) {
                return false;
            }
            let givesQi = false;
            technique.getEffects().iterate(function (effect) {
                givesQi = givesQi || (effect.type === "Qi" && effect.target === "Self");
            });
            return givesQi;
        },
        // That list, filled by the worker (syncQiActions, Worker-Actions.js). suffix: "_swift" and
        // "_aside", whether there are any, "1" or "0"; "_name<n>", the nth technique, or "0";
        // "_type<n>", its action type; "_need<n>", its condition, or "0"; "_effect<n>", what else it
        // does, or "0"; "_use<n>", its Use roll; "_used<n>", whether its uses for the turn or round
        // are spent, "1" or "0", which the API sets (QiActions, WAPI-Combat.js).
        getQiVariable = function (suffix) {
            return WuxDef.GetVariable("Action_QiActions", suffix);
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
        IsRestricted: isRestricted,
        GetGroupCheckVariable: getGroupCheckVariable,
        GetBasicGroupChecks: getBasicGroupChecks,
        GetBasicFoldVariable: getBasicFoldVariable,
        GetBasicFoldVariables: getBasicFoldVariables,
        GetBasicFoldButtonVariable: getBasicFoldButtonVariable,
        GetTurnVariable: getTurnVariable,
        GetUpkeepVariable: getUpkeepVariable,
        GetInjuredVariable: getInjuredVariable,
        GetPickVariable: getPickVariable,
        GetFocusVariable: getFocusVariable,
        FocusEffectCount: 8,
        GetPushVariable: getPushVariable,
        MaxWounds: 3,
        IsQiAction: isQiAction,
        GetQiVariable: getQiVariable,
        QiActionCount: 6,
        PickFilters: pickFilters,
        PickFilterCount: pickFilterCount,
        PickFilterAll: "All",
        GetSheetNameVariable: getSheetNameVariable
    };
}());
