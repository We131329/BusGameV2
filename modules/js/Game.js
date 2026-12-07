/**
 *------
 * BGA framework: Gregory Isabelli & Emmanuel Colin & BoardGameArena
 * BUUUUUUUUS implementation : © Erickbond <perickpor@hotmail.com>
 *
 * This code has been produced on the BGA studio platform for use on http://boardgamearena.com.
 * See http://en.boardgamearena.com/#!doc/Studio for more information.
 * -----
 * 
 * In this file, you are describing the logic of your user interface, in Javascript language.
 *
 */


import { TurnDraftManager } from './TurnDraftManager.js';
import { ActiveBus } from './States/ActiveBus.js';
import { WaitingRoom } from './States/WaitingRoom.js';
import { TravelersHand } from './States/TravelersHand.js';
import { Penalty } from './States/Penalty.js';
import { CorrupterSwap } from './States/CorrupterSwap.js';
import { DrunkardChoice } from './States/DrunkardChoice.js';
import { RefillHand } from './States/RefillHand.js';

const BgaAnimations = await globalThis.importEsmLib('bga-animations', '1.x');

export class Game {
    constructor(bga) {
        this.bga = bga;
        this.draftManager = new TurnDraftManager(this);

        // Declare the State classes
        this.activeBus = new ActiveBus(this, bga);
        this.bga.states.register('ActiveBus', this.activeBus);

        this.waitingRoom = new WaitingRoom(this, bga);
        this.bga.states.register('WaitingRoom', this.waitingRoom);

        this.travelersHand = new TravelersHand(this, bga);
        this.bga.states.register('TravelersHand', this.travelersHand);

        this.penalty = new Penalty(this, bga);
        this.bga.states.register('Penalty', this.penalty);

        this.refillHand = new RefillHand(this, bga);
        this.bga.states.register('RefillHand', this.refillHand);

        this.drunkardChoice = new DrunkardChoice(this, bga);
        this.bga.states.register('DrunkardChoice', this.drunkardChoice);

        this.corrupterSwap = new CorrupterSwap(this, bga);
        this.bga.states.register('CorrupterSwap', this.corrupterSwap);
    }

    getCurrentPlayerId() {
        if (this.bga.players && typeof this.bga.players.getCurrentPlayerId === 'function') {
            return this.bga.players.getCurrentPlayerId();
        }
        if (this.bga.players && typeof this.bga.players.getActivePlayerId === 'function') {
            return this.bga.players.getActivePlayerId();
        }
        return this.bga.player_id || (this.gamedatas ? this.gamedatas.current_player_id : null);
    }

    clearDraftDataset(el) {
        if (!el) return;
        delete el.dataset.originalParent;
        delete el.dataset.originalIndex;
        delete el.dataset.originalGridColumn;
        delete el.dataset.originalGridRow;
        el.classList.remove('buu_draft-placed', 'buu_draft-selected', 'buu_draft-departed');
    }

    sanitizeCardStyle(el, keepGrid = false) {
        if (!el) return;
        el.style.position = '';
        el.style.left = '';
        el.style.top = '';
        el.style.right = '';
        el.style.bottom = '';
        el.style.width = '';
        el.style.height = '';
        el.style.margin = '';
        el.style.transform = '';
        el.style.zIndex = '';
        el.style.opacity = '';
        el.style.visibility = '';
        el.style.pointerEvents = '';
        if (!keepGrid) {
            el.style.gridColumn = '';
            el.style.gridRow = '';
        }
    }

    updatePlayerHandCounts(playerId, handCounts) {
        if (!playerId || !handCounts) return;
        const pId = String(playerId);
        const passVal = handCounts.passengers !== undefined ? Number(handCounts.passengers) : null;
        const busVal = handCounts.buses !== undefined ? Number(handCounts.buses) : null;

        if (passVal !== null) {
            const handPassCounter = document.getElementById(`hand-passengers-counter-${pId}`);
            if (handPassCounter) handPassCounter.textContent = String(passVal);
            if (this.gamedatas?.players?.[pId]) {
                this.gamedatas.players[pId].hand_passengers_count = passVal;
            }
        }
        if (busVal !== null) {
            const handBusCounter = document.getElementById(`hand-buses-counter-${pId}`);
            if (handBusCounter) handBusCounter.textContent = String(busVal);
            if (this.gamedatas?.players?.[pId]) {
                this.gamedatas.players[pId].hand_buses_count = busVal;
            }
        }
    }

    updateAllPlayersHandCounts(allHandCounts) {
        if (!allHandCounts) return;
        Object.entries(allHandCounts).forEach(([pId, counts]) => {
            this.updatePlayerHandCounts(pId, counts);
        });
    }

    updatePlayerCounts() {
        if (!this.gamedatas || !this.gamedatas.players) return;
        const myId = String(this.getCurrentPlayerId() || '');
        Object.keys(this.gamedatas.players).forEach(pId => {
            const passengersZone = document.getElementById(`passengers-zone-${pId}`);
            const unhappiesZone = document.getElementById(`unhappies-zone-${pId}`);
            const passCounter = document.getElementById(`passengers-counter-${pId}`);
            const unhappyCounter = document.getElementById(`unhappy-counter-${pId}`);

            if (passCounter && passengersZone) {
                passCounter.textContent = String(passengersZone.querySelectorAll('.buu_card').length);
            }
            if (unhappyCounter && unhappiesZone) {
                unhappyCounter.textContent = String(unhappiesZone.querySelectorAll('.buu_card').length);
            }

            if (myId && String(pId) === myId) {
                const handPassZone = document.getElementById('my-hand-passengers');
                const handBusZone = document.getElementById('my-hand-buses');
                if (handPassZone && handBusZone) {
                    this.updatePlayerHandCounts(pId, {
                        passengers: handPassZone.querySelectorAll('.buu_card.buu_passenger').length,
                        buses: handBusZone.querySelectorAll('.buu_card.buu_bus').length,
                    });
                }
            }
        });
    }

    getAllBoardedPassengerIds() {
        const ids = [
            ...(this.draftManager?.turnDraft?.boardWaitingRoom || []).map(Number),
            ...(this.draftManager?.turnDraft?.boardHand || []).map(Number)
        ];
        if (this.draftManager?.turnDraft?.busAction?.type === 'use_star' && this.draftManager?.turnDraft?.busAction?.starId) {
            ids.push(Number(this.draftManager.turnDraft.busAction.starId));
        }
        return ids;
    }

    getBusOccupancy(busId) {
        const busIdNum = Number(busId);
        let busCapacity = 0;
        const busEl = document.getElementById(`card-${busIdNum}`);
        if (busEl) {
            const attr = busEl.getAttribute('data-type-arg') || busEl.dataset.typeArg;
            if (attr) busCapacity = parseInt(attr, 10) % 10;
        }
        if (!busCapacity) {
            const allCards = [
                ...(this.gamedatas?.hand || []),
                ...(this.gamedatas?.platform_buses || []),
                ...(this.gamedatas?.garage || []),
                ...(this.gamedatas?.departed_buses || [])
            ];
            const busCard = allCards.find(c => Number(c.id || c.card_id) === busIdNum);
            if (busCard) {
                const busTypeArg = Number(busCard.type_arg || busCard.card_type_arg || 0);
                busCapacity = busTypeArg % 10;
            }
        }

        const passengers = this.getPassengersInBus(busIdNum);
        let currentOccupancy = 0;
        passengers.forEach(p => {
            const ability = this.getCardTypeArg(p.id) % 10;
            const cap = (this.gamedatas?.passenger_types && this.gamedatas?.passenger_types[ability]) ? this.gamedatas.passenger_types[ability].capacity : 1;
            currentOccupancy += cap;
        });

        return { 
            occupancy: currentOccupancy, 
            capacity: busCapacity, 
            isFull: busCapacity > 0 && currentOccupancy >= busCapacity,
            valueOf() { return this.occupancy; }
        };
    }

    getPassengersInBus(busId) {
        const busIdNum = Number(busId);
        const activeBusId = Number(this.draftManager?.turnDraft?.busAction?.busId || 0);
        const list = [];
        const seenIds = new Set();

        const addPassengerById = (id) => {
            const idNum = Number(id);
            if (!idNum || seenIds.has(idNum)) return;
            seenIds.add(idNum);
            const typeArg = this.getCardTypeArg(idNum);
            list.push({
                id: idNum,
                type: 'passenger',
                type_arg: typeArg,
                card_type_arg: typeArg
            });
        };

        // 1. Initial platform passengers from gamedatas for this bus
        (this.gamedatas?.platform_passengers || []).forEach(p => {
            if (Number(p.location_arg || p.card_location_arg) === busIdNum) {
                addPassengerById(p.id || p.card_id);
            }
        });

        // 2. Also include any card that started this turn in #bus-X-inner in DOM (in case gamedatas wasn't refreshed)
        document.querySelectorAll('.buu_card.buu_passenger').forEach(el => {
            const origParent = el.dataset.originalParent || (el.parentElement ? el.parentElement.id : '');
            if (origParent === `bus-${busIdNum}-inner`) {
                addPassengerById(el.dataset.id || el.id.replace('card-', ''));
            }
        });

        // 3. Replay Draft boarded cards and Corrupter swaps in exact chronological order
        if (busIdNum === activeBusId && this.draftManager?.turnDraft?.busAction?.type === 'use_star' && this.draftManager?.turnDraft?.busAction?.starId) {
            addPassengerById(Number(this.draftManager.turnDraft.busAction.starId));
        }

        const swaps = this.draftManager?.turnDraft?.corrupterSwaps || [];
        const applySwapToList = (swap) => {
            const handId = Number(swap.handCardId);
            const targetId = Number(swap.targetCardId);
            const targetIdx = list.findIndex(p => Number(p.id) === targetId);
            if (targetIdx !== -1 || Number(swap.targetBusId) === busIdNum) {
                if (targetIdx !== -1) {
                    list.splice(targetIdx, 1);
                }
                seenIds.delete(targetId);
                if (handId && !seenIds.has(handId)) {
                    seenIds.add(handId);
                    const typeArg = this.getCardTypeArg(handId);
                    list.push({
                        id: handId,
                        type: 'passenger',
                        type_arg: typeArg,
                        card_type_arg: typeArg
                    });
                }
            }
        };

        const wrList = (this.draftManager?.turnDraft?.boardWaitingRoom || []).map(Number);
        wrList.forEach((cId, idx) => {
            if (busIdNum === activeBusId) {
                addPassengerById(cId);
            }
            swaps.filter(s => (s.afterHandCount || 0) === 0 && (s.afterWrCount ?? wrList.length) === idx + 1).forEach(applySwapToList);
        });

        swaps.filter(s => (s.afterHandCount || 0) === 0 && s.afterWrCount === 0).forEach(applySwapToList);

        const handBusMap = this.draftManager?.turnDraft?.boardHandBusMap || {};
        (this.draftManager?.turnDraft?.boardHand || []).forEach((cId, idx) => {
            const targetBusId = Number(handBusMap[cId] || activeBusId);
            if (targetBusId === busIdNum) {
                addPassengerById(cId);
            }
            swaps.filter(s => s.afterHandCount === idx + 1).forEach(applySwapToList);
        });

        return list;
    }

    getPendingDrunkardBusInfo() {
        if (!this.draftManager?.turnDraft?.busAction?.busId) return null;
        if (this.isCorrupterPending()) return null;
        const activeBusId = Number(this.draftManager.turnDraft.busAction.busId);
        const candidateBusIds = [];
        if (this.draftManager.turnDraft.boardHandBusMap) {
            Object.values(this.draftManager.turnDraft.boardHandBusMap).forEach(bId => {
                if (bId && !candidateBusIds.includes(Number(bId))) {
                    candidateBusIds.push(Number(bId));
                }
            });
        }
        (this.draftManager.turnDraft.corrupterSwaps || []).forEach(s => {
            if (s.targetBusId && !candidateBusIds.includes(Number(s.targetBusId))) {
                candidateBusIds.push(Number(s.targetBusId));
            }
        });
        if (activeBusId && !candidateBusIds.includes(activeBusId)) {
            candidateBusIds.push(activeBusId);
        }

        const selectedVictimIds = (this.draftManager.turnDraft.drunkardVictims || []).map(Number);
        for (const bId of candidateBusIds) {
            const depInfo = this.getBusDepartureInfo(bId);
            if (depInfo.departs && depInfo.hasDrunkard) {
                const busVictimsCount = depInfo.otherPassengers.filter(p => selectedVictimIds.includes(Number(p.id))).length;
                if (busVictimsCount < depInfo.drunkardVictimsNeeded) {
                    return { busId: bId, depInfo, busVictimsCount };
                }
            }
        }
        return null;
    }

    getBusDepartureInfo(busId) {
        const busIdNum = Number(busId);
        const { occupancy, capacity, isFull } = this.getBusOccupancy(busIdNum);
        const passengers = this.getPassengersInBus(busIdNum);
        
        const hasGeneral = passengers.some(p => (this.getCardTypeArg(p.id) % 10) === 3);
        const loverCount = passengers.filter(p => (this.getCardTypeArg(p.id) % 10) === 2).length;
        const isStalled = !hasGeneral && isFull && (loverCount % 2 !== 0);
        const departs = !isStalled && (isFull || hasGeneral);
        
        const hasDrunkard = passengers.some(p => (this.getCardTypeArg(p.id) % 10) === 5);
        const otherPassengers = passengers;
        const drunkardVictimsNeeded = (departs && hasDrunkard) ? Math.min(2, otherPassengers.length) : 0;
        
        return {
            occupancy,
            capacity,
            isFull,
            passengers,
            hasGeneral,
            isStalled,
            departs,
            hasDrunkard,
            otherPassengers,
            drunkardVictimsNeeded
        };
    }

    getPlatformBusIds() {
        const domBusIds = Array.from(document.querySelectorAll('#platform .buu_card.buu_bus'))
            .map(el => Number(el.dataset.id))
            .filter(Boolean);
        if (domBusIds.length > 0) {
            return domBusIds;
        }
        const ids = (this.gamedatas?.platform_buses || []).map(b => Number(b.id || b.card_id));
        const activeBusId = Number(this.draftManager?.turnDraft?.busAction?.busId || 0);
        if (activeBusId && !ids.includes(activeBusId)) {
            ids.push(activeBusId);
        }
        return ids;
    }

    getEligibleBusesForHandCard(cardId) {
        if (!this.draftManager?.turnDraft?.busAction?.busId) return [];
        const cId = Number(cardId);
        const allBoardedIds = this.getAllBoardedPassengerIds();
        const refillIds = (this.draftManager?.turnDraft?.refillCardIds || []).map(Number);
        if (allBoardedIds.includes(cId) || refillIds.includes(cId)) return [];

        const cTypeArg = this.getCardTypeArg(cId);
        if (!cTypeArg) return [];
        const cardColor = Math.floor(cTypeArg / 10);
        const ability = cTypeArg % 10;
        const cap = (this.gamedatas?.passenger_types && this.gamedatas.passenger_types[ability])
            ? this.gamedatas.passenger_types[ability].capacity
            : 1;

        const activeBusId = Number(this.draftManager.turnDraft.busAction.busId);

        // Baby (ability 8) can board ANY bus of its color on the platform during your turn
        if (ability === 8) {
            const platformBusIds = this.getPlatformBusIds();
            return platformBusIds.filter(bId => {
                const bDepInfo = this.getBusDepartureInfo(bId);
                if (bDepInfo.departs || bDepInfo.isStalled) return false;
                const bTypeArg = this.getCardTypeArg(bId);
                const bColor = Math.floor(bTypeArg / 10);
                return bColor === cardColor && (bDepInfo.occupancy + cap <= bDepInfo.capacity);
            });
        }

        // All other passengers can only board the active bus
        const depInfo = this.getBusDepartureInfo(activeBusId);
        if (depInfo.departs || depInfo.isStalled) return [];
        const busTypeArg = this.getCardTypeArg(activeBusId);
        const busColor = Math.floor(busTypeArg / 10);
        const busCapacity = busTypeArg % 10;
        if ((cardColor === busColor || ability === 6) && (depInfo.occupancy + cap <= busCapacity)) {
            return [activeBusId];
        }
        return [];
    }

