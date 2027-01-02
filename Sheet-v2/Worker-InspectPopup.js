// noinspection ES6ConvertVarToLetConst

// Cap on rows retained in a catalog popup's repeater (ItemPopupValues/
// TechPopupValues) once its popup closes - see InspectionPopup.close below.
const INSPECTION_POPUP_MAX_RETAINED_ROWS = 20;

class InspectionInventoryItem {
    constructor(displayString, databaseName, isTitle, affinity, tier, iconAffinities) {
        this.display = displayString;
        this.name = databaseName;
        this.isTitle = isTitle;
        this.affinity = affinity || "";
        this.tier = tier || 0;
        this.iconAffinities = iconAffinities || [];
    }
}
// A catalog section's divider row (printCatalogDivider, WuxGS-Base.js): title, the
// small kicker above it, the note at its far end, and the kicker's colour ("met",
// "locked", "0" for plain, "none" for no kicker).
const makeCatalogDivider = function (title, kicker, note, status, affinity, tier) {
    let divider = new InspectionInventoryItem(title, "", true, affinity, tier);
    divider.kicker = kicker;
    divider.note = note;
    divider.status = status;
    return divider;
};
class InspectionInventoryItemHandler {
    constructor() {
        this.items = [];
    }
    addItem(inspectionInventoryItem) {
        this.items.push(inspectionInventoryItem);
    }
}
// The Perks catalog (PerkTechniqueInspectionPopup) lists every perk a player can
// take. A Perk Technique shows its own technique card; any other perk a card built
// here from its description (and, for an Awakening, the techniques of the style it
// grants). Skill Points is the one ranked perk: taken any number of times, 1 Perk
// Point a rank (AdvancementSkill).
const SKILL_POINTS_PERK = "Skill Points";
// The Perk catalog's primary tabs (printPerkCatalogTabs, WuxGS-Base.js, builds the
// same list): Awakenings, Ascensions, then the rest of Perks.json's Tabs in data order
// (Instincts, Expertise). A tab's groups are its sub filters (a perk's Category: an
// Awakening's element, Human or Spirit Ascensions; Skill Points leads the Expertise
// tab), each a heading over its perks in the perk view's left column. key is
// Popup_PerkTab's suffix; title is also the catalog's title while the tab is open;
// perks: every perk name in the tab.
const SKILL_POINTS_TAB = "Expertise";
const getPerkCatalogTabs = function () {
    let tabs = [{key: "awakening", title: "Awakenings", perks: [], groups: []},
        {key: "ascension", title: "Ascensions", perks: [], groups: []}];
    let addToTab = function (tabTitle, groupTitle, name) {
        let tab = tabs.find(entry => entry.title === tabTitle);
        if (tab == undefined) {
            tab = {key: Format.ToFieldName(tabTitle), title: tabTitle, perks: [], groups: []};
            if (tabTitle === SKILL_POINTS_TAB) tab.groups.push({title: SKILL_POINTS_PERK, perks: []});
            tabs.push(tab);
        }
        let group = tab.groups.find(entry => entry.title === groupTitle);
        if (group == undefined) {
            group = {title: groupTitle, perks: []};
            tab.groups.push(group);
        }
        group.perks.push(name);
    };
    WuxWorkerPerks.GetBranchPerks().concat(WuxPerks.Filter([new DatabaseFilterData("group", "Perk Technique")])).forEach(perk => {
        if (perk.tab === "" || perk.tab == undefined) return;
        addToTab(perk.tab, perk.category, perk.name);
    });
    addToTab(SKILL_POINTS_TAB, SKILL_POINTS_PERK, SKILL_POINTS_PERK);
    tabs.forEach(tab => { tab.perks = [].concat(...tab.groups.map(group => group.perks)); });
    return tabs;
};
// The sub filter (a tab's group title) a perk is listed under.
const getPerkCatalogGroup = function (tab, name) {
    let group = tab.groups.find(entry => entry.perks.includes(name));
    return group != undefined ? group.title : tab.title;
};
// A perk's slot in the perk view's list (Popup_PerkView's suffix, printPerkViewList).
const getPerkViewKey = function (name) {
    return Format.ToFieldName(name);
};
// Branch perks only a Human can take; unaspected: one with no affinity of their own.
const HUMAN_ONLY_PERKS = {"Second Affinity": {unaspected: false}, "Spirit Conduit": {unaspected: true}};
// Perks only a Spirit can take: the spirit Awakenings (Branch perks) and the spirit Perk Techniques.
const SPIRIT_ONLY_PERKS = ["Domain Awakening", "Shadow Awakening", "Hypnosis Awakening",
    "Object Manifest", "Familiar Vessel", "Possession", "Binding Bargain"];
const getPerkCost = function (name) {
    if (name === SKILL_POINTS_PERK) return 1;
    let perk = WuxPerks.Get(name);
    return perk != undefined ? perk.cost : 0;
};
const makePerkCardTechnique = function (name) {
    // The perk's own text is the card's flavor line; an Awakening's style
    // techniques are its effects, one a line.
    let description = [];
    let lines = [];
    let action = "Perk";
    if (name === SKILL_POINTS_PERK) {
        action = "Ranked Perk";
        description.push(WuxDef.Get("AdvancementSkill").getDescription());
        description.push("Take it as many times as you like: each rank costs 1 Perk Point and gives 1 skill point.");
    } else {
        let perk = WuxPerks.Get(name);
        if (perk == undefined) return undefined;
        (perk.descriptions || []).forEach(text => { if (text != undefined && text !== "") description.push(text); });
        let styleKey = perk.style ? WuxStyleSets.GetKeyByTitle(perk.style) : undefined;
        if (styleKey != undefined) {
            action = "Awakening";
            // One effect, a technique a line (separate effects would run together).
            let techniques = WuxStyleSets.Describe(styleKey).split("\n").slice(1);
            if (techniques.length > 0) lines.push(techniques.join("\n"));
        }
    }
    let values = {};
    let keys = [];
    lines.forEach((text, i) => {
        keys.push(`T${i}`);
        values[`T${i}`] = {name: `T${i}`, defense: "", target: "", type: "", subType: "", dVal: "", dType: "",
            formula: {formulaString: "", workers: []}, effect: text, traits: ""};
    });
    return new TechniqueData({name: name, techSet: "Perk", group: "", version: "", affinity: "", tier: 1, action: action,
        forms: "", impacts: "", en: 0, willPower: 0, boon: 0, resourceCost: "", limits: "", skill: "", hasAdv: "",
        range: "", rangeType: "", target: "", size: 0, requirement: "", itemTraits: "", trigger: "", flavorText: description.join(" "),
        coreDefense: "", definitions: [], effects: {keys: keys, values: values, sortingGroups: {type: {"": keys}}, useDefaultWillBreak: false},
        enhancementEffects: {}, damageTypes: [], endEffectConditionName: "", endEffectConditionEffect: ""});
};
// The Perks catalog's Selected lines: one per perk, Skill Points with its ranks.
const makePerkCartLines = function (selectedNames) {
    let lines = [];
    let seen = new Set();
    selectedNames.forEach(name => {
        if (seen.has(name)) return;
        seen.add(name);
        let cost = getPerkCost(name);
        if (name === SKILL_POINTS_PERK) {
            let count = selectedNames.filter(entry => entry === name).length;
            lines.push({name: name, amount: `${count}`, details: `${count} Perk Point${count === 1 ? "" : "s"} · +${count} skill point${count === 1 ? "" : "s"}`});
            return;
        }
        let technique = WuxTechs.Get(name);
        let details = `${cost} Perk Point${cost === 1 ? "" : "s"}`;
        if (technique != undefined && technique.action) {
            details += ` · ${technique.action}`;
        }
        lines.push({name: name, amount: "0", details: details});
    });
    return lines;
};
// The perks a character already has, for the Perks catalog: learned Perk
// Techniques (RepeatingPerks' Forme_Name) and taken Branch perks. Read with
// addOwnedPerkMods before the get.
const addOwnedPerkMods = function (attributeHandler) {
    attributeHandler.addRepeatingSection("RepeatingPerks");
    attributeHandler.getRepeatingSection("RepeatingPerks").addFieldNames([WuxDef.GetVariable("Forme_Name")]);
    attributeHandler.addMod(WuxWorkerPerks.GetBranchPerks().map(perk => perk.createDefinition(WuxDef.Get("Perk")).getVariable())
        .concat([WuxDef.GetVariable("AdvancementSkill")]));
};
const readOwnedPerkNames = function (attrHandler) {
    let repeater = attrHandler.getRepeatingSection("RepeatingPerks");
    let formeNameVar = WuxDef.GetVariable("Forme_Name");
    // A learned technique counts its perk as taken (a perk can grant several).
    let owned = new Set();
    repeater.ids.map(id => attrHandler.parseString(repeater.getFieldName(id, formeNameVar))).forEach(name => {
        owned.add(name);
        let perk = WuxWorkerPerks.GetTechniquePerk(name);
        if (perk != undefined) owned.add(perk.name);
    });
    WuxWorkerPerks.GetBranchPerks().forEach(perk => {
        if (!["", "0"].includes(attrHandler.parseString(perk.createDefinition(WuxDef.Get("Perk")).getVariable()))) {
            owned.add(perk.name);
        }
    });
    return owned;
};

class FilteredTechniquesInventoryItemHandler extends InspectionInventoryItemHandler {
    constructor(filters, titleCallback, displayCallback) {
        super();

        let filteredTechniques = this.getFilteredTechniques(filters);
        if (filteredTechniques.length() == 0) {
            return;
        }

        let inventoryItemHandler = this;
        let maxTier = 9;
        for (let tier = 1; tier <= maxTier; tier++) {

            let tierData = filteredTechniques.get(tier);
            tierData.iterate(function (techsByAffinity, affinity) {
                if (techsByAffinity.length == 0) {
                    return;
                }

                // add the title
                if (titleCallback != undefined) {
                    let techHeader = titleCallback(tier, affinity);
                    if (techHeader != undefined) {
                        inventoryItemHandler.addItem(techHeader);
                    }
                }

                // add the techniques
                techsByAffinity.forEach(function (technique) {
                    let display = technique.name;
                    let iconAffinities = [];
                    if (displayCallback != undefined) {
                        let result = displayCallback(technique);
                        if (result !== null && typeof result === "object") {
                            display = result.display;
                            iconAffinities = result.iconAffinities || [];
                        } else {
                            display = result;
                        }
                    }
                    let inventoryItem = new InspectionInventoryItem(display, technique.name, false, undefined, undefined, iconAffinities);
                    inventoryItemHandler.addItem(inventoryItem);
                });
            });
        }
    }
    
    getFilteredTechniques(filters) {
        let filteredTechniques = WuxTechs.Filter(filters);
        return WuxTechs.SortFilteredTechniquesByRequirement(filteredTechniques);
    }
}

const getFilteredBaseStyles = function (filters) {
    return WuxTechs.Filter([...filters, new DatabaseFilterData("style", "Style")])
        .filter(technique => technique != undefined && technique.techSet == "Style");
};

// The character's affinities and ancestry, for affinity-based filtering - Affinity/AdvancedAffinity/Ancestry
// must already be fetched on attrHandler (addMod) before calling this.
const getUserAffinities = function (attrHandler) {
    let advancedAffinities = attrHandler.parseString(WuxDef.GetVariable("AdvancedAffinity")).split(";").map(s => s.trim()).filter(s => s !== "");
    return [
        attrHandler.parseString(WuxDef.GetVariable("Affinity")),
        ...advancedAffinities,
        attrHandler.parseString(WuxDef.GetVariable("Ancestry"))
    ];
};

// Resolves a catalog row's underlying item across both WuxItems and WuxGoods -
// checks the "Goods:" name prefix first (Gear/Foods' own convention for
// mixing goods into an otherwise item-only catalog - see _addGearItem/
// _addFoodsItem), then falls back to a plain WuxItems.Has lookup, treating
// anything WuxItems doesn't recognize as a good instead (covers the dedicated
// Goods/GoodsForGear/Ings catalogs, whose row names carry no prefix at all
// since every row there is already a good).
// The character's learned styles (RepeatingStyleSets, one row per style, its
// Forme_Name the style's key - WuxStyleSets, Worker-Styles.js). Register the
// section with addLearnedStyleSetSection before the get, read with readLearnedStyleKeys.
const addLearnedStyleSetSection = function (attributeHandler) {
    attributeHandler.addRepeatingSection("RepeatingStyleSets");
    attributeHandler.getRepeatingSection("RepeatingStyleSets").addFieldNames([WuxDef.GetVariable("Forme_Name")]);
};
const readLearnedStyleKeys = function (attrHandler) {
    let repeater = attrHandler.getRepeatingSection("RepeatingStyleSets");
    let formeNameVar = WuxDef.GetVariable("Forme_Name");
    return new Set(repeater.ids.map(id => attrHandler.parseString(repeater.getFieldName(id, formeNameVar))));
};
// Whether a catalog technique belongs to a style the character already knows.
const isTechniqueStyleLearned = function (techniqueName, learnedStyleKeys) {
    let styleKey = WuxStyleSets.GetKeyForTechnique(techniqueName);
    return styleKey != undefined && learnedStyleKeys.has(styleKey);
};

// The style view (the style catalog opened on one style, from the Styles page or
// its own skill tabs): which style, under which skill, and whether the character
// can select it. A style needs one of its skills taken (WuxStyleSets.CanLearn).
// addStyleSkillMods reads the skills' taken flags; readTakenStyleSkills turns them
// into skill titles. makeStyleView also needs the Learned Styles rows read
// (addLearnedStyleSetSection).
const addStyleSkillMods = function (attributeHandler) {
    attributeHandler.addMod(WuxStyleSets.GetStyleSkillDefinitions().map(definition => definition.getVariable(WuxDef._rank)));
};
const readTakenStyleSkills = function (attrHandler) {
    return new Set(WuxStyleSets.GetStyleSkillDefinitions()
        .filter(definition => attrHandler.parseString(definition.getVariable(WuxDef._rank)) == "on")
        .map(definition => definition.getTitle()));
};
const makeStyleView = function (attrHandler, styleKey, skillTitle) {
    let learnedKeys = readLearnedStyleKeys(attrHandler);
    return {
        key: styleKey,
        skillTitle: skillTitle,
        skills: WuxStyleSets.GetSkills(styleKey),
        learned: learnedKeys.has(styleKey),
        learnedKeys: learnedKeys,
        canLearn: WuxStyleSets.CanLearn(styleKey, readTakenStyleSkills(attrHandler))
    };
};

// The job view (the catalog opened on one job, from the Jobs page or its own job
// list): which job, the jobs the character has learned and the Job Points they
// have left. addJobViewMods reads all of that.
const getJobDefinitions = function () {
    return WuxDef.Filter([new DatabaseFilterData("group", "Job")]);
};
const addJobViewMods = function (attributeHandler) {
    attributeHandler.addMod(getJobDefinitions().map(definition => definition.getVariable())
        .concat([WuxDef.GetVariable("Job"), WuxDef.GetVariable("Popup_InspectSelectedList"), WuxDef.GetVariable("Popup_JobView")]));
};
const makeJobView = function (attrHandler, jobName) {
    return {
        name: jobName,
        learnedNames: new Set(getJobDefinitions().filter(definition => attrHandler.parseString(definition.getVariable()) == "on")
            .map(definition => definition.getTitle())),
        points: attrHandler.parseInt(WuxDef.GetVariable("Job"))
    };
};

// The confirm button's Training line in the style and job views: how many Training
// Points confirming the selection would draw (Popup_InspectAddType tpnote, "0" for
// none) and its color (tpstate: "2" covered, "-1" short). remainingBefore/After: the
// pool's own points left before and after the selection (WuxTrainingPool).
const writeSelectionTrainingCost = function (attrHandler, poolId, remainingBefore, remainingAfter) {
    let cost = WuxTrainingPool.GetSelectionCost(attrHandler, poolId, remainingBefore, remainingAfter);
    attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType", "tpnote"), cost.note);
    attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType", "tpstate"), cost.state);
};
const clearSelectionTrainingCost = function (attrHandler) {
    attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType", "tpnote"), "0");
    attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType", "tpstate"), "0");
};

const resolveCatalogItemForCost = function (name) {
    let isGoods = name.startsWith("Goods:");
    let actualName = isGoods ? name.slice(6) : name;
    if (!isGoods && !WuxItems.Has(actualName)) {
        isGoods = true;
    }
    return { item: isGoods ? WuxGoods.Get(actualName) : WuxItems.Get(actualName), isGoods: isGoods };
};

// Goods are always sold in per-5 price buckets, rounded up (WAPI-Database.js's
// setGoodsInfo unconditionally sets the "sold in fives" ItemPerFive flag for
// them) - e.g. an item costing 3J per 5 costs 3J for 1-5 units, 6J for 6-10,
// and so on. Regular items are priced linearly, one unit at a time.
const computeCatalogItemCost = function (item, isGoods, count) {
    if (item == undefined || count <= 0) {
        return 0;
    }
    let unitValue = parseInt(item.value) || 0;
    return isGoods ? unitValue * Math.ceil(count / 5) : unitValue * count;
};

// The catalog popup's cart: what the player has selected, kept while they switch
// tabs or filters. Popup_Cart holds it as JSON while a catalog is open ("0" once it
// closes): s is the catalog section the selections belong to (CATALOG_TAB_SECTIONS
// below, or "Style"/"Perk" for the technique catalogs), and e the entries in the
// order they were picked: n the row's name, c the amount, t the popup type that
// listed it (Popup_InspectSelectType) and a its Add/Purchase types, so Add and
// Purchase can hand each entry to its own catalog's add code. For the technique
// catalogs the selection itself stays in Popup_InspectSelectedList (it drives the
// points preview); their cart only marks the section and draws the sidebar.
// The sidebar (InspectionPopup.printCartSidebar, WuxGS-Base.js) has INSPECT_CART_SLOTS
// lines: Popup_CartSlot<i> is the name (and the line's show flag), its _max the
// amount ("0" for a technique, which has none) and its _info the details. Popup_Cart's _max is the count ("0" when
// empty) and its _info the "+N more" note past the last line.
const INSPECT_CART_SLOTS = 20;
// The most of one thing that can be typed on a sidebar line.
const INSPECT_CART_MAX_AMOUNT = 999;
// Changes to the cart, and Add/Purchase, run one after the other (WorkerAttributeHandler.
// turnName): clicking Purchase right after typing an amount buys the amount typed.
const INSPECT_CART_TURN = "InspectCart";

// The Gear page catalog sections (WuxGearCatalogs in WuxGS-Base.js; keep the two in
// step). A catalog opened on one category is titled with that category's name.
const CATALOG_TAB_SECTIONS = {
    Equipment: ["EquipmentType", "ConsuType"],
    Gear: ["GearType", "GoodsType", "FoodType", "IngType"]
};
const getCatalogSectionForTitle = function (inventoryTitle) {
    for (let sectionName in CATALOG_TAB_SECTIONS) {
        for (let group of CATALOG_TAB_SECTIONS[sectionName]) {
            if (WuxDef.Filter([new DatabaseFilterData("group", group)]).some(type => type.getTitle() === inventoryTitle)) {
                return sectionName;
            }
        }
    }
    return "";
};

// The style catalog's header tabs: the button pressed to open it (a TechAutoFilter
// definition's variable, or "Recommended"), set just before it opens
// (openStyleFilterTechniqueInspection/openRecommendedStylesInspection) and read once
// by setCatalogTabs. A category name alone can't say which tab: several style
// groups share names (Healing, Empowerment, Sound).
var pendingStyleCatalogTab = undefined;
// The job the job view is opening (openJobView, from WuxWorkerJobs.SeeTechniques): the
// technique catalog then opens as the job view (setCatalogTabs). Read and cleared by the
// next open.
var pendingJobCatalogTab = undefined;

// The sub category pressed in the item view's list (openItemSubCategory), read and
// cleared by the catalog it opens (performCatalogFilterInspection).
var pendingItemSubCategory = undefined;

