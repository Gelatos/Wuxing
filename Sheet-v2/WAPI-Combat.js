class TeamData {
    constructor(name, index, isPlayer, lastActiveOwner) {
        this.name = name;
        this.index = index;
        this.isPlayer = isPlayer;
        this.lastActiveOwner = lastActiveOwner;
    }
}

// Which of the free techniques that give Qi (syncQiActions, Worker-Actions.js) a character has
// used up. Only kept during a conflict, whose turns and rounds give the uses back.
var QiActions = QiActions || (function () {
    'use strict';

    var
        setUsed = function (charId, isUsed, isMatch) {
            for (let i = 1; i <= WuxTechSections.QiActionCount; i++) {
                let name = getAttrByName(charId, WuxTechSections.GetQiVariable(`_name${i}`));
                if (name == undefined || name === "" || name === "0" || !isMatch(name)) {
                    continue;
                }
                let variable = WuxTechSections.GetQiVariable(`_used${i}`);
                let newValue = isUsed ? "1" : "0";
                let attribute = findObjs({_characterid: charId, _type: "attribute", name: variable}, {caseInsensitive: true})[0];
                if (attribute == undefined) {
                    createObj("attribute", {_characterid: charId, name: variable, current: newValue});
                }
                else if (attribute.get("current") !== newValue) {
                    attribute.set("current", newValue);
                }
            }
        },
        markUsed = function (charId, techniqueName) {
            if (state.WuxConflictManager != undefined && state.WuxConflictManager.conflictType != "") {
                setUsed(charId, true, name => name === techniqueName);
            }
        },
        // A turn gives back the 1/Turn ones.
        startTurn = function (charId) {
            setUsed(charId, false, function (name) {
                let technique = WuxCustomTechs.Find(charId, name);
                return technique != undefined && technique.limits.includes("/Turn");
            });
        },
        // A new round, or the end of the conflict, gives back all of them.
        reset = function (charId) {
            setUsed(charId, false, () => true);
        };

    return {
        MarkUsed: markUsed,
        StartTurn: startTurn,
        Reset: reset
    };
}());

// The techniques each character is focusing on, kept in their sheet's Focus Effects area
// (buildFocusEffects, WuxGS-Base.js). The Focus status is on their token while there are any.
var FocusEffects = FocusEffects || (function () {
    'use strict';

    var
        getVariable = suffix => WuxTechSections.GetFocusVariable(suffix),
        getValue = function (charId, variable) {
            let value = getAttrByName(charId, variable);
            return value == undefined || value === "" || value === "0" ? "" : `${value}`;
        },
        // Creates the attribute if the sheet has never stored it.
        setValue = function (charId, variable, value) {
            let attribute = findObjs({_characterid: charId, _type: "attribute", name: variable}, {caseInsensitive: true})[0];
            if (attribute == undefined) {
                createObj("attribute", {_characterid: charId, name: variable, current: value});
            }
            else if (attribute.get("current") !== value) {
                attribute.set("current", value);
            }
        },

        // {name, use, type} of each effect, in the order they began.
        getEffects = function (charId) {
            let effects = [];
            for (let i = 1; i <= WuxTechSections.FocusEffectCount; i++) {
                let name = getValue(charId, getVariable(`_name${i}`));
                if (name != "") {
                    effects.push({name: name, use: getValue(charId, getVariable(`_use${i}`)), type: getValue(charId, getVariable(`_type${i}`))});
                }
            }
            return effects;
        },
        setEffects = function (charId, effects) {
            for (let i = 1; i <= WuxTechSections.FocusEffectCount; i++) {
                let effect = effects[i - 1] || {name: "0", use: "0", type: "0"};
                setValue(charId, getVariable(`_use${i}`), effect.use);
                setValue(charId, getVariable(`_type${i}`), effect.type);
                setValue(charId, getVariable(`_name${i}`), effect.name);
            }
            refreshLimit(charId);
        },
        hasEffects = function (charId) {
            return getEffects(charId).length > 0;
        },

        // The technique's Use roll as its card on the sheet has it, or else one that looks the
        // character's stats up as it is rolled. Without the Consume button: it is paid for.
        getUseRoll = function (charId, techniqueName) {
            let nameField = `_${WuxDef.GetUntypedVariable("Action", "TechTrueName")}`;
            let row = findObjs({_characterid: charId, _type: "attribute"}).find(attribute =>
                attribute.get("current") === techniqueName && attribute.get("name").startsWith("repeating_") && attribute.get("name").endsWith(nameField));
            let use = row == undefined ? ""
                : getValue(charId, `${row.get("name").slice(0, -nameField.length)}_${WuxDef.GetVariable("Action_Use")}`);
            if (use == "") {
                let technique = WuxCustomTechs.Find(charId, techniqueName);
                if (technique == undefined || technique.name == "") {
                    return "0";
                }
                let displayData = new TechniqueDisplayData(technique, undefined, {
                    useAttributeReferences: true,
                    getGroupCheckVariable: WuxTechSections.GetGroupCheckVariable,
                    parseString: () => "0",
                    parseInt: () => 0
                });
                displayData.displayname = `@{${WuxDef.GetVariable("DisplayName")}}`;
                displayData.technique.displayname = displayData.displayname;
                displayData.sheetname = `@{${WuxDef.GetVariable("SheetName")}}`;
                use = displayData.getRollTemplate(true);
            }
            return use.replace(/\{\{consumeData=.*?\$\$@\{[^}]*\}\}\}/, "");
        },

        // Returns the line for the chat.
        add = function (tokenTargetData, attributeHandler, techniqueName) {
            let charId = tokenTargetData.charId;
            let effects = getEffects(charId);
            if (effects.some(effect => effect.name == techniqueName)) {
                return `${tokenTargetData.displayName} is already focusing on ${techniqueName}`;
            }
            if (effects.length >= WuxTechSections.FocusEffectCount) {
                return `${tokenTargetData.displayName} already has ${effects.length} Focus Effects. End one before adding ${techniqueName}`;
            }
            let technique = WuxCustomTechs.Find(charId, techniqueName);
            effects.push({
                name: techniqueName,
                use: getUseRoll(charId, techniqueName),
                type: technique != undefined && technique.action ? WuxDef.GetTitle(WuxTechSections.GetRepeaterId(technique.action)) : "0"
            });
            setEffects(charId, effects);
            if (!tokenTargetData.hasStatus(attributeHandler, "Stat_Focus")) {
                tokenTargetData.addStatus(attributeHandler, "Stat_Focus", 1);
            }
            return `${tokenTargetData.displayName} focuses on ${techniqueName}`;
        },
        // Whether it was there to remove.
        remove = function (charId, techniqueName) {
            let effects = getEffects(charId);
            let kept = effects.filter(effect => effect.name != techniqueName);
            if (kept.length == effects.length) {
                return false;
            }
            if (getFree(charId).name == techniqueName) {
                setValue(charId, getVariable("_free"), "0");
            }
            setEffects(charId, kept);
            if (kept.length == 0) {
                clearStatus(charId);
            }
            return true;
        },
        // Ends every effect and returns their names.
        clear = function (charId) {
            let names = getEffects(charId).map(effect => effect.name);
            if (names.length > 0) {
                setEffects(charId, []);
                clearStatus(charId);
            }
            return names;
        },
        clearStatus = function (charId) {
            let tokens = getTokens(charId);
            if (tokens.length == 0) {
                let tokenTargetData = TargetReference.GetTokenTargetDataByName(getValue(charId, WuxDef.GetVariable("SheetName")));
                if (tokenTargetData != undefined && tokenTargetData.charId == charId) {
                    tokens.push(tokenTargetData);
                }
            }
            tokens.forEach(function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(charId);
                if (tokenTargetData.hasStatus(attributeHandler, "Stat_Focus")) {
                    tokenTargetData.removeStatus(attributeHandler, "Stat_Focus");
                    attributeHandler.run();
                }
            });
        },
        getTokens = function (charId) {
            let tokens = [];
            TargetReference.IterateOverActiveTargetData(function (tokenTargetData) {
                if (tokenTargetData.charId == charId) {
                    tokens.push(tokenTargetData);
                }
            });
            return tokens;
        },

        // What techniques like Geo Focus allow this round: {kind, source} each. Any effect of the
        // kind, "Transmute" say (the effect's skill), may be the one that is maintained for free.
        getOffers = function (charId) {
            return getValue(charId, getVariable("_offers")).split(",").filter(entry => entry != "").map(function (entry) {
                let [kind, source] = entry.split(":");
                return {kind: kind, source: source};
            });
        },
        addOffer = function (charId, kind, source) {
            let offers = getOffers(charId);
            if (offers.some(entry => entry.source == source)) {
                return;
            }
            offers.push({kind: kind, source: source});
            setValue(charId, getVariable("_offers"), offers.map(entry => `${entry.kind}:${entry.source}`).join(","));
            refreshLimit(charId);
        },
        // The choice is over. The effect that was chosen stays free.
        clearOffers = function (charId) {
            if (getOffers(charId).length > 0) {
                setValue(charId, getVariable("_offers"), "0");
                refreshLimit(charId);
            }
        },
        // The technique that lets this effect be maintained for free, or "".
        getOfferSource = function (charId, techniqueName) {
            let technique = WuxCustomTechs.Find(charId, techniqueName);
            let offer = getOffers(charId).find(entry => technique != undefined && technique.skill == entry.kind);
            return offer == undefined ? "" : offer.source;
        },
        // The kinds of effect a technique lets be maintained for free.
        getFreeKinds = function (charId, techniqueName) {
            let technique = WuxCustomTechs.Find(charId, techniqueName);
            return technique == undefined || technique.effects == undefined ? []
                : Object.values(technique.effects.values).filter(effect => effect.type == "FreeFocus").map(effect => effect.subType);
        },
        // Whether that is all a technique does (Geo Focus). The area's buttons do it, so there
        // is no need to use the technique; one that also gave Qi would need its use.
        isOnlyFreeFocus = function (charId, techniqueName) {
            let kinds = getFreeKinds(charId, techniqueName);
            return kinds.length > 0 && kinds.length == Object.values(WuxCustomTechs.Find(charId, techniqueName).effects.values).length;
        },
        // As a round starts: finds which effects may be maintained for free, given the Round Start
        // techniques the character can use. With only one there is nothing to choose, so it is
        // set. Returns the lines for the chat.
        startOffers = function (tokenTargetData, techniqueNames) {
            let charId = tokenTargetData.charId;
            techniqueNames.forEach(techniqueName => getFreeKinds(charId, techniqueName).forEach(kind => addOffer(charId, kind, techniqueName)));
            let names = getEffects(charId).map(effect => effect.name).filter(name => getOfferSource(charId, name) != "");
            if (names.length == 0) {
                return [];
            }
            if (names.length == 1) {
                setFree(charId, names[0]);
                return [`${tokenTargetData.displayName} maintains ${names[0]} for free (${getFree(charId).source})`];
            }
            return [`${tokenTargetData.displayName} may maintain one of these for free: ${names.map(name => `${name} (${getOfferSource(charId, name)})`).join(", ")}`];
        },

        // The one effect maintained for free: "technique:source". A character only ever has one,
        // so choosing another moves it. It costs nothing to keep up and doesn't count toward the
        // limit until the next round starts.
        getFree = function (charId) {
            let [name, source] = getValue(charId, getVariable("_free")).split(":");
            return {name: name, source: source};
        },
        // Whether the effect may be, and wasn't already.
        setFree = function (charId, techniqueName) {
            let source = getOfferSource(charId, techniqueName);
            if (source == "" || getFree(charId).name == techniqueName || !getEffects(charId).some(effect => effect.name == techniqueName)) {
                return false;
            }
            setValue(charId, getVariable("_free"), `${techniqueName}:${source}`);
            refreshLimit(charId);
            return true;
        },
        clearFree = function (charId) {
            clearOffers(charId);
            if (getValue(charId, getVariable("_free")) != "") {
                setValue(charId, getVariable("_free"), "0");
                refreshLimit(charId);
            }
        },
        // The effects, each with the technique that makes it free this round, or "".
        getCoveredEffects = function (charId) {
            let free = getFree(charId);
            return getEffects(charId).map(function (effect) {
                effect.freeFrom = effect.name == free.name ? free.source || "" : "";
                return effect;
            });
        },
        // The numbers the area shows: how many are up, how many may be, and what they cost.
        refreshLimit = function (charId) {
            let effects = getCoveredEffects(charId);
            let covered = effects.filter(effect => effect.freeFrom != "").length;
            for (let i = 1; i <= WuxTechSections.FocusEffectCount; i++) {
                let effect = effects[i - 1];
                setValue(charId, getVariable(`_note${i}`), effect != undefined && effect.freeFrom != "" ? effect.freeFrom : "0");
                setValue(charId, getVariable(`_can${i}`), effect != undefined && effect.freeFrom == "" && getOfferSource(charId, effect.name) || "0");
            }
            setValue(charId, getVariable("_limit"), `${1 + covered}`);
            setValue(charId, getVariable("_cost"), effects.length > covered ? "1" : "0");
            setValue(charId, getVariable(), `${effects.length}`);
        },

        // Injured characters can't focus. Returns the lines for the chat.
        endForInjured = function (tokenTargetData) {
            let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
            if (!hasEffects(tokenTargetData.charId) || !tokenTargetData.hasStatus(attributeHandler, "Stat_Injured")) {
                return [];
            }
            return [`${tokenTargetData.displayName} is Injured and loses Focus: ${clear(tokenTargetData.charId).join(", ")}`];
        },
        // The round's price once the player has chosen: 1 Qi. The rules let a character focus on
        // one technique at a time, but that is left to the players: extra ones are kept, for the
        // same 1 Qi. Without the Qi, all that cost it end. Returns the lines for the chat.
        payUpkeep = function (charId) {
            let tokenTargetData = getTokens(charId)[0];
            clearOffers(charId);
            if (tokenTargetData == undefined || !hasEffects(charId)) {
                return [];
            }
            let injuredMessages = endForInjured(tokenTargetData);
            if (injuredMessages.length > 0) {
                return injuredMessages;
            }
            let effects = getCoveredEffects(charId);
            let paid = effects.filter(effect => effect.freeFrom == "");
            let names = paid.map(effect => effect.name).join(", ");
            let qi = WuxDef.GetTitle("Qi");
            let messages = effects.filter(effect => effect.freeFrom != "").map(effect =>
                `${tokenTargetData.displayName} keeps up ${effect.name} at no cost (${effect.freeFrom})`);
            if (paid.length == 0) {
                return messages;
            }
            let canPay = true;
            let attributeHandler = new SandboxAttributeHandler(charId);
            tokenTargetData.refreshCombatDetails(attributeHandler);
            tokenTargetData.addEnergy(attributeHandler, -1, function (results, attrHandler, attributeVar, tokenData) {
                canPay = results.newValue >= 0 && results.remainder >= 0;
                if (canPay) {
                    tokenData.applyResultsToEnergy(results, attrHandler, attributeVar, tokenData);
                }
            });
            attributeHandler.run();
            if (!canPay) {
                paid.forEach(effect => remove(charId, effect.name));
                return messages.concat([`${tokenTargetData.displayName} has no ${qi} to keep up ${names}, which ${paid.length == 1 ? "ends" : "end"}`]);
            }
            return messages.concat([`${tokenTargetData.displayName} loses 1 ${qi} to keep up ${names}`]);
        };

    return {
        Add: add,
        Remove: remove,
        Clear: clear,
        HasEffects: hasEffects,
        AddOffer: addOffer,
        StartOffers: startOffers,
        IsOnlyFreeFocus: isOnlyFreeFocus,
        SetFree: setFree,
        GetFree: getFree,
        ClearFree: clearFree,
        EndForInjured: endForInjured,
        PayUpkeep: payUpkeep
    };
}());

// Harmony on a character's sheet (WuxHarmony, WAPI-Database.js): opening a Dantian, spending the
// highest one, and losing them to neglect. Generic NPC tokens share a sheet, so they have none and
// techniques don't charge them for it.
var Harmony = Harmony || (function () {
    'use strict';

    var
        getLevel = function (charId) {
            return WuxHarmony.GetLevel(WuxHarmony.GetVariables().map(variable => getAttrByName(charId, variable)));
        },
        // Opens the lowest ones up to level and closes the rest. Creates the attributes if the
        // sheet has never stored them.
        setLevel = function (charId, level) {
            WuxHarmony.GetVariables().forEach(function (variable, index) {
                let value = index < level ? "on" : "0";
                let attribute = findObjs({_characterid: charId, _type: "attribute", name: variable}, {caseInsensitive: true})[0];
                if (attribute == undefined) {
                    createObj("attribute", {_characterid: charId, name: variable, current: value});
                }
                else if (attribute.get("current") !== value) {
                    attribute.set("current", value);
                }
            });
        },
        // Opens one Dantian (0 is the Lower) if those below it are open. Returns the chat line.
        open = function (tokenTargetData, index) {
            let name = tokenTargetData.displayName;
            if (!tokenTargetData.isCharacter()) {
                return `${name} has no Harmony`;
            }
            let dantian = WuxHarmony.GetDantian();
            let title = WuxHarmony.GetName(dantian[index]);
            let level = getLevel(tokenTargetData.charId);
            if (level > index) {
                return `${name}'s ${title} is already open`;
            }
            if (level < index) {
                return `${name}'s ${title} can't open while their ${WuxHarmony.GetName(dantian[level])} is closed`;
            }
            setLevel(tokenTargetData.charId, index + 1);
            return `${name} opens their ${title}`;
        },
        canSpend = function (tokenTargetData, amount) {
            return !tokenTargetData.isCharacter() || getLevel(tokenTargetData.charId) >= amount;
        },
        // Closes the highest ones. Returns the chat line.
        spend = function (tokenTargetData, amount) {
            if (!tokenTargetData.isCharacter()) {
                return "";
            }
            let level = getLevel(tokenTargetData.charId);
            let newLevel = Math.max(0, level - amount);
            setLevel(tokenTargetData.charId, newLevel);
            let closed = WuxHarmony.GetDantian().slice(newLevel, level).reverse().map(WuxHarmony.GetName);
            return `Spent ${amount} Harmony: ${closed.join(", ")} closed`;
        },
        // Neglect: closes every Dantian from this one up. Returns the chat line.
        lose = function (tokenTargetData, index) {
            let name = tokenTargetData.displayName;
            let level = tokenTargetData.isCharacter() ? getLevel(tokenTargetData.charId) : 0;
            if (level <= index) {
                return `${name} has no Harmony to lose from this`;
            }
            setLevel(tokenTargetData.charId, index);
            return `${name}'s Harmony drops to ${index}`;
        };

    return {
        GetLevel: getLevel,
        Open: open,
        CanSpend: canSpend,
        Spend: spend,
        Lose: lose
    };
}());

