import React, { useMemo, useState } from 'react';
import { Search, Sparkles, X } from 'lucide-react';
import type { StoryProject } from '../types';

export interface GifVisualStyle {
  id: string;
  name: string;
  category: string;
  prompt: string;
  description: string;
}

const entries: Array<[string, string, string, string, string]> = [
  // Gina Core
  ['gina-v2','Gina V2','Gina Core','polished, balanced high-detail digital artwork with clean composition and natural colour','General-purpose Gina house look'],
  ['gina-enhance','Gina Enhance','Gina Core','refined detail enhancement, richer material definition, controlled contrast and clean edges','Enhanced detail and finish'],
  ['gina-sharp','Gina Sharp','Gina Core','crisp focus, precise edges, fine texture detail and clear subject separation','Sharper detail'],
  // Traditional Art Mediums
  ['watercolor','Watercolor','Traditional Art Mediums','transparent watercolour washes, soft pigment blooms, visible paper grain and fluid edges','Loose translucent watercolour'],
  ['oil-painting','Oil Painting','Traditional Art Mediums','layered oil paint, rich pigments, expressive brushwork and subtle impasto','Traditional oil paint'],
  ['charcoal-sketch','Charcoal / Sketch','Traditional Art Mediums','charcoal shading, graphite construction lines, expressive hatching and textured paper','Hand-drawn monochrome sketch'],
  ['gouache','Gouache','Traditional Art Mediums','opaque matte gouache pigments, simplified shapes and painterly brush edges','Opaque matte paint'],
  ['ink-wash','Ink Wash','Traditional Art Mediums','expressive black ink washes, tonal bleeding, fluid brush marks and negative space','East Asian ink-wash feel'],
  ['risograph','Risograph','Traditional Art Mediums','layered risograph spot colours, slight registration offsets, halftone grain and uncoated paper','Riso print texture'],
  ['pastel-drawing','Pastel Drawing','Traditional Art Mediums','soft pastel strokes, powdery pigment, blended edges and toothy drawing paper','Chalk pastel drawing'],
  ['ukiyo-e','Ukiyo-e / Japanese Woodblock','Traditional Art Mediums','Japanese ukiyo-e woodblock print, flat composed colour areas, flowing contour lines and printed paper texture','Japanese woodblock print'],
  ['linocut','Linocut / Lino Print','Traditional Art Mediums','bold carved relief marks, high-contrast ink shapes and handmade print texture','Carved relief print'],
  ['pointillism','Pointillism','Traditional Art Mediums','image built from distinct coloured dots, optical colour mixing and carefully controlled stippling','Dot-based painting'],
  ['sumie','Sumi-e / Japanese Ink Painting','Traditional Art Mediums','minimal Japanese sumi-e brush painting, expressive ink strokes and intentional empty space','Minimal ink painting'],
  ['art-nouveau','Art Nouveau','Traditional Art Mediums','Art Nouveau organic curves, flowing botanical ornament, elegant linework and decorative composition','Decorative organic movement'],
  ['etching','Etching / Engraving','Traditional Art Mediums','fine engraved lines, cross-hatching, etched tonal marks and antique printmaking texture','Engraved illustration'],
  ['dry-brush','Dry Brush Painting','Traditional Art Mediums','broken dry-brush strokes, rough pigment drag, visible bristle texture and expressive edges','Dry brush surface'],
  ['fresco','Fresco Painting','Traditional Art Mediums','matte mineral pigments absorbed into aged plaster, subtle wall texture and mural-like forms','Fresco mural'],
  ['botanical','Botanical Illustration','Traditional Art Mediums','precise botanical study, delicate natural forms, fine ink outlines and carefully rendered plant detail','Scientific botanical art'],
  ['storybook','Children’s Storybook Illustration','Traditional Art Mediums','warm narrative picture-book illustration, gentle shapes, expressive characters and inviting painted detail','Storybook illustration'],
  ['naive-art','Naive / Childlike Drawing','Traditional Art Mediums','deliberately naive proportions, playful uneven lines, simple shapes and charming handmade imperfections','Childlike handmade art'],
  ['colored-pencil','Coloured Pencil','Traditional Art Mediums','layered coloured-pencil strokes, visible pencil grain, delicate hatching and textured paper','Coloured pencil drawing'],
  ['crayon','Crayon Drawing','Traditional Art Mediums','waxy crayon marks, uneven pressure, bold childlike colour and visible paper tooth','Crayon texture'],
  // Digital
  ['flat-vector','Flat Vector','Digital','clean vector shapes, crisp edges, simplified geometry and restrained flat shading','Flat vector artwork'],
  ['watermark-logo','Watermark Logo Mark','Digital','clean emblem-like graphic treatment with deliberate negative space and legible silhouette','Logo-like graphic treatment'],
  ['flat-icon','Flat Icon / Badge','Digital','compact icon or badge design, bold silhouette, minimal palette and clear visual hierarchy','Icon design'],
  ['pixel-art','Pixel Art','Digital','intentional pixel grid, limited palette, crisp clusters and retro game sprite shading','Pixel graphics'],
  ['anime-manga','Anime / Manga','Digital','anime-inspired character design, expressive eyes, stylised line art and cel-colour rendering','Anime illustration'],
  ['3d-pixar','3D Render / Pixar Style','Digital','stylized high-end 3D animated feature-film aesthetic, appealing expressive proportions, nuanced facial expression, polished CGI materials, soft cinematic lighting and richly rendered environments','Stylised family-animation CGI'],
  ['cyberpunk','Cyberpunk','Digital','dense futuristic urban atmosphere, neon signage, high-tech details and dramatic cool-warm contrast','Cyberpunk future'],
  ['cel-shading','Cel-Shading','Digital','hard-edged cel-shaded lighting, controlled shadow bands, graphic highlights and clean outlines','Graphic cel shading'],
  ['low-poly','Low-Poly 3D','Digital','faceted low-polygon geometry, deliberate planar surfaces and simplified 3D lighting','Low-polygon render'],
  ['voxel','Voxel Art','Digital','block-built voxel geometry, cubic forms, grid-aligned details and playful game-world lighting','Voxel construction'],
  ['isometric','Isometric Illustration','Digital','isometric projection, consistent parallel geometry, miniature architectural clarity and balanced details','Isometric scene'],
  ['2.5d','2.5D Illustration','Digital','layered 2D artwork with subtle dimensional depth, parallax-ready planes and soft dimensional lighting','Layered dimensional illustration'],
  ['miniature-diorama','Miniature Diorama','Digital','intricate miniature diorama, tiny handcrafted details, shallow depth of field and model-scale lighting','Miniature model scene'],
  ['tilt-shift','Tilt-Shift Miniature','Digital','tilt-shift optical miniature effect, narrow focus plane and convincing toy-scale atmosphere','Toy-scale optical effect'],
  ['retro-cgi','Retro 3D CGI','Digital','late-1990s computer graphics, simple polygonal forms, nostalgic rendering and early CGI texture character','Retro computer graphics'],
  ['photoreal-cgi','Photorealistic CGI','Digital','physically based materials, realistic global illumination, accurate reflections and photoreal CGI finish','Photoreal computer render'],
  ['game-art','Stylized Game Art','Digital','production-quality stylized game concept art, readable silhouettes, designed materials and cohesive world-building','Game concept art'],
  ['hand-drawn-animation','2D Hand-Drawn Animation','Digital','hand-drawn animation cels, expressive line variation, painted backgrounds and frame-to-frame drawing character','Traditional 2D animation'],
  ['stop-motion','Stop-Motion Animation','Digital','tactile stop-motion set, handcrafted miniature props, subtle material imperfections and practical studio lighting','Stop-motion look'],
  ['felt-puppet','Felt Puppet Animation','Digital','soft felt puppet characters, stitched seams, fuzzy fibres and handcrafted miniature sets','Felt puppet look'],
  ['comic-book','Comic Book / Ben-Day Dots','Digital','bold comic-book inking, Ben-Day halftone dots, dynamic framing and graphic colour blocks','Printed comic art'],
  ['graphic-novel','Graphic Novel','Digital','cinematic graphic-novel illustration, expressive ink contours, rich shadow masses and sequential-art composition','Graphic novel art'],
  ['editorial','Editorial Illustration','Digital','concept-led editorial illustration, strong visual metaphor, refined composition and contemporary art direction','Editorial artwork'],
  ['line-art','Minimalist Line Art','Digital','economical continuous or fine-weight linework, ample negative space and restrained composition','Minimal line drawing'],
  ['geometric-abstract','Geometric Abstract','Digital','abstract geometry, balanced shapes, deliberate repetition and sophisticated colour relationships','Geometric abstraction'],
  ['brutalist-design','Brutalist Graphic Design','Digital','raw brutalist graphic design, oversized typography, stark grids and unapologetic contrast','Brutalist layout'],
  ['memphis','Memphis Design','Digital','playful Memphis design geometry, squiggles, bold patterns and energetic colour blocking','Memphis pattern language'],
  ['swiss-style','Swiss International Style','Digital','Swiss modernist grid, precise typography, asymmetric balance and disciplined whitespace','International typographic style'],
  ['vaporwave','Vaporwave','Digital','nostalgic digital collage, pastel neon gradients, retro-futurist motifs and dreamlike 1990s internet mood','Vaporwave aesthetic'],
  ['synthwave','Synthwave','Digital','1980s synthwave atmosphere, glowing horizon grids, magenta-cyan neon and cinematic retro futurism','Synthwave look'],
  ['retro-futurism','Retro Futurism','Digital','optimistic vintage vision of the future, streamlined forms, analogue technology and period colour palette','Retro-futurist art direction'],
  ['art-deco','Art Deco','Classic','Art Deco symmetry, elegant geometry, stepped forms and luxurious ornamental detailing','Art Deco design'],
  ['baroque','Baroque','Classic','dramatic Baroque composition, rich ornament, theatrical light and deep painterly shadows','Baroque art'],
  ['cubism','Cubism','Classic','fragmented geometric planes, multiple viewpoints and interlocking abstract forms','Cubist composition'],
  ['surrealism','Surrealism','Classic','dreamlike impossible juxtapositions, uncanny scale shifts and meticulously composed surreal imagery','Surrealist art'],
  ['impressionism','Impressionism','Classic','visible lively brushstrokes, atmospheric light, broken colour and fleeting visual impressions','Impressionist painting'],
  ['pop-art','Pop Art','Classic','bold pop-art colour, commercial imagery, graphic repetition and punchy screen-print texture','Pop art'],
  ['abstract-expressionism','Abstract Expressionism','Classic','gestural marks, energetic painterly movement, layered pigments and expressive abstraction','Abstract expressionist art'],
  ['op-art','Optical Illusion / Op Art','Classic','precise optical patterns, visual vibration, geometric repetition and perceptual illusion','Op art'],
  ['paper-collage','Paper Collage / Cut-Paper','Alternative','layered cut-paper shapes, visible paper edges, tactile shadows and handcrafted composition','Cut-paper collage'],
  ['steampunk','Steampunk','Alternative','Victorian-inspired speculative machinery, brass mechanisms, intricate gears and aged materials','Steampunk design'],
  ['stained-glass','Stained Glass','Alternative','translucent coloured glass segments, dark leading lines and luminous transmitted light','Stained-glass effect'],
  ['claymation','Claymation','Alternative','hand-shaped modelling clay characters, fingerprints, soft sculpted forms and miniature stop-motion sets','Clay animation'],
  ['stencil','Stencil','Alternative','layered stencil shapes, crisp cut-out edges, sprayed pigment and street-print texture','Stencil art'],
  ['papercraft','Papercraft','Alternative','folded and layered paper construction, crisp creases, cut edges and dimensional paper shadows','Paper craft'],
  ['marker','Marker Illustration','Alternative','saturated marker fills, visible stroke overlaps, confident outlines and sketchbook texture','Marker art'],
  ['graffiti','Graffiti','Alternative','spray-paint lettering, expressive tags, layered urban colour and wall texture','Graffiti art'],
  ['quilling','Quilling','Alternative','rolled paper coils and strips arranged into intricate raised decorative forms','Quilled paper'],
  ['mosaic','Mosaic','Alternative','small tesserae pieces, visible grout, carefully arranged colour fragments and tactile surface','Mosaic art'],
  ['embroidery','Embroidery / Thread Art','Alternative','stitched thread paths, visible fabric weave, raised embroidery and handmade textile detail','Embroidery'],
  ['crochet','Crochet / Knitted Art','Alternative','interlocking yarn loops, knitted fibres, soft textile forms and tactile handmade construction','Yarn craft'],
  ['felt-texture','Wool / Felt Texture','Alternative','soft wool fibres, fuzzy felt surfaces, layered textile shapes and gentle handcrafted imperfections','Felt material'],
  ['paper-sculpture','Paper Sculpture','Alternative','sculptural folded paper, dimensional cut layers and carefully cast paper shadows','Paper sculpture'],
  ['mixed-media','Mixed-Media Illustration','Alternative','intentional combination of paint, ink, paper, photographic fragments and tactile layered textures','Mixed media'],
  ['zine','Zine / Cut-and-Paste','Alternative','DIY zine collage, photocopy grain, torn paper, rough typography and deliberately imperfect print registration','Zine aesthetic'],
  ['notes-app-chic','Notes App Chic','Alternative','casual scrapbook composition, handwritten annotations, personal ephemera, loose cut-outs and candid layered imagery','Personal scrapbook aesthetic'],
  ['tactile-mixed-media','Tactile Mixed Media','Alternative','physical-feeling layered materials, paper grain, brush marks, fabric fibres and visible handmade construction','Tactile material-led art'],
  ['reality-warp','Reality Warp','Alternative','surreal reality-bending transformations, impossible spatial relationships and seamless visual metamorphosis','Reality-warping visual effect'],
  ['dreamcore','Dreamcore','Alternative','uncanny nostalgic dream imagery, liminal spaces, hazy atmosphere and emotionally surreal details','Dreamcore'],
  ['weirdcore','Weirdcore','Alternative','strange nostalgic internet imagery, unsettling visual juxtaposition and lo-fi surreal atmosphere','Weirdcore'],
  ['dark-fantasy','Dark Fantasy','Alternative','ornate dark-fantasy world-building, mysterious atmosphere, dramatic silhouettes and richly textured detail','Dark fantasy'],
  ['biomechanical','Biomechanical Art','Alternative','organic-mechanical fusion, intricate anatomical structures and surreal engineered forms','Biomechanical design'],
  ['glitch','Glitch Art','Alternative','intentional digital signal disruption, RGB channel separation, pixel sorting and controlled data artefacts','Glitch treatment'],
  ['datamosh','Datamoshing','Alternative','motion-smear datamosh artefacts, block displacement and fluid digital compression distortions','Datamosh effect'],
  ['fractal','Fractal Art','Alternative','recursive mathematical geometry, intricate self-similar structures and luminous depth','Fractal imagery'],
  ['psychedelic','Psychedelic Art','Alternative','kaleidoscopic organic forms, intense spectral colour and flowing optical patterns','Psychedelic art'],
  ['surreal-silliness','Surreal Silliness','Alternative','playfully absurd impossible scenarios, whimsical visual logic and convincing detailed rendering','Whimsical surrealism'],
  ['prompt-playground','Prompt Playground','Alternative','experimental mixed visual language, unexpected but coherent material and compositional combinations','Experimental style fusion'],
  // Medium
  ['acrylic','Acrylic Painting','Medium','opaque acrylic paint layers, confident brushwork, crisp pigment edges and contemporary painterly colour','Acrylic paint'],
  ['tempera','Tempera Painting','Medium','matte tempera pigment, precise brush marks and luminous traditional painted surfaces','Tempera medium'],
  ['ink-pen','Pen and Ink','Medium','fine pen contours, controlled cross-hatching and crisp ink linework','Pen and ink'],
  ['chalk','Chalk Pastel','Medium','powdery chalk pigment, broad soft strokes and visible textured drawing surface','Chalk medium'],
  ['collage','Collage','Alternative','layered found imagery, cut fragments, overlapping paper textures and intentional mixed-scale composition','Collage'],
  ['light-luminous','Light / Luminous','Lighting','luminous highlights, radiant glow, softly illuminated forms and controlled light bloom','Luminous lighting'],
  // Medium / Material
  ['porcelain','Porcelain','Material','smooth glazed porcelain, delicate ceramic highlights and fine fired surface detail','Porcelain material'],
  ['candy','Candy','Material','translucent glossy candy surfaces, vivid confectionery colour and appetising specular highlights','Candy material'],
  ['bubbles','Bubbles','Material','iridescent soap-film bubbles, delicate reflections and translucent spherical surfaces','Bubble material'],
  ['crystals','Crystals','Material','faceted crystalline structures, refracted light and precise translucent mineral detail','Crystal material'],
  ['ceramic','Ceramic','Material','hand-formed ceramic surface, subtle glaze variation and tactile fired-clay texture','Ceramic material'],
  ['plastic','Plastic','Material','moulded plastic surfaces, controlled glossy reflections and subtle manufacturing detail','Plastic material'],
  ['wood','Wood','Material','natural wood grain, carved edges, warm timber tones and tactile surface variation','Wood material'],
  ['metal','Metal','Material','physically convincing metal, directional reflections, brushed or polished finish and edge highlights','Metal material'],
  ['water','Water','Material','transparent liquid, accurate refraction, fluid surface tension and detailed caustic reflections','Water material'],
  ['glass','Glass','Material','clear or tinted glass, realistic refraction, reflections and delicate transparent edges','Glass material'],
  ['sand','Sand','Material','fine granular sand, subtle ripples, particulate detail and soft natural tonal variation','Sand texture'],
  ['wax','Wax / Encaustic','Material','translucent wax layers, softened edges, luminous pigment depth and fused encaustic texture','Wax material'],
  ['leather','Leather','Material','natural leather grain, subtle creasing, stitched edges and realistic supple surface','Leather material'],
  ['marble','Marble','Material','polished marble veining, mineral depth and elegant stone reflections','Marble material'],
  ['concrete','Concrete','Material','cast concrete pores, subtle aggregate, matte mineral texture and architectural weight','Concrete material'],
  ['velvet','Velvet','Material','dense velvet pile, directional sheen, rich colour absorption and soft folds','Velvet textile'],
  ['denim','Denim','Material','woven denim twill, visible seams, indigo variation and worn textile detail','Denim fabric'],
  // Photography
  ['cinematic-film','Cinematic Dramatic Film','Photography','cinematic film still, deliberate production design, rich tonal range and dramatic motivated lighting','Cinematic film'],
  ['bw-photo','Black and White Photography','Photography','monochrome photographic tonality, expressive luminance contrast and nuanced grayscale detail','Black and white photo'],
  ['macro-photo','Macro Photography','Photography','extreme close-focus macro optics, shallow depth of field and finely resolved tiny details','Macro photo'],
  ['film-noir','Film Noir','Photography','classic film-noir composition, hard chiaroscuro, atmospheric shadows and smoky monochrome mood','Film noir'],
  ['polaroid','Polaroid / Vintage Snapshot','Photography','instant-film snapshot character, soft analogue grain, gentle colour shifts and imperfect exposure','Instant film'],
  ['hdr','HDR (High Dynamic Range)','Photography','balanced high dynamic range, retained highlight and shadow detail and natural local contrast','HDR photography'],
  ['analog-film','Analog Film Photography','Photography','organic analogue film grain, nuanced colour response and gentle highlight roll-off','Analogue film'],
  ['disposable-camera','Disposable Camera','Photography','casual disposable-camera snapshot, direct flash, imperfect framing and nostalgic colour cast','Disposable camera'],
  ['lomography','Lomography','Photography','experimental analogue photography, saturated colour shifts, vignetting and playful optical imperfections','Lomography'],
  ['35mm-grain','35mm Film Grain','Photography','fine 35mm film grain, organic texture, subtle halation and analogue tonal response','35mm film'],
  ['editorial-fashion','Editorial Fashion Photography','Photography','high-end fashion editorial framing, considered styling, sculpted light and polished photographic finish','Fashion editorial'],
  ['street-photo','Street Photography','Photography','candid street-photography framing, decisive moments, natural urban light and documentary realism','Street photography'],
  ['fine-art-photo','Fine-Art Photography','Photography','intentional fine-art photographic composition, controlled tonal relationships and gallery-quality finish','Fine-art photo'],
  ['infrared-photo','Infrared Photography','Photography','infrared tonal response, unusual foliage rendering and surreal spectral contrast','Infrared photo'],
  ['double-exposure','Double Exposure','Photography','carefully aligned double-exposure imagery, layered silhouettes and blended photographic forms','Double exposure'],
  ['light-leak','Light-Leak Photography','Photography','subtle analogue light leaks, warm flare, imperfect film edges and nostalgic exposure character','Light leak'],
  ['motion-blur','Motion Blur Photography','Photography','intentional motion blur, directional movement trails and carefully retained subject readability','Motion blur'],
  ['high-key','High Key Photography','Photography','bright high-key exposure, soft shadows, airy whites and gentle tonal transitions','High-key lighting'],
  ['low-key','Low Key Photography','Photography','low-key exposure, deep controlled shadows, restrained highlights and dramatic subject separation','Low-key lighting'],
  ['low-angle','Low Angle','Photography','low camera viewpoint, upward perspective and strong subject presence','Low-angle view'],
  ['high-angle','High Angle','Photography','elevated camera viewpoint, downward perspective and clear spatial arrangement','High-angle view'],
  ['extreme-closeup','Extreme Close-Up','Photography','extreme close-up framing that emphasises a small expressive detail','Extreme close-up'],
  ['slow-shutter','Low Shutter Speed','Photography','slow-shutter photographic motion trails with deliberate movement blur','Slow shutter'],
  ['bokeh','Bokeh Photography','Photography','optically rendered defocused highlights, shallow depth of field and creamy background separation','Bokeh'],
  ['silhouette','Silhouette Photography','Photography','strong backlit silhouette, readable outline and simplified tonal composition','Silhouette'],
  ['bird-eye','Bird’s-Eye View','Photography','direct overhead bird’s-eye camera angle with graphic spatial arrangement','Bird’s-eye'],
  ['worms-eye','Worm’s-Eye View','Photography','very low upward camera angle with dramatic perspective distortion','Worm’s-eye'],
  ['dutch-angle','Dutch Angle','Photography','intentional tilted camera horizon and dynamic diagonal composition','Dutch angle'],
  ['long-exposure','Long Exposure','Photography','long exposure light trails, smooth movement and luminous temporal effects','Long exposure'],
  // Lighting and colour
  ['studio-light','Studio Lighting','Lighting','professional studio key, fill and rim lighting with controlled reflections','Studio lighting'],
  ['natural-light','Natural Lighting','Lighting','soft believable natural illumination with realistic environmental light falloff','Natural light'],
  ['light-shadow','Light and Shadow','Lighting','intentional sculptural interplay of illumination and shadow with clear form definition','Light and shadow'],
  ['volumetric','Volumetric Lighting','Lighting','visible volumetric light beams, atmospheric scattering and depth-rich illumination','Volumetric light'],
  ['neon-light','Neon Lighting','Lighting','saturated neon illumination, coloured reflections and luminous atmospheric contrast','Neon lighting'],
  ['golden-hour','Golden Hour','Lighting','warm low-angle golden-hour sunlight, long soft shadows and luminous highlights','Golden hour'],
  ['blue-hour','Blue Hour','Lighting','cool blue-hour ambience, soft twilight gradients and restrained warm practical lights','Blue hour'],
  ['backlighting','Backlighting','Lighting','strong backlighting, luminous rim highlights and atmospheric subject separation','Backlighting'],
  ['chiaroscuro','Chiaroscuro','Lighting','dramatic chiaroscuro with deep shadow masses and sculpted directional light','Chiaroscuro'],
  ['god-rays','God Rays','Lighting','visible shafts of sunlight through atmospheric haze and volumetric particles','God rays'],
  ['candlelight','Candlelight','Lighting','warm flickering candle illumination, soft falloff and intimate shadow detail','Candlelight'],
  ['street-light','Street Lighting','Lighting','urban practical street lamps, mixed colour temperatures and night-time reflections','Street lighting'],
  ['softbox','Softbox Lighting','Lighting','large diffused softbox source, smooth highlights and flattering soft shadows','Softbox'],
  ['moonlight','Moonlight','Lighting','cool moonlit illumination, subtle blue-silver highlights and quiet night atmosphere','Moonlight'],
  ['fairy-lights','Fairy Lights','Lighting','tiny warm decorative practical lights, delicate bokeh and magical ambient glow','Fairy lights'],
  ['cool-tones','Cool Tones','Color','cohesive cool colour palette of blues, cyans and cool neutrals','Cool palette'],
  ['warm-tones','Warm Tones','Color','cohesive warm palette of amber, red, orange and golden neutrals','Warm palette'],
  ['pastels','Pastels','Color','soft low-saturation pastel palette with gentle colour transitions','Pastel palette'],
  ['vibrant','Vibrant','Color','high-energy saturated colour palette with clear complementary accents','Vibrant colour'],
  ['earth-tones','Earth Tones','Color','natural earth palette of ochre, clay, olive, sand and warm brown','Earth tones'],
  ['jewel-tones','Jewel Tones','Color','rich jewel palette of emerald, sapphire, ruby and amethyst','Jewel tones'],
  ['mono-blue','Monochromatic Blues','Color','unified monochromatic blue palette with controlled tonal variation','Blue monochrome'],
  ['earthy-reds','Earthy Reds and Oranges','Color','rust, terracotta, burnt orange and warm red palette','Earthy red-orange'],
  ['neon-graffiti','Neon Graffiti','Color','electric neon accents against dark urban colours with bold high contrast','Neon graffiti palette'],
  ['autumn','Autumn Leaves','Color','autumnal palette of russet, amber, ochre and golden foliage','Autumn palette'],
  ['deep-sea','Deep Sea Blues','Color','deep oceanic navy, teal and blue-green palette with luminous aquatic accents','Deep sea palette'],
  ['grayscale','Grayscale','Color','strict grayscale values with nuanced black, white and midtone relationships','Grayscale'],
  ['sepia','Sepia','Color','warm sepia monochrome with antique photographic tonality','Sepia'],
  ['primary','Primary Colors','Color','bold primary red, blue and yellow palette with clean colour separation','Primary colours'],
  ['rainbow','Rainbow Spectrum','Color','full-spectrum rainbow colour progression with balanced transitions','Rainbow spectrum'],
  ['metallics','Metallics','Color','coordinated metallic gold, silver, bronze and iridescent accents','Metallic palette'],
  ['transparent-bg','Transparent Background','Color','isolated subject with clean transparent-background intent; avoid adding a backdrop','Transparent background'],
];