    hasEligibleHandPassengers() {
        if (!this.draftManager?.turnDraft?.busAction || !this.draftManager?.turnDraft?.busAction?.busId) return false;
        const refillIds = (this.draftManager?.turnDraft?.refillCardIds || []).map(Number);
        if (refillIds.length > 0) return false;

        const domHandEls = Array.from(document.querySelectorAll('#my-hand-passengers .buu_card'));
        if (domHandEls.length > 0) {
            return domHandEls.some(el => this.getEligibleBusesForHandCard(Number(el.dataset.id)).length > 0);
        }

        const handPassengers = (this.gamedatas.hand || []).filter(c => c.type === 'passenger');
        return handPassengers.some(card => this.getEligibleBusesForHandCard(Number(card.id)).length > 0);
    }

    canBusAcceptAnyBoarding(busId) {
        const bId = Number(busId);
        if (!bId || this.isBusStalled(bId)) return false;

        const busTypeArg = this.getCardTypeArg(bId);
        if (!busTypeArg) return false;
        const busColor = Math.floor(busTypeArg / 10);
        const busCapacity = busTypeArg % 10;

        let currentOccupancy = 0;
        document.querySelectorAll('.buu_card.buu_passenger').forEach(el => {
            const origParent = el.dataset.originalParent || (el.parentElement ? el.parentElement.id : '');
            if (origParent === `bus-${bId}-inner`) {
                const ability = this.getCardTypeArg(el.dataset.id) % 10;
                const cap = (this.gamedatas?.passenger_types && this.gamedatas.passenger_types[ability])
                    ? this.gamedatas.passenger_types[ability].capacity
                    : 1;
                currentOccupancy += cap;
            }
        });

        const canPassengerBoard = (typeArg) => {
            const cColor = Math.floor(typeArg / 10);
            const ability = typeArg % 10;
            const cap = (this.gamedatas?.passenger_types && this.gamedatas.passenger_types[ability])
                ? this.gamedatas.passenger_types[ability].capacity
                : 1;
            if (cColor !== busColor && ability !== 6) return false;
            if (ability !== 3 && (currentOccupancy + cap > busCapacity)) return false;
            return true;
        };

        // Check front of each column in Waiting Room
        for (let col = 1; col <= 2; col++) {
            let frontEl = null;
            let frontRow = 0;
            document.querySelectorAll('#waiting-room .buu_card.buu_passenger').forEach(el => {
                const elCol = parseInt(el.style.gridColumn || el.dataset.originalGridColumn || '0', 10);
                const elRow = parseInt(el.style.gridRow || el.dataset.originalGridRow || '0', 10);
                if (elCol === col && elRow > frontRow) {
                    frontRow = elRow;
                    frontEl = el;
                }
            });
            if (frontEl && canPassengerBoard(this.getCardTypeArg(frontEl.dataset.id))) {
                return true;
            }
        }

        // Check hand passengers for this bus
        const handPassengers = Array.from(document.querySelectorAll('#my-hand-passengers .buu_card.buu_passenger'));
        if (handPassengers.some(el => canPassengerBoard(this.getCardTypeArg(el.dataset.id)))) {
            return true;
        }

        // Also check if a Baby in hand can board ANY non-stalled bus currently on the platform when this bus is selected
        const babiesInHand = handPassengers.filter(el => (this.getCardTypeArg(el.dataset.id) % 10) === 8);
        if (babiesInHand.length > 0) {
            const platformBusIds = this.getPlatformBusIds();
            if (!platformBusIds.includes(bId)) platformBusIds.push(bId);
            for (const babyEl of babiesInHand) {
                const babyColor = Math.floor(this.getCardTypeArg(babyEl.dataset.id) / 10);
                for (const pBusId of platformBusIds) {
                    if (this.isBusStalled(pBusId)) continue;
                    const pBusTypeArg = this.getCardTypeArg(pBusId);
                    const pBusColor = Math.floor(pBusTypeArg / 10);
                    const pBusCap = pBusTypeArg % 10;
                    const { occupancy } = this.getBusOccupancy(pBusId);
                    if (babyColor === pBusColor && (occupancy + 1 <= pBusCap)) {
                        return true;
                    }
                }
            }
        }

        return false;
    }

    canSkipHandBoarding() {
        if (!this.draftManager?.turnDraft?.busAction || this.draftManager?.turnDraft?.handSkipped) return false;
        if (this.isCorrupterPending()) return false;
        if (this.getPendingDrunkardBusInfo()) return false;
        
        const busId = Number(this.draftManager.turnDraft.busAction.busId);
        const depInfo = this.getBusDepartureInfo(busId);
        if (!depInfo.departs && !depInfo.isStalled) {
            const eligibleWrIds = this.getEligibleWaitingRoomPassengerIds(busId);
            if (eligibleWrIds.length > 0) return false;
        }

        // If cannotPass is active and no passenger has boarded yet (and no Star was used), the player MUST board at least 1 passenger from hand!
        const cannotPass = Boolean(this.activeBus?.args?.cannotPass);
        const isStar = this.draftManager.turnDraft.busAction.type === 'use_star';
        const boardedCount = (this.draftManager.turnDraft.boardWaitingRoom || []).length + (this.draftManager.turnDraft.boardHand || []).length;
        if (cannotPass && !isStar && boardedCount === 0) {
            return false;
        }

        return this.hasEligibleHandPassengers();
    }

    getBoardedCorruptersCount() {
        const allBoardedIds = this.getAllBoardedPassengerIds();
        let count = 0;
        allBoardedIds.forEach(id => {
            const typeArg = this.getCardTypeArg(id);
            if (typeArg % 10 === 7) {
                count++;
            }
        });
        return count;
    }

    isCorrupterPending() {
        if (!this.draftManager?.turnDraft?.busAction) return false;
        const count = this.getBoardedCorruptersCount();
        const swapsDone = (this.draftManager.turnDraft.corrupterSwaps || []).length;
        const skippedCount = Number(this.draftManager.turnDraft.corrupterSkippedCount || (this.draftManager.turnDraft.corrupterSkipped ? 1 : 0));
        return count > (swapsDone + skippedCount);
    }

    getActiveCorrupterId() {
        const allBoardedIds = this.getAllBoardedPassengerIds();
        const corrupterIds = allBoardedIds.filter(id => (this.getCardTypeArg(id) % 10) === 7);
        const swapsDone = (this.draftManager?.turnDraft?.corrupterSwaps || []).length;
        const skippedCount = Number(this.draftManager?.turnDraft?.corrupterSkippedCount || (this.draftManager?.turnDraft?.corrupterSkipped ? 1 : 0));
        const idx = swapsDone + skippedCount;
        return corrupterIds[idx] !== undefined ? Number(corrupterIds[idx]) : null;
    }

    canSkipCorrupter() {
        return this.isCorrupterPending();
    }

    getEligiblePenaltyHandIds() {
        const refillIds = (this.draftManager?.turnDraft?.refillCardIds || []).map(Number);
        const handPassengers = Array.from(document.querySelectorAll('#my-hand-passengers .buu_card.buu_passenger'))
            .filter(el => !refillIds.includes(Number(el.dataset.id)));
        if (handPassengers.length === 0) return [];

        const nonLovers = handPassengers.filter(el => (this.getCardTypeArg(el.dataset.id) % 10) !== 2);
        const eligibleEls = nonLovers.length > 0 ? nonLovers : handPassengers;
        return eligibleEls.map(el => Number(el.dataset.id));
    }

    isPenaltyRequired() {
        if (!this.draftManager?.turnDraft?.busAction || !this.draftManager?.turnDraft?.busAction?.busId) return false;
        const isStar = this.draftManager.turnDraft.busAction.type === 'use_star';
        if (isStar) return false;

        const boardWR = this.draftManager.turnDraft.boardWaitingRoom || [];
        const boardHand = this.draftManager.turnDraft.boardHand || [];
        if (boardWR.length > 0 || boardHand.length > 0) return false;

        const busId = Number(this.draftManager.turnDraft.busAction.busId);
        const eligibleWrIds = this.getEligibleWaitingRoomPassengerIds(busId);
        if (eligibleWrIds.length > 0) return false;

        const handSkipped = Boolean(this.draftManager.turnDraft.handSkipped);
        const hasHand = this.hasEligibleHandPassengers();
        if (!handSkipped && hasHand) return false;

        return this.getEligiblePenaltyHandIds().length > 0;
    }

    getFrontWaitingRoomRefillIds() {
        const refillIds = (this.draftManager?.turnDraft?.refillCardIds || []).map(Number);
        const allBoardedIds = this.getAllBoardedPassengerIds();
        const frontIds = [];

        for (let col = 1; col <= 2; col++) {
            let frontEl = null;
            let maxRow = 0;

            document.querySelectorAll('#waiting-room .buu_card.buu_passenger').forEach(el => {
                const id = Number(el.dataset.id);
                if (refillIds.includes(id) || allBoardedIds.includes(id)) return;
                const elCol = parseInt(el.style.gridColumn || el.dataset.originalGridColumn || '0', 10);
                const elRow = parseInt(el.style.gridRow || el.dataset.originalGridRow || '0', 10);
                if (elCol === col && elRow > maxRow) {
                    maxRow = elRow;
                    frontEl = el;
                }
            });

            if (frontEl) {
                frontIds.push(Number(frontEl.dataset.id));
            }
        }
        return frontIds;
    }

    getBottomGarageBusId() {
        const refillIds = (this.draftManager?.turnDraft?.refillCardIds || []).map(Number);
        const garageEls = Array.from(document.querySelectorAll('#garage .buu_card.buu_bus'))
            .filter(el => !refillIds.includes(Number(el.dataset.id)));
        if (garageEls.length === 0) return null;

        let bottomEl = garageEls[0];
        let maxRow = parseInt(bottomEl.style.gridRow || bottomEl.dataset.originalGridRow || '0', 10);

        garageEls.forEach((el, idx) => {
            const row = parseInt(el.style.gridRow || el.dataset.originalGridRow || String(idx + 1), 10);
            if (row >= maxRow) {
                maxRow = row;
                bottomEl = el;
            }
        });

        return Number(bottomEl.dataset.id);
    }

    getEligibleWaitingRoomPassengerIds(busId) {
        if (
            (this.draftManager?.turnDraft?.boardHand || []).length > 0 ||
            this.draftManager?.turnDraft?.handSkipped ||
            this.draftManager?.turnDraft?.penaltyCardId ||
            (this.draftManager?.turnDraft?.refillCardIds || []).length > 0
        ) {
            return [];
        }

        const busEl = document.getElementById(`card-${busId}`);
        let busColor = 0;
        let busCapacity = 0;
        if (busEl) {
            const bTypeArg = parseInt(busEl.dataset.typeArg || '0', 10);
            busColor = Math.floor(bTypeArg / 10);
            busCapacity = bTypeArg % 10;
        } else {
            const allCards = [
                ...(this.gamedatas?.hand || []),
                ...(this.gamedatas?.platform_buses || []),
                ...(this.gamedatas?.garage || []),
                ...(this.gamedatas?.departed_buses || [])
            ];
            const busCard = allCards.find(c => Number(c.id || c.card_id) === Number(busId));
            if (!busCard) return [];
            const busTypeArg = Number(busCard.type_arg || busCard.card_type_arg || 0);
            busColor = Math.floor(busTypeArg / 10);
            busCapacity = busTypeArg % 10;
        }

        const { occupancy } = this.getBusOccupancy(busId);
        const allBoardedIds = this.getAllBoardedPassengerIds();
        const eligibleIds = [];

        // Check front card of column 1 and column 2 from live DOM in #waiting-room
        for (let col = 1; col <= 2; col++) {
            let frontCardEl = null;
            let frontRow = 0;

            document.querySelectorAll('#waiting-room .buu_card').forEach(el => {
                const elCol = parseInt(el.style.gridColumn || '0', 10);
                const elRow = parseInt(el.style.gridRow || '0', 10);
                if (elCol === col && elRow > frontRow) {
                    frontRow = elRow;
                    frontCardEl = el;
                }
            });

            if (frontCardEl) {
                const cardId = Number(frontCardEl.dataset.id);
                if (!allBoardedIds.includes(cardId)) {
                    const typeArg = parseInt(frontCardEl.dataset.typeArg || '0', 10);
                    const cardColor = Math.floor(typeArg / 10);
                    const ability = typeArg % 10;
                    const cap = (this.gamedatas?.passenger_types && this.gamedatas?.passenger_types[ability])
                        ? this.gamedatas.passenger_types[ability].capacity
                        : 1;

                    if ((cardColor === busColor || ability === 6) && (occupancy + cap <= busCapacity)) {
                        eligibleIds.push(cardId);
                    }
                }
            } else {
                // Fallback to gamedatas if DOM gridColumn not set
                let frontCard = null;
                for (let row = 4; row >= 1; row--) {
                    const pos = col * 10 + row;
                    const card = (this.gamedatas?.waiting_room || []).find(c => Number(c.location_arg) === pos);
                    if (card) {
                        frontCard = card;
                        break;
                    }
                }
                if (frontCard && !allBoardedIds.includes(Number(frontCard.id))) {
                    const cardColor = Math.floor(Number(frontCard.type_arg) / 10);
                    const ability = Number(frontCard.type_arg) % 10;
                    const cap = (this.gamedatas?.passenger_types && this.gamedatas?.passenger_types[ability]) ? this.gamedatas.passenger_types[ability].capacity : 1;
                    if ((cardColor === busColor || ability === 6) && (occupancy + cap <= busCapacity)) {
                        eligibleIds.push(Number(frontCard.id));
                    }
                }
            }
        }

        // Baby Rule: If any playable passenger in the Waiting Room is a Baby (ability 8), it MUST board first!
        const babyIds = eligibleIds.filter(id => (this.getCardTypeArg(id) % 10) === 8);
        if (babyIds.length > 0) {
            return babyIds;
        }
        return eligibleIds;
    }

