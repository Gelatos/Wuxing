// noinspection JSUnusedGlobalSymbols,HtmlUnknownAttribute,ES6ConvertVarToLetConst,JSUnresolvedReference,SpellCheckingInspection

var BuildCharacterSheet = BuildCharacterSheet || (function () {
    'use strict';

    var
        printTech = function (sheetsDb) {
            let output = "";
            output += buildCharacterSheetTechHtml(sheetsDb);
            return output;
        },

        printBase = function (sheetsDb) {
            let output = "";
            output += buildCharacterSheetBaseHtml(sheetsDb);
            output += buildHiddenFields();
            output += buildSheetWorkerContainer(sheetsDb);
            return output;
        },

        buildCharacterSheetTechHtml = function (sheetsDb) {
            let output = "";
            // output += DisplayTechniquesSheet.Print(sheetsDb);
            return `<div class="wuxCharacterSheet">\n${WuxSheet.DisplayFlags()}\n<div class="wuxSheetBody">\n${output}\n`;
        },

        buildCharacterSheetBaseHtml = function (sheetsDb) {
            let output = "";
            output += WuxSheetNavigation.BuildAll();
            output += WuxSheetSidebar.BuildAll();
            output += DisplayOriginSheet.Print();
            output += DisplayAdvancementSheet.Print(sheetsDb);
            // No DisplayStylesSheet: its contents are disabled (MainContentData.build returns "").
            // The Styles page is DisplayStylesPage (WuxGS-Base.js), printed after the Actions page.
            output += DisplayCoreCharacterSheet.Print(sheetsDb);
            output += DisplayGearSheet.Print(sheetsDb);
            output += DisplayActionSheet.Print(sheetsDb);
            output += DisplayStylesPage.Print(sheetsDb);
            output += DisplayPopups.Print(sheetsDb);
            output += DisplayLoadingScreen.Print();
            // DisplayFlags must stay immediately before .wuxSheetBody: every page-visibility
            // rule is "flag ~ .wuxSheetBody .wuxPage-X" (see WuxSheet.DisplayFlags).
            return `<div class="wuxCharacterSheet">
                ${WuxSheet.DisplayFlags()}
                <div class="wuxSheetBody">
                ${output}
                </div>
            </div>`;
        },

        buildHiddenFields = function () {
            let output = "";
            output += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("Technique", WuxDef._page, WuxDef._learn));
            output += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("CombatDetails"));
            output += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("JobSlots"));
            output += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("AdvancedSlots"));
            output += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("StyleSlots"));
            output += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("EquipmentSlots"));
            output += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("TargetHV"), 0);
            output += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("TargetFavor"), 0);
            output += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("XP"), 0);
            output += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("PP"), 0);
            output += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("TeamIndex"), 0);
            output += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("Equipment", WuxDef._build), 0);
            output += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("Consumable", WuxDef._build), 0);

            let filteredStats = WuxDef.Filter([new DatabaseFilterData("group", "Social")]);
            for (let i = 0; i < filteredStats.length; i++) {
                output += WuxSheetMain.Input("hidden", filteredStats[i].getAttribute());
            }

            return `<div class="wuxHiddenFields">
			${output}
			</div>`;
        },

        buildSheetWorkerContainer = function (sheetsDb) {
            let output = "";
            output += BuilderBackend.Print(sheetsDb);
            output += TrainingBackend.Print(sheetsDb);
            output += AdvancementBackend.Print(sheetsDb);
            output += OverviewBuilder.Print();
            output += FormeBuilder.Print();
            output += GearBuilder.Print();
            output += ActionBuilder.Print();
            output += PopupBuilder.Print();
            output += ChatBuilder.Print();
            return `<script type="text/worker">
			on("sheet:opened", function(eventinfo) {
				on_sheet_opened();
			});
			${output}
			`;
        }
    ;
    return {
        PrintBase: printBase,
        PrintTech: printTech
    };
}());

var DisplayOriginSheet = DisplayOriginSheet || (function () {
    'use strict';

    var
        print = function () {
            return WuxSheet.PageDisplay("Origin", `<div class="wuxStyledPage">${MainContentData.Print()}</div>`);
        },

        MainContentData = MainContentData || (function () {
            'use strict';

            var
                print = function () {
                    let output = "";
                    output += printBasics();

                    return output;
                },

                printBasics = function () {
                    let contents = buildBasicsData.Build();

                    return WuxSheetMain.Build(contents);
                },

                buildBasicsData = buildBasicsData || (function () {
                    'use strict';

                    var
                        // Cards like the Character page's: Background (with the Origin page's
                        // help), the Background Generator, Attributes and Outfits in the wide
                        // column; Starting Data and Influences beside them. Attributes is the
                        // Attributes page's card (that page is only in Advancement). Outfits is
                        // just the Emotes tab's outfit list (ChatDisplayBuilder.outfitCollection);
                        // the rest of Emotes stays on the Notes page.
                        build = function () {
                            let backgroundBuilder = new CharacterBackgroundBuilder();
                            let card = DisplayCoreCharacterSheet.Card;
                            return DisplayCoreCharacterSheet.CardColumns([[
                                WuxSheetMain.PageCard(WuxDef.Get("Page_Origin"),
                                    backgroundBuilder.printBackground() + backgroundBuilder.printGeneratorSection(),
                                    undefined, WuxDef.GetTitle("Title_Background")),
                                DisplayAdvancementSheet.AttributesCard(),
                                card(new ChatDisplayBuilder().outfitCollection())
                            ], [
                                card(backgroundBuilder.buildAdvancementData()),
                                DisplayAdvancementSheet.CreationAdvancementCard(),
                                card(WuxCharacterSheetBuilders.BuildInfluences())
                            ]], [0]);
                        }

                    return {
                        Build: build
                    }
                }())

            return {
                Print: print
            }
        }());
    return {
        Print: print
    };
}());

