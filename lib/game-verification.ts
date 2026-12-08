export type EvidenceSource = "api" | "screenshot_ocr" | "replay" | "manual";
export type VerificationStatus = "evidence_pending" | "verified" | "review_required" | "rejected";

export type NormalizedPlayerResult = {
  playerId?: string;
  displayName: string;
  kills?: number;
  deaths?: number;
  placement?: number;
  score?: number;
  roundsWon?: number;
  sacrifices?: number;
  result?: "win" | "loss" | "draw";
};

export type NormalizedMatchEvidence = {
  source: EvidenceSource;
  gameTitle: string;
  gameMode: string;
  matchId?: string;
  completedAt?: string;
  authoritative: boolean;
  players: NormalizedPlayerResult[];
  metadata?: Record<string, unknown>;
};

export type GameVerificationAdapter = {
  gameTitle: string;
  apiAvailability: "approved" | "candidate" | "unavailable" | "provider_required";
  apiNotes: string;
  supportedEvidence: EvidenceSource[];
  identityFields: Array<"playerId" | "displayName">;
  statFields: Array<keyof NormalizedPlayerResult>;
  autoVerificationEligible: boolean;
};

export const gameVerificationAdapters: Record<string, GameVerificationAdapter> = {
  "Call of Duty: Warzone": {
    gameTitle: "Call of Duty: Warzone", apiAvailability: "provider_required",
    apiNotes: "Third-party provider must be selected, licensed, credentialed, and validated before production use.",
    supportedEvidence: ["api", "screenshot_ocr", "replay", "manual"], identityFields: ["playerId", "displayName"],
    statFields: ["kills", "deaths", "placement", "result"], autoVerificationEligible: false
  },
  "Call of Duty: Modern Warfare III": {
    gameTitle: "Call of Duty: Modern Warfare III", apiAvailability: "provider_required",
    apiNotes: "A permitted third-party match-data provider is required; otherwise use scoreboard/replay evidence.",
    supportedEvidence: ["api", "screenshot_ocr", "replay", "manual"], identityFields: ["playerId", "displayName"],
    statFields: ["kills", "deaths", "score", "roundsWon", "result"], autoVerificationEligible: false
  },
  "Call of Duty: Black Ops 6": {
    gameTitle: "Call of Duty: Black Ops 6", apiAvailability: "provider_required",
    apiNotes: "A permitted third-party match-data provider is required; otherwise use scoreboard/replay evidence.",
    supportedEvidence: ["api", "screenshot_ocr", "replay", "manual"], identityFields: ["playerId", "displayName"],
    statFields: ["kills", "deaths", "score", "roundsWon", "result"], autoVerificationEligible: false
  },
  "Call of Duty: Black Ops 7": {
    gameTitle: "Call of Duty: Black Ops 7", apiAvailability: "provider_required",
    apiNotes: "A permitted third-party match-data provider is required; otherwise use scoreboard/replay evidence.",
    supportedEvidence: ["api", "screenshot_ocr", "replay", "manual"], identityFields: ["playerId", "displayName"],
    statFields: ["kills", "deaths", "score", "roundsWon", "result"], autoVerificationEligible: false
  },
  "Fortnite": {
    gameTitle: "Fortnite", apiAvailability: "candidate",
    apiNotes: "Epic's public APIs do not expose general individual Battle Royale match history; third-party match providers require licensing review.",
    supportedEvidence: ["api", "screenshot_ocr", "replay", "manual"], identityFields: ["playerId", "displayName"],
    statFields: ["kills", "placement", "score", "result"], autoVerificationEligible: false
  },
  "Apex Legends": {
    gameTitle: "Apex Legends", apiAvailability: "unavailable",
    apiNotes: "Do not rely on commercial Tracker Network access without explicit permission. Prefer replay/scoreboard evidence and manual review.",
    supportedEvidence: ["screenshot_ocr", "replay", "manual"], identityFields: ["displayName"],
    statFields: ["kills", "deaths", "placement", "score", "result"], autoVerificationEligible: false
  },
  "Dead by Daylight": {
    gameTitle: "Dead by Daylight", apiAvailability: "unavailable",
    apiNotes: "Official public stats do not provide a general custom-match verification API. Official tracker data excludes custom matches.",
    supportedEvidence: ["screenshot_ocr", "replay", "manual"], identityFields: ["displayName"],
    statFields: ["sacrifices", "result"], autoVerificationEligible: false
  },
  "Tom Clancy's Rainbow Six Siege": {
    gameTitle: "Tom Clancy's Rainbow Six Siege", apiAvailability: "candidate",
    apiNotes: "No commercial API integration is approved yet; validate provider permissions and data coverage before use.",
    supportedEvidence: ["api", "screenshot_ocr", "replay", "manual"], identityFields: ["playerId", "displayName"],
    statFields: ["kills", "deaths", "score", "roundsWon", "result"], autoVerificationEligible: false
  },
  "Counter-Strike 2": {
    gameTitle: "Counter-Strike 2", apiAvailability: "candidate",
    apiNotes: "Demo/replay parsing is the preferred independent source; public profile APIs alone are not match proof.",
    supportedEvidence: ["api", "screenshot_ocr", "replay", "manual"], identityFields: ["playerId", "displayName"],
    statFields: ["kills", "deaths", "score", "roundsWon", "result"], autoVerificationEligible: false
  },
  "NBA 2K26": {
    gameTitle: "NBA 2K26", apiAvailability: "unavailable",
    apiNotes: "No approved individual match-result API is configured. Use the final scoreboard and manual review.",
    supportedEvidence: ["screenshot_ocr", "manual"], identityFields: ["displayName"],
    statFields: ["score", "result"], autoVerificationEligible: false
  },
  "Madden NFL 26": {
    gameTitle: "Madden NFL 26", apiAvailability: "unavailable",
    apiNotes: "No approved individual match-result API is configured. Use the final scoreboard and manual review.",
    supportedEvidence: ["screenshot_ocr", "manual"], identityFields: ["displayName"],
    statFields: ["score", "result"], autoVerificationEligible: false
  },
  "EA SPORTS FC 26": {
    gameTitle: "EA SPORTS FC 26", apiAvailability: "unavailable",
    apiNotes: "No approved individual match-result API is configured. Use the final scoreboard and manual review.",
    supportedEvidence: ["screenshot_ocr", "manual"], identityFields: ["displayName"],
    statFields: ["score", "result"], autoVerificationEligible: false
  },
  "WWE 2K26": {
    gameTitle: "WWE 2K26", apiAvailability: "unavailable",
    apiNotes: "No approved match-result API is configured. Use the in-game winner/finish screen and manual review.",
    supportedEvidence: ["screenshot_ocr", "manual"], identityFields: ["displayName"],
    statFields: ["result"], autoVerificationEligible: false
  },
  "NHL 26": {
    gameTitle: "NHL 26", apiAvailability: "unavailable",
    apiNotes: "No approved individual match-result API is configured. Use the final scoreboard and manual review.",
    supportedEvidence: ["screenshot_ocr", "manual"], identityFields: ["displayName"],
    statFields: ["score", "result"], autoVerificationEligible: false
  }
};