    refreshTurnSelectability() {
        if (!this.gamedatas) return;

        const isActive = (this.bga.players && typeof this.bga.players.isCurrentPlayerActive === 'function')
            ? this.bga.players.isCurrentPlayerActive()
            : (typeof this.bga.isCurrentPlayerActive === 'function' ? this.bga.isCurrentPlayerActive() : true);
        if (!isActive) return;

        // Reset selectability of all cards
        document.querySelectorAll('.buu_card').forEach(el => {
            el.classList.remove('buu_selectable', 'buu_unselectable-visual', 'buu_selected', 'buu_drunkard-candidate');
            if (!el.dataset.originalParent) {
                el.classList.remove('buu_draft-placed');
            }
        });
        document.querySelectorAll('.buu_corrupter-expanded').forEach(innerEl => {
            innerEl.classList.remove('buu_expanded', 'buu_corrupter-expanded');
            if (innerEl.parentElement) innerEl.parentElement.style.zIndex = '';
        });

        // 1. Initial Bus Selection Phase
        if (!this.draftManager.turnDraft.busAction || !this.draftManager.turnDraft.busAction.busId) {
            if (this.activeBus?.args?.canTriggerEnd && !this.activeBus?.args?.canBoard) {
                this.bga.statusBar.setTitle(_('${you} cannot board any passenger! Click End Round / Skip Turn'));
                return;
            }
            const cannotPass = Boolean(this.activeBus?.args?.cannotPass);
            this.bga.statusBar.setTitle(_('${you} must select a bus from your hand or the platform'));
            document.querySelectorAll('#my-hand-buses .buu_card.buu_bus').forEach(el => {
                const bId = Number(el.dataset.id);
                if (!cannotPass || this.canBusAcceptAnyBoarding(bId)) {
                    el.classList.add('buu_selectable');
                } else {
                    el.classList.add('buu_unselectable-visual');
                }
            });
            document.querySelectorAll('#my-hand-passengers .buu_card.buu_passenger').forEach(el => {
                if ((this.getCardTypeArg(el.dataset.id) % 10) === 4) {
                    el.classList.add('buu_selectable');
                } else {
                    el.classList.add('buu_unselectable-visual');
                }
            });
            document.querySelectorAll('#platform .buu_card.buu_bus').forEach(el => {
                const bId = Number(el.dataset.id);
                if (!this.isBusStalled(bId) && (!cannotPass || this.canBusAcceptAnyBoarding(bId))) {
                    el.classList.add('buu_selectable');
                } else {
                    el.classList.add('buu_unselectable-visual');
                }
            });
            return;
        }

        // 2. Bus is selected in draft
        const busId = Number(this.draftManager.turnDraft.busAction.busId);
        const depInfo = this.getBusDepartureInfo(busId);
        const allBoardedIds = this.getAllBoardedPassengerIds();

        // 3. Corrupter Ability Phase (executes immediately when a Corrupter boards, even between Waiting Room passengers)
        if (this.isCorrupterPending()) {
            if (!this.draftManager.corrupterHandId) {
                this.bga.statusBar.setTitle(_('${you}: Corrupter ability! Select a passenger from your hand to swap (or click Skip Corrupter)'));
                document.querySelectorAll('#my-hand-passengers .buu_card').forEach(el => {
                    el.classList.add('buu_selectable');
                });
                return;
            } else {
                this.bga.statusBar.setTitle(_('${you}: Select a target passenger from Waiting Room or a matching Bus to swap with'));
                const handCardId = Number(this.draftManager.corrupterHandId);
                const handCardTypeArg = this.getCardTypeArg(handCardId);
                const handCardColor = Math.floor(handCardTypeArg / 10);
                const handCardAbility = handCardTypeArg % 10;

                // Keep hand passengers selectable so player can change selection
                document.querySelectorAll('#my-hand-passengers .buu_card').forEach(el => {
                    el.classList.add('buu_selectable');
                    if (Number(el.dataset.id) === handCardId) {
                        el.classList.add('buu_selected');
                    }
                });

                // Waiting Room passengers (any color)
                document.querySelectorAll('#waiting-room .buu_card').forEach(el => {
                    el.classList.add('buu_selectable');
                });

                // Passengers inside buses on Platform (must match bus color or be Backpacker, excluding active Corrupter itself)
                const activeCorrupterId = this.getActiveCorrupterId();
                document.querySelectorAll('#platform .buu_bus-inner .buu_card').forEach(pEl => {
                    const pId = Number(pEl.dataset.id);
                    if (pId === activeCorrupterId) return;
                    const busStack = pEl.closest('.buu_bus-stack');
                    if (busStack) {
                        const bId = Number(busStack.id.replace('bus-stack-', ''));
                        const bTypeArg = this.getCardTypeArg(bId);
                        const bColor = Math.floor(bTypeArg / 10);
                        if (handCardColor === bColor || handCardAbility === 6) {
                            pEl.classList.add('buu_selectable');
                            const innerEl = pEl.closest('.buu_bus-inner');
                            if (innerEl && !innerEl.classList.contains('buu_expanded')) {
                                innerEl.classList.add('buu_expanded', 'buu_corrupter-expanded');
                                busStack.style.zIndex = '5000';
                            }
                        }
                    }
                });
                return;
            }
        }

        // 3.5. Drunkard Victims Selection Phase (if a bus just departed with a Drunkard, e.g., via Corrupter or boarding)
        const pendingDrunkard = this.getPendingDrunkardBusInfo();
        const selectedVictimIds = (this.draftManager.turnDraft.drunkardVictims || []).map(Number);
        if (pendingDrunkard) {
            const needed = pendingDrunkard.depInfo.drunkardVictimsNeeded - (pendingDrunkard.busVictimsCount ?? selectedVictimIds.length);
            if (needed === 1) {
                this.bga.statusBar.setTitle(_('${you} must select 1 more victim for the Drunkard to send to Unhappies'));
            } else {
                this.bga.statusBar.setTitle(_('${you} must select 2 victims for the Drunkard to send to Unhappies'));
            }

            pendingDrunkard.depInfo.otherPassengers.forEach(p => {
                const pId = Number(p.id);
                if (!selectedVictimIds.includes(pId)) {
                    const el = document.getElementById(`card-${pId}`);
                    if (el) el.classList.add('buu_selectable', 'buu_draft-placed', 'buu_drunkard-candidate');
                }
            });
            return;
        }

        // 4. Mandatory Waiting Room check (if bus has not departed and is not stalled)
        if (!depInfo.departs && !depInfo.isStalled) {
            const eligibleWaitingRoomCardIds = this.getEligibleWaitingRoomPassengerIds(busId);
            if (eligibleWaitingRoomCardIds.length > 0) {
                const hasBabyFirst = eligibleWaitingRoomCardIds.some(id => (this.getCardTypeArg(id) % 10) === 8);
                if (hasBabyFirst) {
                    this.bga.statusBar.setTitle(_('${you} must select the Baby from the Waiting Room first'));
                } else {
                    this.bga.statusBar.setTitle(_('${you} must select all eligible passengers from the Waiting Room'));
                }
                document.querySelectorAll('#waiting-room .buu_card.buu_passenger').forEach(el => {
                    const id = Number(el.dataset.id);
                    if (eligibleWaitingRoomCardIds.includes(id)) {
                        el.classList.add('buu_selectable');
                    } else {
                        el.classList.add('buu_unselectable-visual');
                    }
                });
                return;
            }
        }

        // 5. Hand Passengers Phase (if not skipped and not already refilling; Babies can board any matching bus on platform)
        const handSkipped = Boolean(this.draftManager.turnDraft.handSkipped);
        const refillIds = (this.draftManager.turnDraft.refillCardIds || []).map(Number);
        if (!handSkipped && refillIds.length === 0) {
            if (this.draftManager.babyHandId) {
                const babyId = Number(this.draftManager.babyHandId);
                const eligibleBuses = this.getEligibleBusesForHandCard(babyId);
                if (eligibleBuses.length > 0) {
                    this.bga.statusBar.setTitle(_('${you}: Select which matching bus on the platform the Baby should board'));
                    document.querySelectorAll('#my-hand-passengers .buu_card').forEach(el => {
                        const cId = Number(el.dataset.id);
                        if (this.getEligibleBusesForHandCard(cId).length > 0) {
                            el.classList.add('buu_selectable');
                        } else {
                            el.classList.add('buu_unselectable-visual');
                        }
                        if (cId === babyId) {
                            el.classList.add('buu_selected');
                        }
                    });
                    document.querySelectorAll('#my-hand-buses .buu_card').forEach(el => el.classList.add('buu_unselectable-visual'));
                    document.querySelectorAll('#platform .buu_card.buu_bus').forEach(bEl => {
                        const bId = Number(bEl.dataset.id);
                        if (eligibleBuses.includes(bId)) {
                            bEl.classList.add('buu_selectable');
                        } else {
                            bEl.classList.add('buu_unselectable-visual');
                        }
                    });
                    return;
                } else {
                    this.draftManager.babyHandId = null;
                }
            }

            let eligibleCount = 0;
            const eligibleHandIds = new Set();
            document.querySelectorAll('#my-hand-passengers .buu_card').forEach(el => {
                const cId = Number(el.dataset.id);
                const eligibleBuses = this.getEligibleBusesForHandCard(cId);
                if (eligibleBuses.length > 0) {
                    eligibleHandIds.add(cId);
                    eligibleCount++;
                }
            });

            if (eligibleCount > 0) {
                document.querySelectorAll('#my-hand-passengers .buu_card').forEach(el => {
                    const cId = Number(el.dataset.id);
                    if (eligibleHandIds.has(cId)) {
                        el.classList.add('buu_selectable');
                    } else {
                        el.classList.add('buu_unselectable-visual');
                    }
                });
                document.querySelectorAll('#my-hand-buses .buu_card').forEach(el => el.classList.add('buu_unselectable-visual'));
                if (this.canSkipHandBoarding()) {
                    this.bga.statusBar.setTitle(_('${you} may select passengers from your Hand to board the bus (or click Finish boarding)'));
                } else {
                    this.bga.statusBar.setTitle(_('${you} must select a passenger from your Hand to board the bus'));
                }
                return;
            }
        }

        // 7. Penalty Phase (if no boarding happened)
        if (this.isPenaltyRequired() && !this.draftManager.turnDraft.penaltyCardId) {
            this.bga.statusBar.setTitle(_('${you} had no passengers board this turn! Select 1 passenger from your hand to discard to Unhappies as a penalty'));
            const eligiblePenaltyIds = this.getEligiblePenaltyHandIds();
            document.querySelectorAll('#my-hand-passengers .buu_card').forEach(el => {
                const cId = Number(el.dataset.id);
                if (eligiblePenaltyIds.includes(cId)) {
                    el.classList.add('buu_selectable');
                } else {
                    el.classList.add('buu_unselectable-visual');
                }
            });
            document.querySelectorAll('#my-hand-buses .buu_card').forEach(el => el.classList.add('buu_unselectable-visual'));
            return;
        }

        // 8. Hand Refill Phase
        const busesInHandCount = document.querySelectorAll('#my-hand-buses .buu_card').length;
        const passengersInHandCount = document.querySelectorAll('#my-hand-passengers .buu_card').length;
        const nonRefillBuses = Array.from(document.querySelectorAll('#my-hand-buses .buu_card'))
            .filter(el => !refillIds.includes(Number(el.dataset.id))).length;
        const nonRefillPassengers = Array.from(document.querySelectorAll('#my-hand-passengers .buu_card'))
            .filter(el => !refillIds.includes(Number(el.dataset.id))).length;

        if (nonRefillBuses === 0 && nonRefillPassengers === 0) {
            this.bga.statusBar.setTitle(_('${you} have no more cards in hand! Confirm turn to end the round immediately.'));
            return;
        }

        const missingBuses = Math.max(0, 2 - busesInHandCount);
        const missingPassengers = Math.max(0, 7 - passengersInHandCount);

        const domGarageBuses = Array.from(document.querySelectorAll('#garage .buu_card.buu_bus')).map(el => Number(el.dataset.id));
        const domWrPassengers = Array.from(document.querySelectorAll('#waiting-room .buu_card.buu_passenger')).map(el => Number(el.dataset.id));

        const availableGarageBuses = domGarageBuses.filter(id => !refillIds.includes(id)).length;
        const availableWrPassengers = domWrPassengers.filter(id => !refillIds.includes(id) && !allBoardedIds.includes(id)).length;

        const neededBuses = Math.min(missingBuses, availableGarageBuses);
        const neededPassengers = Math.min(missingPassengers, availableWrPassengers);
        const canRefillBus = neededBuses > 0;
        const canRefillPassenger = neededPassengers > 0;

        const busColorId = Math.floor(this.getCardTypeArg(busId) / 10);
        const busColorName = this.getColorName(busColorId) || '';
        const stalledPrefix = depInfo.isStalled
            ? _('${color} Bus stalled (unpaired Lover)! ').replace('${color}', busColorName)
            : '';

        if (canRefillBus || canRefillPassenger) {
            let refillTitle = '';
            if (canRefillBus && canRefillPassenger) {
                refillTitle = _('${you} must select ${y} Bus card(s) from the Garage and ${z} Traveler(s) from the Waiting Room to refill your hand')
                    .replace('${y}', neededBuses)
                    .replace('${z}', neededPassengers);
            } else if (canRefillBus) {
                refillTitle = _('${you} must select ${y} Bus card(s) from the Garage to refill your hand')
                    .replace('${y}', neededBuses);
            } else {
                refillTitle = _('${you} must select ${z} Traveler(s) from the Waiting Room to refill your hand')
                    .replace('${z}', neededPassengers);
            }
            this.bga.statusBar.setTitle(stalledPrefix + refillTitle);
            
            if (canRefillBus) {
                const bottomBusId = this.getBottomGarageBusId();
                document.querySelectorAll('#garage .buu_card.buu_bus').forEach(el => {
                    const id = Number(el.dataset.id);
                    if (id === bottomBusId && !refillIds.includes(id)) {
                        el.classList.add('buu_selectable');
                    } else {
                        el.classList.add('buu_unselectable-visual');
                    }
                });
            }
            if (canRefillPassenger) {
                const frontWrIds = this.getFrontWaitingRoomRefillIds();
                document.querySelectorAll('#waiting-room .buu_card.buu_passenger').forEach(el => {
                    const id = Number(el.dataset.id);
                    if (frontWrIds.includes(id)) {
                        el.classList.add('buu_selectable');
                    } else {
                        el.classList.add('buu_unselectable-visual');
                    }
                });
            }
            return;
        }

        // 9. Completed state
        if (depInfo.isStalled) {
            this.bga.statusBar.setTitle(_('${you}: ${color} Bus is full but stalled by an unpaired Lover! Confirm turn when ready.').replace('${color}', busColorName));
        } else {
            this.bga.statusBar.setTitle(_('${you} have completed your turn actions. Confirm turn when ready.'));
        }
    }