// The item and style catalogs' search (printCatalogSearch, WuxGS-Base.js): what is typed
// opens pages of its own, one per category or style with a name that matches, listed in the
// sidebar in place of the open tab's list. Each shows only its matches. Popup_CatalogSearch
// holds what was typed; its slots: _max ("on" while searching, which also lights the
// magnifying glass tab), show (which box: "Items", "Styles" or "0"), page (what to go back
// to: getItemPageKey, or a style's key and skill tab), open (the page showing, "0" when
// nothing matches), found (the line over its cards), and a line in the sidebar per page:
// name<i> ("0" hides it), head<i> (the heading over it or "0"), count<i>, lit<i> and its
// button go<i>, with more for the ones past CATALOG_SEARCH_LINES.
const CATALOG_SEARCH_LINES = 100; // printSearchList, WuxGS-Base.js, prints as many.
const getCatalogSearchVariable = function (suffix) {
    return WuxDef.GetVariable("Popup_CatalogSearch", suffix);
};
// Lowercase, without accents or punctuation, so "D Blade" finds "Frostbloom D. Blade".
const normalizeSearchText = function (text) {
    return `${text == undefined ? "" : text}`.normalize("NFD").replace(/[\u0300-\u036f'’.,()]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
};
// The searches typed, split at each ";": a list of words for each one that isn't blank.
const getSearchEntries = function (text) {
    return `${text == undefined ? "" : text}`.split(";").map(normalizeSearchText).filter(entry => entry !== "")
        .map(entry => entry.split(" "));
};
// Whether a name has every word of at least one of the searches, in any order.
const makeSearchMatcher = function (text) {
    let entries = getSearchEntries(text);
    return name => {
        let normalized = normalizeSearchText(name);
        return entries.some(words => words.every(word => normalized.includes(word)));
    };
};
const getItemPageKey = function (sub) {
    return `${sub.type.name}|${sub.key}`;
};
const getItemPage = function (pageKey) {
    return WuxGearSets.GetTypes().flatMap(type => WuxGearSets.GetSubCategories(type)).find(sub => getItemPageKey(sub) === pageKey);
};
// A search on one of its pages. pages: [{key, heading, title, matches (names), total}];
// index: the one to show; noun: what its matches are called.
const makeCatalogSearch = function (text, pages, index, noun, openNumber) {
    let page = pages[index];
    return { text: text, pages: pages, page: page, openNumber: openNumber,
        found: page == undefined ? `No names match "${text}"`
            : `${page.matches.length} of ${page.total} ${page.total === 1 ? noun[0] : noun[1]} match "${text}"` };
};
const getCatalogSearchFields = function () {
    let fields = ["open", "found", "more"];
    for (let i = 1; i <= CATALOG_SEARCH_LINES; i++) {
        fields.push(`name${i}`, `head${i}`, `count${i}`, `lit${i}`);
    }
    return fields.map(getCatalogSearchVariable);
};
// A search that took a while must not replace a page opened after it: every open takes a
// number (by character, as they can share these workers), and a search only shows while
// its own is the latest.
const catalogOpenCounts = {};
const takeCatalogOpenNumber = function () {
    let characterId = getActiveCharacterId();
    catalogOpenCounts[characterId] = (catalogOpenCounts[characterId] || 0) + 1;
    return { characterId: characterId, number: catalogOpenCounts[characterId] };
};
const isLatestCatalogOpen = function (open) {
    return catalogOpenCounts[open.characterId] === open.number;
};


// The shop page for a crafting project's missing parts, in the Gear and Food catalog. Its
// project (WuxCrafting.MakeShopProject) is kept in Popup_CraftShop's data slot until the
// popup closes or goes back to the project, so the tab stays while other tabs are open. Its
// other slots: "" the project's name, tab ("on" while a shop page shows, "off" while another
// one does, "0" without a project), _max ("on" while a shop page shows), page (the line open
// last), bar ("on" on the first page) with its text (found), still (what the cart leaves
// missing), and by sidebar line name<i> ("0" hides it), head<i>, part<i> and have<i> (the
// headings over it), count<i>, sub<i>, lit<i> and its button go<i>. In each row: part (which
// of the project's parts it is for), amount (on a card's Select button), chosen (what is in
// the cart for a part with several options) and pick<k> with pickto<k>, the buttons for its
// sub categories and the lines they open.
const getCraftShopVariable = function (suffix) {
    return WuxDef.GetVariable("Popup_CraftShop", suffix);
};
const CRAFT_SHOP_PAGE = "craftshop"; // Popup_CatalogSearch's page while a shop page is open.
const readShopProject = function (attrHandler) {
    try {
        let project = JSON.parse(attrHandler.parseString(getCraftShopVariable("data")));
        if (project != undefined && WuxCrafting.GetRecipe(project.i) != undefined) return project;
    } catch (e) { /* "0" or blank: no project */ }
    return undefined;
};
const getShopRowSuffixes = function () {
    return ["part", "amount", "chosen"].concat(Array.from({length: WuxCrafting.ShopChoices}, (empty, index) =>
        [`pick${index + 1}`, `pickto${index + 1}`]).flat());
};
const getShopFields = function () {
    return [undefined, "data", "tab", "page", "bar", "found", "still"]
        .concat(Array.from({length: WuxCrafting.ShopLines}, (empty, index) =>
            ["name", "head", "part", "have", "count", "sub", "lit"].map(slot => `${slot}${index + 1}`)).flat())
        .map(getCraftShopVariable);
};
const getShopShortText = function (part) {
    return part.short > 0 ? `Missing ${part.short}${part.unit}` : "You have enough";
};
// What a row shows of the cart: a card its amount, the line over several options what was chosen.
const getShopRowFields = function (shop, partIndex, name) {
    if (name === "") {
        let chosen = shop.parts[partIndex].names.length > 1 ? WuxCrafting.GetShopChosen(shop, partIndex) : [];
        return {chosen: chosen.length > 0 ? `Chosen: ${chosen.map(entry => `${entry.name} \u00d7 ${entry.count}`).join(", ")}` : "0"};
    }
    let pick = WuxCrafting.GetShopPick(shop, partIndex, name);
    return {amount: `${pick.count > 0 ? pick.count : Math.max(1, pick.missing)}`, count: pick.count};
};
// The cart changed: redraws the open shop page's rows and what is still missing.
const addShopCartMods = function (attributeHandler) {
    attributeHandler.addMod([getCraftShopVariable("data"), getCraftShopVariable(WuxDef._max)]);
    attributeHandler.getRepeatingSection("ItemPopupValues").addFieldNames(["Popup_ItemSelectName", "Popup_ItemSelectCount"]
        .map(name => WuxDef.GetVariable(name)).concat(getCraftShopVariable("part")));
};
const writeShopCart = function (attrHandler, cart) {
    let project = readShopProject(attrHandler);
    if (project == undefined) return;
    let shop = WuxCrafting.GetShop(project, InspectCart.counts(cart));
    attrHandler.addUpdate(getCraftShopVariable("still"), WuxCrafting.GetShopMissingText(shop));
    if (attrHandler.parseString(getCraftShopVariable(WuxDef._max)) !== "on") return;
    let repeater = attrHandler.getRepeatingSection("ItemPopupValues");
    repeater.ids.forEach(id => {
        let partIndex = parseInt(attrHandler.parseString(repeater.getFieldName(id, getCraftShopVariable("part")))) - 1;
        if (isNaN(partIndex) || shop.parts[partIndex] == undefined) return;
        let fields = getShopRowFields(shop, partIndex, attrHandler.parseString(repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectName"))));
        ["amount", "chosen"].filter(suffix => fields[suffix] != undefined).forEach(suffix =>
            attrHandler.addUpdate(repeater.getFieldName(id, getCraftShopVariable(suffix)), fields[suffix]));
        if (fields.count != undefined) {
            attrHandler.addUpdate(repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectCount")), `${fields.count}`);
            attrHandler.addUpdate(repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectIsOn")), fields.count > 0 ? "on" : "0");
        }
    });
};

class InspectCart {
    static read(attrHandler) {
        try {
            let cart = JSON.parse(attrHandler.parseString(WuxDef.GetVariable("Popup_Cart")));
            if (cart != undefined && Array.isArray(cart.e)) return cart;
        } catch (e) { /* "0" or blank: no cart */ }
        return { s: "", e: [] };
    }

    // The cart to start a catalog with: the open one when the popup is already
    // showing this same section (a tab or filter switch), otherwise an empty one.
    static resume(attrHandler, sectionName) {
        let cart = InspectCart.read(attrHandler);
        let popupOpen = attrHandler.parseString(WuxDef.GetVariable("Popup_PopupActive")) == "on";
        if (popupOpen && sectionName !== "" && cart.s === sectionName) {
            return cart;
        }
        return { s: sectionName, e: [] };
    }

    static write(attrHandler, cart) {
        attrHandler.addUpdate(WuxDef.GetVariable("Popup_Cart"), JSON.stringify(cart));
    }

    static clear(attrHandler) {
        attrHandler.addUpdate(WuxDef.GetVariable("Popup_Cart"), "0");
        InspectCart.writeLines(attrHandler, []);
    }

    static counts(cart) {
        let counts = new Map();
        cart.e.forEach(entry => counts.set(entry.n, entry.c));
        return counts;
    }

    // Sets an item entry's amount (0 removes it), keeping its place in the list.
    static setItemCount(cart, name, count, selectType, addTypes) {
        let index = cart.e.findIndex(entry => entry.n === name);
        if (count <= 0) {
            if (index >= 0) cart.e.splice(index, 1);
            return;
        }
        if (index >= 0) {
            cart.e[index].c = count;
        } else {
            cart.e.push({ n: name, c: count, t: selectType, a: addTypes });
        }
    }

    static itemTotal(cart) {
        let total = 0;
        cart.e.forEach(entry => {
            let { item, isGoods } = resolveCatalogItemForCost(entry.n);
            total += computeCatalogItemCost(item, isGoods, entry.c);
        });
        return total;
    }

    // The header total, Purchase's affordability and the Add button's enabled flag.
    static writeItemTotals(attrHandler, cart) {
        let total = InspectCart.itemTotal(cart);
        attrHandler.addUpdate(WuxDef.GetVariable("Title_InspectionItemCost"), `${total}`);
        let jin = attrHandler.parseInt(WuxDef.GetVariable("Jin"));
        attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectPurchaseAffordable"), (total > 0 && jin >= total) ? "on" : "0");
        attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectedList"), cart.e.length > 0 ? "on" : "0");
    }

    static itemLines(cart) {
        return cart.e.map(entry => {
            let { item, isGoods } = resolveCatalogItemForCost(entry.n);
            let name = entry.n.startsWith("Goods:") ? entry.n.slice(6) : entry.n;
            if (item == undefined) {
                return { name: name, amount: `${entry.c}`, details: "" };
            }
            let cost = computeCatalogItemCost(item, isGoods, entry.c);
            let kind = item.category != undefined && item.category !== "" ? `${item.group} (${item.category})` : item.group;
            let price = isGoods ? `${item.value} J per 5` : `${item.value} J each`;
            let details = `${kind} · ${price} · ${cost} J total`;
            if (item.description != undefined && item.description !== "") {
                details += `\n${item.description}`;
            }
            return { name: name, amount: `${entry.c}`, details: details };
        });
    }

    static techniqueLines(names) {
        return names.map(name => {
            let style = WuxStyleSets.Get(name);
            if (style != undefined) {
                return { name: style.title, amount: "0", details: WuxStyleSets.Describe(name) };
            }
            let technique = WuxTechs.Get(name);
            if (technique == undefined) {
                return { name: name, amount: "0", details: "" };
            }
            let parts = [technique.action, technique.skill].filter(part => part != undefined && part !== "");
            let details = parts.join(" · ");
            let text = technique.description != undefined && technique.description !== "" ? technique.description : technique.flavorText;
            if (text != undefined && text !== "") {
                details += (details !== "" ? "\n" : "") + text;
            }
            return { name: name, amount: "0", details: details };
        });
    }

    // Draws the sidebar's lines (only the ones that changed are written, since the
    // handler skips unchanged values where diffMainUpdate is on).
    static writeLines(attrHandler, lines) {
        for (let i = 1; i <= INSPECT_CART_SLOTS; i++) {
            let line = lines[i - 1];
            attrHandler.addUpdate(WuxDef.GetVariable("Popup_CartSlot", `${i}`), line ? line.name : "0");
            // The amount, which also shows the line's - and + ("0" hides them: a technique).
            attrHandler.addUpdate(WuxDef.GetVariable("Popup_CartSlot", `${i}${WuxDef._max}`), line ? line.amount : "0");
            // The same amount in the box the player types in (typeCartEntry). It has a field of
            // its own: Roll20 doesn't report what was typed into a _max one.
            attrHandler.addUpdate(WuxDef.GetVariable("Popup_CartStep", `Set${i}`), line ? line.amount : "0");
            attrHandler.addUpdate(WuxDef.GetVariable("Popup_CartSlot", `${i}${WuxDef._info}`), line ? line.details : "");
        }
        attrHandler.addUpdate(WuxDef.GetVariable("Popup_Cart", WuxDef._max), lines.length > 0 ? `${lines.length}` : "0");
        let extra = lines.length - INSPECT_CART_SLOTS;
        attrHandler.addUpdate(WuxDef.GetVariable("Popup_Cart", WuxDef._info), extra > 0 ? `+${extra} more` : "0");
    }

    static writeItemCart(attrHandler, cart) {
        InspectCart.write(attrHandler, cart);
        InspectCart.writeItemTotals(attrHandler, cart);
        InspectCart.writeLines(attrHandler, InspectCart.itemLines(cart));
    }

    static parseSelectedNames(raw) {
        return raw.split(";").map(s => s.trim()).filter(s => s !== "" && s !== "0");
    }
}

const getTechHeader = function (affinity) {
    if (affinity === "") return "0";
    let parts = affinity.split(";").map(s => s.trim()).filter(s => s !== "");
    if (parts.length === 0) return "0";
    let list;
    if (parts.length === 1) {
        list = parts[0];
    } else if (parts.length === 2) {
        list = `${parts[0]} or ${parts[1]}`;
    } else {
        list = `${parts.slice(0, -1).join(", ")}, or ${parts[parts.length - 1]}`;
    }
    return `Requires ${list} affinity`;
};

class ItemListInventoryItemHandler extends InspectionInventoryItemHandler {
    constructor(items) {
        super();
        // Caches the already-constructed item objects the caller passed in (see
        // itemCache, performItemFilterInspection) so ItemInspectPopupAttributeHandler.
        // setInventoryItemData doesn't call WuxItems.Get()/WuxGoods.Get() a second
        // time for the same name - WuxItems.Get never caches (WJS-TechDef.js), so
        // every call reconstructs a full item, including its own embedded
        // TechniqueData, from scratch.
        this.itemCache = new Map();
        for (let item of items) {
            if (item == undefined) continue;
            this.itemCache.set(item.name, item);
            this.addItem(new InspectionInventoryItem(item.name, item.name, false, "", 0, []));
        }
    }
}

class InspectPopupAttributeHandler extends BasePopupAttributeHandler {
    // repeaterId defaults to the shared "ItemPopupValues" (every popup type except
    // the technique catalog) - TechniqueInspectPopupAttributeHandler overrides this
    // to "TechPopupValues", its own dedicated repeater carrying only technique
    // fields, so its rows never need defensive item-field clearing.
    constructor(attrHandler, repeaterId) {
        super(attrHandler);
        this.repeater = attrHandler.getRepeatingSection(repeaterId ?? "ItemPopupValues");
        this.titleDefinitionName = "";
        this.itemDataAttributeHandler = new ItemDataAttributeHandler(this.attrHandler, "Popup");
        this.techniqueAttributeHandler = new TechniqueDataAttributeHandler(this.attrHandler, "Popup");
    }

    // Everything show() writes except the reveal (Popup_InspectPopupActive). Every
    // catalog now reveals in the same write as its rows, so only show() calls it.
    showWithoutReveal(inventoryTitle, inventoryItems, addType) {
        super.show(this.titleDefinitionName);
        this.resetInspectionVariables();
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_ManualActive"), "0");

        this.setPopupType(this.titleDefinitionName);
        this.setCatalogTabs(inventoryTitle);
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectGroup"), inventoryTitle);
        // Computed from the raw addType param (available synchronously here) rather
        // than read back from Popup_InspectShowAdd - a plain WuxDef.GetAttribute
        // reference to that global field wouldn't resolve correctly from inside a
        // repeating section's HTML anyway (Roll20 silently rescopes any field name
        // referenced inside a <fieldset class="repeating_x"> to a per-row attribute,
        // even ones meant to be global), so subclasses needing per-row "can this be
        // added" gating (see TechniqueInspectPopupAttributeHandler) read this instead.
        this.canSelectForAdd = Array.isArray(addType) && addType.length > 0;
        this.initializePopup();
        this.iterateAndSetItems(inventoryItems);
        this.setAddType(addType);
        this.applyCart();
    }
    // Writes the cart's state once the rows are in (the item and technique
    // catalogs override it; other popups have no cart).
    applyCart() {}

    // The technique catalogs' cart (style and perk). keptSelection: the names still
    // selected when this open is a filter switch inside the same open popup
    // (InspectionPopup.openTechniqueCatalog), else undefined (a fresh start).
    isKeptSelection(name) {
        return this.keptSelection != undefined && this.keptSelection.includes(name);
    }
    writeTechniqueCart(selectedNames, singularAddType, pluralAddType) {
        let section = this.cartSection != undefined ? this.cartSection : InspectCart.read(this.attrHandler).s;
        InspectCart.write(this.attrHandler, { s: section, e: [] });
        InspectCart.writeLines(this.attrHandler, InspectCart.techniqueLines(selectedNames));
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectedList"), selectedNames.length > 0 ? selectedNames.join(";") : "0");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType"), selectedNames.length > 1 ? pluralAddType : singularAddType);
    }
    show(inventoryTitle, inventoryItems, addType) {
        this.showWithoutReveal(inventoryTitle, inventoryItems, addType);
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectPopupActive"), "on");
    }
    hide() {
        super.hide();
        this.resetInspectionVariables();
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectPopupActive"), "0");
        InspectCart.clear(this.attrHandler);
        this.closeShop();
    }
    closeShop() {
        this.attrHandler.addUpdate(getCraftShopVariable("data"), "0");
        this.attrHandler.addUpdate(getCraftShopVariable("tab"), "0");
    }
    resetInspectionVariables() {
        clearSelectionTrainingCost(this.attrHandler);
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType"), "");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", WuxDef._max), "0");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "2"), "0");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "3"), "0");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "4"), "0");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "JobView"), "0");
        // Only the crafting catalog turns it on (CraftingInspectPopupAttributeHandler).
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "CraftView"), "0");
        this.attrHandler.addUpdate(getCatalogSearchVariable("show"), "0");
        this.attrHandler.addUpdate(getCatalogSearchVariable(), "");
        this.attrHandler.addUpdate(getCatalogSearchVariable(WuxDef._max), "0");
        this.attrHandler.addUpdate(getCraftShopVariable(WuxDef._max), "0");
        this.attrHandler.addUpdate(getCraftShopVariable("bar"), "0");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectId"), "");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType"), "");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectShowAdd"), "0");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType", "2"), "");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectShowAdd", "2"), "0");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectPurchaseAffordable"), "0");
    };
    setPopupType(popupType) {
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType"), popupType);

        // Boolean piggybacks on this same field (max slot = TechPopupValues card
        // section, suffix "2" = ItemPopupValues card section) so the markup
        // (printAddButton/InspectionPopup.print, WuxGS-Base.js) can gate the tech/item
        // catalog switch with the plain, already-proven WuxSheetMain.HiddenField
        // toggle (every other element in this popup's header already uses it)
        // instead of a multi-value CSS attribute-selector match against the raw
        // title string. repeatingCatalogItemSection (WuxGS-Base.js) is the ONLY
        // place ItemPopupValues ever renders, and every popup type except the
        // technique/style catalog AND the Perk Technique catalog (which also
        // renders TechPopupValues cards - PerkTechniqueInspectPopupAttributeHandler,
        // this file) shares that same repeater (ItemInspectPopupAttributeHandler
        // and its subclasses - Consumables/Gear/Goods/GoodsForGear/Foods/Ings) - an
        // exact match against "Popup_ItemInspectionName" only left every one of
        // those other types with suffix "2" stuck at "0", hiding the whole item
        // section and leaving their popups blank. Suffix "2" is "on" for anything
        // that isn't a TechPopupValues-based catalog instead, so it stays correct
        // as new popup types are added.
        let isTechniqueCatalog = popupType === "Popup_TechniqueInspectionName";
        let isPerkCatalog = popupType === "Popup_PerkInspectionName";
        let usesTechCardSection = isTechniqueCatalog || isPerkCatalog;
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", WuxDef._max),
            usesTechCardSection ? "on" : "0");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "2"),
            usesTechCardSection ? "0" : "on");

        // Suffix "3" singles out the Perk Technique popup specifically (not "is
        // this the one exception among several shared types" like suffix "2"
        // above), so printAddButton (WuxGS-Base.js) can show Perk Points there
        // without also showing it for Goods/Gear/etc.
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "3"),
            isPerkCatalog ? "on" : "0");

        // Suffix "4" singles out the plain technique/style catalog specifically,
        // now that suffix "_max" above also covers the Perk catalog - Style Points
        // (printAddButton, WuxGS-Base.js) still needs to show only for the actual
        // style-point-spending catalog, not the perk-point-spending one.
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "4"),
            isTechniqueCatalog ? "on" : "0");
    }
    // The catalog's header tabs (InspectionPopup.printCatalogTabs, WuxGS-Base.js).
    // Gear page catalogs: one opened on a category is titled with its name, which
    // picks the section's tab row and the lit tab. The style catalog: the base-group
    // row always shows, and the pressed filter (pendingStyleCatalogTab) lights its
    // group and tab and shows that group's row. Any other popup shows no tabs.
    setCatalogTabs(inventoryTitle) {
        // A search or a project's shop keeps the section's tabs, but only its own is lit.
        let hasOwnTab = this.search != undefined || this.shop != undefined;
        for (let sectionName in CATALOG_TAB_SECTIONS) {
            let sectionOpen = false;
            CATALOG_TAB_SECTIONS[sectionName].forEach(group => {
                let groupOpen = false;
                WuxDef.Filter([new DatabaseFilterData("group", group)]).forEach(type => {
                    let isOpen = type.getTitle() === inventoryTitle;
                    if (isOpen) groupOpen = true;
                    this.attrHandler.addUpdate(type.getVariable(WuxDef._max), isOpen && !hasOwnTab ? "on" : "0");
                });
                let groupTab = WuxGearSets.GetGroupTab(group);
                if (groupTab != undefined) {
                    this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", `Tab${groupTab.key}`),
                        groupOpen && !hasOwnTab ? "on" : "0");
                }
                sectionOpen = sectionOpen || groupOpen;
            });
            // A section's popup holds several catalogs: one name for all of them.
            if (sectionOpen) {
                this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PopupName"), WuxDef.GetTitle("Popup_ItemInspectionName"));
            }
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", `Tab${sectionName}`), sectionOpen ? "on" : "0");
        }

        // The item view (itemView, performCatalogFilterInspection): the open category's
        // sub categories down the left with the open one lit, and its header.
        let itemView = this.itemView;
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "ItemView"), itemView != undefined ? "on" : "0");
        if (itemView != undefined) {
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "ItemViewTitle"), itemView.title);
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "ItemViewGroup"),
                WuxGearSets.GetTabTitle(itemView.type));
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "ItemViewCount"), `${itemView.itemNames.length}`);
            // Every category of the same type group: one shared tab lists them all together.
            WuxDef.Filter([new DatabaseFilterData("group", itemView.type.group)]).forEach(type =>
                WuxGearSets.GetSubCategories(type).forEach(sub => this.attrHandler.addUpdate(type.getVariable(WuxGearSets.GetLitSlot(sub)),
                    type.name === itemView.type.name && sub.key === itemView.key ? "on" : "0")));
            this.writeCatalogSearch("Items", getItemPageKey(itemView));
        }
        if (this.shop != undefined) {
            this.writeShop(this.shop);
        } else {
            this.attrHandler.addUpdate(getCraftShopVariable("tab"), this.hasShop ? "off" : "0");
        }

        // The Perk catalog's tabs: the open one is the one titled as the catalog.
        let isPerkCatalog = this.titleDefinitionName === "Popup_PerkInspectionName";
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "TabPerk"), isPerkCatalog ? "on" : "0");
        getPerkCatalogTabs().forEach(tab => this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkTab", `${tab.key}lit`),
            isPerkCatalog && tab.title === inventoryTitle ? "on" : "0"));
        // The perk view (perkView, performAllPerkTechniqueInspection): its head, and
        // its list: every perk's lit (open) and own (taken) flag.
        let perkView = isPerkCatalog ? this.perkView : undefined;
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "PerkView"), perkView != undefined ? "on" : "0");
        if (perkView != undefined) {
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView"), perkView.name);
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView", WuxDef._max), perkView.name);
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView", "state"), perkView.state);
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView", "cost"), perkView.cost);
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView", "group"), perkView.group);
            getPerkCatalogTabs().forEach(tab => tab.perks.forEach(name => {
                let key = getPerkViewKey(name);
                let owned = name === SKILL_POINTS_PERK ? perkView.ownedRanks > 0 : perkView.owned.has(name);
                this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView", `lit_${key}`), name === perkView.name ? "on" : "0");
                this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView", `own_${key}`), owned ? "on" : "0");
            }));
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView", WuxDef._info), `${perkView.count}`);
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView", "desc"), perkView.desc);
            // kind: "ranked" (Skill Points: Add a rank), "none" (grants no techniques)
            // or "0" (grants techniques); hasdesc: whether it has a description.
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView", "kind"),
                perkView.name === SKILL_POINTS_PERK ? "ranked" : perkView.count === 0 ? "none" : "0");
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView", "hasdesc"), perkView.desc.trim() !== "" ? "on" : "0");
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView", "lock"), perkView.lock);
            // The skill it needs, and whether the lock note's Take button shows: only
            // while that skill is all that's missing.
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView", "skill"), perkView.skill);
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView", "takeshow"), perkView.canTakeSkill ? "on" : "0");
        } else {
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView"), "0");
        }

        // A narrow popup's dropdowns (printDropToggle, WuxGS-Base.js) close on every open.
        ["droptabs", "dropgroups", "dropfilters", "dropskills", "droplist"].forEach(suffix =>
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", suffix), "0"));

        let isStyleCatalog = this.titleDefinitionName === "Popup_TechniqueInspectionName";
        let pressed = isStyleCatalog ? pendingStyleCatalogTab : undefined;
        pendingStyleCatalogTab = undefined;

        // The job view's job (pendingJobCatalogTab).
        let openJob = isStyleCatalog ? pendingJobCatalogTab : undefined;
        pendingJobCatalogTab = undefined;
        // The job view (jobView, set by TechniqueInspectionPopup.open): the job list
        // on the left with the open job lit (its _tab), the job's header, and the
        // jobs sidebar with Job Points in place of Style Points (suffix "4").
        let isJobCatalog = openJob != undefined;
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "NoCart"), "0");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "JobView"), isJobCatalog ? "on" : "0");
        if (isJobCatalog) {
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PopupName"), "Job Inspection");
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "4"), "0");
            getJobDefinitions().forEach(jobDef => {
                this.attrHandler.addUpdate(jobDef.getVariable(WuxDef._tab), jobDef.getTitle() === openJob ? "on" : "0");
            });
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_JobView"), openJob);
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_JobView", WuxDef._max), openJob);
        }
        // The style view (styleView, set by TechniqueInspectionPopup.open) swaps the
        // style-group tabs for skill tabs and adds the style list and header.
        let styleView = isStyleCatalog && !isJobCatalog ? this.styleView : undefined;
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "TabStyle"), isStyleCatalog && !isJobCatalog && styleView == undefined ? "on" : "0");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "StyleView"), styleView != undefined ? "on" : "0");
        if (styleView != undefined) {
            this.writeStyleViewHeader(styleView);
            this.writeCatalogSearch("Styles", `${styleView.key}|${styleView.skillTitle}`);
        }
        this.attrHandler.addUpdate(WuxDef.GetVariable("Forme_RecommendedStyles", WuxDef._max), pressed === "Recommended" ? "on" : "0");
        let baseGroups = WuxDef.Filter([new DatabaseFilterData("group", "TechAutoFilter"), new DatabaseFilterData("subGroup", "BaseGroup")]);
        baseGroups.forEach(baseDef => {
            let groupOpen = false;
            WuxDef.Filter([new DatabaseFilterData("group", "TechAutoFilter"), new DatabaseFilterData("subGroup", baseDef.getTitle())]).forEach(filterDef => {
                let isOpen = filterDef.getVariable() === pressed;
                if (isOpen) groupOpen = true;
                this.attrHandler.addUpdate(filterDef.getVariable(WuxDef._max), isOpen ? "on" : "0");
            });
            this.attrHandler.addUpdate(baseDef.getVariable(WuxDef._max), groupOpen ? "on" : "0");
        });
    }
    // Shows the search box with, while searching, the sidebar's lines and the one over the
    // cards (search, makeCatalogSearch). pageKey: the page open now, which a search goes back to.
    writeCatalogSearch(boxName, pageKey) {
        let search = this.search;
        let write = (suffix, value) => this.attrHandler.addUpdate(getCatalogSearchVariable(suffix), value);
        write("show", boxName);
        if (search == undefined) {
            write("page", pageKey);
            return;
        }
        write(undefined, search.text);
        write(WuxDef._max, "on");
        write("open", search.page != undefined ? search.page.key : "0");
        write("found", search.found);
        for (let i = 1; i <= CATALOG_SEARCH_LINES; i++) {
            let page = search.pages[i - 1];
            let before = search.pages[i - 2];
            write(`name${i}`, page != undefined ? page.title : "0");
            write(`head${i}`, page != undefined && (before == undefined || before.heading !== page.heading) ? page.heading : "0");
            write(`count${i}`, page != undefined ? `${page.matches.length}` : "0");
            write(`lit${i}`, page != undefined && page === search.page ? "on" : "0");
        }
        let extra = search.pages.length - CATALOG_SEARCH_LINES;
        write("more", extra > 0 ? `+${extra} more` : "0");
    }
    // The open shop page (shop, makeCraftShop): its tab, its sidebar and the line over its cards.
    writeShop(shop) {
        let write = (suffix, value) => this.attrHandler.addUpdate(getCraftShopVariable(suffix), value);
        this.writeCatalogSearch("Items", CRAFT_SHOP_PAGE);
        write("data", JSON.stringify(shop.project));
        write(undefined, shop.title);
        write("tab", "on");
        write(WuxDef._max, "on");
        write("page", `${shop.index + 1}`);
        write("bar", shop.index === 0 && shop.missingCount > 0 ? "on" : "0");
        write("found", shop.found);
        write("still", shop.still);
        for (let i = 1; i <= WuxCrafting.ShopLines; i++) {
            let line = shop.lines[i - 1];
            let part = line != undefined ? shop.parts[line.part] : undefined;
            let have = part == undefined ? "" : `${part.short > 0 ? "" : "\u2713 "}${part.have} / ${part.need}${part.unit}`;
            write(`name${i}`, line != undefined ? line.title : "0");
            write(`head${i}`, line != undefined && line.heading != undefined ? line.heading : "0");
            write(`part${i}`, line != undefined && line.partHead ? part.label : "0");
            write(`have${i}`, line != undefined && line.partHead ? have : " ");
            write(`count${i}`, line == undefined ? " " : part == undefined ? `${shop.missingCount}` : line.sub != undefined ? `${line.names.length}` : have);
            write(`sub${i}`, line != undefined && line.sub != undefined ? "on" : "0");
            write(`lit${i}`, i === shop.index + 1 ? "on" : "0");
        }
    }
    // The style view's skill tabs (the open one lit) and its header: the style's
    // key, title, skills and technique count, and what to take to learn it.
    writeStyleViewHeader(styleView) {
        let style = WuxStyleSets.Get(styleView.key);
        let cards = WuxStyleSets.GetStyleSkillDefinitions().map(definition => ({definition: definition, title: definition.getTitle()}))
            .concat([{definition: WuxDef.Get("Forme_GeneralStyles"), title: WuxStyleSets.General}]);
        cards.forEach(card => this.attrHandler.addUpdate(card.definition.getVariable("_styletab"),
            card.title === styleView.skillTitle && this.search == undefined ? "on" : "0"));
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_StyleView", "learnedtab"), styleView.skillTitle === WuxStyleSets.Learned && this.search == undefined ? "on" : "0");
        let count = WuxStyleSets.GetAllTechniques(styleView.key).length;
        let skillsText = styleView.skills.length > 0 ? styleView.skills.join(", ") : WuxDef.GetTitle("Forme_GeneralStyles");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_StyleView"), styleView.key);
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_StyleView", WuxDef._max), style != undefined ? style.title : styleView.key);
        // The header's facts (printStyleViewHead): category, skills and technique count.
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_StyleView", "category"), style != undefined ? style.category.replace(/ Styles$/, "") : " ");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_StyleView", "skills"), skillsText);
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_StyleView", "desc"), style != undefined && style.description !== "" ? style.description : " ");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_StyleView", WuxDef._info), `${count}`);
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_StyleView", "skill"), styleView.skillTitle);
        // A locked style's Take buttons (printStyleViewHead, WuxGS-Base.js): one per skill it can use.
        WuxStyleSets.GetStyleSkillDefinitions().forEach(definition => this.attrHandler.addUpdate(definition.getVariable("_styletakeshow"),
            !styleView.canLearn && styleView.skills.includes(definition.getTitle()) ? "on" : "0"));
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_StyleView", "lock"),
            styleView.canLearn ? "0" : `Take ${styleView.skills.length > 1
                ? `${styleView.skills.slice(0, -1).join(", ")} or ${styleView.skills[styleView.skills.length - 1]}`
                : styleView.skills.join("")} to learn this style.`);
    }
    setAddType(addTypes) {
        clearSelectionTrainingCost(this.attrHandler);
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectShowAdd"), "0");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType"), "");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectShowAdd", "2"), "0");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType", "2"), "");

        if (!Array.isArray(addTypes) || addTypes.length === 0) return;
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectShowAdd"), "on");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType"), addTypes[0]);

        if (addTypes.length > 1) {
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectShowAdd", "2"), "on");
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType", "2"), addTypes[1]);
        }
    }

    initializePopup(attrHandler) {}

    hideTechnique(index) {
        this.techniqueAttributeHandler.setBaseSuffix(index);
        this.techniqueAttributeHandler.setVisibilityAttribute(false);
        this.attrHandler.addRepeatingSectionRowUpdate(
            this.techniqueAttributeHandler.repeater?.definitionId,
            this.techniqueAttributeHandler.getVariable("TechHeader"),
            "0"
        );
    }

    iterateAndSetItems(itemData) {
        if (itemData.length === 0) {
            this.repeater.ids.forEach(id => this.setInventoryItemVisibility(id, false));
            this.onNoItems();
            return;
        }
        let setSelectedItem = false;
        let iterator = 0;
        while (iterator < this.repeater.ids.length) {
            let id = this.repeater.ids[iterator];
            if (iterator < itemData.length) {
                let item = itemData[iterator];
                this.setInventoryItemData(id, item);
                if (!setSelectedItem && !item.isTitle) {
                    this.setSelectedItem(id, item.name);
                    setSelectedItem = true;
                }
            }
            else {
                this.setInventoryItemVisibility(id, false);
            }
            iterator++;
        }
        while (iterator < itemData.length) {
            let id = this.repeater.generateRowId();
            let item = itemData[iterator];
            this.setInventoryItemData(id, item);
            if (!setSelectedItem && !item.isTitle) {
                this.setSelectedItem(id, item.name);
                setSelectedItem = true;
            }
            iterator++;
        }
    }
    onNoItems() {
        let id = this.repeater.ids.length > 0 ? this.repeater.ids[0] : this.repeater.generateRowId();
        this.setInventoryItemData(id, makeCatalogDivider("No items available", "Nothing to show", " ", "0"));
    }

    // A divider row's title, kicker, note and kicker colour (makeCatalogDivider).
    // A divider built without them shows just its title. Blank text is written as a
    // space, so a span never takes Roll20's blank-value default.
    writeCatalogDivider(id, itemData) {
        let field = suffix => this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectDisplay", suffix));
        this.attrHandler.addUpdate(field(), itemData.display);
        this.attrHandler.addUpdate(field(WuxDef._max), itemData.kicker || " ");
        this.attrHandler.addUpdate(field(WuxDef._info), itemData.note || " ");
        this.attrHandler.addUpdate(field("Status"), itemData.status || "none");
    }

    // A technique card's requirements, above its Select button: green when the
    // player meets them ("met"), red when not ("locked"), hidden without any; and a
    // perk technique what it costs (printCatalogSelectSection, WuxGS-Base.js). The
    // cost goes in the _info slot a divider row uses for its note, so it's always
    // written: "0" hides it.
    writeCatalogLock(id, itemData) {
        let field = suffix => this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectDisplay", suffix));
        this.attrHandler.addUpdate(field(), itemData.lock || "0");
        this.attrHandler.addUpdate(field("Status"), itemData.lock ? (itemData.lockStatus || "locked") : "0");
        this.attrHandler.addUpdate(field(WuxDef._info), itemData.cost || "0");
    }

    // The divider and lock fields, for the catalogs' getCatalogRowFieldNames.
    static getCatalogDividerFieldNames() {
        return [undefined, WuxDef._max, WuxDef._info, "Status"].map(suffix => WuxDef.GetVariable("Popup_ItemSelectDisplay", suffix));
    }
    setInventoryItemVisibility(id, isVisible) {
        let itemSelectVisibleAttr = WuxDef.GetVariable("Popup_ItemSelectVisible");
        this.attrHandler.addUpdate(this.repeater.getFieldName(id, itemSelectVisibleAttr), isVisible ? "on" : "0");

    }
    setInventoryItemData(id, itemData) {
        let itemSelectTypeAttr = WuxDef.GetVariable("Popup_ItemSelectType");
        let itemSelectDisplayAttr = WuxDef.GetVariable("Popup_ItemSelectDisplay");
        let itemSelectNameAttr = WuxDef.GetVariable("Popup_ItemSelectName");
        let itemSelectOnAttr = WuxDef.GetVariable("Popup_ItemSelectIsOn");

        this.setInventoryItemVisibility(id, true);
        this.attrHandler.addUpdate(this.repeater.getFieldName(id, itemSelectTypeAttr), itemData.isTitle ? "0" : "on");
        this.attrHandler.addUpdate(this.repeater.getFieldName(id, itemSelectDisplayAttr), itemData.display);
        this.attrHandler.addUpdate(this.repeater.getFieldName(id, itemSelectNameAttr), itemData.name);
        this.attrHandler.addUpdate(this.repeater.getFieldName(id, itemSelectOnAttr), "0");
        if (!itemData.isTitle) {
            this.setInventoryItemAffinityIcons(id, itemData.iconAffinities);
        }
    }
    setInventoryItemAffinityIcons(id, iconAffinities) {
        const branchToElement = {
            "Corrosion": "Wood",
            "Light":     "Fire",
            "Shadow":    "Earth",
            "Blood":     "Metal",
            "Time":      "Water"
        };
        const normalizedAffinities = iconAffinities.map(a => branchToElement[a] ?? a);
        const affinityFields = {
            "Neutral": WuxDef.GetVariable("Popup_ItemSelectDisplayNeutral"),
            "Wood":    WuxDef.GetVariable("Popup_ItemSelectDisplayWood"),
            "Fire":    WuxDef.GetVariable("Popup_ItemSelectDisplayFire"),
            "Earth":   WuxDef.GetVariable("Popup_ItemSelectDisplayEarth"),
            "Metal":   WuxDef.GetVariable("Popup_ItemSelectDisplayMetal"),
            "Water":   WuxDef.GetVariable("Popup_ItemSelectDisplayWater")
        };
        for (let affinity in affinityFields) {
            let value = normalizedAffinities.includes(affinity) ? "0" : "on";
            this.attrHandler.addUpdate(this.repeater.getFieldName(id, affinityFields[affinity]), value);
        }
    }

    setSelectedItem(selectedItemId, itemName) {
        this.clearLastSelectedItem(selectedItemId);
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectId"), selectedItemId);
        this.attrHandler.addUpdate(this.repeater.getFieldName(selectedItemId, WuxDef.GetVariable("Popup_ItemSelectIsOn")), "on");
        this.setSelectedItemData(itemName);
    }
    clearLastSelectedItem() {
        let currentId = this.attrHandler.parseString(WuxDef.GetVariable("Popup_InspectSelectId"));
        if (currentId != "") {
            this.attrHandler.addUpdate(this.repeater.getFieldName(currentId, WuxDef.GetVariable("Popup_ItemSelectIsOn")), "0");
        }
    }
    setSelectedItemData(selectedItemName) {}
}
class TechniqueInspectPopupAttributeHandler extends InspectPopupAttributeHandler {
    // Uses its own dedicated "TechPopupValues" repeater (not the shared
    // "ItemPopupValues" every other popup type uses) - a technique-only catalog
    // row never needs item fields at all, so there's nothing to defensively clear
    // between populations (see setInventoryItemData/setInventoryItemVisibility
    // below, which used to also clear an item attribute handler on every row).
    constructor(attributeHandler) {
        super(attributeHandler, "TechPopupValues");
        this.titleDefinitionName = "Popup_TechniqueInspectionName";

        // Catalog rows carry full technique data directly (baseDefinitionName
        // "Action", matching the catalog card display in WuxGS-Base.js) - separate
        // from the inherited "Popup"-based techniqueAttributeHandler above, which
        // backs the old single-preview-slot fields (no longer rendered - see
        // setSelectedItemData below).
        this.catalogTechniqueAttributeHandler = new TechniqueDataAttributeHandler(this.attrHandler, "Action");
        this.catalogTechniqueAttributeHandler.setRepeaterData(this.repeater);
    }

    // Every field a technique or perk catalog row (TechPopupValues) can be written
    // (setInventoryItemData/setInventoryItemVisibility here and in
    // PerkTechniqueInspectPopupAttributeHandler), so InspectionPopup.openTechniqueCatalog
    // can read their current values and write only what changed. A field missing
    // here is still written, just never skipped.
    static getCatalogRowFieldNames() {
        let names = new Set(["Popup_ItemSelectVisible", "Popup_ItemSelectName", "Popup_ItemSelectIsOn"]
            .map(name => WuxDef.GetVariable(name)).concat(InspectPopupAttributeHandler.getCatalogDividerFieldNames()));
        let capture = {
            addUpdate(attribute) { names.add(attribute); },
            addRepeatingSectionRowUpdate(definitionId, attribute) { names.add(attribute); }
        };
        let techniqueFields = new TechniqueDataAttributeHandler(capture, "Action");
        techniqueFields.setHeaderInfo("", "");
        techniqueFields.setTechniqueRequirement(false);
        techniqueFields.setVisibilityAttribute(false);
        return [...names];
    }

