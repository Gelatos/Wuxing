var wuxCurrentVersion = "2.1.19";

// The cards of basic actions and consumables show worked-out numbers: writes them.
var upgrade_to_2_1_19 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.19");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Basic actions and consumables have a one-line version too: writes the ones with stats in them.
var upgrade_to_2_1_18 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.18");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// The one-line version of a technique whose damage has no type says "damage": writes them again.
var upgrade_to_2_1_17 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.17");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// The Actions page's techniques are sorted by Qi cost: puts the rows in that order.
var upgrade_to_2_1_16 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.16");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// The Actions page's rows also hold a one-line version of their technique: fills it in.
var upgrade_to_2_1_15 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.15");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Ingredients the API handed out had no description, value, type or traits: fills them in.
var upgrade_to_2_1_14 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.14");
	WuxWorkerGear.FillGoodsDetails(attributeHandler);
	attributeHandler.run();
};

// Attributes can be Peerless (+4) from CR 4: stores how many the character may have.
var upgrade_to_2_1_13 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.13");
	let worker = new WuxAttributeWorkerBuild();
	attributeHandler.addMod(worker.getLimitMods().concat(worker.attrBuildDraft));
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		worker.setBuildStatsDraft(attrHandler);
		worker.updatePeerless(attrHandler);
	});
	attributeHandler.run();
};

// Will damage and Qi costs changed on about 130 techniques: rewrites learned techniques.
var upgrade_to_2_1_12 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.12");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// 26 styles reach higher tiers: rewrites learned techniques. Any now above
// the character's CR stays listed, marked with the CR it requires.
var upgrade_to_2_1_11 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.11");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Will is a third lower before role boosts, and so are the Will costs of magic techniques.
var upgrade_to_2_1_10 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.10");
	WuxWorkerGeneral.RefreshMaxWill(attributeHandler);
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Request techniques have new bonuses to go with the new request DCs. Rewrites learned techniques.
var upgrade_to_2_1_9 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.9");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// The Social trait is gone: a technique is social by its action type (Social or Aside), and only
// those have a tone. Rewrites learned techniques, custom ones too.
var upgrade_to_2_1_8 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.8");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Social styles are sorted into Negotiation, Combat and Versatile. Six gained a technique or had one
// change its action type: rewrites learned techniques, moves those and adds the new ones.
var upgrade_to_2_1_7 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.7");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Perfect Introduction must be the first technique used in a conflict, and hits harder: rewrites
// learned techniques.
var upgrade_to_2_1_6 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.6");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Gracious Host techniques need the drinks, gifts and seats they use: rewrites learned techniques.
var upgrade_to_2_1_5 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.5");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Appeals, Rousing Conviction and Reasoned Favor were split into themed styles. A character who
// learned one forgets it and gets its point back.
var upgrade_to_2_1_4 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.4");
	WuxWorkerStyles.MigrateRemovedStyles(attributeHandler, ["Appeals", "RousingConviction", "ReasonedFavor"]);
	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});
	attributeHandler.run();
};

// Feigned Weakness targets Insight: rewrites learned techniques.
var upgrade_to_2_1_3 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.3");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Feigned Weakness uses Misdirect and Lifting Spirits gained Social techniques: rewrites learned
// techniques and adds the new ones.
var upgrade_to_2_1_2 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.2");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Favor from a Will Break is (Tier + 1)d6 + Edge, and other Favor is limited: rewrites learned
// techniques.
var upgrade_to_2_1_1 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.1");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Will damage has a cap, so no turn can empty a full Will: rewrites learned techniques.
var upgrade_to_2_1_0 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.1.0");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Freezebind deals Cold damage instead of Energy: rewrites learned techniques.
var upgrade_to_2_0_99 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.99");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Lightning gained Lightning Strike and Forked Lightning: adds them for characters who already
// learned the style.
var upgrade_to_2_0_98 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.98");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Shackles, Rope and Manacles say how to end Restrained: rewrites learned techniques.
var upgrade_to_2_0_97 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.97");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Every Will Break effect now comes with Will damage: rewrites learned techniques.
var upgrade_to_2_0_96 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.96");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Restrained is now for shackles only, others give Immobilized: rewrites learned techniques.
var upgrade_to_2_0_95 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.95");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Immobilized now needs 4 Qi or a Will Break: rewrites learned techniques with the new effects.
var upgrade_to_2_0_94 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.94");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Seven Materialize styles gained a technique: adds them for characters who already learned one.
var upgrade_to_2_0_93 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.93");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Cataclysm gained Sinkhole: adds it for characters who already learned the style.
var upgrade_to_2_0_92 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.92");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Techniques that need a material in the scene hit harder: brings the rows up to date.
var upgrade_to_2_0_91 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.91");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Overgrowth, Blooming Fields, Springs and Ice Sheets gained techniques: adds them for
// characters who already learned the styles.
var upgrade_to_2_0_90 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.90");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Setups that put a bad status on their user are Quick or Full actions now, never Swift:
// brings the technique rows up to date.
var upgrade_to_2_0_89 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.89");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Dodge now costs at least 3 Qi, and Stored Force's setup is a Full action: brings the
// technique rows up to date.
var upgrade_to_2_0_88 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.88");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Desert Storm is now Scouring Sand and Sand Burial is now Crushing Sand.
var upgrade_to_2_0_87 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.87");
	WuxWorkerStyles.MigrateRemovedStyles(attributeHandler, [], {DesertStorm: "ScouringSand", SandBurial: "CrushingSand"});
	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});
	attributeHandler.run();
};

// Plainer flavor text on about 310 more techniques: brings the rows up to date.
var upgrade_to_2_0_86 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.86");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Plainer flavor text on about 100 techniques: brings the rows up to date.
var upgrade_to_2_0_85 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.85");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Seeded Flesh was dropped (its point comes back), Butterfly Dream moved to Materialize, and
// Moon Tides was reworked.
var upgrade_to_2_0_84 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.84");
	WuxWorkerStyles.MigrateRemovedStyles(attributeHandler, ["SeededFlesh"]);
	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});
	attributeHandler.run();
};

// Qi Deviation's attacks hit areas, and Fevered Palm became Fevered Breath: brings the rows up to date.
var upgrade_to_2_0_83 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.83");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Style damage of 3 or more Potency Dice became multiples of Potency: brings the rows up to date.
var upgrade_to_2_0_82 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.82");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Wind Gliding was merged into Windborne Flight, as Jet Control was into Jet Flight.
var upgrade_to_2_0_81 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.81");
	WuxWorkerStyles.MigrateRemovedStyles(attributeHandler, [], {WindGliding: "WindborneFlight"});
	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});
	attributeHandler.run();
};

// Jet Control was merged into Jet Flight. A character who learned it has Jet Flight instead,
// for the same point; one who had both gets a point back.
var upgrade_to_2_0_80 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.80");
	WuxWorkerStyles.MigrateRemovedStyles(attributeHandler, [], {JetControl: "JetFlight"});
	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});
	attributeHandler.run();
};

// Magnetic Gliding's techniques joined Magnetic Flight, so they come with its Awakening. A
// character who learned the old style forgets it and gets its point back.
var upgrade_to_2_0_79 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.79");
	WuxWorkerStyles.MigrateRemovedStyles(attributeHandler, ["MagneticGliding"]);
	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});
	attributeHandler.run();
};

// Magnetic Flight became an Awakening that expands Force Magic, taken with Perk Points. A
// character who learned the style forgets it and gets its point back.
var upgrade_to_2_0_78 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.78");
	WuxWorkerStyles.MigrateRemovedStyles(attributeHandler, ["MagneticFlight"]);
	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});
	attributeHandler.run();
};

// Eight unarmed and whip styles keep one element now, so one technique in each has a new element
// and name: rebuilds the rows, which drops the old names.
var upgrade_to_2_0_77 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.77");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Five elemental techniques have their elemental statuses back: brings their rows up to date.
var upgrade_to_2_0_76 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.76");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Only jobs react before an attack resolves now: the style Reactions that did wait for its result,
// or became Quick and Swift actions. Brings the rows up to date.
var upgrade_to_2_0_75 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.75");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Weapon and unarmed styles gained techniques that put a status on their user and others that pay
// it off, and element conditions left the techniques without that element: brings the rows up to
// date.
var upgrade_to_2_0_74 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.74");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Boons became Harmony: three Dantian that open in order (WuxHarmony), kept in the boon attributes.
// Food without Rest isn't allowed any more, so it closes. Techniques that cost Harmony now show it
// with their costs and charge it from their button, and only four have a new data version, so every row is rebuilt.
var upgrade_to_2_0_73 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.73");
	let variables = WuxHarmony.GetVariables();
	attributeHandler.addMod(variables);
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		let level = WuxHarmony.GetLevel(variables.map(variable => attrHandler.parseString(variable)));
		variables.forEach((variable, index) => attrHandler.addUpdate(variable, index < level ? "on" : "0"));
	});
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Average skills are rated by their own number (WuxWorkerSkills.RateSkill), so their bars differ.
var upgrade_to_2_0_72 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.72");
	let skills = WuxDef.Filter(new DatabaseFilterData("group", "Skill"));
	let crVar = WuxDef.GetVariable("CR");
	attributeHandler.addMod([crVar].concat(skills.map(definition => definition.getVariable())));
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		let crValue = attrHandler.parseInt(crVar);
		skills.forEach(definition => attrHandler.addUpdate(definition.getVariable(WuxDef._evaluation),
			WuxWorkerSkills.RateSkill(attrHandler.parseInt(definition.getVariable()), crValue)));
	});
	attributeHandler.run();
};

