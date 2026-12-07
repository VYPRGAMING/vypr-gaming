export type ChallengeRuleDetails = {
  summary: string;
  winCondition: string;
  setup?: string;
};

const common: Record<string, ChallengeRuleDetails> = {
  "Team Deathmatch": {
    summary: "Two teams compete to earn eliminations. Each confirmed elimination adds to the team's score.",
    winCondition: "The team that reaches the playlist score limit first wins. If time expires, the higher scoreboard total wins.",
  },
  "Domination": {
    summary: "Teams fight to capture and hold the marked control zones. Holding more zones earns score over time.",
    winCondition: "The team that reaches the score limit first wins; if time expires, the higher in-game score wins.",
  },
  "Search and Destroy": {
    summary: "One team attacks and attempts to plant the objective while the other defends and prevents or defuses it. Players do not respawn during a round.",
    winCondition: "Win the required number of rounds by completing the objective or eliminating the opposing team. Use the game's round scoreboard.",
  },
  "Hardpoint": {
    summary: "Teams compete to control the active hardpoint. Players earn points while their team holds the objective.",
    winCondition: "The team that reaches the score limit first wins. If time expires, the higher score wins.",
  },
  "Kill Confirmed": {
    summary: "Eliminations drop tags. Your team must collect opposing tags to score while denying the other team your own tags.",
    winCondition: "The team that reaches the tag score limit first wins; if time expires, the higher score wins.",
  },
  "Gunfight": {
    summary: "Small teams face off in short rounds with the mode's limited loadout. A round is won by eliminating the opponents or completing the round objective.",
    winCondition: "The first team to win the required number of rounds takes the match.",
  },
  "Private Match": {
    summary: "A private lobby lets both sides use an agreed playlist, map, and settings.",
    winCondition: "Use the selected in-game mode's normal win condition and final scoreboard. Record the result shown by the game.",
    setup: "The host should confirm map, playlist, score limit, time limit, and any restricted settings with the opponent before the match.",
  },
  "Custom": {
    summary: "This is a player-defined format. Both players must agree on the game mode, map, settings, and any special restrictions before starting.",
    winCondition: "The winner is determined by the agreed objective and the final in-game result. Add the exact scoring rules in the notes below.",
    setup: "Do not start until both players have confirmed the custom rules.",
  },
};