    initializePopup() {
        super.initializePopup();
        this.itemDataAttributeHandler.clearItemInfo();

        // Nothing is selected by default (see setSelectedItem below) - the style
        // adding system starts from a clean slate every time the popup opens,
        // rather than the old single-preview flow's "auto-select the first item."
        // setAddType (base class, called after this from show()) already resets
        // Popup_InspectAddType to the singular "Add Style" from the addType param.
        // A filter switch inside the open popup keeps the selection and the snapshot
        // it was priced from (keptSelection, set by openTechniqueCatalog).
        if (this.keptSelection != undefined) return;
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectedList"), "0");

        // Snapshot of the build-stats draft as it stands right now, before any
        // selections in this popup session - toggleSelectedItem builds its live
        // points preview on top of THIS instead of attrBuildFinal, since final is
        // only ever updated by the Advancement tab's commit flow and can be
        // stale relative to draft-only changes made elsewhere (e.g. deleting a
        // style, Worker-Styles.js's deleteListStyle, only ever touches draft).
        // Rebuilding the preview from a stale final would silently undo any such
        // pending change the moment this popup's selection buttons are used.
        let worker = new WuxStyleWorkerBuild();
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectDraftSnapshot"),
            this.attrHandler.parseString(worker.attrBuildDraft));
    }

    setInventoryItemData(id, itemData) {
        this.setInventoryItemVisibility(id, true);
        this.catalogTechniqueAttributeHandler.setId(id);

        // Reset every row's selected state on population (base class's original
        // setInventoryItemData did this too) - a row reused from a previous
        // population could otherwise carry over a stale "on" from whatever was
        // selected last time, and the catalog card's selected-state styling
        // (WCSS-Specialized.css) reads this field directly. A technique still in
        // the cart from before a filter switch shows as selected.
        this.attrHandler.addUpdate(this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectIsOn")),
            !itemData.isTitle && this.isKeptSelection(itemData.name) ? "on" : "0");

        let selectNameField = this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectName"));
        if (itemData.isTitle) {
            this.catalogTechniqueAttributeHandler.setHeaderInfo(itemData.display, itemData.display);
            this.writeCatalogDivider(id, itemData);
            this.attrHandler.addUpdate(selectNameField, "");
            return;
        }
        this.writeCatalogLock(id, itemData);

        let technique = WuxTechs.Get(itemData.name);
        if (technique == undefined) {
            this.catalogTechniqueAttributeHandler.clearTechniqueInfo();
            this.catalogTechniqueAttributeHandler.setVisibilityAttribute(false);
            this.attrHandler.addUpdate(selectNameField, "");
            return;
        }
        this.catalogTechniqueAttributeHandler.setTechniqueCatalogInfo(technique,
            this.canSelectForAdd);
        // Selecting this row still goes through the existing shared select/add
        // mechanism (InspectionPopup.selectItem/addItem, below), which looks
        // the item up by this field regardless of popup type.
        this.attrHandler.addUpdate(selectNameField, itemData.name);
    }

    // Hides/shows the actual catalog card, not just the old select-list flag
    // above (setInventoryItemVisibility, InspectPopupAttributeHandler) - the
    // catalog gates each row on TechActionType's max slot instead (see
    // TechniqueDataAttributeHandler.setVisibilityAttribute, WJS-Service.js, and
    // repeatingCatalogTechSection, WuxGS-Base.js).
    setInventoryItemVisibility(id, isVisible) {
        super.setInventoryItemVisibility(id, isVisible);
        this.catalogTechniqueAttributeHandler.setId(id);
        this.catalogTechniqueAttributeHandler.setVisibilityAttribute(isVisible);
        if (!isVisible) {
            this.catalogTechniqueAttributeHandler.clearTechniqueInfo();
            this.attrHandler.addUpdate(this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectName")), "");
            this.attrHandler.addUpdate(this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectIsOn")), "0");
        }
    }

    // Catalog cards already show every technique's full stats up front - there's
    // nothing left to populate on select. Selecting just marks which row Add
    // will use (handled by the inherited setSelectedItem, InspectPopupAttributeHandler).
    setSelectedItemData(selectedItemName) {}

    // The base class's setSelectedItem is a single-select toggle (exclusively
    // selects one row, clearing whatever was selected before) - the style adding
    // system supports selecting multiple techniques at once instead, via
    // toggleSelectedItem below (called from TechniqueInspectionPopup.selectItem,
    // which overrides the base class's own selectItem for the same reason). This
    // override also means iterateAndSetItems' "auto-select the first item"
    // behavior becomes a no-op, since it calls this same method - nothing is
    // selected by default when the popup opens.
    setSelectedItem(selectedItemId, itemName) {}

    // The selection is whole styles (their keys, WuxStyleSets), so a card shows as
    // selected when its technique's style is in the cart.
    isKeptSelection(name) {
        if (this.keptSelection == undefined) return false;
        let styleKey = WuxStyleSets.ResolveKey(name);
        return styleKey != undefined && this.keptSelection.includes(styleKey);
    }

    // Selecting a card selects (or clears) the whole style its technique belongs
    // to. itemName is a technique name (a card's Select) or a style key (the
    // Selected sidebar's remove); currentListRaw is Popup_InspectSelectedList
    // before this click; learnedStyleKeys the styles already learned; rowNames
    // every catalog row ({id, name}), so all of the style's cards light up or
    // clear together. All of these are fetched by TechniqueInspectionPopup.
    toggleSelectedItem(selectedItemId, itemName, currentListRaw, learnedStyleKeys, rowNames) {
        let styleKey = WuxStyleSets.ResolveKey(itemName);
        if (styleKey == undefined) {
            Debug.Log(`No style found for ${itemName}`);
            return;
        }
        // The list holds styles to learn (their keys) and learned styles to forget
        // ("-" then the key); both apply on Add (TechniqueInspectionPopup.addItem).
        let entries = InspectCart.parseSelectedNames(currentListRaw)
            .filter(entry => WuxStyleSets.IsStyleKey(entry.replace(/^-/, "")));
        let forgetEntry = `-${styleKey}`;
        if (learnedStyleKeys.has(styleKey)) {
            let previousEntries = entries;
            entries = entries.includes(forgetEntry) ? entries.filter(entry => entry !== forgetEntry) : entries.concat([forgetEntry]);
            if (this.refuseStyleSelection(previousEntries, entries, learnedStyleKeys)) return;
            this.writeStyleSelection(entries, learnedStyleKeys);
            return;
        }
        let selectedKeys = entries.filter(entry => !entry.startsWith("-"));
        let forgetEntries = entries.filter(entry => entry.startsWith("-"));
        let alreadySelected = selectedKeys.includes(styleKey);
        if (alreadySelected) {
            selectedKeys = selectedKeys.filter(key => key !== styleKey);
        } else {
            // A style needs one of its skills taken first (takenSkills, read by
            // TechniqueInspectionPopup.toggleStyle).
            if (this.takenSkills != undefined && !WuxStyleSets.CanLearn(styleKey, this.takenSkills)) {
                Debug.Log(`${styleKey} needs one of its skills taken first`);
                return;
            }
            selectedKeys.push(styleKey);
            if (this.refuseStyleSelection(entries, selectedKeys.concat(forgetEntries), learnedStyleKeys)) return;
        }

        let isOn = selectedKeys.includes(styleKey) ? "on" : "0";
        (rowNames || []).forEach(row => {
            if (row.name !== "" && WuxStyleSets.GetKeyForTechnique(row.name) === styleKey) {
                this.attrHandler.addUpdate(this.repeater.getFieldName(row.id, WuxDef.GetVariable("Popup_ItemSelectIsOn")), isOn);
            }
        });
        this.writeStyleSelection(selectedKeys.concat(forgetEntries), learnedStyleKeys);
    }

    // The build with a selection's styles learned and forgotten, on top of the snapshot
    // taken when the popup opened. Nothing is written.
    makeSelectionBuild(entries, learnedStyleKeys) {
        let worker = new WuxStyleWorkerBuild();
        worker.setBuildStats(WuxDef.GetVariable("Popup_InspectDraftSnapshot"), this.attrHandler);
        if (worker.buildStats.keys == undefined) {
            // An empty snapshot ("{}") imports without its lists.
            worker.buildStats = new StyleWorkerBuildStats();
        }
        entries.filter(entry => entry.startsWith("-")).map(entry => entry.slice(1)).filter(key => learnedStyleKeys.has(key))
            .forEach(key => worker.removeLearnedStyle(key));
        entries.filter(entry => !entry.startsWith("-") && !learnedStyleKeys.has(entry))
            .forEach(key => worker.addBuildStat(this.attrHandler, key, {value: 1, group: StyleWorkerBuildStats.StyleSetGroup}));
        return worker;
    }

    // Whether going from one selection to the next costs more Style Points than the
    // character has (WuxSpendingLimit).
    refuseStyleSelection(previousEntries, entries, learnedStyleKeys) {
        let getRemaining = list => {
            let worker = this.makeSelectionBuild(list, learnedStyleKeys);
            return this.attrHandler.parseInt(worker.attrMax) - worker.buildStats.getPointsTotal();
        };
        return WuxSpendingLimit.RefusePopupSpend(this.attrHandler, "Technique", getRemaining(previousEntries), getRemaining(entries));
    }

    // Writes the selection (styles to learn, "-" styles to forget) everywhere it
    // shows: Popup_InspectSelectedList, the Selected lines (styles to learn), the
    // style view's sidebar (writeStyleCart), its header, the Add button's name,
    // and the live points preview. The preview is rebuilt each time from the
    // snapshot taken when the popup opened (Popup_InspectDraftSnapshot,
    // initializePopup), so repeated toggles never double-count. It is the real
    // draft: closing without Add puts the snapshot back.
    writeStyleSelection(entries, learnedStyleKeys) {
        let addKeys = entries.filter(entry => !entry.startsWith("-") && !learnedStyleKeys.has(entry));
        let forgetKeys = entries.filter(entry => entry.startsWith("-")).map(entry => entry.slice(1)).filter(key => learnedStyleKeys.has(key));
        entries = addKeys.concat(forgetKeys.map(key => `-${key}`));

        let section = this.cartSection != undefined ? this.cartSection : InspectCart.read(this.attrHandler).s;
        InspectCart.write(this.attrHandler, { s: section, e: [] });
        InspectCart.writeLines(this.attrHandler, InspectCart.techniqueLines(addKeys));
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectedList"), entries.length > 0 ? entries.join(";") : "0");
        let plural = addKeys.length + forgetKeys.length > 1;
        let addType = addKeys.length > 0 && forgetKeys.length > 0 ? "Save Changes"
            : forgetKeys.length > 0 ? (plural ? "Forget Styles" : "Forget Style") : (plural ? "Add Styles" : "Add Style");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType"), addType);
        this.writeStyleCart(addKeys, forgetKeys, learnedStyleKeys);
        this.writeStyleViewState(entries);

        let worker = this.makeSelectionBuild(entries, learnedStyleKeys);
        worker.revertBuildStatsDraft(this.attrHandler);
        worker.updatePoints(this.attrHandler);

        // The Add button's Training line: what this selection draws from Training.
        let pointsMax = this.attrHandler.parseInt(worker.attrMax);
        let snapshotWorker = new WuxStyleWorkerBuild();
        snapshotWorker.setBuildStats(WuxDef.GetVariable("Popup_InspectDraftSnapshot"), this.attrHandler);
        writeSelectionTrainingCost(this.attrHandler, "Technique",
            pointsMax - snapshotWorker.buildStats.getPointsTotal(), pointsMax - worker.buildStats.getPointsTotal());
    }

    // The style view's sidebar (printStyleCart, WuxGS-Base.js): each style's _cart
    // ("add", "forget", "learned" or "0") and how many are to learn.
    writeStyleCart(addKeys, forgetKeys, learnedStyleKeys) {
        WuxStyleSets.GetAll().forEach(style => {
            let definition = WuxDef.Get(style.key);
            if (definition == undefined) return;
            let state = addKeys.includes(style.key) ? "add" : forgetKeys.includes(style.key) ? "forget" : learnedStyleKeys.has(style.key) ? "learned" : "0";
            this.attrHandler.addUpdate(definition.getVariable("_cart"), state);
        });
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_StyleView", "addcount"), `${addKeys.length}`);
    }
}
TechniqueInspectPopupAttributeHandler.prototype.applyCart = function () {
    let entries = this.keptSelection || [];
    if (this.jobView != undefined) {
        this.writeJobSelection(entries);
        return;
    }
    if (this.styleView != undefined) {
        // The style view knows what's learned, so its sidebar can list it.
        this.writeStyleSelection(entries, this.styleView.learnedKeys);
        return;
    }
    this.writeTechniqueCart(entries.filter(entry => !entry.startsWith("-")), "Add Style", "Add Styles");
};
// The job view's selection (jobs to learn, "-" jobs to unlearn) everywhere it
// shows: Popup_InspectSelectedList, the sidebar (each job's _cart, printJobCart in
// WuxGS-Base.js), the header's state, the Learn button's name and the Job Points
// left after it (Popup_JobView pts, with its -1/0/1 error). Nothing is learned
// until the Learn button (WuxWorkerJobs.ApplyJobSelection).
TechniqueInspectPopupAttributeHandler.prototype.writeJobSelection = function (entries) {
    let view = this.jobView;
    let learned = view.learnedNames;
    let addNames = entries.filter(entry => !entry.startsWith("-") && !learned.has(entry));
    let forgetNames = entries.filter(entry => entry.startsWith("-")).map(entry => entry.slice(1)).filter(name => learned.has(name));
    entries = addNames.concat(forgetNames.map(name => `-${name}`));

    InspectCart.write(this.attrHandler, { s: "Job", e: [] });
    InspectCart.writeLines(this.attrHandler, []);
    this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectedList"), entries.length > 0 ? entries.join(";") : "0");
    let plural = addNames.length + forgetNames.length > 1;
    let addType = addNames.length > 0 && forgetNames.length > 0 ? "Save Changes"
        : forgetNames.length > 0 ? (plural ? "Unlearn Jobs" : "Unlearn Job") : (plural ? "Learn Jobs" : "Learn Job");
    this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType"), addType);

    getJobDefinitions().forEach(definition => {
        let name = definition.getTitle();
        let state = addNames.includes(name) ? "add" : forgetNames.includes(name) ? "forget" : learned.has(name) ? "learned" : "0";
        this.attrHandler.addUpdate(definition.getVariable("_cart"), state);
    });
    this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_JobView", "addcount"), `${addNames.length}`);
    this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_JobView", "learned"), `${learned.size}`);

    let state = learned.has(view.name) ? (forgetNames.includes(view.name) ? "forgetting" : "learned")
        : addNames.includes(view.name) ? "selected" : "open";
    this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_JobView", "state"), state);

    // Job Points left after the selection (negative once it draws Training), with the
    // counter's Training state as the Jobs page would show it (WuxTrainingPool).
    let points = view.points - addNames.length + forgetNames.length;
    let trainingMax = WuxTrainingPool.GetMax(this.attrHandler);
    let trainingLeft = trainingMax - WuxTrainingPool.GetUsedByOthers(this.attrHandler, "Job")
        - WuxTrainingPool.GetTrainingUse("Job", points);
    let poolState = WuxTrainingPool.GetPoolState("Job", points, trainingLeft, trainingMax);
    this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_JobView", "pts"), `${Math.max(0, points)}`);
    this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_JobView", "error"), poolState.error);
    this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_JobView", "tpnote"), poolState.note);
    writeSelectionTrainingCost(this.attrHandler, "Job", view.points, points);
};
// The style view header's state (printStyleViewHead, WuxGS-Base.js): "learned",
// "forgetting" (learned, to be forgotten on Add), "locked" (none of its skills
// taken), "selected" (to learn) or "open". selectedKeys: the selection's entries.
TechniqueInspectPopupAttributeHandler.prototype.writeStyleViewState = function (selectedKeys) {
    let view = this.styleView;
    if (view == undefined) {
        return;
    }
    let state = view.learned ? (selectedKeys.includes(`-${view.key}`) ? "forgetting" : "learned")
        : !view.canLearn ? "locked" : selectedKeys.includes(view.key) ? "selected" : "open";
    this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_StyleView", "state"), state);
};

class ItemInspectPopupAttributeHandler extends InspectPopupAttributeHandler {
    constructor(attributeHandler) {
        super(attributeHandler);
        this.titleDefinitionName = "Popup_ItemInspectionName";

        // Catalog rows carry full item data directly (baseDefinitionName "Action",
        // matching the technique catalog's own catalogTechniqueAttributeHandler) -
        // separate from the inherited "Popup"-based itemDataAttributeHandler above,
        // which still backs the old single-preview-slot fields (setSelectedItemData
        // below) until selection/adding is redone for the new full-card catalog.
        this.catalogItemAttributeHandler = new ItemDataAttributeHandler(this.attrHandler, "Action");
        this.catalogItemAttributeHandler.setRepeaterData(this.repeater);

        // Backs the item's associated technique, shown on every card that has one -
        // see setInventoryItemData below.
        this.catalogTechniqueAttributeHandler = new TechniqueDataAttributeHandler(this.attrHandler, "Action");
        this.catalogTechniqueAttributeHandler.setRepeaterData(this.repeater);
    }

    // Full item card per row, mirroring TechniqueInspectPopupAttributeHandler's
    // setInventoryItemData - selectNameField is still written (Popup_ItemSelectName)
    // even though selection isn't wired up to this new display yet, since it's
    // the same field the old select/add flow already depends on. A group header
    // (performItemFilterInspection, this file, groups items by category) is a
    // divider row, not a real item - marked via Popup_ItemSelectType == "0" and
    // Popup_ItemSelectDisplay carrying the divider's label text, matching the
    // base class's own convention (this is exactly what the inherited
    // setInventoryItemData already did) so printCatalogItemFullDisplay
    // (WuxGS-Base.js) and its pre-existing .wuxItemPopupRepeater CSS
    // (WCSS-Base.css) can toggle between the plain divider and the full card.
    // Overridden by GoodsInspectPopupAttributeHandler (and its subclasses -
    // GoodsForGear/Ings, dedicated goods-only catalogs) to fetch from WuxGoods
    // unconditionally instead, and by GearInspectPopupAttributeHandler (and
    // FoodsInspectPopupAttributeHandler, which extends it) to route through
    // WuxGoods only for names carrying the "Goods:" prefix those two catalogs
    // mix in alongside regular items (see _addGearItem/_addFoodsItem's own
    // isGoods handling, this file) - see setInventoryItemData.
    getCatalogItem(name) {
        return WuxItems.Get(name);
    }
    // item.itemType is "Goods" for anything getCatalogItem resolved through
    // WuxGoods (GoodsData.createEmpty sets this) regardless of which catalog/
    // override fetched it - setGoodsInfo skips the technique write entirely
    // (goods never have one) and sets the "sold in fives" ItemPerFive flag
    // goods are always sold under, matching setSelectedItemData
    // (GoodsInspectPopupAttributeHandler) below.
    populateCatalogItemInfo(item) {
        if (item.itemType === "Goods") {
            this.catalogItemAttributeHandler.setGoodsInfo(item);
        } else {
            this.catalogItemAttributeHandler.setItemInfoWithoutTechnique(item);
        }
    }
    // Every field a catalog row can be written with (no row prefix) - registered on
    // ItemPopupValues when a catalog opens (InspectionPopup.openItemCatalog) so the
    // rows' current values are read and WorkerAttributeHandler.run skips the
    // unchanged writes. Collected by running the real clear methods against a
    // stand-in handler, so this list can't drift from what they write.
    static getCatalogRowFieldNames() {
        let names = new Set([
            "Popup_ItemSelectType", "Popup_ItemSelectDisplay", "Popup_ItemSelectName",
            "Popup_ItemSelectIsOn", "Popup_ItemSelectCount"
        ].map(name => WuxDef.GetVariable(name)).concat(InspectPopupAttributeHandler.getCatalogDividerFieldNames()));
        let capture = {
            addUpdate(attribute) { names.add(attribute); },
            addRepeatingSectionRowUpdate(definitionId, attribute) { names.add(attribute); }
        };
        let itemFields = new ItemDataAttributeHandler(capture, "Action");
        itemFields.clearItemInfo();
        names.add(itemFields.getVariable("ItemIsVisible"));
        names.add(itemFields.getVariable("ItemName", WuxDef._max));
        let techniqueFields = new TechniqueDataAttributeHandler(capture, "Action");
        techniqueFields.clearTechniqueInfo();
        return [...names];
    }

    // Only the fields the row will show are written: a group header doesn't clear
    // the item or technique card (HiddenFieldToggle on Popup_ItemSelectType hides
    // the card), and an item without a technique doesn't clear the technique
    // fields (the section is hidden by the has-technique flag). Whenever a row is
    // reused for an item, populateCatalogItemInfo and setTechniqueInfo clear and
    // rewrite their whole card first, so nothing stale left on a header or hidden
    // row can show.
    setInventoryItemData(id, itemData) {
        this.setInventoryItemVisibility(id, true);
        this.catalogItemAttributeHandler.setId(id);
        this.catalogTechniqueAttributeHandler.setId(id);

        // Quantity comes from the cart (an item picked under another tab shows its
        // amount again here), else 0 - a reused row could otherwise carry over a
        // stale count from whatever item it held last.
        let cartCount = (!itemData.isTitle && this.cart != undefined) ? (InspectCart.counts(this.cart).get(itemData.name) || 0) : 0;
        this.attrHandler.addUpdate(this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectIsOn")), cartCount > 0 ? "on" : "0");
        this.attrHandler.addUpdate(this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectCount")), `${cartCount}`);

        // On a project's shop page, an item can be in the cart for another part than its card's.
        if (itemData.shop != undefined) {
            getShopRowSuffixes().forEach(suffix => this.attrHandler.addUpdate(this.repeater.getFieldName(id, getCraftShopVariable(suffix)),
                itemData.shop[suffix] != undefined ? `${itemData.shop[suffix]}` : "0"));
            this.attrHandler.addUpdate(this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectIsOn")), itemData.shop.count > 0 ? "on" : "0");
            this.attrHandler.addUpdate(this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectCount")), `${itemData.shop.count || 0}`);
        }

        let itemSelectTypeField = this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectType"));
        let itemSelectDisplayField = this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectDisplay"));
        let selectNameField = this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectName"));
        // Section visibility only (does this item have a technique at all) -
        // piggybacked onto ItemName's (otherwise-unused) max slot. Shows the
        // card's technique, written below.
        let hasTechniqueField = this.catalogItemAttributeHandler.getVariable("ItemName", WuxDef._max);
        if (itemData.isTitle) {
            this.attrHandler.addUpdate(itemSelectTypeField, "0");
            this.writeCatalogDivider(id, itemData);
            this.attrHandler.addUpdate(selectNameField, "");
            this.attrHandler.addUpdate(hasTechniqueField, "0");
            return;
        }

        // itemCache (see openItemInspectionWithLoadingScreen) lets the initial
        // population reuse the item object the caller already built while
        // filtering/grouping, instead of paying for a second full reconstruction
        // (including its own embedded TechniqueData) of the same item.
        // getCatalogItem is overridden by
        // GoodsInspectPopupAttributeHandler (and its subclasses) to fetch from
        // WuxGoods instead - these popups' rows are crafting materials/goods,
        // which only exist in that database, not WuxItems.
        let item = this.itemCache?.get(itemData.name) ?? this.getCatalogItem(itemData.name);
        if (item == undefined) {
            this.catalogItemAttributeHandler.clearItemInfo();
            this.attrHandler.addUpdate(itemSelectTypeField, "on");
            this.attrHandler.addUpdate(itemSelectDisplayField, "0");
            this.attrHandler.addUpdate(selectNameField, "");
            this.attrHandler.addUpdate(hasTechniqueField, "0");
            return;
        }
        // populateCatalogItemInfo (not setItemInfo directly) - the technique
        // block below (catalogTechniqueAttributeHandler.setTechniqueInfo) is
        // populated explicitly, so letting
        // setItemInfo also do its own internal technique write here
        // would just be discarded work (see setItemInfoWithoutTechnique,
        // WJS-Service.js) - overridden by GoodsInspectPopupAttributeHandler to
        // use setGoodsInfo instead (also sets the "sold in fives" ItemPerFive
        // flag setItemInfoWithoutTechnique doesn't).
        this.populateCatalogItemInfo(item);
        this.attrHandler.addUpdate(itemSelectTypeField, "on");
        this.attrHandler.addUpdate(selectNameField, itemData.name);

        let technique = this.getCatalogTechnique(item);
        if (technique == undefined) {
            this.attrHandler.addUpdate(hasTechniqueField, "0");
            return;
        }
        this.attrHandler.addUpdate(hasTechniqueField, "on");
        this.writeCatalogTechnique(id, technique);
    }

    // The technique a catalog item card shows: the item's own, else its first
    // common technique. undefined for goods and items without one.
    getCatalogTechnique(item) {
        if (item == undefined) {
            return undefined;
        }
        return (item.itemType == "UsableItem" && item.hasTechnique) ? item.technique
            : (item.getCommonTechniques ? item.getCommonTechniques()[0] : undefined);
    }

    // Fills in a row's technique.
    writeCatalogTechnique(id, technique) {
        this.catalogTechniqueAttributeHandler.setId(id);
        this.catalogTechniqueAttributeHandler.setTechniqueInfo(technique, false);
    }

    // The old single-select mechanism (Popup_ItemSelectIsOn as an exclusive
    // toggle) is superseded by the Select button's own selected-state write
    // (toggleItemSelected, this file) - overridden to no-ops so the
    // stale listenerUpdateRepeatingItemInspectPopupItems/selectItem cascade
    // (which still fires whenever Popup_ItemSelectIsOn changes, since that
    // listener has no popup-type gating) can't clobber the grand-total-based
    // Title_InspectionItemCost/Popup_InspectPurchaseAffordable those write, the
    // same reasoning TechniqueInspectPopupAttributeHandler applies to its own
    // multi-select override.
    setSelectedItem(selectedItemId, itemName) {}
    setSelectedItemData(selectedItemName) {}

    // The cart this catalog opened with (InspectionPopup.openItemCatalog): saved
    // with its section, and drawn in the sidebar with the total.
    applyCart() {
        if (this.cart == undefined) return;
        InspectCart.writeItemCart(this.attrHandler, this.cart);
    }

    // Hides/shows the actual catalog card via ItemIsVisible (a real, dedicated
    // attribute - unlike the technique catalog, which piggybacks onto
    // TechActionType's max slot since every technique field is itself piggybacked
    // onto some other slot already).
    // A hidden row keeps its old card data (ItemIsVisible=0 hides the whole row,
    // header and card alike, and reusing the row rewrites the card - see
    // setInventoryItemData). Only what workers read from every row is reset: the
    // name and quantity, so Add/Purchase (forEachSelectedItem) and the cost total
    // (recomputeItemSelection) skip it. The base class's Popup_ItemSelectVisible
    // flag isn't written: the item catalog's markup doesn't use it.
    setInventoryItemVisibility(id, isVisible) {
        this.catalogItemAttributeHandler.setId(id);
        this.attrHandler.addUpdate(this.catalogItemAttributeHandler.getVariable("ItemIsVisible"), isVisible ? "on" : "0");
        if (!isVisible) {
            this.attrHandler.addUpdate(this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectName")), "");
            this.attrHandler.addUpdate(this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectIsOn")), "0");
            this.attrHandler.addUpdate(this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectCount")), "0");
        }
    }

    // The old single-preview fields (itemDataAttributeHandler/techniqueAttributeHandler,
    // "Popup"-prefixed) are no longer in the sheet's markup, so they aren't cleared here.
    initializePopup() {
        super.initializePopup();
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectPurchaseAffordable"), "0");
        // "0" (not blank), as the coin after it is always there (printAddButton,
        // WuxGS-Base.js), so the header shows a cost from the moment the popup opens instead of
        // sitting empty until the first quantity change.
        this.attrHandler.addUpdate(WuxDef.GetVariable("Title_InspectionItemCost"), "0");
        // Every row's quantity resets to 0 on fresh population (setInventoryItemData
        // below) - reset this too (the Add button's own enabled-state flag,
        // InspectCart.writeItemTotals) so a stale "on" from a previous session
        // doesn't leave the Add button enabled before anything's been touched.
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectedList"), "0");
    }

    setSelectedItemData(selectedItemName) {
        let item = WuxItems.Get(selectedItemName);
        if (item == undefined) {
            this.itemDataAttributeHandler.clearItemInfo();
            for (let i = 0; i <= 3; i++) {
                this.hideTechnique(i);
            }
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectPurchaseAffordable"), "0");
            this.attrHandler.addUpdate(WuxDef.GetVariable("Title_InspectionItemCost"), "");
            return;
        }

        let cost = parseInt(item.value);
        let jin = this.attrHandler.parseInt(WuxDef.GetVariable("Jin"));
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectPurchaseAffordable"),
            (!isNaN(cost) && jin >= cost) ? "on" : "0");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Title_InspectionItemCost"), !isNaN(cost) ? `${cost}` : "");

        // Show item stats (name/group/traits).
        this.itemDataAttributeHandler.setItemInfo(item);

        // Build the ordered list of techniques to show: the item's embedded
        // technique first (when present), followed by each common Gear technique.
        // The whole technique panel is gated on slot 0's visibility, so the first
        // available technique must occupy slot 0 or nothing renders.
        let techniques = [];
        if (item.itemType == "UsableItem" && item.hasTechnique) {
            techniques.push(item.technique);
        }
        let commonTechniques = item.getCommonTechniques ? item.getCommonTechniques() : [];
        for (let technique of commonTechniques) {
            techniques.push(technique);
        }

        for (let slot = 0; slot <= 3; slot++) {
            if (slot < techniques.length) {
                let t = techniques[slot];
                this.techniqueAttributeHandler.setBaseSuffix(slot);
                this.techniqueAttributeHandler.setTechniqueInfo(t);
                this.techniqueAttributeHandler.setVisibilityAttribute(true);
                this.attrHandler.addRepeatingSectionRowUpdate(
                    this.techniqueAttributeHandler.repeater?.definitionId,
                    this.techniqueAttributeHandler.getVariable("TechHeader"),
                    getTechHeader(t.affinity)
                );
            } else {
                this.hideTechnique(slot);
            }
        }
    }

    onNoItems() {
        super.onNoItems();
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectPurchaseAffordable"), "0");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Title_InspectionItemCost"), "");
    }
}

class InspectionPopup {
    // Rows this Add/Purchase created, by list and item name: an item bought several
    // times in one go is added one unit per call, and a row made by an earlier unit
    // isn't among the list's fetched ids, so later units find it here.
    findAddedRow(repeaterName, itemName) {
        let rows = this.attributeHandler.addedItemRows;
        return rows != undefined && rows.has(`${repeaterName}:${itemName}`) ? rows.get(`${repeaterName}:${itemName}`) : null;
    }
    rememberAddedRow(repeaterName, itemName, rowId) {
        if (this.attributeHandler.addedItemRows == undefined) {
            this.attributeHandler.addedItemRows = new Map();
        }
        this.attributeHandler.addedItemRows.set(`${repeaterName}:${itemName}`, rowId);
    }

    constructor(attributeHandler) {
        this.attributeHandler = attributeHandler;
        this.inspectPopupAttrHandler = undefined;
        this.inspectPopupInventoryId = "ItemPopupValues";
    }
    open(inventoryTitle, inventoryItems, addType) {
        let inspectPopup = this;
        this.attributeHandler.addRepeatingSection(this.inspectPopupInventoryId);
        this.attributeHandler.addMod([WuxDef.GetVariable("Popup_InspectSelectId")]);

        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            inspectPopup.setup(attrHandler);
            inspectPopup.inspectPopupAttrHandler.show(inventoryTitle, inventoryItems, addType);
        });
    }
    // Whether this open is a search or a shop page whose popup was closed, or moved to another
    // page, since.
    isOldSearch(attrHandler, openNumber) {
        return (this.search != undefined || this.shop != undefined) && (!isLatestCatalogOpen(openNumber)
            || attrHandler.parseString(WuxDef.GetVariable("Popup_PopupActive")) != "on");
    }
    // The one open for all 7 item catalogs (ItemPopupValues: Item, Consumables,
    // Gear, Goods, GoodsForGear, Foods, Ings) - each popup class's open() calls this.
    // - The rows' current values are read (getCatalogRowFieldNames) and
    //   diffMainUpdate is on, so WorkerAttributeHandler.run writes only what changed.
    // - show() puts the reveal (Popup_InspectPopupActive) in the same setAttrs as the
    //   rows, so the popup never appears half written.
    // itemCache (optional): Map<name, item> the caller already built while
    // filtering, so rows don't rebuild the same items (see setInventoryItemData).
    openItemCatalog(inventoryTitle, inventoryItems, addType, itemCache) {
        let inspectPopup = this;
        let ownPage = this.search || this.shop;
        let openNumber = ownPage != undefined ? ownPage.openNumber : takeCatalogOpenNumber();
        this.attributeHandler.diffMainUpdate = true;
        if (this.search != undefined) this.attributeHandler.addMod(getCatalogSearchFields());
        this.attributeHandler.addMod(this.shop != undefined ? getShopFields() : getCraftShopVariable("data"));
        this.attributeHandler.addMod([
            WuxDef.GetVariable("Jin"),
            WuxDef.GetVariable("Popup_InspectSelectId"),
            WuxDef.GetVariable("Popup_Cart"), WuxDef.GetVariable("Popup_PopupActive")
        ]);
        this.attributeHandler.addRepeatingSection(this.inspectPopupInventoryId);
        this.attributeHandler.getRepeatingSection(this.inspectPopupInventoryId)
            .addFieldNames(ItemInspectPopupAttributeHandler.getCatalogRowFieldNames()
                .concat(this.shop != undefined ? getShopRowSuffixes().map(getCraftShopVariable) : []));

        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            if (inspectPopup.isOldSearch(attrHandler, openNumber)) return;
            inspectPopup.setup(attrHandler);
            inspectPopup.inspectPopupAttrHandler.search = inspectPopup.search;
            inspectPopup.inspectPopupAttrHandler.shop = inspectPopup.shop;
            inspectPopup.inspectPopupAttrHandler.hasShop = readShopProject(attrHandler) != undefined;
            inspectPopup.inspectPopupAttrHandler.itemCache = itemCache;
            inspectPopup.inspectPopupAttrHandler.itemView = inspectPopup.itemView;
            // A tab switch keeps the section's cart; any other open starts empty.
            // A shop page brings its own.
            inspectPopup.inspectPopupAttrHandler.cart = inspectPopup.shop != undefined ? inspectPopup.shop.cart
                : InspectCart.resume(attrHandler, getCatalogSectionForTitle(inventoryTitle));
            inspectPopup.inspectPopupAttrHandler.show(inventoryTitle, inventoryItems, addType);
        });
    }
    // The one open for the technique (style) and perk catalogs (TechPopupValues),
    // matching openItemCatalog: reads the affinity fields and
    // the build draft for the points snapshot, reads the rows' current values with
    // diffMainUpdate on so only what changed is written, and reveals the popup
    // (show) in the same setAttrs as the rows. buildDraftAttribute: the style or
    // perk worker's attrBuildDraft.
    openTechniqueCatalog(inventoryTitle, inventoryItems, addType, buildDraftAttribute) {
        let inspectPopup = this;
        let openNumber = this.search != undefined ? this.search.openNumber : takeCatalogOpenNumber();
        this.attributeHandler.diffMainUpdate = true;
        if (this.search != undefined) this.attributeHandler.addMod(getCatalogSearchFields());
        this.attributeHandler.addMod([
            WuxDef.GetVariable("Affinity"), WuxDef.GetVariable("AdvancedAffinity"), WuxDef.GetVariable("Ancestry"),
            WuxDef.GetVariable("Forme_ShowFromNonElement"),
            buildDraftAttribute,
            WuxDef.GetVariable("Popup_InspectSelectId"),
            WuxDef.GetVariable("Popup_Cart"), WuxDef.GetVariable("Popup_PopupActive"),
            WuxDef.GetVariable("Popup_InspectSelectedList"),
            // The style view rebuilds its points preview from the snapshot on every
            // open (writeStyleSelection), so it needs both read here.
            WuxDef.GetVariable("Popup_InspectDraftSnapshot"), new WuxStyleWorkerBuild().attrMax
        ]);
        this.attributeHandler.addRepeatingSection(this.inspectPopupInventoryId);
        this.attributeHandler.getRepeatingSection(this.inspectPopupInventoryId)
            .addFieldNames(TechniqueInspectPopupAttributeHandler.getCatalogRowFieldNames());

        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            if (inspectPopup.isOldSearch(attrHandler, openNumber)) return;
            inspectPopup.setup(attrHandler);
            inspectPopup.inspectPopupAttrHandler.search = inspectPopup.search;
            inspectPopup.inspectPopupAttrHandler.styleView = inspectPopup.styleView;
            inspectPopup.inspectPopupAttrHandler.jobView = inspectPopup.jobView;
            inspectPopup.inspectPopupAttrHandler.perkView = inspectPopup.perkView;
            // A filter switch while this catalog is open keeps its selection.
            let handler = inspectPopup.inspectPopupAttrHandler;
            handler.cartSection = handler.titleDefinitionName === "Popup_PerkInspectionName" ? "Perk"
                : inspectPopup.jobView != undefined ? "Job" : "Style";
            let cart = InspectCart.read(attrHandler);
            let popupOpen = attrHandler.parseString(WuxDef.GetVariable("Popup_PopupActive")) == "on";
            handler.keptSelection = popupOpen && cart.s === handler.cartSection
                ? InspectCart.parseSelectedNames(attrHandler.parseString(WuxDef.GetVariable("Popup_InspectSelectedList")))
                : undefined;
            inspectPopup.inspectPopupAttrHandler.show(inventoryTitle, inventoryItems, addType);
        });
    }
    // Rows in this popup's catalog repeater (ItemPopupValues/TechPopupValues)
    // are only ever reused/hidden as the popup gets repopulated (setInventoryItemVisibility),
    // never deleted - across a character's lifetime of browsing different
    // filters/categories, the repeater's row count only ever grows to whatever
    // the single largest population ever needed, and stays there forever. That
    // permanently inflates both the worker's per-population write volume and
    // the sheet's on-open row count for every popup type sharing this repeater
    // (a fresh character loads fast; a heavily-browsed one doesn't). Trimming
    // down to the first INSPECTION_POPUP_MAX_RETAINED_ROWS rows on close
    // keeps that growth bounded.
    close() {
        let inspectPopup = this;
        // Only register if not already registered on this same attributeHandler -
        // addSelectedInspectElement/addSelectedInspectElement2 (WuxWorkerInspectPopup,
        // this file) call addItem()/addItem2() and close() back-to-back on the
        // SAME attributeHandler before running it once. addItem()'s own
        // forEachSelectedItem already registers this exact repeater and adds the
        // Popup_ItemSelectName/Popup_ItemSelectCount fields it needs to fetch -
        // WorkerAttributeHandler.addRepeatingSection (WJS-Service.js) unconditionally
        // overwrites any existing registration with a fresh, field-name-less one,
        // so calling it again here would silently wipe that field registration,
        // making every row's item name read back empty and skip being added -
        // exactly the bug this guard prevents.
        if (this.attributeHandler.getRepeatingSection(this.inspectPopupInventoryId) == undefined) {
            this.attributeHandler.addRepeatingSection(this.inspectPopupInventoryId);
        }
        this.attributeHandler.addGetAttrCallback(attrHandler => inspectPopup.closeNow(attrHandler));
    }

    // Closes as part of a callback that is already running; its section has to be read.
    closeNow(attrHandler) {
        let inspectPopup = this;
        inspectPopup.setup(attrHandler);
        inspectPopup.inspectPopupAttrHandler.hide();

        let repeater = attrHandler.getRepeatingSection(inspectPopup.inspectPopupInventoryId);
        if (repeater.ids.length > INSPECTION_POPUP_MAX_RETAINED_ROWS) {
            repeater.iteratorIndex = INSPECTION_POPUP_MAX_RETAINED_ROWS;
            repeater.removeAllIdsAfterIteratorIndex();
        }

        // The rows kept after trimming are reused as-is by the next population
        // (iterateAndSetItems, InspectPopupAttributeHandler above) - unset them
        // now rather than leaving whatever item data/visibility they last held
        // sitting there until that next population happens to overwrite them.
        repeater.ids.forEach(id => inspectPopup.inspectPopupAttrHandler.setInventoryItemVisibility(id, false));
    }
    selectItem(selectedId) {
        let inspectPopup = this;
        this.attributeHandler.addRepeatingSection(this.inspectPopupInventoryId);
        let repeater = this.attributeHandler.getRepeatingSection(this.inspectPopupInventoryId);
        let inventoryItemNameVar = repeater.getFieldName(selectedId, WuxDef.GetVariable("Popup_ItemSelectName"))
        this.attributeHandler.addMod([WuxDef.GetVariable("Popup_InspectSelectId"), inventoryItemNameVar]);

        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            inspectPopup.setup(attrHandler);
            inspectPopup.inspectPopupAttrHandler.setSelectedItem(selectedId, attrHandler.parseString(inventoryItemNameVar));
        });
    }

    // Multi-quantity replacement for this class's own single-item addItem/addItem2
    // below (which read a single Popup_InspectSelectId) - every cart entry
    // (InspectCart) this catalog listed is processed at its own quantity, calling back once per unit (not once per row with a count
    // param) so each unit independently re-checks equip-slot availability via
    // the existing performAddSelectedInspectElementEquipment/CanAutoEquipGear/
    // AutoEquipGear cycle - which already sees each earlier unit's pending
    // writes within this same attrHandler, so looping naturally equips in order
    // until slots fill and leaves the rest in storage, with no extra bookkeeping
    // needed here. Lives on the base class (not just ItemInspectionPopup) since
    // every popup type sharing ItemInspectPopupAttributeHandler's quantity-based
    // selection - Consumables/Gear/Goods/GoodsForGear/Foods/Ings, several of
    // which extend this class directly rather than ItemInspectionPopup - needs
    // it too, not just the item catalog itself.
    forEachSelectedItem(callback) {
        let inspectPopup = this;
        this.attributeHandler.addMod(WuxDef.GetVariable("Popup_Cart"));
        let selectType = WuxWorkerInspectPopup.SelectTypeForPopup(this);

        // Every cart entry this catalog listed (a cart can span tabs, and so several
        // catalogs - addSelectedInspectElement runs each one's add): its own
        // Add/Purchase types are set first, since each performAddItem checks them.
        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            inspectPopup.setup(attrHandler);
            InspectCart.read(attrHandler).e.forEach(function (entry) {
                if (entry.t !== selectType || entry.n === "" || entry.c <= 0) {
                    return;
                }
                if (Array.isArray(entry.a)) {
                    attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType"), entry.a[0] || "");
                    attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType", "2"), entry.a[1] || "");
                }
                callback(attrHandler, entry.n, entry.c);
            });
        });
    }

    // Purchase, for every item catalog: adds each cart entry's units (performAddItem2) and
    // takes the cost the cart shows for it, whatever is already owned.
    purchaseSelectedItems() {
        this.forEachSelectedItem((attrHandler, itemName, count) => {
            for (let i = 0; i < count; i++) {
                this.performAddItem2(attrHandler, itemName);
            }
            if (attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType", "2")) !== "Purchase Items") return;
            let { item, isGoods } = resolveCatalogItemForCost(itemName);
            let jinVar = WuxDef.GetVariable("Jin");
            attrHandler.addUpdate(jinVar, `${attrHandler.parseInt(jinVar) - computeCatalogItemCost(item, isGoods, count)}`);
        });
    }

    setup(attrHandler) {
        this.inspectPopupAttrHandler = new InspectPopupAttributeHandler(attrHandler);
    }
    
    addItem() {
        let inspectPopup = this;
        this.attributeHandler.addRepeatingSection(this.inspectPopupInventoryId);

        let itemNameVar = WuxDef.GetVariable("Popup_ItemSelectName");
        let selectedIdVar = WuxDef.GetVariable("Popup_InspectSelectId");
        this.attributeHandler.getRepeatingSection(this.inspectPopupInventoryId).addFieldNames([itemNameVar]);
        this.attributeHandler.addMod(selectedIdVar);

        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            inspectPopup.setup(attrHandler);

            let repeater = inspectPopup.attributeHandler.getRepeatingSection(inspectPopup.inspectPopupInventoryId);
            let selectedItemId = attrHandler.parseString(selectedIdVar);
            let itemName = attrHandler.parseString(repeater.getFieldName(selectedItemId, itemNameVar));
            inspectPopup.performAddItem(attrHandler, itemName);
        });
    }

    performAddItem(attrHandler, itemName) {}

    addItem2() {
        let inspectPopup = this;
        this.attributeHandler.addRepeatingSection(this.inspectPopupInventoryId);

        let itemNameVar = WuxDef.GetVariable("Popup_ItemSelectName");
        let selectedIdVar = WuxDef.GetVariable("Popup_InspectSelectId");
        this.attributeHandler.getRepeatingSection(this.inspectPopupInventoryId).addFieldNames([itemNameVar]);
        this.attributeHandler.addMod(selectedIdVar);

        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            inspectPopup.setup(attrHandler);

            let repeater = inspectPopup.attributeHandler.getRepeatingSection(inspectPopup.inspectPopupInventoryId);
            let selectedItemId = attrHandler.parseString(selectedIdVar);
            let itemName = attrHandler.parseString(repeater.getFieldName(selectedItemId, itemNameVar));
            inspectPopup.performAddItem2(attrHandler, itemName);
        });
    }

    performAddItem2(attrHandler, itemName) {}
}
class PerkTechniqueInspectPopupAttributeHandler extends InspectPopupAttributeHandler {
    // A perk that grants no techniques shows only its head (no empty note).
    onNoItems() {
        if (this.perkView == undefined) super.onNoItems();
    }

    // Own dedicated repeater ("TechPopupValues", not the shared "ItemPopupValues"
    // every item-catalog type populates) - this used to default to "ItemPopupValues"
    // via the base class, which left stale full item-card fields (ItemBulk,
    // ItemBaseValue, Qty) written by a previous Consumables/Gear/etc browse
    // session sitting untouched on reused rows, since this class's own row
    // population never wrote or cleared those fields. Matches
    // TechniqueInspectPopupAttributeHandler's own reasoning for the same switch.
    constructor(attributeHandler) {
        super(attributeHandler, "TechPopupValues");
        this.titleDefinitionName = "Popup_PerkInspectionName";

        // Catalog rows carry full technique data directly (baseDefinitionName
        // "Action", matching the style catalog's own card display) - mirrors
        // TechniqueInspectPopupAttributeHandler's catalogTechniqueAttributeHandler.
        this.catalogTechniqueAttributeHandler = new TechniqueDataAttributeHandler(this.attrHandler, "Action");
        this.catalogTechniqueAttributeHandler.setRepeaterData(this.repeater);
    }

