export type ChallengeRuleDetails = {
  summary: string; setup: string; scoring: string; winCondition: string; lossCondition: string; verification: string;
};
const make = (summary:string, setup:string, scoring:string, winCondition:string, lossCondition:string, verification="Submit a full final-result and scoreboard screenshot. VYPR compares both sides' reports with available API/replay evidence. Conflicts or missing proof go to admin review."):ChallengeRuleDetails=>({summary,setup,scoring,winCondition,lossCondition,verification});
const tdm=make("Two teams compete to earn eliminations.","Use the same playlist, map, team size, and lobby settings. Complete one full match.","The in-game team elimination score counts; personal kills are not a substitute.","First team to the score limit wins; otherwise the higher final team score wins.","The lower-scoring team loses. Ties or incomplete matches go to review.");
const dom=make("Teams capture and hold marked control zones.","Use the same Domination playlist, map, and team size.","Use the official final team score, which reflects objective control.","First team to the score limit wins; otherwise the higher final score wins.","The lower-scoring team loses; ties require review.");
const snd=make("Round-based attack-versus-defense objective mode. Players do not respawn during a round.","Use the same map, round settings, and side-switch rules. Complete regulation and official overtime.","Rounds won decide the result; kills alone do not decide the winner.","The team that wins the required number of rounds wins.","The team with fewer rounds loses; abandoned matches require review.");
const hardpoint=make("Teams fight to control the active hardpoint and earn objective time.","Use the same playlist, map, team size, and settings.","Use the final in-game team score.","First team to the score limit wins; otherwise the higher final score wins.","The lower-scoring team loses; ties require review.");
const kc=make("Eliminations drop tags; teams collect enemy tags to score and deny their own tags.","Use the same playlist, map, and team size.","The confirmed-tag team score decides the result, not raw kills alone.","First team to the tag score limit wins; otherwise the higher final score wins.","The lower-scoring team loses; ties require review.");
const gunfight=make("Small teams compete in short rounds using the playlist's shared loadout and rules.","Use the same map, team size, and Gunfight settings. Complete all rounds.","Rounds won decide the match; personal kills do not replace round wins.","The first team to win the required number of rounds wins.","The team with fewer rounds loses.");
const privateMode=make("A private lobby uses a mutually agreed mode and settings.","Before play, agree on exact mode, map, team size, score/time limits, settings, restrictions, and tie handling. Record custom rules before starting.","Use the selected mode's official in-game scoring method.","The side meeting the selected mode's official win condition wins.","The side failing the agreed objective loses. Ambiguous rules require admin review.");
const custom=make("A player-defined format with custom objectives or restrictions.","Both sides must agree in writing on lobby setup, objective, scoring, match length, tie handling, and prohibited actions before starting.","Only the scoring method written in the accepted match rules counts.","The side meeting the written win condition wins.","If rules are incomplete or ambiguous, VYPR pauses settlement for admin review.");
const standard=(summary:string,setup:string,scoring:string,win:string,loss:string)=>make(summary,setup,scoring,win,loss);
const killRace=(format:"1v1"|"2v2")=>format==="1v1"?make(
"Individual Resurgence kill race. Both competitors play in the same Resurgence Duos lobby and squad to enter the same match, but compete individually.",
"Use Resurgence Duos. Both players must be in the same lobby/squad. Each player has two lives total: the initial life plus one redeploy. Neither may revive or buy the other back. No extra respawns, buybacks, or outside assistance.",
"Each player's individual kills count. Squad kills and the other competitor's kills do not count toward your personal score.",
"The player with more individual kills at the agreed endpoint wins, provided they have not been eliminated on their second life. A second elimination is an automatic loss.",
"A second elimination is an automatic loss regardless of kill lead. If both players are eliminated on their second life or the outcome cannot be established, admin review decides.",
"VYPR must verify individual kills and each player's life/death sequence. A final scoreboard alone may not prove the respawn limit or prohibited revives/buybacks. If API/replay/evidence cannot prove those events, do not auto-settle."
):make(
"Two teams of two compete in one Resurgence Quads match. Each team's score is the combined kills of its two registered players.",
"Use Resurgence Quads. Each team registers exactly two players; all four must be in the same match. Each player has two lives total: initial life plus one redeploy. Teammates may not revive or buy one another back. No extra respawns or buybacks.",
"Add the individual kills of both registered teammates. An eliminated player's earned kills remain in the team total.",
"If one teammate is eliminated on their second death, that player is out but their teammate may continue. The team with the higher combined kills at the agreed endpoint wins, provided it has not been fully eliminated first.",
"A player eliminated on their second death is individually out. The team loses if both teammates are eliminated before the opposing team, or if its final combined kills are lower. Ambiguous outcomes go to admin review.",
"VYPR must verify both players' individual kills and life/death sequence. A final scoreboard alone may not prove the respawn limit or prohibited revives/buybacks. If API/replay/evidence cannot prove those events, do not auto-settle."
);
const rules:Record<string,Record<string,ChallengeRuleDetails>>={
"Call of Duty: Warzone":{
"Battle Royale":standard("Battle Royale survival and placement competition.","All competitors enter the same agreed playlist/lobby. Publish whether placement-only or placement-plus-kills applies.","Final placement is primary; kills are a tiebreaker only if published.","Best final placement wins; apply the published tiebreaker if tied.","Worse placement loses; leaving early or violating lobby rules may forfeit."),
"Resurgence":standard("Respawn-enabled Battle Royale. Standard playlist rules apply unless a VYPR Kill Race format is selected.","Use the same Resurgence playlist and squad size. Select 1v1 Duos Kill Race or 2v2 Quads Kill Race for the special format.","Ordinary play uses placement and published tiebreakers; Kill Race uses the specific individual/team kill totals.","Ordinary play: best placement wins. Kill Race: follow its 1v1/2v2 rules.","Ordinary play: worse placement loses. Kill Race: second death eliminates a player under VYPR's life limit."),
"1v1":killRace("1v1"),"Duos (1v1 competition)":killRace("1v1"),"2v2":killRace("2v2"),"Quads (2v2 competition)":killRace("2v2"),"Private Match":privateMode
},
"Fortnite":{
"Battle Royale":standard("Battle Royale competition where survival and placement determine the result.","All competitors or squads must enter the same playlist and match. Confirm Solo, Duos, Trios, or Squads and whether Build or Zero Build is used.","Use the event's published scoring. Default placement scoring is placement first, with eliminations as a tiebreaker; kill-race events must explicitly say kills are the primary score.","The player or squad with the best final placement wins unless the published event is a kill race.","Worse placement loses. Leaving early, teaming with opponents, exploiting, or using prohibited accounts can forfeit the match."),
"Zero Build":standard("Battle Royale without building; placement and survival decide the result unless the event publishes a different scoring format.","All competitors use the same Zero Build playlist and party size.","Placement first, eliminations as a tiebreaker unless the event specifies kill-race scoring.","Best final placement wins; apply the published tiebreaker.","Worse placement loses; collusion or prohibited assistance can forfeit."),
"Ranked":standard("Ranked Battle Royale competition using the selected ranked playlist.","Confirm playlist, party size, region, and season rules before starting.","Use the event's published points table; placement and eliminations must be weighted exactly as published.","Highest total event points wins across the agreed match count.","Lower total points loses; incomplete match sets go to review."),
"Reload":standard("Fast-respawn Battle Royale competition using the Reload playlist.","All players use the same Reload playlist and party size.","Use published event scoring; placement or kill-race points must be declared before entry.","Highest published event score wins.","Lower score loses; if scoring was not published, result is held for review."),
"Creative":custom,"1v1":standard("One player faces one opponent in an agreed Fortnite island or Creative map.","Agree on island code, version, round count, weapons, building rules, score limit, and allowed settings before starting.","Use the island's final score or round wins as agreed in the match rules.","Player who reaches the target first or wins the required rounds wins.","Opponent loses; if the map settings or result cannot be confirmed, admin review is required."),
"2v2":standard("Two-player teams compete in an agreed Fortnite island or mode.","Agree on island, version, team rosters, round count, building rules, and scoring.","Use final team score or round wins as published.","Team reaching the target or winning the required rounds wins.","Opposing team loses."),
"3v3":standard("Three-player teams compete in an agreed Fortnite mode.","Agree on island, playlist, roster, settings, and scoring before play.","Use published team score or round wins.","Team with the higher final score or required round wins wins.","Lower-scoring team loses."),
"4v4":standard("Four-player teams compete in an agreed Fortnite mode.","Agree on playlist/island, roster, settings, and scoring before play.","Use published team score or round wins.","Team with the higher final score or required round wins wins.","Lower-scoring team loses.")
},
"Apex Legends":{
"Battle Royale":standard("Battle Royale squad competition where placement and eliminations contribute to the result.","All competitors use the same playlist, party size, region, and match. Confirm whether the event is placement-based or a kill race.","Use the published event scoring table. If no custom table is supplied, final placement is primary and kills are a tiebreaker.","Best final placement or highest published event points wins.","Worse placement or lower event points loses. Disconnects and ambiguous results require review."),
"Ranked":standard("Ranked Battle Royale competition using the selected ranked playlist.","Confirm party size, region, ranked season, and number of games before entry.","Use the event's published scoring. Rank points alone should not replace the match-by-match results unless expressly specified.","Highest total event points across the agreed match set wins.","Lower total event points loses; incomplete sets go to review."),
"Unranked":standard("Unranked Battle Royale competition.","Use the same unranked playlist, party size, and region.","Use the published placement/elimination scoring.","Highest published score wins.","Lower score loses."),
"Mixtape":standard("Rotating small-team modes such as Team Deathmatch, Control, or Gun Run.","Both sides must play the same Mixtape mode and session; identify which rotation was played.","Use the specific mode's official score, rounds, or first-to-objective result.","The side declared winner by that mode's final scoreboard wins.","The side with the lower score or fewer rounds loses."),
"Private Match":privateMode,
"1v1":standard("One player faces one opponent in an agreed Apex custom or private setup.","Agree on map, mode, loadouts, legend restrictions, round count, and win condition before starting.","Use the agreed round wins or official in-game result.","Player meeting the agreed objective or winning the required rounds wins.","Opponent loses; any unrecorded custom settings require review."),
"2v2":standard("Two-player teams compete in an agreed Apex format.","Agree on playlist, map, roster, settings, and number of rounds.","Use the official team result or published scoring.","Team meeting the objective or winning the required rounds wins.","Opposing team loses."),
"3v3":standard("Three-player squads compete in Apex Legends.","Use the same playlist, map, and roster size.","Use the final in-game placement or score specified by the event.","Team with the best placement or highest published event score wins.","Lower placement/score loses.")
},
"Call of Duty: Modern Warfare III":{"Team Deathmatch":tdm,"Domination":dom,"Search and Destroy":snd,"Hardpoint":hardpoint,"Kill Confirmed":kc,"Private Match":privateMode,"1v1":standard("One player faces one opponent.","Agree on mode, map, loadouts, score/time limit, and restrictions.","Use official mode score or rounds.","First to objective or higher score at time expiry wins.","Lower score/fewer rounds loses."),"2v2":standard("Two-player teams compete.","Both teams use same playlist, map, and settings.","Use official team score or rounds.","First to objective or higher score at time expiry wins.","Lower score/fewer rounds loses.")},
"Call of Duty: Black Ops 6":{"Team Deathmatch":tdm,"Domination":dom,"Search and Destroy":snd,"Hardpoint":hardpoint,"Kill Confirmed":kc,"Gunfight":gunfight,"Private Match":privateMode,"1v1":standard("One player faces one opponent.","Agree on playlist, map, loadouts, score/time limit, and restrictions.","Use official playlist result.","First to objective or higher score at match end wins.","Lower score/fewer rounds loses."),"2v2":standard("Two-player teams compete.","Same playlist, map, and settings.","Use official team score or rounds.","First to objective or higher score wins.","Lower score/fewer rounds loses.")},
"Call of Duty: Black Ops 7":{"Team Deathmatch":tdm,"Domination":dom,"Search and Destroy":snd,"Hardpoint":hardpoint,"Kill Confirmed":kc,"Gunfight":gunfight,"Private Match":privateMode,"1v1":standard("One player faces one opponent.","Agree on playlist, map, loadouts, score/time limit, and restrictions.","Use official playlist result.","First to objective or higher score wins.","Lower score/fewer rounds loses."),"2v2":standard("Two-player teams compete.","Same playlist, map, and settings.","Use official team score or rounds.","First to objective or higher score wins.","Lower score/fewer rounds loses.")},
"Tom Clancy's Rainbow Six Siege":{
"Ranked":standard("Competitive round-based attack and defense.","Same Ranked playlist, map, operator restrictions, side-switch and overtime settings.","Rounds won.","Team winning required rounds including official overtime wins.","Fewer rounds loses."),
"Unranked":standard("Round-based attack and defense.","Same Unranked playlist and map.","Rounds won.","Team winning required rounds wins.","Fewer rounds loses."),
"Standard":standard("Round-based attack and defense using Standard rules.","Same playlist, map, and settings.","Rounds won.","Team winning required rounds wins.","Fewer rounds loses."),
"Quick Match":standard("Shorter round-based attack and defense.","Same Quick Match playlist and agreed map.","Final rounds.","More rounds wins.","Fewer rounds loses."),
"Team Deathmatch":tdm,"Custom Match":privateMode,
"1v1":standard("One player faces one opponent in a custom Siege setup.","Agree on map, operators, objective, round count, and restrictions.","Rounds won.","Player winning required rounds wins.","Fewer rounds loses."),
"2v2":standard("Two-player teams compete in an agreed Siege format.","Agree on map, operators, objective, and round count.","Rounds won.","Team winning required rounds wins.","Fewer rounds loses."),
"3v3":standard("Three-player teams compete in an agreed Siege format.","Agree on map, operators, objective, and round count.","Rounds won.","Team winning required rounds wins.","Fewer rounds loses."),
"5v5":standard("Full five-player teams compete.","Use selected playlist's standard team size and settings.","Rounds won.","Team winning required rounds wins.","Fewer rounds loses.")
},
"Counter-Strike 2":{
"Premier":standard("Competitive 5v5 round-based match with map veto and side changes.","Use official Premier rules, agreed map veto, regulation and overtime.","Rounds won.","Team winning official regulation/overtime result wins.","Fewer rounds loses."),
"Competitive":standard("Round-based 5v5 objective match.","Agree on map and use standard Competitive settings.","Rounds won.","Team winning required rounds or official overtime wins.","Fewer rounds loses."),
"Casual":standard("Casual round-based objective match.","Same map and Casual playlist.","Final team score.","Higher final score wins.","Lower final score loses."),
"Deathmatch":standard("Individual timed elimination competition.","All players use the same Deathmatch session.","Final individual score.","Highest final score wins.","Lower scores lose; ties require agreed tiebreaker or review."),
"Wingman":standard("Compact 2v2 round-based objective match.","Same Wingman map and official settings.","Rounds won.","Team winning required rounds wins.","Fewer rounds loses."),
"Arms Race":standard("Individual weapon-progression elimination mode.","Same Arms Race session.","Weapon progression and official win indicator.","First player to complete progression and final objective wins.","Players who do not finish first lose."),
"Custom Match":privateMode,"1v1":standard("One player faces one opponent in a CS2 duel.","Agree on map, server settings, rounds, weapons, and overtime.","Rounds or agreed duel score.","Player winning agreed rounds/objective wins.","Fewer rounds loses."),
"2v2":standard("Two-player teams compete in CS2.","Use Wingman or agreed custom 2v2 server.","Rounds won.","Team winning required rounds wins.","Fewer rounds loses."),
"5v5":standard("Full competitive teams compete.","Use official playlist or agreed server settings.","Rounds won.","Team winning regulation and required overtime wins.","Fewer rounds loses.")
},
"NBA 2K26":{
"Play Now":standard("Standard head-to-head basketball game.","Agree on teams, quarter length, difficulty, and settings.","Final in-game points.","Higher score after regulation/overtime wins.","Lower final score loses."),
"Blacktop":standard("Streetball using selected player count and target score.","Agree on 1v1/2v2/3v3, teams, target score, and house rules.","In-game target or final score.","First to target or leading at game end wins.","Lower score loses."),
"MyTEAM":standard("Head-to-head using MyTEAM lineups.","Same MyTEAM head-to-head playlist and settings.","Final points.","Higher final score wins.","Lower final score loses."),
"MyPLAYER":standard("Compete in selected MyPLAYER mode and team format.","Confirm exact playlist and roster format.","Official final result.","Side declared winner in-game wins.","Opposing side loses."),
"1v1":standard("One player against one opponent.","Confirm mode, builds/teams, game length, and settings.","Final points.","Higher score wins.","Lower score loses."),
"2v2":standard("Two-player teams compete.","Confirm rosters and mode settings.","Final team score.","Higher score wins.","Lower score loses."),
"3v3":standard("Three-player teams compete.","Confirm rosters and playlist settings.","Final team score.","Higher score wins.","Lower score loses."),
"5v5":standard("Full five-player teams compete.","Confirm rosters and playlist settings.","Final team score.","Higher score wins.","Lower score loses.")
},
"Madden NFL 26":{
"Exhibition":standard("Standard head-to-head football.","Agree on teams, quarter length, difficulty, weather, and settings.","Final points.","Higher score after regulation/overtime wins.","Lower score loses."),
"Online Head-to-Head":standard("Official online head-to-head football match.","Use same official playlist and complete game.","Final points.","Higher final score wins.","Lower score loses."),
"MUT":standard("Head-to-head using Madden Ultimate Team lineups.","Same MUT head-to-head playlist.","Final points.","Higher final score wins.","Lower score loses."),
"Franchise":standard("Agreed head-to-head Franchise matchup.","Confirm teams, league settings, quarter length, and schedule.","Final points.","Higher final score wins.","Lower score loses."),
"1v1":standard("One player faces one opponent.","Confirm mode, teams, settings, and overtime.","Final points.","Higher final score wins.","Lower score loses.")
},
"EA SPORTS FC 26":{
"Kick Off":standard("Standard head-to-head football match.","Agree on teams, half length, difficulty, and settings.","Goals; extra time/penalties if enabled.","Higher final score wins; if tied use agreed in-game tiebreaker.","Lower score loses; unresolved tie goes to review."),
"Ultimate Team":standard("Head-to-head using Ultimate Team squads.","Use same official head-to-head mode.","Final goals.","Higher final score wins including mode tiebreaker.","Lower score loses."),
"Clubs":standard("Team competition using Clubs players.","Register roster and use agreed Clubs format.","Official final team result.","Higher final score wins.","Lower score loses."),
"1v1":standard("One player faces one opponent.","Confirm mode, teams, half length, and tie handling.","Final goals.","Higher score wins; agreed extra time/penalties break ties.","Lower score loses.")
},
"WWE 2K26":{
"1v1":standard("One wrestler faces one opponent in a singles match.","Agree on stipulation, wrestlers, arena, count-out, and pin/submission settings.","Official match victory condition.","Legal pinfall, submission, or stipulation-specific win wins.","Opponent loses; ambiguous finish goes to review."),
"2v2 Tag Team":standard("Two teams of two compete in a tag-team match.","Confirm team rosters and stipulations.","Legal team finish.","Team earning legal pinfall/submission wins.","Opposing team loses."),
"Triple Threat":standard("Three competitors compete in one match.","Agree on match type and stipulations.","Official winner indicator.","Competitor achieving legal match victory wins.","Other competitors lose."),
"Fatal 4-Way":standard("Four competitors compete in one match.","Agree on match type and stipulations.","Official winner indicator.","Competitor achieving legal match victory wins.","Other competitors lose."),
"Royal Rumble":standard("Entrants join over time and attempt over-the-top-rope eliminations.","Confirm entrant list, entry order, and settings.","Official elimination order.","Last remaining wrestler wins.","Others lose by elimination order."),
"Custom":custom
},
"NHL 26":{
"Play Now":standard("Standard head-to-head hockey.","Agree on teams, period length, difficulty, and settings.","Final goals including overtime/shootout.","Higher final score wins.","Lower score loses."),
"Online Versus":standard("Official online head-to-head hockey.","Use same Online Versus playlist.","Final goals.","Higher final score wins including overtime/shootout.","Lower score loses."),
"HUT":standard("Head-to-head using Hockey Ultimate Team lineups.","Same HUT head-to-head playlist.","Final goals.","Higher final score wins.","Lower score loses."),
"World of Chel":standard("Team competition in selected World of Chel format.","Confirm team size, roster, and playlist.","Official final team result.","In-game winning team wins.","Opposing team loses."),
"1v1":standard("One player faces one opponent.","Confirm mode, teams, and settings.","Final goals.","Higher score wins including overtime/shootout.","Lower score loses."),
"3v3":standard("Three skaters per side compete.","Confirm rosters and playlist rules.","Final team goals.","Higher score wins.","Lower score loses."),
"6v6":standard("Full teams compete in 6v6.","Confirm rosters and playlist rules.","Final team goals.","Higher score wins.","Lower score loses.")
},
"Dead by Daylight":{
"Custom Match":make("One Killer faces up to four Survivors in a private trial.","Agree on Killer, Survivor roster, map, perks, offerings, and scoring before the trial. Public stats may not include custom matches.","Default competitive kill-count standard: 3–4 sacrifices = Killer win; 2 = draw; 0–1 = Survivor win.","Killer wins with 3–4 sacrifices; Survivors win with 0–1; two is a draw.","Opposing side loses under the same thresholds. Draw follows the event's published rematch/void rule."),
"1v1 Killer":make("A custom one-on-one Killer challenge with one Killer and one Survivor.","Define exact objective, map, perks, offerings, time limit, and scoring before starting; this is not the standard 1 Killer vs 4 Survivors format.","Only the objective written in accepted match rules counts.","Side meeting written objective wins.","Side failing objective loses; ambiguous objectives go to admin review."),
"1 Killer vs 4 Survivors":make("One Killer competes against a team of four Survivors.","Confirm all five participants, map, perks, offerings, and kill-count standard.","3–4 sacrifices = Killer win; 2 = draw; 0–1 = Survivor win.","Killer wins with 3–4; Survivors win with 0–1.","Opposing side loses; 2 sacrifices follows published draw rule."),
"Survivor Challenge":make("A Survivor team competes to complete objectives and escape against a Killer.","Confirm four-Survivor roster, Killer, map, perks, offerings, and whether score is escapes or sacrifices.","Default: 0–1 sacrifices = Survivor win; 2 = draw; 3–4 = Killer win. Alternative scoring must be published before entry.","Survivors win with 0–1 sacrifices under default standard.","Survivors lose with 3–4; two is a draw."),
"Killer Challenge":make("A Killer competes against four Survivors.","Confirm roster, map, perks, offerings, and kill-count standard.","3–4 sacrifices = Killer win; 2 = draw; 0–1 = Survivor win.","Killer wins with 3–4 sacrifices.","Killer loses with 0–1; two is a draw.")
}
};
export function getChallengeRuleDetails(game:string,mode:string,matchType?:string):ChallengeRuleDetails {
 if(game==="Call of Duty: Warzone"){
  if(/quads|2v2/i.test(matchType||"")||mode==="2v2")return killRace("2v2");
  if(/duos|1v1/i.test(matchType||"")||mode==="1v1")return killRace("1v1");
 }
 if(game==="Dead by Daylight"){
  if(/1v1/i.test(matchType||""))return rules[game]["1v1 Killer"];
  if(/survivor/i.test(matchType||""))return rules[game]["Survivor Challenge"];
  if(/killer|asymmetric/i.test(matchType||""))return rules[game]["1 Killer vs 4 Survivors"];
 }
 if(rules[game]?.[matchType||""])return rules[game][matchType||""];
 if(rules[game]?.[mode])return rules[game][mode];
 if(mode==="Custom"||mode==="Custom Match")return custom;
 if(/^\d+v\d+$/i.test(mode))return make(mode+" team competition.","Confirm rosters, playlist, map, match length, settings, tie handling, and restrictions before starting.","Use the selected game's official in-game score/result.","The side declared winner by official result and accepted rules wins.","Opposing side loses; conflicting evidence goes to admin review.");
 return make("Play "+game+" using the selected "+(mode||"standard")+" mode.","Before starting, confirm playlist, map, roster, match length, settings, restrictions, and tie handling.","Use official in-game scoring; custom scoring must be published before entry.","The side declared winner by the official in-game result and accepted VYPR rules wins.","Opposing side loses. Draws or incomplete evidence are held for admin review.");
}
export function getGameRuleCatalog(){return rules;}
