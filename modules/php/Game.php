<?php
/**
 *------
 * BGA framework: Gregory Isabelli & Emmanuel Colin & BoardGameArena
 * BUUUUUUUS implementation : © Erickbond <perickpor@hotmail.com>
 *
 * This code has been produced on the BGA studio platform for use on http://boardgamearena.com.
 * See http://en.boardgamearena.com/#!doc/Studio for more information.
 * -----
 *
 * Game.php
 *
 * This is the main file for your game logic.
 *
 * In this PHP file, you are going to defines the rules of the game.
 */
declare(strict_types=1);

namespace Bga\Games\BUUUUUUUS;

require_once('Managers/StackManager.php');

use Bga\Games\BUUUUUUUS\Managers\CardManager;
use Bga\Games\BUUUUUUUS\Managers\StackManager;
use Bga\Games\BUUUUUUUS\States\ActiveBus;
use Bga\Games\BUUUUUUUS\States\WaitingRoom;
use Bga\Games\BUUUUUUUS\States\CorrupterSwap;
use Bga\Games\BUUUUUUUS\States\DrunkardChoice;
use Bga\Games\BUUUUUUUS\States\TravelersHand;
use Bga\Games\BUUUUUUUS\States\Penalty;
use Bga\Games\BUUUUUUUS\States\RefillHand;
use Bga\Games\BUUUUUUUS\States\NextPlayer;
use Bga\GameFramework\Components\Counters\PlayerCounter;

class Game extends \Bga\GameFramework\Table
{
    public CardManager $cards;

    public array $colors;
    public array $passenger_types;
    public array $bus_capacities;

    public function __construct()
    {
        parent::__construct();

        include(__DIR__ . '/../../material.inc.php');

        $this->cards = new CardManager($this);

        $this->initGameStateLabels([
            'round' => 10,
            'active_bus_id' => 11,
            'boarding_happened' => 12, // For Penalty phase
            'corrupter_swaps_pending' => 13,
            'bus_departed_during_corrupter' => 14,
            'corrupter_origin_state' => 15,
            'drunkard_bus_id' => 16,
            'last_corrupter_id' => 17,
            'round_end_trigger' => 18,
            'remaining_turns' => 19,
            'pending_boarding_passengers' => 20,
        ]);
    }

    /**
     * Debug: Simulate end of round conditions.
     * 1 bus left in garage, garage deck empty.
     */
    public function debug_testRoundEnd()
    {
        // 1. Empty the bus deck
        static::DbQuery("UPDATE card SET card_location='none' WHERE card_type='bus' AND card_location='deck'");
        
        // 2. Clear Garage and leave only 1 bus
        static::DbQuery("UPDATE card SET card_location='none' WHERE card_location='garage'");
        $this->cards->pickCard('bus', 'garage', 1); // Note: this might fail if deck was emptied.
        // Better: move one from 'none' back
        $bus = $this->getObjectFromDB("SELECT card_id FROM card WHERE card_type='bus' AND card_location='none' LIMIT 1");
        if ($bus) {
            $this->cards->moveCard((int)$bus['card_id'], 'garage', 1);
        }

        $this->bga->notify->all("message", clienttranslate('DEBUG: Round end conditions simulated (Garage almost empty)'), []);
    }

    /**
     * Compute and return the current game progression.
     */
    public function getGameProgression()
    {
        $round = (int) $this->getGameStateValue('round');
        $roundBase = ($round - 1) * 50; // 0 for Round 1, 50 for Round 2

        $roundEndTrigger = (int) $this->getGameStateValue('round_end_trigger');
        if ($roundEndTrigger !== 0) {
            // Extra turns phase
            $remainingTurns = (int) $this->getGameStateValue('remaining_turns');
            $playerCount = (int) $this->getUniqueValueFromDB("SELECT COUNT(*) FROM player");
            $extraTurnsTotal = $playerCount - 1;
            if ($extraTurnsTotal <= 0) $extraTurnsTotal = 1;
            
            $fraction = 1.0 - ($remainingTurns / $extraTurnsTotal);
            if ($fraction > 1.0) $fraction = 1.0;
            if ($fraction < 0.0) $fraction = 0.0;
            
            $progression = $roundBase + 45 + ($fraction * 5);
        } else {
            // Standard phase based on remaining buses in deck/garage
            $playerCount = (int) $this->getUniqueValueFromDB("SELECT COUNT(*) FROM player");
            $startingSupply = 16 - ($playerCount * 2);
            if ($startingSupply <= 0) $startingSupply = 10;
            
            $busesInSupply = (int) $this->getUniqueValueFromDB("SELECT COUNT(*) FROM card WHERE card_type = 'bus' AND card_location IN ('deck', 'garage')");
            $busesDrawn = $startingSupply - $busesInSupply;
            if ($busesDrawn < 0) $busesDrawn = 0;
            
            $fraction = $busesDrawn / $startingSupply;
            if ($fraction > 1.0) $fraction = 1.0;
            
            $progression = $roundBase + ($fraction * 45);
        }

        return (int) round($progression);
    }