    initializePopup() {
        super.initializePopup();
        this.itemDataAttributeHandler.clearItemInfo();

        // Nothing is selected by default (see setSelectedItem below) - matches
        // TechniqueInspectPopupAttributeHandler's own multi-select reset, which
        // also keeps the selection and snapshot on a filter switch.
        if (this.keptSelection != undefined) return;
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectedList"), "0");

        // Snapshot of the perk-points build-stats draft as it stands right now,
        // before any selections in this popup session - toggleSelectedItem below
        // builds its live points preview on top of THIS instead of attrBuildFinal,
        // matching TechniqueInspectPopupAttributeHandler's exact reasoning (final
        // is only updated by the Advancement tab's own commit flow and can be
        // stale relative to other draft-only changes made elsewhere).
        let worker = new WuxPerkWorkerBuild();
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectDraftSnapshot"),
            this.attrHandler.parseString(worker.attrBuildDraft));
    }

    // Catalog cards already show every technique's full stats up front - nothing
    // to populate on select, and iterateAndSetItems' "auto-select the first
    // item" behavior becomes a no-op since it calls this same method - nothing
    // is selected by default when the popup opens. Matches
    // TechniqueInspectPopupAttributeHandler's identical override; real selection
    // goes through toggleSelectedItem below instead (called from
    // PerkTechniqueInspectionPopup.selectItem, which overrides the base class's
    // own selectItem for the same reason).
    setSelectedItem(selectedItemId, itemName) {}

    // currentListRaw is the semicolon-delimited Popup_InspectSelectedList value
    // as it stood before this click, and learnedPerkTechniqueNames the character's
    // already-learned perk technique names (RepeatingPerks' own Forme_Name list) -
    // both fetched by PerkTechniqueInspectionPopup.selectItem, mirroring
    // TechniqueInspectPopupAttributeHandler.toggleSelectedItem exactly, but
    // spending Perk Points (WuxPerkWorkerBuild) instead of Style Points.
    // currentListRaw is the Popup_InspectSelectedList value before this click and
    // ownedPerkNames the perks the character already has (readOwnedPerkNames),
    // both fetched by PerkTechniqueInspectionPopup.selectItem. A perk toggles in and
    // out of the selection; Skill Points (ranked) gains a rank on every click, and
    // loses them from the Selected sidebar's - (setRankedCount).
    toggleSelectedItem(selectedItemId, itemName, currentListRaw, ownedPerkNames, ownedSkillRanks) {
        let selectedNames = InspectCart.parseSelectedNames(currentListRaw);
        let alreadySelected = selectedNames.includes(itemName);
        if (itemName === SKILL_POINTS_PERK) {
            selectedNames.push(itemName);
            alreadySelected = false;
        } else if (alreadySelected) {
            selectedNames = selectedNames.filter(name => name !== itemName);
        } else {
            selectedNames.push(itemName);
        }
        if (this.refusePerkSelection(selectedNames, ownedPerkNames, ownedSkillRanks)) return;
        // selectedItemId is undefined when the sidebar removes a perk whose row
        // isn't listed under the current filter.
        if (selectedItemId != undefined) {
            this.attrHandler.addUpdate(this.repeater.getFieldName(selectedItemId, WuxDef.GetVariable("Popup_ItemSelectIsOn")), alreadySelected ? "0" : "on");
        }
        this.writePerkSelection(selectedNames, ownedPerkNames, ownedSkillRanks);
    }

    // The build with a selection's perks taken, on top of the snapshot taken when the
    // popup opened. Nothing is written.
    makeSelectionBuild(selectedNames, ownedPerkNames, ownedSkillRanks) {
        let worker = new WuxPerkWorkerBuild();
        worker.setBuildStats(WuxDef.GetVariable("Popup_InspectDraftSnapshot"), this.attrHandler);
        if (worker.buildStats.keys == undefined) {
            // An empty snapshot ("{}") imports without its lists.
            worker.buildStats = new WorkerBuildStats();
        }
        let skillRanks = selectedNames.filter(name => name === SKILL_POINTS_PERK).length;
        if (skillRanks > 0) {
            worker.addBuildStat(this.attrHandler, WuxDef.GetVariable("AdvancementSkill"), (ownedSkillRanks || 0) + skillRanks);
        }
        new Set(selectedNames).forEach(name => {
            if (name === SKILL_POINTS_PERK || ownedPerkNames.has(name)) return;
            let perk = WuxPerks.Get(name);
            if (perk == undefined) return;
            worker.addBuildStat(this.attrHandler, perk.createDefinition(WuxDef.Get("Perk")).getVariable(), perk.cost);
        });
        return worker;
    }

    // Whether a new selection costs more Perk Points than the character has
    // (WuxSpendingLimit). The current one is Popup_InspectSelectedList.
    refusePerkSelection(selectedNames, ownedPerkNames, ownedSkillRanks) {
        let getRemaining = names => {
            let worker = this.makeSelectionBuild(names, ownedPerkNames, ownedSkillRanks);
            return this.attrHandler.parseInt(worker.attrMax) - worker.getPointsTotal();
        };
        let previousNames = InspectCart.parseSelectedNames(this.attrHandler.parseString(WuxDef.GetVariable("Popup_InspectSelectedList")));
        return WuxSpendingLimit.RefusePopupSpend(this.attrHandler, "Perk", getRemaining(previousNames), getRemaining(selectedNames));
    }

    // The selection everywhere it shows: Popup_InspectSelectedList, the Selected
    // sidebar, the Add button's name, and the Perk Points left after it. The points
    // are spent as a draft rebuilt from the snapshot taken when the popup opened
    // (Popup_InspectDraftSnapshot), so repeated clicks never double-count; closing
    // without adding reverts it (WuxWorkerInspectPopup.Close).
    writePerkSelection(selectedNames, ownedPerkNames, ownedSkillRanks) {
        // The awakening view's head follows its awakening in or out of the selection.
        let viewedPerk = this.attrHandler.parseString(WuxDef.GetVariable("Popup_PerkView"));
        let viewState = this.attrHandler.parseString(WuxDef.GetVariable("Popup_PerkView", "state"));
        if (!["", "0", SKILL_POINTS_PERK].includes(viewedPerk) && (viewState === "open" || viewState === "selected")) {
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView", "state"), selectedNames.includes(viewedPerk) ? "selected" : "open");
        }
        // Always the Perk cart, so a tab switch (openPerkTab) keeps the selection.
        InspectCart.write(this.attrHandler, { s: "Perk", e: [] });
        InspectCart.writeLines(this.attrHandler, makePerkCartLines(selectedNames));
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectedList"), selectedNames.length > 0 ? selectedNames.join(";") : "0");
        let count = new Set(selectedNames).size;
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType"), count > 1 ? "Add Perks" : "Add Perk");

        let worker = this.makeSelectionBuild(selectedNames, ownedPerkNames, ownedSkillRanks);
        worker.revertBuildStatsDraft(this.attrHandler);
        worker.updatePoints(this.attrHandler);
        clearSelectionTrainingCost(this.attrHandler);
    }

    // Full technique card per row, mirroring TechniqueInspectPopupAttributeHandler's
    // own setInventoryItemData - a divider row is marked via Popup_ItemSelectType
    // == "0" with Popup_ItemSelectDisplay carrying the divider's label text.
    setInventoryItemData(id, itemData) {
        this.setInventoryItemVisibility(id, true);
        this.catalogTechniqueAttributeHandler.setId(id);
        this.attrHandler.addUpdate(this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectIsOn")),
            !itemData.isTitle && this.isKeptSelection(itemData.name) ? "on" : "0");

        let selectNameField = this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectName"));
        if (itemData.isTitle) {
            this.catalogTechniqueAttributeHandler.setHeaderInfo(itemData.display, itemData.display);
            this.writeCatalogDivider(id, itemData);
            this.attrHandler.addUpdate(selectNameField, "");
            return;
        }
        this.writeCatalogLock(id, itemData);

        let technique = WuxTechs.Get(itemData.name) || makePerkCardTechnique(itemData.name);
        if (technique == undefined) {
            this.catalogTechniqueAttributeHandler.clearTechniqueInfo();
            this.catalogTechniqueAttributeHandler.setVisibilityAttribute(false);
            this.attrHandler.addUpdate(selectNameField, "");
            return;
        }
        // A perk already taken (or not takeable yet) has no Select button.
        this.catalogTechniqueAttributeHandler.setTechniqueCatalogInfo(technique,
            this.canSelectForAdd && !itemData.noSelect);
        this.attrHandler.addUpdate(selectNameField, itemData.name);
    }

    setInventoryItemVisibility(id, isVisible) {
        super.setInventoryItemVisibility(id, isVisible);
        this.catalogTechniqueAttributeHandler.setId(id);
        this.catalogTechniqueAttributeHandler.setVisibilityAttribute(isVisible);
        if (!isVisible) {
            this.catalogTechniqueAttributeHandler.clearTechniqueInfo();
            this.attrHandler.addUpdate(this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectName")), "");
            this.attrHandler.addUpdate(this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectIsOn")), "0");
        }
    }

    // Catalog cards already show every technique's full stats up front - there's
    // nothing left to populate on select (matches TechniqueInspectPopupAttributeHandler).
    setSelectedItemData(selectedItemName) {}
}

PerkTechniqueInspectPopupAttributeHandler.prototype.applyCart = function () {
    let selectedNames = this.keptSelection || [];
    InspectCart.write(this.attrHandler, { s: "Perk", e: [] });
    InspectCart.writeLines(this.attrHandler, makePerkCartLines(selectedNames));
    this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectedList"), selectedNames.length > 0 ? selectedNames.join(";") : "0");
    this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectAddType"), new Set(selectedNames).size > 1 ? "Add Perks" : "Add Perk");
};

class PerkTechniqueInspectionPopup extends InspectionPopup {
    // Own dedicated repeater - selectItem/addItem/open (InspectionPopup) all key
    // off this.inspectPopupInventoryId already, matching TechniqueInspectionPopup's
    // own override for the same reason.
    constructor(attributeHandler) {
        super(attributeHandler);
        this.inspectPopupInventoryId = "TechPopupValues";
    }

    setup(attrHandler) {
        this.inspectPopupAttrHandler = new PerkTechniqueInspectPopupAttributeHandler(attrHandler);
    }

    // See InspectionPopup.openTechniqueCatalog (shared with the technique catalog);
    // the perk worker's draft backs this popup's Perk Points snapshot.
    open(inventoryTitle, inventoryItems, addType) {
        this.openTechniqueCatalog(inventoryTitle, inventoryItems, addType, new WuxPerkWorkerBuild().attrBuildDraft);
    }

    // Selects the clicked perk card (toggleSelectedItem), with the selection, the
    // perk points and what the character already has fetched first.
    selectItem(selectedId) {
        this.attributeHandler.addRepeatingSection(this.inspectPopupInventoryId);
        let repeater = this.attributeHandler.getRepeatingSection(this.inspectPopupInventoryId);
        let nameVar = repeater.getFieldName(selectedId, WuxDef.GetVariable("Popup_ItemSelectName"));
        this.attributeHandler.addMod(nameVar);
        this.changeSelection((handler, attrHandler, owned, skillRanks, selectedRaw) =>
            handler.toggleSelectedItem(selectedId, attrHandler.parseString(nameVar), selectedRaw, owned, skillRanks));
    }

    // The Selected sidebar's remove (WuxWorkerInspectPopup.RemoveCartEntry): the
    // same toggle as selectItem for a perk known by name. rowId is its row when the
    // current filter lists it, else undefined. Removing Skill Points drops every rank.
    toggleNamedItem(itemName, rowId) {
        if (itemName === SKILL_POINTS_PERK) {
            this.setRankedCount(0);
            return;
        }
        this.changeSelection((handler, attrHandler, owned, skillRanks, selectedRaw) =>
            handler.toggleSelectedItem(rowId, itemName, selectedRaw, owned, skillRanks));
    }

    // The Selected sidebar's - and +, or typed amount, on Skill Points: its ranks in the selection.
    setRankedCount(count) {
        this.changeSelection((handler, attrHandler, owned, skillRanks, selectedRaw) => {
            let names = InspectCart.parseSelectedNames(selectedRaw).filter(name => name !== SKILL_POINTS_PERK);
            for (let i = 0; i < count; i++) names.push(SKILL_POINTS_PERK);
            if (handler.refusePerkSelection(names, owned, skillRanks)) {
                // A typed amount goes back to what is selected.
                InspectCart.writeLines(attrHandler, makePerkCartLines(InspectCart.parseSelectedNames(selectedRaw)));
                return;
            }
            handler.writePerkSelection(names, owned, skillRanks);
        });
    }

    changeSelection(change) {
        let inspectPopup = this;
        let selectedListVar = WuxDef.GetVariable("Popup_InspectSelectedList");
        let worker = new WuxPerkWorkerBuild();
        this.attributeHandler.addRepeatingSection(this.inspectPopupInventoryId);
        addOwnedPerkMods(this.attributeHandler);
        this.attributeHandler.addMod([selectedListVar, worker.attrMax, WuxDef.GetVariable("Popup_InspectDraftSnapshot"), WuxDef.GetVariable("Popup_Cart"),
            WuxDef.GetVariable("Popup_PerkView"), WuxDef.GetVariable("Popup_PerkView", "state")]);
        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            inspectPopup.setup(attrHandler);
            change(inspectPopup.inspectPopupAttrHandler, attrHandler, readOwnedPerkNames(attrHandler),
                attrHandler.parseInt(WuxDef.GetVariable("AdvancementSkill")), attrHandler.parseString(selectedListVar));
        });
    }

    // A locked awakening's Take button: takes the skill it needs, then unlocks the
    // view in place (the button only shows when nothing else is missing). The builder's
    // action update waits for the popup to close (tookskill, as in the style popup).
    takeSkill(skillDefinition) {
        let stateVar = WuxDef.GetVariable("Popup_PerkView", "state");
        this.attributeHandler.addMod(stateVar);
        WuxWorkerSkills.TakeSkill(this.attributeHandler, skillDefinition);
        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            attrHandler.addUpdate(WuxDef.GetVariable("Popup_StyleView", "tookskill"), "on");
            if (attrHandler.parseString(stateVar) === "locked") attrHandler.addUpdate(stateVar, "open");
            attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView", "lock"), " ");
            attrHandler.addUpdate(WuxDef.GetVariable("Popup_PerkView", "takeshow"), "0");
        });
    }

    // Takes every perk in the selection: Skill Points ranks, Branch perks (with their
    // styles and affinities, WuxWorkerPerks.ApplyBranchPerkChanges, which also drops
    // one whose required perk isn't taken) and Perk Techniques (a RepeatingPerks row
    // each). Perks already taken are skipped.
    addItem() {
        let inspectPopup = this;
        let skillManager = new WuxWorkerBuildManager(["Skill"]);
        skillManager.setupAttributeHandlerForPointUpdate(this.attributeHandler);
        let styleRepeater = WuxWorkerPerks.AddBranchPerkMods(this.attributeHandler);
        addOwnedPerkMods(this.attributeHandler);
        addStyleSkillMods(this.attributeHandler);
        this.attributeHandler.addMod([
            WuxDef.GetVariable("Popup_InspectSelectedList"),
            WuxDef.GetVariable("Affinity"), WuxDef.GetVariable("Ancestry")
        ]);

        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            inspectPopup.setup(attrHandler);
            let selectedNames = InspectCart.parseSelectedNames(attrHandler.parseString(WuxDef.GetVariable("Popup_InspectSelectedList")));
            let owned = readOwnedPerkNames(attrHandler);

            let skillRanks = selectedNames.filter(name => name === SKILL_POINTS_PERK).length;
            if (skillRanks > 0) {
                let skillVar = WuxDef.GetVariable("AdvancementSkill");
                let newRanks = attrHandler.parseInt(skillVar) + skillRanks;
                attrHandler.addUpdate(skillVar, newRanks);
                let worker = new WuxPerkWorkerBuild();
                worker.setBuildStatsDraft(attrHandler);
                worker.updateBuildStats(attrHandler, skillVar, newRanks);
                worker.updatePoints(attrHandler);
                skillManager.setAttributeHandlerPoints(attrHandler);
            }

            // The action update queued below also covers a skill taken in the popup.
            attrHandler.addUpdate(WuxDef.GetVariable("Popup_StyleView", "tookskill"), "0");
            let takenSkills = readTakenStyleSkills(attrHandler);
            let branchChanges = new Map();
            let ancestry = attrHandler.parseString(WuxDef.GetVariable("Ancestry"));
            let affinity = attrHandler.parseString(WuxDef.GetVariable("Affinity"));
            let userElements = [affinity].concat(attrHandler.parseString(WuxDef.GetVariable("AdvancedAffinity")).split(";").map(s => s.trim()));
            new Set(selectedNames).forEach(name => {
                let perk = WuxPerks.Get(name);
                if (perk == undefined || perk.group !== "Branch Perks" || owned.has(name)) return;
                let humanRule = HUMAN_ONLY_PERKS[name];
                if (perk.element && !userElements.includes(perk.element)) return;
                if (perk.skill && !takenSkills.has(perk.skill)) return;
                if (humanRule != undefined && (ancestry !== "Human"
                    || (humanRule.unaspected && !["", "0", "None", "Unaspected"].includes(affinity)))) return;
                if (SPIRIT_ONLY_PERKS.includes(name) && ancestry !== "Spirit") return;
                branchChanges.set(name, true);
            });
            if (branchChanges.size > 0) {
                WuxWorkerPerks.ApplyBranchPerkChanges(attrHandler, branchChanges, styleRepeater);
            }

            new Set(selectedNames).forEach(itemName => {
                let perk = WuxPerks.Get(itemName);
                if (perk == undefined || perk.group !== "Perk Technique") return;
                if (owned.has(itemName)) {
                    Debug.Log(`Skipping ${itemName} - already learned`);
                    return;
                }
                if (SPIRIT_ONLY_PERKS.includes(itemName) && ancestry !== "Spirit") return;
                inspectPopup.performAddItem(attrHandler, itemName);
                owned.add(itemName);
            });
        });
        WuxWorkerSkills.UpdateKeySkills(this.attributeHandler);
        WuxWorkerActions.UpdateAllActionsFromMenu(this.attributeHandler);
    }

    // A row in RepeatingPerks for each technique the perk grants, and its cost once.
    performAddItem(attrHandler, itemName) {
        Debug.Log(`Adding Perk Technique ${itemName}`);
        let perk = WuxPerks.Get(itemName);
        if (perk == undefined) return;
        let repeater = attrHandler.getRepeatingSection("RepeatingPerks");
        WuxWorkerPerks.GetPerkTechniqueNames(perk).forEach(techniqueName => {
            let technique = WuxTechs.Get(techniqueName);
            if (technique == undefined) return;
            let newRowId = repeater.generateRowId();
            attrHandler.addUpdate(repeater.getFieldName(newRowId, WuxDef.GetVariable("Forme_Name")), technique.name);
            // Populates the row's full technique card (header/effects) -
            // same shared helper (and "Action"-prefixed fields) the Learned Styles
            // list uses for its own newly-learned rows.
            WuxWorkerStyles.PopulateStyleTechniqueDisplay(attrHandler, repeater, newRowId, technique.name);
        });
        let perkAttr = perk.createDefinition(WuxDef.Get("Perk")).getVariable();
        let worker = new WuxPerkWorkerBuild();
        worker.setBuildStatsDraft(attrHandler);
        worker.updateBuildStats(attrHandler, perkAttr, perk.cost);
        worker.updatePoints(attrHandler);
        attrHandler.addUpdate(WuxDef.GetVariable("Action_PerkIsVisible"), "on");
    }
}

class TechniqueInspectionPopup extends InspectionPopup {
    // Its own dedicated repeater ("TechPopupValues", never "ItemPopupValues") -
    // selectItem/addItem/open below all key off this.inspectPopupInventoryId
    // already, so overriding it here is enough to redirect them without touching
    // their bodies.
    constructor(attributeHandler) {
        super(attributeHandler);
        this.inspectPopupInventoryId = "TechPopupValues";
    }

    setup(attrHandler) {
        this.inspectPopupAttrHandler = new TechniqueInspectPopupAttributeHandler(attrHandler);
    }

    // See InspectionPopup.openTechniqueCatalog (shared with the perk catalog); the
    // style worker's draft backs this popup's Style Points snapshot.
    // styleView (optional, makeStyleView): open the catalog on one style.
    // jobView (optional, makeJobView): open the catalog on one job.
    open(inventoryTitle, inventoryItems, addType, styleView, jobView) {
        this.styleView = styleView;
        this.jobView = jobView;
        this.openTechniqueCatalog(inventoryTitle, inventoryItems, addType,
            new WuxStyleWorkerBuild().attrBuildDraft);
    }

    // Overrides the base class's single-select selectItem: a card's Select toggles
    // its whole style in the selection (toggleSelectedItem,
    // TechniqueInspectPopupAttributeHandler), so this also fetches the selected
    // list, the learned styles, every catalog row's name (to light up all of the
    // style's cards) and the points data for the live preview.
    selectItem(selectedId) {
        let inspectPopup = this;
        let nameVar = WuxDef.GetVariable("Popup_ItemSelectName");
        this.attributeHandler.addRepeatingSection(this.inspectPopupInventoryId);
        this.attributeHandler.getRepeatingSection(this.inspectPopupInventoryId).addFieldNames([nameVar]);
        let repeater = this.attributeHandler.getRepeatingSection(this.inspectPopupInventoryId);
        let inventoryItemNameVar = repeater.getFieldName(selectedId, nameVar);
        this.addSelectionMods();
        this.attributeHandler.addMod(inventoryItemNameVar);

        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            inspectPopup.setup(attrHandler);
            inspectPopup.toggleStyle(attrHandler, selectedId, attrHandler.parseString(inventoryItemNameVar));
        });
    }

    // The Selected sidebar's remove (WuxWorkerInspectPopup.RemoveCartEntry): the
    // same toggle as selectItem, for a style known by its key.
    toggleNamedItem(itemName, rowId) {
        let inspectPopup = this;
        this.attributeHandler.addRepeatingSection(this.inspectPopupInventoryId);
        this.attributeHandler.getRepeatingSection(this.inspectPopupInventoryId).addFieldNames([WuxDef.GetVariable("Popup_ItemSelectName")]);
        this.addSelectionMods();

        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            inspectPopup.setup(attrHandler);
            inspectPopup.toggleStyle(attrHandler, rowId, itemName);
        });
    }

    // A locked style's Take button: takes the skill, then redraws the view as it
    // now stands (the style can be selected). The builder's action update waits for
    // the popup to close (tookskill, read by closePopup).
    takeSkill(skillDefinition) {
        let inspectPopup = this;
        this.attributeHandler.addRepeatingSection(this.inspectPopupInventoryId);
        this.attributeHandler.getRepeatingSection(this.inspectPopupInventoryId).addFieldNames([WuxDef.GetVariable("Popup_ItemSelectName")]);
        this.addSelectionMods();
        WuxWorkerSkills.TakeSkill(this.attributeHandler, skillDefinition);

        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            inspectPopup.setup(attrHandler);
            attrHandler.addUpdate(WuxDef.GetVariable("Popup_StyleView", "tookskill"), "on");
            let handler = inspectPopup.inspectPopupAttrHandler;
            // Still searching: no skill tab lights up (writeStyleViewHeader).
            if (attrHandler.parseString(getCatalogSearchVariable(WuxDef._max)) == "on") handler.search = {};
            handler.styleView = makeStyleView(attrHandler,
                attrHandler.parseString(WuxDef.GetVariable("Popup_StyleView")), attrHandler.parseString(WuxDef.GetVariable("Popup_StyleView", "skill")));
            handler.writeStyleViewHeader(handler.styleView);
            handler.writeStyleViewState(InspectCart.parseSelectedNames(attrHandler.parseString(WuxDef.GetVariable("Popup_InspectSelectedList"))));
            WuxWorkerStyles.WriteStyleFlags(attrHandler, readLearnedStyleKeys(attrHandler));
        });
    }

    addSelectionMods() {
        let worker = new WuxStyleWorkerBuild();
        addLearnedStyleSetSection(this.attributeHandler);
        addStyleSkillMods(this.attributeHandler);
        this.attributeHandler.addMod([WuxDef.GetVariable("Popup_InspectSelectedList"), worker.attrMax,
            WuxDef.GetVariable("Popup_InspectDraftSnapshot"), WuxDef.GetVariable("Popup_Cart"),
            WuxDef.GetVariable("Popup_InspectSelectType", "StyleView"),
            WuxDef.GetVariable("Popup_StyleView"), WuxDef.GetVariable("Popup_StyleView", "skill"),
            getCatalogSearchVariable(WuxDef._max)]);
    }

    toggleStyle(attrHandler, rowId, itemName) {
        let nameVar = WuxDef.GetVariable("Popup_ItemSelectName");
        let repeater = attrHandler.getRepeatingSection(this.inspectPopupInventoryId);
        let rowNames = repeater.ids.map(id => ({ id: id, name: attrHandler.parseString(repeater.getFieldName(id, nameVar)) }));
        this.inspectPopupAttrHandler.takenSkills = readTakenStyleSkills(attrHandler);
        if (attrHandler.parseString(WuxDef.GetVariable("Popup_InspectSelectType", "StyleView")) == "on") {
            this.inspectPopupAttrHandler.styleView = makeStyleView(attrHandler,
                attrHandler.parseString(WuxDef.GetVariable("Popup_StyleView")), attrHandler.parseString(WuxDef.GetVariable("Popup_StyleView", "skill")));
        }
        this.inspectPopupAttrHandler.toggleSelectedItem(rowId, itemName,
            attrHandler.parseString(WuxDef.GetVariable("Popup_InspectSelectedList")), readLearnedStyleKeys(attrHandler), rowNames);
    }

    // Overrides the base class's single-item addItem: learns every style in
    // Popup_InspectSelectedList, skipping any the character already knows.
    addItem() {
        let inspectPopup = this;
        let worker = new WuxStyleWorkerBuild();
        addLearnedStyleSetSection(this.attributeHandler);
        addStyleSkillMods(this.attributeHandler);
        this.attributeHandler.addMod([worker.attrMax, worker.attrBuildDraft, WuxDef.GetVariable("Popup_InspectSelectedList")]);

        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            inspectPopup.setup(attrHandler);
            let entries = InspectCart.parseSelectedNames(attrHandler.parseString(WuxDef.GetVariable("Popup_InspectSelectedList")));
            let selectedKeys = entries.filter(entry => !entry.startsWith("-"));
            let forgetKeys = entries.filter(entry => entry.startsWith("-")).map(entry => entry.slice(1));
            let learnedStyleKeys = readLearnedStyleKeys(attrHandler);
            let takenSkills = readTakenStyleSkills(attrHandler);

            let worker = new WuxStyleWorkerBuild();
            worker.setBuildStatsDraft(attrHandler);
            // Styles to forget ("-" entries): their rows and build entries go first.
            let repeater = attrHandler.getRepeatingSection("RepeatingStyleSets");
            let formeNameVar = WuxDef.GetVariable("Forme_Name");
            forgetKeys.filter(key => learnedStyleKeys.has(key)).forEach(key => {
                Debug.Log(`Forgetting Style ${key}`);
                repeater.ids.filter(id => attrHandler.parseString(repeater.getFieldName(id, formeNameVar)) === key)
                    .forEach(id => repeater.removeId(id));
                worker.removeLearnedStyle(key);
                learnedStyleKeys.delete(key);
            });
            worker.revertBuildStatsDraft(attrHandler);
            selectedKeys.forEach(name => {
                let styleKey = WuxStyleSets.ResolveKey(name);
                if (styleKey == undefined || learnedStyleKeys.has(styleKey)) {
                    Debug.Log(`Skipping ${name} - already learned or not a style`);
                    return;
                }
                if (!WuxStyleSets.CanLearn(styleKey, takenSkills)) {
                    Debug.Log(`Skipping ${name} - none of its skills are taken`);
                    return;
                }
                inspectPopup.performAddStyle(attrHandler, worker, styleKey);
                learnedStyleKeys.add(styleKey);
            });
            worker.updatePoints(attrHandler);
            attrHandler.addUpdate(WuxDef.GetVariable("Action_StyleIsVisible"), learnedStyleKeys.size > 0 ? "on" : "0");
            // The action update queued below also covers a skill taken in the popup.
            attrHandler.addUpdate(WuxDef.GetVariable("Popup_StyleView", "tookskill"), "0");
            WuxWorkerStyles.WriteStyleFlags(attrHandler, learnedStyleKeys);
        });
        WuxWorkerSkills.UpdateKeySkills(this.attributeHandler);
        WuxWorkerActions.UpdateAllActionsFromMenu(this.attributeHandler);
    }

    performAddItem(attrHandler, itemName) {
        let styleKey = WuxStyleSets.ResolveKey(itemName);
        if (styleKey == undefined) {
            return;
        }
        let worker = new WuxStyleWorkerBuild();
        worker.setBuildStatsDraft(attrHandler);
        this.performAddStyle(attrHandler, worker, styleKey);
        worker.updatePoints(attrHandler);
    }

    // One new Learned Styles row plus the style's build-stat entry (1 point, and
    // every technique it grants - WuxStyleWorkerBuild.initializeData).
    performAddStyle(attrHandler, worker, styleKey) {
        if (WuxStyleSets.IsPerkStyle(styleKey)) {
            Debug.Log(`${styleKey} only comes with its Awakening perk`);
            return;
        }
        Debug.Log(`Adding Style ${styleKey}`);
        WuxWorkerStyles.WriteStyleSetRow(attrHandler, attrHandler.getRepeatingSection("RepeatingStyleSets"), undefined, styleKey);
        worker.addLearnedStyle(attrHandler, styleKey);
        attrHandler.addUpdate(WuxDef.GetVariable("Action_StyleIsVisible"), "on");
    }
}
// The job view's popup: the technique catalog, whose Learn button learns and
// unlearns the selected jobs (getOpenInspectionPopups picks it while the job view
// is open).
class JobInspectionPopup extends TechniqueInspectionPopup {
    addItem() {
        WuxWorkerJobs.ApplyJobSelection(this.attributeHandler);
    }
}
class ItemInspectionPopup extends InspectionPopup {
    setup(attrHandler) {
        this.inspectPopupAttrHandler = new ItemInspectPopupAttributeHandler(attrHandler);
    }

    // See InspectionPopup.openItemCatalog (shared by all 7 item catalogs).
    open(inventoryTitle, inventoryItems, addType, itemCache) {
        this.openItemCatalog(inventoryTitle, inventoryItems, addType, itemCache);
    }

    selectItem(selectedId) {
        this.attributeHandler.addMod(WuxDef.GetVariable("Jin"));
        super.selectItem(selectedId);
    }

    // What adding to this catalog's Gear page list reads first, and adding one of an item to
    // it: shared by Add Items, Purchase Items and a finished crafting project
    // (WuxWorkerInspectPopup.CollectCraftingProject).
    addListMods() {
        this.attributeHandler.addMod(WuxDef.GetVariable("EquipmentSlots"));
        this.attributeHandler.addMod(WuxDef.GetVariable("Equipment", WuxDef._build));
        this.attributeHandler.addMod(WuxDef.GetVariable("Equipment", WuxDef._build + WuxDef._max));
        this.attributeHandler.addMod(WuxDef.GetVariable("Gear_AutoEquipItems"));
        this.attributeHandler.addMod(WuxDef.GetVariable("Gear_EquipmentSlot", WuxDef._gear));
        this.attributeHandler.addRepeatingSection("RepeatingEquipment");
        this.attributeHandler.getRepeatingSection("RepeatingEquipment").addFieldNames([this.getGearVariable("ItemName"), this.getGearVariable("ItemIsVisible"), this.getGearVariable("ItemCount")]);
        this.attributeHandler.addRepeatingSection("RepeatingSyncedEquipment");
        this.attributeHandler.getRepeatingSection("RepeatingSyncedEquipment").addFieldNames([this.getGearVariable("ItemName"), this.getGearVariable("ItemIsVisible"), this.getGearVariable("ItemCount")]);
        WuxWorkerActions.UpdateAllActionsFromMenu(this.attributeHandler);
    }

    addToList(attrHandler, item) {
        this.performAddSelectedInspectElementEquipment(attrHandler, item);
    }

    addItem() {
        this.attributeHandler.addMod(WuxDef.GetVariable("Popup_InspectAddType"));
        this.addListMods();
        this.forEachSelectedItem((attrHandler, itemName, count) => {
            for (let i = 0; i < count; i++) {
                this.performAddItem(attrHandler, itemName);
            }
        });
    }

    addItem2() {
        this.attributeHandler.addMod(WuxDef.GetVariable("Popup_InspectAddType", "2"));
        this.attributeHandler.addMod(WuxDef.GetVariable("Jin"));
        this.addListMods();
        this.purchaseSelectedItems();
    }

    performAddItem(attrHandler, itemName) {
        Debug.Log(`Adding Inspect Element ${itemName}`);
        switch (attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType"))) {
            case "Add Items": {
                let item = WuxItems.Get(itemName);
                if (item == undefined) break;
                this.performAddSelectedInspectElementEquipment(attrHandler, item);
                break;
            }
        }
    }

    performAddItem2(attrHandler, itemName) {
        Debug.Log(`Purchasing Inspect Element ${itemName}`);
        switch (attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType", "2"))) {
            case "Purchase Items": {
                let item = WuxItems.Get(itemName);
                if (item == undefined) break;
                this.performAddSelectedInspectElementEquipment(attrHandler, item);
                break;
            }
        }
    }

    performAddSelectedInspectElementEquipment(attrHandler, item) {
        let existingRepeater = attrHandler.getRepeatingSection("RepeatingEquipment");
        let itemNameVar = this.getGearVariable("ItemName");
        let itemCountVar = this.getGearVariable("ItemCount");
        let duplicateId = null;
        existingRepeater.iterate(function (id) {
            if (attrHandler.parseString(existingRepeater.getFieldName(id, itemNameVar)) === item.name) {
                duplicateId = id;
                return true;
            }
        });
        if (duplicateId != null) {
            Debug.Log(`Equipment ${item.name} already owned, incrementing count`);
            let countField = existingRepeater.getFieldName(duplicateId, itemCountVar);
            // Never written means the one it came with; 0 is a row that was stepped down to none.
            let currentCount = attrHandler.parseString(countField) === "" ? 1 : attrHandler.parseInt(countField);
            attrHandler.addUpdate(countField, currentCount + 1);
            if (attrHandler.parseString(existingRepeater.getFieldName(duplicateId, this.getGearVariable("ItemIsVisible"))) !== "on") {
                attrHandler.addUpdate(existingRepeater.getFieldName(duplicateId, this.getGearVariable("ItemIsVisible")), "on");
                attrHandler.addUpdate(WuxDef.GetVariable("Gear_EquipmentIsVisible"), "on");
            }
            return;
        }

        const willAutoEquip = WuxWorkerGear.CanAutoEquipGear(attrHandler, item);
        Debug.Log(`Adding Equipment ${item.name} (autoEquip: ${willAutoEquip})`);

        // One list (Gear page Equipment): the new row goes in either way, flagged as
        // equipped when it is being auto-equipped (WuxWorkerGear.ToggleEquipRow).
        let repeater = new WorkerRepeatingSectionHandler("RepeatingEquipment");
        let newRowId = repeater.generateRowId();
        this.performAddSelectedInspectElementItem(attrHandler, repeater, newRowId, item);
        attrHandler.addUpdate(repeater.getFieldName(newRowId, WuxDef.GetVariable("Gear_ItemIsEquipped")), willAutoEquip ? "on" : "0");
        // Makes this row visible to existingRepeater's own iterate()/ids for
        // the rest of THIS cycle - needed when this function is called
        // multiple times in a row for the same item (adding several units at
        // once), so the 2nd+ call's duplicate check above actually finds it
        // instead of creating a separate row per unit.
        existingRepeater.ids.push(newRowId);
        attrHandler.addUpdate(WuxDef.GetVariable("Gear_EquipmentIsVisible"), "on");

        if (!willAutoEquip) {
            let equipBuildVar = WuxDef.GetVariable("Equipment", WuxDef._build);
            let equipBuild = [];
            try { equipBuild = JSON.parse(attrHandler.parseString(equipBuildVar)); } catch (e) {}
            if (!Array.isArray(equipBuild)) equipBuild = [];
            let slotOpenState = equipBuild.length >= attrHandler.parseInt(WuxDef.GetVariable("EquipmentSlots")) ? "on" : "0";
            let slotOpenVar = this.getGearVariable("ItemSlotOpen");
            attrHandler.addUpdate(repeater.getFieldName(newRowId, slotOpenVar), slotOpenState);
            existingRepeater.iterate(function (id) {
                attrHandler.addUpdate(existingRepeater.getFieldName(id, slotOpenVar), slotOpenState);
            });
        }

        let equipBuildMaxVar = WuxDef.GetVariable("Equipment", WuxDef._build + WuxDef._max);
        let equipBuildMax = [];
        try { equipBuildMax = JSON.parse(attrHandler.parseString(equipBuildMaxVar)); } catch (e) {}
        if (!Array.isArray(equipBuildMax)) equipBuildMax = [];
        equipBuildMax.push(item.name);
        attrHandler.addUpdate(equipBuildMaxVar, JSON.stringify(equipBuildMax));

        if (willAutoEquip) {
            WuxWorkerGear.AutoEquipGear(attrHandler, item, existingRepeater);
        }
    };
    performAddSelectedInspectElementConsumable(attrHandler, item) {
        Debug.Log(`Adding Consumable ${item.name}`);

        let existingRepeater = attrHandler.getRepeatingSection("RepeatingConsumables");
        let itemNameVar = this.getGearVariable("ItemName");
        let itemCountVar = this.getGearVariable("ItemCount");
        let itemIsVisibleVar = this.getGearVariable("ItemIsVisible");
        let duplicateId = null;
        existingRepeater.iterate(function (id) {
            if (attrHandler.parseString(existingRepeater.getFieldName(id, itemNameVar)) === item.name) {
                duplicateId = id;
                return true;
            }
        });

        // Evaluated once per unit. Reads Gear_ConsumableSlot's build through attrHandler,
        // which sees this cycle's pending updates, so each unit of a multi-unit add
        // re-checks against the slots the previous units just filled.
        const willAutoEquip = WuxWorkerGear.CanAutoEquipConsumable(attrHandler);
        Debug.Log(`Adding Consumable ${item.name} (autoEquip: ${willAutoEquip}, owned: ${duplicateId != null})`);

        let rowRepeater = existingRepeater;
        let rowId = duplicateId;
        let isNewRow = duplicateId == null;

        if (isNewRow) {
            rowRepeater = new WorkerRepeatingSectionHandler("RepeatingConsumables");
            rowId = rowRepeater.generateRowId();
            this.performAddSelectedInspectElementItem(attrHandler, rowRepeater, rowId, item);
            this.performAddSelectedInspectElementTechnique(attrHandler, rowRepeater, rowId, item.technique);
            // Makes this row visible to existingRepeater's own iterate()/ids for the
            // rest of THIS cycle - needed when this function is called multiple times
            // in a row for the same item (adding several units at once), so the 2nd+
            // call's duplicate check above actually finds it instead of creating a
            // separate row per unit.
            existingRepeater.ids.push(rowId);

            let consuBuildMaxVar = WuxDef.GetVariable("Gear_ConsumableSlot", WuxDef._build + WuxDef._max);
            let consuBuildMax = [];
            try { consuBuildMax = JSON.parse(attrHandler.parseString(consuBuildMaxVar)); } catch (e) {}
            if (!Array.isArray(consuBuildMax)) consuBuildMax = [];
            consuBuildMax.push(item.name);
            attrHandler.addUpdate(consuBuildMaxVar, JSON.stringify(consuBuildMax));
        }

        let countField = rowRepeater.getFieldName(rowId, itemCountVar);
        if (willAutoEquip) {
            // The unit goes straight into an equipped slot, so the stored row must not
            // also hold a copy of it. A brand-new row's count input defaults to 1 in the
            // sheet HTML, so it has to be written to 0 explicitly or this unit would
            // exist twice (once equipped, once in storage).
            if (isNewRow) {
                attrHandler.addUpdate(countField, 0);
                attrHandler.addUpdate(rowRepeater.getFieldName(rowId, itemIsVisibleVar), "0");
            }
            WuxWorkerGear.AutoEquipConsumable(attrHandler, item, existingRepeater, this.consuItemCountAttrMap);
            return;
        }

        // No free slot: the unit goes into storage.
        let storedCount = isNewRow ? 0 : (attrHandler.parseInt(countField) || 0);
        attrHandler.addUpdate(countField, storedCount + 1);
        attrHandler.addUpdate(rowRepeater.getFieldName(rowId, itemIsVisibleVar), "on");
        attrHandler.addUpdate(WuxDef.GetVariable("Gear_ConsumableIsVisible"), "on");

        let consuBuildVar = WuxDef.GetVariable("Gear_ConsumableSlot", WuxDef._build);
        let consuBuild = [];
        try { consuBuild = JSON.parse(attrHandler.parseString(consuBuildVar)); } catch (e) {}
        if (!Array.isArray(consuBuild)) consuBuild = [];
        let slotOpenState = consuBuild.length >= attrHandler.parseInt(WuxDef.GetVariable("ConsumableSlots")) ? "on" : "0";
        let slotOpenVar = this.getGearVariable("ItemSlotOpen");
        existingRepeater.iterate(function (id) {
            attrHandler.addUpdate(existingRepeater.getFieldName(id, slotOpenVar), slotOpenState);
        });
    };
    getGearVariable(variable, suffix) {
        let baseDefinition = WuxDef.Get("Gear");
        return baseDefinition.getVariable(`-${WuxDef.GetVariable(variable, suffix)}`);
    };
    // Populates the full item card (name/group/bulk/value/description/traits(+tooltip)/
    // craft(+tooltip) - ItemDataAttributeHandler.setSharedItemInfo, WJS-Service.js)
    // for a newly-added row in any of the "owned item" repeaters (Equipment,
    // SyncedEquipment, Gear, Consumables, Foods, Goods) - baseDefinition "Gear"
    // (not "Action") matches what these repeaters' rows have always used.
    // setSharedItemInfo (not setItemInfo) deliberately - setItemInfo would also
    // eagerly write the item's own embedded technique under this same "Gear"
    // prefix, which the new Show/Hide Effects display (printCatalogItemTechniqueSection,
    // WuxGS-Base.js) doesn't read - that technique is instead populated lazily,
    // under the universal "Action" prefix, by populateItemAssociatedTechnique
    // only once its row's Show Effects button is clicked.
    performAddSelectedInspectElementItem(attrHandler, repeater, newRowId, item) {
        const field = (name, suffix) => repeater.getFieldName(newRowId, this.getGearVariable(name, suffix));

        attrHandler.addUpdate(field("ItemIsVisible"), "on");
        attrHandler.addUpdate(field("ItemSubGroup"), item.group === "Apparel" ? (item.category || "") : "");

        let itemDataAttributeHandler = new ItemDataAttributeHandler(attrHandler, "Gear");
        itemDataAttributeHandler.setRepeaterData(repeater, newRowId);
        itemDataAttributeHandler.setSharedItemInfo(item);

        // Show/Hide Effects button visibility only - piggybacked onto ItemName's
        // (otherwise-unused) max slot, same convention as the item catalog
        // (ItemInspectPopupAttributeHandler.setInventoryItemData, this file).
        let hasAssociatedTechnique = item.itemType == "UsableItem" &&
            (item.hasTechnique || (item.getCommonTechniques && item.getCommonTechniques().length > 0));
        attrHandler.addUpdate(field("ItemName", WuxDef._max), hasAssociatedTechnique ? "on" : "0");
    };
    performAddSelectedInspectElementTechnique(attrHandler, repeater, newRowId, technique) {
        // Defensive - a caller passing item.technique for something that isn't
        // actually a UsableItemData (e.g. WuxItems.Get's "not found" fallback,
        // which is a plain ItemData with no .technique property at all) would
        // otherwise crash inside setTechniqueInfo/setTechniqueHeaderInfo trying
        // to read technique.name.
        if (technique == undefined) {
            return;
        }
        let techniqueItemAttributeHandler = new TechniqueDataAttributeHandler(attrHandler, "Action");
        techniqueItemAttributeHandler.setRepeaterData(repeater);
        techniqueItemAttributeHandler.setId(newRowId);
        techniqueItemAttributeHandler.setTechniqueInfo(technique, true);
        techniqueItemAttributeHandler.setVisibilityAttribute(true);
    };
    getEquipMenuText(item) {
        switch (item.group) {
            case "Head Gear":
                return WuxDef.GetTitle("Gear_EquipHead");
            case "Face Gear":
                return WuxDef.GetTitle("Gear_EquipFace");
            case "Chest Gear":
                return WuxDef.GetTitle("Gear_EquipChest");
            case "Arm Gear":
                return WuxDef.GetTitle("Gear_EquipArm");
            case "Leg Gear":
                return WuxDef.GetTitle("Gear_EquipLeg");
            case "Foot Gear":
                return WuxDef.GetTitle("Gear_EquipFoot");
        }

        return WuxDef.GetTitle("Gear_Equip");
    };
}

class ConsumablesInspectPopupAttributeHandler extends ItemInspectPopupAttributeHandler {
    constructor(attributeHandler) {
        super(attributeHandler);
        this.titleDefinitionName = "Popup_ConsumablesInspectionName";
    }
}

class ConsumablesInspectionPopup extends ItemInspectionPopup {
    setup(attrHandler) {
        this.inspectPopupAttrHandler = new ConsumablesInspectPopupAttributeHandler(attrHandler);
    }

