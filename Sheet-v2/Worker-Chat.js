var WuxWorkerChat = WuxWorkerChat || (function () {
    const updateActiveEmoteSet = function (emoteButtonRepeater, attrHandler, outfitEmotes) {
        let emotesVar = WuxDef.GetVariable("Chat_Emotes");
        attrHandler.addUpdate(emotesVar, JSON.stringify(outfitEmotes));

        let newRowId;
        let postNameVar = WuxDef.GetVariable("Chat_PostName");
        let postUrlVar = WuxDef.GetVariable("Chat_PostURL");
        outfitEmotes.iterate(function (emote) {
            newRowId = emoteButtonRepeater.getNextId();
            attrHandler.addUpdate(emoteButtonRepeater.getFieldName(newRowId, postNameVar), emote.name);
            attrHandler.addUpdate(emoteButtonRepeater.getFieldName(newRowId, postUrlVar), emote.url);
        });
        emoteButtonRepeater.removeAllIdsAfterIteratorIndex();
    };
    const setOutfitEmotesIndividualEntry = function (eventinfo) {
        let outfitRepeatingSection = new WorkerRepeatingSectionHandler("RepeatingOutfits");
        outfitRepeatingSection.getIds(function (outfitRepeater) {
            let emoteButtonRepeaterSection = new WorkerRepeatingSectionHandler("RepeatingActiveEmotes");
            emoteButtonRepeaterSection.getIds(function (emoteButtonRepeater) {
                emoteButtonRepeater.removeAllIds();

                let updateId = outfitRepeater.getIdFromFieldName(eventinfo.sourceAttribute);
                let attributeHandler = new WorkerAttributeHandler();
                let setIdVar = WuxDef.GetVariable("Chat_SetId");
                let setNameVar = WuxDef.GetVariable("Chat_OutfitName");
                let defaultNameVar = WuxDef.GetVariable("Chat_OutfitDefault");
                let defaultUrlVar = WuxDef.GetVariable("Chat_OutfitDefaultURL");
                let emoteNameVar = WuxDef.GetVariable("Chat_EmoteName");
                let emoteUrlVar = WuxDef.GetVariable("Chat_EmoteURL");
                let outfitEmotesVar = WuxDef.GetVariable("Chat_OutfitEmotes", WuxDef._true);
                attributeHandler.addMod(setIdVar);
                attributeHandler.addMod(outfitRepeater.getFieldName(updateId, setNameVar));
                attributeHandler.addMod(outfitRepeater.getFieldName(updateId, defaultNameVar));
                attributeHandler.addMod(outfitRepeater.getFieldName(updateId, defaultNameVar));
                attributeHandler.addMod(outfitRepeater.getFieldName(updateId, defaultUrlVar));
                attributeHandler.addMod(outfitRepeater.getFieldName(updateId, outfitEmotesVar));
                for (let i = 2; i <= 30; i++) {
                    attributeHandler.addMod(outfitRepeater.getFieldName(updateId, `${emoteNameVar}${i}`));
                    attributeHandler.addMod(outfitRepeater.getFieldName(updateId, `${emoteUrlVar}${i}`));
                }

                attributeHandler.addGetAttrCallback(function (attrHandler) {
                    let setId = attrHandler.parseString(setIdVar);

                    let outfitEmotes = new EmoteSetData();
                    outfitEmotes.name = attrHandler.parseString(outfitRepeater.getFieldName(updateId, setNameVar));
                    outfitEmotes.defaultEmote = attrHandler.parseString(outfitRepeater.getFieldName(updateId, defaultUrlVar));
                    outfitEmotes.addEmote(attrHandler.parseString(outfitRepeater.getFieldName(updateId, defaultNameVar)),
                        attrHandler.parseString(outfitRepeater.getFieldName(updateId, defaultUrlVar)));

                    let emoteName = "";

                    for (let i = 2; i <= 30; i++) {
                        emoteName = attrHandler.parseString(outfitRepeater.getFieldName(updateId, `${emoteNameVar}${i}`));
                        if (emoteName != "") {
                            outfitEmotes.addEmote(emoteName, attrHandler.parseString(outfitRepeater.getFieldName(updateId, `${emoteUrlVar}${i}`)));
                        }
                    }
                    outfitEmotes.emotes.sort((a, b) => a.name.localeCompare(b.name));
                    attrHandler.addUpdate(outfitRepeater.getFieldName(updateId, outfitEmotesVar), JSON.stringify(outfitEmotes));
                    attrHandler.addUpdate(outfitRepeater.getFieldName(updateId, WuxDef.GetVariable("Chat_OutfitEmotes")), JSON.stringify(outfitEmotes));

                    if (setId == updateId) {
                        updateActiveEmoteSet(emoteButtonRepeater, attrHandler, outfitEmotes);
                    }
                });
                attributeHandler.run();

            });

        });
    };
    const updateNotebookPageTemplateData = function (attributeHandler, repeatingSection, updateId) {
        let pageTypeVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageType"));
        let pageContentsVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageContents"));
        let pageLocationVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageLocation"));
        let pageAreaVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageArea"));
        let pageDateVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageDate"));
        let pageTimeVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageTime"));
        let pageCharNameVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageCharName"));
        let pageCharURLVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageCharURL"));
        let pageCharEmoteVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageCharEmote"));
        let pageCharLanguageVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageCharLanguage"));
        let pageQuestNameVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageQuestName"));
        let pageChapterVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageChapter"));
        let pagePartVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PagePart"));
        let pageTemplateDataVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageTemplateData"));
        
        attributeHandler.addMod([pageTypeVar, pageContentsVar, 
            pageLocationVar, pageAreaVar, pageDateVar, pageTimeVar, 
            pageCharNameVar, pageCharURLVar, pageCharEmoteVar, pageCharLanguageVar, 
            pageQuestNameVar, pageChapterVar, pagePartVar]);
        
        attributeHandler.addGetAttrCallback(function (attrHandler) {
            let templateData = ``;
            switch(attrHandler.parseString(pageTypeVar)) {
                case "0": 
                    break;
                case "infoBox":
                    templateData = new InfoMessage(attrHandler.parseString(pageContentsVar)).printRollTemplate();
                    break;
                case "systemInfoBox":
                    templateData = new SystemInfoMessage(attrHandler.parseString(pageContentsVar)).printRollTemplate();
                    break;
                case "historyBox":
                    templateData = new HistoryMessage(attrHandler.parseString(pageContentsVar)).printRollTemplate();
                    break;
                case "ctmsg":
                    let speakMessage = new SpeakEmoteMessage(attrHandler.parseString(pageContentsVar));
                    speakMessage.setTitle(attrHandler.parseString(pageCharNameVar));
                    speakMessage.setName(attrHandler.parseString(pageCharNameVar));
                    speakMessage.setEmote(attrHandler.parseString(pageCharEmoteVar));
                    speakMessage.setUrl(attrHandler.parseString(pageCharURLVar));
                    speakMessage.setLanguage(attrHandler.parseString(pageCharLanguageVar));
                    templateData = speakMessage.printRollTemplate();
                    break;
                case "ctwsp":
                    let whisperMessage = new WhisperEmoteMessage(attrHandler.parseString(pageContentsVar));
                    whisperMessage.setTitle(attrHandler.parseString(pageCharNameVar));
                    whisperMessage.setName(attrHandler.parseString(pageCharNameVar));
                    whisperMessage.setEmote(attrHandler.parseString(pageCharEmoteVar));
                    whisperMessage.setUrl(attrHandler.parseString(pageCharURLVar));
                    whisperMessage.setLanguage(attrHandler.parseString(pageCharLanguageVar));
                    templateData = whisperMessage.printRollTemplate();
                    break;
                case "ctyell":
                    let yellMessage = new YellEmoteMessage(attrHandler.parseString(pageContentsVar));
                    yellMessage.setTitle(attrHandler.parseString(pageCharNameVar));
                    yellMessage.setName(attrHandler.parseString(pageCharNameVar));
                    yellMessage.setEmote(attrHandler.parseString(pageCharEmoteVar));
                    yellMessage.setUrl(attrHandler.parseString(pageCharURLVar));
                    yellMessage.setLanguage(attrHandler.parseString(pageCharLanguageVar));
                    templateData = yellMessage.printRollTemplate();
                    break;
                case "ctthk":
                    let thinkMessage = new ThinkEmoteMessage(attrHandler.parseString(pageContentsVar));
                    thinkMessage.setTitle(attrHandler.parseString(pageCharNameVar));
                    thinkMessage.setName(attrHandler.parseString(pageCharNameVar));
                    thinkMessage.setEmote(attrHandler.parseString(pageCharEmoteVar));
                    thinkMessage.setUrl(attrHandler.parseString(pageCharURLVar));
                    thinkMessage.setLanguage(attrHandler.parseString(pageCharLanguageVar));
                    templateData = thinkMessage.printRollTemplate();
                    break;
                case "ctdesc":
                    let describeMessage = new DescEmoteMessage(attrHandler.parseString(pageContentsVar));
                    describeMessage.setTitle(attrHandler.parseString(pageCharNameVar));
                    describeMessage.setName(attrHandler.parseString(pageCharNameVar));
                    describeMessage.setEmote(attrHandler.parseString(pageCharEmoteVar));
                    describeMessage.setUrl(attrHandler.parseString(pageCharURLVar));
                    describeMessage.setLanguage(attrHandler.parseString(pageCharLanguageVar));
                    templateData = describeMessage.printRollTemplate();
                    break;
                case "locationBox":
                    let locationMessage = new LocationMessage();  
                    locationMessage.setLocation(attrHandler.parseString(pageLocationVar));
                    locationMessage.setArea(attrHandler.parseString(pageAreaVar));
                    locationMessage.setDate(attrHandler.parseString(pageDateVar));
                    locationMessage.setTime(attrHandler.parseString(pageTimeVar));
                    templateData = locationMessage.printRollTemplate();
                    break;
                case "chapter":
                    let chapterMessage = new ChapterMessage();
                    chapterMessage.setChapterName(attrHandler.parseString(pageQuestNameVar));
                    chapterMessage.setSubtitle(attrHandler.parseString(pageChapterVar), attrHandler.parseString(pagePartVar));
                    templateData = chapterMessage.printRollTemplate();
                    break;
            }
            attrHandler.addUpdate(pageTemplateDataVar, templateData);
        });
    };
    const getTemplateData = function (templateInfo, name) {
        if (templateInfo[name] == undefined) {
            return "";
        }
        return templateInfo[name];
    };
    
    const addNotebookPagesFromNotebook = function (attributeHandler, repeatingSection, notebookData) {
        if (!Array.isArray(notebookData)) {
            Debug.Log(`Tried to open Notebook data but the data is not formatted correctly: ${JSON.stringify(notebookData)}`);
        }
        for (let i = 0; i < notebookData.length; i++) {
            let newId = repeatingSection.getNextId();
            addNotebookPageTemplateData(attributeHandler, repeatingSection, newId, notebookData[i]);
        }
        repeatingSection.removeAllIdsAfterIteratorIndex();
    };
    const addNotebookPageTemplateData = function (attributeHandler, repeatingSection, updateId, templateDataString) {
        attributeHandler.addUpdate(repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageTemplateData")), templateDataString);
        
        let pageTypeVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageType"));
        let pageContentsVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageContents"));
        let pageDisplayVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageDisplay"));

        let templateDataParts = templateDataString.split("}}");
        if (templateDataParts.length <= 1) {
            Debug.Log(`Invalid template data. String requires }}, received: ${templateDataString}`);
            attributeHandler.addUpdate(pageTypeVar, "0");
            attributeHandler.addUpdate(pageDisplayVar, "0");
            attributeHandler.addUpdate(pageContentsVar, templateDataParts[0]);
        }
        else {
            let templateTypeParts = templateDataParts[0].split("} ");
            templateDataParts[0] = templateTypeParts[1].trim();
            let templateType = templateTypeParts[0].replace("&{template:", "").trim();

            let templateParts = {};
            for (let i = 0; i < templateDataParts.length; i++) {
                let templateAttr = templateDataParts[i].replace("{{", "").trim();
                if (templateAttr.includes("=")) {
                    let splitParts = templateAttr.split("=");
                    templateParts[splitParts[0].trim()] = splitParts[1].trim();
                }
            }

            attributeHandler.addUpdate(pageTypeVar, templateType);
            switch (templateType) {
                case "infoBox":
                case "systemInfoBox":
                case "historyBox":
                    attributeHandler.addUpdate(pageDisplayVar, "0");
                    attributeHandler.addUpdate(pageContentsVar, getTemplateData(templateParts, "message"));
                    break;
                case "ctmsg":
                case "ctwsp":
                case "ctyell":
                case "ctthk":
                case "ctdesc":
                    attributeHandler.addUpdate(pageDisplayVar, "Character");
                    attributeHandler.addUpdate(repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageCharName")), getTemplateData(templateParts, "name"));
                    attributeHandler.addUpdate(repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageCharURL")), getTemplateData(templateParts, "url"));
                    attributeHandler.addUpdate(repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageCharEmote")), getTemplateData(templateParts, "emote"));
                    attributeHandler.addUpdate(repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageCharLanguage")), getTemplateData(templateParts, "language"));
                    attributeHandler.addUpdate(pageContentsVar, getTemplateData(templateParts, "message"));
                    break;
                case "locationBox":
                    attributeHandler.addUpdate(pageDisplayVar, "Location");
                    attributeHandler.addUpdate(repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageLocation")), getTemplateData(templateParts, "location"));
                    attributeHandler.addUpdate(repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageArea")), getTemplateData(templateParts, "area"));
                    attributeHandler.addUpdate(repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageDate")), getTemplateData(templateParts, "date"));
                    attributeHandler.addUpdate(repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageTime")), getTemplateData(templateParts, "time"));
                    break;
                case "quest":
                    if (templateParts.hasOwnProperty("chapter")) {
                        attributeHandler.addUpdate(pageTypeVar, "chapter");
                        attributeHandler.addUpdate(pageDisplayVar, "Chapter");
                    }
                    attributeHandler.addUpdate(repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageQuestName")), getTemplateData(templateParts, "questName"));
                    attributeHandler.addUpdate(repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageChapter")), getTemplateData(templateParts, "chapter"));
                    attributeHandler.addUpdate(repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PagePart")), getTemplateData(templateParts, "part"));
                    break;
            }
        }
    };
    'use strict';

    const selectOutfitWithData = function (newSelectionId, outfitEmotes) {
            // Core of "equip an outfit," parameterized on already-known outfit data so
            // it never needs to look up newSelectionId through RepeatingOutfits'
            // getSectionIDs() - important right after creating that row (e.g. import),
            // since a brand new repeating row is not guaranteed to be visible to a
            // freshly issued getSectionIDs() call yet. Only the two active-emote button
            // repeaters (unrelated, pre-existing sections) still need discovering.
            // Returns a Promise resolved once everything has actually landed.
            return new Promise(function (resolve) {
                Debug.Log(`Selecting outfit ${newSelectionId}`);

                let emoteButtonRepeaterSection = new WorkerRepeatingSectionHandler("RepeatingActiveEmotes");
                emoteButtonRepeaterSection.getIds(function (emoteButtonRepeater) {

                    let emoteNoteButtonRepeaterSection = new WorkerRepeatingSectionHandler("RepeatingActiveEmotesNotes");
                    emoteNoteButtonRepeaterSection.getIds(function (emoteNoteButtonRepeater) {

                        let outfitRepeater = new WorkerRepeatingSectionHandler("RepeatingOutfits");
                        let attributeHandler = new WorkerAttributeHandler();
                        let setIdVar = WuxDef.GetVariable("Chat_SetId");
                        let outfitSelectVar = WuxDef.GetVariable("Chat_OutfitName", WuxDef._learn);
                        attributeHandler.addMod(setIdVar);

                        attributeHandler.addGetAttrCallback(function (attrHandler) {
                            let setId = attrHandler.parseString(setIdVar);
                            if (setId !== "" && setId !== "0" && setId != newSelectionId) {
                                attrHandler.addUpdate(outfitRepeater.getFieldName(setId, outfitSelectVar), "0");
                            }
                            attrHandler.addUpdate(outfitRepeater.getFieldName(newSelectionId, outfitSelectVar), "on");
                            attrHandler.addUpdate(setIdVar, newSelectionId);

                            updateActiveEmoteSet(emoteButtonRepeater, attrHandler, outfitEmotes);
                            updateActiveEmoteSet(emoteNoteButtonRepeater, attrHandler, outfitEmotes);
                        });
                        attributeHandler.run().then(resolve);
                    });
                });
            });
        },
        selectOutfitDirect = function (newSelectionId) {
            // Looks up newSelectionId's own emote JSON from RepeatingOutfits (safe for
            // an outfit that's been on the sheet for at least one prior run cycle,
            // e.g. a real click on an existing row) then hands off to
            // selectOutfitWithData. Callers that already have the outfit data in hand
            // (e.g. import, which just generated this very row) should call
            // selectOutfitWithData directly instead of round-tripping through here.
            return new Promise(function (resolve) {
                let outfitRepeatingSection = new WorkerRepeatingSectionHandler("RepeatingOutfits");
                outfitRepeatingSection.getIds(function (outfitRepeater) {
                    let outfitEmotesVar = WuxDef.GetVariable("Chat_OutfitEmotes", WuxDef._true);
                    let attributeHandler = new WorkerAttributeHandler();
                    outfitRepeater.addAttributeMods(attributeHandler, [outfitEmotesVar]);

                    let outfitEmotes;
                    attributeHandler.addGetAttrCallback(function (attrHandler) {
                        let emotesString = attrHandler.parseString(outfitRepeater.getFieldName(newSelectionId, outfitEmotesVar));
                        try {
                            outfitEmotes = new EmoteSetData(JSON.parse(emotesString));
                        } catch (e) {
                            outfitEmotes = new EmoteSetData();
                        }
                    });
                    attributeHandler.run().then(function () {
                        selectOutfitWithData(newSelectionId, outfitEmotes).then(resolve);
                    });
                });
            });
        },
        selectOutfit = function (eventinfo) {
            let outfitRepeatingSection = new WorkerRepeatingSectionHandler("RepeatingOutfits");
            return selectOutfitDirect(outfitRepeatingSection.getIdFromFieldName(eventinfo.sourceAttribute));
        },

        updatePostContent = function (eventinfo) {
            Debug.Log(`Updating post content`);

            let messageObj = WuxMessage.ParseInput(eventinfo.newValue);

            if (messageObj != undefined) {
                let attributeHandler = new WorkerAttributeHandler();
                attributeHandler.addUpdate(WuxDef.GetVariable("Chat_Message"), messageObj.message);
                attributeHandler.addUpdate(WuxDef.GetVariable("Chat_Type"), messageObj.template);
                if (messageObj instanceof EmoteMessage) {
                    messageObj.setTitle("");
                    attributeHandler.addUpdate(WuxDef.GetVariable("Chat_Target"), messageObj.title);
                }
                attributeHandler.run();
            }
        },

        // "Type With Prefixes" mode: the player types into Chat_PostContent, which is never
        // rewritten, so a prefix like "!t" stays in the box (setting the language or clicking
        // elsewhere can't strip it). Every change copies the text into Chat_Message without
        // its prefix - Chat_Message is what the post buttons send - and sets the chat type
        // from the prefix, or Speak when there isn't one.
        applyPrefixedMessage = function (attrHandler, text) {
            let messageObj = WuxMessage.ParseInput(text);
            if (messageObj == undefined || !(messageObj instanceof EmoteMessage)) {
                messageObj = new SpeakEmoteMessage(text);
            }
            messageObj.setTitle("");
            attrHandler.addUpdate(WuxDef.GetVariable("Chat_Message"), messageObj.message);
            attrHandler.addUpdate(WuxDef.GetVariable("Chat_Type"), messageObj.template);
            attrHandler.addUpdate(WuxDef.GetVariable("Chat_Target"), messageObj.title);
        },

        updatePrefixedPostContent = function (eventinfo) {
            let attributeHandler = new WorkerAttributeHandler();
            applyPrefixedMessage(attributeHandler, eventinfo.newValue == undefined ? "" : eventinfo.newValue);
            attributeHandler.run();
        },

        // Turning the mode on carries the current message over into the prefix-mode box and
        // resets the (now hidden) type dropdown to Speak, so a type left over from the
        // dropdown can't stick around unseen. Turning it off leaves Chat_Message as it is.
        updatePrefixMode = function (eventinfo) {
            if (eventinfo.newValue != "on") {
                return;
            }
            let chatMessageVar = WuxDef.GetVariable("Chat_Message");
            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addMod(chatMessageVar);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let text = attrHandler.parseString(chatMessageVar);
                attrHandler.addUpdate(WuxDef.GetVariable("Chat_PostContent"), text);
                applyPrefixedMessage(attrHandler, text);
            });
            attributeHandler.run();
        },

        updatePostType = function (eventinfo) {

            let attributeHandler = new WorkerAttributeHandler();
            let messageObj = WuxMessage.ParseType(eventinfo.newValue);
            if (messageObj == undefined) {
                messageObj = new SpeakEmoteMessage("");
            }
            if (messageObj instanceof EmoteMessage) {
                messageObj.setTitle("");
                attributeHandler.addUpdate(WuxDef.GetVariable("Chat_Target"), messageObj.title);
            }
            attributeHandler.run();
        },

        updateSelectedLanguage = function (eventinfo) {
            Debug.Log(`Updating selected language to ${eventinfo.newValue}`);
            let message = new EmoteMessage("");
            message.setLanguage(eventinfo.newValue);

            let attributeHandler = new WorkerAttributeHandler();
            attributeHandler.addUpdate(WuxDef.GetVariable("Chat_LanguageTag"), message.languageTag);
            Debug.Log(`setting language tag to ${message.languageTag}`);
            attributeHandler.run();
        },
        updateNameOutfit = function (eventinfo) {
            Debug.Log(`Renaming outfit ${eventinfo.previousValue} to ${eventinfo.newValue}`);
            let outfitRepeatingSection = new WorkerRepeatingSectionHandler("RepeatingOutfits");
            let updateId = outfitRepeatingSection.getIdFromFieldName(eventinfo.sourceAttribute);
            let isNewOutfit = (eventinfo.previousValue == undefined || eventinfo.previousValue === "");

            let attributeHandler = new WorkerAttributeHandler();
            let setIdVar = WuxDef.GetVariable("Chat_SetId");
            let shouldEquip = false;

            attributeHandler.addMod(setIdVar);
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let setId = attrHandler.parseString(setIdVar);
                if (setId == updateId) {
                    attrHandler.addUpdate(setIdVar, eventinfo.newValue);
                }
                // Gaining an outfit with none currently equipped auto-equips it.
                if (isNewOutfit && (setId === "" || setId === "0")) {
                    shouldEquip = true;
                }
            });
            attributeHandler.addFinishCallback(function () {
                if (shouldEquip) {
                    selectOutfitDirect(updateId);
                }
            });
            attributeHandler.run();
        },
        addOutfit = async function () {
            Debug.Log("Adding Outfit");
            let outfitRepeater = new WorkerRepeatingSectionHandler("RepeatingOutfits");
            let newId = outfitRepeater.generateRowId();

            let attributeHandler = new WorkerAttributeHandler();
            let setIdVar = WuxDef.GetVariable("Chat_SetId");
            attributeHandler.addMod(setIdVar);
            attributeHandler.addUpdate(outfitRepeater.getFieldName(newId, WuxDef.GetVariable("Chat_OutfitName")), "");

            let shouldEquip = false;
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let setId = attrHandler.parseString(setIdVar);
                shouldEquip = (setId === "" || setId === "0");
            });
            await attributeHandler.run();

            // Mirrors updateNameOutfit's auto-equip: since this row is created via a
            // silent worker write (no real "change" event for Chat_OutfitName fires),
            // that listener never sees this new row, so gaining-with-none-equipped
            // needs to be handled here directly instead.
            if (shouldEquip) {
                await selectOutfitWithData(newId, new EmoteSetData());
            }
        },
        deleteOutfit = function (eventinfo) {
            Debug.Log("Deleting Outfit");
            let outfitRepeatingSection = new WorkerRepeatingSectionHandler("RepeatingOutfits");
            let selectedId = outfitRepeatingSection.getIdFromFieldName(eventinfo.sourceAttribute);

            // Need the current row list (before removing) to know what, if anything,
            // remains afterward - a bare handler's .ids is always empty, so removeId
            // alone can't tell us that.
            outfitRepeatingSection.getIds(function (outfitRepeater) {
                outfitRepeater.removeId(selectedId);
                let remainingId = outfitRepeater.ids.length > 0 ? outfitRepeater.ids[0] : undefined;

                let attributeHandler = new WorkerAttributeHandler();
                let setIdVar = WuxDef.GetVariable("Chat_SetId");
                attributeHandler.addMod(setIdVar);

                let wasEquipped = false;
                attributeHandler.addGetAttrCallback(function (attrHandler) {
                    let setId = attrHandler.parseString(setIdVar);
                    wasEquipped = (setId == selectedId);
                    if (wasEquipped && remainingId == undefined) {
                        attrHandler.addUpdate(setIdVar, "");
                    }
                });
                attributeHandler.run().then(function () {
                    if (!wasEquipped) {
                        return;
                    }
                    if (remainingId != undefined) {
                        // The deleted outfit was equipped - default to the next one.
                        selectOutfitDirect(remainingId);
                        return;
                    }
                    // No outfits left at all - clear the now-stale active emote state.
                    let emoteButtonRepeaterSection = new WorkerRepeatingSectionHandler("RepeatingActiveEmotes");
                    emoteButtonRepeaterSection.getIds(function (emoteButtonRepeater) {
                        let emoteNoteButtonRepeaterSection = new WorkerRepeatingSectionHandler("RepeatingActiveEmotesNotes");
                        emoteNoteButtonRepeaterSection.getIds(function (emoteNoteButtonRepeater) {
                            emoteButtonRepeater.removeAllIds();
                            emoteNoteButtonRepeater.removeAllIds();
                            let clearAttributeHandler = new WorkerAttributeHandler();
                            clearAttributeHandler.addUpdate(WuxDef.GetVariable("Chat_Emotes"), JSON.stringify(new EmoteSetData()));
                            clearAttributeHandler.run();
                        });
                    });
                });
            });
        },
        updateOutfitEmotesGroup = function (eventinfo) {
            Debug.Log(`Setting outfit emotes through a json submission`);
            let outfitRepeatingSection = new WorkerRepeatingSectionHandler("RepeatingOutfits");
            let jsonData = "";

            try {
                jsonData = JSON.parse(eventinfo.newValue);
            } catch (e) {
                let attributeHandler = new WorkerAttributeHandler();
                attributeHandler.addUpdate(eventinfo.sourceAttribute, "Invalid JSON. This field could not be read as a JSON object.");
                attributeHandler.run();
                return;
            }

            let outfitEmotes = new EmoteSetData(jsonData);

            if (outfitEmotes.name == "") {
                let attributeHandler = new WorkerAttributeHandler();
                attributeHandler.addUpdate(eventinfo.sourceAttribute, "Invalid Data. This field must contain a JSON object with a 'name', 'defaultEmote', and 'emotes' array.");
                attributeHandler.run();
                return;
            }
            outfitEmotes.emotes.sort((a, b) => a.name.localeCompare(b.name));

            let updateId = outfitRepeatingSection.getIdFromFieldName(eventinfo.sourceAttribute);

            let emoteButtonRepeaterSection = new WorkerRepeatingSectionHandler("RepeatingActiveEmotes");
            emoteButtonRepeaterSection.getIds(function (emoteButtonRepeater) {

                let attributeHandler = new WorkerAttributeHandler();
                let setIdVar = WuxDef.GetVariable("Chat_SetId");
                attributeHandler.addMod(setIdVar);

                attributeHandler.addUpdate(outfitRepeatingSection.getFieldName(updateId, WuxDef.GetVariable("Chat_OutfitName")), outfitEmotes.name);
                attributeHandler.addUpdate(outfitRepeatingSection.getFieldName(updateId, WuxDef.GetVariable("Chat_OutfitEmotes")), JSON.stringify(outfitEmotes));
                attributeHandler.addUpdate(outfitRepeatingSection.getFieldName(updateId, WuxDef.GetVariable("Chat_OutfitEmotes", WuxDef._true)), JSON.stringify(outfitEmotes));
                Debug.Log(`Setting outfit emotes for ${outfitEmotes.name} to \n${JSON.stringify(outfitEmotes)}`);

                let emoteIndex = 2;
                outfitEmotes.iterate(function (emote) {
                    if (emote.url == outfitEmotes.defaultEmote) {
                        attributeHandler.addUpdate(outfitRepeatingSection.getFieldName(updateId, WuxDef.GetVariable("Chat_OutfitDefault")), emote.name);
                        attributeHandler.addUpdate(outfitRepeatingSection.getFieldName(updateId, WuxDef.GetVariable("Chat_OutfitDefaultURL")), emote.url);
                    } else {
                        attributeHandler.addUpdate(outfitRepeatingSection.getFieldName(updateId, `${WuxDef.GetVariable("Chat_EmoteName")}${emoteIndex}`), emote.name);
                        attributeHandler.addUpdate(outfitRepeatingSection.getFieldName(updateId, `${WuxDef.GetVariable("Chat_EmoteURL")}${emoteIndex}`), emote.url);
                        emoteIndex++;
                    }
                });

                while (emoteIndex <= 30) {
                    attributeHandler.addUpdate(outfitRepeatingSection.getFieldName(updateId, `${WuxDef.GetVariable("Chat_EmoteName")}${emoteIndex}`), "");
                    attributeHandler.addUpdate(outfitRepeatingSection.getFieldName(updateId, `${WuxDef.GetVariable("Chat_EmoteURL")}${emoteIndex}`), "");
                    emoteIndex++;
                }

                attributeHandler.addGetAttrCallback(function (attrHandler) {
                    let setId = attrHandler.parseString(setIdVar);
                    if (setId == updateId) {
                        updateActiveEmoteSet(emoteButtonRepeater, attrHandler, outfitEmotes);
                    }
                });
                attributeHandler.run();
            });

        },
        updateOutfitEmotesName = function (eventinfo) {
            Debug.Log(`Setting outfit emotes through a name entry to ${eventinfo.newValue}`);
            setOutfitEmotesIndividualEntry(eventinfo);
        },
        updateOutfitEmotesDefaultUrl = function (eventinfo) {
            Debug.Log(`Setting outfit emotes through a url entry to ${eventinfo.newValue}`);
            setOutfitEmotesIndividualEntry(eventinfo);
        },
        updateOutfitEmotesUrl = function (eventinfo) {
            Debug.Log(`Setting outfit emotes through a url entry to ${eventinfo.newValue}`);
            setOutfitEmotesIndividualEntry(eventinfo);
        },

        postToNotebook = function (eventinfo) {
            let attributeHandler = new WorkerAttributeHandler();
            let repeatingEmoteSection = new WorkerRepeatingSectionHandler("RepeatingActiveEmotesNotes");
            let updateId = repeatingEmoteSection.getIdFromFieldName(eventinfo.sourceAttribute);

            let displayNameVar = WuxDef.GetVariable("DisplayName");
            let chatTypeVar = WuxDef.GetVariable("Chat_Type");
            let chatMessageVar = WuxDef.GetVariable("Chat_Message");
            let chatLanguageVar = WuxDef.GetVariable("Chat_Language");
            let openNotebookVar = WuxDef.GetVariable("Note_OpenNotebook");
            let postNameVar = repeatingEmoteSection.getFieldName(updateId, WuxDef.GetVariable("Chat_PostName"));
            let postUrlVar = repeatingEmoteSection.getFieldName(updateId, WuxDef.GetVariable("Chat_PostURL"));
            attributeHandler.addMod([displayNameVar, chatTypeVar, chatMessageVar, chatLanguageVar, postNameVar, postUrlVar, openNotebookVar]);
            
            attributeHandler.addGetAttrCallback(function (attrHandler) {
                let chatType = attrHandler.parseString(chatTypeVar);
                let chatMessage = attrHandler.parseString(chatMessageVar);
                let emoteMessage;
                switch (chatType) {
                    case "ctmsg":
                        emoteMessage = new SpeakEmoteMessage(chatMessage);
                        break;
                    case "ctwsp":
                        emoteMessage = new WhisperEmoteMessage(chatMessage);
                        break;
                    case "ctyell":
                        emoteMessage = new YellEmoteMessage(chatMessage);
                        break;
                    case "ctthk":
                        emoteMessage = new ThinkEmoteMessage(chatMessage);
                        break;
                    case "ctdesc":
                        emoteMessage = new DescEmoteMessage(chatMessage);
                        break;
                    default:
                        emoteMessage = new EmoteMessage(chatMessage);
                }
                emoteMessage.setName(attrHandler.parseString(displayNameVar));
                emoteMessage.setTitle(attrHandler.parseString(displayNameVar));
                emoteMessage.setEmote(attrHandler.parseString(postNameVar));
                emoteMessage.setUrl(attrHandler.parseString(postUrlVar));
                emoteMessage.setLanguage(attrHandler.parseString(chatLanguageVar));
                
                let repeatingSection = new WorkerRepeatingSectionHandler("NotebookPages", 
                    attrHandler.parseString(openNotebookVar));
                let newRowId = repeatingSection.generateRowId();
                attrHandler.addUpdate(repeatingSection.getFieldName(newRowId, WuxDef.GetVariable("Note_PageType")), chatType);
                attrHandler.addUpdate(repeatingSection.getFieldName(newRowId, WuxDef.GetVariable("Note_PageDisplay")), "Character");
                attrHandler.addUpdate(repeatingSection.getFieldName(newRowId, WuxDef.GetVariable("Note_PageCharName")), emoteMessage.name);
                attrHandler.addUpdate(repeatingSection.getFieldName(newRowId, WuxDef.GetVariable("Note_PageCharURL")), emoteMessage.url);
                attrHandler.addUpdate(repeatingSection.getFieldName(newRowId, WuxDef.GetVariable("Note_PageCharEmote")), emoteMessage.emote);
                attrHandler.addUpdate(repeatingSection.getFieldName(newRowId, WuxDef.GetVariable("Note_PageCharLanguage")), emoteMessage.language);
                attrHandler.addUpdate(repeatingSection.getFieldName(newRowId, WuxDef.GetVariable("Note_PageContents")), emoteMessage.message);
                attrHandler.addUpdate(repeatingSection.getFieldName(newRowId, WuxDef.GetVariable("Note_PageTemplateData")), emoteMessage.printRollTemplate());
            });
            attributeHandler.run();
        },

        openNotebook = function (eventinfo, index) {
            let attributeHandler = new WorkerAttributeHandler();
            let openNotebookVar = WuxDef.GetVariable("Note_OpenNotebook");
            let actionNotebookVar = WuxDef.GetVariable("Note_NotebookActions", index);

            attributeHandler.addUpdate(openNotebookVar, index);
            attributeHandler.addUpdate(actionNotebookVar, "0");
            attributeHandler.addUpdate(WuxDef.GetVariable("Popup_SubMenuActive"), "0");
            attributeHandler.run();
        },

        // Deletes every page of notebook <index> (Notes tab Clear Pages, once confirmed),
        // then closes the confirm row.
        clearNotebook = function (eventinfo, index) {
            if (eventinfo.newValue != "on") {
                return;
            }
            Debug.Log(`Clearing notebook ${index}`);
            let repeatingSection = new WorkerRepeatingSectionHandler("NotebookPages", index);
            repeatingSection.getIds(function (repeater) {
                repeater.removeAllIds();
                let attributeHandler = new WorkerAttributeHandler();
                attributeHandler.addUpdate(WuxDef.GetVariable("Note_NotebookClear", index), "0");
                attributeHandler.addUpdate(WuxDef.GetVariable("Note_NotebookClearConfirm", index), "0");
                attributeHandler.run();
            });
        },

        setNotebookPageType = function (eventinfo, index) {
            Debug.Log(`Setting notebook page type for ${index}`);
            let attributeHandler = new WorkerAttributeHandler();
            let repeatingSection = new WorkerRepeatingSectionHandler("NotebookPages", index);
            let updateId = repeatingSection.getIdFromFieldName(eventinfo.sourceAttribute);
            let pageDisplayVar = repeatingSection.getFieldName(updateId, WuxDef.GetVariable("Note_PageDisplay"));

            switch (eventinfo.newValue) {
                case "0":
                case "infoBox":
                case "systemInfoBox":
                case "historyBox":
                    attributeHandler.addUpdate(pageDisplayVar, "0");
                    break;
                case "ctmsg":
                case "ctwsp":
                case "ctyell":
                case "ctthk":
                case "ctdesc":
                    attributeHandler.addUpdate(pageDisplayVar, "Character");
                    break;
                case "locationBox":
                    attributeHandler.addUpdate(pageDisplayVar, "Location");
                    break;
                case "chapter":
                    attributeHandler.addUpdate(pageDisplayVar, "Chapter");
                    break;
            }
            updateNotebookPageTemplateData(attributeHandler, repeatingSection, updateId);
            attributeHandler.run();
        },
        setNotebookPageData = function (eventinfo, index) {
            Debug.Log(`Setting notebook page data for ${index}`);
            let attributeHandler = new WorkerAttributeHandler();
            let repeatingSection = new WorkerRepeatingSectionHandler("NotebookPages", index);
            let updateId = repeatingSection.getIdFromFieldName(eventinfo.sourceAttribute);

            updateNotebookPageTemplateData(attributeHandler, repeatingSection, updateId);
            attributeHandler.run();
        },
        setNotebookPageDelete = function (eventinfo, index) {
            let repeatingSection = new WorkerRepeatingSectionHandler("NotebookPages", index);
            let updateId = repeatingSection.getIdFromFieldName(eventinfo.sourceAttribute);
            repeatingSection.removeId(updateId);
        },
        setNotebookPageTemplateData = function (eventinfo, index) {
            let attributeHandler = new WorkerAttributeHandler();
            let repeatingSection = new WorkerRepeatingSectionHandler("NotebookPages", index);
            let updateId = repeatingSection.getIdFromFieldName(eventinfo.sourceAttribute);
            addNotebookPageTemplateData(attributeHandler, repeatingSection, updateId, eventinfo.newValue);
            attributeHandler.run();
        };
    return {
        SelectOutfit: selectOutfit,
        SelectOutfitDirect: selectOutfitDirect,
        SelectOutfitWithData: selectOutfitWithData,
        AddOutfit: addOutfit,
        DeleteOutfit: deleteOutfit,
        UpdatePostContent: updatePostContent,
        UpdatePrefixMode: updatePrefixMode,
        UpdatePrefixedPostContent: updatePrefixedPostContent,
        UpdatePostType: updatePostType,
        UpdateSelectedLanguage: updateSelectedLanguage,
        UpdateNameOutfit: updateNameOutfit,
        UpdateOutfitEmotesGroup: updateOutfitEmotesGroup,
        UpdateOutfitEmotesName: updateOutfitEmotesName,
        UpdateOutfitEmotesDefaultUrl: updateOutfitEmotesDefaultUrl,
        UpdateOutfitEmotesUrl: updateOutfitEmotesUrl,
        PostToNotebook: postToNotebook,
        OpenNotebook: openNotebook,
        ClearNotebook: clearNotebook,
        SetNotebookPageType: setNotebookPageType,
        SetNotebookPageData: setNotebookPageData,
        SetNotebookPageDelete: setNotebookPageDelete,
        SetNotebookPageTemplateData: setNotebookPageTemplateData
    };
}());