export function getGameVerificationAdapter(gameTitle: string): GameVerificationAdapter | null {
  return gameVerificationAdapters[gameTitle] || null;
}

function normalizeName(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
}

function samePlayers(a: NormalizedMatchEvidence, b: NormalizedMatchEvidence): boolean {
  if (a.players.length !== b.players.length) return false;
  const left = a.players.map(p => p.playerId || normalizeName(p.displayName)).sort();
  const right = b.players.map(p => p.playerId || normalizeName(p.displayName)).sort();
  return left.every((value, index) => value === right[index]);
}

function sameStats(a: NormalizedMatchEvidence, b: NormalizedMatchEvidence, fields: Array<keyof NormalizedPlayerResult>): boolean {
  for (const field of fields) {
    const left = new Map(a.players.map(p => [p.playerId || normalizeName(p.displayName), p[field]]));
    const right = new Map(b.players.map(p => [p.playerId || normalizeName(p.displayName), p[field]]));
    for (const [player, value] of left) {
      if (value === undefined && right.get(player) === undefined) continue;
      if (value !== right.get(player)) return false;
    }
  }
  return true;
}

export function evaluateMatchEvidence(
  gameTitle: string,
  evidence: NormalizedMatchEvidence[]
): { status: VerificationStatus; confidence: number; reason: string; comparedSources: EvidenceSource[] } {
  const adapter = getGameVerificationAdapter(gameTitle);
  if (!adapter) return { status: "review_required", confidence: 0, reason: "No game adapter is registered. Manual review is required.", comparedSources: evidence.map(e => e.source) };
  const valid = evidence.filter(item => item.gameTitle === gameTitle && adapter.supportedEvidence.includes(item.source));
  if (!valid.length) return { status: "evidence_pending", confidence: 0, reason: "No supported evidence has been submitted.", comparedSources: [] };
  const apiOrReplay = valid.find(item => item.authoritative && (item.source === "api" || item.source === "replay"));
  const screenshot = valid.find(item => item.source === "screenshot_ocr");
  if (apiOrReplay && screenshot) {
    if (apiOrReplay.matchId && screenshot.matchId && apiOrReplay.matchId !== screenshot.matchId) {
      return { status: "review_required", confidence: 0.25, reason: "The authoritative source and screenshot refer to different matches.", comparedSources: [apiOrReplay.source, screenshot.source] };
    }
    if (!samePlayers(apiOrReplay, screenshot)) {
      return { status: "review_required", confidence: 0.35, reason: "Player identities do not match across evidence sources.", comparedSources: [apiOrReplay.source, screenshot.source] };
    }
    if (!sameStats(apiOrReplay, screenshot, adapter.statFields)) {
      return { status: "review_required", confidence: 0.4, reason: "Scores or player statistics conflict across evidence sources.", comparedSources: [apiOrReplay.source, screenshot.source] };
    }
    if (adapter.autoVerificationEligible) {
      return { status: "verified", confidence: 0.99, reason: "Authoritative match data and screenshot evidence agree.", comparedSources: [apiOrReplay.source, screenshot.source] };
    }
    return { status: "review_required", confidence: 0.85, reason: "Evidence sources agree, but this game's adapter is not approved for automatic settlement yet.", comparedSources: [apiOrReplay.source, screenshot.source] };
  }
  if (valid.some(item => item.source === "screenshot_ocr" || item.source === "manual")) {
    return { status: "review_required", confidence: 0.5, reason: "Screenshot/manual evidence is available, but there is no independent authoritative source. Admin review is required.", comparedSources: valid.map(e => e.source) };
  }
  return { status: "evidence_pending", confidence: 0.2, reason: "An authoritative source is present, but independent corroborating evidence is still missing.", comparedSources: valid.map(e => e.source) };
}
