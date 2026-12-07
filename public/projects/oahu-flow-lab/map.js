// Schematic island geometry: illustrative, not suitable for navigation.
export const ROUTE_LABELS = {
  west: 'Kapolei · H-1',
  ewa: 'ʻEwa · H-1',
  central: 'Mililani · H-2',
  windward: 'Kāneʻohe · H-3',
  coast: 'Waiʻanae · coastal route',
};

const island = 'M 126 202 C 167 191 190 192 219 183 C 258 176 282 181 311 161 C 343 140 356 135 370 111 C 394 88 413 88 437 81 C 457 67 481 74 498 89 L 515 103 C 526 122 538 141 553 162 L 579 192 C 579 213 589 229 608 245 L 621 267 C 635 278 645 292 650 307 L 673 304 L 680 317 L 666 332 L 677 347 L 694 339 L 709 348 C 722 362 720 375 734 386 L 756 411 L 770 435 L 800 453 L 807 468 L 785 481 L 785 496 L 760 505 L 744 501 L 721 515 L 699 522 L 683 542 L 666 546 L 650 533 L 628 530 L 612 517 L 587 510 L 580 500 L 553 500 L 529 493 L 506 485 L 493 476 L 483 465 L 477 476 L 465 474 L 451 460 L 454 444 L 444 432 L 433 441 L 436 453 L 422 461 L 404 452 L 409 436 L 397 427 L 388 441 L 371 440 L 365 455 L 379 465 L 365 478 L 365 494 L 348 500 L 333 497 L 311 506 L 289 499 L 267 498 L 242 490 L 238 466 L 229 447 L 219 430 L 213 409 L 198 388 L 194 370 L 177 351 L 168 329 L 160 311 L 154 281 L 142 260 L 137 236 Z';

const paths = {
  west: 'M 281 449 C 313 448 332 423 360 414 S 410 407 436 416 S 472 430 496 447 S 544 465 590 497',
  ewa: 'M 338 474 C 338 450 342 425 362 417 C 388 409 412 414 436 423 S 473 437 495 454 S 542 472 590 497',
  central: 'M 399 300 C 414 323 422 343 413 365 S 396 393 404 407 C 412 417 425 419 437 421 S 472 436 496 452 S 545 470 590 497',
  windward: 'M 649 336 C 625 341 600 356 585 373 S 548 390 525 399 S 494 420 497 442 C 511 456 550 469 590 497',
  coast: 'M 180 340 C 189 369 214 397 226 423 S 253 450 281 449 C 313 448 332 423 360 414 S 410 407 436 416 S 472 430 496 447 S 544 465 590 497',
};

const names = {
  west: 'Kapolei to Honolulu',
  ewa: 'ʻEwa to Honolulu',
  central: 'Mililani to Honolulu',
  windward: 'Kāneʻohe to Honolulu',
  coast: 'Waiʻanae to Honolulu',
};

const roadMarkup = Object.entries(paths).map(([id, d]) => `
  <path d="${d}" class="road-underlay" data-corridor="${id}" aria-hidden="true" />
`).join('') + Object.entries(paths).map(([id, d]) => `
  <path id="route-${id}" d="${d}" class="corridor-route route route-${id}" data-corridor="${id}" tabindex="0" role="button" aria-label="Select ${names[id]} corridor" aria-pressed="false"><title>${names[id]}</title></path>
`).join('');

