// Shared by the sheet worker, the sheet generator and the API (build/manifest.mjs lists
// it in all three): what can be crafted, whether a character can make it now, and a
// project's progress. The item popup's crafting mode uses it (the Gear page's New Project
// button, CraftingInspectionPopup in Worker-InspectPopup.js), and so does the Craft Check
// (!craftcheck, WAPI-Adventure.js). The API has no WuxGearSets, so nothing it calls may
// go through getCategories.
//
// A recipe is an item with a crafting skill. An Engineer item is a blueprint: it takes
// its Bulk in one material besides its components, and one check per long rest by hand or
// per round with magic. Any other skill is a recipe: one check per short rest. An item
// without a DC needs the training only. Working by hand also takes the skill's kit
// (KITS), which isn't used up; magic takes a crafting spell instead. Wait is the long rests after the last check.
var WuxCrafting = WuxCrafting || (function () {
    'use strict';

    const BLUEPRINT_SKILL = "Engineer";
    const MAGIC_SKILL = "Transmute";
    // The techniques that craft a blueprint with magic.
    const MAGIC_TECHNIQUES = ["Dustcraft", "Swiftcraft"];
    // What a skill's work by hand needs to be owned: the item, and how a line names it. Cook
    // has none here: Kitchen's Tools are for High Quality meals, which the cooking event makes.
    const KITS = {
        Engineer: {name: "Engineer's Tools", label: "Engineer's Tools"},
        Alchemy: {name: "Alchemy Kit", label: "an Alchemy Kit"},
        Glyphwork: {name: "Glyph Brushes", label: "Glyph Brushes"}
    };
    const MATERIAL_GROUP = "Material";
    // What a missing line calls a blueprint's material, and ends the name of an "any" part with.
    const MATERIAL_LABEL = "One material";
    const ANY_LABEL = " (any)";
    // What gives +1 Advantage on every check of a skill: a technique from a perk or a job.
    const EXPERTISES = {
        Engineer: {technique: "Engineer Expertise", perk: "Master Engineer"},
        Cook: {technique: "Cooking Expertise", perk: "Master Chef"},
        Alchemy: {technique: "Alchemy Expertise"}
    };
    // Makes each successful check on a blueprint count as two.
    const QUICK_TECHNIQUE = "Quicken Craft";

    // The crafting catalog's tabs, each holding the categories of one definition group.
    // Beverages and Drugs are what the Food shop has that isn't an ingredient. catalog is the
    // shop (getItemCatalogs, Worker-InspectPopup.js) whose Gear page list a finished item
    // joins, and list names that list where the tab's own title doesn't.
    const SECTIONS = [
        {key: "equipment", title: "Equipment", group: "EquipmentType", catalog: "Item"},
        {key: "consumables", title: "Consumables", group: "ConsuType", catalog: "Consumables"},
        {key: "gear", title: "Gear", group: "GearType", catalog: "Gear"},
        {key: "recipes", title: "Recipes", group: "FoodType", catalog: "Foods", list: "RepeatingFoods"}
    ];

    let categoryCache = undefined;
    let materialCache = undefined;

    const
        getSkillTitle = function (skill) {
            return WuxDef.GetTitle(`Skill_${skill}`);
        },

        // An item's components ("2 Goods_Component; 3 Item_Heal Gel"): quantity, kind
        // (Goods, Item, or any goods of a GoodsCat category or GoodsGroup group), name.
        parseComponents = function (components) {
            return (components || "").split(";").map(part => part.trim()).filter(part => part !== "").map(part => {
                let space = part.indexOf(" ");
                let [kind, name] = part.substring(space + 1).split("_");
                let isAny = kind === "GoodsCat" || kind === "GoodsGroup";
                return {quantity: parseInt(part.substring(0, space)) || 0, kind: kind, name: name,
                    label: isAny ? `${name}${ANY_LABEL}` : name};
            });
        },

        makeRecipe = function (item) {
            return {
                name: item.name, skill: item.skill, isBlueprint: item.skill === BLUEPRINT_SKILL,
                dc: parseInt(item.dc) || 0, time: parseInt(item.time) || 1, wait: parseInt(item.wait) || 0,
                bulk: parseInt(item.bulk) || 0, components: parseComponents(item.components)
            };
        },

        // The catalog categories that hold anything to craft, in catalog order, with
        // their recipes, and the same recipes by sub category (subs: {key, title, recipes}),
        // which is how the crafting catalog pages them: {key, title, section, isBlueprint,
        // skills, recipes, subs}. Built once: the items never change while the sheet is
        // open, and building one is slow.
        getCategories = function () {
            if (categoryCache == undefined) {
                categoryCache = WuxGearSets.GetTypes().map(type => {
                    let subs = WuxGearSets.GetSubCategories(type).map(sub => ({key: sub.key, title: sub.title,
                        recipes: sub.itemNames.map(name => WuxItems.Get(name)).filter(item => item != undefined && item.skill).map(makeRecipe)}))
                        .filter(sub => sub.recipes.length > 0);
                    let recipes = subs.flatMap(sub => sub.recipes);
                    return {key: Format.ToFieldName(type.getTitle()), title: type.getTitle(), recipes: recipes, subs: subs,
                        section: SECTIONS.find(section => section.group === type.group) || SECTIONS[SECTIONS.length - 1],
                        isBlueprint: recipes.some(recipe => recipe.isBlueprint),
                        skills: [...new Set(recipes.map(recipe => recipe.skill))]};
                }).filter(category => category.recipes.length > 0);
            }
            return categoryCache;
        },

        getCategory = function (key) {
            return getCategories().find(category => category.key === key);
        },

        // The catalog's tabs in order: {key, title}.
        getSections = function () {
            return SECTIONS;
        },

        // Every skill that can matter, for reading which ones are trained.
        getSkills = function () {
            return [...new Set(getCategories().flatMap(category => category.skills).concat([MAGIC_SKILL]))];
        },

        // Every material, in the catalog's order: {name, key, elements, bulk, value, traits}. bulk
        // is one piece's; the shop's "per 5" is only what its price buys.
        getMaterials = function () {
            if (materialCache == undefined) {
                materialCache = WuxGoods.Filter([new DatabaseFilterData("group", MATERIAL_GROUP)]).map(goods => ({
                    name: goods.name, key: Format.ToFieldName(goods.name), bulk: parseFloat(goods.bulk) || 0, value: parseInt(goods.value) || 0,
                    elements: (goods.affinity || "").split(";").map(part => part.trim()).filter(part => part !== ""),
                    traits: WuxDef.GetValues(goods.traits, ";", "Trait_").map(trait => trait.getTitle())
                }));
            }
            return materialCache;
        },

        // Whether the character can craft blueprints with magic: has an elemental affinity,
        // is trained in Transmute, and knows a technique that does it, from a learned style
        // or a learned job whose technique's tier they have reached.
        knowsMagicCraft = function (skills, elements, styleKeys, jobTitles, cr) {
            return skills.has(MAGIC_SKILL) && elements.size > 0 && MAGIC_TECHNIQUES.some(name => {
                let technique = WuxTechs.Get(name);
                return technique != undefined && technique.tier <= cr
                    && (styleKeys.has(WuxStyleSets.GetKeyForTechnique(name)) || jobTitles.has(technique.techSet));
            });
        },

        // Magic only shapes a material the character has an affinity to every element of.
        canInfluence = function (material, character) {
            return material.elements.length > 0 && material.elements.every(element => character.elements.has(element));
        },

        // Takes a component out of the stock (Map<name, count>) and returns how many of it
        // there were. A category or group draws on its smallest piles first, so the
        // largest is left for the material.
        takeComponent = function (stock, component) {
            let names = [component.name];
            if (component.kind === "GoodsCat" || component.kind === "GoodsGroup") {
                let field = component.kind === "GoodsCat" ? "category" : "group";
                names = [...stock.keys()].filter(name => WuxGoods.Has(name) && WuxGoods.Get(name)[field] === component.name)
                    .sort((a, b) => stock.get(a) - stock.get(b));
            }
            let have = names.reduce((total, name) => total + (stock.get(name) || 0), 0);
            let left = component.quantity;
            names.forEach(name => {
                let used = Math.min(left, stock.get(name) || 0);
                if (used > 0) stock.set(name, stock.get(name) - used);
                left -= used;
            });
            return have;
        },

        // The components of `count` of an item against what is owned: {parts: [{label, need,
        // have}] in the item's order, stock: what is left after them}.
        useComponents = function (recipe, owned, count) {
            let stock = new Map(owned);
            let have = new Map();
            // Exact goods and items first, so "any" components only get what they leave.
            let isAny = component => component.kind === "GoodsCat" || component.kind === "GoodsGroup" ? 1 : 0;
            recipe.components.slice().sort((a, b) => isAny(a) - isAny(b)).forEach(component =>
                have.set(component, takeComponent(stock, Object.assign({}, component, {quantity: component.quantity * count}))));
            return {stock: stock, parts: recipe.components.map(component =>
                ({label: component.label, need: component.quantity * count, have: have.get(component)}))};
        },

        // The materials in a stock for a blueprint, each with its bulk (have) and its state:
        // "ok", "few" (not enough of it) or "no" (magic can't shape it). One material makes
        // the whole item, so piles of different ones don't add up.
        getStockMaterials = function (recipe, stock, character, withMagic) {
            return getMaterials().filter(material => (stock.get(material.name) || 0) > 0).map(material => {
                let have = stock.get(material.name) * material.bulk;
                let state = withMagic && !canInfluence(material, character) ? "no" : have < recipe.bulk ? "few" : "ok";
                return {name: material.name, key: material.key, value: material.value, have: have, state: state};
            });
        },

        // The kit the character lacks to make a recipe by hand, undefined if none.
        getMissingKit = function (recipe, character) {
            let kit = KITS[recipe.skill];
            return kit != undefined && !(character.owned.get(kit.name) > 0) ? kit : undefined;
        },

        // A recipe for a character ({skills: Set of trained skills, elements: Set of their
        // affinities, hasMagic: knowsMagicCraft, owned: Map<name, count>}): canMake, its state
        // ("ready", "parts" or "untrained") with the line saying so, and a line for each thing
        // missing, which getCatalogPage can find.
        getStatus = function (recipe, character) {
            let isTrained = character.skills.has(recipe.skill);
            let missingKit = getMissingKit(recipe, character);
            let byHand = isTrained && missingKit == undefined;
            let byMagic = recipe.isBlueprint && character.hasMagic;
            let used = useComponents(recipe, character.owned, 1);
            let missing = used.parts.filter(part => part.have < part.need).map(part => `${part.label} (have ${part.have} of ${part.need})`);
            if (recipe.isBlueprint && recipe.bulk > 0) {
                let onlyMagic = byMagic && !byHand;
                let materials = getStockMaterials(recipe, used.stock, character, onlyMagic);
                if (!materials.some(material => material.state === "ok")) {
                    let most = Math.max(0, ...materials.filter(material => material.state !== "no").map(material => material.have));
                    missing.unshift(`${MATERIAL_LABEL}${onlyMagic ? " you can influence" : ""} (have ${most} of ${recipe.bulk} bulk)`);
                }
            }
            let hasParts = missing.length === 0;
            if (missingKit != undefined && !byMagic) {
                missing.unshift(missingKit.name + (recipe.isBlueprint ? ` (or a crafting spell like ${MAGIC_TECHNIQUES[0]})` : ""));
            }
            let result = {canMake: false, missing: missing};
            if (!isTrained && !byMagic) {
                return Object.assign(result, {state: "untrained", text: `Needs ${getSkillTitle(recipe.skill)} training`});
            }
            if (missing.length > 0) {
                return Object.assign(result, {state: "parts", text: hasParts ? `Needs ${missingKit.label}` : "Missing parts"});
            }
            return Object.assign(result, {canMake: true, state: "ready", text: byHand ? "Ready to make" : "Ready to make with magic"});
        },

        // The most things any item can be missing: its components, its material and a kit.
        getMaxMissing = function () {
            return Math.max(...getCategories().flatMap(category => category.recipes.map(recipe =>
                recipe.components.length + (recipe.isBlueprint && recipe.bulk > 0 ? 1 : 0) + (KITS[recipe.skill] != undefined ? 1 : 0))));
        },

        // The shop page (a WuxGearSets sub category) that sells a missing part: label is its
        // line from getStatus or its name. An "any" part opens the page with the most of its
        // kind, and a material the materials' first page or, for one magic has to shape, the
        // one with the cheapest that elements (a Set) allow. Sheet only.
        getCatalogPage = function (label, elements) {
            let subs = WuxGearSets.GetTypes().flatMap(type => WuxGearSets.GetSubCategories(type));
            let name = label.replace(/ \((have|or) .*$/, "");
            if (name.startsWith(MATERIAL_LABEL)) {
                let usable = name === MATERIAL_LABEL ? [] : getMaterials().filter(material => canInfluence(material, {elements: elements}))
                    .sort((a, b) => a.value - b.value);
                return subs.find(sub => usable.length > 0 ? sub.itemNames.includes(usable[0].name)
                    : sub.itemNames.includes(getMaterials()[0].name));
            }
            if (!name.endsWith(ANY_LABEL)) {
                return subs.find(sub => sub.itemNames.includes(name));
            }
            let kind = name.slice(0, -ANY_LABEL.length);
            let count = sub => sub.itemNames.filter(item => WuxGoods.Has(item)
                && [WuxGoods.Get(item).category, WuxGoods.Get(item).group].includes(kind)).length;
            return subs.filter(sub => count(sub) > 0).sort((a, b) => count(b) - count(a))[0];
        },

        // How many of a recipe the owned components are enough for.
        getMaxCount = function (recipe, owned) {
            if (recipe.components.length === 0) return 0;
            let isEnough = count => useComponents(recipe, owned, count).parts.every(part => part.have >= part.need);
            let least = 0;
            let most = Math.min(...useComponents(recipe, owned, 1).parts.map((part, index) => Math.floor(part.have / recipe.components[index].quantity)));
            while (least < most) {
                let middle = Math.ceil((least + most) / 2);
                if (isEnough(middle)) least = middle; else most = middle - 1;
            }
            return least;
        },

        // The set-up of a project: the player's choice ({way: "hand" or "magic", material,
        // count}) made to fit, and what comes of it. A blueprint is made one at a time, by
        // hand or with magic, from one material; a choice that can't be had falls back to
        // what can: by hand first (magic without the kit), and the cheapest material there is
        // enough of. A recipe is
        // made any number at a time with the same checks. character also has bonuses
        // (Map<skill, its total>). usedUp is what starting it takes, Map<name, count>.
        getSetup = function (recipe, character, choice) {
            let byHand = character.skills.has(recipe.skill);
            let ways = [].concat(byHand ? ["hand"] : [], recipe.isBlueprint && character.hasMagic ? ["magic"] : []);
            let missingKit = getMissingKit(recipe, character);
            let way = ways.includes(choice.way) ? choice.way
                : missingKit != undefined && ways.includes("magic") ? "magic" : ways[0] || "hand";
            let isMagic = way === "magic";
            let needsKit = !isMagic && missingKit != undefined;
            let count = recipe.isBlueprint ? 1 : Math.max(1, Math.floor(Number(choice.count)) || 1);
            let used = useComponents(recipe, character.owned, count);
            let isEnough = used.parts.every(part => part.have >= part.need);
            let setup = {recipe: recipe, ways: ways, way: way, count: count, parts: used.parts, materials: [], material: "", materialNote: "",
                materialText: getMaterialText(character, isMagic), missingMaterial: "",
                missingKit: needsKit ? missingKit.name : "",
                maxCount: recipe.isBlueprint ? 1 : getMaxCount(recipe, character.owned)};

            if (recipe.isBlueprint && recipe.bulk > 0) {
                setup.materials = getStockMaterials(recipe, used.stock, character, isMagic);
                let usable = setup.materials.filter(material => material.state === "ok");
                let picked = usable.find(material => material.name === choice.material)
                    || usable.slice().sort((a, b) => a.value - b.value)[0];
                if (picked != undefined) {
                    setup.material = picked.name;
                } else {
                    isEnough = false;
                    setup.missingMaterial = MATERIAL_LABEL + (isMagic ? " you can influence" : "");
                    setup.materialNote = setup.materials.length === 0 ? "You have none yet."
                        : isMagic ? `You need ${recipe.bulk} bulk of one you can influence.` : `You need ${recipe.bulk} bulk of one of these.`;
                }
                if (isMagic && setup.materials.some(material => material.state === "no")) {
                    setup.materialNote = `${setup.materialNote} Magic needs an affinity to all of a material's elements.`.trim();
                }
            }

            let skill = isMagic ? MAGIC_SKILL : recipe.skill;
            let bonus = character.bonuses.get(skill) || 0;
            setup.check = recipe.dc > 0 ? `DC ${recipe.dc} ${getSkillTitle(skill)} (you have ${bonus < 0 ? "" : "+"}${bonus})`
                : `No roll, only ${getSkillTitle(skill)} training`;
            let stretch = getStretch(recipe, way);
            setup.work = recipe.dc > 0 ? `${plural(recipe.time, "successful check")}, one per ${stretch}` : plural(recipe.time, stretch);
            setup.work += getWaitText(recipe);

            setup.canStart = ways.length > 0 && isEnough && !needsKit;
            setup.usedUp = setup.canStart ? getUsedUp(recipe, character.owned, used.stock, setup.material) : new Map();
            setup.state = ways.length === 0 ? "untrained" : setup.canStart ? "ready" : "parts";
            setup.text = ways.length === 0 ? `Needs ${getSkillTitle(recipe.skill)} training`
                : needsKit ? `${isEnough ? "You" : "Missing parts, and you"} need ${missingKit.label}${recipe.isBlueprint ? " to work by hand" : ""}`
                : isEnough ? "You have everything you need" : "Missing parts";
            return setup;
        },

        // What the set-up says a blueprint's material is, with a few to pick from: for magic,
        // the cheapest the character has the affinity for.
        getMaterialText = function (character, isMagic) {
            let materials = getMaterials();
            let examples = ["Iron", "Pine", "Glass"];
            let usable = materials;
            if (isMagic) {
                usable = materials.filter(material => canInfluence(material, character)).sort((a, b) => a.value - b.value);
                examples = usable.slice(0, 3).map(material => material.name);
            }
            let list = [examples.slice(0, -1).join(", "), examples[examples.length - 1]].filter(text => text).join(isMagic ? " and " : " or ");
            let piece = materials.every(material => material.bulk === 1) ? " Each piece is 1 bulk." : "";
            return `The raw material this item is made of${isMagic ? "" : `, such as ${list}`}. Use one kind for all of it.${piece}`
                + (isMagic ? ` Your affinity lets magic shape ${list}${usable.length > examples.length ? ", among others" : ""}.` : "");
        },

        // What a project takes from what is owned, Map<name, count>: its components (stock
        // is what they leave) and enough whole pieces of its material for the item's bulk.
        getUsedUp = function (recipe, owned, stock, materialName) {
            let usedUp = new Map();
            owned.forEach((have, name) => {
                let used = have - stock.get(name);
                if (used > 0) usedUp.set(name, used);
            });
            if (materialName !== "") {
                let bulk = getMaterials().find(material => material.name === materialName).bulk;
                usedUp.set(materialName, (usedUp.get(materialName) || 0) + Math.ceil(recipe.bulk / bulk));
            }
            return usedUp;
        },

        // A new project from its set-up (getSetup): what its row on the Crafting card holds,
        // by Gear_Project suffix. item, way, material, count, done, waited and state ("work",
        // "wait" while it ferments, or "done") are the project; the rest is what the card
        // shows: the name (""), the check and its button (action), the parts it took, the
        // progress, and a step for each success needed ("on" once done).
        makeProject = function (setup) {
            let recipe = setup.recipe;
            let skill = getSkillTitle(getCheckSkill(recipe, setup.way));
            let stretch = getStretch(recipe, setup.way);
            let check = recipe.dc > 0 ? `DC ${recipe.dc} ${skill}, one check per ${stretch}`
                : `${skill} training, no roll, ${plural(recipe.time, stretch)}`;
            let project = {
                "": setup.count > 1 ? `${recipe.name} x${setup.count}` : recipe.name,
                item: recipe.name, way: setup.way, material: setup.material || "0", count: `${setup.count}`, done: "0", waited: "0", state: "work",
                action: recipe.dc > 0 ? "Craft Check" : "Finish",
                check: check + getWaitText(recipe),
                parts: [...setup.usedUp].map(([name, count]) => `${count} ${name}`).join(", ") || "nothing",
                progress: getProgressText(recipe, 0)
            };
            for (let i = 1; i <= recipe.time; i++) {
                project[`step${i}`] = "off";
            }
            return project;
        },

        getCheckSkill = function (recipe, way) {
            return way === "magic" ? MAGIC_SKILL : recipe.skill;
        },

        // One Craft Check on a project: {skill, dc (0 for no roll), stretch: the time it
        // takes, advantage, source: what gives the advantage, steps: how many successes a
        // success counts as, quick: what makes it more than one}. hasPerk(name) and
        // hasJobTechnique(name) say what the character has.
        getCheck = function (recipe, way, hasPerk, hasJobTechnique) {
            let skill = getCheckSkill(recipe, way);
            let expertise = EXPERTISES[skill];
            let isExpert = expertise != undefined
                && (expertise.perk != undefined ? hasPerk(expertise.perk) : hasJobTechnique(expertise.technique));
            // Only a successful check counts double, so not work without a roll.
            let isQuick = recipe.isBlueprint && recipe.dc > 0 && hasJobTechnique(QUICK_TECHNIQUE);
            return {skill: skill, dc: recipe.dc, stretch: getStretch(recipe, way),
                advantage: isExpert ? 1 : 0, source: isExpert ? expertise.technique : "",
                steps: isQuick ? 2 : 1, quick: isQuick ? QUICK_TECHNIQUE : ""};
        },

        // What a success changes on a project's row, by Gear_Project suffix.
        makeProgress = function (recipe, done, steps) {
            let newDone = Math.min(recipe.time, done + steps);
            let fields = {done: `${newDone}`, progress: getProgressText(recipe, newDone), state: newDone >= recipe.time ? "done" : "work"};
            for (let i = done + 1; i <= newDone; i++) {
                fields[`step${i}`] = "on";
            }
            return fields;
        },

        // What changes on a project's row when its work is finished and the wait begins
        // (waited 0), or when another long rest of it is marked off: its steps now stand for
        // the long rests. state is "done" after the last one.
        makeWait = function (recipe, waited) {
            let fields = {waited: `${waited}`, state: waited >= recipe.wait ? "done" : "wait",
                progress: `Fermenting, ${getWaitProgressText(recipe, waited)}`};
            if (waited > 0) {
                fields[`step${waited}`] = "on";
                return fields;
            }
            for (let i = 1; i <= Math.max(recipe.time, recipe.wait); i++) {
                fields[`step${i}`] = i <= recipe.wait ? "off" : "0";
            }
            return fields;
        },

        getWaitProgressText = function (recipe, waited) {
            return `${waited} of ${plural(recipe.wait, "long rest")}`;
        },

        getProgressText = function (recipe, done) {
            return `${done} of ${recipe.time} done`;
        },

        // The time one check takes.
        getStretch = function (recipe, way) {
            return way === "magic" ? "round" : recipe.isBlueprint ? "long rest" : "short rest";
        },

        // The most successes or long rests of waiting any item needs, for the project card's
        // fixed steps.
        getMaxSteps = function () {
            return Math.max(...getCategories().flatMap(category => category.recipes.map(recipe => Math.max(recipe.time, recipe.wait))));
        },

        // undefined for anything that isn't crafted.
        getRecipe = function (name) {
            let item = WuxItems.Get(name);
            return item != undefined && item.skill ? makeRecipe(item) : undefined;
        },

        // The most different components any item takes, for the set-up's fixed lines.
        getMaxParts = function () {
            return Math.max(...getCategories().flatMap(category => category.recipes.map(recipe => recipe.components.length)));
        },

        // Where a finished item goes: {catalog, title}, its shop and its Gear page list.
        getGearList = function (itemName) {
            let item = WuxItems.Get(itemName);
            let section = SECTIONS.find(section => item != undefined
                && WuxDef.Filter([new DatabaseFilterData("group", section.group)]).some(type => type.name.split("_")[1] === item.group))
                || SECTIONS[SECTIONS.length - 1];
            return {catalog: section.catalog, title: section.list != undefined ? WuxDef.GetTitle(section.list) : section.title};
        },

        getWaitText = function (recipe) {
            return recipe.wait > 0 ? `, then a wait of ${plural(recipe.wait, "long rest")}` : "";
        },

        plural = function (count, word) {
            return `${count} ${word}${count === 1 ? "" : "s"}`;
        },

        // A recipe's three lines: its check, the work it takes and what it needs.
        describe = function (recipe) {
            let skill = getSkillTitle(recipe.skill);
            let kit = KITS[recipe.skill] != undefined ? ` with ${KITS[recipe.skill].label}` : "";
            let magic = recipe.isBlueprint ? `, or ${getSkillTitle(MAGIC_SKILL)} with a crafting spell` : "";
            let rest = recipe.isBlueprint ? "long rest" : "short rest";
            let work;
            if (recipe.dc <= 0) {
                work = plural(recipe.time, rest) + (recipe.isBlueprint ? `, or ${plural(recipe.time, "round")} with magic` : "");
            } else {
                work = `${plural(recipe.time, "successful check")}, one per ${rest}`
                    + (recipe.isBlueprint ? " or per round with magic" : "");
            }
            work += getWaitText(recipe);
            let needs = recipe.components.map(component => `${component.quantity} ${component.label}`);
            if (recipe.isBlueprint && recipe.bulk > 0) {
                needs.unshift(`${recipe.bulk} bulk of one material`);
            }
            return {
                check: recipe.dc > 0 ? `DC ${recipe.dc} ${skill}${kit}${magic}` : `No roll, only ${skill} training${kit}${magic}`,
                work: work,
                needs: needs.length > 0 ? needs.join(", ") : "Nothing"
            };
        }
        ;

    return {
        GetCategories: getCategories,
        GetCategory: getCategory,
        GetSections: getSections,
        GetRecipe: getRecipe,
        GetMaxParts: getMaxParts,
        GetMaxMissing: getMaxMissing,
        GetCatalogPage: getCatalogPage,
        GetMaterials: getMaterials,
        GetSkills: getSkills,
        GetSkillTitle: getSkillTitle,
        KnowsMagicCraft: knowsMagicCraft,
        GetStatus: getStatus,
        GetSetup: getSetup,
        MakeProject: makeProject,
        GetCheck: getCheck,
        MakeProgress: makeProgress,
        MakeWait: makeWait,
        GetWaitProgressText: getWaitProgressText,
        GetGearList: getGearList,
        GetMaxSteps: getMaxSteps,
        Describe: describe
    };
}());
