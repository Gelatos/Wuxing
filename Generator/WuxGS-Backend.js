// noinspection JSUnusedGlobalSymbols,HtmlUnknownAttribute,ES6ConvertVarToLetConst,JSUnresolvedReference,SpellCheckingInspection

var WuxSheetBackend = WuxSheetBackend || (function () {
    'use strict';

    const onChange = function (variables, contents, hasEvents) {
            let output = "";
            for (let i = 0; i < variables.length; i++) {
                if (output != "") {
                    output += " ";
                }
                output += `change:${variables[i]}`;
            }
            return `on("${output}", function (${hasEvents != undefined ? "eventinfo" : ""}) {\n${contents}\n});\n`;

            // return `on("${output}", function (eventinfo) {
            // if(eventinfo.sourceType === "sheetworker") return;
            // ${contents}
            // });\n`;
        }
    ;
    const onRemove = function (variables, contents) {
            let output = "";
            for (let i = 0; i < variables.length; i++) {
                if (output != "") {
                    output += " ";
                }
                output += `remove:${variables[i]}`;
            }
            return `on("${output}", function (eventinfo) {\n${contents}\n});\n`;
        }
    ;
    return {
        OnChange: onChange,
        OnRemove: onRemove
    };
}());

var BuilderBackend = BuilderBackend || (function () {
    'use strict';

    var
        print = function () {
            let output = "";
            output += listenerCharacterCreationFinishButton();
            output += listenerCharacterCreationGoTo();
            output += listenerCharacterCreationNextSection();
            output += listenerCharacterCreationSetAffinity();
            output += listenerCharacterCreationBonusAttributes();
            output += listenerUpdateStyleBuildPoints();
            output += listenerSeeStyleTechniques();
            return output;
        },

        listenerCharacterCreationFinishButton = function () {
            let groupVariableNames = [WuxDef.GetVariable("PageSet_Character Creator", WuxDef._finish)];
            let output = `WuxWorkerCharacterCreation.FinishBuild();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        // Profile tab's Go to Character Creation button (DisplayCoreCharacterSheet identity).
        listenerCharacterCreationGoTo = function () {
            let groupVariableNames = [WuxDef.GetVariable("Title_CharacterCreation")];
            let output = `WuxWorkerCharacterCreation.GoToPageSet();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerCharacterCreationNextSection = function () {
            let groupVariableNames = [WuxDef.GetVariable("Title_NextSection")];
            let output = `WuxWorkerCharacterCreation.GoToNextSection();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerCharacterCreationSetAffinity = function () {
            let groupVariableNames = [
                WuxDef.GetVariable("AffinityAspect"),
                WuxDef.GetVariable("AdvancedAffinity")];
            let output = `WuxWorkerCharacterCreation.SetAffinityValue(eventinfo);\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerCharacterCreationBonusAttributes = function () {
            let groupVariableNames = [WuxDef.GetVariable("BonusAttributePoints")];
            let output = `WuxWorkerCharacterCreation.SetBonusAttributes();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, false);
        },

        listenerUpdateStyleBuildPoints = function () {
            let allStyles = WuxDef.Filter([new DatabaseFilterData("group", "Style")]);
            let groupVariableNames = [];
            for(let i = 0; i < allStyles.length; i++) {
                groupVariableNames = groupVariableNames.concat(
                    WuxTechs.GetGroupVariables(new DatabaseFilterData("style", allStyles[i].getTitle())));
            }
        
            let output = "";
            output += WuxSheetBackend.OnChange(groupVariableNames,`WuxWorkerStyles.UpdateBuildPoints(eventinfo, 1)`, true);
            return output;
        },
        listenerSeeStyleTechniques = function () {
            let allStyles = WuxDef.Filter([new DatabaseFilterData("group", "Style")]);
            let groupVariableNames = [];
            for(let i = 0; i < allStyles.length; i++) {
                groupVariableNames = groupVariableNames.concat(
                    WuxTechs.GetGroupVariables(new DatabaseFilterData("style", allStyles[i].getTitle()), WuxDef._info));
            }
            let output = `WuxWorkerStyles.SeeTechniques(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        }
        

    return {
        Print: print
    }
}())

// Training Points (the bonus) and the Knowledge page's languages and lores.
var TrainingBackend = TrainingBackend || (function () {
    'use strict';

    var
        print = function () {
            let output = "";

            output += listenerSetTrainingPoints();
            output += listenerUpdateKnowledgeBuildPoints();
            output += listenerRemoveLoreSpecialization();
            output += listenerUpdateLoreName();
            output += listenerUpdateLoreDescription();
            output += listenerAddLoreSpecialization();
            output += listenerDeleteLoreSpecialization();
            return output;

        },
        listenerSetTrainingPoints = function () {
            let groupVariableNames = [WuxDef.GetVariable("BonusTraining")];
            let output = `WuxWorkerTraining.SetTrainingPoints();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdateKnowledgeBuildPoints = function () {
            let loreRepeaterIds = [
                "RepeaterAcademic", "RepeaterProfession", "RepeaterCraftmanship",
                "RepeaterGeography", "RepeaterHistory", "RepeaterCulture"
            ];
            let groupVariableNames = WuxDef.GetGroupVariables(new DatabaseFilterData("group", "Language"), WuxDef._rank);
            groupVariableNames = groupVariableNames.concat(WuxDef.GetGroupVariables(new DatabaseFilterData("group", "LoreCategory"), WuxDef._rank));
            for (let i = 0; i < loreRepeaterIds.length; i++) {
                groupVariableNames.push(`${WuxDef.GetVariable(loreRepeaterIds[i])}:${WuxDef.GetVariable("Lore_Tier")}`);
            }
            let output = `WuxWorkerKnowledges.UpdateBuildPoints(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },

        // A lore counts (its row on the Character page, Lore rolls) once it has a name, which can
        // be picked or typed after its tier.
        listenerUpdateLoreName = function () {
            const loreRepeaterIds = [
                "RepeaterAcademic", "RepeaterProfession", "RepeaterCraftmanship",
                "RepeaterGeography", "RepeaterHistory", "RepeaterCulture"
            ];
            let groupVariableNames = loreRepeaterIds.flatMap(id => ["Lore_SubType", "Lore_Name"]
                .map(name => `${WuxDef.GetVariable(id)}:${WuxDef.GetVariable(name)}`));
            return WuxSheetBackend.OnChange(groupVariableNames, `WuxWorkerKnowledges.RefreshBuildPoints(eventinfo)`, true);
        },

        listenerRemoveLoreSpecialization = function () {
            const loreRepeaterIds = [
                "RepeaterAcademic", "RepeaterProfession", "RepeaterCraftmanship",
                "RepeaterGeography", "RepeaterHistory", "RepeaterCulture"
            ];
            let repeaterVarNames = loreRepeaterIds.map(id => WuxDef.GetVariable(id));
            let output = `WuxWorkerKnowledges.RefreshBuildPoints(eventinfo)`;
            return WuxSheetBackend.OnRemove(repeaterVarNames, output);
        },

        listenerUpdateLoreDescription = function () {
            const loreRepeaterIds = [
                "RepeaterAcademic", "RepeaterProfession", "RepeaterCraftmanship",
                "RepeaterGeography", "RepeaterHistory", "RepeaterCulture"
            ];
            let groupVariableNames = [];
            for (let i = 0; i < loreRepeaterIds.length; i++) {
                groupVariableNames.push(`${WuxDef.GetVariable(loreRepeaterIds[i])}:${WuxDef.GetVariable("Lore_SubType")}`);
            }
            let output = `WuxWorkerKnowledges.SetLoreDescription(eventinfo)`;
            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },

        listenerAddLoreSpecialization = function () {
            const loreRepeaterIds = [
                "RepeaterAcademic", "RepeaterProfession", "RepeaterCraftmanship",
                "RepeaterGeography", "RepeaterHistory", "RepeaterCulture"
            ];
            let addSpecializationDef = WuxDef.Get("Title_AddSpecialization");
            let output = "";
            for (let i = 0; i < loreRepeaterIds.length; i++) {
                let groupName = loreRepeaterIds[i].replace("Repeater", "");
                output += WuxSheetBackend.OnChange(
                    [addSpecializationDef.getVariable(groupName)],
                    `WuxWorkerKnowledges.AddLoreSpecialization(eventinfo, "${loreRepeaterIds[i]}")`, true);
            }
            return output;
        },

        listenerDeleteLoreSpecialization = function () {
            const loreRepeaterIds = [
                "RepeaterAcademic", "RepeaterProfession", "RepeaterCraftmanship",
                "RepeaterGeography", "RepeaterHistory", "RepeaterCulture"
            ];
            let deleteDef = WuxDef.Get("Delete");
            let output = "";
            for (let i = 0; i < loreRepeaterIds.length; i++) {
                output += WuxSheetBackend.OnChange(
                    [`${WuxDef.GetVariable(loreRepeaterIds[i])}:${deleteDef.getVariable()}`],
                    `WuxWorkerKnowledges.DeleteLoreSpecialization(eventinfo, "${loreRepeaterIds[i]}")`, true);
            }
            return output;
        }
    return {
        Print: print
    }
}())

var AdvancementBackend = AdvancementBackend || (function () {
    'use strict';

    var
        print = function () {
            let output = "";
            output += listenerGoToPageSet();
            output += listenerFinishButton();
            output += listenerExitButton();
            output += listenerConversionFlags();
            output += listenerSetLevel();
            output += listenerSetAdvancementJobSkillPerkPoints();
            output += listenerUpdatePerkPoints();
            output += listenerUpdateSecondAffinityBranch();
            output += listenerSeeAllPerkTechniques();
            output += listenerSetIsPlayer();
            output += listenerUpdateEpicBonus();
            output += listenerUpdateJobBuildPoints();
            output += listenerSeeJobTechniques();
            output += listenerUpdateSkillBuildPoints();
            output += listenerUpdateAttributeBuildPoints();

            return output;
        },
        listenerGoToPageSet = function () {
            let groupVariableNames = [WuxDef.GetVariable("Title_Advancement")];
            let output = `WuxWorkerAdvancement.GoToPageSet();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerFinishButton = function () {
            let groupVariableNames = [WuxDef.GetVariable("PageSet_Advancement", WuxDef._finish)];
            let output = `WuxWorkerAdvancement.FinishBuild();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerExitButton = function () {
            let groupVariableNames = [WuxDef.GetVariable("PageSet_Advancement", WuxDef._exit)];
            let output = `WuxWorkerAdvancement.ExitBuild();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        // XP or PP edited: the Character page's Advancement button changes once there's enough.
        listenerConversionFlags = function () {
            let groupVariableNames = [WuxDef.GetVariable("XP"), WuxDef.GetVariable("PP")];
            let output = `WuxWorkerAdvancement.UpdateConversionFlag(eventinfo);\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerSetLevel = function () {
            let groupVariableNames = [WuxDef.GetVariable("Level")];
            let output = `WuxWorkerAdvancement.SetLevel(eventinfo);\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerSetAdvancementJobSkillPerkPoints = function () {
            // Skill Points (1 Perk Point each). Job Points come from Training now.
            let groupVariableNames = [WuxDef.GetVariable("AdvancementSkill")];
            let output = `WuxWorkerPerks.SetJobSkillPerkPoints(eventinfo);\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdatePerkPoints = function () {
            let variables = [];
            WuxPerks.Iterate(function (perk) {
                if (perk.group === "Perk Technique") return;
                variables.push(new PerkData(perk).createDefinition(WuxDef.Get("Perk")).getVariable());
            });
            return WuxSheetBackend.OnChange(variables, `WuxWorkerPerks.UpdateBuildPoints(eventinfo)`, true);
        },
        listenerUpdateSecondAffinityBranch = function () {
            let perkDef = new PerkData(WuxPerks.Get("Second Affinity")).createDefinition(WuxDef.Get("Perk"));
            return WuxSheetBackend.OnChange(
                [perkDef.getVariable(WuxDef._affinity)],
                `WuxWorkerPerks.UpdateSecondAffinityBranch(eventinfo)`,
                true
            );
        },
        listenerSeeAllPerkTechniques = function () {
            let groupVariableNames = [WuxDef.GetVariable("Forme_SeeTechniques")];
            // The Perk catalog's tabs (printPerkCatalogTabs, WuxGS-Base.js).
            let tabVariables = ["awakening", "ascension", "expertise"].concat(WuxPerks.Filter([new DatabaseFilterData("group", "Perk Technique")])
                .map(perk => perk.tab ? Format.ToFieldName(perk.tab) : "").filter((key, index, all) => key !== "" && all.indexOf(key) === index && key !== "expertise"))
                .map(key => WuxDef.GetVariable("Popup_PerkTab", key));
            return WuxSheetBackend.OnChange(groupVariableNames, `WuxWorkerInspectPopup.OpenAllPerkTechniqueInspection(eventinfo)`, true)
                + WuxSheetBackend.OnChange(tabVariables, `WuxWorkerInspectPopup.OpenPerkTab(eventinfo)`, true);
        },
        listenerSetIsPlayer = function () {
            return WuxSheetBackend.OnChange([WuxDef.GetVariable("Title_IsPlayer")], `WuxWorkerPerks.SetIsPlayer(eventinfo);\nWuxWorkerTraining.SetTrainingPoints();\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`, true);
        },
        listenerUpdateEpicBonus = function () {
            return WuxSheetBackend.OnChange(WuxEpicBonuses.GetVariables(), `WuxWorkerPerks.UpdateEpicBonus(eventinfo)`, true);
        },
        listenerUpdateJobBuildPoints = function () {
            let groupVariableNames = WuxDef.GetGroupVariables(new DatabaseFilterData("group", "Job"));
            let output = `WuxWorkerJobs.UpdateBuildPoints(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        // A job's See Techniques (the Jobs page, and the popup's job list and sidebar),
        // and the job view's Select job, Unlearn job and sidebar x buttons.
        listenerSeeJobTechniques = function () {
            let groupVariableNames = WuxDef.GetGroupVariables(new DatabaseFilterData("group", "Job"), WuxDef._info);
            let output = `WuxWorkerJobs.SeeTechniques(eventinfo)`;
            let jobDefinitions = WuxDef.Filter([new DatabaseFilterData("group", "Job")]);

            return `${WuxSheetBackend.OnChange(groupVariableNames, output, true)}
                ${WuxSheetBackend.OnChange([WuxDef.GetVariable("Popup_JobView", "select"), WuxDef.GetVariable("Popup_JobView", "forget")],
                `WuxWorkerInspectPopup.ToggleViewedJob()`, true)}
                ${WuxSheetBackend.OnChange(jobDefinitions.map(definition => definition.getVariable("_cartx")),
                `WuxWorkerInspectPopup.ToggleCartJob(eventinfo)`, true)}`;
        },
        listenerUpdateSkillBuildPoints = function () {
            let groupVariableNames = WuxDef.GetGroupVariables(new DatabaseFilterData("group", "Skill"), WuxDef._rank);
            groupVariableNames = groupVariableNames.concat(WuxDef.GetGroupVariables(new DatabaseFilterData("group", "Skill"), WuxDef._expertise));
            let output = `WuxWorkerSkills.UpdateBuildPoints(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdateAttributeBuildPoints = function () {
            let groupVariableNames = WuxDef.GetGroupVariables(new DatabaseFilterData("group", "Attribute"));
            let output = `WuxWorkerAttributes.UpdateBuildPoints(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        }
    return {
        Print: print
    }
}())

var OverviewBuilder = OverviewBuilder || (function () {
    'use strict';

    var
        print = function () {
            let output = "";
            output += listenerUpdateDisplayName();
            output += listenerUpdateCharacterSheetName();
            output += listenerUpdateSheetName();
            output += listenerSetAffinity();
            output += listenerGenerateCharacter();
            output += listenerUseGeneration();
            output += listenerUnlockAllFields();
            output += listenerImportBackgroundData();
            output += listenerUpdateCR();
            output += listenerUpdateSurge();
            output += listenerUpdateEdgeInjured();
            output += listenerUpdateVitality();
            output += listenerOriginBuilderFieldsUpdate();
            output += listenerLockGeneratorFieldOnEdit();
            output += listenerUpdatePersonalityDescription();
            output += listenerUpdateMotivationDescription();
            output += listenerPickInfluence("Soc_Personality", "PersonalityType");
            output += listenerPickInfluence("Soc_Motivation", "MotivationType");
            return output;
        },
        listenerUpdateDisplayName = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("DisplayName")}`];
            let output = `WuxWorkerGeneral.UpdateDisplayName(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdateCharacterSheetName = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("CharSheetName")}`];
            let output = `WuxWorkerGeneral.UpdateCharacterSheetName(eventinfo);\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdateSheetName = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("SheetName")}`];
            let output = `WuxWorkerGeneral.UpdateSheetName(eventinfo);\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerSetAffinity = function () {
            let groupVariableNames = [WuxDef.GetVariable("Affinity")];
            let output = `WuxWorkerGeneral.UpdatePrimaryAffinity(eventinfo);\n`;

            // Class Data's spirit buttons (spiritPicks, WuxGS-Base.js).
            let affinityDef = WuxDef.Get("Affinity");
            let pickNames = [WuxDef.Get("Unaspected")].concat(WuxDef.Filter([new DatabaseFilterData("group", "AffinityType")]))
                .map(def => affinityDef.getVariable(`_pick${def.getTitle().replace(/ Affinity$/, "").toLowerCase()}`));

            return WuxSheetBackend.OnChange(groupVariableNames, output, true)
                + WuxSheetBackend.OnChange(pickNames, `WuxWorkerGeneral.PickSpirit(eventinfo);\n`, true);
        },
        listenerGenerateCharacter = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("Note_GenerateCharacter")}`];
            let output = `WuxWorkerGeneral.GenerateCharacter();\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, false);
        },
        listenerUseGeneration = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("Note_UseGeneration")}`];
            let output = `WuxWorkerGeneral.UseGeneration();\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, false);
        },
        listenerUnlockAllFields = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("Note_ClearBackground")}`];
            let output = `WuxWorkerGeneral.UnlockAllFields();\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, false);
        },
        listenerImportBackgroundData = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("Backstory")}`];
            // ImportBackgroundData triggers the action-list refresh itself, once its
            // own (async) Level/Affinity side effects have finished settling.
            let output = `WuxWorkerGeneral.ImportBackgroundData(eventinfo);\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdateCR = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("CR")}`];
            let output = `WuxWorkerGeneral.UpdateCR(eventinfo);\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        // Written by the API as the character gains or loses Injured (EdgeState, WAPI-Database.js).
        listenerUpdateEdgeInjured = function () {
            return WuxSheetBackend.OnChange([EdgeState.getInjuredVariable()], `WuxWorkerActions.UpdateForEdge();`, true);
        },
        listenerUpdateSurge = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("Surge")}`];
            let output = `WuxWorkerGeneral.UpdateSurge(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdateVitality = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("Cmb_Vitality")}`];
            let output = `WuxWorkerGeneral.UpdateVitality(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerOriginBuilderFieldsUpdate = function () {
            let groupVariableNames = [
                WuxDef.GetVariable("FullName"),
                WuxDef.GetVariable("Ancestry"),
                WuxDef.GetVariable("Ethnicity"),
                WuxDef.GetVariable("QuickDescription"),
                WuxDef.GetVariable("Jin"),
                WuxDef.GetVariable("Title"),
                WuxDef.GetVariable("Age"),
                WuxDef.GetVariable("Gender"),
                WuxDef.GetVariable("HomeRegion"),
                WuxDef.GetVariable("Backstory"),
                WuxDef.GetVariable("Note_GenName"),
                WuxDef.GetVariable("Note_GenFullName"),
                WuxDef.GetVariable("Note_GenGender"),
                WuxDef.GetVariable("Note_GenHomeRegion"),
                WuxDef.GetVariable("Note_GenPersonality"),
                WuxDef.GetVariable("Note_GenMotivation")
            ];
            let output = `WuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, false);
        },
        // Editing any Background Generator field by hand locks it, same as clicking its
        // own lock toggle (WuxSheetMain.LockToggle) - a manual edit means the player
        // wants to keep it, so the next Generate Character shouldn't overwrite it.
        // GenerateCharacter/UseGeneration write to these same fields via setAttrs(...,
        // {silent:true}) (WorkerAttributeHandler.run, WJS-Service.js), which is meant to
        // suppress on("change:...") for that write - the sourceType check below guards
        // against it firing anyway (see the near-identical commented-out check in
        // WuxSheetBackend.onChange above), but confirmed that alone wasn't reliable
        // enough under rapid, overlapping Generate Character clicks (repeated fast
        // presses eventually locked every field regardless). Note_GenerateCharacter's
        // own "_active" flag (GenerateCharacter, Worker-General.js) is the deterministic
        // second check - it's "1" for every one of a single Generate Character pass's
        // own change-listener firings across all 6 fields, not just the first, and only
        // clears afterward in a separate pass.
        listenerLockGeneratorFieldOnEdit = function () {
            let fieldNames = [
                "Note_GenName", "Note_GenFullName", "Note_GenGender",
                "Note_GenHomeRegion", "Note_GenPersonality", "Note_GenMotivation"
            ];
            let isGeneratingVar = WuxDef.GetVariable("Note_GenerateCharacter", "_active");
            let cases = fieldNames.map(name =>
                `case "${WuxDef.GetVariable(name)}": attrHandler.addUpdate("${WuxDef.GetVariable(name, "_lock")}", "on"); break;`
            ).join(" ");
            let output = `if (eventinfo.sourceType === "sheetworker") return;
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addMod("${isGeneratingVar}");
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                if (attrHandler.parseString("${isGeneratingVar}") === "1") { return; }
                switch (eventinfo.sourceAttribute) { ${cases} }
            });
            attributeHandler.run();`;

            return WuxSheetBackend.OnChange(fieldNames.map(name => WuxDef.GetVariable(name)), output, true);
        },
        listenerUpdatePersonalityDescription = function () {
            let groupVariableNames = [WuxDef.GetVariable("Soc_Personality")];
            let output = `WuxWorkerGeneral.UpdatePersonalityDescription(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        // The options in an influence's popup (printInfluencePopupOverlay, WuxGS-MainSheet.js).
        listenerPickInfluence = function (selectName, groupName) {
            let selectDef = WuxDef.Get(selectName);
            let pickNames = WuxDef.Filter([new DatabaseFilterData("group", groupName)])
                .map(option => selectDef.getVariable(`_pick${option.title.toLowerCase()}`))
                .concat(selectDef.getVariable("_picknone"));
            return WuxSheetBackend.OnChange(pickNames, `WuxWorkerGeneral.PickInfluence(eventinfo, "${selectName}", "${groupName}")`, true);
        },
        listenerUpdateMotivationDescription = function () {
            let groupVariableNames = [WuxDef.GetVariable("Soc_Motivation")];
            let output = `WuxWorkerGeneral.UpdateMotivationDescription(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        }

    return {
        Print: print
    }
}());

