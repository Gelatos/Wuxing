var WuxSheetMain = WuxSheetMain || (function () {
    const sectionBlockHeaderFooter = function () {
        return `<div class="wuxSectionHeaderFooter"></div>`;
    };
    const customInput = function (type, fieldName, className, extras) {
        if (extras == undefined) {
            extras = "";
        }
        return `<input type="${type}" class="${className}" name="${fieldName}"${extras} />`
    };

    var interactionElement = interactionElement || (function () {
        'use strict';
        var
            build = function (isExpanding, contents) {
                return `<div class="wuxInteractiveBlock${isExpanding ? " wuxInteractiveExpandingBlock" : ""}">\n${contents}\n</div>`;
            },

            buildCheckboxInput = function (fieldName, contents) {
                return `<div class="wuxInteractiveBlock">
                ${checkboxBlockIcon(fieldName, contents)}
                </div>`;
            },

            buildTooltipCheckboxInput = function (fieldName, infoFieldName, contents, infoContents) {

                return `<div class="wuxInteractiveBlock wuxTooltip">
                <span class="wuxTooltipText">${checkboxBlockIcon(fieldName, contents)}</span>
                <div class="wuxTooltipContent">\n${infoContents}\n</div>
                </div>`;
            },

            buildTooltipRadioInput = function (fieldName, infoFieldName, value, contents, infoContents) {
                return `<div class="wuxInteractiveBlock">
                ${WuxSheetMain.Info.Button(infoFieldName)}
                ${radioBlockIcon(fieldName, value, contents)}
                ${WuxSheetMain.HiddenField(infoFieldName, `<div class="wuxInfoContent">\n${infoContents}\n</div>`)}
                </div>`;
            },

            buildTooltipSelectInput = function (fieldName, infoFieldName, definitionGroup, showEmpty, className, contents, infoContents) {
                return `<div class="wuxInteractiveBlock">
                ${WuxSheetMain.Info.Button(infoFieldName)}
                ${select(fieldName, definitionGroup, showEmpty, className)}
                <div class="wuxInteractiveSelectContent">
                ${contents}
                </div>
                ${WuxSheetMain.HiddenField(infoFieldName, `<div class="wuxInfoContent">\n${infoContents}\n</div>`)}
                </div>`;

            },

            expandableBlockIcon = function (fieldName) {
                let flagName = "wuxInteractiveExpandIcon-flag";
                return `<div class="wuxInteractiveInnerExpandBlock">\n${customInput("checkbox", fieldName, "wuxInteractiveExpandingContent-flag")}
                ${customInput("hidden", fieldName, flagName)}\n<span class="wuxInteractiveExpandIcon">&#9662;</span>
                ${customInput("hidden", fieldName, flagName)}\n<span class="wuxInteractiveExpandAuxIcon">&#9656;</span>
                </div>`;
            },

            expandableBlockEmptyIcon = function () {
                return `<div class="wuxInteractiveInnerExpandBlock">\n<span class="wuxInteractiveExpandIcon">&nbsp;</span>\n</div>`;
            },

            innerBlock = function (contents) {
                return `<div class="wuxInteractiveInnerBlock">\n${contents}\n</div>`;
            },

            expandableBlockContents = function (fieldName, contents) {
                return `<input class="wuxInteractiveExpandingContent-flag" type="hidden" name="${fieldName}">\n<div class="wuxInteractiveExpandingContent">\n${contents}\n</div>`;
            },

            checkboxBlockIcon = function (fieldName, contents, extras) {
                let flagName = "wuxInteractiveIcon-flag";
                return `<div class="wuxInteractiveInnerBlock">
                ${customInput("checkbox", fieldName, "wuxInteractiveContent-flag", extras)}
                    <div class="wuxInteractiveContent">
                    ${customInput("hidden", fieldName, flagName)}\n<span class="wuxInteractiveIcon">&#9635;</span>
                    ${customInput("hidden", fieldName, flagName)}\n<span class="wuxInteractiveAuxIcon">&#9634;</span>
                    ${customInput("hidden", fieldName, flagName)}\n${contents != undefined ? contents : ""}
                    </div>
                </div>`;
            },

            radioBlockIcon = function (fieldName, value, contents) {
                let flagName = "wuxInteractiveIcon-flag";
                return `<div class="wuxInteractiveInnerBlock">
                ${customInput("radio", fieldName, "wuxInteractiveContent-flag", ` value="${value}"`)}
                    <div class="wuxInteractiveContent">
                    ${customInput("radio", fieldName, "wuxInput", ` value="${value}"`)}
                    ${customInput("hidden", fieldName, flagName)}\n${contents != undefined ? contents : ""}
                    </div>
                </div>`;
            }

        return {
            Build: build,
            BuildCheckboxInput: buildCheckboxInput,
            BuildTooltipCheckboxInput: buildTooltipCheckboxInput,
            BuildTooltipRadioInput: buildTooltipRadioInput,
            BuildTooltipSelectInput: buildTooltipSelectInput,
            ExpandableBlockIcon: expandableBlockIcon,
            ExpandableBlockEmptyIcon: expandableBlockEmptyIcon,
            InnerBlock: innerBlock,
            ExpandableBlockContents: expandableBlockContents,
            CheckboxBlockIcon: checkboxBlockIcon,
            RadioBlockIcon: radioBlockIcon
        }
    }());
    'use strict';

    const build = function (contents) {
            return `<div class="wuxMainContent">
        <div class="wuxMainContentScroll">
        ${contents}
        </div>
        ${buildSpendingWarning()}
        ${buildModeFooter("Delete")}
        ${buildModeFooter("Sell")}
        ${buildModeFooter("Give")}
        ${WuxSheet.PageSetDisplay("Builder", buildMainFooter())}
        ${WuxSheet.PageSetDisplay("Core", buildPhaseFooter())}
        </div>`;
        },

        // Why the choice just made was put back (WuxSpendingLimit, WJS-Service.js), above the
        // footer so it shows however far the page is scrolled. Its x is a checkbox worth "0".
        buildSpendingWarning = function () {
            let attribute = WuxDef.GetAttribute("Forme_SpendingWarning");
            return `${customInput("hidden", attribute, "wuxSpendingWarning-flag", ` value="0"`)}
            <div class="wuxSpendingWarning"><span class="wuxBeltWarningIcon">!</span><span class="wuxSpendingWarningText" name="${attribute}"></span><div class="wuxSpendingWarningClose"><input type="checkbox" name="${attribute}" value="0"><span>&#215;</span></div></div>`;
        },

        // The Inventory page's footer in Give, Sell or Delete Mode (Gear_GiveMode and so on;
        // DisplayGearSheet in WuxGS-Base.js), in place of the ones below: a bar that unticks the mode.
        buildModeFooter = function (name) {
            let modeDef = WuxDef.Get(`Gear_${name}Mode`);
            return `${customInput("hidden", WuxDef.GetAttribute("Page"), "wuxModePage-flag", ` value="Origin"`)}
            ${customInput("hidden", modeDef.getAttribute(), `wux${name}Mode-flag`, ` value="0"`)}
            <div class="wuxMainFooter wuxBuildFooter wuxModeFooter">
            <div class="wuxPhaseButton"><input type="checkbox" name="${modeDef.getAttribute()}"><span>Leave ${modeDef.getTitle("")}</span></div>
            </div>`;
        },

        // The footer bar in play: the button that ends the phase the character is in, on every
        // page, however far it is scrolled. The bar is only there while the API waits for the
        // character's round upkeep or it is their turn. The Actions page has the same buttons
        // below its rules (buildUpkeepButton and buildTurnButtons, WuxGS-Base.js).
        buildPhaseFooter = function () {
            let flag = (fieldName, className, value) => customInput("hidden", fieldName, className, ` value="${value}"`);
            let rollButton = (command, name) =>
                `<button class="wuxPhaseButton wuxPhase${name}" type="roll" value="${command} @{character_id}"><span>${WuxDef.GetTitle(`Action_${name}`)}</span></button>`;
            let nextStepDef = WuxDef.Get("Action_NextStep");
            let nextStepLabels = ["Combat", "Social"].map(name =>
                `<span class="wuxPhaseStep wuxPhaseStep${name}">${nextStepDef.getTitle()}: ${name} &#9656;</span>`).join("");
            return `${flag(WuxDef.GetAttribute("Action_FormeTechniques", "FilterPreset"), "wuxPhaseFilter-flag", "All")}
            ${flag(`attr_${WuxTechSections.GetTurnVariable()}`, "wuxPhaseTurn-flag", "0")}
            ${flag(`attr_${WuxTechSections.GetUpkeepVariable()}`, "wuxPhaseUpkeep-flag", "0")}
            <div class="wuxMainFooter wuxPhaseFooter">
            ${rollButton("!finishupkeep", "FinishUpkeep")}
            <div class="wuxPhaseButton wuxPhaseNextStep"><input type="checkbox" name="${nextStepDef.getAttribute()}">${nextStepLabels}</div>
            ${rollButton("!endturn", "EndTurn")}
            </div>`;
        },

        // Character Creation's footer: on to the next page, or Finish on the last one. The same
        // full-width gold bar as the phase footer's buttons (wuxPhaseButton); Finish is a jade ribbon.
        buildMainFooter = function () {
            let footer = (fieldName, title, className) => `<div class="wuxMainFooter wuxBuildFooter">
            <div class="wuxPhaseButton${className ? ` ${className}` : ""}"><input type="checkbox" name="${fieldName}" value="${title}"><span>${title}</span></div>
            </div>`;
            let nextSectionDef = WuxDef.Get("Title_NextSection");
            let nextSectionButton = footer(nextSectionDef.getAttribute(), nextSectionDef.getTitle());
            let finishButton = footer(`${WuxDef.GetAttribute("PageSet_Character Creator")}${WuxDef._finish}`, "Finish", "wuxBuildFinish");

            return `${WuxSheet.PageDisplay("Origin", nextSectionButton)}
            ${WuxSheet.PageDisplay("Jobs", nextSectionButton)}
            ${WuxSheet.PageDisplay("Knowledge", nextSectionButton)}
            ${WuxSheet.PageDisplay("Gear", nextSectionButton)}
            ${WuxSheet.PageDisplay("StylesData", nextSectionButton)}
            ${WuxSheet.PageDisplay("Perks", nextSectionButton)}
            ${WuxSheet.PageDisplay("Advancement", finishButton)}`;
        },

        tab = function (contents) {
            return `<div class="wuxTab">\n${contents}\n</div>`;
        },

        tabHeader = function (contents) {
            return `<div class="wuxTabHeader">\n${contents}\n</div>`;
        },

        // extraInfoContent (optional) appends additional HTML into the same help/info box the
        // infoDefinition already generates, instead of just its own description text - e.g.
        // the Jobs page's Roles list (see buildJobs.build, WuxGS-Advancement.js). Inlines what
        // Info.DefaultContents does rather than calling it, so the extra content ends up
        // inside the SAME toggle wrapper instead of a second, redundant one.
        collapsibleTab = function (fieldName, title, contents, infoDefinition, extraInfoContent) {
            let infoButton = infoDefinition != undefined ? WuxSheetMain.Info.Button(infoDefinition.getAttribute(WuxDef._info)) : "";
            let infoContents = infoDefinition != undefined
                ? WuxSheetMain.Info.Contents(infoDefinition.getAttribute(WuxDef._info), WuxDefinition.TooltipDescription(infoDefinition) + (extraInfoContent || ""))
                : "";
            return `<div class="wuxSegment">
            ${tabHeader(infoButton + (title.startsWith("<") ? title : `<span>${title}</span>`))}
            ${infoContents}
            ${tab(contents)}
            </div>`;
        },

        // A page section as a card (DisplayCoreCharacterSheet.Card, the Character page's look):
        // its title with the definition's "?" help toggle, the help (plus any extra), then
        // its contents. Spans the page; pages lay several out with CardColumns.
        // titleButton (optional): the card's main action, at the right of its title like
        // the Gear page's Open Catalog (wuxGearCardTitle).
        pageCard = function (definition, contents, extraInfoContent, title, titleButton) {
            let infoAttr = definition.getAttribute(WuxDef._info);
            let titleText = `${WuxSheetMain.Info.Button(infoAttr)}<span>${title || definition.title}</span>`;
            let title_ = WuxSheetMain.Header(titleButton
                ? `<span class="wuxGearCardTitle"><span class="wuxGearCardName">${titleText}</span>${titleButton}</span>` : titleText);
            let help = WuxSheetMain.Info.Contents(infoAttr, WuxDefinition.TooltipDescription(definition) + (extraInfoContent || ""));
            return DisplayCoreCharacterSheet.Card(`${title_}${help}${contents}`, "Full");
        },

        tabBlock = function (contents) {
            return `<div class="wuxSectionBlock wuxLayoutItem">\n<div class="wuxTabContent">\n${contents}\n</div>\n</div>`;
        },

        collapsibleHeader = function (headerName, hiddenField, additionalButtons) {
            let headerButtons = `<span class="wuxStyleHeaderButtonContainer">
                        ${additionalButtons != undefined ? additionalButtons : ""}
                        ${WuxSheetMain.HiddenSpanFieldToggle(hiddenField,
                WuxSheetMain.Button(hiddenField, "<span class='wuxStyleHeaderButtonIcon'>&#8857;</span> Show", "wuxStyleHeaderButton"),
                WuxSheetMain.Button(hiddenField, "<span class='wuxStyleHeaderButtonIcon'>&#8853;</span> Hide", "wuxStyleHeaderButton")
            )}
            </span>`;
            return headerButtons + headerName;
        },
        collapsibleHeaderInverse = function (headerName, hiddenField, additionalButtons) {
            let headerButtons = `<span class="wuxStyleHeaderButtonContainer">
                        ${additionalButtons != undefined ? additionalButtons : ""}
                        ${WuxSheetMain.HiddenSpanFieldToggle(hiddenField,
                WuxSheetMain.Button(hiddenField, "<span class='wuxStyleHeaderButtonIcon'>&#8853;</span> Hide", "wuxStyleHeaderButton"),
                WuxSheetMain.Button(hiddenField, "<span class='wuxStyleHeaderButtonIcon'>&#8857;</span> Show", "wuxStyleHeaderButton")
            )}
            </span>`;
            return headerButtons + headerName;
        },

        sectionBlock = function (contents) {
            return `<div class="wuxSectionBlock">\n${contents}\n</div>`;
        },

        sectionBlockHeader = function (contents) {
            return `<div class="wuxSectionHeader">\n${contents}\n</div>\n${sectionBlockHeaderFooter()}`;
        },

        sectionBlockStyleHeader = function (contents) {
            return `<div class="wuxStyleSectionHeader">\n${contents}\n</div>\n${sectionBlockHeaderFooter()}`;
        },

        sectionBlockContents = function (contents) {
            return `<div class="wuxSectionContent">\n${contents}\n</div>`;
        },

        collapsibleSection = function (fieldName, title, contents) {
            return sectionBlock(`${customInput("checkbox", fieldName, "wuxSectionContent-flag")}
            ${sectionBlockHeader(interactionElement.ExpandableBlockIcon(fieldName) + `<span>${title}</span>`)}
            ${sectionBlockContents(contents)}`);
        },

        collapsibleStyleSection = function (fieldName, title, contents) {
            return sectionBlock(`${customInput("checkbox", fieldName, "wuxSectionContent-flag")}
            ${sectionBlockStyleHeader(interactionElement.ExpandableBlockIcon(fieldName) + title)}
            ${sectionBlockContents(contents)}`);
        },

        // string formatting
        header = function (contents, htmlType) {
            if (htmlType == undefined) {
                htmlType = "div";
            }
            return `<${htmlType} class="wuxHeader">${contents}</${htmlType}>`;
        },

        header2 = function (contents, htmlType) {
            if (htmlType == undefined) {
                htmlType = "div";
            }
            return `<${htmlType} class="wuxHeader2">${contents}</${htmlType}>`;
        },

        subheader = function (contents, htmlType) {
            if (htmlType == undefined) {
                htmlType = "div";
            }
            return `<${htmlType} class="wuxSubheader">${contents}</${htmlType}>`;
        },

        desc = function (contents) {
            return `<span class="wuxDescription">${contents}</span>`;
        },

        descField = function (fieldName) {
            return `<span class="wuxDescription" name="${fieldName}"></span>`;
        },

        span = function (fieldName, contents) {
            if (contents == undefined) {
                contents = "";
            }
            return `<span name="${fieldName}">${contents}</span>`;
        },

        evaluatedSpan = function (fieldName, evaluationFieldName) {
            return `<input type="hidden" class="wuxStatSummary-flag" name="${evaluationFieldName}" value="0">
            <span class="wuxStatSummary-value" name="${fieldName}"></span>`;
        },

        row = function (contents) {
            return `<div class="wuxRow">${contents}</div>`;
        },

        multiRow = function (contents) {
            return `<div class="wuxMultiRow">${contents}</div>`;
        },

        input = function (type, fieldName, value, placeholder) {
            value = value == undefined ? "" : ` value="${value}"`;
            placeholder = placeholder == undefined ? "" : ` placeholder="${placeholder}"`;
            return customInput(type, fieldName, "wuxInput", value + placeholder);
        },

        inputLabel = function (contents) {
            return `<div class="wuxInputLabel">${contents}</div>`;
        },

        textarea = function (fieldName, className, placeholder) {
            if (className == undefined) {
                className = "";
            } else {
                className = ` class="${className}"`;
            }
            placeholder = placeholder == undefined ? "" : ` placeholder="${placeholder}"`;
            return `<textarea${className} name="${fieldName}"${placeholder}></textarea>`;
        },

        select = function (fieldName, definitionGroup, showEmpty, className) {
            if (className == undefined) {
                className = "wuxInput";
            } else {
                className = `wuxInput ${className}`;
            }

            let output = `<select class="${className}" name="${fieldName}" value="0">`;

            if (showEmpty == undefined || showEmpty) {
                output += `\n<option value="0">-</option>`;
            }

            for (let i = 0; i < definitionGroup.length; i++) {
                output += `\n<option value="${definitionGroup[i].variable}">${definitionGroup[i].title}</option>`;
            }
            output += `\n</select>`;
            return output;
        },

        button = function (fieldName, contents, className, value) {
            className = className == undefined ? "" : ` ${className}`;
            value = value == undefined ? "" : ` value="${value}"`;
            return `<div class="wuxButton${className}">
            <input type="checkbox" name="${fieldName}"${value}>
            <span>${contents}</span>
            </div>`;
        },

        // Replaces a hover tooltip with a "More Info"/"Less Info" button that toggles the
        // definition's full description into view below it. Only needs
        // getAttribute/getDescription/title, so it works on any definition (Skills,
        // Attributes, Languages, Lore, ...). Field is the definition's own attribute name
        // with the _moreinfo modifier, so each instance gets its own independent state.
        // extraContent (optional) is appended after the description, inside the same
        // toggle-revealed block - e.g. a Status effect's "Ends on round start" notes,
        // which aren't part of the definition's own descriptions array.
        //
        // Driven entirely by the button's own checkbox :checked state (see .wuxMoreInfoBlock
        // rules in WCSS-Specialized.css) instead of the wuxHiddenField-flag hidden-input
        // pattern used elsewhere (HiddenFieldToggle/HiddenField) - one input instead of three.
        // Safe here specifically because this checkbox is never duplicated elsewhere on the
        // page - the earlier :checked-based tab highlighting was abandoned because Roll20
        // doesn't reliably sync :checked across many same-named duplicate copies of one input,
        // which doesn't apply to a single per-instance toggle like this. Uses :has() to reach
        // the description div (a sibling of the button, not of the checkbox nested inside it).
        moreInfo = function (definition, extraContent) {
            let moreInfoAttr = definition.getAttribute(WuxDef._moreinfo);
            let moreInfoDef = WuxDef.Get("_moreinfo");
            let lessInfoDef = WuxDef.Get("LessInfo");
            let labels = `<span class="wuxMoreInfoLabel">${moreInfoDef.getTitle()}</span><span class="wuxLessInfoLabel">${lessInfoDef.getTitle()}</span>`;
            let toggleButton = button(moreInfoAttr, labels, "wuxRepeatingTechActionButton wuxMoreInfoButton");
            let fullDescription = `<div class="wuxDescription">${definition.getDescription(" ")}</div>${extraContent || ""}`;

            return `<div class="wuxMoreInfoBlock">${toggleButton}${fullDescription}</div>`;
        },

        // Per-field lock toggle for the Background Generator (Note_Gen* fields) - shows a
        // die by default (this field gets randomized), swapping to a lock icon once
        // toggled (Generate Character will leave this field's draft value alone -
        // WuxWorkerGeneral.GenerateCharacter reads this same "_lock" attribute per field,
        // instead of the old behavior of only regenerating a field when the REAL
        // character attribute was blank). Same single-checkbox, two-span :checked
        // icon-swap mechanism as MoreInfo above, just without a revealed description - no
        // :has() needed here.
        lockToggle = function (definition) {
            let lockAttr = definition.getAttribute("_lock");
            let icons = `<span class="wuxLockIconRandom">&#127922;</span><span class="wuxLockIconLocked">&#128274;</span>`;
            return button(lockAttr, icons, "wuxLockToggleButton");
        },

        pictosButton = function (fieldName, contents, className) {
            if (className == undefined) {
                className = "";
            } else {
                className = " " + className;
            }
            return `<div class="wuxPictosButton${className}">\n<input type="checkbox" name="${fieldName}">\n<span>${contents}</span>\n </div>`;
        },

        multiRowGroup = function (contents, containerCallback, rowSize) {
            let output = "";
            let rowContents = "";
            for (let i = 0; i < contents.length; i++) {
                rowContents += contents[i];
                if (i % rowSize == rowSize - 1) {
                    output += containerCallback(rowContents);
                    rowContents = "";
                }
            }
            if (rowContents != "") {
                output += containerCallback(rowContents);
            }

            return output;
        },

        hiddenField = function (fieldName, contents, defaultValue) {
            if (defaultValue == undefined) {
                defaultValue = "0";
            }
            return `<input type="hidden" class="wuxHiddenField-flag" name="${fieldName}" value="${defaultValue}">
            <div class="wuxHiddenField">\n${contents}\n</div>\n`;
        },

        // A hidden field holding a popup: it fades in and out (wuxPopupFade, WCSS-Footer.css).
        popupField = function (fieldName, contents) {
            return `<input type="hidden" class="wuxHiddenField-flag" name="${fieldName}" value="0">
            <div class="wuxHiddenField wuxPopupFade">\n${contents}\n</div>\n`;
        },

        hiddenAuxField = function (fieldName, contents) {
            return `<input type="hidden" class="wuxHiddenField-flag" name="${fieldName}" value="0">
            <div class="wuxHiddenAuxField">\n${contents}\n</div>\n`;
        },

        hiddenFieldToggle = function (fieldName, onContents, offContents) {
            return `${hiddenField(fieldName, onContents)}
                ${hiddenAuxField(fieldName, offContents)}`;
        },

        hiddenIndexField = function (fieldName, index, contents, defaultValue) {
            if (defaultValue == undefined) {
                defaultValue = "0";
            }
            return `<input type="hidden" class="wuxHiddenIndexField-flag" name="${fieldName}" value="${defaultValue}">
            <div class="wuxHiddenIndexField${index}">\n${contents}\n</div>\n`;
        },

        hiddenIndexFieldWithVariable = function (fieldName, indexFieldName, contents) {
            return `<input type="hidden" class="wuxHiddenIndexField-flag" name="${fieldName}" value="0">
            <div class="wuxHiddenIndexField" name="${indexFieldName}">\n${contents}\n</div>\n`;
        },

        hiddenUniqueIndexField = function (fieldName, index, contents) {
            return `<input type="hidden" class="wuxHiddenIndexField-flag" name="${fieldName}" value="0">
            <div class="wuxHiddenUniqueIndexField${index}">\n${contents}\n</div>\n`;
        },

        hiddenAncestryField = function (ancestryType, contents) {
            let fieldName = "";
            switch (ancestryType) {
                case "Spirit":
                    fieldName = "wuxHiddenAncestrySpirit";
                    break;
            }
            return `<input type="hidden" class="wuxHiddenAncestry-flag" name="${WuxDef.GetAttribute("Ancestry")}" value="0">
            <div class="${fieldName}">\n${contents}\n</div>\n`;
        },

        hiddenSpanField = function (fieldName, contents) {
            return `<input type="hidden" class="wuxHiddenField-flag" name="${fieldName}" value="0">
            <span class="wuxHiddenInlineField">\n${contents}\n</span>\n`;
        },

        hiddenAuxSpanField = function (fieldName, contents) {
            return `<input type="hidden" class="wuxHiddenField-flag" name="${fieldName}" value="0">
            <span class="wuxHiddenInlineAuxField">\n${contents}\n</span>\n`;
        },

        hiddenSpanFieldToggle = function (fieldName, onContents, offContents) {
            return `${hiddenSpanField(fieldName, onContents)}
                ${hiddenAuxSpanField(fieldName, offContents)}`;
        },

        subMenuButton = function (fieldName, contents) {
            return `<div class="wuxSubMenuButton">
                <input type="checkbox" name="${fieldName}">
                <span class="wuxSubMenuText">l</span>
                <input type="hidden" class="wuxSubMenu-flag" name="${fieldName}" value="0">
                <div class="wuxSubMenuContent">\n${contents}\n</div>
            </div>`;
        },

        subMenuOptionButton = function (fieldName, contents, checkboxValue) {
            return `<div class="wuxButton wuxSubMenuOptionButton">
                <input type="checkbox" name="${fieldName}"${checkboxValue != undefined ? ` value="${checkboxValue}"` : ""}>
                ${contents}
            </div>`;
        },

        subMenuOptionRollButton = function (fieldName, contents, value) {
            return `<button class="wuxButton wuxSubMenuOptionButton" type="roll" value="${value}">
                <span>${contents}</span>
            </button>`;
        },

        subMenuOptionRollButtonWithVariableInput = function (fieldName, contents, variableName) {
            return `<input type="hidden" name="${fieldName}" value="0"/>
            <button class="wuxButton wuxSubMenuOptionButton" type="roll" value="@{${variableName}}">
                <span name="${WuxDef.GetAttribute("Chat_PostName")}">${contents}</span>
            </button>`;
        },

        subMenuOptionText = function (fieldName, placeholder) {
            return `<div class="wuxButton wuxSubMenuOptionButton">
                <input type="text" name="${fieldName}"${placeholder != undefined ? ` placeholder="${placeholder}"` : ""}>
            </div>`;
        };

    var info = info || (function () {
            'use strict';

            var
                button = function (fieldName, extras) {
                    return `<div class="wuxInfoButton"><input type="checkbox" name="${fieldName}" ${extras}><span>?</span></div>`;
                },

                contents = function (fieldName, contents) {
                    let output = `<div class="wuxInfoContent">\n${contents}\n</div>`;
                    return WuxSheetMain.HiddenField(fieldName, output);
                },

                defaultContents = function (definition) {
                    let output = "";
                    output += WuxDefinition.TooltipDescription(definition);
                    return contents(definition.getAttribute(WuxDef._info), output);
                }

            return {
                Button: button,
                Contents: contents,
                DefaultContents: defaultContents
            };
        }()),

        tooltip = tooltip || (function () {
            'use strict';

            var
                button = function (fieldName, contents) {
                    return `<div class="wuxTooltipButtonContainer">
                <div class="wuxTooltipButton wuxFloatRight">
                <input type="checkbox" name="${fieldName}">
                <div class="wuxTooltipText">i</div>
                <div class="wuxTooltipContent">\n${contents}\n</div>
                </div>
                </div>`;
                },

                icon = function (contents) {
                    return `<div class="wuxTooltipButtonContainer">
                <div class="wuxTooltipButton wuxFloatRight">
                <div class="wuxTooltipText">i</div>
                <div class="wuxTooltipContent">\n${contents}\n</div>
                </div>
                </div>`;
                },

                text = function (text, contents) {
                    return `<span class="wuxTooltip">
                <span class="wuxTooltipText">\n${text}\n</span>
                <div class="wuxTooltipContent">\n${contents}\n</div>
                </span>`;
                },

                inline = function (text, contents) {
                    return `<span class="wuxTooltip"><span class="wuxTooltipText">${text}</span><span class="wuxTooltipContent">${contents}</span></span>`;
                }

            return {
                Button: button,
                Icon: icon,
                Text: text,
                Inline: inline
            };
        }()),

        table = table || (function () {
            'use strict';

            var
                build = function (headers, data) {
                    let output = ``;
                    for (let i = 0; i < headers.length; i++) {
                        output += flexTableGroup(`${flexTableHeader(headers[i])}\n${flexTableData(data[i])}\n`);
                    }
                    return flexTable(output);
                },

                flexTable = function (contents) {
                    return `<div class="wuxFlexTable">\n${contents}\n</div>`;
                },

                flexTableReverse = function (contents) {
                    return `<div class="wuxFlexTable wuxFlexTableReverse">\n${contents}\n</div>`;
                },

                flexTableGroup = function (contents, className) {
                    return `<div class="wuxFlexTableItemGroup${className != undefined ? `${className}` : ""}">\n${contents}\n</div>`;
                },

                flexTableHeader = function (data) {
                    return `<span class="wuxFlexTableItemHeader">${data}</span>`;
                },

                flexTableSubheader = function (data) {
                    return `<span class="wuxFlexTableItemSubheader">${data}</span>`;
                },

                flexTableData = function (data) {
                    return `<span class="wuxFlexTableItemData">${data}</span>`;
                },

                flexTableInput = function (type, fieldName, placeholder) {
                    return `<input type="${type}" class="wuxFlexTableItemData wuxSizeSmall" name="${fieldName}" placeholder="${placeholder}">`;
                }

            return {
                Build: build,
                FlexTable: flexTable,
                FlexTableReverse: flexTableReverse,
                FlexTableGroup: flexTableGroup,
                FlexTableHeader: flexTableHeader,
                FlexTableSubheader: flexTableSubheader,
                FlexTableData: flexTableData,
                FlexTableInput: flexTableInput
            };
        }()),

        // The Jin icon, after an amount: a round coin with a square hole, drawn in the text's
        // colour (WCSS-Footer.css). Amounts inside a sentence stay "12 J".
        jinCoin = function () {
            return `<span class="wuxJinCoin" title="${WuxDef.GetTitle("Jin")}"></span>`;
        },

        slotDisplay = function (label, stateAttrName, currentAttrName, maxAttrName) {
            return `<div class="wuxSlotSection"><span class="wuxSlotLabel">${label}</span><input type="hidden" class="wuxSlotStateFlag" name="${stateAttrName}" value="0"><span class="wuxSlotData"><span name="${currentAttrName}" value="0">0</span> / <span name="${maxAttrName}">0</span></span></div>`;
        },

        // A Job/Style/Knowledge counter with Training Points (WuxTrainingPool,
        // WJS-Service.js): the pool's own points left (never below 0) and, beside it,
        // the shared Training chip (heroic characters only: hidden while Training's max
        // is 0), with the line under them saying when the pool draws Training. Its state
        // (attrs.error): "1" points left (green), "0" spent, "2" drawing Training (amber),
        // "-1" over even with Training (red). attrs: error, shown, max, note.
        poolSlotDisplay = function (label, attrs) {
            let poolChip = `<div class="wuxSlotSection wuxPoolSlot"><span class="wuxSlotLabel">${label}</span><input type="hidden" class="wuxSlotStateFlag" name="${attrs.error}" value="0"><span class="wuxSlotData"><span name="${attrs.shown}" value="0">0</span> / <span name="${attrs.max}">0</span></span></div>`;
            return `<div class="wuxPoolPoints"><div class="wuxPoolChips">${poolChip}${trainingSlotDisplay()}</div>${trainingNote(attrs.note, attrs.error)}</div>`;
        },

        // The Language Point (WuxKnowledgeWorkerBuild, WJS-Service.js): green while the
        // character's free language is still to pick, spent once they've learned one.
        languageSlotDisplay = function () {
            let knowledgeDef = WuxDef.Get("Knowledge");
            return slotDisplay("Language Pt", knowledgeDef.getAttribute("_langerror"),
                knowledgeDef.getAttribute("_lang"), knowledgeDef.getAttribute("_langmax"));
        },

        // The counter for a pool definition (Job, Technique or Knowledge).
        poolPointsDisplay = function (label, definitionName) {
            let definition = WuxDef.Get(definitionName);
            return poolSlotDisplay(label, {
                error: definition.getAttribute(WuxDef._error),
                shown: definition.getAttribute("_shown"),
                max: definition.getAttribute(WuxDef._max),
                note: definition.getAttribute("_tpnote")
            });
        },

        // Training's own chip, in Training's amber with its diamond: points left / max.
        trainingSlotDisplay = function () {
            let trainingDef = WuxDef.Get("Training");
            return hiddenField(trainingDef.getAttribute(WuxDef._max),
                `<div class="wuxSlotSection wuxTrainingSlot"><span class="wuxSlotLabel"><span class="wuxTrainingIcon">&#9670;</span> Training</span><input type="hidden" class="wuxSlotStateFlag" name="${trainingDef.getAttribute(WuxDef._error)}" value="0"><span class="wuxSlotData"><span name="${trainingDef.getAttribute()}" value="0">0</span> / <span name="${trainingDef.getAttribute(WuxDef._max)}">0</span></span></div>`);
        },

        // A Training line (◆ and the text in noteAttr), hidden while noteAttr is "0".
        // stateAttr colors it: "2" amber, "-1" red, otherwise Training's muted amber.
        trainingNote = function (noteAttr, stateAttr) {
            return hiddenField(noteAttr,
                `<input type="hidden" class="wuxSlotStateFlag" name="${stateAttr}" value="0"><div class="wuxTrainingNote"><span class="wuxTrainingIcon">&#9670;</span> <span name="${noteAttr}"></span></div>`);
        },

        distinctSection = distinctSection || (function () {
            'use strict';
            var
                build = function (contents) {
                    return `<div class="wuxDistinctSection">${contents}</div>`;
                },

                field = function (title, contents) {
                    return `<div class="wuxDistinctField">
                    <span class="wuxDistinctTitle">${title}</span>
                    <span class="wuxDistinctData">${contents}</span>
                    </div>`;
                },

                inputField = function (title, contentType, contentName, placeholder) {
                    return `<div class="wuxDistinctField">
                    <span class="wuxDistinctTitle">${title}</span>
                    <input class="wuxDistinctData" type="${contentType}" name="${contentName}" ${placeholder ? `placeholder="${placeholder}"` : ""}>
                    </div>`;
                }
            return {
                Build: build,
                Field: field,
                InputField: inputField
            };
        }()),

        chat = chat || (function () {
            'use strict';
            var
                // middleContents (optional) goes between the select row and the message box -
                // the sidebar puts its language chips there.
                build = function (middleContents) {
                    let contents = "";

                    contents += tags();
                    contents += chatType();
                    contents += middleContents != undefined ? middleContents : WuxSheetMain.Row("&nbsp;");
                    // Two message boxes, one shown at a time by Chat_PrefixMode. Normally it's
                    // Chat_Message itself. In prefix mode it's Chat_PostContent, which keeps
                    // whatever the player typed (prefix included); the worker copies it into
                    // Chat_Message without the prefix, so posting is unchanged.
                    // Block-display hidden fields (not HiddenFieldToggle's display:inherit
                    // ones) so the message box always spans the full width.
                    let prefixModeAttr = WuxDef.GetAttribute("Chat_PrefixMode");
                    contents += `<input type="hidden" class="wuxHiddenField-flag" name="${prefixModeAttr}" value="0">
                        <div class="wuxHiddenBlockField">${prefixTextArea()}</div>
                        <input type="hidden" class="wuxHiddenField-flag" name="${prefixModeAttr}" value="0">
                        <div class="wuxHiddenBlockAuxField">${textArea()}</div>`;

                    let postTargetAttr = WuxDef.GetAttribute("Chat_PostTarget");
                    contents += WuxSheetMain.HiddenAuxField(postTargetAttr,
                        repeatingEmoteButtons("RepeatingActiveEmotes"));
                    // Post To Notebook: a notice plus differently coloured emote buttons, so
                    // it's obvious the buttons write notebook pages rather than post to chat.
                    contents += WuxSheetMain.HiddenField(postTargetAttr,
                        `<div class="wuxChatNotebookNotice"><span class="wuxChatNotebookNoticeTitle">Posting to notebook</span>Emotes add a page to the open notebook, not the chat. Turn off Post To Notebook in Settings to talk.</div>
                        ${repeatingEmoteButtons("RepeatingActiveEmotesNotes")}`);

                    return contents;
                },

                tags = function () {
                    return WuxSheetMain.Input("hidden", WuxDef.GetAttribute("Chat_Target"));
                },

                // Chat type as a hover menu of radio chips (one per ChatType: Speak, Whisper,
                // ...), values unchanged (ctmsg, ctwsp, ...). Closed, only the picked chip shows,
                // with a caret; hovering opens the whole list as a panel over the sheet
                // (WCSS-Base.css, "Chat type menu"). Speak is checked in the markup so a
                // character that never picked one still posts as Speak - Roll20 takes a
                // radio group's checked option as its default. The whole row hides while
                // Chat_PrefixMode is on (the message's own prefix picks the type instead;
                // see WuxWorkerChat.UpdatePrefixedPostContent).
                chatType = function () {
                    let typeAttr = WuxDef.GetAttribute("Chat_Type");
                    let chips = WuxDef.Filter([new DatabaseFilterData("group", "ChatType")]).map((def, i) =>
                        `<label class="wuxChatTypeChip">
                        <input type="radio" name="${typeAttr}" value="${def.variable}"${i == 0 ? " checked" : ""}>
                        <span class="wuxChatTypeChipFace">${def.title}<span class="wuxChatTypeChipCaret">&#9662;</span></span>
                        </label>`).join("");
                    return `<input type="hidden" class="wuxChatPrefixMode-flag" name="${WuxDef.GetAttribute("Chat_PrefixMode")}" value="0">
                        <div class="wuxChatTypeChips"><div class="wuxChatTypeMenu">${chips}</div></div>`;
                },

                textArea = function () {
                    return WuxSheetMain.Textarea(WuxDef.GetAttribute("Chat_Message"), "wuxInput wuxHeight60", "Message...");
                },

                prefixTextArea = function () {
                    return WuxSheetMain.Textarea(WuxDef.GetAttribute("Chat_PostContent"), "wuxInput wuxHeight60", "Message... (!t to think)");
                },

                repeatingEmoteButtons = function (groupName) {
                    let notebookClass = groupName == "RepeatingActiveEmotesNotes" ? " wuxEmotePostGroupNotebook" : "";
                    return `<div class="wuxNoRepControl wuxEmotePostGroup${notebookClass}">
                        <fieldset class="${WuxDef.GetVariable(groupName)}">
                            ${groupName == "RepeatingActiveEmotes" ? emotePostButton() : emoteNotePostButton()}
                            <input type="hidden" name="${WuxDef.GetAttribute("Chat_PostURL")}">
                            <img class="wuxEmotePreview" name="${WuxDef.GetAttribute("Chat_PostURL")}">
                        </fieldset>
                    </div>`;
                },

                emotePostButton = function () {
                    return `<button class="wuxPostButton" type="roll" value="${senderPostMessage()}">
                    <span name="${WuxDef.GetAttribute("Chat_PostName")}">emote</span>
                    </button>`;
                },

                emoteNotePostButton = function () {
                    return WuxSheetMain.Button(WuxDef.GetAttribute("Chat_PostEmoteNote"),
                        `<span name="${WuxDef.GetAttribute("Chat_PostName")}">emote</span>`, "wuxPostButton");
                },

                senderPostMessage = function () {
                    let chatMessage = `&{template:@{${WuxDef.GetVariable("Chat_Type")}}} `;
                    chatMessage += `{{url=@{${WuxDef.GetVariable("Chat_PostURL")}}}} `;
                    chatMessage += `{{emote=@{${WuxDef.GetVariable("Chat_PostName")}}}} `;
                    chatMessage += `{{name=@{${WuxDef.GetVariable("DisplayName")}}}} `;
                    chatMessage += `{{title=@{${WuxDef.GetVariable("DisplayName")}}@{${WuxDef.GetVariable("Chat_Target")}}}} `;
                    chatMessage += `{{language=@{${WuxDef.GetVariable("Chat_Language")}}}} `;
                    chatMessage += `{{message=@{${WuxDef.GetVariable("Chat_Message")}}}} `;
                    chatMessage += `@{${WuxDef.GetVariable("Chat_LanguageTag")}}`;
                    return chatMessage;
                }
            return {
                Build: build
            }
        }()),

        language = language || (function () {
            'use strict';
            var
                build = function () {
                    let contents = "";
                    contents += WuxSheetMain.Input("hidden", WuxDef.GetAttribute("Chat_LanguageTag"), "wuxInput");

                    let languageAttr = WuxDef.GetAttribute("Chat_Language");
                    let languageFilters = WuxDef.Filter([new DatabaseFilterData("group", "Language")]);
                    for (let i = 0; i < languageFilters.length; i++) {
                        contents += WuxSheetMain.HiddenField(languageFilters[i].getAttribute(WuxDef._filter),
                            WuxSheetMain.InteractionElement.RadioBlockIcon(languageAttr, languageFilters[i].title,
                                WuxSheetMain.Header2(languageFilters[i].title))
                        );
                    }
                    return contents;
                }
            return {
                Build: build
            }

        }())

    ;
    return {
        Build: build,
        Tab: tab,
        TabHeader: tabHeader,
        CollapsibleTab: collapsibleTab,
        PageCard: pageCard,
        TabBlock: tabBlock,
        CollapsibleHeader: collapsibleHeader,
        CollapsibleHeaderInverse: collapsibleHeaderInverse,
        SectionBlock: sectionBlock,
        SectionBlockHeader: sectionBlockHeader,
        SectionBlockHeaderFooter: sectionBlockHeaderFooter,
        SectionBlockContents: sectionBlockContents,
        CollapsibleSection: collapsibleSection,
        CollapsibleStyleSection: collapsibleStyleSection,
        Header: header,
        Header2: header2,
        Subheader: subheader,
        Desc: desc,
        DescField: descField,
        Span: span,
        EvaluatedSpan: evaluatedSpan,
        Row: row,
        MultiRow: multiRow,
        Input: input,
        CustomInput: customInput,
        InputLabel: inputLabel,
        Textarea: textarea,
        Select: select,
        Button: button,
        MoreInfo: moreInfo,
        LockToggle: lockToggle,
        PictosButton: pictosButton,
        MultiRowGroup: multiRowGroup,
        HiddenField: hiddenField,
        PopupField: popupField,
        HiddenAuxField: hiddenAuxField,
        HiddenFieldToggle: hiddenFieldToggle,
        HiddenIndexField: hiddenIndexField,
        HiddenIndexFieldWithVariable: hiddenIndexFieldWithVariable,
        HiddenUniqueIndexField: hiddenUniqueIndexField,
        HiddenAncestryField: hiddenAncestryField,
        HiddenSpanField: hiddenSpanField,
        HiddenAuxSpanField: hiddenAuxSpanField,
        HiddenSpanFieldToggle: hiddenSpanFieldToggle,
        SubMenuButton: subMenuButton,
        SubMenuOptionButton: subMenuOptionButton,
        SubMenuOptionRollButton: subMenuOptionRollButton,
        SubMenuOptionRollButtonWithVariableInput: subMenuOptionRollButtonWithVariableInput,
        SubMenuOptionText: subMenuOptionText,
        Info: info,
        Tooltip: tooltip,
        Table: table,
        DistinctSection: distinctSection,
        InteractionElement: interactionElement,
        Chat: chat,
        Language: language,
        JinCoin: jinCoin,
        SlotDisplay: slotDisplay,
        PoolSlotDisplay: poolSlotDisplay,
        PoolPointsDisplay: poolPointsDisplay,
        LanguageSlotDisplay: languageSlotDisplay,
        TrainingSlotDisplay: trainingSlotDisplay,
        TrainingNote: trainingNote
    };
}());