    setup( gamedatas ) {
        this.gamedatas = gamedatas;

        this.animationManager = new BgaAnimations.Manager({
            animationsActive: () => this.bga.gameui.bgaAnimationsActive(),
        });

        // Main game area
        this.bga.gameArea.getElement().insertAdjacentHTML('beforeend', `
            <div id="bus-game-container">
                <div id="top-side">
                    <h3>${_("My Hand")}</h3>
                    <div id="hand-container" class="buu_hand-container">
                        <button id="order-hand-btn" type="button" class="buu_order-hand-btn"><i class="fa fa-sort-amount-desc"></i> ${_("Order")}</button>
                        <div id="my-hand-passengers" class="buu_hand-zone"></div>
                        <div id="my-hand-buses" class="buu_hand-zone"></div>
                    </div>
                </div>
                <div id="bottom-layout">
                    <div id="left-side">
                        <h3>${_("Waiting Room")}</h3>
                        <div id="waiting-room-deck-slot" class="buu_deck-slot">
                            <div id="waiting-room-deck" class="buu_deck-card buu_deck-passenger">
                                <span id="waiting-room-deck-count" class="buu_deck-count-badge"></span>
                            </div>
                        </div>
                        <div id="waiting-room"></div>
                    </div>
                    <div id="center-side">
                        <h3>${_("Platform")}</h3>
                        <div id="platform"></div>
                    </div>
                    <div id="right-side">
                        <h3>${_("Garage")}</h3>
                        <div id="garage-deck-slot" class="buu_deck-slot">
                            <div id="garage-deck" class="buu_deck-card buu_deck-bus">
                                <span id="garage-deck-count" class="buu_deck-count-badge"></span>
                            </div>
                        </div>
                        <div id="garage"></div>
                    </div>
                </div>
            </div>
            <div id="player-tables"></div>
        `);
        
        // Shared Departed Buses zone
        document.getElementById('player-tables').insertAdjacentHTML('beforeend', `
            <div id="departed-buses-container" class="buu_player-table">
                <div class="buu_player-zones">
                    <div class="buu_zone">
                        <h5>${_("Departed Buses")}</h5>
                        <div id="departed-buses-zone" class="buu_card-zone buu_departed-buses-zone"></div>
                    </div>
                </div>
            </div>
        `);

        // Setting up player panels and hidden card zones
        Object.values(gamedatas.players).forEach(player => {
            this.bga.playerPanels.getElement(player.id).insertAdjacentHTML('beforeend', `
                <div class="buu_player-panel-stats">
                    <div class="buu_stat-row">
                        <i class="fa fa-male"></i> ${_("Passenger")}: <span id="passengers-counter-${player.id}">${player.passengers_count}</span>
                        <br/>
                        <i class="fa fa-frown-o"></i> ${_("Unhappy")}: <span id="unhappy-counter-${player.id}">${player.unhappies_count}</span>
                    </div>
                    <div class="buu_stat-row buu_stat-row-hand">
                        <i class="fa fa-users"></i> ${_("Hand Passengers")}: <span id="hand-passengers-counter-${player.id}">${player.hand_passengers_count ?? 0}</span>
                        <br/>
                        <i class="fa fa-bus"></i> ${_("Hand Bus(es)")}: <span id="hand-buses-counter-${player.id}">${player.hand_buses_count ?? 0}</span>
                    </div>
                </div>
            `);

            document.getElementById('player-tables').insertAdjacentHTML('beforeend', `
                <div id="player-table-${player.id}" class="buu_player-table hide-zone">
                    <div class="buu_player-zones">
                        <div class="buu_zone hide-zone">
                            <h5>${_("Passengers")}</h5>
                            <div id="passengers-zone-${player.id}" class="buu_card-zone"></div>
                        </div>
                        <div class="buu_zone hide-zone">
                            <h5>${_("Unhappies")}</h5>
                            <div id="unhappies-zone-${player.id}" class="buu_card-zone"></div>
                        </div>
                    </div>
                </div>
            `);
        });
        
        // Render initial cards
        this.renderCards(gamedatas);
        this.updateDeckVisuals(gamedatas.deck_counts);
        this.updateStalledLoversVisuals();

        const orderHandBtn = document.getElementById('order-hand-btn');
        if (orderHandBtn) {
            orderHandBtn.addEventListener('click', (e) => {
                e.preventDefault();
                this.orderHandPassengers();
            });
        }

        // Setup help button
        this.setupHelp();

        // Setup game notifications
        this.setupNotifications();

        this.setupTooltips();

    }

    orderHandPassengers() {
        const container = document.getElementById('my-hand-passengers');
        if (!container) return;
        const cards = Array.from(container.querySelectorAll('.buu_card.buu_passenger'));
        if (cards.length <= 1) return;

        const beforeRects = this.captureCardRects('#my-hand-passengers .buu_card');

        const colorCounts = {};
        const colorFirstSeen = {};
        cards.forEach((el, idx) => {
            const typeArg = this.getCardTypeArg(el.dataset.id);
            const color = Math.floor(typeArg / 10);
            colorCounts[color] = (colorCounts[color] || 0) + 1;
            if (colorFirstSeen[color] === undefined) {
                colorFirstSeen[color] = idx;
            }
        });

        cards.sort((a, b) => {
            const typeArgA = this.getCardTypeArg(a.dataset.id);
            const typeArgB = this.getCardTypeArg(b.dataset.id);
            const colorA = Math.floor(typeArgA / 10);
            const colorB = Math.floor(typeArgB / 10);
            const countDiff = (colorCounts[colorB] || 0) - (colorCounts[colorA] || 0);
            if (countDiff !== 0) return countDiff;
            if (colorA !== colorB) return (colorFirstSeen[colorA] || 0) - (colorFirstSeen[colorB] || 0);
            return (typeArgA % 10) - (typeArgB % 10);
        });

        cards.forEach(el => container.appendChild(el));
        this.animateFlipElements(beforeRects, 260);
    }

    updateStalledLoversVisuals() {
        document.querySelectorAll('.buu_card.buu_stalled-lover').forEach(el => {
            el.classList.remove('buu_stalled-lover');
        });

        document.querySelectorAll('#platform .buu_bus-stack').forEach(stackEl => {
            if (stackEl.style.display === 'none') return;
            const busId = Number(stackEl.id.replace('bus-stack-', ''));
            if (!busId) return;

            const isStalled = this.isBusStalled(busId);
            const busEl = document.getElementById(`card-${busId}`);
            if (busEl) {
                busEl.classList.toggle('buu_stalled-visual', isStalled);
            }
            if (!isStalled) return;

            const innerEl = document.getElementById(`bus-${busId}-inner`);
            if (!innerEl) return;

            const cardEls = Array.from(innerEl.querySelectorAll('.buu_card.buu_passenger'));
            const loverEls = cardEls.filter(el => (this.getCardTypeArg(el.dataset.id) % 10) === 2);
            if (loverEls.length > 0 && (loverEls.length % 2 !== 0)) {
                const lastLoverEl = loverEls[loverEls.length - 1];
                if (innerEl.lastElementChild !== lastLoverEl) {
                    innerEl.appendChild(lastLoverEl);
                }
                lastLoverEl.classList.add('buu_stalled-lover');
            }
        });
    }