// Wounds, which outlast a conflict, and Push Through, which spends them for one. Each Wound a
// character starts a conflict with takes 1 of their starting Qi (setEnergyToStart, WAPI-Target.js);
// at Round Start they may push through one to get it back. Only unique characters have Wounds:
// generic NPC tokens share a sheet.
var Wounds = Wounds || (function () {
    'use strict';

    var
        getNumber = function (charId, variable) {
            return parseInt(getAttrByName(charId, variable)) || 0;
        },
        // Creates the attribute if the sheet has never stored it.
        setNumber = function (charId, variable, value) {
            let attribute = findObjs({_characterid: charId, _type: "attribute", name: variable}, {caseInsensitive: true})[0];
            if (attribute == undefined) {
                createObj("attribute", {_characterid: charId, name: variable, current: `${value}`});
            }
            else if (`${attribute.get("current")}` !== `${value}`) {
                attribute.set("current", `${value}`);
            }
        },
        clamp = function (value) {
            return Math.max(0, Math.min(WuxTechSections.MaxWounds, value));
        },

        // How many the character has. The field on the sheet can be typed into.
        getCount = function (tokenTargetData) {
            return tokenTargetData.isCharacter() ? clamp(getNumber(tokenTargetData.charId, WuxDef.GetVariable("Cmb_Wounds"))) : 0;
        },
        // Returns how many were gained, or lost if negative.
        add = function (tokenTargetData, value) {
            if (!tokenTargetData.isCharacter() || isNaN(value)) {
                return 0;
            }
            let count = getCount(tokenTargetData);
            let newCount = clamp(count + value);
            setNumber(tokenTargetData.charId, WuxDef.GetVariable("Cmb_Wounds"), newCount);
            return newCount - count;
        },

        // A technique heals Wounds: once per day for each character, whoever uses it. A day ends
        // with a full rest. Returns the line for the chat. (A Hearty Meal heals one apart from
        // this, with no limit: applyMealToToken, WAPI-Adventure.js.)
        treat = function (tokenTargetData, value) {
            let name = tokenTargetData.displayName;
            if (getCount(tokenTargetData) == 0) {
                return `${name} has no Wounds to heal`;
            }
            let treatedVar = WuxDef.GetVariable("Cmb_Wounds", "_treated");
            if (getNumber(tokenTargetData.charId, treatedVar) == 1) {
                return `${name} already had a Wound healed by a technique today`;
            }
            let healed = -1 * add(tokenTargetData, -1 * value);
            setNumber(tokenTargetData.charId, treatedVar, 1);
            return `${name} heals ${healed} ${healed == 1 ? "Wound" : WuxDef.GetTitle("Cmb_Wounds")} (${getCount(tokenTargetData)} left)`;
        },
        // A full rest: heals one unless a poison keeps it (keepsWounds), and techniques can heal
        // another. Returns how many were healed.
        rest = function (tokenTargetData, keepsWounds) {
            if (!tokenTargetData.isCharacter()) {
                return 0;
            }
            setNumber(tokenTargetData.charId, WuxDef.GetVariable("Cmb_Wounds", "_treated"), 0);
            return keepsWounds ? 0 : -1 * add(tokenTargetData, -1);
        },

        // How many can still be pushed through in this conflict.
        getUnspent = function (charId) {
            return getNumber(charId, WuxTechSections.GetPushVariable());
        },
        canPush = function (charId) {
            return getNumber(charId, WuxTechSections.GetPushVariable("_ready")) == 1;
        },
        // As a round starts: offers Push Through to those with a Wound left. A conflict's first
        // round counts the Wounds; those gained later wait for the next conflict.
        startRound = function (tokenTargetData, isConflictStart) {
            let charId = tokenTargetData.charId;
            if (isConflictStart) {
                setNumber(charId, WuxTechSections.GetPushVariable(), getCount(tokenTargetData));
            }
            setNumber(charId, WuxTechSections.GetPushVariable("_ready"), getUnspent(charId) > 0 ? 1 : 0);
        },
        // Round upkeep is over, or this round's push is used.
        close = function (charId) {
            setNumber(charId, WuxTechSections.GetPushVariable("_ready"), 0);
        },
        endConflict = function (charId) {
            close(charId);
            setNumber(charId, WuxTechSections.GetPushVariable(), 0);
        },

        // The HP is lost outright: no resistance or Mantle. Returns the lines for the chat.
        pushThrough = function (tokenTargetData) {
            let charId = tokenTargetData.charId;
            if (!canPush(charId) || getUnspent(charId) <= 0) {
                return [];
            }
            close(charId);
            let name = tokenTargetData.displayName;
            let qi = WuxDef.GetTitle("Qi");
            let messages = [];
            let attributeHandler = new SandboxAttributeHandler(charId);
            attributeHandler.addMod([WuxDef.GetVariable("PotencyDice"), WuxDef.GetVariable("Potency"), EdgeState.getFullVariable()]);
            attributeHandler.addGetAttrCallback(function (attrGetter) {
                let roll = new TokenTargetEffectsData(tokenTargetData).rollOwnPotency(attrGetter, 2);
                let loss = Format.ShowTooltip(`${roll.total} HP`, roll.getTooltip());
                let isPushed = false;
                let changeHandler = new SandboxAttributeHandler(charId);
                tokenTargetData.addHp(changeHandler, -1 * roll.total, function (results, attrHandler, attributeVar, tokenData) {
                    if (results.newValue <= 0) {
                        messages.push(`${name} tries to Push Through a Wound, but losing ${loss} would reduce them to 0. Nothing happens`);
                        return;
                    }
                    isPushed = true;
                    tokenData.applyResultsToHp(results, attrHandler, attributeVar, tokenData);
                });
                changeHandler.run();
                if (!isPushed) {
                    return;
                }
                setNumber(charId, WuxTechSections.GetPushVariable(), getUnspent(charId) - 1);
                let gainHandler = new SandboxAttributeHandler(charId);
                tokenTargetData.refreshCombatDetails(gainHandler);
                tokenTargetData.addEnergy(gainHandler, 1);
                tokenTargetData.addStatus(gainHandler, "Stat_Distracted", 1);
                gainHandler.run();
                messages.push(`${name} Pushes Through a Wound`);
                messages.push(`${name} gains 1 ${qi}, loses ${loss} and gains 1 rank of ${WuxDef.GetTitle("Stat_Distracted")}`);
            });
            attributeHandler.run();
            return messages;
        };

    return {
        GetCount: getCount,
        Add: add,
        Treat: treat,
        Rest: rest,
        CanPush: canPush,
        StartRound: startRound,
        Close: close,
        EndConflict: endConflict,
        PushThrough: pushThrough
    };
}());

// Momentum: the first time each character becomes Injured in a conflict, everyone on the other
// teams gains 1 Qi. It rewards spreading damage over finishing off the Injured.
var Momentum = Momentum || (function () {
    'use strict';

    var
        reset = function () {
            state.WuxConflictManager.momentum = {};
        },
        // tokenTargetData: who just became Injured. Returns the lines for the chat.
        gain = function (tokenTargetData) {
            let conflict = state.WuxConflictManager;
            if (conflict == undefined || !conflict.conflictType) {
                return [];
            }
            // By token: generic NPCs share a sheet, and each counts.
            let given = conflict.momentum = conflict.momentum || {};
            let isInConflict = false;
            let opponents = [];
            let teamIndex = tokenTargetData.getTeamIndex();
            TargetReference.IterateOverActiveTargetData(function (activeTargetData) {
                if (activeTargetData.tokenId == tokenTargetData.tokenId) {
                    isInConflict = true;
                }
                else if (activeTargetData.charId && activeTargetData.getTeamIndex() != teamIndex) {
                    opponents.push(activeTargetData);
                }
            });
            if (!isInConflict || given[tokenTargetData.tokenId]) {
                return [];
            }
            given[tokenTargetData.tokenId] = true;
            if (opponents.length == 0) {
                return [];
            }
            opponents.forEach(function (opponent) {
                let attributeHandler = new SandboxAttributeHandler(opponent.charId);
                opponent.refreshCombatDetails(attributeHandler);
                opponent.addEnergy(attributeHandler, 1);
                attributeHandler.run();
            });
            return [`${WuxDef.GetTitle("System_Momentum")}! ${opponents.map(opponent => opponent.displayName).join(", ")} ` +
                `${opponents.length == 1 ? "gains" : "gain"} 1 ${WuxDef.GetTitle("Qi")}`];
        };

    return {
        Reset: reset,
        Gain: gain
    };
}());