    public function getCardLogData($card): ?array
    {
        if (!$card) {
            return null;
        }
        if (is_array($card)) {
            $type = $card['type'] ?? ($card['card_type'] ?? null);
            $typeArg = $card['type_arg'] ?? ($card['card_type_arg'] ?? null);
        } else {
            $type = $card->type ?? null;
            $typeArg = $card->type_arg ?? null;
        }
        if ($type === null || $typeArg === null) {
            return null;
        }
        return [
            'type' => (string) $type,
            'type_arg' => (int) $typeArg,
        ];
    }

    public function getCardsLogData(array $cards): array
    {
        $list = [];
        foreach ($cards as $card) {
            $data = $this->getCardLogData($card);
            if ($data !== null) {
                $list[] = $data;
            }
        }
        return $list;
    }

    public function getDeckCounts(): array
    {
        return [
            'bus' => (int) $this->getUniqueValueFromDB("SELECT COUNT(*) FROM card WHERE card_type = 'bus' AND card_location = 'deck'"),
            'passenger' => (int) $this->getUniqueValueFromDB("SELECT COUNT(*) FROM card WHERE card_type = 'passenger' AND card_location = 'deck'"),
        ];
    }

    public function getPlayerHandCounts(int $playerId): array
    {
        return [
            'passengers' => (int) $this->getUniqueValueFromDB("SELECT COUNT(*) FROM card WHERE card_location = 'hand' AND card_location_arg = $playerId AND card_type = 'passenger'"),
            'buses' => (int) $this->getUniqueValueFromDB("SELECT COUNT(*) FROM card WHERE card_location = 'hand' AND card_location_arg = $playerId AND card_type = 'bus'"),
        ];
    }

    public function getAllPlayersHandCounts(): array
    {
        $players = array_keys($this->loadPlayersBasicInfos());
        $counts = [];
        foreach ($players as $pId) {
            $counts[(int)$pId] = $this->getPlayerHandCounts((int)$pId);
        }
        return $counts;
    }

    protected function getAllDatas(int $currentPlayerId): array
    {
        $result = [];

        // Get information about players.
        $result["players"] = $this->getCollectionFromDb(
            "SELECT `player_id` AS `id`, `player_score` AS `score`,
            `player_unhappy_points` AS `unhappy_points`,
            (SELECT COUNT(*) FROM `card` WHERE `card_location` = 'passengers' AND `card_location_arg` = `player_id`) AS `passengers_count`, 
            (SELECT COUNT(*) FROM `card` WHERE `card_location` = 'unhappies' AND `card_location_arg` = `player_id`) AS `unhappies_count`,
            (SELECT COUNT(*) FROM `card` WHERE `card_location` = 'hand' AND `card_location_arg` = `player_id` AND `card_type` = 'passenger') AS `hand_passengers_count`,
            (SELECT COUNT(*) FROM `card` WHERE `card_location` = 'hand' AND `card_location_arg` = `player_id` AND `card_type` = 'bus') AS `hand_buses_count`
            FROM `player`"
        );

        // Cards for the current player
        $result["hand"] = array_values($this->cards->getCardsInLocation('hand', $currentPlayerId));

        // Garage
        $result["garage"] = array_values($this->cards->getCardsInLocation('garage'));

        // Waiting Room
        $result["waiting_room"] = array_values($this->cards->getCardsInLocation('waiting_room'));

        // Platform (Buses and Passengers inside them)
        $result["platform_buses"] = array_values($this->cards->getCardsInLocation('platform'));
        $result["platform_passengers"] = array_values($this->cards->getCardsInLocation('in_bus'));

        // Other zones for the UI
        $result["passengers_zone"] = array_values($this->cards->getCardsInLocation('passengers'));
        $result["unhappies_zone"] = array_values($this->cards->getCardsInLocation('unhappies'));
        $result["departed_buses"] = array_values($this->cards->getCardsInLocation('departed_buses'));

        $result["deck_counts"] = $this->getDeckCounts();
        $result["passenger_types"] = $this->passenger_types;
        $result["bus_capacities"] = $this->bus_capacities;

        return $result;
    }

