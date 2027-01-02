// noinspection SpellCheckingInspection

class TargetData {
    constructor(data) {
        this.baseConstructor(data);
    }

    baseConstructor(data) {
        this.createEmpty();
        if (data != undefined) {
            let dataType = data.type;
            if (dataType == undefined) {
                dataType = data.get("_type");
            }
            if (dataType != undefined) {
                if (dataType == "api") {
                    this.importMessage(data);
                }
                if (dataType == "graphic") {
                    this.importTokenData(data);
                }
            } else if (data.charId != undefined) {
                this.importJSON(data);
            }
        }
    }

    createEmpty() {
        this.charId = "";
        this.charName = "";
        this.tokenId = "";
        this.displayName = "";
        this.owner = "";
        this.teamIndex = 0;
    }

    importJSON(json) {
        this.charId = json.charId;
        this.charName = json.charName;
        this.tokenId = json.tokenId;
        this.displayName = json.displayName;
        this.owner = json.owner;
        this.teamIndex = json.teamIndex;
    }

    importMessage(msg) {
        if (msg.selected && msg.selected.length > 0) {
            this.importTokenData(TokenReference.GetToken(msg.selected[0]._id));
        }
    }

    importTokenData(token) {
        if (token == undefined) {
            Debug.LogError(`[TargetData] No token exists.`);
            return;
        }

        this.charId = token.get('represents');
        if (this.charId == undefined || this.charId == "") {
            Debug.LogError(`[TargetData] (${token.name}) has no representative character.`);
            return;
        }
        this.tokenId = token.get("_id");
        this.displayName = token.get("name");

        let character = getObj('character', this.charId);
        this.charName = character.get("name");
        this.setOwner(character);
        this.setCharacterData();
    }

    findCharacterByName(characterName) {
        let characters = findObjs({
            _type: 'character',
            name: characterName
        }, {caseInsensitive: true});
        if (characters.length > 0) {
            return characters[0];
        }

        characters = findObjs({_type: 'character'});
        characters.forEach(function (chr) {
            if (chr.get('name') == characterName) {
                return chr;
            }
        });
        return undefined;
    }

    importCharacterByName(characterName) {
        let character = this.findCharacterByName(characterName);
        if (character == undefined) {
            Debug.LogError(`[importCharacterByName] Error. Character ${characterName} could not be found.`);
            return;
        }

        this.charId = character.get("_id");
        this.charName = character.get("name");
        this.setOwner(character);
        this.setCharacterData();
    }

    setOwner(character) {
        let ownerId = character.get("controlledby").split(",")[0];
        if (ownerId != "" && ownerId != "all") {
            let player = getObj("player", ownerId);
            if (player != undefined) {
                this.owner = player.get("_displayname");
            }
        }
    }

    setCharacterData() {
        let attributeHandler = new SandboxAttributeHandler(this.charId);
        let targetData = this;
        let displayNameVar = WuxDef.GetVariable("DisplayName");
        let fullNameVar = WuxDef.GetVariable("FullName");
        let teamIndexVar = WuxDef.GetVariable("TeamIndex");
        attributeHandler.addMod([displayNameVar, fullNameVar, teamIndexVar]);
        attributeHandler.addFinishCallback(function (attrHandler) {
            if (attrHandler.parseString(fullNameVar) != "GenericOverride") {
                targetData.displayName = attrHandler.parseString(displayNameVar);
            }
        });
        attributeHandler.run();
    }
}

// Per-resolution token note cache. Statuses, surges, vitality and team data live as JSON in each
// token's GM notes, and a single technique resolution reads that note dozens of times (every
// hasStatus/getStatusRank) and used to write it several times (every removeStatus, the queued
// status results, surge/vitality changes), each write also rebuilding the token tooltip.
//
// While a batch is open (TokenNoteCache.Run), TokenTargetData.getNoteReference hands every caller
// the same parsed TokenNoteReference per token, saveNoteReference only marks it dirty, and
// setCombatDetails only remembers that the tooltip needs rebuilding. When the batch closes, each
// changed note is written once and each tooltip rebuilt once. Entries are keyed by token id, so two
// TokenTargetData objects for the same token (a self-targeted technique) share one note.
//
// Outside a batch nothing changes: every read parses the note fresh and every save writes it.
var TokenNoteCache = TokenNoteCache || (function () {
    'use strict';

    let entries = undefined;

    const isActive = function () {
            return entries != undefined;
        },

        getEntry = function (tokenTargetData) {
            if (entries == undefined || tokenTargetData.token == undefined) {
                return undefined;
            }
            let tokenId = tokenTargetData.token.get("_id");
            if (entries[tokenId] == undefined) {
                entries[tokenId] = {
                    tokenTargetData: tokenTargetData,
                    noteReference: new TokenNoteReference(tokenTargetData.token.get("gmnotes")),
                    dirty: false,
                    tooltipHandler: undefined
                };
            }
            return entries[tokenId];
        },

        flush = function (openEntries) {
            for (let tokenId in openEntries) {
                let entry = openEntries[tokenId];
                if (entry.dirty) {
                    entry.tokenTargetData.setTokenNote(JSON.stringify(entry.noteReference));
                }
                if (entry.tooltipHandler != undefined) {
                    entry.tokenTargetData.setCombatDetails(entry.tooltipHandler, entry.noteReference);
                }
            }
        },

        // Runs callback with the cache open, then writes everything once. Nested calls just join
        // the outer batch. The batch always closes (and still saves what was changed) even if
        // callback throws, so a bad technique can't leave the cache stuck open.
        run = function (callback) {
            if (isActive()) {
                return callback();
            }
            entries = {};
            try {
                return callback();
            }
            finally {
                let openEntries = entries;
                entries = undefined;
                flush(openEntries);
            }
        };

    return {
        IsActive: isActive,
        GetEntry: getEntry,
        Run: run
    };
}());

class TokenTargetData extends TargetData {
    constructor(token, targetData) {
        super(undefined);
        if (token == undefined) {
            return;
        }

        if (targetData != undefined) {
            this.importJSON(targetData);
            this.token = token;
        } else {
            this.baseConstructor(token);
        }
    }

    createEmpty() {
        super.createEmpty();
        this.token = undefined;
        this.combatDetails = undefined;
    }

    importTokenData(token) {
        this.token = token;
        super.importTokenData(token);
    }

    // Its token on the page given, or else the players' page, or else any page (the GM may be
    // using a technique on another page than the players').
    importTokenDataOnPlayerPage(pageId) {
        let allTokens = findObjs({_type: "graphic", represents: this.charId});
        let tokens = [pageId, Campaign().get("playerpageid")].map(page => allTokens.filter(token => token.get("_pageid") == page))
            .find(pageTokens => pageTokens.length > 0) || allTokens;
        if (tokens.length == 0) {
            return;
        }
        this.token = tokens[0];
        this.tokenId = this.token.get("_id");
    }

    // Whether this token is a unique character, whose sheet holds its HP, Will, Surge, Vitality, Qi
    // and Move Charge. False for tokens without a sheet (structures) and for generic NPC sheets
    // (Full Name "GenericOverride"), where many tokens share one sheet and each token keeps its own
    // values on its bars, icons and note. This used to be "is bar 1 linked", which is only true
    // during a conflict - outside one, every character's Surge/Vitality went to the token note.
    isCharacter() {
        if (this.charId == undefined || this.charId == "") {
            return false;
        }
        if (this.isGenericCharacter == undefined) {
            this.isGenericCharacter = getAttrByName(this.charId, WuxDef.GetVariable("FullName")) == "GenericOverride";
        }
        return !this.isGenericCharacter;
    }
    validateToken() {
        if (this.token == undefined) {
            Debug.LogError(`[TokenTargetData] No token data exists for ${this.charName}`);
            return false;
        }
        return true;
    }

    // token bar
    initToken() {
        if (!this.validateToken()) {
            return false;
        }
        this.token.set("bar_location", "overlap_bottom");
        return true;
    }

    setBar(barIndex, variableObj, showBar, showText) {
        if (!this.validateToken()) {
            return false;
        }
        if (variableObj == undefined) {
            this.token.set(`bar${barIndex}_link`, "");
            this.token.set(`bar${barIndex}_value`, "");
            this.token.set(`bar${barIndex}_max`, "");
        } else {
            this.token.set(`bar${barIndex}_link`, variableObj.get("_id"));
            this.token.set(`bar${barIndex}_value`, variableObj.get("current"));
            this.token.set(`bar${barIndex}_max`, variableObj.get("max"));
        }
        this.token.set(`showplayers_bar${barIndex}`, showBar);
        this.token.set(`showplayers_bar${barIndex}text`, showText ? "2" : "0");
    }

    unlinkBar(barIndex) {
        if (!this.validateToken()) {
            return false;
        }
        this.token.set(`bar${barIndex}_link`, "");
    }

    isBarLinked(barIndex) {
        if (!this.validateToken()) {
            return false;
        }
        let barLink = this.token.get(`bar${barIndex}_link`);
        return barLink != undefined && barLink != "";
    }

    getBarValue(barIndex) {
        if (!this.validateToken()) {
            return 0;
        }
        let value = this.token.get(`bar${barIndex}_value`);
        if (value == "" || value == undefined) {
            return 0;
        }
        
        return value;
    }
    getBarMax(barIndex) {
        if (!this.validateToken()) {
            return 0;
        }
        let value = this.token.get(`bar${barIndex}_max`);
        if (value == "" || value == undefined) {
            return 0;
        }

        return value;
    }
    setBarValue(barIndex, value) {
        if (!this.validateToken()) {
            return false;
        }
        this.token.set(`bar${barIndex}_value`, value);
    }

    // nameplate
    showTokenName(isShown) {
        if (!this.validateToken()) {
            return false;
        }
        if (isShown) {
            this.token.set("name", this.displayName);
            this.token.set("showname", true);
            this.token.set("showplayers_name", true);
        } else {
            this.token.set("showname", false);
        }
    }

    isTokenNameShown() {
        if (!this.validateToken()) {
            return false;
        }
        return this.token.get("showname") == true;
    }

    // tooltip
    isTooltipShown() {
        if (!this.validateToken()) {
            return false;
        }
        return this.token.get("show_tooltip") == true;
    }

    showTooltip(isShown) {
        if (!this.validateToken()) {
            return false;
        }
        this.token.set("show_tooltip", isShown);
        if (!isShown) {
            this.setTooltip("");
        }
    }

    setTooltip(value) {
        if (!this.validateToken()) {
            return false;
        }
        this.token.set("tooltip", value);
    }

    getTokenNote() {
        if (!this.validateToken()) {
            return false;
        }
        return this.token.get("gmnotes");
    }
    setTokenNote(value) {
        if (!this.validateToken()) {
            return false;
        }
        this.token.set("gmnotes", value);
    }

    // Cache-aware note access (see TokenNoteCache). Always use these in place of
    // new TokenNoteReference(getTokenNote()) / setTokenNote(JSON.stringify(ref)).
    getNoteReference() {
        let entry = TokenNoteCache.GetEntry(this);
        if (entry != undefined) {
            return entry.noteReference;
        }
        return new TokenNoteReference(this.getTokenNote());
    }
    saveNoteReference(tokenNoteReference) {
        let entry = TokenNoteCache.GetEntry(this);
        if (entry != undefined) {
            if (tokenNoteReference !== entry.noteReference) {
                // A caller built its own reference (e.g. imported from a JSON copy) - adopt it.
                entry.noteReference = tokenNoteReference;
            }
            entry.dirty = true;
            return;
        }
        this.setTokenNote(JSON.stringify(tokenNoteReference));
    }

    // icon settings
    setEnergyIcon(value) {
        this.setIcon("status_yellow", value);
    }
    setTurnIcon(value) {
        this.setIcon("status_pink", value);
    }
    setAdvantageIcon(value) {
        this.setIcon("status_purple", value);
    }
    getAdvantageIcon() {
        return this.getIcon("status_purple");
    }

    getIcon(iconName) {
        if (!this.validateToken()) {
            return false;
        }
        let value = this.token.get(iconName);
        if (value == undefined || value == "") {
            return 0;
        }
        return value;
    }
    setIcon(iconName, value) {
        if (!this.validateToken()) {
            return false;
        }
        this.token.set(iconName, value);
    }

    // An injured token is tinted red rather than crossed out with the "dead" marker. Tokens
    // injured before that change still carry the marker, so it counts as injured too, and
    // getting back up clears both.
    static injuredTint() {
        return "#ff0000";
    }
    getInjured() {
        if (!this.validateToken()) {
            return false;
        }
        return String(this.token.get("tint_color")).toLowerCase() == TokenTargetData.injuredTint()
            || this.token.get("status_dead") == true;
    }
    setInjured(value, attributeHandler) {
        if (!this.validateToken()) {
            return false;
        }
        this.token.set("tint_color", value == true ? TokenTargetData.injuredTint() : "transparent");
        if (this.token.get("status_dead") == true) {
            this.token.set("status_dead", false);
        }

        let subAttributeHandler = new SandboxAttributeHandler(attributeHandler.characterId);
        if (value == true) {
            // It has no ranks: a second one is Dying instead (takeVitalityDamage).
            this.setStatus(subAttributeHandler, "Stat_Injured", 0);
        }
        else {
            this.removeStatus(subAttributeHandler, "Stat_Injured");
        }
        subAttributeHandler.run();
    }

    // Modifiers
    setDisplayName() {
        let attributeHandler = new SandboxAttributeHandler(this.charId);
        let tokenData = this;
        let displayNameVar = WuxDef.GetVariable("DisplayName");
        let fullNameVar = WuxDef.GetVariable("FullName");
        attributeHandler.addMod(displayNameVar);
        attributeHandler.addFinishCallback(function (attrHandler) {
            // Refreshed on every token lookup (TokenReference.GetTokenData), so isCharacter follows
            // a sheet that is switched to or from a generic NPC sheet.
            tokenData.isGenericCharacter = attrHandler.parseString(fullNameVar) == "GenericOverride";
            if (!tokenData.isGenericCharacter) {
                tokenData.displayName = attrHandler.parseString(displayNameVar);
            }
        });
        attributeHandler.run();
    }

    addMod(modDefinitionName, attributeHandler, value, finishCallback) {
        finishCallback = finishCallback == undefined ? function (results, attrHandler, attributeVar) {
            attrHandler.addUpdate(attributeVar, results.newValue, false);
        } : finishCallback;
        
        this.modifyResourceAttribute(attributeHandler,
            modDefinitionName,
            value,
            this.addModifierToAttribute,
            finishCallback
        );
    }
    addModNoCap(modDefinitionName, attributeHandler, value) {
        this.modifyResourceAttribute(attributeHandler,
            modDefinitionName,
            value,
            this.addModifierToAttributeNoCap,
            function (results, attrHandler, attributeVar) {
                attrHandler.addUpdate(attributeVar, results.newValue, false);
                // XP and PP: the Character page's Advancement button changes once there's enough.
                WuxConversionFlags.Write(attrHandler, modDefinitionName, results.newValue);
            }
        );
    }
    getAdvantage() {
        let value = this.getAdvantageIcon();
        if (value == undefined || value == "" || value == false) {
            return 0;
        }
        value = parseInt(value);
        if (isNaN(value)) {
            return 0;
        }
        return value;
    }

    // Combat Details
    getCombatDetails(attributeHandler) {
        this.refreshCombatDetails(attributeHandler);
        return this.combatDetails;
    }
    refreshCombatDetails(attributeHandler, tokenNoteReference) {
        if (attributeHandler == undefined) {
            return;
        }
        this.combatDetails = new CombatDetailsHandler(attributeHandler);
        this.combatDetails.setData(attributeHandler);
        let isCharacter = this.isCharacter();
        if (isCharacter) {
            this.combatDetails.setResourcesFromSheet(attributeHandler);
        }
        if (tokenNoteReference == undefined) {
            tokenNoteReference = this.getNoteReference();
        }
        this.combatDetails.setDataFromTokenNote(tokenNoteReference, !isCharacter);
    }
    setCombatDetails(attrHandler, tokenNoteReference, statusHandler) {
        if (this.combatDetails == undefined) {
            Debug.LogError(`[TokenTargetData] No combat details exist for ${this.charName}`);
            return;
        }
        let cacheEntry = TokenNoteCache.GetEntry(this);
        if (cacheEntry != undefined) {
            // Rebuilt once when the batch closes, from the final note.
            cacheEntry.tokenTargetData = this;
            cacheEntry.tooltipHandler = attrHandler;
            return;
        }

        this.combatDetails.setData(attrHandler);

        if (this.combatDetails.hasDisplayStyle()) {
            if (tokenNoteReference == undefined) {
                tokenNoteReference = this.getNoteReference();
            }
            this.combatDetails.setDataFromTokenNote(tokenNoteReference, !this.isCharacter());
            let toolTip = this.combatDetails.printTooltip(attrHandler, this.displayName);
            if (statusHandler == undefined) {
                statusHandler = tokenNoteReference.statusHandler;
            }
            toolTip += statusHandler.printStatusSummary();
            // Only the text: whether the tooltip shows is set by Prep, conflict end and !ttooltip.
            this.setTooltip(toolTip);
        } else if (!TokenTargetData.preparedType()) {
            // Not during a conflict or its setup: a token being set up for one has no style yet when its
            // starting Qi rebuilds the tooltip, which would switch it off for good.
            this.setTooltip("");
            this.showTooltip(false);
        }
    }

