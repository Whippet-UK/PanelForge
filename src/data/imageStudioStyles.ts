import type {
  ImageAspectRatioPreset,
  ImageIntentProfileId,
  ImagePerformancePresetId,
  ImageStudioConfigState,
  ImageStyleCategory,
  ImageVisualStyle,
  ModelLaneKind,
} from '../types/imageStudio';

export const IMAGE_STYLE_CATEGORIES: ReadonlyArray<{ id: ImageStyleCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All (109)' },
  { id: 'traditional', label: 'Traditional' },
  { id: 'core', label: 'Core' },
  { id: 'photo', label: 'Photo' },
  { id: 'digital', label: 'Digital' },
  { id: 'classic', label: 'Classic' },
  { id: 'alternative', label: 'Alternative' },
  { id: 'medium', label: 'Medium' },
  { id: 'material', label: 'Material' },
  { id: 'photography', label: 'Photography' },
  { id: 'lighting', label: 'Lighting' },
  { id: 'color', label: 'Color' },
];

export const IMAGE_PERFORMANCE_PRESETS: ReadonlyArray<{
  id: ImagePerformancePresetId;
  label: string;
  steps: number;
  cfg: number;
  sampler: string;
  scheduler: string;
  hint: string;
}> = [
  {
    id: 'quality',
    label: 'Quality',
    steps: 25,
    cfg: 6.5,
    sampler: 'dpmpp_2m_sde',
    scheduler: 'karras',
    hint: '25 steps · Full detail & crisp prompt fidelity on RTX 3070 Ti',
  },
  {
    id: 'speed',
    label: 'Speed',
    steps: 12,
    cfg: 5.5,
    sampler: 'dpmpp_2m',
    scheduler: 'karras',
    hint: '12 steps · Fast balanced drafts',
  },
  {
    id: 'extreme_speed',
    label: 'Extreme Speed',
    steps: 8,
    cfg: 2.5,
    sampler: 'dpmpp_sde',
    scheduler: 'sgm_uniform',
    hint: '8 steps · LCM / Turbo / Hyper agile workflow',
  },
  {
    id: 'lightning',
    label: 'Lightning',
    steps: 4,
    cfg: 1.8,
    sampler: 'dpmpp_sde',
    scheduler: 'karras',
    hint: '4 steps · RealVisXL / SDXL Lightning ultra-fast',
  },
  {
    id: 'hyper_sd',
    label: 'Hyper-SD',
    steps: 6,
    cfg: 2.0,
    sampler: 'euler',
    scheduler: 'sgm_uniform',
    hint: '6 steps · Hyper-SD LoRA/checkpoint profile',
  },
];

export const IMAGE_INTENT_PROFILES: ReadonlyArray<{
  id: ImageIntentProfileId;
  label: string;
  promptSuffix: string;
  negativeAdd: string;
  hint: string;
}> = [
  {
    id: 'photoreal',
    label: 'Photoreal',
    promptSuffix: '',
    negativeAdd: '',
    hint: 'Preserves your exact prompt verbatim with zero injected buzzwords',
  },
  {
    id: 'transparent_cutout',
    label: 'Transparent Cutout',
    promptSuffix: 'isolated single centered subject on solid pure white studio background, clean silhouette, no cast shadow',
    negativeAdd: 'cluttered background, scenery, checkerboard, watermark, text, shadow gradient',
    hint: 'Isolated on uniform backdrop for instant 1-click flat Background Removal',
  },
  {
    id: 'watermark_logo',
    label: 'Watermark Logo',
    promptSuffix: 'clean minimalist vector emblem logo mark, bold sharp geometry, flat solid background, crisp edges',
    negativeAdd: 'photographic noise, messy textures, blurry edges, multi-panel collage',
    hint: 'Crisp emblem/badge artwork ready for overlays and HUD corner branding',
  },
  {
    id: 'reference_edit',
    label: 'Reference Edit (img2img)',
    promptSuffix: '',
    negativeAdd: '',
    hint: 'Uses balanced denoising (~0.55) to transform an uploaded reference/inpaint image',
  },
];