var FormeBuilder = FormeBuilder || (function () {
    'use strict';

    var
        print = function () {
            let output = "";
            output += listenerEquipRepeatingForme();
            output += listenerInspectRepeatingForme();
            output += listenerSetFormeOptions();
            output += listenerJobSelect();
            output += listenerDeleteListStyle();
            output += listenerDeleteAllLearnedStyles();
            output += listenerDeleteListPerk();
            return output;
        },
        listenerEquipRepeatingForme = function () {
            return `${WuxSheetBackend.OnChange(
                [`${WuxDef.GetVariable("RepeatingJobStyles")}:${WuxDef.GetVariable("Forme_IsEquipped")}`],
                `WuxWorkerStyles.ToggleEquipJobStyle(eventinfo)`, true)}
                ${WuxSheetBackend.OnChange(
                [`${WuxDef.GetVariable("RepeatingStyles")}:${WuxDef.GetVariable("Forme_IsEquipped")}`],
                `WuxWorkerStyles.ToggleEquipStyle(eventinfo)`, true)}
                `;
        },
        listenerInspectRepeatingForme = function () {
            return `${WuxSheetBackend.OnChange(
                [`${WuxDef.GetVariable("RepeatingJobStyles")}:${WuxDef.GetVariable("Forme_SeeTechniques")}`],
                `WuxWorkerStyles.SeeJobTechniques(eventinfo)`, true)}
                    ${WuxSheetBackend.OnChange(
                [`${WuxDef.GetVariable("RepeatingStyles")}:${WuxDef.GetVariable("Forme_SeeTechniques")}`],
                `WuxWorkerStyles.SeeStyleTechniques(eventinfo)`, true)}`;
        },
        listenerSetFormeOptions = function () {
            let jobEquipSlotDef = WuxDef.Get("Forme_JobSlot");
            let arteformSlotDef = WuxDef.Get("Forme_AdvancedSlot");
            let advancedSlotDef = WuxDef.Get("Forme_StyleSlot");
            let output = "";
            for (let i = 1; i <= 6; i++) {
                if (i <= 3) {
                    output += WuxSheetBackend.OnChange([jobEquipSlotDef.getVariable(i + WuxDef._build)],
                        `WuxWorkerStyles.UnequipSetJobStyle(eventinfo, ${i}, "${jobEquipSlotDef.getVariable(i)}")`, true);
                    output += WuxSheetBackend.OnChange([jobEquipSlotDef.getVariable(i + WuxDef._info)],
                        `WuxWorkerStyles.InspectSetJobStyle(eventinfo, ${i}, "${jobEquipSlotDef.getVariable(i)}")`, true);
                    output += WuxSheetBackend.OnChange([arteformSlotDef.getVariable(i + WuxDef._build)],
                        `WuxWorkerStyles.UnequipSetStyle(eventinfo, ${i}, "${arteformSlotDef.getVariable(i)}")`, true);
                    output += WuxSheetBackend.OnChange([arteformSlotDef.getVariable(i + WuxDef._info)],
                        `WuxWorkerStyles.InspectSetStyle(eventinfo, ${i}, "${arteformSlotDef.getVariable(i)}")`, true);
                }
                output += WuxSheetBackend.OnChange([advancedSlotDef.getVariable(i + WuxDef._build)],
                    `WuxWorkerStyles.UnequipSetStyle(eventinfo, ${i}, "${advancedSlotDef.getVariable(i)}")`, true);
                output += WuxSheetBackend.OnChange([advancedSlotDef.getVariable(i + WuxDef._info)],
                    `WuxWorkerStyles.InspectSetStyle(eventinfo, ${i}, "${advancedSlotDef.getVariable(i)}")`, true);
            }

            return output;
        },
        listenerJobSelect = function () {
            // The Change Job popup: the Job row that opens it, its jobs and its confirm button.
            let swapDef = WuxDef.Get("Popup_JobSwap");
            return WuxSheetBackend.OnChange([swapDef.getVariable("_open")], `WuxWorkerJobs.OpenJobSwap()`, true)
                + WuxSheetBackend.OnChange([swapDef.getVariable("_pick")], `WuxWorkerJobs.PickJobSwap(eventinfo)`, true)
                + WuxSheetBackend.OnChange([swapDef.getVariable("_accept")], `WuxWorkerJobs.ConfirmJobSwap()`, true);
        },
        listenerDeleteListStyle = function () {
            return `${WuxSheetBackend.OnChange(
                [`${WuxDef.GetVariable("RepeatingStyles")}:${WuxDef.GetVariable("Forme_Delete")}`],
                `WuxWorkerStyles.DeleteListStyle(eventinfo)`, true)}
                ${WuxSheetBackend.OnChange(
                [`${WuxDef.GetVariable("RepeatingStyleSets")}:${WuxDef.GetVariable("Forme_Delete")}`],
                `WuxWorkerStyles.DeleteListStyleSet(eventinfo)`, true)}`;
        },
        listenerDeleteAllLearnedStyles = function () {
            return WuxSheetBackend.OnChange(
                [`${WuxDef.GetVariable("Forme_DeleteAllStyles")}`],
                `WuxWorkerStyles.DeleteAllLearnedStyles()`, false);
        },
        listenerDeleteListPerk = function () {
            return WuxSheetBackend.OnChange(
                [`${WuxDef.GetVariable("RepeatingPerks")}:${WuxDef.GetVariable("Forme_Delete")}`],
                `WuxWorkerPerks.DeleteListPerk(eventinfo)`, true);
        }
    return {
        Print: print
    }
}());