var WuxDefinition = WuxDefinition || (function () {
    const definitionContents = function (definitionData) {
        let expandContents = "";
        if (definitionData.subGroup != "") {
            expandContents += WuxSheetMain.Desc(`<em>${definitionData.subGroup}</em>`);
        }
        expandContents += `\n${WuxSheetMain.Desc(definitionData.getDescription(`</span><span class="wuxDescription">`))}`;
        return expandContents;
    };
    const values = {};
    'use strict';

    const get = function () {
            return undefined;
        },
        getDefinition = function (key) {
            if (values[key] == undefined) {
                let definition = new DefinitionData();
                definition.name = `${key} Not Found`;
                return definition;
            }
            switch (values[key]["group"]) {
                case "Technique":
                    return new TechniqueDefinitionData(values[key]);
                case "Style":
                    return new TechniqueStyleDefinitionData(values[key]);
                case "Language":
                    return new LanguageDefinitionData(values[key]);
                case "Job":
                    return new JobDefinitionData(values[key]);
                case "Status":
                    return new StatusDefinitionData(values[key]);
                case "Goods":
                case "Gear":
                case "Consumable":
                    return new ItemDefinitionData(values[key]);
                default:
                    return new DefinitionData(values[key]);
            }
        },
        getStyle = function (key) {
            if (values[key] == undefined) {
                return undefined;
            }
            return new TechniqueStyle(values[key]);
        },
        getTechnique = function (key) {
            if (values[key] == undefined) {
                return undefined;
            }
            return new TechniqueData(values[key]);
        },
        getItem = function (key) {
            if (values[key] == undefined) {
                let itemData = new ItemData();
                itemData.name = `${key} Not Found`;
                return itemData;
            }
            return new UsableItemData(values[key]);
        },
        getGoods = function (key) {
            if (values[key] == undefined) {
                let itemData = new ItemData();
                itemData.name = `${key} Not Found`;
                return itemData;
            }
            return new GoodsData(values[key]);
        },
        getBasicPerk = function (key) {
            if (values[key] == undefined) {
                return undefined;
            }
            return new PerkData(values[key]);
        },
        getAttribute = function (key, mod, mod1) {
            let data = get(key);
            return data.getAttribute(mod, mod1);
        },
        getVariable = function (key, mod, mod1) {
            let data = get(key);
            return data.getVariable(mod, mod1);
        },
        getUntypedAttribute = function (baseKey, key, mod, mod1) {
            let baseDefinition = get(baseKey);
            return baseDefinition.getAttribute(`-${getVariable(key, mod, mod1)}`);
        },
        getUntypedVariable = function (baseKey, key, mod, mod1) {
            let baseDefinition = get(baseKey);
            return baseDefinition.getVariable(`-${getVariable(key, mod, mod1)}`);
        },
        getAbbreviation = function (key) {
            let data = get(key);
            if (data.abbreviation == "") {
                return data.title;
            } else {
                return data.abbreviation;
            }
        },
        getVariables = function (key, array, mod1) {
            let output = [];
            let data = get(key);
            for (let i = 0; i < array.length; i++) {
                output.push(data.getVariable(array[i], mod1));
            }
            return output;
        },
        getGroupVariables = function (filterData, mod1, mod2) {
            let data = filter(filterData);
            let output = [];
            for (let i = 0; i < data.length; i++) {
                output.push(data[i].getVariable(mod1, mod2));
            }
            return output;
        },
        getGroupVariablesTechnique = function (filterData, mod1, mod2) {
            let data = filter(filterData);
            let output = [];
            for (let i = 0; i < data.length; i++) {
                let definition = data[i].createDefinition(WuxDef.Get("Technique"));
                output.push(definition.getVariable(mod1, mod2));
            }
            return output;
        },
        getGroupVariablesStyle = function (filterData, mod1, mod2) {
            let data = filter(filterData);
            let output = [];
            for (let i = 0; i < data.length; i++) {
                let definition = data[i].createDefinition(WuxDef.Get("Style"));
                output.push(definition.getVariable(mod1, mod2));
            }
            return output;
        },
        getTitle = function (key) {
            let data = get(key);
            return data.title;
        },
        getDescription = function (key) {
            let data = get(key);
            return data.getDescription();
        },
        getName = function (name, baseDefinition) {
            return baseDefinition.isResource ? `${name}` : `${baseDefinition.abbreviation}_${name}`;
        },
        
        sortFilteredTechniquesByRequirement = function (techniquesFilter) {
            let technique = {};

            let techniquesByRequirements = new Dictionary();
            for (let i = 0; i <= 9; i++) {
                techniquesByRequirements.add(i, new Dictionary());
            }

            for (let i = 0; i < techniquesFilter.length; i++) {
                technique = new TechniqueData(techniquesFilter[i]);
                if (techniquesByRequirements.get(technique.tier) != undefined) {
                    if (!techniquesByRequirements.get(technique.tier).has(technique.affinity)) {
                        techniquesByRequirements.get(technique.tier).add(technique.affinity, []);
                    }
                    techniquesByRequirements.get(technique.tier).get(technique.affinity).push(technique);
                }
            }

            return techniquesByRequirements;
        },
        getByVariable = function (key) {

        },

        displayEntry = function (dictionary, key) {
            let output = "";
            let entryData = dictionary.get(key).descriptions;

            output += WuxSheetMain.Header2(key);
            for (let i = 0; i < entryData.length; i++) {
                output += "\n" + WuxSheetMain.Desc(entryData[i]);
            }

            return output;
        },
        tooltipDescription = function (definitionData) {
            return `${WuxSheetMain.Header2(definitionData.title)}\n${definitionContents(definitionData)}`;
        },
        displayCollapsibleTitle = function (definitionData) {
            if (definitionData == undefined) {
                return "";
            }
            let expandContents = definitionContents(definitionData);
            let expandFieldName = definitionData.getVariable(WuxDef._expand);

            let output = `${WuxSheetMain.InteractionElement.ExpandableBlockIcon(expandFieldName)}
            ${WuxSheetMain.Header(definitionData.name, "span")}
            ${WuxSheetMain.InteractionElement.ExpandableBlockContents(expandFieldName, expandContents)}`;

            return WuxSheetMain.InteractionElement.Build(true, output);
        },
        infoHeader = function (definition) {
            return `${WuxSheetMain.Header(`${WuxSheetMain.Info.Button(definition.getAttribute(WuxDef._info))}${definition.title}`)}
            ${WuxSheetMain.Info.DefaultContents(definition)}`;
        },

        // useManualButton: pass true, which every field on the sheet does; without it the
        // title is an old hover tooltip. It opens the Manual (same "wuxManualButton" markup printMoreInfoButton
        // uses for techniques/items - WuxGS-FeatureDisplayBuilder.js). The
        // trigger is minted off the field's own definition via WuxDef._moreinfo,
        // same arbitrary-suffix piggyback used everywhere else this session -
        // dispatched by a generic listener (WuxGS-Backend.js's
        // listenerOpenManualForDefinitions), so a new field must be listed in
        // listenerOpenManualForOrigin or listenerOpenManualForFields there.
        // definition.getAttribute(WuxDef._moreinfo) only produces a genuinely
        // separate attribute when the definition's own variable template has
        // {0}/{1} placeholders - several Origin fields (SheetName, FullName,
        // Ancestry, Ethnicity, QuickDescription, Age, Gender, HomeRegion,
        // Backstory, CharSheetName) don't, so that call silently returned the
        // exact same attribute as the field's own value, and editing the field
        // fired the Manual-opening listener too. Direct concatenation
        // (matching listenerOpenManualForOrigin's own useConcatenatedTrigger
        // flag, WuxGS-Backend.js) is safe and unique regardless of the
        // template, so it's used here unconditionally rather than only for the
        // fields that actually need it.
        buildHeader = function (definition, useManualButton) {
            // A Manual header ends in a small "i" badge (wuxHeaderInfoIcon) so it reads as clickable.
            let title = useManualButton
                ? WuxSheetMain.Button(`${definition.getAttribute()}${WuxDef._moreinfo}`,
                    `${definition.title}<span class="wuxHeaderInfoIcon">i</span>`, "wuxManualButton wuxHeaderManualButton")
                : WuxSheetMain.Tooltip.Text(definition.title, WuxDefinition.TooltipDescription(definition));
            return WuxSheetMain.Header2(title);
        },

        buildText = function (definition, textContents, useManualButton) {
            return buildHeader(definition, useManualButton) + "\n" +
                WuxSheetMain.Desc(textContents);
        },

        // extraContent (optional) - e.g. a lock toggle (WuxSheetMain.LockToggle) - sits
        // beside the input on its own row (wuxGeneratorFieldRow, WCSS-Specialized.css)
        // instead of stacking below it, while the header stays above as usual. Omitted,
        // this is unchanged from before.
        buildTextInput = function (definition, fieldName, className, useManualButton, extraContent) {
            let input = WuxSheetMain.CustomInput("text", fieldName, className);
            return buildHeader(definition, useManualButton) + "\n" +
                (extraContent ? `<div class="wuxGeneratorFieldRow">${input}${extraContent}</div>` : input);
        },

        buildTextarea = function (definition, fieldName, className, placeholder, useManualButton) {
            return buildHeader(definition, useManualButton) + "\n" +
                WuxSheetMain.Textarea(fieldName, className, placeholder);
        },

        buildNumberInput = function (definition, fieldName, defaultValue, useManualButton) {
            return buildHeader(definition, useManualButton) + "\n" +
                WuxSheetMain.Input("number", fieldName, defaultValue);
        },

        buildNumberLabelInput = function (definition, fieldName, labelContent, useManualButton) {
            return buildHeader(definition, useManualButton) + "\n" +
                WuxSheetMain.MultiRow(WuxSheetMain.Input("number", fieldName, "", "0") + WuxSheetMain.InputLabel(labelContent));
        },

        // A resource: the header, then one box holding the value and, on its right, its
        // limit ("/ 12", or "/ 100 to level" with a caption). maxContent is HTML (a span bound
        // to the _max attribute, or a fixed number); omit it for a value with no limit.
        // readOnly shows the value as text (a calculated stat such as Potency) instead of an
        // input. Styled in WCSS-Base.css ("Resource fields").
        buildResourceField = function (definition, fieldName, maxContent, caption, readOnly) {
            let value = readOnly
                ? `<span class="wuxResourceText" name="${fieldName}"></span>`
                : `<input type="number" class="wuxResourceInput" name="${fieldName}" placeholder="0">`;
            let max = maxContent == undefined ? "" :
                `<span class="wuxResourceMax">/ <span class="wuxResourceMaxValue">${maxContent}</span>${caption ? ` <span class="wuxResourceCaption">${caption}</span>` : ""}</span>`;
            return buildHeader(definition, true) + "\n" +
                `<div class="wuxResourceField${readOnly ? " wuxResourceReadOnly" : ""}">${value}${max}</div>`;
        },

        // A small resource as a bar of blocks (WCSS-Base.css, "Resource bars"): click a block to
        // fill up to it, or the last filled block to empty it. Each block holds two see-through
        // radios, "fill to here" and, on top of it while this is the last filled block, "one less".
        // In a bar that is best empty (wuxResourceBarHarm) the first block empties it from any value.
        buildResourceBar = function (definition, fieldName, max, colorClass) {
            let title = definition.getTitle();
            let option = (value, className) => `<input type="radio" class="${className}" name="${fieldName}" value="${value}" title="Set ${title} to ${value}">`;
            let blocks = "";
            for (let i = 1; i <= max; i++) {
                blocks += `<div class="wuxResourceBlock wuxResourceBlock${i}"><span class="wuxResourceBlockNumber">${i}</span>${option(i, "wuxResourceBlockFill")}${option(i - 1, "wuxResourceBlockLess")}</div>`;
            }
            return buildHeader(definition, true) + "\n" +
                `<input type="hidden" class="wuxResourceBar-flag" name="${fieldName}" value="0">
                <div class="wuxResourceBar ${colorClass}">${blocks}</div>`;
        },

        // Surge and Wounds side by side: the Character page's Resources card and the sidebar.
        // Everyone's Surge max is 3 (its formula in Definitions.json). If something ever raises
        // it, the bar needs another block.
        buildSurgeAndWounds = function () {
            let surgeDef = WuxDef.Get("Surge");
            let woundsDef = WuxDef.Get("Cmb_Wounds");
            return `<div class="wuxResourceBars">
                <div>${buildResourceBar(surgeDef, surgeDef.getAttribute(), 3, "wuxResourceBarGood")}</div>
                <div>${buildResourceBar(woundsDef, woundsDef.getAttribute(), WuxTechSections.MaxWounds, "wuxResourceBarHarm")}</div></div>`;
        },

        // On/off tiles (WCSS-Base.css, "Lamp tiles"): click one to light it, or its "i" badge to
        // read about it in the Manual. getColorClass(definition) picks the lit color.
        // The badge opens a Manual page with just this definition (OpenManualWithDefinitions,
        // Worker-Manual.js). A link that jumps to it inside the full Manual doesn't work: a click
        // follows a link or presses a button, never both.
        buildLampTiles = function (definitions, getColorClass) {
            let escape = text => (text || "").replace(/"/g, "&quot;");
            return `<div class="wuxLampTiles">${definitions.map(def =>
                `<div class="wuxLampTile wuxSwitchRow ${getColorClass(def)}">
                <input type="checkbox" class="wuxLampTileInput" name="${def.getAttribute()}" title="${escape(def.shortDescription)}">
                <span class="wuxLampTileFace">${def.getTitle()}</span>
                ${WuxSheetMain.Button(def.getAttribute(WuxDef._moreinfo), `<span class="wuxHeaderInfoIcon">i</span>`,
                    "wuxManualButton wuxHeaderManualButton wuxSwitchRowInfo")}
                </div>`).join("")}</div>`;
        },

        // Harmony as a path (WCSS-Base.css, "Harmony path"): the three Dantian as numbered lamps
        // joined by a line, lowest first. A Dantian that can't open yet is dimmed: its hidden flag
        // holds whether the one below it is open (Rest has none below, so its flag is always on).
        buildHarmonyPath = function () {
            let dantian = WuxHarmony.GetDantian();
            return `<div class="wuxHarmonyPath">${dantian.map((def, index) =>
                `<div class="wuxHarmonyStep wuxSwitchRow">
                <input type="hidden" class="wuxHarmonyBelow-flag"${index > 0 ? ` name="${dantian[index - 1].getAttribute()}" value="0"` : ` value="on"`}>
                <input type="checkbox" class="wuxHarmonyInput" name="${def.getAttribute()}" title="${def.getTitle()}">
                <span class="wuxHarmonyFace">${index > 0 ? `<span class="wuxHarmonyLine"></span>` : ""}<span class="wuxHarmonyLamp">${index + 1}</span><span class="wuxHarmonyName">${def.abbreviation}</span></span>
                <span class="wuxHarmonyFoot"><span class="wuxHarmonyNote">${def.getTitle().split(" ")[0]}</span>${WuxSheetMain.Button(def.getAttribute(WuxDef._moreinfo), `<span class="wuxHeaderInfoIcon">i</span>`,
                    "wuxManualButton wuxHeaderManualButton wuxSwitchRowInfo")}</span>
                </div>`).join("")}</div>`;
        },

        // CR as a path like Harmony's (WCSS-Base.css, "Rank path"): click a number to set it. The
        // hidden flags hold the most the character's level allows, then the current CR. The steps are
        // written highest first (the CSS lays them out in reverse), so a rule can pick a step and all
        // those below it.
        buildRankPath = function (definition, highest) {
            let steps = "";
            for (let i = highest; i >= 1; i--) {
                steps += `<div class="wuxRankStep wuxRankStep${i}">
                    ${i > 1 ? `<span class="wuxRankLine"></span>` : ""}<span class="wuxRankLamp">${i}</span>
                    <input type="radio" class="wuxRankInput" name="${definition.getAttribute()}" value="${i}" title="Set ${definition.getTitle()} to ${i}">
                    </div>`;
            }
            return buildHeader(definition, true) + "\n" +
                `<input type="hidden" class="wuxRankMax-flag" name="${definition.getAttribute(WuxDef._max)}" value="0">
                <input type="hidden" class="wuxRank-flag" name="${definition.getAttribute()}" value="0">
                <div class="wuxRankPath">${steps}</div>`;
        },

        // extraContent (optional) - see buildTextInput's own comment above, same shape.
        buildSelect = function (definition, fieldName, definitionGroup, showEmpty, useManualButton, extraContent) {
            let select = WuxSheetMain.Select(fieldName, definitionGroup, showEmpty);
            return buildHeader(definition, useManualButton) + "\n" +
                (extraContent ? `<div class="wuxGeneratorFieldRow">${select}${extraContent}</div>` : select);
        }
    ;
    return {
        GetDefinition: getDefinition,
        GetStyle: getStyle,
        GetTechnique: getTechnique,
        GetItem: getItem,
        GetGoods: getGoods,
        GetBasicPerk: getBasicPerk,
        GetAttribute: getAttribute,
        GetVariable: getVariable,
        GetUntypedAttribute: getUntypedAttribute,
        GetUntypedVariable: getUntypedVariable,
        GetAbbreviation: getAbbreviation,
        GetVariables: getVariables,
        GetGroupVariables: getGroupVariables,
        GetGroupVariablesTechnique: getGroupVariablesTechnique,
        GetGroupVariablesStyle: getGroupVariablesStyle,
        GetTitle: getTitle,
        GetDescription: getDescription,
        GetName: getName,
        SortFilteredTechniquesByRequirement: sortFilteredTechniquesByRequirement,
        DisplayEntry: displayEntry,
        TooltipDescription: tooltipDescription,
        DefinitionContents: definitionContents,
        DisplayCollapsibleTitle: displayCollapsibleTitle,
        InfoHeader: infoHeader,
        BuildHeader: buildHeader,
        BuildText: buildText,
        BuildTextInput: buildTextInput,
        BuildTextarea: buildTextarea,
        BuildNumberInput: buildNumberInput,
        BuildNumberLabelInput: buildNumberLabelInput,
        BuildResourceField: buildResourceField,
        BuildSurgeAndWounds: buildSurgeAndWounds,
        BuildLampTiles: buildLampTiles,
        BuildHarmonyPath: buildHarmonyPath,
        BuildRankPath: buildRankPath,
        BuildSelect: buildSelect
    }
}());

var WuxSheetSidebar = WuxSheetSidebar || (function () {
    // The sidebar's own open/close control: one <label> wrapping a plain checkbox, so it's
    // a natural two-way toggle. Collapsed, it stretches over the whole sliver so any click
    // on it pulls the sidebar out, with a small blue tab ("»") at the top as the handle;
    // expanded, it shrinks back to just the header bar ("Hide «" on the right), so
    // it can't swallow clicks meant for Roll Skill/Chat/etc (see WCSS-Base.css). In addition
    // to the nav header's hamburger toggle (WuxSheetNavigation.buildSidebarToggleButton) -
    // both are bound to the same Page_Sidebar attribute.
    const sidebarToggle = function () {
        return `<label class="wuxFloatSidebarToggle">
        <input type="checkbox" name="${WuxDef.GetAttribute("Page_Sidebar")}">
        <span class="wuxFloatSidebarHeader">
            <span class="wuxFloatSidebarHeaderShow">&#187;</span>
            <span class="wuxFloatSidebarHeaderHide"><span class="wuxFloatSidebarHeaderLabel">Hide</span><span class="wuxFloatSidebarHeaderBadge">&#171;</span></span>
        </span>
        </label>`;
    };
    const expandableTab = function (contents) {
        return `<div class="wuxSegment">
        ${sidebarToggle()}
        ${WuxSheetMain.Tab(`<div class="wuxFloatSidebarContents">${contents}</div>`)}
        </div>`;
    };
    const collapsibleSection = function (header, fieldName, contents, defaultOpen) {
        return `<div class="wuxInteractiveBlock wuxSizeTiny">
        ${collapsibleSectionTitle(header, fieldName)}
        ${collapsibleSectionContent(contents, fieldName, defaultOpen)}
        </div>`;
    };
    const collapsibleSectionTitle = function (titleContent, fieldName) {
        return `<div class="wuxInteractiveInnerBlock">
            <input class="wuxInteractiveContent-flag" type="checkbox" name="${fieldName}">
            <input type="hidden" class="wuxInteractiveIcon-flag" name="${fieldName}">
            <span class="wuxInteractiveIcon">&#9656;</span>
            <input type="hidden" class="wuxInteractiveIcon-flag" name="${fieldName}">
            <span class="wuxInteractiveAuxIcon">&#9662;</span>
            
            ${titleContent}
        </div>`;
    };
    const collapsibleSectionContent = function (contents, fieldName, defaultOpen) {
        return `<input class="wuxInteractiveExpandingContent-flag" type="hidden" name="${fieldName}">
            <div class="${defaultOpen ? "wuxInteractiveExpandingAuxContent" : "wuxInteractiveExpandingContent"}">
            ${contents}
        </div>`;
    };
    const buildStatusNames = function (statusDefs) {
        let output = "";
        for (let i = 0; i < statusDefs.length; i++) {
            // output += WuxSheetMain.InteractionElement.BuildTooltipCheckboxInput(statusDefs[i].getAttribute(),
            //     statusDefs[i].getAttribute(WuxDef._info), WuxSheetMain.Header2(statusDefs[i].title), WuxSheetMain.Desc(statusDefs[i].shortDescription));

            // output += WuxSheetMain.HiddenField(statusDefs[i].getAttribute(),
            //     collapsibleSubheader(WuxSheetMain.Header2(statusDefs[i].title), statusDefs[i].getAttribute(WuxDef._info), WuxSheetMain.Desc(statusDefs[i].shortDescription), false));

            output += WuxSheetMain.HiddenField(statusDefs[i].getAttribute(),
                `<div class="wuxInteractiveBlock wuxInteractiveExpandingBlock wuxSizeTiny">
                ${collapsibleSectionTitle(
                    WuxSheetMain.Subheader(WuxSheetMain.InteractionElement.CheckboxBlockIcon(statusDefs[i].getAttribute(), WuxSheetMain.Header2(statusDefs[i].title))),
                    statusDefs[i].getAttribute(WuxDef._info)
                )}
                ${collapsibleSectionContent(WuxSheetMain.Desc(statusDefs[i].shortDescription), statusDefs[i].getAttribute(WuxDef._info), false)}
                </div>`
            );
        }
        return output;
    };
    'use strict';

    // Every sidebarSection's open/closed field, and its value while closed.
    const sectionClosedStates = {};

    const build = function (contents) {
            // Full-screen click-to-close backdrop, shown only in the narrow-window overlay
            // mode (see the media query in WCSS-Base.css) while the sidebar is expanded -
            // same invisible-checkbox-over-a-dimmed-div convention as the item popups'
            // wuxPopupOverlay/wuxPopupOverlayClose, value="0" so a single click sets
            // Page_Sidebar back to its "off" state.
            let overlayBackdrop = `<div class="wuxSidebarOverlayBackdrop">
        <input type="checkbox" name="${WuxDef.GetAttribute("Page_Sidebar")}" value="0">
        </div>`;
            // Changes when the wealth chip is clicked with the sidebar already open, so the
            // slide plays again (WuxWorkerGeneral.OpenCurrency; "Sidebar slide", WCSS-Base.css).
            let slideFlag = `<input type="hidden" class="wuxSidebarSlide-flag" name="${WuxDef.GetAttribute("Page_Sidebar", "_slide")}" value="0">`;
            return `${overlayBackdrop}
        ${slideFlag}
        <div class="wuxFloatSidebar">
        ${expandableTab(contents)}
        </div>`;
        },

        attributeSection = function (name, contents) {
            return `<div class="wuxDistinctSection wuxSizeInverse">\n<div class="wuxDistinctField">
            <span class="wuxDistinctSubtitle">${name}</span>
            <span class='wuxDistinctSubdata'>\n${contents}\n</span>
            </div>\n</div>`;
        },

        attributeSectionWithError = function (name, contents, errorFieldName) {
            return `<div class="wuxDistinctSection wuxSizeInverse">\n<div class="wuxDistinctField">
            <input type="hidden" class="wuxErrorField-flag" name="${errorFieldName}" value="0">
            <span class="wuxDistinctSubtitle">${name}</span>
            <span class='wuxDistinctSubdata'>\n${contents}\n</span>
            </div>\n</div>`;
        },

        collapsibleHeader = function (header, fieldName, contents, defaultOpen) {
            return collapsibleSection(`<div class="wuxHeader">${header}</div>`, fieldName, contents, defaultOpen);
        },

        collapsibleSubheader = function (header, fieldName, contents, defaultOpen) {
            return collapsibleSection(`<div class="wuxSubheader">${header}</div>`, fieldName, contents, defaultOpen);
        },

        // A build page's points in the sidebar: the pages' points chip (SlotDisplay),
        // a full-width row - green when spent exactly, red when overspent.
        // A Job/Style/Knowledge counter with its Training chip and note (PoolPointsDisplay).
        buildPoolPointsSection = function (definitionName, header) {
            return `<div class="wuxPointsItem">${WuxSheetMain.PoolPointsDisplay(header, definitionName)}</div>`;
        },

        buildPointsSection = function (attrName, header) {
            if (header == undefined) {
                header = `Build`;
            }
            return `<div class="wuxPointsItem">${WuxSheetMain.SlotDisplay(header, `${attrName}_error`, attrName, `${attrName}_max`)}</div>`;
        },

        // Sidebar section shell (main sheet only): a header with a caret badge on the left,
        // over a body hung off an accent line (WCSS-Base.css, "Sidebar Sections"). The
        // header's invisible checkbox is the open/close control; "on" = collapsed, so an unset attribute (a new
        // character, or a section nobody has touched) shows open - the same meaning the
        // older collapsibleHeader(..., defaultOpen=true) gave these same attributes, so
        // everyone's saved open/closed state carries over.
        // defaultClosed flips the meaning for a section that should start closed (Settings):
        // there "on" = open, so an unset attribute shows it closed. The caret spans and body
        // swap to the "Inverse" classes, which WCSS-Base.css shows on the opposite flag value.
        sidebarSection = function (title, fieldName, contents, className, defaultClosed) {
            let inv = defaultClosed ? "Inverse" : "";
            sectionClosedStates[fieldName.replace("attr_", "")] = defaultClosed ? "0" : "on";
            return `<div class="wuxSidebarSection${className ? ` ${className}` : ""}">
            <div class="wuxSidebarSectionHeader">
                <input type="checkbox" class="wuxSidebarSectionToggle" name="${fieldName}">
                <input type="hidden" class="wuxSidebarSectionCaret-flag" name="${fieldName}">
                <span class="wuxSidebarSectionCaret wuxSidebarSectionCaretOpen${inv}">&#9662;</span>
                <input type="hidden" class="wuxSidebarSectionCaret-flag" name="${fieldName}">
                <span class="wuxSidebarSectionCaret wuxSidebarSectionCaretClosed${inv}">&#9656;</span>
                <span class="wuxSidebarSectionTitle">${title}</span>
            </div>
            <input type="hidden" class="wuxSidebarSectionBody-flag" name="${fieldName}">
            <div class="wuxSidebarSectionSlide${inv}"><div class="wuxSidebarSectionClip"><div class="wuxSidebarSectionBody${inv}">${contents}</div></div></div>
            </div>`;
        },

        // Small muted label splitting one section into parts (e.g. "Harmony" under Resources).
        sidebarSubLabel = function (label) {
            return `<div class="wuxSidebarSubLabel"><span>${label}</span></div>`;
        },

        // One known language as a radio chip. Each chip stays wrapped in its language's own
        // filter HiddenField, so only languages the character knows ever show.
        buildLanguageChips = function () {
            let output = WuxSheetMain.Input("hidden", WuxDef.GetAttribute("Chat_LanguageTag"), "wuxInput");
            let languageAttr = WuxDef.GetAttribute("Chat_Language");
            let languageDefs = WuxDef.Filter([new DatabaseFilterData("group", "Language")]);
            let chips = "";
            for (let i = 0; i < languageDefs.length; i++) {
                chips += WuxSheetMain.HiddenField(languageDefs[i].getAttribute(WuxDef._filter),
                    `<label class="wuxLanguageChip">
                    <input type="radio" name="${languageAttr}" value="${languageDefs[i].title}">
                    <span class="wuxLanguageChipFace">${languageDefs[i].title}</span>
                    </label>`);
            }
            return `${output}<div class="wuxLanguageChips">${chips}</div>`;
        },

        // Chat + Language in one section: post settings first, then the language to speak
        // in, then the message and its emote buttons.
        buildChatSection = function () {
            let titleDefinition = WuxDef.Get("Title_Chat");
            let contents = `<div class="wuxSidebarChat">
                ${WuxSheetMain.Chat.Build(buildLanguageSection())}
            </div>
            ${buildChatPrefixList()}`;
            return sidebarSection("Chat &amp; Language", titleDefinition.getAttribute(), contents, "wuxSidebarChatSection");
        },

        // Prefix cheat sheet under the chat box, shown only while "Type With Prefixes" is on.
        chatPrefixList = [["!m", "Speak"], ["!w", "Whisper"], ["!y", "Yell"], ["!t", "Think"], ["!c", "Comms"], ["!d", "Describe"]],
        buildChatPrefixList = function () {
            let prefixes = chatPrefixList.map(p => `<span class="wuxChatPrefixItem"><span class="wuxChatPrefixCode">${p[0]}</span>${p[1]}</span>`).join("");
            return WuxSheetMain.HiddenField(WuxDef.GetAttribute("Chat_PrefixMode"), `<div class="wuxChatPrefixList">${prefixes}</div>`);
        },

        // Settings: the sidebar's settings menu, at the bottom of the play sections and
        // closed by default. Settings are grouped under small labels ("Chat", ...).
        buildSettingsSection = function () {
            let prefixDef = WuxDef.Get("Chat_PrefixMode");
            // Adding or buying equipment and consumables equips them when there's room
            // (canAutoEquipGear/canAutoEquipConsumable, Worker-Gear.js).
            let autoEquipDef = WuxDef.Get("Gear_AutoEquipItems");
            // Post To Notebook: Chat_PostTarget as a switch worth "1" (Post To Notebook);
            // Roll20 sets it back to "0" (Post To Chat) when unchecked - the same values the
            // old Post To dropdown used.
            let notebookDef = WuxDef.Filter([new DatabaseFilterData("group", "EmotePostType")])[1];
            let notebookTitle = notebookDef ? notebookDef.title : "Post To Notebook";
            // Techniques the character can't use are left out of the Actions page instead of
            // showing with the reason why (FormeTechniqueDatabase.isShown, Worker-Actions.js).
            let hideUnusableDef = WuxDef.Get("Forme_HideUnusableTechniques");
            // The API leaves this sheet's Actions filter alone as rounds and turns go by
            // (setSheetFilter, WAPI-Combat.js).
            let keepFilterDef = WuxDef.Get("Forme_KeepActionFilter");
            let contents = `${sidebarSubLabel("Character")}
                ${overspendingSwitch()}
                ${sidebarSubLabel("Chat")}
                ${sidebarSwitch(prefixDef.getAttribute(), prefixDef.getTitle(), prefixDef.descriptions.join(" "))}
                ${sidebarSwitch(WuxDef.GetAttribute("Chat_PostTarget"), notebookTitle,
                    "Emote buttons add a page to the open notebook instead of posting to chat.", "1")}
                ${sidebarSubLabel(WuxDef.GetTitle("Page_Gear"))}
                ${sidebarSwitch(autoEquipDef.getAttribute(), autoEquipDef.getTitle(), autoEquipDef.descriptions.join(" "))}
                ${sidebarSubLabel("Actions")}
                ${sidebarSwitch(hideUnusableDef.getAttribute(), hideUnusableDef.getTitle(), hideUnusableDef.descriptions.join(" "))}
                ${sidebarSwitch(keepFilterDef.getAttribute(), keepFilterDef.getTitle(), keepFilterDef.descriptions.join(" "))}`;
            let titleDefinition = WuxDef.Get("Title_Settings");
            return sidebarSection(titleDefinition.getTitle(), titleDefinition.getAttribute(), contents,
                "wuxSidebarSettingsSection", true);
        },

        // Points and equipment slots can go over their limit (WuxSpendingLimit, WJS-Service.js).
        overspendingSwitch = function () {
            let definition = WuxDef.Get("Forme_AllowOverspending");
            return sidebarSwitch(definition.getAttribute(), definition.getTitle(), definition.descriptions.join(" "));
        },

        // A labelled on/off switch row bound to one checkbox attribute (drawn by CSS, same
        // look as the Harmony rows but blue when on).
        sidebarSwitch = function (fieldName, title, tooltip, value) {
            return `<label class="wuxSidebarSwitch" title="${(tooltip || "").replace(/"/g, "&quot;")}">
                <input type="checkbox" name="${fieldName}"${value != undefined ? ` value="${value}"` : ""}>
                <span class="wuxSidebarSwitchFace">${title}</span>
            </label>`;
        },

        buildLanguageSection = function () {
            return `${sidebarSubLabel("Speaking")}${buildLanguageChips()}`;
        },

        // The roll of the Roll Skill button and the Actions page's Skill Check: asks for a skill group
        // and any advantage, then rolls every skill in the group.
        getRollSkillValue = function () {
            let subGroups = WuxDef.Filter([new DatabaseFilterData("group", "SkillGroup")]);
            let skillGroupText = "";
            for (let i = 0; i < subGroups.length; i++) {
                if (skillGroupText != "") {
                    skillGroupText += "|";
                }
                skillGroupText += subGroups[i].getTitle();
            }
            return `!cskillgroupcheck @{${WuxDef.GetVariable("SheetName")}}@@@?{Choose a Skill Group to Roll|${skillGroupText}|Lore};?{Advantage|0}`;
        },

        // Bare button only, no "Checks" title/collapsible wrapper - reused directly by other
        // pages (Character Core's Resources section, Details page's Skills section) that want
        // just the button without a redundant second "Checks" header of their own.
        buildRollSkillButtonBare = function (extraClass) {
            return `<button class="wuxButton wuxSizePercent${extraClass ? ` ${extraClass}` : ""}" type="roll" value="${getRollSkillValue()}"><span>Roll Skill</span></button>`;
        },

        // Roll Skill, above the sections so it can't be folded away.
        buildRollSkillTop = function () {
            return `<div class="wuxSidebarRollSkill">${buildRollSkillButtonBare("wuxSidebarPrimaryButton")}</div>`;
        },

        // Resources: Surge, Wounds and Harmony, as on the Character page's card. Keeps the Check
        // definition's attribute for its open/closed state (it used to be Checks & Boons).
        buildResourcesSection = function () {
            let contents = `<div class="wuxStyledPage wuxSidebarResources">${WuxDefinition.BuildSurgeAndWounds()}
                ${sidebarSubLabel(WuxDef.Get("Title_Harmony").getTitle())}
                ${WuxDefinition.BuildHarmonyPath()}</div>`;
            return sidebarSection(WuxDef.Get("Page_OverviewResources").getTitle(), WuxDef.Get("Check").getAttribute(), contents,
                "wuxSidebarResourcesSection");
        },

        sidebarButton = function (definition, title) {
            return WuxSheetMain.Button(definition.getAttribute(), title || definition.getTitle(), "wuxSizePercent wuxSidebarButton");
        },

        buildTechDebugSection = function () {
            let contents = "";
            contents += `<input type="hidden" class="wuxDebugNotCore-flag" name="${WuxDef.GetAttribute("PageSet")}" value="Core">
                <div class="wuxDebugNotCoreField">${sidebarButton(WuxDef.Get("Forme_DeleteAllStyles"))}</div>`;
            contents += sidebarButton(WuxDef.Get("RefreshTech"));
            let refreshField = WuxDef.Get("Action_FormeTechniques").getAttribute(WuxDef._refresh);
            contents += WuxSheetMain.Button(refreshField, "Update Techniques", "wuxSizePercent wuxSidebarButton");

            let titleDefinition = WuxDef.Get("Title_Debug");
            return sidebarSection(titleDefinition.getTitle(), titleDefinition.getAttribute(),
                `<div class="wuxSidebarButtonStack">${contents}</div>`, "wuxSidebarDebugSection");
        },

        // Currency: the character's Jin, editable here on every main sheet tab (it used
        // to be a card on the Gear page). Open by default, like Resources. giveButton: Give
        // whispers a card whose button gives Jin to a token's character (!givejin,
        // WAPI-Adventure.js), as an item's Give does.
        buildCurrencySection = function (giveButton) {
            let jinDef = WuxDef.Get("Jin");
            let titleDefinition = WuxDef.Get("Title_Currency");
            let contents = `<div class="wuxSidebarCurrency">
                <span class="wuxSidebarCurrencyLabel">${jinDef.getTitle()}</span>
                <input type="number" class="wuxSidebarCurrencyInput" name="${jinDef.getAttribute()}" value="0">
                <span class="wuxSidebarCurrencyUnit">${WuxSheetMain.JinCoin()}</span>
                ${giveButton || ""}
            </div>`;
            return sidebarSection(titleDefinition.getTitle(), titleDefinition.getAttribute(), contents, "wuxSidebarCurrencySection");
        },

        // Active Effects: the drinks and drugs the character is on (WuxActiveEffects), each with
        // End, which tells the API (!endeffect, WAPI-Adventure.js). The API switches each on when
        // its item is used. Under them, whether Exhausted is checked. A poison has no End: its row
        // shows what the API writes (Poisons, WAPI-Target.js), with Examine until someone finds out
        // what it is, then Cure.
        buildActiveEffectsSection = function () {
            let effectDef = WuxDef.Get("Gear_ActiveEffect");
            let exhaustedDef = WuxDef.Get("Stat_Exhausted");
            let rows = WuxActiveEffects.GetLasting().filter(effect => effect.poison == undefined).map(effect => WuxSheetMain.HiddenField(effectDef.getAttribute(WuxActiveEffects.GetSuffix(effect)),
                `<div class="wuxSidebarEffect">
                    <div class="wuxSidebarEffectInfo">
                        <span class="wuxSidebarEffectName">${effect.name}</span> <span class="wuxSidebarEffectText">${effect.lasts}</span>
                        <div class="wuxSidebarEffectText">${effect.text}</div>
                    </div>
                    <button class="wuxSidebarEndButton" type="roll" value="!endeffect @{character_id}|||${effect.name}"><span>End</span></button>
                </div>`)).join("");
            let poisons = WuxActiveEffects.GetPoisons().map(effect => {
                let key = WuxActiveEffects.GetSuffix(effect);
                let text = field => `<span name="${effectDef.getAttribute(`${key}_${field}`)}"></span>`;
                let button = (command, title, question) => `<button class="wuxSidebarEndButton wuxSidebarTreatButton" type="roll" value="!${command} @{character_id}|||${key}|||@{target|${question}|token_id}"><span>${title}</span></button>`;
                let known = effectDef.getAttribute(`${key}_known`);
                return WuxSheetMain.HiddenField(effectDef.getAttribute(key), `<div class="wuxSidebarEffect wuxSidebarPoison">
                    <div class="wuxSidebarEffectInfo">
                        <div class="wuxSidebarEffectName">${text("title")}</div>
                        <div class="wuxSidebarPoisonKind">${text("kind")}</div>
                        <div class="wuxSidebarEffectText">${text("text")}</div>
                    </div>
                    ${WuxSheetMain.HiddenAuxField(known, button("examinepoison", "Examine", "Who examines them?"))}
                    ${WuxSheetMain.HiddenField(known, button("curepoison", "Cure", "Who treats them?"))}
                </div>`);
            }).join("");
            let none = WuxSheetMain.HiddenAuxField(effectDef.getAttribute(""), `<div class="wuxSidebarEffectText">None</div>`);
            let exhausted = `<input type="hidden" class="wuxSidebarExhausted-flag" name="${exhaustedDef.getAttribute()}" value="0">
                <div class="wuxSidebarExhausted">Status: ${exhaustedDef.getTitle()}</div>`;
            let titleDefinition = WuxDef.Get("Title_ActiveEffects");
            return sidebarSection(titleDefinition.getTitle(), titleDefinition.getAttribute(), rows + poisons + none + exhausted, "wuxSidebarEffectsSection");
        },

        buildGearDebugSection = function () {
            let contents = ["Gear_UpdateEquipment", "Gear_RemoveEquipment", "Gear_UpdateConsumables", "Gear_RemoveConsumables"]
                .map(name => sidebarButton(WuxDef.Get(name))).join("");

            let titleDefinition = WuxDef.Get("Title_Debug");
            return sidebarSection(titleDefinition.getTitle(), titleDefinition.getAttribute(),
                `<div class="wuxSidebarButtonStack">${contents}</div>`, "wuxSidebarDebugSection");
        },

        // ONE sidebar shell, built once. Every sub-component below is always present in the
        // DOM and individually shown/hidden via WuxSheet.PageDisplay/PageSetDisplay, the same
        // as everywhere else - so anything that must exist exactly once on the
        // sheet (e.g. the Language Select radio group, which is a single mutually-exclusive
        // radio input group by name and breaks if duplicated) can safely live in here.
        buildAll = function () {
            let contents = "";

            // Roll Skill, then Resources: normal play only (PageSet=="Core"), always the very
            // first things in the sidebar.
            contents += WuxSheet.PageSetDisplay("Core", buildRollSkillTop() + buildResourcesSection());

            // Currency, then Active Effects: normal play only, right under Resources.
            contents += WuxSheet.PageSetDisplay("Core", buildCurrencySection(
                `<button class="wuxSidebarGiveButton" type="roll" value="!givejin @{character_id}"><span>${WuxDef.GetTitle("Gear_Give")}</span></button>`) + buildActiveEffectsSection());

            // Points widgets for the current build page (keyed on Page, not PageSet).
            // Each page's points, in a collapsible Points section like the Stat Summary
            // below. Every page's section shares one open/closed field.
            let pointsSection = row => sidebarSection("Points", WuxDef.GetAttribute("Page_Sidebar", "_points"), row, "wuxSidebarPointsSection");
            // Training's chip is in every Job/Style/Knowledge counter (PoolPointsDisplay),
            // so it's only on its own on the Origin page.
            let trainingOnly = `<div class="wuxPointsRow"><div class="wuxPointsItem wuxPoolPoints"><div class="wuxPoolChips">${WuxSheetMain.TrainingSlotDisplay()}</div></div></div>`;
            contents += WuxSheet.PageDisplay("Origin", pointsSection(`<div class="wuxPointsRow">
                ${buildPointsSection(WuxDef.GetAttribute("Attribute"), "Attr. Pts")}
            </div>${trainingOnly}`));
            contents += WuxSheet.PageDisplay("Perks", pointsSection(`<div class="wuxPointsRow">
                ${buildPointsSection(WuxDef.GetAttribute("Perk"), "Perk Pts")}
            </div>`));
            contents += WuxSheet.PageDisplay("Jobs", pointsSection(`<div class="wuxPointsRow">${buildPoolPointsSection("Job", "Job Pts")}</div>`));
            contents += WuxSheet.PageDisplay("Attributes", pointsSection(`<div class="wuxPointsRow">
                ${buildPointsSection(WuxDef.GetAttribute("Attribute"), "Attr. Pts")}
            </div>`));
            contents += WuxSheet.PageDisplay("Knowledge", pointsSection(`<div class="wuxPointsRow"><div class="wuxPointsItem">${WuxSheetMain.LanguageSlotDisplay()}</div>${buildPoolPointsSection("Knowledge", "Know. Pts")}</div>`));
            contents += WuxSheet.PageDisplay("Styles", pointsSection(`<div class="wuxPointsRow">
                ${buildPointsSection(WuxDef.GetAttribute("Skill"), "Skill Pts")}
                ${buildPoolPointsSection("Technique", "Style Pts")}
            </div>`));

            // Chat & Language: normal play only - shown exclusively when PageSet=="Core",
            // never while inside any build flow (Builder/Advancement).
            // Character Creation's Gear page has its Jin here too, as the Core pages do.
            contents += WuxSheet.PageSetDisplay("Builder", WuxSheet.PageDisplay("Gear", buildCurrencySection()));

            // Character Creation (Builder) and Advancement: the Stat Summary on every
            // page, below the points. One block for both page sets (either one's
            // wuxPageSet rule shows it), so its fields aren't printed twice.
            let statSummaryDef = WuxDef.Get("Title_StatSummary");
            contents += `<div class="wuxPageSet-Builder wuxPageSet-Advancement">${sidebarSection(statSummaryDef.getTitle(),
                statSummaryDef.getAttribute(WuxDef._expand), DisplayCoreCharacterSheet.PrintStatSummaryStack(), "wuxSidebarStatSummarySection")}</div>`;

            contents += WuxSheet.PageSetDisplay("Core", buildChatSection());

            // Settings: normal play, Character Creation and Advancement, after their other
            // sections, closed by default. One block for all three, so its fields aren't
            // printed twice.
            contents += `<div class="wuxPageSet-Core wuxPageSet-Builder wuxPageSet-Advancement">${buildSettingsSection()}</div>`;

            // Debug sections: always last, regardless of Page/PageSet, so they never crowd
            // out the play sections above them.
            contents += WuxSheet.PageDisplay("Gear", buildGearDebugSection());
            let techDebugClasses = ["ActionsData", "StylesData"].map(name => `wuxPage-${name}`).join(" ");
            contents += `<div class="${techDebugClasses}">${buildTechDebugSection()}</div>`;

            return build(contents);
        },

        // For the header's wealth chip (WuxWorkerGeneral.OpenCurrency): what to write to open
        // the sidebar with every section closed but Currency.
        getOpenCurrencyUpdates = function () {
            buildAll();
            return Object.assign({}, sectionClosedStates, {
                [WuxDef.GetVariable("Title_Currency")]: "0",
                [WuxDef.GetVariable("Page_Sidebar")]: "on"
            });
        };
    return {
        GetOpenCurrencyUpdates: getOpenCurrencyUpdates,
        Build: build,
        AttributeSection: attributeSection,
        CollapsibleHeader: collapsibleHeader,
        CollapsibleSubheader: collapsibleSubheader,
        BuildPointsSection: buildPointsSection,
        BuildChatSection: buildChatSection,
        BuildLanguageSection: buildLanguageSection,
        GetRollSkillValue: getRollSkillValue,
        BuildRollSkillButtonBare: buildRollSkillButtonBare,
        BuildSwitch: sidebarSwitch,
        BuildTechDebugSection: buildTechDebugSection,
        BuildGearDebugSection: buildGearDebugSection,
        BuildAll: buildAll
    };
}());

var WuxSheetNavigation = WuxSheetNavigation || (function () {
    'use strict';

    // ONE navigation header for the whole sheet, built once (BuildAll) and placed at the
    // top of .wuxSheetBody. Its parts are switched independently through the sheet-wide
    // flags (WuxSheet.DisplayFlags):
    //   tab row        - by PageSet (Builder / Advancement / Core)
    //   side area      - Jin (Page Gear), Finish (per build PageSet), Overview/Details/Post
    //                    (Page Character)
    //   title          - by PageSet ("Character Creation" / "Advancement" /
    //                    the Display Name input in normal play)
    // The workers always set Page and PageSet together (Origin with Builder, Character with
    // Core - see WJS-Advancement.js / WJS-Loader.js), so keying the tab row on PageSet alone
    // covers every page.
    const tabSets = {
        // Listed right-to-left: .wuxTabButtonRow is row-reverse.
        Builder: ["Advancement", "Perks", "Gear", "Knowledge", "Styles", "Jobs", "Origin"],
        Advancement: ["Perks", "Knowledge", "Styles", "Jobs", "Attributes", "Advancement"],
        Core: ["Actions", "Gear", "Character"]
    };
    // Tabs whose shown name isn't their Page value.
    const tabTitles = {
        Advancement: "Summary",
        Gear: WuxDef.GetTitle("Page_Gear"),
        Styles: WuxDef.GetTitle("Page_Styles")
    };
    const titles = {
        Builder: "Character Creation",
        Advancement: "Advancement"
    };
    const finishFields = {
        Builder: "PageSet_Character Creator",
        Advancement: "PageSet_Advancement"
    };

    const buildSection = function (contents) {
            return `<div class="wuxFloatHeader wuxStickyHeader">\n<div class="wuxSectionBlock wuxLargeLayoutItem">
        ${contents}
        </div>\n</div>`;
        },

        buildStickySideTab = function (contents) {
            return `<div class="wuxStickySideTab">\n${contents}\n</div>`;
        },

        buildTabButtonRow = function (contents) {
            return `<div class="wuxTabButtonRow">\n${contents}\n</div>`;
        },

        // Size/highlight is driven by WCSS-Base.css matching this button's own
        // wuxTabButtonValue-<value> class against the sheet-wide wuxPage-Flag/
        // wuxCoreTab-Flag value (WuxSheet.DisplayFlags), not by this radio's own :checked
        // state - Roll20 doesn't reliably keep every duplicate copy of a same-named radio's
        // checked state in sync the instant the attribute changes, and the same tab value
        // still appears in more than one tab set.
        buildTabButton = function (type, fieldName, value, name, buttonClasses) {
            return `<div class="wuxTabButton wuxTabButtonValue-${value}">
            <input type="${type}" class="wuxTabButton ${buttonClasses}" name="${fieldName}" value="${value}"><span>${name}</span>
            </div>`;
        },

        // Below wuxNavCollapseWidth (see WCSS-Base.css), the individual tab buttons hide and
        // this dropdown takes over instead - same fieldName/options as the button row it
        // stands in for, so picking an option here drives the exact same attribute.
        buildTabDropdown = function (fieldName, tabNames) {
            // Reversed from the button row's own order - the row is row-reverse, so this puts
            // the dropdown's top-to-bottom order in line with the row's visual left-to-right.
            let options = tabNames.slice().reverse().map(name => `<option value="${name}">${tabTitles[name] || name}</option>`).join("\n");
            return `<select class="wuxInput wuxNavDropdown" name="${fieldName}">${options}</select>`;
        },

        // Sidebar show/hide toggle, bound to the same attribute the sidebar itself watches
        // (the sheet-wide wuxSidebar-Flag). Lives in the nav header instead of the
        // sidebar so it still works once the sidebar is fully hidden. The new-character
        // default for Page_Sidebar is seeded in WJS-Loader.js's upgrade_to_1_0_0.
        buildSidebarToggleButton = function () {
            return `<div class="wuxSidebarToggleButton">
            <input type="checkbox" name="${WuxDef.GetAttribute("Page_Sidebar")}"><span>&#9776;</span>
            </div>`;
        },

        // Opens the Manual popup (Worker-Manual.js, via on(change:...) on this same
        // attribute) - momentary trigger, not a toggle, so the worker resets it back to "0".
        buildManualOpenButton = function () {
            return `<div class="wuxManualOpenButton">
            <input type="checkbox" name="${WuxDef.GetAttribute("Popup_ManualOpen")}"><span>?</span>
            </div>`;
        },

        // Toggle and Manual buttons once, then one tab set per PageSet. Each tab set is a
        // .wuxNavTabs-<PageSet> flex box (its own show rule in WCSS-Base.css, display:flex
        // rather than the generic PageSetDisplay's display:block) so its button row and
        // dropdown lay out exactly as direct children of .wuxNavRow used to.
        buildNavRow = function () {
            let pageField = WuxDef.GetAttribute("Page");
            let tabs = Object.keys(tabSets).map(pageSet => {
                let buttons = tabSets[pageSet].map(name => buildTabButton("radio", pageField, name, tabTitles[name] || name, "")).join("\n");
                return `<div class="wuxNavTabs wuxNavTabs-${pageSet}">${buildTabButtonRow(buttons)}${buildTabDropdown(pageField, tabSets[pageSet])}</div>`;
            }).join("\n");
            return `<div class="wuxNavRow">${buildSidebarToggleButton()}${buildManualOpenButton()}${tabs}</div>`;
        },

        buildSideTab = function () {
            // The character's Jin. A click opens the sidebar on its Currency section
            // (WuxWorkerGeneral.OpenCurrency, which also unticks the box).
            let jinDisplay = `<div class="wuxSlotSection wuxWealthChip" title="${WuxDef.GetTitle("Title_YourJin")}"><input type="checkbox" name="${WuxDef.GetAttribute("Page_Sidebar", "_currency")}"><span class="wuxSlotData"><span name="${WuxDef.GetAttribute("Jin")}"></span>${WuxSheetMain.JinCoin()}</span></div>`;
            let contents = WuxSheet.PageDisplay("Gear", `<div class="wuxGearHeaderTools">${jinDisplay}</div>`);

            for (let pageSet of Object.keys(finishFields)) {
                let finishField = `${WuxDef.GetAttribute(finishFields[pageSet])}${WuxDef._finish}`;
                contents += WuxSheet.PageSetDisplay(pageSet,
                    buildTabButtonRow(buildTabButton("checkbox", finishField, "Finish", "Finish", "")));
            }

            let coreTabField = WuxDef.GetAttribute("PageSet_Core", WuxDef._tab);
            // Values stay Overview/Details/Post (the workers set them); the shown names come
            // from the Page definitions' titles (Sheet/Profile/Notes).
            let coreTabs = ["Post", "Details", "Overview"]
                .map(name => buildTabButton("radio", coreTabField, name, WuxDef.GetTitle(`Page_${name}`), "")).join("\n");
            contents += WuxSheet.PageDisplay("Character", buildTabButtonRow(coreTabs));

            return buildStickySideTab(contents);
        },

        buildTitle = function () {
            const header = (contents) => `<div class="wuxHeader">${contents}</div>`;
            let output = "";
            for (let pageSet of Object.keys(titles)) {
                output += WuxSheet.PageSetDisplay(pageSet, header(titles[pageSet]));
            }
            output += WuxSheet.PageSetDisplay("Core",
                header(`<input type="text" name="${WuxDef.GetAttribute("DisplayName")}" placeholder="Display Name" />`));
            return output;
        },

        buildAll = function () {
            return buildSection(`${buildNavRow()}
            ${buildSideTab()}
            ${buildTitle()}`);
        };

    return {
        BuildTabButton: buildTabButton,
        BuildAll: buildAll
    };
}());

var WuxSheet = WuxSheet || (function () {
    'use strict';

    // Page visibility. Three sheet-wide attributes each get their own namespace, so their
    // values can overlap ("Advancement" has been both a Page and a PageSet) without
    // one revealing the other's blocks:
    //   Page             -> wuxPage-Flag    / .wuxPage-<value>     (PageDisplay)
    //   PageSet          -> wuxPageSet-Flag / .wuxPageSet-<value>  (PageSetDisplay)
    //   PageSet_Core_tab -> wuxCoreTab-Flag / .wuxCoreTab-<value>  (CoreTabDisplay)
    // plus wuxSidebar-Flag (Page_Sidebar, "on" = expanded), which the sidebar, the main
    // content width and the narrow-window backdrop all key off (WCSS-Base.css).
    // Each flag is emitted exactly once, by DisplayFlags() at the top of .wuxCharacterSheet,
    // right before .wuxSheetBody. The CSS (WCSS-Specialized.css) matches
    // "flag ~ .wuxSheetBody .wuxPage-X", so a block works at any depth inside the sheet
    // body and needs no local copy of the flag beside it.
    const flagInput = function (className, fieldName, value) {
        let valueAttr = value == undefined ? "" : ` value="${value}"`;
        return `<input type="hidden" class="${className}" name="${fieldName}"${valueAttr} />`;
    },
        displayBlock = function (prefix, value, contents) {
            return `<div class="${prefix}-${value.replace(/[ .]/g, '')}">\n${contents}\n</div>`;
        },
        displayFlags = function () {
            return `${flagInput("wuxPage-Flag", WuxDef.GetAttribute("Page"), "Origin")}
            ${flagInput("wuxPageSet-Flag", WuxDef.GetAttribute("PageSet"), "Builder")}
            ${flagInput("wuxCoreTab-Flag", WuxDef.GetAttribute("PageSet_Core", WuxDef._tab))}
            ${flagInput("wuxSidebar-Flag", WuxDef.GetAttribute("Page_Sidebar"))}`;
        },
        pageDisplay = function (value, contents) {
            return displayBlock("wuxPage", value, contents);
        },
        pageSetDisplay = function (value, contents) {
            return displayBlock("wuxPageSet", value, contents);
        },
        coreTabDisplay = function (value, contents) {
            return displayBlock("wuxCoreTab", value, contents);
        },

        // Local (sibling-scoped) switches for small self-contained areas driven by their own
        // attribute - the notebook page type and the filter popup's display type. The flag
        // must sit directly before the LocalDisplay blocks it controls, as siblings.
        localDisplayInput = function (fieldName, value) {
            return flagInput("wuxPageDisplay-Flag", fieldName, value);
        },
        localDisplay = function (value, contents) {
            return displayBlock("wuxPageDisplay", value, contents);
        },
        notePageDisplayInput = function () {
            return localDisplayInput(WuxDef.GetAttribute("Note_PageDisplay"), "0");
        }
    ;
    return {
        DisplayFlags: displayFlags,
        PageDisplay: pageDisplay,
        PageSetDisplay: pageSetDisplay,
        CoreTabDisplay: coreTabDisplay,
        LocalDisplayInput: localDisplayInput,
        LocalDisplay: localDisplay,
        NotePageDisplayInput: notePageDisplayInput
    };
}());

var WuxCharacterSheetBuilders = WuxCharacterSheetBuilders || (function () {
    'use strict';

    var
        buildInfluences = function () {
            let contents = "";
            let influenceDef = WuxDef.Get("Soc_Influence");

            let influenceInfo = WuxDefinition.TooltipDescription(influenceDef);
            influenceInfo = WuxSheetMain.Info.Contents(influenceDef.getAttribute(WuxDef._info), influenceInfo);

            contents += `${WuxSheetMain.Header(`${WuxSheetMain.Info.Button(influenceDef.getAttribute(WuxDef._info))}${influenceDef.title}`)}
                ${influenceInfo}`;

            contents += buildInfluencePick(WuxDef.Get("Soc_Personality"), "PersonalityType");
            contents += buildInfluencePick(WuxDef.Get("Soc_Motivation"), "MotivationType");

            return WuxSheetMain.Table.FlexTableGroup(contents, " wuxMinWidth300");
        },

        // The picked personality or motivation: its element, name and description over a
        // brown bar. The whole face opens the popup that lists them all
        // (printInfluencePopupOverlay). The flag picks the face to show, by the option's
        // definition name (WCSS-Footer.css lists them: a new option needs adding there).
        buildInfluencePick = function (selectDef, groupName) {
            let faces = WuxDef.Filter([new DatabaseFilterData("group", groupName)]).map(option =>
                `<div class="wuxInfluenceFace wuxInfluenceFace-${option.name}">
                    <div class="wuxInfluenceName"><span class="wuxInfluenceDot wuxInfluenceDot-${option.subGroup}"></span><span class="wuxInfluenceTitle">${option.title}</span><span class="wuxInfluenceElement">${option.subGroup}</span></div>
                    <div class="wuxInfluenceText">${option.getDescription()}</div>
                    <div class="wuxInfluenceBar">Change</div>
                </div>`).join("");
            return `${WuxDefinition.BuildHeader(selectDef, true)}
                <div class="wuxInfluencePick">
                    <input type="hidden" class="wuxInfluence-flag" name="${selectDef.getAttribute()}" value="0">
                    <div class="wuxInfluenceFaces">
                        <div class="wuxInfluenceFace wuxInfluenceFaceNone">
                            <div class="wuxInfluenceText">Nothing chosen yet.</div>
                            <div class="wuxInfluenceBar">Choose</div>
                        </div>
                        ${faces}
                    </div>
                    ${WuxSheetMain.Button(selectDef.getAttribute("_choose"), "", "wuxInfluenceOpen")}
                </div>`;
        },

        // The popup buildInfluencePick opens: every option with its description, a row for
        // each element. Its own overlay like the Manual's: Cancel and the backdrop close it
        // (the same field as the flag). A click on an option is WuxWorkerGeneral.PickInfluence,
        // which sets it and closes the popup, also when it is the one already picked.
        printInfluencePopupOverlay = function (selectDef, groupName) {
            let activeAttr = selectDef.getAttribute("_choose");
            let options = WuxDef.Filter([new DatabaseFilterData("group", groupName)]);
            let elements = [...new Set(options.map(option => option.subGroup))];
            // What each element stands for, from the definition's text: "Wood (growth, vision)".
            let traits = element => (selectDef.getDescription().match(new RegExp(`${element} [(]([^)]+)[)]`)) || ["", ""])[1];
            let rows = elements.map(element => `<div class="wuxInfluenceRow">
                    <div class="wuxInfluenceRowHead">
                        <div class="wuxInfluenceRowTitle"><span class="wuxInfluenceDot wuxInfluenceDot-${element}"></span>${element}</div>
                        <div class="wuxInfluenceRowTraits">${traits(element)}</div>
                    </div>
                    ${options.filter(option => option.subGroup === element).map(option =>
                        WuxSheetMain.Button(selectDef.getAttribute(`_pick${option.title.toLowerCase()}`),
                            `<span class="wuxInfluenceOptionTitle">${option.title}</span><span class="wuxInfluenceOptionText">${option.getDescription()}</span>`,
                            `wuxInfluenceOption wuxInfluenceOption-${option.name}`)).join("")}
                </div>`).join("");
            let contents = `<div class="wuxPopupOverlay wuxManualPopupOverlay">
                <input type="checkbox" class="wuxInput wuxPopupOverlayClose" name="${activeAttr}" value="0" />
                <div class="wuxPopup wuxManualPopup wuxInfluencePopup">
                    <div class="wuxPopupHeader">
                        <span class="wuxPopupInnerHeader">Choose a ${selectDef.title}</span>
                        ${WuxSheetMain.Button(activeAttr, "Cancel", "wuxPopupClose")}
                    </div>
                    <div class="wuxInfluenceBody">
                        <input type="hidden" class="wuxInfluence-flag" name="${selectDef.getAttribute()}" value="0">
                        <div class="wuxInfluenceRows">${rows}</div>
                        ${WuxSheetMain.HiddenField(selectDef.getAttribute(),
                            WuxSheetMain.Button(selectDef.getAttribute("_picknone"), "Clear choice", "wuxInfluenceClear"))}
                    </div>
                </div>
            </div>`;
            return WuxSheetMain.PopupField(activeAttr, contents);
        },

        // The Background Generator's Personality and Motivation.
        // extraContent (optional) - see WuxDefinition.BuildTextInput's own comment for
        // the shape/purpose; sits beside the select specifically (not the DescField
        // below it).
        buildInfluenceTypeSelect = function (selectDef, groupName, extraContent) {
            let options = WuxDef.Filter([new DatabaseFilterData("group", groupName)]);
            let optionsHtml = `<option value="0">-</option>`;
            for (let i = 0; i < options.length; i++) {
                optionsHtml += `\n<option value="${options[i].name}">${options[i].subGroup} - ${options[i].title}</option>`;
            }
            let select = `<select class="wuxInput" name="${selectDef.getAttribute()}" value="0">${optionsHtml}
                </select>`;

            // A Manual header like the Origin page's other fields (listenerOpenManualForOrigin).
            return `${WuxDefinition.BuildHeader(selectDef, true)}
                ${extraContent ? `<div class="wuxGeneratorFieldRow">${select}${extraContent}</div>` : select}
                ${WuxSheetMain.DescField(selectDef.getAttribute(WuxDef._db))}`;
        },

        buildBackgroundBasics = function () {
            let contents = "";
            contents += WuxDefinition.BuildTextInput(WuxDef.Get("DisplayName"), WuxDef.GetAttribute("DisplayName"));
            contents += WuxDefinition.BuildTextInput(WuxDef.Get("FullName"), WuxDef.GetAttribute("FullName"));
            contents += WuxDefinition.BuildTextInput(WuxDef.Get("Title"), WuxDef.GetAttribute("Title"));
            contents += WuxDefinition.BuildTextInput(WuxDef.Get("Age"), WuxDef.GetAttribute("Age"));
            contents += WuxDefinition.BuildSelect(WuxDef.Get("Gender"), WuxDef.GetAttribute("Gender"),
                WuxDef.Filter([new DatabaseFilterData("group", "GenderType")]), true);
            contents += WuxDefinition.BuildSelect(WuxDef.Get("HomeRegion"), WuxDef.GetAttribute("HomeRegion"),
                WuxDef.Filter([new DatabaseFilterData("group", "RegionType")]));
            contents += WuxDefinition.BuildSelect(WuxDef.Get("Ethnicity"), WuxDef.GetAttribute("Ethnicity"),
                WuxDef.Filter([new DatabaseFilterData("group", "RaceType")]), true);
            return WuxSheetMain.Table.FlexTableGroup(contents);
        },

        buildBackgroundBackstory = function () {
            let contents = "";
            contents += WuxDefinition.BuildTextarea(WuxDef.Get("QuickDescription"), WuxDef.GetAttribute("QuickDescription"),
                "wuxInput wuxHeight30");
            contents += WuxDefinition.BuildTextarea(WuxDef.Get("Backstory"), WuxDef.GetAttribute("Backstory"),
                "wuxInput wuxHeight150");
            return WuxSheetMain.Table.FlexTableGroup(contents);
        },

        buildBackgroundGenerator = function () {
            let leftColumn = "";
            leftColumn += WuxDefinition.BuildTextInput(WuxDef.Get("Note_GenName"), WuxDef.GetAttribute("Note_GenName"));
            leftColumn += WuxDefinition.BuildTextInput(WuxDef.Get("Note_GenFullName"), WuxDef.GetAttribute("Note_GenFullName"));
            leftColumn += WuxDefinition.BuildTextInput(WuxDef.Get("Note_GenGender"), WuxDef.GetAttribute("Note_GenGender"));
            leftColumn += WuxDefinition.BuildSelect(WuxDef.Get("Note_GenHomeRegion"), WuxDef.GetAttribute("Note_GenHomeRegion"),
                WuxDef.Filter([new DatabaseFilterData("group", "RegionType")]));
            leftColumn += WuxDefinition.BuildTextInput(WuxDef.Get("Note_GenRace"), WuxDef.GetAttribute("Note_GenRace"));
            leftColumn = WuxSheetMain.Table.FlexTableGroup(leftColumn);

            let rightColumn = "";
            let generatorDefinition = WuxDef.Get("Note_GenerateCharacter");
            let useDefinition = WuxDef.Get("Note_UseGeneration");
            let clearDefinition = WuxDef.Get("Note_ClearBackground");
            rightColumn += WuxDefinition.BuildTextInput(WuxDef.Get("Note_GenPersonality"), WuxDef.GetAttribute("Note_GenPersonality"));
            rightColumn += WuxDefinition.BuildTextInput(WuxDef.Get("Note_GenMotivation"), WuxDef.GetAttribute("Note_GenMotivation"));
            rightColumn += WuxSheetMain.MultiRow(WuxSheetMain.Button(generatorDefinition.getAttribute(), generatorDefinition.getTitle()));
            rightColumn += WuxSheetMain.MultiRow(WuxSheetMain.Button(useDefinition.getAttribute(), useDefinition.getTitle()));
            rightColumn += WuxSheetMain.MultiRow(WuxSheetMain.Button(clearDefinition.getAttribute(), clearDefinition.getTitle()));
            rightColumn = WuxSheetMain.Table.FlexTableGroup(rightColumn);

            return `${WuxSheetMain.MultiRowGroup([leftColumn, rightColumn], WuxSheetMain.Table.FlexTable, 2)}`;
        },

        buildBackground = function () {
            let contents = "";
            contents += WuxSheetMain.Header("Basics");
            contents += `${WuxSheetMain.MultiRowGroup([buildBackgroundBasics(), buildBackgroundBackstory()], WuxSheetMain.Table.FlexTable, 2)}`;
            contents += WuxSheetMain.Header("Background Generator");
            contents += buildBackgroundGenerator();

            let definition = WuxDef.Get("Title_Background");
            return WuxSheetMain.CollapsibleTab(definition.getAttribute(WuxDef._tab, WuxDef._expand), definition.title, WuxSheetMain.TabBlock(contents), definition);
        }

    ;
    return {
        BuildInfluences: buildInfluences,
        BuildInfluenceTypeSelect: buildInfluenceTypeSelect,
        PrintInfluencePopupOverlay: printInfluencePopupOverlay,
        BuildBackgroundBasics: buildBackgroundBasics,
        BuildBackgroundBackstory: buildBackgroundBackstory,
        BuildBackgroundGenerator: buildBackgroundGenerator,
        BuildBackground: buildBackground
    };
}());

