var WuxWorkerCharacterCreation = WuxWorkerCharacterCreation || (function () {
	'use strict';

	var
		// Back into character creation from the Profile tab, at Origin. Like
		// WuxWorkerAdvancement.GoToPageSet, each build's draft is reset from the character's
		// current committed build first, so creation starts from the sheet as it is and
		// Finish commits it back.
		goToPageSet = function () {
			Debug.Log("Go to Character Creation");
			let attributeHandler = new WorkerAttributeHandler();
			attributeHandler.addUpdate(WuxDef.GetVariable("Page"), "Origin");
			attributeHandler.addUpdate(WuxDef.GetVariable("PageSet"), "Builder");

			WuxWorkerAttributes.RefreshStats(attributeHandler);
			WuxWorkerPerks.RefreshStats(attributeHandler);
			WuxWorkerSkills.RefreshStats(attributeHandler);
			WuxWorkerJobs.RefreshStats(attributeHandler);
			WuxWorkerStyles.RefreshStats(attributeHandler);
			WuxWorkerKnowledges.RefreshStats(attributeHandler);
			attributeHandler.addFinishCallback(function () {
				WuxWorkerActions.TriggerBuilderActionUpdate();
			});

			attributeHandler.run();
		},
		finishBuild = function () {
			Debug.Log("Finish Character Creation Build");
			let attributeHandler = new WorkerAttributeHandler();

			let pointManagers = new WuxWorkerBuildManager(["Skill", "Job", "Knowledge", "Attribute", "Technique"]);
			pointManagers.commitChanges(attributeHandler);

			let perkWorker = new WuxPerkWorkerBuild();
			perkWorker.commitChanges(attributeHandler);

			let trainingWorker = new WuxTrainingWorkerBuild();
			trainingWorker.commitChanges(attributeHandler);

			let advancementWorker = new WuxAdvancementWorkerBuild();
			advancementWorker.commitChanges(attributeHandler);

			WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
			WuxWorkerAttributes.UpdateStats(attributeHandler);
			WuxWorkerPerks.UpdateStats(attributeHandler);
			WuxWorkerSkills.UpdateStats(attributeHandler);
			WuxWorkerKnowledges.UpdateStats(attributeHandler);
			WuxWorkerJobs.UpdateStats(attributeHandler);
			WuxWorkerStyles.UpdateStats(attributeHandler);
			WuxWorkerAdvancement.UpdateStats(attributeHandler);
			WuxWorkerGeneral.UpdateStats(attributeHandler);

			leavePageVariables(attributeHandler);
			hideHelpSections(attributeHandler);

			let loader = new LoadingScreenHandler(attributeHandler);
			loader.run();
		},
		leavePageVariables = function (attributeHandler) {
			attributeHandler.addUpdate(WuxDef.GetVariable("Page"), "Character");
			attributeHandler.addUpdate(WuxDef.GetVariable("PageSet"), "Core");
			attributeHandler.addUpdate(WuxDef.GetVariable("Core", WuxDef._tab), "Overview");
		},
		hideHelpSections = function (attributeHandler) {
			const helpSectionKeys = [
				"Page_OverviewCharacter", "Title_StatSummary", "Title_Origin", "Title_Notebook",
				"Page_GearConsumables", "Page_GearEquipment", "Title_TechniqueChange", "Title_Techniques",
				"Page_Styles", "Title_Emotes", "Page_Origin", "Page_Training", "Page_Advancement",
				"Page_Perks", "Title_PerkTechniques", "Title_JobsByDifficulty", "Page_Attributes",
				"Page_Skills", "Page_AffectedStats", "Page_Language", "Page_Lore", "Title_Background",
				"Title_StartingData", "Soc_Influence"
			];
			for (const key of helpSectionKeys) {
				attributeHandler.addUpdate(WuxDef.GetVariable(key, WuxDef._info), "0");
			}
		},
		goToNextSection = function () {
			const sectionOrder = ["Origin", "Jobs", "Attributes", "Knowledge", "Gear", "Styles", "Advancement"];
			let pageVar = WuxDef.GetVariable("Page");
			let attributeHandler = new WorkerAttributeHandler();
			attributeHandler.addMod(pageVar);
			attributeHandler.addGetAttrCallback(function (attrHandler) {
				let currentIndex = sectionOrder.indexOf(attrHandler.parseString(pageVar));
				let nextIndex = Math.min(currentIndex + 1, sectionOrder.length - 1);
				attrHandler.addUpdate(pageVar, sectionOrder[nextIndex]);
			});
			attributeHandler.run();
		},
		setAffinityValue = function (eventinfo) {
			return setAffinityValueForField(eventinfo.sourceAttribute, eventinfo.newValue, eventinfo.previousValue);
		},
		setAffinityValueDirect = function (newValue) {
			return setAffinityValueForField(WuxDef.GetVariable("AffinityAspect"), newValue);
		},
		setAffinityValueForField = function (sourceAttribute, newValue, previousValue) {
			Debug.Log(`Setting ${sourceAttribute}`);

			let primaryAffinityVariable = WuxDef.GetVariable("Affinity");
			let affinityAspectVariable = WuxDef.GetVariable("AffinityAspect");
			let advancedAffinityVariable = WuxDef.GetVariable("AdvancedAffinity");
			let isPrimary = (sourceAttribute == primaryAffinityVariable || sourceAttribute == affinityAspectVariable);
			let attributeHandler = new WorkerAttributeHandler();
			let affinityVariable = sourceAttribute;

			let combatDetailsHandler = new CombatDetailsHandler(attributeHandler);

			attributeHandler.addMod(affinityVariable);
			attributeHandler.addGetAttrCallback(function (attrHandler) {
				let variable = `${affinityVariable}${WuxDef._learn}`;
				let desc = WuxDef.GetDescription(`${WuxDef.GetAbbreviation()}${newValue}`);
				if (isPrimary) {
					attrHandler.addUpdate(primaryAffinityVariable, newValue);
					combatDetailsHandler.onUpdateAffinity(attrHandler, newValue);

					// Open the matching Magic filter category (and Special Magic, which always
					// opens alongside any elemental affinity) on the Actions page.
					if (newValue && newValue !== "") {
						let affinityMagicAutoFilterCategories = {
							Wood: "AutoFilter_WoodMagic",
							Fire: "AutoFilter_FireMagic",
							Earth: "AutoFilter_EarthMagic",
							Metal: "AutoFilter_MetalMagic",
							Water: "AutoFilter_WaterMagic"
						};
						attrHandler.addUpdate(WuxDef.Get("AutoFilter_SpecialMagic").getVariable(WuxDef._expand), "1");
						if (affinityMagicAutoFilterCategories.hasOwnProperty(newValue)) {
							attrHandler.addUpdate(WuxDef.Get(affinityMagicAutoFilterCategories[newValue]).getVariable(WuxDef._expand), "1");
						}
					}
				} else {
					// AdvancedAffinity stores a semicolon-delimited array. When Secondary
					// Affinity writes a new single value, preserve any non-AffinityType
					// entries (e.g. advanced branch names) from the previous array and
					// replace only the AffinityType slot.
					let allAffinityTitles = WuxDef.Filter([new DatabaseFilterData("group", "AffinityType")]).map(d => d.getTitle());
					let previousEntries = (previousValue || "").split(";").map(s => s.trim()).filter(s => s !== "" && !allAffinityTitles.includes(s));
					if (newValue && newValue !== "") {
						previousEntries.push(newValue);
					}
					attrHandler.addUpdate(advancedAffinityVariable, previousEntries.join(";"));
				}
				attrHandler.addUpdate(variable, desc);

			});
			if (sourceAttribute == primaryAffinityVariable) {
				WuxWorkerActions.UpdateVisibilityOfFormeActions(attributeHandler);
			}
			attributeHandler.run();
		},
		setBonusAttributes = function () {
			Debug.Log("Setting Bonus Attribute Points");
			let attributeHandler = new WorkerAttributeHandler();
			let attributesVariable = WuxDef.Get("Attribute");

			attributeHandler.addFormulaMods(attributesVariable);
			attributeHandler.addGetAttrCallback(function (attrHandler) {
				let newValue = attributesVariable.formula.getValue(attrHandler);
				attrHandler.addUpdate(attributesVariable.getVariable(WuxDef._max), newValue);
			});
			attributeHandler.run();
		},
		setInnateDefense = function () {
			Debug.Log("Setting Innate Defense");
			let attributeHandler = new WorkerAttributeHandler();
			let innateDefenseVariable = WuxDef.GetVariable("InnateDefense");
			let braceDef = WuxDef.Get("Def_Brace");
			let wardingDef = WuxDef.Get("Def_Warding");
			let evasionDef = WuxDef.Get("Def_Evasion");
			attributeHandler.addFormulaMods(braceDef);
			attributeHandler.addFormulaMods(wardingDef);
			attributeHandler.addFormulaMods(evasionDef);

			attributeHandler.addMod([innateDefenseVariable, WuxDef.GetVariable("CR")]);
			attributeHandler.addGetAttrCallback(function (attrHandler) {
				attrHandler.addUpdate(braceDef.getVariable(WuxDef._expertise), 0);
				attrHandler.addUpdate(wardingDef.getVariable(WuxDef._expertise), 0);
				attrHandler.addUpdate(evasionDef.getVariable(WuxDef._expertise), 0);

				switch (attrHandler.parseString(innateDefenseVariable)) {
					case "BOD":
						setDefenseVariable(attrHandler, "Defense", "BOD", "Brace");
						break;
					case "PRC":
						setDefenseVariable(attrHandler, "Defense", "PRC", "Warding");
						break;
					case "QCK":
						setDefenseVariable(attrHandler, "Defense", "QCK", "Evasion");
						break;
					default:
						attrHandler.addUpdate(WuxDef.GetVariable("InnateDefense", WuxDef._learn), "Choose an attribute");
						break;
				}

				let crValue = attrHandler.parseInt(WuxDef.GetVariable("CR"));
				updateDefenseStat(attrHandler, braceDef, crValue);
				updateDefenseStat(attrHandler, wardingDef, crValue);
				updateDefenseStat(attrHandler, evasionDef, crValue);
			});
			attributeHandler.run();
		},
		setInnateSense = function () {
			Debug.Log("Setting Innate Sense");
			let attributeHandler = new WorkerAttributeHandler();
			let innateSenseVariable = WuxDef.GetVariable("InnateSense");
			let senseResolveDef = WuxDef.Get("Def_Resolve");
			let senseInsightDef = WuxDef.Get("Def_Insight");
			let senseLogicDef = WuxDef.Get("Def_Logic");
			attributeHandler.addFormulaMods(senseResolveDef);
			attributeHandler.addFormulaMods(senseInsightDef);
			attributeHandler.addFormulaMods(senseLogicDef);

			attributeHandler.addMod([innateSenseVariable, WuxDef.GetVariable("CR")]);
			attributeHandler.addGetAttrCallback(function (attrHandler) {
				attrHandler.addUpdate(senseResolveDef.getVariable(WuxDef._expertise), 0);
				attrHandler.addUpdate(senseInsightDef.getVariable(WuxDef._expertise), 0);
				attrHandler.addUpdate(senseLogicDef.getVariable(WuxDef._expertise), 0);

				switch (attrHandler.parseString(innateSenseVariable)) {
					case "CNV":
						setDefenseVariable(attrHandler, "Sense", "CNV", "Resolve");
						break;
					case "INT":
						setDefenseVariable(attrHandler, "Sense", "INT", "Insight");
						break;
					case "RSN":
						setDefenseVariable(attrHandler, "Sense", "RSN", "Logic");
						break;
					default:
						attrHandler.addUpdate(WuxDef.GetVariable("InnateSense", WuxDef._learn), "Choose an attribute");
						break;
				}

				let crValue = attrHandler.parseInt(WuxDef.GetVariable("CR"));
				updateDefenseStat(attrHandler, senseResolveDef, crValue);
				updateDefenseStat(attrHandler, senseInsightDef, crValue);
				updateDefenseStat(attrHandler, senseLogicDef, crValue);
			});
			attributeHandler.run();
		},
		updateDefenseStat = function (attrHandler, definition, crValue) {
			// Average = 7 (base) + CR + 1 (job + attribute) = 8 + CR.
			let value = definition.formula.getValue(attrHandler);
			let evaluation = Format.EvaluateAgainstAverage(value, 8 + crValue);
			let evaluationVar = definition.getVariable(WuxDef._evaluation);
			attrHandler.addUpdate(definition.getVariable(), value);
			attrHandler.addUpdate(evaluationVar, Format.EvaluationToAttrValue(evaluation));
		},
		setDefenseVariable = function (attrHandler, type, attribute, defense) {
			let attrDefinition = WuxDef.Get(`Attr_${attribute}`);
			let defDefinition = WuxDef.Get(`Def_${defense}`);

			attrHandler.addUpdate(WuxDef.GetVariable(`Innate${type}`, WuxDef._learn), getDefenseDescription(type, attrDefinition, defDefinition));
			attrHandler.addUpdate(defDefinition.getVariable(WuxDef._expertise), 2);
		},
		getDefenseDescription = function (type, attrDefinition, defDefinition) {
			Debug.Log("Getting Defense Description");

			let output = `${attrDefinition.title} is associated with the following ${type}:\n\n`;
			output += `${defDefinition.title}: ${defDefinition.getDescription()}`;
			Debug.Log(output);
			return output;
		}

	return {
		FinishBuild: finishBuild,
		GoToPageSet: goToPageSet,
		GoToNextSection: goToNextSection,
		SetAffinityValue: setAffinityValue,
		SetAffinityValueDirect: setAffinityValueDirect,
		SetBonusAttributes: setBonusAttributes,
		SetInnateDefense: setInnateDefense,
		SetInnateSense: setInnateSense
	};
}());