var WuxConflictManager = WuxConflictManager || (function () {
    'use strict';

    var schemaVersion = "0.1.3",

        checkInstall = function () {
            if (!state.hasOwnProperty('WuxConflictManager') || state.WuxConflictManager.version !== schemaVersion) {
                state.WuxConflictManager = {
                    version: schemaVersion,
                    conflictType: "",
                    round: 0,
                    teams: [],
                    activeTeamIndex: 0,
                    startRoundTeamIndex: 0,
                };
                setDefaultTeams();
            }
            // Games saved before the Other team existed have only Ally and Enemy.
            if (state.WuxConflictManager.teams.length < 3) {
                state.WuxConflictManager.teams.push(new TeamData("Other", 2, false, ""));
            }
        },
        handleInput = function (msg, tag, content) {
            switch (tag) {
                case "!cmbsettype":
                    commandSetConflictType(msg, content);
                    break;
                case "!cmbstart":
                    commandStartConflict(msg, content);
                    break;
                case "!cmbcancel":
                    commandCancelConflict(msg);
                    break;
                case "!cmbhealonstart":
                    commandToggleHealOnStart(msg);
                    break;
                case "!startround":
                    commandStartRound();
                    break;
                case "!endroundupdate":
                    commandEndRoundUpdate();
                    break;
                case "!finishupkeep":
                    commandFinishUpkeep(content);
                    break;
                case "!freefocus":
                    commandFreeFocus(content);
                    break;
                case "!endfocus":
                    commandEndFocus(content);
                    break;
                case "!pushthrough":
                    commandPushThrough(content);
                    break;
                case "!startturn":
                    commandStartTurn(msg);
                    break;
                case "!endturn":
                    commandEndTurn(msg, content);
                    break;
                case "!endcombat":
                    commandEndConflict();
                    break;
                case "!conflictxp":
                    commandGainConflictXP();
                    break;
                case "!rollinit":
                    rollInitiative();
                    break;
            }
        },

        // Setting up a conflict: its type is picked, tokens are added to teams, then it is
        // started. Until then the type is only setupType, so nothing treats it as running.
        commandSetConflictType = function (msg, content) {
            if (!state.WuxConflictManager.conflictType && isConflictType(content)) {
                state.WuxConflictManager.setupType = content;
                TargetReference.PrepareActiveTokens(content);
                TargetReference.HealPreparedTokens();
            }
            TargetReference.ShowConflictOptions(msg);
        },
        // content: the type to restart a running conflict as, or empty to start the one set up.
        commandStartConflict = function (msg, content) {
            let conflictType = content || state.WuxConflictManager.setupType;
            let problem = !isConflictType(conflictType) ? "Choose Battle or Social before starting."
                : (!TargetReference.HasActiveTargets() ? "Add tokens to a team before starting." : "");
            if (problem) {
                let warningMessage = new SystemInfoMessage(problem);
                warningMessage.setSender("System");
                WuxMessage.SendToSenderAndGM(warningMessage, msg);
                return;
            }
            let isRestart = !!state.WuxConflictManager.conflictType;
            state.WuxConflictManager.conflictType = conflictType;
            state.WuxConflictManager.setupType = "";
            startConflict(isRestart);
            TargetReference.ShowConflictOptions(msg);
        },
        // Drops a conflict that is still being set up: its type, its teams, and the tokens that
        // were prepped for it. A running one is ended with End Conflict instead.
        commandCancelConflict = function (msg) {
            if (!state.WuxConflictManager.conflictType) {
                TargetReference.ResetPreparedTokens();
                resetCombatStateVariables();
            }
            TargetReference.ShowConflictOptions(msg);
        },
        // Whether this conflict's battle restores everyone in it. Off again once it ends.
        commandToggleHealOnStart = function (msg) {
            if (playerIsGM(msg.playerid)) {
                state.WuxConflictManager.healOnStart = !state.WuxConflictManager.healOnStart;
                if (!state.WuxConflictManager.conflictType) {
                    TargetReference.HealPreparedTokens();
                }
            }
            TargetReference.ShowConflictOptions(msg);
        },
        isConflictType = function (conflictType) {
            return conflictType == "Battle" || conflictType == "Social";
        },
        commandStartRound = function () {
            startRound();
            TargetReference.ShowConflictOptionsToGM();
        },
        commandEndRoundUpdate = function () {
            endRoundUpdate();
        },
        // content: the character's id, sent by the sheet's Finish Round Upkeep button.
        commandFinishUpkeep = function (content) {
            finishUpkeep(content);
        },
        // content: the character's id and the technique, sent by the sheet's Focus Effects area.
        commandFreeFocus = function (content) {
            let [charId, techniqueName] = content.split("$$").map(part => part.trim());
            maintainForFree(charId, techniqueName);
        },
        commandEndFocus = function (content) {
            let [charId, techniqueName] = content.split("$$").map(part => part.trim());
            endFocus(charId, techniqueName);
        },
        // content: the character's id, sent by the sheet's Push Through button.
        commandPushThrough = function (content) {
            pushThrough(content);
        },
        commandStartTurn = function (msg) {
            startTurn(msg);
        },
        // content: the character's id when sent by the sheet's End Turn button, otherwise empty
        // and the selected tokens end their turn.
        commandEndTurn = function (msg, content) {
            endTurn(msg, content);
        },
        commandEndConflict = function () {
            endConflict();
        },
        commandGainConflictXP = function () {
            let levelVar = WuxDef.GetVariable("Level");
            let crVar = WuxDef.GetVariable("CR");
            let vitalityVar = WuxDef.GetVariable("Cmb_Vitality");
            let xpDefinition = WuxDef.Get("XP");
            let ppDefinition = WuxDef.Get("PP");

            let allyTeam = TargetReference.GetActiveTargetsOnTeam(0);
            let allyTeamXp = [];
            let enemyTeam = TargetReference.GetActiveTargetsOnTeam(1);
            if (allyTeam.length == 0 || enemyTeam.length == 0) {
                Debug.LogError(`[commandGainConflictXP] Not enough teams to grant XP. Ally Team: ${allyTeam.length}, Enemy Team: ${enemyTeam.length}`);
                return;
            }
            for (let i = 0; i < allyTeam.length; i++) {
                allyTeamXp.push({level: 0, cr: 0, xp: 0.0, pp: 0.0, xpBreakdown: "", ppBreakdown: ""});
                let attributeHandler = new SandboxAttributeHandler(allyTeam[i].charId);
                attributeHandler.addMod([levelVar, crVar, xpDefinition.getVariable(), ppDefinition.getVariable()]);
                attributeHandler.addGetAttrCallback(function (attrHandler) {
                    allyTeamXp[i].level = attrHandler.parseInt(levelVar);
                    allyTeamXp[i].cr = attrHandler.parseInt(crVar);
                });
                attributeHandler.run();
            }
            
            for (let i = 0; i < enemyTeam.length; i++) {
                let attributeHandler = new SandboxAttributeHandler(enemyTeam[i].charId);
                attributeHandler.addGetAttrCallback(function (attrHandler) {
                    let enemyLevel = attrHandler.parseInt(levelVar, 0, false);
                    let enemyCR = attrHandler.parseInt(crVar, 0, false);
                    let enemyVitality = attrHandler.parseInt(vitalityVar, 0, true);
                    if (enemyVitality <= 0) {
                        enemyVitality = 1;
                    }
                    
                    for (let j = 0; j < allyTeamXp.length; j++) {
                        let levelDiff = enemyLevel - allyTeamXp[j].level;
                        let crDiff = enemyCR - allyTeamXp[j].cr;
                        
                        let xpMod = (levelDiff > 0 ? Math.floor(levelDiff * 0.75) : Math.floor(levelDiff / 3)) + (crDiff * 2);
                        // Base 10 (was 5): levels now take 100 XP instead of 60.
                        let xpGain = Math.max(1, 10 + xpMod) * enemyVitality;
                        
                        let ppMod = (levelDiff > 0 ? Math.floor(levelDiff * 0.75) : Math.floor(levelDiff / 2));
                        // Base 4 (was 2): a bonus Training Point now takes 100 PP instead of 60.
                        let ppGain = Math.max(1, 4 + ppMod) * enemyVitality;
                        
                        allyTeamXp[j].xp += xpGain;
                        if (allyTeamXp[j].xpBreakdown != "") {
                            allyTeamXp[j].xpBreakdown += " + ";
                        }
                        allyTeamXp[j].xpBreakdown += `${xpGain}(${enemyTeam[i].displayName})`;

                        allyTeamXp[j].pp += ppGain;
                        if (allyTeamXp[j].ppBreakdown != "") {
                            allyTeamXp[j].ppBreakdown += " + ";
                        }
                        allyTeamXp[j].ppBreakdown += `${ppGain}(${enemyTeam[i].displayName})`;
                    }
                });
                attributeHandler.run();
            }
            
            let message = "";
            let messages = [];
            messages.push("Conflict XP Results:");
            for (let i = 0; i < allyTeam.length; i++) {
                let attributeHandler = new SandboxAttributeHandler(allyTeam[i].charId);
                message = `${allyTeam[i].displayName} gains ${Format.ShowTooltip(allyTeamXp[i].xp, allyTeamXp[i].xpBreakdown)}` +
                    ` XP and ${Format.ShowTooltip(allyTeamXp[i].pp, allyTeamXp[i].ppBreakdown)} PP`;
                allyTeam[i].addModNoCap("XP", attributeHandler, allyTeamXp[i].xp, 
                    function (results, attrHandler, attributeVar) {
                        attrHandler.addUpdate(attributeVar, results.newValue, false);
                    });
                allyTeam[i].addModNoCap("PP", attributeHandler, allyTeamXp[i].pp,
                    function (results, attrHandler, attributeVar) {
                        attrHandler.addUpdate(attributeVar, results.newValue, false);
                    });
                attributeHandler.run();
                messages.push(message);
            }

            let systemMessage = new SystemInfoMessage(messages);
            systemMessage.setSender("System");
            WuxMessage.Send(systemMessage);
        },

        setDefaultTeams = function () {
            state.WuxConflictManager.teams = [];
            state.WuxConflictManager.teams.push(new TeamData("Ally", 0, true, ""));
            state.WuxConflictManager.teams.push(new TeamData("Enemy", 1, false, ""));
            state.WuxConflictManager.teams.push(new TeamData("Other", 2, false, ""));
        },

        // Tokens are set up as they're added, so starting only sets up those that weren't (all of
        // them on a restart).
        startConflict = function (isRestart) {
            state.WuxConflictManager.round = 0;
            state.WuxConflictManager.initiativeRolled = false;
            if (!TargetReference.HasActiveTargets()) {
                Debug.LogError(`[startConflict] No Active Targets for Conflict`);
                return;
            }
            Momentum.Reset();
            TargetReference.PrepareActiveTokens(state.WuxConflictManager.conflictType, isRestart);
            startRound(true);
        },
        endConflict = function () {
            TargetReference.IterateOverActiveTargetData(function (tokenTargetData) {
                if (tokenTargetData != undefined) {
                    setSheetTurn(tokenTargetData.charId, false);
                    setSheetUpkeep(tokenTargetData.charId, false);
                    FocusEffects.ClearFree(tokenTargetData.charId);
                    Wounds.EndConflict(tokenTargetData.charId);
                    QiActions.Reset(tokenTargetData.charId);
                    setSheetFilter(tokenTargetData.charId, "All");
                    TokenReference.ResetTokenDisplay(tokenTargetData);
                }
            });
            resetCombatStateVariables();

            let systemMessage = new SystemInfoMessage("Conflict Has Finished");
            systemMessage.setSender("System");
            WuxMessage.Send(systemMessage, "GM");
        },
        rollInitiative = function () {
            let initDef = WuxDef.Get("Initiative");
            let tableData = new TableMessage(["Name", initDef.title]);
            let tokenTargetDataArray = [];
            TargetReference.IterateOverActiveTargetData(function (tokenTargetData) {
                tokenTargetDataArray.push(tokenTargetData);
            });
            if (tokenTargetDataArray.length == 0) {
                // Nothing to roll for (no tokens added to the conflict yet); results[0] below would throw.
                let warningMessage = new SystemInfoMessage("No characters are in the conflict. Add tokens before rolling initiative.");
                warningMessage.setSender("System");
                WuxMessage.Send(warningMessage, "GM");
                return;
            }
            let results = tableData.addTargetModifierTable(tokenTargetDataArray, initDef.getVariable());
            state.WuxConflictManager.initiativeRolled = true;
            state.WuxConflictManager.startRoundTeamIndex = results[0].tokenTargetData.getTeamIndex();

            let setTeams = [];
            let teamsToSet = state.WuxConflictManager.teams.length;
            for (let i = 0; i < teamsToSet; i++) {
                setTeams[i] = false;
            }
            for (let i = 0; i < results.length; i++) {
                let result = results[i];
                let teamIndex = result.tokenTargetData.getTeamIndex();
                if (!setTeams[teamIndex]) {
                    state.WuxConflictManager.teams[teamIndex].lastActiveOwner = result.tokenTargetData.owner;
                    setTeams[teamIndex] = true;
                    teamsToSet--;
                    if (teamsToSet <= 0) {
                        break;
                    }
                }
            }

            let systemMessage = new SystemInfoMessage(tableData.print());
            systemMessage.setSender("System");
            WuxMessage.Send(systemMessage);
        },
        resetCombatStateVariables = function () {
            TargetReference.ClearActiveTargetData();
            state.WuxConflictManager.round = 0;
            state.WuxConflictManager.initiativeRolled = false;
            state.WuxConflictManager.isRoundUpdate = false;
            state.WuxConflictManager.conflictType = "";
            state.WuxConflictManager.setupType = "";
            // Switched on by hand for each conflict.
            state.WuxConflictManager.healOnStart = false;
            Momentum.Reset();
            setDefaultTeams();
        },

        // sheet filters
        // ---------------------------

        // Sets a character's attribute, creating it if the sheet has never stored it
        // (SandboxAttributeHandler.addUpdate skips attributes that don't exist yet).
        setSheetAttribute = function (charId, attributeName, newValue) {
            let attribute = findObjs({_characterid: charId, _type: "attribute", name: attributeName}, {caseInsensitive: true})[0];
            if (attribute == undefined) {
                createObj("attribute", {_characterid: charId, name: attributeName, current: newValue});
            }
            else if (attribute.get("current") !== newValue) {
                attribute.set("current", newValue);
            }
        },
        // Picks one of the Actions page's filters (WuxTechSections.FilterRows, WAPI-Filter.js)
        // on the character's sheet, unless its Keep My Action Filter setting is on.
        setSheetFilter = function (charId, filterName) {
            if (getAttrByName(charId, WuxDef.GetVariable("Forme_KeepActionFilter")) === "on") {
                return;
            }
            setSheetAttribute(charId, WuxDef.GetVariable("Action_FormeTechniques", "FilterPreset"), filterName);
        },
        // Whether it is the character's turn. The flag is the filter that the sheet's Next Step
        // button opens, "Combat" or "Social", or "0" when it isn't their turn. The sheet shows
        // its Next Step and End Turn buttons by it (buildTurnButtons, WuxGS-Base.js).
        setSheetTurn = function (charId, isTurn) {
            let turnFilter = state.WuxConflictManager.conflictType == "Social" ? "Social" : "Combat";
            setSheetAttribute(charId, WuxDef.GetVariable("Action_EndTurn", "_turn"), isTurn ? turnFilter : "0");
        },
        isSheetTurn = function (charId) {
            let turnFilter = getAttrByName(charId, WuxDef.GetVariable("Action_EndTurn", "_turn"));
            return turnFilter === "Combat" || turnFilter === "Social";
        },

        // round upkeep
        // Whether the character still has round upkeep: "1" from the round's start, if they have
        // Round Start techniques to use, until they finish; otherwise "0". The sheet shows its
        // Finish Round Upkeep button by it (buildUpkeepButton, WuxGS-Base.js).
        setSheetUpkeep = function (charId, hasUpkeep) {
            setSheetAttribute(charId, WuxDef.GetVariable("Action_FinishUpkeep", "_pending"), hasUpkeep ? "1" : "0");
        },
        isSheetUpkeep = function (charId) {
            return getAttrByName(charId, WuxDef.GetVariable("Action_FinishUpkeep", "_pending")) === "1";
        },
        // Whether the character has a Round Start technique that their Actions page shows and
        // lets them use. Its own conditions ("you have an active Focus") aren't checked. Those
        // that only free a Focus Effect aren't used: the Focus Effects area has buttons for it.
        hasRoundStartAction = function (charId) {
            let isSet = value => value != undefined && value !== "" && value !== "0";
            let isBasicUsable = WuxTechs.Filter(new DatabaseFilterData("style", "Basic")).some(function (technique) {
                let getValue = suffix => getAttrByName(charId, technique.createDefinition(WuxDef.Get("Technique")).getVariable(suffix));
                return technique.action === "RoundStart" && getValue("_techshown") !== "0" && !isSet(getValue("_techunusable"));
            });
            if (isBasicUsable) {
                return true;
            }

            return getRoundStartRows(charId).some(techniqueName => !FocusEffects.IsOnlyFreeFocus(charId, techniqueName));
        },
        // The names of the learned ones, "" for a row that has none.
        getRoundStartRows = function (charId) {
            let isSet = value => value != undefined && value !== "" && value !== "0";
            // The sheet's Round Start rows (setRowAvailability, Worker-Actions.js): the max slot
            // of TechActionType is "0" while a row is hidden, and TechRequirement holds why the
            // technique can't be used, "0" when it can.
            let rowPrefix = `${WuxDef.GetVariable("RepeatingTechRoundStart")}_`;
            let shownField = `_${WuxDef.GetUntypedVariable("Action", "TechActionType")}`;
            let reasonField = `_${WuxDef.GetUntypedVariable("Action", "TechRequirement")}`;
            let nameField = `_${WuxDef.GetUntypedVariable("Action", "TechTrueName")}`;
            let names = {};
            let shownRows = [];
            let unusableRows = [];
            findObjs({_characterid: charId, _type: "attribute"}).forEach(function (attribute) {
                let name = attribute.get("name");
                if (!name.startsWith(rowPrefix)) {
                    return;
                }
                if (name.endsWith(shownField) && isSet(attribute.get("max"))) {
                    shownRows.push(name.slice(0, -shownField.length));
                }
                else if (name.endsWith(reasonField) && isSet(attribute.get("current"))) {
                    unusableRows.push(name.slice(0, -reasonField.length));
                }
                else if (name.endsWith(nameField)) {
                    names[name.slice(0, -nameField.length)] = attribute.get("current");
                }
            });
            return shownRows.filter(row => !unusableRows.includes(row)).map(row => names[row] || "");
        },
        // Round Start techniques to use, Focus Effects to choose between, or a Wound to push through.
        hasRoundUpkeep = function (charId) {
            return FocusEffects.HasEffects(charId) || Wounds.CanPush(charId) || hasRoundStartAction(charId);
        },
        // Marks who in the conflict has round upkeep, clearing everyone else. Returns their names.
        startUpkeep = function () {
            let checked = {};
            TargetReference.IterateOverActiveTargetData(function (tokenTargetData) {
                let charId = tokenTargetData.charId;
                if (!checked[charId]) {
                    checked[charId] = true;
                    setSheetUpkeep(charId, hasRoundUpkeep(charId));
                }
            });
            return getUpkeepNames();
        },
        // The names of those who haven't finished. Tokens that share a sheet count once.
        // hasReason (optional): only those it returns true for, by the character's id.
        getUpkeepNames = function (hasReason) {
            let names = {};
            TargetReference.IterateOverActiveTargetData(function (tokenTargetData) {
                if (names[tokenTargetData.charId] == undefined && isSheetUpkeep(tokenTargetData.charId)
                    && (hasReason == undefined || hasReason(tokenTargetData.charId))) {
                    names[tokenTargetData.charId] = tokenTargetData.displayName;
                }
            });
            return Object.values(names);
        },
        // A character finishes their round upkeep; once nobody has any left, the round goes on.
        finishUpkeep = function (charId) {
            if (charId == undefined || charId == "" || !isSheetUpkeep(charId)) {
                // Also a second click before the button went away.
                return;
            }
            setSheetUpkeep(charId, false);
            Wounds.Close(charId);
            if (!isSheetTurn(charId)) {
                setSheetFilter(charId, "Off Turn");
            }
            if (!state.WuxConflictManager.isRoundUpdate) {
                return;
            }
            let messages = [`${getAttrByName(charId, WuxDef.GetVariable("DisplayName")) || "A character"} Finishes Round Upkeep`];
            TargetReference.IterateOverActiveTargetData(function (tokenTargetData) {
                if (tokenTargetData.charId == charId) {
                    messages[0] = `${tokenTargetData.displayName} Finishes Round Upkeep`;
                }
            });
            messages = messages.concat(FocusEffects.PayUpkeep(charId));
            let remainingNames = getUpkeepNames();
            if (remainingNames.length == 0) {
                endRoundUpdate(messages);
                return;
            }
            messages.push(`Waiting on: ${remainingNames.join(", ")}`);
            let systemMessage = new SystemInfoMessage(messages);
            systemMessage.setSender("System");
            WuxMessage.Send(systemMessage);
        },
        // The character chooses the one Focus Effect they maintain for free this round.
        maintainForFree = function (charId, techniqueName) {
            if (charId == undefined || charId == "" || !FocusEffects.SetFree(charId, techniqueName)) {
                return;
            }
            let systemMessage = new SystemInfoMessage(`${getAttrByName(charId, WuxDef.GetVariable("DisplayName")) || "A character"} maintains ${techniqueName} for free (${FocusEffects.GetFree(charId).source})`);
            systemMessage.setSender("System");
            WuxMessage.Send(systemMessage);
        },
        // The character stops focusing on a technique, whenever they like.
        endFocus = function (charId, techniqueName) {
            if (charId == undefined || charId == "" || !FocusEffects.Remove(charId, techniqueName)) {
                // Also a second click before the effect went away.
                return;
            }
            let systemMessage = new SystemInfoMessage(`${getAttrByName(charId, WuxDef.GetVariable("DisplayName")) || "A character"} drops ${techniqueName}. Its effect ends`);
            systemMessage.setSender("System");
            WuxMessage.Send(systemMessage);
            // With nothing left to choose or use, their round upkeep is done.
            if (state.WuxConflictManager.isRoundUpdate && isSheetUpkeep(charId) && !hasRoundUpkeep(charId)) {
                finishUpkeep(charId);
            }
        },
        // The character pushes through a Wound, once per round, before finishing their upkeep.
        pushThrough = function (charId) {
            if (charId == undefined || charId == "" || !state.WuxConflictManager.isRoundUpdate || !isSheetUpkeep(charId) || !Wounds.CanPush(charId)) {
                // Also a second click before the button went away.
                return;
            }
            let tokenTargetData;
            TargetReference.IterateOverActiveTargetData(function (activeTargetData) {
                if (tokenTargetData == undefined && activeTargetData.charId == charId) {
                    tokenTargetData = activeTargetData;
                }
            });
            if (tokenTargetData == undefined) {
                return;
            }
            let systemMessage = new SystemInfoMessage(Wounds.PushThrough(tokenTargetData));
            systemMessage.setSender("System");
            WuxMessage.Send(systemMessage);
            // With nothing left to choose or use, their round upkeep is done.
            if (!hasRoundUpkeep(charId)) {
                finishUpkeep(charId);
            }
        },
        sendTurnWarning = function (msg, text) {
            let warningMessage = new SystemInfoMessage(text);
            warningMessage.setSender("System");
            WuxMessage.SendToSender(warningMessage, msg);
        },

        // round start
        startRound = function (startConflict) {
            // A round started over unfinished upkeep: those still choosing keep what they have.
            let messages = state.WuxConflictManager.isRoundUpdate ? payRemainingFocus() : [];
            state.WuxConflictManager.round++;
            messages.push(`Round ${state.WuxConflictManager.round} Begins!`);
            let checked = {};
            TargetReference.IterateOverActiveTargetData(function (tokenTargetData) {
                let charId = tokenTargetData.charId;
                if (checked[charId]) {
                    return;
                }
                checked[charId] = true;
                QiActions.Reset(charId);
                Wounds.StartRound(tokenTargetData, startConflict);
                FocusEffects.ClearFree(charId);
                messages = messages.concat(FocusEffects.EndForInjured(tokenTargetData));
                if (FocusEffects.HasEffects(charId)) {
                    messages = messages.concat(FocusEffects.StartOffers(tokenTargetData, getRoundStartRows(charId)));
                }
            });
            // With no round upkeep to wait for, the round goes straight to its next step.
            let upkeepNames = startUpkeep();
            state.WuxConflictManager.isRoundUpdate = upkeepNames.length > 0;
            messages = messages.concat(setStartRoundTokens(startConflict, upkeepNames.length > 0 ? "Round Start" : "Off Turn"));
            let actionNames = getUpkeepNames(hasRoundStartAction);
            let focusNames = getUpkeepNames(FocusEffects.HasEffects);
            let woundNames = getUpkeepNames(Wounds.CanPush);
            // What the round is waiting on, kept apart from what just happened: one line per
            // instruction, with each character's lines together.
            let upkeepMessages = [];
            Array.from(new Set(upkeepNames)).forEach(function (name) {
                if (actionNames.includes(name)) {
                    upkeepMessages.push(`${name} may have Round Start actions`);
                }
                if (focusNames.includes(name)) {
                    upkeepMessages.push(`${name} must choose which Focus Effect to keep up`);
                }
                if (woundNames.includes(name)) {
                    upkeepMessages.push(`${name} may Push Through a Wound`);
                }
            });
            if (upkeepMessages.length > 0) {
                upkeepMessages.unshift("Round Upkeep:");
            }
            if (upkeepNames.length == 0) {
                upkeepMessages.push("No one has Round Start actions");
            }
            sendStartRoundMessage(messages, upkeepMessages);
        },
        
        setStartRoundTokens = function (startConflict, filterName) {
            let messages = [];
            TargetReference.IterateOverActiveTargetData(function (tokenTargetData) {
                setSheetTurn(tokenTargetData.charId, false);
                setSheetFilter(tokenTargetData.charId, filterName);

                let tokenEffect = new TokenTargetEffectsData(tokenTargetData);
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.refreshCombatDetails(attributeHandler);

                attributeHandler.addGetAttrCallback(function (attrGetter) {
                    if (!tokenTargetData.hasStatus(attrGetter, "Stat_Burn Aegis")) {
                        tokenEffect.takeAflameEffect(attrGetter);
                    }
                    tokenEffect.takeBleedingEffect(attrGetter);
                    tokenEffect.takeDoubtEffect(attrGetter);
                });
                
                attributeHandler.addFinishCallback(function (attrGetter) {
                    let newAttributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                    tokenEffect.performDamageRolls(attrGetter, newAttributeHandler);
                    removeStartOfRoundStatuses(tokenTargetData, newAttributeHandler, messages);
                    applyFocusEffect(tokenTargetData, newAttributeHandler, messages);

                    newAttributeHandler.addFinishCallback(function () {
                        messages = messages.concat(tokenEffect.effectMessages);
                    })
                    newAttributeHandler.run();
                });
                
                // The first round of a conflict sets everyone's starting Qi; every later
                // round start grants exactly 1 Qi.
                if (startConflict) {
                    tokenTargetData.setEnergyToStart(attributeHandler);
                }
                else {
                    tokenTargetData.addStartRoundEnergy(attributeHandler);
                }

                switch (state.WuxConflictManager.conflictType) {
                    case "Battle":
                        tokenTargetData.addRun(attributeHandler);
                        break;
                    case "Social":
                        tokenTargetData.addImpatience(attributeHandler, 1);
                        tokenTargetData.setTurnIcon(true);
                        break;
                }

                attributeHandler.run();
            });
            return messages;
        },
        removeStartOfRoundStatuses = function (tokenTargetData, attrHandler, messages) {
            if (tokenTargetData.hasStatus(attrHandler, "Stat_Armored")) {
                tokenTargetData.removeStatus(attrHandler, "Stat_Armored");
                messages.push(`${tokenTargetData.displayName} is no longer Armored`);
            }
            if (tokenTargetData.hasStatus(attrHandler, "Stat_Dodge")) {
                tokenTargetData.removeStatus(attrHandler, "Stat_Dodge");
                messages.push(`${tokenTargetData.displayName} is no longer Dodging`);
            }
            if (tokenTargetData.hasStatus(attrHandler, "Stat_Hindered")) {
                tokenTargetData.removeStatus(attrHandler, "Stat_Hindered");
                messages.push(`${tokenTargetData.displayName} is no longer Hindered`);
            }
            if (tokenTargetData.hasStatus(attrHandler, "Stat_Magnetized")) {
                tokenTargetData.removeStatus(attrHandler, "Stat_Magnetized");
                messages.push(`${tokenTargetData.displayName} is no longer Magnetized`);
            }
            if (tokenTargetData.hasStatus(attrHandler, "Stat_Soaked")) {
                tokenTargetData.removeStatus(attrHandler, "Stat_Soaked");
                messages.push(`${tokenTargetData.displayName} is no longer Soaked`);
            }
            if (tokenTargetData.hasStatus(attrHandler, "Stat_Rally")) {
                tokenTargetData.removeStatus(attrHandler, "Stat_Rally");
                messages.push(`${tokenTargetData.displayName} is no longer Rallied`);
            }
            if (tokenTargetData.hasStatus(attrHandler, "Stat_Distracted")) {
                tokenTargetData.removeStatus(attrHandler, "Stat_Distracted");
                messages.push(`${tokenTargetData.displayName} is no longer Distracted`);
            }
            if (tokenTargetData.hasStatus(attrHandler, "Stat_Blinded")) {
                tokenTargetData.removeStatus(attrHandler, "Stat_Blinded");
                messages.push(`${tokenTargetData.displayName} is no longer Blinded`);
            }
            if (tokenTargetData.hasStatus(attrHandler, "Stat_Cold Aegis") && tokenTargetData.hasStatus(attrHandler, "Stat_Chilled")) {
                tokenTargetData.removeStatus(attrHandler, "Stat_Cold Aegis");
                tokenTargetData.removeStatus(attrHandler, "Stat_Chilled");
                messages.push(`${tokenTargetData.displayName} is not Chilled and Cold Aegis ends`);
            }
            if (tokenTargetData.hasStatus(attrHandler, "Stat_Burn Aegis") && tokenTargetData.hasStatus(attrHandler, "Stat_Aflame")) {
                tokenTargetData.removeStatus(attrHandler, "Stat_Burn Aegis");
                tokenTargetData.removeStatus(attrHandler, "Stat_Aflame");
                messages.push(`${tokenTargetData.displayName} is not Aflame and Burn Aegis ends`);
            }
            if (tokenTargetData.hasStatus(attrHandler, "Stat_Sand Aegis") && tokenTargetData.hasStatus(attrHandler, "Stat_Earthblight")) {
                tokenTargetData.removeStatus(attrHandler, "Stat_Sand Aegis");
                tokenTargetData.removeStatus(attrHandler, "Stat_Earthblight");
                messages.push(`${tokenTargetData.displayName} is not Earthblighted and Sand Aegis ends`);
            }
            if (tokenTargetData.hasStatus(attrHandler, "Stat_Shock Aegis") && tokenTargetData.hasStatus(attrHandler, "Stat_Static")) {
                tokenTargetData.removeStatus(attrHandler, "Stat_Shock Aegis");
                tokenTargetData.removeStatus(attrHandler, "Stat_Static");
                messages.push(`${tokenTargetData.displayName} no longer has static and Shock Aegis ends`);
            }
        },
        // A Focus status given by hand, with no technique in the sheet's Focus Effects. Those
        // are paid for as the round upkeep ends (FocusEffects.PayUpkeep).
        applyFocusEffect = function (tokenTargetData, attrHandler, messages) {
            if (!tokenTargetData.hasStatus(attrHandler, "Stat_Focus") || FocusEffects.HasEffects(tokenTargetData.charId)) {
                return;
            }
            if (tokenTargetData.hasStatus(attrHandler, "Stat_Injured")) {
                tokenTargetData.removeStatus(attrHandler, "Stat_Focus");
                messages.push(`${tokenTargetData.displayName} is Injured and loses Focus.`);
            } else {
                tokenTargetData.addEnergy(attrHandler, -1);
                messages.push(`${tokenTargetData.displayName} spends 1 ${WuxDef.GetTitle("Qi")} to maintain Focus.`);
            }
        },
        sendSystemMessage = function (messages) {
            if (messages.length == 0) {
                return;
            }
            let systemMessage = new SystemInfoMessage(messages);
            systemMessage.setSender("System");
            WuxMessage.Send(systemMessage);
        },
        sendUpkeepMessage = function (messages) {
            if (messages.length == 0) {
                return;
            }
            let upkeepMessage = new AttackMessage(messages);
            upkeepMessage.setSender("System");
            WuxMessage.Send(upkeepMessage);
        },
        sendStartRoundMessage = function (messages, upkeepMessages) {
            state.WuxConflictManager.activeTeamIndex = getTeamWithTokens(state.WuxConflictManager.startRoundTeamIndex);
            // With round upkeep to wait for, endRoundUpdate announces the phase.
            if (!state.WuxConflictManager.isRoundUpdate) {
                upkeepMessages.push(getPhaseStartMessage());
            }
            sendSystemMessage(messages);
            // The upkeep players still have to act on stands out in the red !a box.
            if (state.WuxConflictManager.isRoundUpdate) {
                sendUpkeepMessage(upkeepMessages);
            } else {
                sendSystemMessage(upkeepMessages);
            }
        },

        // Whoever hasn't finished their round upkeep keeps up every Focus Effect they still have.
        payRemainingFocus = function () {
            let messages = [];
            TargetReference.IterateOverActiveTargetData(function (tokenTargetData) {
                if (isSheetUpkeep(tokenTargetData.charId)) {
                    setSheetUpkeep(tokenTargetData.charId, false);
                    messages = messages.concat(FocusEffects.PayUpkeep(tokenTargetData.charId));
                }
            });
            return messages;
        },
        // Everyone has finished their round upkeep, or Conflict Options' End Upkeep ends it for
        // them. A character already taking their turn keeps their filter.
        // messages (optional): lines to put first.
        endRoundUpdate = function (messages) {
            messages = (messages || []).concat(payRemainingFocus());
            state.WuxConflictManager.isRoundUpdate = false;
            TargetReference.IterateOverActiveTargetData(function (tokenTargetData) {
                setSheetUpkeep(tokenTargetData.charId, false);
                Wounds.Close(tokenTargetData.charId);
                if (!isSheetTurn(tokenTargetData.charId)) {
                    setSheetFilter(tokenTargetData.charId, "Off Turn");
                }
            });
            sendSystemMessage(messages);
            sendSystemMessage([`Round ${state.WuxConflictManager.round} Upkeep Is Over`, getPhaseStartMessage()]);
        },

        // start turn
        startTurn = function (msg) {
            if (state.WuxConflictManager.conflictType == "") {
                sendTurnWarning(msg, "Start a battle or social conflict before starting a turn.");
                return;
            }
            let targets = TokenReference.GetTokenTargetDataArray(msg);
            if (targets.length == 0) {
                sendTurnWarning(msg, "Select a token to start its turn.");
                return;
            }
            let messages = targets.map(function (tokenTargetData) {
                setSheetTurn(tokenTargetData.charId, true);
                QiActions.StartTurn(tokenTargetData.charId);
                setSheetFilter(tokenTargetData.charId, "Turn Start");
                return `${tokenTargetData.displayName} Starts Turn`;
            });
            let systemMessage = new SystemInfoMessage(messages);
            systemMessage.setSender("System");
            WuxMessage.Send(systemMessage);
        },

        // end turn
        // The tokens whose turn ends: the selected ones, or with a character id (the sheet's
        // End Turn button) that character's token, preferring a selected one.
        getEndTurnTargets = function (msg, charId) {
            let selected = TokenReference.GetTokenTargetDataArray(msg);
            if (charId == undefined || charId == "") {
                return selected;
            }
            let targets = selected.filter(tokenTargetData => tokenTargetData.charId == charId);
            if (targets.length == 0) {
                TargetReference.IterateOverActiveTargetData(function (tokenTargetData) {
                    if (tokenTargetData.charId == charId) {
                        targets.push(tokenTargetData);
                    }
                });
            }
            return targets.slice(0, 1);
        },
        endTurn = function (msg, charId) {
            let isFromSheet = charId != undefined && charId != "";
            if (isFromSheet && !isSheetTurn(charId)) {
                // A second click before the button went away: the turn has already ended.
                return;
            }
            let targets = getEndTurnTargets(msg, charId);
            if (targets.length == 0) {
                if (isFromSheet) {
                    setSheetTurn(charId, false);
                    setSheetFilter(charId, "Off Turn");
                    sendTurnWarning(msg, "This character has no token in the conflict, so only their sheet was updated.");
                }
                else {
                    sendTurnWarning(msg, "Select a token to end its turn.");
                }
                return;
            }
            setNextActiveTeam();
            targets.forEach(function (tokenTargetData) {
                setSheetTurn(tokenTargetData.charId, false);
                setSheetFilter(tokenTargetData.charId, "Off Turn");

                let messages = [];
                messages.push(`${tokenTargetData.displayName} Ends Turn`);
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                tokenTargetData.setMoveCharge(attributeHandler, 0);
                attributeHandler.run();
                messages = messages.concat(setEndTurnTokenUpkeep(tokenTargetData));
                sendEndTurnMessage(messages);
            });
        },
        setNextActiveTeam = function () {
            state.WuxConflictManager.activeTeamIndex = getTeamWithTokens(state.WuxConflictManager.activeTeamIndex + 1);
        },
        // The first team from this one on, in turn order, that has anyone in the conflict (so an
        // unused Other team gets no phase). With nobody on any team, the one asked for.
        getTeamWithTokens = function (firstIndex) {
            let teamCount = state.WuxConflictManager.teams.length;
            for (let i = 0; i < teamCount; i++) {
                let teamIndex = (firstIndex + i) % teamCount;
                if (TargetReference.GetActiveTargetsOnTeam(teamIndex).length > 0) {
                    return teamIndex;
                }
            }
            return firstIndex % teamCount;
        },

        setEndTurnTokenUpkeep = function (tokenTargetData) {
            let messages = [];
            tokenTargetData.setTurnIcon(false);
            
            let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
            
            if (tokenTargetData.hasStatus(attributeHandler, "Stat_Jolted")) {
                tokenTargetData.removeStatus(attributeHandler, "Stat_Jolted");
                messages.push(`${tokenTargetData.displayName} is no longer Jolted`);
            }
            if (tokenTargetData.hasStatus(attributeHandler, "Stat_Quickened")) {
                tokenTargetData.removeStatus(attributeHandler, "Stat_Quickened");
                messages.push(`${tokenTargetData.displayName} is no longer Quickened`);
            }
            if (tokenTargetData.hasStatus(attributeHandler, "Stat_Surprised")) {
                tokenTargetData.removeStatus(attributeHandler, "Stat_Surprised");
                messages.push(`${tokenTargetData.displayName} is no longer Surprised`);
            }

            attributeHandler.run();
            return messages;
        },
        sendEndTurnMessage = function (messages) {
            sendSystemMessage(messages);
            sendSystemMessage([getPhaseStartMessage()]);
        },
        getPhaseStartMessage = function () {
            let team = state.WuxConflictManager.teams[state.WuxConflictManager.activeTeamIndex];
            if (team == undefined) {
                Debug.LogError(`[getPhaseStartMessage] No team found at index ${state.WuxConflictManager.activeTeamIndex}.` + 
                    ` Current teams: ${JSON.stringify(state.WuxConflictManager.teams)}`);
                return "Phase Start!";
            }
            if (!team.isPlayer || team.lastActiveOwner == "") {
                return `${team.name} Phase Start!`;
            }
            return `${team.name} Phase Start!\n${team.lastActiveOwner}, select the next character to have a turn`;
        }
    ;

    return {
        CheckInstall: checkInstall,
        HandleInput: handleInput
    };

}());