    // Note Reference
    importTokenNoteReferenceData(attributeHandler) {
        let tokenTargetData = this;
        let surgeDef = WuxDef.GetVariable("Surge");
        let vitalityDef = WuxDef.GetVariable("Cmb_Vitality");
        let personalityDef = WuxDef.GetVariable("Soc_Personality");
        attributeHandler.addAttribute(surgeDef, vitalityDef, personalityDef);

        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let tokenNoteRef = tokenTargetData.getNoteReference();
            // Generic NPC tokens start each conflict at full Surge and Vitality, kept on the token.
            // Real characters keep theirs on the sheet only.
            if (!tokenTargetData.isCharacter()) {
                tokenNoteRef.surges.current = attrHandler.parseInt(surgeDef, 0, true);
                tokenNoteRef.surges.max = tokenNoteRef.surges.current;
                tokenNoteRef.vitality.current = attrHandler.parseInt(vitalityDef, 0, true);
                tokenNoteRef.vitality.max = tokenNoteRef.vitality.current;
            }

            let personality = attrHandler.parseString(personalityDef, "0", false);
            if (personality == "" || personality == "0") {
                let personalityOptions = WuxDef.Filter([new DatabaseFilterData("group", "PersonalityType")]);
                personality = personalityOptions[Math.floor(Math.random() * personalityOptions.length)].name;
            }
            tokenNoteRef.personality = personality;

            Debug.Log(`Importing token note reference data for ${tokenTargetData.displayName} with values ${tokenNoteRef.surges.current}/${tokenNoteRef.surges.max} and ${tokenNoteRef.vitality.current}/${tokenNoteRef.vitality.max}`);
            tokenTargetData.saveNoteReference(tokenNoteRef);
        });
    }
    
    getTeamIndex(tokenNoteReference) {
        if (tokenNoteReference == undefined) {
            tokenNoteReference = this.getNoteReference();
        }
        
        return tokenNoteReference.teamIndex;
    }
    setTeamIndex(index, tokenNoteReference) {
        if (tokenNoteReference == undefined) {
            tokenNoteReference = this.getNoteReference();
        }
        Debug.LogError(`Setting team index to ${index}`);
        tokenNoteReference.teamIndex = index;
        this.saveNoteReference(tokenNoteReference);
    }

    // Tracked resources: HP, Will, Impatience and Favor. A real character's value, current and max,
    // is always its sheet attribute, in or out of a conflict; the token bar only shows it. A generic
    // NPC token or structure keeps its own value on the bar that shows the resource in the current
    // conflict, and has none outside one. bars: which bar shows the resource in each conflict type.
    // mirrorMax: whether the bar's max follows the sheet (Favor's bar max is the request's cap).
    static trackedResources() {
        return {
            HP: {attribute: "HP", bars: {Battle: 1}, mirrorMax: true},
            Will: {attribute: "WILL", bars: {Battle: 2, Social: 2}, mirrorMax: true},
            Impatience: {attribute: "Soc_Impatience", bars: {Social: 1}, mirrorMax: true},
            Favor: {attribute: "Soc_Favor", bars: {Social: 3}, mirrorMax: false}
        };
    }

    // The type tokens are set up for: the running conflict's, else the one being set up.
    static preparedType() {
        let conflict = state.WuxConflictManager;
        return conflict == undefined ? "" : conflict.conflictType || conflict.setupType || "";
    }

    // The bar showing this resource right now, or 0 when no bar shows it (no conflict, the other
    // conflict type, or a token not set up for the conflict).
    getResourceBar(resourceName) {
        let conflictType = TokenTargetData.preparedType();
        let bar = TokenTargetData.trackedResources()[resourceName].bars[conflictType];
        if (bar == undefined || !this.validateToken()) {
            return 0;
        }
        let barValue = this.token.get(`bar${bar}_value`);
        return barValue === "" || barValue === undefined ? 0 : bar;
    }

    modifyTrackedResource(attributeHandler, resourceName, value, modCallback, finishCallback) {
        if (this.isCharacter()) {
            this.modifyResourceAttribute(attributeHandler, TokenTargetData.trackedResources()[resourceName].attribute,
                value, modCallback, finishCallback);
            return;
        }
        let bar = this.getResourceBar(resourceName);
        if (bar != 0) {
            this.modifyBarAttribute(attributeHandler, bar, value, modCallback, finishCallback);
        }
    }

    // Writes a modified resource: the sheet for a real character, then the bar if one shows it, with
    // the bar's max taken from the sheet so it can't drift from it.
    applyTrackedResource(resourceName, results, attrHandler) {
        let resource = TokenTargetData.trackedResources()[resourceName];
        let isCharacter = this.isCharacter();
        if (isCharacter) {
            attrHandler.addUpdate(WuxDef.GetVariable(resource.attribute), results.newValue, false);
        }
        let bar = this.getResourceBar(resourceName);
        if (bar != 0) {
            this.setBarValue(bar, results.newValue);
            if (isCharacter && resource.mirrorMax && !isNaN(results.max)) {
                this.token.set(`bar${bar}_max`, results.max);
            }
        }
        return results;
    }

    // Social Modifiers
    addImpatience(attributeHandler, value, resultsCallback) {
        resultsCallback = resultsCallback == undefined ? this.applyResultsToImpatience : resultsCallback;
        this.modifyTrackedResource(attributeHandler, "Impatience", value,
            this.addModifierToAttribute, resultsCallback);
    }

    emptyImpatience(attributeHandler, resultsCallback) {
        resultsCallback = resultsCallback == undefined ? this.applyResultsToImpatience : resultsCallback;
        this.modifyTrackedResource(attributeHandler, "Impatience", 0,
            this.setModifierToAttribute, resultsCallback);
    }

    applyResultsToImpatience(results, attrHandler, attributeVar, tokenTargetData) {
        return tokenTargetData.applyTrackedResource("Impatience", results, attrHandler);
    }

    getFavor() {
        if (TokenTargetData.preparedType() == "Social") {
            return this.getBarValue(3);
        }
        return 0;
    }
    getMaxFavor() {
        if (TokenTargetData.preparedType() == "Social") {
            return this.getBarMax(3);
        }
        return 0;
    }
    
    setMaxFavor(attributeHandler, value) {
        Debug.Log(`Setting Bar 3 to ${value}`);
        this.token.set(`bar3_max`, value);
    }
    
    addFavor(attributeHandler, value, resultsCallback) {
        resultsCallback = resultsCallback == undefined ? this.applyResultsToFavor : resultsCallback;
        this.modifyTrackedResource(attributeHandler, "Favor", value,
            this.addModifierToAttributeNoCap, resultsCallback);
    }

    emptyFavor(attributeHandler, resultsCallback) {
        resultsCallback = resultsCallback == undefined ? this.applyResultsToFavor : resultsCallback;
        this.modifyTrackedResource(attributeHandler, "Favor", 0,
            this.setModifierToAttribute, resultsCallback);
    }

    applyResultsToFavor(results, attrHandler, attributeVar, tokenTargetData) {
        return tokenTargetData.applyTrackedResource("Favor", results, attrHandler);
    }

    // HP
    addHp(attributeHandler, value, resultsCallback) {
        resultsCallback = resultsCallback == undefined ? this.applyResultsToHp : resultsCallback;
        this.modifyTrackedResource(attributeHandler, "HP", value,
            this.addModifierToAttribute, resultsCallback);
    }

    setHpToFull(attributeHandler, resultsCallback) {
        resultsCallback = resultsCallback == undefined ? this.applyResultsToHp : resultsCallback;
        this.modifyTrackedResource(attributeHandler, "HP", "max",
            this.setModifierToAttribute, resultsCallback);
    }

    applyResultsToHp(results, attrHandler, attributeVar, tokenTargetData) {
        return tokenTargetData.applyTrackedResource("HP", results, attrHandler);
    }

    // Will
    addWill(attributeHandler, value, resultsCallback, modifyCallback) {
        resultsCallback = resultsCallback == undefined ? this.applyResultsToWill : resultsCallback;
        modifyCallback = modifyCallback == undefined ? this.addModifierToAttribute : modifyCallback;
        this.modifyTrackedResource(attributeHandler, "Will", value,
            modifyCallback, resultsCallback);
    }

    setWillToFull(attributeHandler, resultsCallback) {
        resultsCallback = resultsCallback == undefined ? this.applyResultsToWill : resultsCallback;
        this.modifyTrackedResource(attributeHandler, "Will", "max",
            this.setModifierToAttribute, resultsCallback);
    }

    applyResultsToWill(results, attrHandler, attributeVar, tokenTargetData) {
        return tokenTargetData.applyTrackedResource("Will", results, attrHandler);
    }

    // Energy
    addEnergy(attributeHandler, value, resultsCallback) {
        if (value == undefined) {
            return;
        }
        resultsCallback = resultsCallback == undefined ? this.applyResultsToEnergy : resultsCallback;

        this.modifyIconAttribute(attributeHandler, "status_yellow", value,
            function (results, value, attributeHandler, tokenTargetData) {
                results.max = 9;
                return tokenTargetData.addModifierToAttribute(results, value, attributeHandler, tokenTargetData);
            }, resultsCallback);
    }

    setEnergyToStart(attributeHandler, resultsCallback) {
        let startQiVar = WuxDef.GetVariable("StartQi");
        attributeHandler.addMod(startQiVar);
        resultsCallback = resultsCallback == undefined ? this.applyResultsToEnergy : resultsCallback;

        this.modifyIconAttribute(attributeHandler, "status_yellow", startQiVar,
            function (results, value, attributeHandler, tokenTargetData) {
                results.max = 9;
                tokenTargetData.setModifierToAttribute(results, value, attributeHandler);
                // Each Wound holds back 1 until it is pushed through (Wounds, WAPI-Combat.js).
                results.newValue = Math.max(0, results.newValue - Wounds.GetCount(tokenTargetData));
            }, resultsCallback);
    }

    addStartRoundEnergy(attributeHandler, resultsCallback) {
        // Every round start grants exactly 1 Qi, independent of any stat.
        this.addEnergy(attributeHandler, 1, resultsCallback);
    }

    applyResultsToEnergy(results, attrHandler, attributeVar, tokenTargetData) {
        if (tokenTargetData.isCharacter()) {
            attrHandler.addUpdate(attributeVar, results.newValue, false);
        }
        tokenTargetData.setEnergyIcon(results.newValue);
        if (tokenTargetData.combatDetails != undefined) {
            tokenTargetData.combatDetails.onUpdateQi(attrHandler, results.newValue);
            tokenTargetData.setCombatDetails(attrHandler);
        }
        return results;
    }

    // Move Charge
    addMoveCharge(attributeHandler, value, resultsCallback) {
        let tokenTargetData = this
        value = parseInt(value);
        resultsCallback = resultsCallback == undefined ? tokenTargetData.applyResultsMoveCharge : resultsCallback;

        if (tokenTargetData.isCharacter()) {
            this.modifyResourceAttribute(attributeHandler, "MvCharge", value,
                tokenTargetData.addModifierToAttributeNoCap, resultsCallback);
        } else {
            this.modifyIconAttribute(attributeHandler, "status_pink", value,
                tokenTargetData.addModifierToAttributeNoCap, resultsCallback);
        }
    }
    setMoveCharge(attributeHandler, value, resultsCallback) {
        let tokenTargetData = this
        value = parseInt(value);
        resultsCallback = resultsCallback == undefined ? tokenTargetData.applyResultsMoveCharge : resultsCallback;

        if (tokenTargetData.isCharacter()) {
            this.modifyResourceAttribute(attributeHandler, "MvCharge", value,
                tokenTargetData.setModifierToAttribute, resultsCallback);
        } else {
            this.modifyIconAttribute(attributeHandler, "status_pink", value,
                tokenTargetData.setModifierToAttribute, resultsCallback);
        }
    }
    addRun(attributeHandler, resultsCallback) {
        this.addDashModifiers(attributeHandler);
        resultsCallback = resultsCallback == undefined ? this.applyResultsMoveCharge : resultsCallback;

        if (this.isCharacter()) {
            this.modifyResourceAttribute(attributeHandler, "MvCharge", 0,
                function (results, value, attrHandler, tokenTargetData) {
                    results.newValue = tokenTargetData.performRun(attrHandler);
                },
                resultsCallback);
        } else {
            this.modifyIconAttribute(attributeHandler, "status_pink", 0,
                function (results, value, attrHandler, tokenTargetData) {
                    results.newValue = tokenTargetData.performRun(attrHandler);
                },
                resultsCallback);
        }
    }

    addDash(attributeHandler, resultsCallback) {
        this.addDashModifiers(attributeHandler);
        resultsCallback = resultsCallback == undefined ? this.applyResultsMoveCharge : resultsCallback;

        if (this.isCharacter()) {
            this.modifyResourceAttribute(attributeHandler, "MvCharge", 0,
                function (results, value, attrHandler, tokenTargetData) {
                    results.newValue = results.current + tokenTargetData.performDash(attrHandler);
                },
                resultsCallback);
        } else {
            this.modifyIconAttribute(attributeHandler, "status_pink", 0,
                function (results, value, attrHandler, tokenTargetData) {
                    results.newValue = results.current + tokenTargetData.performDash(attrHandler);
                },
                resultsCallback);
        }
    }
    addDashModifiers(attributeHandler) {
        attributeHandler.addMod([WuxDef.GetVariable("Cmb_Mv"), WuxDef.GetVariable("Cmb_MvDash")]);
    }
    performRun(attrHandler) {
        let speed = attrHandler.parseInt(WuxDef.GetVariable("Cmb_Mv"), 0, false);
        let chilled = this.getStatusRank(attrHandler, "Stat_Chilled");
        if (chilled > 0) {
            speed -= chilled;
        }
        let vined = this.getStatusRank(attrHandler, "Stat_Vined");
        if (vined > 0) {
            speed -= vined;
        }
        return Math.max(speed, 1);
    }
    performDash(attrHandler) {
        let speed = attrHandler.parseInt(WuxDef.GetVariable("Cmb_MvDash"), 0, false);
        let earthblight = this.getStatusRank(attrHandler, "Stat_Earthblight");
        if (earthblight > 0) {
            speed -= earthblight * 2;
        }
        return Math.max(speed, 1);
    }
    applyResultsMoveCharge(results, attrHandler, attributeVar, tokenTargetData) {
        if (tokenTargetData.isCharacter()) {
            attrHandler.addUpdate(attributeVar, results.newValue, false);
        }
        tokenTargetData.setTurnIcon(results.newValue);
        return results;
    }

    // Surge
    addSurge(attributeHandler, value, resultsCallback) {
        let tokenTargetData = this
        value = parseInt(value);
        resultsCallback = resultsCallback == undefined ? tokenTargetData.applyResultsSurge : resultsCallback;
        tokenTargetData.refreshCombatDetails(attributeHandler);

        if (tokenTargetData.isCharacter()) {
            this.modifyResourceAttribute(attributeHandler, "Surge", value,
                tokenTargetData.addModifierToAttribute, resultsCallback);
        } else {
            this.modifyNoteAttribute(attributeHandler, "surges", value,
                tokenTargetData.addModifierToAttribute, resultsCallback);
        }
    }
    // Real characters: the sheet only. Generic NPC tokens: the token note only.
    applyResultsSurge(results, attrHandler, attributeVar, tokenTargetData) {
        if (tokenTargetData.isCharacter()) {
            attrHandler.addUpdate(attributeVar, results.newValue, false);
            tokenTargetData.combatDetails.onUpdateSurges(attrHandler, results.newValue);
            tokenTargetData.setCombatDetails(attrHandler);
            return results;
        }
        let tokenNoteReference = tokenTargetData.getNoteReference();
        tokenNoteReference.surges.current = results.newValue;
        tokenTargetData.saveNoteReference(tokenNoteReference);
        tokenTargetData.setCombatDetails(attrHandler, tokenNoteReference);
    }

    // Vitality
    addVitality(attributeHandler, value, resultsCallback) {
        let tokenTargetData = this
        value = parseInt(value);
        resultsCallback = resultsCallback == undefined ? tokenTargetData.applyResultsVitality : resultsCallback;
        tokenTargetData.refreshCombatDetails(attributeHandler);

        if (tokenTargetData.isCharacter()) {
            this.modifyResourceAttribute(attributeHandler, "Cmb_Vitality", value,
                tokenTargetData.addModifierToAttribute, resultsCallback);
        } else {
            this.modifyNoteAttribute(attributeHandler, "vitality", value,
                tokenTargetData.addModifierToAttribute, resultsCallback);
        }
    }
    // Vitality is full at the start of every battle. Generic NPC tokens get theirs with the rest of
    // their token note (importTokenNoteReferenceData).
    refillVitality(attrHandler) {
        if (!this.isCharacter()) {
            return;
        }
        let vitalityVar = WuxDef.GetVariable("Cmb_Vitality");
        let max = attrHandler.parseInt(vitalityVar, 0, true);
        if (max <= 0) {
            return;
        }
        attrHandler.addUpdate(vitalityVar, max, false);
        this.combatDetails.onUpdateVitality(attrHandler, max);
    }
    // Real characters: the sheet only. Generic NPC tokens: the token note only.
    applyResultsVitality(results, attrHandler, attributeVar, tokenTargetData) {
        if (tokenTargetData.isCharacter()) {
            attrHandler.addUpdate(attributeVar, results.newValue, false);
            tokenTargetData.combatDetails.onUpdateVitality(attrHandler, results.newValue);
            tokenTargetData.setCombatDetails(attrHandler);
            return results;
        }
        let tokenNoteReference = tokenTargetData.getNoteReference();
        tokenNoteReference.vitality.current = results.newValue;
        tokenTargetData.saveNoteReference(tokenNoteReference);
        tokenTargetData.setCombatDetails(attrHandler, tokenNoteReference);

        return results;
    }

    // Status
    hasStatus(attrHandler, statusDefinitionName) {
        if (this.token == undefined) {
            return false;
        }
        return this.getNoteReference().statusHandler.hasStatus(statusDefinitionName);
    }
    getStatusRank(attrHandler, statusDefinitionName) {
        let value = this.hasStatus(attrHandler, statusDefinitionName);
        if (!value) {
            return 0;
        }
        return value;
    }
    setStatus(attributeHandler, statusDefinitionName, rank) {
        this.modifyStatus(attributeHandler, statusDefinitionName, "set", rank);
    }

    addStatus(attributeHandler, statusDefinitionName, rank) {
        this.modifyStatus(attributeHandler, statusDefinitionName, "add", rank);
    }

    removeStatus(attributeHandler, statusDefinitionName) {
        this.modifyStatus(attributeHandler, statusDefinitionName, "remove");
        if (statusDefinitionName == "Stat_Focus") {
            FocusEffects.Clear(this.charId);
        }
    }
    
    removeStatusImmediate(statusDefinitionName) {
        let tokenNoteReference = this.getNoteReference();
        tokenNoteReference.statusHandler.removeStatus(statusDefinitionName);
        this.saveNoteReference(tokenNoteReference);
        if (statusDefinitionName == "Stat_Injured") {
            this.updateSheetEdge(tokenNoteReference);
        }
    }

    // Injured drops the character's Edge to 0 on their sheet, and losing it brings Edge back
    // (EdgeState, WAPI-Database.js). Called wherever a token gains or loses Injured.
    updateSheetEdge(tokenNoteReference) {
        EdgeState.setSheet(this.charId, tokenNoteReference.statusHandler.hasStatus("Stat_Injured") ? true : false);
    }

    removeAllStatus(attributeHandler, keptNames) {
        let tokenTargetData = this;
        FocusEffects.Clear(this.charId);
        tokenTargetData.refreshCombatDetails(attributeHandler);

        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let tokenNoteReference = tokenTargetData.getNoteReference();
            let wasInjured = tokenNoteReference.statusHandler.hasStatus("Stat_Injured");
            tokenNoteReference.statusHandler.removeAllStatus(keptNames);
            tokenTargetData.saveNoteReference(tokenNoteReference);
            if (wasInjured) {
                tokenTargetData.updateSheetEdge(tokenNoteReference);
            }
            tokenTargetData.setCombatDetails(attrHandler, tokenNoteReference);
        });
    }

    modifyStatus(attributeHandler, statusDefinitionName, task, rank) {
        let tokenTargetData = this;
        if (task != "remove" && ActiveEffects.FindBlocking(this.charId, statusDefinitionName) != undefined) {
            return;
        }
        tokenTargetData.refreshCombatDetails(attributeHandler);

        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let tokenNoteReference = tokenTargetData.getNoteReference();
            switch (task) {
                case "set":
                    tokenNoteReference.statusHandler.setStatus(statusDefinitionName, rank);
                    break;
                case "add":
                    tokenNoteReference.statusHandler.addStatus(statusDefinitionName, rank);
                    break;
                case "remove":
                    tokenNoteReference.statusHandler.removeStatus(statusDefinitionName);
                    break;
            }
            tokenTargetData.saveNoteReference(tokenNoteReference);
            if (statusDefinitionName == "Stat_Injured") {
                tokenTargetData.updateSheetEdge(tokenNoteReference);
            }
            tokenTargetData.setCombatDetails(attrHandler, tokenNoteReference);
        });
    }

    getModifyResults(name) {
        return {
            name: name,
            current: 0,
            max: 0,
            newValue: 0,
            remainder: 0
        };
    }

    modifyBarAttribute(attributeHandler, barIndex, value, modCallback, finishCallback) {
        let currentValue = this.token.get(`bar${barIndex}_value`);
        if (currentValue === "" || currentValue === undefined) {
            return;
        }
        
        let tokenTargetData = this;
        let results = tokenTargetData.getModifyResults(barIndex);

        attributeHandler.addGetAttrCallback(function (attrHandler) {
            results.current = parseInt(tokenTargetData.token.get(`bar${barIndex}_value`));
            results.max = parseInt(tokenTargetData.token.get(`bar${barIndex}_max`));
            modCallback(results, value, attrHandler, tokenTargetData);
            finishCallback(results, attrHandler, "", tokenTargetData);
        });
    }

    modifyIconAttribute(attributeHandler, iconName, value, modCallback, finishCallback) {
        let tokenTargetData = this;
        let results = tokenTargetData.getModifyResults(iconName);

        attributeHandler.addGetAttrCallback(function (attrHandler) {
            results.current = parseInt(tokenTargetData.getIcon(iconName));
            if (isNaN(results.current)) {
                results.current = 0;
            }
            results.max = 99;
            modCallback(results, value, attrHandler, tokenTargetData);
            finishCallback(results, attrHandler, "", tokenTargetData);
        });
    }

    modifyNoteAttribute(attributeHandler, attrName, value, modCallback, finishCallback) {
        let tokenTargetData = this;
        let results = tokenTargetData.getModifyResults(attrName);
        let tokenNoteReference = tokenTargetData.getNoteReference();

        attributeHandler.addGetAttrCallback(function (attrHandler) {
            results.current = parseInt(tokenNoteReference[attrName].current);
            results.max = parseInt(tokenNoteReference[attrName].max);
            modCallback(results, value, attrHandler, tokenTargetData);
            finishCallback(results, attrHandler, "", tokenTargetData);
        });
    }

    modifyResourceAttribute(attributeHandler, attributeName, value, modCallback, finishCallback) {
        let tokenTargetData = this;
        let results = tokenTargetData.getModifyResults(attributeName);

        let attributeVar = WuxDef.GetVariable(attributeName);
        attributeHandler.addAttribute(attributeVar);
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            results.current = attrHandler.parseInt(attributeVar, 0, false);
            results.max = attrHandler.parseInt(attributeVar, 0, true);
            modCallback(results, value, attrHandler, tokenTargetData);
            finishCallback(results, attrHandler, attributeVar, tokenTargetData);
        });
    }

    addModifierToAttribute(results, value, attrHandler, tokenTargetData) {
        tokenTargetData.addModifierToAttributeNoCap(results, value, attrHandler, tokenTargetData);
        if (results.newValue > results.max) {
            results.remainder = results.newValue - results.max;
            results.newValue = results.max;
        }
        return results;
    }

    addModifierToAttributeNoCap(results, value, attrHandler) {
        if (value == "max") {
            results.newValue = results.max;
            return;
        }
        
        if (isNaN(value)) {
            // likely a variable. Look it up
            value = attrHandler.parseInt(value, 0, false);
        }
        
        if (isNaN(value)) {
            Debug.LogError(`[AddMod] Value for ${results.name} is returning as NaN. Aborting.`);
            return;
        }

        let newValue = parseInt(value);
        if (isNaN(newValue)) {
            // likely a variable. Look it up
            
            newValue = attrHandler.parseInt(value, 0, false);
        }

        results.newValue = results.current + newValue;
        if (results.newValue < 0) {
            results.remainder = results.newValue;
            results.newValue = 0;
        }
    }

    setModifierToAttribute(results, value, attrHandler) {
        if (value == "max") {
            results.newValue = results.max;
            return;
        }
        results.newValue = parseInt(value);
        if (isNaN(results.newValue)) {
            // likely a variable. Look it up
            results.newValue = attrHandler.parseInt(value, 0, false);
        }

        if (results.newValue < 0) {
            results.remainder = results.newValue;
            results.newValue = 0;
        } else if (results.newValue > results.max) {
            results.remainder = results.newValue - results.max;
            results.newValue = results.max;
        }
    }
}