var WuxWorkerTraining = WuxWorkerTraining || (function () {
	'use strict';

	var
		goToPageSet = function () {
			let attributeHandler = new WorkerAttributeHandler();
			attributeHandler.addUpdate(WuxDef.GetVariable("Page"), "Training");
			attributeHandler.addUpdate(WuxDef.GetVariable("PageSet"), "Training");
			attributeHandler.addUpdate(WuxDef.GetVariable("PageSet_Training"), "Training");

			attributeHandler.addMod(WuxDef.GetVariable("PP"));
			let worker = new WuxTrainingWorkerBuild();
			attributeHandler.addMod(worker.attrMax);
			attributeHandler.addMod(worker.attrBuildFinal);

			attributeHandler.addGetAttrCallback(function (attrHandler) {
				worker.setBuildStatsFinal(attrHandler);
				worker.updateMaxBuildStats(attrHandler, WuxDef.GetVariable("PP"), attrHandler.parseInt(WuxDef.GetVariable("PP")));
				worker.revertBuildStatsDraft(attrHandler);
			});

			WuxWorkerKnowledges.RefreshStats(attributeHandler);
			WuxWorkerStyles.RefreshStats(attributeHandler);
			WuxWorkerActions.UpdateVisibilityOfFormeActions(attributeHandler);

			attributeHandler.run();
		},
		finishBuild = function () {
			Debug.Log("Finish Training Build");
			let loader = new LoadingScreenHandler();
			loader.showLoadingScreen(() => {
				let attributeHandler = new WorkerAttributeHandler();

				let pointManagers = new WuxWorkerBuildManager(["Knowledge", "Technique"]);
				pointManagers.commitChanges(attributeHandler);

				let trainingWorker = new WuxTrainingWorkerBuild();
				trainingWorker.commitChanges(attributeHandler);

				WuxWorkerKnowledges.UpdateStats(attributeHandler);
				WuxWorkerStyles.UpdateStats(attributeHandler);
				WuxWorkerActions.UpdateAllFormeActions(attributeHandler);

				leavePageVariables(attributeHandler);

				attributeHandler.addFinishCallback(() => {
					loader.hideLoadingScreen();
				});
				attributeHandler.run();
			});
		},
		exitBuild = function () {
			Debug.Log("Exit Training Build");
			let loader = new LoadingScreenHandler();
			loader.showLoadingScreen(() => {
				let crVar = WuxDef.GetVariable("CR");
				let crAttributeHandler = new WorkerAttributeHandler();
				crAttributeHandler.addMod(crVar);
				crAttributeHandler.addFinishCallback(function () {
					let attributeHandler = new WorkerAttributeHandler();
		
					let pointManagers = new WuxWorkerBuildManager(["Knowledge", "Technique"]);
					pointManagers.resetChanges(attributeHandler);
		
					let trainingWorker = new WuxTrainingWorkerBuild();
					trainingWorker.resetChanges(attributeHandler);

					WuxWorkerKnowledges.UpdateStats(attributeHandler);
					WuxWorkerStyles.UpdateStats(attributeHandler);
					WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
		
					leavePageVariables(attributeHandler);

					attributeHandler.addFinishCallback(() => {
						loader.hideLoadingScreen();
					});
					attributeHandler.run();

				});
				crAttributeHandler.run();
			});
		},
		leavePageVariables = function (attributeHandler) {
			attributeHandler.addUpdate(WuxDef.GetVariable("Page"), "Character");
			attributeHandler.addUpdate(WuxDef.GetVariable("PageSet"), "Core");
			attributeHandler.addUpdate(WuxDef.GetVariable("Core", WuxDef._tab), "Overview");
		},

		convertPp = function () {
			Debug.Log("Converting PP to Level");
			let attributeHandler = new WorkerAttributeHandler();
			let worker = new WuxTrainingWorkerBuild();
			worker.convertPp(attributeHandler);
			let advWorker = new WuxAdvancementWorkerBuild();
			advWorker.updateAdvancementPoints(attributeHandler);
			attributeHandler.run();
		},
		setTrainingPoints = function () {
			let attributeHandler = new WorkerAttributeHandler();
			let worker = new WuxTrainingWorkerBuild();
			worker.updateTrainingPoints(attributeHandler);
			attributeHandler.run();
		},
		setTrainingPointsUpdate = function (eventinfo) {
			Debug.Log("Setting Training Points Values");
			let attributeHandler = new WorkerAttributeHandler();
			let worker = new WuxTrainingWorkerBuild();
			worker.changeWorkerAttribute(attributeHandler, eventinfo.sourceAttribute, eventinfo.newValue);
			worker.updateTrainingPoints(attributeHandler);
			attributeHandler.run();
		}

	return {
		GoToPageSet: goToPageSet,
		FinishBuild: finishBuild,
		ExitBuild: exitBuild,
		ConvertPp: convertPp,
		SetTrainingPoints: setTrainingPoints,
		SetTrainingPointsUpdate: setTrainingPointsUpdate
	};
}());

