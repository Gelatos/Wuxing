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
			// Closes the warning that asked first (printCreationConfirmOverlay, WuxGS-Base.js).
			attributeHandler.addUpdate(WuxDef.GetVariable("Title_CharacterCreation", "confirm"), "0");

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
				"Page_Styles", "Title_Emotes", "Page_Origin", "Page_Advancement",
				"Page_Perks", "Title_PerkTechniques", "Title_JobsByDifficulty", "Page_Attributes",
				"Page_AffectedStats", "Page_Language", "Page_Lore", "Title_Background",
				"Title_StartingData", "Soc_Influence"
			];
			for (const key of helpSectionKeys) {
				attributeHandler.addUpdate(WuxDef.GetVariable(key, WuxDef._info), "0");
			}
		},
		goToNextSection = function () {
			const sectionOrder = ["Origin", "Jobs", "Styles", "Knowledge", "Gear", "Perks", "Advancement"];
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
			return attributeHandler.run();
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
			return attributeHandler.run();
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

// Training Points: heroic characters' extra build points (WuxTrainingPool).
var WuxWorkerTraining = WuxWorkerTraining || (function () {
	'use strict';

	var
		// Level, BonusTraining or the character type changed: Training's max, and with
		// it every Job/Style/Knowledge counter's Training state (WuxTrainingPool).
		setTrainingPoints = function () {
			let attributeHandler = new WorkerAttributeHandler();
			let worker = new WuxTrainingWorkerBuild();
			worker.updateTrainingPoints(attributeHandler);
			attributeHandler.run();
		}

	return {
		SetTrainingPoints: setTrainingPoints
	};
}());

var WuxWorkerAdvancement = WuxWorkerAdvancement || (function () {
	'use strict';

	var
		// Opens Advancement on its Summary page. Going in also takes any level the XP is enough
		// for and any Training Point the PP is enough for, and a popup says what they gave
		// (Popup_AdvanceGains). Both are kept whether the player finishes or exits.
		goToPageSet = async function () {
			Debug.Log("Go to Advancement Page");
			let characterId = getActiveCharacterId();
			let before = await readGainStats();
			setActiveCharacterId(characterId);
			if (before.levelUps > 0) {
				// While the sheet is still on its normal pages: the technique rows, and the
				// stats their boosts add to, only follow the level there.
				await takeLevelUps(before);
				setActiveCharacterId(characterId);
			}

			let attributeHandler = new WorkerAttributeHandler();
			attributeHandler.addUpdate(WuxDef.GetVariable("Page"), "Advancement");
			attributeHandler.addUpdate(WuxDef.GetVariable("PageSet"), "Advancement");
			attributeHandler.addUpdate(WuxDef.GetVariable("PageSet_Advancement"), "Advancement");

			attributeHandler.addMod([WuxDef.GetVariable("XP"), WuxDef.GetVariable("Level"), WuxDef.GetVariable("CR")]);
			let worker = new WuxAdvancementWorkerBuild();
			new WuxTrainingWorkerBuild().convertPp(attributeHandler);
			attributeHandler.addMod(worker.attrMax);
			attributeHandler.addMod(worker.attrBuildFinal);

			attributeHandler.addGetAttrCallback(function (attrHandler) {
				worker.setBuildStatsFinal(attrHandler);
				["XP", "Level"].forEach(name => worker.updateMaxBuildStats(attrHandler, WuxDef.GetVariable(name), attrHandler.parseInt(WuxDef.GetVariable(name))));
				worker.revertBuildStatsDraft(attrHandler);
			});

			WuxWorkerAttributes.RefreshStats(attributeHandler);
			WuxWorkerPerks.RefreshStats(attributeHandler);
			WuxWorkerSkills.RefreshStats(attributeHandler);
			WuxWorkerJobs.RefreshStats(attributeHandler);
			WuxWorkerStyles.RefreshStats(attributeHandler);
			WuxWorkerKnowledges.RefreshStats(attributeHandler);

			// Last, so it sees everything above; the popup opens in the same write as the page.
			addGainStatMods(attributeHandler);
			attributeHandler.addGetAttrCallback(function (attrHandler) {
				writeGains(attrHandler, before, getGainStats(attrHandler));
			});

			await attributeHandler.run();
		},
		takeLevelUps = async function (stats) {
			let characterId = getActiveCharacterId();
			let attributeHandler = new WorkerAttributeHandler();
			attributeHandler.addUpdate(WuxDef.GetVariable("XP"), stats.xpLeft);
			WuxConversionFlags.Write(attributeHandler, "XP", stats.xpLeft);
			await attributeHandler.run();
			setActiveCharacterId(characterId);
			await setLevelDirect(stats.level + stats.levelUps);
		},

		// What the popup compares, before and after. Points are worked out from their formulas:
		// a sheet that never opened a page may not have its totals stored.
		gainPoints = ["Attribute", "Skill", "Job", "Technique", "Knowledge", "Perk"],
		gainDefenses = ["Def_Brace", "Def_Warding", "Def_Evasion", "Def_Resolve", "Def_Insight", "Def_Logic"],
		addGainStatMods = function (attributeHandler) {
			gainPoints.forEach(name => attributeHandler.addFormulaMods(WuxDef.Get(name)));
			EdgeState.addMods(attributeHandler);
			attributeHandler.addMod(["XP", "Level", "BonusTraining", "Title_IsPlayer", "CR", "Cmb_HV", "PotencyDice"].concat(gainDefenses)
				.map(name => WuxDef.GetVariable(name)));
			attributeHandler.addMod(["CR", "HP", "WILL"].map(name => WuxDef.GetVariable(name, WuxDef._max)));
		},
		getGainStats = function (attrHandler) {
			let points = {};
			gainPoints.forEach(name => {
				points[name] = name == "Perk" && !WuxTrainingPool.IsHeroic(attrHandler) ? 0 : WuxDef.Get(name).formula.getValue(attrHandler);
			});
			points.Training = WuxTrainingPool.GetMax(attrHandler);
			let xp = attrHandler.parseInt(WuxDef.GetVariable("XP"));
			let xpNeeded = parseInt(WuxDef.Get("XP").formula.getValue(attrHandler)) || 0;
			let levelUps = xpNeeded > 0 ? Math.max(0, Math.floor(xp / xpNeeded)) : 0;
			return {
				level: attrHandler.parseInt(WuxDef.GetVariable("Level")),
				levelUps: levelUps,
				xpLeft: xp - levelUps * xpNeeded,
				maxCr: attrHandler.parseInt(WuxDef.GetVariable("CR", WuxDef._max)),
				cr: attrHandler.parseInt(WuxDef.GetVariable("CR")),
				points: points,
				hp: attrHandler.parseInt(WuxDef.GetVariable("HP", WuxDef._max)),
				will: attrHandler.parseInt(WuxDef.GetVariable("WILL", WuxDef._max)),
				regen: attrHandler.parseInt(WuxDef.GetVariable("Cmb_HV")),
				potency: `${attrHandler.parseInt(WuxDef.GetVariable("PotencyDice"))}d6+${attrHandler.parseInt(EdgeState.getFullVariable())}`,
				defenses: gainDefenses.map(name => attrHandler.parseInt(WuxDef.GetVariable(name)))
			};
		},
		readGainStats = async function () {
			let attributeHandler = new WorkerAttributeHandler();
			let stats;
			addGainStatMods(attributeHandler);
			attributeHandler.addGetAttrCallback(function (attrHandler) {
				stats = getGainStats(attrHandler);
			});
			await attributeHandler.run();
			return stats;
		},
		// Fills in the popup's lines ("0" hides one) and opens it if there's a new level or
		// Training Point.
		writeGains = function (attrHandler, before, after) {
			let gainsDef = WuxDef.Get("Popup_AdvanceGains");
			let write = (slot, value) => attrHandler.addUpdate(gainsDef.getVariable(slot), value);
			let isLevelUp = after.level > before.level;
			let trainingGained = after.points.Training - before.points.Training;
			if (!isLevelUp && trainingGained <= 0) {
				attrHandler.addUpdate(gainsDef.getVariable(), "0");
				return;
			}
			let change = (from, to) => from === to ? "0" : `${from} \u2192 ${to}`;
			let gain = amount => amount > 0 ? `+${amount}` : "0";

			write(WuxDef._max, isLevelUp ? gainsDef.getTitle() : `Training Point${trainingGained > 1 ? "s" : ""} Gained`);
			write(WuxDef._info, isLevelUp ? `Level ${change(before.level, after.level)}` : "0");
			let hasPoints = false;
			gainPoints.concat("Training").forEach(name => {
				let amount = after.points[name] - before.points[name];
				hasPoints = hasPoints || amount > 0;
				write(name.toLowerCase(), gain(amount));
			});
			write("points", hasPoints ? "1" : "0");

			let hasNewRank = after.maxCr > before.maxCr;
			write("cr", hasNewRank ? change(before.maxCr, after.maxCr) : "0");
			// Stats follow the CR the character plays at, which can be set below its highest.
			let hasNewStats = hasNewRank && after.cr > before.cr;
			["hp", "will", "regen", "potency"].forEach(name => write(name, hasNewStats ? change(before[name], after[name]) : "0"));
			write("defenses", hasNewStats ? gain(Math.min(...after.defenses.map((value, index) => value - before.defenses[index]))) : "0");
			["skills", "checks"].forEach(name => write(name, hasNewStats ? gain(after.cr - before.cr) : "0"));
			write("techniques", hasNewRank && WuxTechs.Filter(new DatabaseFilterData("tier", after.maxCr)).length > 0
				? `You can now use the CR ${after.maxCr} techniques of your jobs and styles.` : "0");
			let [peerlessBefore, peerlessAfter] = [before, after].map(stats => WuxAttributeWorkerBuild.getPeerlessMax(stats.maxCr));
			write("peerless", hasNewRank ? change(peerlessBefore, peerlessAfter) : "0");
			let newPeerless = peerlessAfter - peerlessBefore;
			write("peerlessnote", hasNewRank && newPeerless > 0
				? `You can now raise ${newPeerless}${peerlessBefore > 0 ? " more" : ""} attribute${newPeerless > 1 ? "s" : ""} to Peerless (+4).` : "0");
			write("nothing", hasPoints || hasNewRank ? "0" : "No new points at this level. The next ones come with your next Character Rank.");
			attrHandler.addUpdate(gainsDef.getVariable(), "on");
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
				WuxWorkerActions.UpdateAllFormeActions(attributeHandler, forceFormeActionsRebuild);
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
				// The points left are the ones from before the discarded choices again.
				WuxWorkerAttributes.RefreshStats(attributeHandler);
				WuxWorkerSkills.RefreshStats(attributeHandler);
				WuxWorkerJobs.RefreshStats(attributeHandler);
				WuxWorkerStyles.RefreshStats(attributeHandler);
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

		// XP or PP was edited on the sheet: the Advancement button's state.
		updateConversionFlag = function (eventinfo) {
			let definitionName = eventinfo.sourceAttribute == WuxDef.GetVariable("PP") ? "PP" : "XP";
			let attributeHandler = new WorkerAttributeHandler();
			WuxConversionFlags.Write(attributeHandler, definitionName, eventinfo.newValue);
			attributeHandler.run();
		},

		setLevel = function (eventinfo) {
			return setLevelDirect(eventinfo.newValue);
		},
		setLevelDirect = async function (level) {
			Debug.Log("Setting Level");
			let characterId = getActiveCharacterId();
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
			setActiveCharacterId(characterId);

			// Defense/Sense stats run through their own handler, so they must wait
			// until the CR write above is persisted before reading it fresh.
			await WuxWorkerCharacterCreation.SetInnateDefense();
			setActiveCharacterId(characterId);
			await WuxWorkerCharacterCreation.SetInnateSense();
			setActiveCharacterId(characterId);

			// Technique rows show stats that follow CR (Potency etc.), so update them now
			// that the new stats are saved - rows whose stats didn't change are skipped.
			// Not while on the Advancement or Builder page: finishing or leaving
			// those updates the rows itself, and building them from a half-finished draft
			// on every level click would only be thrown away.
			let pageSet = attributeHandler.parseString(pageSetVariable);
			if (!["Advancement", "Builder"].includes(pageSet)) {
				let rowAttributeHandler = new WorkerAttributeHandler();
				WuxWorkerActions.UpdateAllActionsFromMenu(rowAttributeHandler);
				await rowAttributeHandler.run();
			}
		},
		setAffinityStats = function (attributeHandler) {
			let affinityVariable = WuxDef.GetVariable("Affinity");
			let crVariable = WuxDef.GetVariable("CR");
			attributeHandler.addMod([affinityVariable, crVariable]);

			attributeHandler.addGetAttrCallback(function (attrHandler) {

				let crValue = attrHandler.parseInt(crVariable);
				let hpVar = WuxDef.GetVariable("HP", WuxDef._affinity);
				let willVar = WuxDef.GetVariable("WILL", WuxDef._affinity);
				let startQiVar = WuxDef.GetVariable("StartQi", WuxDef._affinity);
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
				attrHandler.addUpdate(startQiVar, 0);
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
						attrHandler.addUpdate(startQiVar, 2);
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
						attrHandler.addUpdate(startQiVar, 1);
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
			EdgeState.addMods(attributeHandler);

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
				EdgeState.updateStats(attrHandler);
			});
		}

	return {
		GoToPageSet: goToPageSet,
		FinishBuild: finishBuild,
		ExitBuild: exitBuild,
		UpdateConversionFlag: updateConversionFlag,
		SetLevel: setLevel,
		SetLevelDirect: setLevelDirect,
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
			if (perk.group === "Branch Perks") {
				let isOn = eventinfo.newValue !== "" && eventinfo.newValue !== "0";
				WuxSpendingLimit.Check(eventinfo, new WuxPerkWorkerBuild(), isOn ? perk.cost : 0, () => updateBranchPerk(perk, isOn));
				return;
			}
			let crAttributeHandler = new WorkerAttributeHandler();
			crAttributeHandler.addMod(WuxDef.GetVariable("CR", WuxDef._max));

			crAttributeHandler.addGetAttrCallback((crAttrHandler) => {
				let rank = parseInt(eventinfo.newValue) || 0;
				let max = perk.maxRank.getValue(crAttrHandler);
				WuxSpendingLimit.Check(eventinfo, new WuxPerkWorkerBuild(), Math.min(rank, max) * perk.cost,
					() => applyPerkRank(eventinfo, perk, rank, max));
			});
			crAttributeHandler.run();
		},

		// A ranked perk's new rank, at most its max.
		applyPerkRank = function (eventinfo, perk, rank, max) {
			let attributeHandler = new WorkerAttributeHandler();
			let worker = new WuxPerkWorkerBuild();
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
		},

		// A Branch perk ticked or unticked on the Perks page.
		updateBranchPerk = function (perk, isOn) {
			let attributeHandler = new WorkerAttributeHandler();
			let styleRepeater = addBranchPerkMods(attributeHandler);
			attributeHandler.addGetAttrCallback(function (attrHandler) {
				applyBranchPerkChanges(attrHandler, new Map([[perk.name, isOn]]), styleRepeater);
			});
			WuxWorkerSkills.UpdateKeySkills(attributeHandler);
			WuxWorkerActions.UpdateAllActionsFromMenu(attributeHandler);
			attributeHandler.run();
		},

		getPerkVariable = function (perk) {
			return new PerkData(perk).createDefinition(WuxDef.Get("Perk")).getVariable();
		},

		// Branch perks: the Awakenings (an affinity and a free style, or a further
		// free style that needs its base Awakening), Second Affinity and Spirit Conduit.
		getBranchPerks = function () {
			let perks = [];
			WuxPerks.Iterate(function (perk) {
				if (perk.group === "Branch Perks") perks.push(new PerkData(perk));
			});
			return perks;
		},

		// A Perk Technique's techniques (its Techniques, ";" between them), or the
		// one named like it. Each is a RepeatingPerks row once the perk is taken.
		getPerkTechniqueNames = function (perk) {
			let names = (perk.techniques || "").split(";").map(name => name.trim()).filter(name => name !== "");
			return names.length > 0 ? names : [perk.name];
		},

		// The taken Branch perks that need a skill (its title), e.g. when it's untaken.
		// Needs their variables read (getBranchPerks, getPerkVariable).
		getTakenPerksNeedingSkill = function (attrHandler, skillTitle) {
			return getBranchPerks().filter(perk => perk.skill === skillTitle
				&& !["", "0"].includes(attrHandler.parseString(getPerkVariable(perk))));
		},

		// The Perk Technique a learned technique (a RepeatingPerks row) comes from.
		getTechniquePerk = function (techniqueName) {
			let found = undefined;
			WuxPerks.Iterate(function (perk) {
				if (found == undefined && perk.group === "Perk Technique" && getPerkTechniqueNames(perk).includes(techniqueName)) {
					found = perk;
				}
			});
			return found;
		},

		// What applyBranchPerkChanges reads. Returns the Learned Styles section.
		addBranchPerkMods = function (attributeHandler) {
			let perkWorker = new WuxPerkWorkerBuild();
			let styleWorker = new WuxStyleWorkerBuild();
			let secondAffinity = WuxPerks.Get("Second Affinity");
			attributeHandler.addMod([perkWorker.attrMax, perkWorker.attrBuildDraft, styleWorker.attrMax, styleWorker.attrBuildDraft,
				WuxDef.GetVariable("AdvancedAffinity")]);
			if (secondAffinity != undefined) {
				attributeHandler.addMod(new PerkData(secondAffinity).createDefinition(WuxDef.Get("Perk")).getVariable(WuxDef._affinity));
			}
			attributeHandler.addMod(getBranchPerks().map(getPerkVariable));
			attributeHandler.addRepeatingSection("RepeatingStyleSets");
			let styleRepeater = attributeHandler.getRepeatingSection("RepeatingStyleSets");
			styleRepeater.addFieldNames([WuxDef.GetVariable("Forme_Name")]);
			return styleRepeater;
		},

		// Takes or drops Branch perks (changes: Map of perk name to true/false), with
		// everything they bring: their Perk Point cost, the affinity an Awakening (or
		// Second Affinity) adds, and the style an Awakening grants for free. A perk
		// whose required perk isn't kept is dropped too (or not taken). Inside a
		// callback of a handler set up with addBranchPerkMods. Returns the names taken
		// and dropped.
		applyBranchPerkChanges = function (attrHandler, changes, styleRepeater) {
			let perkWorker = new WuxPerkWorkerBuild();
			let styleWorker = new WuxStyleWorkerBuild();
			perkWorker.setBuildStatsDraft(attrHandler);
			styleWorker.setBuildStatsDraft(attrHandler);
			let perks = getBranchPerks();
			let byName = new Map(perks.map(perk => [perk.name, perk]));
			let isOn = perk => !["", "0"].includes(attrHandler.parseString(getPerkVariable(perk)));
			let owned = new Set(perks.filter(isOn).map(perk => perk.name));

			let kept = new Set(owned);
			changes.forEach((on, name) => {
				if (!byName.has(name)) return;
				if (on) kept.add(name); else kept.delete(name);
			});
			let dropping = true;
			while (dropping) {
				dropping = false;
				kept.forEach(name => {
					let required = byName.get(name).requires;
					if (required !== "" && !kept.has(required)) {
						kept.delete(name);
						dropping = true;
					}
				});
			}

			// Affinities: each Awakening's own, and Second Affinity's chosen element.
			let affinityVar = WuxDef.GetVariable("AdvancedAffinity");
			let elements = WuxDef.Filter([new DatabaseFilterData("group", "AffinityType")]).map(definition => definition.getTitle());
			let branchAffinities = perks.map(perk => perk.statVariable).filter(value => value != undefined && value !== "");
			let affinities = attrHandler.parseString(affinityVar).split(";").map(value => value.trim())
				.filter(value => value !== "" && value !== "0" && !elements.includes(value) && !branchAffinities.includes(value));
			perks.forEach(perk => {
				if (!kept.has(perk.name)) return;
				if (perk.name === "Second Affinity") {
					let chosen = attrHandler.parseString(new PerkData(perk).createDefinition(WuxDef.Get("Perk")).getVariable(WuxDef._affinity));
					if (chosen !== "" && chosen !== "0") affinities.push(chosen);
				} else if (perk.statVariable != undefined && perk.statVariable !== "") {
					affinities.push(perk.statVariable);
				}
			});
			attrHandler.addUpdate(affinityVar, affinities.join(";"));

			let formeNameVar = WuxDef.GetVariable("Forme_Name");
			let learnedKeys = new Set(styleRepeater.ids.map(id => attrHandler.parseString(styleRepeater.getFieldName(id, formeNameVar))).filter(key => key !== ""));
			perks.forEach(perk => {
				let variable = getPerkVariable(perk);
				let on = kept.has(perk.name);
				attrHandler.addUpdate(variable, on ? "on" : "0");
				perkWorker.updateBuildStats(attrHandler, variable, on ? perk.cost : 0);
				let styleKey = perk.style !== "" ? WuxStyleSets.GetKeyByTitle(perk.style) : undefined;
				if (styleKey == undefined) return;
				// The style belongs to the perk: it shows on the Perks page, never as a
				// Learned Styles row (one learned with style points before it became a
				// perk style is taken off the Styles page, its point refunded).
				styleRepeater.ids.filter(id => attrHandler.parseString(styleRepeater.getFieldName(id, formeNameVar)) === styleKey)
					.forEach(id => styleRepeater.removeId(id));
				learnedKeys.delete(styleKey);
				if (on) {
					styleWorker.addLearnedStyle(attrHandler, styleKey, true);
				} else {
					styleWorker.removeLearnedStyle(styleKey);
				}
			});
			perkWorker.updatePoints(attrHandler);
			styleWorker.updatePoints(attrHandler);
			styleWorker.revertBuildStatsDraft(attrHandler);
			attrHandler.addUpdate(WuxDef.GetVariable("Action_StyleIsVisible"), learnedKeys.size > 0 ? "on" : "0");
			WuxWorkerStyles.WriteStyleFlags(attrHandler, learnedKeys);
			return {
				taken: [...kept].filter(name => !owned.has(name)),
				dropped: [...owned].filter(name => !kept.has(name))
			};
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
				let isChecked = !["", "0"].includes(attrHandler.parseString(perkDef.getVariable()));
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
			WuxSpendingLimit.Check(eventinfo, new WuxPerkWorkerBuild(), parseInt(eventinfo.newValue) || 0,
				() => applyJobSkillPerkPoints(eventinfo));
		},

		applyJobSkillPerkPoints = function (eventinfo) {
			let attributeHandler = new WorkerAttributeHandler();
			let perkWorker = new WuxPerkWorkerBuild();
			let rank = parseInt(eventinfo.newValue) || 0;
			perkWorker.changeCostOnly(attributeHandler, eventinfo.sourceAttribute, rank);

			let manager = new WuxWorkerBuildManager(["Skill"]);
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

			attributeHandler.addGetAttrCallback(function (attrHandler) {
				repeater.ids.forEach(function (id) {
					let perkTechniqueName = attrHandler.parseString(repeater.getFieldName(id, formeNameVar));
					WuxWorkerStyles.PopulateStyleTechniqueDisplay(attrHandler, repeater, id, perkTechniqueName);
				});
			});
			attributeHandler.run();
		},

		deleteListPerk = function (eventinfo) {
			let worker = new WuxPerkWorkerBuild();
			let attributeHandler = new WorkerAttributeHandler();
			attributeHandler.addRepeatingSection("RepeatingPerks");
			let repeater = attributeHandler.getRepeatingSection("RepeatingPerks");
			let formeNameVar = WuxDef.GetVariable("Forme_Name");
			repeater.addFieldNames([formeNameVar]);
			let selectedId = repeater.getIdFromFieldName(eventinfo.sourceAttribute);
			let nameFieldName = repeater.getFieldName(selectedId, formeNameVar);
			attributeHandler.addMod([nameFieldName, worker.attrMax, worker.attrBuildDraft]);

			// Deleting a technique drops its whole perk: every technique the perk
			// grants, and the perk's cost back.
			attributeHandler.addGetAttrCallback(function (attrHandler) {
				let techniqueName = attrHandler.parseString(nameFieldName);
				let perk = getTechniquePerk(techniqueName);
				Debug.Log(`Deleting Perk Technique ${techniqueName}`);

				let removeIds = [selectedId];
				if (perk != undefined) {
					let perkAttr = new PerkData(perk).createDefinition(WuxDef.Get("Perk")).getVariable();
					worker.setBuildStatsDraft(attrHandler);
					worker.removeBuildStat(perkAttr);
					worker.updatePoints(attrHandler);
					worker.revertBuildStatsDraft(attrHandler);
					let names = getPerkTechniqueNames(perk);
					repeater.ids.forEach(id => {
						if (id !== selectedId && names.includes(attrHandler.parseString(repeater.getFieldName(id, formeNameVar)))) removeIds.push(id);
					});
				}
				removeIds.forEach(id => repeater.removeId(id));
				let anyRemaining = false;
				repeater.iterate(function (id) {
					if (!removeIds.includes(id)) anyRemaining = true;
				});
				attrHandler.addUpdate(WuxDef.GetVariable("Action_PerkIsVisible"), anyRemaining ? "on" : "0");
			});
			WuxWorkerActions.UpdateAllActionsFromMenu(attributeHandler);
			attributeHandler.run();
		},

		setIsPlayer = function (eventinfo) {
			Debug.Log("eventinfo.newValue: " + eventinfo.newValue);
			let newValue = parseInt(eventinfo.newValue) || 0;

			// Perk Points are heroic-only (WuxPerkWorkerBuild.setPointsMax): recount them
			// first, then do the rest once that's written.
			let pointsHandler = new WorkerAttributeHandler();
			let manager = new WuxWorkerBuildManager(["Perk"]);
			manager.setupAttributeHandlerForPointUpdate(pointsHandler);
			pointsHandler.addGetAttrCallback(function (attrHandler) {
				manager.setAttributeHandlerPoints(attrHandler);
			});
			pointsHandler.addFinishCallback(function () {
				applyIsPlayer(newValue);
			});
			pointsHandler.run();
		},

		applyIsPlayer = function (newValue) {
			if (newValue === 2) {
				let attributeHandler = new WorkerAttributeHandler();
				attributeHandler.addUpdate(WuxDef.GetVariable("FullName"), "GenericOverride");
				attributeHandler.run();
			}
			if (newValue !== WuxEpicBonuses.EpicValue) {
				let attributeHandler = new WorkerAttributeHandler();
				clearEpicBonuses(attributeHandler);
				attributeHandler.run();
			}
		},

		// The stats' technique boosters, which pick up a changed _perk bonus.
		refreshBoosters = function () {
			let statsHandler = new WorkerAttributeHandler();
			statsHandler.addMod([WuxDef.GetVariable("BoostStyleTech"), WuxDef.GetVariable("BoostGearTech"), WuxDef.GetVariable("BoostPerkTech")]);
			statsHandler.addGetAttrCallback(function (attrHandler) {
				WuxWorkerActionsService.SetTechniqueBoosters(attrHandler);
			});
			statsHandler.run();
		},

		// Bonus Vitality or Bonus Potency changed under the sheet type (Epic Characters
		// only, WuxEpicBonuses): it must be a whole number of at least 0. Fixing it fires
		// this again, and that pass works out the stats.
		updateEpicBonus = function (eventinfo) {
			let value = Math.max(0, parseInt(eventinfo.newValue) || 0);
			if (String(value) !== String(eventinfo.newValue)) {
				let attributeHandler = new WorkerAttributeHandler();
				attributeHandler.addUpdate(eventinfo.sourceAttribute, value);
				attributeHandler.run();
				return;
			}
			refreshBoosters();
		},

		// Sets Bonus Vitality and Bonus Potency back to 0, for a sheet that isn't Epic.
		// A bonus that changes fires updateEpicBonus, which works out the stats again.
		clearEpicBonuses = function (attributeHandler) {
			WuxEpicBonuses.GetVariables().forEach(variable => attributeHandler.addUpdate(variable, 0));
		}

	return {
		UpdateBuildPoints: updateBuildPoints,
		UpdateSecondAffinityBranch: updateSecondAffinityBranch,
		SetJobSkillPerkPoints: setJobSkillPerkPoints,
		RefreshStats: refreshStats,
		UpdateStats: updateStats,
		RefreshPerkListDisplay: refreshPerkListDisplay,
		DeleteListPerk: deleteListPerk,
		SetIsPlayer: setIsPlayer,
		GetBranchPerks: getBranchPerks,
		GetPerkVariable: getPerkVariable,
		GetTakenPerksNeedingSkill: getTakenPerksNeedingSkill,
		GetPerkTechniqueNames: getPerkTechniqueNames,
		GetTechniquePerk: getTechniquePerk,
		AddBranchPerkMods: addBranchPerkMods,
		ApplyBranchPerkChanges: applyBranchPerkChanges,
		UpdateEpicBonus: updateEpicBonus,
		ClearEpicBonuses: clearEpicBonuses
	};
}());

var WuxWorkerAttributes = WuxWorkerAttributes || (function () {
	'use strict';

	var
		updateBuildPoints = function (eventinfo) {
			WuxSpendingLimit.Check(eventinfo, new WuxAttributeWorkerBuild(), eventinfo.newValue, value => applyBuildPoints(eventinfo, value));
		},

		// value: what the attribute was set to, which can be less than the player picked.
		applyBuildPoints = async function (eventinfo, value) {
			Debug.Log("Update Attributes");
			let attributeHandler = new WorkerAttributeHandler();
			let worker = new WuxAttributeWorkerBuild();
			worker.changeWorkerAttribute(attributeHandler, eventinfo.sourceAttribute, value);
			updateStats(attributeHandler);
			WuxWorkerSkills.UpdateStats(attributeHandler);
			// The lore totals add Recall, which comes from Reason.
			WuxWorkerKnowledges.UpdateStats(attributeHandler);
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
		
		// An attribute's rating: average is 1 (rating 0) and below it is one step a point. Only
		// Good (+2) and Great (+3) are above, so they take the middle and top of the four good
		// steps (Format.EvaluateAgainstAverage). Peerless (+4) has a rating of its own, "5" (gold).
		rateAttribute = function (value) {
			if (value >= WuxAttributeWorkerBuild.PeerlessValue) {
				return "5";
			}
			let diff = value - 1;
			return Format.EvaluationToAttrValue(diff > 0 ? Math.min(4, diff * 2) : diff);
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

				// See rateAttribute.
				for (let i = 0; i < attributeDefinitions.length; i++) {
					let attributeValue = attrHandler.parseInt(attributeDefinitions[i].getVariable());
					let evaluationVar = attributeDefinitions[i].getVariable(WuxDef._evaluation);
					attrHandler.addUpdate(evaluationVar, rateAttribute(attributeValue));
				}
			});
		}

	return {
		UpdateBuildPoints: updateBuildPoints,
		RefreshStats: refreshStats,
		RateAttribute: rateAttribute,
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

		// A lore row's name: its type, or the typed name of a custom one ("1", or nothing stored:
		// a category with no types to pick never stores one). "0" is no type picked yet.
		getLoreName = function (attrHandler, repeater, id) {
			let subType = attrHandler.parseString(repeater.getFieldName(id, loreSubTypeVar));
			return subType === "1" || subType === ""
				? attrHandler.parseString(repeater.getFieldName(id, loreNameVar))
				: subType;
		},

		addLoreRepeaters = function (attributeHandler) {
			for (let i = 0; i < loreRepeaterIds.length; i++) {
				attributeHandler.addRepeatingSection(loreRepeaterIds[i]);
				let repeater = attributeHandler.getRepeatingSection(loreRepeaterIds[i]);
				repeater.addFieldNames([loreTierVar, loreSubTypeVar, loreNameVar]);
			}
		},

		updateBuildPoints = function (eventinfo) {
			WuxSpendingLimit.Check(eventinfo, new WuxKnowledgeWorkerBuild(), eventinfo.newValue, () => applyBuildPoints(eventinfo));
		},

		// Also run when a lore row is removed, which only gives points back.
		applyBuildPoints = function (eventinfo) {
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
			let worker = new WuxKnowledgeWorkerBuild();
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
			let knowledgeWorker = new WuxKnowledgeWorkerBuild();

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
							let loreName = getLoreName(attrHandler, repeater, id);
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
							let loreName = getLoreName(attrHandler, repeater, id);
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
			applyBuildPoints(eventinfo);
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
		GetTierName: loreTierName,
		SetLoreDescription: setLoreDescription,
		RefreshBuildPoints: applyBuildPoints,
		AddLoreSpecialization: addLoreSpecialization,
		DeleteLoreSpecialization: deleteLoreSpecialization
	};
}());
