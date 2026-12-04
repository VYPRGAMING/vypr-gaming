export type VyprAvatarConfig = {
  presentation: "masculine" | "feminine" | "androgynous";
  skin: string;
  hair: string;
  hairstyle: string;
  outfit: string;
  eyes: string;
  piercings: string;
  tattoo: string;
  accessory: string;
};

export const defaultVyprAvatar: VyprAvatarConfig = {
  presentation: "androgynous", skin: "#bd8064", hair: "#211b27",
  hairstyle: "textured", outfit: "streetwear", eyes: "#49302b",
  piercings: "none", tattoo: "none", accessory: "none",
};

export const avatarChoices = {
  presentation: ["masculine", "feminine", "androgynous"],
  skin: ["#f1c7a5", "#dca783", "#bd8064", "#925b46", "#653d32", "#3d2926"],
  hair: ["#17151b", "#38251f", "#75472e", "#c6a16a", "#b34e37", "#ded7cc"],
  hairstyle: ["textured", "fade", "long", "curls", "undercut", "shaved"],
  outfit: ["streetwear", "hoodie", "bomber", "leather", "jersey", "tactical"],
  eyes: ["#49302b", "#315b70", "#4d6849", "#6b5142", "#77717b"],
  piercings: ["none", "nose", "septum", "brow", "earrings", "multiple"],
  tattoo: ["none", "sleeve", "neck", "chest", "face", "geometric"],
  accessory: ["none", "glasses", "cap", "headphones", "chain", "beanie"],
} as const;

const hairPaths: Record<string, string> = {
  textured: "M142 170 Q132 90 205 78 Q282 58 335 116 Q355 138 348 187 L327 160 Q303 134 278 135 Q243 166 190 147 Q164 147 142 170Z",
  fade: "M145 167 Q135 92 205 78 Q283 61 337 119 Q350 139 343 166 L319 140 Q280 118 242 137 Q190 153 145 167Z",
  long: "M137 170 Q125 87 204 75 Q291 57 345 123 Q364 164 350 270 L321 306 L310 172 Q275 133 237 142 Q180 154 153 182 L153 296 L132 273Z",
  curls: "M140 177 Q123 130 150 103 Q153 70 191 78 Q207 52 237 75 Q264 52 286 82 Q326 79 340 115 Q367 145 340 183 L322 156 Q295 130 270 143 Q231 165 193 145 Q164 145 140 177Z",
  undercut: "M143 174 Q128 93 205 78 Q285 59 337 120 Q351 140 341 170 L317 143 Q285 125 254 138 Q206 159 177 147 L163 186Z",
  shaved: "M148 160 Q147 100 205 82 Q272 64 320 108 Q338 128 337 159 Q302 120 260 125 Q202 127 148 160Z",
};

const outfitColors: Record<string, [string, string]> = {
  streetwear: ["#292536", "#8f5ad7"], hoodie: ["#22232c", "#6d52a4"],
  bomber: ["#253b3d", "#b78b4d"], leather: ["#17171e", "#55515d"],
  jersey: ["#32213f", "#b58aff"], tactical: ["#343a3d", "#a0a4a7"],
};