var WuxTechniqueResolver = WuxTechniqueResolver || (function () {
    'use strict';

    var schemaVersion = "0.1.1",

        checkInstall = function () {
            if (!state.hasOwnProperty('WuxTechniqueResolver') || state.WuxTechniqueResolver.version !== schemaVersion) {
                state.WuxTechniqueResolver = {
                    version: schemaVersion
                };
            }
        },

        // Input Commands
        // ---------------------------

        handleInput = function (msg, tag, content) {
            switch (tag) {
                case "!ctech":
                    commandConsumeTechnique(msg, content);
                    break;
                case "!utech":
                    commandUseTechnique(msg, content);
                    break;
                case "!utech2":
                    commandUseSecondaryTechnique(msg, content);
                    break;
                case "!sutech":
                    commandUseTechnique(msg, content);
                    break;
                case "!cstruct":
                    commandCreateStructure(msg, content);
                    break;
            }
        },

        commandConsumeTechnique = function (msg, content) {
            let techniqueConsumptionResolver = new TechniqueConsumptionResolver(msg, content);
            techniqueConsumptionResolver.initialize();
            techniqueConsumptionResolver.run();
        },
        commandUseTechnique = function (msg, content) {
            let techUseResolver = new TechniqueUseResolver(msg, content);
            techUseResolver.initialize();
            techUseResolver.run();
        },
        commandUseSecondaryTechnique = function (msg, content) {
            let techUseResolver = new TechniqueUseResolver(msg, content, true);
            techUseResolver.initialize();
            techUseResolver.run();
        },
        // {{structureData}}'s own button (WCS-RollTemplates.html's Create
        // Structure), TechniqueDisplayData.generateRollTemplate.
        commandCreateStructure = function (msg, content) {
            let structureResolver = new TechniqueCreateStructureResolver(msg, content);
            structureResolver.initialize();
            structureResolver.run();
        }
    ;

    return {
        CheckInstall: checkInstall,
        HandleInput: handleInput
    };

}());