class TokenTargetEffectsData {
    constructor(tokenTargetData) {
        this.tokenTargetData = tokenTargetData;
        this.effectMessages = [];
        this.damageRolls = [];
        this.halveAllDamage = false;
        this.statusEffects = {};
        this.spentSurge = false;
        this.removeStatusMessage = "";
        this.willBreakButtonAdded = false;
        this.damageNotes = [];
    }

    // A note about this token's damage that has no roll of its own ("No Burst condition") - it goes
    // into the hover of this token's first damage line, or is posted plainly if there is none.
    addDamageNote(note) {
        this.damageNotes.push(note);
    }

    addMessage(message) {
        if (message != undefined && message != "") {
            this.effectMessages.push(message);
        }
    }

    addDamageRoll(damageRoll) {
        for (let i = 0; i < this.damageRolls.length; i++) {
            if (this.damageRolls[i].isSame(damageRoll)) {
                this.damageRolls[i].addDieRoll(damageRoll);
                return;
            }
        }

        this.damageRolls.push(damageRoll);
    }

    performDamageRolls(attrGetter, attrSetter, willBreakEffect) {
        let tokenTargetEffect = this;
        let hasShielded = false;

        if (this.damageNotes.length > 0) {
            if (this.damageRolls.length > 0) {
                this.damageRolls[0].notes = this.damageNotes.concat(this.damageRolls[0].notes);
            }
            else {
                this.damageNotes.forEach(note => tokenTargetEffect.effectMessages.push(note));
            }
            this.damageNotes = [];
        }
        
        this.damageRolls.forEach(function (damageRoll) {
            switch (damageRoll.damageType) {
                case "HP Heal":
                    tokenTargetEffect.takeHpHealing(attrSetter, damageRoll);
                    break;
                case "Will":
                case "Psyche":
                    tokenTargetEffect.modifyDamageRollHalveDamage(damageRoll);
                    tokenTargetEffect.modifyDamageRollResistanceCheck(damageRoll);
                    tokenTargetEffect.takeWillDamage(attrSetter, damageRoll, willBreakEffect);
                    break;
                case "Will Overflow":
                    Debug.Log("Overflow action");
                    tokenTargetEffect.takeWillOverflowDamage(attrSetter, damageRoll);
                    break;
                case "Will Heal":
                    tokenTargetEffect.takeWillHealing(attrSetter, damageRoll);
                    break;
                case "Will Full Heal":
                    tokenTargetEffect.takeWillFullHealing(attrSetter);
                    break;
                default:
                    tokenTargetEffect.modifyDamageRollHalveDamage(damageRoll);
                    tokenTargetEffect.modifyDamageRollArmorAndResistanceCheck(damageRoll, attrSetter);
                    if (tokenTargetEffect.modifyDamageRollShieldedCheck(damageRoll, attrSetter, "Stat_Shielded", "Shielded")) {
                        if (!hasShielded) {
                            damageRoll.addNote(`Removed Shielded status.`);
                        }
                        hasShielded = true;
                    }
                    
                    let mantleAbsorbed = tokenTargetEffect.modifyDamageRollMantleCheck(damageRoll, attrSetter);
                    if (damageRoll.total > 0) {
                        tokenTargetEffect.takeHpDamage(attrSetter, damageRoll);
                    }
                    else if (mantleAbsorbed) {
                        // Nothing got through, so there's no HP line to carry the hover.
                        tokenTargetEffect.effectMessages.push(`${tokenTargetEffect.tokenTargetData.displayName}'s mantle absorbs ` +
                            `${Format.ShowTooltip(`${mantleAbsorbed} ${damageRoll.damageType} damage`, damageRoll.getTooltip())}.`);
                        tokenTargetEffect.addMantleBrokenMessage(damageRoll);
                    }
            }
        });
        
        if (hasShielded) {
            tokenTargetEffect.tokenTargetData.removeStatus(attrSetter, "Stat_Shielded");
        }
    }
    modifyDamageRollHalveDamage(damageRoll) {
        if (this.halveAllDamage) {
            damageRoll.addModToRoll(-1 * Math.floor(damageRoll.total / 2), "Failed Check");
        }
    }
    modifyDamageRollArmorAndResistanceCheck(damageRoll, attrSetter) {
        let damageReductionTotal = 0;
        let damageReductionModifiers = "";
        if (!damageRoll.traits.includes("AP")) {
            if (this.tokenTargetData.hasStatus(attrSetter, "Stat_Armored")) {
                damageReductionTotal += 2 * this.tokenTargetData.combatDetails.getCr();
            }

            if (damageReductionTotal > 0) {
                damageReductionModifiers += "Armor";
            }
        }
        
        let resistance = this.tokenTargetData.combatDetails.getResistance(damageRoll.damageType);
        if (resistance != 0) {
            damageReductionTotal += resistance;
            if (damageReductionModifiers != "") {
                damageReductionModifiers += "+";
            }
            if (resistance > 0) {
                damageReductionModifiers += `${damageRoll.damageType} Resist`;
            }
            else {
                damageReductionModifiers += `${damageRoll.damageType} Weakness`;
            }
        }

        switch(damageRoll.damageType) {
            case "Dmg_Force":
            case "Dmg_Piercing":
                let earthBlight = this.tokenTargetData.getStatusRank(attrSetter, "Stat_Earthblight");
                if (earthBlight > 0) {
                    damageReductionTotal -= earthBlight * 2;
                }
                let sandAegis = this.tokenTargetData.getStatusRank(attrSetter, "Stat_Sand Aegis");
                if (sandAegis > 0) {
                    damageReductionTotal += sandAegis * this.tokenTargetData.combatDetails.getCr();
                }
                break;
            case "Dmg_Cold":
                let chilled = this.tokenTargetData.getStatusRank(attrSetter, "Stat_Chilled");
                if (chilled > 0) {
                    damageReductionTotal -= chilled * 2;
                }
                let coldAegis = this.tokenTargetData.getStatusRank(attrSetter, "Stat_Cold Aegis");
                if (coldAegis > 0) {
                    damageReductionTotal += coldAegis * this.tokenTargetData.combatDetails.getCr();
                }
                break;
            case "Dmg_Burn":
                let burnAegis = this.tokenTargetData.getStatusRank(attrSetter, "Stat_Burn Aegis");
                if (burnAegis > 0) {
                    damageReductionTotal += burnAegis * this.tokenTargetData.combatDetails.getCr();
                }
                break;
            case "Dmg_Energy":
                let staticked = this.tokenTargetData.getStatusRank(attrSetter, "Stat_Static");
                if (staticked > 0) {
                    damageReductionTotal -= staticked * 2;
                }
                let shockAegis = this.tokenTargetData.getStatusRank(attrSetter, "Stat_Shock Aegis");
                if (shockAegis > 0) {
                    damageReductionTotal += shockAegis * this.tokenTargetData.combatDetails.getCr();
                }
                break;
        }
        
        if (damageReductionTotal != 0) {
            if (damageReductionTotal > damageRoll.total / 2) {
                damageReductionTotal = Math.floor(damageRoll.total / 2);
            }
            damageRoll.addModToRoll(-1 * damageReductionTotal, damageReductionModifiers);
        }
    }
    modifyDamageRollResistanceCheck(damageRoll) {
        let resistance = this.tokenTargetData.combatDetails.getResistance(damageRoll.damageType);
        if (resistance != 0) {
            let damageReductionModifiers = "";
            if (resistance > 0) {
                damageReductionModifiers = `${damageRoll.damageType} Resist`;
            }
            else {
                damageReductionModifiers = `${damageRoll.damageType} Weakness`;
            }
            if (resistance > damageRoll.total / 2) {
                resistance = Math.floor(damageRoll.total / 2);
            }
            damageRoll.addModToRoll(-1 * resistance, damageReductionModifiers);
        }
    }
    getDamageRollResistanceModifiers(damageRoll, attrSetter) {
        
    }
    modifyDamageRollShieldedCheck(damageRoll, attrSetter, statusName, modName) {
        if (this.tokenTargetData.hasStatus(attrSetter, statusName)) {
            damageRoll.addModToRoll(-1 * Math.floor(damageRoll.total / 2), modName);
            return true;
        }
    }
    // Posted right after the damage line of the hit that broke it.
    addMantleBrokenMessage(damageRoll) {
        if (damageRoll.mantleBroken) {
            this.effectMessages.push(`${this.tokenTargetData.displayName}'s mantle is broken!`);
        }
    }

    // Mantle soaks up half of the hit (rounded up), or all it has left. Returns the damage it absorbed
    // (0 without a Mantle); the details go in the roll's hover, and a broken mantle is flagged on the
    // roll so the caller can post that after the damage line.
    modifyDamageRollMantleCheck(damageRoll, attrSetter) {
        let mantle = this.tokenTargetData.getStatusRank(attrSetter, "Stat_Mantle");
        if (mantle <= 0) {
            return 0;
        }
        let mantleShielding = Math.ceil(damageRoll.total / 2);
        let mantleNewValue = mantle - mantleShielding;
        let absorbed = mantleNewValue <= 0 ? mantle : mantleShielding;
        // Change the note now as well as queueing the usual status update (which also refreshes the
        // tooltip): later damage rolls in this same resolution must see the reduced or broken
        // mantle, not the value it had before this hit. The queued update reapplies the same value.
        let noteReference = this.tokenTargetData.getNoteReference();
        if (mantleNewValue <= 0) {
            noteReference.statusHandler.removeStatus("Stat_Mantle");
            this.tokenTargetData.removeStatus(attrSetter, "Stat_Mantle");
            damageRoll.mantleBroken = true;
            damageRoll.addNote(`Mantle absorbs ${absorbed} and breaks (Mantle ${mantle} → 0).`);
        } else {
            noteReference.statusHandler.setStatus("Stat_Mantle", mantleNewValue);
            this.tokenTargetData.setStatus(attrSetter, "Stat_Mantle", mantleNewValue);
            damageRoll.addNote(`Mantle absorbs ${absorbed} (Mantle ${mantle} → ${mantleNewValue}).`);
        }
        damageRoll.addModToRoll(-1 * absorbed, "Mantle");
        this.tokenTargetData.saveNoteReference(noteReference);
        return absorbed;
    }

    tryAddStatusResult(statusDefinitionName, type, rank, attrHandler) {
        if (type == "add" || type == "set") {
            let aflame;
            let vined;
            switch (statusDefinitionName) {
                case "Stat_Aflame":
                    if (this.tokenTargetData.hasStatus(attrHandler, "Stat_Chilled")) {
                        this.effectMessages.push("Aflame removes Chilled from target");
                        rank *= 2;
                    }
                    vined = this.tokenTargetData.getStatusRank(attrHandler, "Stat_Vined");
                    if (vined > 0) {
                        this.effectMessages.push("Target is Vined. Adding Vine ranks to Aflame and taking damage.");
                        rank += vined;
                        this.addStatusResult("Stat_Vined", "remove", vined);
                        this.takeAflameDamage(this.getResultingAflameRank(attrHandler, type, rank));
                    }
                    break;
                case "Stat_Vined":
                    if (this.tokenTargetData.hasStatus(attrHandler, "Stat_Soaked")) {
                        this.effectMessages.push("Target is Soaked. Doubling Vined ranks.");
                        this.addStatusResult("Stat_Soaked", "remove", 1);
                        rank *= 2;
                    }
                    aflame = this.tokenTargetData.getStatusRank(attrHandler, "Stat_Aflame");
                    if (aflame > 0) {
                        this.effectMessages.push("Target is Aflame. Adding Vine ranks to Aflame and taking damage.");
                        this.addStatusResult("Stat_Aflame", "add", rank);
                        this.takeAflameDamage(aflame + rank);
                        return;
                    }
                    break;
                case "Stat_Chilled":
                    if (this.tokenTargetData.hasStatus(attrHandler, "Stat_Aflame")) {
                        this.effectMessages.push("Aflame removes Chilled from target");
                        return;
                    }
                    if (this.tokenTargetData.hasStatus(attrHandler, "Stat_Soaked")) {
                        this.effectMessages.push("Target is Soaked. Doubling Chilled ranks.");
                        this.addStatusResult("Stat_Soaked", "remove", 1);
                        rank *= 2;
                    }
                    if (this.tokenTargetData.hasStatus(attrHandler, "Stat_Magnetized")) {
                        this.effectMessages.push("Target is Magnetized. Doubling Chilled ranks.");
                        this.addStatusResult("Stat_Magnetized", "remove", 1);
                        rank *= 2;
                    }
                    break;
                case "Stat_Static":
                    if (this.tokenTargetData.hasStatus(attrHandler, "Stat_Magnetized")) {
                        this.effectMessages.push("Target is Magnetized. Doubling Static ranks.");
                        this.addStatusResult("Stat_Magnetized", "remove", 1);
                        rank *= 2;
                    }
                    break;
            }
        }
        
        this.addStatusResult(statusDefinitionName, type, rank);
    }
    addStatusResult(statusDefinitionName, type, rank) {
        if (this.statusEffects[statusDefinitionName] == undefined) {
            this.statusEffects[statusDefinitionName] = {
                type: type,
                rank: parseInt(rank)
            };
            return;
        }

        switch (type) {
            case "add":
                let existingType = this.statusEffects[statusDefinitionName].type;
                let existingRank = this.statusEffects[statusDefinitionName].rank;
                if (existingType == "set") {
                    this.statusEffects[statusDefinitionName].rank = existingRank + parseInt(rank);
                } else if (existingType == "add") {
                    this.statusEffects[statusDefinitionName].rank = existingRank + parseInt(rank);
                } else if (existingType == "remove") {
                    this.statusEffects[statusDefinitionName].type = "set";
                    this.statusEffects[statusDefinitionName].rank = parseInt(rank);
                }
                break;
            default:
                this.statusEffects[statusDefinitionName].type = type;
                this.statusEffects[statusDefinitionName].rank = parseInt(rank);
                break;
        }
    }
    performStatusResults(attrSetter) {
        let tokenTargetEffect = this;
        tokenTargetEffect.tokenTargetData.refreshCombatDetails(attrSetter);

        attrSetter.addGetAttrCallback(function (attrHandler) {
            let tokenNoteReference = tokenTargetEffect.tokenTargetData.getNoteReference();
            for(let statusName in tokenTargetEffect.statusEffects) {
                let statusInfo = tokenTargetEffect.statusEffects[statusName];
                let statusDefinitionName = statusName;
                let task = statusInfo.type;
                let rank = statusInfo.rank;
                if (task != "remove" && ActiveEffects.FindBlocking(tokenTargetEffect.tokenTargetData.charId, statusDefinitionName) != undefined) {
                    continue;
                }
                switch (task) {
                    case "set":
                        tokenNoteReference.statusHandler.setStatus(statusDefinitionName, rank);
                        break;
                    case "add":
                        tokenNoteReference.statusHandler.addStatus(statusDefinitionName, rank);
                        break;
                    case "remove":
                        tokenNoteReference.statusHandler.removeStatus(statusDefinitionName);
                        break;
                }
            }
            tokenTargetEffect.tokenTargetData.saveNoteReference(tokenNoteReference);
            if (tokenTargetEffect.statusEffects["Stat_Injured"] != undefined) {
                tokenTargetEffect.tokenTargetData.updateSheetEdge(tokenNoteReference);
            }
            tokenTargetEffect.tokenTargetData.setCombatDetails(attrHandler, tokenNoteReference);
        });
    }


    hasSurged() {
        return this.spentSurge;
    }
    setSpendSurge() {
        this.spentSurge = true;
    }
    spendSurge(attributeHandler) {
        this.spentSurge = true;

        let targetEffect = this;
        this.tokenTargetData.addSurge(attributeHandler, -1,
            function (results, attrHandler, attributeVar, tokenTargetData) {
                targetEffect.effectMessages.push(`${tokenTargetData.displayName} spends a Surge.`);
                tokenTargetData.applyResultsSurge(results, attrHandler, attributeVar, tokenTargetData);
            });
    }

    setRemoveStatusType(attributeHandler, statusType) {
        let targetEffect = this;
        targetEffect.removeStatusMessage = "";

        attributeHandler.addGetAttrCallback(function () {
            let tokenNoteReference = targetEffect.tokenTargetData.getNoteReference();
            targetEffect.removeStatusMessage = tokenNoteReference.statusHandler.getStatusDetailsMessage(targetEffect.tokenTargetData, statusType);
        });
    }

    takeHpDamage(attributeHandler, damageRoll) {
        let targetEffect = this;

        this.tokenTargetData.addHp(attributeHandler, -1 * damageRoll.total,
            function (results, attrHandler, attributeVar, tokenTargetData) {
                targetEffect.effectMessages.push(`${tokenTargetData.displayName} takes ${Format.ShowTooltip(`${damageRoll.total} ${damageRoll.damageType} damage`, damageRoll.getTooltip())}.`);
                targetEffect.addMantleBrokenMessage(damageRoll);
                if (results.newValue == 0 && tokenTargetData.hasStatus(attrHandler, "Stat_Dying")) {
                    targetEffect.effectMessages.push(`${tokenTargetData.displayName} is reduced to 0 HP while Dying. They die.`);
                }
                else if (results.newValue == 0) {
                    results.remainder += results.max;
                    if (results.remainder < 1) {
                        results.remainder = 1;
                    }
                    let newAttributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                    targetEffect.takeVitalityDamage(targetEffect, newAttributeHandler, 1);
                    newAttributeHandler.run();
                    if (Wounds.Add(tokenTargetData, 1) > 0) {
                        targetEffect.effectMessages.push(`${tokenTargetData.displayName} gains a Wound (${Wounds.GetCount(tokenTargetData)} of ${WuxTechSections.MaxWounds}).`);
                    }
                    results.newValue = results.remainder;
                }
                tokenTargetData.applyResultsToHp(results, attrHandler, attributeVar, tokenTargetData);
            });
    }

    takeHpHealing(attributeHandler, healRoll) {
        let targetEffect = this;

        this.tokenTargetData.addHp(attributeHandler, healRoll.total,
            function (results, attrHandler, attributeVar, tokenTargetData) {
                targetEffect.effectMessages.push(`${tokenTargetData.displayName} heals ${Format.ShowTooltip(`${healRoll.total} HP`, healRoll.getTooltip())}.`);
                tokenTargetData.applyResultsToHp(results, attrHandler, attributeVar, tokenTargetData);
            });
    }

    takeVitalityDamage(targetEffect, attributeHandler, damage) {
        targetEffect.effectMessages.push(`${targetEffect.tokenTargetData.displayName} loses ${damage} Vitality.`);
        this.tokenTargetData.addVitality(attributeHandler, -1 * damage,
            function (results, attrHandler, attributeVar, tokenTargetData) {
                if (results.newValue <= 0) {
                    if (tokenTargetData.hasStatus(attrHandler, "Stat_Injured")) {
                        let statusHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                        tokenTargetData.setStatus(statusHandler, "Stat_Dying", 0);
                        statusHandler.run();
                        targetEffect.effectMessages.push(`${tokenTargetData.displayName} was already Injured and is now Dying.`);
                    }
                    else {
                        tokenTargetData.setInjured(true, attrHandler);
                        targetEffect.effectMessages.push(`${tokenTargetData.displayName} is Injured.`);
                        targetEffect.effectMessages = targetEffect.effectMessages.concat(Momentum.Gain(tokenTargetData));
                    }
                }
                tokenTargetData.applyResultsVitality(results, attrHandler, attributeVar, tokenTargetData);
            });
    }