// Above average has four ratings instead of two (Format.EvaluateAgainstAverage): rates every
// stat the Character page rates again. Only the ratings are written, so nothing is refilled.
// Skills are worked out again too: a value stored under a blank name had raised the ones with a
// single attribute.
var upgrade_to_2_0_71 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.71");
	let group = name => WuxDef.Filter(new DatabaseFilterData("group", name));
	let attributes = group("Attribute");
	let defenses = group("Defense").concat(group("Sense")).filter(definition => definition.formula.hasFormula());
	// Averages and thresholds as in WuxWorkerGeneral's updateStats.
	let others = [["StartQi", 5, 2], ["Cmb_Mv", 4, 4], ["Cmb_MvDash", 2, 4]]
		.map(([name, average, great]) => ({definition: WuxDef.Get(name), average: average, great: great}));
	let all = attributes.concat(defenses, others.map(other => other.definition));

	WuxWorkerGeneral.RateHealthMods(attributeHandler);
	attributeHandler.addMod(all.map(definition => definition.getVariable()));
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		let crValue = attrHandler.parseInt(WuxDef.GetVariable("CR"));
		let write = (definition, rating) => attrHandler.addUpdate(definition.getVariable(WuxDef._evaluation), rating);
		let rate = (definition, average, great) => write(definition, Format.EvaluationToAttrValue(
			Format.EvaluateAgainstAverage(attrHandler.parseInt(definition.getVariable()), average, true, 1, great)));

		attributes.forEach(definition => write(definition, WuxWorkerAttributes.RateAttribute(attrHandler.parseInt(definition.getVariable()))));
		defenses.forEach(definition => rate(definition, 8 + crValue, 3));
		others.forEach(other => rate(other.definition, other.average, other.great));
		WuxWorkerGeneral.RateHealth(attrHandler);
	});
	WuxWorkerSkills.UpdateStats(attributeHandler);
	attributeHandler.run();
};

// A job past the character's own Job Points costs two Training Points instead of one: works out
// again how many are used and left.
var upgrade_to_2_0_70 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.70");
	attributeHandler.addMod(WuxTrainingPool.GetMods());
	attributeHandler.addGetAttrCallback(WuxTrainingPool.Refresh);
	attributeHandler.run();
};

// Dust Ice, Dust Area Ice and Cleansing Spring had the wrong Requirement: brings their rows up to
// date.
var upgrade_to_2_0_69 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.69");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Every technique has flavor text now. No technique has a new data version for it, so every row
// is rebuilt.
var upgrade_to_2_0_68 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.68");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// The side bar of a Swift technique that gives Qi has a second line, on its card and in chat. No
// technique has a new data version for it, so every row is rebuilt.
var upgrade_to_2_0_67 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.67");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// The last variants (Heal Wound, Send Object, Footholds...) became techniques of their own in
// the same style, each with its own row in its own action type's section.
var upgrade_to_2_0_66 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.66");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Custom techniques are made with a form now, and show in the Actions page's own sections. Ones
// pasted in from the spreadsheet become the form's data; their old text is kept beside it.
var upgrade_to_2_0_65 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.65");
	WuxWorkerActions.ConvertCustomTechniques(attributeHandler);
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// The Labourer gained Heave, Grit Teeth and Break Bread, and lost Empowering Meal and Excess
// Labour: brings the rows up to date.
var upgrade_to_2_0_64 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.64");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// The belt's stored Use rolls name the consumable's kind, for the side bar of its chat card.
var upgrade_to_2_0_63 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.63");
	WuxWorkerGear.RefreshBelt(attributeHandler);
	attributeHandler.run();
};

// Regen Value, HP and Will are rated against the averages of the new, larger stats.
var upgrade_to_2_0_62 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.62");
	WuxWorkerGeneral.RateHealthMods(attributeHandler);
	attributeHandler.addGetAttrCallback(WuxWorkerGeneral.RateHealth);
	attributeHandler.run();
};

// Regen Value grew with HP, and so did the role boosts to it. Updating the rows works out every
// boosted stat again, and unlike UpdateStats doesn't refill HP, Will and Surge.
var upgrade_to_2_0_61 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.61");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Rows that Hide Unusable Techniques hides are marked "Unusable", so the Job, Styles, Perks and
// Gear filters can show them.
var upgrade_to_2_0_60 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.60");
	WuxWorkerActions.UpdateVisibilityOfFormeActions(attributeHandler);
	attributeHandler.run();
};

// Potency is written without spaces, "4d6+12(PT)". No technique has a new data version for it, so
// every row is rebuilt.
var upgrade_to_2_0_59 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.59");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Changing Reason moved Recall but not the lore totals that add it, and a lore named after its
// tier was picked never counted; brings both up to date. 2.0.57 did the first, so it comes here too.
var upgrade_to_2_0_58 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.58");
	WuxWorkerKnowledges.UpdateStats(attributeHandler);
	attributeHandler.run();
};

// Empowered is now a preset status (Vigorous Meal gives it outside battle and the token takes it
// when the battle starts), so every sheet stores it switched off; the API can only write
// attributes a sheet has stored.
var upgrade_to_2_0_56 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.56");
	attributeHandler.addUpdate(WuxDef.GetVariable("Stat_Empowered"), "");
	attributeHandler.run();
};

// The ranks of the old Bonus Vitality and Bonus Potency perks. They're no longer perks: an Epic
// Character enters both under the sheet type (WuxEpicBonuses), straight into the stats' _perk
// bonuses, which already hold what the ranks gave.
var OLD_EPIC_PERK_VARIABLES = ["perk-bonus_vitality", "perk-bonus_potency"];

// Bonus Vitality and Bonus Potency left the Perks page for fields under the sheet type. Their
// bonuses stay as they are; the old ranks are cleared and taken off the perk build.
var upgrade_to_2_0_55 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.55");
	let worker = new WuxPerkWorkerBuild();
	attributeHandler.addMod([worker.attrMax, worker.attrBuildDraft, worker.attrBuildFinal].concat(OLD_EPIC_PERK_VARIABLES));
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		OLD_EPIC_PERK_VARIABLES.forEach(variable => attrHandler.addUpdate(variable, 0));
		worker.setBuildStatsFinal(attrHandler);
		OLD_EPIC_PERK_VARIABLES.forEach(variable => worker.removeBuildStat(variable));
		worker.saveBuildStatsToFinal(attrHandler);
		worker.setBuildStatsDraft(attrHandler);
		OLD_EPIC_PERK_VARIABLES.forEach(variable => worker.removeBuildStat(variable));
		worker.revertBuildStatsDraft(attrHandler);
		worker.updatePoints(attrHandler);
	});
	attributeHandler.run();
};

// Vitality is for bosses now: a sheet with 2 that isn't an Epic Character goes down to 1. The
// Bonus Vitality behind it is cleared too, or the next stat update would bring the 2 back.
// Written directly instead of through UpdateStats, which refills HP, Will and Surge.
var upgrade_to_2_0_54 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.54");
	let isPlayerVar = WuxDef.GetVariable("Title_IsPlayer");
	let vitalityDef = WuxDef.Get("Cmb_Vitality");
	let maxVar = vitalityDef.getVariable(WuxDef._max);
	let bonusVar = vitalityDef.getVariable(WuxDef._perk);
	let perkVar = OLD_EPIC_PERK_VARIABLES[0];
	let worker = new WuxPerkWorkerBuild();
	let combatDetailsHandler = new CombatDetailsHandler(attributeHandler);
	attributeHandler.addMod([isPlayerVar, vitalityDef.getVariable(), maxVar, bonusVar, perkVar, worker.attrMax, worker.attrBuildDraft]);
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		if (attrHandler.parseInt(maxVar) !== 2 || attrHandler.parseInt(isPlayerVar) === WuxEpicBonuses.EpicValue) {
			return;
		}
		// Someone already at 0 stays there.
		let current = Math.min(attrHandler.parseInt(vitalityDef.getVariable()), 1);
		attrHandler.addUpdate(vitalityDef.getVariable(), current);
		attrHandler.addUpdate(maxVar, 1);
		attrHandler.addUpdate(bonusVar, 0);
		if (attrHandler.parseInt(perkVar) > 0) {
			worker.setBuildStatsDraft(attrHandler);
			attrHandler.addUpdate(perkVar, 0);
			worker.updateBuildStats(attrHandler, perkVar, 0);
			worker.updatePoints(attrHandler);
		}
		combatDetailsHandler.onUpdateVitality(attrHandler, current);
		combatDetailsHandler.onUpdateMaxVitality(attrHandler, 1);
	});
	attributeHandler.run();
};

// Exemplar's Swifts and the techniques over the damage cap changed, and Quick Grapple moved to
// Grappler: brings the rows up to date.
var upgrade_to_2_0_53 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.53");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Everyone has one more hit's worth of HP and Will: the stats are worked out again.
var upgrade_to_2_0_52 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.52");
	attributeHandler.addFinishCallback(function () {
		let statsHandler = new WorkerAttributeHandler();
		WuxWorkerGeneral.UpdateStats(statsHandler);
		statsHandler.run();
	});
	attributeHandler.run();
};

