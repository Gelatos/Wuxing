class TeamData {
    constructor(name, index, isPlayer, lastActiveOwner) {
        this.name = name;
        this.index = index;
        this.isPlayer = isPlayer;
        this.lastActiveOwner = lastActiveOwner;
    }
}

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
        },
        handleInput = function (msg, tag, content) {
            switch (tag) {
                case "!cmbstartbattle":
                    commandStartBattle();
                    break;
                case "!cmbstartsocial":
                    commandStartSocial();
                    break;
                case "!startround":
                    commandStartRound();
                    break;
                case "!endroundupdate":
                    commandEndRoundUpdate();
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

        commandStartBattle = function () {
            state.WuxConflictManager.conflictType = "Battle";
            startConflict();
        },
        commandStartSocial = function () {
            state.WuxConflictManager.conflictType = "Social";
            startConflict();
        },
        commandStartRound = function () {
            startRound();
        },
        commandEndRoundUpdate = function () {
            endRoundUpdate();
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
        },

        startConflict = function () {
            state.WuxConflictManager.round = 0;
            state.WuxConflictManager.initiativeRolled = false;
            if (!TargetReference.HasActiveTargets()) {
                Debug.LogError(`[startConflict] No Active Targets for Conflict`);
                return;
            }
            setActiveTokensForConflict();
            startRound(true);
        },
        endConflict = function () {
            TargetReference.IterateOverActiveTargetData(function (tokenTargetData) {
                if (tokenTargetData != undefined) {
                    setSheetTurn(tokenTargetData.charId, false);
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
            state.WuxConflictManager.startRoundTeamIndex = results[0].tokenTargetData.teamIndex;

            let setTeams = [];
            let teamsToSet = state.WuxConflictManager.teams.length;
            for (let i = 0; i < teamsToSet; i++) {
                setTeams[i] = false;
            }
            for (let i = 0; i < results.length; i++) {
                let result = results[i];
                if (!setTeams[result.tokenTargetData.teamIndex]) {
                    state.WuxConflictManager.teams[result.tokenTargetData.teamIndex].lastActiveOwner = result.tokenTargetData.owner;
                    setTeams[result.tokenTargetData.teamIndex] = true;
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
        // Picks one of the Actions page's filters (WuxTechSections.FilterNames, WAPI-Filter.js)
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
        sendTurnWarning = function (msg, text) {
            let warningMessage = new SystemInfoMessage(text);
            warningMessage.setSender("System");
            WuxMessage.SendToSender(warningMessage, msg);
        },

        // round start
        startRound = function (startConflict) {
            state.WuxConflictManager.round++;
            state.WuxConflictManager.isRoundUpdate = true;
            let messages = [];
            messages.push(`Round ${state.WuxConflictManager.round} Begins!`);
            messages = messages.concat(setStartRoundTokens(startConflict));
            sendStartRoundMessage(messages);
        },
        
        setStartRoundTokens = function (startConflict) {
            let messages = [];
            TargetReference.IterateOverActiveTargetData(function (tokenTargetData) {
                setSheetTurn(tokenTargetData.charId, false);
                setSheetFilter(tokenTargetData.charId, "Turn Start");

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
                
                // The first round of a conflict sets everyone's starting EN; every later
                // round start grants exactly 1 EN.
                if (startConflict) {
                    tokenTargetData.setEnergyToStart(attributeHandler);
                }
                else {
                    tokenTargetData.addStartRoundEnergy(attributeHandler);
                }

                switch (state.WuxConflictManager.conflictType) {
                    case "Battle":
                        if (tokenTargetData.getInjured()) {
                            tokenTargetData.setMoveCharge(attributeHandler, 0);
                        }
                        else {
                            tokenTargetData.addRun(attributeHandler);
                        }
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
        applyFocusEffect = function (tokenTargetData, attrHandler, messages) {
            if (!tokenTargetData.hasStatus(attrHandler, "Stat_Focus")) {
                return;
            }
            if (tokenTargetData.hasStatus(attrHandler, "Stat_Injured")) {
                tokenTargetData.removeStatus(attrHandler, "Stat_Focus");
                messages.push(`${tokenTargetData.displayName} is Injured and loses Focus.`);
            } else {
                tokenTargetData.addEnergy(attrHandler, -1);
                messages.push(`${tokenTargetData.displayName} spends 1 EN to maintain Focus.`);
            }
        },
        sendStartRoundMessage = function (messages) {
            state.WuxConflictManager.activeTeamIndex = state.WuxConflictManager.startRoundTeamIndex;
            messages.push(getPhaseStartMessage());
            let systemMessage = new SystemInfoMessage(messages);
            systemMessage.setSender("System");
            WuxMessage.Send(systemMessage);
        },

        // Everyone has made their round start updates. A character already taking their turn
        // keeps their filter.
        endRoundUpdate = function () {
            state.WuxConflictManager.isRoundUpdate = false;
            TargetReference.IterateOverActiveTargetData(function (tokenTargetData) {
                if (!isSheetTurn(tokenTargetData.charId)) {
                    setSheetFilter(tokenTargetData.charId, "Off Turn");
                }
            });
            let systemMessage = new SystemInfoMessage([`Round ${state.WuxConflictManager.round} Updates Are Over`, getPhaseStartMessage()]);
            systemMessage.setSender("System");
            WuxMessage.Send(systemMessage);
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
            let activeTeam = state.WuxConflictManager.activeTeamIndex;
            activeTeam++;
            if (activeTeam >= state.WuxConflictManager.teams.length) {
                activeTeam = 0;
            }
            state.WuxConflictManager.activeTeamIndex = activeTeam;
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
            messages.push(getPhaseStartMessage());
            let systemMessage = new SystemInfoMessage(messages);
            systemMessage.setSender("System");
            WuxMessage.Send(systemMessage);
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
        },

        // Token State
        setActiveTokensForConflict = function () {
            TargetReference.IterateOverActiveTargetData(function (tokenTargetData) {
                let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
                TokenReference.SetTokenForConflict(state.WuxConflictManager.conflictType, tokenTargetData, attributeHandler);
                attributeHandler.run();
            });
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
            this.senderTokenTargetData = TargetReference.GetTokenTargetDataByName(this.sourceSheetName);
        }
    }
    
    initializeTechniqueData(data) {
        
    }

    run() {}

    addMessage(message) {
        if (message != undefined && message != "") {
            this.messages.push(message);
        }
    }

    getMessageObject() {
        let systemMessage = new SystemInfoMessage(this.messages);
        systemMessage.setSender("System");
        return systemMessage;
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
    }
    
    initializeData(contentData) {
        super.initializeData(contentData);
        if (this.senderTokenTargetData == undefined) {
            Debug.LogError(`[TechniqueConsumptionResolver] No sender token target data found for content: ${contentData}`);
            return;
        }
        this.tokenEffect = new TokenTargetEffectsData(this.senderTokenTargetData);
    }

    initializeTechniqueData(data) {
        let techniqueData = new TechniqueResources();
        techniqueData.importSandboxJson(data);
        this.techniqueName = techniqueData.name;
        Debug.Log(`${techniqueData.name} has a cost of ${techniqueData.en} EN and ${techniqueData.will} WILL`);
        if (techniqueData.en != 0) {
            this.resources["EN"] = techniqueData.en;
        }
        if (techniqueData.will != 0) {
            this.resources["WILL"] = techniqueData.will;
        }
        this.focus = techniqueData.focus;
        this.item = techniqueData.item || "";
    }
    
    // Only called from consumeResources - i.e. only once resource consumption
    // has actually succeeded, not up front when the command is first parsed -
    // so a failed attempt (not enough EN/Will) never shows this line at all.
    addInitialMessage() {
        this.addMessage(`${this.senderTokenTargetData.displayName} uses ${this.techniqueName}`);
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
                case "EN":
                    this.checkConsumeEnergy(techniqueConsumptionResolver, attributeHandler, resourceName, resourceValue);
                    break;
                case "WILL":
                    this.checkConsumeWill(techniqueConsumptionResolver, attributeHandler, resourceName, resourceValue);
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
                techniqueConsumptionResolver.addMessage(`Not enough ${WuxDef.GetTitle(resourceName)} to use this technique`);
            }
        });
        return success;
    }
    
    consumeResources(techniqueConsumptionResolver) {
        techniqueConsumptionResolver.addInitialMessage();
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
            techniqueConsumptionResolver.tokenEffect.tokenTargetData.addStatus(attributeHandler, "Stat_Focus", 1);
            techniqueConsumptionResolver.tokenEffect.addMessage(`${techniqueConsumptionResolver.tokenEffect.tokenTargetData.displayName} gains Focus.`);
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
        this.technique;
        this.skillCheck = 0;
        this.skillCheckValue = 0;
        this.advantage = 0;
        this.senderTokenEffect = {};
        this.targetTokenEffect = {};
        this.passedDodge = false;
        this.passedCheck = false;
        this.empoweredApplied = false;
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
            Debug.LogError(`[TechniqueUseResolver] No sender token target data found for content: ${contentData}`);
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
        this.addInitialMessage();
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
                techniqueData.rank = parseInt(rank);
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

    // "Kai uses Hindering Thrust". The check line names the target ("... passed vs. Bandit."); a
    // technique with no check has no such line, so it names the target here instead.
    addInitialMessage() {
        let message = `${this.senderTokenEffect.tokenTargetData.displayName} uses ${this.technique.name}`;
        // "on <target>" only when the target is someone else ("Kai uses Hide", not "on Kai").
        if (this.technique.skill == "" && this.targetTokenEffect.tokenTargetData.tokenId != this.senderTokenTargetData.tokenId) {
            message += ` on ${this.targetTokenEffect.tokenTargetData.displayName}`;
        }
        this.addMessage(message);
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
    }

    // The user's CR, combat details, every formula attribute the effects use, and the check skill.
    loadSenderAttributes() {
        let tokenTargetData = this.senderTokenEffect.tokenTargetData;
        let attributeHandler = new SandboxAttributeHandler(tokenTargetData.charId);
        tokenTargetData.refreshCombatDetails(attributeHandler);
        attributeHandler.addMod(WuxDef.GetVariable("CR"));
        this.technique.effects.iterate(function (techniqueEffect) {
            attributeHandler.addMod(techniqueEffect.formula.getAttributes());
        });
        let skillVariables = this.getSkillCheckVariables();
        attributeHandler.addMod(skillVariables);
        attributeHandler.run();

        // Group checks use the best skill in the group (never below 0); others read one variable.
        this.skillCheckValue = 0;
        if (this.technique.skillType == "group") {
            for (let i = 0; i < skillVariables.length; i++) {
                this.skillCheckValue = Math.max(this.skillCheckValue, attributeHandler.parseInt(skillVariables[i]));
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
    // Sender rules come first, then target rules; social-only target rules apply when the
    // technique has the Social form. Values follow the descriptions in data/Status.json.
    static advantageRules() {
        const isSocial = resolver => resolver.technique.forms.indexOf("Social") >= 0;
        return [
            {status: "Stat_Injured", side: "sender", amount: -1, perRank: true, when: resolver => resolver.technique.action != "Tempo"},
            {status: "Stat_Impaired", side: "sender", amount: -1},
            {status: "Stat_Sickened", side: "sender", amount: -1},
            {status: "Stat_Soaked", side: "sender", amount: -1},
            {status: "Stat_Blinded", side: "sender", amount: -2},
            {status: "Stat_Encouraged", side: "sender", amount: 1, consume: true},
            {status: "Stat_Rally", side: "sender", amount: 1, perRank: true, consume: true, label: "Rallied"},
            {status: "Stat_Exhausted", side: "sender", amount: -2},
            {status: "Stat_Agreeable", side: "target", amount: 1, perRank: true, when: isSocial},
            {status: "Stat_Oppositional", side: "target", amount: -1, perRank: true, when: isSocial},
            {personality: true, when: resolver => isSocial(resolver) && !resolver.technique.effects.hasRequestCheck()},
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

        return advantage;
    }

    // One rule from advantageRules: the advantage it gives (0 if the status is absent), plus its
    // chat line and, for consumed statuses, the queued removal.
    applyStatusAdvantage(rule, senderAttributeHandler, targetAttributeHandler, removeStatus) {
        let isSender = rule.side == "sender";
        let tokenTargetData = (isSender ? this.senderTokenEffect : this.targetTokenEffect).tokenTargetData;
        let attributeHandler = isSender ? senderAttributeHandler : targetAttributeHandler;

        let found = tokenTargetData.hasStatus(attributeHandler, rule.status);
        if (found === false || found == undefined || found === 0) {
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

        let techniqueTraits = this.technique.getTraits();
        let castElements = techniqueTraits
            .filter(trait => trait.startsWith("Soc-"))
            .map(trait => trait.substring("Soc-".length));
        Debug.Log(`[Personality] Technique "${this.technique.name}" traits: [${techniqueTraits.join(", ")}]. Cast elements: [${castElements.join(", ")}].`);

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

    // One chat line for the whole check: "[Martial 15 check] passed vs. Bandit." The bracketed part
    // is the hover target, showing the advantage sources and status changes, then the roll, then
    // each defense with the value the check had to beat.
    addCheckSummary() {
        if (!(this.skillCheck instanceof DieRoll)) {
            // No check rolled (the technique has no skill) - report any advantage lines plainly.
            this.checkDetails.forEach(detail => this.addMessage(detail));
            return;
        }
        let details = this.checkDetails.concat([`Roll: ${this.skillCheck.message}`]);
        this.defenseResults.forEach(result => details.push(this.formatDefenseResult(result)));

        let message = Format.ShowTooltip(`${this.technique.skill} ${this.skillCheck.total} check`, details.join("\n"));
        if (this.defenseResults.length > 0) {
            message += ` ${this.getCheckOutcome()} vs. ${this.targetTokenEffect.tokenTargetData.displayName}`;
        }
        this.addMessage(`${message}.`);
    }

    // "passed" or "failed"; when a dodge defense and the core defense disagree, both are named
    // ("passed Evasion, failed Brace") since that changes what the target takes.
    // Each word is wrapped for colouring (green/red, WCSS-RollTemplates.css).
    getCheckOutcome() {
        let outcomes = this.defenseResults.map(result => result.passed ?
            `<span class="sheet-wuxPassed">passed</span>` : `<span class="sheet-wuxFailed">failed</span>`);
        if (outcomes.every(outcome => outcome == outcomes[0])) {
            return outcomes[0];
        }
        return this.defenseResults.map((result, i) => `${outcomes[i]} ${result.label}`).join(", ");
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
            case "EN":
                this.addEnergyEffect(techniqueEffect, attrGetters, attrSetters);
                this.addMessage(techDisplayData.formatEffect(techniqueEffect));
                break;
            case "Favor":
            case "Vitality":
            case "Surge":
            case "Impatience":
                this.addResourceEffect(techniqueEffect, attrGetters, attrSetters);
                break;
            case "Request":
                this.addRequestCheck(techniqueEffect, attrGetters);
                break;
            case "Status":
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
                burstEffect.formula.setMultipliers(burstDamageRank);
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

    // Status.json: "The next time you deal hp damage with an attack you add 3 + Character Rank to
    // the damage." Only the first HP damage roll of a technique gets it - the status removal is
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
        roll.addModToRoll(attrGetters.sender.parseInt(WuxDef.GetVariable("CR")) + 3, "Empowered");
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

    addRequestCheck(techniqueEffect, attrGetters) {
        let roll = this.calculateFormula(techniqueEffect, attrGetters.sender);
        if (techniqueEffect.formula.hasWorker(WuxDef.GetVariable("TargetFavor"))) {
            let favorValue = this.targetTokenEffect.tokenTargetData.getFavor();
            let favorMax = this.targetTokenEffect.tokenTargetData.getMaxFavor();
            roll.addModToRoll(Math.min(favorValue, favorMax), "Favor");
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
        
        let message = `Request Check: ${Format.ShowTooltip(roll.total, roll.message)}`;
        this.addMessage(message);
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
        let source = techDisplayData.getFormulaSource(techniqueEffect);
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
        let dVal = parseInt(techniqueEffect.dVal);
        dVal = isNaN(dVal) ? 0 : dVal;
        let dType = parseInt(techniqueEffect.dType);
        dType = isNaN(dType) ? 0 : dType;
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

        this.addMessage(`${this.senderTokenTargetData.displayName} creates ${this.structureName}` +
            ` (HP ${this.hp}${this.armor > 0 ? `, Armor ${this.armor}` : ""}).`);
        WuxMessage.Send(this.getMessageObject());
    }
}

on("ready", function () {
    'use strict';

    WuxConflictManager.CheckInstall();
    WuxTechniqueResolver.CheckInstall();
});