    /**
     * This method is called only once, when a new game is launched.
     */
    protected function setupNewGame($players, $options = [])
    {
        // Set the colors of the players
        $gameinfos = $this->getGameinfos();
        $default_colors = $gameinfos['player_colors'];

        foreach ($players as $player_id => $player) {
            $query_values[] = vsprintf("(%s, '%s', '%s')", [
                $player_id,
                array_shift($default_colors),
                addslashes($player["player_name"]),
            ]);
        }

        static::DbQuery(
            sprintf(
                "INSERT INTO `player` (`player_id`, `player_color`, `player_name`) VALUES %s",
                implode(",", $query_values)
            )
        );

        $this->reattributeColorsBasedOnPreferences($players, $gameinfos["player_colors"]);
        $this->reloadPlayersBasicInfos();

        $this->bga->tableStats->init([], 0);
        $this->bga->playerStats->init([
            "passengers_boarded",
            "passengers_departed",
            "unhappy_passengers",
            "happy_lovers",
            "unhappy_lovers",
            "star_abilities_activated",
            "hand_passengers_round1",
            "hand_passengers_round2",
            "round1_points",
            "round2_points"
        ], 0);

        // 1. Create Cards
        $cards = [];
        // Buses: 1x Cap 3, 2x Cap 4, 1x Cap 5 per color
        foreach ([COLOR_BLUE, COLOR_RED, COLOR_GREEN, COLOR_YELLOW] as $color) {
            // Cap 3
            $cards[] = ['type' => 'bus', 'type_arg' => $color * 10 + 3, 'location' => 'deck', 'location_arg' => 0];
            // Cap 4
            $cards[] = ['type' => 'bus', 'type_arg' => $color * 10 + 4, 'location' => 'deck', 'location_arg' => 0];
            $cards[] = ['type' => 'bus', 'type_arg' => $color * 10 + 4, 'location' => 'deck', 'location_arg' => 0];
            // Cap 5
            $cards[] = ['type' => 'bus', 'type_arg' => $color * 10 + 5, 'location' => 'deck', 'location_arg' => 0];
        }

        // Passengers: 5 Anonymous + 9 Specials (with 2 Lovers) per color
        foreach ([COLOR_BLUE, COLOR_RED, COLOR_GREEN, COLOR_YELLOW] as $color) {
            // 5 Anonymous
            for ($i = 0; $i < 5; $i++) {
                $cards[] = ['type' => 'passenger', 'type_arg' => $color * 10 + PASSENGER_ANONYMOUS, 'location' => 'deck', 'location_arg' => 0];
            }
            // Specials
            $specials = [
                PASSENGER_SURFER,
                PASSENGER_LOVERS, PASSENGER_LOVERS,
                PASSENGER_GENERAL,
                PASSENGER_STAR,
                PASSENGER_DRUNKARD,
                PASSENGER_BACKPACKER,
                PASSENGER_CORRUPTER,
                PASSENGER_BABY
            ];
            foreach ($specials as $ability) {
                $cards[] = ['type' => 'passenger', 'type_arg' => $color * 10 + $ability, 'location' => 'deck', 'location_arg' => 0];
            }
        }
        $this->cards->createCards($cards);

        // 2. Shuffle
        $this->cards->shuffle('bus');
        $this->cards->shuffle('passenger');

        // 3. Deal to players
        foreach (array_keys($players) as $player_id) {
            $pId = (int) $player_id;
            // 2 Buses
            for ($i = 0; $i < 2; $i++) {
                $this->cards->pickCard('bus', 'hand', $pId);
            }
            // 7 Passengers
            for ($i = 0; $i < 7; $i++) {
                $this->cards->pickCard('passenger', 'hand', $pId);
            }
        }

        // 4. Fill Garage (4 buses)
        for ($i = 1; $i <= 4; $i++) {
            $this->cards->pickCard('bus', 'garage', $i);
        }

        // 5. Fill Waiting Room (8 passengers: 2 cols x 4 rows)
        // Col 1: positions 11, 12, 13, 14
        // Col 2: positions 21, 22, 23, 24
        for ($col = 1; $col <= 2; $col++) {
            for ($row = 1; $row <= 4; $row++) {
                $this->cards->pickCard('passenger', 'waiting_room', $col * 10 + $row);
            }
        }

        $this->applyBabyPriority();

        $this->setGameStateInitialValue('round', 1);

        $this->activeNextPlayer();

        return ActiveBus::class;
    }

