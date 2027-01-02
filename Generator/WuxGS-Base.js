// noinspection JSUnusedGlobalSymbols,HtmlUnknownAttribute,ES6ConvertVarToLetConst,JSUnresolvedReference,SpellCheckingInspection

var DisplayCoreCharacterSheet = DisplayCoreCharacterSheet || (function () {
    'use strict';

    var
        print = function (sheetsDb) {
            let output = "";
            output += printOverview(sheetsDb);
            output += printDetails(sheetsDb);
            output += printPost();
            // .wuxStyledPage scopes the restyle (WCSS-Base.css, "Styled pages"): the sidebar's
            // buttons and switches, plus the lighter inputs. Also on Advancement and Training.
            return WuxSheet.PageDisplay("Character", `<div class="wuxStyledPage">${output}</div>`);
        },

        printOverview = function () {
            return WuxSheet.CoreTabDisplay("Overview", MainContentData.PrintOverview());
        },

        // Character page cards (WCSS-Base.css, "Character page cards"): every tab flows its
        // cards into columns by the sheet's own width - three on a wide window, one on a
        // phone - in list order. A card's contents start with their own header.
        // size: undefined (one column), "Wide" or "Full" (both span the full width).
        // The card's first header becomes its title (wuxCharCardTitle); later headers in it
        // (Harmony, skill groups...) stay sub-headers.
        card = function (contents, size) {
            contents = contents.replace(`<div class="wuxHeader">`, `<div class="wuxHeader wuxCharCardTitle">`);
            return `<div class="wuxCharCard${size ? ` wuxCharCard${size}` : ""}">${contents}</div>`;
        },
        cards = function (cardList) {
            return `<div class="wuxCharCards">${cardList.join("")}</div>`;
        },
        // Fixed columns instead of a flow: each list is one column, kept together, so a card
        // never moves to another column as the sheet narrows. The columns wrap (two, then one
        // across); side by side they stop at a card's comfortable width, and one alone on its row
        // fills it.
        // wideColumns (optional): indexes of columns that take twice the share and no max width.
        cardColumns = function (columnList, wideColumns) {
            wideColumns = wideColumns || [];
            return `<div class="wuxCharColumns${wideColumns.length > 0 ? " wuxCharColumnsUncapped" : ""}">${columnList.map((column, index) =>
                `<div class="wuxCharColumn${wideColumns.includes(index) ? " wuxCharColumnWide" : ""}">${column.join("")}</div>`).join("")}</div>`;
        },

        printDetails = function () {
            return WuxSheet.CoreTabDisplay("Details", MainContentData.PrintDetails());
        },

        printPost = function () {
            return WuxSheet.CoreTabDisplay("Post", MainContentData.PrintPost());
        },

        MainContentData = MainContentData || (function () {
            'use strict';

            var

                printOverview = function () {
                    let contents = Overview.Build();
                    return WuxSheetMain.Build(contents);
                },
                Overview = Overview || (function () {
                    'use strict';

                    var
                        // Sheet tab: everything needed in play, as cards. Order is the
                        // reading order on a phone (one card per row).
                        build = function () {
                            let stats = new ExtendedCharacterStatisticsBuilder();
                            // Stat lists keep their own compact name/value rows
                            // (WCSS-Specialized.css, .wuxCharacterStatistics).
                            let statCard = (contents, size) =>
                                card(`<div class="wuxCharacterStatistics">${contents}</div>`, size);
                            // Character Data and Advancement share the first card, so they
                            // always sit at the top; Resources, Status and Harmony share the next.
                            // Class Data heads the second column, above Attributes.
                            return cardColumns([[
                                card(basics() + advancement()),
                                card(vitals() + conditions())
                            ], [
                                classData(),
                                card(attributeTiles()),
                                card(defenseTiles()),
                                card(derivedTiles())
                            ], [
                                // Knowledge is the last group of the Skills card. The groups sit in
                                // two columns when the card is wide enough (wuxCharSkillGroups, WCSS-Base.css).
                                statCard(`${WuxSheetMain.Header(WuxDef.GetTitle("Skill"))}<div class="wuxCharSkillGroups">${stats.printSkills()}${stats.printKnowledges()}</div>`)
                            ]]);
                        },

                        // Stat tiles (WCSS-Base.css, "Stat tiles"): the value large, its name
                        // below, as many to a row as fit. The whole tile opens the stat's
                        // More Info, like the name did in the old list.
                        statTile = function (definition, title, subtitle) {
                            let tileContents = `<span class="wuxStatTileNumber">${WuxSheetMain.EvaluatedSpan(definition.getAttribute(),
                                definition.getAttribute(WuxDef._evaluation))}</span>
                                <span class="wuxStatTileLabel">${title}</span>${subtitle ? `<span class="wuxStatTileSub">${subtitle}</span>` : ""}`;
                            return WuxSheetMain.Button(definition.getAttribute(WuxDef._moreinfo), tileContents, "wuxManualButton wuxStatTile");
                        },
                        statTiles = function (header, tiles) {
                            return WuxSheetMain.Header(header) + `<div class="wuxStatTiles">${tiles.join("")}</div>`;
                        },
                        // Potency as the sum of its two parts: a full-width tile, "2d6+4", over a
                        // tile each for Potency Dice and Edge. Edge is 0 and says why while the
                        // character is Injured (EdgeState, WAPI-Database.js).
                        potencyTiles = function () {
                            let diceDef = WuxDef.Get("PotencyDice");
                            let edgeDef = WuxDef.Get("Edge");
                            let part = (def, suffix) => `<span class="wuxStatTilePart" name="${def.getAttribute()}"></span>${suffix ? `<span class="wuxStatTilePart">${suffix}</span>` : ""}`;
                            let tile = (def, number, extraClass, sub) => WuxSheetMain.Button(def.getAttribute(WuxDef._moreinfo),
                                `<span class="wuxStatTileNumber">${number}</span>
                                <span class="wuxStatTileLabel">${def.getTitle()}</span>${sub || ""}`, `wuxManualButton wuxStatTile ${extraClass}`);
                            return `<div class="wuxStatTileGroupTitle">${WuxDef.GetTitle("Potency")}</div>
                                <input type="hidden" class="wuxEdgeInjured-flag" name="attr_${EdgeState.getInjuredVariable()}" value="0">
                                <div class="wuxStatTiles">${tile(WuxDef.Get("Potency"), `${part(diceDef, "d6+")}${part(edgeDef)}`, "wuxStatTileFull")}${
                                tile(diceDef, part(diceDef, "d6"), "wuxStatTileHalf")}${
                                tile(edgeDef, part(edgeDef), "wuxStatTileHalf", `<span class="wuxStatTileSub wuxStatTileInjured">${WuxDef.GetTitle("Stat_Injured")}</span>`)}</div>`;
                        },
                        // A titled run of tiles inside a card (Derived Stats' Survival...).
                        tileGroup = function (title, tiles) {
                            return `<div class="wuxStatTileGroupTitle">${title}</div>
                                <div class="wuxStatTiles">${tiles.join("")}</div>`;
                        },
                        // Physical attributes (and the defenses they lead) on the first row, mental on the second.
                        attributeTiles = function () {
                            let defs = ["Attr_BOD", "Attr_PRC", "Attr_QCK", "Attr_CNV", "Attr_RSN", "Attr_INT"].map(name => WuxDef.Get(name));
                            return statTiles(WuxDef.GetTitle("Attribute"), defs.map(def => statTile(def, def.getTitle(), def.abbreviation)));
                        },
                        // Each defense's attributes (from its formula, CR left out) as the subtitle.
                        defenseTiles = function () {
                            let defs = ["Def_Brace", "Def_Warding", "Def_Evasion", "Def_Resolve", "Def_Logic", "Def_Insight"].map(name => WuxDef.Get(name));
                            return statTiles(WuxDef.GetTitle("Defense"), defs.map(def => {
                                let abbreviations = def.formula.getDefinitions().filter(name => name != "CR")
                                    .map(name => WuxDef.Get(name).abbreviation);
                                return statTile(def, def.getTitle(), abbreviations.join("/"));
                            }));
                        },
                        // Derived Stats (was Conflict Stats): the values worked out from the rest of
                        // the build, in small titled groups.
                        derivedTiles = function () {
                            let subGroupDefs = subGroup => WuxDef.Filter([new DatabaseFilterData("subGroup", subGroup)]);
                            // HP and Will show their max (they're resources: the plain value is
                            // what's left in a fight). rated: with its rating (rateHealth,
                            // Worker-General.js), which HP and Will have.
                            let resourceTile = (def, rated) => WuxSheetMain.Button(def.getAttribute(WuxDef._moreinfo),
                                `<span class="wuxStatTileNumber">${rated
                                    ? WuxSheetMain.EvaluatedSpan(def.getAttribute(WuxDef._max), def.getAttribute(WuxDef._evaluation))
                                    : `<span name="${def.getAttribute(WuxDef._max)}"></span>`}</span>
                                <span class="wuxStatTileLabel">${def.getTitle()}</span>`, "wuxManualButton wuxStatTile");
                            // Vitality's max, only while it's 2 or more (wuxVitalityMax-flag,
                            // WCSS-Base.css): everyone else has 1, which says nothing.
                            let vitalityDef = WuxDef.Get("Cmb_Vitality");
                            let vitalityTile = `<input type="hidden" class="wuxVitalityMax-flag" name="${vitalityDef.getAttribute(WuxDef._max)}" value="0">${resourceTile(vitalityDef)}`;
                            let statTileOf = def => statTile(def, def.getTitle());
                            // Survival: how long you last, and what a heal is worth. Then what you
                            // deal, and what you start and move with. Recall is with Knowledge, in Skills.
                            return WuxSheetMain.Header(WuxDef.GetTitle("Title_DerivedStats"))
                                + tileGroup(WuxDef.GetTitle("Title_DerivedSurvival"),
                                    ["HP", "WILL"].map(name => resourceTile(WuxDef.Get(name), true)).concat([vitalityTile], subGroupDefs("CombatStat").map(statTileOf)))
                                + potencyTiles()
                                + tileGroup(WuxDef.GetTitle("Title_DerivedMovement"), subGroupDefs("QiStat").concat(subGroupDefs("MoveStat")).map(statTileOf));
                        },

                        basics = function () {
                            let contents = WuxSheetMain.Header(WuxDef.GetTitle("Page_OverviewCharacter"));
                            contents += WuxDefinition.BuildText(WuxDef.Get("FullName"),
                                WuxSheetMain.Span(WuxDef.GetAttribute("FullName")), true);
                            contents += WuxDefinition.BuildTextInput(WuxDef.Get("DisplayName"),
                                WuxDef.GetAttribute("DisplayName"), undefined, true);

                            // The affinity is in Class Data (its Spirit or Elemental Affinity row).

                            // .wuxCharBasics: Display Name fills the card.
                            return WuxSheetMain.Table.FlexTableGroup(`<div class="wuxCharBasics">${contents}</div>`);
                        },

                        // Class Data card: the job (a click opens the Change Job popup), and the spirit dropdown while the
                        // character is unaspected (their Spirit Affinity, AffinityAspect, is
                        // "0"; wuxCharSwapAspect-flag, WCSS-Footer.css), or their fixed
                        // Elemental Affinity once they have one. The same on the Character
                        // page and in the sidebar (buildStatSummaryStack); the two are never
                        // on screen together, so they share the spirit dropdown's open/closed field.
                        // showLevel: the sidebar's copy also sets the character's Level, in
                        // Character Creation only (levelRow).
                        classData = function (showLevel) {
                            return card(WuxSheetMain.Table.FlexTableGroup(`${WuxSheetMain.Header(WuxDef.GetTitle("Title_ClassData"))}<div class="wuxCharSwap">
                                ${showLevel ? levelRow() : ""}
                                ${swapRow(WuxDef.GetTitle("Job"), jobFace(), "wuxCharSwapJobRow")}
                                <input type="hidden" class="wuxCharSwapAspect-flag" name="${WuxDef.GetAttribute("AffinityAspect")}" value="0">
                                ${swapRow(WuxDef.GetTitle("Title_Spirit"), `<div class="wuxCharSwapSpiritList">${spiritPicks()}</div>`, "wuxCharSwapSpiritRow", "dropspirit")}
                                <input type="hidden" class="wuxCharSwapAspected-flag" name="${WuxDef.GetAttribute("AffinityAspect")}" value="0">
                                ${swapRow(WuxDef.GetTitle("Affinity"), affinityChip(), "wuxCharSwapAffinityRow")}
                            </div>`));
                        },

                        // The character's Level, set by hand while in Character Creation (the
                        // Builder page set) and nowhere else: editing it runs
                        // WuxWorkerAdvancement.SetLevel (listenerSetLevel), which updates CR,
                        // Training Points and the stats that follow them.
                        levelRow = function () {
                            let levelDef = WuxDef.Get("Level");
                            return WuxSheet.PageSetDisplay("Builder", swapRow("Level",
                                `<input type="number" class="wuxCharLevelInput" name="${levelDef.getAttribute()}" min="1" step="1" value="1">`,
                                "wuxCharSwapLevelRow"));
                        },

                        // An aspected character's fixed affinity (shown in place of the
                        // Spirit chips): one unclickable chip, its element's dot coloured by
                        // the Affinity value (wuxCharSwapAffinity-flag, WCSS-Footer.css).
                        affinityChip = function () {
                            let affinityAttr = WuxDef.GetAttribute("Affinity");
                            return `<input type="hidden" class="wuxCharSwapAffinity-flag" name="${affinityAttr}" value="0">
                                <span class="wuxCharSwapAffinityChip"><span class="wuxCharSwapDot"></span><span name="${affinityAttr}"></span></span>`;
                        },

                        // One swap row: its label, its chips below.
                        // rowClass (optional): names the row for its styles (WCSS-Footer.css).
                        // toggleSuffix (optional): makes it a dropdown, opened by a click on its
                        // face (a checkbox laid over it, Title_ClassData's
                        // dropspirit; the worker clears it once something is picked).
                        swapRow = function (label, chips, rowClass, toggleSuffix) {
                            let toggle = toggleSuffix ? `<input type="checkbox" class="wuxCharSwapToggle" name="${WuxDef.GetAttribute("Title_ClassData", toggleSuffix)}" value="on">` : "";
                            return `<div class="wuxCharSwapRow${rowClass ? ` ${rowClass}` : ""}">
                                    <div class="wuxCharSwapLabel">${label}</div>
                                    <div class="wuxCharSwapChips">${toggle}${chips}</div>
                                </div>`;
                        },

                        // The equipped job's name (its _learn slot is "on"), or that there is none.
                        // Clicking it opens the Change Job popup (WuxWorkerJobs.OpenJobSwap,
                        // printJobSwapOverlay).
                        jobFace = function () {
                            let names = WuxDef.Filter([new DatabaseFilterData("group", "Job")]).map(jobDef =>
                                `<input type="hidden" class="wuxJobSelection-flag" name="${jobDef.getAttribute(WuxDef._learn)}" value="0"><span class="wuxCharSwapJobName">${jobDef.getTitle()}</span>`).join("");
                            return WuxSheetMain.Button(WuxDef.GetAttribute("Popup_JobSwap", "_open"),
                                `${names}<span class="wuxCharSwapJobNone">No job equipped</span><span class="wuxCharSwapJobChange">Change</span>`, "wuxCharSwapChip wuxCharSwapJobOpen");
                        },

                        // The spirits: one button per affinity (Affinity's _pick<name>,
                        // WuxWorkerGeneral.PickSpirit), the current one picked out by the Affinity
                        // value (wuxCharSwapSpirit-flag, WCSS-Footer.css).
                        spiritPicks = function () {
                            let affinityDef = WuxDef.Get("Affinity");
                            let affinities = [WuxDef.Get("Unaspected")].concat(WuxDef.Filter([new DatabaseFilterData("group", "AffinityType")]));
                            return `<input type="hidden" class="wuxCharSwapSpirit-flag" name="${affinityDef.getAttribute()}" value="0">` +
                                affinities.map(def => {
                                    let name = def.getTitle().replace(/ Affinity$/, "");
                                    return `<span class="wuxCharSwapSpiritPick wuxCharSwapSpiritPick-${name}">${WuxSheetMain.Button(affinityDef.getAttribute(`_pick${name.toLowerCase()}`),
                                        `<span class="wuxCharSwapDot wuxCharSwapDot-${name}"></span>${name}`, "wuxCharSwapChip")}</span>`;
                                }).join("");
                        },

                        advancement = function () {
                            let contents = "";
                            let titleDefinition = WuxDef.Get("Title_Advancement");
                            contents += WuxDefinition.InfoHeader(titleDefinition);

                            let levelDefinition = WuxDef.Get("Level");
                            contents += WuxDefinition.BuildText(levelDefinition, WuxSheetMain.Span(levelDefinition.getAttribute()), true);

                            // CR sits with the character's level, between Level and Experience.
                            // 9 is the highest CR a level gives (WuxAdvancementWorkerBuild.getCharacterRank).
                            contents += WuxDefinition.BuildRankPath(WuxDef.Get("CR"), 9);

                            let xpDefinition = WuxDef.Get("XP");
                            let ppDefinition = WuxDef.Get("PP");
                            // Same compact fields as Resources, a little wider for the caption.
                            contents += `<div class="wuxCharResourceRow">
                                <div class="wuxCharResourceItem wuxCharResourceItemWide">${WuxDefinition.BuildResourceField(xpDefinition, xpDefinition.getAttribute(), xpDefinition.formula.getValue(), "to level")}</div>
                                <div class="wuxCharResourceItem wuxCharResourceItemWide">${WuxDefinition.BuildResourceField(ppDefinition, ppDefinition.getAttribute(), ppDefinition.formula.getValue(), "to TP")}</div>
                            </div>`;
                            contents += advanceButton(titleDefinition);

                            return WuxSheetMain.Table.FlexTableGroup(contents);
                        },

                        // The way into Advancement, last in the card. One button with three labels, picked
                        // by the flags before it ("Advancement button", WCSS-Footer.css): Level Up
                        // once there's enough XP for a level, Spend Training Points once a
                        // heroic character has enough PP for one, else Go to Advancement. Going in
                        // takes the levels and points (WuxWorkerAdvancement.GoToPageSet), which
                        // puts the flags (WuxConversionFlags) back to "0". Under the plain
                        // button, a quiet note while any kind of point is left to spend.
                        advanceButton = function (titleDefinition) {
                            let flag = (className, attribute) => `<input type="hidden" class="${className}" name="${attribute}" value="0">`;
                            let label = (state, text) => `<span class="wuxAdvanceLabel wuxAdvanceLabel${state}">${text}</span>`;
                            let pointFlags = ["Attribute", "Skill", "Job", "Technique", "Knowledge", "Perk", "Training"]
                                .map(name => flag("wuxAdvancePoints-flag", WuxDef.GetAttribute(name, WuxDef._error))).join("")
                                + flag("wuxAdvancePoints-flag", WuxDef.GetAttribute("Knowledge", "_langerror"));
                            return `${pointFlags}
                                ${flag("wuxAdvancePlayer-flag", WuxDef.GetAttribute("Title_IsPlayer"))}
                                ${flag("wuxAdvanceTraining-flag", WuxDef.GetAttribute("PP", "_convert"))}
                                ${flag("wuxAdvanceLevel-flag", WuxDef.GetAttribute("XP", "_convert"))}
                                <div class="wuxAdvance">
                                ${WuxSheetMain.Button(titleDefinition.getAttribute(),
                                    label("Go", `Go to ${titleDefinition.title}`) + label("Training", "Spend Training Points") + label("Level", "Level Up"),
                                    "wuxPageButton wuxPagePrimaryButton wuxAdvanceButton")}
                                <div class="wuxAdvanceNote">You have points left to spend</div>
                                </div>`;
                        },

                        vitals = function () {
                            let contents = "";
                            let titleDefinition = WuxDef.Get("Page_OverviewResources");
                            contents += WuxSheetMain.Header(`${titleDefinition.getTitle()}`);

                            // Potency and Vitality are with Derived Stats; CR is in the Advancement section.
                            contents += WuxDefinition.BuildSurgeAndWounds();

                            return WuxSheetMain.Table.FlexTableGroup(contents);
                        },

                        // Preset statuses that are bad to have: their lamp is red instead of jade.
                        harmfulStatuses = ["Stat_Exhausted"],

                        conditions = function () {
                            let contents = "";
                            contents += WuxSheetMain.Header(WuxDef.Get("Title_Harmony").getTitle());
                            contents += WuxDefinition.BuildHarmonyPath();

                            let presetStatusDefs = WuxDef.Filter([new DatabaseFilterData("group", "Status")]).filter(def => def.presetStatus);
                            if (presetStatusDefs.length > 0) {
                                let statusSectionDef = WuxDef.Get("Page_OverviewStatus");
                                contents += WuxSheetMain.Header(statusSectionDef.getTitle());
                                contents += presetStatusDefs.filter(def => def.hasRanks).map(def =>
                                    WuxDefinition.BuildNumberLabelInput(def, def.getAttribute(), def.shortDescription)).join("");
                                contents += WuxDefinition.BuildLampTiles(presetStatusDefs.filter(def => !def.hasRanks),
                                    def => harmfulStatuses.includes(def.name) ? "wuxLampTileHarm" : "wuxLampTileGood");
                            }

                            return WuxSheetMain.Table.FlexTableGroup(contents);
                        },

                        // The Attributes page's Stat Summary (WuxGS-Advancement.js): the Sheet
                        // tab's Class Data, Defenses and Derived Stats cards. The attribute
                        // tiles are left out: that page sets the attributes just above.
                        buildStatSummary = function () {
                            return cardColumns([[classData()], [card(defenseTiles())], [card(derivedTiles())]]);
                        },

                        // The same cards stacked in one column, for the sidebar
                        // (WuxSheetSidebar.BuildAll, WuxGS-MainSheet.js), with the attributes
                        // to set on any page.
                        buildStatSummaryStack = function () {
                            let attributes = `${WuxSheetMain.Header(WuxDef.GetTitle("Page_Attributes"))}${DisplayAdvancementSheet.AttributeTiles()}`;
                            return `<div class="wuxStyledPage wuxSidebarStatSummary">${classData(true)}${card(attributes)}${card(defenseTiles())}${card(derivedTiles())}</div>`;
                        }

                    return {
                        Build: build,
                        BuildStatSummary: buildStatSummary,
                        BuildStatSummaryStack: buildStatSummaryStack
                    }
                }()),

                printDetails = function () {
                    let contents = Details.Build();
                    return WuxSheetMain.Build(contents);
                },
                Details = Details || (function () {
                    'use strict';

                    var
                        build = function () {

                            // Profile tab: who the character is, in the Sheet tab's fixed columns.
                            // The Background Generator stays on the Origin page only.
                            return cardColumns([
                                [card(identity())],
                                [card(WuxSheetMain.Table.FlexTableGroup(WuxCharacterSheetBuilders.BuildInfluences())), card(description())],
                                [card(backstory())]
                            ]);
                        },

                        // Fields that wrap as many to a row as fit (WCSS-Base.css, .wuxCharField).
                        fieldRow = function (fields) {
                            return `<div class="wuxCharFieldRow">${fields.map(field => `<div class="wuxCharField">${field}</div>`).join("")}</div>`;
                        },
                        textField = function (name) {
                            return WuxDefinition.BuildTextInput(WuxDef.Get(name), WuxDef.GetAttribute(name), undefined, true);
                        },
                        selectField = function (name, attributeName, group, showEmpty) {
                            let options = Array.isArray(group) ? group : WuxDef.Filter([new DatabaseFilterData("group", group)]);
                            return WuxDefinition.BuildSelect(WuxDef.Get(name), WuxDef.GetAttribute(attributeName), options, showEmpty, true);
                        },

                        identity = function () {
                            let creationDef = WuxDef.Get("Title_CharacterCreation");
                            let contents = WuxSheetMain.Header(WuxDef.GetTitle("Title_Background"));
                            // Back into character creation: asks first (printCreationConfirmOverlay),
                            // whose Continue runs WuxWorkerCharacterCreation.GoToPageSet.
                            contents += WuxSheetMain.MultiRow(WuxSheetMain.Button(creationDef.getAttribute("confirm"),
                                `Go to ${creationDef.title}`, "wuxPageButton wuxPagePrimaryButton wuxCharCreationButton"));
                            contents += fieldRow([textField("SheetName"), textField("FullName")]);
                            contents += fieldRow([textField("Title"), textField("HomeRegion")]);
                            contents += fieldRow([textField("Age"), selectField("Gender", "Gender", "GenderType", true)]);
                            contents += fieldRow([selectField("Ancestry", "Ancestry", "AncestryType"),
                                selectField("Affinity", "AffinityAspect",
                                    [WuxDef.Get("Unaspected")].concat(WuxDef.Filter([new DatabaseFilterData("group", "AffinityType")])), false)]);
                            // Ethnicity only shows for Human ancestry, as on the Origin page, on its
                            // own row so it leaves no gap when hidden.
                            contents += `<input type="hidden" class="wuxAncestrySelection-flag" name="${WuxDef.GetAttribute("Ancestry")}" value="0">
                                <div class="wuxAncestrySelection-Human">${fieldRow([selectField("Ethnicity", "Ethnicity", "RaceType", true)])}</div>`;
                            return WuxSheetMain.Table.FlexTableGroup(contents);
                        },
                        description = function () {
                            let definition = WuxDef.Get("QuickDescription");
                            return WuxSheetMain.Table.FlexTableGroup(WuxSheetMain.Header(definition.getTitle())
                                + WuxSheetMain.Textarea(definition.getAttribute(), "wuxInput wuxCharTextarea wuxHeight60", ""));
                        },
                        backstory = function () {
                            let definition = WuxDef.Get("Backstory");
                            return WuxSheetMain.Table.FlexTableGroup(WuxSheetMain.Header(definition.getTitle())
                                + WuxSheetMain.Textarea(definition.getAttribute(), "wuxInput wuxCharTextarea wuxCharBackstory", ""));
                        }

                    return {
                        Build: build
                    }
                }()),

                printPost = function () {
                    let contents = Post.Build();
                    return WuxSheetMain.Build(contents);
                },
                Post = Post || (function () {
                    'use strict';

                    var
                        build = function () {
                            // Notes tab, in the Sheet tab's columns: notebooks and outfits on the
                            // left, the open notebook's pages in a wide column beside them.
                            let notebookCount = parseInt(WuxDef.Get("Note_NotebookCount").formula.getValue());
                            return cardColumns([
                                [card(notebookList(notebookCount)), card(new ChatDisplayBuilder().outfitCollection())],
                                [card(notebookPages(notebookCount))]
                            ], [1]);
                        },

                        notebookList = function (notebookCount) {
                            let nameDef = WuxDef.Get("Note_NotebookName");
                            let openDef = WuxDef.Get("Note_NotebookOpen");
                            let contents = WuxSheetMain.Header(WuxDef.Get("Notebooks").getTitle());
                            for (let i = 0; i < notebookCount; i++) {
                                // An orange marker beside whichever notebook Note_OpenNotebook names.
                                contents += `<div class="wuxNotebookRow">
                                    <div class="wuxNotebookOpenSlot">${WuxSheetMain.HiddenUniqueIndexField(WuxDef.GetAttribute("Note_OpenNotebook"), i,
                                        `<span class="wuxNotebookOpenMarker">&#9654;</span>`)}</div>
                                    ${WuxSheetMain.CustomInput("text", nameDef.getAttribute(i), "wuxInput", ` placeholder="Notebook ${i + 1}"`)}
                                    ${WuxSheetMain.Button(openDef.getAttribute(i), openDef.getTitle(), "wuxSmallButton wuxPageButton")}
                                </div>`;
                            }
                            return WuxSheetMain.Table.FlexTableGroup(contents);
                        },

                        // One block per notebook; only the open one (Note_OpenNotebook) shows.
                        notebookPages = function (notebookCount) {
                            let repeatingDef = WuxDef.Get("NotebookPages");
                            let contents = "";
                            for (let i = 0; i < notebookCount; i++) {
                                contents += WuxSheetMain.HiddenUniqueIndexField(WuxDef.GetAttribute("Note_OpenNotebook"), i,
                                    // Each notebook's header is the card title (card() styles only the first).
                                    `${WuxSheetMain.Header(WuxSheetMain.Span(WuxDef.GetAttribute("Note_NotebookName", i)) + "<span> Pages</span>")
                                        .replace(`<div class="wuxHeader">`, `<div class="wuxHeader wuxCharCardTitle">`)}
                                ${notebookPageRepeater(repeatingDef.getVariable(i), i)}`);
                            }
                            return WuxSheetMain.Table.FlexTableGroup(contents);
                        },
                        // Clear Pages asks first: it opens a confirm row (CSS only, on its own
                        // checkbox); Cancel is a second checkbox of the same attribute, so it
                        // unticks it. Clear runs WuxWorkerChat.ClearNotebook.
                        // The pages repeater with its toolbar. Roll20 adds the page list and its own
                        // add/modify controls after the fieldset; WCSS-Base.css (.wuxNotebookPages)
                        // labels those Add Page and Rearrange (Roll20's drag-to-reorder mode) and
                        // orders the toolbar, Clear Pages and its confirm row above the pages.
                        notebookPageRepeater = function (repeaterName, index) {
                            return `<div class="wuxNotebookPages">
                                <fieldset class="${repeaterName}">
                                    ${addRepeaterContentsNotebookPages()}
                                </fieldset>
                                ${clearPages(index)}
                            </div>`;
                        },
                        clearPages = function (index) {
                            let clearDef = WuxDef.Get("Note_NotebookClear");
                            let confirmDef = WuxDef.Get("Note_NotebookClearConfirm");
                            return `<div class="wuxNotebookClearRow">
                                ${WuxSheetMain.Button(clearDef.getAttribute(index), clearDef.getTitle(), "wuxSmallButton wuxPageButton wuxNotebookClear")}
                            </div>
                            ${WuxSheetMain.HiddenField(clearDef.getAttribute(index), `<div class="wuxNotebookClearConfirm">
                                <span class="wuxNotebookClearWarning">Delete every page in this notebook? This can't be undone.</span>
                                ${WuxSheetMain.Button(confirmDef.getAttribute(index), confirmDef.getTitle(), "wuxSmallButton wuxPageButton wuxNotebookClear")}
                                ${WuxSheetMain.Button(clearDef.getAttribute(index), "Cancel", "wuxSmallButton wuxPageButton")}
                            </div>`)}`;
                        },
                        addRepeaterContentsNotebookPages = function () {
                            return `<div class="wuxNotebookPage">${addNotebookPageHeader()}${addNotebookPageContents()}</div>`;
                        },
                        // Type, then the template data and Post/Del pushed to the right. Post is hidden
                        // for Notes pages (page type "0"): a hidden copy of the type select's attribute
                        // is the HiddenField flag.
                        addNotebookPageHeader = function () {
                            let deleteDef = WuxDef.Get("Note_PageDelete");
                            let templateDataDef = WuxDef.Get("Note_PageTemplateData");

                            return `<div class="wuxNotebookPageHeader">
                                ${WuxSheetMain.Select(
                                    WuxDef.GetAttribute("Note_PageType"),
                                    WuxDef.Filter([new DatabaseFilterData("group", "PostType")]),
                                    false,
                                    "wuxInput wuxNotebookPageType")}
                                ${WuxSheetMain.CustomInput(
                                    "text",
                                    templateDataDef.getAttribute(),
                                    "wuxInput wuxNotebookPageTemplate",
                                    `onfocus="this.select();" placeholder="${templateDataDef.getTitle()}"`)}
                                ${WuxSheetMain.HiddenField(WuxDef.GetAttribute("Note_PageType"), addPostButton())}
                                ${WuxSheetMain.Button(deleteDef.getAttribute(), deleteDef.getTitle(), "wuxSmallButton wuxNotebookButton wuxPageButton wuxNotebookPageDelete")}
                            </div>`;
                        },

                        addPostButton = function () {
                            let postDef = WuxDef.Get("Note_PagePost");
                            let templateDataDef = WuxDef.Get("Note_PageTemplateData");
                            return `<button class="wuxSmallButton wuxNotebookButton wuxPageButton wuxNotebookPagePost" type="roll" value="@{${templateDataDef.getVariable()}}">
                                <span>${postDef.getTitle()}</span>
                            </button>`;
                        },

                        addNotebookPageContents = function () {
                            let contents = "";

                            contents += WuxSheet.NotePageDisplayInput();
                            contents += WuxSheet.LocalDisplay("0", addNotebookPageBasic());
                            contents += WuxSheet.LocalDisplay("Character", addNotebookPageCharacter());
                            contents += WuxSheet.LocalDisplay("Location", addNotebookPageLocation());
                            contents += WuxSheet.LocalDisplay("Chapter", addNotebookPageChapter());
                            return contents;
                        },

                        // Inputs that share a row, wrapping below 100px each (.wuxNotebookPageFields).
                        pageFields = function (fields) {
                            return `<div class="wuxNotebookPageFields">${fields.join("")}</div>`;
                        },
                        pageInput = function (definition, type) {
                            return WuxSheetMain.CustomInput(type || "text", definition.getAttribute(), "wuxInput",
                                `placeholder="${definition.getTitle()}"`);
                        },
                        pageContents = function () {
                            let contentsDef = WuxDef.Get("Note_PageContents");
                            return WuxSheetMain.Textarea(contentsDef.getAttribute(), "wuxInput wuxNotebookPageText", contentsDef.getTitle());
                        },

                        addNotebookPageBasic = function () {
                            return pageContents();
                        },

                        addNotebookPageCharacter = function () {
                            let charNameDef = WuxDef.Get("Note_PageCharName");
                            let charEmoteDef = WuxDef.Get("Note_PageCharEmote");
                            let charURLDef = WuxDef.Get("Note_PageCharURL");
                            let charLanguageDef = WuxDef.Get("Note_PageCharLanguage");
                            let languageFilters = WuxDef.Filter([new DatabaseFilterData("group", "Language")]);
                            for (let i = 0; i < languageFilters.length; i++) {
                                languageFilters[i].variable = languageFilters[i].title;
                            }

                            return pageFields([pageInput(charNameDef), pageInput(charEmoteDef), pageInput(charURLDef),
                                    WuxSheetMain.Select(charLanguageDef.getAttribute(), languageFilters, false, "wuxInput")])
                                + pageContents();
                        },

                        addNotebookPageLocation = function () {
                            let locationDef = WuxDef.Get("Note_PageLocation");
                            let areaDef = WuxDef.Get("Note_PageArea");
                            let dateDef = WuxDef.Get("Note_PageDate");
                            let timeDef = WuxDef.Get("Note_PageTime");
                            let timeFilters = WuxDef.Filter([new DatabaseFilterData("group", "TimeType")]);

                            return pageFields([pageInput(locationDef), pageInput(areaDef)])
                                + pageFields([pageInput(dateDef), WuxSheetMain.Select(timeDef.getAttribute(), timeFilters, false, "wuxInput")]);
                        },

                        addNotebookPageChapter = function () {
                            let questNameDef = WuxDef.Get("Note_PageQuestName");
                            let chapterDef = WuxDef.Get("Note_PageChapter");
                            let partDef = WuxDef.Get("Note_PagePart");

                            return pageFields([pageInput(questNameDef)])
                                + pageFields([pageInput(chapterDef, "number"), pageInput(partDef, "number")]);
                        },

                        buildRepeater = function (repeaterName, repeaterData, classes) {
                            return `<div${classes != undefined ? ` class="${classes}"` : ""}>
                                <fieldset class="${repeaterName}">
                                    ${repeaterData}
                                </fieldset>
                            </div>`;
                        }


                    return {
                        Build: build
                    }
                }())

            return {
                PrintOverview: printOverview,
                PrintStatSummary: () => Overview.BuildStatSummary(),
                PrintStatSummaryStack: () => Overview.BuildStatSummaryStack(),
                PrintDetails: printDetails,
                PrintPost: printPost
            }
        }());

    return {
        Print: print,
        PrintStatSummary: () => MainContentData.PrintStatSummary(),
        PrintStatSummaryStack: () => MainContentData.PrintStatSummaryStack(),
        Card: card,
        CardColumns: cardColumns
    };
}());

// The Gear page's shop catalogs. Each section has one Open Catalog button (it opens
// its first category) and the catalog popup shows that section's categories as tabs
// (InspectionPopup.printCatalogTabs). A tab is the same button the old per-category
// Search buttons used, so the existing listeners (WuxGS-Backend.js) open it. The
// worker side of this list is InspectPopupAttributeHandler.setCatalogTabs
// (Worker-InspectPopup.js): keep the two in step.
var WuxGearCatalogs = WuxGearCatalogs || (function () {
    'use strict';

    const sections = [
        // Most groups have one tab for all of their categories (WuxGearSets.GetGroupTab).
        { name: "Equipment", groups: ["EquipmentType", "ConsuType"] },
        { name: "Gear", groups: ["GearType", "GoodsType", "FoodType", "IngType"] }
    ];

    const getSection = function (name) {
        return sections.find(section => section.name === name);
    };
    const getTypes = function (section) {
        let types = [];
        section.groups.forEach(group => {
            types = types.concat(WuxDef.Filter([new DatabaseFilterData("group", group)]));
        });
        return types;
    };

    // A section's tabs in order: {title, flag (its lit attribute), types}.
    const getTabs = function (section) {
        return section.groups.flatMap(group => {
            let types = getTypes({groups: [group]});
            let groupTab = WuxGearSets.GetGroupTab(group);
            return groupTab != undefined
                ? [{title: groupTab.title, flag: WuxDef.GetAttribute("Popup_InspectSelectType", `Tab${groupTab.key}`), types: types}]
                : types.map(type => ({title: type.getTitle(), flag: type.getAttribute(WuxDef._max), types: [type]}));
        });
    };

    return {
        Sections: sections,
        GetSection: getSection,
        GetTypes: getTypes,
        GetTabs: getTabs
    };
}());

var DisplayGearSheet = DisplayGearSheet || (function () {
    'use strict';

    var
        // Styled like the Character page (.wuxStyledPage, WCSS-Base.css "Styled pages"):
        // cards in fixed columns (DisplayCoreCharacterSheet.CardColumns).
        print = function () {
            return WuxSheet.PageDisplay("Gear", `<div class="wuxStyledPage">${MainContentData.Print()}</div>`);
        },

        MainContentData = MainContentData || (function () {
            'use strict';

            var
                // One column of cards, each with its Open Catalog button in its header
                // (cardHeader): Equipment and Consumables (the equipment list on the left,
                // the belt and the stored consumables on the right, stacked when the sheet
                // is too narrow for both), then Gear and Food, with the Cooking
                // Event beside its list while a recipe is being cooked (cookingEvents), or
                // under it on a narrow sheet, then Crafting. Jin is in the sidebar's Currency
                // section (WuxSheetSidebar).
                print = function () {
                    let card = DisplayCoreCharacterSheet.Card;
                    let header = WuxSheetMain.Header;
                    let equipment = card(`${cardHeader("Title_EquipmentAndConsumables", "Equipment")}
                        <div class="wuxGearCardLayout">
                            <div class="wuxGearCardHalf">${header(WuxDef.GetTitle("Equipment"))}${ownedEquipment()}</div>
                            <div class="wuxGearCardHalf">
                                <div class="wuxGearSection">${consumableBelt()}</div>
                                <div class="wuxGearSection">${ownedConsumables()}</div>
                            </div>
                        </div>`);
                    let gear = card(`${cardHeader("Title_GearAndFood", "Gear")}
                        <div class="wuxGearCardLayout">
                            <div class="wuxGearCardMain">${storedGear()}</div>
                            <input type="hidden" class="wuxCookColumn-flag" name="${WuxDef.GetAttribute("Gear_ActiveRecipe")}" value="0">
                            <div class="wuxGearCardCooking">${cookingEvents()}</div>
                        </div>`);
                    let crafting = card(`${craftingHeader()}
                        ${craftingProjects()}`);
                    // Give, Sell and Delete Mode: each item's header shows only that button in place of its
                    // other controls (WCSS-Footer.css). Their buttons are in the filters' card
                    // (modeButtons); the footer bar leaves them (buildModeFooter,
                    // WuxGS-MainSheet.js), and so does another page.
                    let modeFlags = ["Give", "Sell", "Delete"].map(name =>
                        WuxSheetMain.CustomInput("hidden", WuxDef.GetAttribute(`Gear_${name}Mode`), `wux${name}Mode-flag`, ` value="0"`)).join("");
                    // The stylesheet hides the cards the chosen filter leaves out (wuxGearFilter-flag).
                    let group = (name, contents) => `<div class="wuxGearGroup wuxGearGroup${name}">${contents}</div>`;
                    return WuxSheetMain.Build(`${card(filterButtons())}
                        ${WuxSheetMain.CustomInput("hidden", WuxDef.GetAttribute("Gear_Filter"), "wuxGearFilter-flag", ` value="All"`)}
                        ${modeFlags}<div class="wuxGearPage">${group("Equipment", equipment)}${group("Gear", gear)}${group("Crafting", crafting)}</div>`);
                },

                // Which cards show: a radio group that only the stylesheet reads, like the Actions
                // page's filters (buildFilterButtons) and with their look.
                filterButtons = function () {
                    let filterDef = WuxDef.Get("Gear_Filter");
                    let filters = [
                        {value: "All", title: "All"},
                        {value: "Equipment", title: WuxDef.GetTitle("Equipment")},
                        {value: "Gear", title: WuxDef.GetTitle("Title_GearAndFood")},
                        {value: "Crafting", title: WuxDef.GetTitle("Gear_Crafting")}
                    ];
                    let buttons = filters.map(filter => WuxSheetMain.Table.FlexTableGroup(
                        `<div class="wuxTechFilterPresetButton">
                            ${WuxSheetMain.CustomInput("radio", filterDef.getAttribute(), "", ` value="${filter.value}"${filter.value === "All" ? " checked" : ""}`)}<span>${filter.title}</span>
                        </div>`)).join("");
                    return `${WuxSheetMain.Header(`<span class="wuxGearCardTitle"><span class="wuxGearCardName">${filterDef.getTitle("")}</span>${modeButtons()}</span>`)}
                        <div class="wuxActionsFilters wuxGearFilters"><div class="wuxActionsFilterRow">${WuxSheetMain.Table.FlexTable(buttons)}</div></div>`;
                },

                // Turns Give, Sell or Delete Mode on, in the filter card's title row. While one is,
                // only the button that leaves it is here, so only one is ever on.
                modeButtons = function () {
                    let names = ["Give", "Sell", "Delete"];
                    let modeDefs = names.map(name => WuxDef.Get(`Gear_${name}Mode`));
                    let flags = names.map((name, i) =>
                        WuxSheetMain.CustomInput("hidden", modeDefs[i].getAttribute(), `wux${name}Mode-flag`, ` value="0"`)).join("");
                    let buttons = names.map(function (name, i) {
                        let button = (title, className) => WuxSheetMain.Button(modeDefs[i].getAttribute(), title, `wuxPageButton ${className}`);
                        return `<div class="wuxGearModeEnter" title="${modeDefs[i].getDescription()}">${button(modeDefs[i].getTitle(""), "wuxGearModeButton")}</div>
                            <div class="wuxGearModeLeave wuxGearModeLeave${name}">${button(`Leave ${modeDefs[i].getTitle("")}`, "wuxGearModeLeaveButton")}</div>`;
                    }).join("");
                    return `<div class="wuxGearModes">${flags}${buttons}</div>`;
                },

                // A card's title, with the button that opens its catalog at the right. The
                // catalog opens on the section's first category; the others are tabs in the
                // popup (WuxGearCatalogs).
                cardHeader = function (titleName, sectionName) {
                    let firstType = WuxGearCatalogs.GetTypes(WuxGearCatalogs.GetSection(sectionName))[0];
                    return cardHeaderRow(titleName, firstType.getAttribute(), WuxDef.GetTitle("Title_OpenCatalog"));
                },

                // A card's title with one gold button at the right.
                cardHeaderRow = function (titleName, buttonAttribute, buttonTitle) {
                    let button = WuxSheetMain.Button(buttonAttribute, buttonTitle, "wuxPageButton wuxGearCatalogButton");
                    return WuxSheetMain.Header(`<span class="wuxGearCardTitle"><span class="wuxGearCardName">${WuxDef.GetTitle(titleName)}</span>${button}</span>`);
                },

                // The Crafting card's title, with New Project where the other cards have Open
                // Catalog. It opens the item popup in its crafting mode
                // (WuxWorkerInspectPopup.OpenCrafting).
                craftingHeader = function () {
                    let newProjectDef = WuxDef.Get("Gear_NewProject");
                    return cardHeaderRow("Gear_Crafting", newProjectDef.getAttribute(), newProjectDef.getTitle());
                },

                // What this character is making, a row per project (Gear_Project, written by
                // WuxCrafting.MakeProject when it starts): its name and progress, a step for
                // each success it needs, its check, and the parts it took. Craft Check rolls in
                // the API (!craftcheck, WAPI-Adventure.js). The last success puts the item in its
                // Gear list and removes the project, or starts a drink's wait, whose long rests
                // are marked off one by one (!craftwait). A meal has one check, and is handed out
                // in the chat. Collect is for a finished project that
                // is still here. With no rows, a line says so (WCSS-Footer.css).
                craftingProjects = function () {
                    let projectDef = WuxDef.Get("Gear_Project");
                    let deleteDef = WuxDef.Get("Gear_Delete");
                    let field = (fieldClass, suffix) => `<span class="${fieldClass}" name="${projectDef.getAttribute(suffix)}"></span>`;
                    let steps = "";
                    for (let i = 1; i <= WuxCrafting.GetMaxSteps(); i++) {
                        steps += `<input type="hidden" class="wuxProjectStep-flag" name="${projectDef.getAttribute(`step${i}`)}" value="0"><div class="wuxProjectStep"></div>`;
                    }
                    // What the roll buttons below send: Roll20 only reads @{...} from the row when
                    // the row has a field for it, and from the character otherwise.
                    let sent = ["id", "waited"].map(suffix => `<input type="hidden" name="${projectDef.getAttribute(suffix)}" value="0">`).join("");
                    let row = `<div class="wuxProject">
                        ${sent}
                        <div class="wuxProjectRow">${field("wuxProjectName", "")}${field("wuxProjectProgress", "progress")}</div>
                        <div class="wuxProjectTrack">${steps}</div>
                        <div class="wuxProjectRow">
                            <div class="wuxProjectFacts">
                                <div>${field("wuxProjectCheck", "check")}</div>
                                <div>Made from ${field("wuxProjectParts", "parts")}</div>
                            </div>
                            ${WuxSheetMain.Button(deleteDef.getAttribute(), deleteDef.getTitle(""), "wuxProjectDelete")}
                            <input type="hidden" class="wuxProjectState-flag" name="${projectDef.getAttribute("state")}" value="0">
                            <button class="wuxProjectCraft" type="roll" value="!craftcheck @{character_id}|||@{${projectDef.getVariable("id")}}">${field("wuxProjectAction", "action")}</button>
                            <button class="wuxProjectCraft wuxProjectWait" type="roll" value="!craftwait @{character_id}|||@{${projectDef.getVariable("id")}}|||@{${projectDef.getVariable("waited")}}">Mark Long Rest</button>
                            ${WuxSheetMain.Button(projectDef.getAttribute("collect"), "Collect", "wuxProjectCollect")}
                        </div>
                    </div>`;
                    return `<div class="wuxProjectList">${buildRepeater(WuxDef.GetVariable("RepeatingCrafting"), row)}</div>
                        ${noneRow("Nothing being made.")}`;
                },

                // An item list's empty state.
                noneRow = function (text) {
                    return `<div class="wuxGearNone">${text || "None"}</div>`;
                },

                // Slot meter with Unequip All at its right (shown while anything is equipped).
                slotRow = function (slotDisplay, unequipAllButton) {
                    return `<div class="wuxGearSlotRow">${slotDisplay}${unequipAllButton}</div>`;
                },

                ownedConsumables = function () {
                    let repeatingDef = WuxDef.Get("RepeatingConsumables");
                    let eqipmentIsVisibleAttr = WuxDef.GetAttribute("Gear_ConsumableIsVisible");
                    let repeaterContent = gearList(repeatingDef.getVariable(), addRepeaterContentsConsumables());

                    return `${WuxSheetMain.Header(`${repeatingDef.getTitle()}`)}
                        <div class="wuxGearListWrap">${WuxSheetMain.HiddenFieldToggle(eqipmentIsVisibleAttr, repeaterContent, noneRow())}</div>`;
                },

                // A stored consumable: Buy (opens the buy popup, printBuyItemOverlay) and
                // + Belt in the header (+ Belt moves one unit from storage into a free belt
                // slot), Delete in the card.
                addRepeaterContentsConsumables = function () {
                    let addToBeltDef = WuxDef.Get("Gear_AddToBelt");
                    let headActions = `${buyPopupButton("wuxGearHeadButton wuxGearHeadBuy")}
                        ${WuxSheetMain.Button(WuxDef.GetAttribute("Gear_Equip"), addToBeltDef.getTitle(), "wuxRepeatingTechActionButton wuxGearHeadButton wuxGearHeadBelt")}`;

                    return WuxSheetMain.HiddenField(getGearAttribute("ItemIsVisible"),
                        itemRow(headActions + giveButton("Consumables", true) + sellButton("Consumables", true), giveButton("Consumables") + sellButton("Consumables") + deleteButton(), "belt"));
                },

                // The belt: one tile per consumable slot, each holding one equipped unit
                // (WuxWorkerGear's writeBeltState fills Gear_BeltSlot<i>): its name, Use
                // (posts the item's technique - the roll text is in Gear_BeltUse<i>) and
                // a x that puts it back in storage. Free slots show Empty; slots the
                // character doesn't have are hidden. Slot count and Unequip All above. In Delete
                // Mode a tile has Delete instead, which doesn't put the unit back.
                consumableBelt = function () {
                    let unequipAllDef = WuxDef.Get("Gear_UnequipAll");
                    let removeDef = WuxDef.Get("Gear_BeltRemove");
                    let deleteDef = WuxDef.Get("Gear_Delete");
                    let useDef = WuxDef.Get("Gear_BeltUse");
                    let slotDisplay = WuxSheetMain.SlotDisplay("Slots", "attr_gear-consumableslotstate", WuxDef.GetAttribute("Gear_ConsumableSlot"), WuxDef.GetAttribute("ConsumableSlots"));
                    let unequipAll = WuxSheetMain.HiddenField(WuxDef.GetAttribute("Gear_ConsumableSlot"),
                        WuxSheetMain.Button(unequipAllDef.getAttribute("consumable"), unequipAllDef.getTitle(), "wuxPageButton wuxGearListTool"));

                    let tiles = "";
                    for (let i = 1; i <= 10; i++) {
                        tiles += `<input type="hidden" class="wuxBeltTile-flag" name="${WuxDef.GetAttribute("Gear_BeltSlot", `${i}${WuxDef._max}`)}" value="0">
                        <div class="wuxBeltTile">
                            <div class="wuxBeltFull">
                                <div class="wuxBeltRemove" title="${removeDef.getTitle()}"><input type="checkbox" class="wuxBeltRemoveBox" name="${removeDef.getAttribute(`${i}`)}"><span>&times;</span></div>
                                <span class="wuxBeltName" name="${WuxDef.GetAttribute("Gear_BeltSlot", `${i}`)}"></span>
                                <button class="wuxBeltUse" type="roll" value="@{${WuxDef.GetVariable("Gear_BeltUse", `${i}`)}}"><span>${useDef.getTitle()}</span></button>
                                <div class="wuxBeltDelete"><input type="checkbox" class="wuxBeltRemoveBox" name="${deleteDef.getAttribute(`belt${i}`)}"><span>${deleteDef.getTitle("")}</span></div>
                            </div>
                            <div class="wuxBeltEmpty">Empty</div>
                        </div>`;
                    }

                    return `${WuxSheetMain.Header("Consumables Belt")}
                        <div class="wuxGearSlotRow">${slotDisplay}<div class="wuxGearListTools">${unequipAll}</div></div>
                        <div class="wuxBelt">${tiles}</div>
                        <input type="hidden" class="wuxBeltWarning-flag" name="${WuxDef.GetAttribute("Gear_BeltWarning")}" value="0">
                        <div class="wuxBeltWarning"><span class="wuxBeltWarningIcon">!</span><span name="${WuxDef.GetAttribute("Gear_BeltWarning")}"></span></div>`;
                },

                // Gear and food in one card, each with what is used in one list and what things
                // are made from in another (kindList).
                storedGear = function () {
                    let cookDef = WuxDef.Get("Gear_Cook");

                    let gearDef = WuxDef.Get("Gear");
                    let itemNameVar = gearDef.getVariable(`-${WuxDef.GetVariable("ItemName")}`);
                    let itemCountVar = gearDef.getVariable(`-${WuxDef.GetVariable("ItemCount")}`);
                    let cookButtonValue = `!addingredient @{${itemNameVar}}|||@{${itemCountVar}}|||@{character_name}`;
                    let cookButton = `<button class="wuxRepeatingTechActionButton wuxActUse wuxGearHeadButton wuxGearHeadCook" type="roll" value="${cookButtonValue}"><span>${cookDef.getTitle("")}</span></button>`;
                    let buyButton = buyPopupButton("wuxGearHeadButton wuxGearHeadBuy");
                    let headButtons = list => buyButton + giveButton(list, true) + sellButton(list, true);
                    let moreButtons = list => giveButton(list) + sellButton(list) + deleteButton();
                    let gearRow = itemRow(headButtons("Gear"), moreButtons("Gear"));

                    // An ingredient's header shows Cook during a cooking event and Buy otherwise
                    // (WCSS-Footer.css, wuxCookActive-flag), so its card has a Buy for then. The
                    // flag sits outside the list: inside it, Roll20 would read the row's own
                    // copy of the field.
                    let cookingFlag = `<input type="hidden" class="wuxCookActive-flag" name="${WuxDef.GetAttribute("Gear_ActiveRecipe")}" value="0">`;
                    let section = (title, list) => `<div class="wuxGearSection">${WuxSheetMain.Header(title)}
                            ${list}</div>`;
                    return section("Tools and Supplies", kindList("RepeatingGear", "wuxKindItems", gearRow))
                        + section("Crafting Materials", kindList("RepeatingGear", "wuxKindGoods", gearRow))
                        + section("Beverages and Drugs", kindList("RepeatingFoods", "wuxKindItems",
                            itemRow(useButton() + headButtons("Foods"), moreButtons("Foods"))))
                        + section("Ingredients", cookingFlag + kindList("RepeatingFoods", "wuxKindGoods",
                            itemRow(cookButton + headButtons("Foods"), buyPopupButton("wuxActBuy wuxGearCardBuy") + moreButtons("Foods"))));
                },

                // A stored list's rows of one kind, or None: wuxKindItems or wuxKindGoods. Both show
                // the same stored rows, and each hides the other's by the row's ItemMainGroup,
                // "Goods" on materials and ingredients (WCSS-Footer.css, wuxKind-flag).
                kindList = function (repeaterName, listClass, rowContents) {
                    let repeaterContent = gearList(WuxDef.GetVariable(repeaterName),
                        `<input type="hidden" class="wuxKind-flag" name="${getGearAttribute("ItemMainGroup")}" value="0">
                        <div class="wuxKindRow">${WuxSheetMain.HiddenField(getGearAttribute("ItemIsVisible"), rowContents)}</div>`);
                    return `<div class="wuxGearListWrap ${listClass}">${repeaterContent}</div>${noneRow()}`;
                },

                // The Cooking Event, beside the Gear and Food lists, shown only
                // while a recipe is being cooked (the API,
                // WAPI-Adventure.js, writes every field here as text). The meal being made
                // in a gold banner, then Cooking Score and Meal Count as two tiles, the
                // ingredients this character put in (with Remove and Delete) until they lock
                // in, the whole pot, and the action: Lock In Ingredients before locking in
                // (Gear_CookingIsVisible "0"), Cook Meal after. Lock In tells the API
                // (!lockingredients, WAPI-Adventure.js), which clears this character's
                // contributions and sets Gear_CookingIsVisible "on".
                cookingEvents = function () {
                    let cookingEventDef = WuxDef.Get("Gear_CookingEvent");
                    let activeRecipeDef = WuxDef.Get("Gear_ActiveRecipe");
                    let activeIngredientListDef = WuxDef.Get("Gear_ActiveIngredientList");
                    let mealCountDef = WuxDef.Get("Gear_MealCount");
                    let cookingScoreDef = WuxDef.Get("Gear_CookingScore");
                    let updateCookingDef = WuxDef.Get("Gear_UpdateCooking");
                    let updateCookingButtonValue = `!cook @{character_name}`;
                    let consumeDef = WuxDef.Get("Gear_ConsumeIngredients");
                    let lockedInAttr = WuxDef.GetAttribute("Gear_CookingIsVisible");

                    let stat = function (def, extraClass) {
                        return `<div class="wuxCookStat${extraClass ? ` ${extraClass}` : ""}">
                            <span class="wuxCookStatLabel">${def.getTitle()}</span>
                            <span class="wuxCookStatText" name="${def.getAttribute()}"></span>
                        </div>`;
                    };

                    let contents = `${WuxSheetMain.Header(cookingEventDef.getTitle())}
                        <div class="wuxCookRecipe">
                            <span class="wuxCookRecipeLabel">On the stove</span>
                            <span class="wuxCookRecipeName" name="${activeRecipeDef.getAttribute()}"></span>
                            <span class="wuxCookRecipeText" name="${activeRecipeDef.getAttribute(WuxDef._info)}"></span>
                        </div>
                        <div class="wuxCookStats">
                            ${stat(cookingScoreDef, "wuxCookStatScore")}
                            ${stat(mealCountDef)}
                        </div>
                        ${storedCooking()}
                        <div class="wuxCookSubhead">${activeIngredientListDef.getTitle()}</div>
                        <span class="wuxCookPot" name="${activeIngredientListDef.getAttribute()}"></span>
                        <div class="wuxCookActions">
                            ${WuxSheetMain.HiddenAuxField(lockedInAttr, `<div class="wuxCookActionRow">
                                <button class="wuxCookMealButton wuxCookLockButton" type="roll" value="!lockingredients @{character_name}"><span>${consumeDef.getTitle("")}</span></button>
                                <span class="wuxCookHint">Locking in uses up the ingredients you put in.</span>
                            </div>`)}
                            ${WuxSheetMain.HiddenField(lockedInAttr, `<div class="wuxCookActionRow">
                                <span class="wuxCookLocked">&#10003; Ingredients locked in</span>
                                <button class="wuxCookButton wuxCookMealButton" type="roll" value="${updateCookingButtonValue}"><span>${updateCookingDef.getTitle("")}</span></button>
                            </div>`)}
                        </div>`;

                    // The block wrapper: a HiddenField takes its parent's display, and the card
                    // is inline-block.
                    return `<div class="wuxCookWrap">${WuxSheetMain.HiddenField(activeRecipeDef.getAttribute(),
                        `<div class="wuxCookCard">${contents}</div>`)}</div>`;
                },

                // This character's ingredients in the pot, until they lock in: count, name and
                // type, with Remove (one back to the bag) and Delete (all of it back). With no
                // row showing, a line says they have put nothing in (WCSS-Footer.css).
                storedCooking = function () {
                    let repeatingDef = WuxDef.Get("RepeatingCooking");
                    let removeDef = WuxDef.Get("Gear_Remove");
                    let deleteDef = WuxDef.Get("Gear_Delete");

                    let gearDef = WuxDef.Get("Gear");
                    let itemNameVar = gearDef.getVariable(`-${WuxDef.GetVariable("ItemName")}`);
                    let removeButtonValue = `!removeingredient @{${itemNameVar}}|||@{character_name}`;
                    let deleteButtonValue = `!deleteingredient @{${itemNameVar}}|||@{character_name}`;

                    let rowContents = `<div class="wuxCookIngredient">
                            <input type="hidden" name="${getGearAttribute("ItemName")}">
                            <span class="wuxCookIngredientCount" name="${getGearAttribute("ItemCount")}"></span>
                            <span class="wuxCookIngredientName" name="${getGearAttribute("ItemName")}"></span>
                            <input type="hidden" class="wuxFeatChip-flag" name="${getGearAttribute("ItemGroup")}">
                            <span class="wuxFeatChip"><span name="${getGearAttribute("ItemGroup")}"></span></span>
                            <button class="wuxCookSmallButton" type="roll" value="${removeButtonValue}"><span>${removeDef.getTitle("")}</span></button>
                            <button class="wuxCookSmallButton wuxCookSmallDelete" type="roll" value="${deleteButtonValue}"><span>${deleteDef.getTitle("")}</span></button>
                        </div>`;

                    let repeaterContent = buildRepeater(repeatingDef.getVariable(),
                        `<input type="hidden" name="${getGearAttribute("ItemMainGroup")}" value="0">` +
                        WuxSheetMain.HiddenField(getGearAttribute("ItemIsVisible"), rowContents));

                    return WuxSheetMain.HiddenAuxField(WuxDef.GetAttribute("Gear_CookingIsVisible"),
                        `<div class="wuxCookSubhead">${repeatingDef.getTitle()}</div>
                        <div class="wuxCookMine">${repeaterContent}</div>
                        <div class="wuxCookPot wuxCookMineNone">You have not contributed any ingredients.</div>`);
                },

                // Everything owned, in the order the player arranged it (Rearrange). An
                // equipped item keeps its place and is marked by its row's style and its
                // Equip pill (Gear_ItemIsEquipped, WuxWorkerGear.ToggleEquipRow). The
                // slot meter sits above the list, Unequip All beside Rearrange. The empty repeating_syncequipment
                // fieldset is the old equipped list, kept only so the 2.2.0 upgrade can
                // still read it (WuxWorkerGear.MergeEquippedIntoList).
                ownedEquipment = function () {
                    let repeatingDef = WuxDef.Get("RepeatingEquipment");
                    let unequipAllDef = WuxDef.Get("Gear_UnequipAll");
                    let eqipmentIsVisibleAttr = WuxDef.GetAttribute("Gear_EquipmentIsVisible");

                    let slotDisplay = WuxSheetMain.SlotDisplay("Equipment Slots", "attr_gear-equipmentslotstate", WuxDef.GetAttribute("Equipment"), WuxDef.GetAttribute("EquipmentSlots"));
                    let unequipAll = WuxSheetMain.HiddenField(WuxDef.GetAttribute("Equipment"),
                        WuxSheetMain.Button(unequipAllDef.getAttribute(), unequipAllDef.getTitle(), "wuxPageButton wuxGearListTool"));
                    let repeaterContent = gearList(repeatingDef.getVariable(), addRepeaterContentsEquipment(), unequipAll);

                    return `${slotRow(slotDisplay, "")}
                        <div class="wuxGearListWrap">${WuxSheetMain.HiddenFieldToggle(eqipmentIsVisibleAttr, repeaterContent, noneRow())}</div>
                        <div class="wuxGearLegacyList"><fieldset class="${WuxDef.GetVariable("RepeatingSyncedEquipment")}"><input type="hidden" name="${getGearAttribute("ItemName")}"></fieldset></div>`;
                },

                // One catalog for equipment and consumables. Auto Equip Items is in the
                // sidebar's Settings (buildSettingsSection, WuxGS-MainSheet.js).
                addRepeaterContentsEquipment = function () {
                    return WuxSheetMain.HiddenField(getGearAttribute("ItemIsVisible"),
                        itemRow(equipPill() + giveButton("Equipment", true) + sellButton("Equipment", true), giveButton("Equipment") + sellButton("Equipment") + deleteButton(), "equip"));
                },

                getGearAttribute = function (attribute, suffix) {
                    let baseDefinition = WuxDef.Get("Gear");
                    return baseDefinition.getAttribute(`-${WuxDef.GetVariable(attribute, suffix)}`);
                },

                // One owned item in a Gear page list: a header that is always shown (open
                // toggle and name, group chip, quantity, then headActions) and the item's
                // full card below it, shown while the row is open (Gear_ItemOpen, kept per
                // row). The card's own title row is hidden there, since the header shows
                // it. rowState: "equip" for Equipment rows (their equipped flag restyles the
                // row), "belt" for Consumables rows (how many are on the belt, shown beside
                // the name, gives the row a gold edge).
                itemRow = function (headActions, bodyButtons, rowState) {
                    let openAttr = WuxDef.GetAttribute("Gear_ItemOpen");
                    let onBeltAttr = WuxDef.GetAttribute("Gear_ItemOnBelt");
                    let equippedFlag = "";
                    let nameExtra = "";
                    if (rowState === "equip") {
                        equippedFlag = `<input type="hidden" class="wuxGearEquipped-flag" name="${WuxDef.GetAttribute("Gear_ItemIsEquipped")}" value="0">`;
                    }
                    else if (rowState === "belt") {
                        equippedFlag = `<input type="hidden" class="wuxGearOnBelt-flag" name="${onBeltAttr}" value="0">`;
                        nameExtra = WuxSheetMain.HiddenSpanField(onBeltAttr,
                            `<span class="wuxGearOnBeltText">&middot; <span name="${onBeltAttr}"></span> on belt</span>`);
                    }
                    // The hidden name input: a roll button in the row (Food's Cook) reaches the
                    // row's own name through @{gear-itemname} only when the row has an input
                    // of that name - a span isn't enough.
                    return `<div class="wuxGearItem">
                        <input type="hidden" name="${getGearAttribute("ItemName")}">
                        ${equippedFlag}
                        <input type="hidden" class="wuxGearOpen-flag" name="${openAttr}" value="0">
                        <div class="wuxGearItemFrame">
                            <div class="wuxGearItemHead">
                                <div class="wuxGearItemToggle">
                                    <input type="checkbox" class="wuxGearToggleBox" name="${openAttr}" title="${WuxDef.GetTitle("Gear_ItemOpen")}">
                                    <span class="wuxGearItemChevron">&#9656;</span>
                                    <span class="wuxGearItemName" name="${getGearAttribute("ItemName")}"></span>
                                    ${nameExtra}
                                </div>
                                <div class="wuxGearItemActions">
                                    <input type="hidden" class="wuxFeatChip-flag" name="${getGearAttribute("ItemGroup")}">
                                    <span class="wuxFeatChip"><span name="${getGearAttribute("ItemGroup")}"></span></span>
                                    ${quantityStepper()}
                                    <span class="wuxGearModeCount" name="${getGearAttribute("ItemCount")}"></span>
                                    ${headActions}
                                    ${deleteButton("wuxGearHeadButton wuxGearHeadDelete")}
                                </div>
                            </div>
                            <div class="wuxGearItemBody">
                                ${buildOwnedItemCard(undefined, false, bodyButtons)}
                            </div>
                        </div>
                    </div>`;
                },

                quantityStepper = function () {
                    return `<div class="wuxGearQtyStepper">
                        ${WuxSheetMain.Button(WuxDef.GetAttribute("Gear_CountDown"), "&minus;", "wuxFeatQtyStep")}
                        <input type="number" class="wuxGearQtyInput" name="${getGearAttribute("ItemCount")}" value="1" min="0">
                        ${WuxSheetMain.Button(WuxDef.GetAttribute("Gear_CountUp"), "&plus;", "wuxFeatQtyStep")}
                    </div>`;
                },

                // The row's Equip / Equipped pill. Clicking flips a request checkbox
                // (Gear_ItemIsEquipped_info) that only the worker reads
                // (WuxWorkerGear.ToggleEquipRow); the pill's look follows the row's equipped
                // flag, which only the worker writes. So the pill changes once the sheet has
                // handled the click, with the sheet's loading screen already up, rather than
                // the moment it is clicked.
                equipPill = function () {
                    return `<div class="wuxGearEquipPill">
                        <input type="hidden" class="wuxGearPillState-flag" name="${WuxDef.GetAttribute("Gear_ItemIsEquipped")}" value="0">
                        <input type="checkbox" class="wuxGearPillBox" name="${WuxDef.GetAttribute("Gear_ItemIsEquipped", WuxDef._info)}">
                        <span class="wuxGearPillOff">Equip</span><span class="wuxGearPillOn">Equipped</span>
                    </div>`;
                },

                // A stored consumable's, gear item's or food's Buy: opens the buy popup for the row's item
                // (WuxWorkerGear.OpenBuyItem).
                buyPopupButton = function (className) {
                    let buyDef = WuxDef.Get("Gear_Buy");
                    return WuxSheetMain.Button(buyDef.getAttribute(), buyDef.getTitle("").trim(), `wuxRepeatingTechActionButton ${className}`);
                },

                // Whispers the item's card to the player, whose button gives it to a token's
                // character (!giveitem, WAPI-Adventure.js). listName: one of the API's lists
                // there (giveLists). isInHeader: the one in a row's header, which only Give Mode shows.
                giveButton = function (listName, isInHeader) {
                    let itemNameVar = WuxDef.Get("Gear").getVariable(`-${WuxDef.GetVariable("ItemName")}`);
                    return `<button class="wuxRepeatingTechActionButton ${isInHeader ? "wuxGearHeadButton wuxGearHeadGive" : "wuxActUse wuxGearGiveButton"}" type="roll" value="!giveitem @{character_id}|||${listName}|||@{${itemNameVar}}"><span>${WuxDef.GetTitle("Gear_Give")}</span></button>`;
                },

                // Asks how many, then sells them for half their value (!sellitem, WAPI-Adventure.js).
                // listName: as for giveButton. isInHeader: the one in a row's header, which only
                // Sell Mode shows.
                sellButton = function (listName, isInHeader) {
                    let gearDef = WuxDef.Get("Gear");
                    let itemNameVar = gearDef.getVariable(`-${WuxDef.GetVariable("ItemName")}`);
                    let itemCountVar = gearDef.getVariable(`-${WuxDef.GetVariable("ItemCount")}`);
                    return `<button class="wuxRepeatingTechActionButton ${isInHeader ? "wuxGearHeadButton wuxGearHeadSell" : "wuxActUse wuxGearSellButton"}" type="roll" value="!sellitem @{character_id}|||${listName}|||@{${itemNameVar}}|||?{Sell how many of @{${itemCountVar}} for half their value?|1}"><span>${WuxDef.GetTitle("Gear_Sell")}</span></button>`;
                },

                // Use on a drink or drug (!useitem, WAPI-Adventure.js), or None left at 0. The
                // styles show it only for the items that do something (WuxActiveEffects), by the
                // row's name, so rows stored before this have it too, and for every poison.
                useButton = function () {
                    let itemNameVar = WuxDef.Get("Gear").getVariable(`-${WuxDef.GetVariable("ItemName")}`);
                    return `<input type="hidden" class="wuxGearUseGroup-flag" name="${getGearAttribute("ItemGroup")}">
                        <input type="hidden" class="wuxGearUse-flag" name="${getGearAttribute("ItemName")}">
                        <div class="wuxGearUse">
                            <input type="hidden" class="wuxGearUseCount-flag" name="${getGearAttribute("ItemCount")}" value="1">
                            <button class="wuxRepeatingTechActionButton wuxGearHeadButton wuxGearHeadUse" type="roll" value="!useitem @{character_id}|||@{${itemNameVar}}"><span>${WuxDef.GetTitle("Gear_BeltUse")}</span></button>
                            <span class="wuxGearNoneLeft">None left</span>
                        </div>`;
                },

                // className: for the one in a row's header, which only Delete Mode shows.
                deleteButton = function (className) {
                    let deleteDef = WuxDef.Get("Gear_Delete");
                    return WuxSheetMain.Button(deleteDef.getAttribute(), deleteDef.getTitle(""), `wuxRepeatingTechActionButton ${className || "wuxActDelete wuxGearDeleteButton"}`);
                },

                // A Gear page list with Roll20's own controls, relabelled (WCSS-Footer.css,
                // "Gear page lists"): its Modify button is Rearrange (drag rows into any
                // order, saved by Roll20), its Add and per-row delete are hidden (items come
                // from the Search buttons, and Delete is in each card). tools: more buttons
                // beside Rearrange.
                gearList = function (repeaterName, repeaterData, tools) {
                    return `<div class="wuxGearList">
                        <fieldset class="${repeaterName}">
                            ${repeaterData}
                        </fieldset>
                        ${tools ? `<div class="wuxGearListTools">${tools}</div>` : ""}
                    </div>`;
                },

                // Full item card (name/bulk/value/category+craft tooltip/traits/flavor,
                // plus its technique, filled in when the row is opened) for a row in any of
                // the Gear tab's "owned item" repeaters - same display the Inspect
                // Popup's item catalog uses (ItemRepeaterDisplayBuilder,
                // WuxGS-FeatureDisplayBuilder.js), but baseDefinition "Gear" (these
                // repeaters' own established item-field prefix) instead of "Action".
                // countAttribute (optional): folds a "xN" badge into the item's own name.
                // editableCount: puts the editable Quantity row (with Remove One / Add
                // One) under the card's title (stored consumables; the Equipment, Gear
                // and Food lists show theirs in the row header instead - itemRow).
                // buttons: what the player can do with the item, first in the card.
                buildOwnedItemCard = function (countAttribute, editableCount, buttons) {
                    let itemDisplayBuilder = new ItemRepeaterDisplayBuilder(WuxDef.Get("Gear"));
                    if (countAttribute) {
                        itemDisplayBuilder.setCountAttribute(countAttribute);
                    }
                    if (editableCount) {
                        itemDisplayBuilder.setQuantityAttribute(getGearAttribute("ItemCount"),
                            WuxDef.GetAttribute("Gear_CountDown"), WuxDef.GetAttribute("Gear_CountUp"));
                    }
                    let buttonRow = buttons != undefined ? `<div class="wuxEquipableButtonRow">${buttons}</div>` : "";
                    return `<div class="wuxFeature">
                        ${itemDisplayBuilder.printCard(`${DisplayActionSheet.PrintCatalogItemTechniqueSection("Gear")}`, buttonRow)}
                    </div>`;
                },

                buildRepeater = function (repeaterName, repeaterData) {
                    return `<div class="wuxNoRepControl">
                                <fieldset class="${repeaterName}">
                                    ${repeaterData}
                                </fieldset>
                            </div>`;
                }

            return {
                Print: print
            }
        }());

    return {
        Print: print
    };
}());

var DisplayActionSheet = DisplayActionSheet || (function () {
    'use strict';

    var
        // The Actions page body (the Styles page is its own page now,
        // DisplayStylesPage below). Cards in the Character and Gear
        // pages' style (.wuxStyledPage, WCSS-Base.css "Styled pages"); the rest of
        // its look is under .wuxActionsPage (WCSS-Footer.css, "Actions page").
        print = function () {
            return WuxSheet.PageDisplay("Actions", `<div class="wuxStyledPage wuxActionsPage">${MainContentData.Print()}</div>`);
        },

        MainContentData = MainContentData || (function () {
            'use strict';

            var
                print = function () {
                    let contents = "";
                    contents += buildFormeActions();
                    return WuxSheetMain.Build(contents);
                },

                // The Techniques card (filters and the technique cards), then the Custom
                // Techniques card.
                buildFormeActions = function () {
                    let sectionDef = WuxDef.Get("Title_Techniques");
                    let card = DisplayCoreCharacterSheet.Card;
                    return `${buildFocusEffects(false)}
                        ${card(`${WuxSheetMain.Header(sectionDef.getTitle())}
                            ${buildFilterButtons()}
                            ${buildTechniqueSections()}`)}
                        ${buildCustomTechniques()}`;
                },

                // The techniques the character is focusing on, above the others and only while
                // there are any. The API adds one when its Consume button is used, and removes
                // it for the End button. Which are up doesn't depend on the filter.
                // It is printed twice and the stylesheet shows one: in its own card, or with the
                // Round Start filter below that filter's rules (inRoundStart).
                buildFocusEffects = function (inRoundStart) {
                    let getAttribute = suffix => `attr_${WuxTechSections.GetFocusVariable(suffix)}`;
                    let hidden = (name, className, value) => WuxSheetMain.CustomInput("hidden", name, className, ` value="${value}"`);
                    let definition = WuxDef.Get("Action_FocusEffects");
                    let upkeepDef = WuxDef.Get("Action_FocusEffectsUpkeep");
                    let effects = "";
                    for (let i = 1; i <= WuxTechSections.FocusEffectCount; i++) {
                        effects += `${hidden(getAttribute(`_use${i}`), "", "")}
                            ${hidden(getAttribute(`_name${i}`), "wuxFocusName-flag", "0")}
                            <div class="wuxFocusEffect">
                                <button class="wuxFocusUse" type="roll" value="@{${WuxTechSections.GetFocusVariable(`_use${i}`)}}"><span class="wuxFocusTitle" name="${getAttribute(`_name${i}`)}"></span><span class="wuxFocusType" name="${getAttribute(`_type${i}`)}"></span>${hidden(getAttribute(`_note${i}`), "wuxFocusNote-flag", "0")}<span class="wuxFocusNote">Free: <span name="${getAttribute(`_note${i}`)}"></span></span></button>
                                <button class="wuxFocusEnd" type="roll" value="!endfocus @{character_id}$$@{${WuxTechSections.GetFocusVariable(`_name${i}`)}}"><span>${WuxDef.GetTitle("Action_EndFocus")}</span></button>
                                ${hidden(getAttribute(`_can${i}`), "wuxFocusCan-flag", "0")}
                                <button class="wuxFocusFree" type="roll" value="!freefocus @{character_id}$$@{${WuxTechSections.GetFocusVariable(`_name${i}`)}}"><span>${WuxDef.GetTitle("Action_MaintainFree")}</span> <span class="wuxFocusFreeSource">(<span name="${getAttribute(`_can${i}`)}"></span>)</span></button>
                            </div>`;
                    }
                    let contents = `${WuxSheetMain.Header(definition.getTitle())}
                            <div class="wuxFocusText">${definition.getDescription(" ")}</div>
                            ${hidden(getAttribute("_limit"), "", "1")}
                            ${hidden(getAttribute("_cost"), "", "1")}
                            <div class="wuxFocusLimit">${WuxDef.GetTitle("Action_FocusLimit")}: <span name="${getAttribute()}"></span> of <span name="${getAttribute("_limit")}"></span></div>
                            ${hidden(`attr_${WuxTechSections.GetUpkeepVariable()}`, "wuxFocusUpkeep-flag", "0")}
                            <div class="wuxFocusUpkeep"><span class="wuxFocusUpkeepTitle">${upkeepDef.getTitle()}.</span> ${formatGuideText(upkeepDef.getDescription(" "))}<div class="wuxFocusCost">${WuxDef.GetTitle("Action_FocusCost")}: <span name="${getAttribute("_cost")}"></span> ${WuxDef.GetTitle("Qi")}</div></div>
                            <div class="wuxFocusEffects">${effects}</div>`;
                    let area = `${hidden(getAttribute(), "wuxFocus-flag", "0")}
                        <div class="wuxFocusArea">${inRoundStart ? contents : DisplayCoreCharacterSheet.Card(contents)}</div>`;
                    return inRoundStart ? `<div class="wuxFocusRoundStart">${area}</div>`
                        : `${hidden(WuxDef.GetAttribute("Action_FormeTechniques", "FilterPreset"), "wuxFocusFilter-flag", "All")}
                        <div class="wuxFocusTop">${area}</div>`;
                },

                // The filter buttons: a radio group whose value the stylesheet alone reads
                // (WuxTechSections.FilterRows; WCSS-Footer.css, "Technique sections"), so
                // picking one shows and hides cards without a sheet worker running.
                // "All" shows everything the character can use.
                buildFilterButtons = function () {
                    let titleDef = WuxDef.Get("TechBaseFilter");
                    let filterField = WuxDef.GetAttribute("Action_FormeTechniques", "FilterPreset");

                    let buildButton = name => WuxSheetMain.Table.FlexTableGroup(
                        `<div class="wuxTechFilterPresetButton">
                            ${WuxSheetMain.CustomInput("radio", filterField, "", ` value="${name}"${name == "All" ? " checked" : ""}`)}<span>${name}</span>
                        </div>`);
                    let buttonRows = WuxTechSections.FilterRows.map(names =>
                        `<div class="wuxActionsFilterRow">${WuxSheetMain.Table.FlexTable(names.map(buildButton).join(""))}</div>`).join("\n");

                    // Bulk-sets every technique card's own Show/Hide Effects toggle at once
                    // instead of clicking through each one - page buttons, with the same
                    // right/down-triangle glyphs each card's own toggle uses. Of this pair and
                    // the basic actions' below, the stylesheet shows only one button: Hide while
                    // anything it would hide is showing, otherwise Show.
                    let showAllEffectsDef = WuxDef.Get("Forme_ShowAllEffects");
                    let hideAllEffectsDef = WuxDef.Get("Forme_HideAllEffects");
                    let showHideAllEffectsButtons = `${WuxSheetMain.Button(showAllEffectsDef.getAttribute(),
                        `<span style="color:#4CAF50;">&#9662;</span> ${showAllEffectsDef.getTitle()}`, "wuxPageButton wuxActionsTool wuxActionsToolShowEffects")}
                        ${WuxSheetMain.Button(hideAllEffectsDef.getAttribute(),
                        `<span style="color:#4CAF50;">&#9656;</span> ${hideAllEffectsDef.getTitle()}`, "wuxPageButton wuxActionsTool wuxActionsToolHideEffects")}`;

                    // Unfolds or folds the basic actions of every section at once.
                    let basicsDef = WuxDef.Get("Action_BasicTechniques");
                    let basicsButtons = [
                        {isShowing: true, glyph: "&#9662;", label: "Show"},
                        {isShowing: false, glyph: "&#9656;", label: "Hide"}
                    ].map(data => WuxSheetMain.Button(`attr_${WuxTechSections.GetBasicFoldButtonVariable(data.isShowing)}`,
                        `<span style="color:#4CAF50;">${data.glyph}</span> ${data.label} ${basicsDef.getTitle()}`, `wuxPageButton wuxActionsTool wuxActionsTool${data.label}Basics`)).join("\n");

                    // Every technique as its card, or only the starred ones. Both buttons are the
                    // same checkbox, and the stylesheet shows one of them.
                    let cardsField = WuxDef.GetAttribute("Action_ShowCards");
                    let cardsButtons = `${WuxSheetMain.CustomInput("hidden", cardsField, "wuxTechCardsTool-flag", ` value="0"`)}
                        ${["ShowCards", "ShowRows"].map(name => WuxSheetMain.Button(cardsField, WuxDef.GetTitle(`Action_${name}`),
                            `wuxPageButton wuxActionsTool wuxActionsTool${name}`)).join("\n")}`;

                    return `${WuxSheetMain.Header(`<span class="wuxStyleHeaderButtonContainer">${buildLoadFormeButton()}</span><span>${titleDef.getTitle()}</span>`)}
                        <div class="wuxActionsFilters">${buttonRows}</div>
                        <div class="wuxActionsTools">${showHideAllEffectsButtons}
                        ${basicsButtons}
                        ${cardsButtons}</div>`;
                },

                // One section per action type: its basic actions, the consumables on the
                // character's belt, then their own techniques. The flag in front holds the chosen filter for the stylesheet; it
                // sits outside the filters' own collapsible part so that hiding the buttons
                // keeps the choice.
                buildTechniqueSections = function () {
                    let filterField = WuxDef.GetAttribute("Action_FormeTechniques", "FilterPreset");
                    let consumables = WuxTechSections.GetConsumables();
                    let sections = WuxTechSections.Sections.map(section => {
                        let repeaterId = WuxTechSections.GetRepeaterId(section.key);
                        let basicCards = WuxTechSections.GetBasicTechniques()
                            .filter(technique => WuxTechSections.GetRepeaterId(technique.action) === repeaterId)
                            .map(buildBasicTechnique).join("\n");
                        let consumableCards = consumables
                            .filter(item => WuxTechSections.GetRepeaterId(item.technique.action) === repeaterId)
                            .map(buildConsumable).join("\n");
                        return {section: section, basicCards: basicCards, consumableCards: consumableCards};
                    });
                    return `${WuxSheetMain.CustomInput("hidden", filterField, "wuxTechFilter-flag", ` value="All"`)}
                    ${WuxSheetMain.CustomInput("hidden", WuxDef.GetAttribute("Action_ShowCards"), "wuxTechCards-flag", ` value="0"`)}
                    ${WuxSheetMain.CustomInput("hidden", `attr_${WuxTechSections.GetTurnVariable()}`, "wuxTechTurn-flag", ` value="0"`)}
                    ${WuxTechSections.PickFilters.map(pickFilter => WuxSheetMain.CustomInput("hidden",
                        `attr_${WuxTechSections.GetPickVariable(pickFilter)}`, pickFilter.flagClass, ` value="0"`)).join("\n")}
                    ${WuxSheetMain.CustomInput("hidden", `attr_${WuxTechSections.GetUpkeepVariable()}`, "wuxTechUpkeep-flag", ` value="0"`)}
                    ${WuxSheetMain.CustomInput("hidden", `attr_${WuxTechSections.GetFocusVariable()}`, "wuxTechFocus-flag", ` value="0"`)}
                    ${buildBasicTechniqueFields(sections.map(data => data.basicCards).join("") + buildFreeMove())}
                    ${WuxTechSections.PickFilters.map(buildPickFilter).join("\n")}
                    <div class="wuxTechSections">
                        ${["RoundStart", "TurnStart", "Combat", "Social", "OffTurn"].map(buildGuide).join("\n")}
                        ${buildFreeMove()}
                        ${buildQiActions()}
                        ${buildCallAssist()}
                        ${buildUpkeepButton()}
                        ${buildTurnButtons()}
                        ${buildPushThrough()}
                        ${buildFocusEffects(true)}
                        ${["NoRoundStart", "NoLimited", "NoJob", "NoStyles", "NoPerks", "NoGear", "NoConsumables", "NoPickedJob", "NoPickedStyle"].map(name =>
                            `<div class="wuxTechNone wuxTech${name}">&#9888; ${WuxDef.Get(`Action_${name}`).getTitle()}</div>`).join("\n")}
                        ${sections.map(data => buildTechniqueSection(data.section, data.basicCards, data.consumableCards)).join("\n")}
                    </div>`;
                },

                // With the Styles or Job filter, a dropdown of the character's learned styles or
                // jobs, All first. Roll20 can't fill a select's options, so it is a list of buttons
                // under a face that says what is chosen; an invisible checkbox over the face opens it.
                buildPickFilter = function (pickFilter) {
                    let getAttribute = suffix => `attr_${WuxTechSections.GetPickVariable(pickFilter, suffix)}`;
                    let options = [WuxSheetMain.Button(getAttribute("_pick0"), WuxTechSections.PickFilterAll, "wuxTechPickOption")];
                    for (let i = 1; i <= WuxTechSections.PickFilterCount; i++) {
                        options.push(WuxSheetMain.HiddenField(getAttribute(`_name${i}`),
                            WuxSheetMain.Button(getAttribute(`_pick${i}`), `<span name="${getAttribute(`_name${i}`)}"></span>`, "wuxTechPickOption")));
                    }
                    return `<div class="wuxTechPick wuxTechPick-${pickFilter.filterName}">
                        <div class="wuxTechPickLabel">${WuxDef.GetTitle(pickFilter.definitionName)}</div>
                        <div class="wuxTechPickDrop">
                            ${WuxSheetMain.CustomInput("hidden", getAttribute("_title"), "", ` value="${WuxTechSections.PickFilterAll}"`)}
                            <div class="wuxTechPickFace"><span name="${getAttribute("_title")}"></span><span class="wuxTechPickCaret">&#9662;</span></div>
                            <input type="checkbox" class="wuxTechPickToggle" name="${getAttribute("_open")}" value="on">
                            <div class="wuxTechPickList">${options.join("\n")}</div>
                        </div>
                    </div>`;
                },

                // The instructions' wording is in their definitions' descriptions, where a name in
                // braces stands for:
                // {Quick}: an action type's title in its colour; {Quick+}: with its action points.
                // {EndTurn}, {NextStep}, {FinishUpkeep}, {FocusEffects}: a button's or area's title.
                // {AssistRange}, {BaseSpeed}: Call Assist's range, the character's Base Speed.
                formatGuideText = function (text) {
                    return text.replace(/\{(\w+)(\+?)\}/g, (match, name, points) => {
                        switch (name) {
                            case "AssistRange":
                                return WuxTechs.Get("Call Assist").range;
                            case "BaseSpeed":
                                return `<span name="${WuxDef.GetAttribute("Cmb_Mv")}"></span>`;
                            case "EndTurn":
                            case "NextStep":
                            case "FinishUpkeep":
                            case "FocusEffects":
                                return `<span class="wuxTechGuideTerm">${WuxDef.GetTitle(`Action_${name}`)}</span>`;
                        }
                        let section = WuxTechSections.Sections.find(section => section.key === name);
                        if (section == undefined) {
                            throw new Error(`Unknown name in the Actions page's instructions: ${match}`);
                        }
                        let pointsDisplay = points != "" ? TechniqueDisplayBuilder.PrintActionPoints(` wuxActionPoints${section.actionPoints}`) : "";
                        return `<span class="wuxTechGuideTerm wuxTechGuideTerm${name}">${WuxDef.GetTitle(WuxTechSections.GetRepeaterId(name))}${pointsDisplay}</span>`;
                    });
                },
                // What to do with one of the filters open, a step per line. The last step is about
                // the button that ends the phase, so it only shows along with that button; Off Turn
                // has no such button.
                buildGuide = function (stage) {
                    let definition = WuxDef.Get(`Action_Guide${stage}`);
                    let steps = definition.getDescription().split("\n");
                    let buttonStep = stage === "OffTurn" ? -1 : steps.length - 1;
                    return `<div class="wuxTechGuide wuxTechGuide${stage}">
                        <div class="wuxTechGuideTitle">${definition.getTitle()}</div>
                        ${steps.map((step, i) => `<div class="wuxTechGuideStep${i === buttonStep ? " wuxTechGuideButtonStep" : ""}"><span class="wuxTechGuideNumber">${i + 1}</span><div class="wuxTechGuideText">${formatGuideText(step)}</div></div>`).join("\n")}
                    </div>`;
                },
                // Posts one of these rules to chat, as a technique card's name does. The button's
                // ::after covers the whole panel, so a click anywhere on it counts (WCSS-Footer.css).
                buildRuleUse = function (techniqueName) {
                    return `<button class="wuxTechRuleUse" type="roll" value="${getBasicDisplayData(techniqueName).getSheetRollTemplate(true)}"><span>Use</span></button>`;
                },
                // Free Move, with the Turn Start filter, and the Base Speed it uses.
                buildFreeMove = function () {
                    let definition = WuxDef.Get("Action_FreeMove");
                    return `<div class="wuxTechRule wuxTechFreeMove">
                        <div class="wuxTechRuleFigure"><div class="wuxTechRuleNumber">${formatGuideText("{BaseSpeed}")}</div>${WuxDef.GetTitle("Cmb_Mv")}</div>
                        <div class="wuxTechRuleText"><div class="wuxTechRuleTitle">${definition.getTitle()}</div>${formatGuideText(definition.getDescription(" "))}</div>
                        ${buildRuleUse("Free Move")}
                    </div>`;
                },
                // The free techniques that give Qi, so they aren't missed among the cards: the
                // Swift ones with the Combat filter, the Aside ones with Social. The worker fills
                // it (syncQiActions, Worker-Actions.js), and the API marks the used ones.
                buildQiActions = function () {
                    let getAttribute = suffix => `attr_${WuxTechSections.GetQiVariable(suffix)}`;
                    let flag = (suffix, className) => WuxSheetMain.CustomInput("hidden", getAttribute(suffix), className, ` value="0"`);
                    let definition = WuxDef.Get("Action_QiActions");
                    let slots = "";
                    for (let i = 1; i <= WuxTechSections.QiActionCount; i++) {
                        slots += `<div class="wuxQiSlot">
                            ${flag(`_use${i}`, "")}
                            ${flag(`_type${i}`, "wuxQiType-flag")}
                            ${flag(`_used${i}`, "wuxQiUsed-flag")}
                            <div class="wuxQiRow">
                                <div class="wuxQiGain">+1 ${WuxDef.GetTitle("Qi")}</div>
                                <div class="wuxQiText"><span class="wuxQiName" name="${getAttribute(`_name${i}`)}"></span>
                                    ${flag(`_need${i}`, "wuxQiShown-flag")}
                                    <span class="wuxQiNeed" name="${getAttribute(`_need${i}`)}"></span>
                                    ${flag(`_effect${i}`, "wuxQiShown-flag")}
                                    <span class="wuxQiEffect" name="${getAttribute(`_effect${i}`)}"></span></div>
                                <button class="wuxQiUse" type="roll" value="@{${WuxTechSections.GetQiVariable(`_use${i}`)}}"><span>Use</span></button>
                                <div class="wuxQiDone">&#10003; Used</div>
                            </div>
                        </div>`;
                    }
                    return `${flag("_swift", "wuxQiSwift-flag")}
                        ${flag("_aside", "wuxQiAside-flag")}
                        <div class="wuxQiArea">
                            <div class="wuxQiTitle">${definition.getTitle()}</div>
                            <div class="wuxQiAbout">${definition.getDescription(" ")}</div>
                            ${slots}
                        </div>`;
                },
                // Call Assist, with the Combat and Social filters.
                buildCallAssist = function () {
                    let definition = WuxDef.Get("Action_CallAssist");
                    return `<div class="wuxTechRule wuxTechCallAssist">
                        <div class="wuxTechRuleFigure"><div class="wuxTechRuleNumber">${formatGuideText("{AssistRange}")}</div>spaces away</div>
                        <div class="wuxTechRuleText"><div class="wuxTechRuleTitle">${definition.getTitle()}</div>${formatGuideText(definition.getDescription(" "))}</div>
                        ${buildRuleUse("Call Assist")}
                    </div>`;
                },
                // The Quick section's own skill check, for breaking free and the like: it rolls
                // a skill group, as the Roll Skill button does.
                buildSkillCheck = function () {
                    let definition = WuxDef.Get("Action_SkillCheck");
                    return `<div class="wuxTechRule wuxTechSkillCheck">
                        <div class="wuxTechRuleFigure"><div class="wuxTechRuleNumber">2d6</div>+ your skill</div>
                        <div class="wuxTechRuleText"><div class="wuxTechRuleTitle">${definition.getTitle()}</div>${formatGuideText(definition.getDescription(" "))}</div>
                        <button class="wuxTechRuleUse" type="roll" value="${WuxSheetSidebar.GetRollSkillValue()}"><span>Roll</span></button>
                    </div>`;
                },
                buildCallAssistReminder = function () {
                    let definition = WuxDef.Get("Action_CallAssistReminder");
                    return `<div class="wuxTechAssistReminder"><span class="wuxTechGuideTerm wuxTechGuideTermTempo">${definition.getTitle()}</span> ${formatGuideText(definition.getDescription(" "))}</div>`;
                },

                // Push Through, with the Round Start filter: only while the character has round
                // upkeep and a Wound left to push through (Wounds, WAPI-Combat.js).
                buildPushThrough = function () {
                    let definition = WuxDef.Get("Action_PushThrough");
                    let countAttribute = `attr_${WuxTechSections.GetPushVariable()}`;
                    return `${WuxSheetMain.CustomInput("hidden", countAttribute, "", ` value="0"`)}
                    ${WuxSheetMain.CustomInput("hidden", `attr_${WuxTechSections.GetPushVariable("_ready")}`, "wuxPush-flag", ` value="0"`)}
                    <div class="wuxPushArea">
                        <div class="wuxPushText"><div class="wuxPushTitle">${definition.getTitle()}</div>${definition.getDescription(" ")}
                            <div class="wuxPushCount">${WuxDef.GetTitle("Action_WoundsLeft")}: <span name="${countAttribute}"></span></div></div>
                        <button class="wuxPushUse" type="roll" value="!pushthrough @{character_id}"><span>+1 ${WuxDef.GetTitle("Qi")}</span></button>
                    </div>`;
                },

                // The button below the Round Start filter's rules, while the API waits for the
                // character's round upkeep (finishUpkeep, WAPI-Combat.js). The footer bar has one
                // too, as it has the turn's buttons (buildPhaseFooter, WuxGS-MainSheet.js).
                buildUpkeepButton = function () {
                    return `<div class="wuxTechUpkeepBar"><button class="wuxTechTurnEndButton" type="roll" value="!finishupkeep @{character_id}"><span>${WuxDef.Get("Action_FinishUpkeep").getTitle()}</span></button></div>`;
                },

                // The buttons below the rules during the character's turn, which the API starts
                // (startTurn, WAPI-Combat.js). The stylesheet shows Next Step with the Turn Start
                // filter, named for the kind of conflict, and End Turn with Combat and Social.
                buildTurnButtons = function () {
                    let nextStepDef = WuxDef.Get("Action_NextStep");
                    let nextStepLabels = ["Combat", "Social"].map(name =>
                        `<span class="wuxTechTurnStep wuxTechTurnStep${name}">${nextStepDef.getTitle()}: ${name} &#9656;</span>`).join("");
                    return `<div class="wuxTechTurnBar">
                        <div class="wuxTechTurnNext">${WuxSheetMain.Button(nextStepDef.getAttribute(), nextStepLabels, "wuxPageButton wuxTechTurnButton")}</div>
                        <div class="wuxTechTurnEnd">${buildCallAssistReminder()}<button class="wuxTechTurnEndButton" type="roll" value="!endturn @{character_id}"><span>${WuxDef.Get("Action_EndTurn").getTitle()}</span></button></div>
                    </div>`;
                },

                // Defaults for the attributes the basic actions' cards show and roll with.
                // Most stats are only ever displayed on the sheet, so without one here a stat
                // that was never set would be blank on the card and an error in the roll. CR
                // has its own field.
                // basicCards: every printed card; their spans name the stats they use.
                buildBasicTechniqueFields = function (basicCards) {
                    let groupCheckVariables = WuxTechSections.GetBasicGroupChecks().map(WuxTechSections.GetGroupCheckVariable);
                    let variables = new Set(groupCheckVariables);
                    for (let match of basicCards.matchAll(/<span name="attr_([^"]+)"><\/span>/g)) {
                        // The texts the worker writes have their own default (printStatText).
                        if (!basicCards.includes(`<input type="hidden" name="attr_${match[1]}"`)) {
                            variables.add(match[1]);
                        }
                    }
                    variables.delete(WuxDef.GetVariable("CR"));
                    let fields = [...variables].map(variable =>
                        WuxSheetMain.CustomInput("hidden", `attr_${variable}`, "", ` value="0"`));
                    fields.push(WuxSheetMain.CustomInput("hidden", `attr_${WuxTechSections.GetSheetNameVariable()}`, "",
                        ` value="@{${WuxDef.GetVariable("SheetName")}}"`));
                    return fields.join("\n");
                },
                // One basic action. Every character has them, so their cards are printed here
                // instead of filling repeating rows. One that needs an affinity stays hidden
                // until the worker has checked for it
                // (FormeTechniqueDatabase.syncBasicTechniques, Worker-Actions.js).
                buildBasicTechnique = function (technique) {
                    let getAttribute = suffix => `attr_${WuxTechSections.GetBasicVariable(technique, suffix)}`;
                    let contents = buildBasicTechniqueCard(technique.name, true);
                    // "0" while it's hidden, like a row's flag.
                    let flag = WuxTechSections.IsRestricted(technique)
                        ? WuxSheetMain.CustomInput("hidden", getAttribute("_techshown"), "wuxBasicTech-flag", ` value="0"`)
                        : `<input type="hidden" class="wuxBasicTech-flag" value="1">`;
                    return `${flag}<div class="wuxBasicTech">${contents}</div>`;
                },
                // A basic action's data with references to the sheet's stats, which its roll reads live.
                getBasicDisplayData = function (techniqueName) {
                    let technique = WuxTechs.Get(techniqueName);
                    let referenceHandler = {
                        useAttributeReferences: true,
                        getGroupCheckVariable: WuxTechSections.GetGroupCheckVariable,
                        parseString: () => "0",
                        parseInt: () => 0
                    };
                    let displayData = new TechniqueDisplayData(technique, undefined, referenceHandler);
                    displayData.displayname = `@{${WuxDef.GetVariable("DisplayName")}}`;
                    displayData.technique.displayname = displayData.displayname;
                    displayData.sheetname = `@{${WuxTechSections.GetSheetNameVariable()}}`;
                    return displayData;
                },
                // hasLine: its one-line version goes in front (printLineField, WuxGS-FeatureDisplayBuilder.js).
                buildBasicTechniqueCard = function (techniqueName, hasLine) {
                    let builder = new BasicTechniqueDisplayBuilder(getBasicDisplayData(techniqueName));
                    builder.setFeatureBonusClasses("wuxActionFeature");
                    return hasLine ? `${builder.printTechniqueLine()}
                        ${builder.print()}` : builder.print();
                },

                // A section's basic actions under a bar that folds them away. Each section keeps
                // its own state: "on" = folded, so they start open. The bar's invisible checkbox
                // is the control and the stylesheet does the rest.
                buildBasicTechniqueFold = function (section, basicCards) {
                    let basicsDef = WuxDef.Get("Action_BasicTechniques");
                    let foldField = `attr_${WuxTechSections.GetBasicFoldVariable(section.key)}`;
                    return `<div class="wuxBasicTechs">
                        ${WuxSheetMain.CustomInput("hidden", foldField, "wuxBasicTechFold-flag", ` value="0"`)}
                        <div class="wuxBasicTechBar">
                            <input type="checkbox" class="wuxBasicTechBarToggle" name="${foldField}">
                            <span class="wuxBasicTechCaret wuxBasicTechCaretOpen">&#9662;</span>
                            <span class="wuxBasicTechCaret wuxBasicTechCaretClosed">&#9656;</span>
                            <span class="wuxBasicTechBarTitle">${basicsDef.getTitle()}</span>
                        </div>
                        <div class="wuxBasicTechGrid">${basicCards}</div>
                    </div>`;
                },

                // One action type: its basic actions, the character's consumables, then their
                // own techniques. A row's flag (TechActionType's max slot) is "0" while its technique is
                // hidden, otherwise what grants it: "Job", "Style", "Perk", "Gear"; "Unusable"
                // too when the Hide Unusable Techniques setting hides it outside those filters. The
                // stylesheet hides the outer div when the filter leaves the section out, and
                // the inner one when it has nothing to show.
                buildTechniqueSection = function (section, basicCards, consumableCards) {
                    let repeaterDefinition = WuxDef.Get(WuxTechSections.GetRepeaterId(section.key));
                    let row = `${WuxSheetMain.CustomInput("hidden", getActionTypeAttribute("TechActionType", WuxDef._max), "wuxTechRow-flag", ` value="0"`)}
                        ${printFormTechniqueFullActionDisplay()}`;
                    let hasActionPoints = section.actionPoints != undefined;
                    let pointsTitle = hasActionPoints ? ` title="Costs ${section.actionPoints === 0 ? "no" : section.actionPoints} action point${section.actionPoints === 1 ? "" : "s"}"` : "";
                    return `<div class="wuxTechGroup wuxTechGroup${section.key} ${WuxTechSections.GetStageClasses(section.key)}"><div class="wuxTechSection">
                        <div class="wuxTechHeader wuxTechHeader${section.key}"${pointsTitle}>${repeaterDefinition.getTitle()}${hasActionPoints
                            ? TechniqueDisplayBuilder.PrintActionPoints(` wuxActionPoints${section.actionPoints}`) : ""}</div>
                        ${repeaterDefinition.getDescription() != "" ? `<div class="wuxTechAbout">${repeaterDefinition.getDescription(" ")}</div>` : ""}
                        ${section.key === "Quick" ? buildSkillCheck() : ""}
                        ${basicCards != "" ? buildBasicTechniqueFold(section, basicCards) : ""}
                        ${consumableCards != "" ? `<div class="wuxConsumables">
                            <div class="wuxLearnedTechBar">${WuxDef.GetTitle("Title_InstantConsumables")}</div>
                            <div class="wuxBasicTechGrid">${consumableCards}</div>
                        </div>` : ""}
                        <div class="wuxLearnedTechBar">${WuxDef.Get("Action_LearnedTechniques").getTitle()}</div>
                        ${buildLearnedTechniques(section, buildRepeater(repeaterDefinition.getVariable(), row, "wuxFormeTechRepeater"))}
                    </div></div>`;
                },

                // A section's rows, and the bar that folds away the ones without a star. The stylesheet
                // puts it between the starred ones and the rest; it comes after them here so that
                // it can count them ("Starred techniques", WCSS-Footer.css).
                buildLearnedTechniques = function (section, rows) {
                    let foldField = `attr_${WuxTechSections.GetOthersFoldVariable(section.key)}`;
                    return `<div class="wuxLearnedTechs">
                        ${WuxSheetMain.CustomInput("hidden", foldField, "wuxTechOthers-flag", ` value="0"`)}
                        ${rows}
                        <div class="wuxTechOthersBar">
                            <input type="checkbox" class="wuxTechOthersToggle" name="${foldField}" value="on">
                            <span class="wuxTechOthersCaret wuxTechOthersCaretOpen">&#9662;</span>
                            <span class="wuxTechOthersCaret wuxTechOthersCaretClosed">&#9656;</span>
                            <span class="wuxTechOthersTitle">${WuxDef.GetTitle("Action_OtherTechniques")}</span>
                        </div>
                    </div>`;
                },

                // One consumable's card, printed here like a basic action's. Its flag is how many
                // are on the belt (Worker-Gear.js), so the stylesheet shows it while there are any.
                buildConsumable = function (item) {
                    let displayData = new TechniqueDisplayData(item.technique);
                    displayData.displayname = `@{${WuxDef.GetVariable("DisplayName")}}`;
                    displayData.technique.displayname = displayData.displayname;
                    displayData.sheetname = `@{${WuxDef.GetVariable("SheetName")}}`;
                    displayData.itemName = item.name;
                    displayData.itemGroup = item.group;
                    let countMod = item.technique.fieldName.replace(/_/g, "");
                    let countAttribute = WuxDef.GetAttribute("ItemCount", countMod);
                    let techDisplayDataBuilder = new TechniqueDisplayBuilderUsableWithCount(displayData);
                    techDisplayDataBuilder.setFeatureBonusClasses("wuxActionFeature");
                    techDisplayDataBuilder.setCountAttribute(countAttribute);
                    return `${WuxSheetMain.CustomInput("hidden", countAttribute, "wuxConsumable-flag", ` value="0"`)}
                        <div class="wuxConsumable">${techDisplayDataBuilder.printTechniqueLine()}
                            ${techDisplayDataBuilder.print()}</div>`;
                },

                // The player's own techniques (WuxCustomTechs): a list, and the form that makes and
                // changes them. Their cards are rows of the sections above, like any other's.
                // The form's fields are the columns of data/Techniques.json, with the values used
                // there as the choices.
                buildCustomTechniques = function () {
                    let getAttribute = suffix => `attr_${WuxCustomTechs.GetVariable(suffix)}`;
                    let getRowAttribute = suffix => WuxDef.GetAttribute("Action_SetData", suffix);
                    let hidden = (name, className) => WuxSheetMain.CustomInput("hidden", name, className, ` value="0"`);
                    let list = `<div class="wuxNoRepControl wuxCustomTechList">
                            <fieldset class="${WuxDef.GetVariable("RepeatingCustomTech")}">
                                <div class="wuxCustomTechRow">
                                    <div class="wuxCustomTechAbout"><span class="wuxCustomTechName" name="${getRowAttribute("_name")}"></span>
                                    <span class="wuxCustomTechSummary" name="${getRowAttribute("_summary")}"></span>
                                    ${hidden(getRowAttribute("_note"), "wuxCustomTechNote-flag")}<span class="wuxCustomTechNote" name="${getRowAttribute("_note")}"></span></div>
                                    ${WuxSheetMain.Button(getRowAttribute("_edit"), "Edit", "wuxSmallButton wuxPageButton")}
                                </div>
                            </fieldset>
                        </div>`;
                    let button = (suffix, title, className) => WuxSheetMain.Button(getAttribute(suffix), title, `wuxSmallButton wuxPageButton${className || ""}`);
                    return DisplayCoreCharacterSheet.Card(`${WuxSheetMain.Header(WuxDef.GetTitle("RepeatingCustomTech"))}
                        <div class="wuxCustomTechText">Techniques you make here show in the sections above, by their action type.</div>
                        ${list}
                        ${hidden(getAttribute("_editing"), "wuxCustomTechEditing-flag")}
                        <div class="wuxCustomTechNew">${button("_new", "&#43; New Technique")}</div>
                        ${hidden(getAttribute("_editing"), "wuxCustomTechEditing-flag")}
                        <div class="wuxCustomTechForm">
                            ${buildCustomTechniqueFields(getAttribute)}
                            ${hidden(getAttribute("_error"), "wuxCustomTechError-flag")}
                            <div class="wuxCustomTechError"><span name="${getAttribute("_error")}"></span></div>
                            <div class="wuxCustomTechButtons">${button("_save", "Save", " wuxPagePrimaryButton")}${button("_close", "Cancel")}
                                ${hidden(getAttribute("_editing"), "wuxCustomTechEditing-flag")}${button("_delete", "Delete", " wuxCustomTechDelete")}</div>
                        </div>`);
                },
                // options: {key, title} each.
                buildCustomSelect = function (attribute, options) {
                    return `<select class="wuxInput" name="${attribute}">${options.map(option => `<option value="${option.key}">${option.title}</option>`).join("")}</select>`;
                },
                buildCustomField = function (title, input, className) {
                    return `<label class="wuxCustomTechField${className != undefined ? ` ${className}` : ""}"><span class="wuxCustomTechLabel">${title}</span>${input}</label>`;
                },
                // An area that folds away, closed at first. marks: {title, attribute} of the fields
                // whose names show on the bar while they hold something (isText: a text field, which
                // must default to blank here too, or Roll20 reads it as "0"), so a closed area
                // doesn't hide that they do. moreMarks: extra contents for the bar.
                buildCustomFold = function (title, openAttribute, marks, contents, className, moreMarks) {
                    return `<div class="wuxCustomTechFold${className != undefined ? ` ${className}` : ""}">
                        ${WuxSheetMain.CustomInput("hidden", openAttribute, "wuxCustomTechFold-flag", ` value="0"`)}
                        <div class="wuxCustomTechFoldBar">
                            <input type="checkbox" class="wuxCustomTechFoldToggle" name="${openAttribute}" value="on">
                            <span class="wuxCustomTechFoldClosed">&#9656;</span><span class="wuxCustomTechFoldOpen">&#9662;</span>
                            <span class="wuxCustomTechFoldTitle">${title}</span>
                            ${marks.map(mark => buildCustomFoldMark(mark.title, mark.attribute, mark.isText)).join("")}${moreMarks || ""}
                        </div>
                        <div class="wuxCustomTechFoldBody">${contents}</div>
                    </div>`;
                },
                buildCustomFoldMark = function (title, attribute, isText) {
                    return `${WuxSheetMain.CustomInput("hidden", attribute, "wuxCustomTechMark-flag", ` value="${isText ? "" : "0"}"`)}<span class="wuxCustomTechMark">${title}</span>`;
                },
                buildCustomTechniqueFields = function (getAttribute) {
                    let techniques = WuxTechs.GetKeys().map(name => WuxTechs.Get(name)).filter(technique => technique.techSet !== "Example");
                    let getOptions = keys => keys.map(key => ({key: key, title: key}));
                    // Every value a column has in the data, most used first.
                    let getUsed = function (property) {
                        let counts = {};
                        techniques.map(technique => `${technique[property]}`.trim()).filter(value => value !== "" && value !== "0")
                            .forEach(value => counts[value] = (counts[value] || 0) + 1);
                        return Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b));
                    };
                    let getDefined = group => WuxDef.Filter(new DatabaseFilterData("group", group));
                    let withNone = (options, title) => [{key: "0", title: title || "None"}].concat(options);
                    let select = (title, suffix, options, className) => buildCustomField(title, buildCustomSelect(getAttribute(suffix), options), className);
                    let number = (title, suffix) => buildCustomField(title, WuxSheetMain.CustomInput("number", getAttribute(suffix), "wuxInput", ` min="0" value="0"`));
                    let text = (title, suffix, placeholder, className) => buildCustomField(title, WuxSheetMain.CustomInput("text", getAttribute(suffix), "wuxInput", ` placeholder="${placeholder}"`), className);

                    let skills = getDefined("Skill").sort((a, b) => a.getTitle().localeCompare(b.getTitle()));
                    let skillOptions = skills.map(skill => ({key: skill.name.replace("Skill_", ""), title: skill.getTitle()}))
                        .concat([...new Set(skills.map(skill => skill.subGroup))].sort().map(group => ({key: `${group}:group`, title: `Any ${group}`})))
                        .concat(getDefined("Attribute").map(attribute => ({key: `${attribute.name.replace("Attr_", "")}:attr`, title: attribute.getTitle().trim()})));
                    let defenses = getUsed("coreDefense");
                    let defenseOptions = getOptions(defenses.filter(value => isNaN(value)).sort());
                    defenseOptions = defenseOptions.concat(WuxCustomTechs.Difficulties.map(difficulty => ({key: difficulty.key, title: `${difficulty.title} (${WuxDef.GetTitle("CR")} + ${difficulty.bonus})`})));
                    let getKeywordTitle = keyword => WuxDef.GetTitle(`Trait_${keyword.key}`);
                    let keywordBoxes = WuxCustomTechs.Keywords.map(keyword => `<label class="wuxCustomTechCheckbox"><input type="checkbox" name="${getAttribute(keyword.suffix)}" value="on"><span>${getKeywordTitle(keyword)}</span></label>`).join("");
                    let traitOptions = getUsed("itemTraits").map(value => ({key: value, title: value.split(";").map(trait => WuxDef.GetTitle(trait.trim())).join(", ")}));
                    let effects = "";
                    for (let i = 1; i <= WuxCustomTechs.EffectCount; i++) {
                        effects += buildCustomTechniqueEffect(getAttribute, i, getDefined);
                    }
                    return `<div class="wuxCustomTechGrid">
                            ${WuxSheetMain.CustomInput("hidden", getAttribute("_action"), "wuxCustomTechAction-flag", ` value="0"`)}
                            ${WuxSheetMain.CustomInput("hidden", getAttribute("_trigger"), "wuxCustomTechTrigger-flag", ` value=""`)}
                            ${WuxSheetMain.CustomInput("hidden", getAttribute("_skill"), "wuxCustomTechSkill-flag", ` value="0"`)}
                            ${text("Name", "_name", "Technique name", "wuxCustomTechWide")}
                            ${text("Description", "_flavor", "How it looks when used", "wuxCustomTechWide")}
                            ${select("Action", "_action", WuxTechSections.Sections.filter(section => section.key !== "Other").map(section => ({key: section.key, title: WuxDef.GetTitle(WuxTechSections.GetRepeaterId(section.key))})))}
                            ${select("CR", "_tier", getOptions(["0", "1", "2", "3", "4", "5", "6", "7"]))}
                            ${number(`${WuxDef.GetTitle("Qi")} cost`, "_qi")}
                            ${text("Range", "_range", "1 or 2-5")}
                            ${select("Target", "_target", withNone(getOptions(getUsed("target"))))}
                            ${number("Size or count", "_size")}
                            ${select("Skill", "_skill", withNone(skillOptions))}
                            ${select("Check against", "_coredefense", withNone(defenseOptions), "wuxCustomTechCheck")}
                            ${select("Tone", "_tone", withNone(TechniqueDisplayData.getTones().map(tone => ({key: tone.element, title: `${tone.name} (advantage against ${tone.strongAgainst})`}))), "wuxCustomTechTone")}
                            ${text("Trigger", "_trigger", "What sets it off", "wuxCustomTechWide wuxCustomTechTrigger")}
                        </div>
                        ${buildCustomFold("More costs and limits", getAttribute("_opencosts"), [{title: "Will", attribute: getAttribute("_magic")}, {title: "Harmony", attribute: getAttribute("_boon")}, {title: "Limit", attribute: getAttribute("_limits")}, {title: "Requirement", attribute: getAttribute("_requirement"), isText: true}], `
                            ${select("Will cost", "_magic", [{key: "0", title: "None"}, {key: "1", title: "Magic, by CR"}, {key: "2", title: "Magic, doubled"}])}
                            ${select("Harmony cost", "_boon", getOptions(["0", "1"]))}
                            ${select("Limit", "_limits", withNone(getOptions(getUsed("limits"))))}
                            ${text("Requirement", "_requirement", "What must be true to use it", "wuxCustomTechWide")}`)}
                        ${buildCustomFold("Affinity, accuracy and traits", getAttribute("_opentraits"), [{title: "Affinity", attribute: getAttribute("_affinity")}, {title: "Accuracy", attribute: getAttribute("_impacts")}, {title: "Advantage", attribute: getAttribute("_adv")}, {title: "Gear trait", attribute: getAttribute("_itemtraits")}].concat(WuxCustomTechs.Keywords.map(keyword => ({title: getKeywordTitle(keyword), attribute: getAttribute(keyword.suffix)}))), `
                            ${select("Affinity", "_affinity", withNone(getOptions(getUsed("affinity"))))}
                            ${select("Accuracy", "_impacts", withNone(getOptions(getUsed("impacts")), "Normal"))}
                            ${select("Advantage", "_adv", [{key: "0", title: "Don't ask"}, {key: "1", title: "Ask, 1 to start"}, {key: "2", title: "Ask, 2 to start"}])}
                            ${select("Gear trait", "_itemtraits", withNone(traitOptions))}
                            <div class="wuxCustomTechKeywords"><span class="wuxCustomTechLabel">Keywords</span>${keywordBoxes}</div>`)}
                        <div class="wuxCustomTechBar">Effects</div>
                        <div class="wuxCustomTechText">Once an effect is set, there is room for another below it.</div>
                        ${effects}`;
                },
                // One effect. The next shows once this one does something.
                buildCustomTechniqueEffect = function (getAttribute, index, getDefined) {
                    let getField = field => getAttribute(`_e${index}${field}`);
                    let toOptions = (definitions, prefix) => [{key: "0", title: "Choose"}].concat(definitions.map(definition => ({key: definition.name.replace(prefix, ""), title: definition.getTitle()})));
                    let select = (title, field, options, className) => buildCustomField(title, buildCustomSelect(getField(field), options), className);
                    let statuses = toOptions(getDefined("Status").sort((a, b) => a.getTitle().localeCompare(b.getTitle())), "Stat_");
                    let damageTypes = toOptions(getDefined("DamageType"), "Dmg_");
                    let stats = toOptions(WuxDef.Filter(new DatabaseFilterData("techMods", WuxDef._tech)).sort((a, b) => a.getTitle().localeCompare(b.getTitle())), "");
                    // One list of kinds for each category, all of the same attribute; the stylesheet
                    // shows the chosen category's. A category with a single kind needs no list.
                    let getKindSelect = function (group) {
                        if (group.subgroups.length === 1 && group.subgroups[0].kinds.length === 1) {
                            return "";
                        }
                        let getOptions = kinds => kinds.map(kind => `<option value="${kind.key}">${kind.title}</option>`).join("");
                        let options = group.subgroups.map(subgroup => subgroup.title === "" ? getOptions(subgroup.kinds)
                            : `<optgroup label="${subgroup.title}">${getOptions(subgroup.kinds)}</optgroup>`).join("");
                        return buildCustomField("What", `<select class="wuxInput" name="${getField("kind")}">${options}</select>`, `wuxCustomTechKinds wuxCustomTechKinds${group.key}`);
                    };
                    // The usual amounts for one type of effect, and the formula field its "Custom" opens.
                    // The stylesheet shows the list the chosen kind uses.
                    let getAmountFields = list => `<div class="wuxCustomTechAmounts wuxCustomTechAmounts-${list.key}">
                            ${WuxSheetMain.CustomInput("hidden", getField(`amt${list.key}`), "wuxCustomTechAmounts-flag", ` value="0"`)}
                            ${select("Amount", `amt${list.key}`, list.options)}
                            ${buildCustomField("Custom amount: numbers or stats with ; between them", WuxSheetMain.CustomInput("text", getField("amount"), "wuxInput", ` placeholder="Potency*3; Edge"`), "wuxCustomTechFormula wuxCustomTechWide")}
                        </div>`;
                    let words = WuxSheetMain.CustomInput("text", getField("whattext"), "wuxInput", "");
                    let previous = index > 1 ? WuxSheetMain.CustomInput("hidden", getAttribute(`_e${index - 1}kind`), "wuxCustomTechPrevious-flag", ` value="0"`) : "";
                    return `${previous}${WuxSheetMain.CustomInput("hidden", getField("kind"), "wuxCustomTechKind-flag", ` value="0"`)}
                        <div class="wuxCustomTechEffect">
                            ${WuxSheetMain.CustomInput("hidden", getField("group"), "wuxCustomTechGroup-flag", ` value="0"`)}
                            ${select(`Effect ${index}`, "group", [{key: "0", title: "None"}].concat(WuxCustomTechs.Groups), "wuxCustomTechKind")}
                            ${WuxCustomTechs.Groups.map(getKindSelect).join("")}
                            ${select("When", "when", WuxCustomTechs.Times)}
                            ${select("Who", "who", [{key: "0", title: "Target"}, {key: "Self", title: "You"}])}
                            ${select("Damage type", "whatdamage", damageTypes, "wuxCustomTechDamage")}
                            ${select("Status", "whatstatus", statuses, "wuxCustomTechStatus")}
                            ${select("Terrain", "whatterrain", toOptions(getDefined("TerrainFxType"), "Ter_"), "wuxCustomTechTerrain")}
                            ${select("Stat", "whatstat", stats, "wuxCustomTechStat")}
                            ${select("If it has", "ifstatus", statuses, "wuxCustomTechIfStatus")}
                            ${select("Severity", "ifseverity", ["0", "Low", "Moderate", "High"].map(key => ({key: key, title: key === "0" ? "Choose" : key})), "wuxCustomTechIfSeverity")}
                            ${WuxCustomTechs.AmountLists.map(getAmountFields).join("")}
                            ${buildCustomField(`<span class="wuxCustomTechTextLabel">What it does</span><span class="wuxCustomTechHeightLabel">Height in spaces</span>`, words, "wuxCustomTechWords wuxCustomTechWide")}
                            ${buildCustomFold("More options", getField("open"), [{title: "Extra dice", attribute: getField("dice")}], `
                                ${buildCustomField("Extra dice", WuxSheetMain.CustomInput("number", getField("dice"), "wuxInput", ` min="0" value="0"`))}
                                ${select("Dice type", "die", [{key: "0", title: "d6"}, {key: "P", title: WuxDef.GetTitle("PotencyDice")}].concat(["4", "8", "10", "12"].map(key => ({key: key, title: `d${key}`}))))}
                                ${buildCustomField("Extra words", words, "wuxCustomTechMore wuxCustomTechWide")}`,
                                "wuxCustomTechAmount wuxCustomTechWide", `<span class="wuxCustomTechMoreMark">${buildCustomFoldMark("Extra words", getField("whattext"), true)}</span>`)}
                        </div>`;
                },

                // In the filters' header (buildFilterButtons). Only shown on the Actions page,
                // and hidden when there's nothing to load (Action_FormeLoadCount == 0).
                buildLoadFormeButton = function () {
                    let loadFormeField = WuxDef.GetAttribute("Action_FormeLoadCount");
                    let loadFormeDef = WuxDef.Get("Action_FormeLoad");
                    let button = WuxSheetMain.HiddenField(loadFormeField, WuxSheetMain.Button(loadFormeDef.getAttribute(),
                        `<span class='wuxStyleHeaderButtonIcon'>&#10227;</span>${loadFormeDef.getTitle(`<span name="${loadFormeField}"></span>`)}`,
                        "wuxStyleHeaderButton"));
                    return WuxSheet.PageDisplay("Actions", button);
                },

                printFormTechniqueFullActionDisplay = function () {
                    let techniqueDisplayBuilder = new TechniqueRepeaterDisplayBuilderStarred(WuxDef.Get("Action"));
                    return `<input type="hidden" name="${WuxDef.GetAttribute("Action_Use")}" value="" />
                    <input type="hidden" name="${getActionTypeAttribute("TechName", WuxDef._max)}" value="" />
                    ${techniqueDisplayBuilder.print()}`;
                },

                // Technique catalog for the Inspect Popup's "browse and add a style"
                // flow. Mirrors buildTechniqueSection/printFormTechniqueFullActionDisplay
                // above but: (1) uses its own dedicated "TechPopupValues" repeater
                // (never fused with item data, unlike the item catalog below, which
                // still shares "ItemPopupValues" with the popup's old select-list flow -
                // see TechniqueInspectPopupAttributeHandler, Worker-InspectPopup.js), (2)
                // uses the plain (non-clickable, no rank buttons) TechniqueRepeaterDisplayBuilder
                // instead of the "Usable" clickable subclass, (3) adds a new requirements
                // + select-button section above each card.
                repeatingCatalogTechSection = function () {
                    let repeaterDefinition = WuxDef.Get("TechPopupValues");
                    let repeatingVariable = repeaterDefinition.getVariable();

                    // IsVisible is piggybacked onto TechActionType's max slot, same
                    // mechanism as the live Actions tab.
                    let actionDisplay = WuxSheetMain.HiddenField(getActionTypeAttribute("TechActionType", WuxDef._max),
                        printCatalogTechniqueFullDisplay());
                    // wuxCatalogRepeater adds catalog-only spacing (WCSS-Base.css) on top
                    // of wuxFormeTechRepeater's shared 240px card grid, without touching
                    // the live Actions tab's own use of that class.
                    let displayTechniquesContents = buildRepeater(repeatingVariable, actionDisplay, "wuxFormeTechRepeater wuxCatalogRepeater");

                    return `${displayTechniquesContents}
                    ${WuxSheetMain.Row("&nbsp;")}`;
                },
                printCatalogTechniqueFullDisplay = function () {
                    let techniqueDisplayBuilder = new TechniqueRepeaterDisplayBuilder(WuxDef.Get("Action"));
                    // Display-type header flag is piggybacked onto TechTrueName's max slot.
                    let techDisplayTypeField = getActionTypeAttribute("TechTrueName", WuxDef._max);
                    let headerContent = printCatalogDivider();

                    // Selected-state styling (WCSS-Specialized.css) reads this flag via a
                    // sibling selector on the wuxFeature frame below - the same field the
                    // existing select/add mechanism already toggles
                    // (InspectPopupAttributeHandler.setSelectedItem/clearLastSelectedItem,
                    // Worker-InspectPopup.js), no new wiring needed here. Built manually
                    // instead of techniqueDisplayBuilder.print() so the Select button can
                    // sit inside the frame, below the technique's own content, instead of
                    // as its own section above it.
                    // No Action_Use field here - catalog techniques never get a roll
                    // template set (setTechniqueCatalogInfo calls setTechniqueInfo with
                    // setUse=false), so there's nothing for it to hold.
                    techniqueDisplayBuilder.setHeadContents(printCatalogSelectSection());
                    let cardContent = `<input type="hidden" class="wuxCatalogCard-selected-flag" name="${WuxDef.GetAttribute("Popup_ItemSelectIsOn")}" value="0">
                    <div class="wuxFeature">
                        ${techniqueDisplayBuilder.printCard("")}
                    </div>`;

                    return `<input type="hidden" name="${getActionTypeAttribute("TechName", WuxDef._max)}" value="" />
                    ${WuxSheetMain.HiddenFieldToggle(techDisplayTypeField, headerContent, cardContent)}`;
                },
                // Sits in the card's header, under the title row (see
                // printCatalogTechniqueFullDisplay above). A technique from a group the
                // player doesn't meet the requirements of shows them in a red strip
                // above the button, and a perk technique its Perk Point cost in a quiet
                // gold line (Popup_ItemSelectDisplay, its Status and _info slots, written
                // by writeCatalogLock, Worker-InspectPopup.js).
                printCatalogSelectSection = function () {
                    let selectField = getActionTypeAttribute("TechRequirement", WuxDef._max);
                    // The select button only makes sense while browsing to add a new
                    // style. Can't gate this on Popup_InspectShowAdd directly - Roll20
                    // silently rescopes any field name referenced inside a <fieldset
                    // class="repeating_x"> to a per-row attribute, even ones meant to be
                    // global, so a bare global reference here never reflects the real
                    // value. TechRequirement's base slot carries a row-scoped "can
                    // select" flag instead, computed once outside the HTML and written
                    // per row (setTechniqueRequirement, WJS-Service.js).
                    let canSelectField = getActionTypeAttribute("TechRequirement");
                    let selectButton = WuxSheetMain.HiddenField(canSelectField,
                        WuxSheetMain.Button(selectField, printCatalogSelectLabel(), "wuxCatalogSelectButton"));
                    let displayDef = WuxDef.Get("Popup_ItemSelectDisplay");
                    return `<div class="wuxCatalogSelectSection">
                        <input type="hidden" class="wuxCatalogLock-flag" name="${displayDef.getAttribute("Status")}" value="0">
                        <div class="wuxCatalogLock"><span class="wuxCatalogLockIcon"></span><span name="${displayDef.getAttribute()}"></span></div>
                        <input type="hidden" class="wuxCatalogCost-flag" name="${displayDef.getAttribute(WuxDef._info)}" value="0">
                        <div class="wuxCatalogCost"><span class="wuxCatalogCostIcon"></span><span name="${displayDef.getAttribute(WuxDef._info)}"></span></div>
                        ${selectButton}
                    </div>`;
                },
                // The Select button's label: "Select", or "Selected" once the card's
                // selected flag (in front of the card) is on.
                printCatalogSelectLabel = function () {
                    return `<span class="wuxCatalogSelectOff">Select</span><span class="wuxCatalogSelectOn">&#10003; Selected</span>`;
                },
                // A catalog section's divider, for both catalogs: a small kicker above
                // (an item's group, or whether the player meets a technique group's
                // requirements), the title (an item category, or the requirements),
                // and a note at the far end (how many items, a perk's cost). The worker
                // writes them to Popup_ItemSelectDisplay, its _max and its _info, and
                // the kicker's colour to its Status slot: "met", "locked" or "0"
                // (writeCatalogDivider, Worker-InspectPopup.js).
                printCatalogDivider = function () {
                    let displayDef = WuxDef.Get("Popup_ItemSelectDisplay");
                    return `<input type="hidden" class="wuxCatalogDivider-flag" name="${displayDef.getAttribute("Status")}" value="0">
                    <div class="wuxCatalogDivider">
                        <span class="wuxCatalogDividerKicker"><span class="wuxCatalogDividerIcon"></span><span name="${displayDef.getAttribute(WuxDef._max)}"></span></span>
                        <div class="wuxCatalogDividerRow">
                            <span class="wuxCatalogDividerTitle" name="${displayDef.getAttribute()}"></span>
                            <span class="wuxCatalogDividerRule"></span>
                            <span class="wuxCatalogDividerNote" name="${displayDef.getAttribute(WuxDef._info)}"></span>
                        </div>
                    </div>`;
                },

                // In a divider on the shop's first page: what was chosen for its part, and a
                // button for each sub category to choose from.
                printShopChoices = function () {
                    let shopDef = WuxDef.Get("Popup_CraftShop");
                    let choices = Array.from({length: WuxCrafting.ShopChoices}, (empty, index) => index + 1).map(i =>
                        `<input type="hidden" class="wuxShopChoice-flag" name="${shopDef.getAttribute(`pick${i}`)}" value="0">`
                        + WuxSheetMain.Button(shopDef.getAttribute(`pickgo${i}`), `<span name="${shopDef.getAttribute(`pick${i}`)}"></span>`, "wuxShopChoice")).join("");
                    return `<div class="wuxShopChoices">
                        <input type="hidden" class="wuxShopChosen-flag" name="${shopDef.getAttribute("chosen")}" value="0">
                        <div class="wuxShopChosen"><span name="${shopDef.getAttribute("chosen")}"></span></div>
                        ${choices}</div>`;
                },

                // Item catalog for the Inspect Popup's "browse and add an item" flow.
                // Mirrors repeatingCatalogTechSection above but: (1) uses the shared
                // "ItemPopupValues" repeater (see ItemInspectPopupAttributeHandler,
                // Worker-InspectPopup.js), (2) gates each card's visibility on the real
                // ItemIsVisible attribute instead of a piggybacked slot, since items have
                // no other field that already needed piggybacking, (3) no tier-group
                // headers or Select button yet - selection/adding for the new full-card
                // display is a later pass (see printCatalogItemFullDisplay below).
                repeatingCatalogItemSection = function () {
                    let repeaterDefinition = WuxDef.Get("ItemPopupValues");
                    let repeatingVariable = repeaterDefinition.getVariable();

                    let actionDisplay = WuxSheetMain.HiddenField(getActionTypeAttribute("ItemIsVisible"), printCatalogItemFullDisplay());
                    // wuxItemPopupRepeater (not wuxFormeTechRepeater) - its own pre-built
                    // 240px card grid + full-width group-divider rule already exists
                    // (WCSS-Base.css), keyed to Popup_ItemSelectType's value - see
                    // printCatalogItemFullDisplay below.
                    let displayItemsContents = buildRepeater(repeatingVariable, actionDisplay, "wuxItemPopupRepeater wuxCatalogRepeater");

                    return `${displayItemsContents}
                    ${WuxSheetMain.Row("&nbsp;")}`;
                },
                printCatalogItemFullDisplay = function () {
                    let itemDisplayBuilder = new ItemRepeaterDisplayBuilder(WuxDef.Get("Action"));
                    // Group-divider rows are marked via Popup_ItemSelectType == "0" - the
                    // shared inventory-popup convention every InspectPopupAttributeHandler
                    // subclass's base setInventoryItemData already writes (isTitle ? "0" :
                    // "on") - and Popup_ItemSelectDisplay carries the divider's label text
                    // (also already written by that same base method). Matches the
                    // existing .wuxItemPopupRepeater CSS (WCSS-Base.css) built for this
                    // exact toggle, instead of inventing a new piggyback field.
                    let itemSelectTypeField = WuxDef.GetAttribute("Popup_ItemSelectType");
                    let headerContent = printCatalogDivider() + printShopChoices();
                    // While shopping for a crafting project, the button says how many it picks.
                    let shopAmount = `<span class="wuxShopAmount" name="${WuxDef.GetAttribute("Popup_CraftShop", "amount")}"></span>`;
                    // Selected-state styling (WCSS-Specialized.css) reads this flag via a
                    // sibling selector, same as the technique catalog's own card
                    // (printCatalogTechniqueFullDisplay) - set by updateItemSelectedQuantity
                    // (Worker-InspectPopup.js) whenever the quantity field below goes
                    // above/back to 0.
                    let selectedFlag = `<input type="hidden" class="wuxCatalogCard-selected-flag" name="${WuxDef.GetAttribute("Popup_ItemSelectIsOn")}" value="0">`;
                    // Select puts the item in the cart with an amount of 1, or takes it
                    // out again (toggleItemSelected, Worker-InspectPopup.js, on
                    // Popup_ItemSelectCount's "2" slot); the amount is changed in the
                    // Selected sidebar. The count itself stays on the row, hidden, so
                    // the worker can tell whether the card is in the cart.
                    itemDisplayBuilder.setHeadContents(`<div class="wuxCatalogSelectSection">
                        <input type="hidden" name="${WuxDef.GetAttribute("Popup_ItemSelectCount")}" value="0">
                        ${WuxSheetMain.Button(WuxDef.GetAttribute("Popup_ItemSelectCount", "2"), printCatalogSelectLabel() + shopAmount, "wuxCatalogSelectButton")}
                    </div>${printCatalogCraftSection()}`);
                    let cardContent = `${selectedFlag}
                    <div class="wuxFeature">
                        ${itemDisplayBuilder.printCard(printCatalogItemTechniqueSection())}
                    </div>`;
                    // HiddenFieldToggle shows param2 when the field is non-"0" ("on" for a
                    // real item) and param3 when "0" (a divider row).
                    return WuxSheetMain.HiddenFieldToggle(itemSelectTypeField, cardContent, headerContent);
                },
                // In the popup's crafting mode, in place of the Select button: a Select button
                // of its own, which sets the item up beside the cards (printCraftSetup) and
                // puts nothing in a cart; then whether the character can make the item, its
                // check, work, needs and what is missing (Popup_CraftCard,
                // CraftingInspectPopupAttributeHandler in Worker-InspectPopup.js). CSS hides
                // it in every other catalog, where a reused row can still hold an old one.
                printCatalogCraftSection = function () {
                    let cardDef = WuxDef.Get("Popup_CraftCard");
                    let line = (label, suffix) => `<div class="wuxCraftCardLine"><span class="wuxCraftCardLabel">${label}</span>
                        <span class="wuxCraftCardText" name="${cardDef.getAttribute(suffix)}"></span></div>`;
                    // A line for each thing missing. The number missing shows the first so many (wuxCraftMissFor-<number>).
                    let maxMissing = WuxCrafting.GetMaxMissing();
                    let missing = "";
                    for (let i = 1; i <= maxMissing; i++) {
                        let numbers = Array.from({length: maxMissing - i + 1}, (empty, index) => `wuxCraftMissFor-${i + index}`).join(" ");
                        missing += `<div class="wuxCraftMiss ${numbers}"><span name="${cardDef.getAttribute(`missing${i}`)}"></span></div>`;
                    }
                    return `<div class="wuxCraftCardPick">
                        ${WuxSheetMain.Button(cardDef.getAttribute("pick"), printCatalogSelectLabel(), "wuxCatalogSelectButton")}
                    </div>
                    <div class="wuxCraftCard">
                        <input type="hidden" class="wuxCraftCardState-flag" name="${cardDef.getAttribute("state")}" value="0">
                        <div class="wuxCraftCardStatus"><span name="${cardDef.getAttribute("status")}"></span></div>
                        ${line("Check", "check")}
                        ${line("Work", "work")}
                        ${line("Needs", "needs")}
                        <input type="hidden" class="wuxCraftCardMissing-flag" name="${cardDef.getAttribute("missing")}" value="0">
                        <div class="wuxCraftCardMissing"><div class="wuxCraftCardLine"><span class="wuxCraftCardLabel">Missing</span>
                            <div class="wuxCraftCardText">${missing}</div></div></div>
                    </div>`;
                },
                // An item card's technique, always shown when the item has one: its
                // has-a-technique flag is piggybacked onto ItemName's max slot under
                // itemBaseDefName ("Action" for the item catalog, "Gear" for the Gear
                // page's owned items). The technique's own fields are "Action"-prefixed
                // in both. The item catalog writes them with the card
                // (ItemInspectPopupAttributeHandler.setInventoryItemData), the Gear page
                // when a row is opened (listenerPopulateItemTechniqueOnOpen,
                // WuxGS-Backend.js).
                printCatalogItemTechniqueSection = function (itemBaseDefName) {
                    let techniqueDisplayBuilder = new TechniqueRepeaterDisplayBuilder(WuxDef.Get("Action"));
                    let hasTechniqueField = WuxDef.Get(itemBaseDefName ?? "Action").getAttribute(`-${WuxDef.GetVariable("ItemName", WuxDef._max)}`);

                    // Divider between the item's own info and its associated technique.
                    let divider = `<div class="wuxItemTechniqueDivider">Technique</div>`;

                    // Framed panel inside the item card (WCSS-Footer.css, wuxFeatInner).
                    // The flag in front of it carries the technique's action type: a
                    // Passive item technique shows only its effects (no divider, title,
                    // cost strip, trigger, traits or flavor text - WCSS-Footer.css,
                    // wuxItemTechPassive-flag). Items only: the technique catalog and
                    // the Actions tab don't use this section.
                    let passiveFlag = `<input type="hidden" class="wuxItemTechPassive-flag" name="${techniqueDisplayBuilder.getActionTypeAttribute("TechDisplayType")}" value="0">`;
                    let techniqueContent = `${passiveFlag}<div class="wuxFeatInner">
                        ${divider}
                        ${techniqueDisplayBuilder.printHeaderBlock()}
                        ${techniqueDisplayBuilder.printInfoBlock()}
                    </div>`;

                    return WuxSheetMain.HiddenField(hasTechniqueField, techniqueContent);
                },

                getActionTypeAttribute = function (attribute, suffix) {
                    let baseDefinition = WuxDef.Get("Action");
                    return baseDefinition.getAttribute(`-${WuxDef.GetVariable(attribute, suffix)}`);
                },

                // A card listing the learned styles, one line each with remove, laid
                // out like the inspect popup's Selected sidebar but in the page's dark
                // look (wuxLearnedStyles, WCSS-Footer.css "Styles page").
                styleListSection = function (repeatingSectionName) {
                    let repeatingDef = WuxDef.Get(repeatingSectionName);
                    let styleIsVisibleAttr = WuxDef.GetAttribute("Action_StyleIsVisible");
                    let repeaterContent = buildRepeater(repeatingDef.getVariable(), addStyleListRepeaterContents(), "wuxLearnedStyleRepeater");
                    return DisplayCoreCharacterSheet.Card(`${WuxSheetMain.Header(repeatingDef.getTitle())}
                        <div class="wuxLearnedStyles">
                        ${WuxSheetMain.HiddenFieldToggle(styleIsVisibleAttr, repeaterContent,
                            `<div class="wuxLearnedStylesEmpty">No styles learned yet. Pick a filter to find some.</div>`)}
                        </div>`);
                },

                // Full technique card for each learned style, mirroring the technique
                // catalog's card (printCatalogTechniqueFullDisplay) but: (1) built
                // directly rather than the catalog's HiddenFieldToggle header/action-type
                // gate, since every RepeatingStyles row is always a technique (no header
                // rows, no item-catalog fusion); (2) effects (everything below flavor
                // text - Core/OnEnter/Check/End/WillBreak/Enhancement effects) start
                // hidden behind a TechShowEffects toggle instead of always showing, since
                // a full page of already-learned styles would otherwise be very long;
                // (3) no Select button (there's nothing to select - it's already
                // learned) - Delete replaces the old Inspect button, moved below the
                // effects section.
                // TechniqueDataAttributeHandler.setTechniqueInfo populates every field
                // read here (performAddItem, Worker-InspectPopup.js, for newly-learned
                // styles; WuxWorkerStyles.RefreshStyleListDisplay backfills existing
                // rows) - Roll20 auto-scopes them to "RepeatingStyles" from the
                // surrounding fieldset, same as the catalog's own fields do for
                // "TechPopupValues".
                addStyleListRepeaterContents = function () {
                    let techniqueDisplayBuilder = new TechniqueRepeaterDisplayBuilder(WuxDef.Get("Action"));
                    let showEffectsAttr = techniqueDisplayBuilder.getActionTypeAttribute("TechShowEffects");
                    let deleteDef = WuxDef.Get("Forme_Delete");

                    let effectsContent = `${techniqueDisplayBuilder.printCoreEffects()}
                        ${techniqueDisplayBuilder.printOnEnter()}
                        ${techniqueDisplayBuilder.printCheckEffects()}
                        ${techniqueDisplayBuilder.printEndEffects()}
                        ${techniqueDisplayBuilder.printWillBreakEffects()}`;

                    // A Selected-sidebar line (wuxCartSlot): caret, name and remove;
                    // opening it (TechShowEffects) shows the full technique card.
                    return `<div class="wuxCartSlot wuxLearnedSlot">
                        <input type="checkbox" class="wuxCartOpen" name="${showEffectsAttr}">
                        <div class="wuxCartSlotHead">
                            <span class="wuxCartCaret"></span>
                            <span class="wuxCartName" name="${techniqueDisplayBuilder.getActionTypeAttribute("TechName")}"></span>
                            <div class="wuxCartRemove" title="${deleteDef.getTitle()}"><input type="checkbox" class="wuxCartRemoveBox" name="${deleteDef.getAttribute()}"><span>&times;</span></div>
                        </div>
                        <div class="wuxCartDetails wuxLearnedDetails">
                            <div class="wuxFeature">
                                ${techniqueDisplayBuilder.printAccentFlag()}
                                <div class="wuxFeatCard">
                                ${techniqueDisplayBuilder.printHeaderBlock()}
                                <div class="wuxFeatureInfoDisplayBlock">
                                    ${techniqueDisplayBuilder.printTrigger()}
                                    ${techniqueDisplayBuilder.printTraits()}
                                </div>
                                <div class="wuxFeatureInfoDisplayBlock">${effectsContent}</div>
                                </div>
                            </div>
                        </div>
                    </div>`;
                },

                buildRepeater = function (repeaterName, repeaterData, extraClass) {
                    return `<div class="wuxNoRepControl wuxRepeatingFlexSection${extraClass != undefined ? ` ${extraClass}` : ""}">
                        <fieldset class="${repeaterName}">
                            ${repeaterData}
                        </fieldset>
                    </div>`;
                }

            return {
                Print: print,
                RepeatingCatalogTechSection: repeatingCatalogTechSection,
                RepeatingCatalogItemSection: repeatingCatalogItemSection,
                PrintCatalogItemTechniqueSection: printCatalogItemTechniqueSection
            }
        }());

    return {
        Print: print,
        RepeatingCatalogTechSection: MainContentData.RepeatingCatalogTechSection,
        RepeatingCatalogItemSection: MainContentData.RepeatingCatalogItemSection,
        PrintCatalogItemTechniqueSection: MainContentData.PrintCatalogItemTechniqueSection
    };
}());