    takeWillDamage(attributeHandler, damageRoll, willBreakEffect) {
        let targetEffect = this;

        this.tokenTargetData.addWill(attributeHandler, -1 * damageRoll.total,
            function (results, attrHandler, attributeVar, tokenTargetData) {
                targetEffect.effectMessages.push(`${tokenTargetData.displayName} takes ${Format.ShowTooltip(`${damageRoll.total} will damage`, damageRoll.getTooltip())}.`);
                if (results.remainder < 0) {
                    if (willBreakEffect != undefined && !targetEffect.willBreakButtonAdded) {
                        targetEffect.willBreakButtonAdded = true;
                        targetEffect.effectMessages.push(`<span class="sheet-wuxInlineRow">[Use Will Break Effect](${willBreakEffect.printWillBreakString()})</span> `);
                    }
                }
                tokenTargetData.applyResultsToWill(results, attrHandler, attributeVar, tokenTargetData);
            });
    }

    takeWillOverflowDamage(attributeHandler, damageRoll) {
        let targetEffect = this;

        let surgeVar = WuxDef.GetVariable("Surge");
        let surgeResults = this.tokenTargetData.getModifyResults(surgeVar);
        this.tokenTargetData.refreshCombatDetails(attributeHandler);
        let tokenNoteReference = {};
        if (targetEffect.tokenTargetData.isCharacter()) {
            attributeHandler.addAttribute(surgeVar);
        } else {
            tokenNoteReference = this.tokenTargetData.getNoteReference();
        }

        this.tokenTargetData.addWill(attributeHandler, -1 * damageRoll.total,
            function (results, attrHandler, attributeVar, tokenTargetData) {
                tokenTargetData.applyResultsToWill(results, attrHandler, attributeVar, tokenTargetData);
                tokenTargetData.applyResultsSurge(surgeResults, attrHandler, surgeVar, tokenTargetData);
            },
            function (results, value, attrHandler) {
                if (targetEffect.tokenTargetData.isCharacter()) {
                    surgeResults.current = attrHandler.parseInt(surgeVar, 0, false);
                    surgeResults.max = attrHandler.parseInt(surgeVar, 0, true);
                } else {
                    surgeResults.current = parseInt(tokenNoteReference["surges"].current);
                    surgeResults.max = parseInt(tokenNoteReference["surges"].max);
                    Debug.Log(`Current surges for ${targetEffect.tokenTargetData.displayName} is ${surgeResults.current}/${surgeResults.max}`);
                }

                if (surgeResults.current > 0 && !isNaN(results.max)) {
                    surgeResults.newValue = surgeResults.current - 1;
                    results.newValue = results.max;
                    Debug.Log("Setting will results to " + results.newValue);
                    targetEffect.effectMessages.push(`${targetEffect.tokenTargetData.displayName} consumes a Surge. ` +
                        `${targetEffect.tokenTargetData.displayName} fully heals Will ` +
                        (damageRoll.total > 0 ? `then takes ${Format.ShowTooltip(`${damageRoll.total} damage`, damageRoll.getTooltip())}.` : ""));
                } else {
                    surgeResults.newValue = 0;
                    results.newValue = 0;
                    targetEffect.effectMessages.push(`${targetEffect.tokenTargetData.displayName} has no Surges remaining. Will remains at zero.`);
                }

                // set the will to max first
                return results;
            });

    }

    takeWillHealing(attributeHandler, healRoll) {
        let targetEffect = this;

        this.tokenTargetData.addWill(attributeHandler, healRoll.total,
            function (results, attrHandler, attributeVar, tokenTargetData) {
                targetEffect.effectMessages.push(`${tokenTargetData.displayName} heals ${Format.ShowTooltip(`${healRoll.total} Will`, healRoll.getTooltip())}.`);
                tokenTargetData.applyResultsToWill(results, attrHandler, attributeVar, tokenTargetData);
            });
    }

    takeWillFullHealing(attributeHandler) {
        let targetEffect = this;

        this.tokenTargetData.setWillToFull(attributeHandler,
            function (results, attrHandler, attributeVar, tokenTargetData) {
                targetEffect.effectMessages.push(`${tokenTargetData.displayName} has their Will fully healed.`);
                tokenTargetData.applyResultsToWill(results, attrHandler, attributeVar, tokenTargetData);
            });
    }

    takeAflameEffect(attributeHandler) {
        this.takeAflameDamage(this.tokenTargetData.getStatusRank(attributeHandler, "Stat_Aflame"));
    }
    // Rolls 1d6 burn per Aflame rank. Callers that change Aflame in the same resolution pass the
    // resulting rank, since the token note isn't updated until performStatusResults runs.
    takeAflameDamage(aflameRank) {
        if (aflameRank > 0) {
            let roll = new DamageRoll();
            roll.rollDice(aflameRank, 6);
            roll.setDamageType(WuxDef.GetTitle("Dmg_Burn"));
            this.addDamageRoll(roll);
        }
    }
    getResultingAflameRank(attributeHandler, type, incomingRank) {
        if (type == "set") {
            return incomingRank;
        }
        return this.tokenTargetData.getStatusRank(attributeHandler, "Stat_Aflame") + incomingRank;
    }
    takeAngeredEffect(attributeHandler) {
        if (this.tokenTargetData.hasStatus(attributeHandler, "Stat_Angered")) {
            this.takeCastWillbreakEffect(attributeHandler);
            let roll = this.rollOwnPotency(attributeHandler, 2);
            roll.setDamageType("Psyche");
            this.addDamageRoll(roll);
        }
    }
    takeBleedingEffect(attributeHandler) {
        let bleeding = this.tokenTargetData.getStatusRank(attributeHandler, "Stat_Bleeding");
        if (bleeding > 0) {
            let roll = new DamageRoll();
            roll.rollDice(bleeding, 6);
            roll.setDamageType(WuxDef.GetTitle("Dmg_Tension"));
            roll.setTraits("AP");
            this.addDamageRoll(roll);
        }
    }
    takeDoubtEffect(attributeHandler) {
        if (this.tokenTargetData.hasStatus(attributeHandler, "Stat_Doubt")) {
            let roll = this.rollOwnPotency(attributeHandler, 2);
            roll.setDamageType("Psyche");
            this.addDamageRoll(roll);
        }
    }
    takeFrightenedEffect(attributeHandler) {
        if (this.tokenTargetData.hasStatus(attributeHandler, "Stat_Frightened")) {
            this.takeCastWillbreakEffect(attributeHandler);
            let roll = this.rollOwnPotency(attributeHandler, 2);
            roll.setDamageType("Psyche");
            this.addDamageRoll(roll);
        }
    }
    // The HP lost when a technique's cost breaks its user's own Will, and to Angered and Frightened.
    takeCastWillbreakEffect(attributeHandler) {
        let roll = this.rollOwnPotency(attributeHandler, 2);
        roll.setDamageType(WuxDef.GetTitle("Dmg_Tension"));
        roll.setTraits("AP");
        this.addDamageRoll(roll);
    }
    // Damage a character deals to themself, from their own Potency. Injured follows the token, as in
    // every other Potency roll (EdgeState).
    rollOwnPotency(attributeHandler, multiplier) {
        let edge = this.tokenTargetData.hasStatus(undefined, "Stat_Injured") ? 0 : EdgeState.pickFull(
            attributeHandler.parseString(EdgeState.getFullVariable()), attributeHandler.parseString(WuxDef.GetVariable("Potency")));
        let roll = new DamageRoll();
        roll.rollDice(multiplier * attributeHandler.parseInt(WuxDef.GetVariable("PotencyDice")), 6);
        roll.addModToRoll(multiplier * edge, WuxDef.GetTitle("Edge"));
        return roll;
    }
}

// The drinks, drugs and poisons a character has active (WuxActiveEffects), kept on their sheet.
var ActiveEffects = ActiveEffects || (function () {
    'use strict';

    var
        getVariable = function (effect) {
            return WuxDef.GetVariable("Gear_ActiveEffect", effect != undefined ? WuxActiveEffects.GetSuffix(effect) : "");
        },

        // A poison's own fields: "known", "rests"... (Gear_ActiveEffect's description lists them).
        getPoisonVariable = function (effect, field) {
            return WuxDef.GetVariable("Gear_ActiveEffect", `${WuxActiveEffects.GetSuffix(effect)}_${field}`);
        },
        readPoison = function (charId, effect, field) {
            let text = getAttrByName(charId, getPoisonVariable(effect, field));
            return text == undefined ? "" : `${text}`;
        },

        // A poison as it is now for this character, with its symptoms. shown: what it may be
        // called, its name only once someone has found it out.
        readStage = function (charId, effect) {
            if (effect.poison == undefined) {
                return effect;
            }
            let stage = WuxActiveEffects.GetStage(effect, parseInt(readPoison(charId, effect, "rests")) || 0);
            stage.isKnown = readPoison(charId, effect, "known") === "on";
            stage.shown = stage.isKnown ? effect.name : effect.poison.label;
            return stage;
        },

        getActive = function (charId) {
            if (!charId) {
                return [];
            }
            return WuxActiveEffects.GetLasting().filter(effect => getAttrByName(charId, getVariable(effect)) === "on")
                .map(effect => readStage(charId, effect));
        },

        // What their poisons make them feel, each symptom once.
        getSymptoms = function (charId) {
            return [...new Set(getActive(charId).flatMap(effect => effect.symptoms || []))];
        },

        // Everything that counts on their checks: drinks, drugs and symptoms, never a poison's name.
        getSources = function (charId) {
            return getActive(charId).filter(effect => effect.poison == undefined).concat(getSymptoms(charId));
        },

        // Creates the attribute if the sheet has never stored it.
        setSheet = function (charId, variable, value) {
            let attribute = findObjs({_characterid: charId, _type: "attribute", name: variable}, {caseInsensitive: true})[0];
            if (attribute == undefined) {
                createObj("attribute", {_characterid: charId, name: variable, current: value});
            }
            else {
                attribute.set("current", value);
            }
        },

        start = function (charId, effect) {
            setSheet(charId, getVariable(effect), "on");
            setSheet(charId, getVariable(), "on");
        },

        // Ends these, with what each leaves behind.
        end = function (charId, effects) {
            effects.forEach(effect => setSheet(charId, getVariable(effect), "0"));
            setSheet(charId, getVariable(), getActive(charId).length > 0 ? "on" : "0");
            if (effects.some(effect => effect.leaves === "Stat_Exhausted")) {
                Exhaustion.Add(charId);
            }
        },

        // The active one that keeps them from gaining this status, or undefined.
        findBlocking = function (charId, statusDefinitionName) {
            let isBlocking = effect => (effect.blocks || []).includes(statusDefinitionName);
            return WuxActiveEffects.GetAll().concat(WuxActiveEffects.GetSymptoms()).some(isBlocking)
                ? getSources(charId).find(isBlocking) : undefined;
        },

        // The active one that holds off this status, or undefined.
        findHolding = function (charId, statusDefinitionName) {
            return getActive(charId).find(effect => effect.holdsOff === statusDefinitionName);
        },

        // What is active that counts on a check with this skill: [{name, isSymptom, advantage}]. side: "skills"
        // for their own check, "against" for a technique used against them.
        getCheckAdvantages = function (charId, side, skill) {
            return getSources(charId).map(effect => ({name: effect.name, isSymptom: effect.lasts == undefined, advantage: (effect[side] || {})[skill] || 0}))
                .filter(entry => entry.advantage != 0);
        },

        // The line for a status an active effect kept off.
        getBlockedText = function (displayName, statusDefinitionName, effect) {
            return `${displayName} can't become ${WuxDef.GetTitle(statusDefinitionName)} (${effect.name})`;
        }
    ;
    return {
        GetActive: getActive,
        GetSymptoms: getSymptoms,
        GetSources: getSources,
        GetPoisonVariable: getPoisonVariable,
        ReadPoison: readPoison,
        Start: start,
        End: end,
        SetSheet: setSheet,
        FindBlocking: findBlocking,
        FindHolding: findHolding,
        GetCheckAdvantages: getCheckAdvantages,
        GetBlockedText: getBlockedText
    };
}());

var Exhaustion = Exhaustion || (function () {
    'use strict';

    var
        STATUS = "Stat_Exhausted",

        // Exhausted is a box on the sheet, which a battle's setup copies to the token. In that
        // battle the token's status is the one that counts. Otherwise either does, as a token can
        // also gain it from a technique.
        hasStatus = function (targetData) {
            let tokenTargetData = findToken(targetData);
            if (tokenTargetData != undefined) {
                if (tokenTargetData.hasStatus(undefined, STATUS)) {
                    return true;
                }
                if (TargetReference.IsSetUpForBattle(tokenTargetData.tokenId)) {
                    return false;
                }
            }
            return !!targetData.charId && getAttrByName(targetData.charId, WuxDef.GetVariable(STATUS)) === "on";
        },

        // The drink holding it off, when they are Exhausted but it has no effect; or undefined.
        findHolding = function (targetData) {
            return hasStatus(targetData) ? ActiveEffects.FindHolding(targetData.charId, STATUS) : undefined;
        },

        // Whether it counts now.
        isExhausted = function (targetData) {
            return hasStatus(targetData) && ActiveEffects.FindHolding(targetData.charId, STATUS) == undefined;
        },

        // The target's token. One known only by its character is looked up, except a generic
        // NPC sheet, which many tokens share.
        findToken = function (targetData) {
            if (targetData.token != undefined) {
                return targetData;
            }
            let tokenTargetData = new TokenTargetData();
            tokenTargetData.charId = targetData.charId;
            if (!tokenTargetData.isCharacter()) {
                return undefined;
            }
            tokenTargetData.importTokenDataOnPlayerPage();
            return tokenTargetData.token != undefined ? tokenTargetData : undefined;
        },

        // Checks the box on the sheet, and in a battle, where the token is what counts, adds it there.
        add = function (charId) {
            ActiveEffects.SetSheet(charId, WuxDef.GetVariable(STATUS), "on");
            let tokenTargetData = findToken({charId: charId});
            if (tokenTargetData != undefined && TargetReference.IsSetUpForBattle(tokenTargetData.tokenId)) {
                let attributeHandler = new SandboxAttributeHandler(charId);
                tokenTargetData.setStatus(attributeHandler, STATUS, 1);
                attributeHandler.run();
            }
        },

        // Takes it off the token; the box on the sheet is the caller's.
        removeFromToken = function (tokenTargetData, attributeHandler) {
            if (tokenTargetData.hasStatus(attributeHandler, STATUS)) {
                tokenTargetData.removeStatus(attributeHandler, STATUS);
            }
        }
    ;
    return {
        IsExhausted: isExhausted,
        FindHolding: findHolding,
        FindToken: findToken,
        Add: add,
        RemoveFromToken: removeFromToken
    };
}());

// The poisons of WuxActiveEffects: what is kept for each on its victim's sheet, and how they start,
// change with each rest and end. The commands are in WAPI-Adventure.js (commandUseItem and on).
var Poisons = Poisons || (function () {
    'use strict';

    var
        write = function (charId, effect, field, value) {
            ActiveEffects.SetSheet(charId, ActiveEffects.GetPoisonVariable(effect, field), value);
        },

        getActive = function (charId) {
            return ActiveEffects.GetActive(charId).filter(effect => effect.poison != undefined);
        },

        // The active one of this key (WuxActiveEffects.GetSuffix), or undefined.
        find = function (charId, key) {
            return getActive(charId).find(effect => WuxActiveEffects.GetSuffix(effect) === key);
        },

        // What the sidebar shows its victim: what they feel, and which poison it is once known.
        show = function (charId, name) {
            let effect = getActive(charId).find(active => active.name === name);
            if (effect == undefined) {
                return;
            }
            write(charId, effect, "title", effect.isKnown ? effect.name : effect.feels);
            write(charId, effect, "kind", effect.isKnown ? `DC ${effect.poison.dc}, ${effect.lasts.toLowerCase()}` : effect.shown);
            write(charId, effect, "text", effect.text);
        },

        // Makes a change to their poisons and brings the rest in line with the symptoms they have
        // then: statuses on the token in a battle, and Exhausted. Returns {started, stopped}: what symptoms came and went.
        update = function (charId, change) {
            let before = ActiveEffects.GetSymptoms(charId);
            change();
            let after = ActiveEffects.GetSymptoms(charId);
            let started = after.filter(symptom => !before.includes(symptom));
            let stopped = before.filter(symptom => !after.includes(symptom));
            let had = getStatuses(before);
            let has = getStatuses(after);
            changeStatuses(charId, has.filter(status => !had.includes(status)), had.filter(status => !has.includes(status)));
            if (started.some(symptom => symptom.exhausts)) {
                Exhaustion.Add(charId);
            }
            return {started: started, stopped: stopped};
        },

        getStatuses = function (symptoms) {
            return symptoms.flatMap(symptom => symptom.statuses || []);
        },

        changeStatuses = function (charId, added, removed) {
            let token = added.length + removed.length > 0 ? Exhaustion.FindToken({charId: charId}) : undefined;
            if (token == undefined || !TargetReference.IsSetUpForBattle(token.tokenId)) {
                return;
            }
            let attributeHandler = new SandboxAttributeHandler(charId);
            added.forEach(status => token.setStatus(attributeHandler, status, 1));
            removed.filter(status => token.hasStatus(attributeHandler, status)).forEach(status => token.removeStatus(attributeHandler, status));
            attributeHandler.run();
        },

        // Another dose starts a poison over, except one that lasts until cured: that would undo
        // how far it has come. Returns what update does.
        start = function (charId, effect) {
            return update(charId, () => writeStart(charId, effect));
        },
        writeStart = function (charId, effect) {
            let active = getActive(charId).find(poison => poison.name === effect.name);
            if (active == undefined) {
                write(charId, effect, "known", "0");
                write(charId, effect, "tried", "[]");
                write(charId, effect, "antidote", "0");
            }
            if (active == undefined || effect.poison.rests != undefined) {
                write(charId, effect, "rests", "0");
            }
            ActiveEffects.Start(charId, effect);
            show(charId, effect.name);
        },

        end = function (charId, effect) {
            return update(charId, () => ActiveEffects.End(charId, [effect]));
        },

        setKnown = function (charId, effect) {
            write(charId, effect, "known", "on");
            show(charId, effect.name);
        },

        // Who has tried what since the last rest: "cure", or "examine" with the examiner's id.
        getTried = function (charId, effect) {
            try {
                let tried = JSON.parse(ActiveEffects.ReadPoison(charId, effect, "tried"));
                return Array.isArray(tried) ? tried : [];
            } catch (e) {
                return [];
            }
        },
        addTried = function (charId, effect, entry) {
            write(charId, effect, "tried", JSON.stringify(getTried(charId, effect).concat([entry])));
        },

        hasAntidote = function (charId, effect) {
            return ActiveEffects.ReadPoison(charId, effect, "antidote") === "on";
        },
        setAntidote = function (charId, effect, isOn) {
            write(charId, effect, "antidote", isOn ? "on" : "0");
        },

        // One of the GM's Rests: each poison ends or goes on. {lines for the GM, felt: lines for
        // the victim, exhausts, keepsWounds}.
        rest = function (charId) {
            let result = {lines: [], felt: []};
            result.keepsWounds = ActiveEffects.GetSymptoms(charId).some(symptom => symptom.keepsWounds);
            let goneNames = [];
            let changes = update(charId, () => getActive(charId).forEach(function (before) {
                let rests = (parseInt(ActiveEffects.ReadPoison(charId, before, "rests")) || 0) + 1;
                if (before.poison.rests != undefined && rests >= before.poison.rests) {
                    ActiveEffects.End(charId, [before]);
                    result.lines.push(`${before.name} wears off`);
                    goneNames = goneNames.concat(before.symptoms.map(symptom => symptom.name));
                    return;
                }
                write(charId, before, "rests", `${rests}`);
                write(charId, before, "tried", "[]");
                show(charId, before.name);
                let after = getActive(charId).find(effect => effect.name === before.name);
                let isChanged = after.feels !== before.feels;
                result.lines.push(`${before.name}: rest ${rests}${before.poison.rests != undefined ? ` of ${before.poison.rests}` : ""}${isChanged ? `, it changes. ${after.feels}: ${after.text}` : ""}`);
            }));
            // What only made way for the next step isn't said to have passed.
            result.felt = changes.started.map(formatSymptom)
                .concat(changes.stopped.filter(symptom => goneNames.includes(symptom.name)).map(symptom => `${symptom.name}: it has passed`));
            result.exhausts = ActiveEffects.GetSymptoms(charId).some(symptom => symptom.exhausts);
            return result;
        },

        formatSymptom = function (symptom) {
            return `${symptom.name}: ${symptom.text}`;
        }
    ;
    return {
        GetActive: getActive,
        Find: find,
        Start: start,
        End: end,
        SetKnown: setKnown,
        GetTried: getTried,
        AddTried: addTried,
        HasAntidote: hasAntidote,
        SetAntidote: setAntidote,
        Rest: rest,
        FormatSymptom: formatSymptom
    };
}());