// Planted Chop joined Rooted Greatblade, and leftover dice became Potency: brings the rows up to
// date.
var upgrade_to_2_0_51 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.51");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Magic techniques cost more Will, to match the larger Will pools. No technique has a new data
// version for it, so every row is rebuilt.
var upgrade_to_2_0_50 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.50");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// Will and the role boosts to it are reworked to follow HP. The role boosts are worked out again,
// then the stats, then the technique rows.
var upgrade_to_2_0_49 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.49");
	attributeHandler.addMod([WuxDef.GetVariable("BoostStyleTech"), WuxDef.GetVariable("BoostGearTech"), WuxDef.GetVariable("BoostPerkTech")]);
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		WuxWorkerActionsService.SetTechniqueBoosters(attrHandler);
	});
	attributeHandler.addFinishCallback(function () {
		let statsHandler = new WorkerAttributeHandler();
		WuxWorkerGeneral.UpdateStats(statsHandler);
		WuxWorkerActions.UpdateAllFormeActions(statsHandler);
		statsHandler.run();
	});
	attributeHandler.run();
};

// Cool Off joined Reasoned Favor, Cheer Up joined Rousing Conviction, and some techniques left
// those styles: brings the rows up to date.
var upgrade_to_2_0_48 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.48");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Intimidation and Provocation were split into six styles, one for each status they cause on a
// Will Break, so some of their techniques moved to new styles: brings the rows up to date.
var upgrade_to_2_0_47 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.47");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// A style only has techniques of one skill, so some techniques moved to other styles, and
// Influence Modifying and Proposals were split up. A character who learned one of those two
// forgets it and gets its point back, and so does one who learned Charming Favor, which was
// merged into Appeals (split up itself in 2.1.4; WuxWorkerStyles.MigrateSplitStyles). 2.0.45 did
// only the first part, so it comes here too.
var upgrade_to_2_0_46 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.46");
	WuxWorkerStyles.MigrateSplitStyles(attributeHandler);
	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});
	attributeHandler.run();
};

// The Actions page lists the free Swift and Aside techniques that give Qi, and several job
// techniques changed CR, action type or condition: fills the list and brings the rows up to
// date. 2.0.42 and 2.0.43 did the same for earlier ones, so they come here too.
var upgrade_to_2_0_44 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.44");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Potency is now Potency Dice plus Edge, and Edge is a stat of its own. The Bonus Potency perk
// raises Edge, so what it gave moves over; then the stats are worked out again.
var upgrade_to_2_0_41 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.41");
	let oldBonusVar = WuxDef.GetVariable("Potency", WuxDef._perk);
	attributeHandler.addMod(oldBonusVar);
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		// Nothing to move the second time, if two players open the sheet at once.
		let bonus = attrHandler.parseInt(oldBonusVar);
		if (bonus == 0) {
			return;
		}
		attrHandler.addUpdate(WuxDef.GetVariable("Edge", WuxDef._perk), bonus);
		attrHandler.addUpdate(oldBonusVar, 0);
	});
	attributeHandler.addFinishCallback(function () {
		let statsHandler = new WorkerAttributeHandler();
		WuxWorkerGeneral.UpdateStats(statsHandler);
		WuxWorkerActions.UpdateAllFormeActions(statsHandler);
		statsHandler.run();
	});
	attributeHandler.run();
};

// Techniques no longer rank up. Every technique stored above rank 1 goes back to 1, which gives
// back the points its ranks cost, and the technique rows lose their rank-up text and buttons.
var upgrade_to_2_0_40 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.40");
	let styleWorker = new WuxStyleWorkerBuild();
	let builds = [styleWorker.attrBuildDraft, styleWorker.attrBuildFinal];
	attributeHandler.addMod(builds.concat([styleWorker.attrMax]));
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		builds.forEach(build => {
			let stats = attrHandler.parseJSON(build);
			if (stats == undefined || stats == "" || stats.values == undefined) {
				return;
			}
			let changed = false;
			Object.keys(stats.values).forEach(key => {
				let stat = stats.values[key];
				if (stat.group == StyleWorkerBuildStats.StyleSetGroup) {
					return;
				}
				let rank = parseInt(stat.value);
				if (!isNaN(rank) && rank > 1) {
					stat.value = "1";
					changed = true;
				}
			});
			if (changed) {
				attrHandler.addUpdate(build, JSON.stringify(stats));
			}
		});
	});
	attributeHandler.addFinishCallback(function () {
		let pointsHandler = new WorkerAttributeHandler();
		let pointsWorker = new WuxStyleWorkerBuild();
		pointsHandler.addMod([pointsWorker.attrBuildDraft, pointsWorker.attrMax]);
		pointsHandler.addGetAttrCallback(function (attrHandler) {
			pointsWorker.setBuildStatsDraft(attrHandler);
			pointsWorker.updatePoints(attrHandler);
		});
		WuxWorkerActions.UpdateAllFormeActions(pointsHandler);
		pointsHandler.run();
	});
	attributeHandler.run();
};

// HP and the role boosts to it are reworked, and Potency is now dice plus a bonus (Potency Dice
// is new). The role boosts are worked out again, then the stats, then the technique rows, which
// hold their damage text.
var upgrade_to_2_0_39 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.39");
	attributeHandler.addMod([WuxDef.GetVariable("BoostStyleTech"), WuxDef.GetVariable("BoostGearTech"), WuxDef.GetVariable("BoostPerkTech")]);
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		WuxWorkerActionsService.SetTechniqueBoosters(attrHandler);
	});
	attributeHandler.addFinishCallback(function () {
		let statsHandler = new WorkerAttributeHandler();
		WuxWorkerGeneral.UpdateStats(statsHandler);
		WuxWorkerActions.UpdateAllFormeActions(statsHandler);
		statsHandler.run();
	});
	attributeHandler.run();
};

// Jing is gone as a stat, and the Bonus Jing perk with it: its ranks and their entry in the
// perk list are cleared. It was free, so no Perk Points come back. Techniques that gave Jing in
// Qi now give 1, and the rows hold that text.
var BONUS_JING_VARIABLE = "perk-bonus_jing";
var upgrade_to_2_0_38 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.38");
	let perkWorker = new WuxPerkWorkerBuild();
	let builds = [perkWorker.attrBuildDraft, perkWorker.attrBuildFinal];
	attributeHandler.addMod([BONUS_JING_VARIABLE, `${BONUS_JING_VARIABLE}${WuxDef._max}`].concat(builds));
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		attrHandler.addUpdate(BONUS_JING_VARIABLE, 0);
		attrHandler.addUpdate(`${BONUS_JING_VARIABLE}${WuxDef._max}`, 0);
		builds.forEach(build => {
			let stats = new WorkerBuildStats();
			stats.import(attrHandler.parseJSON(build));
			let stat = stats.get(BONUS_JING_VARIABLE);
			if (stat != undefined) {
				stat.value = 0;
				stats.cleanValues();
				attrHandler.addUpdate(build, JSON.stringify(stats));
			}
		});
	});
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// The Training pages are gone, and Character Creation's Attributes are on Origin: a character
// saved on one of those pages moves to the Character page, or to Origin.
var upgrade_to_2_0_37 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.37");
	let pageVar = WuxDef.GetVariable("Page");
	let pageSetVar = WuxDef.GetVariable("PageSet");
	attributeHandler.addMod([pageVar, pageSetVar]);
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		let page = attrHandler.parseString(pageVar);
		let pageSet = attrHandler.parseString(pageSetVar);
		if (pageSet === "Training") {
			attrHandler.addUpdate(pageVar, "Character");
			attrHandler.addUpdate(pageSetVar, "Core");
			attrHandler.addUpdate(WuxDef.GetVariable("PageSet_Core", WuxDef._tab), "Overview");
		}
		else if (pageSet === "Builder" && page === "Attributes") {
			attrHandler.addUpdate(pageVar, "Origin");
		}
	});
	attributeHandler.run();
};

// The Focus rules' text, which the rows hold. 2.0.34 and 2.0.35 did the same for earlier wordings,
// so they come here too.
var upgrade_to_2_0_36 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.36");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler, {value: true});
	attributeHandler.run();
};

// The Job filter's dropdown: lists the learned jobs, and marks which ones each technique's row
// is from.
var upgrade_to_2_0_33 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.33");
	WuxWorkerActions.UpdateVisibilityOfFormeActions(attributeHandler);
	attributeHandler.run();
};

// The Styles filter's dropdown: lists the learned styles, and marks which one each technique's
// row is from.
var upgrade_to_2_0_32 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.32");
	WuxWorkerActions.UpdateVisibilityOfFormeActions(attributeHandler);
	attributeHandler.run();
};

