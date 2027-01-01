// Concatenation order for each output file. Paths are relative to the repo root.
// Every output is an exact byte-for-byte concatenation of its parts, in this order.

const S = (f) => `Sheet-v2/${f}`;
const G = (f) => `Generator/${f}`;

export const OUTPUT_DIR = "Sheet-v2/Character Sheet";

export const outputs = {
    "Wux2Sheet.html": [
        S("WCS-Sheet.html"),
        S("orcsAsync.js"),
        S("WJS-Loader.js"),
        S("WAPI-Database.js"),
        S("WAPI-Filter.js"),
        S("WAPI-CustomTechs.js"),
        S("WAPI-Messages.js"),
        S("WAPI-Definitions.js"),
        S("WJS-Service.js"),
        S("Worker-General.js"),
        S("Worker-Jobs.js"),
        S("WJS-StyleSets.js"),
        S("WJS-GearSets.js"),
        S("WJS-Crafting.js"),
        S("Worker-Styles.js"),
        S("Worker-Gear.js"),
        S("Worker-Actions.js"),
        S("Worker-Chat.js"),
        S("Worker-Skills.js"),
        S("Worker-Manual.js"),
        S("Worker-InspectPopup.js"),
        S("WJS-Advancement.js"),
        S("WJS-TechDef.js"),
        S("WCS-SWEnd.html"),
        S("WCS-RollTemplates.html"),
    ],
    "Wux2API.js": [
        S("WAPI-Service.js"),
        S("WAPI-Filter.js"),
        S("WAPI-CustomTechs.js"),
        S("WAPI-Combat.js"),
        S("WAPI-Messages.js"),
        S("WAPI-Target.js"),
        S("WAPI-Adventure.js"),
        S("WAPI-Database.js"),
        S("WJS-Crafting.js"),
        S("WJS-ActiveEffects.js"),
        S("WAPI-Definitions.js"),
        S("WJS-TechDef.js"),
    ],
    "Wux2Styles.css": [
        S("WCSS-Base.css"),
        S("WCSS-Content.css"),
        S("WCSS-Specialized.css"),
        S("WCSS-GMTools.css"),
        S("WCSS-RollTemplates.css"),
        S("WCSS-Footer.css"),
        S("WCSS-Lacquer.css"),
        S("WCSS-LacquerChat.css"),
    ],
};

// The sheet generator, in load order: two shared libraries from the sheet, then the generator.
// build/generate.mjs and build/assess.mjs load these (they're not part of any output file).
export const GENERATOR_FILES = [
    S("WAPI-Database.js"),
    S("WAPI-Filter.js"),
    S("WAPI-CustomTechs.js"),
    G("DataFormatter.js"),
    G("WuxGS-TechniqueAssessment.js"),
    G("WuxGS-MainSheet.js"),
    G("WuxGS-Base.js"),
    G("WuxGS-Backend.js"),
    G("WuxGS-Advancement.js"),
    G("WuxGS-FeatureDisplayBuilder.js"),
    G("WuxGS-CharacterDetailsBuilder.js"),
    G("WuxGS-JobDisplayBuilder.js"),
    S("WJS-StyleSets.js"),
    S("WJS-GearSets.js"),
    S("WJS-Crafting.js"),
    S("WJS-ActiveEffects.js"),
];