// What a character's own state does to a skill check: Exhausted's +2 Disadvantage, and their active
// drinks, drugs and poisons. Techniques count the same things with their other statuses (getAdvantageBonus,
// WAPI-Combat.js); every other check is rolled here.
var CheckRoll = CheckRoll || (function () {
    'use strict';

    var
        EXHAUSTED_ADVANTAGE = -2,

        formatAdvantage = function (value) {
            return `+${Math.abs(value)} ${value >= 0 ? "Advantage" : "Disadvantage"}`;
        },

        // For every check: {advantage, notes}, notes being the hover lines that explain it.
        getCommon = function (targetData) {
            let title = WuxDef.GetTitle("Stat_Exhausted");
            if (Exhaustion.IsExhausted(targetData)) {
                return {advantage: EXHAUSTED_ADVANTAGE, notes: [`${title}: ${formatAdvantage(EXHAUSTED_ADVANTAGE)}`]};
            }
            let holding = Exhaustion.FindHolding(targetData);
            return {advantage: 0, notes: holding != undefined ? [`${title} held off by ${holding.name}`] : []};
        },

        // For a check with this skill ("Analyze"), if any: {advantage, notes}.
        getForSkill = function (targetData, skill) {
            let entries = skill ? ActiveEffects.GetCheckAdvantages(targetData.charId, "skills", skill) : [];
            return {
                advantage: entries.reduce((sum, entry) => sum + entry.advantage, 0),
                notes: entries.map(entry => `${entry.name}: ${formatAdvantage(entry.advantage)}`)
            };
        },

        getState = function (targetData, skill) {
            let common = getCommon(targetData);
            let forSkill = getForSkill(targetData, skill);
            return {advantage: common.advantage + forSkill.advantage, notes: common.notes.concat(forSkill.notes)};
        },

        // A check's dice, with this advantage and what the character's state adds. skill and pool
        // (DieRoll.rollCheck) are optional.
        roll = function (targetData, advantage, skill, pool) {
            let state = getState(targetData, skill);
            let dieRoll = new DieRoll();
            dieRoll.rollCheck((parseInt(advantage) || 0) + state.advantage, pool);
            state.notes.forEach(note => dieRoll.addNote(note));
            return dieRoll;
        }
    ;
    return {
        GetCommon: getCommon,
        GetForSkill: getForSkill,
        GetState: getState,
        Roll: roll
    };
}());

class TokenNoteReference {
    constructor(data) {
        this.createEmpty();
        if (data != undefined) {
            if (typeof data == "string") {
                this.importStringifiedJson(data);
            } else {
                this.importJson(data);
            }
        }
    }

    importStringifiedJson(stringifiedJSON) {
        if (stringifiedJSON == undefined || stringifiedJSON == "") {
            return;
        }
        try {
            let json = JSON.parse(stringifiedJSON);
            this.importJson(json);
        } catch {
            Debug.LogError("[TokenNoteReference] Unable to parse token note JSON");
        }
    }

    createEmpty() {
        this.statusHandler = new StatusHandler();
        this.surges = {current: 0, max: 0};
        this.vitality = {current: 0, max: 0};
        this.teamIndex = 0;
        this.personality = "";
        this.defenses = undefined;
        this.damageResist = undefined;
        this.displayStyle = undefined;
        this.displayName = undefined;
    }

    importJson(json) {
        if (json.statusHandler == undefined) {
            this.statusHandler = new StatusHandler();
        } else {
            this.statusHandler = new StatusHandler(json.statusHandler);
        }
        this.surges = json.surges == undefined ? {current: 0, max: 0} : json.surges;
        this.vitality = json.vitality == undefined ? {current: 0, max: 0} : json.vitality;
        this.teamIndex = json.teamIndex ?? 0;
        this.personality = json.personality ?? "";
        this.defenses = json.defenses;
        this.damageResist = json.damageResist;
        this.displayStyle = json.displayStyle;
        this.displayName = json.displayName;
    }
}