// The Bonus Round EN perk is now Bonus Jing. Its ranks and its entries in the perk lists move to
// the new name; the Jing it gives is stored with that stat, so it stays as it is.
var OLD_BONUS_JING_VARIABLE = "perk-bonus_round_en";
var upgrade_to_2_0_31 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.31");
	let perkWorker = new WuxPerkWorkerBuild();
	// The Bonus Jing perk is gone (2.0.38 clears it), so its variable is named here.
	let newVariable = BONUS_JING_VARIABLE;
	let builds = [perkWorker.attrBuildDraft, perkWorker.attrBuildFinal];
	attributeHandler.addMod([OLD_BONUS_JING_VARIABLE, `${OLD_BONUS_JING_VARIABLE}${WuxDef._max}`].concat(builds));
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		["", WuxDef._max].forEach(suffix => {
			let value = attrHandler.parseInt(`${OLD_BONUS_JING_VARIABLE}${suffix}`);
			if (value > 0) {
				attrHandler.addUpdate(`${newVariable}${suffix}`, value);
				attrHandler.addUpdate(`${OLD_BONUS_JING_VARIABLE}${suffix}`, 0);
			}
		});
		builds.forEach(build => {
			let stats = attrHandler.parseString(build);
			if (stats.includes(`"${OLD_BONUS_JING_VARIABLE}"`)) {
				attrHandler.addUpdate(build, stats.split(`"${OLD_BONUS_JING_VARIABLE}"`).join(`"${newVariable}"`));
			}
		});
	});
	attributeHandler.run();
};

// EN is called Qi in the last technique texts that still said EN; the rows hold that text.
var upgrade_to_2_0_30 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.30");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Geo Focus, Material Focus and Material Focus II became Round Start techniques, which have
// their own section on the Actions page; their rows move there from Reaction.
var upgrade_to_2_0_29 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.29");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// The variants of gear's techniques became styles of their own. A gear technique's row that
// was showing one of its variants goes back to the technique the gear grants.
var upgrade_to_2_0_28 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.28");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Techniques for another ancestry never show on the Actions page.
var upgrade_to_2_0_27 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.27");
	WuxWorkerActions.UpdateVisibilityOfFormeActions(attributeHandler);
	attributeHandler.run();
};

// Techniques above the character's max CR never show on the Actions page.
var upgrade_to_2_0_26 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.26");
	WuxWorkerActions.UpdateVisibilityOfFormeActions(attributeHandler);
	attributeHandler.run();
};

// Technique cards show the symbol of the one element they are tied to, stored on each row.
var upgrade_to_2_0_25 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.25");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Upgrades and quick changes could update the technique rows at the same time and add every
// technique twice. Updating the rows removes the duplicates.
var upgrade_to_2_0_24 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.24");
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// The Basic action type was renamed Tempo, so its techniques moved to a list of their own.
// Clears the old list and fills the new one.
var upgrade_to_2_0_23 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.23");
	attributeHandler.addRepeatingSection("RepeatingTechBasic");
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		attrHandler.getRepeatingSection("RepeatingTechBasic").removeAllIds();
	});
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Techniques the character can't use show with the reason why, instead of being hidden.
var upgrade_to_2_0_22 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.22");
	WuxWorkerActions.UpdateVisibilityOfFormeActions(attributeHandler);
	attributeHandler.run();
};

// The Actions page's techniques moved from one list into one per action type, the basic
// actions are printed into the sheet, and the filters became a fixed set (All, Turn Start,
// Combat...). Clears the old list and fills the new ones. A character's own custom filters
// stay stored but are no longer used.
var upgrade_to_2_0_21 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.21");
	attributeHandler.addUpdate(WuxDef.GetVariable("Action_FormeTechniques", "FilterPreset"), "All");
	attributeHandler.addRepeatingSection("RepeatingFormeTech");
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		attrHandler.getRepeatingSection("RepeatingFormeTech").removeAllIds();
	});
	WuxWorkerActions.UpdateAllFormeActions(attributeHandler);
	attributeHandler.run();
};

// Mana, Fire's Physio, gravity, force and sound magic became Awakenings, taken with
// Perk Points. A character who learned one of those styles forgets it and gets its
// point back (WuxWorkerStyles.MigrateAwakeningStyles).
var upgrade_to_2_0_20 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.20");
	WuxWorkerStyles.MigrateAwakeningStyles(attributeHandler);
	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});
	attributeHandler.run();
};

// Three perks became others, and a character with one gets the perk that replaced it,
// its other techniques, and its cost instead of the old one:
// - Master Builder became Master Engineer. Build Expertise is now Engineer Expertise,
//   and Tinker Expertise became Disarming Expertise, in the new Master Tinker perk, so
//   the character loses it.
// - Light Sleeper is part of Night Watch, Iron Stomach of Hearty Eater, and Steel Nerves
//   and Blind Sense of Sixth Sense.
// Lockpick Expertise moved from Light Fingers to Master Tinker, so a character without
// Master Tinker loses it.
var REPLACED_PERKS = [
	{old: "Master Builder", name: "Master Engineer", removed: ["Build Expertise", "Tinker Expertise"]},
	{old: "Light Sleeper", name: "Night Watch", removed: []},
	{old: "Iron Stomach", name: "Hearty Eater", removed: []},
	{old: "Steel Nerves", name: "Sixth Sense", removed: []},
	{old: "Blind Sense", name: "Sixth Sense", removed: []}
];
var upgrade_to_2_0_19 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.19");
	let perkWorker = new WuxPerkWorkerBuild();
	let formeNameVar = WuxDef.GetVariable("Forme_Name");
	let getPerkVariable = name => `${WuxDef.GetVariable("Perk")}-${Format.ToFieldName(name)}`;
	attributeHandler.addRepeatingSection("RepeatingPerks");
	let repeater = attributeHandler.getRepeatingSection("RepeatingPerks");
	repeater.addFieldNames([formeNameVar]);
	attributeHandler.addMod([perkWorker.attrMax, perkWorker.attrBuildDraft, perkWorker.attrBuildFinal]);
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		let hasPerk = (attr, name) => {
			let stats = attrHandler.parseJSON(attr);
			return stats != undefined && stats.keys != undefined && stats.keys.includes(getPerkVariable(name));
		};
		let rows = repeater.ids.map(id => ({id: id, name: attrHandler.parseString(repeater.getFieldName(id, formeNameVar))}));
		if (![perkWorker.attrBuildFinal, perkWorker.attrBuildDraft].some(attr => hasPerk(attr, "Master Tinker"))) {
			rows.filter(row => row.name === "Lockpick Expertise").forEach(row => repeater.removeId(row.id));
		}

		let finalPerks = REPLACED_PERKS.filter(entry => hasPerk(perkWorker.attrBuildFinal, entry.old));
		let draftPerks = REPLACED_PERKS.filter(entry => hasPerk(perkWorker.attrBuildDraft, entry.old));
		let replaced = REPLACED_PERKS.filter(entry => finalPerks.includes(entry) || draftPerks.includes(entry));
		if (replaced.length === 0) return;

		replaced.forEach(entry => {
			rows.filter(row => entry.removed.includes(row.name)).forEach(row => repeater.removeId(row.id));
			WuxWorkerPerks.GetPerkTechniqueNames(WuxPerks.Get(entry.name)).forEach(techniqueName => {
				if (rows.some(row => row.name === techniqueName)) return;
				let rowId = repeater.generateRowId();
				rows.push({id: rowId, name: techniqueName});
				attrHandler.addUpdate(repeater.getFieldName(rowId, formeNameVar), techniqueName);
				WuxWorkerStyles.PopulateStyleTechniqueDisplay(attrHandler, repeater, rowId, techniqueName);
			});
		});

		let rewrite = entry => {
			perkWorker.removeBuildStat(getPerkVariable(entry.old));
			perkWorker.addBuildStat(attrHandler, getPerkVariable(entry.name), WuxPerks.Get(entry.name).cost);
		};
		perkWorker.setBuildStatsFinal(attrHandler);
		finalPerks.forEach(rewrite);
		perkWorker.saveBuildStatsToFinal(attrHandler);
		perkWorker.setBuildStatsDraft(attrHandler);
		draftPerks.forEach(rewrite);
		perkWorker.revertBuildStatsDraft(attrHandler);
		perkWorker.updatePoints(attrHandler);
	});
	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});
	attributeHandler.run();
};

// Perk Techniques were combined into fewer perks (Perks.json's Techniques), Duskstep
// is gone, and Darkvision and Time Sensitivity moved into Awakening styles (Illusion
// and Darkness, Time Dilation). A character keeps every combined perk they had any
// part of, gains its other techniques, and pays its one cost instead of the old
// perks' costs; a removed perk is forgotten and refunded. Several combined perks
// now also hold a Boost technique (Base Speed, Dash Speed, WILL or HP), which the
// builder's action update applies.
// Techniques renamed since: the perk now holding the new name takes the old one's place.
var RENAMED_PERK_TECHNIQUES = {"Engineer Expertise": "Build Expertise", "Disarming Expertise": "Tinker Expertise"};
var REMOVED_PERK_TECHNIQUES = ["Darkvision", "Time Sensitivity", "Duskstep"];
var COMBINED_PERK_TECHNIQUES = ["Sea Legs", "Fast Climb", "Fast Swim", "Earthglide", "Windwalker", "Stonegrip", "Ice Skate",
	"Cooking Expertise", "Joyful Meal", "Steadfast Meal", "Permanent Creations", "Tinker Expertise", "Expel Spirit", "Spirit Sense",
	"Find Ether Signature", "Trace Ether Signature", "Extinguish Fire", "Quick-Dry", "Resilient Mind", "Cool Head",
	"Loosen Vines", "Clean Mud", "Demagnetize", "Build Expertise"];
