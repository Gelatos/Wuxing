var WuxWorkerSkills = WuxWorkerSkills || (function () {
    'use strict';

    var
        updateBuildPoints = function (eventinfo) {
            // Untaking a skill that learned styles or taken awakenings need asks first
            // (WuxWorkerStyles.ConfirmUntakeSkill); the rest goes straight through.
            let source = (eventinfo.sourceAttribute || "").toLowerCase();
            let skillDefinition = eventinfo.newValue != "on"
                ? WuxStyleSets.GetStyleSkillDefinitions().find(definition => definition.getVariable(WuxDef._rank) === source)
                : undefined;
            if (skillDefinition == undefined) {
                WuxSpendingLimit.Check(eventinfo, new WuxSkillWorkerBuild(), eventinfo.newValue, () => applyBuildPoints(eventinfo));
                return;
            }
            let checkHandler = new WorkerAttributeHandler();
            checkHandler.addRepeatingSection("RepeatingStyleSets");
            let repeater = checkHandler.getRepeatingSection("RepeatingStyleSets");
            let formeNameVar = WuxDef.GetVariable("Forme_Name");
            repeater.addFieldNames([formeNameVar]);
            let styleSkills = WuxStyleSets.GetStyleSkillDefinitions();
            checkHandler.addMod(styleSkills.map(definition => definition.getVariable(WuxDef._rank)));
            checkHandler.addMod(WuxWorkerPerks.GetBranchPerks().map(WuxWorkerPerks.GetPerkVariable));
            checkHandler.addGetAttrCallback(function (attrHandler) {
                let learnedKeys = new Set(repeater.ids.map(id => attrHandler.parseString(repeater.getFieldName(id, formeNameVar))));
                // The event's own skill was still taken before this change.
                let takenSkills = new Set(styleSkills
                    .filter(definition => definition === skillDefinition || attrHandler.parseString(definition.getVariable(WuxDef._rank)) == "on")
                    .map(definition => definition.getTitle()));
                if (!WuxWorkerStyles.ConfirmUntakeSkill(attrHandler, skillDefinition, learnedKeys, takenSkills)) {
                    applyBuildPoints(eventinfo);
                }
            });
            checkHandler.run();
        },

        // Takes a skill from inside the style popup (WuxWorkerInspectPopup.TakeViewedSkill):
        // the same points and stats as ticking it on the page, on the given handler, so
        // the popup can refresh in the same pass. The builder's action update waits
        // until the popup closes.
        takeSkill = function (attributeHandler, skillDefinition) {
            let rankVar = skillDefinition.getVariable(WuxDef._rank);
            attributeHandler.addMod([WuxDef.GetVariable("CR"), rankVar]);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                attrHandler.addUpdate(rankVar, "on");
            });
            new WuxSkillWorkerBuild().changeWorkerAttribute(attributeHandler, rankVar, "on");
            updateStats(attributeHandler);
        },

        applyBuildPoints = function (eventinfo) {
            Debug.Log("Update Skills");
            let attributeHandler = new WorkerAttributeHandler();
            let worker = new WuxSkillWorkerBuild();
            attributeHandler.addMod([WuxDef.GetVariable("CR")]);
            worker.changeWorkerAttribute(attributeHandler, eventinfo.sourceAttribute, eventinfo.newValue);
            updateStats(attributeHandler);
            WuxWorkerActions.TriggerBuilderActionUpdate();
            attributeHandler.run();

        },

        // Untakes skillDefinition's points (its rank and Expertise) for
        // WuxWorkerStyles.AcceptUntakeSkill, which sets the fields: addUntakeMods
        // first, then this inside a callback.
        addUntakeMods = function (attributeHandler) {
            let worker = new WuxSkillWorkerBuild();
            attributeHandler.addMod([worker.attrMax, worker.attrBuildDraft, WuxDef.GetVariable("CR")]);
        },
        untakeSkill = function (attrHandler, skillDefinition) {
            let worker = new WuxSkillWorkerBuild();
            worker.setBuildStatsDraft(attrHandler);
            worker.updateBuildStats(attrHandler, skillDefinition.getVariable(WuxDef._rank), "0");
            worker.updateBuildStats(attrHandler, skillDefinition.getVariable(WuxDef._expertise), "0");
            worker.updatePoints(attrHandler);
        },

        refreshStats = function (attributeHandler) {
            Debug.Log("Refresh Skill Stats");
            let worker = new WuxSkillWorkerBuild();
            attributeHandler.addMod([worker.attrBuildDraft, worker.attrMax]);
            attributeHandler.addFormulaMods(worker.definition);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                worker.setBuildStatsDraft(attrHandler);
                worker.cleanBuildStats();
                worker.setPointsMax(attrHandler);
                worker.updatePoints(attrHandler);
                worker.revertBuildStatsDraft(attrHandler);
            });
        },
        
        // Skills whose training should auto-open the matching Actions page filter category.
        // Any Skill with subGroup Persuade/Cunning is treated as a Social skill.
        skillAutoFilterCategories = {
            Martial: ["AutoFilter_MeleeWeapons"],
            Aim: ["AutoFilter_RangedWeapons"],
            Physique: ["AutoFilter_Athletics"],
            Agility: ["AutoFilter_Athletics"]
        },
        socialSkillSubGroups = ["Persuade", "Cunning"],
        // Social styles come in three groups: Negotiation, Combat and Versatile.
        socialAutoFilterCategories = ["AutoFilter_Social", "AutoFilter_SocialCombat", "AutoFilter_SocialVersatile"],

        // A skill's rating. Average is 1 + CR; above it are the four good steps. Skills never read
        // as below average: from there down it is "a1" to "a3" by the skill's own number (an
        // untrained skill is its attribute, 0 to 4), or "0" with nothing in it. The rating sets
        // the length of the skill's bar (WCSS-Base.css, "Stat rating meter").
        rateSkill = function (value, crValue) {
            let evaluation = Format.EvaluateAgainstAverage(value, 1 + crValue, false);
            if (evaluation > 0) {
                return Format.EvaluationToAttrValue(evaluation);
            }
            return value > 0 ? `a${Math.min(3, value)}` : "0";
        },

        updateStats = function (attributeHandler) {
            let skillDefinitions = WuxDef.Filter(new DatabaseFilterData("group", "Skill"));
            for (let i = 0; i < skillDefinitions.length; i++) {
                attributeHandler.addFormulaMods(skillDefinitions[i]);
                attributeHandler.addMod([skillDefinitions[i].getVariable(WuxDef._rank),
                    skillDefinitions[i].getVariable(WuxDef._expertise)]);
            }

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let skillExpertiseDef = WuxDef.Get("SkillExpertise");
                let crValue = attrHandler.parseInt(WuxDef.GetVariable("CR"));
                let trainingBonus = 2 + crValue;

                skillDefinitions.forEach(skillDefinition => {
                    let skillPointValueNoCr = skillDefinition.formula.getValue(attrHandler);

                    let skillPointValue = skillPointValueNoCr;
                    let skillRank = attrHandler.parseString(skillDefinition.getVariable(WuxDef._rank));
                    let skillExpertise = attrHandler.parseString(skillDefinition.getVariable(WuxDef._expertise));
                    if (skillRank == "on") {
                        if (skillExpertise == "on") {
                            // A Peerless (+4) attribute is worth more than Expertise.
                            skillPointValue = Math.max(skillExpertiseDef.formula.getValue(), skillPointValueNoCr);
                        }
                        skillPointValue += trainingBonus;

                        let autoFilterCategories = skillAutoFilterCategories[skillDefinition.title]
                            || (socialSkillSubGroups.includes(skillDefinition.subGroup) ? socialAutoFilterCategories : []);
                        autoFilterCategories.forEach(category => {
                            attrHandler.addUpdate(WuxDef.Get(category).getVariable(WuxDef._expand), "1");
                        });
                    }
                    attrHandler.addUpdate(skillDefinition.getVariable(WuxDef._max), skillPointValueNoCr);
                    attrHandler.addUpdate(skillDefinition.getVariable(), skillPointValue);
                    attrHandler.addUpdate(skillDefinition.getVariable(WuxDef._evaluation), rateSkill(skillPointValue, crValue));
                });
            });
        },
        
        // Mirrors FormeTechniqueDatabase.checkTechniqueItemTraits (Worker-Actions.js) -
        // a learned technique whose required gear trait (e.g. Bow, Longshot) isn't
        // currently equipped isn't actually usable, so it shouldn't count toward key
        // skills on its own. Kept as a free function here (rather than reusing that
        // class) since FormeTechniqueDatabase pulls in a lot of unrelated
        // affinity/job-style/filter setup this doesn't need.
        checkTechniqueItemTraits = function (technique, equippedItemTraits) {
            if (!technique.itemTraits || technique.itemTraits === "") return true;
            let requiredTraits = technique.itemTraits.split(";").map(s => s.trim()).filter(s => s !== "");
            if (requiredTraits.length === 0) return true;
            return requiredTraits.every(traitKey => {
                let def = WuxDef.Get(traitKey);
                if (def == undefined) return false;
                return equippedItemTraits.includes(def.getTitle());
            });
        },

        getKeySkillTitles = function (jobWorker, styleWorker, equippedItemTraits) {
            let keySkillTitles = new Set();

            jobWorker.iterateBuildStats(function (styleVariableData) {
                if (styleVariableData.value == null || styleVariableData.value <= 0) {
                    return;
                }
                let style = WuxStyles.GetByVariableName(styleVariableData.name);
                if (style == undefined) return;
                let skills = style.skills.split(";");
                for (let i = 0; i < skills.length; i++) {
                    let skill = skills[i].trim();
                    if (skill) {
                        keySkillTitles.add(skill);
                    }
                }
            });

            let techniques = styleWorker.getTechniques();
            for (let i = 0; i < techniques.length; i++) {
                if (!checkTechniqueItemTraits(techniques[i], equippedItemTraits)) {
                    continue;
                }
                let skill = techniques[i].skill.trim();
                if (skill) {
                    keySkillTitles.add(skill);
                }
            }

            return keySkillTitles;
        },

        updateKeySkills = function (attributeHandler) {
            let jobWorker = new WuxBasicWorkerBuild("Job");
            let styleWorker = new WuxStyleWorkerBuild();
            let equippedItemTraitsVar = WuxDef.GetVariable("Gear_EquippedItemTraits", WuxDef._max);
            attributeHandler.addMod([jobWorker.attrBuildDraft, styleWorker.attrBuildDraft, equippedItemTraitsVar]);
            // Read too, so a handler that writes only changed values (diffMainUpdate, as an
            // equip does) skips the key-skill flags that stay the same.
            let skillDefinitions = WuxDef.Filter(new DatabaseFilterData("group", "Skill"));
            attributeHandler.addMod(skillDefinitions.map(def => def.getVariable(WuxDef._learn)));

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                jobWorker.setBuildStatsDraft(attrHandler);
                styleWorker.setBuildStatsDraft(attrHandler);

                let equippedItemTraits = [];
                try { equippedItemTraits = JSON.parse(attrHandler.parseString(equippedItemTraitsVar)); } catch (e) {}
                if (!Array.isArray(equippedItemTraits)) equippedItemTraits = [];

                let keySkillTitles = getKeySkillTitles(jobWorker, styleWorker, equippedItemTraits);

                for (let i = 0; i < skillDefinitions.length; i++) {
                    let isKeySkill = keySkillTitles.has(skillDefinitions[i].title);
                    attrHandler.addUpdate(
                        skillDefinitions[i].getVariable(WuxDef._learn),
                        isKeySkill ? "on" : "0");
                }
            });
        }

    return {
        UpdateBuildPoints: updateBuildPoints,
        TakeSkill: takeSkill,
        AddUntakeMods: addUntakeMods,
        UntakeSkill: untakeSkill,
        RefreshStats: refreshStats,
        RateSkill: rateSkill,
        UpdateStats: updateStats,
        UpdateKeySkills: updateKeySkills,
        GetKeySkillTitles: getKeySkillTitles
    };
}());