var TargetReference = TargetReference || (function () {
    'use strict';

    var schemaVersion = "0.1.4",

        checkInstall = function () {
            if (!state.hasOwnProperty('TargetReference') || state.TargetReference.version != schemaVersion) {
                log(`Setting Wuxing Target version to v${schemaVersion}`);
                state.TargetReference = {
                    version: schemaVersion,
                    activeCharacters: getDefaultActiveCharacters()
                };
            }
        },

        // Input Commands
        // ---------------------------

        handleInput = function (msg, tag, content) {
            switch (tag) {
                case "!actcheck":
                    commandCheckActiveTargets(msg);
                    break;
                case "!actadd":
                    commandAddCharacter(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!actrem":
                    commandRemoveCharacter(msg, TokenReference.GetTokenTargetDataArray(msg));
                    break;
                case "!actclr":
                    commandClearActiveTargets();
                    break;
                case "!tokenoptions":
                    commandShowTokenOptions(msg);
                    break;
                case "!conflictoptions":
                    commandShowConflictOptions(msg);
                    break;
                // !partyoptions is its old name, kept for existing macros.
                case "!adventureoptions":
                case "!partyoptions":
                    commandShowAdventureOptions(msg);
                    break;
                case "!conflictadd":
                    commandConflictAdd(msg, TokenReference.GetTokenTargetDataArray(msg), content, false);
                    break;
                case "!conflictjoin":
                    commandConflictAdd(msg, TokenReference.GetTokenTargetDataArray(msg), content, true);
                    break;
                case "!conflictremove":
                    commandConflictRemove(msg, TokenReference.GetTokenTargetDataArray(msg));
                    break;
                case "!conflictclear":
                    if (!state.WuxConflictManager.conflictType) {
                        resetPreparedTokens();
                    }
                    clearActiveTargetData();
                    commandShowConflictOptions(msg);
                    break;
                case "!mcheckstatus":
                    content = getMessageTarget(content);
                    commandCheckStatus(msg, content.targets);
                    break;
                case "!tconflictstate":
                    commandSetConflictState(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!taddtoconflict":
                    commandAddToConflict(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!tss":
                    commandSetRequestCheck(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!tinfluence":
                    commandSetInfluence(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!tsetadv":
                    commandSetAdvantage(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!tpp":
                    commandAddTrainingPoints(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!txp":
                    commandAddExperience(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!tqi":
                case "!ten": // its old name, for macros
                    commandAddEnergy(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!tmovereset":
                    commandResetMoveCharge(msg, TokenReference.GetTokenTargetDataArray(msg));
                    break;
                case "!tmove":
                    commandAddMoveCharge(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!tdash":
                    commandAddDash(msg, TokenReference.GetTokenTargetDataArray(msg));
                    break;
                case "!tfullheal":
                    commandFullHeal(msg, TokenReference.GetTokenTargetDataArray(msg));
                    break;
                case "!pfullheal":
                    content = getTeamTargets(content);
                    commandFullHeal(msg, content.targets);
                    break;
                case "!thealsurge":
                    commandHealSurge(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!phealsurge":
                    content = getTeamTargets(content);
                    commandHealSurge(msg, content.targets, content.content);
                    break;
                case "!thealvit":
                    commandHealVitality(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!twound":
                    commandAddWounds(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!phealvit":
                    content = getTeamTargets(content);
                    commandHealVitality(msg, content.targets, content.content);
                    break;
                case "!tconditional":
                    commandTargetConditional(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!tresetsocial":
                    commandResetSocial(msg, TokenReference.GetTokenTargetDataArray(msg));
                    break;
                case "!maddstatus":
                    content = getMessageTarget(content);
                    commandAddStatus(msg, content.targets, content.content);
                    break;
                case "!mremstatus":
                    content = getMessageTarget(content);
                    commandRemoveStatus(msg, content.targets, content.content);
                    break;
                case "!tshownames":
                    commandShowNames(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!tdetails":
                    commandUpdateCombatDetails(msg, TokenReference.GetTokenTargetDataArray(msg));
                    break;
                case "!ttooltip":
                    commandShowTooltip(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!tharddetails":
                    commandUpdateCombatDetailsHard(msg, TokenReference.GetTokenTargetDataArray(msg));
                    break;
                case "!treset":
                    commandResetToken(msg, TokenReference.GetTokenTargetDataArray(msg));
                    break;
                case "!tshowgroup":
                    commandShowGroup(msg.who, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!cshowgroup":
                    content = getCharacterSheetTarget(content);
                    commandShowGroup(msg.who, content.targets, content.content);
                    break;
                case "!tskillgroupcheck":
                    commandRollSkillGroupCheck(msg.who, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
                case "!cskillgroupcheck":
                    content = getCharacterSheetTarget(content);
                    commandRollSkillGroupCheck(msg.who, content.targets, content.content);
                    break;
                case "!tnotice":
                    commandRankSkillCheck(msg, "Skill_Notice");
                    break;
                case "!tempathy":
                    commandRankSkillCheck(msg, "Skill_Empathy");
                    break;
                case "!tphysique":
                    commandRankSkillCheck(msg, "Skill_Physique");
                    break;
                case "!intro":
                    commandIntroduce(msg, TokenReference.GetTokenTargetDataArray(msg));
                    break;
                case "!tgenname":
                    commandGenerateName(msg, TokenReference.GetTokenTargetDataArray(msg), content);
                    break;
            }
        },

        commandCheckActiveTargets = function (msg) {
            if (state.WuxConflictManager == undefined || state.WuxConflictManager.teams == undefined) {
                let messageObject = new SystemInfoMessage("No active conflict.");
                messageObject.setSender("System");
                WuxMessage.SendToSenderAndGM(messageObject, msg);
                return;
            }

            if (state.TargetReference.activeCharacters.length == 0) {
                let messageObject = new SystemInfoMessage("No active characters.");
                messageObject.setSender("System");
                WuxMessage.SendToSenderAndGM(messageObject, msg);
                return;
            }

            let allyTeam = getActiveTargetsOnTeam(0);
            let enemyTeam = getActiveTargetsOnTeam(1);
            let outputMessage = [];
            outputMessage.push(`Ally Team: ${getTargetListNames(allyTeam, true)}`);
            outputMessage.push(`Enemy Team: ${getTargetListNames(enemyTeam, true)}`);
            let otherTeam = getActiveTargetsOnTeam(2);
            if (otherTeam.length > 0) {
                outputMessage.push(`Other Team: ${getTargetListNames(otherTeam, true)}`);
            }

            let messageObject = new SystemInfoMessage(outputMessage);
            messageObject.setSender("System");
            WuxMessage.SendToSenderAndGM(messageObject, msg);
        },

        commandAddCharacter = function (msg, targets, teamIndex) {
            teamIndex = getValidTeamIndex(teamIndex);
            nameUnnamedGenerics(targets);
            _.each(targets, function (tokenTargetData) {
                tokenTargetData.setTeamIndex(teamIndex);
                addToActiveCharacters(tokenTargetData);
            });

            sendTokenUpdateMessage(msg, targets, ` added as ${state.WuxConflictManager.teams[teamIndex].name} unit(s)`);
        },

        commandRemoveCharacter = function (msg, targets) {
            _.each(targets, function (tokenTargetData) {
                removeActiveTargetData(tokenTargetData.tokenId);
            });
            sendTokenUpdateMessage(msg, targets, " removed from active characters");
        },

        commandClearActiveTargets = function () {
            clearActiveTargetData();
        },

        getCharacterSheetTarget = function (content) {
            let output = {
                content: "",
                targets: []
            }
            let contentSplit = content.split("@@@");
            output.content = contentSplit[1];

            let target = getTargetDataByName(contentSplit[0]);
            if (target != undefined) {
                output.targets.push(target);
            }

            return output;
        },

        getMessageTarget = function (content) {
            let output = {
                content: "",
                targets: []
            }
            let contentSplit = content.split("@@@");
            output.content = contentSplit[1];

            let target = getTokenTargetData(contentSplit[0]);
            if (target != undefined) {
                output.targets.push(target);
            }

            return output;
        },

        getTeamTargets = function (content) {
            let output = {
                content: "",
                targets: []
            }
            let contentSplit = content.split("@@@");
            output.content = contentSplit[1];

            let target = getActiveTargetsOnTeam(contentSplit[0]);
            if (target != undefined) {
                output.targets.push(target);
            }

            return output;
        },

        // !tokenoptions - whispers the sender a card of buttons for the selected token(s), laid out
        // by importance: the main actions large, then the sections used during play, and the
        // rarely used ones as links under Manage.
        commandShowTokenOptions = function (msg) {
            let sender = msg.who;
            let isGM = playerIsGM(msg.playerid);
            let conflictType = state.WuxConflictManager.conflictType;
            let inConflict = conflictType == "Battle" || conflictType == "Social";
            let output = tokenOptionHeader("Token Options", getConflictPhaseText());

            // Main actions: the turn during a conflict. Organizing one is the GM's !conflictoptions;
            // players can still get their own tokens ready and join as Allies.
            if (inConflict) {
                output += tokenOptionGrid(2, [
                    tokenOptionButton("▶ Start Turn", "startturn", "primary"),
                    tokenOptionButton("■ End Turn", "endturn", "primary")
                ]);
            } else if (!isGM) {
                output += tokenOptionGrid(2, [
                    tokenOptionButton("Prep Battle", `tconflictstate Battle@0`, "primary"),
                    tokenOptionButton("Prep Social", `tconflictstate Social@0`, "primary")
                ]);
            }

            let conditionals = `Aflame|Angered|Bleeding|Frightened|Willbreak Cast`;
            let effectButtons = [];
            if (inConflict) {
                effectButtons.push(tokenOptionButton("Condition", `tconditional ?{Choose your conditional|${conditionals}}`));
            }
            effectButtons.push(tokenOptionButton("Advantage", `tsetadv ?{Set Advantage value. Negative values become disadvantage|1}`));

            switch (conflictType) {
                case "Battle":
                    let healButtons = [];
                    if (isGM) {
                        healButtons.push(tokenOptionButton("Full", "tfullheal"));
                    }
                    healButtons.push(tokenOptionButton("Surge", "thealsurge ?{How much surge to add?|1}"));
                    healButtons.push(tokenOptionButton("Vitality", "thealvit ?{How much vitality to add?|1}"));
                    healButtons.push(tokenOptionButton("Wounds", "twound ?{How many Wounds to add? Negative heals them|-1}"));
                    healButtons.push(tokenOptionButton("Qi", "ten ?{How much qi to add?|1}"));
                    output += tokenOptionSection("Heal") + tokenOptionGrid(3, healButtons);
                    break;
                case "Social":
                    let requestTypes = WuxDef.Filter([new DatabaseFilterData("group", "RequestType")]);
                    let requestList = requestTypes.map(function (requestType) { return requestType.getTitle(); }).join("|");
                    let socialButtons = [];
                    socialButtons.push(tokenOptionButton("Qi", "ten ?{How much qi to add?|1}"));
                    socialButtons.push(tokenOptionButton("Request", `tss ?{Set the difficulty of the request|${requestList}}`));
                    socialButtons.push(tokenOptionButton("Influence", "tinfluence ?{Set the influence level of the character|0}"));
                    if (isGM) {
                        socialButtons.push(tokenOptionButton("Reset Social", "tresetSocial", "danger"));
                    }
                    output += tokenOptionSection("Social") + tokenOptionGrid(3, socialButtons);
                    break;
            }
            output += tokenOptionSection("Effects") + tokenOptionGrid(2, effectButtons);

            let tokenLinks = [];
            if (inConflict && !isGM) {
                tokenLinks.push(tokenOptionLink("Prep", `tconflictstate ${conflictType}@0`));
            }
            if (isGM) {
                tokenLinks.push(tokenOptionLink("Update", "tharddetails"));
                tokenLinks.push(tokenOptionLink("Reset", "treset", "danger"));
            }
            tokenLinks.push(tokenOptionLink("Tooltip", "ttooltip"));
            let nameLinks = [tokenOptionLink("Show/Hide", "tshownames toggle")];
            if (isGM) {
                nameLinks.push(tokenOptionLink("Generate", "tgenname"));
            }
            output += tokenOptionSection("Manage");
            output += tokenOptionLinks("Token", tokenLinks);
            output += tokenOptionLinks("Names", nameLinks);
            if (!isGM) {
                output += tokenOptionLinks("Combat", [tokenOptionLink("Add", "taddtoconflict 0")]);
            }
            if (isGM) {
                output += tokenOptionLinks("Rewards", [
                    tokenOptionLink("Give TP", `tpp ?{Amount of TP|0}`),
                    tokenOptionLink("Give XP", `txp ?{Amount of XP|0}`)
                ]);
            }

            sendTokenOptionsCard(output, sender);
        },

        // !conflictoptions - whispers the sender the card that organizes a conflict, laid out like
        // !tokenoptions. Before one: pick its type, add the selected tokens to teams, start it.
        // During one: its next step, the teams, and ending it.
        commandShowConflictOptions = function (msg) {
            sendConflictOptions(msg.who, playerIsGM(msg.playerid));
        },

        // The GM's card, whoever set off what is showing it.
        showConflictOptionsToGM = function () {
            sendConflictOptions("GM", true);
        },

        sendConflictOptions = function (sender, isGM) {
            let conflict = state.WuxConflictManager;
            let inConflict = conflict.conflictType == "Battle" || conflict.conflictType == "Social";
            let nextStep = !inConflict ? "" : (!conflict.initiativeRolled ? "rollinit" : (conflict.isRoundUpdate ? "endroundupdate" : "startround"));
            let types = ["Battle", "Social"];

            let output = tokenOptionHeader("Conflict Options", getConflictPhaseText());
            if (inConflict) {
                let turnSteps = [["End Upkeep", "endroundupdate"], ["Next Round", "startround"]];
                if (isGM) {
                    turnSteps.unshift(["Roll Init", "rollinit"]);
                }
                let next = turnSteps.find(step => step[1] == nextStep);
                if (next != undefined) {
                    output += tokenOptionGrid(1, [tokenOptionButton(`${next[0]} ▶`, next[1], "primary")]);
                }
                let otherSteps = turnSteps.filter(step => step[1] != nextStep)
                    .map(step => tokenOptionButton(step[0], step[1]));
                output += tokenOptionGrid(otherSteps.length, otherSteps);
                output += tokenOptionGrid(2, [
                    tokenOptionButton("Conflict XP", "conflictxp"),
                    tokenOptionButton("End Conflict", "endcombat", "danger")
                ]);
                if (isGM) {
                    output += tokenOptionSection("Teams") + getConflictTeams(true);
                }
            } else {
                output += tokenOptionSection("1 · Type") + tokenOptionGrid(2, types.map(
                    type => tokenOptionButton(type, `cmbsettype ${type}`, conflict.setupType == type ? "primary" : undefined)));
                if (isGM) {
                    output += tokenOptionSection("2 · Teams") + getConflictTeams(false);
                }
                let startButtons = [tokenOptionButton(
                    `Start ${conflict.setupType || "Conflict"} ▶`, "cmbstart", conflict.setupType ? "primary" : undefined)];
                if (isGM) {
                    startButtons.unshift(tokenOptionButton(`${conflict.healOnStart ? "☑" : "☐"} Full heal for battle`, "cmbhealonstart", conflict.healOnStart ? "on" : undefined));
                }
                if (isGM && (conflict.setupType || hasActiveTargets())) {
                    startButtons.push(tokenOptionButton("Cancel", "cmbcancel", "danger"));
                }
                output += tokenOptionSection("3 · Start") + tokenOptionGrid(1, startButtons);
            }

            let manageLinks = "";
            if (inConflict) {
                manageLinks += tokenOptionLinks("Restart as", types.map(type => tokenOptionLink(type, `cmbstart ${type}`)));
            }
            if (!isGM) {
                manageLinks += tokenOptionLinks("Teams", [
                    tokenOptionLink("Check", "actcheck"),
                    tokenOptionLink("Clear All", "actclr", "danger")
                ]);
            }
            if (manageLinks) {
                output += tokenOptionSection("Manage") + manageLinks;
            }

            sendTokenOptionsCard(output, sender);
        },

        // !adventureoptions - whispers the sender what the party does outside a conflict. Players
        // get the ones anyone may use. Everything about a conflict is on !conflictoptions, and
        // foraging is on the Exploration Options that Explore brings up.
        commandShowAdventureOptions = function (msg) {
            let sender = msg.who;
            let isGM = playerIsGM(msg.playerid);
            let area = state.WuxAdventureState || {};

            let output = tokenOptionHeader("Adventure Options", "");

            if (isGM) {
                output += tokenOptionSection("Checks") + tokenOptionGrid(2, [
                    tokenOptionButton("Notice", "tnotice"),
                    tokenOptionButton("Empathy", "tempathy"),
                    tokenOptionButton("Physique", "tphysique"),
                    tokenOptionButton("Lore", "tskillgroupcheck Lore")
                ]);
            }

            output += tokenOptionSection("Journey");
            // The set area, as !explore will post it.
            const areaLines = [["Location", area.currentLocation || "Not set"]];
            if (area.currentLocation) {
                areaLines.push(["Water", area.waterSource || "No Water"], ["Items", area.itemDensity || "Normal"]);
            }
            // Laid out as the link rows are, so the values line up with the links.
            output += areaLines.map(function (line) {
                return tokenOptionLinks(line[0], [line[1]]);
            }).join("");
            if (isGM) {
                output += tokenOptionGrid(3, [
                    tokenOptionButton("Set Area", "setarea"),
                    tokenOptionButton("Explore", "explore", "primary"),
                    tokenOptionButton("Rest", "rest")
                ]);
            }
            output += tokenOptionLinks("Area", [
                tokenOptionLink("Current Area", "explorationoptions"),
                tokenOptionLink("Materials", "seematerials")
            ]);
            if (isGM) {
                output += tokenOptionLinks("Harmony", [
                    tokenOptionLink("Passion", "passion"),
                    tokenOptionLink("Hungry", "wenthungry"),
                    tokenOptionLink("No Sleep", "nosleep")
                ]);
                output += tokenOptionLinks("Health", [tokenOptionLink("Poisons", "poisons")]);
                output += tokenOptionLinks("Rewards", [
                    tokenOptionLink("Give TP", `tpp ?{Amount of TP|0}`),
                    tokenOptionLink("Give XP", `txp ?{Amount of XP|0}`)
                ]);
            }

            output += tokenOptionSection("Cook");
            let cookLinks = [tokenOptionLink("View Pot", "viewcooking")];
            if (isGM) {
                output += tokenOptionGrid(2, [
                    tokenOptionButton("Start Cooking", "startcooking"),
                    tokenOptionButton("End Cooking", "endcooking", "danger")
                ]);
                const meals = WuxItems.Filter([new DatabaseFilterData("group", "Meal")]);
                if (meals.length > 0) {
                    const mealOptions = meals.map(function (m) { return m.name; }).join("|");
                    cookLinks.unshift(tokenOptionLink("Meal", `givemeal ?{Choose Meal|${mealOptions}}|||?{Savoury?|No|Yes,savoury}`));
                }
            }
            output += tokenOptionLinks("More", cookLinks);

            // Whoever has locked in can be let back in to change their ingredients.
            const cooking = state.WuxCookingEvent || {};
            const lockedCooks = cooking.active
                ? Object.values(cooking.tokens).filter(function (cook) { return cook.lockedIn; })
                : [];
            if (isGM && lockedCooks.length > 0) {
                output += tokenOptionLinks("Unlock", lockedCooks.map(function (cook) {
                    return tokenOptionLink(cook.displayName || cook.charName, `unlockingredients ${cook.charId}`);
                }));
            }

            if (!isGM) {
                output += tokenOptionSection("Manage") + tokenOptionLinks("Conflict", [
                    tokenOptionLink("Conflict Options", "conflictoptions")
                ]);
            }

            sendTokenOptionsCard(output, sender);
        },

        getTeamStyle = function (teamIndex) {
            return ["ally", "foe", "other"][teamIndex];
        },

        // The buttons that add the selected tokens to a team, and who is on each team. In a running
        // conflict, adding also sets the token up for it; the "No reset" links join it as it is.
        getConflictTeams = function (inConflict) {
            let teams = state.WuxConflictManager.teams;
            let output = `<div class="sheet-wuxOptNote">Select tokens, then add them to a team</div>`;
            output += tokenOptionTeamRow("Add", teams.map(
                (team, index) => tokenOptionButton(team.name, `conflictadd ${index}`, getTeamStyle(index))));
            teams.forEach(function (team, index) {
                let counts = new Map();
                getActiveTargetsOnTeam(index).forEach(function (tokenTargetData) {
                    let name = tokenTargetData.displayName;
                    counts.set(name, (counts.get(name) || 0) + 1);
                });
                let names = Array.from(counts, ([name, count]) => count > 1 ? `${name} ×${count}` : name).join(", ");
                output += `<div class="sheet-wuxOptRoster"><span class="sheet-wuxOptRosterTeam sheet-wuxOpt${["Ally", "Foe", "Other"][index]}">${team.name}</span><span>${names || "—"}</span></div>`;
            });
            if (inConflict) {
                output += tokenOptionLinks("No reset", teams.map(
                    (team, index) => tokenOptionLink(team.name, `conflictjoin ${index}`, getTeamStyle(index))));
            }
            output += tokenOptionLinks("Tokens", [
                tokenOptionLink("Remove", "conflictremove", "danger"),
                tokenOptionLink("Clear All", "conflictclear", "danger")
            ]);
            return output;
        },

        // The selected tokens join a team and are set up for the conflict's type straight away,
        // unless keepToken. With no type chosen yet, choosing one sets them up.
        commandConflictAdd = function (msg, targets, content, keepToken) {
            if (targets.length == 0) {
                let warningMessage = new SystemInfoMessage("Select the tokens to add first.");
                warningMessage.setSender("System");
                WuxMessage.SendToSenderAndGM(warningMessage, msg);
                return;
            }
            let conflictType = TokenTargetData.preparedType();
            let teamIndex = getValidTeamIndex(content);
            if (conflictType && !keepToken) {
                setTokensForConflict(targets, conflictType, teamIndex, true);
            } else {
                addTokensToTeam(targets, teamIndex);
            }
            commandShowConflictOptions(msg);
        },

        commandConflictRemove = function (msg, targets) {
            _.each(targets, function (tokenTargetData) {
                // Before the start, taking a token out also undoes its setup.
                if (!state.WuxConflictManager.conflictType && getPreparedTokens()[tokenTargetData.tokenId]) {
                    undoPreparedToken(tokenTargetData);
                }
                removeActiveTargetData(tokenTargetData.tokenId);
            });
            commandShowConflictOptions(msg);
        },

        getConflictPhaseText = function () {
            let conflict = state.WuxConflictManager;
            if (conflict.conflictType != "Battle" && conflict.conflictType != "Social") {
                return conflict.setupType ? `Setting up ${conflict.setupType}` : "No conflict";
            }
            return `${conflict.conflictType} · Round ${conflict.round}`;
        },

        sendTokenOptionsCard = function (output, sender) {
            let senderMessage = new SystemInfoMessage(output);
            senderMessage.setSender(sender);
            WuxMessage.Send(senderMessage, sender);
        },

        commandCheckStatus = function (msg, targets) {
            _.each(targets, function (tokenTargetData) {
                // Reads everything the tooltip is built from; nothing is written.
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.refreshCombatDetails(attributeHandler);
                let outputMessage = tokenTargetData.combatDetails.combatDetails.printStatCard(tokenTargetData.displayName);
                let tokenNoteReference = tokenTargetData.getNoteReference();
                outputMessage += tokenNoteReference.statusHandler.getStatusDetailsMessage(tokenTargetData, "All", true);
                
                let messageObject = new SystemInfoMessage(outputMessage);
                messageObject.setSender("System");
                WuxMessage.SendToSender(messageObject, msg);
            });
        },

        tokenOptionHeader = function (title, phase) {
            return `<div class="sheet-wuxOptHeader"><span class="sheet-wuxOptTitle">${title}</span><span class="sheet-wuxOptPhase">${phase}</span></div>`;
        },

        tokenOptionSection = function (title) {
            return `<div class="sheet-wuxCardSection"><span class="sheet-wuxCardSectionTitle">${title}</span></div>`;
        },

        // Buttons of equal width, the given number (1 to 3) to a row.
        tokenOptionGrid = function (columns, buttons) {
            return `<div class="sheet-wuxOptGrid sheet-wuxOptGrid${columns}">${buttons.join("")}</div>`;
        },

        // A labeled line with one button for each team.
        tokenOptionTeamRow = function (label, buttons) {
            return `<div class="sheet-wuxOptTeams"><span class="sheet-wuxOptTeamLabel">${label}</span>${buttons.join("")}</div>`;
        },

        // style (optional): "primary" for a main action, "danger" for one that undoes things, "on"
        // for a setting that is switched on, or a team's color ("ally", "foe", "other").
        getTokenOptionStyle = function (style) {
            let styleClasses = {
                primary: " sheet-wuxOptPrimary", danger: " sheet-wuxOptDanger", on: " sheet-wuxOptOn",
                ally: " sheet-wuxOptAlly", foe: " sheet-wuxOptFoe", other: " sheet-wuxOptOther"
            };
            return styleClasses[style] || "";
        },

        tokenOptionButton = function (name, message, style) {
            return `<span class="sheet-wuxOptBtn${getTokenOptionStyle(style)}">[${name}](!${message})</span>`;
        },

        // A labeled line of small text links, for what is rarely used.
        tokenOptionLinks = function (label, links) {
            return `<div class="sheet-wuxOptLinks"><span class="sheet-wuxOptLabel">${label}</span>${links.join("")}</div>`;
        },

        tokenOptionLink = function (name, message, style) {
            return `<span class="sheet-wuxOptLink${getTokenOptionStyle(style)}">[${name}](!${message})</span>`;
        },

        // 0 Ally, 1 Enemy, 2 Other; anything else counts as Ally.
        getValidTeamIndex = function (value) {
            let teamIndex = parseInt(value);
            return state.WuxConflictManager.teams[teamIndex] != undefined ? teamIndex : 0;
        },

        // Which type each token in the conflict has been set up for, by token id. Kept apart from
        // the token data, which outlives the conflict.
        getPreparedTokens = function () {
            let activeCharacters = state.TargetReference.activeCharacters;
            activeCharacters.prepared = activeCharacters.prepared || {};
            return activeCharacters.prepared;
        },

        isSetUpForBattle = function (tokenId) {
            return getPreparedTokens()[tokenId] === "Battle";
        },

        // Sets a token up for the conflict type. canHeal: the GM's full heal for battle applies.
        prepareToken = function (tokenTargetData, conflictType, canHeal) {
            let prepared = getPreparedTokens();
            let previousType = prepared[tokenTargetData.tokenId];
            // Before a token's first setup, so that setup can then add the statuses a meal or
            // rest has queued on the sheet for this battle.
            if (canHeal && previousType == undefined && isFullHealOn(conflictType)) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                clearStatuses(tokenTargetData, attributeHandler, []);
                attributeHandler.run();
            }
            // The third bar is only the social one's.
            if (previousType == "Social" && conflictType != "Social") {
                tokenTargetData.setBar(3, undefined, true, true);
            }
            let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
            TokenReference.SetTokenForConflict(conflictType, tokenTargetData, attributeHandler);
            attributeHandler.run();
            prepared[tokenTargetData.tokenId] = conflictType;
            if (canHeal) {
                healForBattle(tokenTargetData);
            }
        },

        isFullHealOn = function (conflictType) {
            return !!state.WuxConflictManager.healOnStart && conflictType == "Battle";
        },

        clearStatuses = function (tokenTargetData, attributeHandler, keptNames) {
            tokenTargetData.removeAllStatus(attributeHandler, keptNames);
            if (tokenTargetData.getInjured()) {
                tokenTargetData.setInjured(false, attributeHandler);
            }
        },

        getPresetStatuses = function () {
            return WuxDef.Filter([new DatabaseFilterData("group", "Status")]).filter(def => def.presetStatus);
        },

        // With full heal on, for a token set up for battle: HP and Will to full and its statuses
        // removed, all but those queued for this battle. Its Vitality is refilled by the setup
        // itself; Surges and Wounds are left as they are.
        healForBattle = function (tokenTargetData) {
            if (!isFullHealOn(getPreparedTokens()[tokenTargetData.tokenId])) {
                return;
            }
            let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
            tokenTargetData.setHpToFull(attributeHandler);
            tokenTargetData.setWillToFull(attributeHandler);
            clearStatuses(tokenTargetData, attributeHandler, getPresetStatuses().map(def => def.name));
            attributeHandler.run();
        },

        // Undoing a setup hands the queued statuses back to the sheet, for the next battle.
        // Exhausted and ranked ones were never taken off it.
        returnQueuedStatuses = function (tokenTargetData) {
            let statusHandler = tokenTargetData.getNoteReference().statusHandler;
            let queued = getPresetStatuses().filter(
                def => !def.hasRanks && def.name != "Stat_Exhausted" && statusHandler.hasStatus(def.name));
            if (queued.length == 0) {
                return;
            }
            let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
            queued.forEach(function (def) {
                attributeHandler.addUpdate(def.getVariable(), "on");
                tokenTargetData.removeStatus(attributeHandler, def.name);
            });
            attributeHandler.run();
        },

        undoPreparedToken = function (tokenTargetData) {
            returnQueuedStatuses(tokenTargetData);
            TokenReference.ResetTokenDisplay(tokenTargetData);
        },

        // Sets up whoever in the conflict isn't yet set up for this type, or everyone with isForced.
        prepareActiveTokens = function (conflictType, isForced) {
            iterateOverActiveTargetData(function (tokenTargetData) {
                if (isForced || getPreparedTokens()[tokenTargetData.tokenId] !== conflictType) {
                    prepareToken(tokenTargetData, conflictType, true);
                }
            });
        },

        healPreparedTokens = function () {
            iterateOverActiveTargetData(healForBattle);
        },

        resetPreparedTokens = function () {
            iterateOverActiveTargetData(function (tokenTargetData) {
                if (getPreparedTokens()[tokenTargetData.tokenId]) {
                    undoPreparedToken(tokenTargetData);
                }
            });
        },

        addTokensToTeam = function (targets, teamIndex) {
            nameUnnamedGenerics(targets);
            _.each(targets, function (tokenTargetData) {
                tokenTargetData.setTeamIndex(teamIndex);
                addToActiveCharacters(tokenTargetData);
            });
        },

        setTokensForConflict = function (targets, conflictType, teamIndex, canHeal) {
            nameUnnamedGenerics(targets);
            _.each(targets, function (tokenTargetData) {
                tokenTargetData.setTeamIndex(teamIndex);
                addToActiveCharacters(tokenTargetData);
                prepareToken(tokenTargetData, conflictType, canHeal);
            });
        },

        commandSetConflictState = function (msg, targets, content) {
            let contentSplit = content.split("@");
            let conflictState = contentSplit[0];
            let teamIndex = getValidTeamIndex(contentSplit[1]);

            // Players use this too, so it never heals in the middle of a fight.
            setTokensForConflict(targets, conflictState, teamIndex, !state.WuxConflictManager.conflictType);

            sendTokenUpdateMessage(msg, targets, ` set to ${conflictState} state as ${state.WuxConflictManager.teams[teamIndex].name} unit(s)`);
        },

        // Adds a token to a team and to the active conflict without running battle/social
        // setup — for tokens that are already prepped and shouldn't have their bars/statuses reset.
        commandAddToConflict = function (msg, targets, content) {
            let teamIndex = getValidTeamIndex(content);

            addTokensToTeam(targets, teamIndex);

            sendTokenUpdateMessage(msg, targets, ` added to conflict as ${state.WuxConflictManager.teams[teamIndex].name} unit(s) without resetting their token`);
        },

        commandSetRequestCheck = function (msg, targets, content) {
            let requestTypes = WuxDef.Filter([new DatabaseFilterData("group", "RequestType")]);
            let favorValue = 0;
            for (let i = 0; i < requestTypes.length; i++) {
                if (content == requestTypes[i].getTitle()) {
                    favorValue = requestTypes[i].formula.getValue();
                    break;
                }
            }
            
            if (favorValue == 0) {
                Debug.LogError(`Could not find request type ${content}`);
                return;
            }
            
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.setMaxFavor(attributeHandler, favorValue);
                attributeHandler.run();
            });
            sendTokenUpdateMessage(msg, targets, ` Request set to ${content}. Max Favor set to ${favorValue}.`);
        },
        
        // Above 0 sets Agreeable to that rank, below 0 sets Oppositional, 0 clears both. The rank
        // replaces the old one, and is always stored as a positive number.
        commandSetInfluence = function (msg, targets, content) {
            let influence = parseInt(content);
            let rank = Math.abs(influence);
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                if (influence > 0) {
                    tokenTargetData.removeStatus(attributeHandler, "Stat_Oppositional");
                    tokenTargetData.setStatus(attributeHandler, "Stat_Agreeable", rank);
                }
                else if (influence < 0) {
                    tokenTargetData.removeStatus(attributeHandler, "Stat_Agreeable");
                    tokenTargetData.setStatus(attributeHandler, "Stat_Oppositional", rank);
                }
                else {
                    tokenTargetData.removeStatus(attributeHandler, "Stat_Agreeable");
                    tokenTargetData.removeStatus(attributeHandler, "Stat_Oppositional");
                }
                attributeHandler.run();
            });
            
            if (influence > 0) {
                sendTokenUpdateMessage(msg, targets, `: Set ${WuxDef.GetTitle("Stat_Agreeable")} Rank ${rank}`);
            }
            else if (influence < 0) {
                sendTokenUpdateMessage(msg, targets, `: Set ${WuxDef.GetTitle("Stat_Oppositional")} Rank ${rank}`);
            }
            else {
                sendTokenUpdateMessage(msg, targets, `: Removed all Influence modifiers`);
            }
        },

        commandSetAdvantage = function (msg, targets, content) {
            let value = parseInt(content);
            if (!isNaN(value) || value == 0) {
                value = false;
            }
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.setAdvantageIcon(content);
                attributeHandler.run();
            });

            sendTokenUpdateMessage(msg, targets, `: ${content} ${WuxDef.GetTitle("Qi")}`);
        },

        commandAddTrainingPoints = function (msg, targets, content) {
            let value = parseInt(content);
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.addModNoCap("PP", attributeHandler, value,
                    function (results, attrHandler, attributeVar) {
                        attrHandler.addUpdate(attributeVar, results.newValue, false);
                    });
                attributeHandler.run();
            });

            sendTokenUpdateMessage(msg, targets, `: ${value >= 0 ? "+" : "-"}${value} PP`);
        },

        commandAddExperience = function (msg, targets, content) {
            let value = parseInt(content);
            let xpDefinition = WuxDef.Get("XP");
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.addModNoCap("XP", attributeHandler, value,
                    function (results, attrHandler, attributeVar) {
                        attrHandler.addUpdate(attributeVar, results.newValue, false);
                    });
                attributeHandler.run();
            });

            sendTokenUpdateMessage(msg, targets, `: ${value >= 0 ? "+" : "-"}${value} ${xpDefinition.getTitle()}`);
        },

        commandAddEnergy = function (msg, targets, content) {
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.addEnergy(attributeHandler, content);
                attributeHandler.run();
            });

            sendTokenUpdateMessage(msg, targets, `: ${content} QI`);
        },

        commandResetMoveCharge = function (msg, targets) {
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.setMoveCharge(attributeHandler, 0);
                attributeHandler.run();
            });

            sendTokenUpdateMessage(msg, targets, `: Move Charge reset`);
        },

        commandAddMoveCharge = function (msg, targets, content) {
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.addMoveCharge(attributeHandler, content);
                attributeHandler.run();
            });

            sendTokenUpdateMessage(msg, targets, `: ${content} Move Charge`);
        },

        commandAddDash = function (msg, targets) {
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.addDash(attributeHandler, function (results, attrHandler, attributeVar) {
                    attrHandler.addUpdate(attributeVar, results.newValue, false);
                    tokenTargetData.setTurnIcon(results.newValue);
                    sendTokenUpdateMessage(msg, [tokenTargetData], ` dashes for ${results.newValue}`);
                });
                attributeHandler.run();
            });
        },

        commandFullHeal = function (msg, targets) {
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.setHpToFull(attributeHandler);
                tokenTargetData.setWillToFull(attributeHandler);
                tokenTargetData.removeAllStatus(attributeHandler);
                if (tokenTargetData.getInjured()) {
                    // Back on their feet: clear the red injured tint (the Injured status goes with the rest).
                    tokenTargetData.setInjured(false, attributeHandler);
                }
                attributeHandler.run();
            });

            sendTokenUpdateMessage(msg, targets, `: fully healed`);
        },

        commandHealSurge = function (msg, targets, content) {
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.addSurge(attributeHandler, content);
                attributeHandler.run();
            });

            sendTokenUpdateMessage(msg, targets, `: ${content} Surge`);
        },

        commandHealVitality = function (msg, targets, content) {
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.addVitality(attributeHandler, content);
                attributeHandler.run();
            });

            sendTokenUpdateMessage(msg, targets, `: ${content} Vitality`);
        },

        commandAddWounds = function (msg, targets, content) {
            let value = parseInt(content);
            if (isNaN(value)) {
                return;
            }
            // Generic NPC tokens have none.
            targets = targets.filter(tokenTargetData => tokenTargetData.isCharacter());
            targets.forEach(tokenTargetData => Wounds.Add(tokenTargetData, value));
            sendTokenUpdateMessage(msg, targets, `: ${value > 0 ? "+" : ""}${value} ${WuxDef.GetTitle("Cmb_Wounds")}`);
        },

        commandTargetConditional = function (msg, targets, content) {
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                let tokenEffect = new TokenTargetEffectsData(tokenTargetData);
                // Same shape as the start-of-round effects (setStartRoundTokens,
                // WAPI-Combat.js): the condition effects read the token's status and
                // combat details, so they have to run once attributes are fetched,
                // not directly against the not-yet-populated handler.
                tokenTargetData.refreshCombatDetails(attributeHandler);

                attributeHandler.addGetAttrCallback(function (attrGetter) {
                    switch (content.trim()) {
                        case "Aflame":
                            tokenEffect.takeAflameEffect(attrGetter);
                            break;
                        case "Angered":
                            tokenEffect.takeAngeredEffect(attrGetter);
                            break;
                        case "Bleeding":
                            tokenEffect.takeBleedingEffect(attrGetter);
                            break;
                        case "Frightened":
                            tokenEffect.takeFrightenedEffect(attrGetter);
                            break;
                        case "Willbreak Cast":
                            tokenEffect.takeCastWillbreakEffect(attrGetter);
                            break;
                        default:
                            Debug.LogError(`[tconditional] Unknown conditional: ${content}`);
                    }
                });

                attributeHandler.addFinishCallback(function (attrGetter) {
                    let newAttributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                    tokenEffect.performDamageRolls(attrGetter, newAttributeHandler);
                    newAttributeHandler.addFinishCallback(function () {
                        if (tokenEffect.effectMessages.length > 0) {
                            let systemMessage = new SystemInfoMessage(tokenEffect.effectMessages);
                            systemMessage.setSender("System");
                            WuxMessage.Send(systemMessage);
                        }
                    });
                    newAttributeHandler.run();
                });
                attributeHandler.run();
            });
        },

        commandResetSocial = function (msg, targets) {
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.emptyFavor(attributeHandler);
                tokenTargetData.setWillToFull(attributeHandler);
                tokenTargetData.emptyImpatience(attributeHandler);
                tokenTargetData.removeAllStatus(attributeHandler);
                attributeHandler.run();
            });

            sendTokenUpdateMessage(msg, targets, `: social data reset`);
        },

        commandAddStatus = function (msg, targets, content) {
            let statusType = content.split(";")[0];
            let statusName = WuxDef.GetTitle(statusType);
            let statusValue = 0;
            if (content.split(";").length > 1) {
                statusValue = parseInt(content.split(";")[1]);
                statusName += ` [${statusValue}]`;
            }
            let blockedLines = [];
            let changedTargets = targets.filter(function (tokenTargetData) {
                let blocking = ActiveEffects.FindBlocking(tokenTargetData.charId, statusType);
                if (blocking != undefined) {
                    blockedLines.push(ActiveEffects.GetBlockedText(tokenTargetData.displayName, statusType, blocking));
                }
                return blocking == undefined;
            });
            _.each(changedTargets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.addStatus(attributeHandler, statusType, statusValue);
                attributeHandler.run();
            });
            if (blockedLines.length > 0) {
                let messageObject = new SystemInfoMessage(blockedLines);
                messageObject.setSender("System");
                WuxMessage.SendToSenderAndGM(messageObject, msg);
                if (changedTargets.length == 0) {
                    return;
                }
            }
            sendTokenUpdateMessage(msg, changedTargets, `: ${statusName} status added`);
        },
        
        commandRemoveStatus = function (msg, targets, content) {
            let statusType = content.split(";")[0];
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.removeStatus(attributeHandler, statusType);
                attributeHandler.run();
            });
            
            sendTokenUpdateMessage(msg, targets, `: ${WuxDef.GetTitle(statusType)} status removed`);
        },

        // !tshownames [hide|toggle] - shows (or, with "hide", hides) the nameplate of every
        // selected token. "toggle" shows them all if any is hidden, otherwise hides them all.
        // Uses the same showTokenName Prep4 Battle/Social does.
        commandShowNames = function (msg, targets, content) {
            let option = content.trim().toLowerCase();
            let isShown = option != "hide";
            if (option == "toggle") {
                isShown = _.some(targets, function (tokenTargetData) {
                    return !tokenTargetData.isTokenNameShown();
                });
            }
            _.each(targets, function (tokenTargetData) {
                tokenTargetData.showTokenName(isShown);
            });

            sendTokenUpdateMessage(msg, targets, isShown ? `: nameplate shown` : `: nameplate hidden`);
        },

        // !ttooltip [show|hide|toggle] - shows or hides the hover tooltip of every selected token.
        // "toggle" (the default) shows them all if any is hidden, otherwise hides them all.
        // Showing also rebuilds the tooltip so it is current when it appears. A token with no
        // display style (not prepped for a conflict) gets the Defenses one, a tooltip of its
        // defenses only; a prepped token keeps its Battle or Social style.
        commandShowTooltip = function (msg, targets, content) {
            let option = content.trim().toLowerCase();
            let isShown = option == "show";
            if (option != "show" && option != "hide") {
                isShown = _.some(targets, function (tokenTargetData) {
                    return !tokenTargetData.isTooltipShown();
                });
            }
            _.each(targets, function (tokenTargetData) {
                tokenTargetData.showTooltip(isShown);
                if (isShown) {
                    let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                    tokenTargetData.refreshCombatDetails(attributeHandler);
                    attributeHandler.addGetAttrCallback(function (attrHandler) {
                        let combatDetails = tokenTargetData.combatDetails;
                        combatDetails.setData(attrHandler);
                        combatDetails.setDataFromTokenNote(tokenTargetData.getNoteReference(), !tokenTargetData.isCharacter());
                        if (!combatDetails.hasDisplayStyle()) {
                            combatDetails.onUpdateDisplayStyle(attrHandler, "Defenses");
                        }
                        tokenTargetData.setCombatDetails(attrHandler);
                    });
                    attributeHandler.run();
                }
            });

            sendTokenUpdateMessage(msg, targets, isShown ? `: tooltip shown` : `: tooltip hidden`);
        },

        commandUpdateCombatDetails = function (msg, targets) {
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.refreshCombatDetails(attributeHandler);
                attributeHandler.addGetAttrCallback(function (attrHandler) {
                    tokenTargetData.setCombatDetails(attrHandler);
                });
                attributeHandler.run();
            });

            sendTokenUpdateMessage(msg, targets, `: tooltip updated`);
        },

        commandUpdateCombatDetailsHard = function (msg, targets) {
            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.refreshCombatDetails(attributeHandler);

                let affinityVar = WuxDef.GetVariable("Affinity");
                let crVar = WuxDef.GetVariable("CR");
                let jobVar = WuxDef.GetVariable("Forme_JobSlot");
                
                let braceVar = WuxDef.GetVariable("Def_Brace");
                let wardingVar = WuxDef.GetVariable("Def_Warding");
                let reflexVar = WuxDef.GetVariable("Def_Reflex");
                let evasionVar = WuxDef.GetVariable("Def_Evasion");
                let resolveVar = WuxDef.GetVariable("Def_Resolve");
                let insightVar = WuxDef.GetVariable("Def_Insight");
                let logicVar = WuxDef.GetVariable("Def_Logic");
                
                let surgeVar = WuxDef.GetVariable("Surge");
                let vitalityVar = WuxDef.GetVariable("Cmb_Vitality");
                let hvVar = WuxDef.GetVariable("Cmb_HV");
                let damageResVar = WuxDef.GetVariable("Cmb_DamageResist");
                let burnResVar = WuxDef.GetVariable("Cmb_BurnResist");
                let coldResVar = WuxDef.GetVariable("Cmb_ColdResist");
                let energyResVar = WuxDef.GetVariable("Cmb_EnergyResist");
                let forceResVar = WuxDef.GetVariable("Cmb_ForceResist");
                let piercingResVar = WuxDef.GetVariable("Cmb_PiercingResist");
                let psycheResVar = WuxDef.GetVariable("Cmb_PsycheResist");
                let speedVar = WuxDef.GetVariable("Cmb_Mv");
                let dashVar = WuxDef.GetVariable("Cmb_MvDash");
                let weaponDamageVar = WuxDef.GetVariable("WeaponDamageVal");
                attributeHandler.addAttribute([affinityVar, crVar, jobVar,
                    braceVar, wardingVar, reflexVar, evasionVar, resolveVar, insightVar, logicVar,
                    surgeVar, vitalityVar, hvVar, speedVar, dashVar, weaponDamageVar,
                    damageResVar, burnResVar, coldResVar, energyResVar, forceResVar, piercingResVar, psycheResVar]);
                attributeHandler.addGetAttrCallback(function (attrHandler) {
                    tokenTargetData.combatDetails.onUpdateAffinity(attrHandler, attrHandler.parseString(affinityVar, 0, false));
                    tokenTargetData.combatDetails.onUpdateCR(attrHandler, attrHandler.parseInt(crVar, 0, false));
                    tokenTargetData.combatDetails.onUpdateJob(attrHandler, attrHandler.parseString(jobVar, 0, false));
                    tokenTargetData.combatDetails.onUpdateDefenses(attrHandler, 
                        attrHandler.parseInt(braceVar, 0, false),
                        attrHandler.parseInt(wardingVar, 0, false),
                        attrHandler.parseInt(reflexVar, 0, false),
                        attrHandler.parseInt(evasionVar, 0, false),
                        attrHandler.parseInt(resolveVar, 0, false),
                        attrHandler.parseInt(logicVar, 0, false),
                        attrHandler.parseInt(insightVar, 0, false)
                        );
                    tokenTargetData.combatDetails.onUpdateSurges(attrHandler, attrHandler.parseInt(surgeVar, 0, false));
                    tokenTargetData.combatDetails.onUpdateMaxSurges(attrHandler, attrHandler.parseInt(surgeVar, 0, true));
                    tokenTargetData.combatDetails.onUpdateVitality(attrHandler, attrHandler.parseInt(vitalityVar, 0, false));
                    tokenTargetData.combatDetails.onUpdateMaxVitality(attrHandler, attrHandler.parseInt(vitalityVar, 0, true));
                    tokenTargetData.combatDetails.onUpdateHealValue(attrHandler, attrHandler.parseInt(hvVar, 0, false));
                    tokenTargetData.combatDetails.onUpdateResistanceValues(attrHandler, attrHandler.parseInt(damageResVar, 0, false),
                        attrHandler.parseInt(burnResVar, 0, false), attrHandler.parseInt(coldResVar, 0, false), 
                        attrHandler.parseInt(energyResVar, 0, false), attrHandler.parseInt(forceResVar, 0, false), 
                        attrHandler.parseInt(piercingResVar, 0, false), attrHandler.parseInt(psycheResVar, 0, false));
                    tokenTargetData.combatDetails.onUpdateMoveSpeedValue(attrHandler, attrHandler.parseInt(speedVar, 0, false));
                    tokenTargetData.combatDetails.onUpdateDashSpeedValue(attrHandler, attrHandler.parseInt(dashVar, 0, false));
                    tokenTargetData.combatDetails.onUpdateWeaponDamageType(attrHandler, attrHandler.parseInt(weaponDamageVar, 0, false));
                    // Real characters' Surge/Vitality were just copied from the sheet above, and
                    // setCombatDetails no longer lets the note override them.
                    tokenTargetData.setCombatDetails(attrHandler);
                });
                attributeHandler.run();
            });

            sendTokenUpdateMessage(msg, targets, `: tooltip updated`);
        },

        commandResetToken = function (msg, targets) {
            _.each(targets, function (tokenTargetData) {
                TokenReference.ResetTokenDisplay(tokenTargetData);
            });

            sendTokenUpdateMessage(msg, targets, `: token reset`);
        },

        commandShowGroup = function (sender, targets, content) {
            content = content.split(";");
            let group = content[0];
            let advantage = content.length > 1 ? content[1] : 0;
            let tableName = "";
            switch (group) {
                case "Defenses":
                    group = "Defense";
                    tableName = "Defenses";
                    break;
                case "Senses":
                    group = "Sense";
                    tableName = "Senses";
                    break;
                default:
                    tableName = content;
                    break;
            }

            let groupArray = WuxDef.Filter(new DatabaseFilterData("group", group));
            if (groupArray.length == 0) {
                Debug.LogError(`[commandShowGroup] The group (${group}) is empty!`);
            } else {
                _.each(targets, function (tokenTargetData) {
                    checkModifiers(sender, tableName, tokenTargetData, groupArray, false, advantage);
                });
            }
        },

        // !tnotice, !tempathy, !tphysique - GM only: each selected token makes its own check with the skill, and
        // the results are whispered to the GM from highest to lowest.
        commandRankSkillCheck = function (msg, skillKey) {
            let skillDef = WuxDef.Get(skillKey);
            if (!playerIsGM(msg.playerid)) {
                sendChat("System", `/w "${msg.who}" Only GMs can roll a group ${skillDef.getTitle()} check.`, null, { noarchive: true });
                return;
            }

            let targets = TokenReference.GetTokenTargetDataArray(msg).filter(target => target.charId);
            if (targets.length == 0) {
                sendChat("System", `/w GM Select the tokens to roll ${skillDef.getTitle()} for first.`, null, { noarchive: true });
                return;
            }

            let tableData = new TableMessage(["Name", skillDef.getTitle()]);
            tableData.addTargetModifierTable(targets, skillDef.getVariable(), skillDef.name.replace("Skill_", ""));
            let systemMessage = new SystemInfoMessage(tableData.print());
            systemMessage.setSender("System");
            WuxMessage.Send(systemMessage, "GM");
        },

        // A check table's heading: the group's name, plus the advantage when there is any.
        getCheckTitle = function (name, advantage) {
            let value = parseInt(advantage);
            return value ? `${name} (Adv ${value > 0 ? "+" : ""}${value})` : name;
        },

        // The advantage asked for, with what being Exhausted takes off it.
        getCheckAdvantage = function (tokenTargetData, advantage) {
            return (parseInt(advantage) || 0) + CheckRoll.GetCommon(tokenTargetData).advantage;
        },

        commandRollSkillGroupCheck = function (sender, targets, content) {
            content = content.split(";");
            let subGroup = content[0];
            let advantage = content.length > 1 ? content[1] : 0;

            if (subGroup == "Lore") {
                _.each(targets, function (tokenTargetData) {
                    checkLore(sender, tokenTargetData, advantage);
                });
            } else {
                let groupArray = WuxDef.Filter(new DatabaseFilterData("subGroup", subGroup));
                _.each(targets, function (tokenTargetData) {
                    checkModifiers(sender, getCheckTitle(subGroup, getCheckAdvantage(tokenTargetData, advantage)), tokenTargetData, groupArray, true, advantage);
                });
            }
        },

        commandIntroduce = function (msg, targets) {
            let characters, charObj = {};
            let sender = msg.who;
            let introNameVar = WuxDef.GetVariable("FullName");
            let emotesVar = WuxDef.GetVariable("Chat_Emotes");
            let titleVar = WuxDef.GetVariable("Title");
            let ageVar = WuxDef.GetVariable("Age");
            let genderVar = WuxDef.GetVariable("Gender");
            let quickDescVar = WuxDef.GetVariable("QuickDescription");

            _.each(targets, function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);

                attributeHandler.addMod([introNameVar, emotesVar, titleVar, ageVar, genderVar, quickDescVar]);
                attributeHandler.addFinishCallback(function (attrHandler) {
                    let outfitEmoteSetData = new EmoteSetData(attrHandler.parseJSON(emotesVar));
                    let messageObject = new IntroEmoteMessage(sender, msg);
                    messageObject.setTitle(attrHandler.parseString(introNameVar));
                    let message = [];
                    let title = attrHandler.parseString(titleVar);
                    if (title != "" && title != "0") {
                        message.push(title);
                    }
                    let age = attrHandler.parseString(ageVar);
                    let gender = attrHandler.parseString(genderVar);
                    let secondLine = `${age == "0" ? "" : `Age ${age}`}${gender == "0" ? "" : `; ${gender}`}`;
                    if (secondLine != "") {
                        message.push(secondLine);
                    }
                    messageObject.message = message.join("\n");
                    messageObject.url = outfitEmoteSetData.defaultEmote;
                    messageObject.setSender(sender);
                    WuxMessage.Send(messageObject);

                    // set character data
                    characters = findObjs({
                        _id: tokenTargetData.charId,
                        _type: "character"
                    }, {caseInsensitive: true});

                    if (characters.length > 0) {
                        charObj = characters[0];
                        let bio = `<p><b>${attrHandler.parseString(introNameVar)}</b><br><i>${attrHandler.parseString(titleVar)}</i></p>`;
                        bio += `<p>Age ${attrHandler.parseString(ageVar)}; ${attrHandler.parseString(genderVar)}</p>`;
                        bio += `<p>${attrHandler.parseString(quickDescVar)}</p>`;
                        charObj.set("bio", bio);
                        charObj.set("inplayerjournals", "all");
                    }
                });
                attributeHandler.run();
            });

        },

        commandGenerateName = function (msg, targets) {
            let outputMessage = [];
            _.each(targets, function (tokenTargetData) {
                generateTokenName(tokenTargetData, outputMessage);
            });
            sendGeneratedNames(outputMessage);
        },

        // A new first name for the token, from its sheet's ancestry, gender and home region (any
        // left blank are picked at random). Adds the GM's line about them to outputMessage.
        generateTokenName = function (tokenTargetData, outputMessage) {
            let raceVar = WuxDef.GetVariable("Ethnicity");
            let genderVar = WuxDef.GetVariable("Gender");
            let homeRegionVar = WuxDef.GetVariable("HomeRegion");
            let sheetNameVar = WuxDef.GetVariable("SheetName");
            let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);

            attributeHandler.addMod([raceVar, genderVar, homeRegionVar, sheetNameVar]);
            attributeHandler.addFinishCallback(function (attrHandler) {
                let generator = new WuxingHumanCharacterGenerator();
                generator.character.ancestry = attrHandler.parseString(raceVar);
                generator.character.gender = attrHandler.parseString(genderVar);
                generator.character.homeRegion = attrHandler.parseString(homeRegionVar);
                generator.generateCharacter();
                tokenTargetData.token.set("name", generator.character.firstName);
                tokenTargetData.displayName = generator.character.firstName;

                outputMessage.push(`${attrHandler.parseString(sheetNameVar)} Name: ${generator.character.fullName}. ` +
                    `They have a ${generator.character.motivation} Motivation and a ${generator.character.personality} Personality.`);
            });
            attributeHandler.run();
        },

        // Tokens of a generic NPC sheet share it, so one without a name of its own is given one
        // as it joins a conflict.
        nameUnnamedGenerics = function (targets) {
            let outputMessage = [];
            _.each(targets, function (tokenTargetData) {
                if (!tokenTargetData.charId || tokenTargetData.isCharacter() || !tokenTargetData.validateToken()) {
                    return;
                }
                let tokenName = tokenTargetData.token.get("name") || "";
                if (tokenName.trim() == "") {
                    generateTokenName(tokenTargetData, outputMessage);
                } else {
                    // A generic's cached name doesn't follow a rename made on the map.
                    tokenTargetData.displayName = tokenName;
                }
            });
            sendGeneratedNames(outputMessage);
        },

        sendGeneratedNames = function (outputMessage) {
            if (outputMessage.length == 0) {
                return;
            }
            let messageObject = new SystemInfoMessage(outputMessage);
            messageObject.setSender("System");
            WuxMessage.Send(messageObject, "GM");
        },

        sendTokenUpdateMessage = function (msg, targets, message) {
            let outputMessage = `${getTargetListNames(targets)} ${message}`;
            let messageObject = new SystemInfoMessage(outputMessage);
            messageObject.setSender("System");
            WuxMessage.SendToSenderAndGM(messageObject, msg);
        },
        
        getTargetListNames = function(targets, includeSheetName) {
            let targetNames = "";
            for (let i = 0; i < targets.length; i++) {
                if (targets.length > 1) {
                    if (i == targets.length - 1) {
                        targetNames += " and ";
                    } else if (targetNames != "") {
                        targetNames += ", ";
                    }
                }
                targetNames += `${targets[i].displayName}`;
                if (includeSheetName && targets[i].charName != targets[i].displayName) {
                    targetNames += `[${targets[i].charName}]`;
                }
            }
            return targetNames;
        },

        // Data Checkers

        checkLore = function (sender, tokenTargetData, advantage) {
            let tableData = new TableMessage([tokenTargetData.displayName, getCheckTitle("Lore", getCheckAdvantage(tokenTargetData, advantage))]);
            let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);

            let recallVar = WuxDef.GetVariable("Recall");
            let loreBuildVar = WuxDef.GetVariable("Lore", WuxDef._build);
            attributeHandler.addMod([recallVar, loreBuildVar]);

            let dieRoll = CheckRoll.Roll(tokenTargetData, advantage);
            let recallResults = new DieRoll(dieRoll);

            attributeHandler.addFinishCallback(function (attrHandler) {
                let recallValue = attrHandler.parseInt(recallVar, 0, false);
                recallResults.addModToRoll(recallValue);
                tableData.addRow(["Recall", `${Format.ShowTooltip(`${recallResults.total}`, recallResults.getTooltip())}`]);

                let lores = new WorkerBuildStats();
                lores.import(attrHandler.parseJSON(loreBuildVar));

                lores.iterate(function (buildStat) {
                    if (buildStat.value === "on") {
                        tableData.addRow([buildStat.name, `${Format.ShowTooltip(`${recallResults.total}`, recallResults.getTooltip())}`]);
                    } else if (parseInt(buildStat.value) > 0) {
                        let results = new DieRoll(dieRoll);
                        let value = parseInt(buildStat.value) + recallValue;
                        results.addModToRoll(value);
                        tableData.addRow([buildStat.name, `${Format.ShowTooltip(`${results.total}`, results.getTooltip())}`]);
                    }
                });
            });
            attributeHandler.run();

            let senderMessage = new SystemInfoMessage(`You've made a Lore check. Results were sent to GM.`);
            senderMessage.setSender(sender);
            WuxMessage.Send(senderMessage, sender.split(" ")[0]);

            let message = tableData.print();
            let systemMessage = new SystemInfoMessage(message);
            systemMessage.setSender(sender);
            WuxMessage.Send(systemMessage, "GM");
        },

        checkModifiers = function (sender, tableName, tokenTargetData, definitions, addSkillCheck, advantage) {
            let tableData = new TableMessage([tokenTargetData.displayName, tableName]);
            let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
            // One set of dice for the whole group. A skill that a drink or drug changes uses the
            // same dice and more of them, and says so under its name.
            let pool = [];

            _.each(definitions, function (modDefinition) {
                let variable = modDefinition.getVariable();
                attributeHandler.addMod(variable);
                attributeHandler.addFinishCallback(function (attrHandler) {
                    let value = attrHandler.parseString(variable, 0, false);
                    if (addSkillCheck) {
                        let skill = modDefinition.name.replace("Skill_", "");
                        let results = CheckRoll.Roll(tokenTargetData, advantage, skill, pool);
                        results.addModToRoll(parseInt(value) || 0);
                        let notes = CheckRoll.GetForSkill(tokenTargetData, skill).notes
                            .map(note => `<div class="sheet-wuxRollTableNote">${note}</div>`).join("");
                        tableData.addRow([`${modDefinition.title}${notes}`, `${Format.ShowTooltip(`${results.total}`, results.getTooltip())}`]);
                    } else {
                        tableData.addRow([modDefinition.title, value]);
                    }
                });
            });
            attributeHandler.run();

            let message = tableData.print();
            let systemMessage = new SystemInfoMessage(message);
            systemMessage.setSender(sender);
            WuxMessage.Send(systemMessage);
        },

        // Active Characters

        getDefaultActiveCharacters = function () {
            return {
                targetData: {},
                nameDatabase: {}
            };
        },

        hasActiveTargets = function () {
            return Object.keys(state.TargetReference.activeCharacters.targetData).length > 0;
        },

        getActiveTargetsOnTeam = function (teamIndex) {
            let tokenTargetDataArray = [];
            iterateOverActiveTargetData(function (tokenTargetData) {
                if (tokenTargetData.getTeamIndex() == teamIndex) {
                    tokenTargetDataArray.push(tokenTargetData);
                }
            });
            return tokenTargetDataArray;
        },

        iterateOverActiveTargetData = function (callback) {
            for (let targetData in state.TargetReference.activeCharacters.targetData) {
                let tokenTargetData = TokenReference.GetTokenData(targetData);
                if (tokenTargetData != undefined && tokenTargetData.token != undefined) {
                    callback(tokenTargetData);
                }
            }
        },

        addToActiveCharacters = function (tokenTargetData) {
            if (tokenTargetData == undefined) {
                Debug.LogError(`[TargetReference][addToActiveCharacters] No target data exists.`);
                return;
            }
            if (state.TargetReference.activeCharacters.targetData.hasOwnProperty(tokenTargetData.tokenId)) {
                state.TargetReference.activeCharacters.targetData[tokenTargetData.tokenId] = tokenTargetData;
            } else {
                state.TargetReference.activeCharacters.targetData[tokenTargetData.tokenId] = tokenTargetData;
                state.TargetReference.activeCharacters.nameDatabase[tokenTargetData.charName] = tokenTargetData.tokenId;
            }
        },

        removeActiveTargetData = function (tokenId) {
            if (state.TargetReference.activeCharacters.targetData[tokenId] != undefined) {
                let targetData = state.TargetReference.activeCharacters.targetData[tokenId];
                delete state.TargetReference.activeCharacters.nameDatabase[targetData.charName];
                delete state.TargetReference.activeCharacters.targetData[tokenId];
                delete getPreparedTokens()[tokenId];
            }
        },

        clearActiveTargetData = function () {
            state.TargetReference.activeCharacters = getDefaultActiveCharacters();
            let systemMessage = new SystemInfoMessage("Cleared Active Targets");
            systemMessage.setSender("System");
            WuxMessage.Send(systemMessage, "GM");
        },

        getTokenTargetData = function (tokenId) {
            if (state.TargetReference.activeCharacters.targetData[tokenId] == undefined) {
                return TokenReference.GetTokenData(tokenId);
            }
            return TokenReference.GetTokenData(state.TargetReference.activeCharacters.targetData[tokenId]);
        },

        // pageId: optional, the page to look for its token on first.
        getTokenTargetDataByName = function (characterName, pageId) {
            let trackedId = state.TargetReference.activeCharacters.nameDatabase[characterName];
            // The token it was added to a conflict with may be gone since: then look for another.
            if (trackedId != undefined && getObj("graphic", trackedId) != undefined) {
                let tracked = TokenReference.GetTokenData(state.TargetReference.activeCharacters.targetData[trackedId]);
                if (tracked != undefined) {
                    return tracked;
                }
            }
            let tokenTargetData = new TokenTargetData();
            tokenTargetData.importCharacterByName(characterName);
            if (tokenTargetData.charId == "") {
                Debug.LogError(`[TargetReference][getTargetDataByName] No target data exists for ${characterName}`);
                return undefined;
            }
            tokenTargetData.importTokenDataOnPlayerPage(pageId);
            if (tokenTargetData.tokenId == "") {
                Debug.LogError(`[TargetReference][getTargetDataByName] No token data exists for ${characterName}`);
                return undefined;
            }
            return tokenTargetData;
        },

        getTargetDataByName = function (characterName) {
            if (state.TargetReference.activeCharacters.nameDatabase[characterName] != undefined) {
                let tokenData = TokenReference.GetTokenData(state.TargetReference.activeCharacters.targetData[state.TargetReference.activeCharacters.nameDatabase[characterName]]);
                if (tokenData != undefined) {
                    return tokenData;
                }
                // The token this character was registered under (e.g. when added to a
                // conflict) no longer exists on the map - fall through to a plain
                // by-name lookup instead of silently returning nothing, which used to
                // make commands like !cskillgroupcheck do nothing for a character whose
                // token was removed after combat ended, even though the character sheet
                // itself is still perfectly resolvable by name.
                Debug.LogError(`[TargetReference][getTargetDataByName] Tracked token for ${characterName} no longer exists - falling back to name lookup`);
            }
            let targetData = new TargetData();
            targetData.importCharacterByName(characterName);
            if (targetData.charId == "") {
                Debug.LogError(`[TargetReference][getTargetDataByName] No target data exists for ${characterName}`);
                return undefined;
            }
            return targetData;
        }
    ;
    return {
        CheckInstall: checkInstall,
        HandleInput: handleInput,
        // The pieces of an option card, for cards built outside this module.
        OptionCard: {
            Header: tokenOptionHeader,
            Section: tokenOptionSection,
            Grid: tokenOptionGrid,
            Button: tokenOptionButton,
            Links: tokenOptionLinks,
            Link: tokenOptionLink
        },
        ShowConflictOptions: commandShowConflictOptions,
        ShowConflictOptionsToGM: showConflictOptionsToGM,
        ResetPreparedTokens: resetPreparedTokens,
        PrepareActiveTokens: prepareActiveTokens,
        IsSetUpForBattle: isSetUpForBattle,
        HealPreparedTokens: healPreparedTokens,
        HasActiveTargets: hasActiveTargets,
        GetActiveTargetsOnTeam: getActiveTargetsOnTeam,
        IterateOverActiveTargetData: iterateOverActiveTargetData,
        ClearActiveTargetData: clearActiveTargetData,
        GetTokenTargetData: getTokenTargetData,
        GetTokenTargetDataByName: getTokenTargetDataByName,
        GetTargetDataByName: getTargetDataByName
    };

}());