export const IMAGE_ASPECT_RATIOS: ReadonlyArray<ImageAspectRatioPreset> = [
  { id: '1024x1024', label: '1024 × 1024 (1:1 SDXL)', width: 1024, height: 1024, ratioTag: '1:1' },
  { id: '1152x896', label: '1152 × 896 (9:7 Landscape)', width: 1152, height: 896, ratioTag: '9:7' },
  { id: '896x1152', label: '896 × 1152 (7:9 Portrait)', width: 896, height: 1152, ratioTag: '7:9' },
  { id: '1216x832', label: '1216 × 832 (3:2 Photo)', width: 1216, height: 832, ratioTag: '3:2' },
  { id: '832x1216', label: '832 × 1216 (2:3 Poster)', width: 832, height: 1216, ratioTag: '2:3' },
  { id: '1344x768', label: '1344 × 768 (16:9 Cinema)', width: 1344, height: 768, ratioTag: '16:9' },
  { id: '768x1344', label: '768 × 1344 (9:16 Vertical)', width: 768, height: 1344, ratioTag: '9:16' },
  { id: '1536x640', label: '1536 × 640 (21:9 Ultra-Wide)', width: 1536, height: 640, ratioTag: '21:9' },
  { id: '640x1536', label: '640 × 1536 (9:21 Tower)', width: 640, height: 1536, ratioTag: '9:21' },
  { id: '1024x600', label: '1024 × 600 (Case LCD Wide)', width: 1024, height: 600, ratioTag: '17:10' },
  { id: '1408x640', label: '1408 × 640 (Header Banner)', width: 1408, height: 640, ratioTag: '11:5' },
  { id: '896x512', label: '896 × 512 (Fast Widescreen)', width: 896, height: 512, ratioTag: '7:4' },
  { id: '768x512', label: '768 × 512 (3:2 Fast SD)', width: 768, height: 512, ratioTag: '3:2' },
  { id: '512x512', label: '512 × 512 (1:1 Quick Draft)', width: 512, height: 512, ratioTag: '1:1' },
];