export const GIF_VISUAL_STYLES: GifVisualStyle[] = entries.map(([id, name, category, prompt, description]) => ({
  id, name, category, prompt, description,
}));

export function buildGifMakerStylePrompt(styleIds: string[] = []): string {
  const chosen = styleIds.map(id => GIF_VISUAL_STYLES.find(style => style.id === id)).filter((style): style is GifVisualStyle => Boolean(style));
  if (!chosen.length) return '';
  if (chosen.length === 1) return chosen[0].prompt;
  return 'Create one coherent visual treatment combining these selected directions, preserving the main subject and scene readability: ' +
    chosen.map(style => `${style.name}: ${style.prompt}`).join('; ') +
    '. Blend compatible characteristics naturally; where techniques differ, use the first selected art/rendering style as the primary treatment and later selections as supporting material, lighting or colour influences. Do not create a collage of unrelated styles unless collage itself is selected.';
}

interface Props { project: StoryProject; onUpdateProject: (patch: Partial<StoryProject>) => void; }

export const GifMakerStyleSelector: React.FC<Props> = ({ project, onUpdateProject }) => {
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const selected = project.settings_json?.style_ids || [];
  const categories = useMemo(() => ['All', ...Array.from(new Set(GIF_VISUAL_STYLES.map(style => style.category)))], []);
  const visible = useMemo(() => GIF_VISUAL_STYLES.filter(style =>
    (category === 'All' || style.category === category) &&
    (!search.trim() || `${style.name} ${style.category} ${style.description}`.toLowerCase().includes(search.toLowerCase()))
  ), [category, search]);
  const toggle = (id: string) => {
    const next = selected.includes(id) ? selected.filter(value => value !== id) : [...selected, id];
    onUpdateProject({ settings_json: { ...(project.settings_json || {}), style_ids: next } });
  };
  return <section className="rounded-xl border border-[#3A2424] bg-[#090B10] p-3">
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
      <div><h3 className="text-[10px] font-bold uppercase tracking-widest text-fuchsia-300">Visual Style Library</h3><p className="mt-1 text-[9px] text-slate-500">Choose one or combine styles. Selected directions are automatically added to AI image and video prompts.</p></div>
      <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[9px] font-bold text-emerald-200">{selected.length} selected · {GIF_VISUAL_STYLES.length} styles</span>
    </div>
    <div className="flex gap-2">
      <div className="relative min-w-0 flex-1"><Search className="absolute left-2 top-2 h-3 w-3 text-slate-500"/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search visual styles…" className="w-full rounded-md border border-[#3A2424] bg-[#070A10] py-1.5 pl-7 pr-2 text-[10px] text-slate-100 outline-none focus:border-emerald-500/70"/></div>
      <button type="button" onClick={()=>{onUpdateProject({settings_json:{...(project.settings_json||{}),style_ids:[]}});}} disabled={!selected.length} className="rounded-md border border-slate-700 px-2 text-[9px] text-slate-400 disabled:opacity-40"><X className="mr-1 inline h-3 w-3"/>Clear</button>
    </div>
    <div className="my-2 flex flex-wrap gap-1">{categories.map(value=><button type="button" key={value} onClick={()=>setCategory(value)} className={`rounded-full border px-2 py-1 text-[8px] font-semibold ${category===value?'border-emerald-500/60 bg-emerald-500/15 text-emerald-200':'border-slate-800 bg-[#070A10] text-slate-500 hover:text-slate-200'}`}>{value}</button>)}</div>
    {selected.length>0 && <div className="mb-2 flex flex-wrap gap-1">{selected.map(id=>GIF_VISUAL_STYLES.find(style=>style.id===id)).filter((style):style is GifVisualStyle=>Boolean(style)).map(style=><button type="button" key={style.id} onClick={()=>toggle(style.id)} title={style.description} className="rounded-md border border-fuchsia-500/40 bg-fuchsia-500/10 px-2 py-1 text-[8px] text-fuchsia-200">{style.name} <X className="ml-1 inline h-2.5 w-2.5"/></button>)}</div>}
    <div className="grid max-h-64 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3 lg:grid-cols-4">
      {visible.map(style=><button type="button" key={style.id} onClick={()=>toggle(style.id)} title={style.description} aria-pressed={selected.includes(style.id)} className={`min-h-12 rounded-md border p-2 text-left transition-colors ${selected.includes(style.id)?'border-emerald-500/70 bg-emerald-500/10':'border-slate-800 bg-[#070A10] hover:border-slate-600'}`}>
        <span className="flex items-start justify-between gap-1 text-[9px] font-semibold leading-tight text-slate-200">{style.name}{selected.includes(style.id)&&<Sparkles className="h-3 w-3 shrink-0 text-emerald-300"/>}</span>
        <span className="mt-1 block text-[7px] uppercase tracking-wide text-slate-600">{style.category}</span>
      </button>)}
      {!visible.length&&<p className="col-span-full p-4 text-center text-[9px] text-slate-500">No matching styles.</p>}
    </div>
    <p className="mt-2 text-[8px] text-slate-500">Styles affect newly generated AI media. Imported assets are not altered by selecting a prompt style.</p>
  </section>;
};
