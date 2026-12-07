<?php

declare(strict_types=1);

namespace Bga\Games\BUUUUUUUS\States;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\GameFramework\States\PossibleAction;
use Bga\GameFramework\UserException;
use Bga\Games\BUUUUUUUS\Game;

class Penalty extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: 14,
            type: StateType::ACTIVE_PLAYER,
        );
    }

    public function onEnteringState(int $activePlayerId)
    {
        $playerId = (int)$activePlayerId;
        $handPassengersCount = (int)$this->game->getUniqueValueFromDB("SELECT COUNT(*) FROM card WHERE card_location='hand' AND card_location_arg=$playerId AND card_type='passenger'");
        if ($handPassengersCount === 0) {
            $this->bga->notify->all("message", clienttranslate('${player_name} has no passenger cards in hand to take a penalty from.'), [
                'player_name' => $this->game->getPlayerNameById($playerId)
            ]);
            return RefillHand::class;
        }

        $boardingHappened = $this->game->getGameStateValue('boarding_happened');
        if ($boardingHappened) {
            $this->bga->notify->all("message", clienttranslate('${player_name} avoids a penalty because boarding happened this turn.'), [
                'player_name' => $this->game->getPlayerNameById($activePlayerId)
            ]);
            return RefillHand::class;
        }
        // If no boarding happened, they MUST take a penalty
    }

    public function getArgs(): array
    {
        $playerId = (int) $this->game->getActivePlayerId();
        $hand = $this->game->cards->getCardsInLocation('hand', $playerId);
        $passengers = array_values(array_filter($hand, fn($c) => $c->type === 'passenger'));
        $nonLovers = array_values(array_filter($passengers, fn($c) => ($c->type_arg % 10) !== PASSENGER_LOVERS));
        $eligible = !empty($nonLovers) ? $nonLovers : $passengers;

        return [
            "hand" => $eligible,
        ];
    }    

    #[PossibleAction]
    public function actChoosePenalty(int $cardId)
    {
        $playerId = (int) $this->game->getActivePlayerId();
        $card = $this->game->cards->getCard($cardId);
        if (!$card || $card->location !== 'hand' || (int)$card->location_arg !== $playerId || $card->type !== 'passenger') {
            throw new UserException(clienttranslate("You must select a passenger card from your hand for the penalty"));
        }
        $args = $this->getArgs();
        $eligibleIds = array_map(fn($c) => (int)$c->id, $args['hand']);
        if (!in_array($cardId, $eligibleIds, true)) {
            throw new UserException(clienttranslate("You cannot place a Lover card into the Unhappy pile when you have other passengers"));
        }

        $this->game->cards->moveCard($cardId, 'unhappies', $playerId);

        // Increase unhappy points
        Game::DbQuery("UPDATE player SET player_unhappy_points = player_unhappy_points + 1 WHERE player_id = $playerId");

        $penaltyCard = $this->game->cards->getCard($cardId);
        $this->bga->notify->all("penaltyTaken", clienttranslate('${player_name} takes a penalty and moves ${card_log} to Unhappies'), [
            "player_id" => $playerId,
            "player_name" => $this->game->getPlayerNameById($playerId),
            "card_id" => $cardId,
            "card_data" => $penaltyCard,
            "card_log" => $this->game->getCardLogData($penaltyCard),
            "new_unhappy_points" => $this->game->getUniqueValueFromDB("SELECT player_unhappy_points FROM player WHERE player_id = $playerId"),
            "hand_counts" => $this->game->getPlayerHandCounts($playerId),
        ]);

        return RefillHand::class;
    }

    function zombie(int $playerId) {
        $args = $this->getArgs();
        if (!empty($args['hand'])) {
            return $this->actChoosePenalty($args['hand'][0]->id);
        }
        return RefillHand::class;
    }
}