// Exact 109 curated visual styles distributed across all 11 roadmap categories
export const IMAGE_STUDIO_STYLES: ReadonlyArray<ImageVisualStyle> = [
  // 1. traditional (10)
  { id: 'trad-oil', name: 'Classical Oil Painting', category: 'traditional', prompt: 'classical oil painting on linen canvas, rich impasto brushwork, glazing layers' },
  { id: 'trad-watercolor', name: 'Wet-on-Wet Watercolor', category: 'traditional', prompt: 'translucent watercolor painting on cold-press cotton paper, soft pigment blooms' },
  { id: 'trad-gouache', name: 'Matte Gouache', category: 'traditional', prompt: 'opaque matte gouache illustration, clean flat pigment planes, hand-painted edge' },
  { id: 'trad-charcoal', name: 'Charcoal Sketch', category: 'traditional', prompt: 'expressive vine charcoal drawing on textured cream laid paper, dramatic tonal smudges' },
  { id: 'trad-ink-wash', name: 'Sumi-e Ink Wash', category: 'traditional', prompt: 'traditional East Asian sumi-e ink wash painting, calligraphic bamboo brush strokes, rice paper' },
  { id: 'trad-pastel', name: 'Soft Chalk Pastel', category: 'traditional', prompt: 'soft pastel drawing on dark tooth paper, velvety chalk blending, luminous highlights' },
  { id: 'trad-woodcut', name: 'Woodblock Print', category: 'traditional', prompt: 'carved woodblock relief print, crisp hand-inked grain lines, limited mineral inks' },
  { id: 'trad-fresco', name: 'Aged Wall Fresco', category: 'traditional', prompt: 'Renaissance buon fresco on textured lime plaster, earthy mineral pigments, subtle crazing' },
  { id: 'trad-tempera', name: 'Egg Tempera', category: 'traditional', prompt: 'early Renaissance egg tempera on gesso panel, luminous hatching, fine gold leaf accents' },
  { id: 'trad-graphite', name: 'Architectural Graphite', category: 'traditional', prompt: 'precision graphite pencil rendering on drafting vellum, cross-hatched shading, sharp linework' },

  // 2. core (10)
  { id: 'core-cinematic', name: 'Cinematic Film Frame', category: 'core', prompt: 'cinematic film still, anamorphic depth, motivated dramatic light, balanced color grade' },
  { id: 'core-editorial', name: 'Editorial Clean', category: 'core', prompt: 'high-craft magazine editorial aesthetic, intentional negative space, balanced framing' },
  { id: 'core-concept', name: 'Production Concept Art', category: 'core', prompt: 'senior concept artist keyframe painting, strong readable silhouettes, atmospheric scale' },
  { id: 'core-isometric', name: 'Clean Isometric', category: 'core', prompt: 'orthographic 30-degree isometric technical composition, crisp precision edges, clean shading' },
  { id: 'core-minimalist', name: 'Ultra Minimalist', category: 'core', prompt: 'reductive minimalist composition, generous negative space, restrained geometry' },
  { id: 'core-brutalist', name: 'Architectural Brutalist', category: 'core', prompt: 'monumental brutalist forms, stark directional light, bold raw geometry' },
  { id: 'core-noir', name: 'High-Contrast Noir', category: 'core', prompt: 'classic film noir chiaroscuro shadows, venetian blind light streaks, silver tones' },
  { id: 'core-scifi-hard', name: 'Hard-Surface Industrial', category: 'core', prompt: 'functional hard-surface industrial design, chamfered seams, utilitarian markings' },
  { id: 'core-storybook', name: 'Illustrated Storybook', category: 'core', prompt: 'warm hand-crafted storybook scene, inviting composition, gentle rim glow' },
  { id: 'core-blueprint', name: 'Precision Blueprint', category: 'core', prompt: 'technical engineering blueprint orthographic elevation, dimension lines, crisp line contrast' },

  // 3. photo (10)
  { id: 'photo-raw-dslr', name: 'Natural RAW Photo', category: 'photo', prompt: 'unprocessed full-frame DSLR photograph, honest optical sharpness, natural skin & surface tone', negative: 'plastic skin, CGI gloss' },
  { id: 'photo-leica-35', name: 'Documentary 35mm', category: 'photo', prompt: 'documentary 35mm rangefinder candid frame, authentic street light, crisp micro-contrast' },
  { id: 'photo-studio-product', name: 'Studio Product Hero', category: 'photo', prompt: 'commercial tabletop studio photography, softbox gradient reflection, dark slate pedestal' },
  { id: 'photo-macro', name: 'Extreme Macro Lens', category: 'photo', prompt: '100mm f/2.8 macro close-up, razor-thin focal plane, tactile micro-surface texture' },
  { id: 'photo-medium-format', name: 'Medium Format 80mm', category: 'photo', prompt: '120mm medium format portrait, effortless three-dimensional roll-off, subtle film grain' },
  { id: 'photo-editorial-arch', name: 'Architectural Tilt-Shift', category: 'photo', prompt: 'tilt-shift architectural photograph, vertical parallel lines, crisp natural daylight' },
  { id: 'photo-wildlife', name: 'Telephoto Field Shot', category: 'photo', prompt: '400mm telephoto field photography, compressed foreground bokeh, natural ambient overcast light' },
  { id: 'photo-drone', name: 'High-Altitude Aerial', category: 'photo', prompt: 'aerial nadir/oblique photograph, crisp terrain texture, atmospheric haze on horizon' },
  { id: 'photo-food', name: 'Natural Light Culinary', category: 'photo', prompt: 'overhead window-lit culinary editorial shot, organic ceramic tableware, matte linen shadow' },
  { id: 'photo-automotive', name: 'Rolling Automotive Rig', category: 'photo', prompt: 'tracking rig automotive shot, crisp metallic body reflections, subtle motion-blurred asphalt' },

  // 4. digital (10)
  { id: 'dig-vector', name: 'Flat Geometric Vector', category: 'digital', prompt: 'crisp scalable vector artwork, clean bezier curves, bold flat color planes', negative: 'gritty noise, blurry pixels' },
  { id: 'dig-3d-clay', name: 'Matte Clay 3D Render', category: 'digital', prompt: 'minimalist matte gray & terracotta clay 3D studio render, soft area light, ambient occlusion' },
  { id: 'dig-octanerender', name: 'Physically Based 3D', category: 'digital', prompt: 'physically based raytraced 3D render, realistic roughness maps, subtle subsurface scattering' },
  { id: 'dig-pixel', name: '16-Bit Pixel Art', category: 'digital', prompt: 'hand-placed 16-bit pixel art sprite scene, crisp nearest-neighbor pixels, curated 32-color palette' },
  { id: 'dig-lowpoly', name: 'Faceted Low-Poly', category: 'digital', prompt: 'clean faceted low-poly geometry, sharp triangle shading, crisp stylized color gradients' },
  { id: 'dig-hud', name: 'Precision Telemetry UI', category: 'digital', prompt: 'dark chassis engineering instrument panel design, crisp hairline ticks, high-contrast tabular numerals' },
  { id: 'dig-synth', name: 'Retro Vector Grid', category: 'digital', prompt: '1980s airbrushed chrome & horizon grid illustration, clean geometric perspective' },
  { id: 'dig-cel', name: 'Crisp Cel-Shaded', category: 'digital', prompt: 'clean two-tone cel-shaded digital animation frame, uniform ink line weight, crisp highlights' },
  { id: 'dig-matte', name: 'VFX Matte Painting', category: 'digital', prompt: 'cinema-grade digital matte painting, vast atmospheric depth, photoreal set extension' },
  { id: 'dig-voxel', name: 'Isometric Voxel Diorama', category: 'digital', prompt: 'tightly composed voxel micro-diorama, crisp baked global illumination, miniature depth of field' },

  // 5. classic (10)
  { id: 'cls-art-deco', name: '1920s Art Deco', category: 'classic', prompt: 'Art Deco ornamental geometry, stepped sunburst symmetry, brushed brass & obsidian lacquer' },
  { id: 'cls-art-nouveau', name: 'Art Nouveau Curves', category: 'classic', prompt: 'Art Nouveau organic whiplash linework, botanical framing, muted lithograph ink palette' },
  { id: 'cls-bauhaus', name: 'Bauhaus Poster', category: 'classic', prompt: '1920s Bauhaus modernist composition, primary geometry balance, clean swiss grid tension' },
  { id: 'cls-baroque', name: 'Dutch Baroque Chiaroscuro', category: 'classic', prompt: 'Baroque old-master still life illumination, deep velvet shadow falloff, rich specular highlights' },
  { id: 'cls-impressionist', name: 'French Impressionist', category: 'classic', prompt: 'en plein air Impressionist brushwork, broken optical color dabs, dappled sunlight' },
  { id: 'cls-ukiyoe', name: 'Edo Ukiyo-e', category: 'classic', prompt: 'Edo period ukiyo-e woodblock print, crisp outline keyblock, flat Prussian blue & vermilion wash' },
  { id: 'cls-victorian', name: 'Victorian Engraving', category: 'classic', prompt: '19th-century steel plate line engraving, meticulous burin crosshatching on ivory rag paper' },
  { id: 'cls-midcentury', name: 'Mid-Century Modern', category: 'classic', prompt: '1950s mid-century modern illustration, off-register screenprint texture, playful abstract curves' },
  { id: 'cls-constructivist', name: 'Constructivist Graphic', category: 'classic', prompt: 'early 20th-century Constructivist diagonal composition, stark red/black/cream photomontage look' },
  { id: 'cls-gothic-arch', name: 'High Gothic Cathedrals', category: 'classic', prompt: 'ornate Gothic stone tracery, pointed vaulted ribs, filtered stained-glass dust shafts' },

  // 6. alternative (10)
  { id: 'alt-risograph', name: 'Two-Tone Risograph', category: 'alternative', prompt: 'risograph soy-ink stencil print, subtle halftone dot grain, slight color misregistration' },
  { id: 'alt-linocut', name: 'Bold Linocut', category: 'alternative', prompt: 'hand-carved linoleum block print, high-contrast black ink gouge marks on coarse paper' },
  { id: 'alt-cyanotype', name: 'Prussian Cyanotype', category: 'alternative', prompt: 'sun-exposed cyanotype botanical blueprint, deep Prussian blue exposure with crisp white silhouettes' },
  { id: 'alt-collage', name: 'Torn Paper Collage', category: 'alternative', prompt: 'mixed-media cut-paper collage, deckled fibrous paper edges, subtle layered drop shadows' },
  { id: 'alt-stained-glass', name: 'Leaded Stained Glass', category: 'alternative', prompt: 'translucent leaded stained glass mosaic, dark solder cames, radiant backlit cathedral hues' },
  { id: 'alt-kintsugi', name: 'Kintsugi Ceramic', category: 'alternative', prompt: 'dark stoneware pottery repaired with fine molten gold kintsugi lacquer seams' },
  { id: 'alt-halftone', name: 'Vintage Comic Halftone', category: 'alternative', prompt: 'classic newsprint Ben-Day halftone comic print, expressive brush ink outlines, warm paper' },
  { id: 'alt-thermal', name: 'Infrared False-Color', category: 'alternative', prompt: 'scientific FLIR thermal false-color spectrum visualization, smooth heat gradient' },
  { id: 'alt-xray', name: 'Technical X-Ray Scan', category: 'alternative', prompt: 'translucent industrial X-ray radiograph showing internal mechanical structure against slate ground' },
  { id: 'alt-glitch', name: 'Analog VHS Scanline', category: 'alternative', prompt: 'authentic analog CRT phosphor scanlines, mild chromatic aberration, magnetic tape warmth' },

  // 7. medium (10)
  { id: 'med-acrylic', name: 'Heavy Body Acrylic', category: 'medium', prompt: 'heavy body acrylic painting with visible palette knife ridges and satin polymer sheen' },
  { id: 'med-spray', name: 'Stencil Street Aerosol', category: 'medium', prompt: 'layered hand-cut stencil aerosol mural on raw concrete masonry, subtle overspray mist' },
  { id: 'med-marker', name: 'Copics Industrial Marker', category: 'medium', prompt: 'industrial design alcohol marker & fineliner sketch on marker pad, crisp specular streaks' },
  { id: 'med-ballpoint', name: 'Blue Ballpoint Hatching', category: 'medium', prompt: 'detailed blue ballpoint pen cross-hatching study in a spiral sketchbook' },
  { id: 'med-etching', name: 'Copperplate Aquatint', category: 'medium', prompt: 'intaglio copperplate etching & aquatint grain, warm plate tone, crisp embossed border' },
  { id: 'med-origami', name: 'Creased Paper Origami', category: 'medium', prompt: 'intricately folded Japanese washi origami sculpture, crisp geometric creases, soft studio sidelight' },
  { id: 'med-felt', name: 'Needle-Felted Wool', category: 'medium', prompt: 'stop-motion needle-felted merino wool miniature craft, soft fuzzy fibers, warm key light' },
  { id: 'med-claymation', name: 'Plasticine Stop-Motion', category: 'medium', prompt: 'hand-sculpted plasticine claymation frame with subtle thumbprint textures, miniature set lighting' },
  { id: 'med-enamel', name: 'Cloisonne Hard Enamel', category: 'medium', prompt: 'polished hard-enamel lapel pin design, raised metallic silver dividers, glossy vitrified glaze' },
  { id: 'med-screenprint', name: 'Silkscreen Poster Ink', category: 'medium', prompt: 'flat multi-pass silkscreen poster ink on heavy matte stock, crisp registration edges' },

  // 8. material (10)
  { id: 'mat-carbon', name: '3K Twill Carbon Fiber', category: 'material', prompt: 'aerospace 3k twill carbon fiber weave under satin clearcoat, anisotropic specular highlights' },
  { id: 'mat-titanium', name: 'CNC Brushed Titanium', category: 'material', prompt: 'precision CNC-machined Grade-5 brushed titanium surface, micro-milled chamfers, hex fasteners' },
  { id: 'mat-brass', name: 'Knurled Aged Brass', category: 'material', prompt: 'diamond-knurled solid brass instrument casing, subtle patina around beveled dials' },
  { id: 'mat-obsidian', name: 'Smoked Obsidian Glass', category: 'material', prompt: 'thick smoked obsidian glass over matte anodized aluminum, crisp Fresnel edge reflection' },
  { id: 'mat-marble', name: 'Honed Nero Marquina', category: 'material', prompt: 'matte honed dark Nero Marquina stone with delicate natural mineral calcite veins' },
  { id: 'mat-walnut', name: 'Oiled American Walnut', category: 'material', prompt: 'hand-rubbed American walnut hardwood grain, satin beeswax finish, warm natural pores' },
  { id: 'mat-concrete', name: 'Board-Formed Concrete', category: 'material', prompt: 'architectural board-formed concrete texture, crisp tie-rod holes, matte mineral grain' },
  { id: 'mat-leather', name: 'Full-Grain Saddle Leather', category: 'material', prompt: 'vegetable-tanned full-grain leather with crisp blind debossing and waxed linen stitching' },
  { id: 'mat-ceramic', name: 'Matte Speckled Stoneware', category: 'material', prompt: 'wheel-thrown matte dark stoneware ceramic glaze with fine iron mineral speckles' },
  { id: 'mat-chrome', name: 'Mirror Liquid Chrome', category: 'material', prompt: 'optical-grade polished chrome surface reflecting crisp studio softbox geometry' },

  // 9. photography (10)
  { id: 'phot-kodachrome', name: 'Kodachrome 64 Slide', category: 'photography', prompt: 'authentic Kodachrome 64 reversal slide film, crisp saturation in reds/yellows, classic contrast' },
  { id: 'phot-portra400', name: 'Portra 400 Natural', category: 'photography', prompt: 'Kodak Portra 400 color negative look, gentle highlight retention, creamy neutral skin tones' },
  { id: 'phot-cinestill', name: 'CineStill 800T Night', category: 'photography', prompt: 'CineStill 800T tungsten motion-picture film at dusk, subtle red halation around practical bulbs' },
  { id: 'phot-tri-x', name: 'Tri-X 400 Monochrome', category: 'photography', prompt: 'Tri-X 400 black-and-white silver halide film, gritty organic grain structure, deep blacks' },
  { id: 'phot-polaroid', name: 'Instant SX-70 Print', category: 'photography', prompt: 'vintage Polaroid SX-70 instant photograph, soft dreamlike optical vignette, warm emulsion shift' },
  { id: 'phot-long-exp', name: 'Long Exposure Motion', category: 'photography', prompt: 'ND-filtered 4-second tripod exposure, silky water/cloud streaks beside tack-sharp static rock' },
  { id: 'phot-wetplate', name: 'Collodion Wet Plate', category: 'photography', prompt: '1860s ambrotype wet-plate collodion portrait, shallow brass-lens swirl, silver emulsion flaws' },
  { id: 'phot-anamorphic', name: 'Anamorphic 2x Bokeh', category: 'photography', prompt: 'vintage 40mm 2x anamorphic cinema lens, oval background bokeh, restrained horizontal streak' },
  { id: 'phot-pinhole', name: 'Zero-Lens Pinhole', category: 'photography', prompt: 'brass pinhole camera frame, infinite soft focus depth, pronounced natural corner falloff' },
  { id: 'phot-double-exp', name: 'In-Camera Double Exposure', category: 'photography', prompt: 'careful in-camera double exposure silhouette blend, clean dark shadow infill' },

  // 10. lighting (10)
  { id: 'lgt-golden-hour', name: 'Low Golden Hour', category: 'lighting', prompt: 'low 10-degree golden hour grazing sunlight, long crisp shadows, warm rim illumination' },
  { id: 'lgt-blue-hour', name: 'Twilight Blue Hour', category: 'lighting', prompt: 'quiet twilight blue-hour ambient sky balanced against warm practical tungsten interior light' },
  { id: 'lgt-rembrandt', name: 'Rembrandt Key & Fill', category: 'lighting', prompt: 'single 45-degree modifier Rembrandt key light casting clean cheek triangle, subtle bounce fill' },
  { id: 'lgt-rim', name: 'Crisp Backlight Rim', category: 'lighting', prompt: 'hard overhead-rear kicker light carving a clean bright rim outline out of deep charcoal shadow' },
  { id: 'lgt-overcast', name: 'Softbox Overcast Diffused', category: 'lighting', prompt: 'giant open-shade overcast sky wrap light, zero harsh glare, smooth tonal graduation' },
  { id: 'lgt-volumetric', name: 'Dusty Volumetric Shafts', category: 'lighting', prompt: 'natural sunlight beams cutting through fine dust haze inside an industrial hall' },
  { id: 'lgt-caustics', name: 'Refracted Water Caustics', category: 'lighting', prompt: 'rippling sunlight water caustics dancing across dark stone and brushed alloy' },
  { id: 'lgt-neon-wet', name: 'Wet Asphalt Practical Glow', category: 'lighting', prompt: 'rain-slick street illuminated by real storefront sodium and warm amber signage reflections' },
  { id: 'lgt-candle', name: 'Intimate Candlelight', category: 'lighting', prompt: 'single warm wax candle key source, steep inverse-square falloff into deep charcoal walls' },
  { id: 'lgt-ring', name: 'Specular Studio Strip', category: 'lighting', prompt: 'twin vertical strip softboxes framing sleek metallic contours with clean dark negative fill' },

  // 11. color (9) -> Total 10*10 + 9 = 109 styles!
  { id: 'col-crimson-slate', name: 'Crimson & Obsidian Slate', category: 'color', prompt: 'palette locked to matte obsidian charcoal (#0A0C10), brushed titanium gray, and surgical crimson accent' },
  { id: 'col-nordic', name: 'Nordic Cool Neutral', category: 'color', prompt: 'desaturated Nordic palette of birch frost, weathered slate gray, and muted pine' },
  { id: 'col-terracotta', name: 'Warm Clay & Travertine', category: 'color', prompt: 'earthy Mediterranean palette of sun-baked terracotta, cream travertine, and olive sage' },
  { id: 'col-cobalt-amber', name: 'Cobalt & Sodium Amber', category: 'color', prompt: 'cinema split complementary palette of deep Prussian cobalt shadows and warm amber highlights' },
  { id: 'col-monochrome', name: 'Pure Silver Monochrome', category: 'color', prompt: 'pure achromatic black-and-white tonal range with rich zone-system midtone separation' },
  { id: 'col-sepia', name: 'Archival Selenium Sepia', category: 'color', prompt: 'subtle split-toned selenium archival print with cool slate shadows and warm paper highlights' },
  { id: 'col-emerald-brass', name: 'Racing Green & Brass', category: 'color', prompt: 'British racing emerald green enamel paired with warm satin brass and cream parchment' },
  { id: 'col-pastel-matte', name: 'Muted Mineral Pastel', category: 'color', prompt: 'chalky desaturated mineral tints of dusty rose, powder slate, and soft celadon' },
  { id: 'col-infrared-gold', name: 'White Foliage & Teal', category: 'color', prompt: 'Aerochrome-style crisp teal sky contrast paired with warm ivory-gold sunlit highlights' },
];