// The Styles page: one card per skill that holds styles (the Active and Social
// skills, WuxStyleSets.GetSkillGroups), plus a General card for styles that need
// no skill. Every card in a row is the same height. A taken skill's card lists the
// styles learned under it; an untaken one says how many it would unlock. Browse
// (or Preview) opens the style popup on that skill (WuxWorkerInspectPopup.
// OpenSkillStyles). The look is under .wuxStylesPage (WCSS-Footer.css, "Styles page").
// A style's rows are written once per card it sorts under and shown by its learned
// flag (its TechAutoFilter definition's _learn), which WuxWorkerStyles.RefreshStyleFlags
// keeps in step with the Learned Styles rows (RepeatingStyleSets).
var DisplayStylesPage = DisplayStylesPage || (function () {
    'use strict';

    var
        skillDatabase = undefined,

        print = function (sheetsDb) {
            skillDatabase = sheetsDb.skills;
            return WuxSheet.PageDisplay("Styles", `<div class="wuxStyledPage wuxStylesPage">${WuxSheetMain.Build(buildPage())}</div>`);
        },

        buildPage = function () {
            let points = `<div class="wuxStylesPoints">
                ${WuxSheetMain.SlotDisplay("Skill Pts", WuxDef.GetAttribute("Skill", WuxDef._error), WuxDef.GetAttribute("Skill"), WuxDef.GetAttribute("Skill", WuxDef._max))}
                ${WuxSheetMain.PoolPointsDisplay("Style Pts", "Technique")}
            </div>`;
            let sections = buildSection(WuxDef.GetTitle("Forme_GeneralStyles"), [buildGeneralCard()]);
            sections += WuxStyleSets.GetSkillGroups().map(entry =>
                buildSection(entry.group.getTitle(), entry.skills.map(skill => buildSkillCard(skill)))).join("");
            sections += getWorldSkillGroups().map(entry =>
                buildSection(entry.group.getTitle(), entry.skills.map(skill => buildSkillCard(skill, false)))).join("");
            return WuxSheetMain.PageCard(WuxDef.Get("Page_Styles"), `${points}${sections}${buildStyleSetRepeater()}`, buildSkillsHelp());
        },

        // The page's help also covers skills, as this is the only page to set them on.
        buildSkillsHelp = function () {
            let expertiseDef = WuxDef.Get("SkillExpertise");
            return `${WuxDefinition.TooltipDescription(WuxDef.Get("Page_Skills"))}
                <div class="wuxDescription"><strong>${expertiseDef.getTitle()}.</strong> ${expertiseDef.getDescription(" ")}</div>`;
        },

        // The World skills hold no styles; their cards show the skill, its rules and
        // basic techniques. Same grouping as GetSkillGroups (WJS-StyleSets.js), in this
        // page's own order (any group not listed goes last).
        getWorldSkillGroups = function () {
            const pageOrder = ["Perception", "Device", "Craft"];
            let getPlace = entry => {
                let index = pageOrder.indexOf(entry.group.getTitle());
                return index === -1 ? pageOrder.length : index;
            };
            let skillDefinitions = WuxDef.Filter([new DatabaseFilterData("group", "Skill")]);
            return WuxDef.Filter([new DatabaseFilterData("group", "SkillGroup"), new DatabaseFilterData("subGroup", "WorldSkills")])
                .map(function (groupDefinition) {
                    let skills = [];
                    skillDefinitions.forEach(function (skillDefinition) {
                        if (skillDefinition.subGroup === groupDefinition.getTitle() && !skills.some(skill => skill.getTitle() === skillDefinition.getTitle())) {
                            skills.push(skillDefinition);
                        }
                    });
                    return {group: groupDefinition, skills: skills};
                }).filter(entry => entry.skills.length > 0)
                .sort((a, b) => getPlace(a) - getPlace(b));
        },

        buildSection = function (title, cards) {
            return `<div class="wuxStylesSection">
                <div class="wuxStylesSectionTitle">${title}</div>
                <div class="wuxStylesGrid">${cards.join("")}</div>
            </div>`;
        },

        // A skill's card. The taken flag (its _rank) shows the learned list and the
        // Expertise toggle, or the locked note while the skill isn't taken.
        buildSkillCard = function (skillDefinition, hasStyles) {
            hasStyles = hasStyles !== false;
            let skill = skillDatabase.get(skillDefinition.getTitle());
            let rankAttr = skillDefinition.getAttribute(WuxDef._rank);
            let styleKeys = WuxStyleSets.GetStylesForSkill(skillDefinition.getTitle());
            let attributes = skill != undefined ? [skill.abilityScore, skill.abilityScore2]
                .filter(score => score != undefined && score !== "" && score !== "None")
                .map(score => WuxDef.GetAbbreviation(score)).join("/") : "";
            let blurb = skill == undefined ? "" : skill.styleDescription !== "" ? skill.styleDescription : skill.quickDescription;
            let styleBody = hasStyles ? `<div class="wuxStyleSkillBody">
                        <div class="wuxStyleSkillLearned">${buildLearnedList(skillDefinition, styleKeys)}</div>
                        <div class="wuxStyleSkillLocked">${styleKeys.length} ${styleKeys.length === 1 ? "Style requires" : "Styles require"} this skill</div>
                    </div>
                    ${buildFoot(skillDefinition, styleKeys.length)}` : "";

            return `<div class="wuxStyleSkillCard">
                <input type="hidden" class="wuxStyleSkillTaken-flag" name="${rankAttr}" value="0">
                <div class="wuxStyleSkillInner">
                    <div class="wuxStyleSkillHead">
                        <div class="wuxStyleSkillTake" title="Take this skill"><input type="checkbox" name="${rankAttr}"><span class="wuxStyleSkillTakeBox"></span><span class="wuxStyleSkillName">${skillDefinition.getTitle()}</span></div>
                        <span class="wuxStyleSkillAttrs">${attributes}</span>
                        <span class="wuxStyleSkillBonus">${WuxSheetMain.EvaluatedSpan(skillDefinition.getAttribute(), skillDefinition.getAttribute(WuxDef._evaluation))}</span>
                    </div>
                    ${buildExpertiseRow(skillDefinition)}
                    <div class="wuxStyleSkillBlurb">${blurb}</div>
                    <div class="wuxStyleSkillInfo">
                        ${buildRulesSection(skillDefinition, skill)}
                        ${buildBasicTechniquesSection(skillDefinition)}
                    </div>
                    ${styleBody}
                </div>
            </div>`;
        },

        // Expertise, once the skill is taken: the sheet's on/off switch, then the "i"
        // badge (wuxSwitchRowInfo, as on the Language page) that opens Skill Expertise in the Manual (listenerOpenManualForSkillExpertise,
        // WuxGS-Backend.js).
        buildExpertiseRow = function (skillDefinition) {
            let expertiseDef = WuxDef.Get("SkillExpertise");
            return `<div class="wuxStyleSkillRanks wuxSwitchRow">
                <label class="wuxSidebarSwitch wuxStyleExpertiseSwitch">
                    <input type="checkbox" name="${skillDefinition.getAttribute(WuxDef._expertise)}">
                    <span class="wuxSidebarSwitchFace">${expertiseDef.getTitle()}</span>
                </label>
                ${WuxSheetMain.Button(expertiseDef.getAttribute(WuxDef._moreinfo), `<span class="wuxHeaderInfoIcon">i</span>`, "wuxManualButton wuxHeaderManualButton wuxSwitchRowInfo")}
            </div>`;
        },

        // A closed section of a skill card: a toggle (its own checkbox, so it stays open
        // or closed per character) over contents shown only while it's checked.
        buildInfoSection = function (attribute, title, contents) {
            return `<div class="wuxStyleSkillSection">
                <input type="checkbox" class="wuxStyleSkillSectionToggle" name="${attribute}">
                <div class="wuxStyleSkillSectionHead"><span class="wuxStyleSkillSectionCaret"></span>${title}</div>
                <div class="wuxStyleSkillSectionBody">${contents}</div>
            </div>`;
        },

        // The skill's own description, then each definition its Rules column names
        // (Skills.json), with that definition's title and every paragraph.
        buildRulesSection = function (skillDefinition, skill) {
            if (skill == undefined) {
                return "";
            }
            let paragraphs = skill.descriptions.filter(text => text != undefined && ("" + text).trim() !== "")
                .map(text => `<div class="wuxStyleSkillRuleText">${text}</div>`).join("");
            let rules = (skill.rules || []).map(function (name) {
                let definition = WuxDef.Get(name);
                if (definition == undefined || definition.descriptions == undefined) {
                    console.log(`Styles page: ${skillDefinition.getTitle()} names an unknown rule ${name}`);
                    return "";
                }
                let text = definition.descriptions.filter(line => line != undefined && ("" + line).trim() !== "")
                    .map(line => `<div class="wuxStyleSkillRuleText">${line}</div>`).join("");
                return `<div class="wuxStyleSkillRule"><div class="wuxStyleSkillRuleTitle">${definition.getTitle()}</div>${text}</div>`;
            }).join("");
            return buildInfoSection(skillDefinition.getAttribute("_rulesopen"), "Rules", `${paragraphs}${rules}`);
        },

        // The Basic techniques (technique set "Basic") rolled with this skill: named
        // directly, or by its skill group ("Persuade:group").
        getBasicTechniques = function (skillDefinition) {
            let title = skillDefinition.getTitle();
            let groupRule = `${skillDefinition.subGroup}:group`;
            return WuxTechs.Filter(new DatabaseFilterData("style", "Basic")).filter(function (technique) {
                if (technique == undefined || technique.techSet !== "Basic" || technique.skill == undefined) {
                    return false;
                }
                let skills = ("" + technique.skill).split(";").map(name => name.trim());
                return skills.includes(title) || skills.includes(groupRule);
            });
        },

        // Static technique cards, the same builder the Manual uses (no roll button).
        buildBasicTechniquesSection = function (skillDefinition) {
            let techniques = getBasicTechniques(skillDefinition);
            if (techniques.length === 0) {
                return "";
            }
            let cards = techniques.map(function (technique) {
                let builder = new TechniqueDisplayBuilder(new TechniqueDisplayData(technique));
                builder.setFeatureBonusClasses("wuxActionFeature");
                return `<div class="wuxStyleSkillTechCard">${builder.print()}</div>`;
            }).join("");
            return buildInfoSection(skillDefinition.getAttribute("_basicopen"), `Basic Techniques (${techniques.length})`, cards);
        },

        // General styles need no skill, so their card is always open.
        buildGeneralCard = function () {
            let generalDefinition = WuxDef.Get("Forme_GeneralStyles");
            let styleKeys = WuxStyleSets.GetStylesForSkill(WuxStyleSets.General);
            return `<div class="wuxStyleSkillCard wuxStyleSkillCardGeneral">
                <div class="wuxStyleSkillInner">
                    <div class="wuxStyleSkillHead">
                        <span class="wuxStyleSkillName">${generalDefinition.getTitle()}</span>
                        <span class="wuxStyleSkillAttrs">No skill needed</span>
                    </div>
                    <div class="wuxStyleSkillBlurb">${generalDefinition.getDescription()}</div>
                    <div class="wuxStyleSkillBody">
                        <div class="wuxStyleSkillLearned">${buildLearnedList(generalDefinition, styleKeys)}</div>
                    </div>
                    ${buildFoot(generalDefinition, styleKeys.length)}
                </div>
            </div>`;
        },

        // The card's styles, each shown once learned (its _learn flag): its name opens
        // the style popup on its Learned tab (_view, WuxWorkerInspectPopup.OpenLearnedStyle),
        // × forgets it (_remove). countAttr (the card's _stylecount) shows the empty note.
        buildLearnedList = function (cardDefinition, styleKeys) {
            let countAttr = cardDefinition.getAttribute("_stylecount");
            let rows = styleKeys.map(function (key) {
                let styleDefinition = WuxDef.Get(key);
                if (styleDefinition == undefined) {
                    return "";
                }
                return `<input type="hidden" class="wuxStyleLearnedRow-flag" name="${styleDefinition.getAttribute(WuxDef._learn)}" value="0">
                    <div class="wuxStyleLearnedRow">
                        ${WuxSheetMain.Button(styleDefinition.getAttribute("_view"),
                            `<span class="wuxStyleLearnedName">${styleDefinition.getTitle()}</span><span class="wuxStyleLearnedOpen">View</span>`, "wuxStyleLearnedView")}
                        <div class="wuxCartRemove" title="Forget this style"><input type="checkbox" class="wuxCartRemoveBox" name="${styleDefinition.getAttribute("_remove")}"><span>&times;</span></div>
                    </div>`;
            }).join("");
            return `${rows}
                <input type="hidden" class="wuxStyleSkillEmpty-flag" name="${countAttr}" value="0">
                <div class="wuxStyleSkillEmpty">No styles learned yet</div>`;
        },

        // How many of the card's styles are learned, and the button to the popup.
        buildFoot = function (cardDefinition, total) {
            let countAttr = cardDefinition.getAttribute("_stylecount");
            return `<div class="wuxStyleSkillFoot">
                <span class="wuxStyleSkillCount"><span name="${countAttr}">0</span> of ${total} ${total === 1 ? "style" : "styles"}</span>
                ${WuxSheetMain.Button(cardDefinition.getAttribute("_stylebrowse"),
                    `<span class="wuxStyleBrowseOn">Browse</span><span class="wuxStyleBrowseOff">Preview</span>`, "wuxStyleBrowseButton")}
            </div>`;
        },

        // The Learned Styles rows (RepeatingStyleSets) are the record of what's learned;
        // the page shows them through the style flags, so the section itself is hidden.
        buildStyleSetRepeater = function () {
            return `<div class="wuxHiddenFields">
                <fieldset class="${WuxDef.GetVariable("RepeatingStyleSets")}">
                    <input type="hidden" name="${WuxDef.GetAttribute("Forme_Name")}" value="">
                    <input type="hidden" name="${WuxDef.GetAttribute("Forme_StyleTitle")}" value="">
                    <input type="hidden" name="${WuxDef.GetAttribute("Forme_StyleTechniques")}" value="">
                </fieldset>
                ${WuxSheetMain.Input("hidden", WuxDef.GetAttribute("Action_StyleIsVisible"), "0")}
            </div>`;
        }
    ;
    return {
        Print: print
    };
}());