    public function applyBabyPriority()
    {
        for ($col = 1; $col <= 2; $col++) {
            $minPos = $col * 10;
            $maxPos = $col * 10 + 9;
            $sql = "SELECT * FROM card WHERE card_location = 'waiting_room' AND card_location_arg BETWEEN $minPos AND $maxPos ORDER BY card_location_arg ASC, card_id ASC";
            $columnCards = array_values($this->getCollectionFromDb($sql));
            
            $babies = [];
            $others = [];
            foreach ($columnCards as $cRow) {
                if ((int)$cRow['card_type_arg'] % 10 == PASSENGER_BABY) {
                    $babies[] = $cRow;
                } else {
                    $others[] = $cRow;
                }
            }
            
            $newOrder = array_merge($others, $babies);
            $changed = false;
            foreach ($newOrder as $index => $cRow) {
                $newRow = 4 - (count($newOrder) - 1 - $index);
                $newPos = $col * 10 + $newRow;
                if ((int)$cRow['card_location_arg'] !== $newPos) {
                    $this->cards->moveCard((int)$cRow['card_id'], 'waiting_room', $newPos);
                    $changed = true;
                }
            }
            
            if (!empty($babies) || $changed) {
                $this->bga->notify->all("babiesPrioritized", clienttranslate('Babies move to the front of the queue in column ${col}'), [
                    'col' => $col,
                    'waitingRoom' => array_values($this->cards->getCardsInLocation('waiting_room'))
                ]);
            }
        }
    }

    /**
     * Example of debug function.
     * Here, jump to a state you want to test (by default, jump to next player state)
     * You can trigger it on Studio using the Debug button on the right of the top bar.
     */
    public function isBusStalled(int $busId): bool
    {
        $sql = "SELECT * FROM card WHERE card_id = $busId";
        $busRow = $this->getObjectFromDB($sql);
        if (!$busRow) return false;

        $busCapacity = (int) $busRow['card_type_arg'] % 10;
        $currentOccupancy = $this->getBusOccupancy($busId);

        if ($currentOccupancy < $busCapacity) return false;

        $passengers = $this->cards->getCardsInLocation('in_bus', $busId);
        $hasGeneral = false;
        $loverCount = 0;
        foreach ($passengers as $p) {
            $ability = $p->type_arg % 10;
            if ($ability == PASSENGER_GENERAL) $hasGeneral = true;
            if ($ability == PASSENGER_LOVERS) $loverCount++;
        }

        return !$hasGeneral && ($loverCount % 2 != 0);
    }

    public function getBoardingError(int $busId, int $passengerId): ?string
    {
        $sql = "SELECT * FROM card WHERE card_id = $busId";
        $busRow = $this->getObjectFromDB($sql);
        if (!$busRow) return "Bus not found";

        $sql = "SELECT * FROM card WHERE card_id = $passengerId";
        $pRow = $this->getObjectFromDB($sql);
        if (!$pRow) return "Passenger not found";

        $busColor = (int) floor((int)$busRow['card_type_arg'] / 10);
        $pColor = (int) floor((int)$pRow['card_type_arg'] / 10);
        $pAbility = (int)$pRow['card_type_arg'] % 10;

        // Color check: matching color OR Backpacker (6) is wild
        if ($pColor !== $busColor && $pAbility !== PASSENGER_BACKPACKER) {
            return "Wrong color";
        }

        $busCapacity = (int) $busRow['card_type_arg'] % 10;
        $currentOccupancy = $this->getBusOccupancy($busId);
        $pCapacity = $this->passenger_types[$pAbility]['capacity'];

        // General (3) can board even if the bus is full
        if ($pAbility !== PASSENGER_GENERAL && ($currentOccupancy + $pCapacity > $busCapacity)) {
            return "Bus is full";
        }

        return null;
    }