var GearBuilder = GearBuilder || (function () {
    'use strict';

    var
        print = function () {
            let output = "";
            output += listenerFindItemsButtons();
            output += listenerFindGearButtons();
            output += listenerFindGoodsButtons();
            output += listenerFindFoodButtons();
            output += listenerFindIngButtons();
            output += listenerDeleteGearItem();
            output += listenerAdjustItemCount();
            output += listenerBuyItemPopup();
            output += listenerDeleteFoodsItem();
            output += listenerFindConsumablesButtons();
            output += listenerEquipConsumable();
            output += listenerUnequipConsumable();
            output += listenerRemoveFromBelt();
            output += listenerLeaveModes();
            output += listenerConsumableUsedByApi();
            output += listenerDeleteRepeatingConsumable();
            output += listenerBuySyncedConsumable();
            output += listenerEquipRepeatingEquipment();
            output += listenerDeleteRepeatingEquipment();
            output += listenerUpdateEquipment();
            output += listenerRemoveAllEquipment();
            output += listenerUnequipAllGear();
            output += listenerUpdateConsumables();
            output += listenerRemoveAllConsumables();
            output += listenerUnequipAllConsumables();
            output += listenerSetGearOptions();
            output += listenerCraftingCatalog();
            return output;
        },
        // The Crafting card's New Project button (craftingHeader, WuxGS-Base.js) opens the
        // item popup in its crafting mode, and in there the category list (printCraftViewList)
        // and the tabs choosing what is listed (printCraftTabs).
        listenerCraftingCatalog = function () {
            return WuxSheetBackend.OnChange([WuxDef.GetVariable("Gear_NewProject")],
                `WuxWorkerInspectPopup.OpenCrafting()`, true)
                + WuxSheetBackend.OnChange(WuxCrafting.GetCategories().flatMap(category => [category.key]
                    .concat(category.subs.length > 1 ? category.subs.map(sub => `${category.key}_${sub.key}`) : []))
                    .map(key => WuxDef.GetVariable("Popup_CraftView", `item_${key}`)),
                `WuxWorkerInspectPopup.OpenCraftingCategory(eventinfo)`, true)
                + WuxCrafting.GetSections().map(section => section.key).concat(["ready"]).map(filter => WuxSheetBackend.OnChange([WuxDef.GetVariable("Popup_CraftView", filter)],
                `WuxWorkerInspectPopup.SetCraftingFilter("${filter}")`, true)).join("")
                + listenerCraftingSetup();
        },
        // A crafting card's Select button (printCatalogCraftSection) and the set-up beside the
        // cards (printCraftSetup): by hand or with magic, the material, how many, and Start
        // Project. Then the Crafting card's own Delete and Collect buttons (craftingProjects).
        listenerCraftingSetup = function () {
            let setupVar = suffix => WuxDef.GetVariable("Popup_CraftSetup", suffix);
            return WuxSheetBackend.OnChange([`${WuxDef.GetVariable("ItemPopupValues")}:${WuxDef.GetVariable("Popup_CraftCard", "pick")}`],
                `WuxWorkerInspectPopup.PickCraftingItem(eventinfo)`, true)
                + WuxSheetBackend.OnChange([setupVar("shop")], `WuxWorkerInspectPopup.OpenCraftShop()`, true)
                + listenerCraftShop()
                + ["hand", "magic"].map(way => WuxSheetBackend.OnChange([setupVar(way)],
                `WuxWorkerInspectPopup.SetCraftingWay("${way}")`, true)).join("")
                + WuxSheetBackend.OnChange(WuxCrafting.GetMaterials().map(material => setupVar(`mat_${material.key}`)),
                `WuxWorkerInspectPopup.SetCraftingMaterial(eventinfo)`, true)
                + WuxSheetBackend.OnChange([setupVar("up")], `WuxWorkerInspectPopup.StepCraftingCount(1)`, true)
                + WuxSheetBackend.OnChange([setupVar("down")], `WuxWorkerInspectPopup.StepCraftingCount(-1)`, true)
                + WuxSheetBackend.OnChange([setupVar("count")], `WuxWorkerInspectPopup.StepCraftingCount(0)`, true)
                + WuxSheetBackend.OnChange(Array.from({length: WuxCrafting.PickLines}, (empty, index) =>
                    ["up", "down", "num"].map(part => setupVar(`pick${part}${index + 1}`))).flat(),
                `WuxWorkerInspectPopup.PickCraftingGoods(eventinfo)`, true)
                + ["clear", "fill"].map(change => WuxSheetBackend.OnChange([setupVar(`pick${change}`)],
                `WuxWorkerInspectPopup.ChangeCraftingPicks("${change}")`, true)).join("")
                + WuxSheetBackend.OnChange([setupVar("pickturn")], `WuxWorkerInspectPopup.TurnCraftingPickPage()`, true)
                + WuxSheetBackend.OnChange([setupVar("start")], `WuxWorkerInspectPopup.StartCraftingProject()`, true)
                + WuxSheetBackend.OnChange([`${WuxDef.GetVariable("RepeatingCrafting")}:${WuxDef.GetVariable("Gear_Delete")}`],
                `WuxWorkerInspectPopup.DeleteCraftingProject(eventinfo)`, true)
                + WuxSheetBackend.OnChange([`${WuxDef.GetVariable("RepeatingCrafting")}:${WuxDef.GetVariable("Gear_Project", "collect")}`],
                `WuxWorkerInspectPopup.CollectCraftingProject(eventinfo)`, true);
        },
        // The shop page for a project's missing parts: its tab (printShopTab), its sidebar's
        // lines (printShopList), Select all missing, a part's sub category buttons
        // (printShopChoices) and Back to project.
        listenerCraftShop = function () {
            let shopVar = suffix => WuxDef.GetVariable("Popup_CraftShop", suffix);
            let output = WuxSheetBackend.OnChange([shopVar("return")], `WuxWorkerInspectPopup.OpenShopPage()`, true)
                + WuxSheetBackend.OnChange([shopVar("all")], `WuxWorkerInspectPopup.SelectAllShopParts()`, true)
                + WuxSheetBackend.OnChange([shopVar("back")], `WuxWorkerInspectPopup.LeaveCraftShop()`, true)
                + WuxSheetBackend.OnChange(Array.from({length: WuxCrafting.ShopChoices}, (empty, index) =>
                    `${WuxDef.GetVariable("ItemPopupValues")}:${shopVar(`pickgo${index + 1}`)}`),
                `WuxWorkerInspectPopup.OpenShopChoice(eventinfo)`, true);
            for (let i = 1; i <= WuxCrafting.ShopLines; i++) {
                output += WuxSheetBackend.OnChange([shopVar(`go${i}`)], `WuxWorkerInspectPopup.OpenShopPage(${i})`, true);
            }
            return output;
        },
        listenerFindItemsButtons = function () {
            let equipmentTypes = WuxDef.Filter([new DatabaseFilterData("group", "EquipmentType")]);
            let variables = equipmentTypes.map(def => def.getVariable());
            return WuxSheetBackend.OnChange(variables, `WuxWorkerGear.OpenFindItems(eventinfo)`, true);
        },
        listenerFindGearButtons = function () {
            let gearTypes = WuxDef.Filter([new DatabaseFilterData("group", "GearType")]);
            let variables = gearTypes.map(def => def.getVariable());
            return WuxSheetBackend.OnChange(variables, `WuxWorkerGear.OpenFindGear(eventinfo)`, true);
        },
        listenerFindGoodsButtons = function () {
            let goodsTypes = WuxDef.Filter([new DatabaseFilterData("group", "GoodsType")]);
            let variables = goodsTypes.map(def => def.getVariable());
            return WuxSheetBackend.OnChange(variables, `WuxWorkerGear.OpenFindGoodsForGear(eventinfo)`, true);
        },
        listenerFindFoodButtons = function () {
            let foodTypes = WuxDef.Filter([new DatabaseFilterData("group", "FoodType")]);
            let variables = foodTypes.map(def => def.getVariable());
            return WuxSheetBackend.OnChange(variables, `WuxWorkerGear.OpenFindFoodsItem(eventinfo)`, true);
        },
        listenerFindIngButtons = function () {
            let ingTypes = WuxDef.Filter([new DatabaseFilterData("group", "IngType")]);
            let variables = ingTypes.map(def => def.getVariable());
            return WuxSheetBackend.OnChange(variables, `WuxWorkerGear.OpenFindIngsItem(eventinfo)`, true);
        },
        // Quantity row -/+ on the four stored-item lists (ItemRepeaterDisplayBuilder.
        // printQuantity, WuxGS-FeatureDisplayBuilder.js).
        listenerAdjustItemCount = function () {
            let output = "";
            ["RepeatingGear", "RepeatingFoods", "RepeatingConsumables", "RepeatingEquipment"].forEach((repeaterName) => {
                let repeaterVar = WuxDef.GetVariable(repeaterName);
                output += WuxSheetBackend.OnChange([`${repeaterVar}:${WuxDef.GetVariable("Gear_CountUp")}`],
                    `WuxWorkerGear.AdjustItemCount(eventinfo, "${repeaterName}", 1)`, true);
                output += WuxSheetBackend.OnChange([`${repeaterVar}:${WuxDef.GetVariable("Gear_CountDown")}`],
                    `WuxWorkerGear.AdjustItemCount(eventinfo, "${repeaterName}", -1)`, true);
            });
            return output;
        },
        listenerDeleteGearItem = function () {
            return WuxSheetBackend.OnChange(
                [`repeating_gear:${WuxDef.GetVariable("Gear_Delete")}`],
                `WuxWorkerGear.DeleteGearItem(eventinfo)`, true);
        },
        // The Buy buttons of stored consumables, gear and food, and the popup they open
        // (printBuyItemOverlay, WuxGS-Base.js).
        listenerBuyItemPopup = function () {
            let buyDef = WuxDef.Get("Popup_BuyItem");
            let output = "";
            ["RepeatingConsumables", "RepeatingGear", "RepeatingFoods"].forEach((repeaterName) => {
                output += WuxSheetBackend.OnChange([`${WuxDef.GetVariable(repeaterName)}:${WuxDef.GetVariable("Gear_Buy")}`],
                    `WuxWorkerGear.OpenBuyItem(eventinfo, "${repeaterName}")`, true);
            });
            output += WuxSheetBackend.OnChange([buyDef.getVariable("up")], `WuxWorkerGear.StepBuyItem(1)`, true);
            output += WuxSheetBackend.OnChange([buyDef.getVariable("down")], `WuxWorkerGear.StepBuyItem(-1)`, true);
            output += WuxSheetBackend.OnChange([buyDef.getVariable("qty")], `WuxWorkerGear.StepBuyItem(0)`, true);
            output += WuxSheetBackend.OnChange([buyDef.getVariable("accept")], `WuxWorkerGear.ConfirmBuyItem()`, true);
            return output;
        },
        listenerDeleteFoodsItem = function () {
            return WuxSheetBackend.OnChange(
                [`${WuxDef.GetVariable("RepeatingFoods")}:${WuxDef.GetVariable("Gear_Delete")}`],
                `WuxWorkerGear.DeleteFoodsItem(eventinfo)`, true);
        },
        listenerFindConsumablesButtons = function () {
            let consuTypes = WuxDef.Filter([new DatabaseFilterData("group", "ConsuType")]);
            let variables = consuTypes.map(def => def.getVariable());
            return WuxSheetBackend.OnChange(variables, `WuxWorkerGear.OpenFindConsumables(eventinfo)`, true);
        },
        listenerEquipConsumable = function () {
            return WuxSheetBackend.OnChange(
                [`${WuxDef.GetVariable("RepeatingConsumables")}:${WuxDef.GetVariable("Gear_Equip")}`],
                `WuxWorkerGear.EquipConsumable(eventinfo)`, true);
        },
        // Going to another page leaves the Inventory page's Give, Sell or Delete Mode.
        listenerLeaveModes = function () {
            return WuxSheetBackend.OnChange([WuxDef.GetVariable("Page")], `WuxWorkerGear.LeaveModes()`, true);
        },
        // The belt tiles' × buttons (Gear page, Consumables), and their Delete in Delete Mode.
        // The API's Consume Resources writes the belt's build with setWithWorker after
        // using a consumable; this redraws the belt. Sheet worker writes are silent, so
        // the worker's own build writes never land here.
        listenerConsumableUsedByApi = function () {
            return WuxSheetBackend.OnChange([WuxDef.GetVariable("Gear_ConsumableSlot", WuxDef._build)],
                `WuxWorkerGear.RefreshBeltAfterUse()`, true);
        },
        listenerRemoveFromBelt = function () {
            let output = "";
            for (let i = 1; i <= 10; i++) {
                output += WuxSheetBackend.OnChange([WuxDef.GetVariable("Gear_BeltRemove", `${i}`)],
                    `WuxWorkerGear.RemoveFromBelt(eventinfo, ${i})`, true);
                output += WuxSheetBackend.OnChange([WuxDef.GetVariable("Gear_Delete", `belt${i}`)],
                    `WuxWorkerGear.DeleteFromBelt(eventinfo, ${i})`, true);
            }
            return output;
        },
        listenerUnequipConsumable = function () {
            let consuTypes = WuxDef.Filter([new DatabaseFilterData("group", "ConsuType")]);
            let output = "";
            for (let i = 0; i < consuTypes.length; i++) {
                let itemKeys = WuxItems.Filter(new DatabaseFilterData("group", consuTypes[i].getTitle()));
                for (let j = 0; j < itemKeys.length; j++) {
                    let item = itemKeys[j];
                    if (item == undefined) continue;
                    let countMod = item.technique.fieldName.replace(/_/g, "");
                    output += WuxSheetBackend.OnChange(
                        [WuxDef.GetVariable("Gear_Unequip", countMod)],
                        `WuxWorkerGear.UnequipConsumable(eventinfo, "${item.name}")`, true);
                }
            }
            return output;
        },
        listenerDeleteRepeatingConsumable = function () {
            return WuxSheetBackend.OnChange(
                [`${WuxDef.GetVariable("RepeatingConsumables")}:${WuxDef.GetVariable("Gear_Delete")}`],
                `WuxWorkerGear.DeleteConsumable(eventinfo)`, true);
        },
        listenerBuySyncedConsumable = function () {
            let consuTypes = WuxDef.Filter([new DatabaseFilterData("group", "ConsuType")]);
            let output = "";
            for (let i = 0; i < consuTypes.length; i++) {
                let itemKeys = WuxItems.Filter(new DatabaseFilterData("group", consuTypes[i].getTitle()));
                for (let j = 0; j < itemKeys.length; j++) {
                    let item = itemKeys[j];
                    if (item == undefined) continue;
                    let countMod = item.technique.fieldName.replace(/_/g, "");
                    output += WuxSheetBackend.OnChange(
                        [WuxDef.GetVariable("Gear_Buy", countMod)],
                        `WuxWorkerGear.BuySyncedConsumable(eventinfo, "${item.name}")`, true);
                }
            }
            return output;
        },
        listenerEquipRepeatingEquipment = function () {
            return `${WuxSheetBackend.OnChange(
                [`${WuxDef.GetVariable("RepeatingEquipment")}:${WuxDef.GetVariable("Gear_ItemIsEquipped", WuxDef._info)}`],
                `WuxWorkerGear.ToggleEquipRow(eventinfo)`, true)}`;
        },
        listenerDeleteRepeatingEquipment = function () {
            return `${WuxSheetBackend.OnChange(
                [`${WuxDef.GetVariable("RepeatingEquipment")}:${WuxDef.GetVariable("Gear_Delete")}`],
                `WuxWorkerGear.DeleteGear(eventinfo, "RepeatingEquipment")`, true)}`;
        },
        listenerUpdateEquipment = function () {
            return `${WuxSheetBackend.OnChange(
                [WuxDef.GetVariable("Gear_UpdateEquipment")],
                `WuxWorkerGear.UpdateEquipment(eventinfo)`, true)}`;
        },
        listenerRemoveAllEquipment = function () {
            return `${WuxSheetBackend.OnChange(
                [WuxDef.GetVariable("Gear_RemoveEquipment")],
                `WuxWorkerGear.RemoveAllEquipment(eventinfo)`, true)}`;
        },
        listenerUnequipAllGear = function () {
            return `${WuxSheetBackend.OnChange(
                [WuxDef.GetVariable("Gear_UnequipAll")],
                `WuxWorkerGear.UnequipAllGear(eventinfo)`, true)}`;
        },
        listenerUnequipAllConsumables = function () {
            return `${WuxSheetBackend.OnChange(
                [WuxDef.GetVariable("Gear_UnequipAll", "consumable")],
                `WuxWorkerGear.UnequipAllConsumables(eventinfo)`, true)}`;
        },
        listenerUpdateConsumables = function () {
            return `${WuxSheetBackend.OnChange(
                [WuxDef.GetVariable("Gear_UpdateConsumables")],
                `WuxWorkerGear.UpdateConsumables(eventinfo)`, true)}`;
        },
        listenerRemoveAllConsumables = function () {
            return `${WuxSheetBackend.OnChange(
                [WuxDef.GetVariable("Gear_RemoveConsumables")],
                `WuxWorkerGear.RemoveAllConsumables(eventinfo)`, true)}`;
        },
        listenerSetGearOptions = function () {
            let output = "";
            
            let weaponSlotDef = WuxDef.Get("Gear_WeaponSlot");
            output += WuxSheetBackend.OnChange([weaponSlotDef.getVariable(1 + WuxDef._build)],
                `WuxWorkerGear.UnequipSetGear(eventinfo, 1, "${weaponSlotDef.getVariable(1)}")`, true);
            output += WuxSheetBackend.OnChange([weaponSlotDef.getVariable(1 + WuxDef._info)],
                `WuxWorkerGear.InspectSetGear(eventinfo, 1, "${weaponSlotDef.getVariable(1)}")`, true);
            
            let equipSlotDef = WuxDef.Get("Gear_EquipmentSlot");
            for (let i = 1; i <= 9; i++) {
                output += WuxSheetBackend.OnChange([equipSlotDef.getVariable(i + WuxDef._build)],
                    `WuxWorkerGear.UnequipSetGear(eventinfo, ${i}, "${equipSlotDef.getVariable(i)}")`, true);
                output += WuxSheetBackend.OnChange([equipSlotDef.getVariable(i + WuxDef._info)],
                    `WuxWorkerGear.InspectSetGear(eventinfo, ${i}, "${equipSlotDef.getVariable(i)}")`, true);
            }

            return output;
        }
    return {
        Print: print
    }
}());