    showBusDepartedPopup(busId, passengerIds = []) {
        const bId = Number(busId);
        const busTypeArg = this.getCardTypeArg(bId);
        const busColorId = Math.floor(busTypeArg / 10);
        const busCap = busTypeArg % 10;
        const colorName = (this.getColorName(busColorId) || '').toUpperCase();

        const colorThemes = {
            1: { bg: '#2980b9', border: '#1a5276', badge: '#3498db' }, // Blue
            2: { bg: '#c0392b', border: '#7b241c', badge: '#e74c3c' }, // Red
            3: { bg: '#27ae60', border: '#196f3d', badge: '#2ecc71' }, // Green
            4: { bg: '#d4ac0d', border: '#9a7d0a', badge: '#f1c40f' }, // Yellow
        };
        const theme = colorThemes[busColorId] || { bg: '#2c3e50', border: '#1a252f', badge: '#34495e' };

        const existing = document.getElementById('buu-departed-popup');
        if (existing) {
            if (existing._hideTimer) clearTimeout(existing._hideTimer);
            existing.remove();
        }

        const pIds = Array.isArray(passengerIds) ? passengerIds : [];
        const passengersHtml = pIds.map(pId => {
            const pTypeArg = this.getCardTypeArg(pId);
            const pColor = Math.floor(pTypeArg / 10);
            const pArg = pTypeArg % 10;
            return `<div class="buu_card buu_passenger buu_color-${pColor} buu_arg-${pArg} buu_popup-mini-card"></div>`;
        }).join('');

        const busMiniHtml = busTypeArg
            ? `<div class="buu_card buu_bus buu_color-${busColorId} buu_arg-${busCap} buu_popup-mini-bus"></div>`
            : '';

        const titleText = colorName
            ? _('${color} BUS DEPARTED!').replace('${color}', colorName)
            : _('BUS DEPARTED!');

        const popupHtml = `
            <div id="buu-departed-popup" class="buu_departed-popup" style="background: ${theme.bg}; border-color: ${theme.border};">
                <div class="buu_departed-popup-header">${titleText}</div>
                <div class="buu_departed-popup-body">
                    ${busMiniHtml}
                    <div class="buu_departed-popup-passengers">${passengersHtml}</div>
                </div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', popupHtml);
        const popupEl = document.getElementById('buu-departed-popup');
        if (popupEl) {
            popupEl.addEventListener('click', () => {
                if (popupEl._hideTimer) clearTimeout(popupEl._hideTimer);
                popupEl.remove();
            });
            popupEl._hideTimer = setTimeout(() => {
                popupEl.classList.add('buu_departed-popup-fadeout');
                setTimeout(() => {
                    if (popupEl && popupEl.parentNode) popupEl.remove();
                }, 250);
            }, 2700);
        }
    }

    updateDeckVisuals(deckCounts) {
        if (!deckCounts) return;
        if (this.gamedatas) {
            this.gamedatas.deck_counts = deckCounts;
        }

        const passCount = Number(deckCounts.passenger ?? 0);
        const busCount = Number(deckCounts.bus ?? 0);

        const wrDeckSlot = document.getElementById('waiting-room-deck-slot');
        const wrDeckEl = document.getElementById('waiting-room-deck');
        const wrDeckCountEl = document.getElementById('waiting-room-deck-count');
        if (wrDeckEl && wrDeckSlot) {
            if (passCount > 0) {
                wrDeckSlot.style.display = 'flex';
                if (wrDeckCountEl) wrDeckCountEl.textContent = String(passCount);
                const passText = _('Passengers Deck: ${count} cards remaining').replace('${count}', passCount);
                wrDeckEl.setAttribute('title', passText);
                if (this.bga?.gameui?.addTooltip) {
                    this.bga.gameui.addTooltip('waiting-room-deck', `<b>${passText}</b>`, '');
                }
            } else {
                wrDeckSlot.style.display = 'none';
            }
        }

        const garageDeckSlot = document.getElementById('garage-deck-slot');
        const garageDeckEl = document.getElementById('garage-deck');
        const garageDeckCountEl = document.getElementById('garage-deck-count');
        if (garageDeckEl && garageDeckSlot) {
            if (busCount > 0) {
                garageDeckSlot.style.display = 'flex';
                if (garageDeckCountEl) garageDeckCountEl.textContent = String(busCount);
                const busText = _('Buses Deck: ${count} cards remaining').replace('${count}', busCount);
                garageDeckEl.setAttribute('title', busText);
                if (this.bga?.gameui?.addTooltip) {
                    this.bga.gameui.addTooltip('garage-deck', `<b>${busText}</b>`, '');
                }
            } else {
                garageDeckSlot.style.display = 'none';
            }
        }
    }

    setupTooltips() {
        // Tooltips for passenger types
        Object.entries(this.gamedatas.passenger_types).forEach(([type, data]) => {
            const nodes = document.querySelectorAll(`.buu_card.buu_passenger.buu_arg-${type}`);
            nodes.forEach(node => {
                this.bga.gameui.addTooltip(node.id, `<b>${_(data.name)}</b><br/>${_(data.description)}`, '');
            });
        });
        
        // Tooltips for buses
        const buses = document.querySelectorAll('.buu_card.buu_bus');
        buses.forEach(node => {
            const classList = Array.from(node.classList);
            const argClass = classList.find(c => c.startsWith('buu_arg-'));
            if (argClass) {
                const cap = argClass.split('-')[1];
                const capText = _('Capacity: ${cap} passengers').replace('${cap}', cap);
                this.bga.gameui.addTooltip(node.id, `<b>${_('Bus')}</b><br/>${capText}`, '');
            }
        });
    }

    setupHelp() {
        this.bga.gameArea.getElement().insertAdjacentHTML('beforeend', `
            <div id="help-button">?</div>
        `);
        
        document.getElementById('help-button').addEventListener('click', () => {
            this.showHelp();
        });
    }

    showHelp() {
        const dialog = new ebg.popindialog();
        dialog.create('bgaHelpDialog');
        dialog.setTitle(_("Passenger Abilities"));
        dialog.setContent(this.getHelpHtml());
        dialog.show();
        
        const underlayId = 'popin_bgaHelpDialog_underlay';
        if (document.getElementById(underlayId)) {
            document.getElementById(underlayId).addEventListener('click', () => dialog.hide());
        }
    }

    getHelpHtml() {
        return `
            <div class="buu_help-content">
                <ul>
                    <li><span class="buu_help-ability-name">${_("Anonymous")}</span>: ${_("No special skill.")}</li>
                    <li><span class="buu_help-ability-name">${_("Surfer")}</span>: ${_("Needs at least 2 empty spaces to board.")}</li>
                    <li><span class="buu_help-ability-name">${_("Lovers")}</span>: ${_("Always travel in pairs. If a bus reaches its max capacity with only one lover on board, the bus 'stalls' until the partner joins.")}</li>
                    <li><span class="buu_help-ability-name">${_("General")}</span>: ${_("Forces the bus to depart immediately. If a Lover is alone on the bus, they go to the Unhappies (a pair stays safe)!")}</li>
                    <li><span class="buu_help-ability-name">${_("Star")}</span>: ${_("At the start of your turn, you can call a bus from the Garage or another player's departed buses.")}</li>
                    <li><span class="buu_help-ability-name">${_("Drunkard")}</span>: ${_("When the bus departs, he sends 2 other passengers from that bus to the Unhappies.")}</li>
                    <li><span class="buu_help-ability-name">${_("Backpacker")}</span>: ${_("Wild color. Can board any bus.")}</li>
                    <li><span class="buu_help-ability-name">${_("Corrupter")}</span>: ${_("When boarding, you can swap a card from your hand with one in the Waiting Room or on the Platform.")}</li>
                    <li><span class="buu_help-ability-name">${_("Baby")}</span>: ${_("Gets priority in the Waiting Room (moves to Row 4 and must board first before other Waiting Room passengers). From your hand on your turn, can board any bus of its color on the platform, even if it is not the active bus.")}</li>
                </ul>
                
                <h3>${_("Scoring")}</h3>
                <ul>
                    <li>${_("+1 point per Passenger successfully transported.")}</li>
                    <li>${_("-1 point per Passenger in the Unhappies or still in hand.")}</li>
                    <li>${_("-Capacity points per Bus card remaining in hand.")}</li>
                    <li>${_("+4 points per pair of same-color Lovers.")}</li>
                </ul>
            </div>
        `;
    }

    renderCards(gamedatas) {
        // Garage (sorted by location_arg 1 to 4)
        const sortedGarage = [...gamedatas.garage].sort((a, b) => (a.location_arg || a.card_location_arg) - (b.location_arg || b.card_location_arg));
        sortedGarage.forEach(card => this.createCardElement(card, 'garage', card.location_arg || card.card_location_arg));

        // Waiting Room
        gamedatas.waiting_room.forEach(card => {
            this.createCardElement(card, 'waiting-room', card.location_arg);
        });

        // Hand
        gamedatas.hand.forEach(card => {
            const containerId = card.type === 'bus' ? 'my-hand-buses' : 'my-hand-passengers';
            this.createCardElement(card, containerId);
        });

        // Platform
        gamedatas.platform_buses.forEach(bus => {
            this.addBusToPlatform(bus);
            
            const passengers = gamedatas.platform_passengers.filter(p => p.location_arg == bus.id);
            passengers.forEach(p => this.createCardElement(p, `bus-${bus.id}-inner`));
        });

        // Other zones
        gamedatas.passengers_zone.forEach(card => this.createCardElement(card, `passengers-zone-${card.location_arg}`));
        gamedatas.unhappies_zone.forEach(card => this.createCardElement(card, `unhappies-zone-${card.location_arg}`));
        gamedatas.departed_buses.forEach(card => this.createCardElement(card, 'departed-buses-zone'));
    }

    ensureBusStack(busId) {
        let stackEl = document.getElementById(`bus-stack-${busId}`);
        if (!stackEl) {
            document.getElementById('platform').insertAdjacentHTML('beforeend', `
                <div id="bus-stack-${busId}" class="buu_bus-stack">
                    <button id="bus-toggle-${busId}" class="buu_bus-toggle-btn"><i class="fa fa-expand"></i></button>
                    <div id="bus-${busId}-inner" class="buu_bus-inner"></div>
                </div>
            `);
            stackEl = document.getElementById(`bus-stack-${busId}`);
            
            const toggleBtn = document.getElementById(`bus-toggle-${busId}`);
            if (toggleBtn) {
                toggleBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.toggleBusStack(busId);
                });
            }
        }
        return {
            stackEl,
            innerEl: document.getElementById(`bus-${busId}-inner`),
        };
    }

    addBusToPlatform(bus) {
        const id = bus.id || bus.card_id;
        const { stackEl, innerEl } = this.ensureBusStack(id);

        // Move or create card
        let el = document.getElementById(`card-${id}`);
        if (el) {
            // Move existing element (e.g. from hand)
            el.classList.remove('buu_selected', 'buu_selectable', 'buu_unselectable-visual');
            const orderEl = el.querySelector('.buu_card-selection-order');
            if (orderEl) orderEl.textContent = '';
            
            stackEl.insertBefore(el, innerEl);
            el.style.gridColumn = '';
            el.style.gridRow = '';
        } else {
            // Create new element
            this.createCardElement(bus, `bus-stack-${id}`);
            el = document.getElementById(`card-${id}`);
            stackEl.insertBefore(el, innerEl);
            this.addTooltipForCard(el);
        }
    }

    addTooltipForCard(el) {
        if (!el || !el.id || !this.bga?.gameui?.addTooltip) return;
        const type = el.dataset.type;
        const typeArg = parseInt(el.dataset.typeArg || '0', 10);
        const arg = typeArg % 10;
        if (type === 'passenger' && this.gamedatas?.passenger_types?.[arg]) {
            const data = this.gamedatas.passenger_types[arg];
            this.bga.gameui.addTooltip(el.id, `<b>${_(data.name)}</b><br/>${_(data.description)}`, '');
        } else if (type === 'bus' && arg > 0) {
            const capText = _('Capacity: ${cap} passengers').replace('${cap}', arg);
            this.bga.gameui.addTooltip(el.id, `<b>${_('Bus')}</b><br/>${capText}`, '');
        }
    }

    areAnimationsActive() {
        return Boolean(
            this.animationManager &&
            typeof this.animationManager.animationsActive === 'function' &&
            this.animationManager.animationsActive()
        );
    }

    getPlayerBoardElement(playerId) {
        if (!playerId) return null;
        if (this.bga?.playerPanels && typeof this.bga.playerPanels.getElement === 'function') {
            return this.bga.playerPanels.getElement(playerId);
        }
        return null;
    }

    captureCardRects(selector = '.buu_card') {
        const rects = new Map();
        if (!this.areAnimationsActive()) return rects;
        document.querySelectorAll(selector).forEach(el => {
            if (el.closest('.hide-zone')) return;
            const rect = el.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                rects.set(el, rect);
            }
        });
        return rects;
    }

    animateFlipElements(beforeRects, duration = 300) {
        if (!this.areAnimationsActive() || !beforeRects || beforeRects.size === 0) {
            return Promise.resolve();
        }
        const promises = [];
        beforeRects.forEach((fromRect, el) => {
            if (!el || !el.isConnected || el.closest('.hide-zone')) return;
            if (el._buuFlipAnim) {
                try { el._buuFlipAnim.cancel(); } catch (e) {}
                el._buuFlipAnim = null;
                if (el._buuOrigZIndex !== undefined) {
                    el.style.zIndex = el._buuOrigZIndex;
                    delete el._buuOrigZIndex;
                }
            }
            const toRect = el.getBoundingClientRect();
            if (toRect.width === 0 || toRect.height === 0) return;

            const dx = (fromRect.left + fromRect.width / 2) - (toRect.left + toRect.width / 2);
            const dy = (fromRect.top + fromRect.height / 2) - (toRect.top + toRect.height / 2);
            if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;

            const computedTransform = window.getComputedStyle(el).transform;
            const baseTransform = (computedTransform && computedTransform !== 'none') ? computedTransform : '';
            const startTransform = baseTransform ? `translate(${dx}px, ${dy}px) ${baseTransform}` : `translate(${dx}px, ${dy}px)`;
            const endTransform = baseTransform || 'translate(0px, 0px)';

            el._buuOrigZIndex = el.style.zIndex;
            el.style.zIndex = '500';
            try {
                const anim = el.animate(
                    [
                        { transform: startTransform },
                        { transform: endTransform }
                    ],
                    {
                        duration,
                        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                    }
                );
                el._buuFlipAnim = anim;
                const p = anim.finished
                    .catch(() => {})
                    .finally(() => {
                        if (el._buuFlipAnim === anim) {
                            el._buuFlipAnim = null;
                            if (el._buuOrigZIndex !== undefined) {
                                el.style.zIndex = el._buuOrigZIndex;
                                delete el._buuOrigZIndex;
                            } else {
                                el.style.zIndex = '';
                            }
                        }
                    });
                promises.push(p);
            } catch (e) {
                if (el._buuOrigZIndex !== undefined) {
                    el.style.zIndex = el._buuOrigZIndex;
                    delete el._buuOrigZIndex;
                }
            }
        });
        return promises.length > 0 ? Promise.all(promises) : Promise.resolve();
    }

    async animateGhostFlight(el, fromRect, duration = 960) {
        if (!el || !fromRect || !this.areAnimationsActive()) return;
        if (fromRect.width === 0 && fromRect.height === 0) return;
        if (!el.isConnected || el.closest('.hide-zone')) return;

        const toRect = el.getBoundingClientRect();
        if (toRect.width === 0 || toRect.height === 0) return;

        const dx = (fromRect.left + fromRect.width / 2) - (toRect.left + toRect.width / 2);
        const dy = (fromRect.top + fromRect.height / 2) - (toRect.top + toRect.height / 2);
        if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;

        const ghost = el.cloneNode(true);
        ghost.removeAttribute('id');
        ghost.classList.remove('buu_selectable', 'buu_selected', 'buu_unselectable-visual', 'buu_draft-placed', 'buu_draft-selected', 'buu_draft-departed', 'buu_stalled-lover');
        const isVerticalHandBus = ghost.classList.contains('buu_bus') && toRect.width < toRect.height;
        const ghostWidth = isVerticalHandBus ? 130 : toRect.width;
        const ghostHeight = isVerticalHandBus ? 90 : toRect.height;
        const ghostLeft = toRect.left + (toRect.width - ghostWidth) / 2;
        const ghostTop = toRect.top + (toRect.height - ghostHeight) / 2;
        ghost.style.position = 'fixed';
        ghost.style.left = `${ghostLeft}px`;
        ghost.style.top = `${ghostTop}px`;
        ghost.style.width = `${ghostWidth}px`;
        ghost.style.height = `${ghostHeight}px`;
        ghost.style.margin = '0';
        ghost.style.gridColumn = '';
        ghost.style.gridRow = '';
        ghost.style.zIndex = '9000';
        ghost.style.pointerEvents = 'none';
        ghost.style.visibility = 'visible';

        document.body.appendChild(ghost);
        el.style.visibility = 'hidden';

        try {
            const anim = ghost.animate(
                [
                    { transform: `translate(${dx}px, ${dy}px)` },
                    { transform: 'translate(0px, 0px)' }
                ],
                {
                    duration,
                    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                }
            );
            await anim.finished.catch(() => {});
        } catch (e) {
            // Fallback: reveal element immediately
        } finally {
            if (ghost.parentNode) ghost.remove();
            el.style.visibility = '';
        }
    }

    async animateGhostExit(sourceEl, fromRect, toElement, duration = 920) {
        if (!sourceEl || !fromRect || !toElement || !this.areAnimationsActive()) return;
        if (fromRect.width === 0 || fromRect.height === 0) return;

        const toRect = toElement.getBoundingClientRect();
        if (toRect.width === 0 && toRect.height === 0) return;

        const dx = (toRect.left + toRect.width / 2) - (fromRect.left + fromRect.width / 2);
        const dy = (toRect.top + toRect.height / 2) - (fromRect.top + fromRect.height / 2);

        const ghost = sourceEl.cloneNode(true);
        ghost.removeAttribute('id');
        ghost.classList.remove('buu_selectable', 'buu_selected', 'buu_unselectable-visual', 'buu_draft-placed', 'buu_draft-selected', 'buu_draft-departed', 'buu_stalled-lover');
        ghost.style.position = 'fixed';
        ghost.style.left = `${fromRect.left}px`;
        ghost.style.top = `${fromRect.top}px`;
        ghost.style.width = `${fromRect.width}px`;
        ghost.style.height = `${fromRect.height}px`;
        ghost.style.margin = '0';
        ghost.style.gridColumn = '';
        ghost.style.gridRow = '';
        ghost.style.zIndex = '9000';
        ghost.style.pointerEvents = 'none';
        document.body.appendChild(ghost);

        try {
            const anim = ghost.animate(
                [
                    { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
                    { transform: `translate(${dx}px, ${dy}px) scale(0.75)`, opacity: 0.2 }
                ],
                {
                    duration,
                    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                }
            );
            await anim.finished.catch(() => {});
        } catch (e) {
        } finally {
            if (ghost.parentNode) ghost.remove();
        }
    }

    async animateSlideAndAttach(el, targetContainer, options = {}) {
        if (!el || !targetContainer) return;
        const { duration = 960, insertBefore = null, keepGrid = false, gridColumn = null, gridRow = null } = options;

        const targetIsGrid = targetContainer.id === 'waiting-room' || targetContainer.id === 'garage';
        const validInsertBefore = (insertBefore && insertBefore.parentElement === targetContainer) ? insertBefore : null;

        if (el.parentElement === targetContainer) {
            if (validInsertBefore && el.nextSibling !== validInsertBefore) {
                targetContainer.insertBefore(el, validInsertBefore);
            }
            this.sanitizeCardStyle(el, targetIsGrid || keepGrid);
            if (targetIsGrid) {
                if (gridColumn !== null) el.style.gridColumn = gridColumn;
                if (gridRow !== null) el.style.gridRow = gridRow;
            }
            return;
        }

        const fromRect = (!el.closest('.hide-zone') && this.areAnimationsActive()) ? el.getBoundingClientRect() : null;

        // Place element immediately into its exact final DOM container, index, and grid cell
        if (validInsertBefore) {
            targetContainer.insertBefore(el, validInsertBefore);
        } else {
            targetContainer.appendChild(el);
        }
        this.sanitizeCardStyle(el, targetIsGrid || keepGrid);
        if (targetIsGrid) {
            if (gridColumn !== null) el.style.gridColumn = gridColumn;
            if (gridRow !== null) el.style.gridRow = gridRow;
        }

        if (fromRect && fromRect.width > 0 && fromRect.height > 0) {
            await this.animateGhostFlight(el, fromRect, duration);
        }
    }

    async animateSlideIn(el, fromElement, duration = 960) {
        if (!el || !fromElement || !this.areAnimationsActive()) return;
        const fromRect = fromElement.getBoundingClientRect();
        if (fromRect.width === 0 && fromRect.height === 0) return;
        const isInGrid = Boolean(el.parentElement && (el.parentElement.id === 'waiting-room' || el.parentElement.id === 'garage'));
        this.sanitizeCardStyle(el, isInGrid);
        await this.animateGhostFlight(el, fromRect, duration);
    }

    async animateSlideOutAndDestroy(el, toElement, duration = 920) {
        if (!el) return;
        const fromRect = (!el.closest('.hide-zone') && this.areAnimationsActive()) ? el.getBoundingClientRect() : null;
        const snapshot = (fromRect && toElement) ? el.cloneNode(true) : null;
        el.remove();
        if (snapshot && fromRect && toElement) {
            await this.animateGhostExit(snapshot, fromRect, toElement, duration);
        }
    }

    async animateCardToHiddenZone(el, hiddenZone, playerId, duration = 960) {
        if (!el) return;
        const alreadyInTarget = Boolean(hiddenZone && el.parentElement === hiddenZone);
        const playerBoardEl = this.getPlayerBoardElement(playerId);

        let fromRect = null;
        let snapshot = null;
        if (!alreadyInTarget && this.areAnimationsActive() && playerBoardEl && !el.closest('.hide-zone')) {
            const rect = el.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                fromRect = rect;
                snapshot = el.cloneNode(true);
            }
        }

        if (hiddenZone && !alreadyInTarget) {
            hiddenZone.appendChild(el);
        }
        this.sanitizeCardStyle(el, false);
        el.classList.remove('buu_selected', 'buu_selectable', 'buu_unselectable-visual', 'buu_stalled-lover');

        if (snapshot && fromRect && playerBoardEl) {
            await this.animateGhostExit(snapshot, fromRect, playerBoardEl, duration);
        }
    }

    toggleBusStack(busId) {
        const inner = document.getElementById(`bus-${busId}-inner`);
        const stack = document.getElementById(`bus-stack-${busId}`);
        if (inner) {
            inner.classList.toggle('buu_expanded');
            const isExpanded = inner.classList.contains('buu_expanded');
            
            if (stack) {
                stack.style.zIndex = isExpanded ? '5000' : '';
            }

            const btn = document.querySelector(`#bus-stack-${busId} .buu_bus-toggle-btn i`);
            if (btn) {
                btn.classList.toggle('fa-expand', !isExpanded);
                btn.classList.toggle('fa-compress', isExpanded);
            }
        }
    }

    createCardElement(card, containerId, position = null) {
        // Robust handling of both object (type, type_arg) and raw row (card_type, card_type_arg)
        const type = card.type || card.card_type;
        const typeArg = card.type_arg !== undefined ? card.type_arg : card.card_type_arg;
        const cardId = card.id || card.card_id;
        const locationArg = card.location_arg !== undefined ? card.location_arg : card.card_location_arg;

        if (type === undefined || typeArg === undefined) {
            console.error("Invalid card data for creation:", card);
            return;
        }

        const colorClass = `buu_color-${Math.floor(typeArg / 10)}`;
        const typeClass = `buu_${type}`;
        const arg = typeArg % 10;
        
        let content = '';
        if (type === 'bus') {
            content = `Cap: ${arg}`;
        } else {
            const abilityName = this.getAbilityName(arg);
            content = abilityName;
        }

        let style = '';
        if (containerId === 'waiting-room') {
            const pos = position || locationArg;
            const col = Math.floor(pos / 10);
            const row = pos % 10;
            style = `style="grid-column: ${col}; grid-row: ${row};"`;
        } else if (containerId === 'garage') {
            const pos = Number(position || locationArg || 0);
            if (pos >= 1 && pos <= 4) {
                style = `style="grid-column: 1; grid-row: ${pos};"`;
            }
        }

        const html = `
            <div id="card-${cardId}" class="buu_card ${typeClass} ${colorClass} buu_arg-${arg}" data-id="${cardId}" data-type="${type}" data-type-arg="${typeArg}" ${style}>
                <div class="buu_card-selection-order"></div>
            </div>
        `;

        const container = document.getElementById(containerId);
        if (container) {
            container.insertAdjacentHTML('beforeend', html);
            const el = document.getElementById(`card-${cardId}`);
            el.addEventListener('click', () => this.onCardClick(cardId));
        }
    }

    getAbilityName(abilityId) {
        const names = ['Anon', 'Surfer', 'Lovers', 'General', 'Star', 'Drunkard', 'Backpacker', 'Corrupter', 'Baby'];
        return names[abilityId] || 'Anon';
    }

    getLogAbilityName(abilityId) {
        const names = [
            _('Anonymous'),
            _('Surfer'),
            _('Lovers'),
            _('General'),
            _('Star'),
            _('Drunkard'),
            _('Backpacker'),
            _('Corrupter'),
            _('Baby'),
        ];
        return names[abilityId] || _('Anonymous');
    }

    getColorName(colorId) {
        const names = { 1: _('Blue'), 2: _('Red'), 3: _('Green'), 4: _('Yellow'), 5: _('Purple'), 6: _('Black') };
        return names[colorId] || '';
    }

    formatCardLogHtml(card) {
        if (!card || typeof card !== 'object') return '';
        const type = card.type || card.card_type;
        const typeArg = Number(card.type_arg ?? card.card_type_arg ?? 0);
        if (!type || !typeArg) return '';

        const color = Math.floor(typeArg / 10);
        const arg = typeArg % 10;
        const colorName = this.getColorName(color);

        if (type === 'bus') {
            const label = colorName
                ? _('${color} Bus (${capacity})').replace('${color}', colorName).replace('${capacity}', arg)
                : _('Bus (${capacity})').replace('${capacity}', arg);
            return `<span class="buu_log-card-badge"><span class="buu_log-card buu_log-bus buu_log-c-${color} buu_log-arg-${arg}"></span><span class="buu_log-card-label buu_log-color-${color}">${label}</span></span>`;
        }

        const abilityName = this.getLogAbilityName(arg);
        if (arg === 6) {
            return `<span class="buu_log-card-badge"><span class="buu_log-card buu_log-passenger buu_log-arg-6"></span><span class="buu_log-card-label buu_log-color-wild">${abilityName}</span></span>`;
        }

        const label = colorName
            ? _('${color} ${passenger}').replace('${color}', colorName).replace('${passenger}', abilityName)
            : abilityName;
        return `<span class="buu_log-card-badge"><span class="buu_log-card buu_log-passenger buu_log-c-${color} buu_log-arg-${arg}"></span><span class="buu_log-card-label buu_log-color-${color}">${label}</span></span>`;
    }

    bgaFormatText(log, args) {
        try {
            if (log && args && !args.processed) {
                const cardLogFields = [
                    'bus_log',
                    'star_log',
                    'passenger_log',
                    'card_log',
                    'hand_card_log',
                    'target_card_log',
                    'victims_log',
                    'passengers_log',
                    'cards_log',
                ];
                cardLogFields.forEach(field => {
                    if (!(field in args)) return;
                    const val = args[field];
                    if (typeof val === 'string') return;
                    if (val === null || val === undefined) {
                        args[field] = '';
                    } else if (Array.isArray(val)) {
                        args[field] = val.map(c => this.formatCardLogHtml(c)).filter(Boolean).join(', ');
                    } else if (typeof val === 'object') {
                        args[field] = this.formatCardLogHtml(val);
                    }
                });
            }
        } catch (e) {
            console.error('bgaFormatText error:', log, args, e);
        }
        return { log, args };
    }

    onCardClick(cardId) {
        const el = document.getElementById(`card-${cardId}`);
        if (!el.classList.contains('buu_selectable')) return;

        const type = el.dataset.type;
        const containerId = el.parentElement.id;

        const activeState = this.bga.states.getCurrentPlayerStateClass();
        if (activeState && activeState.onCardClick) {
            activeState.onCardClick(cardId, type, containerId);
        }
    }

    setSelectable(type, selectable, containerId = null) {
        if (containerId === 'garage' && selectable) {
            const bottomBusId = this.getBottomGarageBusId();
            document.querySelectorAll('#garage .buu_card').forEach(el => {
                el.classList.remove('buu_selectable', 'buu_unselectable-visual');
                if (bottomBusId !== null && Number(el.dataset.id) === bottomBusId) {
                    el.classList.add('buu_selectable');
                } else {
                    el.classList.add('buu_unselectable-visual');
                }
            });
            return;
        }
        if (containerId === 'waiting-room' && selectable) {
            const frontIds = this.getFrontWaitingRoomRefillIds();
            document.querySelectorAll('#waiting-room .buu_card').forEach(el => {
                el.classList.remove('buu_selectable', 'buu_unselectable-visual');
                if (frontIds.includes(Number(el.dataset.id))) {
                    el.classList.add('buu_selectable');
                } else {
                    el.classList.add('buu_unselectable-visual');
                }
            });
            return;
        }

        const selector = containerId ? `#${containerId} .buu_card` : '.buu_card';
        document.querySelectorAll(selector).forEach(el => {
            if (type === 'any' || el.dataset.type === type) {
                el.classList.toggle('buu_selectable', selectable);
                if (!selectable) {
                    el.classList.remove('buu_unselectable-visual');
                }
            }
        });
    }

    selectCard(cardId, selected, order = null) {
        const el = document.getElementById(`card-${cardId}`);
        if (!el) return;
        el.classList.toggle('buu_selected', selected);
        
        // If it's a bus on the platform, toggle class on its stack container
        const stack = el.closest('.buu_bus-stack');
        if (stack) {
            stack.classList.toggle('buu_selected-stack', selected);
        }

        const orderEl = el.querySelector('.buu_card-selection-order');
        if (orderEl) {
            orderEl.textContent = order ? order : '';
        }
    }

    clearCardSelection() {
        document.querySelectorAll('.buu_card.buu_selected').forEach(el => {
            el.classList.remove('buu_selected');
            const orderEl = el.querySelector('.buu_card-selection-order');
            if (orderEl) orderEl.textContent = '';
        });
        document.querySelectorAll('.buu_bus-stack.buu_selected-stack').forEach(el => {
            el.classList.remove('buu_selected-stack');
        });
    }

    getCardType(cardId) {
        const el = document.getElementById(`card-${cardId}`);
        if (el && el.dataset.type) {
            return el.dataset.type;
        }

        const allCards = [
            ...this.gamedatas.hand,
            ...this.gamedatas.garage,
            ...this.gamedatas.waiting_room,
            ...this.gamedatas.platform_buses,
            ...this.gamedatas.platform_passengers,
            ...this.gamedatas.passengers_zone,
            ...this.gamedatas.unhappies_zone,
            ...this.gamedatas.departed_buses
        ];
        const card = allCards.find(c => c.id == cardId);
        return card ? (card.type || card.card_type) : 'passenger';
    }

    getCardTypeArg(cardId) {
        const idNum = Number(cardId);
        const el = document.getElementById(`card-${idNum}`);
        if (el) {
            const attr = el.getAttribute('data-type-arg') || el.dataset.typeArg;
            if (attr !== null && attr !== undefined && attr !== '') {
                return parseInt(attr, 10);
            }
        }

        const allCards = [
            ...(this.gamedatas?.hand || []),
            ...(this.gamedatas?.garage || []),
            ...(this.gamedatas?.waiting_room || []),
            ...(this.gamedatas?.platform_buses || []),
            ...(this.gamedatas?.platform_passengers || []),
            ...(this.gamedatas?.passengers_zone || []),
            ...(this.gamedatas?.unhappies_zone || []),
            ...(this.gamedatas?.departed_buses || [])
        ];
        const card = allCards.find(c => Number(c.id || c.card_id) === idNum);
        return card ? parseInt(card.type_arg || card.card_type_arg || 0, 10) : 0;
    }

    isBusStalled(busId) {
        const busOcc = this.getBusOccupancy(busId);
        if (!busOcc || !busOcc.isFull) return false;

        const passengers = this.getPassengersInBus(busId);
        const hasGeneral = passengers.some(p => (this.getCardTypeArg(p.id) % 10) === 3);
        const loverCount = passengers.filter(p => (this.getCardTypeArg(p.id) % 10) === 2).length;

        return !hasGeneral && (loverCount % 2 !== 0);
    }

    setupNotifications() {
        this.bga.notifications.setupPromiseNotifications({
            minDuration: 500,
            minDurationNoText: 1,
        });
    }

    notif_roundEndTriggered(args) {
        const handCards = args.hand ? Object.values(args.hand) : [];
        const descriptions = handCards.map(c => {
            const type = c.type || c.card_type;
            const typeArg = Number(c.type_arg ?? c.card_type_arg ?? 0);
            const colorName = this.getColorName(Math.floor(typeArg / 10));
            const arg = typeArg % 10;
            if (type === 'bus') {
                return colorName
                    ? _('${color} Bus (${capacity})').replace('${color}', colorName).replace('${capacity}', arg)
                    : _('Bus (${capacity})').replace('${capacity}', arg);
            }
            const abilityName = this.getLogAbilityName(arg);
            if (arg === 6) {
                return abilityName;
            }
            return colorName
                ? _('${color} ${passenger}').replace('${color}', colorName).replace('${passenger}', abilityName)
                : abilityName;
        });
        const handText = descriptions.length > 0 ? descriptions.join(', ') : _('Empty');
        const msg = _('${player_name} shows hand (${cards}) and triggers the last turn of the round!')
            .replace('${player_name}', args.player_name || '')
            .replace('${cards}', handText);
        this.bga.gameui.showMessage(msg, 'info');
    }

    async notif_penaltyTaken(args) {
        const playerId = args.player_id;
        const cardId = args.card_id;
        if (args.hand_counts) {
            this.updatePlayerHandCounts(playerId, args.hand_counts);
        }
        const targetZone = document.getElementById(`unhappies-zone-${playerId}`);
        let el = document.getElementById(`card-${cardId}`);

        if (!el && args.card_data) {
            this.createCardElement(args.card_data, `unhappies-zone-${playerId}`);
            el = document.getElementById(`card-${cardId}`);
            this.addTooltipForCard(el);
        } else if (el) {
            this.selectCard(cardId, false);
            await this.animateCardToHiddenZone(el, targetZone, playerId, 920);
        }
        this.clearDraftDataset(el);

        this.updatePlayerCounts();
        this.bga.sounds.play('move');
    }

    async notif_drunkardVictimsSelected(args) {
        const playerId = args.player_id;
        const busId = args.bus_id;
        const isMe = playerId == this.getCurrentPlayerId();

        if (this.gamedatas?.platform_passengers) {
            this.gamedatas.platform_passengers = this.gamedatas.platform_passengers.filter(
                p => Number(p.location_arg || p.card_location_arg) !== Number(busId)
            );
        }

        if (!isMe) {
            this.showBusDepartedPopup(busId, args.passenger_ids || []);
        }

        const unhappiesZone = document.getElementById(`unhappies-zone-${playerId}`);
        const passZone = document.getElementById(`passengers-zone-${playerId}`);
        const depZone = document.getElementById('departed-buses-zone');
        const busEl = document.getElementById(`card-${busId}`);
        const stackEl = document.getElementById(`bus-stack-${busId}`);
        const toggleEl = document.getElementById(`bus-toggle-${busId}`);
        const busInner = document.getElementById(`bus-${busId}-inner`);

        const animPromises = [];
        const handledIds = new Set();

        // 1. Move victims to Unhappies (flying to player panel for observers)
        (args.victim_ids || []).forEach(vId => {
            handledIds.add(Number(vId));
            const el = document.getElementById(`card-${vId}`);
            if (el) {
                this.selectCard(vId, false);
                this.clearDraftDataset(el);
                animPromises.push(this.animateCardToHiddenZone(el, unhappiesZone, playerId, 1000));
            }
        });

        // 2. Move rest of passengers to passengers zone
        (args.passenger_ids || []).forEach(pId => {
            handledIds.add(Number(pId));
            const pEl = document.getElementById(`card-${pId}`);
            if (pEl) {
                this.clearDraftDataset(pEl);
                animPromises.push(this.animateCardToHiddenZone(pEl, passZone, playerId, 1000));
            }
        });

        if (busInner) {
            busInner.querySelectorAll('.buu_card').forEach(pEl => {
                const pId = Number(pEl.dataset.id);
                if (!handledIds.has(pId)) {
                    this.clearDraftDataset(pEl);
                    animPromises.push(this.animateCardToHiddenZone(pEl, passZone, playerId, 1000));
                }
            });
        }

        // 3. Move bus to Departed
        if (busEl) {
            this.clearDraftDataset(busEl);
            busEl.classList.remove('buu_selected', 'buu_selectable', 'buu_stalled-visual', 'buu_draft-placed', 'buu_draft-selected', 'buu_draft-departed', 'buu_unselectable-visual');
            if (depZone) {
                animPromises.push(this.animateSlideAndAttach(busEl, depZone, { duration: 1100 }));
            }
        }

        this.bga.sounds.play('move');
        await Promise.all(animPromises);
        this.updatePlayerCounts();

        if (this.gamedatas) {
            if (!this.gamedatas.departed_buses) this.gamedatas.departed_buses = [];
            const bIdNum = Number(busId);
            if (!this.gamedatas.departed_buses.some(b => Number(b.id || b.card_id) === bIdNum)) {
                this.gamedatas.departed_buses.push({
                    id: bIdNum,
                    type: 'bus',
                    type_arg: this.getCardTypeArg(bIdNum),
                    location: 'departed_buses',
                    location_arg: Number(playerId)
                });
            }
        }

        // 4. Cleanup stack and toggle, and smoothly reflow remaining platform buses
        const platformBeforeRects = this.captureCardRects('#platform .buu_bus-stack');
        if (toggleEl) toggleEl.remove();
        if (stackEl) stackEl.remove();
        if (busInner) busInner.remove();

        if (args.platform_buses) {
            if (this.gamedatas) {
                this.gamedatas.platform_buses = args.platform_buses;
            }
            const platformEl = document.getElementById('platform');
            args.platform_buses.forEach(bus => {
                const sEl = document.getElementById(`bus-stack-${bus.id}`);
                if (sEl && platformEl) {
                    platformEl.appendChild(sEl);
                }
            });
        }
        await this.animateFlipElements(platformBeforeRects, 640);
    }

    async notif_corrupterSwap(args) {
        const playerId = args.player_id;
        const isMe = playerId == this.bga.players.getCurrentPlayerId();
        if (args.hand_counts) {
            this.updatePlayerHandCounts(playerId, args.hand_counts);
        }

        const playerBoardEl = this.getPlayerBoardElement(playerId);
        let handEl = document.getElementById(`card-${args.hand_card_id}`);
        let targetEl = document.getElementById(`card-${args.target_card_id}`);

        const newLoc = args.hand_card_data ? (args.hand_card_data.location || args.hand_card_data.card_location) : null;
        const newLocArg = args.hand_card_data ? Number(args.hand_card_data.location_arg ?? args.hand_card_data.card_location_arg ?? 0) : 0;

        if (this.gamedatas?.platform_passengers) {
            this.gamedatas.platform_passengers = this.gamedatas.platform_passengers.filter(
                p => Number(p.id || p.card_id) !== Number(args.target_card_id)
            );
            if (newLoc === 'in_bus' && newLocArg > 0 && args.hand_card_data) {
                this.gamedatas.platform_passengers.push(args.hand_card_data);
            }
        }
        if (this.gamedatas?.waiting_room) {
            this.gamedatas.waiting_room = this.gamedatas.waiting_room.filter(
                c => Number(c.id || c.card_id) !== Number(args.target_card_id)
            );
            if (newLoc === 'waiting_room' && args.hand_card_data) {
                this.gamedatas.waiting_room.push(args.hand_card_data);
            }
        }

        this.selectCard(args.hand_card_id, false);
        this.selectCard(args.target_card_id, false);

        // Determine destination container & grid coordinates for hand card
        let destContainer = null;
        let destCol = null;
        let destRow = null;
        if (newLoc === 'waiting_room') {
            destContainer = document.getElementById('waiting-room');
            const col = Math.floor(newLocArg / 10);
            const row = newLocArg % 10;
            destCol = col ? String(col) : '';
            destRow = row ? String(row) : '';
        } else if (newLoc === 'in_bus' && newLocArg > 0) {
            destContainer = document.getElementById(`bus-${newLocArg}-inner`);
        } else if (targetEl && targetEl.parentElement) {
            destContainer = targetEl.parentElement;
            if (destContainer.id === 'waiting-room') {
                destCol = targetEl.style.gridColumn || '';
                destRow = targetEl.style.gridRow || '';
            }
        }

        const animPromises = [];

        // Capture exact DOM sibling position of targetEl BEFORE removing/moving it so handEl lands in the exact same slot (e.g. position 3 inside a bus)
        const targetInsertBefore = (targetEl && destContainer && targetEl.parentElement === destContainer)
            ? targetEl.nextSibling
            : null;
        const handNextSibling = (isMe && handEl && handEl.parentElement && (handEl.parentElement.id === 'my-hand-passengers' || handEl.parentElement.id === 'my-hand-buses'))
            ? handEl.nextSibling
            : null;
        const targetFromRect = (targetEl && !targetEl.closest('.hide-zone') && this.areAnimationsActive())
            ? targetEl.getBoundingClientRect()
            : null;
        const handFromRect = (handEl && !handEl.closest('.hide-zone') && this.areAnimationsActive())
            ? handEl.getBoundingClientRect()
            : (playerBoardEl ? playerBoardEl.getBoundingClientRect() : null);

        // 1. Move/remove target card out of destContainer FIRST (freeing its exact slot immediately)
        if (targetEl) {
            targetEl.classList.remove('buu_selected', 'buu_selectable', 'buu_unselectable-visual');
            if (isMe) {
                const type = this.getCardType(args.target_card_id);
                const containerId = type === 'bus' ? 'my-hand-buses' : 'my-hand-passengers';
                const handContainer = document.getElementById(containerId);
                if (handContainer && targetEl.parentElement !== handContainer) {
                    const validHandInsert = (handNextSibling && handNextSibling.parentElement === handContainer) ? handNextSibling : null;
                    if (validHandInsert) {
                        handContainer.insertBefore(targetEl, validHandInsert);
                    } else {
                        handContainer.appendChild(targetEl);
                    }
                    this.sanitizeCardStyle(targetEl, false);
                    if (targetFromRect) {
                        animPromises.push(this.animateGhostFlight(targetEl, targetFromRect, 960));
                    }
                }
            } else {
                const targetSnapshot = (targetFromRect && playerBoardEl) ? targetEl.cloneNode(true) : null;
                targetEl.remove();
                if (targetSnapshot && targetFromRect && playerBoardEl) {
                    animPromises.push(this.animateGhostExit(targetSnapshot, targetFromRect, playerBoardEl, 960));
                }
            }
        }

        // 2. Insert hand card into the exact slot vacated by targetEl
        if (destContainer) {
            const destIsGrid = destContainer.id === 'waiting-room' || destContainer.id === 'garage';
            const validDestInsert = (targetInsertBefore && targetInsertBefore.parentElement === destContainer) ? targetInsertBefore : null;

            if (!handEl && args.hand_card_data) {
                const posArg = newLoc === 'waiting_room' ? newLocArg : null;
                this.createCardElement(args.hand_card_data, destContainer.id, posArg);
                handEl = document.getElementById(`card-${args.hand_card_id}`);
                this.addTooltipForCard(handEl);
                if (handEl) {
                    if (validDestInsert) {
                        destContainer.insertBefore(handEl, validDestInsert);
                    }
                    this.sanitizeCardStyle(handEl, destIsGrid);
                    if (destIsGrid && destCol !== null) {
                        handEl.style.gridColumn = destCol;
                        handEl.style.gridRow = destRow;
                    }
                    if (handFromRect) {
                        animPromises.push(this.animateGhostFlight(handEl, handFromRect, 1000));
                    }
                }
            } else if (handEl) {
                handEl.classList.remove('buu_selected', 'buu_selectable', 'buu_unselectable-visual');
                if (handEl.parentElement === destContainer) {
                    this.sanitizeCardStyle(handEl, destIsGrid);
                    if (destIsGrid && destCol !== null) {
                        handEl.style.gridColumn = destCol;
                        handEl.style.gridRow = destRow;
                    }
                } else {
                    if (validDestInsert) {
                        destContainer.insertBefore(handEl, validDestInsert);
                    } else {
                        destContainer.appendChild(handEl);
                    }
                    this.sanitizeCardStyle(handEl, destIsGrid);
                    if (destIsGrid && destCol !== null) {
                        handEl.style.gridColumn = destCol;
                        handEl.style.gridRow = destRow;
                    }
                    if (handFromRect) {
                        animPromises.push(this.animateGhostFlight(handEl, handFromRect, 960));
                    }
                }
            }
        }

        this.bga.sounds.play('move');
        await Promise.all(animPromises);

        this.clearDraftDataset(handEl);
        this.clearDraftDataset(targetEl);
        this.updateStalledLoversVisuals();
        this.updatePlayerCounts();
    }

    async notif_busPlaced(args) {
        const playerId = args.player_id;
        if (args.hand_counts) {
            this.updatePlayerHandCounts(playerId, args.hand_counts);
        }
        if (this.gamedatas && args.bus_data) {
            const bId = Number(args.bus_data.id || args.bus_data.card_id);
            if (this.gamedatas.garage) {
                this.gamedatas.garage = this.gamedatas.garage.filter(b => Number(b.id || b.card_id) !== bId);
            }
            if (this.gamedatas.departed_buses) {
                this.gamedatas.departed_buses = this.gamedatas.departed_buses.filter(b => Number(b.id || b.card_id) !== bId);
            }
            if (!this.gamedatas.platform_buses) this.gamedatas.platform_buses = [];
            if (!this.gamedatas.platform_buses.some(b => Number(b.id || b.card_id) === bId)) {
                this.gamedatas.platform_buses.push(args.bus_data);
            }
        }
        if (this.gamedatas && args.star_data) {
            if (!this.gamedatas.platform_passengers) this.gamedatas.platform_passengers = [];
            const sId = Number(args.star_data.id || args.star_data.card_id);
            if (!this.gamedatas.platform_passengers.some(p => Number(p.id || p.card_id) === sId)) {
                this.gamedatas.platform_passengers.push(args.star_data);
            }
        }

        const busId = args.bus_data ? (args.bus_data.id || args.bus_data.card_id) : args.card_id;
        const { stackEl, innerEl } = this.ensureBusStack(busId);
        let busEl = document.getElementById(`card-${busId}`);

        this.bga.sounds.play('move');
        if (busEl) {
            busEl.classList.remove('buu_selected', 'buu_selectable', 'buu_unselectable-visual');
            const orderEl = busEl.querySelector('.buu_card-selection-order');
            if (orderEl) orderEl.textContent = '';

            if (busEl.parentElement !== stackEl) {
                await this.animateSlideAndAttach(busEl, stackEl, { duration: 1000, insertBefore: innerEl });
            } else {
                stackEl.insertBefore(busEl, innerEl);
                busEl.style.gridColumn = '';
                busEl.style.gridRow = '';
            }
        } else if (args.bus_data) {
            this.createCardElement(args.bus_data, `bus-stack-${busId}`);
            busEl = document.getElementById(`card-${busId}`);
            if (busEl) {
                stackEl.insertBefore(busEl, innerEl);
                this.addTooltipForCard(busEl);
                await this.animateSlideIn(busEl, this.getPlayerBoardElement(playerId), 1040);
            }
        }

        this.clearDraftDataset(document.getElementById(`card-${busId}`));
        this.updatePlayerCounts();
    }

    async notif_busSelected(args) {
        this.bga.sounds.play('move');
        const isMe = args.player_id == this.getCurrentPlayerId();
        if (!isMe && args.card_id && this.areAnimationsActive()) {
            const stackEl = document.getElementById(`bus-stack-${args.card_id}`);
            const busEl = document.getElementById(`card-${args.card_id}`);
            if (stackEl && busEl) {
                stackEl.classList.add('buu_selected-stack');
                busEl.classList.add('buu_selected');
                await new Promise(resolve => setTimeout(resolve, 840));
                stackEl.classList.remove('buu_selected-stack');
                busEl.classList.remove('buu_selected');
            }
        }
    }

    async notif_passengerBoarded(args) {
        if (this.gamedatas?.waiting_room) {
            this.gamedatas.waiting_room = this.gamedatas.waiting_room.filter(c => Number(c.id) !== Number(args.passenger_id));
        }
        if (this.gamedatas?.platform_passengers && args.passenger_data) {
            this.gamedatas.platform_passengers.push(args.passenger_data);
        }
        await this.handleBoarding(args.bus_id, [args.passenger_id], 920);
    }

    async notif_passengerPlayed(args) {
        const playerId = args.player_id;
        const pId = args.passenger_id;
        if (args.hand_counts) {
            this.updatePlayerHandCounts(playerId, args.hand_counts);
        }
        if (this.gamedatas?.platform_passengers && args.passenger_data) {
            this.gamedatas.platform_passengers.push(args.passenger_data);
        }

        let pEl = document.getElementById(`card-${pId}`);
        if (!pEl && args.passenger_data) {
            const busEl = document.getElementById(`card-${args.bus_id}`);
            let inner = document.getElementById(`bus-${args.bus_id}-inner`);
            if (!inner && busEl) {
                const stack = busEl.parentElement;
                stack.insertAdjacentHTML('beforeend', `<div id="bus-${args.bus_id}-inner" class="buu_bus-inner"></div>`);
                inner = document.getElementById(`bus-${args.bus_id}-inner`);
            }
            if (inner) {
                this.createCardElement(args.passenger_data, inner.id);
                pEl = document.getElementById(`card-${pId}`);
                this.addTooltipForCard(pEl);
                this.bga.sounds.play('move');
                await this.animateSlideIn(pEl, this.getPlayerBoardElement(playerId), 960);
                this.updateStalledLoversVisuals();
                this.updatePlayerCounts();
                return;
            }
        }
        await this.handleBoarding(args.bus_id, [pId], 920);
        this.updatePlayerCounts();
    }

    async notif_busDeparted(args) {
        const playerId = args.player_id;
        const busId = args.bus_id;
        const isMe = playerId == this.getCurrentPlayerId();

        if (this.gamedatas?.platform_passengers) {
            this.gamedatas.platform_passengers = this.gamedatas.platform_passengers.filter(
                p => Number(p.location_arg || p.card_location_arg) !== Number(busId)
            );
        }

        if (!isMe) {
            this.showBusDepartedPopup(busId, args.passenger_ids || []);
        }

        const busEl = document.getElementById(`card-${busId}`);
        const stackEl = document.getElementById(`bus-stack-${busId}`);
        const toggleEl = document.getElementById(`bus-toggle-${busId}`);
        const innerEl = document.getElementById(`bus-${busId}-inner`);
        const passZone = document.getElementById(`passengers-zone-${playerId}`);
        const depZone = document.getElementById('departed-buses-zone');

        const animPromises = [];

        // 1. Move passengers out of the stack (flying to player board for observers)
        (args.passenger_ids || []).forEach(pId => {
            const pEl = document.getElementById(`card-${pId}`);
            if (pEl) {
                this.clearDraftDataset(pEl);
                animPromises.push(this.animateCardToHiddenZone(pEl, passZone, playerId, 1000));
            }
        });

        // 2. Move bus to Departed
        if (busEl) {
            this.clearDraftDataset(busEl);
            busEl.classList.remove('buu_selected', 'buu_selectable', 'buu_stalled-visual', 'buu_draft-placed', 'buu_draft-selected', 'buu_draft-departed', 'buu_unselectable-visual');
            if (depZone) {
                animPromises.push(this.animateSlideAndAttach(busEl, depZone, { duration: 1100 }));
            }
        }

        this.bga.sounds.play('move');
        await Promise.all(animPromises);
        this.updatePlayerCounts();

        if (this.gamedatas) {
            if (!this.gamedatas.departed_buses) this.gamedatas.departed_buses = [];
            const bIdNum = Number(busId);
            if (!this.gamedatas.departed_buses.some(b => Number(b.id || b.card_id) === bIdNum)) {
                this.gamedatas.departed_buses.push({
                    id: bIdNum,
                    type: 'bus',
                    type_arg: this.getCardTypeArg(bIdNum),
                    location: 'departed_buses',
                    location_arg: Number(playerId)
                });
            }
        }

        // 3. Cleanup stack and toggle, and smoothly reflow remaining platform buses
        const platformBeforeRects = this.captureCardRects('#platform .buu_bus-stack');
        if (toggleEl) toggleEl.remove();
        if (stackEl) stackEl.remove();
        if (innerEl) innerEl.remove();

        // 4. Re-arrange remaining buses in platform
        if (args.platform_buses) {
            if (this.gamedatas) {
                this.gamedatas.platform_buses = args.platform_buses;
            }
            const platformEl = document.getElementById('platform');
            args.platform_buses.forEach(bus => {
                const sEl = document.getElementById(`bus-stack-${bus.id}`);
                if (sEl && platformEl) {
                    platformEl.appendChild(sEl);
                }
            });
        }
        await this.animateFlipElements(platformBeforeRects, 640);
    }

    async notif_passengerToUnhappies(args) {
        if (this.gamedatas?.platform_passengers) {
            this.gamedatas.platform_passengers = this.gamedatas.platform_passengers.filter(
                p => Number(p.id || p.card_id) !== Number(args.passenger_id)
            );
        }
        const pEl = document.getElementById(`card-${args.passenger_id}`);
        const unhappiesZone = document.getElementById(`unhappies-zone-${args.player_id}`);
        this.bga.sounds.play('move');
        if (pEl) {
            this.clearDraftDataset(pEl);
            await this.animateCardToHiddenZone(pEl, unhappiesZone, args.player_id, 960);
        }
        this.updatePlayerCounts();
    }

    notif_busStalled(args) {
        const busColorId = args && args.bus_id ? Math.floor(this.getCardTypeArg(args.bus_id) / 10) : 0;
        const colorName = this.getColorName(busColorId);
        const msg = colorName
            ? _('${color} Bus stalled! A Lover is missing their partner.').replace('${color}', colorName)
            : _('Bus stalls! A Lover is missing their partner.');
        this.bga.gameui.showMessage(msg, 'info');
    }

    async notif_garageRefilled(args) {
        const garageEl = document.getElementById('garage');
        const garageDeckEl = document.getElementById('garage-deck');
        const garageDeckCountEl = document.getElementById('garage-deck-count');

        if (args.deck_counts && garageDeckCountEl) {
            garageDeckCountEl.textContent = String(Number(args.deck_counts.bus ?? 0));
        }

        const garageList = args.garage ? [...args.garage] : (args.newBuses ? [...args.newBuses] : []);
        garageList.sort((a, b) => Number(a.location_arg || a.card_location_arg || 0) - Number(b.location_arg || b.card_location_arg || 0));

        if (args.garage && this.gamedatas) {
            this.gamedatas.garage = garageList;
        }

        this.bga.sounds.play('move');

        if (garageEl) {
            const validIds = new Set(garageList.map(b => Number(b.id || b.card_id)));

            // Step 1: Slide existing buses smoothly down to their new rows
            const beforeRects = this.captureCardRects('#garage .buu_card');
            if (args.garage) {
                garageEl.querySelectorAll('.buu_card').forEach(el => {
                    if (!validIds.has(Number(el.dataset.id))) {
                        el.remove();
                    }
                });
            }

            const newBusesToCreate = [];
            garageList.forEach(bus => {
                const bId = Number(bus.id || bus.card_id);
                const pos = Number(bus.location_arg || bus.card_location_arg || 0);
                const existingEl = document.getElementById(`card-${bId}`);
                if (existingEl && existingEl.parentElement === garageEl) {
                    this.selectCard(bId, false);
                    this.clearDraftDataset(existingEl);
                    existingEl.classList.remove('buu_selected', 'buu_selectable', 'buu_unselectable-visual');
                    existingEl.style.gridColumn = '1';
                    existingEl.style.gridRow = pos >= 1 && pos <= 4 ? String(pos) : '';
                } else {
                    newBusesToCreate.push(bus);
                }
            });

            await this.animateFlipElements(beforeRects, 800);

            // Step 2: Slide newly drawn buses from the Garage Deck into the empty slots
            const newBusPromises = [];
            newBusesToCreate.forEach(bus => {
                const bId = Number(bus.id || bus.card_id);
                const pos = Number(bus.location_arg || bus.card_location_arg || 0);
                let el = document.getElementById(`card-${bId}`);
                if (!el) {
                    this.createCardElement(bus, 'garage', pos);
                    el = document.getElementById(`card-${bId}`);
                    this.addTooltipForCard(el);
                    if (el && garageDeckEl) {
                        newBusPromises.push(this.animateSlideIn(el, garageDeckEl, 880));
                    }
                } else {
                    newBusPromises.push(this.animateSlideAndAttach(el, garageEl, {
                        duration: 840,
                        gridColumn: '1',
                        gridRow: pos >= 1 && pos <= 4 ? String(pos) : '',
                    }));
                }
            });

            if (newBusPromises.length > 0) {
                await Promise.all(newBusPromises);
            }
        }

        if (args.deck_counts) {
            this.updateDeckVisuals(args.deck_counts);
        }

        const activeState = this.bga.states.getCurrentPlayerStateName();
        if (activeState === 'RefillHand' && this.bga.players.isActive()) {
            this.setSelectable('bus', true, 'garage');
        }
    }

    async notif_starUsed(args) {
        const playerId = args.player_id;
        if (args.hand_counts) {
            this.updatePlayerHandCounts(playerId, args.hand_counts);
        }

        if (this.gamedatas && args.bus_data) {
            const bId = Number(args.bus_data.id || args.bus_data.card_id);
            if (this.gamedatas.garage) {
                this.gamedatas.garage = this.gamedatas.garage.filter(b => Number(b.id || b.card_id) !== bId);
            }
            if (this.gamedatas.departed_buses) {
                this.gamedatas.departed_buses = this.gamedatas.departed_buses.filter(b => Number(b.id || b.card_id) !== bId);
            }
            if (!this.gamedatas.platform_buses) this.gamedatas.platform_buses = [];
            if (!this.gamedatas.platform_buses.some(b => Number(b.id || b.card_id) === bId)) {
                this.gamedatas.platform_buses.push(args.bus_data);
            }
        }
        if (this.gamedatas && args.star_data) {
            if (!this.gamedatas.platform_passengers) this.gamedatas.platform_passengers = [];
            const sId = Number(args.star_data.id || args.star_data.card_id);
            if (!this.gamedatas.platform_passengers.some(p => Number(p.id || p.card_id) === sId)) {
                this.gamedatas.platform_passengers.push(args.star_data);
            }
        }

        this.bga.sounds.play('move');

        // 1. Move bus to platform (animating from Garage / Departed Buses for observers)
        const { stackEl, innerEl } = this.ensureBusStack(args.bus_id);
        let busEl = document.getElementById(`card-${args.bus_id}`);
        if (busEl) {
            busEl.classList.remove('buu_selected', 'buu_selectable', 'buu_unselectable-visual');
            if (busEl.parentElement !== stackEl) {
                await this.animateSlideAndAttach(busEl, stackEl, { duration: 1000, insertBefore: innerEl });
            } else {
                stackEl.insertBefore(busEl, innerEl);
                busEl.style.gridColumn = '';
                busEl.style.gridRow = '';
            }
        } else if (args.bus_data) {
            this.createCardElement(args.bus_data, `bus-stack-${args.bus_id}`);
            busEl = document.getElementById(`card-${args.bus_id}`);
            if (busEl) {
                stackEl.insertBefore(busEl, innerEl);
                this.addTooltipForCard(busEl);
                await this.animateSlideIn(busEl, this.getPlayerBoardElement(playerId), 1000);
            }
        }
        this.clearDraftDataset(document.getElementById(`card-${args.bus_id}`));

        // 2. Move Star card into the bus
        let starEl = document.getElementById(`card-${args.star_id}`);
        if (!starEl && args.star_data) {
            this.createCardElement(args.star_data, `bus-${args.bus_id}-inner`);
            starEl = document.getElementById(`card-${args.star_id}`);
            this.addTooltipForCard(starEl);
            if (starEl) {
                await this.animateSlideIn(starEl, this.getPlayerBoardElement(playerId), 920);
            }
        } else if (starEl) {
            this.selectCard(args.star_id, false);
            this.clearDraftDataset(starEl);
            starEl.classList.remove('buu_selected', 'buu_selectable', 'buu_unselectable-visual');
            if (starEl.parentElement !== innerEl) {
                await this.animateSlideAndAttach(starEl, innerEl, { duration: 920 });
            } else {
                starEl.style.gridColumn = '';
                starEl.style.gridRow = '';
            }
        }

        this.updatePlayerCounts();
    }

    async notif_handRefilled(args) {
        const playerId = args.player_id;
        const isMe = playerId == this.bga.players.getCurrentPlayerId();
        if (args.hand_counts) {
            this.updatePlayerHandCounts(playerId, args.hand_counts);
        }

        const playerBoardEl = this.getPlayerBoardElement(playerId);
        const animPromises = [];

        this.bga.sounds.play('move');
        (args.card_ids || []).forEach(cardId => {
            if (this.gamedatas?.waiting_room) {
                this.gamedatas.waiting_room = this.gamedatas.waiting_room.filter(c => Number(c.id || c.card_id) !== Number(cardId));
            }
            if (this.gamedatas?.garage) {
                this.gamedatas.garage = this.gamedatas.garage.filter(c => Number(c.id || c.card_id) !== Number(cardId));
            }
            const el = document.getElementById(`card-${cardId}`);
            if (el) {
                this.selectCard(cardId, false);
                this.clearDraftDataset(el);
                el.classList.remove('buu_selected', 'buu_selectable', 'buu_unselectable-visual');

                if (isMe) {
                    const type = this.getCardType(cardId);
                    const containerId = type === 'bus' ? 'my-hand-buses' : 'my-hand-passengers';
                    const handContainer = document.getElementById(containerId);
                    if (handContainer && el.parentElement !== handContainer) {
                        animPromises.push(this.animateSlideAndAttach(el, handContainer, { duration: 840 }));
                    } else {
                        el.style.gridColumn = '';
                        el.style.gridRow = '';
                    }
                } else {
                    animPromises.push(this.animateSlideOutAndDestroy(el, playerBoardEl, 920));
                }
            }
        });

        if (animPromises.length > 0) {
            await Promise.all(animPromises);
        }
        this.updatePlayerCounts();
    }

    syncWaitingRoomDom(waitingRoomCards) {
        if (!Array.isArray(waitingRoomCards)) return [];
        if (this.gamedatas) {
            this.gamedatas.waiting_room = waitingRoomCards;
        }
        const wrContainer = document.getElementById('waiting-room');
        const createdEls = [];
        waitingRoomCards.forEach(card => {
            const cardId = card.id || card.card_id;
            const locArg = Number(card.location_arg !== undefined ? card.location_arg : card.card_location_arg);
            let el = document.getElementById(`card-${cardId}`);
            if (!el) {
                this.createCardElement(card, 'waiting-room', locArg);
                el = document.getElementById(`card-${cardId}`);
                this.addTooltipForCard(el);
                if (el) createdEls.push(el);
            }
            if (el) {
                this.selectCard(cardId, false);
                this.clearDraftDataset(el);
                el.classList.remove('buu_selected', 'buu_selectable', 'buu_unselectable-visual');
                if (wrContainer && el.parentElement !== wrContainer) {
                    wrContainer.appendChild(el);
                }
                const col = Math.floor(locArg / 10);
                const row = locArg % 10;
                el.style.gridColumn = String(col);
                el.style.gridRow = String(row);
            }
        });
        return createdEls;
    }

    async notif_babiesPrioritized(args) {
        this.bga.sounds.play('move');
        if (args.waitingRoom) {
            const beforeRects = this.captureCardRects('#waiting-room .buu_card');
            this.syncWaitingRoomDom(args.waitingRoom);
            await this.animateFlipElements(beforeRects, 840);
        }
    }

    async notif_waitingRoomSlid(args) {
        this.bga.sounds.play('move');
        if (args.waitingRoom) {
            const beforeRects = this.captureCardRects('#waiting-room .buu_card');
            this.syncWaitingRoomDom(args.waitingRoom);
            await this.animateFlipElements(beforeRects, 840);
        }
    }

    async notif_waitingRoomRefilled(args) {
        const wrDeckEl = document.getElementById('waiting-room-deck');
        const wrDeckCountEl = document.getElementById('waiting-room-deck-count');

        if (args.deck_counts && wrDeckCountEl) {
            wrDeckCountEl.textContent = String(Number(args.deck_counts.passenger ?? 0));
        }

        this.bga.sounds.play('move');
        const beforeRects = this.captureCardRects('#waiting-room .buu_card');
        let createdEls = [];

        if (args.waitingRoom) {
            createdEls = this.syncWaitingRoomDom(args.waitingRoom);
        } else if (args.newCards) {
            if (this.gamedatas) {
                if (!this.gamedatas.waiting_room) this.gamedatas.waiting_room = [];
                this.gamedatas.waiting_room.push(...args.newCards);
            }
            args.newCards.forEach(card => {
                const cardId = card.id || card.card_id;
                if (!document.getElementById(`card-${cardId}`)) {
                    this.createCardElement(card, 'waiting-room', card.location_arg);
                    const el = document.getElementById(`card-${cardId}`);
                    this.addTooltipForCard(el);
                    if (el) createdEls.push(el);
                }
            });
        }

        const animPromises = [this.animateFlipElements(beforeRects, 800)];
        if (wrDeckEl && createdEls.length > 0) {
            createdEls.forEach(el => {
                animPromises.push(this.animateSlideIn(el, wrDeckEl, 880));
            });
        }
        await Promise.all(animPromises);

        if (args.deck_counts) {
            this.updateDeckVisuals(args.deck_counts);
        }

        // If current player is refilling hand, mark these new passengers as selectable
        const activeState = this.bga.states.getCurrentPlayerStateName();
        if (activeState === 'RefillHand' && this.bga.players.isActive()) {
            this.setSelectable('passenger', true, 'waiting-room');
        }
    }

    async handleBoarding(busId, passengerIds, duration = 920) {
        const busEl = document.getElementById(`card-${busId}`);
        if (busEl) {
            let inner = document.getElementById(`bus-${busId}-inner`);
            if (!inner) {
                const stack = busEl.parentElement;
                stack.insertAdjacentHTML('beforeend', `<div id="bus-${busId}-inner" class="buu_bus-inner"></div>`);
                inner = document.getElementById(`bus-${busId}-inner`);
            }
            this.bga.sounds.play('move');
            for (const pId of passengerIds) {
                const pEl = document.getElementById(`card-${pId}`);
                if (pEl) {
                    this.selectCard(pId, false);
                    this.clearDraftDataset(pEl);
                    pEl.classList.remove('buu_selected', 'buu_selectable', 'buu_unselectable-visual');
                    if (pEl.parentElement !== inner) {
                        await this.animateSlideAndAttach(pEl, inner, { duration });
                    } else {
                        pEl.style.gridColumn = '';
                        pEl.style.gridRow = '';
                    }
                }
            }
            this.updateStalledLoversVisuals();
        }
    }

    clearBoard() {
        // Clear card zones
        document.getElementById('my-hand-buses').innerHTML = '';
        document.getElementById('my-hand-passengers').innerHTML = '';
        document.getElementById('waiting-room').innerHTML = '';
        document.getElementById('platform').innerHTML = '';
        
        const departedBusesZone = document.getElementById('departed-buses-zone');
        if (departedBusesZone) departedBusesZone.innerHTML = '';

        // Clear player boards for all players
        Object.keys(this.gamedatas.players).forEach(pId => {
            const passengersZone = document.getElementById(`passengers-zone-${pId}`);
            if (passengersZone) passengersZone.innerHTML = '';
            
            const unhappiesZone = document.getElementById(`unhappies-zone-${pId}`);
            if (unhappiesZone) unhappiesZone.innerHTML = '';
            
            const unhappyCounter = document.getElementById(`unhappy-counter-${pId}`);
            if (unhappyCounter) unhappyCounter.textContent = '0';
        });
        
        // Also remove any residual card elements floating in the DOM
        document.querySelectorAll('.buu_card').forEach(el => el.remove());

        if (this.gamedatas) {
            this.gamedatas.platform_buses = [];
            this.gamedatas.platform_passengers = [];
            this.gamedatas.passengers_zone = [];
            this.gamedatas.unhappies_zone = [];
            this.gamedatas.departed_buses = [];
        }
        this.updatePlayerCounts();
    }

    notif_scoring(args) {
        // Update the score counters in the BGA top panel (detailed table is shown via native BGA tableWindow)
        Object.keys(args.new_scores).forEach(pId => {
            const scoreCounter = this.bga.playerPanels.getScoreCounter(pId);
            if (scoreCounter) {
                scoreCounter.toValue(args.new_scores[pId]);
            }
        });
    }

    notif_newRound(args) {
        this.clearBoard();
        if (args.deck_counts) {
            this.updateDeckVisuals(args.deck_counts);
        }
        if (args.all_hand_counts) {
            this.updateAllPlayersHandCounts(args.all_hand_counts);
        }
        if (this.gamedatas) {
            this.gamedatas.garage = args.garage || [];
            this.gamedatas.waiting_room = args.waiting_room || [];
        }
        
        // Render garage
        (args.garage || []).forEach(card => this.createCardElement(card, 'garage', card.location_arg || card.card_location_arg));
        
        // Render waiting room
        (args.waiting_room || []).forEach(card => {
            this.createCardElement(card, 'waiting-room', card.location_arg);
        });

        this.setupTooltips();
    }

    notif_newHand(args) {
        // Clear any old hand elements just in case
        document.getElementById('my-hand-buses').innerHTML = '';
        document.getElementById('my-hand-passengers').innerHTML = '';
        if (this.gamedatas) {
            this.gamedatas.hand = args.hand || [];
        }
        
        // Render new hand
        (args.hand || []).forEach(card => {
            const containerId = card.type === 'bus' ? 'my-hand-buses' : 'my-hand-passengers';
            this.createCardElement(card, containerId);
        });

        this.setupTooltips();
        this.updatePlayerCounts();
        if (this.draftManager) {
            this.draftManager.reset();
        }
        if (this.activeBus) {
            this.activeBus.updateButtons();
        }
    }
}