    public function boardPassenger(int $busId, int $passengerId): ?string
    {
        $error = $this->getBoardingError($busId, $passengerId);
        if ($error) return $error;

        $this->cards->moveCard($passengerId, 'in_bus', $busId);
        $this->setGameStateValue('boarding_happened', 1);

        $activePlayerId = (int)$this->getActivePlayerId();
        $this->bga->playerStats->inc('passengers_boarded', 1, $activePlayerId);

        $sql = "SELECT * FROM card WHERE card_id = $passengerId";
        $p = $this->getObjectFromDB($sql);
        if ((int)$p['card_type_arg'] % 10 == PASSENGER_CORRUPTER) {
            return "corrupter";
        }

        return null;
    }

    public function getBusOccupancy(int $busId): int
    {
        $passengers = $this->cards->getCardsInLocation('in_bus', $busId);
        $occupancy = 0;
        foreach ($passengers as $p) {
            $ability = $p->type_arg % 10;
            $occupancy += $this->passenger_types[$ability]['capacity'];
        }
        return $occupancy;
    }

    public function checkBusDeparture(int $busId): ?string
    {
        $sql = "SELECT * FROM card WHERE card_id = $busId";
        $busRow = $this->getObjectFromDB($sql);
        if (!$busRow) return null;

        $busCapacity = (int) $busRow['card_type_arg'] % 10;
        $currentOccupancy = $this->getBusOccupancy($busId);

        // Check for General (instant depart)
        $passengers = $this->cards->getCardsInLocation('in_bus', $busId);
        $hasGeneral = false;
        foreach ($passengers as $p) {
            if ($p->type_arg % 10 == PASSENGER_GENERAL) {
                $hasGeneral = true;
                break;
            }
        }

        if ($hasGeneral || $currentOccupancy >= $busCapacity) {
            // Lovers Stall check (unless General is present, who clears them)
            if (!$hasGeneral && $currentOccupancy >= $busCapacity) {
                $loverCount = 0;
                foreach ($passengers as $p) {
                    if ($p->type_arg % 10 == PASSENGER_LOVERS) {
                        $loverCount++;
                    }
                }
                if ($loverCount % 2 != 0) {
                    $this->bga->notify->all("busStalled", clienttranslate('${bus_log} is full but a Lover is missing their partner! It stalls.'), [
                        "bus_id" => $busId,
                        "bus_log" => $this->getCardLogData($busRow),
                    ]);
                    return null;
                }
            }

            return $this->departBus($busId, $hasGeneral);
        }

        return null;
    }