export function mapMarkup() {
  return `<svg id="network-map" class="network-map" viewBox="0 0 1000 650" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Schematic map of Oʻahu transportation corridors. Select a road to inspect its trips.">
  <defs>
    <pattern id="ocean-grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M 50 0 H 0 V 50" fill="none" stroke="#497078" stroke-width="0.6" opacity="0.10"/></pattern>
    <radialGradient id="ocean-light" cx="51%" cy="48%" r="70%"><stop offset="0" stop-color="#163039"/><stop offset="1" stop-color="#0b1821"/></radialGradient>
    <linearGradient id="land-shade" x1="10%" y1="0%" x2="78%" y2="100%"><stop stop-color="#203d35"/><stop offset="0.48" stop-color="#19372f"/><stop offset="1" stop-color="#16302b"/></linearGradient>
    <clipPath id="island-clip"><path d="${island}"/></clipPath>
    <filter id="island-shadow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="13"/></filter>
  </defs>
  <style>
    #network-map { display:block; width:100%; height:100%; font-family:inherit; isolation:isolate; }
    #network-map .road-underlay { fill:none; stroke:#0e2528; stroke-width:17; stroke-linecap:round; stroke-linejoin:round; cursor:pointer; }
    #network-map .corridor-route { fill:none; stroke:#daa671; stroke-width:5; stroke-linecap:round; stroke-linejoin:round; cursor:pointer; transition:stroke .3s,stroke-width .2s,opacity .2s; }
    #network-map .route-west { stroke:#ea9973; }
    #network-map .route-ewa { stroke:#e8af77; }
    #network-map .route-central { stroke:#d8b781; }
    #network-map .route-windward { stroke:#bfc69b; }
    #network-map .route-coast { stroke:#b8c6a3; }
    #network-map .corridor-route:hover, #network-map .corridor-route:focus-visible { stroke:#fff4d5; stroke-width:8; outline:none; }
    #network-map .corridor-route.is-selected, #network-map .corridor-route[aria-pressed="true"] { stroke-width:7; }
    #network-map .map-label { fill:#dce7df; font-size:14px; font-weight:500; paint-order:stroke; stroke:#17332e; stroke-width:5; stroke-linejoin:round; pointer-events:none; }
    #network-map .map-label-major { fill:#f3f4e9; font-weight:650; font-size:17px; }
    #network-map .map-label-small { fill:#9db4ac; font-size:11px; }
    #network-map .map-town { fill:#d9e6d8; stroke:#1a3830; stroke-width:3; pointer-events:none; }
    #network-map .highway-label { fill:#cedbd0; font-size:10px; font-weight:600; letter-spacing:.3px; text-anchor:middle; }
    #network-map .rail-line { fill:none; stroke:#c6a0ed; stroke-width:3.4; stroke-linecap:round; stroke-linejoin:round; pointer-events:none; }
    #network-map .rail-station { fill:#1b3932; stroke:#c6a0ed; stroke-width:1.8; pointer-events:none; }
    #network-map #rail-future { display:none; fill:none; stroke:#c6a0ed; stroke-width:2; stroke-dasharray:3 6; opacity:.58; }
    #network-map .terrain { fill:none; stroke:#6d9672; stroke-width:1; opacity:.15; }
    #network-map .terrain-label { fill:#739980; font-size:10px; letter-spacing:4px; opacity:.54; font-weight:500; }
    #network-map .map-water-label { fill:#72909b; opacity:.46; font-size:10px; letter-spacing:4px; font-weight:500; }
    #network-map .map-landmark { fill:#a9c4b7; font-size:10px; letter-spacing:1px; paint-order:stroke; stroke:#17332e; stroke-width:4; }
    @media(prefers-reduced-motion:reduce) { #network-map .corridor-route { transition:none; } }
  </style>
  <g aria-hidden="true">
    <rect width="1000" height="650" fill="url(#ocean-light)"/>
    <rect width="1000" height="650" fill="url(#ocean-grid)"/>
    <path d="${island}" fill="none" stroke="#67a1a1" stroke-width="18" opacity=".075" filter="url(#island-shadow)"/>
    <path d="${island}" fill="url(#land-shade)" stroke="#719384" stroke-opacity=".32" stroke-width="1.5"/>
    <g clip-path="url(#island-clip)" class="terrain">
      <path d="M 143 213 C 188 218 210 246 232 282 S 263 329 280 361 S 276 399 303 424"/>
      <path d="M 161 207 C 204 221 224 249 246 281 S 276 326 289 352 S 301 390 319 420"/>
      <path d="M 183 203 C 220 222 234 244 256 272 S 289 319 301 345 S 311 385 333 401"/>
      <path d="M 203 201 C 236 223 246 243 269 270 S 299 313 313 339 S 331 379 344 390"/>
      <path d="M 173 233 C 202 250 214 279 236 309 S 249 352 271 379"/>
      <path d="M 151 232 C 174 258 182 283 203 310 S 223 354 242 377 S 253 407 273 425"/>
      <path d="M 216 213 C 250 235 263 250 280 277 S 314 320 325 345"/>
      <path d="M 478 84 C 458 133 467 155 475 191 S 499 247 517 286 S 548 331 570 355 S 593 399 626 428 S 670 462 700 476 S 750 480 777 474"/>
      <path d="M 461 84 C 442 129 450 163 458 193 S 483 252 500 293 S 531 340 553 363 S 576 411 611 443 S 658 479 684 491 S 730 501 754 496"/>
      <path d="M 443 84 C 424 129 432 163 441 197 S 462 251 480 294 S 508 342 530 370 S 554 414 590 451"/>
      <path d="M 426 85 C 408 127 413 164 422 199 S 445 256 462 298 S 489 345 510 373"/>
      <path d="M 499 101 C 485 140 483 154 493 188 S 515 240 535 281 S 568 326 589 349 S 611 389 643 417 S 678 445 718 462"/>
      <path d="M 511 124 C 503 150 505 172 517 200 S 544 251 554 276 S 584 315 609 336"/>
      <path d="M 412 101 C 392 139 395 161 403 201 S 427 258 441 296 S 467 345 485 365"/>
      <path d="M 393 113 C 377 147 379 170 388 203 S 411 260 424 294"/>
      <path d="M 604 370 C 628 386 643 408 671 424 S 717 450 747 448"/>
    </g>
    <g fill="none" stroke="#82a28e" stroke-width="1.4" stroke-opacity=".20" stroke-linecap="round">
      <path d="M 181 339 C 187 306 174 268 160 239 S 177 217 211 206 C 253 196 282 197 315 180 S 353 153 377 128 S 437 107 478 98 C 495 134 507 159 532 183 S 551 222 574 245 S 604 301 648 337"/>
      <path d="M 399 300 C 385 280 355 251 338 222 S 322 195 315 180"/>
      <path d="M 648 337 C 673 355 690 366 705 389 S 721 425 756 463"/>
      <path d="M 756 463 C 748 483 727 492 709 502 S 685 525 667 524 S 621 511 590 497"/>
      <path d="M 338 474 L 285 472 L 250 471"/>
      <path d="M 360 414 C 357 386 365 361 365 338 S 362 306 375 286"/>
    </g>
    <text class="terrain-label" x="245" y="290" transform="rotate(57 245 290)">WAIʻANAE RANGE</text>
    <text class="terrain-label" x="483" y="231" transform="rotate(61 483 231)">KOʻOLAU RANGE</text>
    <text class="map-water-label" x="87" y="474" transform="rotate(-90 87 474)">PACIFIC OCEAN</text>
    <text class="map-water-label" x="662" y="199">WINDWARD COAST</text>
    <text class="map-water-label" x="477" y="599">MĀMALA BAY</text>
    <text class="map-water-label" x="291" y="97">NORTH SHORE</text>
    <text class="map-water-label" x="409" y="490" text-anchor="middle" style="font-size:8px;letter-spacing:2px">PEARL HARBOR</text>
  </g>
  <g id="road-network">${roadMarkup}</g>
  <g id="rail-network" aria-label="Skyline alignment shown from East Kapolei to Kalihi; dashed segment indicates future downtown connection">
    <path id="route-rail" class="rail-line" d="M 285 472 C 302 458 310 440 330 433 L 366 427 C 391 422 413 428 437 435 S 464 450 474 466 C 489 483 517 481 544 484"/>
    <path id="rail-future" d="M 544 484 C 563 488 578 498 590 507"/>
    <g aria-hidden="true"><circle class="rail-station" cx="285" cy="472" r="3.5"/><circle class="rail-station" cx="330" cy="433" r="3"/><circle class="rail-station" cx="366" cy="427" r="3"/><circle class="rail-station" cx="437" cy="435" r="3"/><circle class="rail-station" cx="474" cy="466" r="3"/><circle class="rail-station" cx="509" cy="481" r="3"/><circle class="rail-station" cx="544" cy="484" r="4"/></g>
  </g>
  <g id="particles" aria-hidden="true" pointer-events="none"></g>
  <g class="map-labels" aria-hidden="true">
    <circle class="map-town" cx="180" cy="340" r="4"/><text class="map-label" x="151" y="339" text-anchor="end">Waiʻanae</text>
    <circle class="map-town" cx="281" cy="449" r="4"/><text class="map-label" x="273" y="432" text-anchor="end">Kapolei</text>
    <circle class="map-town" cx="338" cy="474" r="4"/><text class="map-label" x="338" y="518" text-anchor="middle">ʻEwa</text>
    <text class="map-label map-label-small" x="288" y="491" text-anchor="end">East Kapolei</text>
    <text class="map-label map-label-small" x="360" y="397" text-anchor="middle">Waipahu</text>
    <circle class="map-town" cx="399" cy="300" r="4"/><text class="map-label" x="378" y="299" text-anchor="end">Mililani</text>
    <circle class="map-town" cx="436" cy="416" r="4"/><text class="map-label" x="448" y="397" text-anchor="middle">Pearl City</text>
    <text class="map-label map-label-small" x="487" y="423">ʻAiea</text>
    <text class="map-label map-label-small" x="500" y="510" text-anchor="middle">Airport</text>
    <text class="map-label map-label-small" x="550" y="457">Kalihi</text>
    <circle class="map-town" cx="590" cy="497" r="5"/><text class="map-label map-label-major" x="584" y="543" text-anchor="middle">Honolulu</text>
    <text class="map-label" x="679" y="565" text-anchor="middle">Waikīkī</text>
    <circle class="map-town" cx="649" cy="336" r="4"/><text class="map-label" x="679" y="317">Kāneʻohe</text>
    <circle class="map-town" cx="756" cy="463" r="4"/><text class="map-label" x="799" y="431" text-anchor="middle">East Honolulu</text>
    <circle class="map-town" cx="315" cy="180" r="3"/><text class="map-label" x="311" y="158" text-anchor="end">Haleʻiwa</text>
    <g transform="translate(301 446)"><rect x="-15" y="-9" width="30" height="18" rx="5" fill="#29463a" stroke="#809580" stroke-opacity=".5"/><text class="highway-label" y="3.5">H-1</text></g>
    <g transform="translate(413 354)"><rect x="-15" y="-9" width="30" height="18" rx="5" fill="#29463a" stroke="#809580" stroke-opacity=".5"/><text class="highway-label" y="3.5">H-2</text></g>
    <g transform="translate(563 384)"><rect x="-15" y="-9" width="30" height="18" rx="5" fill="#29463a" stroke="#809580" stroke-opacity=".5"/><text class="highway-label" y="3.5">H-3</text></g>
    <text class="map-landmark" x="347" y="566">OʻAHU</text>
    <g transform="translate(885 533)" fill="none" stroke="#718b91" stroke-width="1"><path d="M 0 30 V 0 M -4 7 L 0 0 L 4 7"/><text x="0" y="-12" fill="#8aa1a5" stroke="none" font-size="10" text-anchor="middle">N</text></g>
  </g>
</svg>`;
}