var upgrade_to_2_0_18 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.18");
	let perkWorker = new WuxPerkWorkerBuild();
	let formeNameVar = WuxDef.GetVariable("Forme_Name");
	let perkVariable = perk => new PerkData(perk).createDefinition(WuxDef.Get("Perk")).getVariable();
	let oldVariable = name => `${WuxDef.GetVariable("Perk")}-${Format.ToFieldName(name)}`;
	let oldNames = REMOVED_PERK_TECHNIQUES.concat(COMBINED_PERK_TECHNIQUES);
	attributeHandler.addRepeatingSection("RepeatingPerks");
	let repeater = attributeHandler.getRepeatingSection("RepeatingPerks");
	repeater.addFieldNames([formeNameVar]);
	attributeHandler.addMod([perkWorker.attrMax, perkWorker.attrBuildDraft, perkWorker.attrBuildFinal]);
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		let rows = repeater.ids.map(id => ({id: id, name: attrHandler.parseString(repeater.getFieldName(id, formeNameVar))}));
		let finalStats = attrHandler.parseJSON(perkWorker.attrBuildFinal);
		let draftStats = attrHandler.parseJSON(perkWorker.attrBuildDraft);
		let hadPerk = name => rows.some(row => row.name === name)
			|| [finalStats, draftStats].some(stats => stats && stats.keys && stats.keys.includes(oldVariable(name)));

		// The combined perks a character had any part of.
		let gained = [];
		WuxPerks.Filter([new DatabaseFilterData("group", "Perk Technique")]).forEach(perk => {
			let names = WuxWorkerPerks.GetPerkTechniqueNames(perk);
			// Lockpick Expertise came with Light Fingers then, so it does not count for Master Tinker.
			if (names.length > 1 && names.some(name => name !== "Lockpick Expertise" && hadPerk(name) || (RENAMED_PERK_TECHNIQUES[name] != undefined && hadPerk(RENAMED_PERK_TECHNIQUES[name])))) gained.push(new PerkData(perk));
		});

		// A renamed technique's old row goes; its perk adds the new one below.
		rows.filter(row => REMOVED_PERK_TECHNIQUES.includes(row.name) || Object.values(RENAMED_PERK_TECHNIQUES).includes(row.name)).forEach(row => repeater.removeId(row.id));
		gained.forEach(perk => {
			WuxWorkerPerks.GetPerkTechniqueNames(perk).forEach(techniqueName => {
				if (rows.some(row => row.name === techniqueName) || WuxTechs.Get(techniqueName) == undefined) return;
				let rowId = repeater.generateRowId();
				attrHandler.addUpdate(repeater.getFieldName(rowId, formeNameVar), techniqueName);
				WuxWorkerStyles.PopulateStyleTechniqueDisplay(attrHandler, repeater, rowId, techniqueName);
			});
		});

		let rewrite = function () {
			oldNames.forEach(name => perkWorker.removeBuildStat(oldVariable(name)));
			gained.forEach(perk => perkWorker.addBuildStat(attrHandler, perkVariable(perk), perk.cost));
		};
		perkWorker.setBuildStatsFinal(attrHandler);
		rewrite();
		perkWorker.saveBuildStatsToFinal(attrHandler);
		perkWorker.setBuildStatsDraft(attrHandler);
		rewrite();
		perkWorker.revertBuildStatsDraft(attrHandler);
		perkWorker.updatePoints(attrHandler);

		let anyRows = rows.some(row => !REMOVED_PERK_TECHNIQUES.includes(row.name)) || gained.length > 0;
		attrHandler.addUpdate(WuxDef.GetVariable("Action_PerkIsVisible"), anyRows ? "on" : "0");
	});
	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});
	attributeHandler.run();
};

// The Mobility, Acrobatics and Stealth styles were split up: their techniques
// joined the martial-arts styles. A character who learned one forgets it and
// gets its point back (WuxWorkerStyles.MigrateRemovedStyles).
var upgrade_to_2_0_17 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.17");
	WuxWorkerStyles.MigrateRemovedStyles(attributeHandler);
	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});
	attributeHandler.run();
};

// The Perks page became one catalog. Job Points can no longer be bought with Perk
// Points (they come from Training now) and the Stat Boost perks are gone: both
// are set back to 0 with their bonuses, and their Perk Points refunded. Each magic
// Awakening now grants its style for free, so a character with one learns it
// (or stops paying for it), and the Job pool is recounted without the bought points.
var REMOVED_STAT_BOOST_PERKS = [
	{field: "increase_hp", stat: "HP"}, {field: "increase_will", stat: "WILL"},
	{field: "increase_base_speed", stat: "Cmb_Mv"}, {field: "increase_dash_speed", stat: "Cmb_MvDash"},
	{field: "increase_starting_en", stat: "StartQi"}, {field: "bonus_equipment_slots", stat: "EquipmentSlots"}
];
var upgrade_to_2_0_16 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.16");
	let perkWorker = new WuxPerkWorkerBuild();
	let jobManager = new WuxWorkerBuildManager(["Job"]);
	jobManager.setupAttributeHandlerForPointUpdate(attributeHandler);
	let styleRepeater = WuxWorkerPerks.AddBranchPerkMods(attributeHandler);
	let removedVars = REMOVED_STAT_BOOST_PERKS.map(perk => `perk-${perk.field}`)
		.concat([WuxDef.GetVariable("AdvancementJob")]);
	attributeHandler.addMod([perkWorker.attrBuildFinal].concat(removedVars));
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		removedVars.forEach(variable => attrHandler.addUpdate(variable, 0));
		REMOVED_STAT_BOOST_PERKS.forEach(perk => {
			let statDef = WuxDef.Get(perk.stat);
			if (statDef != undefined) attrHandler.addUpdate(statDef.getVariable(WuxDef._perk), 0);
		});
		perkWorker.setBuildStatsFinal(attrHandler);
		removedVars.forEach(variable => perkWorker.removeBuildStat(variable));
		perkWorker.saveBuildStatsToFinal(attrHandler);
		perkWorker.setBuildStatsDraft(attrHandler);
		removedVars.forEach(variable => perkWorker.removeBuildStat(variable));
		perkWorker.revertBuildStatsDraft(attrHandler);
		// Re-applies every Branch perk the character has: its free style and its
		// cost, and recounts Perk Points.
		WuxWorkerPerks.ApplyBranchPerkChanges(attrHandler, new Map(), styleRepeater);
		jobManager.setAttributeHandlerPoints(attrHandler);
	});
	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});
	attributeHandler.run();
};

// The GM-only Character Perks (Bonus Vitality, Potency, Jing) now need the new
// Epic Character sheet type, and heroic characters no longer get a free rank of Bonus
// Vitality. A non-player character that already has one becomes Epic so it keeps it;
// a heroic character loses them. Generic sheets keep theirs untouched.
var upgrade_to_2_0_15 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.15");
	let isPlayerVar = WuxDef.GetVariable("Title_IsPlayer");
	let perkVars = OLD_EPIC_PERK_VARIABLES.concat(OLD_BONUS_JING_VARIABLE);
	attributeHandler.addMod([isPlayerVar].concat(perkVars));
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		let isPlayer = attrHandler.parseInt(isPlayerVar);
		let hasEpicPerk = perkVars.some(v => attrHandler.parseInt(v) > 0);
		if (isPlayer === 1) {
			let clearHandler = new WorkerAttributeHandler();
			WuxWorkerPerks.ClearEpicBonuses(clearHandler);
			perkVars.forEach(variable => clearHandler.addUpdate(variable, 0));
			attrHandler.addFinishCallback(function () { clearHandler.run(); });
		} else if (isPlayer === 0 && hasEpicPerk) {
			attrHandler.addUpdate(isPlayerVar, WuxEpicBonuses.EpicValue);
		}
	});
	attributeHandler.run();
};

// Advancement Points are gone: Job, Style and Knowledge points draw Training Points
// past their own max instead (WuxTrainingPool, WJS-Service.js). Recomputes the three's
// max (Advancement Points spent on them no longer count) and their Training state once,
// and Perk Points, which only heroic characters now gain. Character creation lost its
// Advancement page (now a card on Origin) for a Perks page, and Advancement lost its
// page altogether (XP and PP convert from the Character page): a character left on
// it moves to Perks, Jobs or the Character page. Writes the Convert buttons' flags.
var upgrade_to_2_0_14 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.14");
	let manager = new WuxWorkerBuildManager(["Job", "Technique", "Knowledge", "Perk"]);
	manager.setupAttributeHandlerForPointUpdate(attributeHandler);
	let trainingWorker = new WuxTrainingWorkerBuild();
	let pageVar = WuxDef.GetVariable("Page");
	let pageSetVar = WuxDef.GetVariable("PageSet");
	attributeHandler.addMod([pageVar, pageSetVar, WuxDef.GetVariable("XP"), WuxDef.GetVariable("PP")]);
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		if (attrHandler.parseString(pageVar) == "Advancement") {
			let pageSet = attrHandler.parseString(pageSetVar);
			attrHandler.addUpdate(pageVar, pageSet == "Builder" ? "Perks" : pageSet == "Advancement" ? "Jobs" : "Character");
		}
		WuxConversionFlags.Write(attrHandler, "XP", attrHandler.parseInt(WuxDef.GetVariable("XP")));
		WuxConversionFlags.Write(attrHandler, "PP", attrHandler.parseInt(WuxDef.GetVariable("PP")));
		manager.setAttributeHandlerPoints(attrHandler);
		trainingWorker.setPointsMax(attrHandler);
		trainingWorker.updatePoints(attrHandler);
	});
	attributeHandler.run();
};