    public function departBus(int $busId, bool $isGeneral = false): string
    {
        $passengers = $this->cards->getCardsInLocation('in_bus', $busId);
        $activePlayerId = (int) $this->getActivePlayerId();

        // Special logic for General: Unpaired Lovers go to Unhappies
        if ($isGeneral) {
            $loversByColor = [];
            foreach ($passengers as $p) {
                if ((int)$p->type_arg % 10 == PASSENGER_LOVERS) {
                    $color = (int) ($p->type_arg / 10);
                    $loversByColor[$color][] = $p;
                }
            }

            foreach ($loversByColor as $color => $colorLovers) {
                if (count($colorLovers) % 2 != 0) {
                    // One lover is unpaired (assumed max 2 total exist per color in bus)
                    $p = $colorLovers[0];
                    $this->cards->moveCard($p->id, 'unhappies', $activePlayerId);
                    
                    // Remove from the local passengers list so they don't count for normal departure
                    foreach ($passengers as $key => $pass) {
                        if ($pass->id == $p->id) {
                            unset($passengers[$key]);
                            break;
                        }
                    }
                    
                    $this->bga->notify->all("passengerToUnhappies", clienttranslate('${passenger_log} is unhappy because of the General and being alone!'), [
                        "passenger_id" => $p->id,
                        "player_id" => $activePlayerId,
                        "passenger_log" => $this->getCardLogData($p),
                    ]);
                }
            }
        }

        // Check for Drunkard
        $hasDrunkard = false;
        foreach ($passengers as $p) {
            if ($p->type_arg % 10 == PASSENGER_DRUNKARD) {
                $hasDrunkard = true;
                break;
            }
        }

        if ($hasDrunkard) {
            $this->setGameStateValue('drunkard_bus_id', $busId);
            return 'drunkard';
        }
        
        // Move remaining passengers to 'passengers' zone
        foreach ($passengers as $p) {
            $this->cards->moveCard($p->id, 'passengers', $activePlayerId);
            $this->bga->playerStats->inc('passengers_departed', 1, $activePlayerId);
        }

        // Move bus to departed_buses
        $this->cards->moveCard($busId, 'departed_buses', $activePlayerId);

        // --- RE-ARRANGE PLATFORM ---
        $platformBuses = $this->cards->getCardsInLocation('platform');
        foreach ($platformBuses as $index => $bus) {
            $this->cards->moveCard($bus->id, 'platform', $index + 1);
        }

        $busCard = $this->cards->getCard($busId);
        $passengersList = array_values($passengers);
        $logMsg = !empty($passengersList)
            ? clienttranslate('${bus_log} has departed with ${passengers_log}!')
            : clienttranslate('${bus_log} has departed!');

        $this->bga->notify->all("busDeparted", $logMsg, [
            "player_id" => $activePlayerId,
            "bus_id" => $busId,
            "bus_log" => $this->getCardLogData($busCard),
            "passenger_ids" => array_map(fn($p) => $p->id, $passengersList),
            "passengers_log" => $this->getCardsLogData($passengersList),
            "platform_buses" => array_values($this->cards->getCardsInLocation('platform')),
        ]);

        return 'refill';
    }

    public function slideAndRefillGarage(): array
    {
        // 1. Slide remaining garage cards down towards position 4
        $slid = false;
        for ($i = 0; $i < 3; $i++) {
            for ($pos = 3; $pos >= 1; $pos--) {
                $card = $this->getObjectFromDB("SELECT * FROM card WHERE card_location = 'garage' AND card_location_arg = $pos");
                if ($card) {
                    $nextPos = $pos + 1;
                    $countBelow = (int)$this->getUniqueValueFromDB("SELECT COUNT(*) FROM card WHERE card_location = 'garage' AND card_location_arg = $nextPos");
                    if ($countBelow === 0) {
                        $this->cards->moveCard((int)$card['card_id'], 'garage', $nextPos);
                        $slid = true;
                    }
                }
            }
        }

        // 2. Refill empty positions from bottom to top (4 down to 1) from deck
        $newGarageBuses = [];
        for ($pos = 4; $pos >= 1; $pos--) {
            $count = (int)$this->getUniqueValueFromDB("SELECT COUNT(*) FROM card WHERE card_location = 'garage' AND card_location_arg = $pos");
            if ($count === 0) {
                $bus = $this->cards->pickCard('bus', 'garage', $pos);
                if ($bus) {
                    $newGarageBuses[] = $bus;
                }
            }
        }

        return [
            'slid' => $slid,
            'newBuses' => $newGarageBuses,
        ];
    }

    public function debug_goToState(int $state = 3) {
        $this->gamestate->jumpToState($state);
    }

    /**
     * Another example of debug function, to easily test the zombie code.
     */
    public function debug_playOneMove() {
        $this->bga->debug->playUntil(fn(int $count) => $count == 1);
    }

    /*
    Another example of debug function, to easily create situations you want to test.
    Here, put a card you want to test in your hand (assuming you use the Deck component).

    public function debug_setCardInHand(int $cardType, int $playerId) {
        $card = array_values($this->cards->getCardsOfType($cardType))[0];
        $this->cards->moveCard($card['id'], 'hand', $playerId);
    }
    */
}