class TechniqueWillBreakEffects {
    constructor(techniqueName, sourceSheetName, targetTokenId) {
        this.techniqueName = techniqueName;
        this.sourceSheetName = sourceSheetName;
        this.targetTokenId = targetTokenId;
        this.willBreakEffects = new TechniqueEffectDatabase();
        this.addWillResetEffect();
    }

    add(techniqueEffect) {
        techniqueEffect.defense = "";
        this.willBreakEffects.add(techniqueEffect.name, techniqueEffect);
    }
    
    addWillResetEffect() {
        let willResetEffect = new TechniqueEffect();
        willResetEffect.name = "Will Overflow";
        willResetEffect.type = "WILL";
        willResetEffect.subType = "Overflow";
        willResetEffect.formula = new FormulaData(0);
        Debug.Log("Adding will reset effect");
        this.add(willResetEffect);
    }

    getTechUseEffect() {
        let willBreakEffect = new TechniqueUseEffect();
        willBreakEffect.name = `${this.techniqueName} WillBreak`;
        willBreakEffect.effects = this.willBreakEffects;
        return willBreakEffect;
    }

    printWillBreakString() {
        let techUseEffect = this.getTechUseEffect();
        return techUseEffect.getUseTech(this.sourceSheetName, true) + `$$${this.targetTokenId}$$0`;
    }
}

class TechniqueResolverData {
    constructor(msg, content) {
        this.createEmpty();
        this.msg = msg;
        this.content = content;
    }
    
    createEmpty() {
        this.msg = {};
        this.content = "";
        this.sourceSheetName = "";
        this.senderTokenTargetData = {};
        this.messages = [];
    }
    
    initialize() {
        this.splitContent(this.content);
    }
    
    splitContent(content) {
        let splitContent = content.split("$$");
        if (splitContent.length < 2) {
            Debug.LogError(`[TechniqueResolverData] Invalid content format. Requires $$ in string. Received: ${content}`);
            return;
        }
        this.initializeData(splitContent);
    }
    
    initializeData(contentData) {
        this.initializeTechniqueData(contentData[0]);
        this.sourceSheetName = contentData[1];
        if (this.sourceSheetName.startsWith("-")) {
            // this is a token id, not a name
            this.senderTokenTargetData = TargetReference.GetTokenTargetData(this.sourceSheetName);
            if (this.senderTokenTargetData == undefined) {
                Debug.LogError(`[TechniqueResolverData] No sender token target data found for token id: ${this.sourceSheetName}`);
                return;
            }
            this.sourceSheetName = this.senderTokenTargetData.charName;
        }
        else {
            this.senderTokenTargetData = TargetReference.GetTokenTargetDataByName(this.sourceSheetName, this.getTargetPageId(contentData[2]));
        }
    }
    
    // The page of the token a technique is used on, undefined without one.
    getTargetPageId(targetTokenId) {
        let token = targetTokenId != undefined && targetTokenId.startsWith("-") ? getObj("graphic", targetTokenId) : undefined;
        return token != undefined ? token.get("_pageid") : undefined;
    }
    
    initializeTechniqueData(data) {
        
    }

    run() {}

    addMessage(message) {
        if (message != undefined && message != "") {
            this.messages.push(message);
        }
    }

    // The technique window (the techBox roll template): a head with the technique, who used it
    // and on whom, and any check rolled, then one line for each thing it did.

    // { title, userName, targetName }; targetName only when it is someone else.
    getCardTitle() {
        return {title: "", userName: ""};
    }

    // The check rolled, { roll: its total as hover text, skill }, or undefined without one.
    getCardSeal() {
        return undefined;
    }

    // The defenses the check was made against, [{ label, passed }].
    getCardDefenses() {
        return [];
    }

    // Which color bar a result line gets, from what it says.
    getLineKind(line) {
        // Only what shows: not a link's hover text or command, nor any markup.
        let text = line.replace(/\]\((#"|!)[^)]*\)/g, "]").replace(/<[^>]+>/g, " ");
        if (/\bdamage\b|is Injured|now Dying|They die|reduced to 0|gains a Wound|mantle absorbs|mantle is broken/i.test(text)) {
            return " sheet-wuxTechDamage";
        }
        if (/\bheals?\b|\bQi\b|Surge|Vitality|Favor|Impatience|Will fully/i.test(text)) {
            return " sheet-wuxTechGain";
        }
        if (/\bgains\b|\bloses\b|\bremove|Aflame|Chilled|Vined|Soaked|Magnetized|Static/i.test(text)) {
            return " sheet-wuxTechStatus";
        }
        return "";
    }

    getMessageObject() {
        let cardTitle = this.getCardTitle();
        let seal = this.getCardSeal();
        let sealHtml = seal == undefined ? "" : `<div class="sheet-wuxTechSeal">` +
            `<div class="sheet-wuxTechRoll">${seal.roll}</div><div class="sheet-wuxTechSkill">${seal.skill}</div></div>`;
        let chips = this.getCardDefenses().map(defense => defense.passed
            ? `<span class="sheet-wuxTechChip sheet-wuxTechPass">&#10003; ${defense.label}</span>`
            : `<span class="sheet-wuxTechChip sheet-wuxTechFail">&#10007; ${defense.label}</span>`).join("");
        let users = cardTitle.userName + (cardTitle.targetName ? ` &#8594; ${cardTitle.targetName}` : "");
        let head = `<div class="sheet-wuxTechTop">${sealHtml}<div class="sheet-wuxTechHead">` +
            `<div class="sheet-wuxTechName">${cardTitle.title}</div>` +
            `<div class="sheet-wuxTechWho">${users}</div>${chips}</div></div>`;
        let lines = this.messages.filter(line => line != "")
            .map(line => `<div class="sheet-wuxTechLine${this.getLineKind(line)}">${line}</div>`).join("");

        let techniqueMessage = new TechniqueMessage(head + lines);
        techniqueMessage.setSender("System");
        return techniqueMessage;
    }
}

class TechniqueConsumptionResolver extends TechniqueResolverData {
    constructor(msg, content) {
        super(msg, content);
    }
    
    createEmpty() {
        super.createEmpty();
        this.techniqueName = "";
        this.tokenEffect = {};
        this.resources = {};
        this.newResourceValues = {};
        this.focus = false;
        this.item = "";
        this.cannotPay = false;
    }
    
    initializeData(contentData) {
        super.initializeData(contentData);
        if (this.senderTokenTargetData == undefined) {
            Debug.LogError(`[TechniqueConsumptionResolver] No token found for ${this.sourceSheetName}. Check that it has one on the map, and that its Sheet Name matches its name in the Journal.`);
            return;
        }
        this.tokenEffect = new TokenTargetEffectsData(this.senderTokenTargetData);
    }

    initializeTechniqueData(data) {
        let techniqueData = new TechniqueResources();
        techniqueData.importSandboxJson(data);
        this.techniqueName = techniqueData.name;
        Debug.Log(`${techniqueData.name} has a cost of ${techniqueData.en} Qi and ${techniqueData.will} WILL`);
        if (techniqueData.en != 0) {
            this.resources["Qi"] = techniqueData.en;
        }
        if (techniqueData.will != 0) {
            this.resources["WILL"] = techniqueData.will;
        }
        if (techniqueData.harmony > 0) {
            this.resources["Harmony"] = techniqueData.harmony;
        }
        this.focus = techniqueData.focus;
        this.item = techniqueData.item || "";
    }
    
    // "Ninon pays cost" under the technique's name; only the name when they couldn't.
    getCardTitle() {
        let name = this.senderTokenTargetData.displayName;
        return {title: this.techniqueName, userName: this.cannotPay ? name : `${name} pays cost`};
    }
    
    run() {
        if (this.tokenEffect.tokenTargetData == undefined) {
            Debug.LogError(`[TechniqueConsumptionResolver] No token target data available. Aborting resource consumption for ${this.techniqueName}.`);
            return;
        }
        let attributeHandler = new SandboxAttributeHandler(this.tokenEffect.tokenTargetData.charId);
        this.tokenEffect.tokenTargetData.refreshCombatDetails(attributeHandler);
        let techniqueConsumptionResolver = this;
        this.checkIfResourcesAvailable(techniqueConsumptionResolver, attributeHandler);
        this.tryConsumeResources(techniqueConsumptionResolver, attributeHandler);
        attributeHandler.run();
    }
    
    checkIfResourcesAvailable(techniqueConsumptionResolver, attributeHandler) {

        this.iterateResources((resourceName, resourceValue) => {
            switch (resourceName) {
                case "Qi":
                    this.checkConsumeEnergy(techniqueConsumptionResolver, attributeHandler, resourceName, resourceValue);
                    break;
                case "WILL":
                    this.checkConsumeWill(techniqueConsumptionResolver, attributeHandler, resourceName, resourceValue);
                    break;
                case "Harmony":
                    this.newResourceValues[resourceName] = this.getResourceObject(
                        Harmony.CanSpend(this.tokenEffect.tokenTargetData, resourceValue), resourceName, resourceValue, "", undefined, this.consumeHarmony);
                    break;
            }
        });
    }
    
    checkConsumeEnergy(techniqueConsumptionResolver, attributeHandler, resourceName, resourceValue) {
        this.tokenEffect.tokenTargetData.addEnergy(attributeHandler, resourceValue * -1, function (results, attrHandler, attributeVar) {
            if (results.remainder < 0) {
                techniqueConsumptionResolver.newResourceValues[resourceName] = techniqueConsumptionResolver.getResourceObject(false);
                return;
            }

            techniqueConsumptionResolver.newResourceValues[resourceName] = techniqueConsumptionResolver.getResourceObject(
                true, resourceName, resourceValue, attributeVar, results, techniqueConsumptionResolver.consumeEnergy);
        });
    }

    consumeEnergy(techniqueConsumptionResolver, attrHandler, resourceObject) {
        let message = `Consumed ${resourceObject.resourceValue} ${WuxDef.GetTitle(resourceObject.resourceName)}`;
        techniqueConsumptionResolver.tokenEffect.addMessage(message);
        
        attrHandler.addMod(resourceObject.attributeVar);
        techniqueConsumptionResolver.tokenEffect.tokenTargetData.applyResultsToEnergy(
            resourceObject.results, attrHandler, resourceObject.attributeVar, techniqueConsumptionResolver.tokenEffect.tokenTargetData);
    }
    
    consumeHarmony(techniqueConsumptionResolver, attrHandler, resourceObject) {
        let tokenEffect = techniqueConsumptionResolver.tokenEffect;
        let message = Harmony.Spend(tokenEffect.tokenTargetData, resourceObject.resourceValue);
        if (message != "") {
            tokenEffect.addMessage(message);
        }
    }

    checkConsumeWill(techniqueConsumptionResolver, attributeHandler, resourceName, resourceValue) {
        this.tokenEffect.tokenTargetData.addWill(attributeHandler, resourceValue * -1, function (results, attrHandler, attributeVar) {
            techniqueConsumptionResolver.newResourceValues[resourceName] = techniqueConsumptionResolver.getResourceObject(
                true, resourceName, resourceValue, attributeVar, results, techniqueConsumptionResolver.consumeWill);
        });
    }
    
    consumeWill(techniqueConsumptionResolver, attrHandler, resourceObject) {
        let willDamageRoll = new DamageRoll();
        willDamageRoll.addModToRoll(parseInt(resourceObject.resourceValue) || 0);
        
        let willBreakTechEffect = new TechniqueEffect();
        willBreakTechEffect.name = "T0";
        willBreakTechEffect.target = "Self";
        willBreakTechEffect.type = "HP";
        willBreakTechEffect.subType = "Cast WillBreak";
        
        let willBreakEffect = new TechniqueWillBreakEffects("Magic", 
            techniqueConsumptionResolver.sourceSheetName, techniqueConsumptionResolver.tokenEffect.tokenTargetData.tokenId);
        willBreakEffect.add(willBreakTechEffect);
        
        techniqueConsumptionResolver.tokenEffect.takeWillDamage(attrHandler, willDamageRoll, willBreakEffect);
    }

    tryConsumeResources(techniqueConsumptionResolver, attributeHandler) {
        attributeHandler.addFinishCallback(function () {
            if (techniqueConsumptionResolver.checkIfCanConsumeResources(techniqueConsumptionResolver)) {
                techniqueConsumptionResolver.consumeResources(techniqueConsumptionResolver);
            }
            else {
                techniqueConsumptionResolver.printPrivateMessages();
            }
        });
    }

    checkIfCanConsumeResources(techniqueConsumptionResolver) {
        let success = true;
        this.iterateResources((resourceName) => {
            if (techniqueConsumptionResolver.newResourceValues[resourceName] == undefined || 
                !techniqueConsumptionResolver.newResourceValues[resourceName].isConsumable) 
            {
                success = false;
                techniqueConsumptionResolver.cannotPay = true;
                techniqueConsumptionResolver.addMessage(`Not enough ${WuxDef.GetTitle(resourceName)} to use this technique`);
            }
        });
        return success;
    }
    
    consumeResources(techniqueConsumptionResolver) {
        SpentBurst.Clear(this.tokenEffect.tokenTargetData.tokenId);

        let attributeHandler = new SandboxAttributeHandler(this.tokenEffect.tokenTargetData.charId);
        let crVar = WuxDef.GetVariable("CR");
        attributeHandler.addMod(crVar, 0);

        techniqueConsumptionResolver.iterateResources((resourceName) => {
            if (techniqueConsumptionResolver.newResourceValues.hasOwnProperty(resourceName)) {
                let resourceObject = techniqueConsumptionResolver.newResourceValues[resourceName];
                resourceObject.callback(techniqueConsumptionResolver, attributeHandler, resourceObject);
            }
        });

        if (techniqueConsumptionResolver.focus) {
            techniqueConsumptionResolver.tokenEffect.addMessage(FocusEffects.Add(
                techniqueConsumptionResolver.tokenEffect.tokenTargetData, attributeHandler, techniqueConsumptionResolver.techniqueName));
        }

        techniqueConsumptionResolver.consumeItem(attributeHandler);

        attributeHandler.addFinishCallback(function () {
            techniqueConsumptionResolver.printPrivateMessages();
        });

        attributeHandler.run();
    }

    consumeItem(attributeHandler) {
        if (this.item == "") return;

        let item = WuxItems.Get(this.item);
        if (item == undefined) {
            Debug.LogError(`[consumeItem] Could not find item: ${this.item}`);
            return;
        }

        let countMod = item.technique.fieldName.replace(/_/g, "");
        let countVar = WuxDef.GetVariable("ItemCount", countMod);
        let consuBuildVar = WuxDef.GetVariable("Gear_ConsumableSlot", WuxDef._build);
        let consuSlotVar = WuxDef.GetVariable("Gear_ConsumableSlot");
        let slotMaxVar = WuxDef.GetVariable("ConsumableSlots");
        let consuSlotStateAttr = "gear-consumableslotstate";

        attributeHandler.addAttribute([countVar, consuBuildVar, consuSlotVar, slotMaxVar]);

        let itemName = this.item;
        let charId = this.tokenEffect.tokenTargetData.charId;
        let tokenEffect = this.tokenEffect;

        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let isIngested = item.traits.split(";").map(function (t) { return t.trim(); }).includes("Ingested");
            if (isIngested && tokenEffect.tokenTargetData.hasStatus(attrHandler, "Stat_Sickened")) {
                tokenEffect.addMessage(`${tokenEffect.tokenTargetData.displayName} is Sickened and cannot consume ${itemName} — the item must be eaten.`);
                return;
            }

            let currentCount = attrHandler.parseInt(countVar) || 0;
            if (currentCount <= 0) {
                tokenEffect.addMessage(`You do not have ${itemName} equipped`);
                return;
            }

            tokenEffect.addMessage(`Consumed ${itemName}`);
            attrHandler.addUpdate(countVar, currentCount - 1);

            let consuBuildRaw = attrHandler.parseString(consuBuildVar);
            let consuBuild = [];
            try { consuBuild = JSON.parse(consuBuildRaw); } catch (e) {}
            if (!Array.isArray(consuBuild)) consuBuild = [];
            let idx = consuBuild.indexOf(itemName);
            if (idx !== -1) consuBuild.splice(idx, 1);
            // Written with setWithWorker, not addUpdate: the sheet's listener on the build
            // (WuxWorkerGear.RefreshBeltAfterUse) then redraws the Gear page's belt slots,
            // which only the sheet worker can fill (each slot's Use roll).
            let consuBuildAttrs = findObjs({ _characterid: charId, _type: "attribute", name: consuBuildVar }, {caseInsensitive: true});
            let consuBuildAttr = consuBuildAttrs.length > 0 ? consuBuildAttrs[0]
                : createObj("attribute", { _characterid: charId, name: consuBuildVar, current: "" });
            consuBuildAttr.setWithWorker({ current: JSON.stringify(consuBuild) });
            attrHandler.addUpdate(consuSlotVar, consuBuild.length.toString());

            let slotMax = attrHandler.parseInt(slotMaxVar) || 0;
            let slotState = consuBuild.length > slotMax ? "over" : (consuBuild.length >= slotMax && slotMax > 0 ? "full" : "0");
            let slotStateAttrs = findObjs({ _characterid: charId, _type: "attribute", name: consuSlotStateAttr });
            if (slotStateAttrs.length > 0) {
                slotStateAttrs[0].set("current", slotState);
            } else {
                createObj("attribute", { _characterid: charId, name: consuSlotStateAttr, current: slotState });
            }
        });
    }
    