var DisplayAdvancementSheet = DisplayAdvancementSheet || (function () {
    'use strict';

    var
        print = function (sheetsDb) {
            let output = "";
            output += printSummary();
            output += printPerks(sheetsDb);
            output += printJobs(sheetsDb);
            output += printAttributes();
            output += printKnowledge(sheetsDb);
            return output;
        },

        // Advancement's first page and Character Creation's last: what's left to spend and where.
        printSummary = function () {
            return WuxSheet.PageDisplay("Advancement", `<div class="wuxStyledPage">${WuxSheetMain.Build(buildSummary())}</div>`);
        },

        // One tile per kind of point: how many are left, what they buy, and the page they're
        // spent on. The whole tile is a radio on Page, like the tabs, so it needs no worker.
        // Its flag is the counter's own state (_error: "1" points left, "0" spent, "2" using
        // Training Points, "-1" over): Advancement hides the kinds that are spent, Character
        // Creation dims them. Perk and Training Points only show for characters that have them.
        // Each flag and tile sits straight in the grid, so a hidden tile leaves no gap.
        // "Advancement summary", WCSS-Footer.css.
        buildSummary = function () {
            let pageAttr = WuxDef.GetAttribute("Page");
            let tile = function (data) {
                let count = `<span class="wuxAdvTileCount"><span name="${data.left}">0</span><span class="wuxAdvTileMax"> / <span name="${data.max}">0</span></span></span>`;
                let note = data.note ? WuxSheetMain.HiddenField(data.note, `<div class="wuxAdvTileNote"><span name="${data.note}"></span></div>`) : "";
                let link = (page, title) => `<div class="wuxAdvTileUse"><input type="radio" class="wuxAdvTileLink" name="${pageAttr}" value="${page}"><span>${title || page}</span></div>`;
                return `<input type="hidden" class="wuxAdvTileHas-flag" name="${data.max}" value="1">
                    <input type="hidden" class="wuxAdvTile-flag" name="${data.state}" value="0">
                    <div class="wuxAdvTile${data.className ? ` ${data.className}` : ""}">
                        ${data.page ? `<input type="radio" class="wuxAdvTileLink" name="${pageAttr}" value="${data.page}">` : ""}
                        <div class="wuxAdvTileFace">
                            <div class="wuxAdvTileHead"><span class="wuxAdvTileName">${data.title}</span>${count}</div>
                            <div class="wuxAdvTileText">${data.text}</div>
                            ${note}
                            ${data.links ? `<div class="wuxAdvTileUses">${data.links.map(entry => link(entry[0], entry[1])).join("")}</div>` : ""}
                            ${data.page ? `<div class="wuxAdvTileGo">Go to ${data.pageTitle || data.page} <span class="wuxAdvTileArrow">&#9656;</span></div>` : ""}
                        </div>
                    </div>`;
            };
            let points = (name, values) => {
                let definition = WuxDef.Get(name);
                return tile(Object.assign({state: definition.getAttribute(WuxDef._error), left: definition.getAttribute(), max: definition.getAttribute(WuxDef._max)}, values));
            };
            // Job, Style and Knowledge Points draw Training Points once they run out
            // (WuxTrainingPool), so their own count never shows below 0.
            let poolPoints = (name, values) => points(name, Object.assign({
                left: WuxDef.GetAttribute(name, "_shown"), note: WuxDef.GetAttribute(name, "_tpnote")}, values));
            // Extra Training, set by hand, for heroic characters. It sits outside the Training
            // Points tile because that hides once they are spent, which is when more are added.
            // Character Creation has the same field on Origin (buildCreationCard).
            let extraTraining = function () {
                let definition = WuxDef.Get("BonusTraining");
                return `<input type="hidden" class="wuxAdvExtra-flag" name="${WuxDef.GetAttribute("Title_IsPlayer")}" value="0">
                <div class="wuxAdvExtra">
                    <div class="wuxAdvExtraField">${WuxDefinition.BuildNumberInput(definition, definition.getAttribute(), "0", true)}</div>
                    <div class="wuxAdvExtraText">Adds to your Training Points, on top of the one you gain each level. PP adds to it for you.</div>
                </div>`;
            };
            let knowledgeDef = WuxDef.Get("Knowledge");
            let stylesTitle = WuxDef.GetTitle("Page_Styles");

            let pointFlags = [WuxDef.GetAttribute("Knowledge", "_langerror")].concat(["Attribute", "Skill", "Job", "Technique", "Knowledge", "Perk", "Training"]
                .map(name => WuxDef.GetAttribute(name, WuxDef._error)))
                .map(attribute => `<input type="hidden" class="wuxAdvancePoints-flag" name="${attribute}" value="0">`).join("");
            let contents = `${pointFlags}
                <div class="wuxAdvSummaryLine wuxAdvSummaryLeft">You have points left. Select one to spend it.</div>
                <div class="wuxAdvSummaryLine wuxAdvSummarySpent">All your points are spent. Press Finish to keep your choices.</div>
                <div class="wuxAdvTiles">
                ${[["Advancement", "Attributes"], ["Builder", "Origin"]].map(([pageSet, page]) => points("Attribute", {title: "Attribute Points",
                    text: "Raise your attributes, which your skills and defenses build on.", page: page, className: `wuxPageSet-${pageSet}`})).join("")}
                ${poolPoints("Job", {title: "Job Points", text: "Learn another job and its techniques.", page: "Jobs"})}
                ${points("Skill", {title: "Skill Points", text: "Train in more skills, which also open up their styles.", page: "Styles", pageTitle: stylesTitle})}
                ${poolPoints("Technique", {title: "Style Points", text: "Learn styles for the skills you have trained.", page: "Styles", pageTitle: stylesTitle})}
                ${poolPoints("Knowledge", {title: "Knowledge Points", text: "Learn languages and lores, or raise a lore's rank.", page: "Knowledge"})}
                ${tile({title: "Language Point", text: "Learn one language for free.", page: "Knowledge",
                    state: knowledgeDef.getAttribute("_langerror"), left: knowledgeDef.getAttribute("_lang"), max: knowledgeDef.getAttribute("_langmax")})}
                ${points("Perk", {title: "Perk Points", text: "Take perks, awakenings and ascensions.", page: "Perks"})}
                ${points("Training", {title: `<span class="wuxTrainingIcon">&#9670;</span> Training Points`, className: "wuxAdvTileTraining", links: [["Jobs"], ["Styles", stylesTitle], ["Knowledge"]],
                    text: "Extra points for jobs, styles and knowledge. They are used for you once that kind of point runs out. A job costs two."})}
                </div>
                ${extraTraining()}`;
            return WuxSheetMain.PageCard(WuxDef.Get("Page_AdvancementSummary"), contents);
        },

        // Perks: in both Character Creation and Advancement.
        printPerks = function () {
            return WuxSheet.PageDisplay("Perks", `<div class="wuxStyledPage wuxStylesPage wuxPerksPage">${MainContentData.PrintPerks()}</div>`);
        },

        printJobs = function (sheetsDb) {
            return WuxSheet.PageDisplay("Jobs", `<div class="wuxStyledPage">${MainContentData.PrintJobs(sheetsDb.job)}</div>`);
        },

        // Character Creation has the same card on Origin
        // (AttributesCard); skills are only on the Styles page.
        printAttributes = function () {
            return WuxSheet.PageDisplay("Attributes", `<div class="wuxStyledPage">${MainContentData.PrintAttributes()}</div>`);
        },

        printKnowledge = function (sheetsDb) {
            return WuxSheet.PageDisplay("Knowledge", `<div class="wuxStyledPage">${MainContentData.PrintKnowledge(sheetsDb.language, sheetsDb.lore)}</div>`);
        },

        MainContentData = MainContentData || (function () {
            'use strict';

            var
                printPerks = function () {
                    return WuxSheetMain.Build(buildAdvancement.BuildPerksPage());
                },

                buildAdvancement = buildAdvancement || (function () {
                    'use strict';

                    var
                        // Character creation's Advancement card, on the Origin page below
                        // Starting Data: Training Points and the bonus to set by hand.
                        buildCreationCard = function () {
                            return WuxSheetMain.PageCard(WuxDef.Get("Page_Advancement"),
                                WuxSheetMain.Table.FlexTableGroup(buildTrainingPointsOnly() + buildBonusTrainingInput()));
                        },

                        // The Perks page (Character Creation and Advancement), laid out like the
                        // Styles page (wuxStylesPage, WCSS-Footer.css): one card with Learn
                        // Perks in its title bar and the Perk Points on top, then a titled section per kind of perk,
                        // each a grid of tiles (wuxPerkTile, "Perks page").
                        buildPerksPage = function () {
                            let perkDef = WuxDef.Get("Perk");
                            let seeTechniquesDef = WuxDef.Get("Forme_SeeTechniques");
                            let top = `<div class="wuxPerksTop">
                                <div class="wuxStylesPoints">${WuxSheetMain.SlotDisplay("Perk Pts", perkDef.getAttribute(WuxDef._error), perkDef.getAttribute(), perkDef.getAttribute(WuxDef._max))}</div>
                            </div>`;
                            let learnButton = WuxSheetMain.Button(seeTechniquesDef.getAttribute(), "Learn Perks", "wuxPageButton wuxGearCatalogButton", "Perks");
                            let contents = top
                                + perkSection("Ascensions", buildTakenBranchPerks("Ascensions"), "No ascensions taken yet. Take one with Learn Perks.")
                                + perkSection("Awakenings", buildTakenBranchPerks("Awakenings"), "No awakenings taken yet. Take one with Learn Perks.")
                                + perkSection("Skill Points", [buildSkillPointsTile()])
                                + buildPerkTechniqueList();
                            return WuxSheetMain.PageCard(WuxDef.Get("Page_Perks"), contents, undefined, undefined, learnButton);
                        },

                        // A titled run of tiles; emptyNote shows while none of them is shown
                        // (each shown tile's flag, wuxPerkTile-flag, isn't "0").
                        perkSection = function (title, tiles, emptyNote) {
                            return `<div class="wuxStylesSection wuxPerksSection">
                                <div class="wuxStylesSectionTitle">${title}</div>
                                <div class="wuxStylesGrid">${tiles.join("")}</div>
                                ${emptyNote ? `<div class="wuxPerksEmpty">${emptyNote}</div>` : ""}
                            </div>`;
                        },

                        // One tile: name and cost on top, its text, then any body and foot.
                        perkTile = function (name, cost, blurb, body, foot) {
                            return `<div class="wuxPerkTile">
                                <div class="wuxPerkTileHead"><span class="wuxPerkTileName">${name}</span>${cost ? `<span class="wuxPerkTileCost">${cost}</span>` : ""}</div>
                                ${blurb ? `<div class="wuxPerkTileBlurb">${blurb}</div>` : ""}
                                ${body || ""}
                                ${foot ? `<div class="wuxPerkTileFoot">${foot}</div>` : ""}
                            </div>`;
                        },
                        perkCost = function (cost) {
                            return `${cost} ${cost === 1 ? "pt" : "pts"}`;
                        },

                        buildBonusTrainingInput = function () {
                            return WuxDefinition.BuildTextInput(WuxDef.Get("BonusTraining"), WuxDef.GetAttribute("BonusTraining"), "wuxMaxWidth100", true);
                        },

                        buildTrainingPointsOnly = function () {
                            return `<div class="wuxPoolPoints"><div class="wuxPoolChips">${WuxSheetMain.TrainingSlotDisplay()}</div></div>`;
                        },

                        // Skill Points, the one ranked perk: its ranks, 1 Perk Point each.
                        buildSkillPointsTile = function () {
                            let advSkillDef = WuxDef.Get("AdvancementSkill");
                            let body = `<div class="wuxPerkTileField">
                                <span class="wuxPerkTileFieldLabel">Ranks</span>
                                ${WuxSheetMain.Input("number", advSkillDef.getAttribute(), "", "0")}
                            </div>`;
                            return perkTile(advSkillDef.getTitle(), "1 pt each", advSkillDef.getDescription(), body);
                        },

                        // The Branch perks of one Tab (Perks.json: Ascensions, or the elemental
                        // Awakenings) the character has taken, a tile each
                        // (shown once taken: the perk's attribute is "on"), with the style it
                        // granted and Drop to give it up (unticking it, which
                        // WuxWorkerPerks drops along with that style).
                        buildTakenBranchPerks = function (tab) {
                            let tiles = [];
                            WuxPerks.Iterate(function (perk) {
                                if (perk.group !== "Branch Perks" || perk.tab !== tab) return;
                                let perkDef = new PerkData(perk).createDefinition(WuxDef.Get("Perk"));
                                let body = printAwakeningStyle(perk);
                                if (perk.name === "Second Affinity") {
                                    body += `<div class="wuxPerkTileField">
                                        <span class="wuxPerkTileFieldLabel">Affinity</span>
                                        ${WuxSheetMain.Select(perkDef.getAttribute(WuxDef._affinity), WuxDef.Filter([new DatabaseFilterData("group", "AffinityType")]))}
                                    </div>`;
                                }
                                let foot = `<span class="wuxPerkTileTaken">&#10003; Taken</span>
                                    ${WuxSheetMain.Button(perkDef.getAttribute(), "Drop", "wuxPerkDropButton")}`;
                                tiles.push(`<input type="hidden" class="wuxPerkTile-flag" name="${perkDef.getAttribute()}" value="0">`
                                    + perkTile(perk.name, perkCost(perk.cost), (perk.descriptions || []).join(" "), body, foot));
                            });
                            return tiles;
                        },

                        // The techniques an Awakening's style teaches, under the perk on the
                        // Perks page (the style is part of the perk, not the Styles page).
                        printAwakeningStyle = function (perk) {
                            let styleKey = perk.style ? WuxStyleSets.GetKeyByTitle(perk.style) : undefined;
                            if (styleKey == undefined) return "";
                            let techniques = WuxStyleSets.Describe(styleKey).split("\n").slice(1)
                                .map(line => `<div class="wuxPerkTileListItem">${line}</div>`).join("");
                            return `<div class="wuxPerkTileList"><div class="wuxPerkTileListTitle">${perk.style} style</div>${techniques}</div>`;
                        },

                        // Opens the Manual straight to each definition's own description
                        // instead of the old MoreInfo/LessInfo inline-textbox toggle -
                        // listenerOpenManualForStyleFilterOptions (WuxGS-Backend.js)
                        // dispatches the click, same as WuxGS-Base.js's own
                        // buildStyleFilterCheckboxes (identical Forme_ShowFromNonElement/
                        // Forme_ShowLevelRestricted pair, just on this page).
                        // The learned perk techniques, as full cards (RepeatingPerks).
                        buildPerkTechniqueList = function () {
                            let repeatingDef = WuxDef.Get("RepeatingPerks");

                            // Full technique card per learned perk technique, mirroring
                            // the Learned Styles list (addStyleListRepeaterContents,
                            // WuxGS-Base.js) exactly: header/trigger/traits/flavor text
                            // shown eagerly, Core/OnEnter/Check/End/WillBreak/Enhancement
                            // effects hidden behind a Show/Hide Effects toggle, no
                            // separate Inspect button (the technique data is already
                            // shown inline) - Delete is the only action left.
                            // TechniqueDataAttributeHandler.setTechniqueInfo populates
                            // every field read here (PerkTechniqueInspectionPopup.performAddItem,
                            // Worker-InspectPopup.js, via WuxWorkerStyles.PopulateStyleTechniqueDisplay)
                            // - Roll20 auto-scopes them to "RepeatingPerks" from the
                            // surrounding fieldset, same as Styles' own fields do for
                            // "RepeatingStyles".
                            let deleteDef = WuxDef.Get("Forme_Delete");
                            let techniqueDisplayBuilder = new TechniqueRepeaterDisplayBuilder(WuxDef.Get("Action"));
                            let showEffectsAttr = techniqueDisplayBuilder.getActionTypeAttribute("TechShowEffects");

                            let effectsContent = `${techniqueDisplayBuilder.printCoreEffects()}
                                ${techniqueDisplayBuilder.printOnEnter()}
                                ${techniqueDisplayBuilder.printCheckEffects()}
                                ${techniqueDisplayBuilder.printEndEffects()}
                                ${techniqueDisplayBuilder.printWillBreakEffects()}`;

                            let toggleButton = WuxSheetMain.HiddenFieldToggle(showEffectsAttr,
                                WuxSheetMain.Button(showEffectsAttr, "&#9656; Hide Effects", "wuxShowEffectsButton"),
                                WuxSheetMain.Button(showEffectsAttr, "&#9662; Show Effects", "wuxShowEffectsButton"));

                            let deleteButton = WuxSheetMain.Button(deleteDef.getAttribute(), deleteDef.getTitle(), "wuxCatalogSelectButton");

                            let rowContents = `<div class="wuxFeature">
                                ${techniqueDisplayBuilder.printAccentFlag()}
                                <div class="wuxFeatCard">
                                ${techniqueDisplayBuilder.printHeaderBlock()}
                                <div class="wuxFeatureInfoDisplayBlock">
                                    ${techniqueDisplayBuilder.printTrigger()}
                                    ${techniqueDisplayBuilder.printTraits()}
                                </div>
                                <div class="wuxCatalogSelectSection">
                                    ${toggleButton}
                                </div>
                                ${WuxSheetMain.HiddenField(showEffectsAttr, `<div class="wuxFeatureInfoDisplayBlock">${effectsContent}</div>`)}
                                <div class="wuxCatalogSelectSection">
                                    ${deleteButton}
                                </div>
                                </div>
                            </div>`;
                            let perkIsVisibleAttr = WuxDef.GetAttribute("Action_PerkIsVisible");
                            let repeaterContent = `<div class="wuxNoRepControl wuxRepeatingFlexSection wuxFormeTechRepeater">
                                        <fieldset class="${repeatingDef.getVariable()}">
                                            ${rowContents}
                                        </fieldset>
                                    </div>`;
                            return `<div class="wuxStylesSection wuxPerksSection wuxPerkTechniques">
                                <div class="wuxStylesSectionTitle">${WuxDef.GetTitle("Title_PerkTechniques")}</div>
                                ${WuxSheetMain.HiddenFieldToggle(perkIsVisibleAttr, repeaterContent,
                                    `<div class="wuxPerksEmpty wuxPerksEmptyShown">No perk techniques learned yet. Learn them with Learn Perks.</div>`)}
                            </div>`;
                        }
                    ;
                    return {
                        BuildCreationCard: buildCreationCard,
                        BuildPerksPage: buildPerksPage
                    }
                }()),

                printJobs = function (jobsDictionary) {
                    return WuxSheetMain.Build(buildJobs.Build(jobsDictionary));
                },

                buildJobs = buildJobs || (function () {
                    'use strict';

                    var
                        build = function (jobsDictionary) {
                            // The Jobs card (job points and the page's help), then a card per
                            // job class with its jobs as tiles.
                            // Sort Jobs By (Title_JobSort): "0" lists the job classes by
                            // complexity, "role" a card per primary role. Both are built; the
                            // setting's flag shows one (the job popup's list does the same,
                            // printJobViewList, WuxGS-Base.js).
                            let sortAttr = WuxDef.GetAttribute("Title_JobSort");
                            let output = WuxSheetMain.PoolPointsDisplay("Job Pts", "Job");
                            output += `<div class="wuxJobSortSetting">
                                <span class="wuxJobSortLabel">${WuxDef.GetTitle("Title_JobSort")}</span>
                                ${WuxSheetMain.Select(sortAttr, [{variable: "0", title: "Complexity"}, {variable: "role", title: "Primary Role"}], false, "wuxJobSortSelect")}
                            </div>`;
                            let sectionDef = WuxDef.Get("Title_JobsByDifficulty");
                            output = WuxSheetMain.PageCard(sectionDef, output, buildRolesInfo());
                            let byClass = "";
                            let jobClasses = WuxDef.Filter([new DatabaseFilterData("group", "JobClass")]);
                            for (let i = 0; i < jobClasses.length; i++) {
                                byClass += buildJobClass(jobClasses[i], jobsDictionary);
                            }
                            let byRole = "";
                            let roleDefs = WuxDef.Filter([new DatabaseFilterData("group", "JobGroup")]);
                            for (let i = 0; i < roleDefs.length; i++) {
                                byRole += buildJobRole(roleDefs[i], jobsDictionary);
                            }
                            output += `<input type="hidden" class="wuxJobSort-flag" name="${sortAttr}" value="0">
                                <div class="wuxJobSortComplexity">${byClass}</div>
                                <div class="wuxJobSortRole">${byRole}</div>`;
                            return output;
                        },

                        // A primary role's card: its jobs, simplest first (then in job
                        // class order). Commoner and spirit jobs are gated one tile at a
                        // time, as their whole class cards are (buildJobClass).
                        buildJobRole = function (roleDefinition, jobsDictionary) {
                            let jobs = sortJobsForRole(jobsDictionary, roleDefinition.getTitle());
                            if (jobs.length === 0) {
                                return "";
                            }
                            let tiles = jobs.map(job => buildJob(job, gateJobTileClass(job.group)));
                            let hiddenField = roleDefinition.getAttribute(WuxDef._expand);
                            let headerContents = WuxSheetMain.CollapsibleHeader(`<span>${roleDefinition.getTitle()}</span>`, hiddenField);
                            let description = WuxSheetMain.Desc(roleDefinition.getDescription(" "));
                            return DisplayCoreCharacterSheet.Card(WuxSheetMain.Header(headerContents) + description
                                + WuxSheetMain.HiddenAuxField(hiddenField, WuxSheetMain.Table.FlexTable(tiles.join(""))), "Full");
                        },
                        // A role's jobs: by difficulty, then in job class order.
                        sortJobsForRole = function (jobsDictionary, roleName) {
                            return WuxDef.Filter([new DatabaseFilterData("group", "JobClass")])
                                .flatMap(classDefinition => jobsDictionary.filter(new DatabaseFilterData("group", classDefinition.name)))
                                .filter(job => job.role === roleName)
                                .sort((a, b) => a.difficulty - b.difficulty);
                        },
                        gateJobTileClass = function (jobClassGroup) {
                            if (jobClassGroup === "JobClass_Common") {
                                return { flag: `<input type="hidden" class="wuxIsPlayerSelection-flag" name="${WuxDef.GetAttribute("Title_IsPlayer")}" value="0">`, className: " wuxIsPlayerSelection-NotPlayer" };
                            }
                            return { flag: "", className: "" };
                        },

                        // Name + description of every Role (JobGroup), appended into the Jobs
                        // page's own help section. Inline "<strong>Name.</strong> description"
                        // per role instead of TooltipDescription's own full Header2 block, which
                        // took up too much vertical space for a list of six.
                        buildRolesInfo = function () {
                            let roleDefs = WuxDef.Filter([new DatabaseFilterData("group", "JobGroup")]);
                            let content = "";
                            for (let i = 0; i < roleDefs.length; i++) {
                                content += `<div class="wuxDescription"><strong>${roleDefs[i].getTitle()}.</strong> ${roleDefs[i].getDescription(" ")}</div>`;
                            }
                            return content;
                        },

                        buildJobClass = function (jobclassDefinition, jobsDictionary) {
                            let jobClassGroup = jobclassDefinition.name;
                            let jobs = jobsDictionary.filter(new DatabaseFilterData("group", jobClassGroup));
                            let jobData = [];
                            for (let i = 0; i < jobs.length; i++) {
                                jobData.push(buildJob(jobs[i]));
                            }
                            let hiddenField = jobclassDefinition.getAttribute(WuxDef._expand);
                            let headerContents = WuxSheetMain.CollapsibleHeader(`<span>${jobclassDefinition.getTitle()}</span>`, hiddenField);
                            const difficultyGroups = ["JobClass_Simple", "JobClass_Intermediate", "JobClass_Advanced"];
                            let description = difficultyGroups.includes(jobClassGroup) ? WuxDefinition.DefinitionContents(jobclassDefinition) : "";
                            let contents = WuxSheetMain.MultiRowGroup(jobData, WuxSheetMain.Table.FlexTable, 2);
                            let output = DisplayCoreCharacterSheet.Card(WuxSheetMain.Header(headerContents) + description
                                + WuxSheetMain.HiddenAuxField(hiddenField, contents), "Full");

                            if (jobClassGroup === "JobClass_Common") {
                                return `<input type="hidden" class="wuxIsPlayerSelection-flag" name="${WuxDef.GetAttribute("Title_IsPlayer")}" value="0">
                                    <div class="wuxIsPlayerSelection-NotPlayer">${output}</div>`;
                            }
                            return output;
                        },

                        buildJob = function (job, gate) {
                            let jobDefinition = job.createDefinition(WuxDef.Get("Job"));
                            gate = gate || { flag: "", className: "" };

                            let contents = `${buildJobHeader(job, jobDefinition)}
                            ${buildJobDescription(job)}
                            ${buildTechniquesButton(job, jobDefinition)}`;

                            return `${gate.flag}${WuxSheetMain.Table.FlexTableGroup(`<div class="wuxJobTile">${contents}</div>`, `Half wuxMinWidth220${gate.className}`)}`;
                        },

                        buildJobHeader = function (job, jobDefinition) {
                            let interactHeader = `<span class="wuxHeader">${job.name}</span>`;

                            return WuxSheetMain.InteractionElement.BuildCheckboxInput(
                                jobDefinition.getAttribute(), interactHeader);
                        },

                        // Role/sub-role open the Manual to that JobGroup definition's
                        // own description now, instead of a hover tooltip
                        // (listenerOpenManualForJobRoles, WuxGS-Backend.js dispatches
                        // the click). Explicit blue - wuxManualButton span uses
                        // color: inherit (WCSS-Footer.css), and WuxSheetMain.Desc's
                        // own text here isn't blue, same reasoning as
                        // printAttribute/printSkill's own buttons.
                        //
                        // .replace strips the newlines/indentation baked into
                        // WuxSheetMain.Button's own multi-line template - harmless
                        // everywhere else this session (ordinary HTML collapses that
                        // whitespace), but roleContent below ends up inside
                        // WuxSheetMain.Desc, whose span.wuxDescription is
                        // white-space: pre-line (WCSS-Base.css), which renders every
                        // one of those embedded newlines as a real line break -
                        // that's the huge vertical gap.
                        buildJobDescription = function (job) {
                            let roleGroupDef = WuxDef.Get(`JobGroup_${job.role}`);
                            let roleDisplay = job.role
                                ? WuxSheetMain.Button(roleGroupDef.getAttribute(WuxDef._moreinfo),
                                    `<span style="color:#71B9DE;">${job.role}</span>`, "wuxManualButton").replace(/\s*\n\s*/g, "")
                                : "";
                            let roleContent = `${WuxDef.GetTitle("Title_MainRole")}: ${roleDisplay}`;
                            if (job.subRole) {
                                let subRoleGroupDef = WuxDef.Get(`JobGroup_${job.subRole}`);
                                let subRoleDisplay = WuxSheetMain.Button(subRoleGroupDef.getAttribute(WuxDef._moreinfo),
                                    `<span style="color:#71B9DE;">${job.subRole}</span>`, "wuxManualButton").replace(/\s*\n\s*/g, "");
                                roleContent += ` | ${WuxDef.GetTitle("Title_SubRole")}: ${subRoleDisplay}`;
                            }
                            let difficultyIcons = Format.PrintIcons(job.difficulty, 3, `★`, `☆`);
                            return WuxSheetMain.Desc(`<span>${roleContent}</span>
<span>Difficulty: ${difficultyIcons}</span>
<span>Main Skills: ${printTechniqueSkills(job.skills)}</span>
<span>&nbsp;</span>
<span>${job.getDescription("</span><span>")}</span>`);
                        },

                        printTechniqueSkills = function (skills) {
                            let skillsOutput = "";
                            let skillSplit = skills.split(";");
                            for (let i = 0; i < skillSplit.length; i++) {
                                if (skillsOutput != "") {
                                    skillsOutput += "; ";
                                }
                                let skillData = skillSplit[i].split(":");
                                if (skillData.length > 1 && skillData[1] == "group") {
                                    skillsOutput += `Any ${skillData[0]}`;
                                }
                                else {
                                    skillsOutput += `${skillData[0]}`;
                                }
                            }
                            if (skillsOutput == "") {
                                skillsOutput = "None";
                            }
                            return skillsOutput;
                        },
                        
                        buildTechniquesButton = function (job, jobDefinition) {
                            return WuxSheetMain.Button(jobDefinition.getAttribute(WuxDef._info), 
                                `<span>${WuxDef.GetTitle("Forme_SeeTechniques")}</span>`,
                                "wuxPageButton wuxJobTechniquesButton", job.name);
                        }
                    ;
                    return {
                        Build: build
                    }
                }()),

                printAttributes = function () {
                    return WuxSheetMain.Build(buildAttributes.Build());
                },

                buildAttributes = buildAttributes || (function () {
                    'use strict';

                    var
                        build = function () {
                            return WuxSheetMain.PageCard(WuxDef.Get("Page_Attributes"), buildTiles());
                        },

                        // How many more attributes can be Peerless (+4), from CR 4 (hidden before:
                        // its max is 0). WuxAttributeWorkerBuild.updatePeerless, WJS-Service.js.
                        buildPeerlessCounter = function () {
                            let max = WuxDef.GetAttribute("Attribute", "_peerlessmax");
                            return `<input type="hidden" class="wuxPeerlessMax-flag" name="${max}" value="0"><div class="wuxPeerlessSlot">${
                                WuxSheetMain.SlotDisplay("Peerless", WuxDef.GetAttribute("Attribute", "_peerlesserror"), WuxDef.GetAttribute("Attribute", "_peerless"), max)}</div>`;
                        },

                        // The points and the tiles, without the card: also in the build
                        // sidebar (buildStatSummaryStack, WuxGS-Base.js).
                        buildTiles = function () {
                            return `${WuxSheetMain.SlotDisplay("Attr. Pts", WuxDef.GetAttribute("Attribute", WuxDef._error), WuxDef.GetAttribute("Attribute"), WuxDef.GetAttribute("Attribute", WuxDef._max))}${buildPeerlessCounter()}
                                <div class="wuxAttributeTiles">${buildAttributes().join("")}</div>`;
                        },
                        buildAttributes = function () {
                            let attributes = WuxDef.Filter([new DatabaseFilterData("group", "Attribute")]);
                            let output = [];
                            let attributeValuesFilter = WuxDef.Filter([new DatabaseFilterData("group", "AttributeValue")]);
                            for (let i = 0; i < attributes.length; i++) {
                                output.push(printAttribute(attributes[i], attributeValuesFilter));
                            }
                            return output;
                        },
                        // The title opens the Manual to this attribute (its _moreinfo,
                        // listenerOpenManualForStatSummary, WuxGS-Backend.js), with
                        // the headers' "i" badge. Below it the bonus, large, over a brown bar with
                        // the rank's name. Both are one dropdown: a see-through select covers
                        // them, and the attribute's flag shows the picked rank's number and name.
                        printAttribute = function (attributeDefinition, attributeValuesFilter) {
                            // Two dropdowns for the same attribute: the one without Peerless (+4) shows
                            // while the character can't have any (wuxPeerlessMax-flag, WCSS-Footer.css).
                            let select = WuxSheetMain.Select(attributeDefinition.getAttribute(), attributeValuesFilter, false, "wuxAttributeSelect wuxAttributeSelectPeerless")
                                + WuxSheetMain.Select(attributeDefinition.getAttribute(), attributeValuesFilter.filter(rank => rank.name != "AttributeValuePeerless"),
                                    false, "wuxAttributeSelect wuxAttributeSelectBasic");
                            let title = WuxSheetMain.Button(attributeDefinition.getAttribute(WuxDef._moreinfo),
                                `<span class="wuxHeader">${attributeDefinition.title.trim()}<span class="wuxHeaderInfoIcon">i</span></span>`,
                                "wuxManualButton wuxHeaderManualButton wuxAttributeTitleButton");
                            // A rank's title is its name and bonus: "Good (+2)".
                            let faces = attributeValuesFilter.map(rank => {
                                let [, name, bonus] = rank.getTitle().match(/^(.*?)\s*\((.*)\)$/);
                                return `<div class="wuxAttributeRank wuxAttributeRank${rank.getVariable()}"><span class="wuxAttributeBonus">${bonus}</span><span class="wuxAttributeBar">${name}</span></div>`;
                            }).join("");
                            return `<div class="wuxAttributeTile"><div class="wuxAttributeTitle">${title}</div>
                                <div class="wuxAttributePick">
                                    <input type="hidden" class="wuxAttributeRank-flag" name="${attributeDefinition.getAttribute()}" value="0">
                                    <div class="wuxAttributeRanks">${faces}</div>
                                    ${select}
                                </div></div>`;
                        };
                    return {
                        BuildTiles: buildTiles,
                        Build: build
                    }
                }()),

                printKnowledge = function (languageDictionary, loreDictionary) {
                    return WuxSheetMain.Build(buildLanguageData.Build(languageDictionary) + buildLoreData.Build(loreDictionary));
                },

                buildLanguageData = buildLanguageData || (function () {
                    'use strict';

                    var
                        build = function (database) {
                            let leftColumn = buildCommonSection(database);
                            let rightColumn = buildGroupsColumn(database);
                            // Below the collapsible tab's own auto-generated info/help box,
                            // above the Common/Walthair/etc. language columns.
                            // The Language Point first: the one point only a language can use
                            // (WuxKnowledgeWorkerBuild), spent before Knowledge and Training.
                            let contents = WuxSheetMain.LanguageSlotDisplay();
                            contents += WuxSheetMain.PoolPointsDisplay("Know. Pts", "Knowledge");
                            contents += WuxSheetMain.MultiRowGroup([leftColumn, rightColumn], WuxSheetMain.Table.FlexTable, 2);
                            return WuxSheetMain.PageCard(WuxDef.Get("Page_Language"), contents);
                        },

                        buildCommonSection = function (database) {
                            let commonLanguages = database.filter([new DatabaseFilterData("location", "Common")]);
                            if (commonLanguages.length === 0) { return ""; }

                            let definition = WuxDef.Get("Title_LanguageCommon");
                            return `<div class="wuxFlexTableItemGroup wuxMinWidth150">
                                <div class="wuxLoreTile">
                                    <div class="wuxLoreTileTitle">${definition.getTitle()}</div>
                                    ${buildCommonLanguageSkills(commonLanguages)}
                                </div>
                            </div>`;
                        },

                        buildCommonLanguageSkills = function (filteredData) {
                            let output = "";
                            for (let i = 0; i < filteredData.length; i++) {
                                output += buildCommonLanguage(filteredData[i]);
                            }
                            return output;
                        },

                        // Same Manual-button conversion as buildLanguage below -
                        // this is the sibling renderer for the "Common" languages
                        // subsection specifically, easy to miss since it's a
                        // separate function from the regional one.
                        buildCommonLanguage = function (knowledge) {
                            return buildLanguageRow(knowledge, knowledge.group);
                        },

                        buildGroupsColumn = function (database) {
                            let output = "";
                            let filterSettings = [new DatabaseFilterData("group", "")];
                            let languageGroups = database.getPropertyValues("group");
                            for (let i = 0; i < languageGroups.length; i++) {
                                let groupName = languageGroups[i];
                                filterSettings[0].value = [groupName];
                                let filteredData = database.filter(filterSettings);
                                let nonCommon = filteredData.filter(k => k.location !== "Common");
                                if (nonCommon.length > 0) {
                                    output += printGroup(groupName, nonCommon);
                                }
                            }
                            return WuxSheetMain.Table.FlexTableGroup(output);
                        },

                        printGroup = function (groupName, filteredData) {
                            let hiddenField = `attr_Language_${groupName.replace(/\s+/g, "")}_expand`;
                            let header = `<div class="wuxLoreTileTitle">${
                                WuxSheetMain.CollapsibleHeaderInverse(`<span>${groupName} Languages</span>`, hiddenField)}</div>`;
                            let body = WuxSheetMain.HiddenField(hiddenField, buildLanguageGroupSkills(filteredData));
                            return `<div class="wuxLoreTile wuxLanguageGroupTile">${header}${body}</div>`;
                        },

                        buildLanguageGroupSkills = function (filteredData) {
                            let output = "";
                            for (let i = 0; i < filteredData.length; i++) {
                                output += buildLanguage(filteredData[i]);
                            }
                            return output;
                        },

                        buildLanguage = function (knowledge) {
                            return buildLanguageRow(knowledge, knowledge.location);
                        },

                        // A language: a switch to learn it (the Character page's Status
                        // switch, .wuxSidebarSwitch) showing its name and where it's
                        // spoken (place), then the "i" badge, which opens the Manual to it
                        // (listenerOpenManualForLanguages, WuxGS-Backend.js).
                        buildLanguageRow = function (knowledge, place) {
                            let knowledgeDefinition = knowledge.createDefinition(WuxDef.Get("Language"));
                            return `<div class="wuxLanguageRow wuxSwitchRow">
                                <label class="wuxSidebarSwitch">
                                    <input type="checkbox" name="${knowledgeDefinition.getAttribute(WuxDef._rank)}">
                                    <span class="wuxSidebarSwitchFace"><span class="wuxLanguageName">${knowledgeDefinition.title}</span>${
                                        place ? `<span class="wuxLanguagePlace">${place}</span>` : ""}</span>
                                </label>
                                ${WuxSheetMain.Button(knowledgeDefinition.getAttribute(WuxDef._moreinfo),
                                    `<span class="wuxHeaderInfoIcon">i</span>`, "wuxManualButton wuxHeaderManualButton wuxSwitchRowInfo")}
                            </div>`;
                        }

                    return {
                        Build: build
                    }
                })(),

                buildLoreData = buildLoreData || (function () {
                    'use strict';

                    var
                        build = function (database) {
                            // Below the collapsible tab's own auto-generated info/help box,
                            // above the Academic/etc. lore groups.
                            let contents = WuxSheetMain.PoolPointsDisplay("Know. Pts", "Knowledge");
                            contents += WuxSheetMain.MultiRowGroup(buildGroups(database), WuxSheetMain.Table.FlexTable, 2);
                            return WuxSheetMain.PageCard(WuxDef.Get("Page_Lore"), contents);
                        },

                        buildGroups = function (database) {
                            let output = [];
                            let groupName = "";
                            let filterSettings = [new DatabaseFilterData("group", "")];
                            let filteredData = {};
                            let languageGroups = database.getPropertyValues("group");
                            for (let i = 0; i < languageGroups.length; i++) {
                                groupName = languageGroups[i];
                                filterSettings[0].value = [groupName];
                                filteredData = database.filter(filterSettings);
                                output.push(buildGroup(groupName, filteredData));
                            }
                            return output;
                        },

                        // A tile per lore group (wuxLoreTile, WCSS-Footer.css "Lore"): its
                        // title, the general lore, then its specializations.
                        buildGroup = function (groupName, filteredData) {
                            return `<div class="wuxFlexTableItemGroup wuxMinWidth150">
								<div class="wuxLoreTile">
									<div class="wuxLoreTileTitle">${groupName} Lore</div>
									${buildLoreGroupSkills(filteredData, groupName)}
								</div>
							</div>`;
                        },

                        buildLoreGroupSkills = function (knowledgeDataArray, groupName) {
                            let output = "";
                            let subLores = [];
                            for (let i = 0; i < knowledgeDataArray.length; i++) {
                                if (knowledgeDataArray[i].name == knowledgeDataArray[i].group) {
                                    output += buildMainLore(knowledgeDataArray[i]);
                                } else {
                                    subLores.push(knowledgeDataArray[i]);
                                }
                            }
                            output += buildSubLoreRepeater(groupName, subLores);
                            return output;
                        },

                        buildSubLoreRepeater = function (groupName, subLores) {
                            let tierOptions = WuxDef.Filter([new DatabaseFilterData("group", "LoreTier")]);

                            // When there are no predefined sub-lores to pick from, the dropdown would
                            // only ever offer "Choose Lore Type"/"Custom" - skip it and default
                            // straight into the Custom name+description fields instead, by having
                            // HiddenIndexField's own flag (below) default to "1" (Custom) rather than
                            // its usual "0". A separate hidden Lore_SubType input here (as this used
                            // to do) would fight that flag for the same attribute name - both are
                            // hardcoded literals in the same repeating-row template, so which default
                            // "wins" is undefined, and in practice neither the Name field nor the
                            // Description textarea (both gated on this exact flag/class - see
                            // WCSS-Specialized.css) ever showed.
                            let subTypeSelect = subLores.length > 0
                                ? `<select class="wuxInput wuxLoreDescription" name="${WuxDef.GetAttribute("Lore_SubType")}">
                                <option value="0">Choose Lore Type</option>
                                ${subLores.map(k => `<option value="${k.name}">${k.name}</option>`).join("\n                                ")}
                                <option value="1">Custom</option>
                            </select>`
                                : "";

                            // Each specialization is a row: its tier and type with Delete on
                            // one line, then the custom name and its description.
                            let deleteDef = WuxDef.Get("Delete");
                            let repeaterContents = `<div class="wuxLoreSpecTop">
                                ${WuxSheetMain.Select(WuxDef.GetAttribute("Lore_Tier"), tierOptions, false, "wuxLoreType")}
                                ${subTypeSelect}
                                ${WuxSheetMain.Button(deleteDef.getAttribute(), deleteDef.getTitle(), "wuxLoreSpecDelete")}
                            </div>`;

                            repeaterContents += WuxSheetMain.HiddenIndexField(
                                WuxDef.GetAttribute("Lore_SubType"), 1,
                                WuxSheetMain.CustomInput("text", WuxDef.GetAttribute("Lore_Name"), "wuxLoreName", ` placeholder="${WuxDef.GetTitle("Lore_Name")}"`),
                                subLores.length > 0 ? "0" : "1")

                            repeaterContents += `<span class="wuxLoreDescriptionArea" name="${WuxDef.GetAttribute("Lore_Description")}"></span>`;
                            repeaterContents += WuxSheetMain.Textarea(
                                WuxDef.GetAttribute("Lore_Description"), "wuxInput wuxHeight30 wuxLoreDescriptionArea", WuxDef.GetTitle("Lore_Description"));


                            let specializedLoreDef = WuxDef.Get("Title_SpecializedLore");
                            let addSpecializationDef = WuxDef.Get("Title_AddSpecialization");
                            let addButton = WuxSheetMain.Button(addSpecializationDef.getAttribute(groupName),
                                `&#43; ${addSpecializationDef.getTitle()}`, "wuxLoreSpecAdd");

                            return `<div class="wuxLoreSpecs">
                                <div class="wuxLoreSpecsLabel">${specializedLoreDef.getTitle(groupName)}</div>
                                <div class="wuxNoRepControl">
                                    <fieldset class="${WuxDef.GetVariable("Repeater" + groupName)}">
                                        <div class="wuxLoreSpecRow">${repeaterContents}</div>
                                    </fieldset>
                                </div>
                                ${addButton}
                            </div>`;
                        },

                        // The general lore: its description, then a switch to take it (the
                        // Character page's Status switch, .wuxSidebarSwitch).
                        buildMainLore = function (knowledge) {
                            let knowledgeDefinition = knowledge.createDefinition(WuxDef.Get("LoreCategory"));
                            return `<div class="wuxSkill wuxLoreGeneral">
                                <div class="wuxDescription">${knowledgeDefinition.getDescription(" ")}</div>
                                <label class="wuxSidebarSwitch">
                                    <input type="checkbox" name="${knowledgeDefinition.getAttribute(WuxDef._rank)}">
                                    <span class="wuxSidebarSwitchFace">General ${knowledge.name}</span>
                                </label>
                            </div>`;
                        }

                    return {
                        Build: build
                    }
                })();

            return {
                PrintPerks: printPerks,
                CreationAdvancementCard: () => buildAdvancement.BuildCreationCard(),
                PrintJobs: printJobs,
                PrintAttributes: printAttributes,
                AttributesCard: () => buildAttributes.Build(),
                AttributeTiles: () => buildAttributes.BuildTiles(),
                PrintKnowledge: printKnowledge
            }
        }())

    return {
        Print: print,
        CreationAdvancementCard: () => MainContentData.CreationAdvancementCard(),
        AttributesCard: () => MainContentData.AttributesCard(),
        AttributeTiles: () => MainContentData.AttributeTiles()
    };
}());

