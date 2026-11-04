/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Distinct hand-built SVG comic panel illustrations with inked line weights,
 * hatched shadows, screen-tones, and expressive character compositions.
 */

// Helper to encode SVG to data URL for robust img src rendering
export function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

export const SeedArtworks = {
  // --- THE CURSED BOOK (Horror, Western Comic) ---
  cursedBookCover: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" width="100%" height="100%">
      <rect width="600" height="800" fill="#FFFDF7"/>
      <!-- Background ominous architecture -->
      <path d="M0,450 L120,400 L250,420 L400,380 L600,430 L600,800 L0,800 Z" fill="#F3EFE4" stroke="#252238" stroke-width="2"/>
      <line x1="80" y1="410" x2="80" y2="700" stroke="#252238" stroke-width="2"/>
      <line x1="160" y1="415" x2="160" y2="720" stroke="#252238" stroke-width="2"/>
      <!-- Book on pedestal -->
      <rect x="220" y="480" width="160" height="220" rx="4" fill="#252238" stroke="#252238" stroke-width="3"/>
      <rect x="235" y="495" width="130" height="190" fill="#FFD447" stroke="#252238" stroke-width="2"/>
      <circle cx="300" cy="580" r="36" fill="#FFFDF7" stroke="#252238" stroke-width="3"/>
      <path d="M285,580 C290,560 310,560 315,580 C310,600 290,600 285,580 Z" fill="#252238"/>
      <circle cx="300" cy="580" r="8" fill="#FFD447"/>
      <!-- Glowing curse tendrils / ink splatters -->
      <path d="M260,470 C240,400 320,340 280,260 C270,240 290,200 330,170" fill="none" stroke="#252238" stroke-width="4" stroke-dasharray="6,4"/>
      <path d="M340,470 C360,390 310,310 350,230 C365,200 350,150 320,120" fill="none" stroke="#252238" stroke-width="3"/>
      <!-- Comic Title Typography in SVG -->
      <rect x="50" y="80" width="500" height="110" fill="#FFFDF7" stroke="#252238" stroke-width="4"/>
      <text x="300" y="145" text-anchor="middle" font-family="'Manrope', sans-serif" font-weight="900" font-size="44" fill="#252238" letter-spacing="2">THE CURSED BOOK</text>
      <text x="300" y="175" text-anchor="middle" font-family="'Manrope', sans-serif" font-weight="700" font-size="14" fill="#5F5B70" letter-spacing="4">CHAPTER 1: PURANI HAVELI</text>
      <!-- Shadow crosshatch -->
      <pattern id="hatchCover" width="10" height="10" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
        <line x1="0" y1="0" x2="0" y2="10" stroke="#252238" stroke-width="1.5"/>
      </pattern>
      <rect x="220" y="700" width="160" height="50" fill="url(#hatchCover)" opacity="0.4"/>
      <!-- Corner comic badge -->
      <polygon points="530,20 580,20 580,70" fill="#FFD447" stroke="#252238" stroke-width="2"/>
    </svg>
  `),

  // Page 1, Panel 1: Library entrance in thunderstorm
  cursed_p1_p1: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="100%" height="100%">
      <rect width="800" height="450" fill="#FFFDF7"/>
      <!-- Distant arched doorway -->
      <rect x="0" y="0" width="800" height="450" fill="#F3EFE4"/>
      <path d="M260,450 L260,160 Q400,60 540,160 L540,450 Z" fill="#252238"/>
      <!-- Lightning bolt piercing the night -->
      <polygon points="410,10 380,120 420,130 370,250 400,230 360,340 375,340 340,420 385,260 360,255 405,150 380,140 430,10" fill="#FFD447" stroke="#252238" stroke-width="2"/>
      <!-- Silhouetted protagonist Zain peering in -->
      <circle cx="160" cy="310" r="38" fill="#252238"/>
      <path d="M110,450 C120,380 140,360 160,360 C180,360 200,380 220,450 Z" fill="#252238"/>
      <!-- Flashlight beam -->
      <polygon points="185,380 800,280 800,450 200,430" fill="#FFFDF7" opacity="0.6"/>
      <line x1="0" y1="440" x2="800" y2="440" stroke="#252238" stroke-width="3"/>
      <!-- Atmospheric ink hatch -->
      <pattern id="rain" width="20" height="20" patternUnits="userSpaceOnUse">
        <line x1="5" y1="0" x2="0" y2="20" stroke="#252238" stroke-width="1.2" opacity="0.3"/>
      </pattern>
      <rect width="800" height="450" fill="url(#rain)"/>
    </svg>
  `),

  // Page 1, Panel 2: The pedestal with the open book
  cursed_p1_p2: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="100%" height="100%">
      <rect width="800" height="450" fill="#FFFDF7"/>
      <!-- Wooden shelves perspective lines -->
      <line x1="0" y1="0" x2="280" y2="220" stroke="#252238" stroke-width="2"/>
      <line x1="800" y1="0" x2="520" y2="220" stroke="#252238" stroke-width="2"/>
      <line x1="0" y1="450" x2="280" y2="280" stroke="#252238" stroke-width="2"/>
      <line x1="800" y1="450" x2="520" y2="280" stroke="#252238" stroke-width="2"/>
      <!-- Dusty Stone Pedestal -->
      <rect x="330" y="240" width="140" height="180" fill="#F3EFE4" stroke="#252238" stroke-width="2"/>
      <!-- Open heavy tome -->
      <path d="M310,240 Q380,210 400,230 Q420,210 490,240 L480,290 Q420,260 400,280 Q380,260 320,290 Z" fill="#FFFDF7" stroke="#252238" stroke-width="2.5"/>
      <path d="M305,245 L315,295" stroke="#252238" stroke-width="3"/>
      <path d="M495,245 L485,295" stroke="#252238" stroke-width="3"/>
      <!-- Ancient glowing Urdu/Aramaic glyphs -->
      <path d="M340,250 Q360,245 375,255 M340,265 Q355,260 375,270" stroke="#252238" stroke-width="1.5"/>
      <path d="M420,250 Q445,245 465,255 M420,265 Q445,260 465,270" stroke="#252238" stroke-width="1.5"/>
      <circle cx="400" cy="220" r="14" fill="#FFD447" stroke="#252238" stroke-width="2"/>
      <!-- Black ink tendrils rising -->
      <path d="M400,205 Q410,130 380,90 Q430,70 395,20" fill="none" stroke="#252238" stroke-width="3"/>
      <circle cx="395" cy="18" r="4" fill="#252238"/>
    </svg>
  `),

  // Page 2, Panel 1: Zain reaches out hand
  cursed_p2_p1: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 500" width="100%" height="100%">
      <rect width="600" height="500" fill="#FFFDF7"/>
      <!-- Extreme close-up of hesitant hand nearing the lock -->
      <circle cx="300" cy="220" r="160" fill="#F3EFE4" stroke="#252238" stroke-width="2"/>
      <rect x="260" y="180" width="80" height="90" rx="6" fill="#FFD447" stroke="#252238" stroke-width="2.5"/>
      <circle cx="300" cy="215" r="14" fill="#252238"/>
      <!-- Forefinger and thumb reaching -->
      <path d="M50,450 C120,380 200,320 280,260 C270,240 250,250 200,290 C150,330 80,410 20,490 Z" fill="#FFFDF7" stroke="#252238" stroke-width="3"/>
      <path d="M120,370 L180,330" stroke="#252238" stroke-width="1.5"/>
      <!-- Tension sweat drops -->
      <circle cx="340" cy="120" r="6" fill="#252238"/>
      <path d="M340,110 L346,120 L334,120 Z" fill="#252238"/>
    </svg>
  `),

  // Page 2, Panel 2: The lock clicks open
  cursed_p2_p2: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 500" width="100%" height="100%">
      <rect width="600" height="500" fill="#FFFDF7"/>
      <!-- Impact starburst for lock clicking -->
      <polygon points="300,80 340,180 440,130 380,220 480,260 370,300 420,400 320,330 280,440 240,330 140,390 190,290 90,250 190,210 130,120 240,170" fill="#FFD447" stroke="#252238" stroke-width="3"/>
      <!-- Snapping chain link -->
      <rect x="250" y="220" width="100" height="40" rx="8" fill="#FFFDF7" stroke="#252238" stroke-width="3.5"/>
      <line x1="290" y1="210" x2="310" y2="270" stroke="#252238" stroke-width="4"/>
      <!-- Onomatopoeia CLICK -->
      <text x="300" y="380" text-anchor="middle" font-family="'Manrope', sans-serif" font-weight="900" font-size="36" fill="#252238" letter-spacing="4">* KHATAAK *</text>
    </svg>
  `),

  // Page 2, Panel 3: Whispers manifest
  cursed_p2_p3: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 500" width="100%" height="100%">
      <rect width="600" height="500" fill="#252238"/>
      <!-- Dark inversion with white ink -->
      <circle cx="300" cy="240" r="140" fill="#252238" stroke="#FFFDF7" stroke-width="2" stroke-dasharray="8,6"/>
      <!-- Shadow entity eye glowing -->
      <ellipse cx="260" cy="230" rx="35" ry="18" fill="#FFFDF7"/>
      <ellipse cx="340" cy="230" rx="35" ry="18" fill="#FFFDF7"/>
      <circle cx="260" cy="230" r="12" fill="#FFD447"/>
      <circle cx="340" cy="230" r="12" fill="#FFD447"/>
      <path d="M220,190 Q260,170 300,190" stroke="#FFFDF7" stroke-width="3"/>
      <path d="M300,190 Q340,170 380,190" stroke="#FFFDF7" stroke-width="3"/>
      <!-- Whispering smoke -->
      <path d="M150,420 Q200,320 180,260 T300,100" fill="none" stroke="#FFFDF7" stroke-width="2"/>
      <path d="M450,420 Q400,320 420,260 T300,100" fill="none" stroke="#FFFDF7" stroke-width="2"/>
    </svg>
  `),

  // Page 2, Panel 4: Zain gasps in horror
  cursed_p2_p4: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 500" width="100%" height="100%">
      <rect width="600" height="500" fill="#FFFDF7"/>
      <!-- Shocked face of Zain -->
      <circle cx="300" cy="250" r="130" fill="#F3EFE4" stroke="#252238" stroke-width="3"/>
      <!-- Hair mess -->
      <path d="M180,210 Q220,120 300,110 Q380,120 420,210 Q390,160 300,150 Q220,160 180,210 Z" fill="#252238"/>
      <!-- Wide shocked eyes -->
      <circle cx="250" cy="230" r="24" fill="#FFFFFF" stroke="#252238" stroke-width="2.5"/>
      <circle cx="250" cy="230" r="8" fill="#252238"/>
      <circle cx="350" cy="230" r="24" fill="#FFFFFF" stroke="#252238" stroke-width="2.5"/>
      <circle cx="350" cy="230" r="8" fill="#252238"/>
      <!-- Open gasping mouth -->
      <ellipse cx="300" cy="310" rx="28" ry="36" fill="#252238"/>
      <!-- Speed lines -->
      <line x1="60" y1="80" x2="160" y2="160" stroke="#252238" stroke-width="2"/>
      <line x1="540" y1="80" x2="440" y2="160" stroke="#252238" stroke-width="2"/>
      <line x1="50" y1="250" x2="140" y2="250" stroke="#252238" stroke-width="2"/>
      <line x1="550" y1="250" x2="460" y2="250" stroke="#252238" stroke-width="2"/>
    </svg>
  `),

  // Page 3, Panel 1: Shadows crawling on walls
  cursed_p3_p1: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="100%" height="100%">
      <rect width="800" height="450" fill="#FFFDF7"/>
      <polygon points="0,0 800,0 800,450 0,450" fill="#F3EFE4"/>
      <!-- Wall corners and arched windows -->
      <line x1="250" y1="0" x2="250" y2="450" stroke="#252238" stroke-width="2"/>
      <line x1="550" y1="0" x2="550" y2="450" stroke="#252238" stroke-width="2"/>
      <!-- Creeping long shadows -->
      <path d="M0,450 L180,320 L240,450 Z" fill="#252238"/>
      <path d="M800,450 L640,300 L560,450 Z" fill="#252238"/>
      <!-- Floating talismans -->
      <rect x="360" y="140" width="80" height="120" fill="#FFFDF7" stroke="#252238" stroke-width="2"/>
      <circle cx="400" cy="190" r="22" fill="#FFD447" stroke="#252238" stroke-width="1.5"/>
    </svg>
  `),

  // Page 3, Panel 2: The mysterious shadow figure
  cursed_p3_p2: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="100%" height="100%">
      <rect width="800" height="450" fill="#252238"/>
      <!-- Deep ink silhouette with glowing white outline -->
      <path d="M400,80 C360,80 340,120 340,160 C340,220 300,260 270,380 L530,380 C500,260 460,220 460,160 C460,120 440,80 400,80 Z" fill="#FFFDF7" stroke="#FFD447" stroke-width="4"/>
      <!-- Golden antique amulet hanging on chest -->
      <circle cx="400" cy="240" r="25" fill="#FFD447" stroke="#252238" stroke-width="3"/>
      <line x1="365" y1="180" x2="385" y2="230" stroke="#252238" stroke-width="2"/>
      <line x1="435" y1="180" x2="415" y2="230" stroke="#252238" stroke-width="2"/>
      <!-- Eyes staring -->
      <ellipse cx="380" cy="150" rx="14" ry="7" fill="#252238"/>
      <ellipse cx="420" cy="150" rx="14" ry="7" fill="#252238"/>
    </svg>
  `),

  // Page 3, Panel 3: Zain flees through the heavy corridor
  cursed_p3_p3: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="100%" height="100%">
      <rect width="800" height="450" fill="#FFFDF7"/>
      <!-- Extreme perspective corridor -->
      <rect x="350" y="160" width="100" height="120" fill="#252238"/>
      <line x1="0" y1="0" x2="350" y2="160" stroke="#252238" stroke-width="3"/>
      <line x1="800" y1="0" x2="450" y2="160" stroke="#252238" stroke-width="3"/>
      <line x1="0" y1="450" x2="350" y2="280" stroke="#252238" stroke-width="3"/>
      <line x1="800" y1="450" x2="450" y2="280" stroke="#252238" stroke-width="3"/>
      <!-- Running figure from behind -->
      <circle cx="420" cy="280" r="20" fill="#252238"/>
      <polygon points="405,295 435,295 445,380 395,380" fill="#FFD447" stroke="#252238" stroke-width="2"/>
      <line x1="400" y1="380" x2="370" y2="430" stroke="#252238" stroke-width="4"/>
      <line x1="440" y1="380" x2="470" y2="420" stroke="#252238" stroke-width="4"/>
      <!-- Motion lines -->
      <line x1="320" y1="320" x2="240" y2="330" stroke="#252238" stroke-width="2"/>
      <line x1="330" y1="350" x2="230" y2="370" stroke="#252238" stroke-width="2"/>
      <line x1="490" y1="320" x2="570" y2="330" stroke="#252238" stroke-width="2"/>
    </svg>
  `),

  // --- THE WHISPERING MOUNTAIN (Fantasy Adventure) ---
  whisperingMountainCover: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" width="100%" height="100%">
      <rect width="600" height="800" fill="#FFFDF7"/>
      <!-- Mountain peaks with bold inked outlines -->
      <polygon points="300,180 480,550 120,550" fill="#F3EFE4" stroke="#252238" stroke-width="3"/>
      <polygon points="300,180 360,320 280,360 300,180" fill="#252238"/>
      <polygon points="160,340 300,600 20,600" fill="#FFFDF7" stroke="#252238" stroke-width="2"/>
      <polygon points="450,280 580,600 320,600" fill="#FFFDF7" stroke="#252238" stroke-width="2"/>
      <!-- Sun behind the peak -->
      <circle cx="300" cy="180" r="60" fill="#FFD447" stroke="#252238" stroke-width="3"/>
      <!-- Traveler standing on ridge -->
      <circle cx="300" cy="620" r="14" fill="#252238"/>
      <rect x="292" y="634" width="16" height="40" fill="#252238"/>
      <line x1="285" y1="640" x2="275" y2="690" stroke="#252238" stroke-width="3"/>
      <!-- Staff with crystal -->
      <line x1="312" y1="620" x2="312" y2="690" stroke="#252238" stroke-width="2"/>
      <polygon points="312,610 318,618 306,618" fill="#FFD447" stroke="#252238" stroke-width="1.5"/>
      <!-- Title block -->
      <rect x="40" y="60" width="520" height="100" fill="#FFFDF7" stroke="#252238" stroke-width="3.5"/>
      <text x="300" y="115" text-anchor="middle" font-family="'Manrope', sans-serif" font-weight="900" font-size="36" fill="#252238">WHISPERING MOUNTAIN</text>
      <text x="300" y="145" text-anchor="middle" font-family="'Manrope', sans-serif" font-weight="700" font-size="13" fill="#5F5B70" letter-spacing="3">AN ALPINE FANTASY TALE</text>
    </svg>
  `),

  mountain_p1_p1: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="100%" height="100%">
      <rect width="800" height="450" fill="#FFFDF7"/>
      <path d="M0,380 Q200,340 400,360 T800,320 L800,450 L0,450 Z" fill="#F3EFE4" stroke="#252238" stroke-width="2"/>
      <!-- Vast mountain background -->
      <polygon points="200,100 380,380 20,380" fill="#FFFDF7" stroke="#252238" stroke-width="2"/>
      <polygon points="500,80 720,380 280,380" fill="#F3EFE4" stroke="#252238" stroke-width="2.5"/>
      <!-- Giant mythical eagle circling -->
      <path d="M460,140 Q490,120 520,135 Q500,150 460,140 Z" fill="#252238"/>
      <!-- Ancient stone cairn -->
      <rect x="620" y="300" width="60" height="30" fill="#FFFDF7" stroke="#252238" stroke-width="2"/>
      <rect x="630" y="275" width="40" height="25" fill="#FFD447" stroke="#252238" stroke-width="2"/>
      <rect x="640" y="255" width="20" height="20" fill="#252238"/>
    </svg>
  `),

  mountain_p1_p2: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="100%" height="100%">
      <rect width="800" height="450" fill="#FFFDF7"/>
      <!-- The cave entrance with ancient carvings -->
      <path d="M300,450 L300,200 Q400,120 500,200 L500,450 Z" fill="#252238"/>
      <circle cx="400" cy="280" r="30" fill="#FFD447" stroke="#FFFDF7" stroke-width="2"/>
      <!-- Runes on cave rocks -->
      <text x="240" y="260" font-family="'Manrope', sans-serif" font-weight="800" font-size="28" fill="#252238">᚛ ᚜</text>
      <text x="540" y="260" font-family="'Manrope', sans-serif" font-weight="800" font-size="28" fill="#252238">ᚦ ᚱ</text>
    </svg>
  `),

  // --- CHAI AND CHAI-WALA (Comedy, Urdu Script) ---
  chaiChaiWalaCover: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" width="100%" height="100%">
      <rect width="600" height="800" fill="#FFFDF7"/>
      <!-- Warm dhaba counter -->
      <rect x="50" y="440" width="500" height="280" fill="#F3EFE4" stroke="#252238" stroke-width="3"/>
      <!-- Huge traditional brass teapot (Samovar) -->
      <path d="M220,520 Q200,380 300,360 Q400,380 380,520 Z" fill="#FFD447" stroke="#252238" stroke-width="3"/>
      <rect x="270" y="330" width="60" height="30" rx="4" fill="#252238"/>
      <!-- Steam billowing up -->
      <path d="M280,320 Q260,240 300,180 Q320,130 290,80" fill="none" stroke="#252238" stroke-width="3"/>
      <path d="M320,320 Q350,230 310,170 Q340,110 310,60" fill="none" stroke="#252238" stroke-width="2"/>
      <!-- Doodh patti glass -->
      <polygon points="120,440 160,440 150,520 130,520" fill="#FFFDF7" stroke="#252238" stroke-width="2"/>
      <polygon points="125,470 155,470 148,515 132,515" fill="#FFD447"/>
      <!-- Urdu Title -->
      <rect x="60" y="80" width="480" height="120" fill="#FFFDF7" stroke="#252238" stroke-width="3"/>
      <text x="300" y="155" text-anchor="middle" font-family="'Noto Nastaliq Urdu', serif" font-weight="700" font-size="44" fill="#252238">چائے اور چائے والا</text>
      <text x="300" y="185" text-anchor="middle" font-family="'Manrope', sans-serif" font-weight="700" font-size="13" fill="#5F5B70" letter-spacing="2">A LAHORE MORNING COMEDY</text>
    </svg>
  `),

  chai_p1_p1: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="100%" height="100%">
      <rect width="800" height="450" fill="#FFFDF7"/>
      <!-- Uncle Bashir stirring tea with big smile -->
      <circle cx="400" cy="180" r="50" fill="#F3EFE4" stroke="#252238" stroke-width="2.5"/>
      <!-- Traditional mustache -->
      <path d="M360,200 Q400,195 400,210 Q400,195 440,200 Q420,225 400,215 Q380,225 360,200 Z" fill="#252238"/>
      <!-- Kurta & apron -->
      <polygon points="320,240 480,240 500,450 300,450" fill="#FFD447" stroke="#252238" stroke-width="2"/>
      <rect x="360" y="270" width="80" height="150" fill="#FFFDF7" stroke="#252238" stroke-width="2"/>
      <!-- Steel pot and boiling bubbles -->
      <circle cx="180" cy="360" r="90" fill="#F3EFE4" stroke="#252238" stroke-width="3"/>
      <circle cx="160" cy="330" r="10" fill="#252238"/>
      <circle cx="210" cy="350" r="14" fill="#252238"/>
      <!-- Ladle lifting tea high up into the air (karak tea pouring trick) -->
      <path d="M420,180 Q560,120 540,220 Q520,320 220,380" fill="none" stroke="#252238" stroke-width="5"/>
      <path d="M420,180 Q560,120 540,220 Q520,320 220,380" fill="none" stroke="#FFD447" stroke-width="2.5"/>
    </svg>
  `),

  chai_p1_p2: svgToDataUrl(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="100%" height="100%">
      <rect width="800" height="450" fill="#FFFDF7"/>
      <!-- Sleepy customer tasting and waking up like lightning -->
      <circle cx="400" cy="220" r="90" fill="#F3EFE4" stroke="#252238" stroke-width="3"/>
      <!-- Wide open cartoon eyes -->
      <circle cx="370" cy="200" r="28" fill="#FFFDF7" stroke="#252238" stroke-width="3"/>
      <circle cx="370" cy="200" r="10" fill="#FFD447" stroke="#252238" stroke-width="2"/>
      <circle cx="430" cy="200" r="28" fill="#FFFDF7" stroke="#252238" stroke-width="3"/>
      <circle cx="430" cy="200" r="10" fill="#FFD447" stroke="#252238" stroke-width="2"/>
      <!-- Steam coming out of ears -->
      <path d="M300,220 Q240,190 220,140" fill="none" stroke="#252238" stroke-width="3"/>
      <path d="M500,220 Q560,190 580,140" fill="none" stroke="#252238" stroke-width="3"/>
      <text x="400" y="370" text-anchor="middle" font-family="'Noto Nastaliq Urdu', serif" font-weight="700" font-size="28" fill="#252238">واہ! کڑک چائے!</text>
    </svg>
  `),

  // Generic generator for dynamically generated panels
  createCustomPanelArt: (sceneDesc: string, panelNum: number, style: string): string => {
    // Generate clean distinctive SVG based on keywords in sceneDesc
    const isDark = sceneDesc.toLowerCase().includes('dark') || sceneDesc.toLowerCase().includes('night') || sceneDesc.toLowerCase().includes('shadow');
    const bgColor = isDark ? '#252238' : '#FFFDF7';
    const fgColor = isDark ? '#FFFDF7' : '#252238';
    const subColor = isDark ? '#5F5B70' : '#F3EFE4';
    
    return svgToDataUrl(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="100%" height="100%">
        <rect width="800" height="450" fill="${bgColor}"/>
        <rect x="30" y="30" width="740" height="390" fill="${subColor}" stroke="${fgColor}" stroke-width="2"/>
        
        <!-- Composition geometry -->
        <polygon points="100,420 300,200 450,420" fill="${isDark ? '#252238' : '#FFFDF7'}" stroke="${fgColor}" stroke-width="2"/>
        <circle cx="560" cy="180" r="70" fill="#FFD447" stroke="${fgColor}" stroke-width="2"/>
        
        <!-- Crosshatching/Tone -->
        <pattern id="genHatch_${panelNum}" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="8" stroke="${fgColor}" stroke-width="1" opacity="0.3"/>
        </pattern>
        <rect x="100" y="320" width="200" height="100" fill="url(#genHatch_${panelNum})"/>
        
        <!-- Scene caption tag in SVG -->
        <rect x="50" y="50" width="220" height="32" fill="${bgColor}" stroke="${fgColor}" stroke-width="1.5"/>
        <text x="60" y="72" font-family="'Manrope', sans-serif" font-weight="800" font-size="12" fill="${fgColor}">PANEL ${panelNum} • ${style.toUpperCase()}</text>
        
        <!-- Stylized character silhouette -->
        <circle cx="280" cy="270" r="22" fill="${fgColor}"/>
        <polygon points="260,295 300,295 315,400 245,400" fill="${fgColor}"/>
        
        <text x="400" y="405" text-anchor="middle" font-family="'Manrope', sans-serif" font-weight="600" font-size="11" fill="${fgColor}" opacity="0.6">MERI COMIC ENGINE RENDERING</text>
      </svg>
    `);
  }
};