    printPrivateMessages() {
        this.messages = this.messages.concat(this.tokenEffect.effectMessages);
        let systemMessage = this.getMessageObject();
        WuxMessage.SendToSenderAndGM(systemMessage, this.msg);
    }
    
    getResourceObject(isConsumable, resourceName, resourceValue, attributeVar, results, callback) {
        return {
            isConsumable: isConsumable,
            resourceName: resourceName,
            resourceValue: resourceValue,
            attributeVar: attributeVar,
            results: results,
            callback: callback
        }
    }
    
    iterateResources(callback) {
        for (let resourceName in this.resources) {
            if (this.resources.hasOwnProperty(resourceName)) {
                callback(resourceName, this.resources[resourceName]);
            }
        }
    }
}

class TechniqueTargetObjectCollection {
    constructor (sender, target) {
        this.sender = sender;
        this.target = target;
    }
    
    getObjByTarget(techniqueEffect) {
        if (techniqueEffect.target == "Self") {
            return this.sender;
        }
        else {
            return this.target;
        }
    }
}

// An area technique is resolved once per target, but its Burst is spent on the first of them. This
// remembers that Burst so the same technique's other targets take the same bonus damage. A target
// only gets it once, and it is forgotten when the user pays for another technique or after a while.
var SpentBurst = SpentBurst || (function () {
    'use strict';
    const lifetime = 5 * 60 * 1000;
    let spent = {};

    const spend = function (senderId, techniqueName, targetId, rank) {
            spent[senderId] = { techniqueName: techniqueName, rank: rank, targets: [targetId], time: Date.now() };
        },
        reuse = function (senderId, techniqueName, targetId) {
            let entry = spent[senderId];
            if (entry == undefined || entry.techniqueName != techniqueName ||
                entry.targets.includes(targetId) || Date.now() - entry.time > lifetime) {
                return 0;
            }
            entry.targets.push(targetId);
            return entry.rank;
        },
        clear = function (senderId) {
            delete spent[senderId];
        };

    return { Spend: spend, Reuse: reuse, Clear: clear };
}());

// Resolves a technique's Target Effects (!utech / !utech2 / !sutech) in one straight pass, inside a
// TokenNoteCache batch: load the user's attributes, load the target's, roll the check against
// the target's defenses, queue every effect that applies, then write and report.
//
// Attribute handlers here run synchronously (SandboxAttributeHandler.run), so each step simply
// runs its handler and carries on. The read handlers never queue writes; every change goes to the
// write handlers built from them (createFollowUp), which run once at the end (applySetters).
class TechniqueUseResolver extends TechniqueResolverData {
    constructor(msg, content, useSecondaryTechniques) {
        super(msg, content);
        this.startTime = Date.now();
        this.useSecondaryTechniques = (useSecondaryTechniques == true);
    }

    createEmpty() {
        super.createEmpty();
        this.checkSeal = undefined;
        this.technique;
        this.skillCheck = 0;
        this.skillCheckValue = 0;
        this.advantage = 0;
        this.senderTokenEffect = {};
        this.targetTokenEffect = {};
        this.passedDodge = false;
        this.passedCheck = false;
        this.empoweredApplied = false;
        // The request check so far and the chat line showing it (addRequestCheck).
        this.requestCheck = undefined;
        // The check's working (advantage sources, status changes, defense results) - shown in the
        // hover text of the single check line instead of as separate chat lines.
        this.checkDetails = [];
        this.defenseResults = [];
        this.statusGainLines = {};
    }

    initializeData(contentData) {
        super.initializeData(contentData);
        if (this.technique == undefined) {
            Debug.LogError(`[TechniqueUseResolver] Malformed Technique: ${contentData}`);
            return;
        }
        if (this.senderTokenTargetData == undefined) {
            Debug.LogError(`[TechniqueUseResolver] No token found for ${this.sourceSheetName}. Check that it has one on the map, and that its Sheet Name matches its name in the Journal.`);
            return;
        }
        this.senderTokenEffect = new TokenTargetEffectsData(this.senderTokenTargetData);

        // "self": the Use button of a technique with no target or only the user (no target picked).
        let targetToken = contentData[2] == "self" ? this.senderTokenTargetData : TargetReference.GetTokenTargetData(contentData[2]);
        if (targetToken == undefined) {
            return;
        }
        this.targetTokenEffect = new TokenTargetEffectsData(targetToken);
        if (contentData.length >= 4) {
            this.advantage = parseInt(contentData[3]);
        }
    }

    initializeTechniqueData(data) {
        this.technique = new TechniqueUseEffect();
        try {
            this.technique.importSandboxJson(data);
            this.technique.setup();
        }
        catch {
            // Split on the LAST "-" only, not every "-" - technique names can
            // contain their own hyphens (e.g. "Follow-Up Strike"), and naively
            // splitting on all of them broke the name apart (["Follow", "Up
            // Strike", "1"]) so WuxTechs.Get/WuxItems.Get never found a match,
            // silently leaving this.technique empty (no skill, no effects) for
            // the rest of the resolver.
            let lastDashIndex = data.lastIndexOf("-");
            let techniqueName = lastDashIndex === -1 ? data : data.substring(0, lastDashIndex);
            let rank = lastDashIndex === -1 ? undefined : data.substring(lastDashIndex + 1);
            let techniqueData = WuxTechs.Get(techniqueName);
            if (techniqueData != undefined) {
                techniqueData.setRank(parseInt(rank));
                Debug.Log("Setting rank to " + techniqueData.rank);
            }
            else {
                let item = WuxItems.Get(techniqueName);
                if (item == undefined) {
                    return;
                }
                techniqueData = item.technique;
            }
            if (techniqueData == undefined) {
                return;
            }
            this.technique.importFromTechnique(techniqueData, this.useSecondaryTechniques);
            this.technique.setup();
        }
    }

    getCardTitle() {
        let user = this.senderTokenEffect.tokenTargetData;
        let target = this.targetTokenEffect.tokenTargetData;
        return {
            title: this.technique.name,
            userName: user.displayName,
            targetName: target.tokenId != user.tokenId ? target.displayName : ""
        };
    }

    getCardSeal() {
        return this.checkSeal;
    }

    getCardDefenses() {
        return this.checkSeal == undefined ? [] : this.defenseResults;
    }

    run() {
        if (this.senderTokenTargetData == undefined || this.targetTokenEffect.tokenTargetData == undefined) {
            return;
        }
        let resolver = this;
        // Each token's note is parsed once and written once, and its tooltip rebuilt once, when the
        // batch closes after the chat message is sent (TokenNoteCache, WAPI-Target.js).
        TokenNoteCache.Run(function () {
            let senderAttrHandler = resolver.loadSenderAttributes();
            let targetAttrHandler = resolver.loadTargetAttributes();
            resolver.resolveEffects(senderAttrHandler, targetAttrHandler);
        });
        QiActions.MarkUsed(this.senderTokenTargetData.charId, this.technique.name);
    }

    // The user's CR, combat details, every formula attribute the effects use, and the check skill.
    loadSenderAttributes() {
        let tokenTargetData = this.senderTokenEffect.tokenTargetData;
        let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
        tokenTargetData.refreshCombatDetails(attributeHandler);
        attributeHandler.addMod(WuxDef.GetVariable("CR"));
        attributeHandler.addMod(WuxDef.GetVariable("PotencyDice"));
        attributeHandler.addMod([WuxDef.GetVariable("Potency"), EdgeState.getFullVariable()]);
        this.technique.effects.iterate(function (techniqueEffect) {
            attributeHandler.addMod(techniqueEffect.formula.getAttributes());
        });
        let skillVariables = this.getSkillCheckVariables();
        attributeHandler.addMod(skillVariables);
        attributeHandler.run();
        EdgeState.applyToRoll(attributeHandler, tokenTargetData.hasStatus(undefined, "Stat_Injured"));

        // Group checks use the best skill in the group (never below 0); others read one variable.
        // checkSkill is the one used, for what the user's drinks and drugs do to it.
        this.skillCheckValue = 0;
        this.checkSkill = this.technique.skillType == "" ? this.technique.skill : "";
        if (this.technique.skillType == "group") {
            let skillNames = WuxDef.Filter([new DatabaseFilterData("subGroup", this.technique.skill)]);
            let bestAdvantage = -Infinity;
            for (let i = 0; i < skillNames.length; i++) {
                let value = Math.max(0, attributeHandler.parseInt(skillNames[i].getVariable()));
                let skill = skillNames[i].name.replace("Skill_", "");
                let advantage = CheckRoll.GetForSkill(tokenTargetData, skill).advantage;
                if (value > this.skillCheckValue || (value == this.skillCheckValue && advantage > bestAdvantage)) {
                    this.skillCheckValue = value;
                    this.checkSkill = skill;
                    bestAdvantage = advantage;
                }
            }
        }
        else if (skillVariables.length > 0) {
            this.skillCheckValue = attributeHandler.parseInt(skillVariables[0]);
        }
        return attributeHandler;
    }

    // The variables to read for the technique's check: none without a skill, every skill in the
    // group for "group" checks, the attribute for "attr" checks, otherwise the named skill.
    getSkillCheckVariables() {
        if (this.technique.skill == "") {
            return [];
        }
        switch (this.technique.skillType) {
            case "group":
                let skillVariables = WuxDef.GetGroupVariables(new DatabaseFilterData("subGroup", this.technique.skill));
                Debug.Log(`${this.technique.skill} Skill Group: ${JSON.stringify(skillVariables)}`);
                return skillVariables;
            case "attr":
                return [WuxDef.GetVariable(Format.GetDefinitionName("Attribute", this.technique.skill))];
            default:
                return [WuxDef.GetVariable(Format.GetDefinitionName("Skill", this.technique.skill))];
        }
    }

    // The target's CR and combat details (defenses, resistances).
    loadTargetAttributes() {
        let tokenTargetData = this.targetTokenEffect.tokenTargetData;
        let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
        attributeHandler.addMod(WuxDef.GetVariable("CR"));
        tokenTargetData.refreshCombatDetails(attributeHandler);
        attributeHandler.run();
        return attributeHandler;
    }

    // Roll the check, queue every effect whose defense was passed, then write and report.
    resolveEffects(senderAttrHandler, targetAttrHandler) {
        let resolver = this;
        let willBreakEffect = new TechniqueWillBreakEffects(this.technique.name,
            this.sourceSheetName, this.targetTokenEffect.tokenTargetData.tokenId);
        let techDisplayData = new TechniqueEffectDisplayUseData("",
            this.senderTokenEffect.tokenTargetData.displayName, this.targetTokenEffect.tokenTargetData.displayName,
            senderAttrHandler, targetAttrHandler);

        let attrGetters = new TechniqueTargetObjectCollection(senderAttrHandler, targetAttrHandler);
        // The write handlers start with what the read handlers already fetched, so queued
        // effects that read CombatDetails etc. before the writes run don't refetch them.
        let attrSetters = new TechniqueTargetObjectCollection(
            senderAttrHandler.createFollowUp(),
            targetAttrHandler.createFollowUp());

        this.rollSkillCheck(attrSetters);
        this.checkDc(attrSetters.target);
        this.addCheckSummary();

        if (this.technique.willBreakEffect != undefined) {
            willBreakEffect.add(this.technique.willBreakEffect);
        }

        this.technique.effects.iterate(function (techniqueEffect) {
            if (techniqueEffect.defense == "WillBreak") {
                willBreakEffect.add(techniqueEffect);
                return;
            }
            if (resolver.effectPassesDefense(techniqueEffect)) {
                resolver.addEffects(techniqueEffect, attrGetters, attrSetters, techDisplayData);
            }
        });

        this.applySetters(attrGetters, attrSetters, willBreakEffect);
    }

    // Whether an effect applies, given the dodge and core-defense results from checkDc.
    effectPassesDefense(techniqueEffect) {
        if (techniqueEffect.defense == "Def_Evasion") {
            // Evasion effects are all-or-nothing on the dodge, so they don't take the half
            // damage a failed core defense would otherwise give.
            this.targetTokenEffect.halveAllDamage = false;
            return this.passedDodge;
        }
        if (techniqueEffect.defense == "") {
            // "" marks a core/free effect - it always applies regardless of whether
            // the technique's skill check succeeds.
            return true;
        }
        return techniqueEffect.type == "Damage" ? this.passedDodge : this.passedCheck;
    }

    getDodgeDefense() {
        if (this.technique.impacts.includes("Truehit")) {
            return undefined;
        }
        if (this.technique.coreDefense == "Brace" || this.technique.coreDefense == "Warding") {
            return "Evasion";
        }
        if (this.technique.coreDefense == "Logic" || this.technique.coreDefense == "Resolve") {
            return "Insight";
        }
        return undefined;
    }
    
    // Advantage from statuses, in the order the chat lists them. Each rule:
    //   status   - the status definition to look for
    //   side     - "sender" (the technique user) or "target"
    //   amount   - advantage per rank (perRank) or flat; negative values are disadvantage
    //   consume  - the status is removed when the check is rolled
    //   label    - the word shown in chat ("Rallied"), when it differs from the status title
    //   when     - optional extra condition on the resolver
    // Sender rules come first, then target rules; social-only target rules apply to a Social or
    // Aside technique. Values follow the descriptions in data/Status.json.
    static advantageRules() {
        const isSocial = resolver => TechniqueDisplayData.isSocialAction(resolver.technique.action);
        return [
            {status: "Stat_Injured", side: "sender", amount: -1, when: resolver => resolver.technique.action != "Tempo"},
            {status: "Stat_Impaired", side: "sender", amount: -1},
            {status: "Stat_Sickened", side: "sender", amount: -1},
            {status: "Stat_Soaked", side: "sender", amount: -1},
            {status: "Stat_Blinded", side: "sender", amount: -2},
            {status: "Stat_Encouraged", side: "sender", amount: 1, consume: true},
            {status: "Stat_Rally", side: "sender", amount: 1, perRank: true, consume: true, label: "Rallied"},
            {status: "Stat_Exhausted", side: "sender", amount: -2},
            {status: "Stat_Agreeable", side: "target", amount: 1, perRank: true, when: isSocial},
            {status: "Stat_Oppositional", side: "target", amount: -1, perRank: true, when: isSocial},
            // Only the skill check: a request's total (addRequestCheck) never counts personality.
            {personality: true, when: isSocial},
            {status: "Stat_Flustered", side: "target", amount: 1},
            {status: "Stat_Hindered", side: "target", amount: 1, consume: true},
            {status: "Stat_Prone", side: "target", amount: 1},
            {status: "Stat_Restrained", side: "target", amount: 1},
            {status: "Stat_Magnetized", side: "target", amount: 1},
            {status: "Stat_Frozen", side: "target", amount: 2},
            {status: "Stat_Paralyzed", side: "target", amount: 2},
            {status: "Stat_Blinded", side: "target", amount: 1},
            {status: "Stat_Distracted", side: "target", amount: 1, perRank: true, consume: true},
            {status: "Stat_Exhausted", side: "target", amount: 1}
        ];
    }

    getAdvantageBonus(senderAttributeHandler, targetAttributeHandler, removeStatus) {
        let advantage = this.advantage;
        if (this.advantage != 0) {
            this.checkDetails.push(`Chosen: ${this.formatAdvantage(this.advantage)}`);
        }

        // add the source token's advantage
        let tokenAdvantage = this.senderTokenEffect.tokenTargetData.getAdvantage();
        if (tokenAdvantage != 0) {
            advantage += tokenAdvantage;
            this.senderTokenEffect.tokenTargetData.setAdvantageIcon(false);
            this.checkDetails.push(`Token: ${this.formatAdvantage(tokenAdvantage)}`);
        }

        let resolver = this;
        TechniqueUseResolver.advantageRules().forEach(function (rule) {
            if (rule.when != undefined && !rule.when(resolver)) {
                return;
            }
            if (rule.personality) {
                advantage += resolver.applyPersonalityAdvantage();
                return;
            }
            advantage += resolver.applyStatusAdvantage(rule, senderAttributeHandler, targetAttributeHandler, removeStatus);
        });

        advantage += this.applyActiveEffectAdvantage(this.senderTokenEffect.tokenTargetData, "skills");
        advantage += this.applyActiveEffectAdvantage(this.targetTokenEffect.tokenTargetData, "against");
        return advantage;
    }

    // What someone's active drinks, drugs and symptoms do to this check, with a chat line for each.
    applyActiveEffectAdvantage(tokenTargetData, side) {
        let entries = ActiveEffects.GetCheckAdvantages(tokenTargetData.charId, side, this.checkSkill);
        entries.forEach(entry => this.checkDetails.push(`${tokenTargetData.displayName}${entry.isSymptom ? "," : " is on"} ${entry.name}: ${this.formatAdvantage(entry.advantage)}`));
        return entries.reduce((sum, entry) => sum + entry.advantage, 0);
    }