// The style popup gained a Learned tab, shown while any style is learned. Writes
// its count (with the Styles page's flags) once for existing characters.
var upgrade_to_2_0_13 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.13");
	WuxWorkerStyles.RefreshStyleFlags(attributeHandler);
	attributeHandler.run();
};

// The Styles page became skill cards that list each learned style (DisplayStylesPage).
// Writes the cards' learned flags and counts once for existing characters.
var upgrade_to_2_0_12 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.12");
	WuxWorkerStyles.RefreshStyleFlags(attributeHandler);
	attributeHandler.run();
};

// A style (a themed group of techniques) became what a player learns, instead of
// single techniques. Learns every style holding a technique the character had
// learned, keeping the old techniques as a record (WuxWorkerStyles.MigrateToStyleSets).
var upgrade_to_2_0_11 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.11");
	WuxWorkerStyles.MigrateToStyleSets(attributeHandler);
	attributeHandler.run();
};

// The Gear page's consumables became a belt of slot tiles, filled from the equipped
// list (WuxWorkerGear.RefreshBelt). Fills them once for existing characters.
var upgrade_to_2_0_10 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.10");
	WuxWorkerGear.RefreshBelt(attributeHandler);
	attributeHandler.run();
};

// The Gear page's Equipment became one list: equipped items stay in their own row
// (flagged with Gear_ItemIsEquipped) instead of moving to RepeatingSyncedEquipment.
// Moves every character's equipped items back into that list once.
var upgrade_to_2_0_9 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.9");
	WuxWorkerGear.MergeEquippedIntoList(attributeHandler);
	attributeHandler.run();
};

// The Character page's lore rows now show each specialization's rank name and check total
// (LoreRankName/LoreTotal, written by WuxWorkerKnowledges.UpdateStats). Existing characters
// only get them the next time that runs (CR change, build commit), so run it once here.
var upgrade_to_2_0_8 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.8");
	WuxWorkerKnowledges.UpdateStats(attributeHandler);
	attributeHandler.run();
};

// Filled in the technique filter presets, which the Actions page no longer uses.
var upgrade_to_2_0_7 = function (currentVersion) {
	loaderAttrubuteHandler(currentVersion, "2.0.7").run();
};

// Popup_ManualCategory is a brand-new attribute (Manual/Game Guide popup,
// GuideCat definition group) - existing characters were already at the
// current version before it existed, so versioning() below would otherwise
// treat them as fully up to date and never seed it, leaving it permanently
// unset. Same reasoning as Page_Sidebar's own seeding in upgrade_to_1_0_0:
// the raw HTML value= default on the popup's own hidden flags only reliably
// applies to brand-new characters, not ones migrating forward.
var upgrade_to_2_0_6 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.6");

	let guideCategories = WuxDef.Filter(new DatabaseFilterData("group", "GuideCat"));
	if (guideCategories.length > 0) {
		attributeHandler.addUpdate(WuxDef.GetVariable("Popup_ManualCategory"), guideCategories[0].name);
	}

	attributeHandler.run();
};

var upgrade_to_2_0_5 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.5");
	attributeHandler.run();

	// WuxWorkerGeneral.ExportBackgroundData();
};

var upgrade_to_2_0_4 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.4");

	const helpSectionKeys = ["Title_StartingData", "Soc_Influence"];

	const pageSetVar = WuxDef.GetVariable("PageSet");
	attributeHandler.addMod(pageSetVar);
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		if (attrHandler.parseString(pageSetVar) !== "Builder") {
			return;
		}
		for (const key of helpSectionKeys) {
			attrHandler.addUpdate(WuxDef.GetVariable(key, WuxDef._info), "on");
		}
	});

	attributeHandler.run();
};

var upgrade_to_2_0_3 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.3");

	const helpSectionKeys = [
		"Page_OverviewCharacter", "Title_StatSummary", "Title_Origin", "Title_Notebook",
		"Page_GearConsumables", "Page_GearEquipment", "Title_TechniqueChange", "Title_Techniques",
		"Page_Styles", "Title_Emotes", "Page_Origin", "Page_Advancement",
		"Page_Perks", "Title_PerkTechniques", "Title_JobsByDifficulty", "Page_Attributes",
		"Page_Skills", "Page_AffectedStats", "Page_Language", "Page_Lore", "Title_Background"
	];

	const pageSetVar = WuxDef.GetVariable("PageSet");
	attributeHandler.addMod(pageSetVar);
	attributeHandler.addGetAttrCallback(function (attrHandler) {
		if (attrHandler.parseString(pageSetVar) !== "Builder") {
			return;
		}
		for (const key of helpSectionKeys) {
			attrHandler.addUpdate(WuxDef.GetVariable(key, WuxDef._info), "on");
		}
	});

	attributeHandler.run();
};

var upgrade_to_2_0_2 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.2");
	attributeHandler.addUpdate(WuxDef.GetVariable("Gear_AutoEquipItems"), "on");
	
	const presetStatusDefs = WuxDef.Filter([new DatabaseFilterData("group", "Status")]).filter(function (def) {
		return def.presetStatus;
	});

	for (const def of presetStatusDefs) {
		attributeHandler.addUpdate(def.getVariable(), def.hasRanks ? 0 : "");
	}

	for (const variable of WuxHarmony.GetVariables()) {
		attributeHandler.addUpdate(variable, "0");
	}

	attributeHandler.run();
};

var upgrade_to_2_0_0 = function (currentVersion) {
	// Runs separately — clears old popup repeating section outside the main handler
	let inspectPopupOldItemsRepeater = new WorkerRepeatingSectionHandler("ItemPopupValues");
	inspectPopupOldItemsRepeater.getIds(function (itemPopupRepeater) {
		itemPopupRepeater.removeAllIds();
	});

	let styleWorker = new WuxStyleWorkerBuild();
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "2.0.0");

	// Fixed-value updates — none of these depend on read attributes
	attributeHandler.addUpdate(WuxDef.GetVariable("Soc_Impatience"), 0);
	attributeHandler.addUpdate(WuxDef.GetVariable("Soc_Impatience", WuxDef._max), 16);
	attributeHandler.addUpdate(WuxDef.GetVariable("AdvancementJob"), 0);
	attributeHandler.addUpdate(WuxDef.GetVariable("AdvancementSkill"), 0);
	attributeHandler.addUpdate(WuxDef.GetVariable("Gear_EquipmentIsVisible"), "0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Gear_EquipmentIsVisible", WuxDef._gear), "0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Gear_ConsumableIsVisible"), "0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Gear_ConsumableIsVisible", WuxDef._gear), "0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Action_StyleIsVisible"), "0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Action_PerkIsVisible"), "0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Jin"), 1000);
	attributeHandler.addUpdate(WuxDef.GetVariable("Loading"), "0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Page"), "Origin");
	attributeHandler.addUpdate(WuxDef.GetVariable("PageSet"), "Builder");

	attributeHandler.addUpdate(WuxDef.GetVariable("Forme_JobSlot"), "");

	// Variables needed inside the callback — computed once here
	const affinityAspectVar = WuxDef.GetVariable("AffinityAspect");
	const affinityVar = WuxDef.GetVariable("Affinity");
	const knowledgeVar = WuxDef.GetVariable("TrainingKnowledge");
	const loreTierVar = WuxDef.GetVariable("Lore_Tier");
	const loreSubTypeVar = WuxDef.GetVariable("Lore_SubType");
	const loreNameVar = WuxDef.GetVariable("Lore_Name");
	const loreRepeaterIds = [
		"RepeaterAcademic", "RepeaterProfession", "RepeaterCraftmanship",
		"RepeaterGeography", "RepeaterHistory", "RepeaterCulture"
	];
	const loreCategoryDefinitions = WuxDef.Filter(new DatabaseFilterData("group", "LoreCategory"));

	// Attributes to read
	attributeHandler.addMod(affinityVar);
	attributeHandler.addFormulaMods(styleWorker.definition);
	attributeHandler.addMod(styleWorker.attrBuildDraft);
	attributeHandler.addMod(styleWorker.attrMax);

	// Repeating sections (IDs fetched during run before the callback fires)
	attributeHandler.addRepeatingSection("RepeatingEquipment");
	attributeHandler.addRepeatingSection("RepeatingConsumables");
	attributeHandler.addRepeatingSection("RepeatingStyles");
	for (const loreRepeaterId of loreRepeaterIds) {
		attributeHandler.addRepeatingSection(loreRepeaterId);
		attributeHandler.getRepeatingSection(loreRepeaterId).addFieldNames([loreTierVar, loreSubTypeVar, loreNameVar]);
	}
	for (const loreCategoryDefinition of loreCategoryDefinitions) {
		attributeHandler.addMod(loreCategoryDefinition.getVariable(WuxDef._rank));
	}

	WuxWorkerGeneral.UpdatePerkMaxRanks(attributeHandler);

	let advancementWorker = new WuxAdvancementWorkerBuild();
	advancementWorker.updateAdvancementPoints(attributeHandler);

	let manager = new WuxWorkerBuildManager(["Skill", "Job", "Knowledge", "Attribute", "Perk", "Style"]);
	manager.setupAttributeHandlerForPointUpdate(attributeHandler);

	attributeHandler.addGetAttrCallback(function (attrHandler) {
		// Set affinity aspect from the current affinity value
		attrHandler.addUpdate(affinityAspectVar, attrHandler.parseString(affinityVar));

		// Clear old equipment and consumable rows
		attrHandler.getRepeatingSection("RepeatingEquipment").removeAllIds();
		attrHandler.getRepeatingSection("RepeatingConsumables").removeAllIds();

		// Migrate lore data to the new build stats format
		let loreWorker = new WuxLoreWorkerBuild();
		loreWorker.buildStats = new WorkerBuildStats();

		for (const loreCategoryDefinition of loreCategoryDefinitions) {
			let rawRank = attrHandler.parseString(loreCategoryDefinition.getVariable(WuxDef._rank));
			if (rawRank === "on" || parseInt(rawRank) > 0) {
				let key = `General ${loreCategoryDefinition.title}`;
				loreWorker.buildStats.add(key, new WorkerBuildStat([key, "on"]));
			}
		}
		for (const loreRepeaterId of loreRepeaterIds) {
			let repeater = attrHandler.getRepeatingSection(loreRepeaterId);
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

		// Reset style worker build stats (clears stale technique data)
		attrHandler.getRepeatingSection("RepeatingStyles").removeAllIds();
		attrHandler.addUpdate(WuxDef.GetVariable("Action_StyleIsVisible"), "0");
		styleWorker.setBuildStatsDraft(attrHandler);
		styleWorker.clearBuildStats();
		styleWorker.setPointsMax(attrHandler);
		styleWorker.updatePoints(attrHandler);
		styleWorker.revertBuildStatsDraft(attrHandler);

		// Rebuild all build point stats from current sheet state; Job and Perk are fully reset
		manager.iterate(function (worker) {
			if (worker.definition.name === "Job" || worker.definition.name === "Perk") {
				worker.buildStats = new WorkerBuildStats();
				for (const variable of worker.getBuildVariables()) {
					attrHandler.addUpdate(variable, "0");
				}
			} else {
				worker.setBuildStatsDraft(attrHandler);
			}

			attrHandler.addUpdate(worker.attrBuildDraft, JSON.stringify(worker.buildStats));
			worker.setPointsMax(attrHandler);
			worker.updatePoints(attrHandler);
		});

		// Re-run the advancement worker with TrainingKnowledge explicitly in the build stats,
		// since the old draft may not have included it.
		let advWorkerFix = new WuxAdvancementWorkerBuild();
		advWorkerFix.setBuildStatsDraft(attrHandler);
		let knowledgeCount = attrHandler.parseInt(knowledgeVar);
		advWorkerFix.buildStats.add(knowledgeVar, new WorkerBuildStat([knowledgeVar, knowledgeCount.toString()]));
		attrHandler.addUpdate(advWorkerFix.attrBuildDraft, JSON.stringify(advWorkerFix.buildStats));
		advWorkerFix.setPointsMax(attrHandler);
		advWorkerFix.updatePoints(attrHandler);
	});

	WuxWorkerJobs.RefreshStats(attributeHandler);
	WuxWorkerSkills.RefreshStats(attributeHandler);
	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});

	attributeHandler.run();
};

