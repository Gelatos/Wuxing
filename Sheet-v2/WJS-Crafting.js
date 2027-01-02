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
//
// A meal (isMeal) is a recipe with one check that never fails: under its DC it is a Bland
// Meal, and from SAVOURY_DC a Savoury one. It is eaten fresh, so nothing joins the
// Inventory (cookMealProject, WAPI-Adventure.js). The cooking event makes the same meals.
var WuxCrafting = WuxCrafting || (function () {
    'use strict';

    const BLUEPRINT_SKILL = "Engineer";
    const MAGIC_SKILL = "Transmute";
    // The techniques that craft a blueprint with magic.
    const MAGIC_TECHNIQUES = ["Dustcraft", "Swiftcraft"];
    // What a skill's work by hand needs to be owned: the item, and how a line names it. Of
    // what Cook makes, only meals need one (getKit).
    const KITS = {
        Engineer: {name: "Engineer's Tools", label: "Engineer's Tools"},
        Alchemy: {name: "Alchemy Kit", label: "an Alchemy Kit"},
        Glyphwork: {name: "Glyph Brushes", label: "Glyph Brushes"}
    };
    const MEAL_KIT = {name: "Kitchen's Tools", label: "Kitchen's Tools"};
    const MEAL_GROUPS = ["Basic Meal", "Meal"];
    const SAVOURY_DC = 12;
    // What doesn't count as food for a meal: these sub categories (WuxGearSets) of the
    // ingredients. Cooking Bases has Water, which alone would make a meal.
    const INEDIBLE = ["Toxic Plants", "Venoms and Minerals", "Volatiles", "Cooking Bases"];
    // The sub categories the shop offers for a meal's "any ingredient": one of each kind of
    // food, as all of them are too many buttons.
    const ANY_FOOD_SUBS = ["Grains", "Meat", "Orchard Fruit", "Garden Vegetables", "Spices", "All Sugars"];
    const MATERIAL_GROUP = "Material";
    // What a missing line calls a blueprint's material, and ends the name of an "any" part with.
    const MATERIAL_LABEL = "One material";
    const ANY_LABEL = " (any)";
    // The shop page for a project's parts (printShopList, WuxGS-Base.js): the lines its
    // sidebar holds, and the sub categories one part can have a button for.
    const SHOP_LINES = 16;
    const SHOP_CHOICES = 6;
    // The goods for "any" parts the set-up lists at a time.
    const PICK_LINES = 20;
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
    let goodsKindCache = new Map();
    let edibleCache = undefined;

    const
        getSkillTitle = function (skill) {
            return WuxDef.GetTitle(`Skill_${skill}`);
        },

        // An item's components ("2 Goods_Component; 3 Item_Heal Gel"): quantity, kind
        // (Goods, Item, or any goods of a GoodsCat category or GoodsGroup group), name. A
        // meal's ("3 Starch; 2 Any", "3 Supplement_Energy") are any edible goods of a group or
        // of a group's category, or any at all (GoodsAny): isFood. title is what an "any" part
        // takes.
        parseComponents = function (components) {
            return (components || "").split(";").map(part => part.trim()).filter(part => part !== "").map(part => {
                let space = part.indexOf(" ");
                let [kind, name] = part.substring(space + 1).split("_");
                let title = name;
                let isFood = !["Goods", "Item", "GoodsCat", "GoodsGroup"].includes(kind);
                if (isFood) {
                    title = kind === "Any" ? "Ingredient" : name != undefined ? `${name} ${kind.toLowerCase()}` : kind;
                    [kind, name] = kind === "Any" ? ["GoodsAny", kind] : name != undefined ? ["GoodsCat", name] : ["GoodsGroup", kind];
                }
                let component = {quantity: parseInt(part.substring(0, space)) || 0, kind: kind, name: name, title: title, isFood: isFood};
                return Object.assign(component, {label: isAny(component) ? `${title}${ANY_LABEL}` : name});
            });
        },

        // Whether any goods of a kind will do for a component, and whether these would.
        isAny = function (component) {
            return ["GoodsCat", "GoodsGroup", "GoodsAny"].includes(component.kind);
        },
        isOfKind = function (component, name) {
            if (!WuxGoods.Has(name) || (component.isFood && !getEdibles().has(name))) return false;
            let goods = WuxGoods.Get(name);
            return component.kind === "GoodsAny" || goods[component.kind === "GoodsCat" ? "category" : "group"] === component.name;
        },

        // Every ingredient a meal can be made with, by name. Sheet only, like the categories.
        getEdibles = function () {
            if (edibleCache == undefined) {
                edibleCache = new Set(WuxGearSets.GetTypes().filter(type => type.group === "IngType")
                    .flatMap(type => WuxGearSets.GetSubCategories(type)).filter(sub => !INEDIBLE.includes(sub.title)).flatMap(sub => sub.itemNames));
            }
            return edibleCache;
        },

        makeRecipe = function (item) {
            return {
                name: item.name, skill: item.skill, isBlueprint: item.skill === BLUEPRINT_SKILL, isMeal: MEAL_GROUPS.includes(item.group),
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
                let recipesIndex = categoryCache.findIndex(category => category.section.key === "recipes");
                categoryCache.splice(recipesIndex, 0, makeMealCategory());
            }
            return categoryCache;
        },

        // Meals can't be bought, so no shop has a category for them.
        makeMealCategory = function () {
            let title = "Meals";
            let recipes = WuxItems.Filter([new DatabaseFilterData("group", MEAL_GROUPS)]).filter(item => item.skill).map(makeRecipe);
            return {key: Format.ToFieldName(title), title: title, recipes: recipes, subs: [{key: Format.ToFieldName(title), title: title, recipes: recipes}],
                section: SECTIONS.find(section => section.key === "recipes"), isBlueprint: false, skills: [...new Set(recipes.map(recipe => recipe.skill))]};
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
        // largest is left for the material. A meal takes the cheapest food first.
        takeComponent = function (stock, component) {
            let names = [component.name];
            if (isAny(component)) {
                let getValue = name => component.isFood ? parseInt(WuxGoods.Get(name).value) || 0 : 0;
                names = [...stock.keys()].filter(name => isOfKind(component, name))
                    .sort((a, b) => getValue(a) - getValue(b) || stock.get(a) - stock.get(b));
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

        // Exact goods and items come first, so "any" components only get what they leave, and a
        // meal's "any ingredient" last.
        getPartOrder = function (component) {
            return component.kind === "GoodsAny" ? 2 : isAny(component) ? 1 : 0;
        },

        // The components of `count` of an item against what is owned: {parts: [{label, need,
        // have}] in the item's order, stock: what is left after them}.
        useComponents = function (recipe, owned, count) {
            let stock = new Map(owned);
            let have = new Map();
            recipe.components.slice().sort((a, b) => getPartOrder(a) - getPartOrder(b)).forEach(component =>
                have.set(component, takeComponent(stock, Object.assign({}, component, {quantity: component.quantity * count}))));
            return {stock: stock, parts: recipe.components.map(component =>
                ({label: component.label, need: component.quantity * count, have: have.get(component)}))};
        },

        // What a recipe's "any" parts take from what is owned. saved (Map<name, count>,
        // undefined for none) is what the player picked, else it is picked for them. change is
        // what they pressed: {name, count} or {name, step} for one of the goods, {clear: true},
        // or {fill: true} to have the rest picked. Returns picks (Map<name, count>), isSaved,
        // goods (every one that would do, those a named part takes first: {name, group, have,
        // count}), stock (what is left of everything), picked and need (how many of all), have
        // (of each "any" component, by component) and text: what is wrong with the picks, "" for
        // nothing.
        getPicks = function (recipe, owned, count, saved, change) {
            let parts = recipe.components.filter(isAny).map(component => Object.assign({}, component, {quantity: component.quantity * count}))
                .sort((a, b) => getPartOrder(a) - getPartOrder(b));
            let spare = new Map(owned);
            recipe.components.filter(component => !isAny(component)).forEach(component =>
                takeComponent(spare, Object.assign({}, component, {quantity: component.quantity * count})));
            let getPartIndex = name => parts.findIndex(part => isOfKind(part, name));
            let names = [...spare.keys()].filter(name => spare.get(name) > 0 && getPartIndex(name) >= 0);

            let picks = new Map();
            let set = (name, value) => {
                let amount = Math.max(0, Math.min(spare.get(name), Math.floor(Number(value)) || 0));
                if (amount > 0) picks.set(name, amount); else picks.delete(name);
            };
            let fill = () => {
                let pool = new Map(picks);
                let left = new Map(names.map(name => [name, spare.get(name) - (picks.get(name) || 0)]));
                parts.forEach(part => {
                    let short = part.quantity - takeComponent(pool, part);
                    if (short <= 0) return;
                    let before = new Map(left);
                    takeComponent(left, Object.assign({}, part, {quantity: short}));
                    before.forEach((amount, name) => set(name, (picks.get(name) || 0) + amount - left.get(name)));
                });
            };
            if (saved != undefined) {
                names.forEach(name => set(name, saved.get(name)));
            } else {
                fill();
            }
            if (change != undefined) {
                if (change.clear) picks.clear();
                if (change.fill) fill();
                if (names.includes(change.name)) {
                    set(change.name, change.step != undefined ? (picks.get(change.name) || 0) + change.step : change.count);
                }
            }

            let pool = new Map(picks);
            let have = new Map(parts.map(part => [part.label, takeComponent(pool, part)]));
            let short = parts.find(part => have.get(part.label) < part.quantity);
            let over = [...pool.values()].reduce((total, amount) => total + amount, 0);
            let text = short != undefined ? `Pick ${short.quantity - have.get(short.label)} more of any ${short.title.toLowerCase()}`
                : over > 0 ? `Too many picked, take out ${over}` : "";
            picks.forEach((amount, name) => spare.set(name, spare.get(name) - amount));
            return {
                picks: picks, isSaved: saved != undefined || change != undefined, stock: spare, have: have, text: text, isShort: short != undefined,
                picked: [...picks.values()].reduce((total, amount) => total + amount, 0), need: parts.reduce((total, part) => total + part.quantity, 0),
                goods: names.map(name => ({name: name, group: WuxGoods.Get(name).group, have: spare.get(name) + (picks.get(name) || 0), count: picks.get(name) || 0}))
                    .sort((a, b) => getPartIndex(a.name) - getPartIndex(b.name) || a.group.localeCompare(b.group) || a.name.localeCompare(b.name))
            };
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

        // The kit a recipe takes by hand, undefined if none.
        getKit = function (recipe) {
            return recipe.isMeal ? MEAL_KIT : KITS[recipe.skill];
        },
        // That kit if the character lacks it.
        getMissingKit = function (recipe, character) {
            let kit = getKit(recipe);
            return kit != undefined && !(character.owned.get(kit.name) > 0) ? kit : undefined;
        },

        // A recipe for a character ({skills: Set of trained skills, elements: Set of their
        // affinities, hasMagic: knowsMagicCraft, owned: Map<name, count>}): canMake, its state
        // ("ready", "parts" or "untrained") with the line saying so, and a line for each thing
        // missing.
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
                recipe.components.length + (recipe.isBlueprint && recipe.bulk > 0 ? 1 : 0) + (getKit(recipe) != undefined ? 1 : 0))));
        },

        // A project to shop for, small enough to keep in an attribute: what is made (i), how (w)
        // and how many (n), the character's elements (e), and what they own of its parts (o).
        makeShopProject = function (setup, character) {
            let project = {i: setup.recipe.name, w: setup.way, n: setup.count, e: [...character.elements], o: {}};
            getShop(project, new Map()).parts.forEach(part => (part.uses || part.names).forEach(name => {
                if (character.owned.get(name) > 0) project.o[name] = character.owned.get(name);
            }));
            return project;
        },

        // A project's parts counted with a cart (Map<name, count>) added to what is owned.
        // parts, in the set-up's order: {label, need, have, short, unit, names: every item that
        // would do, isExact: it can only be that one, isMaterial, uses: for a meal's "any
        // ingredient", all that would do, as names has only what the shop offers for it: a few
        // kinds of food, none that another part takes}. stock is what is left once the
        // components are taken, for the material. Sheet only, like everything about the shop.
        getShop = function (project, cart) {
            let recipe = getRecipe(project.i);
            let owned = new Map(Object.entries(project.o));
            let all = new Map(owned);
            cart.forEach((count, name) => all.set(name, (all.get(name) || 0) + count));
            let used = useComponents(recipe, all, project.n);
            let parts = [];
            let add = part => parts.push(Object.assign({unit: "", isExact: false, isMaterial: false, short: Math.max(0, part.need - part.have)}, part));
            let isMagic = project.w === "magic";
            let kit = getKit(recipe);
            if (!isMagic && kit != undefined) {
                add({label: kit.name, need: 1, have: all.get(kit.name) || 0, names: [kit.name], isExact: true});
            }
            if (recipe.isBlueprint && recipe.bulk > 0) {
                let usable = getMaterials().filter(material => !isMagic || canInfluence(material, {elements: new Set(project.e)}));
                add({label: "Any material", need: recipe.bulk, unit: " bulk", isMaterial: true, names: usable.map(material => material.name),
                    have: Math.max(0, ...usable.map(material => (used.stock.get(material.name) || 0) * material.bulk))});
            }
            recipe.components.forEach((component, index) => {
                let isChoice = isAny(component);
                let part = {label: isChoice ? `Any ${component.title.toLowerCase()}` : component.name, need: used.parts[index].need, have: used.parts[index].have,
                    names: isChoice ? getGoodsOfKind(component) : [component.name], isExact: !isChoice};
                if (component.kind === "GoodsAny") {
                    let others = recipe.components.filter(other => other !== component);
                    let offered = getShopSubs().filter(sub => ANY_FOOD_SUBS.includes(sub.title)).flatMap(sub => sub.itemNames);
                    part.uses = part.names;
                    part.names = part.names.filter(name => offered.includes(name) && !others.some(other => isOfKind(other, name)));
                }
                add(part);
            });
            return {title: project.n > 1 ? `${project.n} ${recipe.name}` : recipe.name, owned: owned, cart: cart, stock: used.stock, parts: parts};
        },

        getShopSubs = function () {
            return WuxGearSets.GetTypes().flatMap(type => WuxGearSets.GetSubCategories(type));
        },
        // Everything sold that would do for an "any" component.
        getGoodsOfKind = function (component) {
            let key = `${component.kind}:${component.name}:${component.isFood}`;
            if (!goodsKindCache.has(key)) {
                goodsKindCache.set(key, getShopSubs().flatMap(sub => sub.itemNames).filter(name => isOfKind(component, name)));
            }
            return goodsKindCache.get(key);
        },

        // The shop's pages, one per line of its sidebar: first everything missing, then each
        // part, the missing ones before those there is enough of. A part with one item that
        // would do is one page, any other a page for each sub category selling some: {part: its
        // index, sub, title, names}. heading and partHead say what stands over a line.
        getShopLines = function (parts) {
            let lines = [{part: -1, title: "All missing", names: []}];
            [true, false].forEach(isMissing => {
                let heading = isMissing ? "Missing" : "Ready";
                parts.forEach((part, index) => {
                    if (part.short > 0 !== isMissing) return;
                    let pages = part.names.length === 1 ? [{title: part.label, names: part.names}]
                        : getShopSubs().map(sub => ({sub: sub, title: sub.title, names: sub.itemNames.filter(name => part.names.includes(name))}))
                            .filter(page => page.names.length > 0);
                    pages.forEach((page, pageIndex) => {
                        lines.push(Object.assign({part: index, heading: heading, partHead: page.sub != undefined && pageIndex === 0}, page));
                        heading = undefined;
                    });
                });
            });
            return lines;
        },

        // How many of an item in the cart are for one part, and how many more that part needs
        // of it. An exact part comes first: the Glass a lens takes isn't Glass to make it from.
        getShopPick = function (shop, partIndex, name) {
            let part = shop.parts[partIndex];
            let inCart = shop.cart.get(name) || 0;
            let exact = shop.parts.find(entry => entry.isExact && entry.names[0] === name);
            let forExact = exact != undefined ? Math.min(inCart, Math.max(0, exact.need - (shop.owned.get(name) || 0))) : 0;
            let isShared = exact != undefined && shop.parts.some(entry => !entry.isExact && entry.names.includes(name));
            let count = !part.isExact ? inCart - forExact : isShared ? forExact : inCart;
            let missing = part.short;
            if (part.isMaterial) {
                let bulk = getMaterials().find(material => material.name === name).bulk || 1;
                missing = Math.ceil((part.need - (shop.stock.get(name) || 0) * bulk) / bulk);
            }
            return {count: count, missing: Math.max(0, missing)};
        },

        // The cart after a part's item is pressed: taken out if it is in there for that part,
        // else added in the amount missing. One material makes the whole item, so a new one
        // takes the place of any other.
        pickShopItem = function (project, cart, partIndex, name) {
            let shop = getShop(project, cart);
            let pick = getShopPick(shop, partIndex, name);
            let picked = new Map(cart);
            if (pick.count > 0) {
                picked.set(name, (cart.get(name) || 0) - pick.count);
                return picked;
            }
            if (shop.parts[partIndex].isMaterial) {
                getShopChosen(shop, partIndex).forEach(entry => picked.set(entry.name, cart.get(entry.name) - entry.count));
            }
            picked.set(name, (cart.get(name) || 0) + Math.max(1, pick.missing));
            return picked;
        },

        // The cart with every missing part that only one item would do for, in the amounts missing.
        pickShopParts = function (project, cart) {
            let picked = new Map(cart);
            getShop(project, cart).parts.forEach((part, index) => {
                if (part.names.length !== 1) return;
                let missing = getShopPick(getShop(project, picked), index, part.names[0]).missing;
                if (missing > 0) picked.set(part.names[0], (picked.get(part.names[0]) || 0) + missing);
            });
            return picked;
        },

        // What the cart holds for a part: [{name, count}].
        getShopChosen = function (shop, partIndex) {
            return shop.parts[partIndex].names.map(name => ({name: name, count: getShopPick(shop, partIndex, name).count}))
                .filter(entry => entry.count > 0);
        },

        // What is still missing with the cart bought.
        getShopMissingText = function (shop) {
            let missing = shop.parts.filter(part => part.short > 0).map(part =>
                part.unit !== "" ? `${part.label} (${part.short}${part.unit})`
                    : part.isExact ? `${part.short} ${part.label}` : `${part.short} of ${part.label.toLowerCase()}`);
            return missing.length > 0 ? `Still missing: ${missing.join(", ")}` : "That covers everything.";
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
        // count, picks and pickChange: getPicks' saved and change}) made to fit, and what comes
        // of it. A blueprint is made one at a time, by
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
            // With enough of everything, the player can pick what the "any" parts take.
            let picks = isEnough && recipe.components.some(isAny) ? getPicks(recipe, character.owned, count, choice.picks, choice.pickChange) : undefined;
            if (picks != undefined) {
                used.stock = picks.stock;
                used.parts.forEach(part => {
                    if (!picks.have.has(part.label)) return;
                    part.have = picks.have.get(part.label);
                    part.isPicked = true;
                });
            }
            let setup = {recipe: recipe, picks: picks, ways: ways, way: way, count: count, parts: used.parts, materials: [], material: "", materialNote: "",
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
            if (recipe.isMeal) setup.check += `. ${getMealText(recipe)}`;
            let stretch = getStretch(recipe, way);
            setup.work = recipe.isMeal ? getMealWork(recipe) : recipe.dc > 0 ? `${plural(recipe.time, "successful check")}, one per ${stretch}` : plural(recipe.time, stretch);
            setup.work += getWaitText(recipe);

            let pickText = picks != undefined ? picks.text : "";
            setup.canStart = ways.length > 0 && isEnough && !needsKit && pickText === "";
            setup.usedUp = setup.canStart ? getUsedUp(recipe, character.owned, used.stock, setup.material) : new Map();
            setup.state = ways.length === 0 ? "untrained" : setup.canStart ? "ready" : "parts";
            setup.text = ways.length === 0 ? `Needs ${getSkillTitle(recipe.skill)} training`
                : needsKit ? `${isEnough ? "You" : "Missing parts, and you"} need ${missingKit.label}${recipe.isBlueprint ? " to work by hand" : ""}`
                : !isEnough ? "Missing parts" : pickText || "You have everything you need";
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
            let check = recipe.isMeal ? `DC ${recipe.dc} ${skill}, ${getMealWork(recipe)}`
                : recipe.dc > 0 ? `DC ${recipe.dc} ${skill}, one check per ${stretch}`
                : `${skill} training, no roll, ${plural(recipe.time, stretch)}`;
            let project = {
                "": setup.count > 1 ? `${recipe.name} x${setup.count}` : recipe.name,
                item: recipe.name, way: setup.way, material: setup.material || "0", count: `${setup.count}`, done: "0", waited: "0", state: "work",
                action: recipe.isMeal ? "Cook Meal" : recipe.dc > 0 ? "Craft Check" : "Finish",
                check: check + getWaitText(recipe),
                parts: getUsedText(setup.usedUp) || "nothing",
                progress: getProgressText(recipe, 0)
            };
            for (let i = 1; i <= recipe.time; i++) {
                project[`step${i}`] = "off";
            }
            return project;
        },

        getUsedText = function (usedUp) {
            return [...usedUp].map(([name, count]) => `${count} ${name}`).join(", ");
        },

        // What a meal's check decides, and the time it takes.
        getMealText = function (recipe) {
            return `${SAVOURY_DC} or more makes it Savoury, below ${recipe.dc} it is a Bland Meal`;
        },
        getMealWork = function (recipe) {
            return `${plural(recipe.time, "check")}, takes a ${getStretch(recipe, "hand")}`;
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
            let kit = getKit(recipe) != undefined ? ` with ${getKit(recipe).label}` : "";
            let magic = recipe.isBlueprint ? `, or ${getSkillTitle(MAGIC_SKILL)} with a crafting spell` : "";
            let rest = recipe.isBlueprint ? "long rest" : "short rest";
            let work;
            if (recipe.isMeal) {
                work = getMealWork(recipe);
            } else if (recipe.dc <= 0) {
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
                check: recipe.isMeal ? `DC ${recipe.dc} ${skill}${kit}. ${getMealText(recipe)}`
                    : recipe.dc > 0 ? `DC ${recipe.dc} ${skill}${kit}${magic}` : `No roll, only ${skill} training${kit}${magic}`,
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
        SavouryDC: SAVOURY_DC,
        PickLines: PICK_LINES,
        ShopLines: SHOP_LINES,
        ShopChoices: SHOP_CHOICES,
        MakeShopProject: makeShopProject,
        GetShop: getShop,
        GetShopLines: getShopLines,
        GetShopPick: getShopPick,
        GetShopChosen: getShopChosen,
        GetShopMissingText: getShopMissingText,
        PickShopItem: pickShopItem,
        PickShopParts: pickShopParts,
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