    // The equipment catalog's Add Items (performAddItem2 below is its Purchase Items),
    // for the consumables in the same cart: they go to storage or the belt, not the
    // equipment list. The Owned Consumables popup adds this way too.
    performAddItem(attrHandler, itemName) {
        if (attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType")) !== "Add Items") return;
        let item = WuxItems.Get(itemName);
        if (item == undefined) return;
        this.performAddSelectedInspectElementConsumable(attrHandler, item);
    }

    addListMods() {
        this.attributeHandler.addMod(WuxDef.GetVariable("ConsumableSlots"));
        this.attributeHandler.addMod(WuxDef.GetVariable("Gear_ConsumableSlot", WuxDef._build));
        this.attributeHandler.addMod(WuxDef.GetVariable("Gear_ConsumableSlot", WuxDef._build + WuxDef._max));
        this.attributeHandler.addMod(WuxDef.GetVariable("Gear_AutoEquipItems"));
        this.consuItemCountAttrMap = WuxWorkerGear.BuildConsuItemCountMap(this.attributeHandler);
        this.attributeHandler.addRepeatingSection("RepeatingConsumables");
        this.attributeHandler.getRepeatingSection("RepeatingConsumables").addFieldNames([this.getGearVariable("ItemName"), this.getGearVariable("ItemIsVisible"), this.getGearVariable("ItemCount")]);
    }

    addToList(attrHandler, item) {
        this.performAddSelectedInspectElementConsumable(attrHandler, item);
    }

    addItem() {
        this.attributeHandler.addMod(WuxDef.GetVariable("Popup_InspectAddType"));
        this.addListMods();
        // forEachSelectedItem (ItemInspectionPopup, not the base class's single-
        // select InspectionPopup.prototype.addItem) - this popup type's attribute
        // handler shares ItemInspectPopupAttributeHandler's quantity-based
        // selection (Popup_ItemSelectCount), which never sets Popup_InspectSelectId
        // (setSelectedItem/setSelectedItemData are no-ops there) - the old
        // single-select base method would read an empty selectedIdVar, resolve to
        // a garbage itemName, and crash trying to add whatever WuxItems.Get's
        // "not found" fallback returns (it has no .technique).
        this.forEachSelectedItem((attrHandler, itemName, count) => {
            for (let i = 0; i < count; i++) {
                this.performAddItem(attrHandler, itemName);
            }
        });
    }

    addItem2() {
        this.attributeHandler.addMod(WuxDef.GetVariable("Popup_InspectAddType", "2"));
        this.attributeHandler.addMod(WuxDef.GetVariable("Jin"));
        this.addListMods();
        // forEachSelectedItem - see addItem above for why the old single-select
        // InspectionPopup.prototype.addItem2 is unsafe here.
        this.purchaseSelectedItems();
    }

    performAddItem2(attrHandler, itemName) {
        if (attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType", "2")) !== "Purchase Items") return;
        let item = WuxItems.Get(itemName);
        if (item == undefined) return;
        this.performAddSelectedInspectElementConsumable(attrHandler, item);
    }
}

class GearInspectPopupAttributeHandler extends ItemInspectPopupAttributeHandler {
    constructor(attributeHandler) {
        super(attributeHandler);
        this.titleDefinitionName = "Popup_GearInspectionName";
    }

    // This catalog mixes regular WuxItems entries with crafting goods, the
    // latter carrying a "Goods:" name prefix (same convention _addGearItem/
    // performAddItem2's own isGoods check already relies on) - route those
    // through WuxGoods instead of WuxItems, which would otherwise return its
    // "not found" placeholder (WJS-TechDef.js) for every goods name.
    // FoodsInspectPopupAttributeHandler inherits this unchanged, since it mixes
    // goods into its own catalog the same way (see _addFoodsItem).
    getCatalogItem(name) {
        if (name.startsWith("Goods:")) {
            return WuxGoods.Get(name.slice(6));
        }
        return super.getCatalogItem(name);
    }

    setSelectedItemData(selectedItemName) {
        if (selectedItemName.startsWith("Goods:")) {
            let goodsName = selectedItemName.slice(6);
            let item = WuxGoods.Get(goodsName);
            if (item == undefined) {
                this.itemDataAttributeHandler.clearItemInfo();
                for (let i = 0; i <= 3; i++) { this.hideTechnique(i); }
                this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectPurchaseAffordable"), "0");
                this.attrHandler.addUpdate(WuxDef.GetVariable("Title_InspectionItemCost"), "");
                return;
            }
            let cost = parseInt(item.value);
            let jin = this.attrHandler.parseInt(WuxDef.GetVariable("Jin"));
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectPurchaseAffordable"),
                (!isNaN(cost) && jin >= cost) ? "on" : "0");
            this.attrHandler.addUpdate(WuxDef.GetVariable("Title_InspectionItemCost"), !isNaN(cost) ? `${cost}` : "");
            this.itemDataAttributeHandler.setGoodsInfo(item);
            for (let i = 0; i <= 3; i++) { this.hideTechnique(i); }
            return;
        }
        super.setSelectedItemData(selectedItemName);
    }
}

class GoodsInspectPopupAttributeHandler extends ItemInspectPopupAttributeHandler {
    constructor(attributeHandler) {
        super(attributeHandler);
        this.titleDefinitionName = "Popup_GoodsInspectionName";
    }

    // This catalog's rows are crafting materials/goods (WuxGoods), not WuxItems
    // - no "Goods:" prefix needed here (unlike GearInspectPopupAttributeHandler)
    // since every row is a good. populateCatalogItemInfo (base class) already
    // routes to setGoodsInfo once it sees item.itemType === "Goods", so no
    // override needed for that half.
    getCatalogItem(name) {
        return WuxGoods.Get(name);
    }

    setSelectedItemData(selectedItemName) {
        let item = WuxGoods.Get(selectedItemName);
        if (item == undefined) {
            this.itemDataAttributeHandler.clearItemInfo();
            for (let i = 0; i <= 3; i++) {
                this.hideTechnique(i);
            }
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectPurchaseAffordable"), "0");
            this.attrHandler.addUpdate(WuxDef.GetVariable("Title_InspectionItemCost"), "");
            return;
        }

        let cost = parseInt(item.value);
        let jin = this.attrHandler.parseInt(WuxDef.GetVariable("Jin"));
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectPurchaseAffordable"),
            (!isNaN(cost) && jin >= cost) ? "on" : "0");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Title_InspectionItemCost"), !isNaN(cost) ? `${cost}` : "");

        this.itemDataAttributeHandler.setGoodsInfo(item);

        for (let i = 0; i <= 3; i++) {
            this.hideTechnique(i);
        }
    }
}

class GoodsForGearInspectPopupAttributeHandler extends GoodsInspectPopupAttributeHandler {
    setPopupType(popupType) {
        super.setPopupType("Popup_GoodsForGearInspectionName");
    }
}

class FoodsInspectPopupAttributeHandler extends GearInspectPopupAttributeHandler {
    setPopupType(popupType) {
        super.setPopupType("Popup_FoodsInspectionName");
    }
}

class IngsInspectPopupAttributeHandler extends GoodsInspectPopupAttributeHandler {
    setPopupType(popupType) {
        super.setPopupType("Popup_IngsInspectionName");
    }
}

class GearInspectionPopup extends InspectionPopup {
    setup(attrHandler) {
        this.inspectPopupAttrHandler = new GearInspectPopupAttributeHandler(attrHandler);
    }

    // See InspectionPopup.openItemCatalog (shared by all 7 item catalogs).
    open(inventoryTitle, inventoryItems, addType, itemCache) {
        this.openItemCatalog(inventoryTitle, inventoryItems, addType, itemCache);
    }

    selectItem(selectedId) {
        this.attributeHandler.addMod(WuxDef.GetVariable("Jin"));
        super.selectItem(selectedId);
    }

    addListMods() {
        this.attributeHandler.addRepeatingSection("RepeatingGear");
        this.attributeHandler.getRepeatingSection("RepeatingGear").addFieldNames([this.getGearVariable("ItemName"), this.getGearVariable("ItemIsVisible"), this.getGearVariable("ItemCount")]);
    }

    addToList(attrHandler, item) {
        this._addGearItem(attrHandler, item.name);
    }

    addItem() {
        this.attributeHandler.addMod(WuxDef.GetVariable("Popup_InspectAddType"));
        this.addListMods();
        // forEachSelectedItem (ItemInspectionPopup, not the base class's single-
        // select InspectionPopup.prototype.addItem) - this popup type's attribute
        // handler shares ItemInspectPopupAttributeHandler's quantity-based
        // selection (Popup_ItemSelectCount), which never sets Popup_InspectSelectId
        // (setSelectedItem/setSelectedItemData are no-ops there) - the old
        // single-select base method would read an empty selectedIdVar, resolve to
        // a garbage itemName, and crash trying to add whatever WuxItems.Get's
        // "not found" fallback returns (it has no .technique).
        this.forEachSelectedItem((attrHandler, itemName, count) => {
            for (let i = 0; i < count; i++) {
                this.performAddItem(attrHandler, itemName);
            }
        });
    }

    addItem2() {
        this.attributeHandler.addMod(WuxDef.GetVariable("Popup_InspectAddType", "2"));
        this.attributeHandler.addMod(WuxDef.GetVariable("Jin"));
        this.addListMods();
        // forEachSelectedItem - see addItem above for why the old single-select
        // InspectionPopup.prototype.addItem2 is unsafe here.
        this.purchaseSelectedItems();
    }

    performAddItem(attrHandler, itemName) {
        if (attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType")) !== "Add Items") return;
        this._addGearItem(attrHandler, itemName);
    }

    performAddItem2(attrHandler, itemName) {
        if (attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType", "2")) !== "Purchase Items") return;
        this._addGearItem(attrHandler, itemName, 1);
    }

    // Returns the item's new total owned count after adding effectiveCount units.
    _addGearItem(attrHandler, itemName, count) {
        let isGoods = itemName.startsWith("Goods:");
        let actualName = isGoods ? itemName.slice(6) : itemName;
        let item = isGoods ? WuxGoods.Get(actualName) : WuxItems.Get(actualName);
        if (item == undefined) return 0;
        let effectiveCount = count != undefined ? count : 1;
        let repeater = new WorkerRepeatingSectionHandler("RepeatingGear");
        let itemNameVar = this.getGearVariable("ItemName");
        let itemCountVar = this.getGearVariable("ItemCount");
        let existingRepeater = this.attributeHandler.getRepeatingSection("RepeatingGear");
        let existingRowId = null;
        if (existingRepeater) {
            for (let id of existingRepeater.ids) {
                if (attrHandler.parseString(repeater.getFieldName(id, itemNameVar)) === actualName) {
                    existingRowId = id;
                    break;
                }
            }
        }
        attrHandler.addUpdate(WuxDef.GetVariable("Gear_GearIsVisible"), "on");
        let addedRowId = this.findAddedRow("RepeatingGear", actualName);
        if (existingRowId == null) existingRowId = addedRowId;
        if (existingRowId != null) {
            let countFieldName = repeater.getFieldName(existingRowId, itemCountVar);
            let newTotal = (attrHandler.parseInt(countFieldName) || 0) + effectiveCount;
            attrHandler.addUpdate(countFieldName, newTotal);
            // A row this pass created also has its count queued as a new-row write.
            if (existingRowId === addedRowId) attrHandler.addRepeatingSectionRowUpdate(existingRowId, countFieldName, newTotal);
            return newTotal;
        } else {
            let newRowId = repeater.generateRowId();
            this.rememberAddedRow("RepeatingGear", actualName, newRowId);
            this.performAddSelectedInspectElementItem(attrHandler, repeater, newRowId, item);
            let countFieldName = repeater.getFieldName(newRowId, itemCountVar);
            attrHandler.addUpdate(countFieldName, effectiveCount);
            attrHandler.addRepeatingSectionRowUpdate(newRowId, countFieldName, effectiveCount);
            if (isGoods) {
                attrHandler.addUpdate(repeater.getFieldName(newRowId, this.getGearVariable("ItemMainGroup")), "Goods");
            }
            // Makes this row visible to existingRepeater's own iterate()/ids
            // for the rest of THIS cycle - needed since this function runs
            // once per unit for a multi-unit purchase, so the 2nd+ call's
            // duplicate check above must find it instead of creating a
            // separate row per unit.
            if (existingRepeater) {
                existingRepeater.ids.push(newRowId);
            }
            return effectiveCount;
        }
    }

    getGearVariable(variable, suffix) {
        return ItemInspectionPopup.prototype.getGearVariable.call(this, variable, suffix);
    }

    performAddSelectedInspectElementItem(attrHandler, repeater, newRowId, item) {
        return ItemInspectionPopup.prototype.performAddSelectedInspectElementItem.call(this, attrHandler, repeater, newRowId, item);
    }
}

class GoodsInspectionPopup extends InspectionPopup {
    setup(attrHandler) {
        this.inspectPopupAttrHandler = new GoodsInspectPopupAttributeHandler(attrHandler);
    }

    // See InspectionPopup.openItemCatalog (shared by all 7 item catalogs).
    open(inventoryTitle, inventoryItems, addType, itemCache) {
        this.openItemCatalog(inventoryTitle, inventoryItems, addType, itemCache);
    }

    selectItem(selectedId) {
        this.attributeHandler.addMod(WuxDef.GetVariable("Jin"));
        super.selectItem(selectedId);
    }

    addItem() {
        this.attributeHandler.addMod(WuxDef.GetVariable("Popup_InspectAddType"));
        this.attributeHandler.addRepeatingSection("RepeatingGoods");
        this.attributeHandler.getRepeatingSection("RepeatingGoods").addFieldNames([this.getGearVariable("ItemName"), this.getGearVariable("ItemIsVisible"), this.getGearVariable("ItemCount")]);
        // forEachSelectedItem (ItemInspectionPopup, not the base class's single-
        // select InspectionPopup.prototype.addItem) - this popup type's attribute
        // handler shares ItemInspectPopupAttributeHandler's quantity-based
        // selection (Popup_ItemSelectCount), which never sets Popup_InspectSelectId
        // (setSelectedItem/setSelectedItemData are no-ops there) - the old
        // single-select base method would read an empty selectedIdVar, resolve to
        // a garbage itemName, and crash trying to add whatever WuxItems.Get's
        // "not found" fallback returns (it has no .technique).
        this.forEachSelectedItem((attrHandler, itemName, count) => {
            for (let i = 0; i < count; i++) {
                this.performAddItem(attrHandler, itemName);
            }
        });
    }

    addItem2() {
        this.attributeHandler.addMod(WuxDef.GetVariable("Popup_InspectAddType", "2"));
        this.attributeHandler.addMod(WuxDef.GetVariable("Jin"));
        this.attributeHandler.addRepeatingSection("RepeatingGoods");
        this.attributeHandler.getRepeatingSection("RepeatingGoods").addFieldNames([this.getGearVariable("ItemName"), this.getGearVariable("ItemIsVisible"), this.getGearVariable("ItemCount")]);
        // forEachSelectedItem - see addItem above for why the old single-select
        // InspectionPopup.prototype.addItem2 is unsafe here.
        this.purchaseSelectedItems();
    }

    performAddItem(attrHandler, itemName) {
        if (attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType")) !== "Add Items") return;
        this._addGoodsItem(attrHandler, itemName);
    }

    performAddItem2(attrHandler, itemName) {
        if (attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType", "2")) !== "Purchase Items") return;
        this._addGoodsItem(attrHandler, itemName, 1);
    }

    // Returns the item's new total owned count after adding effectiveCount units.
    _addGoodsItem(attrHandler, itemName, count) {
        let item = WuxGoods.Get(itemName);
        if (item == undefined) return 0;
        let effectiveCount = count != undefined ? count : 1;
        let repeater = new WorkerRepeatingSectionHandler("RepeatingGoods");
        let itemNameVar = this.getGearVariable("ItemName");
        let itemCountVar = this.getGearVariable("ItemCount");
        let existingRepeater = this.attributeHandler.getRepeatingSection("RepeatingGoods");
        let existingRowId = null;
        if (existingRepeater) {
            for (let id of existingRepeater.ids) {
                if (attrHandler.parseString(repeater.getFieldName(id, itemNameVar)) === itemName) {
                    existingRowId = id;
                    break;
                }
            }
        }
        let addedRowId = this.findAddedRow("RepeatingGoods", itemName);
        if (existingRowId == null) existingRowId = addedRowId;
        if (existingRowId != null) {
            let countFieldName = repeater.getFieldName(existingRowId, itemCountVar);
            let newTotal = (attrHandler.parseInt(countFieldName) || 0) + effectiveCount;
            attrHandler.addUpdate(countFieldName, newTotal);
            // A row this pass created also has its count queued as a new-row write.
            if (existingRowId === addedRowId) attrHandler.addRepeatingSectionRowUpdate(existingRowId, countFieldName, newTotal);
            return newTotal;
        } else {
            let newRowId = repeater.generateRowId();
            this.rememberAddedRow("RepeatingGoods", itemName, newRowId);
            this.performAddSelectedInspectElementItem(attrHandler, repeater, newRowId, item);
            let countFieldName = repeater.getFieldName(newRowId, itemCountVar);
            attrHandler.addUpdate(countFieldName, effectiveCount);
            attrHandler.addRepeatingSectionRowUpdate(newRowId, countFieldName, effectiveCount);
            // Makes this row visible to existingRepeater's own iterate()/ids
            // for the rest of THIS cycle - needed since this function runs
            // once per unit for a multi-unit purchase, so the 2nd+ call's
            // duplicate check above must find it instead of creating a
            // separate row per unit (same fix as performAddSelectedInspectElementEquipment/Consumable).
            if (existingRepeater) {
                existingRepeater.ids.push(newRowId);
            }
            return effectiveCount;
        }
    }

    getGearVariable(variable, suffix) {
        return ItemInspectionPopup.prototype.getGearVariable.call(this, variable, suffix);
    }

    performAddSelectedInspectElementItem(attrHandler, repeater, newRowId, item) {
        return ItemInspectionPopup.prototype.performAddSelectedInspectElementItem.call(this, attrHandler, repeater, newRowId, item);
    }
}

class GoodsForGearInspectionPopup extends InspectionPopup {
    setup(attrHandler) {
        this.inspectPopupAttrHandler = new GoodsForGearInspectPopupAttributeHandler(attrHandler);
    }

    // See InspectionPopup.openItemCatalog (shared by all 7 item catalogs).
    open(inventoryTitle, inventoryItems, addType, itemCache) {
        this.openItemCatalog(inventoryTitle, inventoryItems, addType, itemCache);
    }

    selectItem(selectedId) {
        this.attributeHandler.addMod(WuxDef.GetVariable("Jin"));
        super.selectItem(selectedId);
    }

    addItem() {
        this.attributeHandler.addMod(WuxDef.GetVariable("Popup_InspectAddType"));
        this.attributeHandler.addRepeatingSection("RepeatingGear");
        this.attributeHandler.getRepeatingSection("RepeatingGear").addFieldNames([this.getGearVariable("ItemName"), this.getGearVariable("ItemIsVisible"), this.getGearVariable("ItemCount")]);
        // forEachSelectedItem (ItemInspectionPopup, not the base class's single-
        // select InspectionPopup.prototype.addItem) - this popup type's attribute
        // handler shares ItemInspectPopupAttributeHandler's quantity-based
        // selection (Popup_ItemSelectCount), which never sets Popup_InspectSelectId
        // (setSelectedItem/setSelectedItemData are no-ops there) - the old
        // single-select base method would read an empty selectedIdVar, resolve to
        // a garbage itemName, and crash trying to add whatever WuxItems.Get's
        // "not found" fallback returns (it has no .technique).
        this.forEachSelectedItem((attrHandler, itemName, count) => {
            for (let i = 0; i < count; i++) {
                this.performAddItem(attrHandler, itemName);
            }
        });
    }

    addItem2() {
        this.attributeHandler.addMod(WuxDef.GetVariable("Popup_InspectAddType", "2"));
        this.attributeHandler.addMod(WuxDef.GetVariable("Jin"));
        this.attributeHandler.addRepeatingSection("RepeatingGear");
        this.attributeHandler.getRepeatingSection("RepeatingGear").addFieldNames([this.getGearVariable("ItemName"), this.getGearVariable("ItemIsVisible"), this.getGearVariable("ItemCount")]);
        // forEachSelectedItem - see addItem above for why the old single-select
        // InspectionPopup.prototype.addItem2 is unsafe here.
        this.purchaseSelectedItems();
    }

    performAddItem(attrHandler, itemName) {
        if (attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType")) !== "Add Items") return;
        this._addGoodsForGearItem(attrHandler, itemName);
    }

    performAddItem2(attrHandler, itemName) {
        if (attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType", "2")) !== "Purchase Items") return;
        this._addGoodsForGearItem(attrHandler, itemName, 1);
    }

    // Returns the item's new total owned count after adding effectiveCount units.
    _addGoodsForGearItem(attrHandler, itemName, count) {
        let item = WuxGoods.Get(itemName);
        if (item == undefined) return 0;
        let effectiveCount = count != undefined ? count : 1;
        let repeater = new WorkerRepeatingSectionHandler("RepeatingGear");
        let itemNameVar = this.getGearVariable("ItemName");
        let itemCountVar = this.getGearVariable("ItemCount");
        let existingRepeater = this.attributeHandler.getRepeatingSection("RepeatingGear");
        let existingRowId = null;
        if (existingRepeater) {
            for (let id of existingRepeater.ids) {
                if (attrHandler.parseString(repeater.getFieldName(id, itemNameVar)) === itemName) {
                    existingRowId = id;
                    break;
                }
            }
        }
        attrHandler.addUpdate(WuxDef.GetVariable("Gear_GearIsVisible"), "on");
        let addedRowId = this.findAddedRow("RepeatingGear", itemName);
        if (existingRowId == null) existingRowId = addedRowId;
        if (existingRowId != null) {
            let countFieldName = repeater.getFieldName(existingRowId, itemCountVar);
            let newTotal = (attrHandler.parseInt(countFieldName) || 0) + effectiveCount;
            attrHandler.addUpdate(countFieldName, newTotal);
            // A row this pass created also has its count queued as a new-row write.
            if (existingRowId === addedRowId) attrHandler.addRepeatingSectionRowUpdate(existingRowId, countFieldName, newTotal);
            return newTotal;
        } else {
            let newRowId = repeater.generateRowId();
            this.rememberAddedRow("RepeatingGear", itemName, newRowId);
            this.performAddSelectedInspectElementItem(attrHandler, repeater, newRowId, item);
            let countFieldName = repeater.getFieldName(newRowId, itemCountVar);
            attrHandler.addUpdate(countFieldName, effectiveCount);
            attrHandler.addRepeatingSectionRowUpdate(newRowId, countFieldName, effectiveCount);
            attrHandler.addUpdate(repeater.getFieldName(newRowId, this.getGearVariable("ItemMainGroup")), "Goods");
            // Makes this row visible to existingRepeater's own iterate()/ids
            // for the rest of THIS cycle - needed since this function runs
            // once per unit for a multi-unit purchase, so the 2nd+ call's
            // duplicate check above must find it instead of creating a
            // separate row per unit.
            if (existingRepeater) {
                existingRepeater.ids.push(newRowId);
            }
            return effectiveCount;
        }
    }

    getGearVariable(variable, suffix) {
        return ItemInspectionPopup.prototype.getGearVariable.call(this, variable, suffix);
    }

    performAddSelectedInspectElementItem(attrHandler, repeater, newRowId, item) {
        return ItemInspectionPopup.prototype.performAddSelectedInspectElementItem.call(this, attrHandler, repeater, newRowId, item);
    }
}

class FoodsInspectionPopup extends InspectionPopup {
    setup(attrHandler) {
        this.inspectPopupAttrHandler = new FoodsInspectPopupAttributeHandler(attrHandler);
    }

    // See InspectionPopup.openItemCatalog (shared by all 7 item catalogs).
    open(inventoryTitle, inventoryItems, addType, itemCache) {
        this.openItemCatalog(inventoryTitle, inventoryItems, addType, itemCache);
    }

    selectItem(selectedId) {
        this.attributeHandler.addMod(WuxDef.GetVariable("Jin"));
        super.selectItem(selectedId);
    }

    addListMods() {
        this.attributeHandler.addRepeatingSection("RepeatingFoods");
        this.attributeHandler.getRepeatingSection("RepeatingFoods").addFieldNames([this.getGearVariable("ItemName"), this.getGearVariable("ItemIsVisible"), this.getGearVariable("ItemCount")]);
    }

    addToList(attrHandler, item) {
        this._addFoodsItem(attrHandler, item.name);
    }

    addItem() {
        this.attributeHandler.addMod(WuxDef.GetVariable("Popup_InspectAddType"));
        this.addListMods();
        // forEachSelectedItem (ItemInspectionPopup, not the base class's single-
        // select InspectionPopup.prototype.addItem) - this popup type's attribute
        // handler shares ItemInspectPopupAttributeHandler's quantity-based
        // selection (Popup_ItemSelectCount), which never sets Popup_InspectSelectId
        // (setSelectedItem/setSelectedItemData are no-ops there) - the old
        // single-select base method would read an empty selectedIdVar, resolve to
        // a garbage itemName, and crash trying to add whatever WuxItems.Get's
        // "not found" fallback returns (it has no .technique).
        this.forEachSelectedItem((attrHandler, itemName, count) => {
            for (let i = 0; i < count; i++) {
                this.performAddItem(attrHandler, itemName);
            }
        });
    }

    addItem2() {
        this.attributeHandler.addMod(WuxDef.GetVariable("Popup_InspectAddType", "2"));
        this.attributeHandler.addMod(WuxDef.GetVariable("Jin"));
        this.addListMods();
        // forEachSelectedItem - see addItem above for why the old single-select
        // InspectionPopup.prototype.addItem2 is unsafe here.
        this.purchaseSelectedItems();
    }

    performAddItem(attrHandler, itemName) {
        if (attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType")) !== "Add Items") return;
        this._addFoodsItem(attrHandler, itemName);
    }

    performAddItem2(attrHandler, itemName) {
        if (attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType", "2")) !== "Purchase Items") return;
        this._addFoodsItem(attrHandler, itemName, 1);
    }

    // Returns the item's new total owned count after adding effectiveCount units.
    _addFoodsItem(attrHandler, itemName, count) {
        let isGoods = itemName.startsWith("Goods:");
        let actualName = isGoods ? itemName.slice(6) : itemName;
        let item = isGoods ? WuxGoods.Get(actualName) : WuxItems.Get(actualName);
        if (item == undefined) return 0;
        let effectiveCount = count != undefined ? count : 1;
        let repeater = new WorkerRepeatingSectionHandler("RepeatingFoods");
        let itemNameVar = this.getGearVariable("ItemName");
        let itemCountVar = this.getGearVariable("ItemCount");
        let existingRepeater = this.attributeHandler.getRepeatingSection("RepeatingFoods");
        let existingRowId = null;
        if (existingRepeater) {
            for (let id of existingRepeater.ids) {
                if (attrHandler.parseString(repeater.getFieldName(id, itemNameVar)) === actualName) {
                    existingRowId = id;
                    break;
                }
            }
        }
        attrHandler.addUpdate(WuxDef.GetVariable("Gear_FoodIsVisible"), "on");
        let addedRowId = this.findAddedRow("RepeatingFoods", actualName);
        if (existingRowId == null) existingRowId = addedRowId;
        if (existingRowId != null) {
            let countFieldName = repeater.getFieldName(existingRowId, itemCountVar);
            let newTotal = (attrHandler.parseInt(countFieldName) || 0) + effectiveCount;
            attrHandler.addUpdate(countFieldName, newTotal);
            // A row this pass created also has its count queued as a new-row write.
            if (existingRowId === addedRowId) attrHandler.addRepeatingSectionRowUpdate(existingRowId, countFieldName, newTotal);
            return newTotal;
        } else {
            let newRowId = repeater.generateRowId();
            this.rememberAddedRow("RepeatingFoods", actualName, newRowId);
            this.performAddSelectedInspectElementItem(attrHandler, repeater, newRowId, item);
            let countFieldName = repeater.getFieldName(newRowId, itemCountVar);
            attrHandler.addUpdate(countFieldName, effectiveCount);
            attrHandler.addRepeatingSectionRowUpdate(newRowId, countFieldName, effectiveCount);
            attrHandler.addUpdate(repeater.getFieldName(newRowId, this.getGearVariable("ItemMainGroup")), isGoods ? "Goods" : "Item");
            // Makes this row visible to existingRepeater's own iterate()/ids
            // for the rest of THIS cycle - needed since this function runs
            // once per unit for a multi-unit purchase, so the 2nd+ call's
            // duplicate check above must find it instead of creating a
            // separate row per unit.
            if (existingRepeater) {
                existingRepeater.ids.push(newRowId);
            }
            return effectiveCount;
        }
    }

    getGearVariable(variable, suffix) {
        return ItemInspectionPopup.prototype.getGearVariable.call(this, variable, suffix);
    }

    performAddSelectedInspectElementItem(attrHandler, repeater, newRowId, item) {
        return ItemInspectionPopup.prototype.performAddSelectedInspectElementItem.call(this, attrHandler, repeater, newRowId, item);
    }
}

class IngsInspectionPopup extends InspectionPopup {
    setup(attrHandler) {
        this.inspectPopupAttrHandler = new IngsInspectPopupAttributeHandler(attrHandler);
    }

    // See InspectionPopup.openItemCatalog (shared by all 7 item catalogs).
    open(inventoryTitle, inventoryItems, addType, itemCache) {
        this.openItemCatalog(inventoryTitle, inventoryItems, addType, itemCache);
    }

    selectItem(selectedId) {
        this.attributeHandler.addMod(WuxDef.GetVariable("Jin"));
        super.selectItem(selectedId);
    }

    addItem() {
        this.attributeHandler.addMod(WuxDef.GetVariable("Popup_InspectAddType"));
        this.attributeHandler.addRepeatingSection("RepeatingFoods");
        this.attributeHandler.getRepeatingSection("RepeatingFoods").addFieldNames([this.getGearVariable("ItemName"), this.getGearVariable("ItemIsVisible"), this.getGearVariable("ItemCount")]);
        // forEachSelectedItem (ItemInspectionPopup, not the base class's single-
        // select InspectionPopup.prototype.addItem) - this popup type's attribute
        // handler shares ItemInspectPopupAttributeHandler's quantity-based
        // selection (Popup_ItemSelectCount), which never sets Popup_InspectSelectId
        // (setSelectedItem/setSelectedItemData are no-ops there) - the old
        // single-select base method would read an empty selectedIdVar, resolve to
        // a garbage itemName, and crash trying to add whatever WuxItems.Get's
        // "not found" fallback returns (it has no .technique).
        this.forEachSelectedItem((attrHandler, itemName, count) => {
            for (let i = 0; i < count; i++) {
                this.performAddItem(attrHandler, itemName);
            }
        });
    }

    addItem2() {
        this.attributeHandler.addMod(WuxDef.GetVariable("Popup_InspectAddType", "2"));
        this.attributeHandler.addMod(WuxDef.GetVariable("Jin"));
        this.attributeHandler.addRepeatingSection("RepeatingFoods");
        this.attributeHandler.getRepeatingSection("RepeatingFoods").addFieldNames([this.getGearVariable("ItemName"), this.getGearVariable("ItemIsVisible"), this.getGearVariable("ItemCount")]);
        // forEachSelectedItem - see addItem above for why the old single-select
        // InspectionPopup.prototype.addItem2 is unsafe here.
        this.purchaseSelectedItems();
    }

    performAddItem(attrHandler, itemName) {
        if (attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType")) !== "Add Items") return;
        this._addIngsItem(attrHandler, itemName);
    }

    performAddItem2(attrHandler, itemName) {
        if (attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType", "2")) !== "Purchase Items") return;
        this._addIngsItem(attrHandler, itemName, 1);
    }

    // Returns the item's new total owned count after adding effectiveCount units.
    _addIngsItem(attrHandler, itemName, count) {
        let item = WuxGoods.Get(itemName);
        if (item == undefined) return 0;
        let effectiveCount = count != undefined ? count : 1;
        let repeater = new WorkerRepeatingSectionHandler("RepeatingFoods");
        let itemNameVar = this.getGearVariable("ItemName");
        let itemCountVar = this.getGearVariable("ItemCount");
        let existingRepeater = this.attributeHandler.getRepeatingSection("RepeatingFoods");
        let existingRowId = null;
        if (existingRepeater) {
            for (let id of existingRepeater.ids) {
                if (attrHandler.parseString(repeater.getFieldName(id, itemNameVar)) === itemName) {
                    existingRowId = id;
                    break;
                }
            }
        }
        attrHandler.addUpdate(WuxDef.GetVariable("Gear_FoodIsVisible"), "on");
        let addedRowId = this.findAddedRow("RepeatingFoods", itemName);
        if (existingRowId == null) existingRowId = addedRowId;
        if (existingRowId != null) {
            let countFieldName = repeater.getFieldName(existingRowId, itemCountVar);
            let newTotal = (attrHandler.parseInt(countFieldName) || 0) + effectiveCount;
            attrHandler.addUpdate(countFieldName, newTotal);
            // A row this pass created also has its count queued as a new-row write.
            if (existingRowId === addedRowId) attrHandler.addRepeatingSectionRowUpdate(existingRowId, countFieldName, newTotal);
            return newTotal;
        } else {
            let newRowId = repeater.generateRowId();
            this.rememberAddedRow("RepeatingFoods", itemName, newRowId);
            this.performAddSelectedInspectElementItem(attrHandler, repeater, newRowId, item);
            let countFieldName = repeater.getFieldName(newRowId, itemCountVar);
            attrHandler.addUpdate(countFieldName, effectiveCount);
            attrHandler.addRepeatingSectionRowUpdate(newRowId, countFieldName, effectiveCount);
            attrHandler.addUpdate(repeater.getFieldName(newRowId, this.getGearVariable("ItemMainGroup")), "Goods");
            // Makes this row visible to existingRepeater's own iterate()/ids
            // for the rest of THIS cycle - needed since this function runs
            // once per unit for a multi-unit purchase, so the 2nd+ call's
            // duplicate check above must find it instead of creating a
            // separate row per unit.
            if (existingRepeater) {
                existingRepeater.ids.push(newRowId);
            }
            return effectiveCount;
        }
    }

    getGearVariable(variable, suffix) {
        return ItemInspectionPopup.prototype.getGearVariable.call(this, variable, suffix);
    }

    performAddSelectedInspectElementItem(attrHandler, repeater, newRowId, item) {
        return ItemInspectionPopup.prototype.performAddSelectedInspectElementItem.call(this, attrHandler, repeater, newRowId, item);
    }
}

// The item popup's crafting mode (the Gear page's New Project): the same item cards,
// listing what can be crafted (WuxCrafting, WJS-Crafting.js) with what each takes and
// whether the character can make it now. Selecting one sets its project up in the sidebar
// (Popup_CraftSetup). It has a popup type of its own that no buying code knows, no Add or
// Purchase and no cart, so nothing can be bought from it.
class CraftingInspectPopupAttributeHandler extends ItemInspectPopupAttributeHandler {
    constructor(attributeHandler) {
        super(attributeHandler);
        this.titleDefinitionName = "Popup_CraftingInspectionName";
    }

    static getCraftCardSuffixes() {
        return ["state", "status", "check", "work", "needs", "missing"]
            .concat(Array.from({length: WuxCrafting.GetMaxMissing()}, (empty, index) => `missing${index + 1}`));
    }

    // Every Popup_CraftView slot the list, header and tabs use, read when the catalog opens
    // so only the changed ones are written. A category of one sub category is a page
    // itself; one of several lists them under it (subs_<category>) while it's open.
    static getCraftViewSuffixes() {
        let entry = key => [`count_${key}`, `lit_${key}`, `show_${key}`];
        return ["open", "opensub", "filter", "litready", "title", "category", "skill", "count"]
            .concat(WuxCrafting.GetSections().flatMap(section => [`lit${section.key}`, `section_${section.key}`]))
            .concat(WuxCrafting.GetCategories().flatMap(category => entry(category.key)
                .concat(category.subs.length > 1 ? [`subs_${category.key}`].concat(category.subs.flatMap(sub =>
                    entry(`${category.key}_${sub.key}`))) : [])));
    }

    setCatalogTabs(inventoryTitle) {
        super.setCatalogTabs(inventoryTitle);
        this.closeShop();
        if (this.isFromShop) InspectCart.clear(this.attrHandler);
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "CraftView"), "on");
        this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "NoCart"), "on");
        this.writeCraftView();
    }

    // Another page of the catalog that is already open: the rest of the popup stays as it
    // is, so none of it is written again. In a narrow window the list is a dropdown, which
    // closes unless there is still a sub category to pick in it (keepListOpen).
    showPage(inventoryItems, keepListOpen) {
        if (!keepListOpen) {
            this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_InspectSelectType", "droplist"), "0");
        }
        this.writeCraftView();
        this.iterateAndSetItems(inventoryItems);
    }

    // Removes the spare rows (hidden, kept to be reused) past the longest page of any item
    // catalog, such as the ones left by a list that wasn't paged: every open reads them all.
    removeSpareRows() {
        const longestPage = 15;
        this.repeater.ids.slice(longestPage).forEach(id => this.repeater.removeId(id));
    }

    // craftView (CraftingInspectionPopup.open): what the list, header and tabs show.
    writeCraftView() {
        let view = this.craftView;
        let write = (suffix, value) => this.attrHandler.addUpdate(WuxDef.GetVariable("Popup_CraftView", suffix), value);
        let writeEntry = (key, count, isOpen, isLit) => {
            write(`count_${key}`, `${count}`);
            write(`lit_${key}`, isLit ? "on" : "0");
            write(`show_${key}`, count > 0 || isOpen ? "on" : "0");
        };
        write("open", view.category.key);
        write("opensub", view.sub.key);
        write("filter", view.filter);
        write("litready", view.filter === "ready" ? "on" : "0");
        WuxCrafting.GetSections().forEach(section => {
            write(`lit${section.key}`, view.filter === section.key ? "on" : "0");
            write(`section_${section.key}`, section === view.category.section || WuxCrafting.GetCategories().some(category =>
                category.section === section && view.counts.get(category) > 0) ? "on" : "0");
        });
        write("title", view.sub.title);
        write("category", view.category.subs.length > 1 ? view.category.title : view.category.section.title);
        write("skill", view.skillText);
        write("count", `${view.entries.length}`);
        WuxCrafting.GetCategories().forEach(category => {
            let isOpen = category === view.category;
            let hasSubs = category.subs.length > 1;
            writeEntry(category.key, view.counts.get(category), isOpen, isOpen && !hasSubs);
            if (!hasSubs) return;
            write(`subs_${category.key}`, isOpen ? "on" : "0");
            category.subs.forEach(sub => writeEntry(`${category.key}_${sub.key}`, view.counts.get(sub), sub === view.sub, sub === view.sub));
        });
    }

    setInventoryItemData(id, itemData) {
        super.setInventoryItemData(id, itemData);
        if (itemData.isTitle || itemData.craft == undefined) return;
        // The item being set up stays selected while its list changes (craftItem).
        this.attrHandler.addUpdate(this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectIsOn")),
            itemData.name === this.craftItem ? "on" : "0");
        // Missing lines past the last one are hidden by their number (missing), so they
        // aren't written.
        CraftingInspectPopupAttributeHandler.getCraftCardSuffixes().filter(suffix => itemData.craft[suffix] != undefined).forEach(suffix =>
            this.attrHandler.addUpdate(this.repeater.getFieldName(id, WuxDef.GetVariable("Popup_CraftCard", suffix)), itemData.craft[suffix]));
    }
}

class CraftingInspectionPopup extends InspectionPopup {
    setup(attrHandler) {
        this.inspectPopupAttrHandler = new CraftingInspectPopupAttributeHandler(attrHandler);
    }

    // The lists that can hold parts: goods are in Gear and Food, and a tonic's Heal Gel is
    // in Consumables. What's on the belt isn't counted, only what's stored.
    static getPartLists() {
        return ["RepeatingGear", "RepeatingFoods", "RepeatingConsumables"];
    }

    static getGearVariable(name) {
        return WuxDef.Get("Gear").getVariable(`-${WuxDef.GetVariable(name)}`);
    }

    // Everything readCharacter and writeSetup need read first.
    addCharacterMods() {
        let attributeHandler = this.attributeHandler;
        attributeHandler.diffMainUpdate = true;
        attributeHandler.addMod([WuxDef.GetVariable("CR"), WuxDef.GetVariable("Affinity"), WuxDef.GetVariable("AdvancedAffinity")]
            .concat(WuxCrafting.GetSkills().flatMap(skill =>
                [WuxDef.GetVariable(`Skill_${skill}`), WuxDef.GetVariable(`Skill_${skill}`, WuxDef._rank)]))
            .concat(getJobDefinitions().map(definition => definition.getVariable()))
            .concat(Object.keys(CraftingInspectionPopup.getSetupFields()).map(suffix => CraftingInspectionPopup.getSetupVariable(suffix))));
        addLearnedStyleSetSection(attributeHandler);
        CraftingInspectionPopup.getPartLists().forEach(list => {
            attributeHandler.addRepeatingSection(list);
            attributeHandler.getRepeatingSection(list).addFieldNames(
                ["ItemName", "ItemCount"].map(name => CraftingInspectionPopup.getGearVariable(name)));
        });
        attributeHandler.addRepeatingSection(this.inspectPopupInventoryId);
    }

    static getSetupVariable(suffix) {
        return WuxDef.GetVariable("Popup_CraftSetup", suffix);
    }

    // What the set-up sidebar shows (printCraftSetup, WuxGS-Base.js), by Popup_CraftSetup
    // suffix. setup: WuxCrafting.GetSetup's, or undefined for the fields' names alone.
    // pickPage: the page of its goods for "any" parts.
    static getSetupFields(setup, pickPage) {
        let recipe = setup != undefined ? setup.recipe : {name: "0", bulk: 0};
        let ways = setup != undefined ? setup.ways : [];
        // Untrained: By hand still shows, unlit, as the way it would be made.
        let isShown = way => ways.includes(way) || (way === "hand" && ways.length === 0);
        let fields = {
            "": recipe.name, kind: recipe.isBlueprint ? "blueprint" : "recipe",
            way: "hand", material: "0", count: "1", max: " ", matneed: `${recipe.bulk} bulk`, mattext: " ", matnote: "0", canshop: "0",
            check: " ", work: " ", state: "0", status: " "
        };
        ["hand", "magic"].forEach(way => {
            fields[`show${way}`] = isShown(way) ? "on" : "0";
            fields[`lit${way}`] = setup != undefined && ways.includes(way) && way === setup.way ? "on" : "0";
        });
        WuxCrafting.GetMaterials().forEach(material => {
            let owned = setup != undefined ? setup.materials.find(entry => entry.key === material.key) : undefined;
            fields[`matstate_${material.key}`] = owned != undefined ? owned.state : "0";
            fields[`matlit_${material.key}`] = owned != undefined && owned.name === setup.material ? "on" : "0";
            fields[`mathave_${material.key}`] = owned == undefined ? " " : owned.state === "no" ? "no affinity" : `${owned.have} bulk`;
        });
        for (let i = 1; i <= WuxCrafting.GetMaxParts(); i++) {
            let part = setup != undefined ? setup.parts[i - 1] : undefined;
            fields[`partstate${i}`] = part == undefined ? "0" : part.have < part.need ? "few" : "ok";
            fields[`part${i}`] = part == undefined ? " " : part.label;
            fields[`parthave${i}`] = part == undefined ? " " : `need ${part.need}, ${part.isPicked ? "picked" : "have"} ${part.have}`;
        }
        Object.assign(fields, CraftingInspectionPopup.getPickFields(setup != undefined ? setup.picks : undefined, pickPage));
        if (setup != undefined) {
            Object.assign(fields, {
                way: setup.way, material: setup.material || "0", count: `${setup.count}`, mattext: setup.materialText, matnote: setup.materialNote || "0",
                canshop: setup.missingMaterial || setup.missingKit || setup.parts.some(part => !part.isPicked && part.have < part.need) ? "on" : "0",
                max: setup.maxCount > 0 ? `You have parts for ${setup.maxCount}` : "You don't have parts for one",
                check: setup.check, work: setup.work, state: setup.state, status: setup.text
            });
        }
        return fields;
    }

    // The goods to pick from for a recipe's "any" parts (WuxCrafting.GetPicks): a line each
    // with how many of it are picked, PickLines at a time. picks holds what the player
    // changed, "0" while it is still picked for them.
    static getPickFields(picks, page) {
        let goods = picks != undefined ? picks.goods : [];
        let pages = Math.max(1, Math.ceil(goods.length / WuxCrafting.PickLines));
        let open = (page || 0) % pages;
        let getRange = index => `${index * WuxCrafting.PickLines + 1} to ${Math.min(goods.length, (index + 1) * WuxCrafting.PickLines)}`;
        let fields = {
            picks: picks != undefined && picks.isSaved ? JSON.stringify([...picks.picks]) : "0", pickpage: `${open}`,
            pickshow: goods.length > 0 ? "on" : "0", pickcount: picks != undefined ? `${picks.picked} of ${picks.need}` : " ",
            pickrest: picks != undefined && picks.isShort ? "on" : "0",
            pickmore: pages > 1 ? `Show ${getRange((open + 1) % pages)} of ${goods.length}` : "0"
        };
        for (let i = 1; i <= WuxCrafting.PickLines; i++) {
            let entry = goods[open * WuxCrafting.PickLines + i - 1];
            fields[`pickstate${i}`] = entry == undefined ? "0" : entry.count > 0 ? "on" : "off";
            fields[`pickname${i}`] = entry == undefined ? " " : entry.name;
            fields[`pickinfo${i}`] = entry == undefined ? " " : `${entry.group}, have ${entry.have}`;
            fields[`picknum${i}`] = entry == undefined ? "0" : `${entry.count}`;
        }
        return fields;
    }

    // The choices made so far: {item, way, material, count, picks, pickPage}.
    readSetupChoice(attrHandler) {
        let read = suffix => attrHandler.parseString(CraftingInspectionPopup.getSetupVariable(suffix));
        let picks;
        try {
            let saved = JSON.parse(read("picks"));
            if (Array.isArray(saved)) picks = new Map(saved);
        } catch (e) { /* "0" or blank: nothing picked by hand */ }
        return {item: read(""), way: read("way"), material: read("material"), count: read("count"), picks: picks, pickPage: parseInt(read("pickpage")) || 0};
    }

    // Writes the set-up for the choices, or none ("0") without an item to make.
    writeSetup(attrHandler, character, choice) {
        let recipe = WuxCrafting.GetRecipe(choice.item);
        if (recipe == undefined) {
            attrHandler.addUpdate(CraftingInspectionPopup.getSetupVariable(""), "0");
            attrHandler.addUpdate(CraftingInspectionPopup.getSetupVariable("state"), "0");
            return;
        }
        let fields = CraftingInspectionPopup.getSetupFields(WuxCrafting.GetSetup(recipe, character, choice), choice.pickPage);
        for (let suffix in fields) {
            attrHandler.addUpdate(CraftingInspectionPopup.getSetupVariable(suffix), fields[suffix]);
        }
    }

    // Changes one thing in the set-up: change(choice, read) edits or replaces the choices.
    // read(suffix) is what one of the set-up's fields shows.
    changeSetup(change) {
        let inspectPopup = this;
        this.addCharacterMods();
        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            let choice = inspectPopup.readSetupChoice(attrHandler);
            inspectPopup.writeSetup(attrHandler, inspectPopup.readCharacter(attrHandler),
                change(choice, suffix => attrHandler.parseString(CraftingInspectionPopup.getSetupVariable(suffix))) || choice);
        });
    }

    // A card's Select button: sets its item up from the start, or drops it if it's the one
    // already being set up. Only one card is ever selected.
    pickItem(eventinfo) {
        let inspectPopup = this;
        let nameVar = WuxDef.GetVariable("Popup_ItemSelectName");
        let isOnVar = WuxDef.GetVariable("Popup_ItemSelectIsOn");
        this.addCharacterMods();
        this.attributeHandler.getRepeatingSection(this.inspectPopupInventoryId).addFieldNames([nameVar, isOnVar]);
        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            let repeater = attrHandler.getRepeatingSection(inspectPopup.inspectPopupInventoryId);
            let name = attrHandler.parseString(repeater.getFieldName(repeater.getIdFromFieldName(eventinfo.sourceAttribute), nameVar));
            if (WuxCrafting.GetRecipe(name) == undefined) return;
            let item = inspectPopup.readSetupChoice(attrHandler).item === name ? "0" : name;
            repeater.ids.forEach(id => attrHandler.addUpdate(repeater.getFieldName(id, isOnVar),
                attrHandler.parseString(repeater.getFieldName(id, nameVar)) === item ? "on" : "0"));
            inspectPopup.writeSetup(attrHandler, inspectPopup.readCharacter(attrHandler), {item: item});
        });
    }

    // The set-up's Shop for missing parts button: open(project) is given what is set up, for
    // the shop page (WuxCrafting.GetShop).
    shopForParts(open) {
        let inspectPopup = this;
        this.addCharacterMods();
        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            let choice = inspectPopup.readSetupChoice(attrHandler);
            let recipe = WuxCrafting.GetRecipe(choice.item);
            if (recipe == undefined) return;
            let character = inspectPopup.readCharacter(attrHandler);
            open(WuxCrafting.MakeShopProject(WuxCrafting.GetSetup(recipe, character, choice), character));
        });
    }