var upgrade_to_1_0_0 = function (currentVersion) {
	let attributeHandler = loaderAttrubuteHandler(currentVersion, "1.0.0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Loading"), "0");
	attributeHandler.addUpdate(WuxDef.GetVariable("Page"), "Origin");
	attributeHandler.addUpdate(WuxDef.GetVariable("PageSet"), "Builder");
	attributeHandler.addUpdate(WuxDef.GetVariable("PageSet_Core", WuxDef._tab), "Overview");
	attributeHandler.addUpdate(WuxDef.GetVariable("PageSet_Advancement", WuxDef._tab), "Advancement");
	attributeHandler.addUpdate(WuxDef.GetVariable("Qi"), 0);
	attributeHandler.addUpdate(WuxDef.GetVariable("Qi", WuxDef._max), 9);
	attributeHandler.addUpdate(WuxDef.GetVariable("MvCharge"), 0);
	attributeHandler.addUpdate(WuxDef.GetVariable("Page_Sidebar"), "on");

	let statBonusFilter = WuxDef.Filter([new DatabaseFilterData("group", "StatBonus")]);
	for (let i = 0; i < statBonusFilter.length; i++) {
		attributeHandler.addFormulaMods(statBonusFilter[i]);
	}

	let advancementWorker = new WuxAdvancementWorkerBuild();
	advancementWorker.setBuildStatsDraft(attributeHandler);
	attributeHandler.addUpdate(WuxDef.GetVariable("XP"), 0);
	attributeHandler.addUpdate(WuxDef.GetVariable("Vitality", WuxDef._max), 1);
	advancementWorker.updateLevel(attributeHandler, WuxDef.GetVariable("Level"), 1);

	let trainingWorker = new WuxTrainingWorkerBuild();
	trainingWorker.setBuildStatsDraft(attributeHandler);
	attributeHandler.addUpdate(WuxDef.GetVariable("PP"), 0);
	attributeHandler.addUpdate(WuxDef.GetVariable("Training"), 0);
	attributeHandler.addUpdate(WuxDef.GetVariable("Training", WuxDef._max), 0);
	trainingWorker.updateTrainingPoints(attributeHandler);

	let manager = new WuxWorkerBuildManager(["Skill", "Job", "Knowledge", "Attribute", "Perk"]);
	manager.setupAttributeHandlerForPointUpdate(attributeHandler);

	attributeHandler.addGetAttrCallback(function (attrHandler) {

		// update all slots
		let jobDef = WuxDef.Get("JobSlots");
		attrHandler.addUpdate(jobDef.getVariable(), jobDef.formula.getValue(attrHandler));
		let arteformDef = WuxDef.Get("AdvancedSlots");
		attrHandler.addUpdate(arteformDef.getVariable(), arteformDef.formula.getValue(attrHandler));
		let advancedDef = WuxDef.Get("StyleSlots");
		attrHandler.addUpdate(advancedDef.getVariable(), advancedDef.formula.getValue(attrHandler));
		let weaponDef = WuxDef.Get("WeaponSlots");
		attrHandler.addUpdate(weaponDef.getVariable(), weaponDef.formula.getValue(attrHandler));
		let equipmentDef = WuxDef.Get("EquipmentSlots");
		attrHandler.addUpdate(equipmentDef.getVariable(), equipmentDef.formula.getValue(attrHandler));

		manager.iterate(function(worker) {
			worker.setBuildStatsDraft(attrHandler);
			attrHandler.addUpdate(worker.attrBuildDraft, JSON.stringify(worker.buildStats));
			worker.setPointsMax(attributeHandler);
			worker.updatePoints(attributeHandler);
		});

		for (let i = 0; i < statBonusFilter.length; i++) {
			attrHandler.addUpdate(statBonusFilter[i].getVariable(), statBonusFilter[i].formula.getValue(attrHandler));
		}
	});

	attributeHandler.addFinishCallback(function () {
		WuxWorkerActions.TriggerBuilderActionUpdate();
	});

	attributeHandler.run();
};

var loaderAttrubuteHandler = function (currentVersion, newVersion) {
	console.log(`Upgrading v${currentVersion} to v${newVersion}`);
	let attributeHandler = new WorkerAttributeHandler();
	attributeHandler.addUpdate("version", newVersion);
	if (currentVersion != newVersion) {
		attributeHandler.addFinishCallback(versioning);
	}
	return attributeHandler;
}