var ActionBuilder = ActionBuilder || (function () {
    'use strict';

    var
        print = function () {
            let output = "";
            output += listenerEnterActionsPage();
            output += listenerBasicTechniques();
            output += listenerBasicTechniqueFoldButtons();
            output += listenerNextTurnStep();
            output += listenerPickFilters();
            output += listenerJobFilter();
            output += listenerHideUnusableTechniques();
            output += listenerClearSpendingWarning();
            output += listenerAncestryTechniques();
            output += listenerCustomTechniques();
            output += listenerFormeButtonActions();
            output += listenerRefreshBasicActions();
            output += listenerRecommendedStyles();
            output += listenerStyleAutoFilterButtons();
            output += listenerStylesPageButtons();
            output += listenerShowAllTechniqueEffects();
            output += listenerHideAllTechniqueEffects();
            return output;
        },
        listenerEnterActionsPage = function () {
            return WuxSheetBackend.OnChange([WuxDef.GetVariable("Page")], `WuxWorkerActions.OnEnterActionsPage(eventinfo);\n`, true);
        },
        // The notice of a refused choice goes away on another page, and once overspending is allowed.
        listenerClearSpendingWarning = function () {
            return WuxSheetBackend.OnChange([WuxDef.GetVariable("Page"), WuxDef.GetVariable("Forme_AllowOverspending")],
                `WuxSpendingLimit.ClearWarning()`, true);
        },
        // The basic actions' printed cards (buildBasicTechnique, WuxGS-Base.js).
        listenerBasicTechniques = function () {
            let techniques = WuxTechSections.GetBasicTechniques();
            let getVariables = (list, suffix) => list.map(technique => WuxTechSections.GetBasicVariable(technique, suffix));
            let moreInfoSuffixes = ["_moreinfo_action", "_moreinfo_range", "_moreinfo_traits", "_moreinfo_core", "_moreinfo_check", "_moreinfo_willbreak"];
            return WuxSheetBackend.OnChange(moreInfoSuffixes.flatMap(suffix => getVariables(techniques, suffix)),
                `WuxWorkerActions.OpenBasicTechniqueMoreInfo(eventinfo)`, true);
        },
        listenerCustomTechniques = function () {
            let getButton = (suffix, handler) => WuxSheetBackend.OnChange([WuxCustomTechs.GetVariable(suffix)], `WuxWorkerActions.${handler}(eventinfo)`, true);
            let groupVariables = Array.from({length: WuxCustomTechs.EffectCount}, (_, i) => WuxCustomTechs.GetVariable(`_e${i + 1}group`));
            return WuxSheetBackend.OnChange(groupVariables, `WuxWorkerActions.ChangeCustomTechniqueGroup(eventinfo)`, true)
                + getButton("_new", "NewCustomTechnique") + getButton("_save", "SaveCustomTechnique")
                + getButton("_close", "CloseCustomTechnique") + getButton("_delete", "DeleteCustomTechnique")
                + WuxSheetBackend.OnChange([`${WuxDef.GetVariable("RepeatingCustomTech")}:${WuxDef.GetVariable("Action_SetData", "_edit")}`],
                    `WuxWorkerActions.EditCustomTechnique(eventinfo)`, true);
        },
        listenerFormeButtonActions = function () {
            let output = "";

            let formeTechniqueDef = WuxDef.Get("Action_FormeTechniques");
            let refreshField = formeTechniqueDef.getVariable(WuxDef._refresh);
            output += `${WuxSheetBackend.OnChange([refreshField], `WuxWorkerActions.RefreshAllFormeActions()`, false)}`;
            let loadFormeField = WuxDef.GetVariable("Action_FormeLoad");
            output += `${WuxSheetBackend.OnChange([loadFormeField], `WuxWorkerActions.LoadFormeActions()`, false)}`;
            return output;
        },
        listenerRefreshBasicActions = function () {
            let output = "";

            output += `${WuxSheetBackend.OnChange([`${WuxDef.GetVariable("RefreshTech")}`],
                `WuxWorkerActions.RemoveAllOldStyleData()`, false)}`;
            return output;
        },
        // Style browsing only: the Techniques section's own filters are applied by the
        // stylesheet (WuxTechSections.FilterRows) and need no listener, except to pick the
        // Job filter's job (listenerJobFilter).
        listenerRecommendedStyles = function () {
            return WuxSheetBackend.OnChange([WuxDef.GetVariable("Forme_RecommendedStyles")],
                `WuxWorkerInspectPopup.OpenRecommendedStylesInspection()`, true);
        },
        // The Styles page (DisplayStylesPage, WuxGS-Base.js) and the style popup's
        // style view: a skill card's Browse button (also the popup's skill tab), a
        // learned style's remove, the popup's Select Style button, and the untake
        // warning's confirm button.
        listenerStylesPageButtons = function () {
            let cards = WuxStyleSets.GetStyleSkillDefinitions().concat([WuxDef.Get("Forme_GeneralStyles")]);
            let styles = WuxDef.Filter([new DatabaseFilterData("group", "TechAutoFilter")]).filter(definition => WuxStyleSets.IsStyleKey(definition.name));
            let confirmDef = WuxDef.Get("Popup_SkillConfirm");
            return `${WuxSheetBackend.OnChange(cards.map(definition => definition.getVariable("_stylebrowse")),
                `WuxWorkerInspectPopup.OpenSkillStyles(eventinfo)`, true)}
                ${WuxSheetBackend.OnChange(styles.map(definition => definition.getVariable("_remove")),
                `WuxWorkerStyles.ForgetStyle(eventinfo)`, true)}
                ${WuxSheetBackend.OnChange(styles.map(definition => definition.getVariable("_view")),
                `WuxWorkerInspectPopup.OpenLearnedStyle(eventinfo)`, true)}
                ${WuxSheetBackend.OnChange([WuxDef.GetVariable("Popup_StyleView", "learnedbrowse")],
                `WuxWorkerInspectPopup.OpenLearnedStyles()`, true)}
                ${WuxSheetBackend.OnChange([WuxDef.GetVariable("Popup_StyleView", "forget")],
                `WuxWorkerInspectPopup.SelectViewedStyle(eventinfo)`, true)}
                ${WuxSheetBackend.OnChange(styles.map(definition => definition.getVariable("_cartx")),
                `WuxWorkerInspectPopup.ToggleCartStyle(eventinfo)`, true)}
                ${WuxSheetBackend.OnChange(WuxStyleSets.GetStyleSkillDefinitions().map(definition => definition.getVariable("_styletake")),
                `WuxWorkerInspectPopup.TakeViewedSkill(eventinfo)`, true)}
                ${WuxSheetBackend.OnChange([WuxDef.GetVariable("Popup_StyleView", "select")],
                `WuxWorkerInspectPopup.SelectViewedStyle(eventinfo)`, true)}
                ${WuxSheetBackend.OnChange([confirmDef.getVariable("accept")],
                `WuxWorkerStyles.AcceptUntakeSkill()`, true)}`;
        },
        listenerStyleAutoFilterButtons = function () {
            let autoFilters = WuxDef.Filter([new DatabaseFilterData("group", "TechAutoFilter")]);
            let groupVariableNames = [];
            for (let i = 0; i < autoFilters.length; i++) {
                groupVariableNames.push(autoFilters[i].getVariable());
            }
            return WuxSheetBackend.OnChange(groupVariableNames, `WuxWorkerInspectPopup.OpenStyleFilterTechniqueInspection(eventinfo)`, true);
        },
        // Show Basic Actions/Hide Basic Actions (buildFilterButtons, WuxGS-Base.js).
        listenerBasicTechniqueFoldButtons = function () {
            return [true, false].map(isShowing => WuxSheetBackend.OnChange(
                [WuxTechSections.GetBasicFoldButtonVariable(isShowing)],
                `WuxWorkerActions.SetBasicTechniquesFolded(${!isShowing})`, false)).join("");
        },
        // The Next Step button at the bottom of the techniques (buildTurnButtons, WuxGS-Base.js).
        listenerNextTurnStep = function () {
            return WuxSheetBackend.OnChange([WuxDef.GetVariable("Action_NextStep")], `WuxWorkerActions.OpenTurnFilter()`, false);
        },
        // The Styles and Job filters' dropdowns (buildPickFilter, WuxGS-Base.js).
        listenerPickFilters = function () {
            return WuxTechSections.PickFilters.map((pickFilter) => {
                let variables = [];
                for (let i = 0; i <= WuxTechSections.PickFilterCount; i++) {
                    variables.push(WuxTechSections.GetPickVariable(pickFilter, `_pick${i}`));
                }
                return WuxSheetBackend.OnChange(variables, `WuxWorkerActions.PickFilterOption(eventinfo, "${pickFilter.filterName}")`, true)
                    + WuxSheetBackend.OnChange([WuxTechSections.GetPickVariable(pickFilter, "_open")], `WuxWorkerActions.CheckPickFilters()`, false);
            }).join("");
        },
        // The Job filter always opens on the equipped job.
        listenerJobFilter = function () {
            return WuxSheetBackend.OnChange([WuxDef.GetVariable("Action_FormeTechniques", "FilterPreset")],
                `WuxWorkerActions.OpenJobFilter(eventinfo)`, true);
        },
        // The sidebar's Settings switch (buildSettingsSection, WuxGS-MainSheet.js).
        listenerHideUnusableTechniques = function () {
            return WuxSheetBackend.OnChange([WuxDef.GetVariable("Forme_HideUnusableTechniques")], `WuxWorkerActions.RefreshShownTechniques()`, false);
        },
        // Techniques for another ancestry are hidden (FormeTechniqueDatabase.isShown).
        listenerAncestryTechniques = function () {
            return WuxSheetBackend.OnChange([WuxDef.GetVariable("Ancestry")], `WuxWorkerActions.RefreshShownTechniques()`, false);
        },
        // Forme_ShowAllEffects/Forme_HideAllEffects (buildFilterButtons) -
        // bulk-toggles every technique card's own Show/Hide Effects state.
        listenerShowAllTechniqueEffects = function () {
            let showAllEffectsDef = WuxDef.Get("Forme_ShowAllEffects");
            return WuxSheetBackend.OnChange([showAllEffectsDef.getVariable()], `WuxWorkerActions.ShowAllTechniqueEffects()`, false);
        },
        listenerHideAllTechniqueEffects = function () {
            let hideAllEffectsDef = WuxDef.Get("Forme_HideAllEffects");
            return WuxSheetBackend.OnChange([hideAllEffectsDef.getVariable()], `WuxWorkerActions.HideAllTechniqueEffects()`, false);
        }
    return {
        Print: print
    }
}());