    // One rule from advantageRules: the advantage it gives (0 if the status is absent), plus its
    // chat line and, for consumed statuses, the queued removal.
    applyStatusAdvantage(rule, senderAttributeHandler, targetAttributeHandler, removeStatus) {
        let isSender = rule.side == "sender";
        let tokenTargetData = (isSender ? this.senderTokenEffect : this.targetTokenEffect).tokenTargetData;
        let attributeHandler = isSender ? senderAttributeHandler : targetAttributeHandler;

        let found = rule.status == "Stat_Exhausted" ? Exhaustion.IsExhausted(tokenTargetData)
            : tokenTargetData.hasStatus(attributeHandler, rule.status);
        if (found === false || found == undefined || found === 0) {
            let holding = rule.status == "Stat_Exhausted" ? Exhaustion.FindHolding(tokenTargetData) : undefined;
            if (holding != undefined) {
                this.checkDetails.push(`${tokenTargetData.displayName}'s ${WuxDef.GetTitle(rule.status)} is held off by ${holding.name}`);
            }
            return 0;
        }
        // hasStatus gives the rank, or true for a status held without ranks.
        let rank = typeof found == "number" ? found : 1;
        let value = rule.perRank ? rank * rule.amount : rule.amount;
        let title = WuxDef.GetTitle(rule.status);

        let message = `${tokenTargetData.displayName} is ${rule.label || title}: ${this.formatAdvantage(value)}`;
        if (rule.consume) {
            if (removeStatus) {
                tokenTargetData.removeStatus(attributeHandler, rule.status);
            }
            message += `. Removed ${title} status.`;
        }
        this.checkDetails.push(message);
        return value;
    }

    formatAdvantage(value) {
        return `+${Math.abs(value)} ${value >= 0 ? "Advantage" : "Disadvantage"}`;
    }

    applyPersonalityAdvantage() {
        let personalityAdvantage = this.getPersonalityAdvantage();
        if (personalityAdvantage != 0) {
            let advantageWord = personalityAdvantage > 0 ? "Advantage" : "Disadvantage";
            this.checkDetails.push(`${this.senderTokenEffect.tokenTargetData.displayName} Personality: +${Math.abs(personalityAdvantage)} ${advantageWord}`);
        }
        return personalityAdvantage;
    }

    getPersonalityAdvantage() {
        const generating = {Wood: "Fire", Fire: "Earth", Earth: "Metal", Metal: "Water", Water: "Wood"};
        const controlling = {Wood: "Earth", Earth: "Water", Water: "Fire", Fire: "Metal", Metal: "Wood"};

        let senderPersonality = this.senderTokenEffect.tokenTargetData.getNoteReference().personality;
        let targetPersonality = this.targetTokenEffect.tokenTargetData.getNoteReference().personality;
        Debug.Log(`[Personality] Sender (${this.senderTokenEffect.tokenTargetData.displayName}) personality: "${senderPersonality}". Target (${this.targetTokenEffect.tokenTargetData.displayName}) personality: "${targetPersonality}".`);
        if (senderPersonality == "" || senderPersonality == "0" || targetPersonality == "" || targetPersonality == "0") {
            Debug.Log(`[Personality] Skipping: sender or target has no personality recorded on their token note.`);
            return 0;
        }

        let attackerElement = WuxDef.Get(senderPersonality).subGroup;
        let defenderElement = WuxDef.Get(targetPersonality).subGroup;
        Debug.Log(`[Personality] Attacker element: "${attackerElement}". Defender element: "${defenderElement}".`);

        // The technique's tone is one of its forms (Soc-<Element>), not a trait.
        let techniqueForms = this.technique.forms.split(";").map(form => form.trim());
        let castElements = techniqueForms
            .filter(form => form.startsWith("Soc-"))
            .map(form => form.substring("Soc-".length));
        Debug.Log(`[Personality] Technique "${this.technique.name}" forms: [${techniqueForms.join(", ")}]. Cast elements: [${castElements.join(", ")}].`);

        let candidateElements = new Set([attackerElement].concat(castElements));

        let bestAdvantage = -Infinity;
        for (let element of candidateElements) {
            let value = 0;
            if (generating[element] == defenderElement) {
                value = 1;
            } else if (controlling[element] == defenderElement) {
                value = -1;
            }
            let clamped = false;
            if (value < 0 && element == attackerElement && castElements.includes(attackerElement)) {
                value = 0;
                clamped = true;
            }
            Debug.Log(`[Personality] Candidate element "${element}" vs defender "${defenderElement}": ${value}${clamped ? " (clamped from disadvantage - matches core personality)" : ""}.`);
            if (value > bestAdvantage) {
                bestAdvantage = value;
            }
        }
        Debug.Log(`[Personality] Final personality advantage: ${bestAdvantage}.`);
        return bestAdvantage;
    }

    rollSkillCheck(attrSetters) {
        if (this.technique.skill == "") {
            return;
        }

        let advantage = this.getAdvantageBonus(attrSetters.sender, attrSetters.target, true);
        if (this.checkDetails.length > 1) {
            this.checkDetails.push(`Total: ${this.formatAdvantage(advantage)}`);
        }

        this.skillCheck = new DieRoll();
        this.skillCheck.rollCheck(advantage);
        this.skillCheck.addModToRoll(this.skillCheckValue, this.technique.skill);
        if (this.technique.impacts.includes("Accurate")) {
            this.skillCheck.addModToRoll(2, "Accurate");
        }
    }

    // The check goes in the window's seal: its total, hovering to the advantage sources and status
    // changes, then the roll, then each defense with the value the check had to beat.
    addCheckSummary() {
        if (!(this.skillCheck instanceof DieRoll)) {
            // No check rolled (the technique has no skill) - report any advantage lines plainly.
            this.checkDetails.forEach(detail => this.addMessage(detail));
            return;
        }
        let details = this.checkDetails.concat([`Roll: ${this.skillCheck.message}`]);
        this.defenseResults.forEach(result => details.push(this.formatDefenseResult(result)));

        this.checkSeal = {
            roll: Format.ShowTooltip(`${this.skillCheck.total}`, details.join("\n")),
            skill: this.technique.skill
        };
    }

    // "Vs. Bandit's Evasion 14 (9 + 5 Dodge): Passed" or "Vs. DC 10: Failed"
    formatDefenseResult(result) {
        let target = result.isDefense ? `${this.targetTokenEffect.tokenTargetData.displayName}'s ${result.label}` : result.label;
        let value = result.isDefense ? ` ${result.value}` : "";
        if (result.dodgeBonus > 0) {
            value += ` (${result.value - result.dodgeBonus} + ${result.dodgeBonus} Dodge, removed)`;
        }
        return `Vs. ${target}${value}: ${result.passed ? "Passed" : "Failed"}`;
    }
    
    checkDc(targetAttrHandler) {
        let dodgeDefense = this.getDodgeDefense();
        if (dodgeDefense != undefined) {
            this.passedDodge = this.checkPassDefense(dodgeDefense, targetAttrHandler);
        }
        else {
            this.passedDodge = true;
        }
        
        if (this.passedDodge) {
            this.passedCheck = this.checkPassDefense(this.technique.coreDefense, targetAttrHandler);
            this.targetTokenEffect.halveAllDamage = !this.passedCheck;
        }
        else {
            this.passedCheck = false;
        }
    }
    
    checkPassDefense(defense, targetAttrHandler) {
        if (defense == "") {
            return true;
        }
        let label = "";
        let dodgeBonus = 0;
        let dcValue = parseInt(defense);
        let isDefense = isNaN(dcValue);
        if (isDefense) {
            label = defense;
            dcValue = this.targetTokenEffect.tokenTargetData.combatDetails.getDefense(defense);
            // Dodge: +5 Evasion the next time a technique targets Evasion, then it's used up.
            if (defense == "Evasion" && this.targetTokenEffect.tokenTargetData.hasStatus(targetAttrHandler, "Stat_Dodge")) {
                dodgeBonus = 5;
                dcValue += dodgeBonus;
                this.targetTokenEffect.tokenTargetData.removeStatus(targetAttrHandler, "Stat_Dodge");
            }

            if (dcValue < 0) {
                dcValue = 0;
            }
        }
        else {
            label = `DC ${dcValue}`;
        }
        let pass = this.skillCheck.total >= dcValue;
        this.defenseResults.push({label: label, isDefense: isDefense, value: dcValue, dodgeBonus: dodgeBonus, passed: pass});
        return pass;
    }
    
    addEffects(techniqueEffect, attrGetters, attrSetters, techDisplayData) {

        switch (techniqueEffect.type) {
            case "Damage":
                this.addDamageEffect(techniqueEffect, attrGetters, attrSetters);
                break;
            case "HP":
                this.addHPEffect(techniqueEffect, attrGetters, attrSetters);
                break;
            case "WILL":
                this.addWillEffect(techniqueEffect, attrGetters);
                break;
            case "Qi":
                this.addEnergyEffect(techniqueEffect, attrGetters, attrSetters);
                this.addMessage(techDisplayData.formatEffect(techniqueEffect));
                break;
            case "Favor":
            case "Vitality":
            case "Surge":
            case "Impatience":
                this.addResourceEffect(techniqueEffect, attrGetters, attrSetters);
                break;
            case "Wounds":
                this.addMessage(Wounds.Treat(this.getTargetTokenEffect(techniqueEffect).tokenTargetData,
                    this.calculateFormula(techniqueEffect, attrGetters.sender).total));
                break;
            case "Request":
                this.addRequestCheck(techniqueEffect, attrGetters);
                break;
            case "Status":
                let blockedText = this.getBlockedStatusText(techniqueEffect);
                if (blockedText != "") {
                    this.addMessage(blockedText);
                    break;
                }
                let statusRoll = this.addStatusEffect(techniqueEffect, attrGetters, attrSetters);
                if (!this.addStatusGainLine(techniqueEffect, statusRoll, techDisplayData)) {
                    this.addMessage(techDisplayData.formatEffect(techniqueEffect));
                }
                break;
            case "Influence":
            case "Resistance":
            case "Advantage":
            case "Move":
            case "BreakFocus":
                this.addMessage(techDisplayData.formatEffect(techniqueEffect));
                break;
            case "FreeFocus":
                FocusEffects.AddOffer(this.senderTokenTargetData.charId, techniqueEffect.subType, this.technique.name);
                this.addMessage(`Choose one [${techniqueEffect.subType}] technique in your ${WuxDef.GetTitle("Action_FocusEffects")} to maintain for free`);
                break;
        }
    }
    
    applySetters(attrGetters, attrSetters, willBreakEffect) {
        this.senderTokenEffect.performDamageRolls(attrGetters.sender, attrSetters.sender, willBreakEffect);
        this.targetTokenEffect.performDamageRolls(attrGetters.target, attrSetters.target, willBreakEffect);
        this.senderTokenEffect.performStatusResults(attrSetters.sender);
        this.targetTokenEffect.performStatusResults(attrSetters.target);
        attrSetters.sender.run();
        attrSetters.target.run();
        this.printMessages();
    }

    // Damage effects. "Burst Damage", "Status:X" and "Cond:X" are bonus damage that only applies
    // when its condition holds (techniques pair them with a separate base damage effect); any
    // other subtype is the technique's normal damage.
    addDamageEffect(techniqueEffect, attrGetters, attrSetters) {
        if (this.addBonusDamage(techniqueEffect, attrGetters, attrSetters)) {
            return;
        }
        let tokenEffect = this.getTargetTokenEffect(techniqueEffect);
        // Technique data stores the damage effect as "Dmg_Psyche"; "Psyche" kept for older data.
        if (techniqueEffect.effect == "Dmg_Psyche" || techniqueEffect.effect == "Psyche") {
            tokenEffect.addDamageRoll(this.buildRoll(techniqueEffect, attrGetters, "Psyche"));
            return;
        }
        let traits = undefined;
        if (this.technique.traits.includes("AP")) {
            traits = "AP";
        }
        else if (this.technique.traits.includes("Brutal")) {
            traits = "Brutal";
        }
        tokenEffect.addDamageRoll(this.buildHpDamageRoll(techniqueEffect, attrGetters, attrSetters, traits));
    }

    addHPEffect(techniqueEffect, attrGetters, attrSetters) {
        let tokenEffect = this.getTargetTokenEffect(techniqueEffect);

        switch (techniqueEffect.subType.split(":")[0]) {
            case "Surge":
                let surgeValue = tokenEffect.tokenTargetData.combatDetails.getSurge();
                if (surgeValue <= 0) {
                    if (!tokenEffect.hasSurged()) {
                        this.addMessage("Cannot Surge, no Surge available");
                    }
                    tokenEffect.setSpendSurge();
                    return;
                }
                if (!tokenEffect.hasSurged()) {
                    tokenEffect.spendSurge(attrSetters.getObjByTarget(techniqueEffect));
                }

                let surgeRoll = this.buildRoll(techniqueEffect, attrGetters, "HP Heal", techniqueEffect.traits);
                if (techniqueEffect.formula.hasWorker(WuxDef.GetVariable("TargetHV"))) {
                    surgeRoll.addModToRoll(tokenEffect.tokenTargetData.combatDetails.getRegenValue(), "Regen");
                }
                tokenEffect.addDamageRoll(surgeRoll);
                return;
            case "Heal":
                tokenEffect.addDamageRoll(this.buildRoll(techniqueEffect, attrGetters, "HP Heal", techniqueEffect.traits));
                return;
            case "Cast WillBreak":
                tokenEffect.takeCastWillbreakEffect(attrSetters.getObjByTarget(techniqueEffect));
                return;
        }
        if (this.addBonusDamage(techniqueEffect, attrGetters, attrSetters)) {
            return;
        }
        tokenEffect.addDamageRoll(this.buildHpDamageRoll(techniqueEffect, attrGetters, attrSetters, techniqueEffect.traits));
    }

    // Burst / Status:X / Cond:X bonus damage, shared by Damage and HP effects. Returns false for any
    // other subtype (the caller rolls normal damage); true once handled, whether or not the
    // condition held.
    addBonusDamage(techniqueEffect, attrGetters, attrSetters) {
        let tokenEffect = this.getTargetTokenEffect(techniqueEffect);
        let subTypeParts = techniqueEffect.subType.split(":");

        switch (subTypeParts[0]) {
            case "Burst Damage":
                let senderData = this.senderTokenEffect.tokenTargetData;
                let targetId = tokenEffect.tokenTargetData.tokenId;
                let burstDamageRank = senderData.hasStatus(attrSetters.sender, "Stat_Burst");
                let burstNote = "Removed Burst condition.";
                if (burstDamageRank == false || burstDamageRank <= 0) {
                    burstDamageRank = SpentBurst.Reuse(senderData.tokenId, this.technique.name, targetId);
                    burstNote = "Burst already spent on this technique.";
                }
                else {
                    SpentBurst.Spend(senderData.tokenId, this.technique.name, targetId, burstDamageRank);
                }
                if (burstDamageRank == false || burstDamageRank <= 0) {
                    tokenEffect.addDamageNote(`No Burst condition. No bonus damage.`);
                    return true;
                }
                let burstEffect = new TechniqueEffect(techniqueEffect);
                burstEffect.dVal *= burstDamageRank;
                burstEffect.formula.multiplyBy(burstDamageRank);
                senderData.removeStatus(attrSetters.sender, "Stat_Burst");
                let burstRoll = this.buildRoll(burstEffect, attrGetters,
                    this.getDamageType(attrGetters, techniqueEffect), techniqueEffect.traits);
                burstRoll.addNote(`Bonus damage from Burst (Rank ${burstDamageRank}). ${burstNote}`);
                tokenEffect.addDamageRoll(burstRoll);
                return true;

            case "Status":
            case "Cond":
                // Status:X looks at whoever the effect targets; Cond:X at the technique's user.
                let statusEffectName = Format.GetDefinitionName("Status", subTypeParts[1]);
                let holder = subTypeParts[0] == "Status" ? tokenEffect : this.senderTokenEffect;
                if (holder.tokenTargetData.hasStatus(attrSetters.getObjByTarget(techniqueEffect), statusEffectName)) {
                    let bonusRoll = this.buildRoll(techniqueEffect, attrGetters,
                        this.getDamageType(attrGetters, techniqueEffect), techniqueEffect.traits);
                    bonusRoll.addNote(`Bonus damage from ${WuxDef.GetTitle(statusEffectName)}.`);
                    tokenEffect.addDamageRoll(bonusRoll);
                }
                return true;
        }
        return false;
    }

    // Rolls an effect's dice + formula and labels it. traits undefined leaves the roll's own.
    buildRoll(techniqueEffect, attrGetters, damageType, traits) {
        let roll = this.calculateFormula(techniqueEffect, attrGetters.sender);
        roll.setDamageType(damageType);
        if (traits != undefined) {
            roll.setTraits(traits);
        }
        return roll;
    }

    // Normal HP damage: Empowered (first HP damage roll only), then the effect's damage type.
    buildHpDamageRoll(techniqueEffect, attrGetters, attrSetters, traits) {
        let roll = this.calculateFormula(techniqueEffect, attrGetters.sender);
        this.applyEmpowered(roll, attrGetters, attrSetters);
        roll.setDamageType(this.getDamageType(attrGetters, techniqueEffect));
        if (traits != undefined) {
            roll.setTraits(traits);
        }
        return roll;
    }