var versioning = function () {
	getAttrs(["version"], function (v) {
		console.log("Checking version " + v["version"]);

		switch(v["version"]) {
			case wuxCurrentVersion:
				console.log(`Wuxing Sheet modified from 5th Edition OGL by Roll20 v${wuxCurrentVersion}`);
				WuxWorkerActions.RemoveDuplicateTechniques().then(WuxWorkerActions.CheckPickFilters);
				break;
			case "2.1.18":
				upgrade_to_2_1_19(v["version"]);
				break;
			case "2.1.17":
				upgrade_to_2_1_18(v["version"]);
				break;
			case "2.1.16":
				upgrade_to_2_1_17(v["version"]);
				break;
			case "2.1.15":
				upgrade_to_2_1_16(v["version"]);
				break;
			case "2.1.14":
				upgrade_to_2_1_15(v["version"]);
				break;
			case "2.1.13":
				upgrade_to_2_1_14(v["version"]);
				break;
			case "2.1.12":
				upgrade_to_2_1_13(v["version"]);
				break;
			case "2.1.11":
				upgrade_to_2_1_12(v["version"]);
				break;
			case "2.1.10":
				upgrade_to_2_1_11(v["version"]);
				break;
			case "2.1.9":
				upgrade_to_2_1_10(v["version"]);
				break;
			case "2.1.8":
				upgrade_to_2_1_9(v["version"]);
				break;
			case "2.1.7":
				upgrade_to_2_1_8(v["version"]);
				break;
			case "2.1.6":
				upgrade_to_2_1_7(v["version"]);
				break;
			case "2.1.5":
				upgrade_to_2_1_6(v["version"]);
				break;
			case "2.1.4":
				upgrade_to_2_1_5(v["version"]);
				break;
			case "2.1.3":
				upgrade_to_2_1_4(v["version"]);
				break;
			case "2.1.2":
				upgrade_to_2_1_3(v["version"]);
				break;
			case "2.1.1":
				upgrade_to_2_1_2(v["version"]);
				break;
			case "2.1.0":
				upgrade_to_2_1_1(v["version"]);
				break;
			case "2.0.99":
				upgrade_to_2_1_0(v["version"]);
				break;
			case "2.0.98":
				upgrade_to_2_0_99(v["version"]);
				break;
			case "2.0.97":
				upgrade_to_2_0_98(v["version"]);
				break;
			case "2.0.96":
				upgrade_to_2_0_97(v["version"]);
				break;
			case "2.0.95":
				upgrade_to_2_0_96(v["version"]);
				break;
			case "2.0.94":
				upgrade_to_2_0_95(v["version"]);
				break;
			case "2.0.93":
				upgrade_to_2_0_94(v["version"]);
				break;
			case "2.0.92":
				upgrade_to_2_0_93(v["version"]);
				break;
			case "2.0.91":
				upgrade_to_2_0_92(v["version"]);
				break;
			case "2.0.90":
				upgrade_to_2_0_91(v["version"]);
				break;
			case "2.0.89":
				upgrade_to_2_0_90(v["version"]);
				break;
			case "2.0.88":
				upgrade_to_2_0_89(v["version"]);
				break;
			case "2.0.87":
				upgrade_to_2_0_88(v["version"]);
				break;
			case "2.0.86":
				upgrade_to_2_0_87(v["version"]);
				break;
			case "2.0.85":
				upgrade_to_2_0_86(v["version"]);
				break;
			case "2.0.84":
				upgrade_to_2_0_85(v["version"]);
				break;
			case "2.0.83":
				upgrade_to_2_0_84(v["version"]);
				break;
			case "2.0.82":
				upgrade_to_2_0_83(v["version"]);
				break;
			case "2.0.81":
				upgrade_to_2_0_82(v["version"]);
				break;
			case "2.0.80":
				upgrade_to_2_0_81(v["version"]);
				break;
			case "2.0.79":
				upgrade_to_2_0_80(v["version"]);
				break;
			case "2.0.78":
				upgrade_to_2_0_79(v["version"]);
				break;
			case "2.0.77":
				upgrade_to_2_0_78(v["version"]);
				break;
			case "2.0.76":
				upgrade_to_2_0_77(v["version"]);
				break;
			case "2.0.75":
				upgrade_to_2_0_76(v["version"]);
				break;
			case "2.0.74":
				upgrade_to_2_0_75(v["version"]);
				break;
			case "2.0.73":
				upgrade_to_2_0_74(v["version"]);
				break;
			case "2.0.72":
				upgrade_to_2_0_73(v["version"]);
				break;
			case "2.0.71":
				upgrade_to_2_0_72(v["version"]);
				break;
			case "2.0.70":
				upgrade_to_2_0_71(v["version"]);
				break;
			case "2.0.69":
				upgrade_to_2_0_70(v["version"]);
				break;
			case "2.0.68":
				upgrade_to_2_0_69(v["version"]);
				break;
			case "2.0.67":
				upgrade_to_2_0_68(v["version"]);
				break;
			case "2.0.66":
				upgrade_to_2_0_67(v["version"]);
				break;
			case "2.0.65":
				upgrade_to_2_0_66(v["version"]);
				break;
			case "2.0.64":
				upgrade_to_2_0_65(v["version"]);
				break;
			case "2.0.63":
				upgrade_to_2_0_64(v["version"]);
				break;
			case "2.0.62":
				upgrade_to_2_0_63(v["version"]);
				break;
			case "2.0.61":
				upgrade_to_2_0_62(v["version"]);
				break;
			case "2.0.60":
				upgrade_to_2_0_61(v["version"]);
				break;
			case "2.0.59":
				upgrade_to_2_0_60(v["version"]);
				break;
			case "2.0.58":
				upgrade_to_2_0_59(v["version"]);
				break;
			case "2.0.57":
			case "2.0.56":
				upgrade_to_2_0_58(v["version"]);
				break;
			case "2.0.55":
				upgrade_to_2_0_56(v["version"]);
				break;
			case "2.0.54":
				upgrade_to_2_0_55(v["version"]);
				break;
			case "2.0.53":
				upgrade_to_2_0_54(v["version"]);
				break;
			case "2.0.52":
				upgrade_to_2_0_53(v["version"]);
				break;
			case "2.0.51":
				upgrade_to_2_0_52(v["version"]);
				break;
			case "2.0.50":
				upgrade_to_2_0_51(v["version"]);
				break;
			case "2.0.49":
				upgrade_to_2_0_50(v["version"]);
				break;
			case "2.0.48":
				upgrade_to_2_0_49(v["version"]);
				break;
			case "2.0.47":
				upgrade_to_2_0_48(v["version"]);
				break;
			case "2.0.46":
				upgrade_to_2_0_47(v["version"]);
				break;
			case "2.0.45":
			case "2.0.44":
				upgrade_to_2_0_46(v["version"]);
				break;
			case "2.0.43":
			case "2.0.42":
			case "2.0.41":
				upgrade_to_2_0_44(v["version"]);
				break;
			case "2.0.40":
				upgrade_to_2_0_41(v["version"]);
				break;
			case "2.0.39":
				upgrade_to_2_0_40(v["version"]);
				break;
			case "2.0.38":
				upgrade_to_2_0_39(v["version"]);
				break;
			case "2.0.37":
				upgrade_to_2_0_38(v["version"]);
				break;
			case "2.0.36":
				upgrade_to_2_0_37(v["version"]);
				break;
			case "2.0.35":
			case "2.0.34":
			case "2.0.33":
				upgrade_to_2_0_36(v["version"]);
				break;
			case "2.0.32":
				upgrade_to_2_0_33(v["version"]);
				break;
			case "2.0.31":
				upgrade_to_2_0_32(v["version"]);
				break;
			case "2.0.30":
				upgrade_to_2_0_31(v["version"]);
				break;
			case "2.0.29":
				upgrade_to_2_0_30(v["version"]);
				break;
			case "2.0.28":
				upgrade_to_2_0_29(v["version"]);
				break;
			case "2.0.27":
				upgrade_to_2_0_28(v["version"]);
				break;
			case "2.0.26":
				upgrade_to_2_0_27(v["version"]);
				break;
			case "2.0.25":
				upgrade_to_2_0_26(v["version"]);
				break;
			case "2.0.24":
				upgrade_to_2_0_25(v["version"]);
				break;
			case "2.0.23":
				upgrade_to_2_0_24(v["version"]);
				break;
			case "2.0.22":
				upgrade_to_2_0_23(v["version"]);
				break;
			case "2.0.21":
				upgrade_to_2_0_22(v["version"]);
				break;
			case "2.0.20":
				upgrade_to_2_0_21(v["version"]);
				break;
			case "2.0.19":
				upgrade_to_2_0_20(v["version"]);
				break;
			case "2.0.18":
				upgrade_to_2_0_19(v["version"]);
				break;
			case "2.0.17":
				upgrade_to_2_0_18(v["version"]);
				break;
			case "2.0.16":
				upgrade_to_2_0_17(v["version"]);
				break;
			case "2.0.15":
				upgrade_to_2_0_16(v["version"]);
				break;
			case "2.0.14":
				upgrade_to_2_0_15(v["version"]);
				break;
			case "2.0.13":
				upgrade_to_2_0_14(v["version"]);
				break;
			case "2.0.12":
				upgrade_to_2_0_13(v["version"]);
				break;
			case "2.0.11":
				upgrade_to_2_0_12(v["version"]);
				break;
			case "2.0.10":
				upgrade_to_2_0_11(v["version"]);
				break;
			case "2.0.9":
				upgrade_to_2_0_10(v["version"]);
				break;
			case "2.0.8":
				upgrade_to_2_0_9(v["version"]);
				break;
			case "2.0.7":
				upgrade_to_2_0_8(v["version"]);
				break;
			case "2.0.6":
				upgrade_to_2_0_7(v["version"]);
				break;
			case "2.0.5":
				upgrade_to_2_0_6(v["version"]);
				break;
			case "2.0.4":
				upgrade_to_2_0_5(v["version"]);
				break;
			case "2.0.3":
				upgrade_to_2_0_4(v["version"]);
				break;
			case "2.0.2":
				upgrade_to_2_0_3(v["version"]);
				break;
			case "2.0.1":
			case "2.0.0":
				upgrade_to_2_0_2(v["version"]);
				break;
			case "1.0.11":
			case "1.0.10":
			case "1.0.9":
			case "1.0.8":
			case "1.0.7":
			case "1.0.6":
			case "1.0.5":
			case "1.0.4":
			case "1.0.3":
			case "1.0.2":
			case "1.0.1":
			case "1.0.0":
				upgrade_to_2_0_0(v["version"]);
				break;
			default:
				upgrade_to_1_0_0(v["version"]);
		}
	});
}

var on_sheet_opened = function() {

	versioning();
};

