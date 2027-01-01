var WuxWorkerGeneral = WuxWorkerGeneral || (function () {
    'use strict';

    var
        // A Dantian was opened or closed on the sheet: closes any that are open above a closed one.
        settleHarmony = function () {
            let attributeHandler = new WorkerAttributeHandler();
            let variables = WuxHarmony.GetVariables();
            attributeHandler.addMod(variables);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let values = variables.map(variable => attrHandler.parseString(variable));
                let level = WuxHarmony.GetLevel(values);
                variables.forEach(function (variable, index) {
                    if (index >= level && WuxHarmony.IsOpen(values[index])) {
                        attrHandler.addUpdate(variable, "0");
                    }
                });
            });
            attributeHandler.run();
        },

        // How Regen Value, max HP and max Will compare with the average job at this Character Rank
        // (the colour they show in). Call rateHealthMods first. The averages follow the stats'
        // formulas and the role boosts to them (data/), so they change together.
        rateHealthMods = function (attributeHandler) {
            attributeHandler.addMod([WuxDef.GetVariable("CR"), WuxDef.GetVariable("Cmb_HV"),
                WuxDef.GetVariable("HP", WuxDef._max), WuxDef.GetVariable("WILL", WuxDef._max)]);
        },
        rateHealth = function (attrHandler) {
            let ranks = 1 + attrHandler.parseInt(WuxDef.GetVariable("CR"));
            let rate = function (definition, valueVar, average, aboveThreshold, greatThreshold) {
                let evaluation = Format.EvaluateAgainstAverage(attrHandler.parseInt(valueVar),
                    average * ranks, true, aboveThreshold * ranks, greatThreshold * ranks);
                attrHandler.addUpdate(definition.getVariable(WuxDef._evaluation), Format.EvaluationToAttrValue(evaluation));
            };
            let regenDef = WuxDef.Get("Cmb_HV");
            let hpDef = WuxDef.Get("HP");
            let willDef = WuxDef.Get("WILL");
            rate(regenDef, regenDef.getVariable(), 36, 4, 10);
            rate(hpDef, hpDef.getVariable(WuxDef._max), 72, 8, 14);
            rate(willDef, willDef.getVariable(WuxDef._max), 34, 5, 8);
        },
        // Works out maximum Will again without refilling it. Current Will only drops if it would
        // be over the new maximum.
        refreshMaxWill = function (attributeHandler) {
            let willDef = WuxDef.Get("WILL");
            rateHealthMods(attributeHandler);
            attributeHandler.addFormulaMods(willDef);
            attributeHandler.addMod(willDef.getVariable());
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let max = willDef.formula.getValue(attrHandler);
                attrHandler.addUpdate(willDef.getVariable(WuxDef._max), max);
                if (attrHandler.parseInt(willDef.getVariable()) > max) {
                    attrHandler.addUpdate(willDef.getVariable(), max);
                }
                rateHealth(attrHandler);
            });
        },
        // keepHp: a job change leaves current HP as it is and only works out its maximum
        // again. Every other caller refills HP along with the other resources.
        updateStats = function (attributeHandler, combatDetailsHandler, keepHp) {
            Debug.Log("Update General Stats");
            let formulaDefinitions = WuxDef.Filter(new DatabaseFilterData("formulaMods", "CR"));
            
            let newFilter = WuxDef.Filter(new DatabaseFilterData("formulaMods", "Level"));
            formulaDefinitions = formulaDefinitions.concat(newFilter);
            
            newFilter = WuxDef.Filter(new DatabaseFilterData("group", "General"));
            formulaDefinitions = formulaDefinitions.concat(newFilter);
            
            newFilter = WuxDef.Filter(new DatabaseFilterData("group", "Combat"));
            formulaDefinitions = formulaDefinitions.concat(newFilter);
            
            newFilter = WuxDef.Filter(new DatabaseFilterData("group", "Social"));
            formulaDefinitions = formulaDefinitions.concat(newFilter);

            let healValueVar = WuxDef.GetVariable("Cmb_HV");
            let mvSpeedVar = WuxDef.GetVariable("Cmb_Mv");
            let mvDashVar = WuxDef.GetVariable("Cmb_MvDash");
            let surgeDef = WuxDef.Get("Surge");
            let vitalityDef = WuxDef.Get("Cmb_Vitality");
            let hpDef = WuxDef.Get("HP");
            let startQiDef = WuxDef.Get("StartQi");
            let cmbMvDef = WuxDef.Get("Cmb_Mv");
            let cmbMvDashDef = WuxDef.Get("Cmb_MvDash");
            let crVar = WuxDef.GetVariable("CR");
            rateHealthMods(attributeHandler);
            attributeHandler.addMod([healValueVar, mvSpeedVar, mvDashVar, crVar, hpDef.getVariable(),
                surgeDef.getVariable(), surgeDef.getVariable(WuxDef._max),
                vitalityDef.getVariable(), vitalityDef.getVariable(WuxDef._max)]);

            for (let i = 0; i < formulaDefinitions.length; i++) {
                attributeHandler.addFormulaMods(formulaDefinitions[i]);
            }
            EdgeState.addMods(attributeHandler);

            let perkDefName = WuxDef.Get("Perk").name;
            // Build-point-pool definitions (Skill/Job/Knowledge/Attribute/Perk/Technique)
            // all have formulas referencing CR (e.g. Technique's is "2;CR:_max"),
            // so they match the formulaMods=CR filter above and
            // land in formulaDefinitions alongside true stat fields like HP/Qi. Their
            // base slot isn't a plain formula output though - it's "remaining points"
            // (max minus spent), maintained separately by each definition's own
            // WuxWorkerBuild.updatePoints()/setPointsMax() (see refreshStats in
            // Worker-Jobs.js/Worker-Styles.js/etc). Blindly overwriting it here with the
            // raw formula result (which computes the MAX, not the remainder) reset it to
            // "full" every time this ran - confirmed via diagnostic logging, this is what
            // was resetting the Style Points display after a job change (refreshStatEvaluations,
            // Worker-Jobs.js, calls this on every job equip). The existing perkDefName check
            // only ever excluded individual perks (whose own group is "Perk"), not this
            // whole class of definition, so it's extended here to name-match all of them.
            let buildPointPoolNames = ["Skill", "Job", "Knowledge", "Attribute", "Perk", "Technique"];
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                // A sheet that never stored HP still gets its full amount.
                let hpStays = keepHp && attrHandler.parseString(hpDef.getVariable()) !== "";
                for (let i = 0; i < formulaDefinitions.length; i++) {
                    if (formulaDefinitions[i].group === perkDefName) { continue; }
                    if (buildPointPoolNames.includes(formulaDefinitions[i].name)) { continue; }
                    // Plain player-set fields with no formula at all (e.g. Soc_Personality/
                    // Soc_Motivation - selects the player picks once, not computed stats)
                    // still match the formulaMods=CR/Level or group=General/Combat/Social
                    // filters above if they merely happen to live in one of those groups.
                    // formula.getValue() on an empty formula returns 0, so leaving them in
                    // this loop silently reset every such field back to blank on every
                    // recompute (Level/Job/Attribute change, etc) - same class of bug as
                    // the buildPointPoolNames case above, just for fields with no formula
                    // at all rather than the wrong kind of formula.
                    if (!formulaDefinitions[i].formula.hasFormula()) { continue; }
                    if (formulaDefinitions[i].isResource) {
                        if (!(hpStays && formulaDefinitions[i].name === hpDef.name)) {
                            attrHandler.addUpdate(formulaDefinitions[i].getVariable(), formulaDefinitions[i].formula.getValue(attrHandler));
                        }
                        attrHandler.addUpdate(formulaDefinitions[i].getVariable(WuxDef._max), formulaDefinitions[i].formula.getValue(attrHandler));
                    } else {
                        attrHandler.addUpdate(formulaDefinitions[i].getVariable(), formulaDefinitions[i].formula.getValue(attrHandler));
                    }
                }

                EdgeState.updateStats(attrHandler);

                // Starting Qi: average 5, above/below at a difference of 1, great at 2.
                let startQiValue = attrHandler.parseInt(startQiDef.getVariable());
                let startQiEvaluation = Format.EvaluateAgainstAverage(startQiValue, 5, true, 1, 2);
                attrHandler.addUpdate(startQiDef.getVariable(WuxDef._evaluation), Format.EvaluationToAttrValue(startQiEvaluation));

                // Base Speed: average 4, above/below at a difference of 1, great at more than 3 (4).
                let mvSpeedValue = attrHandler.parseInt(mvSpeedVar);
                let mvSpeedEvaluation = Format.EvaluateAgainstAverage(mvSpeedValue, 4, true, 1, 4);
                attrHandler.addUpdate(cmbMvDef.getVariable(WuxDef._evaluation), Format.EvaluationToAttrValue(mvSpeedEvaluation));

                // Dash Speed: same thresholds as Base Speed, average 2.
                attrHandler.addUpdate(cmbMvDashDef.getVariable(WuxDef._evaluation),
                    Format.EvaluationToAttrValue(Format.EvaluateAgainstAverage(attrHandler.parseInt(mvDashVar), 2, true, 1, 4)));

                rateHealth(attrHandler);

                // Surge: average 3, above/below at a difference of 1, great at 2.
                let surgeValue = attrHandler.parseInt(surgeDef.getVariable());
                let surgeEvaluation = Format.EvaluateAgainstAverage(surgeValue, 3, true, 1, 2);
                attrHandler.addUpdate(surgeDef.getVariable(WuxDef._evaluation), Format.EvaluationToAttrValue(surgeEvaluation));

                // Vitality: average 0, above/below at a difference of 1, great at 2.
                let vitalityValue = attrHandler.parseInt(vitalityDef.getVariable());
                let vitalityEvaluation = Format.EvaluateAgainstAverage(vitalityValue, 0, true, 1, 2);
                attrHandler.addUpdate(vitalityDef.getVariable(WuxDef._evaluation), Format.EvaluationToAttrValue(vitalityEvaluation));

                if (combatDetailsHandler != undefined) {
                    combatDetailsHandler.onUpdateHealValue(attrHandler, attrHandler.parseInt(healValueVar));
                    combatDetailsHandler.onUpdateMoveSpeedValue(attrHandler, attrHandler.parseInt(mvSpeedVar));
                    combatDetailsHandler.onUpdateDashSpeedValue(attrHandler, attrHandler.parseInt(mvDashVar));
                    combatDetailsHandler.onUpdateSurges(attrHandler, attrHandler.parseInt(surgeDef.getVariable()));
                    combatDetailsHandler.onUpdateMaxSurges(attrHandler, attrHandler.parseInt(surgeDef.getVariable(WuxDef._max)));
                    combatDetailsHandler.onUpdateVitality(attrHandler, attrHandler.parseInt(vitalityDef.getVariable()));
                    combatDetailsHandler.onUpdateMaxVitality(attrHandler, attrHandler.parseInt(vitalityDef.getVariable(WuxDef._max)));
                }
            });
        },
        updateDisplayName = function (eventinfo) {
            let attributeHandler = new WorkerAttributeHandler();
            let combatDetailsHandler = new CombatDetailsHandler(attributeHandler);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                combatDetailsHandler.onUpdateDisplayName(attrHandler, eventinfo.newValue);
            });
            attributeHandler.run();
        },
        updateCharacterSheetName = function (eventinfo) {
            let attributeHandler = new WorkerAttributeHandler();
            let combatDetailsHandler = new CombatDetailsHandler(attributeHandler);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let spacesLessName = eventinfo.newValue.replace(/\s+/g, '');
                attrHandler.addUpdate("character_name", spacesLessName);
                attrHandler.addUpdate(WuxDef.GetVariable("CharSheetName"), spacesLessName);
                attrHandler.addUpdate(WuxDef.GetVariable("SheetName"), spacesLessName);
                attrHandler.addUpdate(WuxDef.GetVariable("DisplayName"), eventinfo.newValue);
                combatDetailsHandler.onUpdateDisplayName(attrHandler, eventinfo.newValue);
            });
            attributeHandler.run();
        },
        updateSheetName = function (eventinfo) {
            let attributeHandler = new WorkerAttributeHandler();

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let spacesLessName = eventinfo.newValue.replace(/\s+/g, '');
                attrHandler.addUpdate("character_name", spacesLessName);
                attrHandler.addUpdate(WuxDef.GetVariable("SheetName"), spacesLessName);
            });
            attributeHandler.run();
        },
        updatePersonalityDescription = function (eventinfo) {
            let attributeHandler = new WorkerAttributeHandler();

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let description = eventinfo.newValue === "0" ? "" : WuxDef.Get(eventinfo.newValue).descriptions[0];
                attrHandler.addUpdate(WuxDef.GetVariable("Soc_Personality", WuxDef._db), description);
            });
            attributeHandler.run();
        },
        updateMotivationDescription = function (eventinfo) {
            let attributeHandler = new WorkerAttributeHandler();

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let description = eventinfo.newValue === "0" ? "" : WuxDef.Get(eventinfo.newValue).descriptions[0];
                attrHandler.addUpdate(WuxDef.GetVariable("Soc_Motivation", WuxDef._db), description);
            });
            attributeHandler.run();
        },
        // An option in an influence's popup (printInfluencePopupOverlay, WuxGS-MainSheet.js):
        // sets the personality or motivation with its description ("_picknone" clears it)
        // and closes the popup.
        pickInfluence = function (eventinfo, selectName, groupName) {
            let source = (eventinfo.sourceAttribute || "").toLowerCase();
            let selectDef = WuxDef.Get(selectName);
            let picked = WuxDef.Filter([new DatabaseFilterData("group", groupName)])
                .find(option => selectDef.getVariable(`_pick${option.title.toLowerCase()}`) === source);
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addUpdate(selectDef.getVariable(), picked == undefined ? "0" : picked.name);
            attributeHandler.addUpdate(selectDef.getVariable(WuxDef._db), picked == undefined ? "" : picked.descriptions[0]);
            attributeHandler.addUpdate(selectDef.getVariable("_choose"), "0");
            attributeHandler.run();
        },
        // Class Data's spirit buttons (Affinity's _pick<name>, spiritPicks in
        // WuxGS-Base.js): sets Affinity, then does what a change to it does (worker
        // writes are silent, so its listener won't run).
        pickSpirit = function (eventinfo) {
            // Closes the spirit dropdown (swapRow, WuxGS-Base.js).
            setAttrs({ [WuxDef.GetVariable("Title_ClassData", "dropspirit")]: "0" }, { silent: true });
            let source = (eventinfo.sourceAttribute || "").toLowerCase();
            let affinityDef = WuxDef.Get("Affinity");
            let picked = [WuxDef.Get("Unaspected")].concat(WuxDef.Filter([new DatabaseFilterData("group", "AffinityType")]))
                .find(def => affinityDef.getVariable(`_pick${def.getTitle().replace(/ Affinity$/, "").toLowerCase()}`) === source);
            if (picked == undefined) {
                return;
            }
            updatePrimaryAffinity({ newValue: picked.variable }, affinityDef.getVariable());
        },

        // affinityVariable (optional): also writes this new value to it (pickSpirit).
        updatePrimaryAffinity = function (eventinfo, affinityVariable) {
            let attributeHandler = new WorkerAttributeHandler();
            if (affinityVariable != undefined) {
                attributeHandler.addUpdate(affinityVariable, eventinfo.newValue);
            }
            WuxWorkerActions.UpdateAllActionsFromMenu(attributeHandler);

            // Opening the matching Magic filter category (and Special Magic, which always
            // opens alongside any elemental affinity) on the Actions page.
            let affinityMagicAutoFilterCategories = {
                Wood: "AutoFilter_WoodMagic",
                Fire: "AutoFilter_FireMagic",
                Earth: "AutoFilter_EarthMagic",
                Metal: "AutoFilter_MetalMagic",
                Water: "AutoFilter_WaterMagic"
            };
            let affinity = eventinfo.newValue;
            if (affinity != undefined && affinity !== "") {
                attributeHandler.addUpdate(WuxDef.Get("AutoFilter_SpecialMagic").getVariable(WuxDef._expand), "1");
                if (affinityMagicAutoFilterCategories.hasOwnProperty(affinity)) {
                    attributeHandler.addUpdate(WuxDef.Get(affinityMagicAutoFilterCategories[affinity]).getVariable(WuxDef._expand), "1");
                }
            }

            attributeHandler.run();
        },
        getTitleFromDefinitionName = function (name) {
            if (name == undefined || name === "" || name === "0") {
                return "";
            }
            return WuxDef.Get(name).title;
        },
        getDefinitionNameFromTitle = function (groupName, title) {
            if (title == undefined || title === "") {
                return "0";
            }
            let match = WuxDef.Filter([new DatabaseFilterData("group", groupName)]).find(definition => definition.title === title);
            return match != undefined ? match.name : "0";
        },
        generateCharacter = function () {
            let attributeHandler = new WorkerAttributeHandler();
            // Ad hoc modifier suffix on an already-registered definition (same trick as
            // the "_lock" fields above) - no new definition needed. Flags this whole
            // batch as sheet-worker-driven so listenerLockGeneratorFieldOnEdit
            // (WuxGS-Backend.js) can tell it apart from a genuine player edit and skip
            // locking. eventinfo.sourceType alone wasn't reliable enough under rapid,
            // overlapping Generate Character clicks (confirmed - repeated fast presses
            // eventually locked every field); this is a second, deterministic check.
            // Cleared in a separate finishCallback pass (not written here directly), so
            // it stays "on" through every one of this batch's own change-listener
            // firings - not just the first field's - rather than being cleared before
            // the later ones get a chance to check it.
            let isGeneratingVar = WuxDef.GetVariable("Note_GenerateCharacter", "_active");
            let nameVar = WuxDef.GetVariable("Note_GenName");
            let nameLockVar = WuxDef.GetVariable("Note_GenName", "_lock");
            let fullNameVar = WuxDef.GetVariable("Note_GenFullName");
            let fullNameLockVar = WuxDef.GetVariable("Note_GenFullName", "_lock");
            let genderVar = WuxDef.GetVariable("Note_GenGender");
            let genderLockVar = WuxDef.GetVariable("Note_GenGender", "_lock");
            let homeRegionVar = WuxDef.GetVariable("Note_GenHomeRegion");
            let homeRegionLockVar = WuxDef.GetVariable("Note_GenHomeRegion", "_lock");
            let personalityVar = WuxDef.GetVariable("Note_GenPersonality");
            let personalityLockVar = WuxDef.GetVariable("Note_GenPersonality", "_lock");
            let motivationVar = WuxDef.GetVariable("Note_GenMotivation");
            let motivationLockVar = WuxDef.GetVariable("Note_GenMotivation", "_lock");
            attributeHandler.addMod([
                nameVar, nameLockVar, fullNameVar, fullNameLockVar, genderVar, genderLockVar,
                homeRegionVar, homeRegionLockVar, personalityVar, personalityLockVar, motivationVar, motivationLockVar
            ]);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let generator = new WuxingHumanCharacterGenerator();
                // Each field's own lock toggle (WuxSheetMain.LockToggle, a plain checkbox -
                // Roll20 sends "on" for a checked checkbox with no explicit value=, same
                // convention Gear_AutoEquipItems etc. already rely on) decides whether this
                // preserves the field's current draft value or always proposes a fresh one.
                // WuxingHumanCharacterGenerator.generateCharacter()/generateName() only
                // randomize a field when it's still blank, so leaving it blank here
                // (unlocked) forces a fresh value, while seeding it from the CURRENT DRAFT
                // (locked) preserves it unchanged. This replaces the old behavior of
                // seeding from the real character attribute instead, whose "locked" state
                // was just whatever that attribute's blank/non-blank status happened to be
                // - not something the player could toggle independently of it.
                let isLocked = lockVar => attrHandler.parseString(lockVar) === "on";
                if (isLocked(nameLockVar)) {
                    generator.character.firstName = attrHandler.parseString(nameVar);
                }
                if (isLocked(fullNameLockVar)) {
                    generator.character.fullName = attrHandler.parseString(fullNameVar);
                }
                if (isLocked(genderLockVar)) {
                    generator.character.gender = attrHandler.parseString(genderVar);
                }
                if (isLocked(homeRegionLockVar)) {
                    generator.character.homeRegion = attrHandler.parseString(homeRegionVar);
                }
                if (isLocked(personalityLockVar)) {
                    generator.character.personality = getTitleFromDefinitionName(attrHandler.parseString(personalityVar));
                }
                if (isLocked(motivationLockVar)) {
                    generator.character.motivation = getTitleFromDefinitionName(attrHandler.parseString(motivationVar));
                }

                // ancestry is intentionally never set here (background generator no
                // longer proposes a race at all - it was setting it incorrectly).
                // generateCharacter() still generates one internally off homeRegion
                // when ancestry is blank (WAPI-Database.js), but that value is simply
                // never read back out or written anywhere below.
                generator.generateCharacter();

                // Note_GenFullName now holds just the family/last name (Title_FamilyName
                // in the UI), not the generator class's own combined "First Last" string -
                // WuxWorkerGeneral.UseGeneration joins Note_GenName + this to build the
                // real FullName instead. The class always builds fullName as
                // "{firstName} {familyName...}" (generateName, WAPI-Database.js - the
                // Aridsha double-barrel case included), so stripping the known
                // "{firstName} " prefix recovers just the family portion regardless of
                // which fields were locked/regenerated this pass.
                let firstNamePrefix = `${generator.character.firstName} `;
                let familyNameOnly = generator.character.fullName.startsWith(firstNamePrefix)
                    ? generator.character.fullName.slice(firstNamePrefix.length)
                    : generator.character.fullName;
                attrHandler.addUpdate(WuxDef.GetVariable("Note_GenName"), generator.character.firstName);
                attrHandler.addUpdate(WuxDef.GetVariable("Note_GenFullName"), familyNameOnly);
                attrHandler.addUpdate(WuxDef.GetVariable("Note_GenGender"), generator.character.gender);
                attrHandler.addUpdate(WuxDef.GetVariable("Note_GenHomeRegion"), generator.character.homeRegion);

                // Note_GenPersonality/Note_GenMotivation are dropdowns bound by definition
                // name (BuildInfluenceTypeSelect, same as Soc_Personality/Soc_Motivation's
                // own selects), but the generator class itself always works in
                // human-readable titles (see WAPI-Target.js's own use of it for NPC
                // generation) - convert before writing so the dropdown pre-selects the
                // generated option, and populate its description field the same way
                // useGeneration does below for the real attribute.
                let generatedPersonalityName = getDefinitionNameFromTitle("PersonalityType", generator.character.personality);
                let generatedMotivationName = getDefinitionNameFromTitle("MotivationType", generator.character.motivation);
                attrHandler.addUpdate(WuxDef.GetVariable("Note_GenPersonality"), generatedPersonalityName);
                attrHandler.addUpdate(WuxDef.GetVariable("Note_GenMotivation"), generatedMotivationName);
                attrHandler.addUpdate(WuxDef.GetVariable("Note_GenPersonality", WuxDef._db),
                    generatedPersonalityName === "0" ? "" : WuxDef.Get(generatedPersonalityName).descriptions[0]);
                attrHandler.addUpdate(WuxDef.GetVariable("Note_GenMotivation", WuxDef._db),
                    generatedMotivationName === "0" ? "" : WuxDef.Get(generatedMotivationName).descriptions[0]);

                attrHandler.addUpdate(isGeneratingVar, "1");
            });
            attributeHandler.addFinishCallback(function () {
                let clearHandler = new WorkerAttributeHandler();
                clearHandler.addUpdate(isGeneratingVar, "0");
                clearHandler.run();
            });
            attributeHandler.run();

        },
        useGeneration = function () {
            let attributeHandler = new WorkerAttributeHandler();
            let nameVar = WuxDef.GetVariable("Note_GenName");
            let fullNameVar = WuxDef.GetVariable("Note_GenFullName");
            let genderVar = WuxDef.GetVariable("Note_GenGender");
            let homeRegionVar = WuxDef.GetVariable("Note_GenHomeRegion");
            let personalityVar = WuxDef.GetVariable("Note_GenPersonality");
            let motivationVar = WuxDef.GetVariable("Note_GenMotivation");
            attributeHandler.addMod([nameVar, fullNameVar, genderVar, homeRegionVar, personalityVar, motivationVar]);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let firstName = attrHandler.parseString(nameVar);
                let familyName = attrHandler.parseString(fullNameVar);
                attrHandler.addUpdate("character_name", firstName);
                // CharacterBackgroundBuilder (the generator's own host) is used from both
                // the Origin page (backgroundBasics' sheetNameField shows CharSheetName,
                // gated on Page=="OriginData") and the Character/Details page (shows
                // SheetName, gated on Page=="CharacterData") - only one is visible at a
                // time depending on where this ran from, so both need setting or whichever
                // one is currently on screen silently never updates.
                attrHandler.addUpdate(WuxDef.GetVariable("CharSheetName"), firstName);
                attrHandler.addUpdate(WuxDef.GetVariable("SheetName"), firstName);
                attrHandler.addUpdate(WuxDef.GetVariable("DisplayName"), firstName);
                // Note_GenFullName (Title_FamilyName in the UI) is just the last name now,
                // not a full "First Last" string - build the real FullName from both
                // fields instead of copying this one directly.
                attrHandler.addUpdate(WuxDef.GetVariable("FullName"),
                    familyName === "" ? firstName : `${firstName} ${familyName}`);
                attrHandler.addUpdate(WuxDef.GetVariable("Gender"), attrHandler.parseString(genderVar));
                attrHandler.addUpdate(WuxDef.GetVariable("HomeRegion"), attrHandler.parseString(homeRegionVar));

                // Note_GenPersonality/Note_GenMotivation are already definition names
                // (the dropdown's own option values), same as Soc_Personality/
                // Soc_Motivation - no title->name conversion needed anymore.
                let personalityName = attrHandler.parseString(personalityVar);
                let motivationName = attrHandler.parseString(motivationVar);
                attrHandler.addUpdate(WuxDef.GetVariable("Soc_Personality"), personalityName);
                attrHandler.addUpdate(WuxDef.GetVariable("Soc_Motivation"), motivationName);
                attrHandler.addUpdate(WuxDef.GetVariable("Soc_Personality", WuxDef._db), personalityName === "0" ? "" : WuxDef.Get(personalityName).descriptions[0]);
                attrHandler.addUpdate(WuxDef.GetVariable("Soc_Motivation", WuxDef._db), motivationName === "0" ? "" : WuxDef.Get(motivationName).descriptions[0]);
            });
            attributeHandler.run();
        },
        // Still bound to Note_ClearBackground (its title changed to "Unlock All Fields"
        // in the sheet's own source data, but the definition's own name/attribute
        // didn't) - sets every Background Generator field's own "_lock" checkbox back
        // to its unchecked/unlocked state ("0", not "on" - see WuxSheetMain.LockToggle),
        // so the next Generate Character is free to propose a fresh value for all of
        // them again.
        unlockAllFields = function () {
            let attributeHandler = new WorkerAttributeHandler();
            let lockVars = ["Note_GenName", "Note_GenFullName", "Note_GenGender",
                "Note_GenHomeRegion", "Note_GenPersonality", "Note_GenMotivation"]
                .map(name => WuxDef.GetVariable(name, "_lock"));
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                lockVars.forEach(lockVar => attrHandler.addUpdate(lockVar, "0"));
            });
            attributeHandler.run();
        },
        backgroundExportFields = [
            "Title_IsPlayer", "CharSheetName", "SheetName", "DisplayName", "FullName", "Ancestry", "Ethnicity",
            "AffinityAspect", "QuickDescription", "Title", "Age", "Gender", "HomeRegion", "Backstory",
            "Level", "Potency", "Jin",
            "Note_GenName", "Note_GenFullName", "Note_GenGender", "Note_GenHomeRegion",
            "Note_GenPersonality", "Note_GenMotivation"
        ],

        // Temporary bulk-data tool: snapshots this character's background/origin fields,
        // core Attribute scores, selected Skills, and each Outfit's already-computed emote
        // JSON into the (otherwise unused) base Backstory attribute, so it can be
        // copied out and pasted into another character's Backstory field to bulk-
        // apply the same data (see importBackgroundData).
        exportBackgroundData = function () {
            let attributeHandler = new WorkerAttributeHandler();

            let backgroundVars = backgroundExportFields.map(name => WuxDef.GetVariable(name));
            let crMaxVar = WuxDef.GetVariable("CR", WuxDef._max);
            attributeHandler.addMod(backgroundVars);
            attributeHandler.addMod(crMaxVar);

            let attributeDefinitions = WuxDef.Filter(new DatabaseFilterData("group", "Attribute"));
            attributeHandler.addMod(attributeDefinitions.map(definition => definition.getVariable()));

            let skillDefinitions = WuxDef.Filter(new DatabaseFilterData("group", "Skill"));
            for (let skillDefinition of skillDefinitions) {
                attributeHandler.addMod([skillDefinition.getVariable(WuxDef._rank), skillDefinition.getVariable(WuxDef._expertise)]);
            }

            let outfitEmotesVar = WuxDef.GetVariable("Chat_OutfitEmotes", WuxDef._true);
            attributeHandler.addRepeatingSection("RepeatingOutfits");
            let outfitRepeater = attributeHandler.getRepeatingSection("RepeatingOutfits");
            outfitRepeater.addFieldNames([outfitEmotesVar]);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                // Without a Full Name, an exported snapshot pasted into another
                // character would be indistinguishable from that character's own
                // (never-exported) blank state - skip the export entirely rather
                // than write a Backstory payload that looks like a real snapshot.
                if (attrHandler.parseString(WuxDef.GetVariable("FullName")) === "") {
                    return;
                }

                let backgroundData = {};
                for (let i = 0; i < backgroundExportFields.length; i++) {
                    backgroundData[backgroundExportFields[i]] = attrHandler.parseString(backgroundVars[i]);
                }
                backgroundData["CR_max"] = attrHandler.parseString(crMaxVar);

                let attributeData = {};
                for (let definition of attributeDefinitions) {
                    attributeData[definition.name] = attrHandler.parseString(definition.getVariable());
                }

                let skillData = [];
                for (let skillDefinition of skillDefinitions) {
                    if (attrHandler.parseString(skillDefinition.getVariable(WuxDef._rank)) === "on") {
                        skillData.push({
                            name: skillDefinition.name,
                            expertise: attrHandler.parseString(skillDefinition.getVariable(WuxDef._expertise)) === "on"
                        });
                    }
                }

                let outfitData = [];
                outfitRepeater.iterate(function (id) {
                    let raw = attrHandler.parseString(outfitRepeater.getFieldName(id, outfitEmotesVar));
                    if (raw !== "") {
                        try { outfitData.push(JSON.parse(raw)); } catch (e) { /* skip malformed row */ }
                    }
                });

                let exportData = {
                    background: backgroundData,
                    attributes: attributeData,
                    skills: skillData,
                    outfits: outfitData
                };
                attrHandler.addUpdate(WuxDef.GetVariable("Backstory"), JSON.stringify(exportData));
            });

            attributeHandler.run();
        },

        // Fires when Backstory is set by hand (e.g. pasting a snapshot copied from
        // exportBackgroundData on another character). Silent worker writes never trigger
        // this listener, so it only reacts to a genuine manual paste, not the export itself.
        importBackgroundData = async function (eventinfo) {
            let importData;
            try {
                importData = JSON.parse(eventinfo.newValue);
            } catch (e) {
                return;
            }
            if (importData == null || typeof importData !== "object") {
                return;
            }

            let attributeHandler = new WorkerAttributeHandler();

            if (importData.background != undefined) {
                for (let key of backgroundExportFields) {
                    if (importData.background[key] != undefined) {
                        attributeHandler.addUpdate(WuxDef.GetVariable(key), importData.background[key]);
                    }
                }
                if (importData.background["CR_max"] != undefined) {
                    attributeHandler.addUpdate(WuxDef.GetVariable("CR", WuxDef._max), importData.background["CR_max"]);
                }
            }

            // Besides writing the raw scores/ranks directly (below), also fold the same
            // changes into the Attribute/Skill build workers' own draft bookkeeping, the
            // same way changeWorkerAttribute() would per-field on a normal edit - otherwise
            // their "points spent vs max" tracking goes stale against the imported values.
            let attributeWorker = new WuxAttributeWorkerBuild();
            let skillWorker = new WuxSkillWorkerBuild();
            attributeHandler.addMod(attributeWorker.getLimitMods());
            attributeHandler.addMod([attributeWorker.attrMax, attributeWorker.attrBuildDraft,
                skillWorker.attrMax, skillWorker.attrBuildDraft]);

            if (importData.attributes != undefined) {
                for (let key of Object.keys(importData.attributes)) {
                    let definition = WuxDef.Get(key);
                    if (definition != undefined) {
                        attributeHandler.addUpdate(definition.getVariable(), importData.attributes[key]);
                    }
                }
            }

            if (Array.isArray(importData.skills)) {
                let skillDefinitions = WuxDef.Filter(new DatabaseFilterData("group", "Skill"));
                for (let skillDefinition of skillDefinitions) {
                    attributeHandler.addUpdate(skillDefinition.getVariable(WuxDef._rank), "0");
                    attributeHandler.addUpdate(skillDefinition.getVariable(WuxDef._expertise), "0");
                }
                for (let skillEntry of importData.skills) {
                    let skillDefinition = WuxDef.Get(skillEntry.name);
                    if (skillDefinition != undefined) {
                        attributeHandler.addUpdate(skillDefinition.getVariable(WuxDef._rank), "on");
                        if (skillEntry.expertise) {
                            attributeHandler.addUpdate(skillDefinition.getVariable(WuxDef._expertise), "on");
                        }
                    }
                }
            }

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                if (importData.attributes != undefined) {
                    attributeWorker.setBuildStatsDraft(attrHandler);
                    for (let key of Object.keys(importData.attributes)) {
                        let definition = WuxDef.Get(key);
                        if (definition != undefined) {
                            attributeWorker.addBuildStat(attrHandler, definition.getVariable(), importData.attributes[key]);
                        }
                    }
                    attrHandler.addUpdate(attributeWorker.attrBuildDraft, JSON.stringify(attributeWorker.buildStats));
                    attributeWorker.updatePoints(attrHandler);
                }

                if (Array.isArray(importData.skills)) {
                    let skillDefinitions = WuxDef.Filter(new DatabaseFilterData("group", "Skill"));
                    skillWorker.setBuildStatsDraft(attrHandler);
                    for (let skillDefinition of skillDefinitions) {
                        skillWorker.addBuildStat(attrHandler, skillDefinition.getVariable(WuxDef._rank), "0");
                        skillWorker.addBuildStat(attrHandler, skillDefinition.getVariable(WuxDef._expertise), "0");
                    }
                    for (let skillEntry of importData.skills) {
                        let skillDefinition = WuxDef.Get(skillEntry.name);
                        if (skillDefinition != undefined) {
                            skillWorker.addBuildStat(attrHandler, skillDefinition.getVariable(WuxDef._rank), "on");
                            if (skillEntry.expertise) {
                                skillWorker.addBuildStat(attrHandler, skillDefinition.getVariable(WuxDef._expertise), "on");
                            }
                        }
                    }
                    attrHandler.addUpdate(skillWorker.attrBuildDraft, JSON.stringify(skillWorker.buildStats));
                    skillWorker.updatePoints(attrHandler);
                }
            });

            let firstImportedOutfitId;
            let firstImportedOutfitEmotes;
            if (Array.isArray(importData.outfits)) {
                let outfitRepeater = new WorkerRepeatingSectionHandler("RepeatingOutfits");
                for (let outfitEmotes of importData.outfits) {
                    let rowId = outfitRepeater.generateRowId();
                    if (firstImportedOutfitId == undefined) {
                        firstImportedOutfitId = rowId;
                        firstImportedOutfitEmotes = outfitEmotes;
                    }
                    attributeHandler.addUpdate(outfitRepeater.getFieldName(rowId, WuxDef.GetVariable("Chat_OutfitName")), outfitEmotes.name || "");
                    attributeHandler.addUpdate(outfitRepeater.getFieldName(rowId, WuxDef.GetVariable("Chat_OutfitEmotes")), JSON.stringify(outfitEmotes));
                    attributeHandler.addUpdate(outfitRepeater.getFieldName(rowId, WuxDef.GetVariable("Chat_OutfitEmotes", WuxDef._true)), JSON.stringify(outfitEmotes));
                }
            }

            WuxWorkerSkills.UpdateStats(attributeHandler);
            WuxWorkerAttributes.UpdateStats(attributeHandler);
            await attributeHandler.run();

            // Level and Affinity each have their own derived side effects (CR/Training
            // draft, combat details, magic auto-filters) that a plain attribute write
            // wouldn't trigger - run their direct variants now that the base import above
            // has landed, then refresh the action list once everything has settled.
            if (importData.background != undefined) {
                if (importData.background["Level"] != undefined) {
                    await WuxWorkerAdvancement.SetLevelDirect(importData.background["Level"]);
                }
                if (importData.background["AffinityAspect"] != undefined) {
                    WuxWorkerCharacterCreation.SetAffinityValueDirect(importData.background["AffinityAspect"]);
                }
            }
            if (firstImportedOutfitId != undefined) {
                // Use the outfit data already in hand rather than SelectOutfitDirect,
                // which would re-read it back from RepeatingOutfits - a brand new
                // repeating row (just created above) is not guaranteed to be visible
                // to a freshly issued getSectionIDs() call yet.
                await WuxWorkerChat.SelectOutfitWithData(firstImportedOutfitId, new EmoteSetData(firstImportedOutfitEmotes));
            }
            WuxWorkerActions.TriggerBuilderActionUpdate();
        },
        updatePerkMaxRanks = function (attributeHandler) {
            Debug.Log(`Updating Perk Max Ranks`);
            let perkEntries = [];
            WuxPerks.Iterate(function (perk) {
                let perkInstance = new PerkData(perk);
                perkEntries.push({ instance: perkInstance, def: perkInstance.createDefinition(WuxDef.Get("Perk")) });
            });
            perkEntries.forEach(entry => attributeHandler.addMod(entry.instance.maxRank.getAttributes()));
            attributeHandler.addMod(WuxDef.GetVariable("CR", WuxDef._max));
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                perkEntries.forEach(entry => {
                    if (entry.instance.maxRank.hasFormula()) {
                        Debug.Log(`Updating Perk ${entry.instance.name} Max Rank to ${entry.instance.maxRank.getValue(attrHandler)}`);
                        attrHandler.addUpdate(entry.def.getVariable(WuxDef._max), entry.instance.maxRank.getValue(attrHandler));
                    }
                });
            });
        },
        updateCR = function (eventinfo) {
            Debug.Log("Updating CR");
            let cr = parseInt(eventinfo.newValue);
            let loader = new LoadingScreenHandler();
            loader.showLoadingScreen(() => {
                let attributeHandler = new WorkerAttributeHandler();
                let combatDetailsHandler = new CombatDetailsHandler(attributeHandler);

                WuxWorkerSkills.UpdateStats(attributeHandler);
                WuxWorkerKnowledges.UpdateStats(attributeHandler);
                updateStats(attributeHandler, combatDetailsHandler);
                updatePerkMaxRanks(attributeHandler);
                // Queued after the stat updates; it only starts once they are written.
                WuxWorkerActions.UpdateFormeActionsForCRChange(attributeHandler);

                attributeHandler.addGetAttrCallback(function (attrHandler) {
                    combatDetailsHandler.onUpdateCR(attrHandler, cr);
                });
                attributeHandler.addFinishCallback(() => {
                    loader.hideLoadingScreen();
                });
                attributeHandler.run();
            });
        },
        updateSurge = function (eventinfo) {
            let attributeHandler = new WorkerAttributeHandler();
            let combatDetailsHandler = new CombatDetailsHandler(attributeHandler);
            let value = parseInt(eventinfo.newValue);
            combatDetailsHandler.onUpdateSurges(attributeHandler, value);
            attributeHandler.run();
        },
        updateVitality = function (eventinfo) {
            let attributeHandler = new WorkerAttributeHandler();
            let combatDetailsHandler = new CombatDetailsHandler(attributeHandler);
            let value = parseInt(eventinfo.newValue);
            combatDetailsHandler.onUpdateVitality(attributeHandler, value);
            attributeHandler.run();
        },
        openSubMenu = function (eventinfo) {
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addUpdate(WuxDef.GetVariable("Popup_SubMenuActive"), "on");
            attributeHandler.addUpdate(WuxDef.GetVariable("Popup_SubMenuActiveId"), eventinfo.sourceAttribute);
            attributeHandler.run();
        },
        closeSubMenu = function () {
            let idFieldName = WuxDef.GetVariable("Popup_SubMenuActiveId");
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addMod(idFieldName);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                attrHandler.addUpdate(attrHandler.parseString(idFieldName), "0");
                attrHandler.addUpdate(idFieldName, "");
                attrHandler.addUpdate(WuxDef.GetVariable("Popup_SubMenuActive"), "0");
            });
            attributeHandler.run();
        },
        // Bound to Popup_PopupActive's own change in either direction (see
        // WuxGS-Backend.js's listenerClosePopup), because the Exit button and
        // the backdrop-click both just write "0" to that same attribute rather
        // than calling a dedicated close function - so this has to be the one
        // place that notices. eventinfo.newValue is checked so this only
        // dispatches when the attribute is actually headed to "0", not on
        // some other write that happens to touch it. The Manual is not part
        // of this dispatch - it's its own independent popup with its own
        // Popup_ManualActive flag and its own listener (listenerCloseManual),
        // not nested inside this shared overlay at all (Worker-Manual.js).
        closePopup = function (eventinfo) {
            if (eventinfo != undefined && eventinfo.newValue !== "0") {
                return;
            }
            let attributeHandler = new WorkerAttributeHandler();
            let nameFieldName = WuxDef.GetVariable("Popup_PopupName");
            attributeHandler.addMod(nameFieldName);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                switch (attrHandler.parseString(nameFieldName)) {
                    case WuxDef.GetTitle("Popup_ItemInspectionName"):
                    case WuxDef.GetTitle("Popup_EquipmentInspectionName"):
                    case WuxDef.GetTitle("Popup_ConsumablesInspectionName"):
                    case WuxDef.GetTitle("Popup_GearInspectionName"):
                    case WuxDef.GetTitle("Popup_TechniqueInspectionName"):
                    case WuxDef.GetTitle("Popup_PerkInspectionName"):
                    case WuxDef.GetTitle("Popup_GoodsInspectionName"):
                    case WuxDef.GetTitle("Popup_CraftingInspectionName"):
                        WuxWorkerInspectPopup.Close();
                        break;
                }
            });
            attributeHandler.run();
        },
        // Every bonus a stat can have on top of its formula's own parts, by the suffix of
        // the attribute that holds it, and the heading its lines go under. Techniques and
        // gear also store what gave each bonus, in "<suffix>_info" (addBoostTechniqueModifiers,
        // Worker-Actions.js).
        getStatBonusTypes = function () {
            return [
                {suffix: WuxDef._techset, section: "Set by Techniques", label: "Techniques", hasSources: true},
                {suffix: WuxDef._affinity, section: "Affinity", label: "Affinity"},
                {suffix: WuxDef._expertise, section: "Expertise", label: "Expertise"},
                {suffix: WuxDef._perk, section: "Epic Bonus", label: "Epic Bonus"},
                {suffix: WuxDef._tech, section: "Techniques", label: "Techniques", hasSources: true},
                {suffix: WuxDef._gear, section: "Gear", label: "Gear", hasSources: true}
            ];
        },

        signed = function (value) {
            return value > 0 ? `+${value}` : `${value}`;
        },

        // One part of a stat's formula as a calculation line: "CR", "1 x 10", 10.
        // The same arithmetic as FormulaData.getValue (WAPI-Database.js).
        getFormulaLine = function (worker, attrHandler) {
            let label = "Base";
            let value = worker.value;
            let notes = [];
            if (worker.definitionName.length > 0) {
                // A skill with one attribute has a blank second one.
                let named = worker.definitionName.map((name, i) => i).filter(i => worker.definitionName[i] != "");
                let titles = named.map(i => WuxDef.GetTitle(worker.definitionName[i]).trim());
                let values = named.map(i => attrHandler.parseInt(worker.variableName[i]));
                label = titles[0];
                // With two slots the formula never goes below 0, even with one of them blank.
                value = worker.variableName.length > 1 ? Math.max(0, values[0]) : values[0];
                if (values.length > 1) {
                    label = `Highest of ${titles.join(" or ")}`;
                    value = Math.max(0, ...values);
                    notes.push(titles.map((title, i) => `${title} ${signed(values[i])}`).join(", "));
                }
            }
            let amount = value * worker.multiplier;
            if (worker.multiplier != 1) {
                let fractions = {0.5: "half", 0.33: "a third", 0.25: "a quarter", 0.2: "a fifth"};
                notes.push(fractions[worker.multiplier] != undefined
                    ? `${fractions[worker.multiplier]} of ${value}` : `${value} x ${worker.multiplier}`);
            }
            if (worker.max > 0) {
                amount = Math.max(amount, worker.max);
                notes.push(`at least ${worker.max}`);
            }
            return {label: label, note: notes.join(", "), value: Math.ceil(amount)};
        },

        // What gave a bonus, from its stored [name, "formula = value", "", ...] list.
        getBonusSourceLines = function (sources) {
            let lines = [];
            for (let i = 0; i + 1 < sources.length; i += 3) {
                let parts = `${sources[i + 1]}`.split("=");
                let formula = parts.length > 1 ? parts[0].replace(/[\[\]]/g, "").replace(/\s+/g, " ").trim() : "";
                let isSet = / Override$/.test(sources[i]);
                lines.push({
                    label: `${sources[i]}`.replace(/ Override$/, ""),
                    note: isSet && formula != "" ? `sets it to ${formula}` : formula,
                    value: parseInt(parts[parts.length - 1])
                });
            }
            return lines;
        },

        // How a stat's value comes about, worked out from the character's current values,
        // for the Manual (writeCalculation, Worker-Manual.js).
        getStatCalculation = function (definition, attrHandler) {
            let lines = [];
            let total = 0;
            let addLine = function (line) {
                total += line.value;
                // The first line is where the sum starts; the rest add to it.
                lines.push({label: line.label, note: line.note, amount: lines.length == 0 ? line.value : signed(line.value)});
            };
            // The formula's named parts and its fixed number; its bonuses come after.
            let addFormulaLines = function () {
                definition.formula.workers
                    .filter(worker => worker.definitionName.length > 0 || (worker.variableName.length == 0 && worker.value != 0))
                    .forEach(worker => addLine(getFormulaLine(worker, attrHandler)));
            };
            let isOn = suffix => attrHandler.parseString(definition.getVariable(suffix)) == "on";

            // Potency adds dice to a number, so its total is written out rather than summed.
            if (definition.name == "Potency") {
                let dice = `${attrHandler.parseInt(WuxDef.GetVariable("PotencyDice"))}d6`;
                let edge = attrHandler.parseInt(WuxDef.GetVariable("Edge"));
                return {
                    lines: [{label: WuxDef.GetTitle("PotencyDice"), amount: dice}, {label: WuxDef.GetTitle("Edge"), amount: signed(edge)}],
                    total: `${dice}+${edge}`
                };
            }

            if (definition.group == "Skill") {
                let isTrained = isOn(WuxDef._rank);
                let expertiseDef = WuxDef.Get("SkillExpertise");
                if (isTrained && isOn(WuxDef._expertise) && expertiseDef.formula.getValue() >= definition.formula.getValue(attrHandler)) {
                    addLine({label: expertiseDef.getTitle(), note: "replaces the attribute", value: expertiseDef.formula.getValue()});
                }
                else {
                    addFormulaLines();
                }
                // The same bonus as WuxWorkerSkills.UpdateStats.
                if (isTrained) {
                    lines.push({section: "Trained"});
                    addLine({label: "Training", value: 2});
                    addLine({label: WuxDef.GetTitle("CR"), value: attrHandler.parseInt(WuxDef.GetVariable("CR"))});
                }
                return {lines: lines, total: total};
            }

            addFormulaLines();
            getStatBonusTypes().forEach(function (bonus) {
                let variable = definition.getVariable(bonus.suffix);
                let value = attrHandler.parseInt(variable);
                if (value == 0 || !definition.formula.hasWorker(variable)) {
                    return;
                }
                let sources = bonus.hasSources ? attrHandler.parseJSON(definition.getVariable(bonus.suffix, WuxDef._info)) : [];
                let sourceLines = Array.isArray(sources) ? getBonusSourceLines(sources) : [];
                // Only when they add up to the bonus itself.
                if (sourceLines.reduce((sum, line) => sum + line.value, 0) != value) {
                    sourceLines = [];
                }
                if (sourceLines.length == 0) {
                    lines.push({section: "Bonuses"});
                    addLine({label: bonus.label, value: value});
                    return;
                }
                lines.push({section: bonus.section});
                sourceLines.forEach(addLine);
            });
            // "Bonuses" once, over all the bonuses with nothing more to say.
            lines = lines.filter((line, i) => line.section != "Bonuses" || lines.findIndex(other => other.section == "Bonuses") == i);
            if (definition.name == "Edge" && attrHandler.parseString(EdgeState.getInjuredVariable()) == "1") {
                lines.push({section: WuxDef.GetTitle("Stat_Injured")});
                addLine({label: WuxDef.GetTitle("Stat_Injured"), value: -total});
            }
            return {lines: lines, total: total};
        },

        // A stat's name or value (printStat, WuxGS-CharacterDetailsBuilder.js; the stat
        // tiles, WuxGS-Base.js) opens the Manual to its description and its calculation.
        // Which stat isn't in eventinfo, so the listener's switch passes its name
        // (listenerOpenStatMoreInfo, WuxGS-Backend.js).
        openStatMoreInfo = function (eventinfo, definitionName) {
            if (eventinfo.newValue !== "on") { return; }
            let definition = WuxDef.Get(definitionName);
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addFormulaMods(definition);
            attributeHandler.addMod(WuxDef.GetVariable("CR"));
            if (definition.name == "Potency" || definition.name == "Edge") {
                attributeHandler.addMod([WuxDef.GetVariable("PotencyDice"), WuxDef.GetVariable("Edge"), EdgeState.getInjuredVariable()]);
            }
            attributeHandler.addMod([definition.getVariable(WuxDef._rank), definition.getVariable(WuxDef._expertise)]);
            attributeHandler.addMod(getStatBonusTypes().filter(bonus => bonus.hasSources)
                .map(bonus => definition.getVariable(bonus.suffix, WuxDef._info)));
            attributeHandler.addUpdate(eventinfo.sourceAttribute, "0");
            attributeHandler.addFinishCallback(function (attrHandler) {
                WuxWorkerManual.OpenManualWithContent([{
                    title: definition.getTitle(),
                    subGroup: WuxWorkerManual.GetKind(definition),
                    description: definition.descriptions.filter(d => d !== "").join("\n\n")
                }, getStatCalculation(definition, attrHandler)]);
            });
            attributeHandler.run();
        },
        // What a lore's calculation reads: everything Recall is worked out from.
        addLoreCalculationMods = function (attributeHandler) {
            let recallDef = WuxDef.Get("Recall");
            attributeHandler.addFormulaMods(recallDef);
            attributeHandler.addMod(getStatBonusTypes().filter(bonus => bonus.hasSources)
                .map(bonus => recallDef.getVariable(bonus.suffix, WuxDef._info)));
        },

        // A lore's check total: Recall, then its tier (0 for a General Lore, which is Recall
        // alone). The same sum as WuxWorkerKnowledges.UpdateStats (WJS-Advancement.js).
        getLoreCalculation = function (attrHandler, tier) {
            let recall = getStatCalculation(WuxDef.Get("Recall"), attrHandler);
            let lines = [{section: WuxDef.GetTitle("Recall")}].concat(recall.lines);
            if (tier > 0) {
                lines.push({section: "Trained"});
                lines.push({label: WuxWorkerKnowledges.GetTierName(tier), amount: signed(tier)});
            }
            return {lines: lines, total: recall.total + tier};
        },

        // A category's General Lore (printKnowledges): its description, and its calculation
        // once the character has it.
        openGeneralLoreMoreInfo = function (eventinfo, definitionName) {
            if (eventinfo.newValue !== "on") { return; }
            let definition = WuxDef.Get(definitionName);
            let rankVar = definition.getVariable(WuxDef._rank);
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addMod(rankVar);
            addLoreCalculationMods(attributeHandler);
            attributeHandler.addUpdate(eventinfo.sourceAttribute, "0");
            attributeHandler.addFinishCallback(function (attrHandler) {
                let hasLore = attrHandler.parseString(rankVar) === "on" || attrHandler.parseInt(rankVar) > 0;
                WuxWorkerManual.OpenManualWithContent([{
                    title: definition.getTitle(),
                    subGroup: WuxWorkerManual.GetKind(definition),
                    description: definition.descriptions.filter(d => d !== "").join("\n\n")
                }, hasLore ? getLoreCalculation(attrHandler, 0) : undefined]);
            });
            attributeHandler.run();
        },

        // Character Details page's Lore entries (printLoreStat,
        // Generator/WuxGS-CharacterDetailsBuilder.js) - the character's own
        // free-text Lore_SubType/Lore_Description, not a WuxDef description,
        // so this reads the row's own live text instead of calling
        // OpenManualWithDefinitions. Same structural shape as Worker-Gear.js's
        // openItemMoreInfo: resolve the row from eventinfo.sourceAttribute,
        // read that row's own fields, reset the trigger, open the Manual with
        // the row's own content.
        openLoreMoreInfo = function (eventinfo, repeaterId) {
            if (eventinfo.newValue !== "on") { return; }
            let repeater = new WorkerRepeatingSectionHandler(repeaterId);
            let rowId = repeater.getIdFromFieldName(eventinfo.sourceAttribute);
            let subTypeVar = repeater.getFieldName(rowId, WuxDef.Get("Lore_SubType").getVariable());
            let descVar = repeater.getFieldName(rowId, WuxDef.Get("Lore_Description").getVariable());
            let nameVar = repeater.getFieldName(rowId, WuxDef.GetVariable("Lore_Name"));
            let tierVar = repeater.getFieldName(rowId, WuxDef.GetVariable("Lore_Tier"));
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addMod([subTypeVar, descVar, nameVar, tierVar]);
            addLoreCalculationMods(attributeHandler);
            attributeHandler.addUpdate(eventinfo.sourceAttribute, "0");
            attributeHandler.addFinishCallback(function (attrHandler) {
                // "1" is a custom lore: its own name, typed in.
                let subType = attrHandler.parseString(subTypeVar);
                let title = ["", "0", "1"].includes(subType) ? attrHandler.parseString(nameVar) : subType;
                let tier = attrHandler.parseInt(tierVar);
                WuxWorkerManual.OpenManualWithContent([
                    {title: ["", "0"].includes(title) ? WuxDef.GetTitle("Page_Lore") : title, subGroup: "Lore", description: attrHandler.parseString(descVar)},
                    tier > 0 ? getLoreCalculation(attrHandler, tier) : undefined]);
            });
            attributeHandler.run();
        },

        // The header's wealth chip: opens the sidebar on Currency, with its other sections
        // closed. updates: the sidebar's fields (GetOpenCurrencyUpdates, WuxGS-MainSheet.js).
        // The chip's box is unticked again, so the next click works too. A closed sidebar slides
        // out by itself; for an open one, the slide field goes between "1" and "2", each of
        // which plays the slide again.
        openCurrency = function (eventinfo, updates) {
            if (eventinfo.newValue !== "on") {
                return;
            }
            let sidebarVar = WuxDef.GetVariable("Page_Sidebar");
            let slideVar = WuxDef.GetVariable("Page_Sidebar", "_slide");
            getAttrs([sidebarVar, slideVar], function (values) {
                let slide = values[sidebarVar] !== "on" ? "0" : values[slideVar] === "1" ? "2" : "1";
                setAttrs(Object.assign({
                    [WuxDef.GetVariable("Page_Sidebar", "_currency")]: "0",
                    [slideVar]: slide
                }, updates), {silent: true});
            });
        }

    return {
        SettleHarmony: settleHarmony,
        UpdatePerkMaxRanks: updatePerkMaxRanks,
        UpdateStats: updateStats,
        RefreshMaxWill: refreshMaxWill,
        RateHealthMods: rateHealthMods,
        RateHealth: rateHealth,
        UpdateDisplayName: updateDisplayName,
        UpdateCharacterSheetName: updateCharacterSheetName,
        UpdateSheetName: updateSheetName,
        UpdatePersonalityDescription: updatePersonalityDescription,
        UpdateMotivationDescription: updateMotivationDescription,
        UpdatePrimaryAffinity: updatePrimaryAffinity,
        PickSpirit: pickSpirit,
        PickInfluence: pickInfluence,
        GenerateCharacter: generateCharacter,
        UseGeneration: useGeneration,
        UnlockAllFields: unlockAllFields,
        ExportBackgroundData: exportBackgroundData,
        ImportBackgroundData: importBackgroundData,
        UpdateCR: updateCR,
        UpdateSurge: updateSurge,
        UpdateVitality: updateVitality,
        OpenSubMenu: openSubMenu,
        CloseSubMenu: closeSubMenu,
        ClosePopup: closePopup,
        OpenStatMoreInfo: openStatMoreInfo,
        OpenGeneralLoreMoreInfo: openGeneralLoreMoreInfo,
        OpenLoreMoreInfo: openLoreMoreInfo,
        OpenCurrency: openCurrency
    };
}());