var WuxWorkerAdvancement = WuxWorkerAdvancement || (function () {
	'use strict';

	var
		goToPageSet = function () {
			Debug.Log("Go to Advancement Page");
			let attributeHandler = new WorkerAttributeHandler();
			attributeHandler.addUpdate(WuxDef.GetVariable("Page"), "Advancement");
			attributeHandler.addUpdate(WuxDef.GetVariable("PageSet"), "Advancement");
			attributeHandler.addUpdate(WuxDef.GetVariable("PageSet_Advancement"), "Advancement");

			attributeHandler.addMod([WuxDef.GetVariable("XP"), WuxDef.GetVariable("CR")]);
			let worker = new WuxAdvancementWorkerBuild();
			attributeHandler.addMod(worker.attrMax);
			attributeHandler.addMod(worker.attrBuildFinal);

			attributeHandler.addGetAttrCallback(function (attrHandler) {
				worker.setBuildStatsFinal(attrHandler);
				worker.updateMaxBuildStats(attrHandler, WuxDef.GetVariable("XP"), attrHandler.parseInt(WuxDef.GetVariable("XP")));
				worker.revertBuildStatsDraft(attrHandler);
			});

			WuxWorkerAttributes.RefreshStats(attributeHandler);
			WuxWorkerPerks.RefreshStats(attributeHandler);
			WuxWorkerSkills.RefreshStats(attributeHandler);
			WuxWorkerJobs.RefreshStats(attributeHandler);
			WuxWorkerStyles.RefreshStats(attributeHandler);
			WuxWorkerKnowledges.RefreshStats(attributeHandler);

			attributeHandler.run();
		},
		finishBuild = function () {
			Debug.Log("Finish Advancement Build");
			let loader = new LoadingScreenHandler();
			loader.showLoadingScreen(() => {
				let attributeHandler = new WorkerAttributeHandler();
	
				let pointManagers = new WuxWorkerBuildManager(["Skill", "Job", "Attribute"]);
				pointManagers.commitChanges(attributeHandler);

				// A mutable holder, not a plain boolean - UpdateAllFormeActions below is
				// only registering callbacks at this point (attributeHandler.run() hasn't
				// executed yet), so a snapshotted boolean would always read false. This
				// callback is registered right after pointManagers.commitChanges, so it
				// runs right after the Skill/Job/Attribute workers' own callbacks have
				// populated buildStats from this session's committed draft (Roll20 runs
				// get-attr callbacks in registration order) - by the time UpdateAllFormeActions'
				// own callback reads forceFormeActionsRebuild.value, it's already set.
				let forceFormeActionsRebuild = {value: false};
				attributeHandler.addGetAttrCallback(function () {
					let skillWorker = pointManagers.workers.find((worker) => worker.definition.name == "Skill");
					let attributeWorker = pointManagers.workers.find((worker) => worker.definition.name == "Attribute");
					forceFormeActionsRebuild.value = (skillWorker != undefined && skillWorker.buildStats.keys.length > 0)
						|| (attributeWorker != undefined && attributeWorker.buildStats.keys.length > 0);
				});

				let perkWorker = new WuxPerkWorkerBuild();
				perkWorker.commitChanges(attributeHandler);

				let advancementWorker = new WuxAdvancementWorkerBuild();
				advancementWorker.commitChanges(attributeHandler);

				WuxWorkerAttributes.UpdateStats(attributeHandler);
				WuxWorkerPerks.UpdateStats(attributeHandler);
				WuxWorkerSkills.UpdateStats(attributeHandler);
				WuxWorkerJobs.UpdateStats(attributeHandler);
				WuxWorkerStyles.UpdateStats(attributeHandler);
				WuxWorkerActions.UpdateAllFormeActions(attributeHandler, undefined, forceFormeActionsRebuild);
				updateStats(attributeHandler);

				leavePageVariables(attributeHandler);

				attributeHandler.addFinishCallback(() => {
					loader.hideLoadingScreen();
				});
				attributeHandler.run();
			});
		},
		exitBuild = function () {
			Debug.Log("Exit Advancement Build");
			let loader = new LoadingScreenHandler();
			loader.showLoadingScreen(() => {
				let attributeHandler = new WorkerAttributeHandler();
	
				let pointManagers = new WuxWorkerBuildManager(["Skill", "Job", "Attribute", "Technique"]);
				pointManagers.resetChanges(attributeHandler);

				let perkWorker = new WuxPerkWorkerBuild();
				perkWorker.resetChanges(attributeHandler);

				let advancementWorker = new WuxAdvancementWorkerBuild();
				advancementWorker.resetChanges(attributeHandler);

				WuxWorkerAttributes.UpdateStats(attributeHandler);
				WuxWorkerPerks.UpdateStats(attributeHandler);
				WuxWorkerSkills.UpdateStats(attributeHandler);
				WuxWorkerJobs.UpdateStats(attributeHandler);
				WuxWorkerStyles.UpdateStats(attributeHandler);
				WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
				updateStats(attributeHandler);
				WuxWorkerPerks.RefreshStats(attributeHandler);
	
				leavePageVariables(attributeHandler);

				attributeHandler.addFinishCallback(() => {
					loader.hideLoadingScreen();
				});
				attributeHandler.run();
			});
		},
		leavePageVariables = function (attributeHandler) {
			attributeHandler.addUpdate(WuxDef.GetVariable("Page"), "Character");
			attributeHandler.addUpdate(WuxDef.GetVariable("PageSet"), "Core");
			attributeHandler.addUpdate(WuxDef.GetVariable("Core", WuxDef._tab), "Overview");
		},

		convertXp = function () {
			Debug.Log("Converting XP to Level");
			let attributeHandler = new WorkerAttributeHandler();
			let worker = new WuxAdvancementWorkerBuild();
			worker.convertXp(attributeHandler);
			attributeHandler.run();
		},
		setLevel = function (eventinfo) {
			return setLevelDirect(eventinfo.newValue);
		},
		setLevelDirect = async function (level) {
			Debug.Log("Setting Level");
			let fieldName = WuxDef.GetVariable("Level");
			let attributeHandler = new WorkerAttributeHandler();
			let advWorker = new WuxAdvancementWorkerBuild();
			advWorker.updateLevel(attributeHandler, fieldName, level);
			let trnWorker = new WuxTrainingWorkerBuild();
			trnWorker.updateLevel(attributeHandler, fieldName, level);

			// CR may change as part of a level update. Since attribute writes are always
			// silent, the sheet's native CR-change listeners never fire on their own -
			// explicitly refresh everything that depends on CR/Level here.
			let combatDetailsHandler = new CombatDetailsHandler(attributeHandler);
			WuxWorkerGeneral.UpdateStats(attributeHandler, combatDetailsHandler);
			WuxWorkerSkills.UpdateStats(attributeHandler);
			WuxWorkerAttributes.UpdateStats(attributeHandler);
			let pageSetVariable = WuxDef.GetVariable("PageSet");
			attributeHandler.addMod(pageSetVariable);
			await attributeHandler.run();

			// Defense/Sense stats run through their own handler, so they must wait
			// until the CR write above is persisted before reading it fresh.
			WuxWorkerCharacterCreation.SetInnateDefense();
			WuxWorkerCharacterCreation.SetInnateSense();

			// Technique rows show stats that follow CR (Potency etc.), so update them now
			// that the new stats are saved - rows whose stats didn't change are skipped.
			// Not while on the Advancement, Training or Builder page: finishing or leaving
			// those updates the rows itself, and building them from a half-finished draft
			// on every level click would only be thrown away.
			let pageSet = attributeHandler.parseString(pageSetVariable);
			if (!["Advancement", "Training", "Builder"].includes(pageSet)) {
				let rowAttributeHandler = new WorkerAttributeHandler();
				WuxWorkerActions.UpdateAllActionsFromMenu(rowAttributeHandler);
				await rowAttributeHandler.run();
			}
		},
		setBonusTrainingAdvancementPoints = function () {
			Debug.Log("Setting Bonus Training Advancement Points");
			let attributeHandler = new WorkerAttributeHandler();
			let advWorker = new WuxAdvancementWorkerBuild();
			advWorker.updateAdvancementPoints(attributeHandler);
			attributeHandler.run();
		},
		setAdvancementPointsUpdate = function (eventinfo) {
			let attributeHandler = new WorkerAttributeHandler();
			let worker = new WuxAdvancementWorkerBuild();
			worker.changeWorkerAttribute(attributeHandler, eventinfo.sourceAttribute, eventinfo.newValue);
			worker.updateAdvancementPoints(attributeHandler);
			attributeHandler.run();
		},
		setAdvancementPerkTransferPointsUpdate = function (eventinfo) {
			let attributeHandler = new WorkerAttributeHandler();
			let rank = parseInt(eventinfo.newValue) || 0;
			let ppCost = WuxDef.Get("PP").formula.getValue();

			let perkWorker = new WuxPerkWorkerBuild();
			perkWorker.changeCostOnly(attributeHandler, eventinfo.sourceAttribute, rank * ppCost);

			let advWorker = new WuxAdvancementWorkerBuild();
			advWorker.changeWorkerAttribute(attributeHandler, eventinfo.sourceAttribute, eventinfo.newValue);
			advWorker.updateAdvancementPoints(attributeHandler);

			attributeHandler.run();
		},
		setAffinityStats = function (attributeHandler) {
			let affinityVariable = WuxDef.GetVariable("Affinity");
			let crVariable = WuxDef.GetVariable("CR");
			attributeHandler.addMod([affinityVariable, crVariable]);

			attributeHandler.addGetAttrCallback(function (attrHandler) {

				let crValue = attrHandler.parseInt(crVariable);
				let hpVar = WuxDef.GetVariable("HP", WuxDef._affinity);
				let willVar = WuxDef.GetVariable("WILL", WuxDef._affinity);
				let startEnVar = WuxDef.GetVariable("StartEN", WuxDef._affinity);
				let surgeVar = WuxDef.GetVariable("Surge", WuxDef._affinity);
				let mvSpeedVar = WuxDef.GetVariable("Cmb_Mv", WuxDef._affinity);
				let dashSpeedVar = WuxDef.GetVariable("Cmb_MvDash", WuxDef._affinity);
				let hvVar = WuxDef.GetVariable("Cmb_HV", WuxDef._affinity);
				let burnResVar = WuxDef.GetVariable("Cmb_BurnResist", WuxDef._affinity);
				let coldResVar = WuxDef.GetVariable("Cmb_ColdResist", WuxDef._affinity);
				let energyResVar = WuxDef.GetVariable("Cmb_EnergyResist", WuxDef._affinity);
				let forceResVar = WuxDef.GetVariable("Cmb_ForceResist", WuxDef._affinity);
				let piercingResVar = WuxDef.GetVariable("Cmb_PiercingResist", WuxDef._affinity);

				attrHandler.addUpdate(hpVar, 0);
				attrHandler.addUpdate(willVar, 0);
				attrHandler.addUpdate(hvVar, 0);
				attrHandler.addUpdate(startEnVar, 0);
				attrHandler.addUpdate(surgeVar, 0);
				attrHandler.addUpdate(mvSpeedVar, 0);
				attrHandler.addUpdate(dashSpeedVar, 0);
				attrHandler.addUpdate(burnResVar, 0);
				attrHandler.addUpdate(coldResVar, 0);
				attrHandler.addUpdate(energyResVar, 0);
				attrHandler.addUpdate(forceResVar, 0);
				attrHandler.addUpdate(piercingResVar, 0);

				switch (attrHandler.get(affinityVariable)) {
					case "Wood":
						attrHandler.addUpdate(hpVar, (5 * crValue));
						attrHandler.addUpdate(willVar, (5 * crValue));
						attrHandler.addUpdate(attrHandler, 10 + (10 * crValue));
						attrHandler.addUpdate(energyResVar, crValue * 3);
						break;
					case "Fire":
						attrHandler.addUpdate(startEnVar, 2);
						attrHandler.addUpdate(mvSpeedVar, 1);
						attrHandler.addUpdate(dashSpeedVar, 2);
						attrHandler.addUpdate(burnResVar, crValue * 3);
						break;
					case "Earth":
						attrHandler.addUpdate(hpVar, 10 + (5 * crValue));
						attrHandler.addUpdate(surgeVar, 1);
						attrHandler.addUpdate(forceResVar, crValue * 3);
						break;
					case "Metal":
						attrHandler.addUpdate(startEnVar, 1);
						attrHandler.addUpdate(piercingResVar, crValue * 3);
						break;
					case "Water":
						attrHandler.addUpdate(hpVar, 5 + (5 * crValue));
						attrHandler.addUpdate(willVar, 5 + (5 * crValue));
						attrHandler.addUpdate(dashSpeedVar, 2);
						attrHandler.addUpdate(coldResVar, crValue * 3);
						break;

				}
			});
		},
		updateStats = function (attributeHandler) {
			let formulaDefinitions = [];
			formulaDefinitions = WuxDef.Filter(new DatabaseFilterData("formulaMods", "CR"));
			formulaDefinitions = formulaDefinitions.concat(WuxDef.Filter(new DatabaseFilterData("formulaMods", "Level")));

			for (let i = 0; i < formulaDefinitions.length; i++) {
				attributeHandler.addFormulaMods(formulaDefinitions[i]);
			}

			attributeHandler.addGetAttrCallback(function (attrHandler) {
				for (let i = 0; i < formulaDefinitions.length; i++) {
					if (formulaDefinitions[i].group === "Type" || formulaDefinitions[i].group === "Perk") {
						continue;
					}
					if (formulaDefinitions[i].isResource) {
						attrHandler.addUpdate(formulaDefinitions[i].getVariable(), formulaDefinitions[i].formula.getValue(attrHandler));
						attrHandler.addUpdate(formulaDefinitions[i].getVariable(WuxDef._max), formulaDefinitions[i].formula.getValue(attrHandler));
					} else {
						attrHandler.addUpdate(formulaDefinitions[i].getVariable(), formulaDefinitions[i].formula.getValue(attrHandler));
					}
				}
			});
		}

	return {
		GoToPageSet: goToPageSet,
		FinishBuild: finishBuild,
		ExitBuild: exitBuild,
		ConvertXp: convertXp,
		SetLevel: setLevel,
		SetLevelDirect: setLevelDirect,
		SetBonusTrainingAdvancementPoints: setBonusTrainingAdvancementPoints,
		SetAdvancementPointsUpdate: setAdvancementPointsUpdate,
		SetAdvancementPerkTransferPointsUpdate: setAdvancementPerkTransferPointsUpdate,
		SetAffinityStats: setAffinityStats,
		UpdateStats: updateStats
	};
}());