var TokenReference = TokenReference || (function () {
    'use strict';

    var schemaVersion = "0.1.1",

        // Live TokenTargetData objects by token id. Kept in this script's own memory, not in Roll20's
        // state: state is saved as JSON, so anything read back from it is a plain object without the
        // class's methods ("tokenData.setDisplayName is not a function"). It was cleared on every
        // sandbox start anyway, so state never carried anything useful between sessions.
        tokens = {},

        checkInstall = function () {
            if (!state.hasOwnProperty('TokenReference') || state.TokenReference.version !== schemaVersion) {
                state.TokenReference = {
                    version: schemaVersion
                };
            }
            // Drop the old cache from state if an earlier version left one there.
            delete state.TokenReference.tokens;
            tokens = {};
        },

        // State Token Getters
        // ---------------------------

        getToken = function (tokenId) {
            let token = getObj('graphic', tokenId);
            if (token == undefined) {
                return undefined;
            }
            return token;
        },

        getTokenData = function (data) {
            if (data.tokenId != undefined) {
                return getTokenDataFromTargetData(data);
            } else {
                return getTokenDataFromId(data);
            }
        },

        getTokenDataFromTargetData = function (targetData) {
            if (tokens[targetData.tokenId] == undefined) {
                let token = getToken(targetData.tokenId);
                if (token == undefined) {
                    Debug.LogError(`[TokenReference][getToken] Token for ${targetData.charName} not found`);
                    return undefined;
                }
                let tokenData = new TokenTargetData(token, targetData);
                if (tokenData == undefined) {
                    Debug.LogError(`[TokenReference][getToken] Tokendata for ${targetData.charName} could not be created`);
                    return undefined;
                }
                tokenData.setDisplayName();
                addToken(tokenData, targetData.tokenId);
                return tokenData;
            } else {
                let tokenData = tokens[targetData.tokenId];
                if (tokenData == undefined) {
                    Debug.LogError(`[TokenReference][getToken] Something went wrong. Tokendata for ${targetData.charName} is undefined`);
                    return undefined;
                }
                if (tokenData.token == undefined) {
                    let token = getToken(targetData.tokenId);
                    tokenData = new TokenTargetData(token, targetData);
                }
                tokenData.setDisplayName();
                return tokenData;
            }
        },

        getTokenDataFromId = function (tokenId) {
            if (tokens[tokenId] == undefined) {
                let token = getToken(tokenId);
                if (token == undefined) {
                    Debug.LogError(`[TokenReference][getToken] Token for id ${tokenId} not found`);
                    return undefined;
                }
                let tokenData = new TokenTargetData(token);
                if (tokenData == undefined) {
                    Debug.LogError(`[TokenReference][getToken] Tokendata for id ${tokenId} could not be created`);
                    return undefined;
                }
                tokenData.setDisplayName();
                addToken(tokenData, tokenId);
                return tokenData;
            } else {
                let tokenData = tokens[tokenId];
                if (tokenData == undefined) {
                    Debug.LogError(`[TokenReference][getToken] Something went wrong. Tokendata for ${tokenId} is undefined`);
                    return undefined;
                }
                if (tokenData.token == undefined) {
                    let token = getToken(tokenId);
                    tokenData = new TokenTargetData(token);
                }
                tokenData.setDisplayName();
                return tokenData;
            }

        },

        addToken = function (tokenData, tokenId) {
            tokens[tokenId] = tokenData;
        },

        // Data Helper
        // ---------------------------

        iterateOverSelectedTokens = function (msg, callback) {
            _.each(msg.selected, function (obj) {
                let tokenTargetData = getTokenData(obj._id);

                if (tokenTargetData != undefined) {
                    callback(tokenTargetData);
                }
            });
        },

        getTokenTargetDataArray = function (msg) {
            let tokenTargetDataArray = [];
            iterateOverSelectedTokens(msg, function (tokenTargetData) {
                tokenTargetDataArray.push(tokenTargetData);
            });
            return tokenTargetDataArray;
        },

        // Token States
        // ---------------------------

        setTokenForConflict = function (conflictType, tokenTargetData, attributeHandler) {
            if (tokenTargetData.initToken()) {
                tokenTargetData.showTokenName(true);
                tokenTargetData.showTooltip(true);

                switch (conflictType) {
                    case "Battle":
                        setTokenForBattle(tokenTargetData, attributeHandler);
                        break;
                    case "Social":
                        setTokenForSocialBattle(tokenTargetData, attributeHandler);
                        break;
                }
            }
        },
        setTokenForBattle = function (tokenTargetData, attributeHandler) {
            let hpVar = WuxDef.GetVariable("HP");
            let willpowerVar = WuxDef.GetVariable("WILL");
            let fullNameVar = WuxDef.GetVariable("FullName");
            attributeHandler.addAttribute([hpVar, willpowerVar, fullNameVar]);
            tokenTargetData.importTokenNoteReferenceData(attributeHandler);
            tokenTargetData.refreshCombatDetails(attributeHandler);

            tokenTargetData.setEnergyToStart(attributeHandler);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                tokenTargetData.setBar(1, attrHandler.getAttribute(hpVar), true, true);
                tokenTargetData.setBar(2, attrHandler.getAttribute(willpowerVar), true, true);

                if (attrHandler.parseString(fullNameVar) == "GenericOverride") {
                    tokenTargetData.unlinkBar(1);
                    tokenTargetData.unlinkBar(2);
                }

                tokenTargetData.combatDetails.onUpdateDisplayStyle(attrHandler, "Battle");
                tokenTargetData.refillVitality(attrHandler);

                let tokenNoteReference = tokenTargetData.getNoteReference();
                let presetStatusDefs = WuxDef.Filter([new DatabaseFilterData("group", "Status")]).filter(def => def.presetStatus);
                for (let def of presetStatusDefs) {
                    if (def.hasRanks) {
                        let rank = attrHandler.parseInt(def.getVariable(), 0, false);
                        if (rank > 0) {
                            tokenNoteReference.statusHandler.setStatus(def.name, rank);
                        }
                    } else {
                        if (attrHandler.parseString(def.getVariable(), "", false) === "on") {
                            tokenNoteReference.statusHandler.setStatus(def.name, 1);
                            if (def.name !== "Stat_Exhausted") {
                                attrHandler.addUpdate(def.getVariable(), "");
                            }
                        }
                    }
                }
                tokenTargetData.saveNoteReference(tokenNoteReference);

                tokenTargetData.setCombatDetails(attrHandler, tokenNoteReference);
                tokenTargetData.showTooltip(true);
            });
        },
        setTokenForSocialBattle = function (tokenTargetData, attributeHandler) {
            let patienceVar = WuxDef.GetVariable("Soc_Impatience");
            let willpowerVar = WuxDef.GetVariable("WILL");
            let favorVar = WuxDef.GetVariable("Soc_Favor");
            let fullNameVar = WuxDef.GetVariable("FullName");
            attributeHandler.addAttribute([patienceVar, willpowerVar, favorVar, fullNameVar]);
            tokenTargetData.importTokenNoteReferenceData(attributeHandler);
            tokenTargetData.refreshCombatDetails(attributeHandler);

            tokenTargetData.setEnergyToStart(attributeHandler);

            attributeHandler.addFinishCallback(function (attrHandler) {
                tokenTargetData.setBar(1, attrHandler.getAttribute(patienceVar), true, true);
                tokenTargetData.setBar(2, attrHandler.getAttribute(willpowerVar), true, true);
                tokenTargetData.setBar(3, attrHandler.getAttribute(favorVar), true, true);

                if (attrHandler.parseString(fullNameVar) == "GenericOverride") {
                    tokenTargetData.unlinkBar(1);
                    tokenTargetData.unlinkBar(2);
                    tokenTargetData.unlinkBar(3);
                }

                tokenTargetData.combatDetails.onUpdateDisplayStyle(attrHandler, "Social");
                tokenTargetData.setCombatDetails(attrHandler);
                tokenTargetData.showTooltip(true);
            });
        },
        resetTokenDisplay = function (tokenTargetData) {
            tokenTargetData.setBar(1, undefined, true, true);
            tokenTargetData.setBar(2, undefined, true, true);
            tokenTargetData.setBar(3, undefined, true, true);
            tokenTargetData.showTokenName(false);
            tokenTargetData.showTooltip(false);
            tokenTargetData.setEnergyIcon(false);
            tokenTargetData.setTurnIcon(false);
            // Dying goes with the Injured it came from, or the next conflict would start with it.
            tokenTargetData.removeStatusImmediate("Stat_Dying");

            let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
            tokenTargetData.refreshCombatDetails(attributeHandler);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                tokenTargetData.setInjured(false, attrHandler);
            });
            attributeHandler.addFinishCallback(function (attrHandler) {
                tokenTargetData.combatDetails.onUpdateDisplayStyle(attrHandler, "");
                tokenTargetData.setCombatDetails(attrHandler);
            });
            attributeHandler.run();
        },

        // Sheet changes made by players or sheet workers. Roll20 raises no change events for the
        // API's own writes, so this never reacts to what the API just did. A recalculation changes
        // many attributes at once, so changed characters are collected and refreshed once, shortly
        // after the last change.
        pendingSheetRefresh = {},
        sheetRefreshTimer = undefined,
        watchedSheetAttributes = undefined,

        getWatchedSheetAttributes = function () {
            if (watchedSheetAttributes == undefined) {
                watchedSheetAttributes = {};
                let resources = TokenTargetData.trackedResources();
                let names = Object.keys(resources).map((key) => resources[key].attribute)
                    .concat(["Surge", "Cmb_Vitality", "CombatDetails"]);
                names.forEach((name) => {
                    watchedSheetAttributes[WuxDef.GetVariable(name).toLowerCase()] = true;
                });
            }
            return watchedSheetAttributes;
        },

        onSheetAttributeChanged = function (attribute) {
            if (!getWatchedSheetAttributes()[`${attribute.get("name")}`.toLowerCase()]) {
                return;
            }
            pendingSheetRefresh[attribute.get("_characterid")] = true;
            if (sheetRefreshTimer == undefined) {
                sheetRefreshTimer = setTimeout(refreshPendingSheets, 250);
            }
        },

        refreshPendingSheets = function () {
            let charIds = Object.keys(pendingSheetRefresh);
            pendingSheetRefresh = {};
            sheetRefreshTimer = undefined;
            charIds.forEach((charId) => {
                findObjs({_type: "graphic", _subtype: "token", represents: charId}).forEach((token) => {
                    let tokenTargetData = getTokenDataFromId(token.get("_id"));
                    if (tokenTargetData != undefined) {
                        refreshTokenFromSheet(tokenTargetData);
                    }
                });
            });
        },

        // Brings a real character's token in line with its sheet: the bars that show a tracked
        // resource in the current conflict, and the tooltip. Generic NPC tokens keep their own
        // values, so a change to the shared sheet leaves them alone.
        refreshTokenFromSheet = function (tokenTargetData) {
            if (!tokenTargetData.isCharacter()) {
                return;
            }
            let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
            tokenTargetData.refreshCombatDetails(attributeHandler);
            let resources = TokenTargetData.trackedResources();
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                Object.keys(resources).forEach((resourceName) => {
                    let bar = tokenTargetData.getResourceBar(resourceName);
                    if (bar == 0) {
                        return;
                    }
                    let attributeVar = WuxDef.GetVariable(resources[resourceName].attribute);
                    tokenTargetData.setBarValue(bar, attrHandler.parseInt(attributeVar, 0, false));
                    if (resources[resourceName].mirrorMax) {
                        tokenTargetData.token.set(`bar${bar}_max`, attrHandler.parseInt(attributeVar, 0, true));
                    }
                });
            });
            attributeHandler.addFinishCallback(function (attrHandler) {
                tokenTargetData.setCombatDetails(attrHandler);
            });
            attributeHandler.run();
        }

    ;
    return {
        CheckInstall: checkInstall,
        OnSheetAttributeChanged: onSheetAttributeChanged,
        IterateOverSelectedTokens: iterateOverSelectedTokens,
        GetTokenTargetDataArray: getTokenTargetDataArray,
        GetToken: getToken,
        GetTokenData: getTokenData,
        AddToken: addToken,
        SetTokenForConflict: setTokenForConflict,
        ResetTokenDisplay: resetTokenDisplay
    };

}());

on("ready", function () {
    'use strict';

    TargetReference.CheckInstall();
    TokenReference.CheckInstall();
    WuxAdventureManager.CheckInstall();

    on("change:attribute", function (attribute) {
        TokenReference.OnSheetAttributeChanged(attribute);
    });
});