var PopupBuilder = PopupBuilder || (function () {
    'use strict';

    var
        print = function () {
            let output = "";
            output += listenerOpenSubMenu();
            output += listenerCloseSubMenu();
            output += listenerClosePopup();
            output += listenerUpdateRepeatingItemInspectPopupItems();
            output += listenerCatalogTechniqueSelectButton();
            output += listenerViewPerk();
            output += listenerOpenItemSubCategory();
            output += listenerCatalogSearch();
            output += listenerItemTechniqueSections();
            output += listenerToggleItemSelected();
            output += listenerInspectPopupButtons();
            output += listenerOpenManual();
            output += listenerOpenCurrency();
            output += listenerCloseManual();
            output += listenerOpenManualForStatus();
            output += listenerOpenManualForSkillExpertise();
            output += listenerOpenManualForHarmony();
            output += listenerHarmony();
            output += listenerOpenManualForJobRoles();
            output += listenerOpenManualForLanguages();
            output += listenerOpenManualForStyleFilterOptions();
            output += listenerOpenManualForOrigin();
            output += listenerOpenManualForFields();
            output += listenerOpenManualForAffinity();
            output += listenerOpenManualForStatSummary();
            output += listenerOpenStatMoreInfo();
            output += listenerOpenLoreMoreInfo();
            output += listenerOpenGeneralLoreMoreInfo();
            output += listenerOpenTechniqueMoreInfo();
            output += listenerOpenTechniqueFixedMoreInfo();
            output += listenerOpenItemMoreInfo();
            return output;
        },
        listenerOpenSubMenu = function () {
            let groupVariableNames = [];
            groupVariableNames.push(WuxDef.GetVariable("Note_OpenNotebookActions"));
            
            let notebookCount = parseInt(WuxDef.Get("Note_NotebookCount").formula.getValue());
            for (let i = 0; i < notebookCount; i++) {
                groupVariableNames = groupVariableNames.concat([WuxDef.GetVariable("Note_NotebookActions", i)]);
            }
            groupVariableNames = groupVariableNames.concat([`${WuxDef.GetVariable("RepeatingJobStyles")}:${WuxDef.GetVariable("Forme_Actions")}`]);
            groupVariableNames = groupVariableNames.concat([`${WuxDef.GetVariable("RepeatingAdvancedStyles")}:${WuxDef.GetVariable("Forme_Actions")}`]);
            groupVariableNames = groupVariableNames.concat([`${WuxDef.GetVariable("RepeatingStyles")}:${WuxDef.GetVariable("Forme_Actions")}`]);
            let jobEquipSlotDef = WuxDef.Get("Forme_JobSlot");
            let arteformSlotDef = WuxDef.Get("Forme_AdvancedSlot");
            let advancedSlotDef = WuxDef.Get("Forme_StyleSlot");
            for (let i = 1; i <= 6; i++) {
                if (i <= 3) {
                    groupVariableNames = groupVariableNames.concat([jobEquipSlotDef.getVariable(i + WuxDef._submenu), 
                        arteformSlotDef.getVariable(i + WuxDef._submenu)]);
                }
                groupVariableNames = groupVariableNames.concat([advancedSlotDef.getVariable(i + WuxDef._submenu)]);
            }

            // let basicStyleFilters = WuxDef.Filter([new DatabaseFilterData("group", "BasicStyleGroup")]);
            // for (let i = 0; i < basicStyleFilters.length; i++) {
            //     let techniquesFilterData = WuxTechs.Filter([new DatabaseFilterData("style", basicStyleFilters[i].getTitle())]);
            //     for (let j = 0; j < techniquesFilterData.length; j++) {
            //         let techDef = techniquesFilterData[j].createDefinition(WuxDef.Get("Technique"));
            //         groupVariableNames = groupVariableNames.concat([techDef.getVariable(WuxDef._submenu)]);
            //     }
            // }

            let actionFieldName = `${WuxDef.GetVariable("Gear")}-${WuxDef.GetVariable("ItemAction")}`;
            groupVariableNames = groupVariableNames.concat([`${WuxDef.GetVariable("RepeatingEquipment")}:${actionFieldName}`]);
            groupVariableNames = groupVariableNames.concat([`${WuxDef.GetVariable("RepeatingConsumables")}:${actionFieldName}`]);
            groupVariableNames = groupVariableNames.concat([`${WuxDef.GetVariable("RepeatingFoods")}:${actionFieldName}`]);
            
            for (let i = 1; i <= 3; i++) {
                groupVariableNames = groupVariableNames.concat([`${WuxDef.GetVariable("RepeatingJobTech", i)}:${WuxDef.GetVariable("Action_Actions")}`]);
            }
            for (let i = 1; i <= 9; i++) {
                groupVariableNames = groupVariableNames.concat([`${WuxDef.GetVariable("RepeatingAdvTech", i)}:${WuxDef.GetVariable("Action_Actions")}`]);
            }
            groupVariableNames = groupVariableNames.concat([`${WuxDef.GetVariable("RepeatingGearTech")}:${WuxDef.GetVariable("Action_Actions")}`]);
            groupVariableNames = groupVariableNames.concat([`${WuxDef.GetVariable("RepeatingConsumables")}:${WuxDef.GetVariable("Action_Actions")}`]);
            groupVariableNames = groupVariableNames.concat([`${WuxDef.GetVariable("RepeatingBasicActions")}:${WuxDef.GetVariable("Action_Actions")}`]);
            groupVariableNames = groupVariableNames.concat([`${WuxDef.GetVariable("RepeatingBasicRecovery")}:${WuxDef.GetVariable("Action_Actions")}`]);
            groupVariableNames = groupVariableNames.concat([`${WuxDef.GetVariable("RepeatingBasicAttack")}:${WuxDef.GetVariable("Action_Actions")}`]);
            groupVariableNames = groupVariableNames.concat([`${WuxDef.GetVariable("RepeatingBasicSocial")}:${WuxDef.GetVariable("Action_Actions")}`]);
            groupVariableNames = groupVariableNames.concat(WuxDef.GetGroupVariables(new DatabaseFilterData("group", "Job"), WuxDef._expand));
            
            let output = `WuxWorkerGeneral.OpenSubMenu(eventinfo)`;
            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerCloseSubMenu = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("Popup_SubMenuActive")}`];
            let output = `WuxWorkerGeneral.CloseSubMenu()`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, false);
        },
        listenerClosePopup = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("Popup_PopupActive")}`];
            let output = `WuxWorkerGeneral.ClosePopup(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, false);
        },
        listenerInspectPopupButtons = function () {
            return `${WuxSheetBackend.OnChange([`${WuxDef.GetVariable("Popup_InspectAddClick")}`],
                `WuxWorkerInspectPopup.AddSelectedInspectElement()`, false)}
                ${WuxSheetBackend.OnChange([`${WuxDef.GetVariable("Popup_InspectAddClick", "2")}`],
                `WuxWorkerInspectPopup.AddSelectedInspectElement2()`, false)}
                ${listenerCartRemoveButtons()}`;
        },
        // The catalog popup's Selected sidebar: each line's remove, - and +, and typed amount
        // (InspectionPopup.printCartSidebar, WuxGS-Base.js).
        listenerCartRemoveButtons = function () {
            let output = "";
            for (let i = 1; i <= 20; i++) {
                output += WuxSheetBackend.OnChange([WuxDef.GetVariable("Popup_CartRemove", `${i}`)],
                    `WuxWorkerInspectPopup.RemoveCartEntry(${i})`, true);
                output += WuxSheetBackend.OnChange([WuxDef.GetVariable("Popup_CartStep", `Up${i}`)],
                    `WuxWorkerInspectPopup.StepCartEntry(${i}, 1)`, true);
                output += WuxSheetBackend.OnChange([WuxDef.GetVariable("Popup_CartStep", `Down${i}`)],
                    `WuxWorkerInspectPopup.StepCartEntry(${i}, -1)`, true);
                output += WuxSheetBackend.OnChange([WuxDef.GetVariable("Popup_CartStep", `Set${i}`)],
                    `WuxWorkerInspectPopup.TypeCartEntry(${i}, eventinfo)`, true);
            }
            return output;
        },
        // Old select-list flow only (every popup type except the technique catalog,
        // which has its own repeater/select button below) - "ItemPopupValues".
        listenerUpdateRepeatingItemInspectPopupItems = function () {
            let repeatingSection = WuxDef.GetVariable("ItemPopupValues");
            let groupVariableNames = [
                `${repeatingSection}:${WuxDef.GetVariable("Popup_ItemSelectIsOn")}`
            ];
            let output = `WuxWorkerInspectPopup.SelectInspectionItemFromActiveGroup(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        // Catalog cards' Select button (TechRequirement's max slot - see
        // printCatalogSelectSection, WuxGS-Base.js), scoped to the technique
        // catalog's own dedicated "TechPopupValues" repeater. Reuses the same
        // handler as the old select-list's click container above - both just need
        // eventinfo.sourceAttribute to find the row id (selectInspectionItemFromActiveGroup,
        // Worker-InspectPopup.js).
        listenerCatalogTechniqueSelectButton = function () {
            let repeatingSection = WuxDef.GetVariable("TechPopupValues");
            let baseDef = WuxDef.Get("Action");
            let catalogSelectVar = baseDef.getVariable(`-${WuxDef.GetVariable("TechRequirement", WuxDef._max)}`);
            let groupVariableNames = [`${repeatingSection}:${catalogSelectVar}`];
            let output = `WuxWorkerInspectPopup.SelectInspectionItemFromActiveGroup(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        // The item view's list (printItemViewList, WuxGS-Base.js): a button per sub category.
        listenerOpenItemSubCategory = function () {
            let variables = WuxGearSets.GetTypes().flatMap(type =>
                WuxGearSets.GetSubCategories(type).map(sub => type.getVariable(WuxGearSets.GetButtonSlot(sub))));
            return WuxSheetBackend.OnChange(variables, `WuxWorkerInspectPopup.OpenItemSubCategory(eventinfo)`, true);
        },
        // The item and style catalogs' search box, its x, its sidebar's lines and the See all
        // button (printCatalogSearch, printSearchList and printSearchHead, WuxGS-Base.js).
        listenerCatalogSearch = function () {
            let searchDef = WuxDef.Get("Popup_CatalogSearch");
            let output = WuxSheetBackend.OnChange([searchDef.getVariable()], `WuxWorkerInspectPopup.SearchCatalog(eventinfo.newValue || "")`, true)
                + WuxSheetBackend.OnChange([searchDef.getVariable("clear")], `WuxWorkerInspectPopup.SearchCatalog("")`, true)
                + WuxSheetBackend.OnChange([searchDef.getVariable("all")], `WuxWorkerInspectPopup.OpenWholeSearchPage()`, true);
            for (let i = 1; i <= 100; i++) {
                output += WuxSheetBackend.OnChange([searchDef.getVariable(`go${i}`)], `WuxWorkerInspectPopup.OpenSearchLine(${i})`, true);
            }
            return output;
        },
        // The perk view's list (printPerkViewList, WuxGS-Base.js): a button per perk,
        // and the header's Select and Take skill (printPerkViewHead).
        listenerViewPerk = function () {
            let names = WuxPerks.Filter([new DatabaseFilterData("group", "Branch Perks")])
                .concat(WuxPerks.Filter([new DatabaseFilterData("group", "Perk Technique")]).filter(perk => perk.tab))
                .map(perk => perk.name).concat(["Skill Points"]);
            return WuxSheetBackend.OnChange(names.map(name => WuxDef.GetVariable("Popup_PerkView", `item_${Format.ToFieldName(name)}`)),
                `WuxWorkerInspectPopup.ViewPerk(eventinfo)`, true)
                + WuxSheetBackend.OnChange([WuxDef.GetVariable("Popup_PerkView", "select")],
                `WuxWorkerInspectPopup.SelectViewedPerk(eventinfo)`, true)
                + WuxSheetBackend.OnChange([WuxDef.GetVariable("Popup_PerkView", "takeskill")],
                `WuxWorkerInspectPopup.TakeViewedPerkSkill()`, true);
        },
        // Item catalog card's Select button (printCatalogItemFullDisplay,
        // WuxGS-Base.js) on Popup_ItemSelectCount's "2" slot: puts the item in the
        // cart or takes it out (toggleItemSelected, Worker-InspectPopup.js).
        listenerToggleItemSelected = function () {
            let repeaterVar = WuxDef.GetVariable("ItemPopupValues");
            let selectVar = WuxDef.GetVariable("Popup_ItemSelectCount", "2");
            return WuxSheetBackend.OnChange([`${repeaterVar}:${selectVar}`],
                `WuxWorkerInspectPopup.ToggleItemSelected(eventinfo)`, true);
        },
        listenerItemTechniqueSections = function () {
            let output = "";
            for (let repeaterId of ["RepeatingEquipment", "RepeatingGear", "RepeatingFoods", "RepeatingConsumables"]) {
                output += listenerPopulateItemTechniqueOnOpen(repeaterId);
            }
            return output;
        },
        // The Gear page's Equipment, Gear and Food rows show the item's technique
        // whenever the row is open (no Show Technique toggle - itemRow, WuxGS-Base.js),
        // so opening the row (Gear_ItemOpen) is what fills that technique in.
        listenerPopulateItemTechniqueOnOpen = function (repeaterId) {
            return WuxSheetBackend.OnChange([`${WuxDef.GetVariable(repeaterId)}:${WuxDef.GetVariable("Gear_ItemOpen")}`],
                `WuxWorkerInspectPopup.PopulateItemAssociatedTechnique(eventinfo, "${repeaterId}")`, true);
        },
        // The Inventory header's wealth chip (buildSideTab, WuxGS-MainSheet.js).
        listenerOpenCurrency = function () {
            return WuxSheetBackend.OnChange([WuxDef.GetVariable("Page_Sidebar", "_currency")],
                `WuxWorkerGeneral.OpenCurrency(eventinfo, ${JSON.stringify(WuxSheetSidebar.GetOpenCurrencyUpdates())})`, true);
        },
        // The nav-row "?" button (WuxGS-Base.js's buildManualOpenButton) - same
        // single-attribute popup-open trigger as listenerSeeAllPerkTechniques
        // above, just for the Manual popup instead of the technique catalog.
        listenerOpenManual = function () {
            let groupVariableNames = [WuxDef.GetVariable("Popup_ManualOpen")];
            let output = `WuxWorkerManual.OpenManual(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        // The Manual is its own independent popup (WuxGS-Base.js's
        // printManualPopupOverlay), not part of the shared Popup_PopupActive
        // overlay/listenerClosePopup dispatch Inspect/Filter use - its Exit button
        // and backdrop-click both write directly to Popup_ManualActive, same
        // convention as those popups' own Popup_XPopupActive flags, so this just
        // watches that attribute directly instead of going through a shared name
        // dispatch.
        listenerCloseManual = function () {
            let groupVariableNames = [WuxDef.GetVariable("Popup_ManualActive")];
            let output = `WuxWorkerManual.Close(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, false);
        },
        // Generic dispatcher for "click a definition's own _moreinfo button,
        // open the Manual straight to that definition's own description" -
        // same shape as the original listenerOpenManualForStatus (below), just
        // parameterized on an arbitrary definitions list instead of always
        // re-deriving the Status filter. Not gated on eventinfo.newValue -
        // these buttons have no other CSS tied to their checkbox, so both the
        // check and the matching uncheck are fine to treat as "open the
        // Manual". hasEvents is true since, with several definitions sharing
        // one listener, eventinfo.sourceAttribute is the only way to tell
        // which one actually fired.
        // useConcatenatedTrigger (optional) - def.getVariable(WuxDef._moreinfo)
        // only actually produces a distinct attribute when the definition's own
        // variable template has {0}/{1} placeholders to substitute the suffix
        // into (DefinitionData.getVariable does a plain string .replace against
        // those literal placeholders - no placeholders means the suffix argument
        // is silently dropped). Most definitions used for a Manual button have
        // them (they're already parameterized for other suffixes elsewhere), but
        // plain one-off fields like the Origin tab's (SheetName, FullName, ...)
        // don't, so getVariable(WuxDef._moreinfo) there just returns the exact
        // same attribute as the field's own value - meaning editing the field
        // itself fired this listener too. true builds the trigger by direct
        // string concatenation instead (def.getVariable() + WuxDef._moreinfo),
        // which is safe and unique regardless of the template.
        listenerOpenManualForDefinitions = function (definitions, useConcatenatedTrigger) {
            let getTrigger = useConcatenatedTrigger
                ? (def) => `${def.getVariable()}${WuxDef._moreinfo}`
                : (def) => def.getVariable(WuxDef._moreinfo);
            let groupVariableNames = definitions.map(getTrigger);
            if (groupVariableNames.length === 0) {
                return "";
            }
            let cases = definitions.map(def =>
                `case "${getTrigger(def)}": WuxWorkerManual.OpenManualWithDefinitions(["${def.name}"]); break;`
            ).join(" ");
            let output = `switch (eventinfo.sourceAttribute) { ${cases} }`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        // Character Overview's status effect "More Info" buttons (WuxGS-Base.js's
        // openManualButton) - reuses each status definition's own _moreinfo
        // attribute, same filter (group Status, presetStatus, not hasRanks) as
        // the generator uses to decide which statuses get this button at all, so
        // this only binds to attributes that actually exist in the HTML.
        listenerOpenManualForStatus = function () {
            let presetStatusDefs = WuxDef.Filter([new DatabaseFilterData("group", "Status")])
                .filter(def => def.presetStatus && !def.hasRanks);
            return listenerOpenManualForDefinitions(presetStatusDefs);
        },
        // The Styles page skill cards' Expertise info button (DisplayStylesPage's
        // buildExpertiseRow, WuxGS-Base.js).
        listenerOpenManualForSkillExpertise = function () {
            return listenerOpenManualForDefinitions([WuxDef.Get("SkillExpertise")]);
        },
        // Character Overview's Harmony "More Info" buttons (WuxGS-Base.js's
        // resources) - now reuse the same openManualButton markup as Status
        // above instead of WuxSheetMain.MoreInfo's pure-CSS inline reveal, so
        // this needs its own listener the same shape as
        // listenerOpenManualForStatus. Same list of Dantian the
        // generator uses to decide which defs get the button at all - unlike
        // Status, every Dantian gets one, no presetStatus/hasRanks split.
        listenerOpenManualForHarmony = function () {
            return listenerOpenManualForDefinitions(WuxHarmony.GetDantian());
        },
        // A Dantian opens only while those below it are open, and closing one closes those above.
        listenerHarmony = function () {
            return WuxSheetBackend.OnChange(WuxHarmony.GetVariables(), `WuxWorkerGeneral.SettleHarmony()`, true);
        },
        // Jobs page's role/sub-role buttons (WuxGS-Advancement.js's
        // buildJobDescription) - same conversion, dropping the old hover
        // tooltip (WuxSheetMain.Tooltip.Inline). Every group JobGroup def
        // gets one, matching buildRolesInfo's own unfiltered list (the
        // Jobs page's own help-section role summary).
        listenerOpenManualForJobRoles = function () {
            let jobGroupDefs = WuxDef.Filter([new DatabaseFilterData("group", "JobGroup")]);
            return listenerOpenManualForDefinitions(jobGroupDefs);
        },
        // Knowledge page's Language section (WuxGS-Advancement.js's
        // buildLanguage) - same conversion, dropping the old MoreInfo/LessInfo
        // inline toggle. Every group Language def gets one.
        listenerOpenManualForLanguages = function () {
            let languageDefs = WuxDef.Filter([new DatabaseFilterData("group", "Language")]);
            return listenerOpenManualForDefinitions(languageDefs);
        },
        // Actions page's Style filter options (WuxGS-Base.js's
        // buildStyleFilterCheckboxes) - same conversion, dropping the old
        // MoreInfo/LessInfo inline toggle.
        listenerOpenManualForStyleFilterOptions = function () {
            return listenerOpenManualForDefinitions([WuxDef.Get("Forme_ShowFromNonElement"), WuxDef.Get("Forme_ShowLevelRestricted")]);
        },
        // Character Details page's Origin tab (CharacterBackgroundBuilder,
        // Generator/WuxGS-CharacterDetailsBuilder.js) - every Build* field
        // label there was converted to a Manual button (useManualButton=true
        // passed through WuxDefinition.BuildHeader). This is a fixed,
        // explicit list matching that builder's own field definitions one for
        // one, since Origin's fields are pulled by name rather than through a
        // WuxDef.Filter(...) the way Stat Summary's are below.
        listenerOpenManualForOrigin = function () {
            let originFieldNames = [
                "Title_IsPlayer", "Title_EpicVitality", "Title_EpicPotency", "CharSheetName", "SheetName", "FullName", "Ancestry", "Ethnicity", "QuickDescription",
                "Title", "Age", "Gender", "HomeRegion", "Backstory",
                "Level", "CR", "Potency", "Title_StartingJin",
                "Title_Name", "Title_FamilyName", "Note_GenGender", "Note_GenHomeRegion", "Note_GenPersonality", "Note_GenMotivation",
                "Soc_Personality", "Soc_Motivation"
            ];
            let definitions = originFieldNames.map(name => WuxDef.Get(name));
            // true - see listenerOpenManualForDefinitions' own comment. Most of
            // these (SheetName, FullName, Ancestry, Ethnicity, QuickDescription,
            // Age, Gender, HomeRegion, Backstory, CharSheetName) have plain,
            // non-suffixable variable templates. Affinity is handled separately
            // below (listenerOpenManualForAffinity) since its button needs to
            // open more than just its own definition.
            return listenerOpenManualForDefinitions(definitions, true);
        },
        // The Character page's and Training card's field titles (buildHeader, WuxGS-MainSheet.js)
        // that no other listener covers: Full Name, Level and CR share Origin's above, and
        // Vitality and Surge have listenerOpenStatMoreInfo.
        listenerOpenManualForFields = function () {
            return listenerOpenManualForDefinitions(["DisplayName", "XP", "PP", "Cmb_Wounds", "BonusTraining"].map(name => WuxDef.Get(name)), true);
        },
        // Affinity's own More Info button (CharacterBackgroundBuilder's
        // affinityField, WuxGS-CharacterDetailsBuilder.js) - opens its own
        // description plus every element's (Wood/Fire/Earth/Metal/Water), not
        // just Affinity's own entry, so it can't share
        // listenerOpenManualForOrigin's generic one-definition-per-field
        // dispatch. Trigger built the same way buildHeader (WuxGS-MainSheet.js)
        // mints it for every useManualButton field - direct concatenation, not
        // the {0}/{1} template (Affinity's own variable only has room for one
        // suffix, "affinity{0}", but buildHeader doesn't special-case that).
        listenerOpenManualForAffinity = function () {
            let affinityDef = WuxDef.Get("Affinity");
            let trigger = `${affinityDef.getVariable()}${WuxDef._moreinfo}`;
            let manualNames = ["Affinity", "Wood", "Fire", "Earth", "Metal", "Water"].map(name => `"${name}"`).join(", ");
            let output = `switch (eventinfo.sourceAttribute) { case "${trigger}": WuxWorkerManual.OpenManualWithDefinitions([${manualNames}]); break; }`;
            return WuxSheetBackend.OnChange([trigger], output, true);
        },
        // Also the Attributes' titles on the build pages (printAttribute,
        // WuxGS-Advancement.js): the same fields, so one listener covers both.
        // Character Details page's Stat Summary tab (CharacterStatisticsBuilder/
        // ExtendedCharacterStatisticsBuilder, same file) - Attributes
        // (printSetStat) have only a label, no value-side breakdown, so they're
        // the only Stat Summary labels still dispatched through the plain
        // single-definition path.
        // Everything printStat renders (Potency/Recall/Defenses/CoreResource/
        // En-Move-CombatStat/Skills) moves to listenerOpenStatMoreInfo below,
        // since those labels now open the same combined view their value-side
        // breakdown does.
        listenerOpenManualForStatSummary = function () {
            let attributeOrder = ["Attr_BOD", "Attr_CNV", "Attr_PRC", "Attr_RSN", "Attr_QCK", "Attr_INT"];
            return listenerOpenManualForDefinitions(attributeOrder.map(name => WuxDef.Get(name)));
        },
        // Each lore category's General Lore row (printKnowledges): its description and its
        // calculation.
        listenerOpenGeneralLoreMoreInfo = function () {
            let definitions = WuxDef.Filter(new DatabaseFilterData("group", "LoreCategory"));
            let cases = definitions.map(def =>
                `case "${def.getVariable(WuxDef._moreinfo)}": WuxWorkerGeneral.OpenGeneralLoreMoreInfo(eventinfo, "${def.name}"); break;`).join(" ");
            return WuxSheetBackend.OnChange(definitions.map(def => def.getVariable(WuxDef._moreinfo)),
                `switch (eventinfo.sourceAttribute) { ${cases} }`, true);
        },
        // Stat Summary's label AND value-side triggers for every stat printStat
        // renders (Potency/Recall/Defenses/CoreResource/En-Move-CombatStat/
        // Skills - Attributes have no breakdown and stay on
        // listenerOpenManualForStatSummary above). Both triggers on a given
        // stat now open the same combined view - the stat's own description
        // followed by its live calculation breakdown - rather than the label
        // showing just the description and the value showing just the
        // breakdown separately. WuxWorkerGeneral.OpenStatMoreInfo
        // (Worker-General.js) builds both pieces itself from just the
        // definition name, so one switch case per stat covers both its label
        // (bare _moreinfo) and value ("value"-suffixed) triggers.
        listenerOpenStatMoreInfo = function () {
            let defenseOrder = ["Def_Brace", "Def_Resolve", "Def_Warding", "Def_Logic", "Def_Evasion", "Def_Insight"];
            let definitions = [WuxDef.Get("Potency"), WuxDef.Get("PotencyDice"), WuxDef.Get("Edge"), WuxDef.Get("Recall")]
                .concat(defenseOrder.map(name => WuxDef.Get(name)))
                .concat(WuxDef.Filter([new DatabaseFilterData("subGroup", "CoreResource")]))
                .concat(WuxDef.Filter([new DatabaseFilterData("subGroup", "QiStat")]))
                .concat(WuxDef.Filter([new DatabaseFilterData("subGroup", "MoveStat")]))
                .concat(WuxDef.Filter([new DatabaseFilterData("subGroup", "CombatStat")]))
                .concat(WuxDef.Filter([new DatabaseFilterData("group", "Skill")]));
            let groupVariableNames = [];
            let cases = "";
            definitions.forEach(def => {
                let labelVar = def.getVariable(WuxDef._moreinfo);
                let valueVar = `${labelVar}value`;
                groupVariableNames.push(labelVar, valueVar);
                cases += `case "${labelVar}": case "${valueVar}": WuxWorkerGeneral.OpenStatMoreInfo(eventinfo, "${def.name}"); break; `;
            });
            if (groupVariableNames.length === 0) {
                return "";
            }
            let output = `switch (eventinfo.sourceAttribute) { ${cases} }`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        // Character Details page's Lore entries (printLoreStat) - the trigger
        // is a bare, unprefixed _moreinfo attribute minted off the shared
        // "Lore_SubType" definition (same as Lore_SubType/Lore_Description
        // themselves), so - same as every other field referenced inside a
        // <fieldset class="repeating_x"> - Roll20 silently rescopes it to a
        // per-row attribute per Lore repeater. Bound per-repeater here, same
        // shape as listenerOpenTechniqueFixedMoreInfo's Trait_OnEnter fix.
        listenerOpenLoreMoreInfo = function () {
            let loreRepeaterIds = [
                "RepeaterAcademic", "RepeaterProfession", "RepeaterCraftmanship",
                "RepeaterGeography", "RepeaterHistory", "RepeaterCulture"
            ];
            let triggerVar = WuxDef.Get("Lore_SubType").getVariable(WuxDef._moreinfo);

            let output = "";
            for (let i = 0; i < loreRepeaterIds.length; i++) {
                let repeaterVar = WuxDef.GetVariable(loreRepeaterIds[i]);
                let groupVariableNames = [`${repeaterVar}:${triggerVar}`];
                output += WuxSheetBackend.OnChange(groupVariableNames, `WuxWorkerGeneral.OpenLoreMoreInfo(eventinfo, "${loreRepeaterIds[i]}")`, true);
            }
            return output;
        },
        // FormeTechniques' technique tooltips (Range/Traits/Core Effects/Check
        // Effects/Will Break/Action - Generator/WuxGS-FeatureDisplayBuilder.js)
        // are now More Info buttons instead of hover tooltips, each bound to a
        // per-row, per-section _moreinfo trigger minted off that section's own
        // content-holding definition (TechTraits, TechCoreEffect, etc.) - see
        // TechniqueRepeaterDisplayBuilder.printAttributeTooltip. One shared
        // listener per repeater covers every row and every section at once;
        // WuxWorkerActions.OpenTechniqueMoreInfo (Worker-Actions.js) reads
        // eventinfo.sourceAttribute to find both. gated=true (like every other
        // momentary-checkbox trigger here) since the handler itself resets the
        // clicked attribute back to "0" once done, and that reset would
        // otherwise re-fire this same listener a second time.
        // Every technique repeater confirmed to share the same "Action" base
        // definition (TechPopupValues - the technique catalog/Job Techniques
        // inspection popup; RepeatingStyles - learned styles; RepeatingPerks -
        // Worker-Styles.js:754/Worker-InspectPopup.js:469,1123 all construct
        // their own TechniqueDataAttributeHandler with "Action" too), plus
        // every item repeater an attached-technique section can render into
        // (printCatalogItemTechniqueSection, WuxGS-Base.js, always builds via
        // TechniqueRepeaterDisplayBuilder(WuxDef.Get("Action")) too, regardless
        // of which item repeater embeds it) - shared by both technique More
        // Info listeners below, since a row rebuild in either direction needs
        // the exact same repeater list.
        techniqueTooltipRepeaters = [
            "TechPopupValues", "RepeatingStyles", "RepeatingPerks",
            "RepeatingConsumables", "RepeatingGear", "RepeatingFoods", "RepeatingEquipment", "RepeatingSyncedEquipment", "ItemPopupValues"
        ].concat(WuxTechSections.GetRepeaterIds()),
        // One loop covers every repeater above with the same dispatch shape
        // used elsewhere in this file for multi-repeater technique buttons.
        listenerOpenTechniqueMoreInfo = function () {
            let repeaters = techniqueTooltipRepeaters;
            let baseDef = WuxDef.Get("Action");
            let sections = ["TechActionName", "TechTargetType", "TechTraits", "TechCoreEffect", "TechCheckEffect", "TechWillBreakEffect"];

            let output = "";
            for (let i = 0; i < repeaters.length; i++) {
                let repeaterName = repeaters[i];
                let repeaterVar = WuxDef.GetVariable(repeaterName);
                let groupVariableNames = sections.map((section) =>
                    `${repeaterVar}:${baseDef.getVariable(`-${WuxDef.GetVariable(section, WuxDef._moreinfo)}`)}`);
                output += WuxSheetBackend.OnChange(groupVariableNames, `WuxWorkerActions.OpenTechniqueMoreInfo(eventinfo, "${repeaterName}")`, true);
            }
            return output;
        },
        // "On Enter Effects"'s header tooltip points at one fixed,
        // technique-independent definition (same writeup regardless of which
        // technique it's shown on - Trait_OnEnter) - but the button itself still
        // renders inside each technique's own repeating row (printOnEnter,
        // WuxGS-FeatureDisplayBuilder.js), so - same as every
        // other field referenced inside a <fieldset class="repeating_x"> -
        // Roll20 silently rescopes it to a per-row attribute even though the
        // definition itself is meant to be global. Binding to the bare,
        // unscoped variable name (the original version of this listener) never
        // reliably matched that per-row reality, and had no eventinfo.newValue
        // guard at all - any row rebuild that happened to touch this attribute
        // could pop the Manual open unconditionally.
        // Scoped per repeater now, same shape as listenerOpenTechniqueMoreInfo -
        // the per-row/per-definition matching and the "on" guard both move into
        // WuxWorkerActions.OpenTechniqueFixedMoreInfo (Worker-Actions.js), since
        // eventinfo.sourceAttribute is the full row-qualified name once scoped,
        // not the bare suffix a generated switch could compare directly.
        listenerOpenTechniqueFixedMoreInfo = function () {
            let repeaters = techniqueTooltipRepeaters;
            let defs = [WuxDef.Get("Trait_OnEnter")];

            let output = "";
            for (let i = 0; i < repeaters.length; i++) {
                let repeaterVar = WuxDef.GetVariable(repeaters[i]);
                let groupVariableNames = defs.map((def) => `${repeaterVar}:${def.getVariable(WuxDef._moreinfo)}`);
                output += WuxSheetBackend.OnChange(groupVariableNames, `WuxWorkerActions.OpenTechniqueFixedMoreInfo(eventinfo)`, true);
            }
            // The basic actions' printed cards, outside any repeating section.
            output += WuxSheetBackend.OnChange(defs.map((def) => def.getVariable(WuxDef._moreinfo)), `WuxWorkerActions.OpenTechniqueFixedMoreInfo(eventinfo)`, true);
            return output;
        },
        // Same shape as listenerOpenTechniqueMoreInfo, but items don't share
        // one base definition across every repeater the way techniques do
        // (all four technique repeaters use "Action") - the Gear Page's five
        // owned-item repeaters build their cards via
        // ItemRepeaterDisplayBuilder(WuxDef.Get("Gear")), while the Inspect
        // Popup's item catalog (ItemPopupValues, shared by all 7 catalog
        // types - Item/Consumables/Gear/Goods/GoodsForGear/Foods/Ings,
        // Worker-InspectPopup.js) builds via
        // ItemRepeaterDisplayBuilder(WuxDef.Get("Action")) instead
        // (WuxGS-Base.js's buildOwnedItemCard/printCatalogItemFullDisplay) -
        // so each context needs its own base definition when computing the
        // trigger attribute name, not one shared across the whole loop.
        listenerOpenItemMoreInfo = function () {
            let contexts = [
                {repeater: "RepeatingConsumables", baseDef: "Gear"},
                {repeater: "RepeatingGear", baseDef: "Gear"},
                {repeater: "RepeatingFoods", baseDef: "Gear"},
                {repeater: "RepeatingEquipment", baseDef: "Gear"},
                {repeater: "RepeatingSyncedEquipment", baseDef: "Gear"},
                {repeater: "ItemPopupValues", baseDef: "Action"}
            ];
            // ItemCraft's More Info button is only on the card while crafting is shown
            // (BaseItemDisplayBuilder.ShowCrafting, WuxGS-FeatureDisplayBuilder.js).
            let sections = BaseItemDisplayBuilder.ShowCrafting ? ["ItemTrait", "ItemCraft"] : ["ItemTrait"];

            let output = "";
            for (let i = 0; i < contexts.length; i++) {
                let repeaterVar = WuxDef.GetVariable(contexts[i].repeater);
                let baseDef = WuxDef.Get(contexts[i].baseDef);
                let groupVariableNames = sections.map((section) =>
                    `${repeaterVar}:${baseDef.getVariable(`-${WuxDef.GetVariable(section, WuxDef._moreinfo)}`)}`);
                output += WuxSheetBackend.OnChange(groupVariableNames,
                    `WuxWorkerGear.OpenItemMoreInfo(eventinfo, "${contexts[i].repeater}", "${contexts[i].baseDef}")`, true);
            }
            return output;
        }
    return {
        Print: print
    }
}());

var ChatBuilder = ChatBuilder || (function () {
    'use strict';

    var
        print = function () {
            let output = "";
            output += listenerUpdatePostContent();
            output += listenerUpdatePostType();
            output += listenerUpdateLanguage();
            output += listenerUpdatePrefixMode();
            output += listenerUpdatePrefixedPostContent();
            output += listenerAddOutfit();
            output += listenerDeleteOutfit();
            output += listenerUpdateRepeatingChatSelection();
            output += listenerUpdateRepeatingChatEmoteSetName();
            output += listenerUpdateRepeatingChatEmoteSetInput();
            output += listenerUpdateRepeatingChatEmoteDefaultUrlUpdate();
            output += listenerUpdateRepeatingChatEmoteNameUpdate();
            output += listenerUpdateRepeatingChatEmoteUrlUpdate();
            output += listenerUpdateRepeatingChatPostTarget();
            
            let notebookCount = parseInt(WuxDef.Get("Note_NotebookCount").formula.getValue());
            output += listenerRepeatingNotebookOpen(notebookCount);
            output += listenerNotebookClear(notebookCount);
            output += listenerUpdateNotebookPageType(notebookCount);
            output += listenerUpdateNotebookPageTemplateData(notebookCount);
            output += listenerUpdateNotebookPageDelete(notebookCount);
            output += listenerUpdateNotebookPageData(notebookCount);
            return output;
        },
        listenerUpdatePostContent = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("Chat_Message")}`];
            let output = `WuxWorkerChat.UpdatePostContent(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdatePostType = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("Chat_Type")}`];
            let output = `WuxWorkerChat.UpdatePostType(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },

        listenerUpdatePrefixMode = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("Chat_PrefixMode")}`];
            let output = `WuxWorkerChat.UpdatePrefixMode(eventinfo);\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdatePrefixedPostContent = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("Chat_PostContent")}`];
            let output = `WuxWorkerChat.UpdatePrefixedPostContent(eventinfo);\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdateLanguage = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("Chat_Language")}`];
            let output = `WuxWorkerChat.UpdateSelectedLanguage(eventinfo);\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerAddOutfit = function () {
            let groupVariableNames = [`${WuxDef.GetVariable("Title_AddOutfit")}`];
            let output = `WuxWorkerChat.AddOutfit(eventinfo);\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerDeleteOutfit = function () {
            let repeatingSection = WuxDef.GetVariable("RepeatingOutfits");
            let groupVariableNames = [`${repeatingSection}:${WuxDef.GetVariable("Delete")}`];
            let output = `WuxWorkerChat.DeleteOutfit(eventinfo);\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdateRepeatingChatSelection = function () {
            let repeatingSection = WuxDef.GetVariable("RepeatingOutfits");
            let groupVariableNames = [`${repeatingSection}:${WuxDef.GetVariable("Chat_OutfitName", WuxDef._learn)}`];
            let output = `WuxWorkerChat.SelectOutfit(eventinfo);\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdateRepeatingChatEmoteSetName = function () {
            let repeatingSection = WuxDef.GetVariable("RepeatingOutfits");
            let groupVariableNames = [`${repeatingSection}:${WuxDef.GetVariable("Chat_OutfitName")}`];
            let output = `WuxWorkerChat.UpdateNameOutfit(eventinfo);\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdateRepeatingChatEmoteSetInput = function () {
            let repeatingSection = WuxDef.GetVariable("RepeatingOutfits");
            let groupVariableNames = [`${repeatingSection}:${WuxDef.GetVariable("Chat_OutfitEmotes")}`];
            let output = `WuxWorkerChat.UpdateOutfitEmotesGroup(eventinfo);\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdateRepeatingChatEmoteDefaultUrlUpdate = function () {
            let repeatingSection = WuxDef.GetVariable("RepeatingOutfits");
            let groupVariableNames = [`${repeatingSection}:${WuxDef.GetVariable("Chat_OutfitDefaultURL")}`];
            let output = `WuxWorkerChat.UpdateOutfitEmotesDefaultUrl(eventinfo);\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdateRepeatingChatEmoteNameUpdate = function () {
            let repeatingSection = WuxDef.GetVariable("RepeatingOutfits");
            let groupVariableNames = [`${repeatingSection}:${WuxDef.GetVariable("Chat_OutfitDefault")}`];
            for (let i = 2; i <= 30; i++) {
                groupVariableNames.push(`${repeatingSection}:${WuxDef.GetVariable("Chat_EmoteName")}${i}`);
            }
            let output = `WuxWorkerChat.UpdateOutfitEmotesName(eventinfo);\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdateRepeatingChatEmoteUrlUpdate = function () {
            let repeatingSection = WuxDef.GetVariable("RepeatingOutfits");
            let groupVariableNames = [];
            for (let i = 2; i <= 30; i++) {
                groupVariableNames.push(`${repeatingSection}:${WuxDef.GetVariable("Chat_EmoteURL")}${i}`);
            }
            let output = `WuxWorkerChat.UpdateOutfitEmotesUrl(eventinfo);\nWuxWorkerActions.TriggerBuilderActionUpdate();\n`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerUpdateRepeatingChatPostTarget = function () {
            let repeatingSection = WuxDef.GetVariable("RepeatingActiveEmotesNotes");
            let groupVariableNames = [`${repeatingSection}:${WuxDef.GetVariable("Chat_PostEmoteNote")}`];
            let output = `WuxWorkerChat.PostToNotebook(eventinfo)`;

            return WuxSheetBackend.OnChange(groupVariableNames, output, true);
        },
        listenerRepeatingNotebookOpen = function (notebookCount) {
            let groupVariableNames = [];
            let output = "";
            for (let i = 0; i < notebookCount; i++) {
                groupVariableNames = [WuxDef.GetVariable("Note_NotebookOpen", i)];
                output += WuxSheetBackend.OnChange(groupVariableNames, `WuxWorkerChat.OpenNotebook(eventinfo, ${i})`, true);
            }

            return output;
        },
        // Notes tab Clear Pages confirm button, per notebook.
        listenerNotebookClear = function (notebookCount) {
            let output = "";
            for (let i = 0; i < notebookCount; i++) {
                output += WuxSheetBackend.OnChange([WuxDef.GetVariable("Note_NotebookClearConfirm", i)],
                    `WuxWorkerChat.ClearNotebook(eventinfo, ${i})`, true);
            }
            return output;
        },
        listenerUpdateNotebookPageType = function (notebookCount) {
            let repeatingSection = WuxDef.Get("NotebookPages");
            let groupVariableNames = [];
            let output = "";
            for (let i = 0; i < notebookCount; i++) {
                groupVariableNames = [`${repeatingSection.getVariable(i)}:${WuxDef.GetVariable("Note_PageType")}`];
                output += WuxSheetBackend.OnChange(groupVariableNames, `WuxWorkerChat.SetNotebookPageType(eventinfo, ${i})`, true);
            }

            return output;
        },
        listenerUpdateNotebookPageTemplateData = function (notebookCount) {
            let repeatingSection = WuxDef.Get("NotebookPages");
            let groupVariableNames = [];
            let output = "";
            for (let i = 0; i < notebookCount; i++) {
                groupVariableNames = [`${repeatingSection.getVariable(i)}:${WuxDef.GetVariable("Note_PageTemplateData")}`];
                output += WuxSheetBackend.OnChange(groupVariableNames, `WuxWorkerChat.SetNotebookPageTemplateData(eventinfo, ${i})`, true);
            }

            return output
        },
        listenerUpdateNotebookPageDelete = function (notebookCount) {
            let repeatingSection = WuxDef.Get("NotebookPages");
            let groupVariableNames = [];
            let output = "";
            for (let i = 0; i < notebookCount; i++) {
                groupVariableNames = [`${repeatingSection.getVariable(i)}:${WuxDef.GetVariable("Note_PageDelete")}`];
                output += WuxSheetBackend.OnChange(groupVariableNames, `WuxWorkerChat.SetNotebookPageDelete(eventinfo, ${i})`, true);
            }

            return output;
        },
        listenerUpdateNotebookPageData = function (notebookCount) {
            let repeatingSection = WuxDef.Get("NotebookPages");
            let groupVariableNames = [];
            let output = "";
            for (let i = 0; i < notebookCount; i++) {
                groupVariableNames = [
                    `${repeatingSection.getVariable(i)}:${WuxDef.GetVariable("Note_PageContents")}`,
                    `${repeatingSection.getVariable(i)}:${WuxDef.GetVariable("Note_PageLocation")}`,
                    `${repeatingSection.getVariable(i)}:${WuxDef.GetVariable("Note_PageArea")}`,
                    `${repeatingSection.getVariable(i)}:${WuxDef.GetVariable("Note_PageDate")}`,
                    `${repeatingSection.getVariable(i)}:${WuxDef.GetVariable("Note_PageTime")}`,
                    `${repeatingSection.getVariable(i)}:${WuxDef.GetVariable("Note_PageCharName")}`,
                    `${repeatingSection.getVariable(i)}:${WuxDef.GetVariable("Note_PageCharURL")}`,
                    `${repeatingSection.getVariable(i)}:${WuxDef.GetVariable("Note_PageCharEmote")}`,
                    `${repeatingSection.getVariable(i)}:${WuxDef.GetVariable("Note_PageCharLanguage")}`,
                    `${repeatingSection.getVariable(i)}:${WuxDef.GetVariable("Note_PageQuestName")}`,
                    `${repeatingSection.getVariable(i)}:${WuxDef.GetVariable("Note_PageChapter")}`,
                    `${repeatingSection.getVariable(i)}:${WuxDef.GetVariable("Note_PagePart")}`
                ];
                output += WuxSheetBackend.OnChange(groupVariableNames, `WuxWorkerChat.SetNotebookPageData(eventinfo, ${i})`, true);
            }

            return output;
        }
    return {
        Print: print
    }
}());