export function buildVyprAvatarSvg(config: VyprAvatarConfig): string {
  const c = { ...defaultVyprAvatar, ...config };
  const [shirt, accent] = outfitColors[c.outfit] || outfitColors.streetwear;
  const longHair = c.hairstyle === "long";
  const feminine = c.presentation === "feminine";
  const shoulder = feminine ? "M92 512 Q104 383 172 356 Q202 341 240 342 Q278 341 308 356 Q376 383 388 512Z" : "M70 512 Q83 379 161 356 Q198 344 240 344 Q282 344 319 356 Q397 379 410 512Z";
  const clothes = c.outfit === "hoodie"
    ? '<path d="M169 369 Q240 415 311 369 L337 512 H143Z" fill="' + shirt + '"/><path d="M169 369 Q240 424 311 369 L286 512 H194Z" fill="' + accent + '" opacity=".34"/><path d="M198 374 Q240 413 282 374" fill="none" stroke="#ffffff" stroke-opacity=".23" stroke-width="5"/>'
    : c.outfit === "bomber"
    ? '<path d="M160 366 L240 404 L320 366 L355 512 H125Z" fill="' + shirt + '"/><path d="M240 404 V512" stroke="' + accent + '" stroke-width="8"/><path d="M160 382 L191 512 M320 382 L289 512" stroke="' + accent + '" stroke-width="5"/>'
    : c.outfit === "leather"
    ? '<path d="M160 365 L240 403 L320 365 L365 512 H115Z" fill="' + shirt + '"/><path d="M160 365 L215 512 M320 365 L265 512" stroke="#77717d" stroke-width="7"/><path d="M202 392 L240 420 L278 392" fill="none" stroke="' + accent + '" stroke-width="4"/>'
    : c.outfit === "jersey"
    ? '<path d="M160 365 L240 401 L320 365 L355 512 H125Z" fill="' + shirt + '"/><path d="M178 390 H302" stroke="' + accent + '" stroke-width="10"/><path d="M240 419 V495" stroke="' + accent + '" stroke-width="5"/>'
    : c.outfit === "tactical"
    ? '<path d="M160 365 L240 401 L320 365 L355 512 H125Z" fill="' + shirt + '"/><path d="M180 398 H300 V480 H180Z" fill="#1c2226" stroke="' + accent + '" stroke-width="4"/><path d="M240 401 V512" stroke="' + accent + '" stroke-width="5"/>'
    : '<path d="M160 365 L240 401 L320 365 L355 512 H125Z" fill="' + shirt + '"/><path d="M160 365 L240 401 L320 365" fill="none" stroke="' + accent + '" stroke-width="8"/>';
  const piercing = c.piercings === "none" ? "" :
    c.piercings === "nose" ? '<circle cx="257" cy="270" r="5" fill="#d9dce4"/>' :
    c.piercings === "septum" ? '<path d="M232 282 Q240 296 248 282" fill="none" stroke="#d9dce4" stroke-width="5" stroke-linecap="round"/>' :
    c.piercings === "brow" ? '<path d="M278 218 Q291 207 300 216" fill="none" stroke="#d9dce4" stroke-width="5" stroke-linecap="round"/>' :
    c.piercings === "earrings" ? '<circle cx="151" cy="264" r="7" fill="none" stroke="#e2c27e" stroke-width="4"/><circle cx="329" cy="264" r="7" fill="none" stroke="#e2c27e" stroke-width="4"/>' :
    '<circle cx="257" cy="270" r="5" fill="#d9dce4"/><path d="M232 282 Q240 296 248 282" fill="none" stroke="#d9dce4" stroke-width="5"/><circle cx="329" cy="264" r="7" fill="none" stroke="#e2c27e" stroke-width="4"/>';
  const tattoo = c.tattoo === "none" ? "" :
    c.tattoo === "sleeve" ? '<path d="M117 404 Q137 390 153 412 L137 493 H110Z" fill="none" stroke="#16151d" stroke-width="5" opacity=".8"/><path d="M327 404 Q343 390 363 412 L370 493 H343Z" fill="none" stroke="#16151d" stroke-width="5" opacity=".8"/>' :
    c.tattoo === "neck" ? '<path d="M204 338 Q240 363 276 338 M211 347 L240 360 L269 347" fill="none" stroke="#33242a" stroke-width="4"/>' :
    c.tattoo === "chest" ? '<path d="M195 422 L210 438 L225 422 L240 440 L255 422 L270 438 L285 422" fill="none" stroke="#17151d" stroke-width="5"/>' :
    c.tattoo === "face" ? '<path d="M288 244 l8 8 -8 8 -8 -8Z" fill="#3a2528"/>' :
    '<path d="M180 423 L194 438 L180 453 L166 438Z M300 423 L314 438 L300 453 L286 438Z" fill="none" stroke="#17151d" stroke-width="4"/>';
  const accessory = c.accessory === "none" ? "" :
    c.accessory === "glasses" ? '<g fill="none" stroke="#211d2a" stroke-width="7"><rect x="169" y="211" width="62" height="43" rx="15"/><rect x="249" y="211" width="62" height="43" rx="15"/><path d="M231 229 H249"/></g>' :
    c.accessory === "cap" ? '<path d="M145 157 Q151 87 240 89 Q322 89 337 157 L350 170 Q240 148 130 174Z" fill="#25212d"/><path d="M145 157 Q240 135 337 157" fill="none" stroke="#9b70d2" stroke-width="5"/>' :
    c.accessory === "headphones" ? '<path d="M135 229 V183 Q140 91 240 91 Q340 91 345 183 V229" fill="none" stroke="#292530" stroke-width="17"/><rect x="126" y="210" width="27" height="65" rx="11" fill="#8d61c5"/><rect x="327" y="210" width="27" height="65" rx="11" fill="#8d61c5"/>' :
    c.accessory === "chain" ? '<path d="M178 367 Q240 425 302 367" fill="none" stroke="#d5b66d" stroke-width="6"/><path d="M240 395 l10 12 -10 12 -10 -12Z" fill="#b58aff"/>' :
    '<path d="M143 162 Q150 83 240 84 Q330 83 337 162 L345 177 Q240 149 135 177Z" fill="#28232e"/><path d="M155 155 Q240 132 325 155" stroke="#9b70d2" stroke-width="4" fill="none"/>';
  const hair = c.accessory === "cap" || c.accessory === "beanie" ? "" : hairPaths[c.hairstyle] || hairPaths.textured;
  const beard = c.presentation === "masculine" ? '<path d="M178 277 Q240 353 302 277 Q293 337 240 344 Q187 337 178 277Z" fill="' + c.hair + '" opacity=".72"/>' : "";
  const hairBack = longHair ? '<path d="M142 170 Q124 207 139 317 L169 349 L175 178Z M338 170 Q356 207 341 317 L311 349 L305 178Z" fill="' + c.hair + '"/>' : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 520" width="480" height="520">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#342044"/><stop offset=".55" stop-color="#171321"/><stop offset="1" stop-color="#0d0b12"/></linearGradient>
    <radialGradient id="skin" cx=".35" cy=".25" r=".8"><stop stop-color="#ffe0c4"/><stop offset=".45" stop-color="${c.skin}"/><stop offset="1" stop-color="#694638"/></radialGradient>
    <linearGradient id="shirt" x2="0" y2="1"><stop stop-color="#ffffff" stop-opacity=".12"/><stop offset="1" stop-color="#000000" stop-opacity=".25"/></linearGradient>
    <filter id="shadow"><feGaussianBlur stdDeviation="12"/></filter>
  </defs>
  <rect width="480" height="520" rx="38" fill="url(#bg)"/>
  <circle cx="240" cy="222" r="177" fill="#a66bff" opacity=".1" filter="url(#shadow)"/>
  <path d="${shoulder}" fill="#c68d73"/>
  <path d="M198 322 Q240 351 282 322 V388 Q240 423 198 388Z" fill="url(#skin)"/>
  <path d="M148 181 Q148 112 240 108 Q332 112 332 181 V265 Q332 330 240 350 Q148 330 148 265Z" fill="url(#skin)"/>
  <ellipse cx="147" cy="252" rx="17" ry="28" fill="${c.skin}"/><ellipse cx="333" cy="252" rx="17" ry="28" fill="${c.skin}"/>
  <path d="M183 228 Q205 214 224 228" stroke="${c.hair}" stroke-width="8" stroke-linecap="round" fill="none"/>
  <path d="M256 228 Q276 214 297 228" stroke="${c.hair}" stroke-width="8" stroke-linecap="round" fill="none"/>
  <ellipse cx="205" cy="246" rx="10" ry="13" fill="#fff"/><ellipse cx="276" cy="246" rx="10" ry="13" fill="#fff"/>
  <ellipse cx="207" cy="248" rx="6" ry="9" fill="${c.eyes}"/><ellipse cx="278" cy="248" rx="6" ry="9" fill="${c.eyes}"/>
  <circle cx="209" cy="244" r="2.5" fill="#fff"/><circle cx="280" cy="244" r="2.5" fill="#fff"/>
  <path d="M239 249 Q229 278 240 282 Q250 284 252 278" fill="none" stroke="#855b4c" stroke-width="5" stroke-linecap="round"/>
  <path d="M218 306 Q240 319 263 306" fill="none" stroke="#713c42" stroke-width="5" stroke-linecap="round"/>
  ${hairBack}
  <path d="${hair}" fill="${c.hair}"/>
  <path d="M171 145 Q213 89 281 117" fill="none" stroke="#ffffff" stroke-opacity=".13" stroke-width="8" stroke-linecap="round"/>
  ${beard}
  ${piercing}${accessory}
  <path d="${shoulder}" fill="#000" opacity=".04"/>
  ${clothes}
  <path d="M160 365 L240 401 L320 365" fill="none" stroke="#ffffff" stroke-opacity=".13" stroke-width="5"/>
  ${tattoo}
  <path d="M240 401 V512" stroke="#ffffff" stroke-opacity=".05" stroke-width="3"/>
  <rect x="18" y="18" width="444" height="484" rx="28" fill="none" stroke="#ffffff" stroke-opacity=".09" stroke-width="2"/>
  <metadata id="vypr-config">${encodeURIComponent(JSON.stringify(c))}</metadata>
</svg>`;
  return svg;
}

export function vyprAvatarDataUri(config: VyprAvatarConfig): string {
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(buildVyprAvatarSvg(config));
}

export function readVyprAvatarConfig(value: string): VyprAvatarConfig | null {
  if (!value.startsWith("data:image/svg+xml")) return null;
  try {
    const decoded = decodeURIComponent(value.slice(value.indexOf(",") + 1));
    const match = decoded.match(/<metadata id="vypr-config">([^<]+)<\/metadata>/);
    if (!match) return null;
    return { ...defaultVyprAvatar, ...JSON.parse(decodeURIComponent(match[1])) };
  } catch { return null; }
}