    // Status.json: "The next time you deal hp damage with an attack you add 3 + your Edge to
    // the damage." Edge is 0 while Injured (EdgeState), so it adds only the 3 then. Only the first HP damage roll of a technique gets it - the status removal is
    // queued until the end of the resolution, so without this flag every later damage effect in
    // the same technique would still see Empowered and add it again.
    applyEmpowered(roll, attrGetters, attrSetters) {
        if (this.empoweredApplied) {
            return;
        }
        if (!this.senderTokenEffect.tokenTargetData.hasStatus(attrSetters.sender, "Stat_Empowered")) {
            return;
        }
        this.empoweredApplied = true;
        roll.addModToRoll(attrGetters.sender.parseInt(WuxDef.GetVariable("Edge")) + 3, "Empowered");
        this.senderTokenEffect.tokenTargetData.removeStatus(attrSetters.sender, "Stat_Empowered");
        roll.addNote(`Removed Empowered status.`);
    }

    getDamageType(attrGetters, techniqueEffect) {
        let damageType = WuxDef.GetTitle(techniqueEffect.effect);
        if (damageType == "Weapon") {
            damageType = this.senderTokenEffect.tokenTargetData.combatDetails.getWeaponDamage();
        }
        return damageType;
    }

    addWillEffect(techniqueEffect, attrGetters) {
        let roll = this.calculateFormula(techniqueEffect, attrGetters.sender);
        let tokenEffect = this.getTargetTokenEffect(techniqueEffect);

        switch (techniqueEffect.subType) {
            case "Heal":
                roll.setDamageType("Will Heal");
                break;
            case "Full":
                roll.setDamageType("Will Full Heal");
                break;
            case "Overflow":
                Debug.Log("Overflow registered");
                roll.setDamageType("Will Overflow");
                break;
            default:
                roll.setDamageType("Psyche");
                break;
        }
        tokenEffect.addDamageRoll(roll);
    }
    
    addEnergyEffect(techniqueEffect, attrGetters, attrSetters) {
        let roll = this.calculateFormula(techniqueEffect, attrGetters.sender);
        let tokenEffect = this.getTargetTokenEffect(techniqueEffect);
        tokenEffect.tokenTargetData.addEnergy(attrSetters.getObjByTarget(techniqueEffect), roll.total);
    }

    // Favor, Vitality, Surge and Impatience effects. "Heal" subtype moves the resource in the
    // healing direction (losing Favor/Impatience, gaining Vitality/Surge); anything else moves it
    // the other way.
    static resourceEffects() {
        return {
            Favor: {resource: "Favor", add: "addFavor", healGains: false},
            Vitality: {resource: "Vitality", add: "addVitality", healGains: true},
            Surge: {resource: "Surge", add: "addSurge", healGains: true},
            Impatience: {resource: "Impatience", add: "addImpatience", healGains: false}
        };
    }

    addResourceEffect(techniqueEffect, attrGetters, attrSetters) {
        let rule = TechniqueUseResolver.resourceEffects()[techniqueEffect.type];
        let roll = this.calculateFormula(techniqueEffect, attrGetters.sender);
        let tokenEffect = this.getTargetTokenEffect(techniqueEffect);
        let gains = (techniqueEffect.subType == "Heal") == rule.healGains;

        tokenEffect.tokenTargetData[rule.add](attrSetters.getObjByTarget(techniqueEffect), gains ? roll.total : roll.total * -1);
        this.addMessage(`${tokenEffect.tokenTargetData.displayName} ${gains ? "gains" : "loses"} ` +
            `${Format.ShowTooltip(roll.total, roll.message)} ${rule.resource}`);
    }

    // All of a technique's Request effects make one check with one total: the first adds the
    // target's modifiers, and any after it (what a passed skill check adds) only their own amount.
    addRequestCheck(techniqueEffect, attrGetters) {
        let roll = this.calculateFormula(techniqueEffect, attrGetters.sender);
        if (techniqueEffect.formula.hasWorker(WuxDef.GetVariable("TargetFavor"))) {
            let favorValue = this.targetTokenEffect.tokenTargetData.getFavor();
            let favorMax = this.targetTokenEffect.tokenTargetData.getMaxFavor();
            roll.addModToRoll(Math.min(favorValue, favorMax), "Favor");
        }
        if (this.requestCheck != undefined) {
            this.requestCheck.roll.addDieRoll(roll);
            this.messages[this.requestCheck.messageIndex] = this.formatRequestCheck();
            return;
        }
        let agreeable = this.targetTokenEffect.tokenTargetData.getStatusRank(attrGetters.target, "Stat_Agreeable");
        if (agreeable > 0) {
            roll.addModToRoll(agreeable * 5, "Agreeable");
        }
        let oppositional = this.targetTokenEffect.tokenTargetData.getStatusRank(attrGetters.target, "Stat_Oppositional");
        if (oppositional > 0) {
            roll.addModToRoll(oppositional * -5, "Oppositional");
        }
        if (this.targetTokenEffect.tokenTargetData.hasStatus(attrGetters.target, "Stat_Flustered")) {
            roll.addModToRoll(5, "Flustered");
        }
        ActiveEffects.GetSources(this.targetTokenEffect.tokenTargetData.charId).filter(effect => effect.requests)
            .forEach(effect => roll.addModToRoll(effect.requests, effect.name));
        
        this.requestCheck = {roll: roll, messageIndex: this.messages.length};
        this.addMessage(this.formatRequestCheck());
    }

    formatRequestCheck() {
        let roll = this.requestCheck.roll;
        return `Request Check: ${Format.ShowTooltip(roll.total, roll.message)}`;
    }
    
    // Why the target can't gain this effect's status (an active drug keeps it off), or "".
    getBlockedStatusText(techniqueEffect) {
        if (!["Set", "Add", "Self", "Choose"].includes(techniqueEffect.subType)) {
            return "";
        }
        let tokenTargetData = this.getTargetTokenEffect(techniqueEffect).tokenTargetData;
        let blocking = ActiveEffects.FindBlocking(tokenTargetData.charId, techniqueEffect.effect);
        return blocking != undefined ? ActiveEffects.GetBlockedText(tokenTargetData.displayName, techniqueEffect.effect, blocking) : "";
    }

    addStatusEffect(techniqueEffect, attrGetters, attrSetters) {
        let tokenEffect = this.getTargetTokenEffect(techniqueEffect);
        let roll = this.calculateFormula(techniqueEffect, attrGetters.sender);
        let attrHandler = attrSetters.getObjByTarget(techniqueEffect);

        switch (techniqueEffect.subType) {
            case "Set":
                tokenEffect.tryAddStatusResult(techniqueEffect.effect, "set", roll.total, attrHandler);
                break;
            case "Add":
            case "Focus":
            case "Self":
            case "Choose":
                tokenEffect.tryAddStatusResult(techniqueEffect.effect, "add", roll.total, attrHandler);
                break;
            case "Trigger":
                // subType is always "Trigger" here - the status to trigger is in effect.
                switch (techniqueEffect.effect) {
                    case "Stat_Aflame":
                        tokenEffect.takeAflameEffect(attrHandler);
                        break;
                }
                break;
            case "Remove":
                tokenEffect.tryAddStatusResult(techniqueEffect.effect, "remove", roll.total);
                // Shielded specifically affects how a damage roll gets
                // computed later in this SAME technique resolution
                // (TokenTargetEffectsData.performDamageRolls's
                // modifyDamageRollShieldedCheck, WAPI-Target.js) - that check
                // reads the token note directly and always runs before the
                // queued removal above (tryAddStatusResult/
                // performStatusResults) actually writes anything, since that
                // one defers its write until attrSetters.run() much later.
                // Removing it here too, immediately, is what makes "remove
                // Shielded, then deal damage" techniques (Quick Armorsmash,
                // etc.) actually apply undiminished damage instead of still
                // being treated as Shielded.
                if (techniqueEffect.effect == "Stat_Shielded") {
                    tokenEffect.tokenTargetData.removeStatusImmediate("Stat_Shielded");
                }
                break;
            case "Remove Any":
            case "Remove All":
                tokenEffect.setRemoveStatusType(attrSetters.getObjByTarget(techniqueEffect), "Condition");
                break;
            case "Remove Will":
                tokenEffect.setRemoveStatusType(attrSetters.getObjByTarget(techniqueEffect), "Emotion");
                break;
        }
        return roll;
    }

    // Set / Add status effects post one line per target and status: "Aileen gains Mantle [15]".
    // The first such effect posts the line; later ones on the same status (Ethereal Mantle sets
    // Mantle and then adds to it) update it in place, totalling the same way
    // TokenTargetEffectsData.addStatusResult does (Set replaces, Add adds). "Mantle [15]" is a hover
    // link with each part of the total and the status description. Returns false for other
    // subtypes, which keep their own wording (Focus, Self, Choose, Remove...).
    addStatusGainLine(techniqueEffect, roll, techDisplayData) {
        if (techniqueEffect.subType != "Set" && techniqueEffect.subType != "Add") {
            return false;
        }
        let tokenEffect = this.getTargetTokenEffect(techniqueEffect);
        let key = `${tokenEffect.tokenTargetData.tokenId}|${techniqueEffect.effect}`;
        let line = this.statusGainLines[key];
        if (line == undefined) {
            line = {
                index: this.messages.length,
                gain: techDisplayData.formatTargetGain(techniqueEffect),
                state: WuxDef.Get(techniqueEffect.effect),
                total: 0,
                hasRank: false,
                parts: []
            };
            this.statusGainLines[key] = line;
            this.messages.push("");
        }

        let value = roll.total;
        // An amount with dice shows its roll; the formula alone would leave the dice out.
        let source = roll.rolls.length > 0 ? roll.message : techDisplayData.getFormulaSource(techniqueEffect);
        let hasRank = techDisplayData.formatCalcBonus(techniqueEffect).trim() != "";
        line.hasRank = line.hasRank || hasRank;
        if (techniqueEffect.subType == "Set") {
            line.total = value;
            line.parts = hasRank ? [`Set to ${value}${source != "" ? ` (${source})` : ""}`] : [];
        }
        else {
            line.total += value;
            if (hasRank) {
                line.parts.push(`+${value}${source != "" ? ` (${source})` : ""}`);
            }
        }

        let details = [`${line.state.title} (${line.state.subGroup || line.state.group})`];
        if (line.parts.length > 1 || (line.parts.length == 1 && source != "")) {
            details = details.concat(line.parts);
        }
        details = details.concat(techDisplayData.getStatusDescriptions(line.state));
        let label = line.hasRank ? `${line.state.title} &#91;${line.total}&#93;` : line.state.title;
        this.messages[line.index] = `${line.gain} ${Format.ShowTooltip(label, details.join("\n"))}`;
        return true;
    }
    
    calculateFormula(techniqueEffect, senderAttrHandler) {
        // The effect's own dice plus its Potency Dice, if it deals Potency.
        let dVal = PotencyRoll.getDiceCount(techniqueEffect, senderAttrHandler);
        let dType = PotencyRoll.getDiceType(techniqueEffect);
        let roll = new DamageRoll();
        if (techniqueEffect.traits.includes("Brutal")) {
            roll.dropRollDice(dVal * 2, dType, dVal, true);
        }
        else {
            roll.rollDice(dVal, dType);
        }
        roll.addModToRoll(techniqueEffect.formula.getValue(senderAttrHandler), "Base Mod");
        return roll;
    }
    
    getTargetTokenEffect(techniqueEffect) {
        if (techniqueEffect.target == "Self") {
            return this.senderTokenEffect;
        }
        else {
            return this.targetTokenEffect;
        }
    }

    printMessages() {
        this.messages = this.messages.concat(this.senderTokenEffect.effectMessages);
        this.messages = this.messages.concat(this.targetTokenEffect.effectMessages);
        let systemMessage = this.getMessageObject();
        WuxMessage.Send(systemMessage);
        Debug.Log(this.msg, `[TechniqueResolver] Calculated with a duration of ${(Date.now() - this.startTime)/1000} seconds`);
        
        if (this.senderTokenEffect.removeStatusMessage != "") {
            let systemMessage = new SystemInfoMessage(this.senderTokenEffect.removeStatusMessage);
            systemMessage.setSender("System");
            WuxMessage.SendToSenderAndGM(systemMessage, this.msg);
        }
        if (this.targetTokenEffect.removeStatusMessage != "") {
            let systemMessage = new SystemInfoMessage(this.targetTokenEffect.removeStatusMessage);
            systemMessage.setSender("System");
            WuxMessage.SendToSenderAndGM(systemMessage, this.msg);
        }
    }
}

// {{structureData}}'s own button (Create Structure, WCS-RollTemplates.html) -
// TechniqueDisplayData.generateRollTemplate only emits that field for
// techniques with a Structure-type effect (Granite Wall, etc.), carrying the
// HP/Armor values to give the new token. Extends TechniqueResolverData
// directly rather than TechniqueUseResolver - this has no skill check
// or effect resolution to do, just token creation, so it doesn't need any of
// that class's own machinery (same reasoning TechniqueConsumptionResolver's
// own shape follows for resource consumption).
//
// Targeting ($$@{target||token_id}, same as Check/Target Effects above) picks
// an existing token to spawn the structure at/on top of, rather than a bare
// grid coordinate - Roll20's roll template button syntax has no native way to
// prompt for an empty map location, only for clicking an existing token, so
// the caster (or GM) drops a spare token at the desired spot first and
// targets that.
class TechniqueCreateStructureResolver extends TechniqueResolverData {
    constructor(msg, content) {
        super(msg, content);
    }

    createEmpty() {
        super.createEmpty();
        this.structureName = "";
        this.hp = 0;
        this.armor = 0;
        this.targetTokenTargetData = undefined;
    }

    getCardTitle() {
        return {title: this.structureName, userName: this.senderTokenTargetData.displayName};
    }

    initializeTechniqueData(data) {
        let structureData = new TechniqueStructureData();
        structureData.importSandboxJson(data);
        this.structureName = structureData.name;
        this.hp = parseInt(structureData.hp) || 0;
        this.armor = parseInt(structureData.armor) || 0;
    }

    initializeData(contentData) {
        super.initializeData(contentData);
        if (contentData.length < 3) {
            Debug.LogError(`[TechniqueCreateStructureResolver] No target token provided - select a token at the desired location before clicking Create Structure. Content: ${contentData}`);
            return;
        }
        this.targetTokenTargetData = TargetReference.GetTokenTargetData(contentData[2]);
        if (this.targetTokenTargetData == undefined || this.targetTokenTargetData.token == undefined) {
            Debug.LogError(`[TechniqueCreateStructureResolver] No target token found for content: ${contentData}`);
        }
    }

    run() {
        if (this.targetTokenTargetData == undefined || this.targetTokenTargetData.token == undefined) {
            return;
        }

        // HP lives on the token's own bar1 - same "HP" bar every character/NPC
        // token already uses (WAPI-Target.js's own setBar(1, hpAttribute, ...)
        // calls) - not CombatDetails' own vitality field, which is a
        // completely separate resource (surges/vitality track something else
        // entirely - see CombatDetails.printVitality/printSurges). Set here
        // directly and unlinked (no variableObj, unlike setBar's own linked
        // shape) since the structure's shared/generic character has no HP
        // attribute of its own this specific token instance could safely
        // link to (every token representing it would show the same value).
        let targetToken = this.targetTokenTargetData.token;
        targetToken.set("bar1_link", "");
        targetToken.set("bar1_value", this.hp);
        targetToken.set("bar1_max", this.hp);

        // Written to the targeted token's own note, not its linked
        // character's CombatDetails attribute - same "shared template
        // character, per-token data" reasoning as bar1 above.
        // TokenNoteReference's defenses/damageResist/displayStyle/displayName
        // (WAPI-Target.js) exist specifically for this -
        // CombatDetailsHandler.setDataFromTokenNote (WAPI-Database.js)
        // overlays them onto the token's own combat details, same as
        // vitality/surges already do for every other token. Read-then-write
        // (same shape as every other setTokenNote caller in WAPI-Target.js)
        // preserves anything already on this token's note - status effects,
        // team, etc. - if it was already part of a conflict. Vitality itself
        // stays at 1/1 (CombatDetails' own default) - structures only ever
        // have 1, regardless of HP.
        let tokenNoteReference = this.targetTokenTargetData.getNoteReference();
        tokenNoteReference.displayStyle = "Battle";
        tokenNoteReference.displayName = this.structureName;
        tokenNoteReference.defenses = {
            brace: 5, warding: 5, reflex: 5, evasion: 5, resolve: 5, insight: 5, logic: 5
        };
        tokenNoteReference.vitality = {current: 1, max: 1};
        tokenNoteReference.damageResist = this.armor;
        this.targetTokenTargetData.saveNoteReference(tokenNoteReference);

        // Hard-refreshes the token's own tooltip right away (setCombatDetails,
        // WAPI-Target.js - the same "recompute from the character attribute
        // plus this token note overlay, then write the tooltip" pass every
        // other combat-data change already goes through) instead of leaving
        // it stale until whatever next interaction would normally trigger it.
        let attributeHandler = new SandboxAttributeHandler(this.targetTokenTargetData.charId);
        this.targetTokenTargetData.refreshCombatDetails(attributeHandler, tokenNoteReference);
        this.targetTokenTargetData.setCombatDetails(attributeHandler, tokenNoteReference);
        attributeHandler.run();

        this.addMessage(`Created with HP ${this.hp}${this.armor > 0 ? `, Armor ${this.armor}` : ""}.`);
        WuxMessage.Send(this.getMessageObject());
    }
}

on("ready", function () {
    'use strict';

    WuxConflictManager.CheckInstall();
    WuxTechniqueResolver.CheckInstall();
});