var WuxWorkerPerks = WuxWorkerPerks || (function () {
	'use strict';

	var
		updateBuildPoints = function (eventinfo) {
			let perk = WuxPerks.GetByVariableName(eventinfo.sourceAttribute);
			if (perk == undefined) {
				Debug.LogError("Tried to update perk, but no perk was found");
				return;
			}
			Debug.Log(`Update Perk ${perk.name}`);
			let crAttributeHandler = new WorkerAttributeHandler();
			crAttributeHandler.addMod(WuxDef.GetVariable("CR", WuxDef._max));

			crAttributeHandler.addGetAttrCallback((crAttrHandler) => {

				let attributeHandler = new WorkerAttributeHandler();
				let worker = new WuxPerkWorkerBuild();

				if (perk.group === "Branch Perks") {
					let isChecked = eventinfo.newValue !== "" && eventinfo.newValue !== "0";
					let cost = isChecked ? perk.cost : 0;
					let advancedAffinityVar = WuxDef.GetVariable("AdvancedAffinity");
					let allAffinityTitles = WuxDef.Filter([new DatabaseFilterData("group", "AffinityType")]).map(d => d.getTitle());

					attributeHandler.addMod(worker.attrMax);
					attributeHandler.addMod(worker.attrBuildDraft);
					attributeHandler.addMod(advancedAffinityVar);

					if (perk.name === "Second Affinity") {
						let perkDef = new PerkData(perk).createDefinition(WuxDef.Get("Perk"));
						attributeHandler.addMod(perkDef.getVariable(WuxDef._affinity));
						attributeHandler.addGetAttrCallback(function (attrHandler) {
							let current = (attrHandler.parseString(advancedAffinityVar) || "").split(";").map(s => s.trim()).filter(s => s !== "" && !allAffinityTitles.includes(s));
							if (isChecked) {
								let selectedAffinity = attrHandler.parseString(perkDef.getVariable(WuxDef._affinity));
								if (selectedAffinity && selectedAffinity !== "") {
									current.push(selectedAffinity);
								}
							}
							attrHandler.addUpdate(advancedAffinityVar, current.join(";"));
							worker.setBuildStatsDraft(attrHandler);
							worker.updateBuildStats(attrHandler, eventinfo.sourceAttribute, cost);
							worker.updatePoints(attrHandler);
						});
					} else {
						attributeHandler.addGetAttrCallback(function (attrHandler) {
							if (perk.statVariable && perk.statVariable !== "") {
								let current = (attrHandler.parseString(advancedAffinityVar) || "").split(";").map(s => s.trim()).filter(s => s !== "" && s !== perk.statVariable);
								if (isChecked) {
									current.push(perk.statVariable);
								}
								attrHandler.addUpdate(advancedAffinityVar, current.join(";"));
							}
							worker.setBuildStatsDraft(attrHandler);
							worker.updateBuildStats(attrHandler, eventinfo.sourceAttribute, cost);
							worker.updatePoints(attrHandler);
						});
					}
				} else {
					let rank = parseInt(eventinfo.newValue) || 0;
					let max = perk.maxRank.getValue(crAttrHandler);
					if (rank > max) {
						rank = max;
						attributeHandler.addUpdate(eventinfo.sourceAttribute, max);
					}
					worker.changeWorkerAttribute(attributeHandler, eventinfo.sourceAttribute, rank, perk.cost);

					if (perk.statVariable && perk.statVariable !== "") {
						let increaseValue = rank * perk.increase;
						let statDef = WuxDef.Get(perk.statVariable);
						attributeHandler.addUpdate(statDef.getVariable(WuxDef._perk), increaseValue);
					}
				}
				if (perk.group === "Perk Technique") {
					WuxWorkerActions.UpdateAllActionsFromMenu(attributeHandler);
				} else {
					attributeHandler.addFinishCallback(function () {
						let statsHandler = new WorkerAttributeHandler();
						statsHandler.addMod([WuxDef.GetVariable("BoostStyleTech"), WuxDef.GetVariable("BoostGearTech"), WuxDef.GetVariable("BoostPerkTech")]);
						statsHandler.addGetAttrCallback(function (attrHandler) {
							WuxWorkerActionsService.SetTechniqueBoosters(attrHandler);
						});
						statsHandler.run();
					});
				}
				attributeHandler.run();
			});
			crAttributeHandler.run();
		},

		refreshStats = function (attributeHandler) {
			Debug.Log("Refresh Perk Stats");
			let worker = new WuxPerkWorkerBuild();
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
		updateStats = function (attributeHandler) {
			WuxWorkerActions.UpdateAllActionsFromMenu(attributeHandler);
		},
		updateSecondAffinityBranch = function (eventinfo) {
			let secondAffinityPerk = WuxPerks.Get("Second Affinity");
			if (secondAffinityPerk == undefined) return;
			let perkDef = new PerkData(secondAffinityPerk).createDefinition(WuxDef.Get("Perk"));

			let attributeHandler = new WorkerAttributeHandler();
			let advancedAffinityVar = WuxDef.GetVariable("AdvancedAffinity");
			let allAffinityTitles = WuxDef.Filter([new DatabaseFilterData("group", "AffinityType")]).map(d => d.getTitle());

			attributeHandler.addMod(advancedAffinityVar);
			attributeHandler.addMod(perkDef.getVariable());
			attributeHandler.addGetAttrCallback(function (attrHandler) {
				let isChecked = attrHandler.parseString(perkDef.getVariable()) !== "";
				let current = (attrHandler.parseString(advancedAffinityVar) || "").split(";").map(s => s.trim()).filter(s => s !== "" && !allAffinityTitles.includes(s));
				if (isChecked && eventinfo.newValue && eventinfo.newValue !== "") {
					current.push(eventinfo.newValue);
				}
				attrHandler.addUpdate(advancedAffinityVar, current.join(";"));
			});

			WuxWorkerActions.UpdateAllActionsFromMenu(attributeHandler);
			attributeHandler.run();
		},
		setJobSkillPerkPoints = function (eventinfo) {
			let attributeHandler = new WorkerAttributeHandler();
			let perkWorker = new WuxPerkWorkerBuild();
			let rank = parseInt(eventinfo.newValue) || 0;
			let cost = eventinfo.sourceAttribute === WuxDef.GetVariable("AdvancementJob") ? 2 : 1;
			perkWorker.changeCostOnly(attributeHandler, eventinfo.sourceAttribute, rank * cost);

			let manager = new WuxWorkerBuildManager(["Skill", "Job"]);
			manager.setupAttributeHandlerForPointUpdate(attributeHandler);
			attributeHandler.addGetAttrCallback(function (attrHandler) {
				manager.setAttributeHandlerPoints(attrHandler);
			});

			attributeHandler.run();
		},

		// One-time backfill for perk techniques learned before the full-card
		// display existed - not wired to any button, run once from the browser
		// console as WuxWorkerPerks.RefreshPerkListDisplay() after deploying it.
		// Perk techniques learned after that point populate immediately via
		// PerkTechniqueInspectionPopup.performAddItem (Worker-InspectPopup.js),
		// which calls WuxWorkerStyles.PopulateStyleTechniqueDisplay directly.
		// Mirrors WuxWorkerStyles.RefreshStyleListDisplay exactly.
		refreshPerkListDisplay = function () {
			let attributeHandler = new WorkerAttributeHandler();
			attributeHandler.addRepeatingSection("RepeatingPerks");
			let repeater = attributeHandler.getRepeatingSection("RepeatingPerks");
			let formeNameVar = WuxDef.GetVariable("Forme_Name");
			repeater.addFieldNames([formeNameVar]);
			attributeHandler.addMod([
				WuxDef.GetVariable("Affinity"), WuxDef.GetVariable("AdvancedAffinity"), WuxDef.GetVariable("Ancestry"),
				WuxDef.GetVariable("Forme_ShowFromNonElement")
			]);

			attributeHandler.addGetAttrCallback(function (attrHandler) {
				let showElementRestricted = attrHandler.parseString(WuxDef.GetVariable("Forme_ShowFromNonElement")) != "0";
				let advancedAffinities = attrHandler.parseString(WuxDef.GetVariable("AdvancedAffinity")).split(";").map(s => s.trim()).filter(s => s !== "");
				let userAffinities = showElementRestricted ? undefined : [
					attrHandler.parseString(WuxDef.GetVariable("Affinity")),
					...advancedAffinities,
					attrHandler.parseString(WuxDef.GetVariable("Ancestry"))
				];
				repeater.ids.forEach(function (id) {
					let perkTechniqueName = attrHandler.parseString(repeater.getFieldName(id, formeNameVar));
					WuxWorkerStyles.PopulateStyleTechniqueDisplay(attrHandler, repeater, id, perkTechniqueName, userAffinities);
				});
			});
			attributeHandler.run();
		},

		deleteListPerk = function (eventinfo) {
			let worker = new WuxPerkWorkerBuild();
			let attributeHandler = new WorkerAttributeHandler();
			attributeHandler.addRepeatingSection("RepeatingPerks");
			let repeater = attributeHandler.getRepeatingSection("RepeatingPerks");
			let selectedId = repeater.getIdFromFieldName(eventinfo.sourceAttribute);
			let nameFieldName = repeater.getFieldName(selectedId, WuxDef.GetVariable("Forme_Name"));
			attributeHandler.addMod([nameFieldName, worker.attrMax, worker.attrBuildDraft]);

			attributeHandler.addGetAttrCallback(function (attrHandler) {
				let perkName = attrHandler.parseString(nameFieldName);
				Debug.Log(`Deleting Perk Technique ${perkName}`);

				let perk = WuxPerks.Get(perkName);
				if (perk != undefined) {
					let perkAttr = perk.createDefinition(WuxDef.Get("Perk")).getVariable();
					worker.setBuildStatsDraft(attrHandler);
					worker.removeBuildStat(perkAttr);
					worker.updatePoints(attrHandler);
					worker.revertBuildStatsDraft(attrHandler);
				}
				repeater.removeId(selectedId);
				let anyRemaining = false;
				repeater.iterate(function (id) {
					if (id !== selectedId) anyRemaining = true;
				});
				attrHandler.addUpdate(WuxDef.GetVariable("Action_PerkIsVisible"), anyRemaining ? "on" : "0");
			});
			WuxWorkerActions.UpdateAllActionsFromMenu(attributeHandler);
			attributeHandler.run();
		},

		setIsPlayer = function (eventinfo) {
			Debug.Log("eventinfo.newValue: " + eventinfo.newValue);
			let newValue = parseInt(eventinfo.newValue) || 0;

			if (newValue === 2) {
				let attributeHandler = new WorkerAttributeHandler();
				attributeHandler.addUpdate(WuxDef.GetVariable("FullName"), "GenericOverride");
				attributeHandler.run();
				return;
			}

			if (newValue !== 1) return;
			let perk = WuxPerks.Get("Bonus Vitality");
			Debug.Log("perk is: " + perk.name);
			if (perk == undefined) return;
			let perkVar = new PerkData(perk).createDefinition(WuxDef.Get("Perk")).getVariable();
			let attributeHandler = new WorkerAttributeHandler();
			attributeHandler.addUpdate(perkVar, 1);
			attributeHandler.addFinishCallback(function () {
				updateBuildPoints({ sourceAttribute: perkVar, newValue: "1" });
			});
			attributeHandler.run();
		}

	return {
		UpdateBuildPoints: updateBuildPoints,
		UpdateSecondAffinityBranch: updateSecondAffinityBranch,
		SetJobSkillPerkPoints: setJobSkillPerkPoints,
		RefreshStats: refreshStats,
		UpdateStats: updateStats,
		RefreshPerkListDisplay: refreshPerkListDisplay,
		DeleteListPerk: deleteListPerk,
		SetIsPlayer: setIsPlayer
	};
}());

var WuxWorkerAttributes = WuxWorkerAttributes || (function () {
	'use strict';

	var
		updateBuildPoints = async function (eventinfo) {
			Debug.Log("Update Attributes");
			let attributeHandler = new WorkerAttributeHandler();
			let worker = new WuxAttributeWorkerBuild();
			worker.changeWorkerAttribute(attributeHandler, eventinfo.sourceAttribute, eventinfo.newValue);
			updateStats(attributeHandler);
			WuxWorkerSkills.UpdateStats(attributeHandler);
			WuxWorkerActions.TriggerBuilderActionUpdate();

			// Defense/Sense values are formula-driven off attribute scores, but their
			// evaluations only get recomputed by explicitly refreshing them here.
			let combatDetailsHandler = new CombatDetailsHandler(attributeHandler);
			WuxWorkerGeneral.UpdateStats(attributeHandler, combatDetailsHandler);
			await attributeHandler.run();

			WuxWorkerCharacterCreation.SetInnateDefense();
			WuxWorkerCharacterCreation.SetInnateSense();
		},

		refreshStats = function (attributeHandler) {
			Debug.Log("Refresh Attribute Stats");
			let worker = new WuxAttributeWorkerBuild();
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
		
		updateStats = function (attributeHandler) {
			let attributeDefinitions = WuxDef.Filter(new DatabaseFilterData("group", "Attribute"));
			let formulaDefinitions = [];

			for (let i = 0; i < attributeDefinitions.length; i++) {
				formulaDefinitions = formulaDefinitions.concat(WuxDef.Filter(new DatabaseFilterData("formulaMods", attributeDefinitions[i].name)));
			}

			for (let i = 0; i < formulaDefinitions.length; i++) {
				attributeHandler.addFormulaMods(formulaDefinitions[i]);
			}

			attributeHandler.addMod(attributeDefinitions.map(definition => definition.getVariable()));

			attributeHandler.addGetAttrCallback(function (attrHandler) {
				for (let i = 0; i < formulaDefinitions.length; i++) {
					if (formulaDefinitions[i].group == "Skill") {
						continue;
					}
					if (formulaDefinitions[i].isResource) {
						attrHandler.addUpdate(formulaDefinitions[i].getVariable(), formulaDefinitions[i].formula.getValue(attrHandler));
						attrHandler.addUpdate(formulaDefinitions[i].getVariable(WuxDef._max), formulaDefinitions[i].formula.getValue(attrHandler));
					} else {
						attrHandler.addUpdate(formulaDefinitions[i].getVariable(), formulaDefinitions[i].formula.getValue(attrHandler));
					}
				}

				// Average attribute value is 1; evaluation is shifted down by 1 so 0 lines up
				// with the Stat Summary's "average" color bucket.
				for (let i = 0; i < attributeDefinitions.length; i++) {
					let attributeValue = attrHandler.parseInt(attributeDefinitions[i].getVariable());
					let evaluationVar = attributeDefinitions[i].getVariable(WuxDef._evaluation);
					attrHandler.addUpdate(evaluationVar, Format.EvaluationToAttrValue(attributeValue - 1));
				}
			});
		}

	return {
		UpdateBuildPoints: updateBuildPoints,
		RefreshStats: refreshStats,
		UpdateStats: updateStats
	};
}());

var WuxWorkerKnowledges = WuxWorkerKnowledges || (function () {
	'use strict';

	const loreRepeaterIds = [
		"RepeaterAcademic", "RepeaterProfession", "RepeaterCraftmanship",
		"RepeaterGeography", "RepeaterHistory", "RepeaterCulture"
	];

	const loreTierVar = WuxDef.GetVariable("Lore_Tier");
	const loreSubTypeVar = WuxDef.GetVariable("Lore_SubType");
	const loreNameVar = WuxDef.GetVariable("Lore_Name");
	const loreRankNameVar = WuxDef.GetVariable("LoreRankName");
	const loreTotalVar = WuxDef.GetVariable("LoreTotal");
	// The same two values for each lore category's General Lore, on the category's own
	// definition: e.g. <category variable>_lorerankname.
	const loreRankNameMod = "_lorerankname";
	const loreTotalMod = "_loretotal";

	var
		// A lore tier's display name: "+2 Professional" without its "+2"; "" below tier 1.
		loreTierName = function (tier) {
			let tierDef = tier > 0 ? WuxDef.Get(`LoreTier${tier}`) : undefined;
			return tierDef != undefined ? tierDef.title.replace(/^\+\d+\s*/, "") : "";
		},

		addLoreRepeaters = function (attributeHandler) {
			for (let i = 0; i < loreRepeaterIds.length; i++) {
				attributeHandler.addRepeatingSection(loreRepeaterIds[i]);
				let repeater = attributeHandler.getRepeatingSection(loreRepeaterIds[i]);
				repeater.addFieldNames([loreTierVar, loreSubTypeVar, loreNameVar]);
			}
		},

		updateBuildPoints = function (eventinfo) {
			Debug.Log("Update Knowledge");
			let attributeHandler = new WorkerAttributeHandler();
			updateStats(attributeHandler);
			WuxWorkerActions.TriggerBuilderActionUpdate();

			// Learning a language with none currently equipped auto-equips it, so the
			// player always has a language ready to speak in rather than a blank one.
			if (eventinfo.newValue === "on") {
				let languageDefinitions = WuxDef.Filter(new DatabaseFilterData("group", "Language"));
				let learnedLanguage = languageDefinitions.find(definition => definition.getVariable(WuxDef._rank) === eventinfo.sourceAttribute);
				if (learnedLanguage != undefined) {
					let chatLanguageVar = WuxDef.GetVariable("Chat_Language");
					let chatLanguageTagVar = WuxDef.GetVariable("Chat_LanguageTag");
					attributeHandler.addMod(chatLanguageVar);
					attributeHandler.addGetAttrCallback(function (attrHandler) {
						let currentLanguage = attrHandler.parseString(chatLanguageVar);
						if (currentLanguage === "" || currentLanguage === "0") {
							attrHandler.addUpdate(chatLanguageVar, learnedLanguage.title);

							// WorkerAttributeHandler applies updates via setAttrs(..., {silent:true})
							// (WJS-Service.js), which does not cascade into Chat_Language's own
							// on("change:...") listener (WuxWorkerChat.UpdateSelectedLanguage,
							// Worker-Chat.js) - that's what normally sets Chat_LanguageTag when a
							// player picks a language from the radio buttons. Auto-equip has to set
							// it directly here too, or the language name updates but its chat
							// roll-template tag is left stale/unset.
							let message = new EmoteMessage("");
							message.setLanguage(learnedLanguage.title);
							attrHandler.addUpdate(chatLanguageTagVar, message.languageTag);
						}
					});
				}
			}

			attributeHandler.run();
		},

		refreshStats = function (attributeHandler) {
			Debug.Log("Refresh Knowledge Stats");
			let worker = new WuxWorkerBuild("Knowledge");
			attributeHandler.addMod([worker.attrBuildDraft, worker.attrMax]);

			attributeHandler.addGetAttrCallback(function (attrHandler) {
				worker.setBuildStatsDraft(attrHandler);
				worker.setPointsMax(attrHandler);
				worker.updatePoints(attrHandler);
			});
		},

		updateStats = function (attributeHandler) {
			let loreCategoryDefinitions = WuxDef.Filter(new DatabaseFilterData("group", "LoreCategory"));
			let languageDefinitions = WuxDef.Filter(new DatabaseFilterData("group", "Language"));
			let knowledgeWorker = new WuxWorkerBuild("Knowledge");

			for (let i = 0; i < loreCategoryDefinitions.length; i++) {
				attributeHandler.addMod(loreCategoryDefinitions[i].getVariable(WuxDef._rank));
			}
			for (let i = 0; i < languageDefinitions.length; i++) {
				attributeHandler.addMod(languageDefinitions[i].getVariable(WuxDef._rank));
			}

			addLoreRepeaters(attributeHandler);

			attributeHandler.addFormulaMods(knowledgeWorker.definition);
			attributeHandler.addMod([WuxDef.GetVariable("CR"), WuxDef.GetVariable("Recall"), knowledgeWorker.attrMax]);
			attributeHandler.addGetAttrCallback(function (attrHandler) {
				let skillPointValue = 0;
				let skillRank = 0;
				let crValue = attrHandler.parseInt(WuxDef.GetVariable("CR"));
				let recallValue = attrHandler.parseInt(WuxDef.GetVariable("Recall"));
				let loreCategories = {};

				for (let i = 0; i < loreCategoryDefinitions.length; i++) {
					loreCategories[loreCategoryDefinitions[i].title] = {};
					let rawRankStr = attrHandler.parseString(loreCategoryDefinitions[i].getVariable(WuxDef._rank));
					let hasGeneral = rawRankStr === "on" || attrHandler.parseInt(loreCategoryDefinitions[i].getVariable(WuxDef._rank)) > 0;
					if (hasGeneral) {
						loreCategories[loreCategoryDefinitions[i].title]["General"] = 1;
					}
					// Character page display for the category's General Lore: "Trained", and
					// its value is Recall itself.
					attrHandler.addUpdate(loreCategoryDefinitions[i].getVariable(loreRankNameMod),
						hasGeneral ? "Trained" : "");
					attrHandler.addUpdate(loreCategoryDefinitions[i].getVariable(loreTotalMod),
						hasGeneral ? recallValue : "");
				}

				for (let i = 0; i < loreRepeaterIds.length; i++) {
					let repeater = attrHandler.getRepeatingSection(loreRepeaterIds[i]);
					let categoryName = loreCategoryDefinitions[i].title;
					if (loreCategories[categoryName] === undefined) {
						loreCategories[categoryName] = {};
					}
					repeater.iterate(function (id) {
						let tier = attrHandler.parseInt(repeater.getFieldName(id, loreTierVar));
						// Character page display: the tier's name ("+2 Professional" without
						// its "+2") and the check total, tier + Recall.
						attrHandler.addUpdate(repeater.getFieldName(id, loreRankNameVar), loreTierName(tier));
						attrHandler.addUpdate(repeater.getFieldName(id, loreTotalVar), tier > 0 ? tier + recallValue : "");
						if (tier > 0) {
							let subType = attrHandler.parseString(repeater.getFieldName(id, loreSubTypeVar));
							let loreName = subType === "1"
								? attrHandler.parseString(repeater.getFieldName(id, loreNameVar))
								: subType;
							if (loreName !== "" && loreName !== "0") {
								skillPointValue = tier + crValue + recallValue;
								loreCategories[categoryName][loreName] = skillPointValue;
							}
						}
					});
				}

				attrHandler.addUpdate(WuxDef.GetVariable("Lore", WuxDef._true), JSON.stringify(loreCategories));

				let allLoreDefs = WuxDef.Filter(new DatabaseFilterData("group", "Lore"));
				for (let loreDef of allLoreDefs) {
					attrHandler.addUpdate(loreDef.getVariable("_display"), "0");
				}
				for (let i = 0; i < loreCategoryDefinitions.length; i++) {
					let categoryLores = loreCategories[loreCategoryDefinitions[i].title] || {};
					let hasAnyLore = Object.keys(categoryLores).length > 0;
					attrHandler.addUpdate(loreCategoryDefinitions[i].getVariable("_display"), hasAnyLore ? "1" : "0");
					let customCount = 0;
					for (let [loreName, skillValue] of Object.entries(categoryLores)) {
						if (loreName === "General") continue;
						let loreDef = WuxDef.Get(loreName);
						if (loreDef) {
							let rawTier = skillValue - crValue - recallValue;
							attrHandler.addUpdate(loreDef.getVariable("_display"), rawTier.toString());
						} else {
							customCount++;
						}
					}
					attrHandler.addUpdate(loreCategoryDefinitions[i].getVariable("_custom"), customCount.toString());
				}

				let loreWorker = new WuxLoreWorkerBuild();
				loreWorker.buildStats = new WorkerBuildStats();
				for (let i = 0; i < loreCategoryDefinitions.length; i++) {
					let rawRank = attrHandler.parseString(loreCategoryDefinitions[i].getVariable(WuxDef._rank));
					if (rawRank === "on" || parseInt(rawRank) > 0) {
						let key = `General ${loreCategoryDefinitions[i].title}`;
						loreWorker.buildStats.add(key, new WorkerBuildStat([key, "on"]));
					}
				}
				for (let i = 0; i < loreRepeaterIds.length; i++) {
					let repeater = attrHandler.getRepeatingSection(loreRepeaterIds[i]);
					repeater.iterate(function (id) {
						let tier = attrHandler.parseInt(repeater.getFieldName(id, loreTierVar));
						if (tier > 0) {
							let subType = attrHandler.parseString(repeater.getFieldName(id, loreSubTypeVar));
							let loreName = subType === "1"
								? attrHandler.parseString(repeater.getFieldName(id, loreNameVar))
								: subType;
							if (loreName !== "" && loreName !== "0") {
								loreWorker.buildStats.add(loreName, new WorkerBuildStat([loreName, tier.toString()]));
							}
						}
					});
				}
				attrHandler.addUpdate(loreWorker.attrBuildDraft, JSON.stringify(loreWorker.buildStats));

				knowledgeWorker.buildStats = new WorkerBuildStats();
				for (let i = 0; i < languageDefinitions.length; i++) {
					let langRank = attrHandler.parseString(languageDefinitions[i].getVariable(WuxDef._rank));
					if (langRank === "on") {
						let rankAttr = languageDefinitions[i].getVariable(WuxDef._rank);
						knowledgeWorker.buildStats.add(rankAttr, new WorkerBuildStat([rankAttr, "on"]));
					}
				}
				for (let i = 0; i < loreCategoryDefinitions.length; i++) {
					let rawRank = attrHandler.parseString(loreCategoryDefinitions[i].getVariable(WuxDef._rank));
					if (rawRank === "on" || attrHandler.parseInt(loreCategoryDefinitions[i].getVariable(WuxDef._rank)) > 0) {
						let rankAttr = loreCategoryDefinitions[i].getVariable(WuxDef._rank);
						knowledgeWorker.buildStats.add(rankAttr, new WorkerBuildStat([rankAttr, "on"]));
					}
				}
				for (let i = 0; i < loreRepeaterIds.length; i++) {
					let repeater = attrHandler.getRepeatingSection(loreRepeaterIds[i]);
					repeater.iterate(function (id) {
						let tier = attrHandler.parseInt(repeater.getFieldName(id, loreTierVar));
						if (tier > 0) {
							let tierAttr = repeater.getFieldName(id, loreTierVar);
							knowledgeWorker.buildStats.add(tierAttr, new WorkerBuildStat([tierAttr, tier.toString()]));
						}
					});
				}
				attrHandler.addUpdate(knowledgeWorker.attrBuildDraft, JSON.stringify(knowledgeWorker.buildStats));
				// Recompute the max fresh (3 + CR:_max + TrainingKnowledge) rather than
				// trusting whatever knw_max was last persisted as - otherwise advancement
				// points invested in Knowledge can go stale and show as unaccounted-for.
				knowledgeWorker.setPointsMax(attrHandler);
				knowledgeWorker.updatePoints(attrHandler);

				let languages = [];
				for (let i = 0; i < languageDefinitions.length; i++) {
					skillRank = attrHandler.parseString(languageDefinitions[i].getVariable(WuxDef._rank));
					if (skillRank == "on") {
						languages.push(languageDefinitions[i].title);
					}
					attrHandler.addUpdate(languageDefinitions[i].getVariable(WuxDef._filter), skillRank == "on" ? "1" : "0");
				}
				attrHandler.addUpdate(WuxDef.GetVariable("Language", WuxDef._true), JSON.stringify(languages));
			});
		},

		addLoreSpecialization = function (eventinfo, repeaterId) {
			Debug.Log(`Adding Lore Specialization to ${repeaterId}`);
			let attributeHandler = new WorkerAttributeHandler();
			let repeater = new WorkerRepeatingSectionHandler(repeaterId);
			let newId = repeater.generateRowId();
			attributeHandler.addUpdate(repeater.getFieldName(newId, loreTierVar), "0");
			attributeHandler.run();
		},

		deleteLoreSpecialization = function (eventinfo, repeaterId) {
			Debug.Log(`Deleting Lore Specialization from ${repeaterId}`);
			let repeater = new WorkerRepeatingSectionHandler(repeaterId);
			let selectedId = repeater.getIdFromFieldName(eventinfo.sourceAttribute);
			repeater.removeId(selectedId);

			// removeId() calls Roll20's native row removal directly (not through an
			// attributeHandler run cycle), so explicitly recompute build points here
			// rather than relying solely on the separate "remove" event listener.
			updateBuildPoints(eventinfo);
		},

		setLoreDescription = function (eventinfo) {
			let subType = eventinfo.newValue;
			let descAttr = eventinfo.sourceAttribute.replace(loreSubTypeVar, WuxDef.GetVariable("Lore_Description"));
			if (subType === "0" || subType === "") {
				return;
			}
			if (subType === "1") {
				let attributeHandler = new WorkerAttributeHandler();
				attributeHandler.addUpdate(descAttr, "");
				attributeHandler.run();
				return;
			}
			let loreDef = WuxDef.Get("Lore_" + subType);
			if (loreDef == undefined) {
				return;
			}
			let description = loreDef.getDescription("");
			let attributeHandler = new WorkerAttributeHandler();
			attributeHandler.addUpdate(descAttr, description);
			attributeHandler.run();
		}

	return {
		UpdateBuildPoints: updateBuildPoints,
		RefreshStats: refreshStats,
		UpdateStats: updateStats,
		SetLoreDescription: setLoreDescription,
		AddLoreSpecialization: addLoreSpecialization,
		DeleteLoreSpecialization: deleteLoreSpecialization
	};
}());