    // The set-up's Start Project button: takes the parts out of the Gear lists, adds the
    // project to the Crafting card and closes the catalog. What is owned is read again, so
    // if something was used since, the set-up shows what is missing instead.
    startProject() {
        let inspectPopup = this;
        this.addCharacterMods();
        this.attributeHandler.addRepeatingSection("RepeatingCrafting");
        this.attributeHandler.addGetAttrCallback(function (attrHandler) {
            let choice = inspectPopup.readSetupChoice(attrHandler);
            let recipe = WuxCrafting.GetRecipe(choice.item);
            if (recipe == undefined) return;
            let character = inspectPopup.readCharacter(attrHandler);
            let setup = WuxCrafting.GetSetup(recipe, character, choice);
            if (!setup.canStart) {
                inspectPopup.writeSetup(attrHandler, character, choice);
                return;
            }
            setup.usedUp.forEach((count, name) => inspectPopup.useUpItem(attrHandler, name, count));
            let projects = attrHandler.getRepeatingSection("RepeatingCrafting");
            let rowId = projects.generateRowId();
            projects.addIds(rowId);
            // Its Craft Check button sends the id, so the API finds the row.
            let project = Object.assign(WuxCrafting.MakeProject(setup), {id: rowId});
            for (let suffix in project) {
                attrHandler.addUpdate(projects.getFieldName(rowId, WuxDef.GetVariable("Gear_Project", suffix)), project[suffix]);
            }
            CraftingInspectionPopup.writeProjectIds(attrHandler);
            inspectPopup.writeSetup(attrHandler, character, {item: "0"});
            inspectPopup.closeNow(attrHandler);
        });
    }

    // The Crafting card's row ids in one attribute, for the API's Rest card: finding them
    // there would take a scan of every attribute the character has.
    static writeProjectIds(attrHandler) {
        attrHandler.addUpdate(WuxDef.GetVariable("Gear_Project", "ids"),
            attrHandler.getRepeatingSection("RepeatingCrafting").ids.join(",") || "0");
    }

    // Takes count of an item from its rows in the part lists. A row that runs out stays, at
    // 0, like the ones cooking uses up.
    useUpItem(attrHandler, name, count) {
        let nameVar = CraftingInspectionPopup.getGearVariable("ItemName");
        let countVar = CraftingInspectionPopup.getGearVariable("ItemCount");
        CraftingInspectionPopup.getPartLists().forEach(list => {
            let repeater = attrHandler.getRepeatingSection(list);
            repeater.ids.forEach(id => {
                let have = attrHandler.parseInt(repeater.getFieldName(id, countVar)) || 0;
                if (count <= 0 || have <= 0 || attrHandler.parseString(repeater.getFieldName(id, nameVar)) !== name) return;
                let used = Math.min(count, have);
                attrHandler.addUpdate(repeater.getFieldName(id, countVar), have - used);
                count -= used;
            });
        });
    }

    // page: {category, sub}, the keys of the category and sub category to list, without sub
    // for the category's first. filter: the tab, a section's key (WuxCrafting.GetSections)
    // or "ready". undefined keeps the one showing. isNew: a new project, with nothing
    // selected yet.
    open(page, filter, isNew) {
        let inspectPopup = this;
        let attributeHandler = this.attributeHandler;
        let viewVar = suffix => WuxDef.GetVariable("Popup_CraftView", suffix);
        this.addCharacterMods();
        let isOpenVar = WuxDef.GetVariable("Popup_InspectSelectType", "CraftView");
        attributeHandler.addMod([WuxDef.GetVariable("Popup_InspectSelectId"), isOpenVar]
            .concat(CraftingInspectPopupAttributeHandler.getCraftViewSuffixes().map(viewVar)));
        attributeHandler.getRepeatingSection(this.inspectPopupInventoryId)
            .addFieldNames(ItemInspectPopupAttributeHandler.getCatalogRowFieldNames()
                .concat(CraftingInspectPopupAttributeHandler.getCraftCardSuffixes().map(suffix => WuxDef.GetVariable("Popup_CraftCard", suffix))));

        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let character = inspectPopup.readCharacter(attrHandler);
            let view = inspectPopup.makeCraftView(character,
                page || {category: attrHandler.parseString(viewVar("open")), sub: attrHandler.parseString(viewVar("opensub"))},
                filter || attrHandler.parseString(viewVar("filter")), page != undefined);
            inspectPopup.setup(attrHandler);
            inspectPopup.inspectPopupAttrHandler.craftView = view;
            inspectPopup.inspectPopupAttrHandler.isFromShop = inspectPopup.isFromShop;
            let choice = isNew ? {item: "0"} : inspectPopup.readSetupChoice(attrHandler);
            inspectPopup.inspectPopupAttrHandler.craftItem = choice.item;
            inspectPopup.writeSetup(attrHandler, character, choice);
            let rows = inspectPopup.makeCraftRows(view);
            if (!isNew && attrHandler.parseString(isOpenVar) === "on") {
                let isCategoryPick = page != undefined && page.sub == undefined;
                inspectPopup.inspectPopupAttrHandler.showPage(rows, isCategoryPick && view.category.subs.length > 1);
                return;
            }
            inspectPopup.inspectPopupAttrHandler.removeSpareRows();
            // Not titled as the category: that is what lights a shop catalog's tabs.
            inspectPopup.inspectPopupAttrHandler.show("Crafting", rows, []);
        });
    }

    // What the character has to craft with, as WuxCrafting.GetStatus and GetSetup take it.
    readElements(attrHandler) {
        return new Set([attrHandler.parseString(WuxDef.GetVariable("Affinity"))]
            .concat(attrHandler.parseString(WuxDef.GetVariable("AdvancedAffinity")).split(";").map(part => part.trim()))
            .filter(part => ["Wood", "Fire", "Earth", "Metal", "Water"].includes(part)));
    }

    readCharacter(attrHandler) {
        let skills = new Set(WuxCrafting.GetSkills().filter(skill =>
            attrHandler.parseString(WuxDef.GetVariable(`Skill_${skill}`, WuxDef._rank)) == "on"));
        let jobTitles = new Set(getJobDefinitions().filter(definition => attrHandler.parseString(definition.getVariable()) == "on")
            .map(definition => definition.getTitle()));
        let elements = this.readElements(attrHandler);
        let owned = new Map();
        CraftingInspectionPopup.getPartLists().forEach(list => {
            let repeater = attrHandler.getRepeatingSection(list);
            repeater.ids.forEach(id => {
                let name = attrHandler.parseString(repeater.getFieldName(id, CraftingInspectionPopup.getGearVariable("ItemName")));
                let count = attrHandler.parseInt(repeater.getFieldName(id, CraftingInspectionPopup.getGearVariable("ItemCount"))) || 0;
                if (name !== "" && count > 0) owned.set(name, (owned.get(name) || 0) + count);
            });
        });
        return {
            skills: skills, elements: elements, owned: owned,
            bonuses: new Map(WuxCrafting.GetSkills().map(skill => [skill, attrHandler.parseInt(WuxDef.GetVariable(`Skill_${skill}`))])),
            hasMagic: WuxCrafting.KnowsMagicCraft(skills, elements, readLearnedStyleKeys(attrHandler), jobTitles,
                attrHandler.parseInt(WuxDef.GetVariable("CR")))
        };
    }

    // The open sub category with its recipes' statuses, and how many items each category
    // and sub category lists (counts, by the WuxCrafting object): a section's tab lists its
    // own categories, "ready" what can be made in all of them. When the open page isn't
    // listed, it moves to the first that is, in the same category if there is one.
    // isPagePick: the page was picked, so its section's tab is the open one.
    makeCraftView(character, page, filter, isPagePick) {
        let isReady = filter === "ready";
        let categories = WuxCrafting.GetCategories();
        let category = WuxCrafting.GetCategory(page.category) || categories[0];
        let section = (!isPagePick && WuxCrafting.GetSections().find(entry => entry.key === filter)) || category.section;
        let counts = new Map();
        let makeEntries = sub => sub.recipes.map(recipe => ({recipe: recipe, status: WuxCrafting.GetStatus(recipe, character)}))
            .filter(entry => !isReady || entry.status.canMake);
        categories.forEach(category => {
            // A section's tab counts without working any status out.
            category.subs.forEach(sub => counts.set(sub, isReady ? makeEntries(sub).length
                : category.section === section ? sub.recipes.length : 0));
            counts.set(category, category.subs.reduce((total, sub) => total + counts.get(sub), 0));
        });
        let hasAny = entry => counts.get(entry) > 0;
        if (!hasAny(category)) {
            category = categories.find(hasAny) || category;
        }
        let sub = category.subs.find(entry => entry.key === page.sub) || category.subs[0];
        if (!hasAny(sub)) {
            sub = category.subs.find(hasAny) || sub;
        }
        let skillText = category.skills.map(skill =>
            `${WuxCrafting.GetSkillTitle(skill)}, ${character.skills.has(skill) ? "trained" : "not trained"}`).join("; ");
        if (category.isBlueprint && character.hasMagic) {
            skillText += "; can use magic";
        }
        return {category: category, sub: sub, filter: isReady ? "ready" : section.key, counts: counts,
            entries: makeEntries(sub), skillText: skillText};
    }

    // The open sub category's cards.
    makeCraftRows(view) {
        if (view.entries.length === 0) {
            return [makeCatalogDivider("Nothing you can make right now", "", " ", "none")];
        }
        return view.entries.map(entry => {
            let row = new InspectionInventoryItem(entry.recipe.name, entry.recipe.name, false, "", 0, []);
            row.craft = Object.assign(WuxCrafting.Describe(entry.recipe),
                {state: entry.status.state, status: entry.status.text, missing: `${entry.status.missing.length}`});
            entry.status.missing.forEach((text, index) => row.craft[`missing${index + 1}`] = text);
            return row;
        });
    }
}