var DisplayStylesSheet = DisplayStylesSheet || (function () {
    'use strict';

    var
        print = function (sheetsDb) {
            return WuxSheet.PageDisplay("Styles", MainContentData.Print(sheetsDb.styles));
        },

        printTest = function (stylesDatabase) {
            let filters = [new DatabaseFilterData("group", "Style")];
            let filteredData = stylesDatabase.filter(filters);

            let output = "";
            for (let i = 0; i < filteredData.length; i++) {
                output += `${filteredData[i].name}, `;
            }
            return output;
        },

        MainContentData = MainContentData || (function () {
            'use strict';

            var

                print = function (stylesDatabase) {
                    return WuxSheetMain.Build(build(stylesDatabase));
                },

                build = function (stylesDatabase) {
                    return "";
                    return  buildStyleGroups(stylesDatabase);
                },

                buildStyleGroups = function (stylesDatabase) {
                    let contents = "";
                    let filteredData = WuxDef.Filter([new DatabaseFilterData("group", "StyleGroup")]);
                    for (let i = 0; i < filteredData.length; i++) {
                        contents += buildStyleGroupContents(filteredData[i], stylesDatabase);
                    }

                    return contents;
                },
                
                buildStyleGroupContents = function (styleCategoryDefinition, stylesDatabase) {
                    let stylesFilter = WuxDef.Filter([
                        new DatabaseFilterData("subGroup", styleCategoryDefinition.getTitle()),
                        new DatabaseFilterData("group", "StyleSubGroup")
                    ]);

                    let styleOutput = "";
                    for (let i = 0; i < stylesFilter.length; i++) {
                        styleOutput += buildSubStyleGroupContents(stylesFilter[i], stylesDatabase);
                    }
                    return buildTechniqueStyleGroupTab(styleOutput, styleCategoryDefinition.name, styleCategoryDefinition.getTitle());
                },
                
                buildSubStyleGroupContents = function (subStyleCategoryDefinition, stylesDatabase) {
                    let hiddenField = subStyleCategoryDefinition.getAttribute(WuxDef._expand);
                    
                    let collapsibleHeaderContents = `<span>${(subStyleCategoryDefinition.getTitle())}</span>`;
                    let headerContents = WuxSheetMain.CollapsibleHeaderInverse(collapsibleHeaderContents, hiddenField);
                    
                    let header = WuxSheetMain.Header(headerContents);
                    let description = WuxSheetMain.Desc(subStyleCategoryDefinition.getDescription());
                    let contents = description + buildStyleGroupBasicEntries(subStyleCategoryDefinition, stylesDatabase);
                    
                    return header + WuxSheetMain.HiddenFieldToggle(hiddenField, contents, description);
                },

                buildStyleGroupBasicEntries = function (subStyleCategoryDefinition, stylesDatabase) {
                    let output = "";
                    let techFilterData = stylesDatabase.filter([
                        new DatabaseFilterData("subGroup", "Style"),
                        new DatabaseFilterData("styleCategory", subStyleCategoryDefinition.getTitle())
                    ]);
                    for (let i = 0; i < techFilterData.length; i++) {
                        let style = techFilterData[i];
                        let styleDef = style.createDefinition(WuxDef.Get("Style"));
                        output += buildStyleEntry(styleDef, style, style);
                        output += buildStyleGroupSubEntries(styleDef, style, stylesDatabase);
                    }
                    return `<div class="wuxMarginLeft50">${output}</div><div>&nbsp;</div>`;
                },
                buildStyleGroupSubEntries = function (styleDef, style, stylesDatabase) {
                    
                    let output = "";
                    let techFilterData = stylesDatabase.filter([new DatabaseFilterData("baseStyle", style.name)]);
                    for (let i = 0; i < techFilterData.length; i++) {
                        let subStyle = techFilterData[i];
                        let subStyleDef = subStyle.createDefinition(WuxDef.Get("Style"));
                        output += buildStyleEntry(subStyleDef, subStyle, styleDef);
                        output += buildStyleGroupSubEntries(subStyleDef, subStyle, stylesDatabase);
                    }
                    if (output == "") {
                        return "";
                    }
                    let description = `<div class="wuxDescription">These are advanced styles that are available once ${styleDef.getTitle()} is learned.</div>
                    <div class="wuxDescription">You must learn at least one technique from ${styleDef.getTitle()} to learn techniques from any of these styles.</div>
                    <div>&nbsp;</div>`;
                    output = description + output;

                    let hiddenField = styleDef.getAttribute(WuxDef._expand);
                    let headerContents = WuxSheetMain.CollapsibleHeaderInverse(`<span>${style.name} Advanced Styles</span>`, hiddenField);
                    let header = WuxSheetMain.Header2(headerContents);
                    
                    return `${header}${WuxSheetMain.HiddenField(hiddenField, `<div class="wuxMarginLeft50">${output}</div>`)}<div>&nbsp;</div>`;
                },
                
                buildStyleEntry = function (styleDef, style, partentStyleDef) {
                    return `<div class="wuxHeader">${style.name}</div>
                            ${buildStyleDescription(styleDef, style)}
                            ${buildStyleTechniquesFlexTable(styleDef, style, partentStyleDef)}`;

                },
                buildStyleDescription = function (styleDef, style) {
                    let output = "";
                    if (style.affinity != "") {
                        output += `<span>Affinity: ${style.affinity}</span>\n`;
                    }
                    output += `<span><em>Main Skills: ${printStyleSkills(style)}</em></span>\n`;
                    
                    if (style.isPermanent) {
                        output += `<span><em>Permanent Style.</em></span>\n<span><em>This style does not need to be equipped. All learned techniques are always available.</em></span>\n`;
                    }
                    let desc = styleDef.getDescription();
                    if (desc != "") {
                        output += `<span>&nbsp;</span>\n<span>${styleDef.getDescription()}</span>`;
                    }
                    return WuxSheetMain.Desc(output);
                },
                printStyleSkills = function (style) {
                    if (style.skills == "") {
                        return "None";
                    }
                    else {
                        let skillsOutput = "";
                        let skillSplit = style.skills.split(";");
                        for (let i = 0; i < skillSplit.length; i++) {
                            if (skillsOutput != "") {
                                skillsOutput += "; ";
                            }
                            let skillData = skillSplit[i].split(":");
                            if (skillData.length > 1 && skillData[1] == "group") {
                                skillsOutput += `Any ${skillData[0]}`;
                            }
                            else {
                                skillsOutput += `${skillData[0]}`;
                            }
                        }
                        return skillsOutput;
                    }
                },

                buildStyleTechniquesFlexTable = function (styleDef, style, partentStyleDef) {
                    let techFilterData = WuxTechs.Filter(new DatabaseFilterData("style", style.name));
                    let techStyles = [];
                    for (let i = 0; i < techFilterData.length; i++) {
                        techStyles.push(buildStyleTechniquesFlexTableEntry(styleDef, techFilterData[i], partentStyleDef));
                    }
                    if (techStyles.length == 0) {
                        return "";
                    }
                    return WuxSheetMain.MultiRowGroup(techStyles, WuxSheetMain.Table.FlexTable, 2);
                },
                buildStyleTechniquesFlexTableEntry = function (styleDef, technique, partentStyleDef) {
                    let contents = buildTechnique(styleDef, technique, partentStyleDef);
                    return `${WuxSheetMain.Table.FlexTableGroup(WuxSheetMain.SectionBlock(contents), " wuxMinWidth300")}`;
                },
                buildTechnique = function (styleDef, technique, partentStyleDef) {
                    let techDef = technique.createDefinition(WuxDef.Get("Technique"));
                    let infoButton = WuxSheetMain.Info.Button(techDef.getAttribute(WuxDef._info), `value="${technique.name}"`);
                    let interactHeader = `<span class="wuxHeader">${technique.name}</span>`;
                    let prerequisites = technique.getPrerequisites();
                    if (prerequisites != "") {
                        interactHeader = `<span>${interactHeader}<div class="wuxSubheader">[Prereq: ${prerequisites}]</div></span>`;
                    }
                    
                    if (styleDef.subGroup == "Style") {
                        return `<div class="wuxInteractiveBlock">
                        ${infoButton}
                        ${WuxSheetMain.InteractionElement.CheckboxBlockIcon(techDef.getAttribute(), interactHeader)}
                        </div>`;
                    }
                    
                    return WuxSheetMain.HiddenFieldToggle(partentStyleDef.getAttribute(WuxDef._learn),
                        `<div class="wuxInteractiveBlock">
                        ${infoButton}
                        ${WuxSheetMain.InteractionElement.CheckboxBlockIcon(techDef.getAttribute(), interactHeader)}
                        </div>`,
                    `<div class="wuxInteractiveBlock">${infoButton}
                            <div class="wuxInteractiveInnerBlock">
                                <div class="wuxInteractiveContent">${interactHeader}</div>
                            </div></div>`
                    );
                },
                
                getStyleTraits = function (style) {
                    let output = "";
                    let traits = WuxDef.GetValues(style.effects, ";");
                    for(let i = 0; i < traits.length; i++) {
                        output += printDefinitionTooltip(traits[i]);
                    }
                    if (output == "") {
                        return "None";
                    }
                    return output;
                },
                
                printDefinitionTooltip = function (definition) {
                    let subGroup = "";
                    if (definition.subGroup != "") {
                        subGroup = `<span class="wuxDescription"><em>${definition.subGroup}</em></span>`;
                    }
                    let description = "";
                    for (let j = 0; j < definition.descriptions.length; j++) {
                        description += `<span class="wuxDescription">${definition.descriptions[j]}</span>`;
                    }
                    return `<span class="wuxTooltip">
                        <span class="wuxTooltipText">${definition.getTitle()}</span>
                        <div class="wuxTooltipContent">
                            <div class="wuxHeader2">${definition.getTitle()}</div>
                            ${subGroup}
                            ${description}
                        </div>
                    </span>`;
                },

                buildTechniqueStyleGroupTab = function (contents, groupName, title) {
                    let styleDefinition = WuxDef.Get("StyleType");

                    return `${WuxSheetMain.CustomInput("hidden", styleDefinition.getAttribute(groupName, WuxDef._filter), "wuxFilterSegment-flag", ` value="0"`)}
					${WuxSheetMain.CollapsibleTab(styleDefinition.getAttribute(groupName, WuxDef._expand), title, WuxSheetMain.TabBlock(contents))}`;
                }

            return {
                Print: print
            };
        }())
    ;
    return {
        Print: print,
        PrintTest: printTest
    };
}());
