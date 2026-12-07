export class TurnDraftManager {
    constructor(game) {
        this.game = game;
        this.turnDraft = {
            busAction: null,
            boardWaitingRoom: [],
            boardHand: [],
            boardHandBusMap: {},
            corrupterSwaps: [],
            corrupterSkipped: false,
            corrupterSkippedCount: 0,
            drunkardVictims: [],
            penaltyCardId: null,
            refillCardIds: []
        };
        this.history = [];
        this.corrupterHandId = null;
        this.babyHandId = null;
        this.stalledNotifiedBuses = new Set();
        this.departedNotifiedBuses = new Set();
    }

    saveOriginalPosition(el) {
        if (!el || !el.parentElement || el.dataset.originalParent) return;
        el.dataset.originalParent = el.parentElement.id;
        el.dataset.originalIndex = String(Array.from(el.parentElement.children).indexOf(el));
        el.dataset.originalGridColumn = el.style.gridColumn || '';
        el.dataset.originalGridRow = el.style.gridRow || '';
    }

    restoreAllDomCards() {
        const toRestoreByParent = new Map();
        document.querySelectorAll('.buu_card').forEach(el => {
            el.classList.remove('buu_draft-placed', 'buu_draft-selected', 'buu_draft-departed', 'buu_stalled-visual', 'buu_drunkard-candidate', 'buu_stalled-lover');
            if (el.dataset.originalParent) {
                const parentId = el.dataset.originalParent;
                if (!toRestoreByParent.has(parentId)) {
                    toRestoreByParent.set(parentId, []);
                }
                toRestoreByParent.get(parentId).push({
                    el,
                    index: Number(el.dataset.originalIndex ?? 9999),
                    gridColumn: el.dataset.originalGridColumn || '',
                    gridRow: el.dataset.originalGridRow || '',
                });
                delete el.dataset.originalParent;
                delete el.dataset.originalIndex;
                delete el.dataset.originalGridColumn;
                delete el.dataset.originalGridRow;
            }
        });

        toRestoreByParent.forEach((items, parentId) => {
            const parent = document.getElementById(parentId);
            if (!parent) return;
            const isGrid = parentId === 'waiting-room' || parentId === 'garage';
            items.sort((a, b) => a.index - b.index);
            items.forEach(({ el, index, gridColumn, gridRow }) => {
                const innerEl = parent.classList.contains('buu_bus-stack') ? parent.querySelector('.buu_bus-inner') : null;
                if (innerEl && el.classList.contains('buu_bus')) {
                    parent.insertBefore(el, innerEl);
                } else if (index >= 0 && index < parent.children.length) {
                    const refNode = parent.children[index];
                    if (refNode && refNode !== el) {
                        parent.insertBefore(el, refNode);
                    } else if (el.parentElement !== parent) {
                        parent.appendChild(el);
                    }
                } else {
                    parent.appendChild(el);
                }
                if (this.game && typeof this.game.sanitizeCardStyle === 'function') {
                    this.game.sanitizeCardStyle(el, isGrid);
                }
                if (isGrid) {
                    el.style.gridColumn = gridColumn;
                    el.style.gridRow = gridRow;
                } else {
                    el.style.gridColumn = '';
                    el.style.gridRow = '';
                }
            });
        });

        document.querySelectorAll('#platform .buu_bus-stack').forEach(stackEl => {
            stackEl.style.display = '';
            stackEl.style.zIndex = '';
        });
        document.querySelectorAll('.buu_drunkard-selecting, .buu_corrupter-expanded').forEach(el => {
            el.classList.remove('buu_expanded', 'buu_drunkard-selecting', 'buu_corrupter-expanded');
        });
    }

    reset() {
        const beforeRects = (this.game && typeof this.game.captureCardRects === 'function')
            ? this.game.captureCardRects('.buu_card')
            : null;
        this.restoreAllDomCards();
        this.turnDraft = {
            busAction: null,
            boardWaitingRoom: [],
            boardHand: [],
            boardHandBusMap: {},
            corrupterSwaps: [],
            corrupterSkipped: false,
            corrupterSkippedCount: 0,
            drunkardVictims: [],
            penaltyCardId: null,
            refillCardIds: []
        };
        this.history = [];
        this.corrupterHandId = null;
        this.babyHandId = null;
        this.stalledNotifiedBuses = new Set();
        this.departedNotifiedBuses = new Set();
        if (this.game && this.game.gamedatas) {
            this.updateVisuals(beforeRects);
        }
    }

    pushState() {
        const copy = JSON.parse(JSON.stringify(this.turnDraft));
        this.history.push(copy);
    }

    canUndo() {
        return this.history.length > 0;
    }

    undo() {
        if (this.corrupterHandId || this.babyHandId) {
            this.corrupterHandId = null;
            this.babyHandId = null;
            this.updateVisuals();
            return true;
        }
        if (this.canUndo()) {
            this.turnDraft = this.history.pop();
            this.corrupterHandId = null;
            this.babyHandId = null;
            this.updateVisuals();
            return true;
        }
        return false;
    }

    recordBusAction(actionObj) {
        this.pushState();
        this.turnDraft.busAction = actionObj;
    }

    recordBoardWaitingRoom(cardId) {
        this.pushState();
        this.turnDraft.boardWaitingRoom.push(cardId);
    }

    recordBoardHand(cardId, targetBusId = null) {
        this.pushState();
        const cId = Number(cardId);
        this.turnDraft.boardHand.push(cId);
        if (!this.turnDraft.boardHandBusMap) this.turnDraft.boardHandBusMap = {};
        const defaultBusId = this.turnDraft.busAction ? Number(this.turnDraft.busAction.busId) : null;
        this.turnDraft.boardHandBusMap[cId] = Number(targetBusId || defaultBusId);
    }

    recordCorrupterSwap(handCardId, targetCardId) {
        this.pushState();
        if (!this.turnDraft.corrupterSwaps) this.turnDraft.corrupterSwaps = [];
        const targetEl = document.getElementById(`card-${targetCardId}`);
        const busStack = targetEl ? targetEl.closest('.buu_bus-stack') : null;
        const targetBusId = busStack ? Number(busStack.id.replace('bus-stack-', '')) : null;
        this.turnDraft.corrupterSwaps.push({
            handCardId: Number(handCardId),
            targetCardId: Number(targetCardId),
            targetBusId: targetBusId,
            afterWrCount: (this.turnDraft.boardWaitingRoom || []).length,
            afterHandCount: (this.turnDraft.boardHand || []).length
        });
    }

    recordDrunkardVictim(cardId) {
        this.pushState();
        this.turnDraft.drunkardVictims.push(cardId);
    }

    recordPenalty(cardId) {
        this.pushState();
        this.turnDraft.penaltyCardId = cardId;
    }

    recordRefill(cardId) {
        const id = Number(cardId);
        const el = document.getElementById(`card-${id}`);
        const type = this.game.getCardType(id);
        const isBus = type === 'bus' || (el && el.classList.contains('buu_bus'));

        if (isBus) {
            const busesInHand = document.querySelectorAll('#my-hand-buses .buu_card').length;
            if (busesInHand >= 2) return;
        } else {
            const passengersInHand = document.querySelectorAll('#my-hand-passengers .buu_card').length;
            if (passengersInHand >= 7) return;
        }

        this.pushState();
        this.turnDraft.refillCardIds.push(id);
    }

    getPayloadJson() {
        return JSON.stringify(this.turnDraft);
    }

    isTurnComplete() {
        if (!this.turnDraft.busAction || !this.turnDraft.busAction.busId) return false;

        const busId = Number(this.turnDraft.busAction.busId);
        const depInfo = this.game.getBusDepartureInfo(busId);
        const handSkipped = Boolean(this.turnDraft.handSkipped);

        // 1. Mandatory Waiting Room check (if bus has not departed and is not stalled)
        if (!depInfo.departs && !depInfo.isStalled) {
            const eligibleWrIds = this.game.getEligibleWaitingRoomPassengerIds(busId);
            if (eligibleWrIds.length > 0) return false;
        }

        // 2. Corrupter ability check (must resolve before or during hand boarding)
        if (this.game.isCorrupterPending()) {
            return false;
        }

        // 3. Hand passengers check (if not skipped and player has eligible hand passengers, including Babies for other platform buses)
        if (!handSkipped && this.game.hasEligibleHandPassengers()) {
            return false;
        }

        // 4. Drunkard victims check (if any bus departs and has Drunkard)
        if (this.game.getPendingDrunkardBusInfo()) {
            return false;
        }

        // 5. Penalty check (if required)
        if (this.game.isPenaltyRequired() && !this.turnDraft.penaltyCardId) {
            return false;
        }

        // 6. Hand refill check (if player has 0 cards left in hand before refill, round ends immediately without refilling)
        const refillIds = this.turnDraft.refillCardIds.map(Number);
        const busesInHandCount = document.querySelectorAll('#my-hand-buses .buu_card').length;
        const passengersInHandCount = document.querySelectorAll('#my-hand-passengers .buu_card').length;
        const nonRefillBuses = Array.from(document.querySelectorAll('#my-hand-buses .buu_card'))
            .filter(el => !refillIds.includes(Number(el.dataset.id))).length;
        const nonRefillPassengers = Array.from(document.querySelectorAll('#my-hand-passengers .buu_card'))
            .filter(el => !refillIds.includes(Number(el.dataset.id))).length;

        if (nonRefillBuses === 0 && nonRefillPassengers === 0) {
            return true;
        }

        const missingBuses = Math.max(0, 2 - busesInHandCount);
        const missingPassengers = Math.max(0, 7 - passengersInHandCount);

        const allBoardedIds = this.game.getAllBoardedPassengerIds();
        const domGarageBuses = Array.from(document.querySelectorAll('#garage .buu_card.buu_bus')).map(el => Number(el.dataset.id));
        const domWrPassengers = Array.from(document.querySelectorAll('#waiting-room .buu_card.buu_passenger')).map(el => Number(el.dataset.id));

        const availableGarageBuses = domGarageBuses.filter(id => !refillIds.includes(id)).length;
        const availableWrPassengers = domWrPassengers.filter(id => !refillIds.includes(id) && !allBoardedIds.includes(id)).length;

        if (missingBuses > 0 && availableGarageBuses > 0) return false;
        if (missingPassengers > 0 && availableWrPassengers > 0) return false;

        return true;
    }

    renderTurnControls(onUpdateStateCallback) {
        this.game.bga.statusBar.removeActionButtons();

        if (this.game.canSkipHandBoarding()) {
            this.game.bga.statusBar.addActionButton(_('Finish boarding'), () => {
                this.pushState();
                this.turnDraft.handSkipped = true;
                this.updateVisuals();
                if (onUpdateStateCallback) onUpdateStateCallback();
            }, { color: 'primary' });
        }

        if (this.game.canSkipCorrupter()) {
            this.game.bga.statusBar.addActionButton(_('Skip Corrupter'), () => {
                this.pushState();
                this.turnDraft.corrupterSkippedCount = (this.turnDraft.corrupterSkippedCount || 0) + 1;
                this.turnDraft.corrupterSkipped = true;
                this.corrupterHandId = null;
                this.updateVisuals();
                if (onUpdateStateCallback) onUpdateStateCallback();
            }, { color: 'gray' });
        }

        if (this.corrupterHandId) {
            this.game.bga.statusBar.addActionButton(_('Cancel Swap Selection'), () => {
                this.corrupterHandId = null;
                this.updateVisuals();
                if (onUpdateStateCallback) onUpdateStateCallback();
            }, { color: 'gray' });
        }

        if (this.babyHandId) {
            this.game.bga.statusBar.addActionButton(_('Cancel Baby Selection'), () => {
                this.babyHandId = null;
                this.updateVisuals();
                if (onUpdateStateCallback) onUpdateStateCallback();
            }, { color: 'gray' });
        }

        if (this.canUndo()) {
            this.game.bga.statusBar.addActionButton(_('Undo'), () => {
                this.undo();
                if (onUpdateStateCallback) onUpdateStateCallback();
            }, { color: 'gray' });

            this.game.bga.statusBar.addActionButton(_('Reset Turn'), () => {
                this.reset();
                if (onUpdateStateCallback) onUpdateStateCallback();
            }, { color: 'red' });
        }

        if (this.isTurnComplete()) {
            this.game.bga.statusBar.addActionButton(_('Confirm Turn'), () => {
                // Clear original parent datasets so committed cards don't revert on state reload
                document.querySelectorAll('.buu_card').forEach(el => {
                    delete el.dataset.originalParent;
                    delete el.dataset.originalIndex;
                    delete el.dataset.originalGridColumn;
                    delete el.dataset.originalGridRow;
                    el.classList.remove('buu_draft-placed', 'buu_draft-selected', 'buu_draft-departed', 'buu_stalled-visual');
                });
                this.game.bga.actions.performAction("actConfirmTurn", { 
                    actionsJson: this.getPayloadJson() 
                });
            }, { color: 'primary' });
        }
    }

    moveCardDom(cardId, targetContainerId) {
        const el = document.getElementById(`card-${cardId}`);
        const targetContainer = document.getElementById(targetContainerId);
        if (el && targetContainer) {
            this.saveOriginalPosition(el);
            targetContainer.appendChild(el);
            if (this.game && typeof this.game.sanitizeCardStyle === 'function') {
                this.game.sanitizeCardStyle(el, false);
            } else {
                el.style.gridColumn = '';
                el.style.gridRow = '';
            }
            el.classList.add('buu_draft-placed');
        }
    }

    updateVisuals(externalBeforeRects = null) {
        if (!this.game || !this.game.gamedatas) return;

        const beforeRects = externalBeforeRects || (
            typeof this.game.captureCardRects === 'function'
                ? this.game.captureCardRects('.buu_card')
                : null
        );

        // 1. Always restore all draft-moved cards back to their start-of-turn positions before replaying draft chronologically
        this.restoreAllDomCards();

        const activeCardIds = new Set();
        if (this.turnDraft.busAction) {
            if (this.turnDraft.busAction.busId) {
                activeCardIds.add(Number(this.turnDraft.busAction.busId));
            }
            if (this.turnDraft.busAction.starId) {
                activeCardIds.add(Number(this.turnDraft.busAction.starId));
            }
        }
        (this.turnDraft.boardWaitingRoom || []).forEach(id => activeCardIds.add(Number(id)));
        (this.turnDraft.boardHand || []).forEach(id => activeCardIds.add(Number(id)));
        (this.turnDraft.corrupterSwaps || []).forEach(swap => {
            activeCardIds.add(Number(swap.handCardId));
            activeCardIds.add(Number(swap.targetCardId));
        });
        (this.turnDraft.drunkardVictims || []).forEach(id => activeCardIds.add(Number(id)));
        if (this.turnDraft.penaltyCardId) activeCardIds.add(Number(this.turnDraft.penaltyCardId));
        (this.turnDraft.refillCardIds || []).forEach(id => activeCardIds.add(Number(id)));

        // Clean up empty draft bus stacks created for hand buses when undone
        document.querySelectorAll('#platform .buu_bus-stack').forEach(stackEl => {
            const busId = Number(stackEl.id.replace('bus-stack-', ''));
            const hasBusCard = Boolean(stackEl.querySelector('.buu_card.buu_bus'));
            const isInitialPlatformBus = (this.game.gamedatas.platform_buses || []).some(b => Number(b.id || b.card_id) === busId);
            if (!hasBusCard && !isInitialPlatformBus && !activeCardIds.has(busId)) {
                stackEl.remove();
            }
        });

        // Apply DOM moves
        if (this.turnDraft.busAction && this.turnDraft.busAction.busId) {
            const busId = Number(this.turnDraft.busAction.busId);
            const busEl = document.getElementById(`card-${busId}`);
            this.saveOriginalPosition(busEl);
            const allBuses = (this.game.gamedatas.hand || [])
                .concat(this.game.gamedatas.platform_buses || [])
                .concat(this.game.gamedatas.garage || [])
                .concat(this.game.gamedatas.departed_buses || []);
            const busCard = allBuses.find(c => Number(c.id || c.card_id) === busId) || {
                id: busId,
                type: 'bus',
                type_arg: this.game.getCardTypeArg(busId)
            };
            this.game.addBusToPlatform(busCard);
            const el = document.getElementById(`card-${busId}`);
            if (el) el.classList.add('buu_draft-placed');

            if (this.turnDraft.busAction.starId) {
                const starId = Number(this.turnDraft.busAction.starId);
                const targetContainerId = `bus-${busId}-inner`;
                this.moveCardDom(starId, targetContainerId);
            }
        }

        const currentBusId = this.turnDraft.busAction ? Number(this.turnDraft.busAction.busId) : null;
        const targetContainerId = currentBusId && document.getElementById(`bus-${currentBusId}-inner`) ? `bus-${currentBusId}-inner` : 'platform';

        const applySwapDom = (swap) => {
            const handEl = document.getElementById(`card-${swap.handCardId}`);
            const targetEl = document.getElementById(`card-${swap.targetCardId}`);
            if (handEl && targetEl) {
                this.saveOriginalPosition(handEl);
                this.saveOriginalPosition(targetEl);
                const targetParent = targetEl.parentElement;
                const handParent = document.getElementById('my-hand-passengers');
                if (targetParent && handParent) {
                    const targetGridCol = targetEl.style.gridColumn || targetEl.dataset.originalGridColumn || '';
                    const targetGridRow = targetEl.style.gridRow || targetEl.dataset.originalGridRow || '';
                    const targetNextSibling = targetEl.nextSibling;
                    const handNextSibling = (handEl.parentElement === handParent) ? handEl.nextSibling : null;

                    // Place handEl at targetEl's exact DOM position (e.g., position 3 inside a bus)
                    if (targetNextSibling && targetNextSibling.parentElement === targetParent) {
                        targetParent.insertBefore(handEl, targetNextSibling);
                    } else {
                        targetParent.appendChild(handEl);
                    }
                    const targetIsGrid = targetParent.id === 'waiting-room';
                    if (this.game && typeof this.game.sanitizeCardStyle === 'function') {
                        this.game.sanitizeCardStyle(handEl, targetIsGrid);
                    }
                    if (targetIsGrid) {
                        handEl.style.gridColumn = targetGridCol;
                        handEl.style.gridRow = targetGridRow;
                    } else {
                        handEl.style.gridColumn = '';
                        handEl.style.gridRow = '';
                    }

                    // Place targetEl into hand at handEl's former slot
                    if (handNextSibling && handNextSibling.parentElement === handParent) {
                        handParent.insertBefore(targetEl, handNextSibling);
                    } else {
                        handParent.appendChild(targetEl);
                    }
                    if (this.game && typeof this.game.sanitizeCardStyle === 'function') {
                        this.game.sanitizeCardStyle(targetEl, false);
                    } else {
                        targetEl.style.gridColumn = '';
                        targetEl.style.gridRow = '';
                    }
                    handEl.classList.remove('buu_draft-placed');
                    targetEl.classList.remove('buu_draft-placed');
                }
            }
        };

        const swaps = this.turnDraft.corrupterSwaps || [];

        (this.turnDraft.boardWaitingRoom || []).forEach((id, idx) => {
            this.moveCardDom(id, targetContainerId);
            // Apply Corrupter swaps that occurred right after this Waiting Room card was boarded
            swaps.filter(s => (s.afterHandCount || 0) === 0 && (s.afterWrCount ?? (this.turnDraft.boardWaitingRoom || []).length) === idx + 1).forEach(applySwapDom);
        });

        // Fallback for any swaps recorded with afterWrCount === 0 and afterHandCount === 0
        swaps.filter(s => (s.afterHandCount || 0) === 0 && s.afterWrCount === 0).forEach(applySwapDom);

        (this.turnDraft.boardHand || []).forEach((id, idx) => {
            const bId = (this.turnDraft.boardHandBusMap && this.turnDraft.boardHandBusMap[id])
                ? Number(this.turnDraft.boardHandBusMap[id])
                : currentBusId;
            const handTargetContainerId = bId && document.getElementById(`bus-${bId}-inner`)
                ? `bus-${bId}-inner`
                : targetContainerId;
            this.moveCardDom(id, handTargetContainerId);
            // Apply Corrupter swaps that occurred right after this hand card was boarded
            swaps.filter(s => s.afterHandCount === idx + 1).forEach(applySwapDom);
        });

        // Apply Penalty Card movement
        if (this.turnDraft.penaltyCardId) {
            const myPlayerId = this.game.getCurrentPlayerId();
            if (myPlayerId) {
                this.moveCardDom(Number(this.turnDraft.penaltyCardId), `unhappies-zone-${myPlayerId}`);
            }
        }

        (this.turnDraft.refillCardIds || []).forEach(id => {
            const el = document.getElementById(`card-${id}`);
            if (el) {
                const isBus = el.classList.contains('buu_bus');
                const targetContainer = isBus ? 'my-hand-buses' : 'my-hand-passengers';
                this.moveCardDom(id, targetContainer);
            }
        });

        // Handle bus departure visualization & Undo reversal in draft (for Corrupter-affected buses, Baby-boarded buses, and active bus)
        const candidateBusIds = [];
        if (this.turnDraft.boardHandBusMap) {
            Object.values(this.turnDraft.boardHandBusMap).forEach(bId => {
                if (bId && !candidateBusIds.includes(Number(bId))) {
                    candidateBusIds.push(Number(bId));
                }
            });
        }
        (this.turnDraft.corrupterSwaps || []).forEach(s => {
            if (s.targetBusId && !candidateBusIds.includes(Number(s.targetBusId))) {
                candidateBusIds.push(Number(s.targetBusId));
            }
        });
        if (currentBusId && !candidateBusIds.includes(currentBusId)) {
            candidateBusIds.push(currentBusId);
        }

        const myPlayerId = this.game.getCurrentPlayerId();
        const departedZone = document.getElementById('departed-buses-zone');
        const passengersZone = myPlayerId ? document.getElementById(`passengers-zone-${myPlayerId}`) : null;
        const unhappiesZone = myPlayerId ? document.getElementById(`unhappies-zone-${myPlayerId}`) : null;
        const drunkardVictimIds = (this.turnDraft.drunkardVictims || []).map(Number);

        // Move already-selected Drunkard victims to unhappies
        drunkardVictimIds.forEach(vId => {
            if (unhappiesZone) this.moveCardDom(vId, `unhappies-zone-${myPlayerId}`);
        });

        const currentlyStalledIds = new Set();
        const currentlyDepartedIds = new Set();
        const corrupterPending = this.game.isCorrupterPending();

        candidateBusIds.forEach(bId => {
            const depInfo = this.game.getBusDepartureInfo(bId);
            const busEl = document.getElementById(`card-${bId}`);
            const stackEl = document.getElementById(`bus-stack-${bId}`);
            const innerEl = document.getElementById(`bus-${bId}-inner`);

            const busVictimsCount = depInfo.otherPassengers.filter(p => drunkardVictimIds.includes(Number(p.id))).length;
            const drunkardDone = !depInfo.hasDrunkard || (busVictimsCount >= depInfo.drunkardVictimsNeeded);

            if (depInfo.departs && !corrupterPending) {
                if (busEl) busEl.classList.remove('buu_stalled-visual');
                if (drunkardDone) {
                    currentlyDepartedIds.add(bId);
                    if (innerEl) {
                        innerEl.classList.remove('buu_expanded', 'buu_drunkard-selecting');
                    }
                    if (stackEl) {
                        stackEl.style.zIndex = '';
                    }

                    // Departure is FULLY resolved!
                    // 1. Move bus to Departed zone
                    if (busEl && departedZone) {
                        this.moveCardDom(bId, 'departed-buses-zone');
                        busEl.classList.add('buu_draft-departed');
                    }

                    // 2. Hide stack on platform so no empty ghost container remains
                    if (stackEl) {
                        stackEl.style.display = 'none';
                    }

                    // 3. Move all remaining passengers of this bus to passengers-zone or unhappies-zone
                    let unpairedLoverIds = new Set();
                    if (depInfo.hasGeneral) {
                        const loversByColor = {};
                        depInfo.passengers.forEach(p => {
                            if (Number(p.type_arg) % 10 === 2) {
                                const color = Math.floor(Number(p.type_arg) / 10);
                                if (!loversByColor[color]) loversByColor[color] = [];
                                loversByColor[color].push(Number(p.id));
                            }
                        });
                        Object.values(loversByColor).forEach(ids => {
                            if (ids.length % 2 !== 0) {
                                unpairedLoverIds.add(ids[0]);
                            }
                        });
                    }

                    const departedPassengerIds = [];
                    depInfo.passengers.forEach(p => {
                        const pId = Number(p.id);
                        if (drunkardVictimIds.includes(pId)) {
                            return; // Already moved to unhappies
                        }
                        if (unpairedLoverIds.has(pId)) {
                            if (unhappiesZone) this.moveCardDom(pId, `unhappies-zone-${myPlayerId}`);
                        } else {
                            departedPassengerIds.push(pId);
                            if (passengersZone) this.moveCardDom(pId, `passengers-zone-${myPlayerId}`);
                        }
                    });

                    if (!this.departedNotifiedBuses.has(bId)) {
                        this.departedNotifiedBuses.add(bId);
                        if (typeof this.game.showBusDepartedPopup === 'function') {
                            this.game.showBusDepartedPopup(bId, departedPassengerIds);
                        }
                    }
                } else {
                    // Drunkard victims are currently being selected on this bus!
                    if (stackEl) {
                        stackEl.style.display = '';
                        stackEl.style.zIndex = '5000';
                    }
                    if (innerEl) {
                        innerEl.classList.add('buu_expanded', 'buu_drunkard-selecting');
                    }
                    if (busEl) {
                        busEl.classList.add('buu_draft-departed');
                    }
                }
            } else {
                if (busEl) {
                    busEl.classList.remove('buu_draft-departed');
                    if (depInfo.isStalled && !corrupterPending) {
                        busEl.classList.add('buu_stalled-visual');
                        currentlyStalledIds.add(bId);
                        if (!this.stalledNotifiedBuses.has(bId)) {
                            this.stalledNotifiedBuses.add(bId);
                            const busColorId = Math.floor(this.game.getCardTypeArg(bId) / 10);
                            const colorName = this.game.getColorName(busColorId) || '';
                            if (this.game.bga?.gameui?.showMessage) {
                                const msg = colorName
                                    ? _('${color} Bus stalled! (Unpaired Lover)').replace('${color}', colorName)
                                    : _('Bus stalled! (Unpaired Lover)');
                                this.game.bga.gameui.showMessage(msg, 'info');
                            }
                        }
                    } else {
                        busEl.classList.remove('buu_stalled-visual');
                    }
                }
            }
        });

        Array.from(this.stalledNotifiedBuses).forEach(bId => {
            if (!currentlyStalledIds.has(bId)) {
                this.stalledNotifiedBuses.delete(bId);
            }
        });

        Array.from(this.departedNotifiedBuses).forEach(bId => {
            if (!currentlyDepartedIds.has(bId)) {
                this.departedNotifiedBuses.delete(bId);
            }
        });

        if (typeof this.game.updateStalledLoversVisuals === 'function') {
            this.game.updateStalledLoversVisuals();
        }

        this.game.updatePlayerCounts();
        this.game.refreshTurnSelectability();

        if (beforeRects && typeof this.game.animateFlipElements === 'function') {
            this.game.animateFlipElements(beforeRects, 280);
        }
    }
}