const gameRules: Record<string, Record<string, ChallengeRuleDetails>> = {
  "Call of Duty: Warzone": {
    "Battle Royale": {
      summary: "Compete in the same Battle Royale lobby. Survival and final placement are the primary objectives; eliminations are used as a tiebreaker when needed.",
      winCondition: "The player or squad with the best final placement wins. If both sides are eliminated, compare placement first and kills second.",
      setup: "Use the same playlist, squad size, and lobby. For a head-to-head challenge, agree whether the result is based on placement only or placement plus kills.",
    },
    "Resurgence": {
      summary: "Compete in a Resurgence playlist where eliminated teammates may return while the Resurgence rules allow it. Survival becomes final once respawns close.",
      winCondition: "The last surviving player or squad wins. If both sides are eliminated, compare final placement and then kills.",
      setup: "Both sides must use the same Resurgence playlist and squad size. Confirm whether the challenge tracks placement only or placement plus kills.",
    },
    "Private Match": {
      summary: "A private Warzone lobby uses the playlist and settings agreed by both sides.",
      winCondition: "The last player or squad standing wins. If neither side survives, use final placement, then kills, as the tiebreaker.",
      setup: "Agree on squad size, playlist, map, and any lobby restrictions before launch.",
    },
    "1v1": {
      summary: "A one-player-versus-one-player Warzone duel. Both players must use the same agreed playlist or private-lobby setup.",
      winCondition: "Use the agreed duel objective and the in-game result. If using a kill race, the higher kill total at the agreed endpoint wins.",
      setup: "Specify the playlist, loadout restrictions, match duration, and whether the result is decided by kills or placement in the notes.",
    },
    "2v2": {
      summary: "Two players on each side compete as a squad in the same Warzone match.",
      winCondition: "The squad with the better final placement wins; if both squads are eliminated, compare placement and then combined team kills.",
      setup: "Both teams must have two players and use the same playlist. Agree on any special restrictions before starting.",
    },
  },
  "Call of Duty: Modern Warfare III": {
    "1v1": { summary: "A head-to-head duel in the selected Modern Warfare III playlist.", winCondition: "The player who reaches the selected mode's score limit first wins; if time expires, the higher in-game score wins.", setup: "Agree on map, loadout restrictions, score limit, and time limit." },
    "2v2": { summary: "Two-player teams compete in the selected Modern Warfare III playlist.", winCondition: "The team that reaches the selected mode's score or round limit first wins.", setup: "Both teams use the same playlist, map, and settings." },
  },
  "Call of Duty: Black Ops 6": {
    "1v1": { summary: "A head-to-head duel in the selected Black Ops 6 playlist.", winCondition: "The player who reaches the selected mode's score limit first wins; if time expires, the higher in-game score wins.", setup: "Agree on map, loadout restrictions, score limit, and time limit." },
    "2v2": { summary: "Two-player teams compete in the selected Black Ops 6 playlist.", winCondition: "The team that reaches the selected mode's score or round limit first wins.", setup: "Both teams use the same playlist, map, and settings." },
  },
  "Call of Duty: Black Ops 7": {
    "1v1": { summary: "A head-to-head duel in the selected Black Ops 7 playlist.", winCondition: "The player who reaches the selected mode's score limit first wins; if time expires, the higher in-game score wins.", setup: "Agree on map, loadout restrictions, score limit, and time limit." },
    "2v2": { summary: "Two-player teams compete in the selected Black Ops 7 playlist.", winCondition: "The team that reaches the selected mode's score or round limit first wins.", setup: "Both teams use the same playlist, map, and settings." },
  },
  "Tom Clancy's Rainbow Six Siege": {
    "Ranked": { summary: "A structured round-based tactical match using the Ranked playlist and its active objective.", winCondition: "The team that wins the required number of rounds wins. Use the official scoreboard and overtime result.", setup: "Both teams must use the same map, playlist, operator restrictions, and side-switch rules." },
    "Unranked": { summary: "A round-based tactical match using the Unranked playlist and its active objective.", winCondition: "The team that wins the required number of rounds wins. Use the official scoreboard.", setup: "Confirm map and any operator restrictions before starting." },
    "Quick Match": { summary: "A shorter round-based tactical match using the Quick Match playlist objective.", winCondition: "The team that wins the required number of rounds wins, as shown on the final scoreboard.", setup: "Use the same playlist and map rotation for both teams." },
    "Standard": { summary: "A round-based tactical match using the Standard playlist objective.", winCondition: "The team that wins the required number of rounds wins. Use the final in-game scoreboard.", setup: "Confirm map and operator restrictions before the match." },
    "Team Deathmatch": { summary: "A team-based elimination mode. Players score by eliminating opponents.", winCondition: "The team that reaches the mode's elimination target first wins; if time expires, the higher score wins." },
  },
  "Counter-Strike 2": {
    "Premier": { summary: "A competitive 5v5 round-based match with teams switching between attacking and defending sides.", winCondition: "The team that wins the required number of rounds wins the match. If regulation is tied, use the playlist's overtime result.", setup: "Use the same map veto and official Premier rules for both teams." },
    "Competitive": { summary: "A competitive round-based match. Terrorists attack the objective while Counter-Terrorists defend, prevent the plant, or defuse it.", winCondition: "The team that wins the required number of rounds wins. Use official overtime rules if the match is tied.", setup: "Confirm map and side selection before starting." },
    "Casual": { summary: "A relaxed round-based objective match using the Casual playlist.", winCondition: "The side with the most rounds at the end of the match wins.", setup: "Use the same map and playlist settings." },
    "Deathmatch": { summary: "Players compete individually for eliminations in a timed free-for-all.", winCondition: "The player with the highest in-game score when the match ends wins." },
    "Wingman": { summary: "A compact 2v2 objective match on a Wingman map.", winCondition: "The team that wins the required number of rounds wins. Use the final scoreboard and official overtime result." },
    "Arms Race": { summary: "Players advance through a weapon progression by earning eliminations.", winCondition: "The first player to complete the weapon progression and earn the final required elimination wins." },
    "Custom Match": { summary: "A private CS2 lobby with agreed map and match settings.", winCondition: "Use the selected CS2 mode's official objective and final scoreboard.", setup: "Confirm map, round count, overtime, and any server settings before the match." },
  },
  "NBA 2K26": {
    "Play Now": { summary: "Play a standard basketball game using the selected teams and game settings.", winCondition: "The team with the higher score at the end of regulation or overtime wins." },
    "Blacktop": { summary: "A streetball game using the selected Blacktop team size and scoring settings.", winCondition: "The side that reaches the selected target score or leads when the game clock expires wins.", setup: "Confirm player count, target score, teams, and any house rules." },
    "MyTEAM": { summary: "Compete using your MyTEAM lineups in the selected head-to-head format.", winCondition: "The team with the higher final score wins, including any in-game overtime." },
    "MyPLAYER": { summary: "Compete using the selected MyPLAYER mode and its supported team format.", winCondition: "Use the official final result and scoreboard for the selected mode." },
  },
  "Madden NFL 26": {
    "Exhibition": { summary: "Play a standard head-to-head football game using the selected teams and settings.", winCondition: "The player with the higher score after regulation or overtime wins." },
    "Online Head-to-Head": { summary: "Compete in the official Online Head-to-Head game format.", winCondition: "The player with the higher final score wins, including overtime." },
    "MUT": { summary: "Compete using the selected Madden Ultimate Team head-to-head playlist.", winCondition: "The player with the higher final score wins, including any overtime required by the playlist." },
    "Franchise": { summary: "Play the agreed head-to-head Franchise matchup.", winCondition: "The player with the higher final score after regulation or overtime wins." },
  },
  "WWE 2K26": {
    "1v1": { summary: "One wrestler faces one opponent in a standard singles match.", winCondition: "Win by the selected match's legal finish, such as pinfall or submission, unless the chosen stipulation says otherwise.", setup: "Agree on match type, count-out rules, and any special stipulations." },
    "2v2 Tag Team": { summary: "Two teams of two compete in a tag-team match.", winCondition: "The team that earns the legal winning fall or submission wins.", setup: "Confirm teams and tag-team match rules." },
    "Triple Threat": { summary: "Three wrestlers compete in a three-way match.", winCondition: "The first wrestler to earn the match's legal winning fall or submission wins." },
    "Fatal 4-Way": { summary: "Four wrestlers compete in a four-way match.", winCondition: "The first wrestler to earn the match's legal winning fall or submission wins." },
    "Royal Rumble": { summary: "Entrants join the ring over time and attempt to eliminate opponents over the top rope.", winCondition: "The last remaining wrestler wins after all other entrants are eliminated." },
  },
  "NHL 26": {
    "Play Now": { summary: "Play a standard hockey game using the selected teams and settings.", winCondition: "The team with the higher score after regulation or overtime wins." },
    "Online Versus": { summary: "Compete head-to-head in the Online Versus playlist.", winCondition: "The team with the higher final score wins, including overtime or shootout." },
    "HUT": { summary: "Compete using your Hockey Ultimate Team lineup in the selected head-to-head format.", winCondition: "The team with the higher final score wins under the playlist's overtime rules." },
    "World of Chel": { summary: "Compete in the selected World of Chel team format.", winCondition: "The team with the higher final score wins; use the in-game result screen." },
    "1v1": { summary: "A one-player-versus-one-player hockey challenge.", winCondition: "The player with the higher final score wins. If tied, use the game's overtime or shootout result.", setup: "Confirm the selected mode, teams, and game settings." },
    "3v3": { summary: "Three skaters per side compete in the selected 3v3 format.", winCondition: "The team with the higher final score wins, including overtime or shootout." },
    "6v6": { summary: "Full-team hockey with six skaters per side, using the selected playlist rules.", winCondition: "The team with the higher final score wins, including overtime or shootout." },
  },
  "Dead by Daylight": {
    "Custom Match": { summary: "A private trial with one Killer and up to four Survivors using agreed maps, perks, and offerings.", winCondition: "Use the agreed kill/escape scoring standard. A common competitive standard is 3–4 sacrifices for a Killer win, 0–1 sacrifices for a Survivor win, and 2 sacrifices as a draw.", setup: "Agree on Killer, Survivor lineup, map, perks, offerings, and whether the common 3K/2K/1K scoring standard applies." },
    "1v1 Killer": { summary: "A one-on-one Killer challenge using an agreed custom-trial setup.", winCondition: "Use the agreed objective and the final trial result; record the score or objective in the challenge notes.", setup: "Specify the map, Killer, Survivor rules, perks, and exact scoring method before starting." },
    "1 Killer vs 4 Survivors": { summary: "One Killer faces a team of four Survivors in a custom trial.", winCondition: "Under the common competitive standard, 3–4 sacrifices is a Killer win, 0–1 is a Survivor win, and 2 is a draw.", setup: "Agree on map, perks, offerings, and the kill-count scoring standard before starting." },
    "Survivor Challenge": { summary: "Survivors compete as a team to complete generators and escape the trial.", winCondition: "Use the agreed team objective. Under the common kill-count standard, 3–4 sacrifices is a Killer win and 0–1 is a Survivor win; 2 is a draw.", setup: "Confirm whether the challenge is based on escapes, generators, or the common kill-count standard." },
    "Killer Challenge": { summary: "The Killer attempts to stop the Survivor team from escaping and earn sacrifices.", winCondition: "Under the common competitive standard, 3–4 sacrifices wins for the Killer, 0–1 sacrifices wins for Survivors, and 2 is a draw.", setup: "Agree on map, perks, offerings, and any restrictions before the trial." },
  },
};

export function getChallengeRuleDetails(game: string, mode: string): ChallengeRuleDetails {
  const specific = gameRules[game]?.[mode];
  if (specific) return specific;
  const shared = common[mode];
  if (shared) return shared;
  if (/^\d+v\d+$/.test(mode)) {
    return {
      summary: mode + " team format. Each side must use the same number of players and compete in the selected game's playlist.",
      winCondition: "The side that meets the selected mode's official objective wins. If time expires, use the in-game final score or round result.",
      setup: "Confirm team rosters, map, playlist, score limit, and any restrictions before the match.",
    };
  }
  return {
    summary: "Play the selected " + game + " playlist using its standard in-game rules and settings.",
    winCondition: "The official in-game result screen and final scoreboard determine the winner. If the game reports a draw, agree on a rematch or submit the result for review.",
    setup: "Confirm the playlist, map, team size, and any custom restrictions with your opponent before starting.",
  };
}