var DisplayPopups = DisplayPopups || (function () {
    'use strict';

    var
        print = function (sheetsDb) {
            let output = "";
            output += printInspectionPopup(sheetsDb != undefined ? sheetsDb.job : undefined);
            return printBasePopupSheet(output) + printManualPopupOverlay() + printSkillConfirmOverlay() + printCreationConfirmOverlay() + printBuyItemOverlay() + printAdvanceGainsOverlay() + printJobSwapOverlay(sheetsDb != undefined ? sheetsDb.job : undefined)
                + WuxCharacterSheetBuilders.PrintInfluencePopupOverlay(WuxDef.Get("Soc_Personality"), "PersonalityType")
                + WuxCharacterSheetBuilders.PrintInfluencePopupOverlay(WuxDef.Get("Soc_Motivation"), "MotivationType");
        },

        printBasePopupSheet = function (contents) {
            let popupActiveAttr = WuxDef.GetAttribute("Popup_PopupActive");
            contents = `<div class="wuxPopupOverlay">
                <input type="checkbox" class="wuxInput wuxPopupOverlayClose" name="${popupActiveAttr}" value="0" />
                ${contents}
            </div>`;

            return `${WuxSheetMain.PopupField(popupActiveAttr, contents)}
            ${printSubMenuOverlay()}`;
        },

        printSubMenuOverlay = function () {
            let submenuActiveAttr = WuxDef.GetAttribute("Popup_SubMenuActive");
            return WuxSheetMain.HiddenField(submenuActiveAttr, `<div class="wuxSubMenuOverlay">
            ${WuxSheetMain.Input("hidden", WuxDef.GetAttribute("Popup_SubMenuActiveId"), "")}
            ${WuxSheetMain.Input("checkbox", submenuActiveAttr, "0")}
            </div>`);
        },

        printInspectionPopup = function (jobsDictionary) {
            return buildBasePopup(WuxDef.GetAttribute("Popup_InspectPopupActive"), InspectionPopup.Print(jobsDictionary), InspectionPopup.PrintHeader(), "wuxInspectPopup");
        },

        // The Manual is its own independent overlay, not nested inside the shared
        // Popup_PopupActive wrapper printBasePopupSheet builds for the Inspect
        // popup - its own colocated wuxPopupOverlay/backdrop-click, gated by its own
        // Popup_ManualActive flag alone. Opening it (e.g. a technique's More Info
        // button while an Inspection Popup is open) never has to touch
        // Popup_PopupActive/Popup_InspectPopupActive, and closing it can't cascade
        // into closing whatever's underneath - it just layers on top and, once
        // closed, reveals whatever was already there untouched. WCSS-Footer.css gives
        // wuxManualPopupOverlay/wuxManualPopup a higher z-index than the shared
        // overlay so it renders above Inspect/Filter when both happen to be open.
        // Title is a static string (WuxDef.GetTitle, not a bound span) since unlike
        // Popup_PopupName - shared across several differently-titled popup types -
        // the Manual's own header text never changes.
        printManualPopupOverlay = function () {
            let manualActiveAttr = WuxDef.GetAttribute("Popup_ManualActive");
            let contents = `<div class="wuxPopupOverlay wuxManualPopupOverlay">
                <input type="checkbox" class="wuxInput wuxPopupOverlayClose" name="${manualActiveAttr}" value="0" />
                ${ManualPopup.PrintDefaultFlag()}
                <div class="wuxPopup wuxManualPopup">
                    <div class="wuxPopupHeader">
                        <span class="wuxPopupInnerHeader">${WuxDef.GetTitle("Popup_ManualName")}</span>
                        ${ManualPopup.PrintHeader()}
                        ${WuxSheetMain.Button(manualActiveAttr, "Back", "wuxPopupClose")}
                    </div>
                    ${ManualPopup.Print()}
                </div>
            </div>`;
            return WuxSheetMain.PopupField(manualActiveAttr, contents);
        },

        // The warning before a skill that styles or awakenings need is untaken (WuxWorkerSkills.
        // UpdateBuildPoints puts the skill back and opens this). Its own overlay, above
        // the others like the Manual's. Keep Skill closes it (the same field as the
        // flag); the other button untakes the skill and removes what's listed
        // (WuxWorkerStyles.ConfirmUntakeSkill). The worker writes the title (_max), the
        // styles and awakenings to remove (_info) and the ones kept because another skill holds them
        // ("kept", "0" hides that line).
        printSkillConfirmOverlay = function () {
            let confirmDef = WuxDef.Get("Popup_SkillConfirm");
            let activeAttr = confirmDef.getAttribute();
            let keptAttr = confirmDef.getAttribute("kept");
            let contents = `<div class="wuxPopupOverlay wuxSkillConfirmOverlay">
                <div class="wuxSkillConfirm">
                    <span class="wuxSkillConfirmTitle" name="${confirmDef.getAttribute(WuxDef._max)}"></span>
                    <div class="wuxSkillConfirmText">${confirmDef.getDescription()}</div>
                    <div class="wuxSkillConfirmLabel">Removed</div>
                    <div class="wuxSkillConfirmList"><span name="${confirmDef.getAttribute(WuxDef._info)}"></span></div>
                    ${WuxSheetMain.HiddenField(keptAttr, `<div class="wuxSkillConfirmLabel">Kept, another skill you have holds them</div>
                        <div class="wuxSkillConfirmList wuxSkillConfirmKept"><span name="${keptAttr}"></span></div>`)}
                    <div class="wuxSkillConfirmButtons">
                        ${WuxSheetMain.Button(activeAttr, "Keep skill", "wuxSkillConfirmKeep")}
                        ${WuxSheetMain.Button(confirmDef.getAttribute("accept"), "Untake and remove them", "wuxSkillConfirmAccept")}
                    </div>
                </div>
            </div>`;
            return WuxSheetMain.PopupField(activeAttr, contents);
        },

        // The warning before the Character page's Go to Character Creation (the
        // Profile tab's identity card). Styled like the Untake Skill warning. Go back
        // closes it (the same field as the flag); Continue is Title_CharacterCreation,
        // which enters Character Creation and closes it (WuxWorkerCharacterCreation.GoToPageSet).
        printCreationConfirmOverlay = function () {
            let creationDef = WuxDef.Get("Title_CharacterCreation");
            let activeAttr = creationDef.getAttribute("confirm");
            let contents = `<div class="wuxPopupOverlay wuxSkillConfirmOverlay wuxCreationConfirmOverlay">
                <div class="wuxSkillConfirm">
                    <span class="wuxSkillConfirmTitle">Enter ${creationDef.getTitle()}?</span>
                    <div class="wuxSkillConfirmText">Changes made in ${creationDef.getTitle()} may undo choices you have already made for this character, such as your skills, jobs, styles and perks.</div>
                    <div class="wuxSkillConfirmButtons">
                        ${WuxSheetMain.Button(activeAttr, "Go back", "wuxSkillConfirmKeep")}
                        ${WuxSheetMain.Button(creationDef.getAttribute(), "Continue", "wuxSkillConfirmAccept")}
                    </div>
                </div>
            </div>`;
            return WuxSheetMain.PopupField(activeAttr, contents);
        },

        // The Gear page's Buy popup for a stored consumable, gear or food (WuxWorkerGear.
        // OpenBuyItem). Its own overlay, like the Untake Skill warning's. Cancel closes it
        // (the same field as the flag). The worker writes the item's name (_max), its price
        // line ("price"), the amount ("qty", which the player can also type), the cost and
        // whether the player's Jin covers it ("afford", "0" turns Confirm off). Confirm is
        // WuxWorkerGear.ConfirmBuyItem.
        printBuyItemOverlay = function () {
            let buyDef = WuxDef.Get("Popup_BuyItem");
            let activeAttr = buyDef.getAttribute();
            let affordAttr = buyDef.getAttribute("afford");
            let step = (slot, sign) => `<div class="wuxBuyStep"><input type="checkbox" name="${buyDef.getAttribute(slot)}"><span>${sign}</span></div>`;
            let contents = `<div class="wuxPopupOverlay wuxBuyOverlay">
                <div class="wuxBuyBox">
                    <div class="wuxBuyHead">Buy <span name="${buyDef.getAttribute(WuxDef._max)}"></span></div>
                    <div class="wuxBuyBody">
                        <div class="wuxBuyPrice"><span name="${buyDef.getAttribute("price")}"></span></div>
                        <div class="wuxBuyLine">
                            <span class="wuxBuyLabel">Quantity</span>
                            <div class="wuxBuyStepper">
                                ${step("down", "&minus;")}
                                <input type="number" class="wuxBuyAmount" name="${buyDef.getAttribute("qty")}" value="1" min="1">
                                ${step("up", "+")}
                            </div>
                        </div>
                        <div class="wuxBuyLine">
                            <span class="wuxBuyLabel">Your Wealth</span>
                            <span class="wuxBuyFigure"><span name="${WuxDef.GetAttribute("Jin")}"></span>${WuxSheetMain.JinCoin()}</span>
                        </div>
                        <input type="hidden" class="wuxBuyAfford-flag" name="${affordAttr}" value="on">
                        <div class="wuxBuyLine wuxBuyCost">
                            <span class="wuxBuyLabel">Cost</span>
                            <span class="wuxBuyFigure"><span name="${buyDef.getAttribute("cost")}"></span>${WuxSheetMain.JinCoin()}</span>
                        </div>
                        <div class="wuxBuyButtons">
                            ${WuxSheetMain.Button(activeAttr, "Cancel", "wuxBuyCancel")}
                            ${WuxSheetMain.HiddenFieldToggle(affordAttr,
                                WuxSheetMain.Button(buyDef.getAttribute("accept"), "Confirm", "wuxBuyConfirm"),
                                `<div class="wuxButton wuxBuyConfirm wuxBuyConfirmOff"><span>Not enough Jin</span></div>`)}
                        </div>
                    </div>
                </div>
            </div>`;
            return WuxSheetMain.PopupField(activeAttr, contents);
        },

        // What a level up or a new Training Point gave, shown on entering Advancement
        // (WuxWorkerAdvancement.GoToPageSet). The Buy popup's look. Continue closes it (the same
        // field as the flag). The worker writes the title (_max), the line under it (_info)
        // and each line's text ("0" hides the line): the points gained, then what the new
        // Character Rank (its own heading, "cr") raised.
        printAdvanceGainsOverlay = function () {
            let gainsDef = WuxDef.Get("Popup_AdvanceGains");
            let activeAttr = gainsDef.getAttribute();
            let line = (slot, label, className) => WuxSheetMain.HiddenField(gainsDef.getAttribute(slot),
                `<div class="wuxBuyLine${className ? ` ${className}` : ""}"><span class="wuxGainsLabel">${label}</span><span class="wuxBuyFigure" name="${gainsDef.getAttribute(slot)}"></span></div>`);
            let text = (slot, className) => WuxSheetMain.HiddenField(gainsDef.getAttribute(slot),
                `<div class="${className}"><span name="${gainsDef.getAttribute(slot)}"></span></div>`);
            let training = `<span class="wuxTrainingIcon">&#9670;</span> Training Points`;
            let contents = `<div class="wuxPopupOverlay wuxBuyOverlay wuxGainsOverlay">
                <div class="wuxBuyBox wuxGainsBox">
                    <div class="wuxBuyHead"><span name="${gainsDef.getAttribute(WuxDef._max)}"></span>${text(WuxDef._info, "wuxGainsSubtitle")}</div>
                    <div class="wuxBuyBody">
                        ${WuxSheetMain.HiddenField(gainsDef.getAttribute("points"), `<div class="wuxGainsHeading">Points to spend</div>`)}
                        ${line("training", training, "wuxGainsTraining")}
                        ${line("perk", "Perk Points")}
                        ${line("attribute", "Attribute Points")}
                        ${line("skill", "Skill Points")}
                        ${line("job", "Job Points")}
                        ${line("technique", "Style Points")}
                        ${line("knowledge", "Knowledge Points")}
                        ${WuxSheetMain.HiddenField(gainsDef.getAttribute("cr"), `<div class="wuxGainsHeading">Character Rank <span name="${gainsDef.getAttribute("cr")}"></span></div>`)}
                        ${line("hp", "Max HP")}
                        ${line("will", "Max Will")}
                        ${line("regen", "Regen Value")}
                        ${line("potency", "Potency")}
                        ${line("defenses", "All defenses")}
                        ${line("skills", "Trained skills and lores")}
                        ${line("checks", "Initiative and Recall")}
                        ${line("peerless", "Peerless (+4) attributes")}
                        ${text("techniques", "wuxGainsNote")}
                        ${text("peerlessnote", "wuxGainsNote")}
                        ${text("nothing", "wuxGainsNote")}
                        <div class="wuxBuyButtons">${WuxSheetMain.Button(activeAttr, "Continue", "wuxBuyConfirm")}</div>
                    </div>
                </div>
            </div>`;
            return WuxSheetMain.PopupField(activeAttr, contents);
        },

        // The Change Job popup, opened from Class Data's Job row (WuxWorkerJobs.OpenJobSwap): the
        // jobs the character knows, and what each would do to their stats. Picking one (_pick)
        // only shows it; Change (_accept) equips it. Cancel closes it (the same field as the flag).
        // The worker writes, for each stat of WuxJobSwap.Groups, its value now, the new one and
        // the difference; _state is "current", "new" or "0" (no job known), and _same is "1" when a new job changes nothing.
        // jobsDictionary: for each job's roles, listed under its name.
        printJobSwapOverlay = function (jobsDictionary) {
            let swapDef = WuxDef.Get("Popup_JobSwap");
            let activeAttr = swapDef.getAttribute();
            let pickAttr = swapDef.getAttribute("_pick");
            let infoAttr = swapDef.getAttribute(WuxDef._info);
            let stateFlag = `<input type="hidden" class="wuxJobSwapState-flag" name="${swapDef.getAttribute("_state")}" value="0">`;
            let roles = jobName => {
                let job = jobsDictionary != undefined ? jobsDictionary.get(jobName) : undefined;
                return job != undefined ? [...new Set([job.role, job.subRole])].filter(role => role).join(" / ") : "";
            };
            let jobs = WuxDef.Filter([new DatabaseFilterData("group", "Job")]).map(jobDef => {
                let jobName = jobDef.getTitle();
                return WuxSheetMain.HiddenField(jobDef.getAttribute(), `<div class="wuxJobSwapJob">
                    <input type="radio" class="wuxJobSwapInput" name="${pickAttr}" value="${jobName}" title="Show ${jobName}">
                    <div class="wuxJobSwapFace">
                        <span class="wuxJobSwapName">${jobName}</span>
                        <input type="hidden" class="wuxJobSwapEquipped-flag" name="${jobDef.getAttribute(WuxDef._learn)}" value="0"><span class="wuxJobSwapEquipped">Equipped</span>
                        <span class="wuxJobSwapRole">${roles(jobName)}</span>
                    </div>
                </div>`);
            }).join("");
            let statLine = name => {
                let def = WuxDef.Get(name);
                let field = part => swapDef.getAttribute(WuxJobSwap.GetStatSuffix(name, part));
                return `<input type="hidden" class="wuxJobSwapDir-flag" name="${field("dir")}" value="0">
                    <div class="wuxBuyLine wuxJobSwapLine">
                        <span class="wuxGainsLabel">${def.isResource ? `Max ${def.getTitle()}` : def.getTitle()}</span>
                        <span class="wuxJobSwapFigures"><span class="wuxJobSwapOld"><span name="${field("old")}"></span> &rarr;</span>
                        <span class="wuxJobSwapNew" name="${field("new")}"></span>
                        <span class="wuxJobSwapDiff" name="${field("diff")}"></span></span>
                    </div>`;
            };
            let stats = WuxJobSwap.Groups.map(group =>
                `<div class="wuxGainsHeading">${WuxDef.GetTitle(group.titleName)}</div>${group.stats.map(statLine).join("")}`).join("");
            let contents = `<div class="wuxPopupOverlay wuxBuyOverlay wuxJobSwapOverlay">
                <div class="wuxBuyBox wuxGainsBox wuxJobSwapBox">
                    <div class="wuxBuyHead">${swapDef.getTitle()}</div>
                    <div class="wuxBuyBody">
                        <input type="hidden" class="wuxJobSwapCount-flag" name="${swapDef.getAttribute("_count")}" value="0">
                        <div class="wuxJobSwapColumns">
                            <div class="wuxJobSwapJobs">
                                ${jobs}
                                <div class="wuxGainsNote wuxJobSwapNoJobs">You don't know any jobs yet. Learn one on the Jobs page.</div>
                                <div class="wuxGainsNote wuxJobSwapOneJob">Learn more jobs on the Jobs page to switch between them.</div>
                            </div>
                            <div class="wuxJobSwapStats">
                                ${WuxSheetMain.HiddenField(infoAttr, `<div class="wuxJobSwapInfo"><span name="${infoAttr}"></span></div>`)}
                                ${stats}
                            </div>
                        </div>
                        <div class="wuxJobSwapFoot">
                            ${WuxSheetMain.HiddenField(swapDef.getAttribute("_same"), `<div class="wuxGainsNote">This job gives you the same stats.</div>`)}
                            ${stateFlag}
                            <div class="wuxBuyButtons">
                                ${WuxSheetMain.Button(activeAttr, "Cancel", "wuxBuyCancel")}
                                ${WuxSheetMain.Button(swapDef.getAttribute("_accept"), `Change to <span name="${pickAttr}"></span>`, "wuxBuyConfirm wuxJobSwapAccept")}
                                <div class="wuxButton wuxBuyConfirm wuxBuyConfirmOff wuxJobSwapCurrent"><span>Equipped</span></div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>`;
            return WuxSheetMain.PopupField(activeAttr, contents);
        },

        // popupClass (optional): an extra class on the popup, for a popup styled apart
        // from the rest (the catalog popup, wuxInspectPopup).
        buildBasePopup = function (attribute, popupContents, popupHeaderContents, popupClass) {
            popupContents = `<div class="wuxPopup${popupClass ? ` ${popupClass}` : ""}">
                <div class="wuxPopupHeader">
                    <span class="wuxPopupInnerHeader" name="${WuxDef.GetAttribute("Popup_PopupName")}">Name</span>
                    ${popupHeaderContents}
                    ${WuxSheetMain.Button(WuxDef.GetAttribute("Popup_PopupActive"), "Exit", "wuxPopupClose")}
                </div>
                ${popupContents}
            </div>`;
            return WuxSheetMain.PopupField(attribute, popupContents);
        },

        InspectionPopup = InspectionPopup || (function () {
            'use strict';

            var
                // The old select-then-preview item/technique display (buildItemTemplate,
                // buildTechniqueTemplate, buildItemRepeater's select list) has been
                // removed - superseded by the new fused item+technique catalog. Only the
                // technique catalog is wired in so far (item catalog is a later pass) -
                // see DisplayActionSheet.RepeatingCatalogTechSection, which lives in a
                // different top-level module (DisplayActionSheet's MainContentData) and
                // is re-exposed through that module's own public interface to be
                // reachable here.
                print = function (jobsDictionary) {
                    let contents = "";
                    contents += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("Popup_InspectSelectType"), "") + "\n";
                    contents += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("Popup_InspectSelectId"), "") + "\n";
                    // .wuxInspectionPopupContentData isn't just a layout wrapper - WCSS-Footer.css
                    // has popup-specific overrides (header color/border, width) keyed off this
                    // class, so catalog content needs it too, same as the old display did.
                    // Only the catalog matching the popup currently open renders - gated on
                    // the boolean piggybacks setPopupType (Worker-InspectPopup.js) writes onto
                    // Popup_InspectSelectType's own max/"2" slots, via the same
                    // WuxSheetMain.HiddenField toggle already used throughout this popup
                    // (Jin/Cost, Style Points, the Add buttons below).
                    // The style view (a style catalog opened on one style): its skill's
                    // styles down the left, the style's header above its technique cards.
                    contents += printSearchList();
                    contents += printShopList();
                    contents += `<input type="hidden" class="wuxStyleViewList-flag" name="${WuxDef.GetAttribute("Popup_InspectSelectType", "StyleView")}" value="0">`;
                    contents += printStyleViewList();
                    // The job view (a job's techniques): every job down the left, the
                    // open job's header above its technique cards, and the jobs to
                    // learn and learned in the sidebar (suffix "JobView").
                    contents += `<input type="hidden" class="wuxJobViewList-flag" name="${WuxDef.GetAttribute("Popup_InspectSelectType", "JobView")}" value="0">`;
                    contents += printJobViewList(jobsDictionary);
                    // The perk view (the Perk catalog): the open tab's perks down the
                    // left, the open perk's header above the cards of what it grants.
                    contents += `<input type="hidden" class="wuxPerkViewList-flag" name="${WuxDef.GetAttribute("Popup_InspectSelectType", "PerkView")}" value="0">`;
                    contents += printPerkViewList();
                    // The item view (a Gear page catalog opened on a category): the open
                    // tab's sub categories down the left, the open one's header above
                    // its item cards.
                    contents += `<input type="hidden" class="wuxItemViewList-flag" name="${WuxDef.GetAttribute("Popup_InspectSelectType", "ItemView")}" value="0">`;
                    contents += printItemViewList();
                    // The crafting view (the Gear page's New Project): the categories with
                    // something to craft down the left, the open one's header above its
                    // item cards. Styled as the item view, and has no sidebar.
                    contents += `<input type="hidden" class="wuxItemViewList-flag wuxCraftView-flag" name="${WuxDef.GetAttribute("Popup_InspectSelectType", "CraftView")}" value="0">`;
                    contents += printCraftViewList();
                    contents += `<div class="wuxInspectionPopupContentData">
                        ${printSearchHead()}
                        ${printShopHead()}
                        ${WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectSelectType", "StyleView"), printStyleViewHead())}
                        ${WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectSelectType", "JobView"), printJobViewHead(jobsDictionary))}
                        ${WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectSelectType", "PerkView"), printPerkViewHead())}
                        ${WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectSelectType", "ItemView"), printItemViewHead())}
                        ${WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectSelectType", "CraftView"), printCraftViewHead())}
                        ${WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectSelectType", WuxDef._max), DisplayActionSheet.RepeatingCatalogTechSection())}
                        ${WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectSelectType", "2"), DisplayActionSheet.RepeatingCatalogItemSection())}
                    </div>`;
                    // The Jobs version of the technique catalog has no Selected sidebar
                    // (suffix "NoCart", setCatalogTabs in Worker-InspectPopup.js).
                    contents += `<input type="hidden" class="wuxCartHide-flag" name="${WuxDef.GetAttribute("Popup_InspectSelectType", "NoCart")}" value="0">`;
                    contents += printCartSidebar(jobsDictionary);
                    // The crafting view's sidebar, in place of the Selected one.
                    contents += `<input type="hidden" class="wuxCraftSide-flag" name="${WuxDef.GetAttribute("Popup_InspectSelectType", "CraftView")}" value="0">`;
                    contents += printCraftSetup();
                    return `<div class="wuxInspectionPopupContents">${contents}</div>`;
                },
                // The style view's left column: for the open skill (its _styletab flag),
                // every style it holds, grouped by category. A style's button is its
                // TechAutoFilter field (the same one that opens it everywhere,
                // WuxWorkerInspectPopup.OpenStyleFilterTechniqueInspection); the open
                // one is lit (its _max) and learned ones ticked (_learn).
                // Icons for what a style's techniques draw on: a plain ring first if any of
                // them need no magic (WuxStyleSets.HasNonMagicTechnique), then the elements
                // they use (their affinities), in the generating cycle's order.
                printStyleElementDots = function (key) {
                    let used = new Set();
                    WuxStyleSets.GetAllTechniques(key).forEach(technique => (technique.affinity || "").split(";")
                        .map(part => part.trim()).filter(part => part !== "").forEach(part => used.add(part)));
                    let noMagic = WuxStyleSets.HasNonMagicTechnique(key)
                        ? `<span class="wuxStyleDot wuxStyleDot-NoMagic" title="No magic needed"></span>` : "";
                    let dots = noMagic + ["Wood", "Fire", "Earth", "Metal", "Water"].filter(element => used.has(element))
                        .map(element => `<span class="wuxStyleDot wuxStyleDot-${element}" title="${element}"></span>`).join("");
                    return dots === "" ? "" : `<span class="wuxStyleDots">${dots}</span>`;
                },

                // The longest style title that fits on one line of the style list.
                STYLE_TITLE_LIMIT = 22,

                printStyleViewList = function () {
                    let cards = WuxStyleSets.GetStyleSkillDefinitions().concat([WuxDef.Get("Forme_GeneralStyles")]);
                    let skillTitles = WuxStyleSets.GetStyleSkillDefinitions().map(definition => definition.getTitle());
                    let blocks = cards.map(function (cardDefinition) {
                        let skillTitle = skillTitles.includes(cardDefinition.getTitle()) ? cardDefinition.getTitle() : WuxStyleSets.General;
                        let lastCategory = "";
                        let items = WuxStyleSets.GetStylesForSkill(skillTitle).map(function (key) {
                            let styleDefinition = WuxDef.Get(key);
                            let style = WuxStyleSets.Get(key);
                            if (styleDefinition == undefined || style == undefined) {
                                return "";
                            }
                            // Titles past STYLE_TITLE_LIMIT wrap in the list's fixed-width column.
                            if (styleDefinition.getTitle().length > STYLE_TITLE_LIMIT) {
                                throw new Error(`Style title "${styleDefinition.getTitle()}" is ${styleDefinition.getTitle().length} characters; the limit is ${STYLE_TITLE_LIMIT}.`);
                            }
                            let label = "";
                            // Grouped by weapon ("Light Blade"), or by category for a style without one.
                            let weapon = WuxStyleSets.GetWeapon(key);
                            let groupLabel = weapon !== "" ? weapon : style.category.replace(/ Styles$/, "");
                            if (groupLabel !== lastCategory) {
                                lastCategory = groupLabel;
                                label = `<div class="wuxStyleViewGroup">${groupLabel}</div>`;
                            }
                            return `${label}<input type="hidden" class="wuxStyleViewItem-flag" name="${styleDefinition.getAttribute(WuxDef._max)}" value="0">
                                <div class="wuxStyleViewItem">
                                    <input type="hidden" class="wuxStyleViewLearned-flag" name="${styleDefinition.getAttribute(WuxDef._learn)}" value="0">
                                    ${WuxSheetMain.Button(styleDefinition.getAttribute(), `${styleDefinition.getTitle()}${printStyleElementDots(key)}`, "wuxStyleViewItemButton")}
                                    <span class="wuxStyleViewTick">&#10003;</span>
                                </div>`;
                        }).join("");
                        return WuxSheetMain.HiddenField(cardDefinition.getAttribute("_styletab"),
                            `<div class="wuxStyleViewSkill">${cardDefinition.getTitle()}</div>${items}`);
                    }).join("");
                    return `<div class="wuxStyleViewList">${printDropToggle("droplist")}<div class="wuxStyleViewListInner">${printLearnedStyleList()}${blocks}</div></div>`;
                },

                // The jobs of one job class, as the popup's job list and sidebar list them
                // (the Jobs page's classes, Common for non-players and Spirit for spirits
                // only, gated the same way).
                getJobViewClasses = function (jobsDictionary) {
                    if (jobsDictionary == undefined) {
                        return [];
                    }
                    return WuxDef.Filter([new DatabaseFilterData("group", "JobClass")]).map(classDefinition => ({
                        definition: classDefinition,
                        jobs: jobsDictionary.filter(new DatabaseFilterData("group", classDefinition.name))
                            .map(job => ({ job: job, definition: job.createDefinition(WuxDef.Get("Job")) }))
                    })).filter(jobClass => jobClass.jobs.length > 0);
                },
                gateJobClass = function (classDefinition, contents) {
                    if (classDefinition.name === "JobClass_Common") {
                        return `<input type="hidden" class="wuxIsPlayerSelection-flag" name="${WuxDef.GetAttribute("Title_IsPlayer")}" value="0">
                            <div class="wuxIsPlayerSelection-NotPlayer">${contents}</div>`;
                    }
                    return contents;
                },

                printJobViewItem = function (entry) {
                    return `<input type="hidden" class="wuxStyleViewItem-flag" name="${entry.definition.getAttribute(WuxDef._tab)}" value="0">
                        <div class="wuxStyleViewItem">
                            <input type="hidden" class="wuxStyleViewLearned-flag" name="${entry.definition.getAttribute()}" value="0">
                            ${WuxSheetMain.Button(entry.definition.getAttribute(WuxDef._info), entry.job.name, "wuxStyleViewItemButton", entry.job.name)}
                            <span class="wuxStyleViewTick">&#10003;</span>
                        </div>`;
                },

                // The job view's left column: every job by class. A job's button is its
                // See Techniques field (the Jobs page's, WuxWorkerJobs.SeeTechniques); the
                // open one is lit (its _tab) and learned ones ticked (the job itself).
                printJobViewList = function (jobsDictionary) {
                    let blocks = getJobViewClasses(jobsDictionary).map(jobClass => gateJobClass(jobClass.definition,
                        `<div class="wuxStyleViewSkill">${jobClass.definition.getTitle()}</div>` + jobClass.jobs.map(printJobViewItem).join(""))).join("");
                    // By primary role (Sort Jobs By, Title_JobSort, set on the Jobs page):
                    // a heading per role, its jobs simplest first, commoner and spirit
                    // jobs gated one at a time.
                    let classOrder = getJobViewClasses(jobsDictionary);
                    let roleBlocks = WuxDef.Filter([new DatabaseFilterData("group", "JobGroup")]).map(function (roleDefinition) {
                        let entries = classOrder.flatMap(jobClass => jobClass.jobs.map(entry => ({ entry: entry, classDefinition: jobClass.definition })))
                            .filter(item => item.entry.job.role === roleDefinition.getTitle())
                            .sort((a, b) => a.entry.job.difficulty - b.entry.job.difficulty);
                        if (entries.length === 0) {
                            return "";
                        }
                        return `<div class="wuxStyleViewSkill">${roleDefinition.getTitle()}</div>`
                            + entries.map(item => gateJobClass(item.classDefinition, printJobViewItem(item.entry))).join("");
                    }).join("");
                    let sortAttr = WuxDef.GetAttribute("Title_JobSort");
                    return `<div class="wuxStyleViewList wuxJobViewList">${printDropToggle("droplist")}<div class="wuxStyleViewListInner">
                        <input type="hidden" class="wuxJobSort-flag" name="${sortAttr}" value="0">
                        <div class="wuxJobSortComplexity">${blocks}</div>
                        <div class="wuxJobSortRole">${roleBlocks}</div>
                    </div></div>`;
                },

                // One labelled fact in a style or job header (wuxViewFacts): "Role
                // Vanguard", "Skills Martial".
                printViewFact = function (label, contents) {
                    return `<span class="wuxViewFact"><span class="wuxViewFactLabel">${label}</span><span class="wuxViewFactText">${contents}</span></span>`;
                },

                // The open job: its title, Select job (or Learned and Unlearn job), and
                // its role, difficulty, main skills and description. Popup_JobView's state
                // slot says which buttons show, like the style view's ("open", "selected",
                // "learned", "forgetting"). The job's own lines are fixed text, one block
                // per job, shown by its _tab.
                printJobViewHead = function (jobsDictionary) {
                    let viewDef = WuxDef.Get("Popup_JobView");
                    let details = getJobViewClasses(jobsDictionary).flatMap(jobClass => jobClass.jobs).map(entry => {
                        let job = entry.job;
                        let roles = [job.role, job.subRole].filter(role => role != undefined && role !== "" && role !== "undefined");
                        let skills = (job.skills || "").split(";").map(skill => skill.split(":"))
                            .filter(parts => parts[0] !== "").map(parts => parts.length > 1 && parts[1] === "group" ? `Any ${parts[0]}` : parts[0]);
                        let facts = (roles.length > 0 ? printViewFact("Role", roles.join(" / ")) : "")
                            + printViewFact("Difficulty", Format.PrintIcons(job.difficulty, 3, `&#9733;`, `&#9734;`))
                            + printViewFact("Main skills", skills.length > 0 ? skills.join(", ") : "None");
                        return WuxSheetMain.HiddenField(entry.definition.getAttribute(WuxDef._tab),
                            `<div class="wuxViewFacts">${facts}</div>
                            <div class="wuxViewDescription">${job.getDescription(" ")}</div>`);
                    }).join("");
                    return `<div class="wuxStyleViewHead wuxJobViewHead">
                        <input type="hidden" class="wuxStyleViewState-flag" name="${viewDef.getAttribute("state")}" value="open">
                        <div class="wuxStyleViewTitleRow">
                            <span class="wuxStyleViewTitle" name="${viewDef.getAttribute(WuxDef._max)}"></span>
                            ${WuxSheetMain.Button(viewDef.getAttribute("select"),
                                `<span class="wuxStyleViewSelectOff">Select job</span><span class="wuxStyleViewSelectOn">&#10003; Selected</span>`, "wuxStyleViewSelect")}
                            <span class="wuxStyleViewLearnedTag">&#10003; Learned</span>
                            <span class="wuxStyleViewForgettingTag">Unlearned when you save</span>
                            ${WuxSheetMain.Button(viewDef.getAttribute("forget"),
                                `<span class="wuxStyleViewForgetOff">Unlearn job</span><span class="wuxStyleViewForgetOn">Keep job</span>`, "wuxStyleViewForget")}
                        </div>
                        ${details}
                        <div class="wuxStyleViewDesc" name="${viewDef.getAttribute("desc")}"></div>
                        <div class="wuxStyleViewNote">Learning this job grants its techniques below. Higher-level ones unlock as you level.</div>
                    </div>`;
                },

                // The job view's sidebar, like the style view's (printStyleCart): the jobs
                // to learn, then every learned job. Each job's _cart ("add", "learned",
                // "forget" or "0") says where it shows (writeJobSelection,
                // Worker-InspectPopup.js); its name opens it and x (_cartx) unselects it,
                // unlearns it, or keeps it again (WuxWorkerInspectPopup.ToggleCartJob).
                printJobCart = function (jobsDictionary) {
                    let viewDef = WuxDef.Get("Popup_JobView");
                    let lines = getJobViewClasses(jobsDictionary).flatMap(jobClass => jobClass.jobs).map(entry =>
                        `<input type="hidden" class="wuxStyleCartLine-flag" name="${entry.definition.getAttribute("_cart")}" value="0">
                        <div class="wuxStyleCartLine">
                            ${WuxSheetMain.Button(entry.definition.getAttribute(WuxDef._info), `<span class="wuxStyleCartName">${entry.job.name}</span>`, "wuxStyleCartOpen", entry.job.name)}
                            <div class="wuxCartRemove wuxStyleCartToggle"><input type="checkbox" class="wuxCartRemoveBox" name="${entry.definition.getAttribute("_cartx")}"><span class="wuxStyleCartRemoveIcon">&times;</span><span class="wuxStyleCartUndoIcon">&#8634;</span></div>
                        </div>`).join("");
                    return `<div class="wuxJobCart"><div class="wuxStyleCart">
                        <div class="wuxStyleCartGroup wuxStyleCartAddHead">To learn</div>
                        <input type="hidden" class="wuxStyleCartEmpty-flag" name="${viewDef.getAttribute("addcount")}" value="0">
                        <div class="wuxStyleCartEmpty">Select a job to learn it.</div>
                        <input type="hidden" class="wuxStyleCartLearnedHead-flag" name="${viewDef.getAttribute("learned")}" value="0">
                        <div class="wuxStyleCartGroup wuxStyleCartLearnedHead">Learned</div>
                        ${lines}
                    </div></div>`;
                },

                // The Learned tab's list: every style, each shown only while learned (its
                // _learn), in the Styles page's order. Popup_StyleView's learned slot is
                // how many are learned; "0" shows the empty note.
                printLearnedStyleList = function () {
                    let viewDef = WuxDef.Get("Popup_StyleView");
                    let seen = new Set();
                    let items = WuxStyleSets.GetStyleSkillDefinitions().map(definition => definition.getTitle()).concat([WuxStyleSets.General])
                        .flatMap(title => WuxStyleSets.GetStylesForSkill(title))
                        .filter(key => !seen.has(key) && seen.add(key))
                        .map(function (key) {
                            let styleDefinition = WuxDef.Get(key);
                            if (styleDefinition == undefined) {
                                return "";
                            }
                            return WuxSheetMain.HiddenField(styleDefinition.getAttribute(WuxDef._learn),
                                `<input type="hidden" class="wuxStyleViewItem-flag" name="${styleDefinition.getAttribute(WuxDef._max)}" value="0">
                                <div class="wuxStyleViewItem">
                                    ${WuxSheetMain.Button(styleDefinition.getAttribute(), `${styleDefinition.getTitle()}${printStyleElementDots(key)}`, "wuxStyleViewItemButton")}
                                </div>`);
                        }).join("");
                    return WuxSheetMain.HiddenField(viewDef.getAttribute("learnedtab"),
                        `<div class="wuxStyleViewSkill">Learned</div>${items}
                        <input type="hidden" class="wuxStyleViewEmpty-flag" name="${viewDef.getAttribute("learned")}" value="0">
                        <div class="wuxStyleViewEmpty">No styles learned yet</div>`);
                },

                // The open style: its title, its skills and technique count, and the
                // one Select Style button. Popup_StyleView's state slot says which of
                // these shows: "open" (Select style), "selected", "learned" (Forget
                // style), "forgetting" (to be forgotten on save: Keep style), or
                // "locked" (the note in its lock slot says which skill to take).
                // The note sits right under the title row, by the button it holds back.
                // The description must be in a span: Roll20 never fills text into a div.
                printStyleViewHead = function () {
                    let viewDef = WuxDef.Get("Popup_StyleView");
                    return `<div class="wuxStyleViewHead">
                        <input type="hidden" class="wuxStyleViewState-flag" name="${viewDef.getAttribute("state")}" value="open">
                        <div class="wuxStyleViewTitleRow">
                            <span class="wuxStyleViewTitle" name="${viewDef.getAttribute(WuxDef._max)}"></span>
                            ${WuxSheetMain.Button(viewDef.getAttribute("select"),
                                `<span class="wuxStyleViewSelectOff">Select style</span><span class="wuxStyleViewSelectOn">&#10003; Selected</span>`, "wuxStyleViewSelect")}
                            <span class="wuxStyleViewLearnedTag">&#10003; Learned</span>
                            <span class="wuxStyleViewForgettingTag">Forgotten when you save</span>
                            ${WuxSheetMain.Button(viewDef.getAttribute("forget"),
                                `<span class="wuxStyleViewForgetOff">Forget style</span><span class="wuxStyleViewForgetOn">Keep style</span>`, "wuxStyleViewForget")}
                        </div>
                        <div class="wuxStyleViewLock"><span name="${viewDef.getAttribute("lock")}"></span>
                            <div class="wuxStyleViewTakeSkills">${WuxSheetMain.SlotDisplay("Skill Points", WuxDef.Get("Skill").getAttribute(WuxDef._error),
                                WuxDef.Get("Skill").getAttribute(), WuxDef.Get("Skill").getAttribute(WuxDef._max))}${WuxStyleSets.GetStyleSkillDefinitions().map(definition =>
                                WuxSheetMain.HiddenField(definition.getAttribute("_styletakeshow"),
                                    WuxSheetMain.Button(definition.getAttribute("_styletake"), `Take ${definition.getTitle()}`, "wuxStyleViewTakeSkill"))).join("")}</div>
                        </div>
                        <div class="wuxViewFacts">
                            ${printViewFact("Category", `<span name="${viewDef.getAttribute("category")}"></span>`)}
                            ${printViewFact("Skills", `<span name="${viewDef.getAttribute("skills")}"></span>`)}
                            ${printViewFact("Techniques", `<span name="${viewDef.getAttribute(WuxDef._info)}"></span>`)}
                        </div>
                        <div class="wuxViewDescription"><span name="${viewDef.getAttribute("desc")}"></span></div>
                        <div class="wuxStyleViewNote">Learning this style grants every technique below. Higher-level ones unlock as you level.</div>
                    </div>`;
                },

                // The perk view's left column: the open tab's perks (its "<key>lit"
                // slot shows them). A perk's button is Popup_PerkView's "item_<perk>"
                // (WuxWorkerInspectPopup.ViewPerk); the open one is lit ("lit_<perk>")
                // and taken ones ticked ("own_<perk>"). A perk that needs another
                // (an Awakening's further style) is indented under it.
                printPerkViewList = function () {
                    let viewDef = WuxDef.Get("Popup_PerkView");
                    let tabDef = WuxDef.Get("Popup_PerkTab");
                    let blocks = getPerkCatalogTabs().map(tab => {
                        let groups = tab.groups.map(group => `<div class="wuxStyleViewSkill">${group.title}</div>` + group.perks.map(perk => {
                            let key = Format.ToFieldName(perk.name);
                            return `<input type="hidden" class="wuxStyleViewItem-flag" name="${viewDef.getAttribute(`lit_${key}`)}" value="0">
                                <div class="wuxStyleViewItem${perk.requires ? " wuxPerkViewSubItem" : ""}">
                                    <input type="hidden" class="wuxStyleViewLearned-flag" name="${viewDef.getAttribute(`own_${key}`)}" value="0">
                                    ${WuxSheetMain.Button(viewDef.getAttribute(`item_${key}`), perk.name, "wuxStyleViewItemButton")}
                                    <span class="wuxStyleViewTick">&#10003;</span>
                                </div>`;
                        }).join("")).join("");
                        return WuxSheetMain.HiddenField(tabDef.getAttribute(`${tab.key}lit`), groups);
                    }).join("");
                    return `<div class="wuxStyleViewList wuxPerkViewList">${printDropToggle("droplist")}<div class="wuxStyleViewListInner">${blocks}</div></div>`;
                },

                // The open perk (the perk view): its title and Select (or Taken, or what
                // it requires), its cost, tab and technique count, its description, then
                // a card for each technique it grants. Popup_PerkView's state slot
                // ("open", "selected", "learned" for taken, "locked") drives the same CSS
                // as the style view's.
                printPerkViewHead = function () {
                    let viewDef = WuxDef.Get("Popup_PerkView");
                    return `<div class="wuxStyleViewHead wuxPerkViewHead">
                        <input type="hidden" class="wuxPerkViewKind-flag" name="${viewDef.getAttribute("kind")}" value="0">
                        <input type="hidden" class="wuxPerkViewDesc-flag" name="${viewDef.getAttribute("hasdesc")}" value="0">
                        <input type="hidden" class="wuxStyleViewState-flag" name="${viewDef.getAttribute("state")}" value="open">
                        <div class="wuxStyleViewTitleRow">
                            <span class="wuxStyleViewTitle" name="${viewDef.getAttribute(WuxDef._max)}"></span>
                            ${WuxSheetMain.Button(viewDef.getAttribute("select"),
                                `<span class="wuxStyleViewSelectOff"><span class="wuxPerkViewSelectPerk">Select perk</span><span class="wuxPerkViewAddRank">Add a rank</span></span><span class="wuxStyleViewSelectOn">&#10003; Selected</span>`, "wuxStyleViewSelect")}
                            <span class="wuxStyleViewLearnedTag">&#10003; Taken</span>
                        </div>
                        <div class="wuxViewFacts">
                            ${printViewFact("Cost", `<span name="${viewDef.getAttribute("cost")}"></span>`)}
                            ${printViewFact("Group", `<span name="${viewDef.getAttribute("group")}"></span>`)}
                            ${WuxSheetMain.HiddenField(viewDef.getAttribute("skill"), printViewFact("Skill", `<span name="${viewDef.getAttribute("skill")}"></span>`))}
                            <span class="wuxPerkViewCount">${printViewFact("Techniques", `<span name="${viewDef.getAttribute(WuxDef._info)}"></span>`)}</span>
                        </div>
                        <div class="wuxStyleViewLock"><span name="${viewDef.getAttribute("lock")}"></span>
                            <div class="wuxStyleViewTakeSkills">${WuxSheetMain.HiddenField(viewDef.getAttribute("takeshow"),
                                WuxSheetMain.SlotDisplay("Skill Points", WuxDef.Get("Skill").getAttribute(WuxDef._error),
                                    WuxDef.Get("Skill").getAttribute(), WuxDef.Get("Skill").getAttribute(WuxDef._max)))}${WuxSheetMain.HiddenField(viewDef.getAttribute("takeshow"),
                                WuxSheetMain.Button(viewDef.getAttribute("takeskill"), `Take <span name="${viewDef.getAttribute("skill")}"></span>`, "wuxStyleViewTakeSkill"))}</div>
                        </div>
                        <div class="wuxViewDescription wuxPerkViewDesc"><span name="${viewDef.getAttribute("desc")}"></span></div>
                        <div class="wuxStyleViewNote wuxPerkViewNote">Taking this perk grants every technique below.</div>
                    </div>`;
                },

                // The item view's left column: the open tab's sub categories (WuxGearSets,
                // WJS-GearSets.js), under its title and their headings. A group
                // with one tab lists every category's together, under the categories' names
                // unless each is a single line (Consumables). A button is
                // its category's sub category slot
                // (WuxWorkerInspectPopup.OpenItemSubCategory); the open one is lit.
                printItemViewList = function () {
                    let printSubs = function (type, typeHeading) {
                        let lastHeading = "";
                        return WuxGearSets.GetSubCategories(type).map(sub => {
                            let heading = "";
                            let subHeading = sub.heading || typeHeading;
                            if (subHeading !== lastHeading) {
                                lastHeading = subHeading;
                                heading = subHeading !== "" ? `<div class="wuxStyleViewGroup">${subHeading}</div>` : "";
                            }
                            return `${heading}<input type="hidden" class="wuxStyleViewItem-flag" name="${type.getAttribute(WuxGearSets.GetLitSlot(sub))}" value="0">
                                <div class="wuxStyleViewItem">
                                    ${WuxSheetMain.Button(type.getAttribute(WuxGearSets.GetButtonSlot(sub)), sub.title, "wuxStyleViewItemButton")}
                                    <span class="wuxItemViewCount">${sub.itemNames.length}</span>
                                </div>`;
                        }).join("");
                    };
                    let blocks = WuxGearCatalogs.Sections.flatMap(section => WuxGearCatalogs.GetTabs(section)).map(tab => {
                        let isGrouped = tab.types.length > 1 && tab.types.some(type => WuxGearSets.GetSubCategories(type).length > 1);
                        return WuxSheetMain.HiddenField(tab.flag, `<div class="wuxStyleViewSkill">${tab.title}</div>
                            ${tab.types.map(type => printSubs(type, isGrouped ? type.getTitle() : "")).join("")}`);
                    }).join("");
                    return `<div class="wuxStyleViewList wuxItemViewList">${printDropToggle("droplist")}<div class="wuxStyleViewListInner">${blocks}</div></div>`;
                },

                // The open sub category: its title, category and item count.
                printItemViewHead = function () {
                    let field = suffix => `<span name="${WuxDef.GetAttribute("Popup_InspectSelectType", suffix)}"></span>`;
                    return `<div class="wuxStyleViewHead wuxItemViewHead">
                        <div class="wuxStyleViewTitleRow">
                            <span class="wuxStyleViewTitle" name="${WuxDef.GetAttribute("Popup_InspectSelectType", "ItemViewTitle")}"></span>
                        </div>
                        <div class="wuxViewFacts">
                            ${printViewFact("Category", field("ItemViewGroup"))}
                            ${printViewFact("Items", field("ItemViewCount"))}
                        </div>
                    </div>`;
                },

                // The crafting view's left column: the categories by section (WuxCrafting,
                // WJS-Crafting.js), the open one with its sub categories under it, each with
                // how many items it lists now. A sub category is a page of cards, and so is a
                // category with only one. Ones with nothing listed are hidden: a section's tab
                // lists only its own, "I can make now" every section with something to make.
                printCraftViewList = function () {
                    let viewDef = WuxDef.Get("Popup_CraftView");
                    let entry = (key, title, entryClass) => WuxSheetMain.HiddenField(viewDef.getAttribute(`show_${key}`),
                        `<input type="hidden" class="wuxStyleViewItem-flag" name="${viewDef.getAttribute(`lit_${key}`)}" value="0">
                        <div class="wuxStyleViewItem${entryClass}">
                            ${WuxSheetMain.Button(viewDef.getAttribute(`item_${key}`), title, "wuxStyleViewItemButton")}
                            <span class="wuxItemViewCount" name="${viewDef.getAttribute(`count_${key}`)}"></span>
                        </div>`);
                    let item = category => entry(category.key, category.title, "") + (category.subs.length <= 1 ? ""
                        : WuxSheetMain.HiddenField(viewDef.getAttribute(`subs_${category.key}`),
                            category.subs.map(sub => entry(`${category.key}_${sub.key}`, sub.title, " wuxCraftViewSub")).join("")));
                    let list = section => WuxSheetMain.HiddenField(viewDef.getAttribute(`section_${section.key}`),
                        `<div class="wuxStyleViewSkill">${section.title}</div>
                        ${WuxCrafting.GetCategories().filter(category => category.section === section).map(item).join("")}`);
                    return `<div class="wuxStyleViewList wuxItemViewList">${printDropToggle("droplist")}<div class="wuxStyleViewListInner">
                        ${WuxCrafting.GetSections().map(list).join("")}</div></div>`;
                },

                // The open crafting sub category: its title, category, skill and item count.
                printCraftViewHead = function () {
                    let field = suffix => `<span name="${WuxDef.GetAttribute("Popup_CraftView", suffix)}"></span>`;
                    return `<div class="wuxStyleViewHead wuxItemViewHead">
                        <div class="wuxStyleViewTitleRow">
                            <span class="wuxStyleViewTitle" name="${WuxDef.GetAttribute("Popup_CraftView", "title")}"></span>
                        </div>
                        <div class="wuxViewFacts">
                            ${printViewFact("Category", field("category"))}
                            ${printViewFact("Skill", field("skill"))}
                            ${printViewFact("Items", field("count"))}
                        </div>
                    </div>`;
                },

                // The crafting view's sidebar: the selected item's set-up (Popup_CraftSetup,
                // written by CraftingInspectionPopup.writeSetup, Worker-InspectPopup.js). A
                // blueprint picks by hand or with magic and one of the owned materials, each
                // with its elements and traits; a recipe picks how many. Then its parts, needed
                // and owned, the owned goods to pick from for "any" parts, its check and its work. Start Project shows once everything is there.
                printCraftSetup = function () {
                    let setupDef = WuxDef.Get("Popup_CraftSetup");
                    let attr = suffix => setupDef.getAttribute(suffix);
                    let flag = (flagClass, suffix) => `<input type="hidden" class="${flagClass}" name="${attr(suffix)}" value="0">`;
                    let way = (suffix, title) => `${flag("wuxCraftSetupShow-flag", `show${suffix}`)}<div class="wuxCraftSetupWay">
                        ${flag("wuxCraftSetupLit-flag", `lit${suffix}`)}${WuxSheetMain.Button(attr(suffix), title, "wuxCraftSetupChoice")}</div>`;
                    let material = entry => `${flag("wuxCraftSetupMaterial-flag", `matstate_${entry.key}`)}<div class="wuxCraftSetupMaterial">
                        ${flag("wuxCraftSetupLit-flag", `matlit_${entry.key}`)}${WuxSheetMain.Button(attr(`mat_${entry.key}`),
                            `<span class="wuxCraftSetupRow"><span class="wuxCraftSetupName">${entry.name}</span><span class="wuxStyleDots">${entry.elements.map(element =>
                                `<span class="wuxStyleDot wuxStyleDot-${element}" title="${element}"></span>`).join("")}</span>
                            <span class="wuxCraftSetupHave" name="${attr(`mathave_${entry.key}`)}"></span>
                            <span class="wuxCraftSetupTraits">${entry.traits.join(", ")}</span></span>`, "wuxCraftSetupChoice")}</div>`;
                    let part = "";
                    for (let i = 1; i <= WuxCrafting.GetMaxParts(); i++) {
                        part += `${flag("wuxCraftSetupPart-flag", `partstate${i}`)}<div class="wuxCraftSetupPart">
                            <span name="${attr(`part${i}`)}"></span>
                            <span class="wuxCraftSetupPartHave" name="${attr(`parthave${i}`)}"></span></div>`;
                    }
                    let picks = Array.from({length: WuxCrafting.PickLines}, (empty, index) => index + 1).map(i =>
                        `${flag("wuxCraftSetupPick-flag", `pickstate${i}`)}<div class="wuxCraftSetupPick">
                            <div class="wuxCraftSetupPickText">
                                <div class="wuxCraftSetupPickName"><span name="${attr(`pickname${i}`)}"></span></div>
                                <div class="wuxCraftSetupPickInfo"><span name="${attr(`pickinfo${i}`)}"></span></div>
                            </div>
                            <div class="wuxCraftSetupStepper">
                                ${WuxSheetMain.Button(attr(`pickdown${i}`), "&minus;", "wuxCraftSetupStep")}
                                <input type="number" class="wuxCraftSetupInput wuxCraftSetupPickInput" name="${attr(`picknum${i}`)}" value="0" min="0">
                                ${WuxSheetMain.Button(attr(`pickup${i}`), "&plus;", "wuxCraftSetupStep")}
                            </div>
                        </div>`).join("");
                    let text = (label, suffix) => `<div class="wuxCraftSetupLabel">${label}</div>
                        <div class="wuxCraftSetupText"><span name="${attr(suffix)}"></span></div>`;
                    return `<div class="wuxCartSidebar wuxCraftSide">
                        <div class="wuxCartHead"><span class="wuxCartTitle">${setupDef.getTitle()}</span></div>
                        ${flag("wuxCartEmpty-flag", "")}
                        <div class="wuxCartEmpty">Select an item to set up its project.</div>
                        ${flag("wuxCraftSetup-flag", "")}
                        <div class="wuxCraftSetup">
                            <div class="wuxCraftSetupTitle"><span name="${attr("")}"></span></div>
                            ${flag("wuxCraftSetupKind-flag", "kind")}
                            <div class="wuxCraftSetupBlueprint">
                                <div class="wuxCraftSetupLabel">How</div>
                                <div class="wuxCraftSetupWays">${way("hand", "By hand")}${way("magic", "With magic")}</div>
                                <div class="wuxCraftSetupLabel">Material, <span name="${attr("matneed")}"></span></div>
                                <div class="wuxCraftSetupNote wuxCraftSetupAbout"><span name="${attr("mattext")}"></span></div>
                                ${WuxCrafting.GetMaterials().map(material).join("")}
                                ${flag("wuxCraftSetupNote-flag", "matnote")}
                                <div class="wuxCraftSetupNote"><span name="${attr("matnote")}"></span></div>
                            </div>
                            ${flag("wuxCraftSetupKind-flag", "kind")}
                            <div class="wuxCraftSetupRecipe">
                                <div class="wuxCraftSetupLabel">How many</div>
                                <div class="wuxCraftSetupCount">
                                    <div class="wuxCraftSetupStepper">
                                        ${WuxSheetMain.Button(attr("down"), "&minus;", "wuxCraftSetupStep")}
                                        <input type="number" class="wuxCraftSetupInput" name="${attr("count")}" value="1" min="1">
                                        ${WuxSheetMain.Button(attr("up"), "&plus;", "wuxCraftSetupStep")}
                                    </div>
                                    <span class="wuxCraftSetupMax" name="${attr("max")}"></span>
                                </div>
                            </div>
                            ${flag("wuxCraftSetupParts-flag", "partstate1")}
                            <div class="wuxCraftSetupLabel wuxCraftSetupPartsLabel">Parts</div>
                            ${part}
                            ${flag("wuxCraftSetupPicks-flag", "pickshow")}
                            <div class="wuxCraftSetupPicks">
                                <div class="wuxCraftSetupLabel">Choose what to use, <span name="${attr("pickcount")}"></span></div>
                                <div class="wuxCraftSetupPickTools">
                                    <div class="wuxCraftSetupWay">${WuxSheetMain.Button(attr("pickclear"), "Clear", "wuxCraftSetupChoice")}</div>
                                    ${flag("wuxCraftSetupShow-flag", "pickrest")}<div class="wuxCraftSetupWay">
                                        ${WuxSheetMain.Button(attr("pickfill"), "Pick the rest", "wuxCraftSetupChoice")}</div>
                                </div>
                                ${picks}
                                ${flag("wuxCraftSetupShow-flag", "pickmore")}<div class="wuxCraftSetupWay">
                                    ${WuxSheetMain.Button(attr("pickturn"), `<span name="${attr("pickmore")}"></span>`, "wuxCraftSetupChoice")}</div>
                            </div>
                            ${text("Check", "check")}
                            ${text("Work", "work")}
                        </div>
                        ${flag("wuxCraftSetup-flag", "state")}
                        <div class="wuxCartCheckout wuxCraftSetupFoot">
                            ${flag("wuxCraftSetupState-flag", "state")}
                            <div class="wuxCraftSetupStatus"><span name="${attr("status")}"></span></div>
                            ${flag("wuxCraftSetupShop-flag", "canshop")}
                            <div class="wuxCraftSetupShop">${WuxSheetMain.Button(attr("shop"), "Shop for missing parts", "wuxPopupActionButton")}</div>
                            ${flag("wuxCraftSetupState-flag", "state")}
                            <div class="wuxCraftSetupStart">${WuxSheetMain.Button(attr("start"), "Start Project", "wuxPopupActionButton")}</div>
                        </div>
                    </div>`;
                },

                // The crafting view's tabs: a section's categories, or only what the character
                // has the training and parts for, from all of them.
                printCraftTabs = function () {
                    let viewDef = WuxDef.Get("Popup_CraftView");
                    let tab = (filter, title) => `<input type="hidden" class="wuxCatalogTab-flag" name="${viewDef.getAttribute(`lit${filter}`)}" value="0">`
                        + WuxSheetMain.Button(viewDef.getAttribute(filter), title, "wuxCatalogTab");
                    return WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectSelectType", "CraftView"),
                        `<div class="wuxCatalogTabs">${WuxCrafting.GetSections().map(section => tab(section.key, section.title)).join("")}${tab("ready", "I can make now")}</div>`);
                },

                // The header holds the catalog's tabs, so they stay in view while the
                // list scrolls. Jin, cost and Add/Purchase are in the Selected sidebar.
                printHeader = function () {
                    return printCatalogSearch() + printCatalogTabs();
                },

                // The item and style catalogs' search box, beside the popup's title: finds
                // names in every category or style (WuxWorkerInspectPopup.SearchCatalog). The
                // x, there while searching, goes back to the page that was open.
                printCatalogSearch = function () {
                    let searchDef = WuxDef.Get("Popup_CatalogSearch");
                    return `<input type="hidden" class="wuxCatalogSearch-flag" name="${searchDef.getAttribute("show")}" value="0">
                        <div class="wuxCatalogSearch">
                            <input type="text" class="wuxCatalogSearchText" name="${searchDef.getAttribute()}" placeholder="Search all by name" title="${searchDef.getTitle()}. Put ; between searches to look for several at once.">
                            <input type="hidden" class="wuxCatalogSearchOn-flag" name="${searchDef.getAttribute(WuxDef._max)}" value="0">
                            ${WuxSheetMain.Button(searchDef.getAttribute("clear"), "&times;", "wuxCatalogSearchClear")}
                        </div>`;
                },
                // The search's own tab, lit and first in the row while searching. It is the open
                // page, so there is nothing to press.
                // The tab of the crafting project being shopped for, there while it is
                // (writeShop, Worker-InspectPopup.js): pressed from another tab, it goes back.
                printShopTab = function () {
                    let shopDef = WuxDef.Get("Popup_CraftShop");
                    return `<input type="hidden" class="wuxCatalogTab-flag" name="${shopDef.getAttribute("tab")}" value="0">`
                        + WuxSheetMain.Button(shopDef.getAttribute("return"), `<span class="wuxShopIcon"></span><span name="${shopDef.getAttribute()}"></span>`,
                            "wuxCatalogTab wuxCatalogTabShop");
                },
                // The shop's sidebar: everything missing, then a line for each part, or under the
                // part's name one for each sub category that sells some (WuxCrafting.GetShopLines).
                // Shown and folded like the search's list.
                printShopList = function () {
                    let shopDef = WuxDef.Get("Popup_CraftShop");
                    let field = suffix => `<span name="${shopDef.getAttribute(suffix)}"></span>`;
                    let lines = Array.from({length: WuxCrafting.ShopLines}, (empty, index) => index + 1).map(i =>
                        WuxSheetMain.HiddenField(shopDef.getAttribute(`head${i}`), `<div class="wuxStyleViewSkill wuxShopListHead">${field(`head${i}`)}</div>`)
                        + WuxSheetMain.HiddenField(shopDef.getAttribute(`part${i}`),
                            `<div class="wuxStyleViewGroup wuxShopPart">${field(`part${i}`)}<span class="wuxShopPartHave" name="${shopDef.getAttribute(`have${i}`)}"></span></div>`)
                        + WuxSheetMain.HiddenField(shopDef.getAttribute(`name${i}`),
                            `<input type="hidden" class="wuxShopSub-flag" name="${shopDef.getAttribute(`sub${i}`)}" value="0">
                            <input type="hidden" class="wuxStyleViewItem-flag" name="${shopDef.getAttribute(`lit${i}`)}" value="0">
                            <div class="wuxStyleViewItem">
                                ${WuxSheetMain.Button(shopDef.getAttribute(`go${i}`), field(`name${i}`), "wuxStyleViewItemButton")}
                                <span class="wuxItemViewCount" name="${shopDef.getAttribute(`count${i}`)}"></span>
                            </div>`)).join("");
                    return `<input type="hidden" class="wuxSearchList-flag wuxShopOpen-flag" name="${shopDef.getAttribute(WuxDef._max)}" value="0">
                        <div class="wuxStyleViewList wuxSearchList">${printDropToggle("droplist")}<div class="wuxStyleViewListInner">${lines}</div></div>`;
                },
                // The line over the shop's first page.
                printShopHead = function () {
                    let shopDef = WuxDef.Get("Popup_CraftShop");
                    return `<input type="hidden" class="wuxShopBar-flag" name="${shopDef.getAttribute("bar")}" value="0">
                        <div class="wuxShopBar">
                            <span class="wuxShopIcon"></span>
                            <span class="wuxSearchFound" name="${shopDef.getAttribute("found")}"></span>
                            ${WuxSheetMain.Button(shopDef.getAttribute("all"), "Select all missing", "wuxSearchAll")}
                        </div>`;
                },
                // In the Selected sidebar while shopping for a project: what is still missing with
                // the cart bought, and under the checkout the way back to the set-up.
                printShopCart = function (checkout) {
                    let shopDef = WuxDef.Get("Popup_CraftShop");
                    let flag = `<input type="hidden" class="wuxShopCart-flag" name="${shopDef.getAttribute("tab")}" value="0">`;
                    return `${flag}<div class="wuxShopCart wuxShopStill"><span name="${shopDef.getAttribute("still")}"></span></div>${checkout}
                        ${flag}<div class="wuxShopCart">${WuxSheetMain.Button(shopDef.getAttribute("back"), "Back to project", "wuxShopBack")}</div>`;
                },
                printSearchTab = function () {
                    let searchDef = WuxDef.Get("Popup_CatalogSearch");
                    return `<input type="hidden" class="wuxCatalogTab-flag" name="${searchDef.getAttribute(WuxDef._max)}" value="0">
                        <div class="wuxButton wuxCatalogTab wuxCatalogTabSearch" title="${searchDef.getTitle()}"><span><span class="wuxSearchIcon"></span></span></div>`;
                },
                // The search's sidebar, in place of the open tab's list: a line for each category
                // or style with a match, with how many (writeCatalogSearch, Worker-InspectPopup.js,
                // whose CATALOG_SEARCH_LINES is the number of lines).
                printSearchList = function () {
                    let searchDef = WuxDef.Get("Popup_CatalogSearch");
                    let lines = Array.from({length: 100}, (empty, index) => index + 1).map(i =>
                        WuxSheetMain.HiddenField(searchDef.getAttribute(`head${i}`),
                            `<div class="wuxStyleViewSkill"><span name="${searchDef.getAttribute(`head${i}`)}"></span></div>`)
                        + WuxSheetMain.HiddenField(searchDef.getAttribute(`name${i}`),
                            `<input type="hidden" class="wuxStyleViewItem-flag" name="${searchDef.getAttribute(`lit${i}`)}" value="0">
                            <div class="wuxStyleViewItem">
                                ${WuxSheetMain.Button(searchDef.getAttribute(`go${i}`), `<span name="${searchDef.getAttribute(`name${i}`)}"></span>`, "wuxStyleViewItemButton")}
                                <span class="wuxItemViewCount" name="${searchDef.getAttribute(`count${i}`)}"></span>
                            </div>`)).join("");
                    return `<input type="hidden" class="wuxSearchList-flag" name="${searchDef.getAttribute(WuxDef._max)}" value="0">
                        <div class="wuxStyleViewList wuxSearchList">${printDropToggle("droplist")}<div class="wuxStyleViewListInner">${lines}
                            ${WuxSheetMain.HiddenField(searchDef.getAttribute("more"), `<div class="wuxStyleViewGroup"><span name="${searchDef.getAttribute("more")}"></span></div>`)}
                        </div></div>`;
                },
                // The line over a search's cards: how much of the page matches, and a button for all
                // of it. With no match (the open slot "0") the page's own header is hidden.
                printSearchHead = function () {
                    let searchDef = WuxDef.Get("Popup_CatalogSearch");
                    return `<input type="hidden" class="wuxSearchHead-flag" name="${searchDef.getAttribute(WuxDef._max)}" value="0">
                        <input type="hidden" class="wuxSearchOpen-flag" name="${searchDef.getAttribute("open")}" value="0">
                        <div class="wuxSearchHead">
                            <span class="wuxSearchIcon"></span>
                            <span class="wuxSearchFound" name="${searchDef.getAttribute("found")}"></span>
                            ${WuxSheetMain.Button(searchDef.getAttribute("all"), "See all", "wuxSearchAll")}
                        </div>`;
                },

                // The Selected sidebar: what the player has picked, kept while they
                // switch tabs or filters (InspectCart, Worker-InspectPopup.js), then
                // Jin, cost and Add/Purchase. Each line works like an owned item on the
                // Gear page: name, amount (typed, or with - and +, for items) and remove, with its
                // details behind a click.
                // The worker writes a line's name (and show flag), amount and details
                // into Popup_CartSlot<i>, its _max and its _info.
                printCartSidebar = function (jobsDictionary) {
                    let cartDef = WuxDef.Get("Popup_Cart");
                    let countAttr = cartDef.getAttribute(WuxDef._max);
                    let moreAttr = cartDef.getAttribute(WuxDef._info);
                    let removeDef = WuxDef.Get("Popup_CartRemove");
                    let openDef = WuxDef.Get("Popup_CartOpen");
                    let stepDef = WuxDef.Get("Popup_CartStep");
                    let lines = "";
                    for (let i = 1; i <= 20; i++) {
                        lines += `<input type="hidden" class="wuxCartSlot-flag" name="${WuxDef.GetAttribute("Popup_CartSlot", `${i}`)}" value="0">
                        <div class="wuxCartSlot">
                            <input type="checkbox" class="wuxCartOpen" name="${openDef.getAttribute(`${i}`)}" title="${openDef.getTitle()}">
                            <div class="wuxCartSlotHead">
                                <span class="wuxCartCaret"></span>
                                <span class="wuxCartName" name="${WuxDef.GetAttribute("Popup_CartSlot", `${i}`)}"></span>
                                <input type="hidden" class="wuxCartStep-flag" name="${WuxDef.GetAttribute("Popup_CartSlot", `${i}${WuxDef._max}`)}" value="0">
                                <div class="wuxCartStepper">
                                    <div class="wuxCartStepButton" title="${stepDef.getTitle()}"><input type="checkbox" name="${stepDef.getAttribute(`Down${i}`)}"><span>&minus;</span></div>
                                    <input type="number" class="wuxCartAmount" name="${stepDef.getAttribute(`Set${i}`)}" value="0" min="0" max="999" title="${stepDef.getTitle()}">
                                    <div class="wuxCartStepButton" title="${stepDef.getTitle()}"><input type="checkbox" name="${stepDef.getAttribute(`Up${i}`)}"><span>+</span></div>
                                </div>
                                <div class="wuxCartRemove" title="${removeDef.getTitle()}"><input type="checkbox" class="wuxCartRemoveBox" name="${removeDef.getAttribute(`${i}`)}"><span>&times;</span></div>
                            </div>
                            <div class="wuxCartDetails"><span name="${WuxDef.GetAttribute("Popup_CartSlot", `${i}${WuxDef._info}`)}"></span></div>
                        </div>`;
                    }
                    return `<div class="wuxCartSidebar">
                        <div class="wuxCartHead">
                            <span class="wuxCartTitle">${cartDef.getTitle()}</span>
                            <input type="hidden" class="wuxCartCount-flag" name="${countAttr}" value="0">
                            <span class="wuxCartCount" name="${countAttr}">0</span>
                        </div>
                        <input type="hidden" class="wuxCartEmpty-flag" name="${countAttr}" value="0">
                        <div class="wuxCartEmpty">Nothing selected yet. What you pick stays here while you change tabs or filters.</div>
                        <div class="wuxCartList">${lines}</div>
                        ${printStyleCart()}
                        ${printJobCart(jobsDictionary)}
                        ${WuxSheetMain.HiddenField(moreAttr, `<div class="wuxCartMore"><span name="${moreAttr}"></span></div>`)}
                        <div class="wuxCartCheckout">${printShopCart(printAddButton())}</div>
                    </div>`;
                },

                // The style view's sidebar, in place of the Selected lines: the styles to
                // learn, then every learned style. Each style's _cart says where it shows
                // ("add", "learned", "forget" for learned but forgotten on save, or "0");
                // writeStyleCart (Worker-InspectPopup.js) writes them. A line's name opens
                // its style (its TechAutoFilter field); x (_cartx) unselects it, forgets
                // it, or keeps it again (WuxWorkerInspectPopup.ToggleCartStyle).
                printStyleCart = function () {
                    let viewDef = WuxDef.Get("Popup_StyleView");
                    let seen = new Set();
                    let keys = WuxStyleSets.GetStyleSkillDefinitions().map(definition => definition.getTitle()).concat([WuxStyleSets.General])
                        .flatMap(title => WuxStyleSets.GetStylesForSkill(title))
                        .filter(key => !seen.has(key) && seen.add(key) && WuxDef.Get(key) != undefined);
                    // One line per style; CSS order puts it under To learn or Learned.
                    let line = key => {
                        let styleDefinition = WuxDef.Get(key);
                        return `<input type="hidden" class="wuxStyleCartLine-flag" name="${styleDefinition.getAttribute("_cart")}" value="0">
                            <div class="wuxStyleCartLine">
                                ${WuxSheetMain.Button(styleDefinition.getAttribute(),
                                    `<span class="wuxStyleCartName">${styleDefinition.getTitle()}</span>${printStyleElementDots(key)}`, "wuxStyleCartOpen")}
                                <div class="wuxCartRemove wuxStyleCartToggle"><input type="checkbox" class="wuxCartRemoveBox" name="${styleDefinition.getAttribute("_cartx")}"><span class="wuxStyleCartRemoveIcon">&times;</span><span class="wuxStyleCartUndoIcon">&#8634;</span></div>
                            </div>`;
                    };
                    return `<div class="wuxStyleCart">
                        <div class="wuxStyleCartGroup wuxStyleCartAddHead">To learn</div>
                        <input type="hidden" class="wuxStyleCartEmpty-flag" name="${viewDef.getAttribute("addcount")}" value="0">
                        <div class="wuxStyleCartEmpty">Select a style to learn it.</div>
                        <input type="hidden" class="wuxStyleCartLearnedHead-flag" name="${viewDef.getAttribute("learned")}" value="0">
                        <div class="wuxStyleCartGroup wuxStyleCartLearnedHead">Learned</div>
                        ${keys.map(line).join("")}
                    </div>`;
                },

                // A Gear page catalog's categories as tabs above its list. Each section's
                // row shows while one of its categories is open (Popup_InspectSelectType
                // "Tab<section>"), and the open category's tab is lit (its type's _max
                // flag) - both written by setCatalogTabs (Worker-InspectPopup.js). A
                // group's shared tab opens its first category.
                printCatalogTabs = function () {
                    let output = "";
                    let printTab = (flagAttribute, type, title) =>
                        `<input type="hidden" class="wuxCatalogTab-flag" name="${flagAttribute}" value="0">` +
                        WuxSheetMain.Button(type.getAttribute(), title, "wuxCatalogTab");
                    WuxGearCatalogs.Sections.forEach(section => {
                        let tabs = WuxGearCatalogs.GetTabs(section).map(tab => printTab(tab.flag, tab.types[0], tab.title)).join("");
                        output += WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectSelectType", `Tab${section.name}`),
                            printCatalogDrop(`<div class="wuxCatalogTabs">${section.name === "Gear" ? printShopTab() : ""}${printSearchTab()}${tabs}</div>`, "droptabs"));
                    });
                    output += printStyleCatalogTabs();
                    output += printStyleSkillTabs();
                    output += printPerkCatalogTabs();
                    output += printCraftTabs();
                    return `<div class="wuxCatalogTabsWrap">${output}</div>`;
                },

                // The style catalog's tabs: a row of style groups (the Styles page's
                // filter groups, plus Recommended), then the open
                // group's filters. A group tab opens its first filter
                // (openStyleFilterTechniqueInspection). setCatalogTabs
                // (Worker-InspectPopup.js) lights the open group and filter.
                printStyleCatalogTabs = function () {
                    let tab = (def, title, extraClass) =>
                        `<input type="hidden" class="wuxCatalogTab-flag" name="${def.getAttribute(WuxDef._max)}" value="0">` +
                        WuxSheetMain.Button(def.getAttribute(), title, `wuxCatalogTab${extraClass ? ` ${extraClass}` : ""}`);
                    // An Awakening's styles come only with its perk (WuxStyleSets.IsPerkStyle):
                    // no tab, and no group tab once none of its styles is left.
                    let groupFilters = baseDef => WuxStyleSets.Sort(WuxDef.Filter([new DatabaseFilterData("group", "TechAutoFilter"), new DatabaseFilterData("subGroup", baseDef.getTitle())])
                        .filter(filterDef => !WuxStyleSets.IsPerkStyle(filterDef.name)), filterDef => filterDef.name);
                    let baseGroups = WuxDef.Filter([new DatabaseFilterData("group", "TechAutoFilter"), new DatabaseFilterData("subGroup", "BaseGroup")])
                        .filter(baseDef => groupFilters(baseDef).length > 0);
                    let recommendedDef = WuxDef.Get("Forme_RecommendedStyles");

                    let groupTabs = baseGroups.map(baseDef => tab(baseDef, baseDef.getTitle().replace(/ Technique Filters$/, ""))).join("");
                    groupTabs += tab(recommendedDef, recommendedDef.getTitle());

                    let filterRows = baseGroups.map(baseDef => {
                        let filters = groupFilters(baseDef);
                        return WuxSheetMain.HiddenField(baseDef.getAttribute(WuxDef._max),
                            printCatalogDrop(`<div class="wuxCatalogTabs wuxCatalogTabsSub">${filters.map(filterDef => tab(filterDef, filterDef.getTitle())).join("")}</div>`, "dropfilters"));
                    }).join("");

                    return WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectSelectType", "TabStyle"),
                        `${printCatalogDrop(`<div class="wuxCatalogTabs wuxCatalogTabsGroups">${groupTabs}</div>`, "dropgroups")}${filterRows}`);
                },

                // The style view's tabs: every skill that holds styles, then General. A
                // tab is the same field as its Styles page card's Browse button
                // (WuxWorkerInspectPopup.OpenSkillStyles); the open one is lit (_styletab).
                printStyleSkillTabs = function () {
                    let viewDef = WuxDef.Get("Popup_StyleView");
                    let learnedTab = WuxSheetMain.HiddenField(viewDef.getAttribute("learned"),
                        `<input type="hidden" class="wuxCatalogTab-flag" name="${viewDef.getAttribute("learnedtab")}" value="0">` +
                        WuxSheetMain.Button(viewDef.getAttribute("learnedbrowse"), "Learned", "wuxCatalogTab wuxCatalogTabLearned"));
                    let tabs = learnedTab + WuxStyleSets.GetStyleSkillDefinitions().concat([WuxDef.Get("Forme_GeneralStyles")]).map(definition =>
                        `<input type="hidden" class="wuxCatalogTab-flag" name="${definition.getAttribute("_styletab")}" value="0">` +
                        WuxSheetMain.Button(definition.getAttribute("_stylebrowse"), definition.getTitle(), "wuxCatalogTab")).join("");
                    return WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectSelectType", "StyleView"),
                        printCatalogDrop(`<div class="wuxCatalogTabs">${printSearchTab()}${tabs}</div>`, "dropskills"));
                },

                // The Perk catalog's primary tabs: Awakenings, Ascensions, then the rest of
                // Perks.json's Tabs (Instincts, Expertise), each split into sub filters
                // (a perk's Category: an Awakening's element, Human or Spirit Ascensions;
                // Skill Points leads Expertise). getPerkCatalogTabs,
                // Worker-InspectPopup.js, builds the same list. Popup_PerkTab's key opens
                // a tab, its "<key>lit" slot lights the open one (setCatalogTabs).
                getPerkCatalogTabs = function () {
                    let skillPoints = {name: "Skill Points", requires: ""};
                    let tabs = [{key: "awakening", title: "Awakenings", groups: []}, {key: "ascension", title: "Ascensions", groups: []}];
                    let addToTab = function (tabTitle, groupTitle, perk) {
                        let tab = tabs.find(entry => entry.title === tabTitle);
                        if (tab == undefined) {
                            tab = {key: Format.ToFieldName(tabTitle), title: tabTitle, groups: []};
                            if (tabTitle === "Expertise") tab.groups.push({title: skillPoints.name, perks: []});
                            tabs.push(tab);
                        }
                        let group = tab.groups.find(entry => entry.title === groupTitle);
                        if (group == undefined) {
                            group = {title: groupTitle, perks: []};
                            tab.groups.push(group);
                        }
                        group.perks.push(perk);
                    };
                    WuxPerks.Filter([new DatabaseFilterData("group", "Branch Perks")])
                        .concat(WuxPerks.Filter([new DatabaseFilterData("group", "Perk Technique")])).forEach(perk => {
                        if (perk.tab) addToTab(perk.tab, perk.category, perk);
                    });
                    addToTab("Expertise", skillPoints.name, skillPoints);
                    return tabs;
                },
                printPerkCatalogTabs = function () {
                    let tabDef = WuxDef.Get("Popup_PerkTab");
                    let tabs = getPerkCatalogTabs().map(tab =>
                        `<input type="hidden" class="wuxCatalogTab-flag" name="${tabDef.getAttribute(`${tab.key}lit`)}" value="0">` +
                        WuxSheetMain.Button(tabDef.getAttribute(tab.key), tab.title, "wuxCatalogTab")).join("");
                    return WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectSelectType", "TabPerk"),
                        printCatalogDrop(`<div class="wuxCatalogTabs">${tabs}</div>`, "droptabs"));
                },

                // A row of tabs. In a narrow popup it's a dropdown showing the lit tab,
                // opened and closed by clicking it (its toggle, Popup_InspectSelectType's
                // drop suffix, which setCatalogTabs in Worker-InspectPopup.js closes on
                // every open; WCSS-Footer.css, "Narrow inspection popups"). Wide, the
                // toggle is hidden and the row shows as before.
                printCatalogDrop = function (tabsRow, dropSuffix) {
                    return `<div class="wuxCatalogDrop">${printDropToggle(dropSuffix)}${tabsRow}</div>`;
                },
                printDropToggle = function (dropSuffix) {
                    return `<input type="checkbox" class="wuxDropToggle" name="${WuxDef.GetAttribute("Popup_InspectSelectType", dropSuffix)}" value="on">`;
                },

                printAddButton = function () {
                    let addType2Attr = WuxDef.GetAttribute("Popup_InspectAddType", "2");
                    let disabledPurchaseButton = `<div class="wuxButton wuxButtonDisabled"><span name="${addType2Attr}"></span></div>`;

                    let costDef = WuxDef.Get("Title_InspectionItemCost");
                    let jinAndCost = WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectShowAdd", "2"),
                        `<div class="wuxSlotSection"><span class="wuxSlotLabel">${WuxDef.GetTitle("Title_YourJin")}</span><span class="wuxSlotData"><span name="${WuxDef.GetAttribute("Jin")}"></span>${WuxSheetMain.JinCoin()}</span></div>` +
                        `<div class="wuxSlotSection"><span class="wuxSlotLabel">${costDef.getTitle()}</span><span class="wuxSlotData"><span name="${costDef.getAttribute()}"></span>${WuxSheetMain.JinCoin()}</span></div>`);

                    // Style Points - same wealth-display section as Jin/Cost above, but
                    // for the style adding system (performStyleFilterInspection,
                    // Worker-InspectPopup.js, always opens with the base add-type slot).
                    // Reuses the "Technique" WuxDef the sidebar's own points widget
                    // already tracks (WuxWorkerBuild.updatePoints, WJS-Service.js), via
                    // the same SlotDisplay widget used for Advancement/Perk points and
                    // gear slots (WuxGS-Advancement.js, WuxGS-Base.js) - its
                    // wuxSlotStateFlag reads _error's existing -1/0/1 over/exact/under
                    // value and colors wuxSlotData's background accordingly
                    // (WCSS-Specialized.css), matching that same pattern exactly.
                    let stylePointsDef = WuxDef.Get("Technique");
                    // With Training Points beside it (PoolPointsDisplay, WuxGS-MainSheet.js).
                    let stylePoints = WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectShowAdd"),
                        WuxSheetMain.PoolPointsDisplay("Style Pts", stylePointsDef.name));

                    // Only the style/technique catalog spends style points - the item
                    // catalog also opens with Popup_InspectShowAdd "on" (its own
                    // Add Items addType), so gating on that flag alone
                    // isn't enough. Gated on Popup_InspectSelectType's own suffix "4"
                    // instead (set by setPopupType, Worker-InspectPopup.js) - the max
                    // slot now also covers the Perk Technique catalog (both render
                    // TechPopupValues cards), so Style Points needs its own dedicated
                    // flag to stay limited to the actual style catalog.
                    let stylePointsSection = WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectSelectType", "4"), stylePoints);

                    // Perk Points - same pattern as Style Points above, but for the
                    // Perk Technique catalog (performAllPerkTechniqueInspection,
                    // Worker-InspectPopup.js), which spends Perk Points instead of
                    // Style Points. That popup renders the same TechPopupValues cards
                    // as the style catalog (suffix "_max" on Popup_InspectSelectType
                    // covers both), so it needs its own dedicated flag - suffix "3",
                    // set "on" only for "Popup_PerkInspectionName" - to show Perk
                    // Points without also showing it for the style catalog.
                    let perkPointsDef = WuxDef.Get("Perk");
                    let perkPoints = WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectShowAdd"),
                        WuxSheetMain.SlotDisplay("Perk Pts", perkPointsDef.getAttribute(WuxDef._error),
                            perkPointsDef.getAttribute(), perkPointsDef.getAttribute(WuxDef._max)));
                    let perkPointsSection = WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectSelectType", "3"), perkPoints);

                    // wuxPopupWealthSection (not an inline flex style) - .wuxHiddenField's
                    // shared CSS sets "display: inherit" when shown, so nested inside a
                    // plain flex-column div it becomes a flex container itself (default
                    // row direction), sitting Jin/Cost side by side instead of stacked.
                    // The dedicated class forces .wuxHiddenField back to block here
                    // (WCSS-Footer.css) without touching that generic rule everywhere
                    // else it's used.
                    // Job Points in the job view: what's left after the selection (Popup_JobView pts).
                    let jobViewDef = WuxDef.Get("Popup_JobView");
                    let jobPointsSection = WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectSelectType", "JobView"),
                        WuxSheetMain.PoolSlotDisplay("Job Points", {
                            error: jobViewDef.getAttribute("error"),
                            shown: jobViewDef.getAttribute("pts"),
                            max: WuxDef.GetAttribute("Job", WuxDef._max),
                            note: jobViewDef.getAttribute("tpnote")
                        }));

                    let wealthSection = `<div class="wuxPopupWealthSection">${jinAndCost}${stylePointsSection}${perkPointsSection}${jobPointsSection}</div>`;

                    // Base add-type slot's button is only clickable once at least one
                    // item is selected (Popup_InspectSelectedList, toggled per row by
                    // TechniqueInspectPopupAttributeHandler.toggleSelectedItem) - nothing
                    // is selected by default anymore, so the button starts disabled.
                    let disabledAddButton = `<div class="wuxButton wuxButtonDisabled"><span name="${WuxDef.GetAttribute("Popup_InspectAddType")}"></span></div>`;
                    let buttons = `<div style="display:flex;flex-direction:column;gap:4px;">` +
                        WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectShowAdd", "2"),
                            WuxSheetMain.HiddenFieldToggle(WuxDef.GetAttribute("Popup_InspectPurchaseAffordable"),
                                WuxSheetMain.Button(WuxDef.GetAttribute("Popup_InspectAddClick", "2"),
                                    `<span name="${addType2Attr}"></span>`, "wuxPopupActionButton"),
                                disabledPurchaseButton)) +
                        WuxSheetMain.HiddenField(WuxDef.GetAttribute("Popup_InspectShowAdd"),
                            WuxSheetMain.HiddenFieldToggle(WuxDef.GetAttribute("Popup_InspectSelectedList"),
                                // Training's amber while the selection draws Training (tpstate "2").
                                `<input type="hidden" class="wuxSlotStateFlag" name="${WuxDef.GetAttribute("Popup_InspectAddType", "tpstate")}" value="0"><div class="wuxTrainingButton">` +
                                WuxSheetMain.Button(WuxDef.GetAttribute("Popup_InspectAddClick"),
                                    `<span name="${WuxDef.GetAttribute("Popup_InspectAddType")}">Add</span>`, "wuxPopupActionButton") + `</div>`,
                                disabledAddButton)) +
                        // Before Add/Learn: how many Training Points the style or job
                        // selection will draw (writeSelectionTrainingCost, Worker-InspectPopup.js).
                        `<div class="wuxTrainingCost">${WuxSheetMain.TrainingNote(WuxDef.GetAttribute("Popup_InspectAddType", "tpnote"),
                            WuxDef.GetAttribute("Popup_InspectAddType", "tpstate"))}</div>` +
                        `</div>`;
                    return wealthSection + buttons;
                }

            return {
                Print: print,
                PrintHeader: printHeader
            }
        }()),

        ManualPopup = ManualPopup || (function () {
            'use strict';

            var
                cachedCategories,

                // Reserved Popup_ManualCategory value for the "More Info" pseudo-page
                // (moreInfoContent below) - never a real GuideCat definition name, so
                // it deliberately never appears in getCategories()'s array and can't be
                // reached via the header nav/dropdown. Worker-Manual.js's
                // OpenManualWithDefinitions sets Popup_ManualCategory to this exact
                // string, so it has to match here verbatim - the two files have no
                // shared constant to enforce that (generator vs. worker are separate
                // execution contexts), only this comment pair.
                moreInfoCategoryValue = "MoreInfo",

                // The GuideCat group holds two different kinds of entry now: the
                // category itself (subGroup "BaseGroup" - one per header nav/dropdown
                // entry) and its rule definitions (subGroup equal to the category's own
                // title - see getTopics below). Only the former belongs in the category
                // list itself.
                getCategories = function () {
                    if (cachedCategories == undefined) {
                        let guideCategories = WuxDef.Filter([new DatabaseFilterData("group", "GuideCat"),
                            new DatabaseFilterData("subGroup", "BaseGroup")]);
                        cachedCategories = guideCategories.map(function (guideCat) {
                            return {
                                value: guideCat.name,
                                title: guideCat.title,
                                topics: getTopics(guideCat)
                            };
                        });
                    }
                    return cachedCategories;
                },

                // A category's contents come from its own rule definitions - other
                // GuideCat-group entries whose subGroup names this category's title,
                // rather than the category definition's own description. Each rule
                // definition can carry several rules, one per description line, each
                // formatted "RuleType:value" (see getTopicsForRule) - all of them
                // concatenated in the order the rule definitions and their description
                // lines are encountered. Feeds both consumers of category.topics
                // (getCategories): categoryContent (main page) and sidebarCategory (TOC).
                getTopics = function (guideCat) {
                    let ruleDefinitions = WuxDef.Filter([new DatabaseFilterData("group", "GuideCat"),
                        new DatabaseFilterData("subGroup", guideCat.title)]);
                    let topics = [];
                    ruleDefinitions.forEach(function (ruleDefinition) {
                        ruleDefinition.descriptions.filter(rule => rule !== "").forEach(function (rule) {
                            topics = topics.concat(getTopicsForRule(rule));
                        });
                    });
                    return topics;
                },

                // A plain WuxDef definition, shown as its own title/description
                // stack (entry below) - no subtitle, unlike the dynamic More Info
                // page's moreInfoEntry, which still shows one.
                buildTopic = function (definition) {
                    return {
                        slug: definition.fieldName,
                        title: definition.title,
                        descriptions: getDescriptions(definition)
                    };
                },

                // A whole techset's worth of techniques, shown together as one
                // flextable grid (techniqueGroupEntry below) rather than as
                // separate topics. No title and no table-of-contents entry -
                // sidebarCategory filters these out entirely (they have no
                // .title/.slug at all) - the author supplies any heading
                // themselves via a separate Definitions rule if they want one.
                buildTechniqueGroupTopic = function (techset) {
                    return {
                        techniques: WuxTechs.Filter(new DatabaseFilterData("style", techset))
                    };
                },

                // Parses one "RuleType:value" rule line into the topics it
                // contributes to a category.
                getTopicsForRule = function (rule) {
                    let separatorIndex = rule.indexOf(":");
                    if (separatorIndex === -1) {
                        return [];
                    }
                    let ruleType = rule.substring(0, separatorIndex).trim();
                    let ruleValue = rule.substring(separatorIndex + 1).trim();
                    switch (ruleType) {
                        case "Group":
                            return WuxDef.Filter([new DatabaseFilterData("group", ruleValue)]).map(buildTopic);
                        case "SubGroup":
                            return WuxDef.Filter([new DatabaseFilterData("subGroup", ruleValue)]).map(buildTopic);
                        case "AlphabeticalGroup":
                            return WuxDef.Filter([new DatabaseFilterData("group", ruleValue)])
                                .sort((a, b) => a.title.localeCompare(b.title))
                                .map(buildTopic);
                        case "Definitions":
                            // Order is deliberate here (e.g. Character Creation's Origin
                            // -> Jobs -> Attributes -> ... flow) - left exactly as
                            // listed, never sorted.
                            return ruleValue.split(";")
                                .map(name => name.trim())
                                .filter(name => name !== "")
                                .map(name => WuxDef.Get(name))
                                .map(buildTopic);
                        case "TechniqueGroup":
                            return [buildTechniqueGroupTopic(ruleValue)];
                        default:
                            return [];
                    }
                },

                // Status effects specifically go through StatusData.getDescriptions()
                // (WAPI-Database.js) rather than the plain definition's own
                // descriptions - StatusDefinitionData (what WuxDef.Get/Filter
                // actually returns) carries the same raw descriptions array and the
                // endsOnRoundStart/endsOnTrigger flags, but never runs them through
                // getDescriptions() itself, so the auto-generated "This Status ends
                // when it is triggered." rider sentence never made it into the
                // definition - only StatusData (re-wrapping the same fields) knows
                // how to add it. Every other group just uses its own descriptions
                // array directly, same as before.
                getDescriptions = function (definition) {
                    let descriptions = definition.group === "Status"
                        ? new StatusData(definition).getDescriptions()
                        : definition.descriptions;
                    return descriptions.filter(d => d !== "");
                },

                anchorId = function (category, topic) {
                    return `manual-anchor-${category.value}-${topic.slug}`;
                },

                print = function () {
                    let categories = getCategories();
                    let categoryAttr = WuxDef.GetAttribute("Popup_ManualCategory");
                    let sidebarToggleAttr = WuxDef.GetAttribute("Popup_ManualSidebar");
                    let sidebar = `<div class="wuxManualSidebar">${categories.map(category => sidebarCategory(category)).join("")}</div>`;
                    let content = `<div class="wuxManualContent">${categories.map(category => categoryContent(category)).join("")}${moreInfoContent()}</div>`;

                    // Colocated flag for the sidebar column itself (not just its
                    // per-category contents, which sidebarCategory already gates) -
                    // lets .wuxManualContent claim the full width while the More Info
                    // page is active instead of leaving the empty sidebar column's
                    // space reserved.
                    return `${WuxSheetMain.CustomInput("hidden", sidebarToggleAttr, "wuxManualSidebarToggle-flag", ` value="0"`)}
                    <div class="wuxManualBody">
                        ${WuxSheetMain.CustomInput("hidden", categoryAttr, "wuxManualCategory-Flag", ` value="0"`)}${sidebar}
                        ${content}
                    </div>`;
                },

                printHeader = function () {
                    let categories = getCategories();
                    let categoryAttr = WuxDef.GetAttribute("Popup_ManualCategory");
                    let sidebarToggleAttr = WuxDef.GetAttribute("Popup_ManualSidebar");
                    let buttonRow = categories.map(category => categoryButton(categoryAttr, category)).join("") + moreInfoCategoryButton(categoryAttr);
                    let options = categories.map(category => `<option value="${category.value}">${category.title}</option>`).join("") + moreInfoCategoryOption();

                    return `${printDefaultFlag()}
                    <div class="wuxManualNav">
                        ${WuxSheetMain.CustomInput("hidden", categoryAttr, "wuxManualCategory-Flag", ` value="0"`)}<div class="wuxManualSidebarToggle">
                            <input type="checkbox" name="${sidebarToggleAttr}"><span>&#9776;</span>
                        </div>
                        <div class="wuxManualNavButtonRow">${buttonRow}</div>
                        <select class="wuxInput wuxManualNavDropdown" name="${categoryAttr}">${options}</select>
                    </div>`;
                },

                printDefaultFlag = function () {
                    // The one true default for a brand-new character with this
                    // attribute never set - has to be the FIRST element anywhere in
                    // the popup carrying this name, same role .wuxPage-Flag
                    // (WuxSheet.DisplayFlags) plays at the top of .wuxCharacterSheet
                    // for attr_pag. Every other copy of this flag (categoryButton's
                    // radios, the dropdown, each colocated content/sidebar flag)
                    // just needs to stay in sync with whatever the real value ends
                    // up being, not carry a default of its own.
                    // Printed twice: right before the popup, whose size depends on it (the
                    // More Info page is only as tall as its text), and in the header.
                    let categories = getCategories();
                    return WuxSheetMain.CustomInput("hidden", WuxDef.GetAttribute("Popup_ManualCategory"), "wuxManualCategory-Flag",
                        ` value="${categories.length > 0 ? categories[0].value : ""}"`);
                },

                // No "wuxInput" class on this radio (unlike a plain form field) -
                // .wuxInput sets its own width/height/padding/margin that this
                // rule's absolute-positioning override (below) never touches, since
                // it only overrides the properties it actually cares about. With
                // both applied together, .wuxInput's leftover box-model values
                // distorted this button's rendered size - same reason
                // WuxSheetMain.Button's own checkboxes never carry that class either.
                // Not part of getCategories()'s array (moreInfoCategoryValue is a
                // reserved value, never a real GuideCat), so it's appended
                // separately in printHeader rather than folding into that map -
                // never selectable as a starting point (WuxWorkerManual never lets
                // a user manually navigate to it, only OpenManualWithDefinitions
                // sets it), so unlike the real category buttons this one is
                // hidden by default and only shown while it's already the active
                // category (WCSS-Footer.css) - a "you are here" indicator, not a
                // nav target. Own colocated flag, same convention as every other
                // per-target flag in this popup.
                moreInfoCategoryButton = function (categoryAttr) {
                    return `${WuxSheetMain.CustomInput("hidden", categoryAttr, "wuxManualCategory-Flag", ` value="0"`)}<div class="wuxButton wuxManualCategoryButton wuxManualMoreInfoCategoryButton">
                        ${WuxSheetMain.CustomInput("radio", categoryAttr, "", ` value="${moreInfoCategoryValue}"`)}<span>More Info</span>
                    </div>`;
                },

                // Narrow-screen dropdown equivalent of moreInfoCategoryButton above -
                // same hidden-unless-active treatment, but <option> can only be a
                // child of <select>, so it can't carry its own colocated flag input
                // the way every other target in this popup does. Reaches off
                // printHeader's own defaultFlag instead (general-sibling + descendant
                // into .wuxManualNav select, WCSS-Footer.css) - same established
                // pattern the narrow-screen sidebar overlay toggle already uses here,
                // and defaultFlag is kept in sync with the real value like every
                // other instance of this attribute, so it's a valid read of the
                // current category despite not being adjacent.
                moreInfoCategoryOption = function () {
                    return `<option class="wuxManualMoreInfoCategoryOption" value="${moreInfoCategoryValue}">More Info</option>`;
                },

                categoryButton = function (categoryAttr, category) {
                    return `<div class="wuxButton wuxManualCategoryButton">
                        ${WuxSheetMain.CustomInput("radio", categoryAttr, "", ` value="${category.value}"`)}<span>${category.title}</span>
                    </div>`;
                },

                // Each target gets its OWN flag instance immediately in front of it,
                // as a sibling. (The sheet-wide Page/PageSet flags work the other
                // way - one flag reaching into .wuxSheetBody via "~ .wuxSheetBody
                // .wuxPage-X", see WuxSheet.DisplayFlags.) All copies share the same attribute name, so
                // Roll20 keeps them in sync regardless of which one is physically
                // closest to what changed it.
                sidebarCategory = function (category) {
                    let categoryAttr = WuxDef.GetAttribute("Popup_ManualCategory");
                    // Technique group topics (buildTechniqueGroupTopic) have no
                    // title/slug of their own and never get a sidebar link.
                    let links = category.topics.filter(topic => topic.techniques === undefined)
                        .map(topic => `<a class="wuxManualSidebarLink" href="#${anchorId(category, topic)}">${topic.title}</a>`).join("");
                    return `${WuxSheetMain.CustomInput("hidden", categoryAttr, "wuxManualCategory-Flag", ` value="0"`)}<div class="wuxManualSidebarCategory-${category.value}">${links}</div>`;
                },

                categoryContent = function (category) {
                    let categoryAttr = WuxDef.GetAttribute("Popup_ManualCategory");
                    let entries = category.topics.map(topic => entry(category, topic)).join("");
                    return `${WuxSheetMain.CustomInput("hidden", categoryAttr, "wuxManualCategory-Flag", ` value="0"`)}<div class="wuxManualCategory-${category.value}">${entries}</div>`;
                },

                entry = function (category, topic) {
                    if (topic.techniques !== undefined) {
                        return techniqueGroupEntry(category, topic);
                    }
                    let descriptions = topic.descriptions.map(description => `<div class="wuxManualEntryText">${description}</div>`).join("");
                    return `<div class="wuxManualEntry"><div class="wuxManualEntryTitle" id="${anchorId(category, topic)}">${topic.title}</div>${descriptions}</div>`;
                },

                // A static, non-character-bound technique card - same TechniqueDisplayData/
                // TechniqueDisplayBuilder pair a static technique card uses for a fixed technique with no rank/character context, just without
                // TechniqueDisplayBuilderUsable's roll button (this is a reference page,
                // not something rollable). wuxActionFeature (WCSS-Specialized.css)
                // fixes the card itself at 240px - same class the repeating Action
                // Feature cards use for the same width.
                buildTechniqueCard = function (technique) {
                    let displayData = new TechniqueDisplayData(technique);
                    let builder = new TechniqueDisplayBuilder(displayData);
                    builder.setFeatureBonusClasses("wuxActionFeature");
                    return builder.print();
                },

                // No header/anchor here - this group has no title and isn't its
                // own sidebar entry (sidebarCategory filters it out); the author
                // supplies any heading themselves via a separate Definitions rule
                // if they want one. No wuxMinWidth modifier on the cards either -
                // each one is already fixed at 240px (buildTechniqueCard's
                // wuxActionFeature class), and a wider wrapper would just leave
                // empty space around it.
                techniqueGroupEntry = function (category, topic) {
                    let cards = topic.techniques.map(technique =>
                        WuxSheetMain.Table.FlexTableGroup(buildTechniqueCard(technique)));
                    return `<div class="wuxManualTechniques">${WuxSheetMain.MultiRowGroup(cards, WuxSheetMain.Table.FlexTable, 2)}</div>`;
                },

                // The "More Info" page (moreInfoCategoryValue above) - a reserved
                // pseudo-category outside the GuideCat-driven set, gated by the exact
                // same colocated-flag mechanism as categoryContent's real categories,
                // but with no matching sidebarCategory()/wuxManualSidebarCategory-*
                // entry anywhere, so .wuxManualSidebar renders nothing while it's
                // active (per-value flag mismatch = nothing shown, same reason a
                // brand-new GuideCat value with no sidebar div would also show blank -
                // no extra CSS needed to enforce "never add a sidebar for this").
                // Unlike every other category, its content isn't known until runtime -
                // Worker-Manual.js's OpenManualWithDefinitions writes it into the
                // GuideMoreInfoValues repeating section right before switching
                // Popup_ManualCategory to this value - so this just prints that
                // repeater's single row template (moreInfoEntry), which Roll20 repeats
                // for however many rows the worker created. Inlined instead of reusing
                // one of this file's other buildRepeater helpers - those are private
                // vars scoped to different IIFEs (InspectionPopup's, etc.) and aren't
                // reachable from here.
                moreInfoContent = function () {
                    let categoryAttr = WuxDef.GetAttribute("Popup_ManualCategory");
                    let repeatingVariable = WuxDef.Get("GuideMoreInfoValues").getVariable();
                    let repeaterHtml = `<div class="wuxNoRepControl wuxRepeatingFlexSection wuxManualMoreInfoRepeater">
                        <fieldset class="${repeatingVariable}">
                            ${moreInfoEntry()}
                        </fieldset>
                    </div>`;
                    return `${WuxSheetMain.CustomInput("hidden", categoryAttr, "wuxManualCategory-Flag", ` value="0"`)}<div class="wuxManualCategory-${moreInfoCategoryValue}">${repeaterHtml}</div>`;
                },

                // Row template for GuideMoreInfoValues - Roll20 rescopes these bare
                // field references to whichever row is currently rendering (same
                // <fieldset class="repeating_x"> rescoping every other catalog
                // repeater in this file relies on). GuideInfoDesc holds every
                // description the worker joined with "\n\n" (getDescriptions/StatusData
                // rider sentences included, same source entry() uses for the normal
                // topic view) rendered as one bound span rather than entry()'s separate
                // divs per description - the span has white-space:pre-line
                // (wuxManualEntryText, WCSS-Footer.css), so the "\n\n" breaks still read
                // as separate paragraphs without needing a fixed number of bound slots
                // for a per-definition description count that's only known at runtime.
                moreInfoEntry = function () {
                    let titleAttr = WuxDef.GetAttribute("Popup_GuideInfoTitle");
                    let subGroupAttr = WuxDef.GetAttribute("Popup_GuideInfoSubGroup");
                    let descAttr = WuxDef.GetAttribute("Popup_GuideInfoDesc");
                    // The kind of thing it is and the text are "0" when there are none
                    // (writeEntry, Worker-Manual.js), which hides them.
                    let flag = attribute => WuxSheetMain.CustomInput("hidden", attribute, "wuxManualEntry-flag", ` value="0"`);
                    // A calculation takes several rows (writeCalculation, Worker-Manual.js):
                    // its heading, a line per part, and the total. The row's type says
                    // which one it is; an ordinary entry's is "0".
                    let typeAttr = WuxDef.GetAttribute("Popup_GuideInfoTitle", WuxDef._info);
                    let calculationLine = `<div class="wuxManualCalc">
                        <div class="wuxManualCalcName"><span name="${titleAttr}"></span>${flag(descAttr)}<span class="wuxManualCalcNote" name="${descAttr}"></span></div>
                        <div class="wuxManualCalcAmount"><span name="${WuxDef.GetAttribute("Popup_GuideInfoTitle", WuxDef._max)}"></span></div>
                    </div>`;
                    return `${WuxSheetMain.CustomInput("hidden", typeAttr, "wuxManualRow-flag", ` value="0"`)}${calculationLine}<div class="wuxManualEntry">
                        ${flag(subGroupAttr)}<div class="wuxManualEntryKind"><span name="${subGroupAttr}"></span></div>
                        <div class="wuxManualEntryTitle"><span name="${titleAttr}"></span></div>
                        ${flag(descAttr)}<div class="wuxManualEntryText"><span name="${descAttr}"></span></div>
                    </div>`;
                }

            return {
                Print: print,
                PrintHeader: printHeader,
                PrintDefaultFlag: printDefaultFlag
            }
        }());

    return {
        Print: print
    };
}());

var DisplayLoadingScreen = DisplayLoadingScreen || (function () {
    'use strict';

    var
        print = function () {
            return printLoadingScreen();
        },

        printLoadingScreen = function () {
            let popupActiveAttr = WuxDef.GetAttribute("Loading");
            let contents = `<div class="wuxPopupOverlay">
                <div class="wuxLoading">
                    Loading&nbsp;<img src="https://upload.wikimedia.org/wikipedia/commons/a/ad/YouTube_loading_symbol_3_%28transparent%29.gif" height="100px" width="100px">
                </div>
            </div>`;

            return `${WuxSheetMain.HiddenField(popupActiveAttr, contents)}`;
        }

    return {
        Print: print
    };
}());