export const DEFAULT_IMAGE_STUDIO_CONFIG: ImageStudioConfigState = {
  performancePreset: 'quality',
  aspectRatioId: '1024x1024',
  customDimensions: false,
  width: 1024,
  height: 1024,
  imageNumber: 1,
  randomSeed: true,
  seed: 424242,
  negativePrompt: '',
  prePurgeVram: true,
  intentProfile: 'photoreal',
  selectedStyleIds: [],
  modelLane: 'checkpoint',
  checkpoint: '',
  unet: '',
  weightDtype: 'fp8_e4m3fn',
  clip1: '',
  clip2: '',
  dualClipType: 'flux',
  vae: '',
  autoTuneModel: true,
  loraSlots: [
    { id: 'lora-1', enabled: false, name: '', weight: 0.75 },
    { id: 'lora-2', enabled: false, name: '', weight: 0.65 },
  ],
  cfg: 6.5,
  steps: 25,
  sampler: 'dpmpp_2m_sde',
  scheduler: 'karras',
  denoise: 1.0,
  sharpening: 0,
  fluxGuidance: 3.5,
  varyUpscaleMode: 'disabled',
  enhancementOrder: 'after',
  inpaintMethod: 'default',
};

export function detectOptimalImageModelPatch(params: {
  modelName: string;
  lane: ModelLaneKind;
  samplers: string[];
  schedulers: string[];
  clips: string[];
  vaes: string[];
}): Partial<ImageStudioConfigState> {
  const lower = params.modelName.toLowerCase();
  const pick = (preferred: string[], available: string[], fallback: string) => {
    for (const cand of preferred) {
      const hit = available.find((x) => x.toLowerCase() === cand.toLowerCase());
      if (hit) return hit;
    }
    return fallback;
  };
  const findContains = (needle: string[], available: string[]) =>
    available.find((item) => needle.some((n) => item.toLowerCase().includes(n))) ?? '';

  if (lower.includes('flux')) {
    const isSchnell = lower.includes('schnell');
    const isGguf = params.lane === 'gguf' || lower.endsWith('.gguf');
    const patch: Partial<ImageStudioConfigState> = {
      modelLane: isGguf ? 'gguf' : 'unet',
      weightDtype: isGguf ? 'default' : 'fp8_e4m3fn',
      dualClipType: 'flux',
      performancePreset: isSchnell ? 'lightning' : 'speed',
      steps: isSchnell ? 4 : 16,
      cfg: 1.0,
      fluxGuidance: isSchnell ? 1.0 : 3.5,
      sampler: pick(['euler', 'dpmpp_2m'], params.samplers, 'euler'),
      scheduler: pick(['beta', 'simple', 'sgm_uniform'], params.schedulers, 'beta'),
    };
    const clipL = findContains(['clip_l', 'clipl'], params.clips);
    const t5 = findContains(['t5xxl', 't5'], params.clips);
    if (clipL) patch.clip1 = clipL;
    if (t5) patch.clip2 = t5;
    const ae = findContains(['ae.safetensors', 'flux'], params.vaes);
    if (ae) patch.vae = ae;
    return patch;
  }

  if (lower.includes('lightning') || lower.includes('turbo')) {
    return {
      performancePreset: 'lightning',
      steps: 6,
      cfg: 2.0,
      sampler: pick(['dpmpp_sde', 'dpmpp_2m_sde', 'euler_ancestral'], params.samplers, 'dpmpp_sde'),
      scheduler: pick(['karras', 'sgm_uniform', 'normal'], params.schedulers, 'karras'),
      vae: findContains(['sdxl_vae', 'sdxl'], params.vaes),
    };
  }

  if (lower.includes('hyper')) {
    return {
      performancePreset: 'hyper_sd',
      steps: 8,
      cfg: 2.5,
      sampler: pick(['euler', 'dpmpp_sde'], params.samplers, 'euler'),
      scheduler: pick(['sgm_uniform', 'karras'], params.schedulers, 'sgm_uniform'),
    };
  }

  if (
    lower.includes('sd15') ||
    lower.includes('sd1.5') ||
    lower.includes('v1-5') ||
    lower.includes('dreamshaper_8') ||
    lower.includes('realisticvision')
  ) {
    return {
      performancePreset: 'quality',
      steps: 22,
      cfg: 6.5,
      sampler: pick(['dpmpp_2m', 'dpmpp_2m_sde', 'euler_ancestral'], params.samplers, 'dpmpp_2m'),
      scheduler: pick(['karras', 'normal'], params.schedulers, 'karras'),
    };
  }

  // SDXL default (Juggernaut-XL, RealVisXL, Illustrious, Pony, etc.) — prompt-accurate RTX 3070 Ti target
  return {
    performancePreset: 'quality',
    steps: 25,
    cfg: 6.5,
    sampler: pick(['dpmpp_2m_sde', 'dpmpp_2m', 'euler'], params.samplers, 'dpmpp_2m_sde'),
    scheduler: pick(['karras', 'sgm_uniform', 'normal'], params.schedulers, 'karras'),
    vae: findContains(['sdxl_vae', 'sdxl'], params.vaes),
  };
}