var WuxWorkerInspectPopup = WuxWorkerInspectPopup || (function () {
    const getOpenInspectionPopup = function (callback) {
        let attributeHandler = new WorkerAttributeHandler();
        let selectTypeVariable = WuxDef.GetVariable("Popup_InspectSelectType");
        attributeHandler.addMod(selectTypeVariable);

        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let attributeHandler2 = new WorkerAttributeHandler();
            let inspectPopup;
            switch(attrHandler.parseString(selectTypeVariable)) {
                case "Popup_TechniqueInspectionName":
                    inspectPopup = new TechniqueInspectionPopup(attributeHandler2);
                    break;
                case "Popup_PerkInspectionName":
                    inspectPopup = new PerkTechniqueInspectionPopup(attributeHandler2);
                    break;
                case "Popup_ItemInspectionName":
                    inspectPopup = new ItemInspectionPopup(attributeHandler2);
                    break;
                case "Popup_ConsumablesInspectionName":
                    inspectPopup = new ConsumablesInspectionPopup(attributeHandler2);
                    break;
                case "Popup_GearInspectionName":
                    inspectPopup = new GearInspectionPopup(attributeHandler2);
                    break;
                case "Popup_GoodsInspectionName":
                    inspectPopup = new GoodsInspectionPopup(attributeHandler2);
                    break;
                case "Popup_GoodsForGearInspectionName":
                    inspectPopup = new GoodsForGearInspectionPopup(attributeHandler2);
                    break;
                case "Popup_FoodsInspectionName":
                    inspectPopup = new FoodsInspectionPopup(attributeHandler2);
                    break;
                case "Popup_IngsInspectionName":
                    inspectPopup = new IngsInspectionPopup(attributeHandler2);
                    break;
            }
            if (inspectPopup != undefined) {
                callback(inspectPopup);
            }
        });
        attributeHandler.run();
    }
    'use strict';

    // The 7 catalogs that share the ItemPopupValues card grid. selectType is the
    // Popup_InspectSelectType value each one's handler writes (setPopupType).
    // Built on first use, so it doesn't depend on where WuxItems/WuxGoods
    // sit in the assembled script.
    let itemCatalogs;
    // The open popup (getOpenInspectionPopup), plus, for an item catalog, one popup
    // per other catalog its cart holds entries from, all sharing one handler. The
    // open one is first: it closes the popup. callback(popups, addPopups, project): addPopups
    // are the ones with something to add (the open item catalog may have nothing in
    // the cart, e.g. consumables bought from the Weapon tab). purchasing: nothing happens
    // when the cart costs more than the player has. project: the crafting project the
    // popup is shopping for (readShopProject), undefined for none.
    const getOpenInspectionPopups = function (callback, purchasing) {
        let attributeHandler = new WorkerAttributeHandler();
        attributeHandler.turnName = INSPECT_CART_TURN;
        if (purchasing) attributeHandler.addMod(WuxDef.GetVariable("Jin"));
        let selectTypeVariable = WuxDef.GetVariable("Popup_InspectSelectType");
        let jobViewVariable = WuxDef.GetVariable("Popup_InspectSelectType", "JobView");
        attributeHandler.addMod([selectTypeVariable, WuxDef.GetVariable("Popup_Cart"), jobViewVariable, getCraftShopVariable("data")]);

        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let attributeHandler2 = new WorkerAttributeHandler();
            let selectType = attrHandler.parseString(selectTypeVariable);
            let openPopup = selectType === "Popup_TechniqueInspectionName" && attrHandler.parseString(jobViewVariable) == "on"
                ? new JobInspectionPopup(attributeHandler2) : createInspectionPopup(selectType, attributeHandler2);
            if (openPopup == undefined) return;
            let popups = [openPopup];
            let addPopups = popups;
            if (isItemCatalogSelectType(selectType)) {
                let types = [];
                let cart = InspectCart.read(attrHandler);
                // Purchase is greyed out then, but not yet right after a typed amount.
                if (purchasing && InspectCart.itemTotal(cart) > attrHandler.parseInt(WuxDef.GetVariable("Jin"))) return;
                let entries = cart.e;
                entries.forEach(entry => {
                    if (entry.t !== selectType && isItemCatalogSelectType(entry.t) && !types.includes(entry.t)) {
                        types.push(entry.t);
                    }
                });
                types.forEach(type => popups.push(createInspectionPopup(type, attributeHandler2)));
                if (!entries.some(entry => entry.t === selectType)) {
                    addPopups = popups.slice(1);
                }
            }
            callback(popups, addPopups, isItemCatalogSelectType(selectType) ? readShopProject(attrHandler) : undefined);
        });
        attributeHandler.run();
    };
    const isItemCatalogSelectType = function (selectType) {
        let catalogs = getItemCatalogs();
        return Object.keys(catalogs).some(kind => catalogs[kind].selectType === selectType);
    };
    // The item catalog (Popup_InspectSelectType value) a popup object belongs to.
    const getItemCatalogSelectTypeForPopup = function (inspectPopup) {
        let catalogs = getItemCatalogs();
        for (let kind in catalogs) {
            if (inspectPopup.constructor === catalogs[kind].popupClass) {
                return catalogs[kind].selectType;
            }
        }
        return "";
    };
    const createInspectionPopup = function (selectType, attributeHandler) {
        switch (selectType) {
            case "Popup_TechniqueInspectionName": return new TechniqueInspectionPopup(attributeHandler);
            case "Popup_PerkInspectionName": return new PerkTechniqueInspectionPopup(attributeHandler);
        }
        let catalogs = getItemCatalogs();
        for (let kind in catalogs) {
            if (catalogs[kind].selectType === selectType) {
                return new catalogs[kind].popupClass(attributeHandler);
            }
        }
        return undefined;
    };

    const getItemCatalogs = function () {
        if (itemCatalogs == undefined) {
            itemCatalogs = {
                Item: {popupClass: ItemInspectionPopup, handlerClass: ItemInspectPopupAttributeHandler,
                    database: WuxItems, selectType: "Popup_ItemInspectionName"},
                Consumables: {popupClass: ConsumablesInspectionPopup, handlerClass: ConsumablesInspectPopupAttributeHandler,
                    database: WuxItems, selectType: "Popup_ConsumablesInspectionName"},
                Gear: {popupClass: GearInspectionPopup, handlerClass: GearInspectPopupAttributeHandler,
                    database: WuxItems, selectType: "Popup_GearInspectionName"},
                Goods: {popupClass: GoodsInspectionPopup, handlerClass: GoodsInspectPopupAttributeHandler,
                    database: WuxGoods, selectType: "Popup_GoodsInspectionName"},
                GoodsForGear: {popupClass: GoodsForGearInspectionPopup, handlerClass: GoodsForGearInspectPopupAttributeHandler,
                    database: WuxGoods, selectType: "Popup_GoodsForGearInspectionName"},
                Foods: {popupClass: FoodsInspectionPopup, handlerClass: FoodsInspectPopupAttributeHandler,
                    database: WuxItems, selectType: "Popup_FoodsInspectionName"},
                Ings: {popupClass: IngsInspectionPopup, handlerClass: IngsInspectPopupAttributeHandler,
                    database: WuxGoods, selectType: "Popup_IngsInspectionName"}
            };
        }
        return itemCatalogs;
    };
    // Which of the item catalogs (getItemCatalogs) each group of categories opens in.
    const CATALOG_KINDS = {
        EquipmentType: "Item", ConsuType: "Consumables", GearType: "Gear",
        GoodsType: "GoodsForGear", FoodType: "Foods", IngType: "Ings"
    };
    // Builds a catalog's row list from database results. Also returns the items by
    // name (itemCache), so rows don't rebuild them (Get never caches).
    const buildCatalogItemList = function (items) {
        let itemCache = new Map();
        let inventoryItems = [];
        for (let item of items) {
            if (item == undefined) continue;
            itemCache.set(item.name, item);
            inventoryItems.push(new InspectionInventoryItem(item.name, item.name, false, "", 0, []));
        }
        return { inventoryItems: inventoryItems, itemCache: itemCache };
    };

    const openItemInspection = function (attributeHandler, inventoryTitle, inventoryItems, addType) {
            Debug.Log("Open Item Popup");
            let inspectPopup = new ItemInspectionPopup(attributeHandler);
            inspectPopup.open(inventoryTitle, inventoryItems, addType);
        },

        openTechniqueInspection = function (attributeHandler, inventoryTitle, inventoryItems, addType) {
            Debug.Log("Open Technique Popup");
            let inspectPopup = new TechniqueInspectionPopup(attributeHandler);
            inspectPopup.open(inventoryTitle, inventoryItems, addType);
        },

        // Every technique-catalog entry point (performStyleFilterInspection,
        // openRecommendedStylesInspection below, plus Worker-Jobs.js's seeTechniques)
        // opens through here, in 4 round trips like the item catalogs: Loading=1 ->
        // getSectionIDs -> getAttrs -> one setAttrs carrying the rows, the reveal and
        // Loading=0 together (InspectionPopup.openTechniqueCatalog).
        // search (optional): these rows are one of a search's pages (makeCatalogSearch).
        openTechniqueInspectionWithLoadingScreen = function (inventoryTitle, inventoryItems, addType, styleView, jobView, search) {
            let attributeHandler = new WorkerAttributeHandler();
            let inspectPopup = new TechniqueInspectionPopup(attributeHandler);
            inspectPopup.search = search;
            inspectPopup.open(inventoryTitle, inventoryItems, addType, styleView, jobView);
            let loader = new LoadingScreenHandler(attributeHandler, {hideWithLastWrite: true});
            loader.run();
        },

        // The Equipment catalog (kind "Item") through the shared item catalog open
        // below. Kept under this name for its callers (performItemListInspection,
        // the OpenItemInspectionWithLoadingScreen export). itemCache (optional):
        // Map<itemName, item> already built by the caller, see InspectionPopup.openItemCatalog.
        openItemInspectionWithLoadingScreen = function (inventoryTitle, inventoryItems, addType, itemCache) {
            openItemCatalogWithLoadingScreen("Item", inventoryTitle, inventoryItems, addType, itemCache);
        },

        // Opens any of the 7 item catalogs (kind: a key of getItemCatalogs) in 4 round
        // trips: Loading=1 -> getSectionIDs -> getAttrs -> one setAttrs carrying the rows,
        // the reveal and Loading=0 together (InspectionPopup.openItemCatalog).
        // itemView (optional): the open sub category (WuxGearSets), with its category's list.
        // search (optional): these rows are one of a search's pages (makeCatalogSearch); shop
        // (optional): one of the pages for a crafting project's parts (makeCraftShop).
        openItemCatalogWithLoadingScreen = function (kind, inventoryTitle, inventoryItems, addType, itemCache, itemView, search, shop) {
            let catalog = getItemCatalogs()[kind];
            let attributeHandler = new WorkerAttributeHandler();
            let inspectPopup = new catalog.popupClass(attributeHandler);
            inspectPopup.itemView = itemView;
            inspectPopup.search = search;
            inspectPopup.shop = shop;
            inspectPopup.open(inventoryTitle, inventoryItems, addType, itemCache);
            let loader = new LoadingScreenHandler(attributeHandler, {hideWithLastWrite: true});
            loader.run();
        },

        openPerkTechniqueInspection = function (attributeHandler, inventoryTitle, inventoryItems, addType) {
            Debug.Log("Open Perk Technique Popup");
            let inspectPopup = new PerkTechniqueInspectionPopup(attributeHandler);
            inspectPopup.open(inventoryTitle, inventoryItems, addType);
        },
        
        close = function () {
            let attributeHandler = new WorkerAttributeHandler();
            let selectTypeVariable = WuxDef.GetVariable("Popup_InspectSelectType");
            attributeHandler.addMod(selectTypeVariable);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let selectType = attrHandler.parseString(selectTypeVariable);

                // Only the technique/style catalog and the Perk Technique catalog
                // use their own dedicated repeater (TechPopupValues,
                // TechniqueInspectionPopup/PerkTechniqueInspectionPopup's own
                // constructors) instead of the shared ItemPopupValues every other
                // popup type defaults to - picking the right subclass here
                // (instead of always the base InspectionPopup) means close()'s
                // row-trimming (InspectionPopup.close, above) trims whichever
                // repeater this popup actually used, not always ItemPopupValues
                // regardless of which popup was open.
                let attributeHandler2 = new WorkerAttributeHandler();
                let inspectPopup;
                switch (selectType) {
                    case "Popup_TechniqueInspectionName":
                        inspectPopup = new TechniqueInspectionPopup(attributeHandler2);
                        break;
                    case "Popup_PerkInspectionName":
                        inspectPopup = new PerkTechniqueInspectionPopup(attributeHandler2);
                        break;
                    default:
                        inspectPopup = new InspectionPopup(attributeHandler2);
                }
                inspectPopup.close();
                attributeHandler2.run();

                // The style/perk adding systems both spend points live as a preview
                // while techniques are selected (toggleSelectedItem,
                // TechniqueInspectPopupAttributeHandler/PerkTechniqueInspectPopupAttributeHandler) -
                // if the popup is closing without confirming via Add (that flow
                // uses InspectionPopup.close() directly via addSelectedInspectElement,
                // not this function), discard that unconfirmed draft. This needs
                // its own separate attributeHandler/run() cycle, not nested inside
                // attributeHandler2's own callback - addMod calls made from within
                // an already-running getAttrs pass are registered too late to
                // actually get fetched.
                if (selectType == "Popup_TechniqueInspectionName" || selectType == "Popup_PerkInspectionName") {
                    let attributeHandler3 = new WorkerAttributeHandler();
                    let worker = selectType == "Popup_TechniqueInspectionName" ? new WuxStyleWorkerBuild() : new WuxPerkWorkerBuild();
                    let snapshotVar = WuxDef.GetVariable("Popup_InspectDraftSnapshot");
                    let tookSkillVar = WuxDef.GetVariable("Popup_StyleView", "tookskill");
                    attributeHandler3.addMod([worker.attrMax, snapshotVar, tookSkillVar]);
                    attributeHandler3.addGetAttrCallback(function (attrHandler) {
                        // A skill taken in the style popup (its lock note's Take
                        // button) updates the builder's actions now it's closed.
                        if (attrHandler.parseString(tookSkillVar) == "on") {
                            attrHandler.addUpdate(tookSkillVar, "0");
                            attributeHandler3.addFinishCallback(() => WuxWorkerActions.TriggerBuilderActionUpdate());
                        }
                        // Mirrors WuxWorkerBuild.resetChanges exactly, but reverting
                        // draft to the snapshot taken when this popup opened
                        // (initializePopup, TechniqueInspectPopupAttributeHandler/
                        // PerkTechniqueInspectPopupAttributeHandler) instead of
                        // attrBuildFinal - final is only ever updated by the
                        // Advancement tab's commit flow, so it can be stale
                        // relative to other draft-only changes (deleting a style,
                        // for instance, Worker-Styles.js's deleteListStyle) made
                        // outside this popup - reverting to it would silently undo
                        // those. updatePoints is also called explicitly here since
                        // resetChanges never recomputes the displayed
                        // remaining-points value on its own.
                        worker.setBuildStats(snapshotVar, attrHandler);
                        worker.cleanBuildStats();
                        worker.setBuildStatVariables(attrHandler);
                        worker.revertBuildStatsDraft(attrHandler);
                        worker.updatePoints(attrHandler);
                    });
                    attributeHandler3.run();
                }
            });
            attributeHandler.run();
        },

        selectInspectionItemFromActiveGroup = function (eventinfo) {
            let attributeHandler = new WorkerAttributeHandler();
            let selectTypeVariable = WuxDef.GetVariable("Popup_InspectSelectType");
            attributeHandler.addMod(selectTypeVariable);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let attributeHandler2 = new WorkerAttributeHandler();

                let repeater = new WorkerRepeatingSectionHandler("ItemPopupValues");
                let selectedId = repeater.getIdFromFieldName(eventinfo.sourceAttribute);
                
                let inspectPopup;
                switch(attrHandler.parseString(selectTypeVariable)) {
                    case "Popup_TechniqueInspectionName":
                        inspectPopup = new TechniqueInspectionPopup(attributeHandler2);
                        break;
                    case "Popup_PerkInspectionName":
                        inspectPopup = new PerkTechniqueInspectionPopup(attributeHandler2);
                        break;
                    case "Popup_ItemInspectionName":
                        inspectPopup = new ItemInspectionPopup(attributeHandler2);
                        break;
                    case "Popup_ConsumablesInspectionName":
                        inspectPopup = new ConsumablesInspectionPopup(attributeHandler2);
                        break;
                    case "Popup_GearInspectionName":
                        inspectPopup = new GearInspectionPopup(attributeHandler2);
                        break;
                    case "Popup_GoodsInspectionName":
                        inspectPopup = new GoodsInspectionPopup(attributeHandler2);
                        break;
                    case "Popup_GoodsForGearInspectionName":
                        inspectPopup = new GoodsForGearInspectionPopup(attributeHandler2);
                        break;
                    case "Popup_FoodsInspectionName":
                        inspectPopup = new FoodsInspectionPopup(attributeHandler2);
                        break;
                    case "Popup_IngsInspectionName":
                        inspectPopup = new IngsInspectionPopup(attributeHandler2);
                        break;
                }
                if (inspectPopup != undefined) {
                    inspectPopup.selectItem(selectedId);
                }
                attributeHandler2.run();
            });
            attributeHandler.run();
        },

        // Fills in the technique of an owned item's card on the Gear page when its
        // row is opened. repeaterId:
        // the owned item repeater the row is in; the item is its "Gear"-prefixed
        // ItemName (performAddSelectedInspectElementItem above always populates it). A
        // Goods row has none in WuxItems, so it's skipped. An item's technique is its
        // own embedded UsableItem technique when it has one, else the first of its
        // shared common ones (item.getCommonTechniques). The item popup's cards don't
        // use this: they're written with theirs
        // (ItemInspectPopupAttributeHandler.setInventoryItemData).
        populateItemAssociatedTechnique = function (eventinfo, repeaterId) {
            if (eventinfo.newValue !== "on") {
                return;
            }
            let attributeHandler = new WorkerAttributeHandler();
            let repeater = new WorkerRepeatingSectionHandler(repeaterId);
            let selectedId = repeater.getIdFromFieldName(eventinfo.sourceAttribute);

            let itemNameField = repeater.getFieldName(selectedId, WuxDef.Get("Gear").getVariable(`-${WuxDef.GetVariable("ItemName")}`));
            attributeHandler.addMod(itemNameField);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let item = WuxItems.Get(attrHandler.parseString(itemNameField));
                if (item == undefined) {
                    return;
                }
                let technique = (item.itemType == "UsableItem" && item.hasTechnique) ? item.technique
                    : (item.getCommonTechniques ? item.getCommonTechniques()[0] : undefined);
                if (technique == undefined) {
                    return;
                }

                let techniqueAttributeHandler = new TechniqueDataAttributeHandler(attrHandler, "Action");
                techniqueAttributeHandler.setRepeaterData(repeater, selectedId);
                techniqueAttributeHandler.setTechniqueInfo(technique, false);
            });
            attributeHandler.run();
        },

        // Given an item card's new amount (toggleItemSelected), lights or unlights
        // the card and sets the item's amount in the cart (InspectCart), which
        // redraws the Selected sidebar, its total and the Add/Purchase gating.
        recomputeItemSelection = function (attrHandler, repeater, selectedId, newCount) {
            let itemNameVar = WuxDef.GetVariable("Popup_ItemSelectName");
            let itemIsOnVar = WuxDef.GetVariable("Popup_ItemSelectIsOn");

            let itemName = attrHandler.parseString(repeater.getFieldName(selectedId, itemNameVar));
            attrHandler.addUpdate(repeater.getFieldName(selectedId, itemIsOnVar), newCount > 0 ? "on" : "0");

            // The cart, not the rows, holds every selection (rows only show the
            // current tab), so the total and Add/Purchase gating come from it.
            if (itemName === "") return;
            let cart = InspectCart.read(attrHandler);
            InspectCart.setItemCount(cart, itemName, newCount,
                attrHandler.parseString(WuxDef.GetVariable("Popup_InspectSelectType")),
                [attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType")),
                    attrHandler.parseString(WuxDef.GetVariable("Popup_InspectAddType", "2"))]);
            InspectCart.writeItemCart(attrHandler, cart);
            writeShopCart(attrHandler, cart);
        },
        // What a quantity change needs beyond the row: the cart, the popup type and
        // Add/Purchase types it records, and Jin for the affordability check.
        addItemSelectionMods = function (attributeHandler) {
            attributeHandler.addMod([
                WuxDef.GetVariable("Jin"), WuxDef.GetVariable("Popup_Cart"),
                WuxDef.GetVariable("Popup_InspectSelectType"),
                WuxDef.GetVariable("Popup_InspectAddType"), WuxDef.GetVariable("Popup_InspectAddType", "2")
            ]);
        },

        // An item card's Select button (printCatalogItemFullDisplay, WuxGS-Base.js):
        // puts the item in the cart with an amount of 1, or takes it out if it is
        // already there. The amount is changed in the Selected sidebar (stepCartEntry).
        toggleItemSelected = function (eventinfo) {
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.turnName = INSPECT_CART_TURN;
            attributeHandler.addRepeatingSection("ItemPopupValues");

            let itemCountVar = WuxDef.GetVariable("Popup_ItemSelectCount");
            attributeHandler.getRepeatingSection("ItemPopupValues").addFieldNames([WuxDef.GetVariable("Popup_ItemSelectName"), itemCountVar]);
            addItemSelectionMods(attributeHandler);
            addShopCartMods(attributeHandler);

            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let repeater = attrHandler.getRepeatingSection("ItemPopupValues");
                let selectedId = repeater.getIdFromFieldName(eventinfo.sourceAttribute);
                if (attrHandler.parseString(getCraftShopVariable(WuxDef._max)) === "on") {
                    let partIndex = parseInt(attrHandler.parseString(repeater.getFieldName(selectedId, getCraftShopVariable("part")))) - 1;
                    let itemName = attrHandler.parseString(repeater.getFieldName(selectedId, WuxDef.GetVariable("Popup_ItemSelectName")));
                    if (isNaN(partIndex) || itemName === "") return;
                    setShopCart(attrHandler, (project, counts) => WuxCrafting.PickShopItem(project, counts, partIndex, itemName));
                    return;
                }

                let countField = repeater.getFieldName(selectedId, itemCountVar);
                let newCount = (attrHandler.parseInt(countField) || 0) > 0 ? 0 : 1;
                attrHandler.addUpdate(countField, newCount);

                recomputeItemSelection(attrHandler, repeater, selectedId, newCount);
            });
            attributeHandler.run();
        },

        // Add/Purchase. An item cart can hold entries from several catalogs (Weapons
        // and Tonics are Equipment and Consumables, Supplies
        // and Materials are Gear and Goods for Gear, Beverages and Sugars are Foods
        // and Ingredients), so each catalog in it runs its own add over its own
        // entries, all in one write; the technique catalogs have just the one.
        addSelectedInspectElement = function () {
            Debug.Log("Add SelectedInspection");
            getOpenInspectionPopups((inspectPopups, addPopups, project) => {
                addPopups.forEach(inspectPopup => inspectPopup.addItem());
                finishAdding(inspectPopups[0], project);
            });
        },

        addSelectedInspectElement2 = function () {
            Debug.Log("Add SelectedInspection 2");
            getOpenInspectionPopups((inspectPopups, addPopups, project) => {
                addPopups.forEach(inspectPopup => inspectPopup.addItem2());
                finishAdding(inspectPopups[0], project);
            }, true);
        },

        // What was picked is in the lists: the popup closes, or goes back to the crafting
        // project it was shopping for, set to use the material that was bought.
        finishAdding = async function (inspectPopup, project) {
            if (project == undefined) {
                inspectPopup.close();
                inspectPopup.attributeHandler.run();
                return;
            }
            let attributeHandler = inspectPopup.attributeHandler;
            attributeHandler.addMod(WuxDef.GetVariable("Popup_Cart"));
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let shop = WuxCrafting.GetShop(project, InspectCart.counts(InspectCart.read(attrHandler)));
                let materialPart = shop.parts.findIndex(part => part.isMaterial);
                let material = materialPart >= 0 ? WuxCrafting.GetShopChosen(shop, materialPart)[0] : undefined;
                if (material != undefined) attrHandler.addUpdate(CraftingInspectionPopup.getSetupVariable("material"), material.name);
                // In the same write, so a second press finds nothing to add.
                InspectCart.clear(attrHandler);
            });
            let characterId = getActiveCharacterId();
            await attributeHandler.run();
            if (characterId) setActiveCharacterId(characterId);
            return openCraftingCatalog(undefined, undefined, false, true);
        };

    // Every Gear page catalog's category (Equipment, Gear, Goods, Goods for Gear, Foods,
    // Ingredients, Consumables): one path, see openItemCatalogWithLoadingScreen.
    const performCatalogFilterInspection = function (kind, filters, title, addType) {
        let catalog = getItemCatalogs()[kind];
        let items = catalog.database.Filter(filters);
        // A Gear page category opens on one of its sub categories (the pressed one, else
        // its first).
        let type = WuxGearSets.GetTypeByTitle(title);
        let subs = type != undefined ? WuxGearSets.GetSubCategories(type) : [];
        let itemView = subs.find(sub => sub === pendingItemSubCategory) || subs[0];
        pendingItemSubCategory = undefined;
        if (itemView != undefined) {
            items = items.filter(item => item != undefined && itemView.itemNames.includes(item.name));
        }
        let { inventoryItems, itemCache } = buildCatalogItemList(items);
        openItemCatalogWithLoadingScreen(kind, title, inventoryItems, addType, itemCache, itemView);
    };

    // A sub category in the item view's list (printItemViewList, WuxGS-Base.js): its
    // category's catalog, as its tab opens it, on that sub category.
    const openItemSubCategory = function (eventinfo) {
        let sub = WuxGearSets.GetByButton(eventinfo.sourceAttribute);
        if (sub == undefined) return;
        openItemPage(sub);
    };
    const openItemPage = function (sub) {
        pendingItemSubCategory = sub;
        let tabEvent = {sourceAttribute: sub.type.getVariable(), newValue: "on"};
        switch (sub.type.group) {
            case "EquipmentType": WuxWorkerGear.OpenFindItems(tabEvent); break;
            case "ConsuType": WuxWorkerGear.OpenFindConsumables(tabEvent); break;
            case "GearType": WuxWorkerGear.OpenFindGear(tabEvent); break;
            case "GoodsType": WuxWorkerGear.OpenFindGoodsForGear(tabEvent); break;
            case "FoodType": WuxWorkerGear.OpenFindFoodsItem(tabEvent); break;
            case "IngType": WuxWorkerGear.OpenFindIngsItem(tabEvent); break;
        }
        pendingItemSubCategory = undefined;
    };

    // Something was typed in the search box (Popup_CatalogSearch): opens the first page with a
    // match. Or it was cleared (its x), which goes back to the page open before.
    const searchCatalog = function (text) {
        return openCatalogSearch(0, text);
    };
    // A line in the search's sidebar (printSearchList, WuxGS-Base.js): the same search on that page.
    const openSearchLine = function (index) {
        return openCatalogSearch(index - 1);
    };
    // text: left out, the search that is open.
    const openCatalogSearch = function (index, typedText) {
        let openNumber = takeCatalogOpenNumber();
        let textVar = getCatalogSearchVariable();
        let showVar = getCatalogSearchVariable("show");
        let pageVar = getCatalogSearchVariable("page");
        let attributeHandler = new WorkerAttributeHandler();
        attributeHandler.addMod([textVar, showVar, pageVar]);
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            if (!isLatestCatalogOpen(openNumber)) return;
            let text = (typedText != undefined ? typedText : attrHandler.parseString(textVar)).trim();
            let isBlank = getSearchEntries(text).length === 0;
            let pageKey = attrHandler.parseString(pageVar);
            let box = attrHandler.parseString(showVar);
            if (box === "Items") {
                // From a shop page, as from its tabs' first materials.
                let isShop = pageKey === CRAFT_SHOP_PAGE;
                let page = isShop ? getFirstMaterialPage() : getItemPage(pageKey);
                if (page == undefined) return;
                if (isBlank && isShop) openShopPage();
                else if (isBlank) openItemPage(page);
                else openItemSearch(text, index, page, openNumber);
            } else if (box === "Styles") {
                let [styleKey, skillTitle] = pageKey.split("|");
                if (isBlank) openStyleView(styleKey, skillTitle);
                else openStyleSearch(text, index, styleKey, openNumber);
            }
        });
        return attributeHandler.run();
    };
    // Every catalog's categories, the ones of the catalog searched from first. openPage: the
    // page open before, whose tabs and cart stay.
    const openItemSearch = function (text, index, openPage, openNumber) {
        let matches = makeSearchMatcher(text);
        let sectionGroups = Object.values(CATALOG_TAB_SECTIONS).find(groups => groups.includes(openPage.type.group)) || [];
        let types = WuxGearSets.GetTypes();
        types = types.filter(type => sectionGroups.includes(type.group)).concat(types.filter(type => !sectionGroups.includes(type.group)));
        let pages = types.flatMap(type => WuxGearSets.GetSubCategories(type).map(sub => ({
            key: getItemPageKey(sub), heading: WuxGearSets.GetTabTitle(type), title: sub.title,
            matches: sub.itemNames.filter(matches), total: sub.itemNames.length, type: type
        }))).filter(page => page.matches.length > 0);
        let search = makeCatalogSearch(text, pages, index, ["item", "items"], openNumber);
        let page = search.page || {type: openPage.type, title: openPage.title, matches: []};
        let kind = CATALOG_KINDS[page.type.group];
        let database = getItemCatalogs()[kind].database;
        let { inventoryItems, itemCache } = buildCatalogItemList(page.matches.map(name => database.Get(name)));
        openItemCatalogWithLoadingScreen(kind, openPage.type.getTitle(), inventoryItems, ["Add Items", "Purchase Items"], itemCache,
            { type: page.type, key: "", title: page.title, itemNames: page.matches }, search);
    };
    // The button over a search's cards: the open page with everything in it.
    const openWholeSearchPage = function () {
        let openVar = getCatalogSearchVariable("open");
        let attributeHandler = new WorkerAttributeHandler();
        attributeHandler.addMod(openVar);
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let pageKey = attrHandler.parseString(openVar);
            if (WuxStyleSets.IsStyleKey(pageKey)) {
                openStyleView(pageKey);
                return;
            }
            let page = getItemPage(pageKey);
            if (page != undefined) openItemPage(page);
        });
        return attributeHandler.run();
    };

    // The crafting catalog (CraftingInspectionPopup), one sub category at a time like the
    // shops'. New Project starts it on the first; its list and tabs reopen it with one of
    // the two changed.
    // isFromShop: coming back from a project's shop page, whose cart is emptied.
    const openCraftingCatalog = function (page, filter, isNew, isFromShop) {
        takeCatalogOpenNumber();
        let attributeHandler = new WorkerAttributeHandler();
        let inspectPopup = new CraftingInspectionPopup(attributeHandler);
        inspectPopup.isFromShop = isFromShop;
        inspectPopup.open(page, filter, isNew);
        let loader = new LoadingScreenHandler(attributeHandler, {hideWithLastWrite: true});
        return loader.run();
    };
    const openCrafting = function () {
        Debug.Log("Open Crafting Catalog");
        return openCraftingCatalog({category: WuxCrafting.GetCategories()[0].key}, WuxCrafting.GetSections()[0].key, true);
    };
    // A category in the list, which opens on its first sub category, or a sub category.
    const openCraftingCategory = function (eventinfo) {
        let source = (eventinfo.sourceAttribute || "").toLowerCase();
        let isSource = key => WuxDef.GetVariable("Popup_CraftView", `item_${key}`).toLowerCase() === source;
        let page = WuxCrafting.GetCategories().flatMap(category =>
            [{category: category.key}].concat(category.subs.map(sub => ({category: category.key, sub: sub.key}))))
            .find(entry => isSource(entry.sub != undefined ? `${entry.category}_${entry.sub}` : entry.category));
        if (page == undefined) return;
        return openCraftingCatalog(page);
    };
    const setCraftingFilter = function (filter) {
        return openCraftingCatalog(undefined, filter);
    };
    // The set-up beside the cards: selecting a card's item, then its choices.
    const pickCraftingItem = function (eventinfo) {
        let attributeHandler = new WorkerAttributeHandler();
        new CraftingInspectionPopup(attributeHandler).pickItem(eventinfo);
        return attributeHandler.run();
    };
    // The set-up's Shop for missing parts button.
    const openCraftShop = function () {
        let openNumber = takeCatalogOpenNumber();
        let attributeHandler = new WorkerAttributeHandler();
        new CraftingInspectionPopup(attributeHandler).shopForParts(project =>
            showShopPage(project, { s: getCatalogSectionForTitle(getFirstMaterialPage().type.getTitle()), e: [] }, 0, openNumber));
        return attributeHandler.run();
    };
    const getFirstMaterialPage = function () {
        return WuxGearSets.GetTypes().filter(type => type.group === "GoodsType").flatMap(type => WuxGearSets.GetSubCategories(type))[0];
    };
    // A page of the open project's shop: a line in its sidebar, or the one open last (its tab).
    const openShopPage = function (line) {
        let openNumber = takeCatalogOpenNumber();
        let pageVar = getCraftShopVariable("page");
        let attributeHandler = new WorkerAttributeHandler();
        attributeHandler.addMod([pageVar, getCraftShopVariable("data"), WuxDef.GetVariable("Popup_Cart")]);
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let project = readShopProject(attrHandler);
            if (project == undefined || !isLatestCatalogOpen(openNumber)) return;
            showShopPage(project, InspectCart.read(attrHandler), (line || attrHandler.parseInt(pageVar) || 1) - 1, openNumber);
        });
        return attributeHandler.run();
    };
    const showShopPage = function (project, cart, index, openNumber) {
        let shop = makeCraftShop(project, cart, index, openNumber);
        openItemCatalogWithLoadingScreen("Item", getFirstMaterialPage().type.getTitle(), shop.rows, ["Add Items", "Purchase Items"],
            shop.itemCache, undefined, undefined, shop);
    };
    // The page on line index (0: everything missing): its rows, and what its tab and sidebar
    // show (writeShop). The parts are counted without the cart, so lines never move while
    // shopping. Only a part that one item would do for shows its card on the first page; any
    // other has a button for each of its sub categories there.
    const makeCraftShop = function (project, cart, index, openNumber) {
        let counted = WuxCrafting.GetShop(project, InspectCart.counts(cart));
        let { title, parts } = WuxCrafting.GetShop(project, new Map());
        let lines = WuxCrafting.GetShopLines(parts);
        let open = lines[index] || lines[0];
        let itemCache = new Map();
        let rows = [];
        let addHead = (partIndex, text, fields) => {
            let head = makeCatalogDivider(text, "", getShopShortText(parts[partIndex]), "none");
            head.shop = Object.assign({part: partIndex + 1}, fields);
            rows.push(head);
        };
        let addCards = (partIndex, names) => names.forEach(name => {
            let database = getItemCatalogs()[getCatalogKindForItem(name)].database;
            itemCache.set(name, database.Get(name));
            let row = new InspectionInventoryItem(name, name, false, "", 0, []);
            row.shop = Object.assign({part: partIndex + 1}, getShopRowFields(counted, partIndex, name));
            rows.push(row);
        });
        if (open.part >= 0) {
            addHead(open.part, open.sub != undefined ? `${parts[open.part].label} \u00b7 ${open.title}` : open.title,
                getShopRowFields(counted, open.part, ""));
            addCards(open.part, open.names);
        } else {
            parts.forEach((part, partIndex) => {
                if (part.short === 0) return;
                let fields = getShopRowFields(counted, partIndex, "");
                lines.filter(line => line.part === partIndex && line.sub != undefined).forEach((line, choice) => {
                    fields[`pick${choice + 1}`] = `${line.title} \u00b7 ${line.names.length}`;
                    fields[`pickto${choice + 1}`] = lines.indexOf(line) + 1;
                });
                addHead(partIndex, part.label, fields);
                if (part.names.length === 1) addCards(partIndex, part.names);
            });
        }
        let missingCount = parts.filter(part => part.short > 0).length;
        if (rows.length === 0) rows.push(makeCatalogDivider("You have everything you need", "", " ", "none"));
        return {project: project, cart: cart, title: title, parts: parts, lines: lines, index: lines.indexOf(open), openNumber: openNumber,
            rows: rows, itemCache: itemCache, missingCount: missingCount,
            found: `${missingCount} of ${parts.length} parts missing for ${title}`, still: WuxCrafting.GetShopMissingText(counted)};
    };
    const getCatalogKindForItem = function (name) {
        return CATALOG_KINDS[WuxGearSets.GetTypes().find(type => WuxGearSets.GetSubCategories(type).some(sub => sub.itemNames.includes(name))).group];
    };
    // A sub category's button on the first page.
    const openShopChoice = function (eventinfo) {
        let choice = (eventinfo.sourceAttribute || "").toLowerCase().match(/pickgo(\d+)$/);
        if (choice == null) return;
        let lineVar = getCraftShopVariable(`pickto${choice[1]}`);
        let attributeHandler = new WorkerAttributeHandler();
        attributeHandler.addRepeatingSection("ItemPopupValues");
        attributeHandler.getRepeatingSection("ItemPopupValues").addFieldNames([lineVar]);
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let repeater = attrHandler.getRepeatingSection("ItemPopupValues");
            let line = attrHandler.parseInt(repeater.getFieldName(repeater.getIdFromFieldName(eventinfo.sourceAttribute), lineVar));
            if (line > 0) openShopPage(line);
        });
        return attributeHandler.run();
    };
    // Changes the cart while shopping for a project: change(project, counts) gives the new
    // counts, and each new item is added by the catalog that sells it.
    const setShopCart = function (attrHandler, change) {
        let project = readShopProject(attrHandler);
        if (project == undefined) return;
        let cart = InspectCart.read(attrHandler);
        change(project, InspectCart.counts(cart)).forEach((count, name) => InspectCart.setItemCount(cart, name, count,
            getItemCatalogs()[getCatalogKindForItem(name)].selectType, ["Add Items", "Purchase Items"]));
        InspectCart.writeItemCart(attrHandler, cart);
        writeShopCart(attrHandler, cart);
    };
    // The button over the first page: every missing part that needs no choice.
    const selectAllShopParts = function () {
        let attributeHandler = new WorkerAttributeHandler();
        attributeHandler.turnName = INSPECT_CART_TURN;
        attributeHandler.addMod([WuxDef.GetVariable("Popup_Cart"), WuxDef.GetVariable("Jin")]);
        attributeHandler.addRepeatingSection("ItemPopupValues");
        addShopCartMods(attributeHandler);
        attributeHandler.addGetAttrCallback(attrHandler => setShopCart(attrHandler, WuxCrafting.PickShopParts));
        return attributeHandler.run();
    };
    const leaveCraftShop = function () {
        return openCraftingCatalog(undefined, undefined, false, true);
    };
    const changeCraftingSetup = function (change) {
        let attributeHandler = new WorkerAttributeHandler();
        new CraftingInspectionPopup(attributeHandler).changeSetup(change);
        return attributeHandler.run();
    };
    const setCraftingWay = function (way) {
        return changeCraftingSetup(choice => Object.assign(choice, {way: way}));
    };
    const setCraftingMaterial = function (eventinfo) {
        let source = (eventinfo.sourceAttribute || "").toLowerCase();
        let material = WuxCrafting.GetMaterials().find(entry =>
            CraftingInspectionPopup.getSetupVariable(`mat_${entry.key}`).toLowerCase() === source);
        if (material == undefined) return;
        return changeCraftingSetup(choice => Object.assign(choice, {material: material.name}));
    };
    // A line of the goods to pick from: one more, one fewer, or an amount typed in.
    const pickCraftingGoods = function (eventinfo) {
        let source = (eventinfo.sourceAttribute || "").toLowerCase().match(/pick(up|down|num)(\d+)$/);
        if (source == null) return;
        return changeCraftingSetup((choice, read) => Object.assign(choice, {pickChange: Object.assign({name: read(`pickname${source[2]}`)},
            source[1] === "num" ? {count: read(`picknum${source[2]}`)} : {step: source[1] === "up" ? 1 : -1})}));
    };
    // Clear ("clear") and Pick the rest ("fill").
    const changeCraftingPicks = function (change) {
        return changeCraftingSetup(choice => Object.assign(choice, {pickChange: {[change]: true}}));
    };
    const turnCraftingPickPage = function () {
        return changeCraftingSetup(choice => Object.assign(choice, {pickPage: choice.pickPage + 1}));
    };
    // step 0: the amount was typed in.
    const stepCraftingCount = function (step) {
        return changeCraftingSetup(choice => Object.assign(choice, {count: (Number(choice.count) || 0) + step}));
    };

    // One start at a time: a second press before the first is saved would read the same
    // parts again and make the project twice.
    let isStartingProject = false;
    const startCraftingProject = async function () {
        if (isStartingProject) return;
        isStartingProject = true;
        try {
            let attributeHandler = new WorkerAttributeHandler();
            new CraftingInspectionPopup(attributeHandler).startProject();
            await attributeHandler.run();
        } finally {
            isStartingProject = false;
        }
    };
    // A project's Delete button on the Crafting card. Its parts are already used up.
    const deleteCraftingProject = function (eventinfo) {
        let attributeHandler = new WorkerAttributeHandler();
        attributeHandler.addRepeatingSection("RepeatingCrafting");
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let projects = attrHandler.getRepeatingSection("RepeatingCrafting");
            let source = projects.getIdFromFieldName(eventinfo.sourceAttribute).toLowerCase();
            projects.ids.filter(id => id.toLowerCase() === source).forEach(id => projects.removeId(id));
            CraftingInspectionPopup.writeProjectIds(attrHandler);
        });
        return attributeHandler.run();
    };

    // Puts a finished project's item in its Inventory list, the same way Add Items does, and
    // takes the project off the Crafting card (the API does it itself after a last success,
    // !craftcheck). rowId: in any case, as Roll20 may lower it. One call at a time: a
    // second press before the first is saved would add the item twice.
    let collectingProjects = Promise.resolve();
    const collectProjects = function (rowId) {
        let characterId = getActiveCharacterId();
        let keepCharacter = () => {
            if (characterId) setActiveCharacterId(characterId);
        };
        collectingProjects = collectingProjects.then(async function () {
            keepCharacter();
            let finished = await readFinishedProjects();
            for (let project of finished) {
                if (project.id.toLowerCase() !== rowId.toLowerCase()) continue;
                keepCharacter();
                await addCollectedItem(project.id, project.item, project.count);
            }
        }).catch(error => Debug.LogError(`[collectProjects] ${error.message}`));
        return collectingProjects;
    };
    // The card's projects with no work or wait left: [{id, item, count}].
    const readFinishedProjects = async function () {
        let projectVar = suffix => WuxDef.GetVariable("Gear_Project", suffix);
        let finished = [];
        let attributeHandler = new WorkerAttributeHandler();
        attributeHandler.addRepeatingSection("RepeatingCrafting");
        attributeHandler.getRepeatingSection("RepeatingCrafting").addFieldNames(["item", "count", "state"].map(projectVar));
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let projects = attrHandler.getRepeatingSection("RepeatingCrafting");
            projects.iterate(function (id) {
                let name = attrHandler.parseString(projects.getFieldName(id, projectVar("item")));
                if (attrHandler.parseString(projects.getFieldName(id, projectVar("state"))) !== "done" || !WuxItems.Has(name)) return;
                finished.push({id: id, item: WuxItems.Get(name), count: attrHandler.parseInt(projects.getFieldName(id, projectVar("count"))) || 1});
            });
        });
        await attributeHandler.run();
        return finished;
    };
    const addCollectedItem = function (projectId, item, count) {
        let attributeHandler = new WorkerAttributeHandler();
        let catalog = getItemCatalogs()[WuxCrafting.GetGearList(item.name).catalog];
        let inspectPopup = new catalog.popupClass(attributeHandler);
        inspectPopup.addListMods();
        attributeHandler.addRepeatingSection("RepeatingCrafting");
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            for (let i = 0; i < count; i++) {
                inspectPopup.addToList(attrHandler, item);
            }
            attrHandler.getRepeatingSection("RepeatingCrafting").removeId(projectId);
            CraftingInspectionPopup.writeProjectIds(attrHandler);
        });
        return attributeHandler.run();
    };
    // The Crafting card's Collect button, on a project whose work is done.
    const collectCraftingProject = function (eventinfo) {
        return collectProjects(new WorkerRepeatingSectionHandler("RepeatingCrafting").getIdFromFieldName(eventinfo.sourceAttribute));
    };
    const performItemFilterInspection = function (filters, title, addType) {
        performCatalogFilterInspection("Item", filters, title, addType);
    };

    const openItemFilterInspection = function (filters, title, addType) {
        Debug.Log("Open Item Filter Inspection");
        performItemFilterInspection(filters, title, addType);
    };

    const openConsumableInspection = function (attributeHandler, inventoryTitle, inventoryItems, addType) {
        Debug.Log("Open Consumable Popup");
        let inspectPopup = new ConsumablesInspectionPopup(attributeHandler);
        inspectPopup.open(inventoryTitle, inventoryItems, addType);
    };

    const openConsumableFilterInspection = function (filters, title) {
        Debug.Log("Open Consumable Filter Inspection");
        performCatalogFilterInspection("Consumables", filters, title, ["Add Items", "Purchase Items"]);
    };

    const performItemListInspection = function (items, title, addType) {
        let inventoryItems = new ItemListInventoryItemHandler(items);
        openItemInspectionWithLoadingScreen(title, inventoryItems.items, addType, inventoryItems.itemCache);
    };

    const openItemListInspection = function (items, title, addType) {
        Debug.Log("Open Item List Inspection");
        performItemListInspection(items, title, addType);
    };

    const performStyleFilterInspection = function (filters, title) {
        let attributeHandler = new WorkerAttributeHandler();
        addLearnedStyleSetSection(attributeHandler);
        attributeHandler.addMod([
            WuxDef.GetVariable("Forme_ShowFromNonElement"),
            WuxDef.GetVariable("Forme_ShowLevelRestricted"),
            WuxDef.GetVariable("Affinity"),
            WuxDef.GetVariable("AdvancedAffinity"),
            WuxDef.GetVariable("Ancestry"),
            WuxDef.GetVariable("CR", WuxDef._max)
        ]);

        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let showFromNonElement = attrHandler.parseString(WuxDef.GetVariable("Forme_ShowFromNonElement"));
            let showLevelRestricted = attrHandler.parseString(WuxDef.GetVariable("Forme_ShowLevelRestricted"));
            let userAffinities = getUserAffinities(attrHandler);
            let userCr = attrHandler.parseInt(WuxDef.GetVariable("CR", WuxDef._max));

            // Techniques of a style the character already knows are left out: a
            // style is learned whole, so there is nothing left to select there.
            // Read from the Learned Styles rows (RepeatingStyleSets), the same
            // source selectItem/addItem use.
            let learnedStyleKeys = readLearnedStyleKeys(attrHandler);

            let matchesAffinity = function (style) {
                if (showFromNonElement !== "0") return true;
                if (style.affinity === "") return true;
                let affinityParts = style.affinity.split(";").map(s => s.trim());
                return affinityParts.some(part => userAffinities.includes(part));
            };

            // Only techniques some style grants can be learned (a style is the unit).
            // An Awakening's styles come only with its perk (WuxStyleSets.IsPerkStyle).
            let baseStyles = getFilteredBaseStyles(filters).filter(function (style) {
                let styleKey = WuxStyleSets.GetKeyForTechnique(style.name);
                return styleKey != undefined && !WuxStyleSets.IsPerkStyle(styleKey)
                    && !isTechniqueStyleLearned(style.name, learnedStyleKeys);
            });
            let learnableStyles = baseStyles.filter(function (style) {
                return matchesAffinity(style) && style.tier <= userCr;
            });
            let unlearnableStyles = showLevelRestricted !== "0"
                ? baseStyles.filter(function (style) { return matchesAffinity(style) && style.tier > userCr; })
                : [];

            let inventoryItemHandler = new InspectionInventoryItemHandler();
            let sortedStyles = WuxTechs.SortFilteredTechniquesByRequirement(learnableStyles.concat(unlearnableStyles));
            let maxTier = 9;

            let addTierGroup = function (tier, isLearnable) {
                let tierData = sortedStyles.get(tier);
                tierData.iterate(function (techsByAffinity, affinity) {
                    if (techsByAffinity.length === 0) return;

                    let requirement = makeRequirement(tier, affinity, userCr, userAffinities);

                    techsByAffinity.forEach(function (technique) {
                        let styleItem = new InspectionInventoryItem(technique.name, technique.name, false, undefined, undefined, technique.getAffinityParts());
                        applyRequirement(styleItem, requirement);
                        inventoryItemHandler.addItem(styleItem);
                    });
                });
            };

            for (let tier = Math.min(maxTier, userCr); tier >= 1; tier--) {
                addTierGroup(tier, true);
            }
            if (showLevelRestricted !== "0") {
                for (let tier = userCr + 1; tier <= maxTier; tier++) {
                    addTierGroup(tier, false);
                }
            }

            openTechniqueInspectionWithLoadingScreen(title, inventoryItemHandler.items, ["Add Style"]);
        });

        attributeHandler.run();
    };

    const shuffleArray = function (array) {
        for (let i = array.length - 1; i > 0; i--) {
            let j = Math.floor(Math.random() * (i + 1));
            let temp = array[i];
            array[i] = array[j];
            array[j] = temp;
        }
        return array;
    };

    const formatListWithOr = function (items) {
        if (items.length === 1) return items[0];
        if (items.length === 2) return `${items[0]} or ${items[1]}`;
        return `${items.slice(0, -1).join(", ")}, or ${items[items.length - 1]}`;
    };

    // A technique's requirements for a catalog card ("Level 4 · Fire affinity") and
    // whether the player meets them: the card's requirement box shows them, green
    // when met, red when not (writeCatalogLock, printCatalogSelectSection in
    // WuxGS-Base.js). The technique popups have no group headers.
    const makeRequirement = function (tier, affinity, userCr, userAffinities) {
        let level = Format.GetLevelPrerequisites(tier);
        let parts = [`Level ${level > 0 ? level : 1}`];
        let affinityParts = affinity.split(";").map(s => s.trim()).filter(s => s !== "");
        if (affinityParts.length > 0) {
            let coreElements = ["Wood", "Fire", "Earth", "Metal", "Water"];
            parts.push(coreElements.every(element => affinityParts.includes(element))
                ? "Able to cast magic"
                : `${formatListWithOr(affinityParts)} affinity`);
        }
        let met = tier <= userCr && (affinityParts.length === 0 || affinityParts.some(part => userAffinities.includes(part)));
        return makeRequirementLock(parts.join(" · "), met);
    };
    // A requirement box's line and colour (an InspectionInventoryItem's lock and lockStatus).
    const makeRequirementLock = function (text, met) {
        return { lock: met ? `Requirements met: ${text}` : `Requires ${text}`, lockStatus: met ? "met" : "locked" };
    };
    const applyRequirement = function (item, requirement) {
        item.lock = requirement.lock;
        item.lockStatus = requirement.lockStatus;
    };

    // Picks up to maxCount styles: first guaranteeing skill variety (one style per skill,
    // preferring the highest tier learnable), then filling remaining slots with each skill's
    // next-highest-tier style round-robin, then any leftover item-trait-only matches.
    // Ties are broken randomly at every step.
    const selectTopRecommendedStyles = function (recommendedStyles, styleNameToSkills, maxCount) {
        let skillToStyles = new Map();
        let noSkillStyles = [];
        for (let i = 0; i < recommendedStyles.length; i++) {
            let style = recommendedStyles[i];
            let skills = styleNameToSkills.get(style.name);
            if (skills == undefined || skills.size === 0) {
                noSkillStyles.push(style);
                continue;
            }
            skills.forEach(function (skill) {
                if (!skillToStyles.has(skill)) skillToStyles.set(skill, []);
                skillToStyles.get(skill).push(style);
            });
        }

        let sortByTierDesc = function (styles) {
            shuffleArray(styles);
            styles.sort(function (a, b) { return b.tier - a.tier; });
        };
        skillToStyles.forEach(function (styles) { sortByTierDesc(styles); });
        sortByTierDesc(noSkillStyles);

        let skillKeys = shuffleArray([...skillToStyles.keys()]);
        let cursors = {};
        skillKeys.forEach(function (skill) { cursors[skill] = 0; });

        let selected = [];
        let selectedNames = new Set();
        let addedThisRound = true;
        while (selected.length < maxCount && addedThisRound) {
            addedThisRound = false;
            for (let i = 0; i < skillKeys.length && selected.length < maxCount; i++) {
                let skill = skillKeys[i];
                let styles = skillToStyles.get(skill);
                while (cursors[skill] < styles.length && selectedNames.has(styles[cursors[skill]].name)) {
                    cursors[skill]++;
                }
                if (cursors[skill] < styles.length) {
                    let candidate = styles[cursors[skill]];
                    cursors[skill]++;
                    selected.push(candidate);
                    selectedNames.add(candidate.name);
                    addedThisRound = true;
                }
            }
        }

        for (let i = 0; i < noSkillStyles.length && selected.length < maxCount; i++) {
            let candidate = noSkillStyles[i];
            if (selectedNames.has(candidate.name)) continue;
            selected.push(candidate);
            selectedNames.add(candidate.name);
        }

        return selected;
    };

    const openRecommendedStylesInspection = function () {
        Debug.Log("Open Recommended Styles Inspection");
        pendingStyleCatalogTab = "Recommended";

        let skillWorker = new WuxSkillWorkerBuild();
        let jobWorker = new WuxBasicWorkerBuild("Job");
        let styleWorker = new WuxStyleWorkerBuild();

        let attributeHandler = new WorkerAttributeHandler();
        addLearnedStyleSetSection(attributeHandler);
        attributeHandler.addMod([
            skillWorker.attrBuildDraft,
            jobWorker.attrBuildDraft,
            styleWorker.attrBuildDraft,
            WuxDef.GetVariable("Gear_EquippedItemTraits", WuxDef._max),
            WuxDef.GetVariable("Affinity"),
            WuxDef.GetVariable("AdvancedAffinity"),
            WuxDef.GetVariable("Ancestry"),
            WuxDef.GetVariable("CR", WuxDef._max),
            WuxDef.GetVariable("Forme_ShowLevelRestricted")
        ]);

        attributeHandler.addGetAttrCallback(function (attrHandler) {
            skillWorker.setBuildStatsDraft(attrHandler);
            jobWorker.setBuildStatsDraft(attrHandler);
            styleWorker.setBuildStatsDraft(attrHandler);

            // Build set of all relevant skill titles: trained skills + key skills
            let allSkillTitles = new Set();
            let allSkillDefs = WuxDef.Filter(new DatabaseFilterData("group", "Skill"));

            // Trained skills: build a lookup from variable name -> value
            let skillRanksByVar = {};
            skillWorker.iterateBuildStats(function (buildStat) {
                skillRanksByVar[buildStat.name] = buildStat.value;
            });
            for (let i = 0; i < allSkillDefs.length; i++) {
                let rankVar = allSkillDefs[i].getVariable(WuxDef._rank);
                let rank = skillRanksByVar[rankVar];
                if (rank != null && rank !== "0" && rank !== "") {
                    allSkillTitles.add(allSkillDefs[i].title);
                }
            }

            // Key skills from job styles + learned technique skills
            let keySkillTitles = WuxWorkerSkills.GetKeySkillTitles(jobWorker, styleWorker);
            keySkillTitles.forEach(function (skill) { allSkillTitles.add(skill); });

            // Equipped item traits
            let equippedItemTraits = [];
            try {
                let parsed = JSON.parse(attrHandler.parseString(WuxDef.GetVariable("Gear_EquippedItemTraits", WuxDef._max)));
                if (Array.isArray(parsed)) equippedItemTraits = parsed;
            } catch (e) {}

            // If any item traits are equipped, exclude generic weapon skills from the skill filter
            if (equippedItemTraits.length > 0) {
                allSkillTitles.delete("Aim");
                allSkillTitles.delete("Martial");
            }

            // User affinity data for restrictions (always applied)
            let userAffinities = getUserAffinities(attrHandler);
            let userCr = attrHandler.parseInt(WuxDef.GetVariable("CR", WuxDef._max));

            // Techniques of styles the character already knows are left out.
            let learnedStyleKeys = readLearnedStyleKeys(attrHandler);

            let allBaseStyles = getFilteredBaseStyles([]);

            // Skill filter: techniques with a matching plain skill
            let skillMatchedStyleNames = new Set();
            let styleNameToSkills = new Map();
            if (allSkillTitles.size > 0) {
                let skillMatchedTechs = getFilteredBaseStyles([new DatabaseFilterData("skill", [...allSkillTitles])]);
                for (let i = 0; i < skillMatchedTechs.length; i++) {
                    let tech = skillMatchedTechs[i];
                    skillMatchedStyleNames.add(tech.name);
                    if (!styleNameToSkills.has(tech.name)) {
                        styleNameToSkills.set(tech.name, new Set());
                    }
                    styleNameToSkills.get(tech.name).add(tech.skill);
                }
            }

            // Item trait filter: techniques that require an equipped trait
            let itemTraitMatchedStyleNames = new Set();
            if (equippedItemTraits.length > 0) {
                for (let i = 0; i < allBaseStyles.length; i++) {
                    let baseStyle = allBaseStyles[i];
                    let traits = (baseStyle.itemTraits || "").split(";").map(function (s) { return s.trim(); }).filter(function (s) { return s !== ""; });
                    if (traits.some(function (traitKey) {
                        let def = WuxDef.Get(traitKey);
                        return def != undefined && equippedItemTraits.includes(def.getTitle());
                    })) {
                        itemTraitMatchedStyleNames.add(baseStyle.name);
                    }
                }
            }

            let showLevelRestricted = attrHandler.parseString(WuxDef.GetVariable("Forme_ShowLevelRestricted"));

            // Base criteria shared by learnable and unlearnable styles: skill/trait match, not learned, affinity
            let matchesBaseCriteria = function (style) {
                if (!skillMatchedStyleNames.has(style.name) && !itemTraitMatchedStyleNames.has(style.name)) return false;
                if (WuxStyleSets.GetKeyForTechnique(style.name) == undefined) return false;
                if (isTechniqueStyleLearned(style.name, learnedStyleKeys)) return false;
                if (style.affinity !== "") {
                    let affinityParts = style.affinity.split(";").map(function (s) { return s.trim(); });
                    if (!affinityParts.some(function (part) { return userAffinities.includes(part); })) return false;
                }
                return true;
            };

            let learnableStyles = allBaseStyles.filter(function (style) {
                return matchesBaseCriteria(style) && style.tier <= userCr;
            });
            learnableStyles = selectTopRecommendedStyles(learnableStyles, styleNameToSkills, 16);

            let unlearnableStyles = showLevelRestricted !== "0"
                ? allBaseStyles.filter(function (style) { return matchesBaseCriteria(style) && style.tier > userCr; })
                : [];

            // Build inventory items from the pre-filtered sorted list
            let inventoryItemHandler = new InspectionInventoryItemHandler();
            let sortedStyles = WuxTechs.SortFilteredTechniquesByRequirement(learnableStyles.concat(unlearnableStyles));
            let maxTier = 9;

            let addTierGroup = function (tier, isLearnable) {
                let tierData = sortedStyles.get(tier);
                tierData.iterate(function (techsByAffinity, affinity) {
                    if (techsByAffinity.length === 0) return;

                    let requirement = makeRequirement(tier, affinity, userCr, userAffinities);

                    techsByAffinity.forEach(function (technique) {
                        let styleItem = new InspectionInventoryItem(technique.name, technique.name, false, undefined, undefined, technique.getAffinityParts());
                        applyRequirement(styleItem, requirement);
                        inventoryItemHandler.addItem(styleItem);
                    });
                });
            };

            // Learnable tiers: highest to lowest
            for (let tier = Math.min(maxTier, userCr); tier >= 1; tier--) {
                addTierGroup(tier, true);
            }
            // Unlearnable tiers (only if requested): lowest to highest
            if (showLevelRestricted !== "0") {
                for (let tier = userCr + 1; tier <= maxTier; tier++) {
                    addTierGroup(tier, false);
                }
            }

            openTechniqueInspectionWithLoadingScreen("Recommended Styles", inventoryItemHandler.items, ["Add Style"]);
        });

        attributeHandler.run();
    };

    const openStyleFilterTechniqueInspection = function (eventinfo) {
        Debug.Log("Open Style Filter Technique Inspection");

        // Find the TechAutoFilter definition that matches the button that was pressed
        let allAutoFilters = WuxDef.Filter([new DatabaseFilterData("group", "TechAutoFilter")]);
        let pressedDef = null;
        for (let i = 0; i < allAutoFilters.length; i++) {
            if (allAutoFilters[i].getVariable() === eventinfo.sourceAttribute) {
                pressedDef = allAutoFilters[i];
                break;
            }
        }
        if (pressedDef == null) {
            Debug.Log(`No TechAutoFilter definition found for attribute: ${eventinfo.sourceAttribute}`);
            return;
        }
        // A group tab in the catalog header (a BaseGroup definition, which has no
        // rules of its own) opens that group's first filter.
        if (pressedDef.subGroup === "BaseGroup") {
            let firstFilter = WuxStyleSets.Sort(WuxDef.Filter([new DatabaseFilterData("group", "TechAutoFilter"), new DatabaseFilterData("subGroup", pressedDef.getTitle())]), filterDef => filterDef.name)[0];
            if (firstFilter == undefined) return;
            pressedDef = firstFilter;
        }

        // The definition's Description holds its filter rules (WuxStyleSets.ParseRules,
        // Worker-Styles.js): "key:value1, value2; key2:value3".
        let filters = WuxStyleSets.ParseRules(pressedDef.getDescription());
        if (filters.length === 0) {
            Debug.Log(`No valid filter rules found for "${pressedDef.getTitle()}"`);
            return;
        }
        Debug.Log(`Filters: ${JSON.stringify(filters)}`);

        // A style opens the style view: all its techniques, selected as one.
        if (WuxStyleSets.IsStyleKey(pressedDef.name)) {
            openStyleView(pressedDef.name);
            return;
        }

        pendingStyleCatalogTab = pressedDef.getVariable();
        performStyleFilterInspection(filters, pressedDef.getTitle());
    };

    // The style catalog on one style (the style view): every technique the style
    // grants, lowest level first, grouped by level and element like the catalog,
    // with nothing to pick one by one - the header's Select Style takes the whole
    // style. skillTitle: the skill tab to light (a Styles page card's skill, or
    // General); left out, the open tab stays if the style is under it, else the
    // style's first skill. search: show only this page of a search (openStyleSearch).
    const openStyleView = function (styleKey, skillTitle, search) {
        let style = WuxStyleSets.Get(styleKey);
        if (style == undefined) {
            Debug.Log(`No style ${styleKey}`);
            return;
        }
        let attributeHandler = new WorkerAttributeHandler();
        addLearnedStyleSetSection(attributeHandler);
        addStyleSkillMods(attributeHandler);
        attributeHandler.addMod([
            WuxDef.GetVariable("Affinity"),
            WuxDef.GetVariable("AdvancedAffinity"),
            WuxDef.GetVariable("Ancestry"),
            WuxDef.GetVariable("CR", WuxDef._max),
            WuxDef.GetVariable("Popup_StyleView", "skill")
        ]);

        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let userCr = attrHandler.parseInt(WuxDef.GetVariable("CR", WuxDef._max));
            let userAffinities = getUserAffinities(attrHandler);
            let skills = WuxStyleSets.GetSkills(styleKey);
            let openSkill = skillTitle != undefined ? skillTitle : attrHandler.parseString(WuxDef.GetVariable("Popup_StyleView", "skill"));
            // The Learned tab stays open while its styles are picked from its list.
            let tabSkill = openSkill === WuxStyleSets.Learned ? WuxStyleSets.Learned
                : skills.length === 0 ? WuxStyleSets.General : skills.includes(openSkill) ? openSkill : skills[0];

            let shownTechniques = WuxStyleSets.GetAllTechniques(styleKey).filter(technique => search == undefined
                || (search.page != undefined && search.page.matches.includes(technique.name)));
            let techniques = shownTechniques.map((technique, index) => ({technique: technique, index: index}));
            techniques.sort((a, b) => (parseInt(a.technique.tier) || 0) - (parseInt(b.technique.tier) || 0)
                || (a.technique.affinity || "").localeCompare(b.technique.affinity || "") || a.index - b.index);

            let inventoryItemHandler = new InspectionInventoryItemHandler();
            let groupStart = 0;
            while (groupStart < techniques.length) {
                let first = techniques[groupStart].technique;
                let groupEnd = groupStart;
                while (groupEnd < techniques.length && techniques[groupEnd].technique.tier == first.tier
                    && (techniques[groupEnd].technique.affinity || "") === (first.affinity || "")) {
                    groupEnd++;
                }
                let requirement = makeRequirement(parseInt(first.tier) || 1, first.affinity || "", userCr, userAffinities);
                for (let i = groupStart; i < groupEnd; i++) {
                    let technique = techniques[i].technique;
                    let item = new InspectionInventoryItem(technique.name, technique.name, false, undefined, undefined, technique.getAffinityParts());
                    applyRequirement(item, requirement);
                    inventoryItemHandler.addItem(item);
                }
                groupStart = groupEnd;
            }

            pendingStyleCatalogTab = WuxDef.GetVariable(styleKey);
            openTechniqueInspectionWithLoadingScreen(style.title, inventoryItemHandler.items, ["Add Style"],
                makeStyleView(attrHandler, styleKey, tabSkill), undefined, search);
        });
        attributeHandler.run();
    };

    // Every style with a technique that matches, by skill in the tabs' order. openKey: the
    // style open before, shown (without its header) when nothing matches.
    const openStyleSearch = function (text, index, openKey, openNumber) {
        let matches = makeSearchMatcher(text);
        let seen = new Set();
        let pages = WuxStyleSets.GetStyleSkillDefinitions().map(definition => definition.getTitle()).concat([WuxStyleSets.General])
            .flatMap(skillTitle => WuxStyleSets.GetStylesForSkill(skillTitle).filter(key => !seen.has(key) && seen.add(key)).map(key => {
                let style = WuxStyleSets.Get(key);
                return { key: key, heading: skillTitle, title: style.title,
                    matches: style.techniqueNames.filter(matches), total: style.techniqueNames.length };
            })).filter(page => page.matches.length > 0);
        let search = makeCatalogSearch(text, pages, index, ["technique", "techniques"], openNumber);
        openStyleView(search.page != undefined ? search.page.key : openKey, search.page != undefined ? search.page.heading : undefined, search);
    };

    // A Styles page card's Browse (or Preview) button, and the style view's skill
    // tabs (the same field): opens the skill's first style.
    const openSkillStyles = function (eventinfo) {
        let source = (eventinfo.sourceAttribute || "").toLowerCase();
        let generalDef = WuxDef.Get("Forme_GeneralStyles");
        let skillTitle = undefined;
        if (generalDef.getVariable("_stylebrowse") === source) {
            skillTitle = WuxStyleSets.General;
        } else {
            let skillDef = WuxStyleSets.GetStyleSkillDefinitions().find(definition => definition.getVariable("_stylebrowse") === source);
            if (skillDef != undefined) skillTitle = skillDef.getTitle();
        }
        if (skillTitle == undefined) {
            Debug.Log(`No skill for ${eventinfo.sourceAttribute}`);
            return;
        }
        let styleKeys = WuxStyleSets.GetStylesForSkill(skillTitle);
        if (styleKeys.length === 0) {
            return;
        }
        openStyleView(styleKeys[0], skillTitle);
    };

    // A locked style's Take button (a style skill's _styletake).
    const takeViewedSkill = function (eventinfo) {
        let source = (eventinfo.sourceAttribute || "").toLowerCase();
        let skillDefinition = WuxStyleSets.GetStyleSkillDefinitions().find(definition => definition.getVariable("_styletake") === source);
        if (skillDefinition == undefined) {
            Debug.Log(`No skill for ${eventinfo.sourceAttribute}`);
            return;
        }
        WuxSpendingLimit.CheckFromPopup(new WuxSkillWorkerBuild(), skillDefinition.getVariable(WuxDef._rank), "on", () => {
            let inspectPopup = new TechniqueInspectionPopup(new WorkerAttributeHandler());
            inspectPopup.takeSkill(skillDefinition);
            inspectPopup.attributeHandler.run();
        });
    };

    // A locked awakening's Take button (Popup_PerkView's takeskill): the open perk's skill.
    const takeViewedPerkSkill = function () {
        let attributeHandler = new WorkerAttributeHandler();
        let viewVar = WuxDef.GetVariable("Popup_PerkView");
        attributeHandler.addMod(viewVar);
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let perk = WuxPerks.Get(attrHandler.parseString(viewVar));
            let skillDefinition = perk != undefined
                ? WuxStyleSets.GetStyleSkillDefinitions().find(definition => definition.getTitle() === perk.skill) : undefined;
            if (skillDefinition == undefined) return;
            WuxSpendingLimit.CheckFromPopup(new WuxSkillWorkerBuild(), skillDefinition.getVariable(WuxDef._rank), "on", () => {
                let inspectPopup = new PerkTechniqueInspectionPopup(new WorkerAttributeHandler());
                inspectPopup.takeSkill(skillDefinition);
                inspectPopup.attributeHandler.run();
            });
        });
        attributeHandler.run();
    };

    // The style view sidebar's x on a line (a style's _cartx): unselects a style
    // to learn, or marks a learned one to forget (or keep) on Add.
    // The job view on one job (a Jobs page job's See Techniques, or a job in the
    // popup's list or sidebar): its techniques, the higher tiers with the level each
    // needs, green once the character has it. The job itself goes without saying.
    const openJobView = function (jobName) {
        let attributeHandler = new WorkerAttributeHandler();
        addJobViewMods(attributeHandler);
        attributeHandler.addMod(WuxDef.GetVariable("CR", WuxDef._max));
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let jobView = makeJobView(attrHandler, jobName);
            let userCr = attrHandler.parseInt(WuxDef.GetVariable("CR", WuxDef._max));
            let items = new FilteredTechniquesInventoryItemHandler(new DatabaseFilterData("style", jobName)).items;
            items.forEach(item => {
                let technique = WuxTechs.Get(item.name);
                let tier = technique != undefined ? (parseInt(technique.tier) || 1) : 1;
                let level = Format.GetLevelPrerequisites(tier);
                if (level > 0) {
                    applyRequirement(item, makeRequirementLock(`Level ${level}`, tier <= userCr));
                }
            });
            pendingJobCatalogTab = jobName;
            openTechniqueInspectionWithLoadingScreen(`${jobName} Techniques`, items, ["Learn Job"], undefined, undefined, jobView);
        });
        attributeHandler.run();
    };

    // Selects or unselects a job in the job view (jobName; the open job when
    // undefined): a job to learn, or for a learned one, unlearned on Learn.
    const toggleJob = function (jobName) {
        let attributeHandler = new WorkerAttributeHandler();
        let jobViewVariable = WuxDef.GetVariable("Popup_InspectSelectType", "JobView");
        addJobViewMods(attributeHandler);
        attributeHandler.addMod(jobViewVariable);
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            if (attrHandler.parseString(jobViewVariable) != "on") {
                return;
            }
            let viewedJob = attrHandler.parseString(WuxDef.GetVariable("Popup_JobView"));
            let name = jobName != undefined ? jobName : viewedJob;
            let handler = new TechniqueInspectPopupAttributeHandler(attrHandler);
            handler.jobView = makeJobView(attrHandler, viewedJob);
            let entry = handler.jobView.learnedNames.has(name) ? `-${name}` : name;
            let entries = InspectCart.parseSelectedNames(attrHandler.parseString(WuxDef.GetVariable("Popup_InspectSelectedList")));
            let newEntries = entries.includes(entry) ? entries.filter(other => other !== entry) : entries.concat([entry]);
            // Job Points left with a selection: a job to learn costs one, one to unlearn gives one back.
            let getRemaining = list => handler.jobView.points
                - list.reduce((total, name) => total + (name.startsWith("-") ? -1 : 1), 0);
            if (WuxSpendingLimit.RefusePopupSpend(attrHandler, "Job", getRemaining(entries), getRemaining(newEntries))) {
                return;
            }
            handler.writeJobSelection(newEntries);
        });
        attributeHandler.run();
    };
    const toggleViewedJob = function () {
        toggleJob(undefined);
    };
    const toggleCartJob = function (eventinfo) {
        let source = (eventinfo.sourceAttribute || "").toLowerCase();
        let definition = getJobDefinitions().find(jobDef => jobDef.getVariable("_cartx") === source);
        if (definition == undefined) {
            Debug.Log(`No job for ${eventinfo.sourceAttribute}`);
            return;
        }
        toggleJob(definition.getTitle());
    };

    const toggleCartStyle = function (eventinfo) {
        let source = (eventinfo.sourceAttribute || "").toLowerCase();
        let style = WuxStyleSets.GetAll().find(entry => {
            let definition = WuxDef.Get(entry.key);
            return definition != undefined && definition.getVariable("_cartx") === source;
        });
        if (style == undefined) {
            Debug.Log(`No style for ${eventinfo.sourceAttribute}`);
            return;
        }
        let inspectPopup = new TechniqueInspectionPopup(new WorkerAttributeHandler());
        inspectPopup.toggleNamedItem(style.key, undefined);
        inspectPopup.attributeHandler.run();
    };

    // A learned style's name on the Styles page (its _view): the style popup on the
    // Learned tab, open on that style.
    const openLearnedStyle = function (eventinfo) {
        let source = (eventinfo.sourceAttribute || "").toLowerCase();
        let style = WuxStyleSets.GetAll().find(entry => {
            let definition = WuxDef.Get(entry.key);
            return definition != undefined && definition.getVariable("_view") === source;
        });
        if (style == undefined) {
            Debug.Log(`No style for ${eventinfo.sourceAttribute}`);
            return;
        }
        openStyleView(style.key, WuxStyleSets.Learned);
    };

    // The style popup's Learned tab: opens the first learned style, in the Styles
    // page's order.
    const openLearnedStyles = function () {
        let attributeHandler = new WorkerAttributeHandler();
        addLearnedStyleSetSection(attributeHandler);
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let learned = readLearnedStyleKeys(attrHandler);
            let order = WuxStyleSets.GetStyleSkillDefinitions().map(definition => definition.getTitle()).concat([WuxStyleSets.General])
                .flatMap(title => WuxStyleSets.GetStylesForSkill(title));
            let first = order.find(key => learned.has(key));
            if (first != undefined) {
                openStyleView(first, WuxStyleSets.Learned);
            }
        });
        attributeHandler.run();
    };

    // The style view header's Select Style: toggles the open style in the
    // Selected list, like a card's Select did.
    const selectViewedStyle = function () {
        let attributeHandler = new WorkerAttributeHandler();
        attributeHandler.addMod(WuxDef.GetVariable("Popup_StyleView"));
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let styleKey = attrHandler.parseString(WuxDef.GetVariable("Popup_StyleView"));
            if (!WuxStyleSets.IsStyleKey(styleKey)) {
                return;
            }
            let inspectPopup = new TechniqueInspectionPopup(new WorkerAttributeHandler());
            inspectPopup.toggleNamedItem(styleKey, undefined);
            inspectPopup.attributeHandler.run();
        });
        attributeHandler.run();
    };

    // The Perks catalog's Awakenings section (Branch perks): each perk with its
    // cost and what it needs: an element and a skill for an Awakening, its base
    // Awakening and the skill for a further one (both can be taken together), Human ancestry (and no affinity)
    // for Second Affinity and Spirit Conduit. A perk already taken, or whose element,
    // skill or ancestry the character lacks, has no Select button.
    const makeBranchPerkItems = function (ownedPerks, userAffinities, character) {
        let isUnaspected = ["", "0", "None", "Unaspected"].includes(character.affinity);
        let perks = WuxWorkerPerks.GetBranchPerks();
        let items = [];
        // Locks a perk whose skill isn't taken. missing: what else it lacks; with
        // nothing else, the note offers the skill (canTakeSkill, the Take button).
        let applySkill = function (perk, item, missing) {
            if (!perk.skill || character.takenSkills.has(perk.skill)) return;
            item.canTakeSkill = missing.length === 0;
            item.lock = item.canTakeSkill ? `Take ${perk.skill} to learn this awakening.`
                : makeRequirementLock(missing.concat([perk.skill]).join(" · "), false).lock;
            item.lockStatus = "locked";
            item.noSelect = true;
        };
        perks.forEach(perk => {
            let item = new InspectionInventoryItem(perk.name, perk.name, false, "", 1, []);
            item.cost = `${perk.cost} Perk Point${perk.cost === 1 ? "" : "s"}`;
            if (ownedPerks.has(perk.name)) {
                item.lock = "Already taken";
                item.lockStatus = "met";
                item.noSelect = true;
            } else if (perk.requires !== "") {
                applyRequirement(item, makeRequirementLock(perk.requires, ownedPerks.has(perk.requires)));
                applySkill(perk, item, []);
            } else if (perk.element) {
                let element = perk.element;
                let met = userAffinities.includes(element);
                applyRequirement(item, makeRequirementLock(`${element} affinity`, met));
                item.noSelect = !met;
                applySkill(perk, item, met ? [] : [`${element} affinity`]);
            } else if (HUMAN_ONLY_PERKS[perk.name] != undefined) {
                let rule = HUMAN_ONLY_PERKS[perk.name];
                let met = character.ancestry === "Human" && (!rule.unaspected || isUnaspected);
                applyRequirement(item, makeRequirementLock(rule.unaspected ? "Human with no affinity" : "Human", met));
                item.noSelect = !met;
            } else if (SPIRIT_ONLY_PERKS.includes(perk.name)) {
                let met = character.ancestry === "Spirit";
                applyRequirement(item, makeRequirementLock("Spirit", met));
                item.noSelect = !met;
            }
            items.push(item);
        });
        return items;
    };
    // The perk view: the perk's head (taken, locked with what it requires, selected
    // or open) and a card for each technique it grants, by level, each with its
    // requirement and no Select (the head's Select takes the perk). An Awakening
    // grants its style's techniques; a Perk Technique its Techniques; Second
    // Affinity, Spirit Conduit and Skill Points none (their description says what).
    const makePerkView = function (name, tab, ownedPerks, userAffinities, userCr, character, selectedNames, ownedRanks) {
        let isRanked = name === SKILL_POINTS_PERK;
        let perk = isRanked ? undefined : WuxPerks.Get(name);
        if (!isRanked && perk == undefined) return undefined;
        let techniques = [];
        let grantedAffinities = userAffinities;
        let state = "open";
        let lock = " ";
        let canTakeSkill = false;
        if (isRanked) {
            // Every Select adds a rank, so it stays open.
            state = "open";
        } else if (perk.group === "Branch Perks") {
            let styleKey = perk.style ? WuxStyleSets.GetKeyByTitle(perk.style) : undefined;
            if (styleKey != undefined) techniques = WuxStyleSets.GetAllTechniques(styleKey);
            // An awakening may grant an affinity (its Variable, e.g. Corrosion), so its
            // techniques ask only for their level.
            if (perk.statVariable) grantedAffinities = userAffinities.concat([perk.statVariable]);
            let card = makeBranchPerkItems(ownedPerks, userAffinities, character).find(item => item.name === name);
            state = ownedPerks.has(name) ? "learned" : card != undefined && card.noSelect ? "locked"
                : selectedNames.includes(name) ? "selected" : "open";
            if (state === "locked" && card.lock) lock = card.lock;
            canTakeSkill = state === "locked" && card.canTakeSkill === true;
        } else {
            techniques = WuxWorkerPerks.GetPerkTechniqueNames(perk).map(techniqueName => WuxTechs.Get(techniqueName)).filter(technique => technique != undefined);
            let spiritLocked = SPIRIT_ONLY_PERKS.includes(name) && character.ancestry !== "Spirit";
            state = ownedPerks.has(name) ? "learned" : spiritLocked ? "locked" : selectedNames.includes(name) ? "selected" : "open";
            if (state === "locked") lock = makeRequirementLock("Spirit", false).lock;
        }
        let sorted = techniques.map((technique, index) => ({technique: technique, index: index}));
        // A perk's stat increase (its Boost technique) always leads the list.
        let isBoost = entry => entry.technique.action === "Boost" ? 1 : 0;
        sorted.sort((a, b) => isBoost(b) - isBoost(a)
            || (parseInt(a.technique.tier) || 0) - (parseInt(b.technique.tier) || 0)
            || (a.technique.affinity || "").localeCompare(b.technique.affinity || "") || a.index - b.index);
        let items = sorted.map(entry => {
            let technique = entry.technique;
            let item = new InspectionInventoryItem(technique.name, technique.name, false, technique.affinity, technique.tier, technique.getAffinityParts());
            applyRequirement(item, makeRequirement(parseInt(technique.tier) || 1, technique.affinity || "", userCr, grantedAffinities));
            item.noSelect = true;
            return item;
        });
        let desc = isRanked
            ? `${WuxDef.Get("AdvancementSkill").getDescription()} Take it as many times as you like: each rank costs 1 Perk Point and gives 1 skill point.${ownedRanks > 0 ? ` You have ${ownedRanks} rank${ownedRanks === 1 ? "" : "s"}.` : ""}`
            : (perk.descriptions || []).join(" ");
        let cost = isRanked ? "1 Perk Point a rank" : `${perk.cost} Perk Point${perk.cost === 1 ? "" : "s"}`;
        return {name: name, state: state, cost: cost, group: getPerkCatalogGroup(tab, name), count: items.length,
            desc: desc || " ", lock: lock, skill: (perk != undefined && perk.skill) || "0", canTakeSkill: canTakeSkill, items: items, tab: tab, owned: ownedPerks, ownedRanks: ownedRanks};
    };

    // The perk catalog, always a perk view: tabKey's tab (getPerkCatalogTabs,
    // Awakenings by default) lists its perks on the left; viewName (one of them,
    // its tab's first by default) is open in the centre.
    const performAllPerkTechniqueInspection = function (tabKey, viewName) {
        let perkTabs = getPerkCatalogTabs();
        let tab = viewName != undefined ? perkTabs.find(entry => entry.perks.includes(viewName)) : undefined;
        if (tab == undefined) tab = perkTabs.find(entry => entry.key === tabKey) || perkTabs[0];
        if (viewName == undefined || !tab.perks.includes(viewName)) viewName = tab.perks[0];

        let attributeHandler = new WorkerAttributeHandler();
        attributeHandler.addMod([
            WuxDef.GetVariable("Affinity"),
            WuxDef.GetVariable("AdvancedAffinity"),
            WuxDef.GetVariable("Ancestry"),
            WuxDef.GetVariable("CR", WuxDef._max),
            WuxDef.GetVariable("Popup_InspectSelectedList")
        ]);
        addOwnedPerkMods(attributeHandler);
        addStyleSkillMods(attributeHandler);

        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let character = {
                takenSkills: readTakenStyleSkills(attrHandler),
                ancestry: attrHandler.parseString(WuxDef.GetVariable("Ancestry")),
                affinity: attrHandler.parseString(WuxDef.GetVariable("Affinity"))
            };
            let perkView = makePerkView(viewName, tab, readOwnedPerkNames(attrHandler), getUserAffinities(attrHandler),
                attrHandler.parseInt(WuxDef.GetVariable("CR", WuxDef._max)), character,
                InspectCart.parseSelectedNames(attrHandler.parseString(WuxDef.GetVariable("Popup_InspectSelectedList"))),
                attrHandler.parseInt(WuxDef.GetVariable("AdvancementSkill")));
            if (perkView == undefined) return;

            // Same open as the technique catalog (openTechniqueInspectionWithLoadingScreen).
            let attributeHandler2 = new WorkerAttributeHandler();
            let inspectPopup = new PerkTechniqueInspectionPopup(attributeHandler2);
            inspectPopup.perkView = perkView;
            inspectPopup.open(tab.title, perkView.items, ["Add Perk"]);
            let loader = new LoadingScreenHandler(attributeHandler2, {hideWithLastWrite: true});
            loader.run();
        });

        attributeHandler.run();
    };

    const openAllPerkTechniqueInspection = function (eventinfo) {
        Debug.Log("Open All Perk Technique Inspection");
        performAllPerkTechniqueInspection("awakening");
    };
    // A perk in the perk view's list (Popup_PerkView's "item_<perk>"): opens it.
    const viewPerk = function (eventinfo) {
        let source = (eventinfo.sourceAttribute || "").toLowerCase();
        let tab = getPerkCatalogTabs().find(entry => entry.perks.some(name =>
            WuxDef.GetVariable("Popup_PerkView", `item_${getPerkViewKey(name)}`).toLowerCase() === source));
        if (tab == undefined) return;
        let name = tab.perks.find(name => WuxDef.GetVariable("Popup_PerkView", `item_${getPerkViewKey(name)}`).toLowerCase() === source);
        performAllPerkTechniqueInspection(tab.key, name);
    };
    // The perk view's Select: its perk in or out of the selection.
    const selectViewedPerk = function (eventinfo) {
        let attributeHandler = new WorkerAttributeHandler();
        let viewVar = WuxDef.GetVariable("Popup_PerkView");
        let stateVar = WuxDef.GetVariable("Popup_PerkView", "state");
        attributeHandler.addMod([viewVar, stateVar]);
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let name = attrHandler.parseString(viewVar);
            let state = attrHandler.parseString(stateVar);
            if (["", "0"].includes(name) || (state !== "open" && state !== "selected")) return;
            // A card's toggle (Skill Points gains a rank on every click).
            let attributeHandler2 = new WorkerAttributeHandler();
            new PerkTechniqueInspectionPopup(attributeHandler2).changeSelection((handler, attrHandler2, owned, skillRanks, selectedRaw) =>
                handler.toggleSelectedItem(undefined, name, selectedRaw, owned, skillRanks));
            attributeHandler2.run();
        });
        attributeHandler.run();
    };
    // A Perk catalog tab (Popup_PerkTab's key, printPerkCatalogTabs): the catalog on
    // that kind of perk, keeping the selection.
    const openPerkTab = function (eventinfo) {
        let source = (eventinfo.sourceAttribute || "").toLowerCase();
        let tab = getPerkCatalogTabs().find(entry => WuxDef.GetVariable("Popup_PerkTab", entry.key).toLowerCase() === source);
        performAllPerkTechniqueInspection(tab != undefined ? tab.key : undefined);
    };

    const openGearInspection = function (attributeHandler, inventoryTitle, inventoryItems, addType) {
        Debug.Log("Open Gear Popup");
        let inspectPopup = new GearInspectionPopup(attributeHandler);
        inspectPopup.open(inventoryTitle, inventoryItems, addType);
    };

    const performGearFilterInspection = function (filters, title, addType) {
        performCatalogFilterInspection("Gear", filters, title, addType);
    };

    const openGearFilterInspection = function (filters, title, addType) {
        Debug.Log("Open Gear Filter Inspection");
        performGearFilterInspection(filters, title, addType);
    };

    const openGoodsInspection = function (attributeHandler, inventoryTitle, inventoryItems, addType) {
        Debug.Log("Open Goods Popup");
        let inspectPopup = new GoodsInspectionPopup(attributeHandler);
        inspectPopup.open(inventoryTitle, inventoryItems, addType);
    };

    const openGoodsForGearInspection = function (attributeHandler, inventoryTitle, inventoryItems, addType) {
        Debug.Log("Open Goods For Gear Popup");
        let inspectPopup = new GoodsForGearInspectionPopup(attributeHandler);
        inspectPopup.open(inventoryTitle, inventoryItems, addType);
    };

    const performGoodsForGearFilterInspection = function (filters, title, addType) {
        performCatalogFilterInspection("GoodsForGear", filters, title, addType);
    };

    const openGoodsForGearFilterInspection = function (filters, title, addType) {
        Debug.Log("Open Goods For Gear Filter Inspection");
        performGoodsForGearFilterInspection(filters, title, addType);
    };

    const openFoodsInspection = function (attributeHandler, inventoryTitle, inventoryItems, addType) {
        Debug.Log("Open Foods Popup");
        let inspectPopup = new FoodsInspectionPopup(attributeHandler);
        inspectPopup.open(inventoryTitle, inventoryItems, addType);
    };

    const performFoodsFilterInspection = function (filters, title, addType) {
        performCatalogFilterInspection("Foods", filters, title, addType);
    };

    const openFoodsFilterInspection = function (filters, title, addType) {
        Debug.Log("Open Foods Filter Inspection");
        performFoodsFilterInspection(filters, title, addType);
    };

    const openIngsInspection = function (attributeHandler, inventoryTitle, inventoryItems, addType) {
        Debug.Log("Open Ings Popup");
        let inspectPopup = new IngsInspectionPopup(attributeHandler);
        inspectPopup.open(inventoryTitle, inventoryItems, addType);
    };

    const performIngsFilterInspection = function (filters, title, addType) {
        performCatalogFilterInspection("Ings", filters, title, addType);
    };

    const openIngsFilterInspection = function (filters, title, addType) {
        Debug.Log("Open Ings Filter Inspection");
        performIngsFilterInspection(filters, title, addType);
    };

    // The Selected sidebar's remove button on line i. An item entry leaves the cart,
    // and its card (when the current tab lists it) is unselected. A technique is
    // unselected through its catalog's own toggle, which also reprices the points
    // preview; its row is passed when listed, else only the cart changes.
    const removeCartEntry = function (index) {
        changeCartEntry(index, () => 0);
    };

    // The Selected sidebar's - and + on line i (items only): lowers or raises the
    // entry's amount by one; lowering it to 0 removes it.
    const stepCartEntry = function (index, delta) {
        changeCartEntry(index, count => Math.max(0, count + delta));
    };

    // An amount typed on line i: 0 removes the entry, and anything that isn't an amount
    // (blank, below 0) puts the current one back.
    const typeCartEntry = function (index, eventinfo) {
        if (eventinfo.sourceType !== "player") return;
        let amount = parseInt(eventinfo.newValue);
        changeCartEntry(index, count => isNaN(amount) || amount < 0 ? count : Math.min(amount, INSPECT_CART_MAX_AMOUNT));
    };

    // Sets the amount of the cart entry on sidebar line i to getCount(its amount):
    // 0 takes it out. A technique (no amount) can only be taken out.
    const changeCartEntry = function (index, getCount) {
        let attributeHandler = new WorkerAttributeHandler();
        attributeHandler.turnName = INSPECT_CART_TURN;
        let selectTypeVariable = WuxDef.GetVariable("Popup_InspectSelectType");
        let selectedListVariable = WuxDef.GetVariable("Popup_InspectSelectedList");
        let nameVar = WuxDef.GetVariable("Popup_ItemSelectName");
        let countVar = WuxDef.GetVariable("Popup_ItemSelectCount");
        attributeHandler.addMod([selectTypeVariable, selectedListVariable, WuxDef.GetVariable("Popup_Cart"), WuxDef.GetVariable("Jin")]);
        attributeHandler.addRepeatingSection("ItemPopupValues");
        addShopCartMods(attributeHandler);
        attributeHandler.addRepeatingSection("TechPopupValues");
        attributeHandler.getRepeatingSection("TechPopupValues").addFieldNames([nameVar]);

        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let selectType = attrHandler.parseString(selectTypeVariable);
            if (selectType === "Popup_PerkInspectionName") {
                // One sidebar line per perk (makePerkCartLines): Skill Points' ranks
                // step up and down, any other perk can only be taken out.
                let names = InspectCart.parseSelectedNames(attrHandler.parseString(selectedListVariable));
                let name = [...new Set(names)][index - 1];
                if (name == undefined) return;
                let inspectPopup = new PerkTechniqueInspectionPopup(new WorkerAttributeHandler());
                if (name === SKILL_POINTS_PERK) {
                    inspectPopup.setRankedCount(getCount(names.filter(entry => entry === name).length));
                } else {
                    if (getCount(1) > 0) return;
                    let repeater = attrHandler.getRepeatingSection("TechPopupValues");
                    let rowId = repeater.ids.find(id => attrHandler.parseString(repeater.getFieldName(id, nameVar)) === name);
                    inspectPopup.toggleNamedItem(name, rowId);
                }
                // Waited for, so the next change to the cart finds this one written.
                return inspectPopup.attributeHandler.run();
            }
            if (selectType === "Popup_TechniqueInspectionName") {
                if (getCount(1) > 0) return;
                let names = InspectCart.parseSelectedNames(attrHandler.parseString(selectedListVariable));
                let name = names[index - 1];
                if (name == undefined) return;
                let repeater = attrHandler.getRepeatingSection("TechPopupValues");
                let rowId = repeater.ids.find(id => attrHandler.parseString(repeater.getFieldName(id, nameVar)) === name);
                let inspectPopup = createInspectionPopup(selectType, new WorkerAttributeHandler());
                inspectPopup.toggleNamedItem(name, rowId);
                inspectPopup.attributeHandler.run();
                return;
            }

            let cart = InspectCart.read(attrHandler);
            let entry = cart.e[index - 1];
            if (entry == undefined) return;
            let newCount = getCount(entry.c);
            if (newCount > 0) {
                entry.c = newCount;
            } else {
                cart.e.splice(index - 1, 1);
            }
            // The entry's card, when the current tab lists it.
            let repeater = attrHandler.getRepeatingSection("ItemPopupValues");
            repeater.ids.forEach(id => {
                if (attrHandler.parseString(repeater.getFieldName(id, nameVar)) !== entry.n) return;
                attrHandler.addUpdate(repeater.getFieldName(id, countVar), `${newCount}`);
                attrHandler.addUpdate(repeater.getFieldName(id, WuxDef.GetVariable("Popup_ItemSelectIsOn")), newCount > 0 ? "on" : "0");
            });
            InspectCart.writeItemCart(attrHandler, cart);
            writeShopCart(attrHandler, cart);
        });
        attributeHandler.run();
    };

    return {
        OpenItemInspection: openItemInspection,
        OpenItemFilterInspection: openItemFilterInspection,
        OpenItemListInspection: openItemListInspection,
        OpenTechniqueInspection: openTechniqueInspection,
        OpenTechniqueInspectionWithLoadingScreen: openTechniqueInspectionWithLoadingScreen,
        OpenItemInspectionWithLoadingScreen: openItemInspectionWithLoadingScreen,
        OpenPerkTechniqueInspection: openPerkTechniqueInspection,
        SelectTypeForPopup: getItemCatalogSelectTypeForPopup,
        RemoveCartEntry: removeCartEntry,
        StepCartEntry: stepCartEntry,
        TypeCartEntry: typeCartEntry,
        OpenStyleFilterTechniqueInspection: openStyleFilterTechniqueInspection,
        OpenStyleView: openStyleView,
        OpenSkillStyles: openSkillStyles,
        OpenLearnedStyle: openLearnedStyle,
        ToggleCartStyle: toggleCartStyle,
        OpenJobView: openJobView,
        ToggleViewedJob: toggleViewedJob,
        ToggleCartJob: toggleCartJob,
        TakeViewedSkill: takeViewedSkill,
        TakeViewedPerkSkill: takeViewedPerkSkill,
        OpenLearnedStyles: openLearnedStyles,
        SelectViewedStyle: selectViewedStyle,
        OpenAllPerkTechniqueInspection: openAllPerkTechniqueInspection,
        OpenPerkTab: openPerkTab,
        ViewPerk: viewPerk,
        OpenItemSubCategory: openItemSubCategory,
        SearchCatalog: searchCatalog,
        OpenSearchLine: openSearchLine,
        OpenWholeSearchPage: openWholeSearchPage,
        OpenCrafting: openCrafting,
        OpenCraftingCategory: openCraftingCategory,
        SetCraftingFilter: setCraftingFilter,
        PickCraftingItem: pickCraftingItem,
        OpenCraftShop: openCraftShop,
        OpenShopPage: openShopPage,
        OpenShopChoice: openShopChoice,
        SelectAllShopParts: selectAllShopParts,
        LeaveCraftShop: leaveCraftShop,
        SetCraftingWay: setCraftingWay,
        SetCraftingMaterial: setCraftingMaterial,
        StepCraftingCount: stepCraftingCount,
        PickCraftingGoods: pickCraftingGoods,
        ChangeCraftingPicks: changeCraftingPicks,
        TurnCraftingPickPage: turnCraftingPickPage,
        StartCraftingProject: startCraftingProject,
        DeleteCraftingProject: deleteCraftingProject,
        CollectCraftingProject: collectCraftingProject,
        SelectViewedPerk: selectViewedPerk,
        OpenConsumableInspection: openConsumableInspection,
        OpenConsumableFilterInspection: openConsumableFilterInspection,
        OpenGearInspection: openGearInspection,
        OpenGearFilterInspection: openGearFilterInspection,
        OpenGoodsInspection: openGoodsInspection,
        OpenGoodsForGearInspection: openGoodsForGearInspection,
        OpenGoodsForGearFilterInspection: openGoodsForGearFilterInspection,
        OpenFoodsInspection: openFoodsInspection,
        OpenFoodsFilterInspection: openFoodsFilterInspection,
        OpenIngsInspection: openIngsInspection,
        OpenIngsFilterInspection: openIngsFilterInspection,
        OpenRecommendedStylesInspection: openRecommendedStylesInspection,
        SelectInspectionItemFromActiveGroup: selectInspectionItemFromActiveGroup,
        PopulateItemAssociatedTechnique: populateItemAssociatedTechnique,
        ToggleItemSelected: toggleItemSelected,
        Close: close,
        AddSelectedInspectElement: addSelectedInspectElement,
        AddSelectedInspectElement2: addSelectedInspectElement2
    };
}());

