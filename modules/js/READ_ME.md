# Client-Side JavaScript (`modules/js/`)

This directory contains the client-side ES Modules (ESM) responsible for rendering the board, managing the interactive turn draft, running card movement animations, and synchronizing notifications from the server.

## Files in this Directory

- **`Game.js`**:
  - Main game controller registered with the BGA framework.
  - Imports `bga-animations` (`1.x`) via `globalThis.importEsmLib('bga-animations', '1.x')` and initializes `this.animationManager` in `setup()` to respect BGA animation preferences and instant replays.
  - Builds the localized DOM layout (`#my-hand-passengers`, `#my-hand-buses`, `#order-hand-btn`, `#waiting-room`, `#platform`, `#garage`, `#departed-buses-zone`, per-player `#passengers-zone-X` / `#unhappies-zone-X`, and player panel counters for `Passenger`, `Unhappy`, `Hand Passengers`, and `Hand Bus(es)`).
  - Evaluates card eligibility and selectability at every sub-phase of a turn (`refreshTurnSelectability()`, `getEligibleWaitingRoomPassengerIds()`, `getFrontWaitingRoomRefillIds()`, `getEligiblePenaltyHandIds()`, `canBusAcceptAnyBoarding()`, `getEligibleBusesForHandCard()`, `getBusDepartureInfo()`), dimming ineligible cards with `opacity: 0.45` (`.buu_unselectable-visual`, no grayscale) and highlighting eligible ones with `.buu_selectable`.
  - **Rich Log Formatting & i18n:**
    - `bgaFormatText(log, args)`, `formatCardLogHtml(card)`, and `getLogAbilityName(abilityId)` render inline color-coded badges with miniature sprites (`.buu_log-card`, decoupled from `.buu_card`) for all `*_log` notification payloads using translatable templates (`_('${color} Bus (${capacity})')`, `_('${color} ${passenger}')`).
    - `setupTooltips()` and `addTooltipForCard()` translate both `material.inc.php` passenger strings (`_(data.name)`, `_(data.description)`) and bus capacity labels via `_()`.
  - **Animation Engine:**
    - `captureCardRects()` & `animateFlipElements()`: Center-to-center FLIP transitions (Web Animations API with safe `_buuOrigZIndex` restoration on rapid clicks) used for Waiting Room / Babies / Garage downward sliding (`800–840 ms`), platform reflow (`640 ms`), `orderHandPassengers()` (`260 ms`), and active-player `TurnDraftManager` clicks (`280 ms`).
    - `animateGhostFlight()` & `animateGhostExit()`: Places the real DOM card directly in its exact final container, sibling index (`insertBefore`), and CSS Grid cell with `sanitizeCardStyle()`, while a `position: fixed; z-index: 9000` visual clone glides from origin to destination—preventing overlap or placeholder glitches in CSS Grid (`#waiting-room`, `#garage`) and negative-margin accordion stacks (`.buu_bus-inner`).
    - `animateSlideAndAttach()`, `animateSlideIn()`, `animateSlideOutAndDestroy()`, and `animateCardToHiddenZone()`: High-level async helpers used by sequential `async notif_*` handlers (`setupPromiseNotifications({ minDuration: 500, minDurationNoText: 1 })`, `~840–1100 ms` per move) so observers and replays clearly follow every card movement step-by-step (skipping redundant re-animation for cards already moved by the active player's draft).
  - Provides UI helpers such as `orderHandPassengers()`, `updatePlayerHandCounts()`, `updateAllPlayersHandCounts()`, `updateStalledLoversVisuals()`, `addTooltipForCard()`, and `showBusDepartedPopup()` (`2700 ms` visible + `250 ms` fadeout).
  - Handles all real-time server notifications (`notif_*`), updating score counters on `notif_scoring` (while BGA's native `tableWindow` renders the round scoring table) and keeping `this.gamedatas` synchronized with the live DOM.
- **`TurnDraftManager.js`**:
  - Manages the local draft state (`this.turnDraft`) and action history stack (`this.history`) during the active player's turn.
  - Records exact start-of-turn metadata (`saveOriginalPosition()` -> `originalParent`, `originalIndex`, `originalGridColumn`, `originalGridRow`) so `restoreAllDomCards()` deterministically restores exact child indices and sanitized styles on every replay, `undo()`, or `reset()`.
  - Applies Corrupter swaps in-place via `insertBefore` so swapped cards occupy the exact slot (e.g. position 3 inside a bus) rather than appending to the end.
  - Renders turn action buttons (`renderTurnControls()`), styling both **Finish boarding** and **Confirm Turn** as primary blue (`color: 'primary'`) alongside **Undo** and **Reset Turn**.
  - Wraps `updateVisuals()` and `reset()` with `captureCardRects()` / `animateFlipElements()` (`280 ms`) for smooth local card movement on every player click, Undo, and Reset Turn.
- **`States/`**:
  - Client-side state handlers registered in `Game.constructor()`. See `States/READ_ME.md` for details.
