<?php

declare(strict_types=1);

namespace Bga\Games\BUUUUUUUS\States;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\GameFramework\States\PossibleAction;
use Bga\GameFramework\UserException;
use Bga\Games\BUUUUUUUS\Game;

class RefillHand extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: 15,
            type: StateType::ACTIVE_PLAYER,
            updateGameProgression: true,
        );
    }

    public function onEnteringState(int $activePlayerId)
    {
        $playerId = (int)$activePlayerId;
        $handCount = (int)$this->game->getUniqueValueFromDB("SELECT COUNT(*) FROM card WHERE card_location='hand' AND card_location_arg=$playerId");
        if ($handCount === 0) {
            return NextPlayer::class;
        }

        $args = $this->getArgs();
        if ($args['missingBuses'] === 0 && $args['missingPassengers'] === 0) {
            $msg = "";
            if ($args['missingBusesRaw'] === 0 && $args['missingPassengersRaw'] === 0) {
                $msg = clienttranslate('${player_name} already has the maximum amount of cards in hand.');
            } else {
                if ($args['missingBusesRaw'] > 0 && $args['missingPassengersRaw'] > 0) {
                    $msg = clienttranslate('No more buses or passengers available to refill ${player_name}\'s hand.');
                } elseif ($args['missingBusesRaw'] > 0) {
                    $msg = clienttranslate('No more buses available to refill ${player_name}\'s hand.');
                } else {
                    $msg = clienttranslate('No more passengers available to refill ${player_name}\'s hand.');
                }
            }

            $this->game->bga->notify->all("message", $msg, [
                'player_name' => $this->game->getPlayerNameById($playerId)
            ]);
            return NextPlayer::class;
        }
    }

    public function getArgs(): array
    {
        $playerId = (int) $this->game->getActivePlayerId();
        if (!$playerId) {
            $playerId = (int) $this->game->getCurrentPlayerId();
        }
        $hand = $this->game->cards->getCardsInLocation('hand', $playerId);

        $busCountInHand = count(array_filter($hand, fn($c) => $c->type === 'bus'));
        $passengerCountInHand = count(array_filter($hand, fn($c) => $c->type === 'passenger'));

        $garage = $this->game->cards->getCardsInLocation('garage');
        $waitingRoom = $this->game->cards->getCardsInLocation('waiting_room');

        $missingBusesRaw = max(0, 2 - $busCountInHand);
        $missingPassengersRaw = max(0, 7 - $passengerCountInHand);

        // Cap by availability
        $missingBuses = min($missingBusesRaw, count($garage));
        $missingPassengers = min($missingPassengersRaw, count($waitingRoom));

        return [
            "garage" => array_values($garage),
            "waitingRoom" => array_values($waitingRoom),
            "missingBuses" => $missingBuses,
            "missingPassengers" => $missingPassengers,
            "missingBusesRaw" => $missingBusesRaw,
            "missingPassengersRaw" => $missingPassengersRaw,
        ];
    }    


    #[PossibleAction]
    public function actRefill(string $cardIds)
    {
        $playerId = (int) $this->game->getActivePlayerId();
        if (!$playerId) {
            $playerId = (int) $this->game->getCurrentPlayerId();
        }
        $ids = array_filter(array_map('intval', explode(',', $cardIds)));
        
        $currentHand = $this->game->cards->getCardsInLocation('hand', $playerId);
        $currentBusCount = count(array_filter($currentHand, fn($c) => $c->type === 'bus'));
        $currentPassCount = count(array_filter($currentHand, fn($c) => $c->type === 'passenger'));

        $validIds = [];
        $refilledCards = [];
        foreach ($ids as $cardId) {
            $card = $this->game->cards->getCard($cardId);
            if (!$card) continue;
            if ($card->type === 'bus') {
                if ($currentBusCount < 2) {
                    $this->game->cards->moveCard($cardId, 'hand', $playerId);
                    $currentBusCount++;
                    $validIds[] = $cardId;
                    $refilledCards[] = $card;
                }
            } else if ($card->type === 'passenger') {
                if ($currentPassCount < 7) {
                    $this->game->cards->moveCard($cardId, 'hand', $playerId);
                    $currentPassCount++;
                    $validIds[] = $cardId;
                    $refilledCards[] = $card;
                }
            }
        }
        
        if (!empty($validIds)) {
            $refillCount = count($validIds);
            $logMsg = $refillCount === 1
                ? clienttranslate('${player_name} refills hand with 1 card: ${cards_log}')
                : clienttranslate('${player_name} refills hand with ${count} cards: ${cards_log}');
            $this->bga->notify->all("handRefilled", $logMsg, [
                "player_id" => $playerId,
                "player_name" => $this->game->getPlayerNameById($playerId),
                "count" => $refillCount,
                "card_ids" => $validIds,
                "cards_log" => $this->game->getCardsLogData($refilledCards),
                "hand_counts" => $this->game->getPlayerHandCounts($playerId),
            ]);
        }

        return NextPlayer::class;
    }

    function zombie(int $playerId) {
        $args = $this->getArgs();
        $selected = [];
        
        // Pick first available buses from garage
        $busesToPick = min($args['missingBuses'], count($args['garage']));
        for ($i = 0; $i < $busesToPick; $i++) {
            $selected[] = $args['garage'][$i]->id;
        }
        
        // Pick first available passengers from waiting room
        $passengersToPick = min($args['missingPassengers'], count($args['waitingRoom']));
        for ($i = 0; $i < $passengersToPick; $i++) {
            $selected[] = $args['waitingRoom'][$i]->id;
        }
        
        return $this->actRefill(implode(',', $selected));
    }
}
