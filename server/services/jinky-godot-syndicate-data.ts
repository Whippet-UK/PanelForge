export type SyndicateDifficulty = 'street_rookie' | 'cartel_standard' | 'kingpin_heat';
export type SyndicateToneBias = 'dynamic' | 'gritty' | 'satirical';
export type SyndicateRendererMode = 'gl_compatibility' | 'forward_plus';

export interface SyndicateSeedConfig {
  title: string;
  difficulty: SyndicateDifficulty;
  toneBias: SyndicateToneBias;
  renderer: SyndicateRendererMode;
}

export function buildSyndicateWorldSeedJson(cfg: SyndicateSeedConfig): string {
  const startPreset =
    cfg.difficulty === 'street_rookie'
      ? { cash_dirty: 4800, cash_clean: 3500, reputation: 8, heatOffset: -5 }
      : cfg.difficulty === 'kingpin_heat'
        ? { cash_dirty: 2600, cash_clean: 1200, reputation: 4, heatOffset: 12 }
        : { cash_dirty: 3200, cash_clean: 1500, reputation: 5, heatOffset: 0 };

  const marcusTone = cfg.toneBias === 'satirical' ? 'paranoid' : 'gritty';
  const tobyTone = cfg.toneBias === 'gritty' ? 'paranoid' : 'unhinged';

  const seed = {
    schema_version: 1,
    tone_bias: cfg.toneBias,
    difficulty: cfg.difficulty,
    starting_state: {
      day: 1,
      cash_dirty: startPreset.cash_dirty,
      cash_clean: startPreset.cash_clean,
      reputation: startPreset.reputation,
      owns_boat: false,
      owns_plane: false,
      starting_batches: [
        {
          id: 'batch_seed_01',
          product_name: 'Stepped-On Street Green',
          strain_type: 'street_mix',
          quantity: 18,
          purity: 0.35,
          base_cost_per_unit: 85.0,
          origin_country_id: 'local_street',
        },
      ],
    },
    countries: [
      {
        id: 'local_street',
        display_name: 'Local Street (East Dock Ward)',
        region_code: 'LOCAL',
        description: 'Cheap corners, impatient buyers, and beat cops who still accept bakery boxes.',
        tone_tag: cfg.toneBias === 'satirical' ? 'absurd' : 'gritty',
        risk_rating: Math.max(5, 18.0 + startPreset.heatOffset),
        active_heat: Math.max(0, 10.0 + startPreset.heatOffset),
        travel_days: 1,
        police_pressure_base: 4.0,
        buy_price_multiplier: 1.0,
        sell_price_multiplier: 1.35,
        purity_preference: 0.9,
        volume_preference: 1.2,
        preferred_strain: 'street_mix',
        preferred_strain_bonus: 1.12,
        market_event_tags: ['corner_drought', 'beat_sweep'],
        requires_boat: false,
        requires_plane: false,
        min_clean_cash: 0,
        min_rep: 0,
      },
      {
        id: 'coastal_ferry_corridor',
        display_name: 'Mid-Risk Boat Route (Saltmarsh Cove)',
        region_code: 'SEA',
        description: 'Night-time skiff runs past rusted buoys and suspiciously wealthy harbor pilots.',
        tone_tag: 'paranoid',
        risk_rating: Math.max(15, 46.0 + startPreset.heatOffset),
        active_heat: Math.max(0, 15.0 + startPreset.heatOffset),
        travel_days: 2,
        police_pressure_base: 7.5,
        buy_price_multiplier: 0.85,
        sell_price_multiplier: 1.85,
        purity_preference: 1.15,
        volume_preference: 1.1,
        preferred_strain: 'botanical',
        preferred_strain_bonus: 1.18,
        market_event_tags: ['coastguard_drill', 'festival_surge'],
        requires_boat: true,
        requires_plane: false,
        min_clean_cash: 12000,
        min_rep: 15,
      },
      {
        id: 'emerald_air_corridor',
        display_name: 'High-Risk Plane Route (Villa Veridian)',
        region_code: 'AIR',
        description: 'Private airstrip politics where diplomatic stamps beat firearms — barely.',
        tone_tag: 'professional',
        risk_rating: Math.max(30, 72.0 + startPreset.heatOffset),
        active_heat: Math.max(0, 22.0 + startPreset.heatOffset),
        travel_days: 3,
        police_pressure_base: 11.5,
        buy_price_multiplier: 0.72,
        sell_price_multiplier: 2.65,
        purity_preference: 1.4,
        volume_preference: 0.95,
        preferred_strain: 'lab_grade',
        preferred_strain_bonus: 1.25,
        market_event_tags: ['border_crackdown', 'rival_bust', 'high_roller_summit'],
        requires_boat: false,
        requires_plane: true,
        min_clean_cash: 85000,
        min_rep: 45,
      },
    ],
    properties: [
      {
        id: 'friends_couch',
        display_name: "Friend's Couch",
        description: "A sagging sofa, a shoebox stash, and a roommate who won't ask questions for half the Wi-Fi bill.",
        tier: 1,
        category: 'hideout',
        country_id: 'local_street',
        owned: true,
        dirty_cost: 0,
        clean_cost: 0,
        stash_capacity: 40,
        worker_slots: 1,
        assigned_recruit_ids: [],
        production_rate_per_day: 0.0,
        production_product_name: '',
        production_strain_type: '',
        production_base_purity: 0.35,
        production_base_cost_per_unit: 80.0,
        laundering_rate_per_day: 0,
        laundering_fee_pct: 0.0,
        heat_generation_per_day: 0.2,
        heat_reduction_per_day: 0.0,
        diorama_scene_path: 'res://assets/models/dioramas/tier1_friends_couch.glb',
        required_empty_slots: ['slot_cash_pallet', 'slot_product_crate', 'slot_weapon_wall', 'crew_idle_point'],
      },
      {
        id: 'suburban_grow_house',
        display_name: 'Suburban Grow House',
        description: "Blacked-out cul-de-sac basement humming louder than the neighbor's riding mower.",
        tier: 3,
        category: 'grow_operation',
        country_id: 'local_street',
        owned: false,
        dirty_cost: 9500,
        clean_cost: 6000,
        stash_capacity: 160,
        worker_slots: 3,
        assigned_recruit_ids: [],
        production_rate_per_day: 14.0,
        production_product_name: 'Cul-de-Sac Canopy',
        production_strain_type: 'botanical',
        production_base_purity: 0.62,
        production_base_cost_per_unit: 70.0,
        laundering_rate_per_day: 0,
        laundering_fee_pct: 0.0,
        heat_generation_per_day: 1.6,
        heat_reduction_per_day: 0.0,
        diorama_scene_path: 'res://assets/models/dioramas/tier3_suburban_grow_house.glb',
        required_empty_slots: [
          'slot_cash_pallet',
          'slot_product_crate',
          'slot_grow_rack',
          'slot_weapon_wall',
          'slot_vehicle',
          'crew_idle_point',
        ],
      },
      {
        id: 'downtown_laundromat',
        display_name: 'Downtown Laundromat',
        description: 'Half the dryers are broken, the coin hopper never sleeps, and the books are miraculously spotless.',
        tier: 2,
        category: 'front_business',
        country_id: 'local_street',
        owned: false,
        dirty_cost: 0,
        clean_cost: 14000,
        stash_capacity: 25,
        worker_slots: 2,
        assigned_recruit_ids: [],
        production_rate_per_day: 0.0,
        production_product_name: '',
        production_strain_type: '',
        production_base_purity: 0.5,
        production_base_cost_per_unit: 0.0,
        laundering_rate_per_day: 2800,
        laundering_fee_pct: 0.12,
        heat_generation_per_day: 0.0,
        heat_reduction_per_day: 1.1,
        diorama_scene_path: 'res://assets/models/dioramas/tier2_downtown_laundromat.glb',
        required_empty_slots: ['slot_cash_pallet', 'slot_product_crate', 'slot_vehicle', 'crew_idle_point'],
      },
      {
        id: 'distribution_warehouse',
        display_name: 'Distribution Warehouse',
        description: 'Corrugated steel hub with roll-up bays, pallets on racks, and trucks that vanish before sunrise.',
        tier: 4,
        category: 'warehouse',
        country_id: 'coastal_ferry_corridor',
        owned: false,
        dirty_cost: 28000,
        clean_cost: 24000,
        stash_capacity: 420,
        worker_slots: 4,
        assigned_recruit_ids: [],
        production_rate_per_day: 24.0,
        production_product_name: 'Harbor Reserve Brick',
        production_strain_type: 'lab_grade',
        production_base_purity: 0.78,
        production_base_cost_per_unit: 95.0,
        laundering_rate_per_day: 4500,
        laundering_fee_pct: 0.14,
        heat_generation_per_day: 2.2,
        heat_reduction_per_day: 0.4,
        diorama_scene_path: 'res://assets/models/dioramas/tier4_distribution_warehouse.glb',
        required_empty_slots: [
          'slot_cash_pallet',
          'slot_product_crate',
          'slot_grow_rack',
          'slot_weapon_wall',
          'slot_vehicle',
          'crew_idle_point',
        ],
      },
      {
        id: 'fortified_hillside_mansion',
        display_name: 'Fortified Hillside Mansion',
        description: 'Private helipad, infinity pool, vault room, and lawyers billed directly to offshore shell firms.',
        tier: 5,
        category: 'mansion',
        country_id: 'emerald_air_corridor',
        owned: false,
        dirty_cost: 60000,
        clean_cost: 95000,
        stash_capacity: 850,
        worker_slots: 5,
        assigned_recruit_ids: [],
        production_rate_per_day: 10.0,
        production_product_name: 'Veridian Sovereign Reserve',
        production_strain_type: 'lab_grade',
        production_base_purity: 0.92,
        production_base_cost_per_unit: 140.0,
        laundering_rate_per_day: 12000,
        laundering_fee_pct: 0.08,
        heat_generation_per_day: 0.6,
        heat_reduction_per_day: 2.8,
        diorama_scene_path: 'res://assets/models/dioramas/tier5_fortified_hillside_mansion.glb',
        required_empty_slots: [
          'slot_cash_pallet',
          'slot_product_crate',
          'slot_weapon_wall',
          'slot_vehicle',
          'crew_idle_point',
        ],
      },
    ],
    items: [
      {
        id: 'rusty_pistol',
        display_name: 'Rusty Pistol',
        slot_type: 'weapon',
        description: 'Jams on humid Tuesdays, but still ends arguments in parking lots.',
        tone_tag: 'gritty',
        dirty_cost: 450,
        clean_cost: 0,
        confiscatable: true,
        stat_modifiers: { muscle: 1, stealth: -1 },
        combat_power: 11.0,
        armor_rating: 0.0,
        risk_modifier: 4.0,
        production_bonus_pct: 0.0,
        laundering_bonus_pct: 0.0,
      },
      {
        id: 'encrypted_burner',
        display_name: 'Encrypted Burner',
        slot_type: 'utility_gear',
        description: 'Custom firmware, zero ringtone, self-wipes after three wrong PINs or one spilled soda.',
        tone_tag: 'professional',
        dirty_cost: 900,
        clean_cost: 0,
        confiscatable: true,
        stat_modifiers: { stealth: 1, logistics: 1 },
        combat_power: 0.0,
        armor_rating: 0.0,
        risk_modifier: -8.5,
        production_bonus_pct: 0.0,
        laundering_bonus_pct: 0.05,
      },
      {
        id: 'fake_diplomatic_passport',
        display_name: 'Fake Diplomatic Passport',
        slot_type: 'utility_gear',
        description: 'Embossed crest from a micro-nation that technically only exists as a tax haven.',
        tone_tag: 'absurd',
        dirty_cost: 5500,
        clean_cost: 1500,
        confiscatable: true,
        stat_modifiers: { negotiation: 2, stealth: 2 },
        combat_power: 0.0,
        armor_rating: 0.0,
        risk_modifier: -18.0,
        production_bonus_pct: 0.0,
        laundering_bonus_pct: 0.12,
      },
      {
        id: 'hydroponic_lamp',
        display_name: 'Hydroponic Lamp',
        slot_type: 'utility_gear',
        description: 'Full-spectrum industrial rig that turns a spare closet into an indoor sun.',
        tone_tag: 'unhinged',
        dirty_cost: 1600,
        clean_cost: 600,
        confiscatable: true,
        stat_modifiers: { logistics: 1 },
        combat_power: 0.0,
        armor_rating: 0.0,
        risk_modifier: 3.0,
        production_bonus_pct: 0.3,
        laundering_bonus_pct: 0.0,
      },
      {
        id: 'sawed_off_shotgun',
        display_name: 'Sawed-Off Shotgun',
        slot_type: 'weapon',
        description: 'Zero subtlety, maximum persuasion in narrow warehouse hallways.',
        tone_tag: 'gritty',
        dirty_cost: 2100,
        clean_cost: 0,
        confiscatable: true,
        stat_modifiers: { muscle: 2, stealth: -2 },
        combat_power: 24.0,
        armor_rating: 0.0,
        risk_modifier: 7.5,
        production_bonus_pct: 0.0,
        laundering_bonus_pct: 0.0,
      },
      {
        id: 'kevlar_windbreaker',
        display_name: 'Kevlar Windbreaker',
        slot_type: 'armor',
        description: 'Looks like a retro gym jacket until somebody swings a crowbar.',
        tone_tag: 'professional',
        dirty_cost: 1850,
        clean_cost: 400,
        confiscatable: true,
        stat_modifiers: { muscle: 1, loyalty: 1 },
        combat_power: 0.0,
        armor_rating: 16.0,
        risk_modifier: -2.0,
        production_bonus_pct: 0.0,
        laundering_bonus_pct: 0.0,
      },
      {
        id: 'false_bottom_suitcase',
        display_name: 'False-Bottom Suitcase',
        slot_type: 'utility_gear',
        description: 'Airport rollers stuffed with decoys, dirty laundry, and a welded stash tray.',
        tone_tag: 'absurd',
        dirty_cost: 2400,
        clean_cost: 350,
        confiscatable: true,
        stat_modifiers: { stealth: 2, logistics: 1 },
        combat_power: 0.0,
        armor_rating: 0.0,
        risk_modifier: -12.0,
        production_bonus_pct: 0.0,
        laundering_bonus_pct: 0.0,
      },
      {
        id: 'automated_drip_rig',
        display_name: 'Automated Drip Rig',
        slot_type: 'utility_gear',
        description: 'Timers, brass valves, and suspiciously cheerful aquarium tubing.',
        tone_tag: 'professional',
        dirty_cost: 2900,
        clean_cost: 900,
        confiscatable: true,
        stat_modifiers: { logistics: 2 },
        combat_power: 0.0,
        armor_rating: 0.0,
        risk_modifier: -1.5,
        production_bonus_pct: 0.45,
        laundering_bonus_pct: 0.0,
      },
    ],
    recruits: [
      {
        id: 'recruit_marcus_koval',
        display_name: 'Marcus Koval',
        alias: 'Gravel',
        bio: 'Former breaching specialist who treats every grocery run like an extraction op.',
        tone_personality: marcusTone,
        assigned_property_id: 'friends_couch',
        stats: { stealth: 5, muscle: 8, negotiation: 3, logistics: 4, loyalty: 8 },
        level: 1,
        xp: 0,
        xp_to_next_level: 100,
        stat_points: 0,
        perks: ['Iron Lungs'],
        equipment: { weapon: 'rusty_pistol', armor: '', utility_gear: '' },
        daily_wage: 190,
        success_bonus_pct: 0.06,
      },
      {
        id: 'recruit_toby_spark',
        display_name: 'Toby Spark',
        alias: 'Bunsen',
        bio: "Banned from two community colleges for 'aggressive enthusiasm' during organic chemistry.",
        tone_personality: tobyTone,
        assigned_property_id: '',
        stats: { stealth: 4, muscle: 2, negotiation: 6, logistics: 8, loyalty: 5 },
        level: 1,
        xp: 0,
        xp_to_next_level: 100,
        stat_points: 0,
        perks: ['Master Chemist'],
        equipment: { weapon: '', armor: '', utility_gear: 'hydroponic_lamp' },
        daily_wage: 165,
        success_bonus_pct: 0.08,
      },
    ],
    market_events: [
      {
        id: 'evt_border_crackdown',
        title: 'Border Crackdown',
        tone_tag: 'gritty',
        country_id: 'emerald_air_corridor',
        risk_modifier: 14.0,
        sell_price_multiplier: 1.35,
        duration_days: 3,
        description: 'Extra customs dogs on the tarmac — risk surges, desperate buyers pay premium.',
      },
      {
        id: 'evt_festival_surge',
        title: 'Harbor Music Festival Surge',
        tone_tag: 'absurd',
        country_id: 'coastal_ferry_corridor',
        risk_modifier: -4.0,
        sell_price_multiplier: 1.45,
        duration_days: 3,
        description: 'Thirty thousand tourists wearing neon bucket hats drown out patrol scrutiny.',
      },
      {
        id: 'evt_rival_bust',
        title: 'Rival Warehouse Bust',
        tone_tag: 'professional',
        country_id: 'local_street',
        risk_modifier: 6.0,
        sell_price_multiplier: 1.28,
        duration_days: 2,
        description: 'Local competitors got raided on live TV, leaving half the city dry.',
      },
      {
        id: 'evt_wiretap_scare',
        title: 'Citywide Wiretap Rumor',
        tone_tag: 'paranoid',
        country_id: 'local_street',
        risk_modifier: 10.0,
        sell_price_multiplier: 1.05,
        duration_days: 2,
        description: 'Someone heard clicking on a landline. Half the crew threw their kettles in the river.',
      },
      {
        id: 'evt_port_strike',
        title: 'Dockworkers Overtime Strike',
        tone_tag: 'gritty',
        country_id: 'coastal_ferry_corridor',
        risk_modifier: -6.0,
        sell_price_multiplier: 1.32,
        duration_days: 3,
        description: 'Paperwork piles up on the piers — fewer inspections and impatient inland buyers.',
      },
      {
        id: 'evt_tourist_boom',
        title: 'VIP Yacht Week',
        tone_tag: 'absurd',
        country_id: 'emerald_air_corridor',
        risk_modifier: -5.0,
        sell_price_multiplier: 1.52,
        duration_days: 2,
        description: 'Private charters overcrowd the runway and high-purity batches fetch wild markups.',
      },
    ],
    rivals: [
      {
        id: 'rival_vespera_cruz',
        boss_name: 'Vespera Cruz',
        syndicate_name: 'Iron Harbor Syndicate',
        district_id: 'local_street',
        tone_tag: 'gritty',
        base_power: 30.0,
        base_armor: 10.0,
        base_hp: 115.0,
        hostility: 30.0,
      },
      {
        id: 'rival_milo_vance',
        boss_name: 'Milo "Ledger" Vance',
        syndicate_name: 'Velvet Ledger Crew',
        district_id: 'coastal_ferry_corridor',
        tone_tag: 'professional',
        base_power: 46.0,
        base_armor: 16.0,
        base_hp: 165.0,
        hostility: 20.0,
      },
      {
        id: 'rival_soren_kane',
        boss_name: 'Soren "Brick" Kane',
        syndicate_name: 'Canal Rats',
        district_id: 'local_street',
        tone_tag: 'unhinged',
        base_power: 36.0,
        base_armor: 14.0,
        base_hp: 140.0,
        hostility: 38.0,
      },
      {
        id: 'rival_nina_vale',
        boss_name: 'Nina Vale',
        syndicate_name: 'Glass Cloud Cartel',
        district_id: 'emerald_air_corridor',
        tone_tag: 'paranoid',
        base_power: 62.0,
        base_armor: 22.0,
        base_hp: 215.0,
        hostility: 15.0,
      },
    ],
  };

  return JSON.stringify(seed, null, 2);
}

export function buildSyndicateResourceScripts(): Record<string, string> {
  const itemDataGd = `class_name ItemData
extends Resource

enum SlotType {
\tWEAPON = 0,
\tARMOR = 1,
\tUTILITY_GEAR = 2,
}

@export var id: String = ""
@export var display_name: String = ""
@export var slot_type: SlotType = SlotType.UTILITY_GEAR
@export var description: String = ""
@export var tone_tag: String = "gritty"

@export_group("Economy")
@export var dirty_cost: int = 0
@export var clean_cost: int = 0
@export var confiscatable: bool = true

@export_group("Modifiers")
@export var stat_modifiers: Dictionary[String, int] = {}
@export var combat_power: float = 0.0
@export var armor_rating: float = 0.0
@export var risk_modifier: float = 0.0
@export var production_bonus_pct: float = 0.0
@export var laundering_bonus_pct: float = 0.0

func get_stat_bonus(stat_name: String) -> int:
\treturn stat_modifiers.get(stat_name, 0)

func get_slot_key() -> String:
\tmatch slot_type:
\t\tSlotType.WEAPON: return "weapon"
\t\tSlotType.ARMOR: return "armor"
\t\t_: return "utility_gear"

static func parse_slot_type(value: String) -> SlotType:
\tmatch value.strip_edges().to_lower():
\t\t"weapon": return SlotType.WEAPON
\t\t"armor": return SlotType.ARMOR
\t\t_: return SlotType.UTILITY_GEAR

static func from_dict(data: Dictionary) -> ItemData:
\tvar item: ItemData = ItemData.new()
\titem.id = str(data.get("id", ""))
\titem.display_name = str(data.get("display_name", item.id))
\titem.slot_type = parse_slot_type(str(data.get("slot_type", "utility_gear")))
\titem.description = str(data.get("description", ""))
\titem.tone_tag = str(data.get("tone_tag", "gritty"))
\titem.dirty_cost = int(data.get("dirty_cost", 0))
\titem.clean_cost = int(data.get("clean_cost", 0))
\titem.confiscatable = bool(data.get("confiscatable", true))
\titem.combat_power = float(data.get("combat_power", 0.0))
\titem.armor_rating = float(data.get("armor_rating", 0.0))
\titem.risk_modifier = float(data.get("risk_modifier", 0.0))
\titem.production_bonus_pct = float(data.get("production_bonus_pct", 0.0))
\titem.laundering_bonus_pct = float(data.get("laundering_bonus_pct", 0.0))
\tvar raw_mods: Variant = data.get("stat_modifiers", {})
\tif raw_mods is Dictionary:
\t\tfor key: Variant in (raw_mods as Dictionary).keys():
\t\t\titem.stat_modifiers[str(key)] = int((raw_mods as Dictionary)[key])
\treturn item

func to_dict() -> Dictionary:
\treturn {
\t\t"id": id,
\t\t"display_name": display_name,
\t\t"slot_type": get_slot_key(),
\t\t"description": description,
\t\t"tone_tag": tone_tag,
\t\t"dirty_cost": dirty_cost,
\t\t"clean_cost": clean_cost,
\t\t"confiscatable": confiscatable,
\t\t"stat_modifiers": stat_modifiers.duplicate(),
\t\t"combat_power": combat_power,
\t\t"armor_rating": armor_rating,
\t\t"risk_modifier": risk_modifier,
\t\t"production_bonus_pct": production_bonus_pct,
\t\t"laundering_bonus_pct": laundering_bonus_pct,
\t}
`;

  const batchDataGd = `class_name BatchData
extends Resource

@export var id: String = ""
@export var product_name: String = "Street Green"
@export var strain_type: String = "standard"
@export var quantity: int = 0
@export_range(0.1, 1.0, 0.01) var purity: float = 0.5
@export var base_cost_per_unit: float = 100.0
@export var origin_country_id: String = ""

func get_purity_price_factor() -> float:
\treturn 0.25 + (clampf(purity, 0.1, 1.0) * 1.5)

func get_total_base_value() -> int:
\treturn int(round(float(quantity) * base_cost_per_unit * get_purity_price_factor()))

func get_effective_unit_value(sell_multiplier: float, purity_preference: float = 1.0, volume_preference: float = 1.0) -> float:
\tvar purity_weight: float = lerpf(0.65, 1.35, clampf(purity, 0.1, 1.0)) * purity_preference
\tvar volume_bonus: float = 1.0 + (minf(float(quantity), 200.0) / 1000.0) * (volume_preference - 1.0)
\treturn maxf(1.0, base_cost_per_unit * sell_multiplier * purity_weight * volume_bonus)

func can_merge_with(other: BatchData) -> bool:
\treturn other != null and product_name == other.product_name and strain_type == other.strain_type and absf(purity - other.purity) <= 0.05

func merge_from(other: BatchData) -> void:
\tif other == null or other.quantity <= 0:
\t\treturn
\tvar total_qty: int = quantity + other.quantity
\tif total_qty <= 0:
\t\treturn
\tpurity = clampf(((purity * float(quantity)) + (other.purity * float(other.quantity))) / float(total_qty), 0.1, 1.0)
\tbase_cost_per_unit = ((base_cost_per_unit * float(quantity)) + (other.base_cost_per_unit * float(other.quantity))) / float(total_qty)
\tquantity = total_qty

func split_amount(take_qty: int, new_id: String) -> BatchData:
\tvar actual: int = clampi(take_qty, 0, quantity)
\tquantity -= actual
\tvar copy: BatchData = BatchData.new()
\tcopy.id = new_id
\tcopy.product_name = product_name
\tcopy.strain_type = strain_type
\tcopy.quantity = actual
\tcopy.purity = purity
\tcopy.base_cost_per_unit = base_cost_per_unit
\tcopy.origin_country_id = origin_country_id
\treturn copy

static func from_dict(data: Dictionary) -> BatchData:
\tvar batch: BatchData = BatchData.new()
\tbatch.id = str(data.get("id", ""))
\tbatch.product_name = str(data.get("product_name", "Street Green"))
\tbatch.strain_type = str(data.get("strain_type", "standard"))
\tbatch.quantity = maxi(0, int(data.get("quantity", 0)))
\tbatch.purity = clampf(float(data.get("purity", 0.5)), 0.1, 1.0)
\tbatch.base_cost_per_unit = maxf(1.0, float(data.get("base_cost_per_unit", 100.0)))
\tbatch.origin_country_id = str(data.get("origin_country_id", ""))
\treturn batch

func to_dict() -> Dictionary:
\treturn {
\t\t"id": id,
\t\t"product_name": product_name,
\t\t"strain_type": strain_type,
\t\t"quantity": quantity,
\t\t"purity": purity,
\t\t"base_cost_per_unit": base_cost_per_unit,
\t\t"origin_country_id": origin_country_id,
\t}
`;

  const countryDataGd = `class_name CountryData
extends Resource

@export var id: String = ""
@export var display_name: String = ""
@export var region_code: String = "LOCAL"
@export var description: String = ""
@export var tone_tag: String = "gritty"

@export_group("Risk & Travel")
@export_range(0.0, 100.0, 0.5) var risk_rating: float = 15.0
@export_range(0.0, 100.0, 0.5) var active_heat: float = 0.0
@export var travel_days: int = 1
@export var police_pressure_base: float = 4.0

@export_group("Market Multipliers")
@export var buy_price_multiplier: float = 1.0
@export var sell_price_multiplier: float = 1.25
@export var purity_preference: float = 1.0
@export var volume_preference: float = 1.0
@export var preferred_strain: String = ""
@export var preferred_strain_bonus: float = 1.15
@export var market_event_tags: Array[String] = []

@export_group("Asset Gates")
@export var requires_boat: bool = false
@export var requires_plane: bool = false
@export var min_clean_cash: int = 0
@export var min_rep: int = 0

func get_effective_risk(event_risk_modifier: float = 0.0) -> float:
\treturn clampf(risk_rating + (active_heat * 0.45) + event_risk_modifier, 0.0, 100.0)

func can_access(owns_boat: bool, owns_plane: bool, clean_cash: int, rep: int) -> Dictionary:
\tvar reasons: Array[String] = []
\tif requires_boat and not owns_boat:
\t\treasons.append("Requires Smuggler Boat")
\tif requires_plane and not owns_plane:
\t\treasons.append("Requires Private Plane")
\tif clean_cash < min_clean_cash:
\t\treasons.append("Requires $%d Clean Cash" % min_clean_cash)
\tif rep < min_rep:
\t\treasons.append("Requires %d Reputation" % min_rep)
\treturn { "allowed": reasons.is_empty(), "reasons": reasons }

static func from_dict(data: Dictionary) -> CountryData:
\tvar country: CountryData = CountryData.new()
\tcountry.id = str(data.get("id", ""))
\tcountry.display_name = str(data.get("display_name", country.id))
\tcountry.region_code = str(data.get("region_code", "LOCAL"))
\tcountry.description = str(data.get("description", ""))
\tcountry.tone_tag = str(data.get("tone_tag", "gritty"))
\tcountry.risk_rating = clampf(float(data.get("risk_rating", 15.0)), 0.0, 100.0)
\tcountry.active_heat = clampf(float(data.get("active_heat", 0.0)), 0.0, 100.0)
\tcountry.travel_days = maxi(1, int(data.get("travel_days", 1)))
\tcountry.police_pressure_base = maxf(1.0, float(data.get("police_pressure_base", 4.0)))
\tcountry.buy_price_multiplier = maxf(0.1, float(data.get("buy_price_multiplier", 1.0)))
\tcountry.sell_price_multiplier = maxf(0.1, float(data.get("sell_price_multiplier", 1.25)))
\tcountry.purity_preference = maxf(0.5, float(data.get("purity_preference", 1.0)))
\tcountry.volume_preference = maxf(0.5, float(data.get("volume_preference", 1.0)))
\tcountry.preferred_strain = str(data.get("preferred_strain", ""))
\tcountry.preferred_strain_bonus = maxf(1.0, float(data.get("preferred_strain_bonus", 1.15)))
\tcountry.requires_boat = bool(data.get("requires_boat", false))
\tcountry.requires_plane = bool(data.get("requires_plane", false))
\tcountry.min_clean_cash = maxi(0, int(data.get("min_clean_cash", 0)))
\tcountry.min_rep = maxi(0, int(data.get("min_rep", 0)))
\tvar raw_tags: Variant = data.get("market_event_tags", [])
\tif raw_tags is Array:
\t\tfor tag: Variant in (raw_tags as Array):
\t\t\tcountry.market_event_tags.append(str(tag))
\treturn country

func to_dict() -> Dictionary:
\treturn {
\t\t"id": id,
\t\t"display_name": display_name,
\t\t"region_code": region_code,
\t\t"description": description,
\t\t"tone_tag": tone_tag,
\t\t"risk_rating": risk_rating,
\t\t"active_heat": active_heat,
\t\t"travel_days": travel_days,
\t\t"police_pressure_base": police_pressure_base,
\t\t"buy_price_multiplier": buy_price_multiplier,
\t\t"sell_price_multiplier": sell_price_multiplier,
\t\t"purity_preference": purity_preference,
\t\t"volume_preference": volume_preference,
\t\t"preferred_strain": preferred_strain,
\t\t"preferred_strain_bonus": preferred_strain_bonus,
\t\t"market_event_tags": market_event_tags.duplicate(),
\t\t"requires_boat": requires_boat,
\t\t"requires_plane": requires_plane,
\t\t"min_clean_cash": min_clean_cash,
\t\t"min_rep": min_rep,
\t}
`;

  const propertyDataGd = `class_name PropertyData
extends Resource

enum PropertyCategory {
\tHIDEOUT = 0,
\tGROW_OPERATION = 1,
\tWAREHOUSE = 2,
\tFRONT_BUSINESS = 3,
\tMANSION = 4,
}

@export var id: String = ""
@export var display_name: String = ""
@export var description: String = ""
@export var tier: int = 1
@export var category: PropertyCategory = PropertyCategory.HIDEOUT
@export var country_id: String = "local_street"
@export var owned: bool = false

@export_group("Acquisition Costs")
@export var dirty_cost: int = 0
@export var clean_cost: int = 0

@export_group("Capacity & Staffing")
@export var stash_capacity: int = 50
@export var worker_slots: int = 1
@export var assigned_recruit_ids: Array[String] = []

@export_group("Production")
@export var production_rate_per_day: float = 0.0
@export var production_product_name: String = "Homegrown Green"
@export var production_strain_type: String = "botanical"
@export_range(0.1, 1.0, 0.01) var production_base_purity: float = 0.55
@export var production_base_cost_per_unit: float = 65.0

@export_group("Money Laundering")
@export var laundering_rate_per_day: int = 0
@export_range(0.0, 0.5, 0.01) var laundering_fee_pct: float = 0.12

@export_group("Heat & Diorama Sync")
@export var heat_generation_per_day: float = 0.0
@export var heat_reduction_per_day: float = 0.0
@export var diorama_scene_path: String = ""
@export var required_empty_slots: Array[String] = [
\t"slot_cash_pallet",
\t"slot_product_crate",
\t"slot_grow_rack",
\t"slot_weapon_wall",
\t"slot_vehicle",
\t"crew_idle_point",
]

func has_open_worker_slot() -> bool:
\treturn assigned_recruit_ids.size() < worker_slots

func get_category_key() -> String:
\tmatch category:
\t\tPropertyCategory.GROW_OPERATION: return "grow_operation"
\t\tPropertyCategory.WAREHOUSE: return "warehouse"
\t\tPropertyCategory.FRONT_BUSINESS: return "front_business"
\t\tPropertyCategory.MANSION: return "mansion"
\t\t_: return "hideout"

static func parse_category(value: String) -> PropertyCategory:
\tmatch value.strip_edges().to_lower():
\t\t"grow_operation", "grow", "farm": return PropertyCategory.GROW_OPERATION
\t\t"warehouse": return PropertyCategory.WAREHOUSE
\t\t"front_business", "front", "laundromat": return PropertyCategory.FRONT_BUSINESS
\t\t"mansion": return PropertyCategory.MANSION
\t\t_: return PropertyCategory.HIDEOUT

static func from_dict(data: Dictionary) -> PropertyData:
\tvar prop: PropertyData = PropertyData.new()
\tprop.id = str(data.get("id", ""))
\tprop.display_name = str(data.get("display_name", prop.id))
\tprop.description = str(data.get("description", ""))
\tprop.tier = maxi(1, int(data.get("tier", 1)))
\tprop.category = parse_category(str(data.get("category", "hideout")))
\tprop.country_id = str(data.get("country_id", "local_street"))
\tprop.owned = bool(data.get("owned", false))
\tprop.dirty_cost = maxi(0, int(data.get("dirty_cost", 0)))
\tprop.clean_cost = maxi(0, int(data.get("clean_cost", 0)))
\tprop.stash_capacity = maxi(0, int(data.get("stash_capacity", 50)))
\tprop.worker_slots = maxi(0, int(data.get("worker_slots", 1)))
\tprop.production_rate_per_day = maxf(0.0, float(data.get("production_rate_per_day", 0.0)))
\tprop.production_product_name = str(data.get("production_product_name", "Homegrown Green"))
\tprop.production_strain_type = str(data.get("production_strain_type", "botanical"))
\tprop.production_base_purity = clampf(float(data.get("production_base_purity", 0.55)), 0.1, 1.0)
\tprop.production_base_cost_per_unit = maxf(1.0, float(data.get("production_base_cost_per_unit", 65.0)))
\tprop.laundering_rate_per_day = maxi(0, int(data.get("laundering_rate_per_day", 0)))
\tprop.laundering_fee_pct = clampf(float(data.get("laundering_fee_pct", 0.12)), 0.0, 0.5)
\tprop.heat_generation_per_day = maxf(0.0, float(data.get("heat_generation_per_day", 0.0)))
\tprop.heat_reduction_per_day = maxf(0.0, float(data.get("heat_reduction_per_day", 0.0)))
\tprop.diorama_scene_path = str(data.get("diorama_scene_path", ""))
\tvar raw_workers: Variant = data.get("assigned_recruit_ids", [])
\tif raw_workers is Array:
\t\tfor rid: Variant in (raw_workers as Array):
\t\t\tprop.assigned_recruit_ids.append(str(rid))
\tvar raw_slots: Variant = data.get("required_empty_slots", [])
\tif raw_slots is Array and not (raw_slots as Array).is_empty():
\t\tprop.required_empty_slots.clear()
\t\tfor slot_name: Variant in (raw_slots as Array):
\t\t\tprop.required_empty_slots.append(str(slot_name))
\treturn prop

func to_dict() -> Dictionary:
\treturn {
\t\t"id": id,
\t\t"display_name": display_name,
\t\t"description": description,
\t\t"tier": tier,
\t\t"category": get_category_key(),
\t\t"country_id": country_id,
\t\t"owned": owned,
\t\t"dirty_cost": dirty_cost,
\t\t"clean_cost": clean_cost,
\t\t"stash_capacity": stash_capacity,
\t\t"worker_slots": worker_slots,
\t\t"assigned_recruit_ids": assigned_recruit_ids.duplicate(),
\t\t"production_rate_per_day": production_rate_per_day,
\t\t"production_product_name": production_product_name,
\t\t"production_strain_type": production_strain_type,
\t\t"production_base_purity": production_base_purity,
\t\t"production_base_cost_per_unit": production_base_cost_per_unit,
\t\t"laundering_rate_per_day": laundering_rate_per_day,
\t\t"laundering_fee_pct": laundering_fee_pct,
\t\t"heat_generation_per_day": heat_generation_per_day,
\t\t"heat_reduction_per_day": heat_reduction_per_day,
\t\t"diorama_scene_path": diorama_scene_path,
\t\t"required_empty_slots": required_empty_slots.duplicate(),
\t}
`;

  const recruitDataGd = `class_name RecruitData
extends Resource

enum Status {
\tACTIVE = 0,
\tON_MISSION = 1,
\tHOLDING_CELL = 2,
\tINJURED = 3,
\tINFORMANT = 4,
\tRETIRED = 5,
}

enum ToneTag {
\tGRITTY = 0,
\tUNHINGED = 1,
\tPROFESSIONAL = 2,
\tABSURD = 3,
\tPARANOID = 4,
}

@export var id: String = ""
@export var display_name: String = ""
@export var alias: String = ""
@export var bio: String = ""
@export var tone_personality: ToneTag = ToneTag.GRITTY
@export var status: Status = Status.ACTIVE
@export var assigned_property_id: String = ""

@export_group("Core Stats (1-10)")
@export_range(1, 10, 1) var stealth: int = 3
@export_range(1, 10, 1) var muscle: int = 3
@export_range(1, 10, 1) var negotiation: int = 3
@export_range(1, 10, 1) var logistics: int = 3
@export_range(1, 10, 1) var loyalty: int = 5

@export_group("Leveling & Perks")
@export var level: int = 1
@export var xp: int = 0
@export var xp_to_next_level: int = 100
@export var stat_points: int = 0
@export var perks: Array[String] = []

@export_group("Equipment Slots")
@export var weapon: ItemData = null
@export var armor: ItemData = null
@export var utility_gear: ItemData = null

@export_group("Economy & Wages")
@export var daily_wage: int = 120
@export_range(0.0, 0.5, 0.01) var success_bonus_pct: float = 0.05

@export_group("Arrest, Injury & Snitch Timer")
@export var holding_days_remaining: int = 0
@export_range(0.0, 100.0, 0.5) var snitch_pressure: float = 0.0
@export var police_pressure: float = 0.0
@export var holding_country_id: String = ""
@export var injury_days_remaining: int = 0
@export var injuries: Array[String] = []

func get_tone_tag_string() -> String:
\tmatch tone_personality:
\t\tToneTag.UNHINGED: return "unhinged"
\t\tToneTag.PROFESSIONAL: return "professional"
\t\tToneTag.ABSURD: return "absurd"
\t\tToneTag.PARANOID: return "paranoid"
\t\t_: return "gritty"

func get_status_label() -> String:
\tmatch status:
\t\tStatus.ON_MISSION: return "ON_MISSION"
\t\tStatus.HOLDING_CELL: return "HOLDING_CELL"
\t\tStatus.INJURED: return "INJURED"
\t\tStatus.INFORMANT: return "INFORMANT"
\t\tStatus.RETIRED: return "RETIRED"
\t\t_: return "ACTIVE"

func get_equipped_items() -> Array[ItemData]:
\tvar list: Array[ItemData] = []
\tif weapon != null: list.append(weapon)
\tif armor != null: list.append(armor)
\tif utility_gear != null: list.append(utility_gear)
\treturn list

func get_effective_stat(stat_name: String) -> float:
\tvar base: int = 0
\tmatch stat_name:
\t\t"stealth": base = stealth
\t\t"muscle": base = muscle
\t\t"negotiation": base = negotiation
\t\t"logistics": base = logistics
\t\t"loyalty": base = loyalty
\t\t_: return 0.0
\tvar bonus: float = 0.0
\tfor item: ItemData in get_equipped_items():
\t\tbonus += float(item.get_stat_bonus(stat_name))
\tif status == Status.INJURED:
\t\tbonus -= 1.0
\tif stat_name == "stealth" and has_perk("Ghost"):
\t\tbonus += 2.0
\tif stat_name == "negotiation" and has_perk("Silver Tongue"):
\t\tbonus += 2.0
\tif stat_name == "logistics" and has_perk("Master Chemist"):
\t\tbonus += 1.5
\treturn maxf(1.0, float(base) + bonus)

func get_combat_power() -> float:
\tvar power: float = get_effective_stat("muscle") * 4.5
\tfor item: ItemData in get_equipped_items():
\t\tpower += item.combat_power
\tif has_perk("Iron Lungs"):
\t\tpower += 4.0
\treturn maxf(1.0, power)

func get_armor_rating() -> float:
\tvar rating: float = get_effective_stat("muscle") * 0.8
\tfor item: ItemData in get_equipped_items():
\t\trating += item.armor_rating
\tif has_perk("Iron Lungs"):
\t\trating += 5.0
\treturn maxf(0.0, rating)

func get_total_risk_modifier() -> float:
\tvar total: float = 0.0
\tfor item: ItemData in get_equipped_items():
\t\ttotal += item.risk_modifier
\tif has_perk("Ghost"):
\t\ttotal -= 8.0
\treturn total

func get_production_bonus_pct() -> float:
\tvar total: float = 0.0
\tfor item: ItemData in get_equipped_items():
\t\ttotal += item.production_bonus_pct
\tif has_perk("Master Chemist"):
\t\ttotal += 0.25
\treturn total

func get_laundering_bonus_pct() -> float:
\tvar total: float = 0.0
\tfor item: ItemData in get_equipped_items():
\t\ttotal += item.laundering_bonus_pct
\tif has_perk("Silver Tongue"):
\t\ttotal += 0.20
\treturn total

const MILESTONE_PERKS: Array[String] = ["Ghost", "Master Chemist", "Silver Tongue", "Iron Lungs", "Street Medic"]

func has_perk(perk_name: String) -> bool:
\treturn perks.has(perk_name)

func unlock_next_milestone_perk() -> String:
\tfor candidate: String in MILESTONE_PERKS:
\t\tif not perks.has(candidate):
\t\t\tperks.append(candidate)
\t\t\treturn candidate
\treturn ""

func add_xp(amount: int) -> int:
\tif amount <= 0: return 0
\txp += amount
\tvar gained: int = 0
\twhile xp >= xp_to_next_level:
\t\txp -= xp_to_next_level
\t\tlevel += 1
\t\tstat_points += 2
\t\tgained += 1
\t\txp_to_next_level = int(round(float(xp_to_next_level) * 1.35))
\treturn gained

func allocate_stat_point(stat_name: String) -> bool:
\tif stat_points <= 0: return false
\tmatch stat_name:
\t\t"stealth":
\t\t\tif stealth >= 10: return false
\t\t\tstealth += 1
\t\t"muscle":
\t\t\tif muscle >= 10: return false
\t\t\tmuscle += 1
\t\t"negotiation":
\t\t\tif negotiation >= 10: return false
\t\t\tnegotiation += 1
\t\t"logistics":
\t\t\tif logistics >= 10: return false
\t\t\tlogistics += 1
\t\t"loyalty":
\t\t\tif loyalty >= 10: return false
\t\t\tloyalty += 1
\t\t_: return false
\tstat_points -= 1
\treturn true

func apply_permanent_stat_injury(stat_name: String, label: String, amount: int = 1) -> void:
\tmatch stat_name:
\t\t"stealth": stealth = maxi(1, stealth - amount)
\t\t"muscle": muscle = maxi(1, muscle - amount)
\t\t"negotiation": negotiation = maxi(1, negotiation - amount)
\t\t"logistics": logistics = maxi(1, logistics - amount)
\t\t"loyalty": loyalty = maxi(1, loyalty - amount)
\tif not label.is_empty():
\t\tinjuries.append(label)

func enter_holding_cell(country_id: String, base_pressure: float, days: int = 3) -> void:
\tstatus = Status.HOLDING_CELL
\tholding_country_id = country_id
\tholding_days_remaining = maxi(1, days)
\tpolice_pressure = maxf(5.0, base_pressure)
\tsnitch_pressure = clampf(snitch_pressure, 0.0, 99.0)
\tassigned_property_id = ""

func get_bail_cost() -> int:
\treturn int(round(450.0 + (police_pressure * 35.0) + (float(level) * 150.0)))

static func parse_tone_tag(value: String) -> ToneTag:
\tmatch value.strip_edges().to_lower():
\t\t"unhinged": return ToneTag.UNHINGED
\t\t"professional": return ToneTag.PROFESSIONAL
\t\t"absurd": return ToneTag.ABSURD
\t\t"paranoid": return ToneTag.PARANOID
\t\t_: return ToneTag.GRITTY

static func from_dict(data: Dictionary, item_catalog: Dictionary[String, ItemData] = {}) -> RecruitData:
\tvar recruit: RecruitData = RecruitData.new()
\trecruit.id = str(data.get("id", ""))
\trecruit.display_name = str(data.get("display_name", recruit.id))
\trecruit.alias = str(data.get("alias", ""))
\trecruit.bio = str(data.get("bio", ""))
\trecruit.tone_personality = parse_tone_tag(str(data.get("tone_personality", "gritty")))
\trecruit.status = int(data.get("status", Status.ACTIVE)) as Status
\trecruit.assigned_property_id = str(data.get("assigned_property_id", ""))
\tvar stats_dict: Dictionary = data.get("stats", {}) as Dictionary if data.get("stats", {}) is Dictionary else {}
\trecruit.stealth = clampi(int(stats_dict.get("stealth", data.get("stealth", 3))), 1, 10)
\trecruit.muscle = clampi(int(stats_dict.get("muscle", data.get("muscle", 3))), 1, 10)
\trecruit.negotiation = clampi(int(stats_dict.get("negotiation", data.get("negotiation", 3))), 1, 10)
\trecruit.logistics = clampi(int(stats_dict.get("logistics", data.get("logistics", 3))), 1, 10)
\trecruit.loyalty = clampi(int(stats_dict.get("loyalty", data.get("loyalty", 5))), 1, 10)
\trecruit.level = maxi(1, int(data.get("level", 1)))
\trecruit.xp = maxi(0, int(data.get("xp", 0)))
\trecruit.xp_to_next_level = maxi(25, int(data.get("xp_to_next_level", 100)))
\trecruit.stat_points = maxi(0, int(data.get("stat_points", 0)))
\trecruit.daily_wage = maxi(0, int(data.get("daily_wage", 120)))
\trecruit.success_bonus_pct = clampf(float(data.get("success_bonus_pct", 0.05)), 0.0, 0.5)
\trecruit.holding_days_remaining = maxi(0, int(data.get("holding_days_remaining", 0)))
\trecruit.snitch_pressure = clampf(float(data.get("snitch_pressure", 0.0)), 0.0, 100.0)
\trecruit.police_pressure = maxf(0.0, float(data.get("police_pressure", 0.0)))
\trecruit.holding_country_id = str(data.get("holding_country_id", ""))
\trecruit.injury_days_remaining = maxi(0, int(data.get("injury_days_remaining", 0)))
\tvar raw_perks: Variant = data.get("perks", [])
\tif raw_perks is Array:
\t\tfor perk: Variant in (raw_perks as Array):
\t\t\trecruit.perks.append(str(perk))
\tvar raw_inj: Variant = data.get("injuries", [])
\tif raw_inj is Array:
\t\tfor inj: Variant in (raw_inj as Array):
\t\t\trecruit.injuries.append(str(inj))
\tvar equip_dict: Dictionary = data.get("equipment", {}) as Dictionary if data.get("equipment", {}) is Dictionary else {}
\tvar wid: String = str(equip_dict.get("weapon", ""))
\tvar aid: String = str(equip_dict.get("armor", ""))
\tvar uid: String = str(equip_dict.get("utility_gear", ""))
\tif not wid.is_empty() and item_catalog.has(wid): recruit.weapon = item_catalog[wid]
\tif not aid.is_empty() and item_catalog.has(aid): recruit.armor = item_catalog[aid]
\tif not uid.is_empty() and item_catalog.has(uid): recruit.utility_gear = item_catalog[uid]
\treturn recruit

func to_dict() -> Dictionary:
\treturn {
\t\t"id": id,
\t\t"display_name": display_name,
\t\t"alias": alias,
\t\t"bio": bio,
\t\t"tone_personality": get_tone_tag_string(),
\t\t"status": int(status),
\t\t"assigned_property_id": assigned_property_id,
\t\t"stats": {
\t\t\t"stealth": stealth,
\t\t\t"muscle": muscle,
\t\t\t"negotiation": negotiation,
\t\t\t"logistics": logistics,
\t\t\t"loyalty": loyalty,
\t\t},
\t\t"level": level,
\t\t"xp": xp,
\t\t"xp_to_next_level": xp_to_next_level,
\t\t"stat_points": stat_points,
\t\t"perks": perks.duplicate(),
\t\t"equipment": {
\t\t\t"weapon": weapon.id if weapon != null else "",
\t\t\t"armor": armor.id if armor != null else "",
\t\t\t"utility_gear": utility_gear.id if utility_gear != null else "",
\t\t},
\t\t"daily_wage": daily_wage,
\t\t"success_bonus_pct": success_bonus_pct,
\t\t"holding_days_remaining": holding_days_remaining,
\t\t"snitch_pressure": snitch_pressure,
\t\t"police_pressure": police_pressure,
\t\t"holding_country_id": holding_country_id,
\t\t"injury_days_remaining": injury_days_remaining,
\t\t"injuries": injuries.duplicate(),
\t}
`;

  const eventDataGd = `class_name EventData
extends Resource

@export var id: String = ""
@export var title: String = ""
@export var tone_tag: String = "gritty"
@export var country_id: String = ""
@export var risk_modifier: float = 0.0
@export var sell_price_multiplier: float = 1.0
@export var duration_days: int = 3
@export var description: String = ""

static func from_dict(data: Dictionary) -> EventData:
\tvar evt: EventData = EventData.new()
\tevt.id = str(data.get("id", ""))
\tevt.title = str(data.get("title", evt.id))
\tevt.tone_tag = str(data.get("tone_tag", "gritty"))
\tevt.country_id = str(data.get("country_id", ""))
\tevt.risk_modifier = float(data.get("risk_modifier", 0.0))
\tevt.sell_price_multiplier = maxf(0.4, float(data.get("sell_price_multiplier", 1.0)))
\tevt.duration_days = maxi(1, int(data.get("duration_days", 2)))
\tevt.description = str(data.get("description", ""))
\treturn evt

func to_dict() -> Dictionary:
\treturn {
\t\t"id": id,
\t\t"title": title,
\t\t"tone_tag": tone_tag,
\t\t"country_id": country_id,
\t\t"risk_modifier": risk_modifier,
\t\t"sell_price_multiplier": sell_price_multiplier,
\t\t"duration_days": duration_days,
\t\t"description": description,
\t}
`;

  const rivalDataGd = `class_name RivalData
extends Resource

@export var id: String = ""
@export var boss_name: String = ""
@export var syndicate_name: String = ""
@export var district_id: String = "local_street"
@export var tone_tag: String = "gritty"
@export var base_power: float = 34.0
@export var base_armor: float = 12.0
@export var base_hp: float = 120.0
@export var hostility: float = 25.0

static func from_dict(data: Dictionary) -> RivalData:
\tvar r: RivalData = RivalData.new()
\tr.id = str(data.get("id", ""))
\tr.boss_name = str(data.get("boss_name", r.id))
\tr.syndicate_name = str(data.get("syndicate_name", "Rival Crew"))
\tr.district_id = str(data.get("district_id", "local_street"))
\tr.tone_tag = str(data.get("tone_tag", "gritty"))
\tr.base_power = maxf(10.0, float(data.get("base_power", 34.0)))
\tr.base_armor = maxf(0.0, float(data.get("base_armor", 12.0)))
\tr.base_hp = maxf(40.0, float(data.get("base_hp", 120.0)))
\tr.hostility = clampf(float(data.get("hostility", 25.0)), 0.0, 100.0)
\treturn r

func to_dict() -> Dictionary:
\treturn {
\t\t"id": id,
\t\t"boss_name": boss_name,
\t\t"syndicate_name": syndicate_name,
\t\t"district_id": district_id,
\t\t"tone_tag": tone_tag,
\t\t"base_power": base_power,
\t\t"base_armor": base_armor,
\t\t"base_hp": base_hp,
\t\t"hostility": hostility,
\t}
`;

  return {
    'scripts/resources/ItemData.gd': itemDataGd,
    'scripts/resources/BatchData.gd': batchDataGd,
    'scripts/resources/CountryData.gd': countryDataGd,
    'scripts/resources/PropertyData.gd': propertyDataGd,
    'scripts/resources/RecruitData.gd': recruitDataGd,
    'scripts/resources/EventData.gd': eventDataGd,
    'scripts/resources/RivalData.gd': rivalDataGd,
  };
}

export function buildSyndicateAutoloadScripts(): Record<string, string> {
  const eventBusGd = `extends Node

signal day_advanced(new_day: int, summary: Dictionary)
signal cash_changed(dirty_cash: int, clean_cash: int)
signal reputation_changed(new_reputation: int)
signal inventory_changed(total_units: int)
signal heat_changed(country_id: String, new_heat: float)
signal active_property_changed(property_id: String)
signal incident_logged(day: int, tone_tag: String, category: String, message: String)
signal laundering_completed(property_id: String, dirty_spent: int, clean_gained: int)
signal batch_produced(property_id: String, batch: BatchData)
signal recruit_status_changed(recruit_id: String, new_status: int)
signal recruit_leveled_up(recruit_id: String, new_level: int, stat_points: int)
signal recruit_arrested(recruit_id: String, country_id: String, holding_days: int)
signal recruit_snitch_warning(recruit_id: String, days_remaining: int, snitch_pressure: float)
signal recruit_flipped_informant(recruit_id: String, country_id: String, heat_spike: float)
signal recruit_bailed_out(recruit_id: String, dirty_cost: int)
signal boss_xp_gained(amount: int, total_xp: int, level: int, skill_points: int)
signal smuggling_mission_resolved(result: Dictionary)
signal gang_war_started(war_id: String, district_id: String, rival_name: String)
signal gang_war_tick_updated(state: Dictionary)
signal gang_war_tactical_call_used(call_id: String, remaining_calls: int, detail: String)
signal gang_war_finished(result: Dictionary)
`;

  const simManagerGd = `extends Node

enum MissionOutcome {
\tCRITICAL_SUCCESS = 0,
\tSUCCESS = 1,
\tNARROW_ESCAPE = 2,
\tFAILURE = 3,
}

enum TacticalCall {
\tBRIBED_COP_INTERVENTION = 0,
\tFLANK_AMBUSH = 1,
\tSMOKE_AND_RETREAT = 2,
}

const MAX_TACTICAL_CALLS_PER_BATTLE: int = 2
const BRIBED_COP_DIRTY_COST: int = 1200

var current_day: int = 1
var cash_dirty: int = 3200
var cash_clean: int = 1500
var reputation: int = 5
var owns_boat: bool = false
var owns_plane: bool = false
var active_property_id: String = "friends_couch"

var boss_level: int = 1
var boss_xp: int = 0
var boss_xp_to_next_level: int = 150
var boss_skill_points: int = 0
var boss_perks: Array[String] = []

var countries: Dictionary[String, CountryData] = {}
var properties: Dictionary[String, PropertyData] = {}
var items: Dictionary[String, ItemData] = {}
var recruits: Dictionary[String, RecruitData] = {}
var inventory_batches: Array[BatchData] = []
var active_runs: Array[Dictionary] = []
var active_gang_war: Dictionary = {}

var market_events: Array[EventData] = []
var active_event: EventData = null
var active_event_days_left: int = 0
var rivals: Dictionary[String, RivalData] = {}

var active_event_risk_mod: float = 0.0
var active_event_sell_mult: float = 1.0

# Progression & lightweight debug state (Couch to Cartel)
var story_flags: Dictionary = {}
var quest_step: int = 0
var debug_god_mode: bool = false
var debug_one_hit_kill: bool = false
var auto_save_daily: bool = true
var empire_outcome: String = "" # "", "VICTORY", or "BUSTED"
var active_choice: Dictionary = {}

const DILEMMA_POOL: Array[Dictionary] = [
\t{
\t\t"id": "dock_inspector",
\t\t"title": "Customs Inspector at Pier 4",
\t\t"tone_tag": "gritty",
\t\t"prompt": "A tired port inspector spotted an unmanifested pallet. He asks if you want this shipment to 'disappear' or stay strictly on the books.",
\t\t"option_a": {
\t\t\t"label": "Slip $450 Envelope",
\t\t\t"tooltip": "Pay $450 dirty cash to cool active heat (-12) and earn street respect (+3 rep).",
\t\t\t"dirty_delta": -450,
\t\t\t"clean_delta": 0,
\t\t\t"rep_delta": 3,
\t\t\t"heat_delta": -12.0,
\t\t\t"log": "Inspector pocketed the envelope and lost the clipboard. Heat dropped -12."
\t\t},
\t\t"option_b": {
\t\t\t"label": "Bluff & Walk Away",
\t\t\t"tooltip": "Save cash, but attract scrutiny (+14 heat, +1 rep).",
\t\t\t"dirty_delta": 0,
\t\t\t"clean_delta": 0,
\t\t\t"rep_delta": 1,
\t\t\t"heat_delta": 14.0,
\t\t\t"log": "You talked past the gate with zero bribes, though cameras logged your plates (+14 heat)."
\t\t}
\t},
\t{
\t\t"id": "unhinged_chemist",
\t\t"title": "Energy-Drink Formula Pitch",
\t\t"tone_tag": "unhinged",
\t\t"prompt": "A frantic lab rat swears mixing citrus vape oil into surplus packaging will double neighborhood hype—or possibly melt a mop bucket.",
\t\t"option_a": {
\t\t\t"label": "Fund Weird Batch",
\t\t\t"tooltip": "Run the hype stunt for +$300 net dirty cash, +4 rep, and +8 heat.",
\t\t\t"dirty_delta": 300,
\t\t\t"clean_delta": 0,
\t\t\t"rep_delta": 4,
\t\t\t"heat_delta": 8.0,
\t\t\t"log": "Absurdly, street buyers loved the neon labels (+$300 net dirty, +4 rep, +8 heat)."
\t\t},
\t\t"option_b": {
\t\t\t"label": "Send Him Home",
\t\t\t"tooltip": "Keep operations quiet (-5 heat, +2 rep).",
\t\t\t"dirty_delta": 0,
\t\t\t"clean_delta": 0,
\t\t\t"rep_delta": 2,
\t\t\t"heat_delta": -5.0,
\t\t\t"log": "You tossed the neon beakers into a dumpster. Neighborhood stayed calm (-5 heat)."
\t\t}
\t},
\t{
\t\t"id": "rival_defector",
\t\t"title": "Nervous Rival Bookkeeper",
\t\t"tone_tag": "professional",
\t\t"prompt": "A rival lieutenant's accountant offers clean ledger routes in exchange for upfront protection money.",
\t\t"option_a": {
\t\t\t"label": "Buy the Ledgers ($500D)",
\t\t\t"tooltip": "Trade $500 dirty cash for +$700 clean cash and +5 rep (+4 heat).",
\t\t\t"dirty_delta": -500,
\t\t\t"clean_delta": 700,
\t\t\t"rep_delta": 5,
\t\t\t"heat_delta": 4.0,
\t\t\t"log": "Clean shell invoices cleared overnight (+$700 clean, -500 dirty, +5 rep)."
\t\t},
\t\t"option_b": {
\t\t\t"label": "Tip Off Rival Boss",
\t\t\t"tooltip": "Avoid spending cash and cool tension (-8 heat, +$200 dirty finder fee).",
\t\t\t"dirty_delta": 200,
\t\t\t"clean_delta": 0,
\t\t\t"rep_delta": -1,
\t\t\t"heat_delta": -8.0,
\t\t\t"log": "You kept the peace and pocketed a $200 quiet fee (-8 heat, -1 rep)."
\t\t}
\t},
\t{
\t\t"id": "paranoid_neighbor",
\t\t"title": "Curtain-Twitching Neighbor",
\t\t"tone_tag": "paranoid",
\t\t"prompt": "The retired HOA captain next door keeps timing your van arrivals with a kitchen stopwatch and muttering about 'zone codes'.",
\t\t"option_a": {
\t\t\t"label": "Gift Lawn Service ($300C)",
\t\t\t"tooltip": "Spend $300 clean cash to charm the street (-16 heat, +2 rep).",
\t\t\t"dirty_delta": 0,
\t\t\t"clean_delta": -300,
\t\t\t"rep_delta": 2,
\t\t\t"heat_delta": -16.0,
\t\t\t"log": "Fresh hedges and lemonade silenced the stopwatch (-16 heat)."
\t\t},
\t\t"option_b": {
\t\t\t"label": "Ignore the Stopwatch",
\t\t\t"tooltip": "Save money, but risk an anonymous tip (+15 heat).",
\t\t\t"dirty_delta": 0,
\t\t\t"clean_delta": 0,
\t\t\t"rep_delta": 0,
\t\t\t"heat_delta": 15.0,
\t\t\t"log": "Non-emergency dispatch received a detailed log of your license plates (+15 heat)."
\t\t}
\t},
\t{
\t\t"id": "stray_peacock",
\t\t"title": "Peacock on the Loading Dock",
\t\t"tone_tag": "absurd",
\t\t"prompt": "An escaped zoo peacock somehow adopted your distribution van and screams whenever someone opens the side door.",
\t\t"option_a": {
\t\t\t"label": "Hire Local Wrangler ($150D)",
\t\t\t"tooltip": "Spend $150 dirty cash for quiet docks (-8 heat, +3 rep).",
\t\t\t"dirty_delta": -150,
\t\t\t"clean_delta": 0,
\t\t\t"rep_delta": 3,
\t\t\t"heat_delta": -8.0,
\t\t\t"log": "The peacock rode off in a dog crate. Neighbors praised your community spirit (-8 heat)."
\t\t},
\t\t"option_b": {
\t\t\t"label": "Keep Him as Mascot",
\t\t\t"tooltip": "Save cash and gain street legend status (+6 rep, +9 heat).",
\t\t\t"dirty_delta": 0,
\t\t\t"clean_delta": 0,
\t\t\t"rep_delta": 6,
\t\t\t"heat_delta": 9.0,
\t\t\t"log": "Customers now tip extra just to feed 'Boss Feather' (+6 rep, +9 heat)."
\t\t}
\t},
\t{
\t\t"id": "corrupt_broker",
\t\t"title": "Tarmac Broker Offer",
\t\t"tone_tag": "gritty",
\t\t"prompt": "An overnight cargo broker offers to stamp an extra invoice as 'vintage espresso parts' for a fast slice of clean cash.",
\t\t"option_a": {
\t\t\t"label": "Take the Manifest ($400C)",
\t\t\t"tooltip": "Pay $400 clean cash to pocket +$850 dirty cash (-6 heat).",
\t\t\t"dirty_delta": 850,
\t\t\t"clean_delta": -400,
\t\t\t"rep_delta": 2,
\t\t\t"heat_delta": -6.0,
\t\t\t"log": "The 'espresso crates' cleared customs with zero questions (+$850 dirty, -400 clean)."
\t\t},
\t\t"option_b": {
\t\t\t"label": "Decline Politely",
\t\t\t"tooltip": "Zero risk and steady clean reserves (+2 rep).",
\t\t\t"dirty_delta": 0,
\t\t\t"clean_delta": 0,
\t\t\t"rep_delta": 2,
\t\t\t"heat_delta": 0.0,
\t\t\t"log": "You passed on the broker's pitch and kept your margins predictable (+2 rep)."
\t\t}
\t},
]

const QUEST_STEPS: Array[String] = [
\t"0: Couch Hustle",
\t"1: First Front Business",
\t"2: Suburban Grow Op",
\t"3: Sea Corridor (Boat)",
\t"4: Distribution Warehouse",
\t"5: Fortified Hillside Mansion",
\t"6: Kingpin Turf War",
]

const DEFAULT_STORY_FLAGS: Array[String] = [
\t"met_fixer",
\t"unlocked_laundromat",
\t"boat_broker_intro",
\t"cartel_notice",
\t"mansion_finale",
]

const STORY_FLAG_DESCRIPTIONS: Dictionary = {
\t"met_fixer": "Initial street contact met; unlocks black-market referrals.",
\t"unlocked_laundromat": "First legitimate front business discovered for laundering.",
\t"boat_broker_intro": "Harbor contact met for coastal smuggling vessel access.",
\t"cartel_notice": "Major rivals noticed your expansion and raise hostility.",
\t"mansion_finale": "Endgame hillside fortress arc flagged for testing.",
}

const BOSS_PERK_DESCRIPTIONS: Dictionary = {
\t"Cartel Diplomat": "+9 smuggling score and smoother cartel negotiations.",
\t"Ghost Protocol": "+12 smuggling score and lower arrest/interception odds.",
\t"Laundering Mogul": "+20% daily Dirty-to-Clean laundering conversion efficiency.",
}

const BOAT_CLEAN_COST: int = 12000
const PLANE_CLEAN_COST: int = 85000
const HIRE_RECRUIT_DIRTY_COST: int = 1800
const LOCAL_BATCH_DIRTY_COST: int = 900
const POLICE_BRIBE_DIRTY_COST: int = 650
const POLICE_BRIBE_HEAT_DROP: float = 18.0
const LOCAL_BATCH_UNITS: int = 12
const BOSS_PERK_POOL: Array[String] = ["Cartel Diplomat", "Ghost Protocol", "Laundering Mogul"]

var _rng: RandomNumberGenerator = RandomNumberGenerator.new()
var _next_batch_seq: int = 1
var _next_war_seq: int = 1

func _ready() -> void:
\t_rng.randomize()
\tload_world_seed_file("res://data/seed/world_seed.json")

func load_world_seed_file(res_path: String = "res://data/seed/world_seed.json") -> bool:
\tif not FileAccess.file_exists(res_path):
\t\tpush_error("SimulationManager: Missing seed file %s" % res_path)
\t\treturn false
\tvar parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(res_path))
\tif not (parsed is Dictionary):
\t\tpush_error("SimulationManager: Invalid JSON in %s" % res_path)
\t\treturn false
\tload_world_seed_dict(parsed as Dictionary)
\treturn true

func load_world_seed_dict(seed_data: Dictionary) -> void:
\tcountries.clear()
\tproperties.clear()
\titems.clear()
\trecruits.clear()
\tinventory_batches.clear()
\tactive_runs.clear()
\tactive_gang_war.clear()

\tvar raw_items: Variant = seed_data.get("items", [])
\tif raw_items is Array:
\t\tfor entry: Variant in (raw_items as Array):
\t\t\tif entry is Dictionary:
\t\t\t\tvar item: ItemData = ItemData.from_dict(entry as Dictionary)
\t\t\t\titems[item.id] = item

\tvar raw_countries: Variant = seed_data.get("countries", [])
\tif raw_countries is Array:
\t\tfor entry: Variant in (raw_countries as Array):
\t\t\tif entry is Dictionary:
\t\t\t\tvar country: CountryData = CountryData.from_dict(entry as Dictionary)
\t\t\t\tcountries[country.id] = country

\tvar raw_properties: Variant = seed_data.get("properties", [])
\tif raw_properties is Array:
\t\tfor entry: Variant in (raw_properties as Array):
\t\t\tif entry is Dictionary:
\t\t\t\tvar prop: PropertyData = PropertyData.from_dict(entry as Dictionary)
\t\t\t\tproperties[prop.id] = prop

\tvar raw_recruits: Variant = seed_data.get("recruits", [])
\tif raw_recruits is Array:
\t\tfor entry: Variant in (raw_recruits as Array):
\t\t\tif entry is Dictionary:
\t\t\t\tvar recruit: RecruitData = RecruitData.from_dict(entry as Dictionary, items)
\t\t\t\trecruits[recruit.id] = recruit
\t\t\t\tif not recruit.assigned_property_id.is_empty() and properties.has(recruit.assigned_property_id):
\t\t\t\t\tvar assigned_prop: PropertyData = properties[recruit.assigned_property_id]
\t\t\t\t\tif not assigned_prop.assigned_recruit_ids.has(recruit.id):
\t\t\t\t\t\tassigned_prop.assigned_recruit_ids.append(recruit.id)

\tmarket_events.clear()
\tactive_event = null
\tactive_event_days_left = 0
\tactive_event_risk_mod = 0.0
\tactive_event_sell_mult = 1.0
\tvar raw_events: Variant = seed_data.get("market_events", [])
\tif raw_events is Array:
\t\tfor entry: Variant in (raw_events as Array):
\t\t\tif entry is Dictionary:
\t\t\t\tmarket_events.append(EventData.from_dict(entry as Dictionary))

\trivals.clear()
\tvar raw_rivals: Variant = seed_data.get("rivals", [])
\tif raw_rivals is Array:
\t\tfor entry: Variant in (raw_rivals as Array):
\t\t\tif entry is Dictionary:
\t\t\t\tvar rival: RivalData = RivalData.from_dict(entry as Dictionary)
\t\t\t\trivals[rival.id] = rival

\tvar starting_state: Variant = seed_data.get("starting_state", {})
\tif starting_state is Dictionary:
\t\tvar s: Dictionary = starting_state as Dictionary
\t\tcurrent_day = maxi(1, int(s.get("day", 1)))
\t\tcash_dirty = maxi(0, int(s.get("cash_dirty", cash_dirty)))
\t\tcash_clean = maxi(0, int(s.get("cash_clean", cash_clean)))
\t\treputation = maxi(0, int(s.get("reputation", reputation)))
\t\towns_boat = bool(s.get("owns_boat", false))
\t\towns_plane = bool(s.get("owns_plane", false))
\t\tvar raw_batches: Variant = s.get("starting_batches", [])
\t\tif raw_batches is Array:
\t\t\tfor b: Variant in (raw_batches as Array):
\t\t\t\tif b is Dictionary:
\t\t\t\t\tadd_batch_to_stash(BatchData.from_dict(b as Dictionary))

\tboss_level = maxi(1, int(seed_data.get("boss_level", 1)))
\tboss_xp = maxi(0, int(seed_data.get("boss_xp", 0)))
\tboss_skill_points = maxi(0, int(seed_data.get("boss_skill_points", 0)))
\tboss_perks.clear()
\tvar raw_perks: Variant = seed_data.get("boss_perks", [])
\tif raw_perks is Array:
\t\tfor pv: Variant in (raw_perks as Array):
\t\t\tvar ps: String = str(pv)
\t\t\tif not ps.is_empty() and not boss_perks.has(ps):
\t\t\t\tboss_perks.append(ps)

\tstory_flags.clear()
\tvar raw_flags: Variant = seed_data.get("story_flags", {})
\tif raw_flags is Dictionary:
\t\tfor fk: Variant in (raw_flags as Dictionary).keys():
\t\t\tstory_flags[str(fk)] = bool((raw_flags as Dictionary)[fk])
\tquest_step = clampi(int(seed_data.get("quest_step", 0)), 0, QUEST_STEPS.size() - 1)
\tauto_save_daily = bool(seed_data.get("auto_save_daily", true))
\tempire_outcome = str(seed_data.get("empire_outcome", ""))
\tvar raw_choice: Variant = seed_data.get("active_choice", {})
\tactive_choice = (raw_choice as Dictionary).duplicate(true) if raw_choice is Dictionary else {}

\tvar saved_event_id: String = str(seed_data.get("active_event_id", ""))
\tif not saved_event_id.is_empty():
\t\tfor ev: EventData in market_events:
\t\t\tif ev.id == saved_event_id:
\t\t\t\tactive_event = ev
\t\t\t\tactive_event_days_left = maxi(1, int(seed_data.get("active_event_days_left", ev.duration_days)))
\t\t\t\tactive_event_risk_mod = ev.risk_modifier
\t\t\t\tactive_event_sell_mult = ev.sell_price_multiplier
\t\t\t\tbreak

\tvar raw_runs: Variant = seed_data.get("active_runs", [])
\tif raw_runs is Array:
\t\tfor rv: Variant in (raw_runs as Array):
\t\t\tif rv is Dictionary:
\t\t\t\tvar rd: Dictionary = rv as Dictionary
\t\t\t\tvar bd: Variant = rd.get("batch", null)
\t\t\t\tif bd is Dictionary:
\t\t\t\t\tactive_runs.append({
\t\t\t\t\t\t"recruit_id": str(rd.get("recruit_id", "")),
\t\t\t\t\t\t"country_id": str(rd.get("country_id", "")),
\t\t\t\t\t\t"batch": BatchData.from_dict(bd as Dictionary),
\t\t\t\t\t\t"is_boss_run": bool(rd.get("is_boss_run", false)),
\t\t\t\t\t\t"days_remaining": maxi(1, int(rd.get("days_remaining", 1))),
\t\t\t\t\t})

\tvar requested_prop: String = str(seed_data.get("active_property_id", active_property_id))
\tif properties.has(requested_prop):
\t\tactive_property_id = requested_prop
\telif not properties.has(active_property_id) and not properties.is_empty():
\t\tactive_property_id = properties.keys()[0]

\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\tEventBus.reputation_changed.emit(reputation)
\tEventBus.inventory_changed.emit(get_total_stash_units())
\tEventBus.active_property_changed.emit(active_property_id)
\t_log_incident("gritty", "system", "Day %d online. Dual ledger: $%d dirty / $%d clean." % [current_day, cash_dirty, cash_clean])

func set_active_property(property_id: String) -> void:
\tif not properties.has(property_id):
\t\treturn
\tactive_property_id = property_id
\tEventBus.active_property_changed.emit(active_property_id)

func buy_property(property_id: String) -> Dictionary:
\tvar prop: PropertyData = properties.get(property_id, null)
\tif prop == null:
\t\treturn { "ok": false, "error": "Property not found." }
\tif prop.owned:
\t\treturn { "ok": false, "error": "Already owned." }
\tif cash_dirty < prop.dirty_cost or cash_clean < prop.clean_cost:
\t\treturn { "ok": false, "error": "Need $%d dirty & $%d clean." % [prop.dirty_cost, prop.clean_cost] }
\tcash_dirty -= prop.dirty_cost
\tcash_clean -= prop.clean_cost
\tprop.owned = true
\tactive_property_id = prop.id
\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\tEventBus.active_property_changed.emit(active_property_id)
\t_log_incident("professional", "property", "Acquired %s! New diorama unlocked." % prop.display_name)
\t_check_quest_progression()
\treturn { "ok": true, "property_id": prop.id }

func assign_recruit_to_property(recruit_id: String, property_id: String) -> Dictionary:
\tvar recruit: RecruitData = recruits.get(recruit_id, null)
\tvar prop: PropertyData = properties.get(property_id, null)
\tif recruit == null or prop == null:
\t\treturn { "ok": false, "error": "Missing recruit or property." }
\tif not prop.owned:
\t\treturn { "ok": false, "error": "Buy property first." }
\tif not prop.has_open_worker_slot() and not prop.assigned_recruit_ids.has(recruit_id):
\t\treturn { "ok": false, "error": "No open worker slots." }
\tfor other: PropertyData in properties.values():
\t\tother.assigned_recruit_ids.erase(recruit_id)
\tprop.assigned_recruit_ids.append(recruit_id)
\trecruit.assigned_property_id = property_id
\t_log_incident(recruit.get_tone_tag_string(), "crew", "%s assigned to %s." % [recruit.display_name, prop.display_name])
\treturn { "ok": true }

func unassign_recruit(recruit_id: String) -> Dictionary:
\tvar recruit: RecruitData = recruits.get(recruit_id, null)
\tif recruit == null:
\t\treturn { "ok": false, "error": "Recruit not found." }
\tfor prop: PropertyData in properties.values():
\t\tprop.assigned_recruit_ids.erase(recruit_id)
\trecruit.assigned_property_id = ""
\tEventBus.recruit_status_changed.emit(recruit.id, recruit.status)
\t_log_incident(recruit.get_tone_tag_string(), "crew", "Unassigned %s from shift." % recruit.display_name)
\treturn { "ok": true }

func dismiss_recruit(recruit_id: String) -> Dictionary:
\tvar recruit: RecruitData = recruits.get(recruit_id, null)
\tif recruit == null:
\t\treturn { "ok": false, "error": "Recruit not found." }
\tif recruit.status == RecruitData.Status.ON_MISSION:
\t\treturn { "ok": false, "error": "Wait until operative returns from mission." }
\tfor prop: PropertyData in properties.values():
\t\tprop.assigned_recruit_ids.erase(recruit_id)
\tvar rname: String = recruit.display_name
\trecruits.erase(recruit_id)
\tEventBus.recruit_status_changed.emit(recruit_id, -1)
\t_log_incident("gritty", "crew", "Dismissed %s from payroll." % rname)
\treturn { "ok": true }

func advance_day() -> Dictionary:
\tcurrent_day += 1
\tvar summary: Dictionary = {
\t\t"day": current_day,
\t\t"dirty_laundered": 0,
\t\t"clean_gained": 0,
\t\t"units_produced": 0,
\t\t"wages_paid": 0,
\t\t"wages_missed": 0,
\t\t"snitch_warnings": [],
\t\t"informants_flipped": [],
\t\t"runs_resolved": [],
\t}

\tfor prop: PropertyData in properties.values():
\t\tif not prop.owned: continue
\t\tvar workers: Array[RecruitData] = _get_active_workers(prop)
\t\tvar country: CountryData = countries.get(prop.country_id, null)
\t\tvar local_heat: float = country.active_heat if country != null else 0.0
\t\tif prop.production_rate_per_day > 0.0 and not workers.is_empty():
\t\t\tvar prod_res: Dictionary = _tick_property_production(prop, workers)
\t\t\tsummary["units_produced"] = int(summary["units_produced"]) + int(prod_res["units"])
\t\tif prop.laundering_rate_per_day > 0 and cash_dirty > 0:
\t\t\tvar lau_res: Dictionary = _tick_property_laundering(prop, workers, local_heat)
\t\t\tsummary["dirty_laundered"] = int(summary["dirty_laundered"]) + int(lau_res["dirty_spent"])
\t\t\tsummary["clean_gained"] = int(summary["clean_gained"]) + int(lau_res["clean_gained"])
\t\tif country != null:
\t\t\tvar net_heat: float = prop.heat_generation_per_day - prop.heat_reduction_per_day
\t\t\tif absf(net_heat) > 0.001:
\t\t\t\t_adjust_country_heat(country.id, net_heat)

\tvar wage_res: Dictionary = _tick_daily_wages()
\tsummary["wages_paid"] = wage_res["paid"]
\tsummary["wages_missed"] = wage_res["missed"]

\tvar status_res: Dictionary = _tick_recruit_states()
\tsummary["snitch_warnings"] = status_res["warnings"]
\tsummary["informants_flipped"] = status_res["flipped"]

\tfor i: int in range(active_runs.size() - 1, -1, -1):
\t\tvar run: Dictionary = active_runs[i]
\t\trun["days_remaining"] = int(run.get("days_remaining", 1)) - 1
\t\tif int(run["days_remaining"]) <= 0:
\t\t\tactive_runs.remove_at(i)
\t\t\tvar result: Dictionary = _execute_smuggling_resolution(
\t\t\t\tstr(run.get("recruit_id", "")),
\t\t\t\tstr(run.get("country_id", "")),
\t\t\t\trun.get("batch", null) as BatchData,
\t\t\t\tbool(run.get("is_boss_run", false))
\t\t\t)
\t\t\t(summary["runs_resolved"] as Array).append(result)

\t_tick_market_events()
\t_tick_rival_hostility()
\t_tick_police_raids()
\t_tick_dilemmas()
\t_check_quest_progression()
\t_check_endgame_state()

\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\tEventBus.inventory_changed.emit(get_total_stash_units())
\tEventBus.day_advanced.emit(current_day, summary)
\treturn summary

func _tick_property_production(prop: PropertyData, workers: Array[RecruitData]) -> Dictionary:
\tvar logistics_sum: float = 0.0
\tvar gear_bonus_pct: float = 0.0
\tvar chemist_count: int = 0
\tfor w: RecruitData in workers:
\t\tlogistics_sum += w.get_effective_stat("logistics")
\t\tgear_bonus_pct += w.get_production_bonus_pct()
\t\tif w.has_perk("Master Chemist"): chemist_count += 1
\t\tvar gained: int = w.add_xp(12)
\t\tif gained > 0: EventBus.recruit_leveled_up.emit(w.id, w.level, w.stat_points)

\tvar avg_logistics: float = logistics_sum / float(workers.size())
\tvar produced_units: int = maxi(1, int(round(prop.production_rate_per_day * (0.75 + avg_logistics * 0.1) * (1.0 + gear_bonus_pct))))
\tvar stored_units: int = mini(produced_units, maxi(0, get_total_stash_capacity() - get_total_stash_units()))
\tif stored_units <= 0:
\t\t_log_incident("paranoid", "production", "%s hit stash capacity! Move product now." % prop.display_name)
\t\treturn { "units": 0 }

\tvar batch: BatchData = BatchData.new()
\tbatch.id = "batch_%d" % _next_batch_seq
\t_next_batch_seq += 1
\tbatch.product_name = prop.production_product_name
\tbatch.strain_type = prop.production_strain_type
\tbatch.quantity = stored_units
\tbatch.purity = clampf(prop.production_base_purity + (avg_logistics - 4.0) * 0.025 + float(chemist_count) * 0.08 + _rng.randf_range(-0.03, 0.03), 0.1, 1.0)
\tbatch.base_cost_per_unit = prop.production_base_cost_per_unit
\tbatch.origin_country_id = prop.country_id
\tadd_batch_to_stash(batch)
\tEventBus.batch_produced.emit(prop.id, batch)
\t_log_incident(workers[0].get_tone_tag_string(), "production", "%s produced %d units of %s (%.0f%% purity)." % [prop.display_name, stored_units, batch.product_name, batch.purity * 100.0])
\treturn { "units": stored_units }

func _tick_property_laundering(prop: PropertyData, workers: Array[RecruitData], local_heat: float) -> Dictionary:
\tvar staff_bonus: float = 0.0
\tfor w: RecruitData in workers:
\t\tstaff_bonus += ((w.get_effective_stat("logistics") + w.get_effective_stat("negotiation")) * 0.025) + w.get_laundering_bonus_pct()
\tvar boss_bonus: float = 0.20 if boss_perks.has("Laundering Mogul") else 0.0
\tvar heat_penalty: float = clampf(1.0 - (local_heat / 140.0), 0.40, 1.0)
\tvar cap: int = int(round(float(prop.laundering_rate_per_day) * (1.0 + staff_bonus + boss_bonus) * heat_penalty))
\tvar dirty_to_wash: int = mini(cash_dirty, maxi(0, cap))
\tif dirty_to_wash <= 0: return { "dirty_spent": 0, "clean_gained": 0 }
\tvar fee: float = clampf(prop.laundering_fee_pct - (boss_bonus * 0.15), 0.04, 0.50)
\tvar clean_gained: int = maxi(0, int(round(float(dirty_to_wash) * (1.0 - fee))))
\tcash_dirty -= dirty_to_wash
\tcash_clean += clean_gained
\tEventBus.laundering_completed.emit(prop.id, dirty_to_wash, clean_gained)
\t_log_incident("professional", "laundering", "%s washed $%d dirty -> $%d clean (fee %.0f%%)." % [prop.display_name, dirty_to_wash, clean_gained, fee * 100.0])
\treturn { "dirty_spent": dirty_to_wash, "clean_gained": clean_gained }

func _tick_daily_wages() -> Dictionary:
\tvar paid: int = 0
\tvar missed: int = 0
\tfor r: RecruitData in recruits.values():
\t\tif r.status == RecruitData.Status.INFORMANT or r.status == RecruitData.Status.RETIRED: continue
\t\tif cash_dirty >= r.daily_wage:
\t\t\tcash_dirty -= r.daily_wage
\t\t\tpaid += r.daily_wage
\t\telse:
\t\t\tmissed += r.daily_wage
\t\t\tr.loyalty = maxi(1, r.loyalty - 1)
\t\t\t_log_incident(r.get_tone_tag_string(), "wage", "%s missed payday ($%d) and lost loyalty." % [r.display_name, r.daily_wage])
\treturn { "paid": paid, "missed": missed }

func _tick_recruit_states() -> Dictionary:
\tvar warnings: Array[String] = []
\tvar flipped: Array[String] = []
\tfor r: RecruitData in recruits.values():
\t\tif r.status == RecruitData.Status.INJURED:
\t\t\tr.injury_days_remaining -= 1
\t\t\tif r.injury_days_remaining <= 0:
\t\t\t\tr.status = RecruitData.Status.ACTIVE
\t\t\t\tEventBus.recruit_status_changed.emit(r.id, r.status)
\t\t\tcontinue
\t\tif r.status != RecruitData.Status.HOLDING_CELL: continue
\t\tr.holding_days_remaining -= 1
\t\tvar delta: float = maxf(8.0, (r.police_pressure * 6.5) - (r.get_effective_stat("loyalty") * 3.8))
\t\tif r.tone_personality == RecruitData.ToneTag.PARANOID: delta *= 1.15
\t\tr.snitch_pressure = clampf(r.snitch_pressure + delta, 0.0, 100.0)
\t\tif r.snitch_pressure >= 100.0 or r.holding_days_remaining <= 0:
\t\t\tr.status = RecruitData.Status.INFORMANT
\t\t\tvar cid: String = r.holding_country_id if countries.has(r.holding_country_id) else _get_default_country_id()
\t\t\tvar heat_spike: float = 28.0 + (float(r.level) * 4.0)
\t\t\tif not cid.is_empty(): _adjust_country_heat(cid, heat_spike)
\t\t\tflipped.append(r.id)
\t\t\tEventBus.recruit_status_changed.emit(r.id, r.status)
\t\t\tEventBus.recruit_flipped_informant.emit(r.id, cid, heat_spike)
\t\t\t_log_incident(r.get_tone_tag_string(), "snitch", "%s flipped informant! Heat +%.0f." % [r.display_name, heat_spike])
\t\telse:
\t\t\twarnings.append(r.id)
\t\t\tEventBus.recruit_snitch_warning.emit(r.id, r.holding_days_remaining, r.snitch_pressure)
\t\t\t_log_incident(r.get_tone_tag_string(), "snitch_timer", "%s in HOLDING_CELL (%dd left, %.0f%% crack risk). Bail: $%d." % [r.display_name, r.holding_days_remaining, r.snitch_pressure, r.get_bail_cost()])
\treturn { "warnings": warnings, "flipped": flipped }

func pay_bail_or_bribe(recruit_id: String) -> bool:
\tvar r: RecruitData = recruits.get(recruit_id, null)
\tif r == null or r.status != RecruitData.Status.HOLDING_CELL: return false
\tvar cost: int = r.get_bail_cost()
\tif cash_dirty < cost: return false
\tcash_dirty -= cost
\tr.status = RecruitData.Status.ACTIVE
\tr.holding_days_remaining = 0
\tr.snitch_pressure = maxf(0.0, r.snitch_pressure - 40.0)
\tr.loyalty = mini(10, r.loyalty + 1)
\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\tEventBus.recruit_status_changed.emit(r.id, r.status)
\tEventBus.recruit_bailed_out.emit(r.id, cost)
\t_log_incident(r.get_tone_tag_string(), "bail", "Paid $%d dirty to spring %s before they talked." % [cost, r.display_name])
\treturn true

func has_active_street_medic() -> bool:
\tfor r: RecruitData in recruits.values():
\t\tif r.status == RecruitData.Status.ACTIVE and r.has_perk("Street Medic"):
\t\t\treturn true
\treturn false

func bribe_police(country_id: String, cost: int = POLICE_BRIBE_DIRTY_COST, heat_drop: float = POLICE_BRIBE_HEAT_DROP) -> Dictionary:
\tvar country: CountryData = countries.get(country_id, null)
\tif country == null:
\t\treturn { "ok": false, "error": "Unknown district." }
\tif country.active_heat <= 0.0:
\t\treturn { "ok": false, "error": "Heat is already zero in %s." % country.display_name }
\tif cash_dirty < cost:
\t\treturn { "ok": false, "error": "Need $%d dirty cash to bribe local cops." % cost }
\tcash_dirty -= cost
\tvar before: float = country.active_heat
\tcountry.active_heat = maxf(0.0, country.active_heat - heat_drop)
\tvar dropped: float = before - country.active_heat
\t_log_incident("professional", "police", "Bribed local cops in %s for $%d dirty (heat -%.1f -> %.0f)." % [country.display_name, cost, dropped, country.active_heat])
\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\treturn { "ok": true, "dropped": dropped, "heat": country.active_heat }

func queue_smuggling_run(recruit_id: String, country_id: String, batch: BatchData, is_boss_run: bool = false, resolve_immediately: bool = false) -> Dictionary:
\tvar country: CountryData = countries.get(country_id, null)
\tif country == null: return { "ok": false, "error": "Unknown country." }
\tif batch == null or batch.quantity <= 0: return { "ok": false, "error": "Invalid batch." }
\tvar access: Dictionary = country.can_access(owns_boat, owns_plane, cash_clean, reputation)
\tif not bool(access["allowed"]): return { "ok": false, "error": "Route locked.", "reasons": access["reasons"] }
\tvar recruit: RecruitData = recruits.get(recruit_id, null)
\tif not is_boss_run:
\t\tif recruit == null or recruit.status != RecruitData.Status.ACTIVE: return { "ok": false, "error": "Recruit unavailable." }
\t\trecruit.status = RecruitData.Status.ON_MISSION
\t\tEventBus.recruit_status_changed.emit(recruit.id, recruit.status)
\tif resolve_immediately:
\t\treturn _execute_smuggling_resolution(recruit_id, country_id, batch, is_boss_run)
\tactive_runs.append({ "recruit_id": recruit_id, "country_id": country_id, "batch": batch, "is_boss_run": is_boss_run, "days_remaining": country.travel_days })
\t_log_incident(recruit.get_tone_tag_string() if recruit != null else "gritty", "smuggling", "Dispatched %d units to %s (ETA %dd)." % [batch.quantity, country.display_name, country.travel_days])
\treturn { "ok": true, "queued": true, "eta_days": country.travel_days }

func _execute_smuggling_resolution(recruit_id: String, country_id: String, batch: BatchData, is_boss_run: bool) -> Dictionary:
\tvar country: CountryData = countries.get(country_id, null)
\tvar recruit: RecruitData = recruits.get(recruit_id, null)
\tif country == null or batch == null: return { "ok": false, "error": "Missing context." }
\tvar stat_score: float = 26.0 + (float(boss_level) * 3.5) if (is_boss_run or recruit == null) else (recruit.get_effective_stat("stealth") * 3.2 + recruit.get_effective_stat("negotiation") * 2.4 + recruit.get_effective_stat("logistics") * 1.9)
\tvar gear_risk: float = 0.0 if (is_boss_run or recruit == null) else recruit.get_total_risk_modifier()
\tvar boss_score: float = (12.0 if boss_perks.has("Ghost Protocol") else 0.0) + (9.0 if boss_perks.has("Cartel Diplomat") else 0.0)
\tvar effective_risk: float = country.get_effective_risk(active_event_risk_mod + gear_risk)
\tvar variance: float = _rng.randf_range(-16.0, 16.0)
\tvar margin: float = (stat_score + boss_score + variance) - effective_risk
\tvar outcome: MissionOutcome = MissionOutcome.CRITICAL_SUCCESS if debug_god_mode else (MissionOutcome.CRITICAL_SUCCESS if margin >= 24.0 else (MissionOutcome.SUCCESS if margin >= 2.0 else (MissionOutcome.NARROW_ESCAPE if margin >= -18.0 else MissionOutcome.FAILURE)))
\tvar strain_bonus: float = country.preferred_strain_bonus if (not country.preferred_strain.is_empty() and batch.strain_type == country.preferred_strain) else 1.0
\tvar gross_value: int = int(round(float(batch.quantity) * batch.get_effective_unit_value(country.sell_price_multiplier * active_event_sell_mult * strain_bonus, country.purity_preference, country.volume_preference)))
\tvar payout: int = 0
\tvar bonus_paid: int = 0
\tvar heat_delta: float = 0.0
\tvar rep_delta: int = 0
\tvar xp_r: int = 0
\tvar xp_b: int = 0
\tvar seized: String = ""
\tvar arrested: bool = false
\tvar injured: bool = false
\tmatch outcome:
\t\tMissionOutcome.CRITICAL_SUCCESS:
\t\t\tpayout = int(round(float(gross_value) * 1.25)); heat_delta = -2.0; rep_delta = 3; xp_r = 65; xp_b = 55
\t\t\tif recruit != null and not is_boss_run:
\t\t\t\trecruit.status = RecruitData.Status.ACTIVE
\t\t\t\tbonus_paid = int(round(float(payout) * recruit.success_bonus_pct))
\t\tMissionOutcome.SUCCESS:
\t\t\tpayout = gross_value; heat_delta = 2.5; rep_delta = 1; xp_r = 40; xp_b = 35
\t\t\tif recruit != null and not is_boss_run:
\t\t\t\trecruit.status = RecruitData.Status.ACTIVE
\t\t\t\tbonus_paid = int(round(float(payout) * recruit.success_bonus_pct))
\t\tMissionOutcome.NARROW_ESCAPE:
\t\t\tpayout = int(round(float(gross_value) * 0.55)); heat_delta = 11.0; xp_r = 28; xp_b = 25
\t\t\tif recruit != null and not is_boss_run:
\t\t\t\tvar injury_chance: float = 0.15 if has_active_street_medic() else 0.35
\t\t\t\tif _rng.randf() < injury_chance:
\t\t\t\t\tinjured = true; recruit.status = RecruitData.Status.INJURED; recruit.injury_days_remaining = 1 if has_active_street_medic() else 2; recruit.apply_permanent_stat_injury("muscle", "Grazed ribcage", 1)
\t\t\t\telse:
\t\t\t\t\trecruit.status = RecruitData.Status.ACTIVE
\t\tMissionOutcome.FAILURE:
\t\t\tpayout = 0; heat_delta = 18.0; rep_delta = -2; xp_r = 12; xp_b = 15
\t\t\tif recruit != null and not is_boss_run:
\t\t\t\tseized = _maybe_confiscate_item(recruit)
\t\t\t\tif _rng.randf() < 0.70:
\t\t\t\t\tarrested = true; recruit.enter_holding_cell(country.id, country.police_pressure_base + (country.active_heat * 0.12), 3)
\t\t\t\t\tEventBus.recruit_arrested.emit(recruit.id, country.id, 3)
\t\t\t\telse:
\t\t\t\t\tinjured = true; recruit.status = RecruitData.Status.INJURED; recruit.injury_days_remaining = 2 if has_active_street_medic() else 3; recruit.apply_permanent_stat_injury("stealth", "Busted knee", 1)
\tvar net: int = maxi(0, payout - bonus_paid)
\tcash_dirty += net
\treputation = maxi(0, reputation + rep_delta)
\t_adjust_country_heat(country.id, heat_delta)
\tif recruit != null and not is_boss_run:
\t\tvar prev_level: int = recruit.level
\t\tvar lvls: int = recruit.add_xp(xp_r)
\t\tif lvls > 0:
\t\t\tEventBus.recruit_leveled_up.emit(recruit.id, recruit.level, recruit.stat_points)
\t\t\tfor step_lvl: int in range(prev_level + 1, recruit.level + 1):
\t\t\t\tif step_lvl % 2 == 0:
\t\t\t\t\tvar new_perk: String = recruit.unlock_next_milestone_perk()
\t\t\t\t\tif not new_perk.is_empty():
\t\t\t\t\t\t_log_incident(recruit.get_tone_tag_string(), "perk", "%s reached Lv.%d and unlocked perk: %s!" % [recruit.display_name, step_lvl, new_perk])
\t\tEventBus.recruit_status_changed.emit(recruit.id, recruit.status)
\t_add_boss_xp(xp_b)
\tvar actor: String = "Boss" if (is_boss_run or recruit == null) else recruit.display_name
\tvar tone: String = "gritty" if (is_boss_run or recruit == null) else recruit.get_tone_tag_string()
\tvar outcome_name: String = ["CRITICAL_SUCCESS", "SUCCESS", "NARROW_ESCAPE", "FAILURE"][int(outcome)]
\tvar res: Dictionary = { "ok": true, "outcome": outcome, "outcome_name": outcome_name, "actor_name": actor, "country_id": country.id, "net_dirty_earned": net, "heat_delta": heat_delta, "rep_delta": rep_delta, "arrested": arrested, "injured": injured, "confiscated_item": seized, "score_breakdown": { "stat_score": snappedf(stat_score, 0.1), "effective_risk": snappedf(effective_risk, 0.1), "margin": snappedf(margin, 0.1) } }
\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\tEventBus.reputation_changed.emit(reputation)
\tEventBus.smuggling_mission_resolved.emit(res)
\t_log_incident(tone, "smuggling", "%s -> %s (%s): +$%d dirty, heat %+.1f%s" % [actor, country.display_name, outcome_name, net, heat_delta, " [ARRESTED]" if arrested else ""])
\treturn res

func start_gang_war(district_id: String, rival_name: String, squad_ids: Array[String], enemy_power: float, enemy_armor: float, enemy_hp: float = 120.0, loot_dirty_reward: int = 3500) -> Dictionary:
\tvar player_hp: float = 0.0
\tfor rid: String in squad_ids:
\t\tvar r: RecruitData = recruits.get(rid, null)
\t\tif r != null and r.status == RecruitData.Status.ACTIVE:
\t\t\tplayer_hp += 45.0 + (r.get_effective_stat("muscle") * 6.0) + (r.get_armor_rating() * 1.5)
\tif player_hp <= 0.0: return { "ok": false, "error": "No active recruits in squad." }
\tvar war_id: String = "war_%d" % _next_war_seq
\t_next_war_seq += 1
\tactive_gang_war = { "war_id": war_id, "district_id": district_id, "rival_name": rival_name, "squad_ids": squad_ids.duplicate(), "player_hp": player_hp, "player_max_hp": player_hp, "enemy_hp": enemy_hp, "enemy_max_hp": enemy_hp, "enemy_power": enemy_power, "enemy_armor": enemy_armor, "loot_dirty_reward": loot_dirty_reward, "tick": 0, "calls_used": 0, "max_calls": MAX_TACTICAL_CALLS_PER_BATTLE, "player_dmg_mult_ticks": 0, "player_dmg_mult": 1.0, "enemy_stun_ticks": 0, "active": true }
\tEventBus.gang_war_started.emit(war_id, district_id, rival_name)
\t_log_incident("gritty", "gang_war", "Turf war started in %s vs %s." % [district_id, rival_name])
\treturn active_gang_war.duplicate(true)

func trigger_tactical_call(call_type: TacticalCall) -> Dictionary:
\tif active_gang_war.is_empty() or not bool(active_gang_war.get("active", false)):
\t\treturn { "ok": false, "error": "No active war." }
\tvar used: int = int(active_gang_war["calls_used"])
\tvar max_c: int = int(active_gang_war["max_calls"])
\tif used >= max_c:
\t\treturn { "ok": false, "error": "No tactical calls left (%d/%d)." % [used, max_c] }
\tvar call_id: String = ""
\tvar detail: String = ""
\tmatch call_type:
\t\tTacticalCall.BRIBED_COP_INTERVENTION:
\t\t\tif cash_dirty < BRIBED_COP_DIRTY_COST:
\t\t\t\treturn { "ok": false, "error": "Need $%d dirty cash." % BRIBED_COP_DIRTY_COST }
\t\t\tcash_dirty -= BRIBED_COP_DIRTY_COST
\t\t\tactive_gang_war["enemy_stun_ticks"] = int(active_gang_war["enemy_stun_ticks"]) + 2
\t\t\tactive_gang_war["enemy_hp"] = maxf(0.0, float(active_gang_war["enemy_hp"]) - 28.0)
\t\t\t_adjust_country_heat(str(active_gang_war["district_id"]), 6.0)
\t\t\tcall_id = "bribed_cop_intervention"
\t\t\tdetail = "Bribed patrol boxed rival flank (-28 HP, 2-tick stun)."
\t\t\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\t\tTacticalCall.FLANK_AMBUSH:
\t\t\tactive_gang_war["player_dmg_mult"] = 1.65
\t\t\tactive_gang_war["player_dmg_mult_ticks"] = int(active_gang_war["player_dmg_mult_ticks"]) + 2
\t\t\tcall_id = "flank_ambush"
\t\t\tdetail = "Squad damage boosted to 1.65x for 2 ticks."
\t\tTacticalCall.SMOKE_AND_RETREAT:
\t\t\tcall_id = "smoke_and_retreat"
\t\t\tdetail = "Smoke popped — extracted safely."
\tactive_gang_war["calls_used"] = used + 1
\tvar remaining: int = max_c - int(active_gang_war["calls_used"])
\tEventBus.gang_war_tactical_call_used.emit(call_id, remaining, detail)
\t_log_incident("professional", "gang_war", "Tactical Call [%s]: %s" % [call_id, detail])
\tif call_type == TacticalCall.SMOKE_AND_RETREAT:
\t\treturn _finalize_gang_war("RETREATED")
\treturn { "ok": true, "call_id": call_id, "remaining_calls": remaining, "detail": detail }

func advance_gang_war_tick() -> Dictionary:
\tif active_gang_war.is_empty() or not bool(active_gang_war.get("active", false)):
\t\treturn { "ok": false, "error": "No active war." }
\tactive_gang_war["tick"] = int(active_gang_war["tick"]) + 1
\tvar p_atk: float = 0.0
\tvar p_arm: float = 0.0
\tfor rid_v: Variant in (active_gang_war["squad_ids"] as Array):
\t\tvar r: RecruitData = recruits.get(str(rid_v), null)
\t\tif r != null and r.status == RecruitData.Status.ACTIVE:
\t\t\tp_atk += r.get_combat_power()
\t\t\tp_arm += r.get_armor_rating()
\tvar mult: float = 1.0
\tif int(active_gang_war["player_dmg_mult_ticks"]) > 0:
\t\tmult = float(active_gang_war["player_dmg_mult"])
\t\tactive_gang_war["player_dmg_mult_ticks"] = int(active_gang_war["player_dmg_mult_ticks"]) - 1
\tvar dealt: float = float(active_gang_war["enemy_hp"]) if debug_one_hit_kill else maxf(4.0, (p_atk * mult * _rng.randf_range(0.85, 1.15)) - (float(active_gang_war["enemy_armor"]) * 0.45))
\tactive_gang_war["enemy_hp"] = maxf(0.0, float(active_gang_war["enemy_hp"]) - dealt)
\tvar taken: float = 0.0
\tif int(active_gang_war["enemy_stun_ticks"]) > 0:
\t\tactive_gang_war["enemy_stun_ticks"] = int(active_gang_war["enemy_stun_ticks"]) - 1
\telif not debug_god_mode and float(active_gang_war["enemy_hp"]) > 0.0:
\t\ttaken = maxf(2.0, (float(active_gang_war["enemy_power"]) * _rng.randf_range(0.85, 1.15)) - (p_arm * 0.50))
\t\tactive_gang_war["player_hp"] = maxf(0.0, float(active_gang_war["player_hp"]) - taken)
\tvar snap: Dictionary = active_gang_war.duplicate(true)
\tsnap["last_damage_dealt"] = snappedf(dealt, 0.1)
\tsnap["last_damage_taken"] = snappedf(taken, 0.1)
\tEventBus.gang_war_tick_updated.emit(snap)
\tif float(active_gang_war["enemy_hp"]) <= 0.0: return _finalize_gang_war("VICTORY")
\tif float(active_gang_war["player_hp"]) <= 0.0: return _finalize_gang_war("DEFEAT")
\treturn snap

func _finalize_gang_war(outcome_name: String) -> Dictionary:
\tvar district_id: String = str(active_gang_war["district_id"])
\tvar loot: int = 0
\tvar rep_gain: int = 0
\tif outcome_name == "VICTORY":
\t\tloot = int(active_gang_war["loot_dirty_reward"])
\t\tcash_dirty += loot
\t\trep_gain = 6
\t\treputation += rep_gain
\t\t_add_boss_xp(75)
\telif outcome_name == "RETREATED":
\t\t_adjust_country_heat(district_id, 4.0)
\t\t_add_boss_xp(20)
\telse:
\t\treputation = maxi(0, reputation - 4)
\t\t_adjust_country_heat(district_id, 14.0)
\tvar result: Dictionary = { "ok": true, "outcome": outcome_name, "rival_name": active_gang_war["rival_name"], "loot_dirty": loot, "rep_delta": rep_gain }
\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\tEventBus.reputation_changed.emit(reputation)
\tEventBus.gang_war_finished.emit(result)
\t_log_incident("gritty", "gang_war", "Turf war ended: %s (loot +$%d dirty)." % [outcome_name, loot])
\tactive_gang_war.clear()
\t_check_quest_progression()
\t_check_endgame_state(outcome_name == "VICTORY")
\treturn result

func add_batch_to_stash(batch: BatchData) -> void:
\tif batch == null or batch.quantity <= 0: return
\tfor existing: BatchData in inventory_batches:
\t\tif existing.can_merge_with(batch):
\t\t\texisting.merge_from(batch)
\t\t\treturn
\tinventory_batches.append(batch)

func get_total_stash_units() -> int:
\tvar total: int = 0
\tfor b: BatchData in inventory_batches: total += b.quantity
\treturn total

func get_total_stash_capacity() -> int:
\tvar total: int = 0
\tfor p: PropertyData in properties.values():
\t\tif p.owned: total += p.stash_capacity
\treturn total

func _get_active_workers(prop: PropertyData) -> Array[RecruitData]:
\tvar list: Array[RecruitData] = []
\tfor rid: String in prop.assigned_recruit_ids:
\t\tvar r: RecruitData = recruits.get(rid, null)
\t\tif r != null and r.status == RecruitData.Status.ACTIVE: list.append(r)
\treturn list

func _adjust_country_heat(country_id: String, delta: float) -> void:
\tvar c: CountryData = countries.get(country_id, null)
\tif c == null: return
\tc.active_heat = clampf(c.active_heat + delta, 0.0, 100.0)
\tEventBus.heat_changed.emit(c.id, c.active_heat)

func _add_boss_xp(amount: int) -> void:
\tif amount <= 0: return
\tboss_xp += amount
\twhile boss_xp >= boss_xp_to_next_level:
\t\tboss_xp -= boss_xp_to_next_level
\t\tboss_level += 1
\t\tboss_skill_points += 1
\t\tboss_xp_to_next_level = int(round(float(boss_xp_to_next_level) * 1.4))
\tEventBus.boss_xp_gained.emit(amount, boss_xp, boss_level, boss_skill_points)

func _maybe_confiscate_item(recruit: RecruitData) -> String:
\tvar list: Array[ItemData] = recruit.get_equipped_items()
\tvar valid: Array[ItemData] = []
\tfor it: ItemData in list:
\t\tif it.confiscatable: valid.append(it)
\tif valid.is_empty(): return ""
\tvar seized: ItemData = valid[_rng.randi_range(0, valid.size() - 1)]
\tif seized == recruit.weapon: recruit.weapon = null
\telif seized == recruit.armor: recruit.armor = null
\telif seized == recruit.utility_gear: recruit.utility_gear = null
\treturn seized.display_name

func _get_default_country_id() -> String:
\treturn "" if countries.is_empty() else countries.keys()[0]

func buy_transit_asset(asset_kind: String) -> Dictionary:
\tif asset_kind == "boat":
\t\tif owns_boat: return { "ok": false, "error": "Boat already owned." }
\t\tif cash_clean < BOAT_CLEAN_COST: return { "ok": false, "error": "Need $%d clean cash." % BOAT_CLEAN_COST }
\t\tcash_clean -= BOAT_CLEAN_COST
\t\towns_boat = true
\t\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\t\t_log_incident("professional", "asset", "Purchased Smuggler Boat ($%d clean). Sea corridor unlocked!" % BOAT_CLEAN_COST)
\t\t_check_quest_progression()
\t\treturn { "ok": true }
\tif asset_kind == "plane":
\t\tif owns_plane: return { "ok": false, "error": "Plane already owned." }
\t\tif cash_clean < PLANE_CLEAN_COST: return { "ok": false, "error": "Need $%d clean cash." % PLANE_CLEAN_COST }
\t\tcash_clean -= PLANE_CLEAN_COST
\t\towns_plane = true
\t\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\t\t_log_incident("professional", "asset", "Purchased Private Plane ($%d clean). Air corridor unlocked!" % PLANE_CLEAN_COST)
\t\t_check_quest_progression()
\t\treturn { "ok": true }
\treturn { "ok": false, "error": "Unknown transit asset." }

func unlock_boss_perk(perk_name: String) -> Dictionary:
\tif not BOSS_PERK_POOL.has(perk_name): return { "ok": false, "error": "Unknown perk." }
\tif boss_perks.has(perk_name): return { "ok": false, "error": "Perk already unlocked." }
\tif boss_skill_points <= 0: return { "ok": false, "error": "No Boss skill points available." }
\tboss_skill_points -= 1
\tboss_perks.append(perk_name)
\tEventBus.boss_xp_gained.emit(0, boss_xp, boss_level, boss_skill_points)
\t_log_incident("professional", "boss", "Unlocked Boss perk: %s!" % perk_name)
\treturn { "ok": true }

func buy_and_equip_item(item_id: String, recruit_id: String) -> Dictionary:
\tvar item: ItemData = items.get(item_id, null)
\tvar recruit: RecruitData = recruits.get(recruit_id, null)
\tif item == null or recruit == null: return { "ok": false, "error": "Missing item or recruit." }
\tif cash_dirty < item.dirty_cost or cash_clean < item.clean_cost:
\t\treturn { "ok": false, "error": "Need $%dD / $%dC." % [item.dirty_cost, item.clean_cost] }
\tcash_dirty -= item.dirty_cost
\tcash_clean -= item.clean_cost
\tmatch item.slot_type:
\t\tItemData.SlotType.WEAPON: recruit.weapon = item
\t\tItemData.SlotType.ARMOR: recruit.armor = item
\t\tItemData.SlotType.UTILITY_GEAR: recruit.utility_gear = item
\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\t_log_incident(recruit.get_tone_tag_string(), "gear", "Equipped %s on %s." % [item.display_name, recruit.display_name])
\treturn { "ok": true }

func allocate_recruit_stat(recruit_id: String, stat_name: String) -> bool:
\tvar r: RecruitData = recruits.get(recruit_id, null)
\tif r == null: return false
\tvar ok: bool = r.allocate_stat_point(stat_name)
\tif ok:
\t\t_log_incident(r.get_tone_tag_string(), "crew", "%s improved %s (+1)." % [r.display_name, stat_name])
\treturn ok

func hire_random_recruit(cost: int = HIRE_RECRUIT_DIRTY_COST) -> Dictionary:
\tif cash_dirty < cost:
\t\treturn { "ok": false, "error": "Need $%d dirty cash to hire." % cost }
\tcash_dirty -= cost
\tvar first_names: Array[String] = ["Rico", "Tessa", "Dante", "Nadia", "Milo", "Sable", "Hector", "Jinx", "Kira", "Bram"]
\tvar nicknames: Array[String] = ["The Wrench", "Quiet Hands", "Paperclip", "Cold Smoke", "Two-Shoes", "Switchblade", "Ledger", "Lowtide"]
\tvar tone_pool: Array[String] = ["gritty", "unhinged", "professional", "absurd", "paranoid"]
\tvar perk_pool: Array[String] = ["Ghost", "Master Chemist", "Silver Tongue", "Iron Lungs", "Street Medic"]
\tvar r_id: String = "rec_%d_%d" % [current_day, recruits.size() + 1]
\tvar pick_name: String = "%s '%s'" % [first_names[_rng.randi_range(0, first_names.size() - 1)], nicknames[_rng.randi_range(0, nicknames.size() - 1)]]
\tvar pick_tone: String = tone_pool[_rng.randi_range(0, tone_pool.size() - 1)]
\tvar data: Dictionary = {
\t\t"id": r_id,
\t\t"display_name": pick_name,
\t\t"tone_personality": pick_tone,
\t\t"stealth": _rng.randi_range(2, 8),
\t\t"muscle": _rng.randi_range(2, 8),
\t\t"negotiation": _rng.randi_range(2, 8),
\t\t"logistics": _rng.randi_range(2, 8),
\t\t"loyalty": _rng.randi_range(4, 9),
\t\t"daily_wage": _rng.randi_range(120, 260),
\t\t"success_bonus_pct": snappedf(_rng.randf_range(0.05, 0.14), 0.01),
\t\t"perks": [perk_pool[_rng.randi_range(0, perk_pool.size() - 1)]],
\t\t"assigned_property_id": "",
\t}
\tvar r: RecruitData = RecruitData.from_dict(data, items)
\trecruits[r.id] = r
\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\tEventBus.recruit_status_changed.emit(r.id, r.status)
\t_log_incident(pick_tone, "crew", "Hired %s [%s] for $%d dirty (perk: %s)." % [r.display_name, pick_tone, cost, data["perks"][0]])
\treturn { "ok": true, "recruit_id": r.id }

func buy_local_batch(units: int = LOCAL_BATCH_UNITS, cost: int = LOCAL_BATCH_DIRTY_COST) -> Dictionary:
\tif cash_dirty < cost:
\t\treturn { "ok": false, "error": "Need $%d dirty cash." % cost }
\tif get_total_stash_units() + units > get_total_stash_capacity():
\t\treturn { "ok": false, "error": "Not enough stash space. Upgrade your property tier." }
\tcash_dirty -= cost
\tvar b: BatchData = BatchData.new()
\tb.id = "buy_batch_%d" % _next_batch_seq
\t_next_batch_seq += 1
\tb.strain_type = "Street Cut"
\tb.quantity = units
\tb.purity = snappedf(_rng.randf_range(0.35, 0.62), 0.01)
\tb.base_unit_value = 92.0
\tadd_batch_to_stash(b)
\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\t_log_incident("gritty", "market", "Bought %d units of %s (%.0f%% purity) for $%d dirty." % [units, b.strain_type, b.purity * 100.0, cost])
\treturn { "ok": true, "batch_id": b.id }

func _tick_market_events() -> void:
\tif active_event != null:
\t\tactive_event_days_left -= 1
\t\tif active_event_days_left <= 0:
\t\t\t_log_incident("professional", "market", "Market event ended: %s." % active_event.title)
\t\t\tactive_event = null
\t\t\tactive_event_risk_mod = 0.0
\t\t\tactive_event_sell_mult = 1.0
\tif active_event == null and not market_events.is_empty() and _rng.randf() < 0.45:
\t\tvar next_evt: EventData = market_events[_rng.randi_range(0, market_events.size() - 1)]
\t\tactive_event = next_evt
\t\tactive_event_days_left = next_evt.duration_days
\t\tactive_event_risk_mod = next_evt.risk_modifier
\t\tactive_event_sell_mult = next_evt.sell_price_multiplier
\t\t_log_incident(next_evt.tone_tag, "market", "EVENT: %s — %s (risk %+.0f, sell x%.2f)" % [next_evt.title, next_evt.description, next_evt.risk_modifier, next_evt.sell_price_multiplier])

const REFINE_BATCH_DIRTY_COST: int = 450
const RIVAL_TRIBUTE_DIRTY_COST: int = 1500

func refine_batch(batch_index: int, cost: int = REFINE_BATCH_DIRTY_COST) -> Dictionary:
\tif batch_index < 0 or batch_index >= inventory_batches.size():
\t\treturn { "ok": false, "error": "Batch not found." }
\tif cash_dirty < cost:
\t\treturn { "ok": false, "error": "Need $%d dirty cash." % cost }
\tvar b: BatchData = inventory_batches[batch_index]
\tif b.purity >= 0.99:
\t\treturn { "ok": false, "error": "Batch already max purity." }
\tcash_dirty -= cost
\tb.purity = clampf(b.purity + 0.14, 0.1, 1.0)
\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\tEventBus.inventory_changed.emit(get_total_stash_units())
\t_log_incident("professional", "production", "Refined %s (%d units) to %.0f%% purity for $%d dirty." % [b.strain_type, b.quantity, b.purity * 100.0, cost])
\treturn { "ok": true, "purity": b.purity }

func cut_batch(batch_index: int, extra_units: int = 6) -> Dictionary:
\tif batch_index < 0 or batch_index >= inventory_batches.size():
\t\treturn { "ok": false, "error": "Batch not found." }
\tvar b: BatchData = inventory_batches[batch_index]
\tif b.purity <= 0.20:
\t\treturn { "ok": false, "error": "Batch already too stepped-on." }
\tif get_total_stash_units() + extra_units > get_total_stash_capacity():
\t\treturn { "ok": false, "error": "Not enough stash capacity to cut." }
\tb.quantity += extra_units
\tb.purity = clampf(b.purity - 0.14, 0.1, 1.0)
\tEventBus.inventory_changed.emit(get_total_stash_units())
\t_log_incident("absurd", "production", "Cut %s (+%d units, now %.0f%% purity)." % [b.strain_type, extra_units, b.purity * 100.0])
\treturn { "ok": true, "quantity": b.quantity, "purity": b.purity }

func pay_rival_tribute(rival_id: String, cost: int = RIVAL_TRIBUTE_DIRTY_COST) -> Dictionary:
\tvar rival: RivalData = rivals.get(rival_id, null)
\tif rival == null:
\t\treturn { "ok": false, "error": "Rival not found." }
\tif cash_dirty < cost:
\t\treturn { "ok": false, "error": "Need $%d dirty cash." % cost }
\tcash_dirty -= cost
\trival.hostility = clampf(rival.hostility - 28.0, 0.0, 100.0)
\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\t_log_incident(rival.tone_tag, "rival", "Paid $%d tribute to %s (%s). Hostility dropped to %.0f%%." % [cost, rival.boss_name, rival.syndicate_name, rival.hostility])
\treturn { "ok": true, "hostility": rival.hostility }

func _tick_rival_hostility() -> void:
\tfor rival: RivalData in rivals.values():
\t\tif reputation >= 10:
\t\t\trival.hostility = clampf(rival.hostility + 2.5, 0.0, 100.0)
\t\tif rival.hostility >= 80.0 and _rng.randf() < 0.30:
\t\t\tif debug_god_mode:
\t\t\t\t_log_incident(rival.tone_tag, "rival", "%s probed your stash, blocked by God Mode." % rival.boss_name)
\t\t\telse:
\t\t\t\tvar stolen: int = mini(cash_dirty, int(round(maxf(300.0, float(cash_dirty) * 0.08))))
\t\t\t\tcash_dirty = maxi(0, cash_dirty - stolen)
\t\t\t\t_adjust_country_heat(rival.district_id, 5.0)
\t\t\t\trival.hostility = maxf(45.0, rival.hostility - 18.0)
\t\t\t\t_log_incident(rival.tone_tag, "rival", "COUNTER-RAID by %s (%s)! Lost $%d dirty & +5 heat." % [rival.boss_name, rival.syndicate_name, stolen])

func _tick_police_raids() -> void:
\tif debug_god_mode:
\t\treturn
\tfor country: CountryData in countries.values():
\t\tif country.active_heat >= 85.0 and _rng.randf() < 0.35:
\t\t\tvar seized_cash: int = mini(cash_dirty, int(round(maxf(400.0, float(cash_dirty) * 0.15))))
\t\t\tcash_dirty = maxi(0, cash_dirty - seized_cash)
\t\t\tvar seized_units: int = 0
\t\t\tif not inventory_batches.is_empty():
\t\t\t\tvar b: BatchData = inventory_batches[0]
\t\t\t\tseized_units = mini(b.quantity, maxi(2, int(round(float(b.quantity) * 0.25))))
\t\t\t\tb.quantity -= seized_units
\t\t\t\tif b.quantity <= 0:
\t\t\t\t\tinventory_batches.remove_at(0)
\t\t\tcountry.active_heat = maxf(35.0, country.active_heat - 24.0)
\t\t\t_log_incident("paranoid", "police", "POLICE RAID in %s! Seized $%d dirty & %d stash units (heat cooled -24)." % [country.display_name, seized_cash, seized_units])

func _tick_dilemmas() -> void:
\tif not active_choice.is_empty() or not empire_outcome.is_empty():
\t\treturn
\tif _rng.randf() < 0.28:
\t\ttrigger_random_dilemma(false)

func trigger_random_dilemma(force: bool = false) -> Dictionary:
\tif DILEMMA_POOL.is_empty():
\t\treturn {}
\tif not force and not active_choice.is_empty():
\t\treturn active_choice
\tvar idx: int = _rng.randi_range(0, DILEMMA_POOL.size() - 1)
\tactive_choice = DILEMMA_POOL[idx].duplicate(true)
\t_log_incident(str(active_choice.get("tone_tag", "gritty")), "event", "DECISION: %s" % str(active_choice.get("title", "Street Dilemma")))
\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\treturn active_choice

func resolve_active_choice(option_index: int) -> Dictionary:
\tif active_choice.is_empty():
\t\treturn { "ok": false, "error": "No active decision." }
\tvar opt_key: String = "option_a" if option_index == 0 else "option_b"
\tvar opt: Dictionary = active_choice.get(opt_key, {}) as Dictionary
\tif opt.is_empty():
\t\treturn { "ok": false, "error": "Invalid choice option." }
\tvar d_delta: int = int(opt.get("dirty_delta", 0))
\tvar c_delta: int = int(opt.get("clean_delta", 0))
\tvar r_delta: int = int(opt.get("rep_delta", 0))
\tvar h_delta: float = float(opt.get("heat_delta", 0.0))
\tif d_delta < 0 and cash_dirty < abs(d_delta):
\t\treturn { "ok": false, "error": "Need $%d dirty cash." % abs(d_delta) }
\tif c_delta < 0 and cash_clean < abs(c_delta):
\t\treturn { "ok": false, "error": "Need $%d clean cash." % abs(c_delta) }
\tcash_dirty = maxi(0, cash_dirty + d_delta)
\tcash_clean = maxi(0, cash_clean + c_delta)
\treputation = maxi(0, reputation + r_delta)
\tvar prop: PropertyData = properties.get(active_property_id, null)
\tvar target_country: CountryData = countries.get(prop.country_id, null) if prop != null else null
\tif target_country != null:
\t\ttarget_country.active_heat = clampf(target_country.active_heat + h_delta, 0.0, 100.0)
\telse:
\t\tfor c: CountryData in countries.values():
\t\t\tc.active_heat = clampf(c.active_heat + h_delta, 0.0, 100.0)
\tvar tone: String = str(active_choice.get("tone_tag", "gritty"))
\tvar log_msg: String = str(opt.get("log", "Decision resolved."))
\tactive_choice = {}
\t_log_incident(tone, "event", log_msg)
\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\tEventBus.reputation_changed.emit(reputation)
\treturn { "ok": true, "message": log_msg }

func _check_quest_progression() -> void:
\tvar max_tier: int = 1
\tfor p: PropertyData in properties.values():
\t\tif p.owned and p.tier > max_tier:
\t\t\tmax_tier = p.tier
\tvar target_step: int = quest_step
\tif max_tier >= 2 and target_step < 1: target_step = 1
\tif max_tier >= 3 and target_step < 2: target_step = 2
\tif owns_boat and target_step < 3: target_step = 3
\tif max_tier >= 4 and target_step < 4: target_step = 4
\tif max_tier >= 5 and target_step < 5: target_step = 5
\tif owns_plane and max_tier >= 5 and target_step < 6: target_step = 6
\tif target_step > quest_step:
\t\tquest_step = target_step
\t\t_log_incident("professional", "quest", "Milestone reached -> %s!" % QUEST_STEPS[quest_step])

func _check_endgame_state(won_war_just_now: bool = false) -> void:
\tif not empire_outcome.is_empty():
\t\treturn
\tvar owns_mansion: bool = properties.has("fortified_hillside_mansion") and (properties["fortified_hillside_mansion"] as PropertyData).owned
\tif owns_mansion and (reputation >= 50 or won_war_just_now):
\t\tempire_outcome = "VICTORY"
\t\t_log_incident("professional", "empire", "VICTORY! You climbed from Friend's Couch to Kingpin of the Hillside Mansion.")
\t\treturn
\tif debug_god_mode:
\t\treturn
\tvar max_heat: float = 0.0
\tfor c: CountryData in countries.values():
\t\tif c.active_heat > max_heat:
\t\t\tmax_heat = c.active_heat
\tif max_heat >= 98.0 and (cash_dirty + cash_clean) < 200:
\t\tempire_outcome = "BUSTED"
\t\t_log_incident("gritty", "police", "BUSTED! Max heat with under $200 left. Load a snapshot or Reset New Game in Debug (F12).")

func set_story_flag(flag_key: String, value: bool) -> void:
\tvar k: String = flag_key.strip_edges()
\tif k.is_empty(): return
\tstory_flags[k] = value
\t_log_incident("professional", "debug", "Flag '%s' = %s." % [k, "ON" if value else "OFF"])

func get_story_flag(flag_key: String) -> bool:
\treturn bool(story_flags.get(flag_key, false))

func set_quest_step(step_index: int) -> void:
\tquest_step = clampi(step_index, 0, QUEST_STEPS.size() - 1)
\t_log_incident("professional", "quest", "Quest step jumped to %s." % QUEST_STEPS[quest_step])

func debug_warp_to_property(property_id: String, auto_own: bool = true) -> bool:
\tvar prop: PropertyData = properties.get(property_id, null)
\tif prop == null: return false
\tif auto_own and not prop.owned:
\t\tprop.owned = true
\tset_active_property(property_id)
\t_log_incident("professional", "debug", "Warped diorama to %s (Tier %d)." % [prop.display_name, prop.tier])
\treturn true

func execute_debug_command(raw_cmd: String) -> String:
\tvar parts: PackedStringArray = raw_cmd.strip_edges().split(" ", false)
\tif parts.is_empty():
\t\treturn "Empty command. Type 'help' for usage."
\tvar verb: String = parts[0].to_lower()
\tmatch verb:
\t\t"help":
\t\t\treturn "Commands: give <dirty|clean|rep|sp|product|boat|plane|item_id> <n>, flag <key> <on|off>, step <0-6>, warp <prop_id>, heat <0-100>, day <n>, event, god <on|off>, ohk <on|off>"
\t\t"give":
\t\t\tif parts.size() < 2:
\t\t\t\treturn "Usage: give <id> <count>"
\t\t\tvar target_id: String = parts[1].to_lower()
\t\t\tvar count: int = int(parts[2]) if parts.size() >= 3 else 1
\t\t\treturn _debug_give(target_id, count)
\t\t"flag":
\t\t\tif parts.size() < 2:
\t\t\t\treturn "Usage: flag <key> <on|off>"
\t\t\tvar val: bool = true if parts.size() < 3 else (parts[2].to_lower() in ["1", "true", "on", "yes"])
\t\t\tset_story_flag(parts[1], val)
\t\t\treturn "Flag '%s' set to %s." % [parts[1], "ON" if val else "OFF"]
\t\t"step":
\t\t\tif parts.size() < 2:
\t\t\t\treturn "Usage: step <0-%d>" % (QUEST_STEPS.size() - 1)
\t\t\tset_quest_step(int(parts[1]))
\t\t\treturn "Jumped to %s." % QUEST_STEPS[quest_step]
\t\t"warp":
\t\t\tif parts.size() < 2:
\t\t\t\treturn "Usage: warp <%s>" % "|".join(PackedStringArray(properties.keys()))
\t\t\tif debug_warp_to_property(parts[1], true):
\t\t\t\treturn "Warped to %s." % parts[1]
\t\t\treturn "Unknown property id: %s" % parts[1]
\t\t"heat":
\t\t\tvar target_heat: float = clampf(float(parts[1]) if parts.size() >= 2 else 0.0, 0.0, 100.0)
\t\t\tfor c: CountryData in countries.values():
\t\t\t\tc.active_heat = target_heat
\t\t\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\t\t\treturn "All district heat set to %.0f." % target_heat
\t\t"day":
\t\t\tcurrent_day = maxi(1, int(parts[1]) if parts.size() >= 2 else current_day + 1)
\t\t\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\t\t\treturn "Day set to %d." % current_day
\t\t"god":
\t\t\tdebug_god_mode = (not debug_god_mode) if parts.size() < 2 else (parts[1].to_lower() in ["1", "true", "on", "yes"])
\t\t\treturn "God Mode: %s" % ("ON" if debug_god_mode else "OFF")
\t\t"ohk":
\t\t\tdebug_one_hit_kill = (not debug_one_hit_kill) if parts.size() < 2 else (parts[1].to_lower() in ["1", "true", "on", "yes"])
\t\t\treturn "One-Hit-Kill: %s" % ("ON" if debug_one_hit_kill else "OFF")
\t\t"event":
\t\t\tvar ev_d: Dictionary = trigger_random_dilemma(true)
\t\t\treturn "Triggered dilemma: %s" % str(ev_d.get("title", "none"))
\t\t_:
\t\t\treturn "Unknown command '%s'. Type 'help'." % verb

func _debug_give(target_id: String, count: int) -> String:
\tvar qty: int = maxi(1, count)
\tmatch target_id:
\t\t"dirty", "dirty_cash", "cash":
\t\t\tcash_dirty = maxi(0, cash_dirty + count)
\t\t\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\t\t\treturn "Dirty cash -> $%d" % cash_dirty
\t\t"clean", "clean_cash":
\t\t\tcash_clean = maxi(0, cash_clean + count)
\t\t\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\t\t\treturn "Clean cash -> $%d" % cash_clean
\t\t"rep", "reputation":
\t\t\treputation = maxi(0, reputation + count)
\t\t\tEventBus.reputation_changed.emit(reputation)
\t\t\treturn "Reputation -> %d" % reputation
\t\t"sp", "skill_points":
\t\t\tboss_skill_points = maxi(0, boss_skill_points + count)
\t\t\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\t\t\treturn "Boss SP -> %d" % boss_skill_points
\t\t"product", "batch", "stash":
\t\t\tvar b: BatchData = BatchData.new()
\t\t\tb.id = "dbg_batch_%d" % _next_batch_seq
\t\t\t_next_batch_seq += 1
\t\t\tb.strain_type = "Cartel Reserve"
\t\t\tb.quantity = qty
\t\t\tb.purity = 0.95
\t\t\tb.base_unit_value = 95.0
\t\t\tadd_batch_to_stash(b)
\t\t\treturn "Added %d units of Cartel Reserve (95%% purity)." % qty
\t\t"boat":
\t\t\towns_boat = count > 0
\t\t\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\t\t\treturn "Smuggler Boat owned: %s" % str(owns_boat)
\t\t"plane":
\t\t\towns_plane = count > 0
\t\t\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\t\t\treturn "Private Plane owned: %s" % str(owns_plane)
\t\t_:
\t\t\tif items.has(target_id) and not recruits.is_empty():
\t\t\t\tvar r: RecruitData = recruits.values()[0]
\t\t\t\tvar item: ItemData = items[target_id]
\t\t\t\tmatch item.slot_type:
\t\t\t\t\tItemData.SlotType.WEAPON: r.weapon = item
\t\t\t\t\tItemData.SlotType.ARMOR: r.armor = item
\t\t\t\t\tItemData.SlotType.UTILITY_GEAR: r.utility_gear = item
\t\t\t\tEventBus.cash_changed.emit(cash_dirty, cash_clean)
\t\t\t\treturn "Granted & equipped %s on %s." % [item.display_name, r.display_name]
\t\t\treturn "Unknown id '%s'. Try dirty, clean, rep, sp, product, boat, plane, or an item id." % target_id

func export_state_dict() -> Dictionary:
\tvar items_arr: Array[Dictionary] = []
\tfor i: ItemData in items.values(): items_arr.append(i.to_dict())
\tvar countries_arr: Array[Dictionary] = []
\tfor c: CountryData in countries.values(): countries_arr.append(c.to_dict())
\tvar props_arr: Array[Dictionary] = []
\tfor p: PropertyData in properties.values(): props_arr.append(p.to_dict())
\tvar recruits_arr: Array[Dictionary] = []
\tfor r: RecruitData in recruits.values(): recruits_arr.append(r.to_dict())
\tvar batches_arr: Array[Dictionary] = []
\tfor b: BatchData in inventory_batches: batches_arr.append(b.to_dict())
\tvar events_arr: Array[Dictionary] = []
\tfor e: EventData in market_events: events_arr.append(e.to_dict())
\tvar rivals_arr: Array[Dictionary] = []
\tfor rv: RivalData in rivals.values(): rivals_arr.append(rv.to_dict())
\tvar runs_arr: Array[Dictionary] = []
\tfor run: Dictionary in active_runs:
\t\tvar rb: BatchData = run.get("batch", null) as BatchData
\t\tif rb != null:
\t\t\truns_arr.append({
\t\t\t\t"recruit_id": str(run.get("recruit_id", "")),
\t\t\t\t"country_id": str(run.get("country_id", "")),
\t\t\t\t"batch": rb.to_dict(),
\t\t\t\t"is_boss_run": bool(run.get("is_boss_run", false)),
\t\t\t\t"days_remaining": int(run.get("days_remaining", 1)),
\t\t\t})
\treturn {
\t\t"schema_version": 2,
\t\t"starting_state": {
\t\t\t"day": current_day,
\t\t\t"cash_dirty": cash_dirty,
\t\t\t"cash_clean": cash_clean,
\t\t\t"reputation": reputation,
\t\t\t"owns_boat": owns_boat,
\t\t\t"owns_plane": owns_plane,
\t\t\t"starting_batches": batches_arr,
\t\t},
\t\t"active_property_id": active_property_id,
\t\t"boss_level": boss_level,
\t\t"boss_xp": boss_xp,
\t\t"boss_skill_points": boss_skill_points,
\t\t"boss_perks": boss_perks.duplicate(),
\t\t"story_flags": story_flags.duplicate(),
\t\t"quest_step": quest_step,
\t\t"auto_save_daily": auto_save_daily,
\t\t"empire_outcome": empire_outcome,
\t\t"active_choice": active_choice.duplicate(true),
\t\t"active_event_id": "" if active_event == null else active_event.id,
\t\t"active_event_days_left": active_event_days_left,
\t\t"active_runs": runs_arr,
\t\t"items": items_arr,
\t\t"countries": countries_arr,
\t\t"properties": props_arr,
\t\t"recruits": recruits_arr,
\t\t"market_events": events_arr,
\t\t"rivals": rivals_arr,
\t}

func _log_incident(tone_tag: String, category: String, message: String) -> void:
\tEventBus.incident_logged.emit(current_day, tone_tag, category, message)
`;

  const saveManagerGd = `extends Node

const SAVE_PATH: String = "user://couch_to_cartel_save.json"
const SNAPSHOT_DIR: String = "user://c2c_snapshots"

func _ready() -> void:
\tDirAccess.make_dir_recursive_absolute(SNAPSHOT_DIR)
\tEventBus.day_advanced.connect(_on_day_advanced)

func _notification(what: int) -> void:
\tif what == NOTIFICATION_WM_CLOSE_REQUEST:
\t\tsave_game(SAVE_PATH)

func _on_day_advanced(_day: int, _summary: Dictionary) -> void:
\tif SimulationManager.auto_save_daily:
\t\tsave_game(SAVE_PATH)

func has_save_file(path: String = SAVE_PATH) -> bool:
\treturn FileAccess.file_exists(path)

func auto_load_on_start() -> bool:
\tif FileAccess.file_exists(SAVE_PATH):
\t\treturn load_game(SAVE_PATH)
\treturn false

func reset_new_game() -> bool:
\tif FileAccess.file_exists(SAVE_PATH):
\t\tDirAccess.remove_absolute(SAVE_PATH)
\tvar ok: bool = SimulationManager.load_world_seed_file("res://data/seed/world_seed.json")
\tEventBus.incident_logged.emit(SimulationManager.current_day, "gritty", "save", "Started fresh Couch to Cartel empire.")
\treturn ok

func save_game(path: String = SAVE_PATH) -> bool:
\tvar file: FileAccess = FileAccess.open(path, FileAccess.WRITE)
\tif file == null:
\t\tpush_error("SaveManager: Could not open %s for writing." % path)
\t\treturn false
\tvar payload: Dictionary = SimulationManager.export_state_dict()
\tfile.store_string(JSON.stringify(payload, "\\t"))
\tfile.close()
\tEventBus.incident_logged.emit(SimulationManager.current_day, "professional", "save", "Saved empire state to %s." % path)
\treturn true

func load_game(path: String = SAVE_PATH) -> bool:
\tif not FileAccess.file_exists(path):
\t\tEventBus.incident_logged.emit(SimulationManager.current_day, "paranoid", "save", "No save file found at %s." % path)
\t\treturn false
\tvar parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
\tif not (parsed is Dictionary):
\t\tpush_error("SaveManager: Invalid JSON in %s" % path)
\t\treturn false
\tvar data: Dictionary = parsed as Dictionary
\tSimulationManager.load_world_seed_dict(data)
\tEventBus.incident_logged.emit(SimulationManager.current_day, "professional", "save", "Loaded empire state from %s." % path)
\treturn true

func _sanitize_snapshot_name(raw_name: String) -> String:
\tvar clean: String = raw_name.strip_edges().to_lower()
\tvar out: String = ""
\tfor i: int in range(clean.length()):
\t\tvar ch: String = clean[i]
\t\tif (ch >= "a" and ch <= "z") or (ch >= "0" and ch <= "9") or ch == "_" or ch == "-":
\t\t\tout += ch
\t\telif ch == " ":
\t\t\tout += "_"
\tif out.is_empty():
\t\tout = "snap_d%d" % SimulationManager.current_day
\treturn out.substr(0, 36)

func save_snapshot(raw_name: String) -> String:
\tDirAccess.make_dir_recursive_absolute(SNAPSHOT_DIR)
\tvar safe_name: String = _sanitize_snapshot_name(raw_name)
\tvar target: String = "%s/%s.json" % [SNAPSHOT_DIR, safe_name]
\treturn safe_name if save_game(target) else ""

func load_snapshot(snap_name: String) -> bool:
\tvar safe_name: String = _sanitize_snapshot_name(snap_name)
\treturn load_game("%s/%s.json" % [SNAPSHOT_DIR, safe_name])

func delete_snapshot(snap_name: String) -> bool:
\tvar safe_name: String = _sanitize_snapshot_name(snap_name)
\tvar target: String = "%s/%s.json" % [SNAPSHOT_DIR, safe_name]
\tif FileAccess.file_exists(target):
\t\treturn DirAccess.remove_absolute(target) == OK
\treturn false

func list_snapshots() -> Array[String]:
\tvar names: Array[String] = []
\tDirAccess.make_dir_recursive_absolute(SNAPSHOT_DIR)
\tvar dir: DirAccess = DirAccess.open(SNAPSHOT_DIR)
\tif dir == null:
\t\treturn names
\tdir.list_dir_begin()
\tvar fname: String = dir.get_next()
\twhile not fname.is_empty():
\t\tif not dir.current_is_dir() and fname.ends_with(".json"):
\t\t\tnames.append(fname.trim_suffix(".json"))
\t\tfname = dir.get_next()
\tdir.list_dir_end()
\tnames.sort()
\treturn names
`;

  return {
    'scripts/autoload/EventBus.gd': eventBusGd,
    'scripts/autoload/SimulationManager.gd': simManagerGd,
    'scripts/autoload/SaveManager.gd': saveManagerGd,
  };
}

export function buildSyndicatePipelineScripts(): Record<string, string> {
  const postImportGd = `@tool
extends EditorScenePostImport

## Parses Blender Empty marker prefixes into metadata dictionaries on imported diorama .glb roots.
## Supported prefixes: slot_*, crew_*, cam_*, spawn_*
func _post_import(scene: Node) -> Object:
\tvar slots: Dictionary = {}
\tvar cameras: Dictionary = {}
\tvar spawns: Dictionary = {}
\t_scan_node(scene, scene, slots, cameras, spawns)
\tscene.set_meta("diorama_slots", slots)
\tscene.set_meta("diorama_cameras", cameras)
\tscene.set_meta("diorama_spawns", spawns)
\treturn scene

func _scan_node(root: Node, current: Node, slots: Dictionary, cameras: Dictionary, spawns: Dictionary) -> void:
\tif current is Node3D:
\t\tvar n: String = current.name
\t\tvar n3d: Node3D = current as Node3D
\t\tvar entry: Dictionary = {
\t\t\t"node_name": n,
\t\t\t"position": n3d.position,
\t\t\t"rotation": n3d.rotation,
\t\t}
\t\tif n.begins_with("slot_") or n.begins_with("crew_"):
\t\t\tslots[n] = entry
\t\telif n.begins_with("cam_"):
\t\t\tcameras[n] = entry
\t\telif n.begins_with("spawn_"):
\t\t\tspawns[n] = entry
\tfor child: Node in current.get_children():
\t\t_scan_node(root, child, slots, cameras, spawns)
`;

  const dioramaControllerGd = `extends Node3D

@onready var mount: Node3D = $DioramaMount
@onready var prop_layer: Node3D = $PropLayer
@onready var cam_pivot: Node3D = $CameraPivot
@onready var cam: Camera3D = $CameraPivot/Camera3D

var _yaw_deg: float = 42.0
var _target_yaw_deg: float = 42.0
var _distance: float = 10.6
var _target_distance: float = 10.6
var _dragging: bool = false
var _shake_amp: float = 0.0
var _heat_pulse_t: float = 0.0
var _idle_t: float = 0.0
var _env_ref: WorldEnvironment = null
var _sun_ref: DirectionalLight3D = null
var _fill_ref: DirectionalLight3D = null
var _practical_light: OmniLight3D = null
var _particles: CPUParticles3D = null
var _rotor_node: Node3D = null
var _stage_anchor: Vector3 = Vector3(-1.5, 4.1, 2.2)

const PROP_PATHS: Dictionary[String, String] = {
\t"cash": "res://assets/models/props/prop_cash_pallet.glb",
\t"crate": "res://assets/models/props/prop_product_crate.glb",
\t"grow": "res://assets/models/props/prop_grow_rack.glb",
\t"weapon": "res://assets/models/props/prop_weapon_wall.glb",
\t"crew": "res://assets/models/props/prop_crew_pawn.glb",
\t"vehicle": "res://assets/models/props/prop_vehicle_van.glb",
}

func _ready() -> void:
\t_env_ref = get_parent().get_node_or_null("WorldEnvironment") as WorldEnvironment
\t_sun_ref = get_parent().get_node_or_null("SunLight") as DirectionalLight3D
\t_fill_ref = get_parent().get_node_or_null("FillLight") as DirectionalLight3D
\t_setup_practical_light()
\t_setup_ambient_particles()
\tEventBus.active_property_changed.connect(_on_state_changed)
\tEventBus.cash_changed.connect(func(_d: int, _c: int) -> void: sync_props())
\tEventBus.inventory_changed.connect(func(_u: int) -> void: sync_props())
\tEventBus.day_advanced.connect(func(_day: int, _s: Dictionary) -> void: sync_props())
\tEventBus.recruit_arrested.connect(func(_id: String, _cid: String, _days: int) -> void: trigger_shake(0.32))
\tEventBus.gang_war_tick_updated.connect(func(_s: Dictionary) -> void: trigger_shake(0.18))
\t_update_camera()
\tload_active_diorama()

func _setup_practical_light() -> void:
\t_practical_light = OmniLight3D.new()
\t_practical_light.name = "PracticalGlow"
\t_practical_light.position = Vector3(-1.4, 2.2, -1.6)
\t_practical_light.omni_range = 10.5
\t_practical_light.light_energy = 2.6
\t_practical_light.light_color = Color(1.0, 0.78, 0.44)
\t_practical_light.shadow_enabled = true
\tadd_child(_practical_light)

func _setup_ambient_particles() -> void:
\t_particles = CPUParticles3D.new()
\t_particles.name = "AmbientMotes"
\t_particles.amount = 28
\t_particles.lifetime = 5.5
\t_particles.preprocess = 2.0
\t_particles.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
\t_particles.emission_box_extents = Vector3(5.5, 3.0, 5.5)
\t_particles.position = Vector3(0.0, 2.6, 0.0)
\t_particles.direction = Vector3(0.2, 1.0, 0.1)
\t_particles.spread = 35.0
\t_particles.initial_velocity_min = 0.08
\t_particles.initial_velocity_max = 0.24
\t_particles.gravity = Vector3(0.0, 0.02, 0.0)
\tvar q: BoxMesh = BoxMesh.new()
\tq.size = Vector3(0.06, 0.06, 0.06)
\tvar mat: StandardMaterial3D = StandardMaterial3D.new()
\tmat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
\tmat.albedo_color = Color(1.0, 0.90, 0.68, 0.75)
\tmat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
\tq.material = mat
\t_particles.mesh = q
\tadd_child(_particles)

func trigger_shake(strength: float = 0.25) -> void:
\t_shake_amp = maxf(_shake_amp, strength)

func get_stage_screen_position() -> Vector2:
\tif cam == null:
\t\treturn Vector2(280, 140)
\treturn cam.unproject_position(_stage_anchor)

func _unhandled_input(event: InputEvent) -> void:
\tif event is InputEventMouseButton:
\t\tvar mb: InputEventMouseButton = event as InputEventMouseButton
\t\tif mb.button_index == MOUSE_BUTTON_RIGHT:
\t\t\t_dragging = mb.pressed
\t\telif mb.button_index == MOUSE_BUTTON_WHEEL_UP and mb.pressed:
\t\t\t_target_distance = clampf(_target_distance - 0.9, 6.2, 24.0)
\t\telif mb.button_index == MOUSE_BUTTON_WHEEL_DOWN and mb.pressed:
\t\t\t_target_distance = clampf(_target_distance + 0.9, 6.2, 24.0)
\telif event is InputEventMouseMotion and _dragging:
\t\t_target_yaw_deg -= (event as InputEventMouseMotion).relative.x * 0.42
\telif event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_R:
\t\t_target_yaw_deg = 42.0
\t\t_apply_tier_framing()

func _process(delta: float) -> void:
\t_idle_t += delta
\tif Input.is_key_pressed(KEY_Q):
\t\t_target_yaw_deg -= 62.0 * delta
\telif Input.is_key_pressed(KEY_E):
\t\t_target_yaw_deg += 62.0 * delta
\tvar sway: float = 0.0 if _dragging else sin(_idle_t * 0.42) * 2.4
\t_yaw_deg = lerpf(_yaw_deg, _target_yaw_deg + sway, clampf(delta * 5.0, 0.0, 1.0))
\t_distance = lerpf(_distance, _target_distance, clampf(delta * 5.5, 0.0, 1.0))
\t_update_camera()

\tif _rotor_node != null and is_instance_valid(_rotor_node):
\t\t_rotor_node.rotate_y(delta * 11.5)

\tfor child: Node in prop_layer.get_children():
\t\tif child is Node3D and child.has_meta("is_crew"):
\t\t\tvar n3d: Node3D = child as Node3D
\t\t\tvar base_y: float = float(n3d.get_meta("base_y", n3d.position.y))
\t\t\tvar base_yaw: float = float(n3d.get_meta("base_yaw", 0.0))
\t\t\tvar phase: float = float(n3d.get_meta("phase", 0.0))
\t\t\tn3d.position.y = base_y + sin(_idle_t * 2.3 + phase) * 0.045
\t\t\tn3d.rotation.y = base_yaw + sin(_idle_t * 0.9 + phase) * 0.16

\t_update_mood_lighting(delta)

func _update_mood_lighting(delta: float) -> void:
\tif _env_ref == null or _env_ref.environment == null:
\t\treturn
\tvar prop: PropertyData = SimulationManager.properties.get(SimulationManager.active_property_id, null)
\tvar country: CountryData = SimulationManager.countries.get(prop.country_id, null) if prop != null else null
\tvar heat: float = country.active_heat if country != null else 0.0
\tvar tier: int = prop.tier if prop != null else 1
\tvar flicker: float = 0.94 + 0.06 * sin(_idle_t * 5.2 + sin(_idle_t * 1.9))
\tif heat >= 60.0:
\t\t_heat_pulse_t += delta * 4.0
\t\tvar pulse: float = 0.5 + 0.5 * sin(_heat_pulse_t)
\t\t_env_ref.environment.ambient_light_color = Color(0.55 + pulse * 0.35, 0.36, 0.42)
\t\t_env_ref.environment.background_color = Color(0.16 + pulse * 0.06, 0.11, 0.14)
\t\tif _practical_light != null:
\t\t\t_practical_light.light_color = Color(1.0, 0.28, 0.26)
\t\t\t_practical_light.light_energy = 2.8 + pulse * 1.8
\telse:
\t\tmatch tier:
\t\t\t1:
\t\t\t\t_env_ref.environment.ambient_light_color = Color(0.52, 0.56, 0.68)
\t\t\t\t_env_ref.environment.background_color = Color(0.12, 0.14, 0.18)
\t\t\t\tif _practical_light != null:
\t\t\t\t\t_practical_light.position = Vector3(-1.8, 2.0, -3.0)
\t\t\t\t\t_practical_light.light_color = Color(1.0, 0.78, 0.40)
\t\t\t\t\t_practical_light.light_energy = 3.2 * flicker
\t\t\t2:
\t\t\t\t_env_ref.environment.ambient_light_color = Color(0.46, 0.66, 0.68)
\t\t\t\t_env_ref.environment.background_color = Color(0.10, 0.14, 0.18)
\t\t\t\tif _practical_light != null:
\t\t\t\t\t_practical_light.position = Vector3(-0.4, 3.0, -3.6)
\t\t\t\t\t_practical_light.light_color = Color(0.28, 0.90, 1.0)
\t\t\t\t\t_practical_light.light_energy = 3.0 * flicker
\t\t\t3:
\t\t\t\t_env_ref.environment.ambient_light_color = Color(0.62, 0.46, 0.78)
\t\t\t\t_env_ref.environment.background_color = Color(0.12, 0.10, 0.17)
\t\t\t\tif _practical_light != null:
\t\t\t\t\t_practical_light.position = Vector3(-2.4, 2.8, -1.6)
\t\t\t\t\t_practical_light.light_color = Color(0.78, 0.34, 1.0)
\t\t\t\t\t_practical_light.light_energy = 3.6 * flicker
\t\t\t4:
\t\t\t\t_env_ref.environment.ambient_light_color = Color(0.76, 0.64, 0.46)
\t\t\t\t_env_ref.environment.background_color = Color(0.13, 0.14, 0.17)
\t\t\t\tif _practical_light != null:
\t\t\t\t\t_practical_light.position = Vector3(1.2, 4.0, -3.5)
\t\t\t\t\t_practical_light.light_color = Color(1.0, 0.76, 0.42)
\t\t\t\t\t_practical_light.light_energy = 3.2
\t\t\t_:
\t\t\t\t_env_ref.environment.ambient_light_color = Color(0.84, 0.80, 0.68)
\t\t\t\t_env_ref.environment.background_color = Color(0.14, 0.18, 0.24)
\t\t\t\tif _practical_light != null:
\t\t\t\t\t_practical_light.position = Vector3(-3.0, 2.2, 0.4)
\t\t\t\t\t_practical_light.light_color = Color(0.32, 0.86, 1.0)
\t\t\t\t\t_practical_light.light_energy = 2.6

func _update_camera() -> void:
\tvar shake_x: float = 0.0
\tvar shake_y: float = 0.0
\tif _shake_amp > 0.005:
\t\tshake_x = sin(_idle_t * 58.0) * _shake_amp
\t\tshake_y = cos(_idle_t * 47.0) * _shake_amp
\t\t_shake_amp = maxf(0.0, _shake_amp - 0.018)
\tcam_pivot.rotation_degrees = Vector3(0.0, _yaw_deg, 0.0)
\tcam.position = Vector3(shake_x - 1.2, _distance * 0.58 + shake_y, _distance)
\tcam.look_at(Vector3(0.8, 1.2, 0.0), Vector3.UP)

func _apply_tier_framing() -> void:
\tvar prop: PropertyData = SimulationManager.properties.get(SimulationManager.active_property_id, null)
\tvar tier: int = prop.tier if prop != null else 1
\tmatch tier:
\t\t1:
\t\t\t_target_distance = 10.6
\t\t\t_stage_anchor = Vector3(-1.2, 4.1, -2.8)
\t\t2:
\t\t\t_target_distance = 12.2
\t\t\t_stage_anchor = Vector3(-0.6, 4.4, -3.2)
\t\t3:
\t\t\t_target_distance = 13.4
\t\t\t_stage_anchor = Vector3(-1.0, 4.6, -3.6)
\t\t4:
\t\t\t_target_distance = 15.2
\t\t\t_stage_anchor = Vector3(-1.0, 5.5, -4.4)
\t\t_:
\t\t\t_target_distance = 17.6
\t\t\t_stage_anchor = Vector3(-0.6, 7.6, -3.6)

func _on_state_changed(_property_id: String) -> void:
\tload_active_diorama()

func load_active_diorama() -> void:
\t_rotor_node = null
\tfor child: Node in mount.get_children():
\t\tchild.queue_free()
\tvar prop: PropertyData = SimulationManager.properties.get(SimulationManager.active_property_id, null)
\tif prop == null:
\t\treturn
\t_apply_tier_framing()
\tif not prop.diorama_scene_path.is_empty() and ResourceLoader.exists(prop.diorama_scene_path):
\t\tvar packed: PackedScene = load(prop.diorama_scene_path) as PackedScene
\t\tif packed != null:
\t\t\tvar inst: Node = packed.instantiate()
\t\t\tmount.add_child(inst)
\t\t\t_rotor_node = _find_node_containing(inst, "Heli_Rotor") as Node3D
\telse:
\t\t_build_fallback_diorama(prop)
\tcall_deferred("sync_props")

func _find_node_containing(node: Node, needle: String) -> Node:
\tif needle in node.name:
\t\treturn node
\tfor c: Node in node.get_children():
\t\tvar hit: Node = _find_node_containing(c, needle)
\t\tif hit != null:
\t\t\treturn hit
\treturn null

func _build_fallback_diorama(prop: PropertyData) -> void:
\tvar base: MeshInstance3D = MeshInstance3D.new()
\tvar box: BoxMesh = BoxMesh.new()
\tbox.size = Vector3(8.5, 0.4, 8.5)
\tbase.mesh = box
\tbase.position = Vector3(0.0, -0.2, 0.0)
\tvar mat: StandardMaterial3D = StandardMaterial3D.new()
\tmatch prop.tier:
\t\t1: mat.albedo_color = Color(0.24, 0.27, 0.34)
\t\t2: mat.albedo_color = Color(0.18, 0.38, 0.40)
\t\t3: mat.albedo_color = Color(0.32, 0.18, 0.20)
\t\t4: mat.albedo_color = Color(0.28, 0.30, 0.35)
\t\t_: mat.albedo_color = Color(0.38, 0.34, 0.24)
\tbase.material_override = mat
\tmount.add_child(base)
\tvar anchors: Dictionary = {
\t\t"slot_cash_pallet_01": Vector3(-1.8, 0.0, -1.2),
\t\t"slot_product_crate_01": Vector3(1.6, 0.0, -1.4),
\t\t"slot_grow_rack_01": Vector3(-2.0, 0.0, 1.8),
\t\t"slot_vehicle_01": Vector3(2.8, 0.0, 2.2),
\t\t"crew_idle_point_01": Vector3(0.4, 0.0, 1.4),
\t\t"crew_idle_point_02": Vector3(2.2, 0.0, 1.0),
\t}
\tfor slot_name: String in anchors.keys():
\t\tvar m: Marker3D = Marker3D.new()
\t\tm.name = slot_name
\t\tm.position = anchors[slot_name]
\t\tmount.add_child(m)

func sync_props() -> void:
\tfor child: Node in prop_layer.get_children():
\t\tchild.queue_free()
\tif mount.get_child_count() == 0:
\t\treturn
\tvar slots: Array[Node3D] = []
\t_collect_slot_nodes(mount, slots)
\tvar prop: PropertyData = SimulationManager.properties.get(SimulationManager.active_property_id, null)
\tvar stash_units: int = SimulationManager.get_total_stash_units()
\tvar crew_count: int = prop.assigned_recruit_ids.size() if prop != null else 0
\tvar crew_placed: int = 0
\tfor slot: Node3D in slots:
\t\tvar sname: String = slot.name
\t\tif sname.begins_with("slot_cash_pallet") and SimulationManager.cash_dirty > 0:
\t\t\tvar node: Node3D = _instantiate_prop("cash", Color(0.20, 0.62, 0.30), Vector3(1.0, 0.6, 0.9))
\t\t\tvar scale_y: float = clampf(0.48 + float(SimulationManager.cash_dirty) / 9000.0, 0.48, 2.2)
\t\t\tnode.scale = Vector3(1.0, scale_y, 1.0)
\t\t\tnode.global_position = slot.global_position
\t\t\tprop_layer.add_child(node)
\t\telif sname.begins_with("slot_product_crate") and stash_units > 0:
\t\t\tvar node: Node3D = _instantiate_prop("crate", Color(0.76, 0.52, 0.18), Vector3(0.85, 0.72, 0.85))
\t\t\tvar scale_c: float = clampf(0.68 + float(stash_units) / 90.0, 0.68, 1.65)
\t\t\tnode.scale = Vector3(scale_c, scale_c, scale_c)
\t\t\tnode.global_position = slot.global_position
\t\t\tprop_layer.add_child(node)
\t\telif sname.begins_with("slot_grow_rack") and prop != null and prop.production_rate_per_day > 0.0:
\t\t\tvar node: Node3D = _instantiate_prop("grow", Color(0.68, 0.28, 0.96), Vector3(1.6, 1.8, 0.8))
\t\t\tnode.global_position = slot.global_position
\t\t\tprop_layer.add_child(node)
\t\telif sname.begins_with("slot_weapon_wall"):
\t\t\tvar node: Node3D = _instantiate_prop("weapon", Color(0.32, 0.36, 0.42), Vector3(1.6, 1.0, 0.15))
\t\t\tnode.global_position = slot.global_position
\t\t\tprop_layer.add_child(node)
\t\telif sname.begins_with("slot_vehicle"):
\t\t\tvar node: Node3D = _instantiate_prop("vehicle", Color(0.52, 0.56, 0.62), Vector3(1.7, 1.3, 3.4))
\t\t\tnode.global_position = slot.global_position
\t\t\tprop_layer.add_child(node)
\t\telif sname.begins_with("crew_idle_point") and crew_placed < crew_count:
\t\t\tvar node: Node3D = _instantiate_prop("crew", Color(0.85, 0.26, 0.22), Vector3(0.45, 1.45, 0.45))
\t\t\tnode.global_position = slot.global_position
\t\t\tprop_layer.add_child(node)
\t\t\tvar look_yaw: float = -0.35 + float(crew_placed) * 0.45
\t\t\tnode.rotation.y = look_yaw
\t\t\tnode.set_meta("is_crew", true)
\t\t\tnode.set_meta("base_y", node.position.y)
\t\t\tnode.set_meta("base_yaw", look_yaw)
\t\t\tnode.set_meta("phase", float(crew_placed) * 1.7)
\t\t\tcrew_placed += 1

func _instantiate_prop(kind: String, fallback_color: Color, fallback_size: Vector3) -> Node3D:
\tvar path: String = PROP_PATHS.get(kind, "")
\tif not path.is_empty() and ResourceLoader.exists(path):
\t\tvar packed: PackedScene = load(path) as PackedScene
\t\tif packed != null:
\t\t\treturn packed.instantiate() as Node3D
\tvar mesh_node: MeshInstance3D = MeshInstance3D.new()
\tvar box: BoxMesh = BoxMesh.new()
\tbox.size = fallback_size
\tmesh_node.mesh = box
\tvar mat: StandardMaterial3D = StandardMaterial3D.new()
\tmat.albedo_color = fallback_color
\tmesh_node.material_override = mat
\treturn mesh_node

func _collect_slot_nodes(node: Node, out_slots: Array[Node3D]) -> void:
\tif node is Node3D and (node.name.begins_with("slot_") or node.name.begins_with("crew_idle_point")):
\t\tout_slots.append(node as Node3D)
\tfor child: Node in node.get_children():
\t\t_collect_slot_nodes(child, out_slots)
`;

  return {
    'scripts/pipeline/diorama_post_import.gd': postImportGd,
    'scripts/diorama/diorama_controller.gd': dioramaControllerGd,
  };
}

export function buildSyndicateMainSceneAndUi(cfg: SyndicateSeedConfig): Record<string, string> {
  const mainControllerGd = `extends Control

@onready var stats_label: Label = $TopBar/HBox/BrandVBox/StatsLabel
@onready var dirty_value: Label = $TopBar/HBox/DirtyCard/VBox/ValueLabel
@onready var clean_value: Label = $TopBar/HBox/CleanCard/VBox/ValueLabel
@onready var heat_label: Label = $TopBar/HBox/HeatCard/VBox/HeatLabel
@onready var heat_bars: HBoxContainer = $TopBar/HBox/HeatCard/VBox/HeatBars
@onready var log_output: RichTextLabel = $BottomLog/VBox/LogText
@onready var ticker_label: Label = $BottomLog/VBox/Header/TickerLabel
@onready var toggle_log_btn: Button = $BottomLog/VBox/Header/ToggleLogBtn
@onready var bottom_log: PanelContainer = $BottomLog
@onready var right_panel: PanelContainer = $RightPanel
@onready var tabs: TabContainer = $RightPanel/Margin/VBox/Tabs
@onready var prop_list: VBoxContainer = $RightPanel/Margin/VBox/Tabs/Empire/List
@onready var crew_list: VBoxContainer = $RightPanel/Margin/VBox/Tabs/Crew/List
@onready var smuggle_routes: VBoxContainer = $RightPanel/Margin/VBox/Tabs/Smuggle/VBox/RoutesList
@onready var smuggle_status: Label = $RightPanel/Margin/VBox/Tabs/Smuggle/VBox/StatusLabel
@onready var rival_list: VBoxContainer = $RightPanel/Margin/VBox/Tabs/TurfWar/RivalList
@onready var war_status: Label = $RightPanel/Margin/VBox/Tabs/TurfWar/StatusLabel
@onready var right_vbox: VBoxContainer = $RightPanel/Margin/VBox
@onready var crew_portrait_bar: HBoxContainer = $CrewPortraitBar
@onready var stage_callout: PanelContainer = $StageCallout
@onready var stage_callout_label: Label = $StageCallout/Label
@onready var toast_banner: PanelContainer = $ToastBanner
@onready var toast_label: Label = $ToastBanner/Label
@onready var diorama_world: Node3D = get_parent().get_parent().get_node_or_null("DioramaWorld") as Node3D

const DebugMenuScript = preload("res://scripts/ui/debug_menu.gd")
const SfxPlayerScript = preload("res://scripts/audio/sfx_player.gd")

var _selected_rival_id: String = ""
var _debug_menu: PanelContainer = null
var _endgame_box: PanelContainer = null
var _choice_box: PanelContainer = null
var _endgame_dismissed: bool = false
var _sfx: Node = null
var _last_outcome_sfx: String = ""
var _log_expanded: bool = false
var _toast_timer: float = 0.0
var _portrait_cache: Dictionary[String, Texture2D] = {}

func _ready() -> void:
\t_apply_hud_theme()
\t_configure_scroll_containers()
\t_sfx = SfxPlayerScript.new()
\t_sfx.name = "SfxPlayer"
\tadd_child(_sfx)
\tEventBus.incident_logged.connect(_on_incident_logged)
\tEventBus.day_advanced.connect(func(d: int, _s: Dictionary) -> void:
\t\tif _sfx != null: _sfx.call("play_click")
\t\t_show_toast("DAY %d STARTED · CHECK STASH & HEAT" % d, Color(0.98, 0.78, 0.28))
\t\t_refresh_all())
\tEventBus.cash_changed.connect(func(_d: int, _c: int) -> void: _refresh_all())
\tEventBus.reputation_changed.connect(func(_r: int) -> void: _refresh_all())
\tEventBus.active_property_changed.connect(func(_pid: String) -> void: _refresh_all())
\tEventBus.recruit_status_changed.connect(func(_id: String, _st: int) -> void: _refresh_all())
\tEventBus.recruit_leveled_up.connect(func(id: String, lvl: int, _sp: int) -> void:
\t\tif _sfx != null: _sfx.call("play_cash")
\t\tvar nm: String = id
\t\tif SimulationManager.recruits.has(id):
\t\t\tnm = SimulationManager.recruits[id].display_name
\t\t_show_toast("CREW LEVEL UP: %s -> LV.%d" % [nm.to_upper(), lvl], Color(0.32, 0.90, 0.56)))
\tEventBus.recruit_arrested.connect(func(id: String, _cid: String, _d: int) -> void:
\t\tif _sfx != null: _sfx.call("play_alert")
\t\tvar nm: String = id
\t\tif SimulationManager.recruits.has(id):
\t\t\tnm = SimulationManager.recruits[id].display_name
\t\t_show_toast("ARRESTED: %s IS IN HOLDING!" % nm.to_upper(), Color(0.98, 0.36, 0.36)))
\tEventBus.smuggling_mission_resolved.connect(func(res: Dictionary) -> void:
\t\tvar nm: String = str(res.get("outcome_name", ""))
\t\tvar earned: int = int(res.get("net_dirty_earned", 0))
\t\tif nm == "CRITICAL_SUCCESS" or nm == "SUCCESS":
\t\t\tif _sfx != null: _sfx.call("play_cash")
\t\t\t_show_toast("MISSION SUCCESS: %s (+$%d)" % [nm.replace("_", " "), earned], Color(0.32, 0.92, 0.55))
\t\telse:
\t\t\tif _sfx != null: _sfx.call("play_alert")
\t\t\t_show_toast("MISSION %s!" % nm.replace("_", " "), Color(0.98, 0.52, 0.32)))
\tEventBus.gang_war_tick_updated.connect(func(_s: Dictionary) -> void: _refresh_war())
\tEventBus.gang_war_finished.connect(func(res: Dictionary) -> void:
\t\tvar won: bool = str(res.get("outcome", "")) == "VICTORY"
\t\tif _sfx != null:
\t\t\tif won: _sfx.call("play_victory")
\t\t\telse: _sfx.call("play_alert")
\t\t_show_toast("TURF WAR VICTORY!" if won else "TURF WAR LOST", Color(0.34, 0.92, 0.58) if won else Color(0.98, 0.38, 0.38))
\t\t_refresh_all())
\t_endgame_box = PanelContainer.new()
\t_endgame_box.visible = false
\tright_vbox.add_child(_endgame_box)
\tright_vbox.move_child(_endgame_box, 0)
\t_choice_box = PanelContainer.new()
\t_choice_box.visible = false
\tright_vbox.add_child(_choice_box)
\tright_vbox.move_child(_choice_box, 1)
\t_debug_menu = DebugMenuScript.new()
\t_debug_menu.name = "DebugMenu"
\t_debug_menu.visible = false
\tadd_child(_debug_menu)
\tif _debug_menu.has_signal("state_changed"):
\t\t_debug_menu.connect("state_changed", _refresh_all)
\tif SaveManager.has_save_file():
\t\tSaveManager.auto_load_on_start()
\t_refresh_all()

func _process(delta: float) -> void:
\tif _toast_timer > 0.0:
\t\t_toast_timer -= delta
\t\tif _toast_timer <= 0.0 and toast_banner != null:
\t\t\ttoast_banner.visible = false
\tif stage_callout != null and diorama_world != null and diorama_world.has_method("get_stage_screen_position"):
\t\tvar raw_pos: Vector2 = diorama_world.call("get_stage_screen_position") as Vector2
\t\tvar vp_size: Vector2 = get_viewport_rect().size
\t\tvar max_x: float = vp_size.x - (right_panel.size.x + 170.0 if right_panel.visible else 210.0)
\t\tvar clamped_x: float = clampf(raw_pos.x - 105.0, 16.0, maxf(16.0, max_x))
\t\tvar clamped_y: float = clampf(raw_pos.y - 38.0, 76.0, maxf(76.0, vp_size.y - 250.0))
\t\tstage_callout.position = stage_callout.position.lerp(Vector2(clamped_x, clamped_y), clampf(delta * 8.0, 0.0, 1.0))

func _make_stylebox(bg: Color, border: Color, border_w: int = 1, radius: int = 6, pad_h: int = 10, pad_v: int = 6) -> StyleBoxFlat:
\tvar sb: StyleBoxFlat = StyleBoxFlat.new()
\tsb.bg_color = bg
\tsb.border_color = border
\tsb.set_border_width_all(border_w)
\tsb.set_corner_radius_all(radius)
\tsb.content_margin_left = pad_h
\tsb.content_margin_right = pad_h
\tsb.content_margin_top = pad_v
\tsb.content_margin_bottom = pad_v
\treturn sb

func _apply_hud_theme() -> void:
\tvar top_bar: PanelContainer = get_node_or_null("TopBar") as PanelContainer
\tif top_bar != null:
\t\ttop_bar.add_theme_stylebox_override("panel", _make_stylebox(Color(0.085, 0.105, 0.145, 0.94), Color(0.24, 0.30, 0.39, 0.9), 1, 0, 10, 6))
\tvar dirty_card: PanelContainer = get_node_or_null("TopBar/HBox/DirtyCard") as PanelContainer
\tif dirty_card != null:
\t\tdirty_card.add_theme_stylebox_override("panel", _make_stylebox(Color(0.08, 0.16, 0.13, 0.94), Color(0.20, 0.56, 0.38, 0.85), 1, 6, 10, 4))
\tvar clean_card: PanelContainer = get_node_or_null("TopBar/HBox/CleanCard") as PanelContainer
\tif clean_card != null:
\t\tclean_card.add_theme_stylebox_override("panel", _make_stylebox(Color(0.16, 0.14, 0.08, 0.94), Color(0.72, 0.56, 0.22, 0.85), 1, 6, 10, 4))
\tvar heat_card: PanelContainer = get_node_or_null("TopBar/HBox/HeatCard") as PanelContainer
\tif heat_card != null:
\t\theat_card.add_theme_stylebox_override("panel", _make_stylebox(Color(0.16, 0.09, 0.10, 0.94), Color(0.68, 0.26, 0.24, 0.85), 1, 6, 10, 4))
\tif right_panel != null:
\t\tright_panel.add_theme_stylebox_override("panel", _make_stylebox(Color(0.085, 0.105, 0.145, 0.93), Color(0.26, 0.33, 0.44, 0.9), 1, 8, 6, 6))
\tif bottom_log != null:
\t\tbottom_log.add_theme_stylebox_override("panel", _make_stylebox(Color(0.075, 0.092, 0.125, 0.94), Color(0.24, 0.31, 0.40, 0.9), 1, 0, 12, 6))
\tif stage_callout != null:
\t\tstage_callout.add_theme_stylebox_override("panel", _make_stylebox(Color(0.09, 0.12, 0.17, 0.90), Color(0.95, 0.78, 0.34, 0.92), 1, 5, 10, 5))
\tif toast_banner != null:
\t\ttoast_banner.add_theme_stylebox_override("panel", _make_stylebox(Color(0.09, 0.13, 0.18, 0.95), Color(0.32, 0.90, 0.56, 0.95), 2, 6, 14, 7))
\tvar next_btn: Button = get_node_or_null("TopBar/HBox/NextDayBtn") as Button
\tif next_btn != null:
\t\tnext_btn.add_theme_stylebox_override("normal", _make_stylebox(Color(0.84, 0.56, 0.10, 1.0), Color(1.0, 0.80, 0.34, 1.0), 1, 6, 12, 5))
\t\tnext_btn.add_theme_stylebox_override("hover", _make_stylebox(Color(0.96, 0.66, 0.14, 1.0), Color(1.0, 0.88, 0.50, 1.0), 1, 6, 12, 5))
\t\tnext_btn.add_theme_color_override("font_color", Color(0.08, 0.06, 0.03))
\tfor nav_name: String in ["PropertiesBtn", "RecruitsBtn", "RoutesBtn", "TurfWarsBtn"]:
\t\tvar nb: Button = get_node_or_null("TopBar/HBox/NavHBox/" + nav_name) as Button
\t\tif nb != null:
\t\t\tnb.add_theme_stylebox_override("normal", _make_stylebox(Color(0.14, 0.18, 0.25, 0.96), Color(0.32, 0.40, 0.52, 0.9), 1, 5, 9, 4))
\t\t\tnb.add_theme_stylebox_override("hover", _make_stylebox(Color(0.22, 0.29, 0.40, 1.0), Color(0.94, 0.76, 0.32, 0.95), 1, 5, 9, 4))
\t\t\tnb.add_theme_font_size_override("font_size", 11)

func _configure_scroll_containers() -> void:
\tif tabs == null:
\t\treturn
\tfor tab_child: Node in tabs.get_children():
\t\tif tab_child is ScrollContainer:
\t\t\tvar sc: ScrollContainer = tab_child as ScrollContainer
\t\t\tsc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
\t\t\tsc.follow_focus = true

func _show_toast(msg: String, accent: Color) -> void:
\tif toast_banner == null or toast_label == null:
\t\treturn
\ttoast_label.text = msg
\ttoast_label.add_theme_color_override("font_color", accent)
\ttoast_banner.add_theme_stylebox_override("panel", _make_stylebox(Color(0.08, 0.11, 0.16, 0.96), accent, 2, 6, 14, 7))
\ttoast_banner.visible = true
\t_toast_timer = 3.2

func _make_compact_btn(label_text: String, tip: String = "") -> Button:
\tvar btn: Button = Button.new()
\tbtn.text = label_text
\tbtn.tooltip_text = tip
\tbtn.clip_text = true
\tbtn.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
\tbtn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
\tbtn.add_theme_font_size_override("font_size", 12)
\tbtn.custom_minimum_size = Vector2(0, 28)
\tbtn.add_theme_stylebox_override("normal", _make_stylebox(Color(0.14, 0.18, 0.25, 0.95), Color(0.28, 0.36, 0.48, 0.85), 1, 5, 8, 4))
\tbtn.add_theme_stylebox_override("hover", _make_stylebox(Color(0.20, 0.26, 0.36, 1.0), Color(0.92, 0.72, 0.28, 0.95), 1, 5, 8, 4))
\tbtn.add_theme_stylebox_override("disabled", _make_stylebox(Color(0.10, 0.12, 0.16, 0.65), Color(0.20, 0.24, 0.30, 0.55), 1, 5, 8, 4))
\treturn btn

func _unhandled_input(event: InputEvent) -> void:
\tif event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_F12:
\t\t_on_debug_toggle_pressed()
\t\tget_viewport().set_input_as_handled()

func _on_debug_toggle_pressed() -> void:
\tif _debug_menu == null: return
\t_debug_menu.visible = not _debug_menu.visible
\tif _debug_menu.visible and _debug_menu.has_method("refresh"):
\t\t_debug_menu.call("refresh")

func _on_nav_tab_pressed(tab_idx: int) -> void:
\tif right_panel == null or tabs == null:
\t\treturn
\tif right_panel.visible and tabs.current_tab == tab_idx:
\t\tright_panel.visible = false
\telse:
\t\tright_panel.visible = true
\t\ttabs.current_tab = tab_idx

func _on_toggle_panel_pressed() -> void:
\tif right_panel != null:
\t\tright_panel.visible = not right_panel.visible

func _on_toggle_log_pressed() -> void:
\t_log_expanded = not _log_expanded
\tif bottom_log != null:
\t\tbottom_log.offset_top = -210.0 if _log_expanded else -106.0
\tif toggle_log_btn != null:
\t\ttoggle_log_btn.text = "Compact Log" if _log_expanded else "Expand Log"

func _on_next_day_pressed() -> void:
\tSimulationManager.advance_day()

func _on_save_pressed() -> void:
\tSaveManager.save_game()
\t_show_toast("GAME SAVED", Color(0.35, 0.85, 0.98))

func _on_clear_log_pressed() -> void:
\tif log_output != null:
\t\tlog_output.clear()
\tif ticker_label != null:
\t\tticker_label.text = "Feed cleared."

func _on_sfx_toggle_pressed() -> void:
\tif _sfx == null: return
\tvar now_muted: bool = bool(_sfx.call("toggle_mute"))
\tvar btn: Button = get_node_or_null("TopBar/HBox/SfxBtn") as Button
\tif btn != null:
\t\tbtn.text = "SFX: OFF" if now_muted else "SFX: ON"
\tif not now_muted:
\t\t_sfx.call("play_click")

func _on_load_pressed() -> void:
\tSaveManager.load_game()
\t_show_toast("GAME LOADED", Color(0.35, 0.85, 0.98))
\t_refresh_all()

func _on_run_local_smuggle_pressed() -> void:
\t_run_boss_corridor("local_street")

func _run_boss_corridor(country_id: String) -> void:
\tif SimulationManager.inventory_batches.is_empty():
\t\tsmuggle_status.text = "No product batch in stash."
\t\treturn
\tvar batch: BatchData = SimulationManager.inventory_batches[0]
\tvar take_qty: int = mini(6, batch.quantity)
\tvar cargo: BatchData = batch.split_amount(take_qty, "cargo_%d" % SimulationManager.current_day)
\tvar res: Dictionary = SimulationManager.queue_smuggling_run("", country_id, cargo, true, true)
\tif bool(res.get("ok", false)):
\t\tsmuggle_status.text = "Boss Run (%s) -> %s (+$%d dirty)" % [country_id, str(res["outcome_name"]), int(res["net_dirty_earned"])]
\telse:
\t\tsmuggle_status.text = str(res.get("error", "Run failed."))
\t_refresh_all()

func _on_start_war_pressed() -> void:
\tvar squad: Array[String] = []
\tfor r: RecruitData in SimulationManager.recruits.values():
\t\tif r.status == RecruitData.Status.ACTIVE:
\t\t\tsquad.append(r.id)
\tvar rival: RivalData = null
\tif not _selected_rival_id.is_empty() and SimulationManager.rivals.has(_selected_rival_id):
\t\trival = SimulationManager.rivals[_selected_rival_id]
\telif not SimulationManager.rivals.is_empty():
\t\trival = SimulationManager.rivals.values()[0]
\tvar district: String = rival.district_id if rival != null else "local_street"
\tvar boss: String = rival.boss_name if rival != null else "Viper Syndicate"
\tvar pwr: float = rival.base_power if rival != null else 28.0
\tvar arm: float = rival.base_armor if rival != null else 10.0
\tvar hp: float = rival.base_hp if rival != null else 110.0
\tvar res: Dictionary = SimulationManager.start_gang_war(district, boss, squad, pwr, arm, hp, 3500)
\tif res.has("error"):
\t\twar_status.text = str(res["error"])
\t_refresh_war()

func _on_war_tick_pressed() -> void:
\tSimulationManager.advance_gang_war_tick()
\t_refresh_war()

func _on_tactical_bribe_pressed() -> void:
\tSimulationManager.trigger_tactical_call(SimulationManager.TacticalCall.BRIBED_COP_INTERVENTION)
\t_refresh_war()

func _on_tactical_flank_pressed() -> void:
\tSimulationManager.trigger_tactical_call(SimulationManager.TacticalCall.FLANK_AMBUSH)
\t_refresh_war()

func _on_tactical_retreat_pressed() -> void:
\tSimulationManager.trigger_tactical_call(SimulationManager.TacticalCall.SMOKE_AND_RETREAT)
\t_refresh_war()

func _format_cash(amount: int) -> String:
\tvar s: String = str(abs(amount))
\tvar out: String = ""
\tvar count: int = 0
\tfor i: int in range(s.length() - 1, -1, -1):
\t\tif count > 0 and count % 3 == 0:
\t\t\tout = "," + out
\t\tout = s[i] + out
\t\tcount += 1
\treturn ("-$" if amount < 0 else "$") + out

func _refresh_heat_gauge() -> void:
\tif heat_bars == null:
\t\treturn
\tfor ch: Node in heat_bars.get_children():
\t\tch.queue_free()
\tvar max_heat: float = 0.0
\tfor country: CountryData in SimulationManager.countries.values():
\t\tmax_heat = maxf(max_heat, country.active_heat)
\tvar filled: int = int(clampf(ceil(max_heat / 12.5), 0.0, 8.0))
\tif heat_label != null:
\t\theat_label.text = "HEAT LEVEL · %.0f%%" % max_heat
\tfor i: int in range(8):
\t\tvar seg: ColorRect = ColorRect.new()
\t\tseg.custom_minimum_size = Vector2(10, 12)
\t\tif i < filled:
\t\t\tseg.color = Color(0.95, 0.25, 0.22) if i >= 5 else (Color(0.98, 0.54, 0.18) if i >= 3 else Color(0.96, 0.78, 0.22))
\t\telse:
\t\t\tseg.color = Color(0.22, 0.16, 0.18, 0.75)
\t\theat_bars.add_child(seg)

func _refresh_stage_callout() -> void:
\tif stage_callout_label == null:
\t\treturn
\tvar prop: PropertyData = SimulationManager.properties.get(SimulationManager.active_property_id, null)
\tif prop != null:
\t\tstage_callout_label.text = "STAGE %d: %s" % [prop.tier, prop.display_name.to_upper()]
\telse:
\t\tstage_callout_label.text = "STAGE 1: FRIEND'S COUCH"

func _build_portrait_texture(r: RecruitData) -> Texture2D:
\tvar key: String = "%s_%s" % [r.id, r.get_tone_tag_string()]
\tif _portrait_cache.has(key):
\t\treturn _portrait_cache[key]
\tvar h: int = abs(key.hash())
\tvar skins: Array[String] = ["#f1c29b", "#d9a074", "#b5784f", "#8a5636", "#f0d0b8"]
\tvar hairs: Array[String] = ["#1e1b18", "#3b2416", "#5c3820", "#111827", "#4b5563"]
\tvar jackets: Array[String] = ["#1f2937", "#312e81", "#3f2e21", "#14532d", "#4c1d3d"]
\tvar accents: Array[String] = ["#38bdf8", "#f472b6", "#facc15", "#34d399", "#fb923c"]
\tvar skin: String = skins[h % skins.size()]
\tvar hair: String = hairs[(h / 5) % hairs.size()]
\tvar jacket: String = jackets[(h / 25) % jackets.size()]
\tvar accent: String = accents[h % accents.size()]
\tvar has_shades: bool = (h % 2 == 0)
\tvar eyes_svg: String = "<rect x='20' y='24' width='10' height='5' rx='1' fill='#090b10'/><rect x='34' y='24' width='10' height='5' rx='1' fill='#090b10'/><line x1='30' y1='26' x2='34' y2='26' stroke='#94a3b8' stroke-width='2'/>" if has_shades else "<circle cx='26' cy='27' r='2.2' fill='#111827'/><circle cx='38' cy='27' r='2.2' fill='#111827'/>"
\tvar svg: String = "<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64' viewBox='0 0 64 64'>" + "<rect width='64' height='64' rx='6' fill='#1e293b'/>" + "<circle cx='32' cy='22' r='24' fill='" + accent + "' fill-opacity='0.18'/>" + "<path d='M8 64 C10 46 54 46 56 64 Z' fill='" + jacket + "'/>" + "<polygon points='26,47 38,47 34,64 30,64' fill='#e2e8f0'/>" + "<polygon points='31,47 33,47 34,60 32,63 30,60' fill='" + accent + "'/>" + "<rect x='27' y='38' width='10' height='10' rx='3' fill='" + skin + "'/>" + "<circle cx='32' cy='26' r='14' fill='" + skin + "'/>" + "<path d='M18 24 C18 11 46 11 46 24 C42 18 22 18 18 24 Z' fill='" + hair + "'/>" + eyes_svg + "<path d='M27 34 Q32 37 37 34' stroke='#7c4a31' stroke-width='1.8' fill='none'/>" + "</svg>"
\tvar img: Image = Image.new()
\tif img.load_svg_from_string(svg) == OK:
\t\tvar tex: ImageTexture = ImageTexture.create_from_image(img)
\t\t_portrait_cache[key] = tex
\t\treturn tex
\treturn null

func _tone_color(tone: String) -> Color:
\tmatch tone:
\t\t"unhinged": return Color(0.95, 0.44, 0.72)
\t\t"professional": return Color(0.26, 0.74, 0.96)
\t\t"absurd": return Color(0.98, 0.80, 0.22)
\t\t"paranoid": return Color(0.98, 0.56, 0.24)
\t\t_: return Color(0.72, 0.78, 0.88)

func _make_stat_mini_bar(label_txt: String, value: int, fill_color: Color) -> HBoxContainer:
\tvar row: HBoxContainer = HBoxContainer.new()
\trow.add_theme_constant_override("separation", 4)
\tvar lbl: Label = Label.new()
\tlbl.text = label_txt
\tlbl.custom_minimum_size = Vector2(26, 0)
\tlbl.add_theme_font_size_override("font_size", 9)
\tlbl.add_theme_color_override("font_color", Color(0.74, 0.80, 0.88))
\trow.add_child(lbl)
\tvar bar: ProgressBar = ProgressBar.new()
\tbar.min_value = 0
\tbar.max_value = 10
\tbar.value = clampf(float(value), 0.0, 10.0)
\tbar.show_percentage = false
\tbar.custom_minimum_size = Vector2(56, 6)
\tbar.size_flags_vertical = Control.SIZE_SHRINK_CENTER
\tbar.add_theme_stylebox_override("background", _make_stylebox(Color(0.14, 0.17, 0.22, 0.9), Color(0.22, 0.26, 0.34, 0.4), 0, 2, 0, 0))
\tbar.add_theme_stylebox_override("fill", _make_stylebox(fill_color, fill_color, 0, 2, 0, 0))
\trow.add_child(bar)
\treturn row

func _refresh_crew_portraits() -> void:
\tif crew_portrait_bar == null:
\t\treturn
\tfor ch: Node in crew_portrait_bar.get_children():
\t\tch.queue_free()
\tvar shown: int = 0
\tfor r: RecruitData in SimulationManager.recruits.values():
\t\tif shown >= 4:
\t\t\tbreak
\t\tshown += 1
\t\tvar card: PanelContainer = PanelContainer.new()
\t\tvar border_col: Color = Color(0.95, 0.30, 0.28) if r.status == RecruitData.Status.HOLDING_CELL else _tone_color(r.get_tone_tag_string())
\t\tcard.add_theme_stylebox_override("panel", _make_stylebox(Color(0.085, 0.11, 0.155, 0.93), border_col, 2, 7, 7, 6))
\t\tcard.tooltip_text = "%s [%s] · %s · Wage $%d/day" % [r.display_name, r.get_tone_tag_string(), r.get_status_label(), r.daily_wage]
\t\tvar hbox: HBoxContainer = HBoxContainer.new()
\t\thbox.add_theme_constant_override("separation", 7)
\t\tvar tex: Texture2D = _build_portrait_texture(r)
\t\tif tex != null:
\t\t\tvar tr: TextureRect = TextureRect.new()
\t\t\ttr.texture = tex
\t\t\ttr.custom_minimum_size = Vector2(54, 54)
\t\t\ttr.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
\t\t\ttr.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
\t\t\thbox.add_child(tr)
\t\tvar stats_v: VBoxContainer = VBoxContainer.new()
\t\tstats_v.add_theme_constant_override("separation", 2)
\t\tvar hdr: HBoxContainer = HBoxContainer.new()
\t\tvar nm: Label = Label.new()
\t\tnm.text = r.display_name.split(" ")[0]
\t\tnm.add_theme_font_size_override("font_size", 11)
\t\tnm.add_theme_color_override("font_color", Color(0.96, 0.97, 0.99))
\t\tnm.size_flags_horizontal = Control.SIZE_EXPAND_FILL
\t\thdr.add_child(nm)
\t\tvar lv: Label = Label.new()
\t\tlv.text = "L%d" % r.level
\t\tlv.add_theme_font_size_override("font_size", 10)
\t\tlv.add_theme_color_override("font_color", Color(0.98, 0.82, 0.34))
\t\thdr.add_child(lv)
\t\tstats_v.add_child(hdr)
\t\tstats_v.add_child(_make_stat_mini_bar("MUS", r.muscle, Color(0.96, 0.42, 0.36)))
\t\tstats_v.add_child(_make_stat_mini_bar("STL", r.stealth, Color(0.32, 0.78, 0.98)))
\t\tstats_v.add_child(_make_stat_mini_bar("NEG", r.negotiation, Color(0.98, 0.78, 0.28)))
\t\tstats_v.add_child(_make_stat_mini_bar("LOY", r.loyalty, Color(0.34, 0.90, 0.56)))
\t\thbox.add_child(stats_v)
\t\tcard.add_child(hbox)
\t\tcrew_portrait_bar.add_child(card)

func _refresh_all() -> void:
\tif dirty_value != null:
\t\tdirty_value.text = _format_cash(SimulationManager.cash_dirty)
\tif clean_value != null:
\t\tclean_value.text = _format_cash(SimulationManager.cash_clean)
\tvar evt_str: String = "" if SimulationManager.active_event == null else "  ·  EVT: %s" % SimulationManager.active_event.title
\tvar end_str: String = "" if SimulationManager.empire_outcome.is_empty() else "  ·  [%s!]" % SimulationManager.empire_outcome
\tstats_label.text = "DAY %d · REP %d · STASH %d/%d · LV.%d (SP %d) · Q%d%s%s" % [
\t\tSimulationManager.current_day,
\t\tSimulationManager.reputation,
\t\tSimulationManager.get_total_stash_units(),
\t\tSimulationManager.get_total_stash_capacity(),
\t\tSimulationManager.boss_level,
\t\tSimulationManager.boss_skill_points,
\t\tSimulationManager.quest_step,
\t\tevt_str,
\t\tend_str,
\t]
\t_refresh_heat_gauge()
\t_refresh_stage_callout()
\t_refresh_crew_portraits()
\t_refresh_endgame_banner()
\t_refresh_choice_banner()
\t_refresh_properties()
\t_refresh_crew()
\t_refresh_smuggle()
\t_refresh_war()

func _refresh_endgame_banner() -> void:
\tif _endgame_box == null:
\t\treturn
\tfor ch: Node in _endgame_box.get_children():
\t\tch.queue_free()
\tif SimulationManager.empire_outcome.is_empty():
\t\t_endgame_dismissed = false
\t\t_last_outcome_sfx = ""
\t\t_endgame_box.visible = false
\t\treturn
\tif _last_outcome_sfx != SimulationManager.empire_outcome:
\t\t_last_outcome_sfx = SimulationManager.empire_outcome
\t\tif _sfx != null:
\t\t\t_sfx.call("play_victory" if SimulationManager.empire_outcome == "VICTORY" else "play_busted")
\tvar is_victory: bool = SimulationManager.empire_outcome == "VICTORY"
\tif is_victory and _endgame_dismissed:
\t\t_endgame_box.visible = false
\t\treturn
\t_endgame_box.visible = true
\t_endgame_box.add_theme_stylebox_override("panel", _make_stylebox(Color(0.10, 0.24, 0.16, 0.96) if is_victory else Color(0.28, 0.10, 0.12, 0.96), Color(0.32, 0.85, 0.48) if is_victory else Color(0.95, 0.35, 0.35), 2, 6, 8, 8))
\tvar v: VBoxContainer = VBoxContainer.new()
\tvar title: Label = Label.new()
\ttitle.text = "KINGPIN VICTORY!" if is_victory else "EMPIRE BUSTED!"
\ttitle.add_theme_color_override("font_color", Color(0.75, 1.0, 0.82) if is_victory else Color(1.0, 0.72, 0.72))
\tv.add_child(title)
\tvar body: Label = Label.new()
\tbody.text = "You rose from Friend's Couch to Fortified Hillside Mansion." if is_victory else "Max police heat and under $200 left. Restart or load a snapshot."
\tbody.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
\tv.add_child(body)
\tvar row: HBoxContainer = HBoxContainer.new()
\tvar restart_btn: Button = _make_compact_btn("Start New Empire", "Clear the active run and begin fresh from Day 1.")
\trestart_btn.pressed.connect(func() -> void:
\t\tSaveManager.reset_new_game()
\t\t_endgame_dismissed = false
\t\t_refresh_all()
\t)
\trow.add_child(restart_btn)
\tif is_victory:
\t\tvar keep_btn: Button = _make_compact_btn("Keep Playing", "Dismiss this banner and keep running your empire.")
\t\tkeep_btn.pressed.connect(func() -> void:
\t\t\t_endgame_dismissed = true
\t\t\t_refresh_endgame_banner()
\t\t)
\t\trow.add_child(keep_btn)
\tv.add_child(row)
\t_endgame_box.add_child(v)

func _refresh_choice_banner() -> void:
\tif _choice_box == null:
\t\treturn
\tfor ch: Node in _choice_box.get_children():
\t\tch.queue_free()
\tvar ch_data: Dictionary = SimulationManager.active_choice
\tif ch_data.is_empty():
\t\t_choice_box.visible = false
\t\treturn
\t_choice_box.visible = true
\t_choice_box.add_theme_stylebox_override("panel", _make_stylebox(Color(0.14, 0.17, 0.24, 0.96), Color(0.92, 0.72, 0.28), 2, 6, 8, 8))
\tvar v: VBoxContainer = VBoxContainer.new()
\tvar hdr: Label = Label.new()
\thdr.text = "[%s] %s" % [str(ch_data.get("tone_tag", "gritty")).to_upper(), str(ch_data.get("title", "Street Dilemma"))]
\thdr.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
\thdr.add_theme_color_override("font_color", Color(0.98, 0.84, 0.45))
\tv.add_child(hdr)
\tvar prompt: Label = Label.new()
\tprompt.text = str(ch_data.get("prompt", ""))
\tprompt.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
\tprompt.add_theme_font_size_override("font_size", 12)
\tv.add_child(prompt)
\tvar row: HBoxContainer = HBoxContainer.new()
\tfor opt_idx: int in range(2):
\t\tvar opt_key: String = "option_a" if opt_idx == 0 else "option_b"
\t\tvar opt: Dictionary = ch_data.get(opt_key, {}) as Dictionary
\t\tvar btn: Button = _make_compact_btn(str(opt.get("label", "Option %d" % (opt_idx + 1))), str(opt.get("tooltip", "")))
\t\tvar picked: int = opt_idx
\t\tbtn.pressed.connect(func() -> void:
\t\t\tvar res: Dictionary = SimulationManager.resolve_active_choice(picked)
\t\t\tif not bool(res.get("ok", false)):
\t\t\t\tEventBus.incident_logged.emit(SimulationManager.current_day, "gritty", "event", str(res.get("error", "Cannot pick option.")))
\t\t\t_refresh_all()
\t\t)
\t\trow.add_child(btn)
\tv.add_child(row)
\t_choice_box.add_child(v)

func _make_tab_hint(text_value: String) -> Label:
\tvar hint: Label = Label.new()
\thint.text = text_value
\thint.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
\thint.size_flags_horizontal = Control.SIZE_EXPAND_FILL
\thint.add_theme_font_size_override("font_size", 11)
\thint.add_theme_color_override("font_color", Color(0.66, 0.75, 0.86))
\treturn hint

func _refresh_properties() -> void:
\tfor c: Node in prop_list.get_children(): c.queue_free()
\tprop_list.add_child(_make_tab_hint("Buy fronts to launder Dirty Cash into Clean Cash, unlock higher diorama tiers, and expand stash capacity."))
\tfor p: PropertyData in SimulationManager.properties.values():
\t\tvar btn: Button = null
\t\tif p.owned:
\t\t\tvar marker: String = "★ " if SimulationManager.active_property_id == p.id else ""
\t\t\tbtn = _make_compact_btn(
\t\t\t\t"%s%s (T%d · %d/%d)" % [marker, p.display_name, p.tier, p.assigned_recruit_ids.size(), p.worker_slots],
\t\t\t\t"Switch active 3D diorama view. Stash cap: %d | Launder: $%d/day | Grow rate: %.1f/day." % [p.stash_capacity, p.laundering_rate_per_day, p.production_rate_per_day],
\t\t\t)
\t\t\tvar pid: String = p.id
\t\t\tbtn.pressed.connect(func() -> void: SimulationManager.set_active_property(pid))
\t\telse:
\t\t\tbtn = _make_compact_btn(
\t\t\t\t"Buy %s ($%dD/$%dC)" % [p.display_name, p.dirty_cost, p.clean_cost],
\t\t\t\t"Tier %d property. Stash cap: %d | Slots: %d crew | Launder: $%d/day | Grow: %.1f/day." % [p.tier, p.stash_capacity, p.worker_slots, p.laundering_rate_per_day, p.production_rate_per_day],
\t\t\t)
\t\t\tvar pid: String = p.id
\t\t\tbtn.pressed.connect(func() -> void:
\t\t\t\tSimulationManager.buy_property(pid)
\t\t\t\t_refresh_all())
\t\tprop_list.add_child(btn)

\tprop_list.add_child(HSeparator.new())
\tprop_list.add_child(_make_tab_hint("Transit assets unlock higher-profit international smuggling corridors."))
\tvar boat_btn: Button = _make_compact_btn(
\t\t"✓ Smuggler Boat Owned" if SimulationManager.owns_boat else "Buy Smuggler Boat ($12,000C)",
\t\t"Unlocks the Coastal Ferry smuggling corridor. Purchased with Clean Cash.",
\t)
\tboat_btn.disabled = SimulationManager.owns_boat
\tboat_btn.pressed.connect(func() -> void:
\t\tSimulationManager.buy_transit_asset("boat")
\t\t_refresh_all())
\tprop_list.add_child(boat_btn)

\tvar plane_btn: Button = _make_compact_btn(
\t\t"✓ Private Plane Owned" if SimulationManager.owns_plane else "Buy Private Plane ($85,000C)",
\t\t"Unlocks the Emerald Air smuggling corridor for high-purity payouts.",
\t)
\tplane_btn.disabled = SimulationManager.owns_plane
\tplane_btn.pressed.connect(func() -> void:
\t\tSimulationManager.buy_transit_asset("plane")
\t\t_refresh_all())
\tprop_list.add_child(plane_btn)

\tprop_list.add_child(HSeparator.new())
\tprop_list.add_child(_make_tab_hint("Boss Perks give permanent empire bonuses using Boss SP earned from runs and wars."))
\tfor perk_name: String in SimulationManager.BOSS_PERK_POOL:
\t\tvar has_p: bool = SimulationManager.boss_perks.has(perk_name)
\t\tvar pbtn: Button = _make_compact_btn(
\t\t\t("✓ Perk: %s" % perk_name) if has_p else ("Unlock %s (1 SP)" % perk_name),
\t\t\tstr(SimulationManager.BOSS_PERK_DESCRIPTIONS.get(perk_name, "Permanent Boss perk.")),
\t\t)
\t\tpbtn.disabled = has_p or SimulationManager.boss_skill_points <= 0
\t\tvar pn: String = perk_name
\t\tpbtn.pressed.connect(func() -> void:
\t\t\tSimulationManager.unlock_boss_perk(pn)
\t\t\t_refresh_all())
\t\tprop_list.add_child(pbtn)

func _refresh_crew() -> void:
\tfor c: Node in crew_list.get_children(): c.queue_free()
\tcrew_list.add_child(_make_tab_hint("Manage crew shifts, bail arrested recruits before their snitch timer flips, spend SP, and equip black-market gear."))
\tvar hire_btn: Button = _make_compact_btn(
\t\t"Hire New Recruit ($%d dirty)" % SimulationManager.HIRE_RECRUIT_DIRTY_COST,
\t\t"Recruits a randomized operative (stats 2-8, personality tone tag, daily wage, and starter perk).",
\t)
\thire_btn.disabled = SimulationManager.cash_dirty < SimulationManager.HIRE_RECRUIT_DIRTY_COST
\thire_btn.pressed.connect(func() -> void:
\t\tSimulationManager.hire_random_recruit()
\t\t_refresh_all())
\tcrew_list.add_child(hire_btn)
\tfor r: RecruitData in SimulationManager.recruits.values():
\t\tvar card: PanelContainer = PanelContainer.new()
\t\tcard.add_theme_stylebox_override("panel", _make_stylebox(Color(0.11, 0.14, 0.19, 0.90), _tone_color(r.get_tone_tag_string()), 1, 6, 8, 6))
\t\tvar box: VBoxContainer = VBoxContainer.new()
\t\tbox.add_theme_constant_override("separation", 4)
\t\tvar lbl: Label = Label.new()
\t\tlbl.text = "%s [%s] Lv.%d (SP:%d · %s)\\nSTL %d · MUS %d · NEG %d · LOG %d · LOY %d" % [
\t\t\tr.display_name, r.get_tone_tag_string(), r.level, r.stat_points, r.get_status_label(),
\t\t\tr.stealth, r.muscle, r.negotiation, r.logistics, r.loyalty,
\t\t]
\t\tlbl.tooltip_text = "STL=smuggling stealth | MUS=turf war power | NEG=deal margins/laundering | LOG=grow output | LOY=resists flipping when arrested. Wage: $%d/day." % r.daily_wage
\t\tlbl.mouse_filter = Control.MOUSE_FILTER_PASS
\t\tlbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
\t\tlbl.add_theme_font_size_override("font_size", 11)
\t\tbox.add_child(lbl)
\t\tif r.status == RecruitData.Status.HOLDING_CELL:
\t\t\tvar cell_lbl: Label = Label.new()
\t\t\tcell_lbl.text = "⚠ HOLDING CELL: %dd left · %.0f%% snitch crack risk!" % [r.holding_days_remaining, r.snitch_pressure]
\t\t\tcell_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
\t\t\tcell_lbl.add_theme_color_override("font_color", Color(1.0, 0.45, 0.35))
\t\t\tbox.add_child(cell_lbl)
\t\t\tvar bail: Button = _make_compact_btn(
\t\t\t\t"Pay Bail/Bribe ($%d dirty)" % r.get_bail_cost(),
\t\t\t\t"Frees this recruit immediately before police pressure flips them into an informant.",
\t\t\t)
\t\t\tvar rid: String = r.id
\t\t\tbail.pressed.connect(func() -> void:
\t\t\t\tSimulationManager.pay_bail_or_bribe(rid)
\t\t\t\t_refresh_all())
\t\t\tbox.add_child(bail)
\t\telse:
\t\t\tvar role_row: HBoxContainer = HBoxContainer.new()
\t\t\trole_row.add_theme_constant_override("separation", 4)
\t\t\tvar assign_btn: Button = _make_compact_btn("Assign Here", "Places this operative at the active diorama to boost laundering or cultivation.")
\t\t\tvar rid: String = r.id
\t\t\tassign_btn.pressed.connect(func() -> void:
\t\t\t\tSimulationManager.assign_recruit_to_property(rid, SimulationManager.active_property_id)
\t\t\t\t_refresh_all())
\t\t\trole_row.add_child(assign_btn)
\t\t\tif not r.assigned_property_id.is_empty():
\t\t\t\tvar unassign_btn: Button = _make_compact_btn("Unassign", "Frees this operative from their current property shift.")
\t\t\t\tunassign_btn.pressed.connect(func() -> void:
\t\t\t\t\tSimulationManager.unassign_recruit(rid)
\t\t\t\t\t_refresh_all())
\t\t\t\trole_row.add_child(unassign_btn)
\t\t\tvar dismiss_btn: Button = _make_compact_btn("Dismiss", "Removes this operative from payroll (cannot dismiss while ON_MISSION).")
\t\t\tdismiss_btn.disabled = r.status == RecruitData.Status.ON_MISSION
\t\t\tdismiss_btn.pressed.connect(func() -> void:
\t\t\t\tSimulationManager.dismiss_recruit(rid)
\t\t\t\t_refresh_all())
\t\t\trole_row.add_child(dismiss_btn)
\t\t\tbox.add_child(role_row)
\t\t\tif r.stat_points > 0:
\t\t\t\tvar sp_row: HBoxContainer = HBoxContainer.new()
\t\t\t\tfor stat_key: String in ["stealth", "muscle", "negotiation", "logistics"]:
\t\t\t\t\tvar up_btn: Button = _make_compact_btn("+%s" % stat_key.substr(0, 3).to_upper(), "Spend 1 recruit SP to raise %s by +1." % stat_key)
\t\t\t\t\tvar sk: String = stat_key
\t\t\t\t\tup_btn.pressed.connect(func() -> void:
\t\t\t\t\t\tSimulationManager.allocate_recruit_stat(rid, sk)
\t\t\t\t\t\t_refresh_all())
\t\t\t\t\tsp_row.add_child(up_btn)
\t\t\t\tbox.add_child(sp_row)
\t\t\tif r.status == RecruitData.Status.ACTIVE and not SimulationManager.inventory_batches.is_empty():
\t\t\t\tfor country: CountryData in SimulationManager.countries.values():
\t\t\t\t\tvar c_access: Dictionary = country.can_access(SimulationManager.owns_boat, SimulationManager.owns_plane, SimulationManager.cash_clean, SimulationManager.reputation)
\t\t\t\t\tvar allowed: bool = bool(c_access.get("allowed", true))
\t\t\t\t\tvar cid: String = country.id
\t\t\t\t\tvar gate_txt: String = "" if allowed else " [Locked]"
\t\t\t\t\tvar send_btn: Button = _make_compact_btn(
\t\t\t\t\t\t"Send -> %s (6u · %dd)%s" % [country.display_name, country.travel_days, gate_txt],
\t\t\t\t\t\t"Delegates 6 units to %s (Risk %.0f, sell x%.2f). %s" % [country.display_name, country.risk_rating, country.sell_price_multiplier, ", ".join(PackedStringArray(c_access.get("reasons", [])))],
\t\t\t\t\t)
\t\t\t\t\tsend_btn.disabled = not allowed
\t\t\t\t\tsend_btn.pressed.connect(func() -> void:
\t\t\t\t\t\tvar b: BatchData = SimulationManager.inventory_batches[0]
\t\t\t\t\t\tvar c: BatchData = b.split_amount(mini(6, b.quantity), "crew_cargo_%d" % SimulationManager.current_day)
\t\t\t\t\t\tSimulationManager.queue_smuggling_run(rid, cid, c, false, false)
\t\t\t\t\t\t_refresh_all())
\t\t\t\t\tbox.add_child(send_btn)
\t\t\tif r.status == RecruitData.Status.ACTIVE and not SimulationManager.items.is_empty():
\t\t\t\tvar gear_hdr: Label = Label.new()
\t\t\t\tgear_hdr.text = "Equip Black Market Gear:"
\t\t\t\tgear_hdr.add_theme_font_size_override("font_size", 11)
\t\t\t\tgear_hdr.add_theme_color_override("font_color", Color(0.84, 0.72, 0.42))
\t\t\t\tbox.add_child(gear_hdr)
\t\t\t\tfor item: ItemData in SimulationManager.items.values():
\t\t\t\t\tvar g_id: String = item.id
\t\t\t\t\tvar gbtn: Button = _make_compact_btn(
\t\t\t\t\t\t"%s ($%dD/$%dC)" % [item.display_name, item.dirty_cost, item.clean_cost],
\t\t\t\t\t\t"%s (Weapon/Armor/Utility slot bonuses apply to runs and turf wars.)" % item.description,
\t\t\t\t\t)
\t\t\t\t\tgbtn.disabled = SimulationManager.cash_dirty < item.dirty_cost or SimulationManager.cash_clean < item.clean_cost
\t\t\t\t\tgbtn.pressed.connect(func() -> void:
\t\t\t\t\t\tSimulationManager.buy_and_equip_item(g_id, rid)
\t\t\t\t\t\t_refresh_all())
\t\t\t\t\tbox.add_child(gbtn)
\t\tcard.add_child(box)
\t\tcrew_list.add_child(card)

func _refresh_smuggle() -> void:
\tfor c: Node in smuggle_routes.get_children(): c.queue_free()
\tsmuggle_routes.add_child(_make_tab_hint("Buy cheap street stock or run Boss drops across local and international corridors. Active market events shift risk and prices."))
\tvar buy_btn: Button = _make_compact_btn(
\t\t"Buy Local Batch (%du · $%dD)" % [SimulationManager.LOCAL_BATCH_UNITS, SimulationManager.LOCAL_BATCH_DIRTY_COST],
\t\t"Purchases stepped-on Street Cut inventory so you always have cargo to move before owning a Grow Farm.",
\t)
\tbuy_btn.disabled = SimulationManager.cash_dirty < SimulationManager.LOCAL_BATCH_DIRTY_COST
\tbuy_btn.pressed.connect(func() -> void:
\t\tvar res: Dictionary = SimulationManager.buy_local_batch()
\t\tsmuggle_status.text = "Bought %d units." % SimulationManager.LOCAL_BATCH_UNITS if bool(res.get("ok", false)) else str(res.get("error", "Purchase failed."))
\t\t_refresh_all())
\tsmuggle_routes.add_child(buy_btn)
\tfor country: CountryData in SimulationManager.countries.values():
\t\tvar cid: String = country.id
\t\tvar access: Dictionary = country.can_access(SimulationManager.owns_boat, SimulationManager.owns_plane, SimulationManager.cash_clean, SimulationManager.reputation)
\t\tvar gate: String = ""
\t\tif not bool(access.get("allowed", true)):
\t\t\tvar reasons: PackedStringArray = PackedStringArray(access.get("reasons", []))
\t\t\tgate = " [%s]" % ", ".join(reasons)
\t\tvar btn: Button = _make_compact_btn(
\t\t\t"Boss Run: %s (Risk %.0f · Heat %.0f)%s" % [country.display_name, country.risk_rating, country.active_heat, gate],
\t\t\t"%s | Sell mult x%.2f | Travel %dd. Higher purity boosts payouts." % [country.description, country.sell_price_multiplier, country.travel_days],
\t\t)
\t\tbtn.disabled = not gate.is_empty() or SimulationManager.inventory_batches.is_empty()
\t\tbtn.pressed.connect(func() -> void: _run_boss_corridor(cid))
\t\tsmuggle_routes.add_child(btn)
\t\tif country.active_heat > 0.0:
\t\t\tvar bribe_btn: Button = _make_compact_btn(
\t\t\t\t"Bribe Cops in %s (-%.0f · $%dD)" % [country.display_name, SimulationManager.POLICE_BRIBE_HEAT_DROP, SimulationManager.POLICE_BRIBE_DIRTY_COST],
\t\t\t\t"Spends dirty cash to cool local police heat in this district and reduce raid risk.",
\t\t\t)
\t\t\tbribe_btn.disabled = SimulationManager.cash_dirty < SimulationManager.POLICE_BRIBE_DIRTY_COST
\t\t\tbribe_btn.pressed.connect(func() -> void:
\t\t\t\tvar br: Dictionary = SimulationManager.bribe_police(cid)
\t\t\t\tsmuggle_status.text = "Bribed cops in %s (-%.0f heat)." % [country.display_name, float(br.get("dropped", 0.0))] if bool(br.get("ok", false)) else str(br.get("error", "Bribe failed."))
\t\t\t\t_refresh_all())
\t\t\tsmuggle_routes.add_child(bribe_btn)

\tsmuggle_routes.add_child(HSeparator.new())
\tsmuggle_routes.add_child(_make_tab_hint("Stash Inventory — refine purity for high-end buyers or cut for extra street volume."))
\tif SimulationManager.inventory_batches.is_empty():
\t\tvar empty_lbl: Label = Label.new()
\t\tempty_lbl.text = "Stash empty. Buy a local batch above."
\t\tempty_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
\t\tsmuggle_routes.add_child(empty_lbl)
\telse:
\t\tfor idx: int in range(SimulationManager.inventory_batches.size()):
\t\t\tvar b: BatchData = SimulationManager.inventory_batches[idx]
\t\t\tvar blbl: Label = Label.new()
\t\t\tblbl.text = "%s · %d units · %.0f%% purity" % [b.strain_type, b.quantity, b.purity * 100.0]
\t\t\tblbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
\t\t\tsmuggle_routes.add_child(blbl)
\t\t\tvar row: HBoxContainer = HBoxContainer.new()
\t\t\trow.add_theme_constant_override("separation", 4)
\t\t\tvar rbtn: Button = _make_compact_btn(
\t\t\t\t"Refine ($%dD)" % SimulationManager.REFINE_BATCH_DIRTY_COST,
\t\t\t\t"Raises this batch's purity by +14% to earn higher payouts in purity-sensitive districts.",
\t\t\t)
\t\t\trbtn.disabled = b.purity >= 0.99 or SimulationManager.cash_dirty < SimulationManager.REFINE_BATCH_DIRTY_COST
\t\t\tvar bi: int = idx
\t\t\trbtn.pressed.connect(func() -> void:
\t\t\t\tSimulationManager.refine_batch(bi)
\t\t\t\t_refresh_all())
\t\t\trow.add_child(rbtn)
\t\t\tvar cbtn: Button = _make_compact_btn(
\t\t\t\t"Cut (+6 qty)",
\t\t\t\t"Adds +6 units of volume at -14% purity for cheap street deals.",
\t\t\t)
\t\t\tcbtn.disabled = b.purity <= 0.20
\t\t\tcbtn.pressed.connect(func() -> void:
\t\t\t\tSimulationManager.cut_batch(bi)
\t\t\t\t_refresh_all())
\t\t\trow.add_child(cbtn)
\t\t\tsmuggle_routes.add_child(row)

\tif not SimulationManager.active_runs.is_empty():
\t\tsmuggle_routes.add_child(HSeparator.new())
\t\tsmuggle_routes.add_child(_make_tab_hint("Active Crew Runs in Transit:"))
\t\tfor run: Dictionary in SimulationManager.active_runs:
\t\t\tvar r_lbl: Label = Label.new()
\t\t\tvar rb: BatchData = run.get("batch", null) as BatchData
\t\t\tvar q: int = rb.quantity if rb != null else 0
\t\t\tr_lbl.text = "%s -> %s (%d u · ETA %dd)" % [str(run.get("recruit_id", "crew")), str(run.get("country_id", "")), q, int(run.get("days_remaining", 1))]
\t\t\tr_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
\t\t\tsmuggle_routes.add_child(r_lbl)

func _refresh_war() -> void:
\tfor c: Node in rival_list.get_children(): c.queue_free()
\trival_list.add_child(_make_tab_hint("Pick a rival syndicate lieutenant below. Turf wars auto-resolve tick by tick; spend up to 2 tactical calls per battle."))
\tif _selected_rival_id.is_empty() and not SimulationManager.rivals.is_empty():
\t\t_selected_rival_id = SimulationManager.rivals.keys()[0]
\tfor rival: RivalData in SimulationManager.rivals.values():
\t\tvar rid: String = rival.id
\t\tvar mark: String = "► " if _selected_rival_id == rid else ""
\t\tvar rbtn: Button = _make_compact_btn(
\t\t\t"%s%s (%s) · %.0f%%" % [mark, rival.boss_name, rival.syndicate_name, rival.hostility],
\t\t\t"District: %s | Power %.0f | Armor %.0f | HP %.0f. Hostility >= 80%% risks counter-raids!" % [rival.district_id, rival.base_power, rival.base_armor, rival.base_hp],
\t\t)
\t\trbtn.pressed.connect(func() -> void:
\t\t\t_selected_rival_id = rid
\t\t\t_refresh_war())
\t\trival_list.add_child(rbtn)
\tif not _selected_rival_id.is_empty() and SimulationManager.rivals.has(_selected_rival_id):
\t\tvar trid: String = _selected_rival_id
\t\tvar tbtn: Button = _make_compact_btn(
\t\t\t"Pay Tribute ($%dD · -28%% Hostility)" % SimulationManager.RIVAL_TRIBUTE_DIRTY_COST,
\t\t\t"Pays off the selected rival lieutenant to cool hostility and prevent stash counter-raids.",
\t\t)
\t\ttbtn.disabled = SimulationManager.cash_dirty < SimulationManager.RIVAL_TRIBUTE_DIRTY_COST
\t\ttbtn.pressed.connect(func() -> void:
\t\t\tSimulationManager.pay_rival_tribute(trid)
\t\t\t_refresh_all())
\t\trival_list.add_child(tbtn)
\tif SimulationManager.active_gang_war.is_empty():
\t\twar_status.text = "No active turf war.\\nSelect a rival and click Start Turf War (max 2 tactical calls)."
\telse:
\t\tvar w: Dictionary = SimulationManager.active_gang_war
\t\twar_status.text = "Tick %d | Calls %d/%d\\nSquad HP: %.0f / %.0f\\n%s HP: %.0f / %.0f" % [
\t\t\tint(w["tick"]), int(w["calls_used"]), int(w["max_calls"]),
\t\t\tfloat(w["player_hp"]), float(w["player_max_hp"]),
\t\t\tstr(w["rival_name"]), float(w["enemy_hp"]), float(w["enemy_max_hp"]),
\t\t]

func _on_incident_logged(day: int, tone_tag: String, category: String, message: String) -> void:
\tvar color: String = "#94a3b8"
\tmatch tone_tag:
\t\t"unhinged": color = "#f472b6"
\t\t"professional": color = "#38bdf8"
\t\t"absurd": color = "#facc15"
\t\t"paranoid": color = "#fb923c"
\t\t_: color = "#e2e8f0"
\tlog_output.append_text("[color=%s][D%d · %s · %s][/color] %s\\n" % [color, day, tone_tag, category, message])
\tif ticker_label != null:
\t\tticker_label.text = "D%d %s: %s" % [day, category.to_upper(), message]
`;

  const mainTscn = `[gd_scene load_steps=3 format=3]

[ext_resource type="Script" path="res://scripts/diorama/diorama_controller.gd" id="1"]
[ext_resource type="Script" path="res://scripts/ui/main_controller.gd" id="2"]

[sub_resource type="Environment" id="Environment_1"]
background_mode = 1
background_color = Color(0.115, 0.135, 0.175, 1)
ambient_light_source = 2
ambient_light_color = Color(0.62, 0.68, 0.80, 1)
ambient_light_energy = 0.85
tonemap_mode = 2
ssao_enabled = true
ssao_radius = 1.2
ssao_intensity = 1.6
glow_enabled = true
glow_intensity = 0.45
glow_bloom = 0.18

[node name="Main" type="Node3D"]

[node name="WorldEnvironment" type="WorldEnvironment" parent="."]
environment = SubResource("Environment_1")

[node name="SunLight" type="DirectionalLight3D" parent="."]
transform = Transform3D(0.766, -0.454, 0.454, 0, 0.707, 0.707, -0.642, -0.542, 0.542, 10, 14, 10)
light_color = Color(1, 0.94, 0.84, 1)
light_energy = 1.75
shadow_enabled = true

[node name="FillLight" type="DirectionalLight3D" parent="."]
transform = Transform3D(-0.766, 0.383, -0.521, 0, 0.806, 0.592, 0.642, 0.454, -0.618, -10, 9, -8)
light_color = Color(0.58, 0.74, 0.98, 1)
light_energy = 0.58
shadow_enabled = false

[node name="DioramaWorld" type="Node3D" parent="."]
script = ExtResource("1")

[node name="DioramaMount" type="Node3D" parent="DioramaWorld"]

[node name="PropLayer" type="Node3D" parent="DioramaWorld"]

[node name="CameraPivot" type="Node3D" parent="DioramaWorld"]

[node name="Camera3D" type="Camera3D" parent="DioramaWorld/CameraPivot"]
position = Vector3(-1.2, 6.2, 10.6)
fov = 38.0

[node name="HUD" type="CanvasLayer" parent="."]

[node name="Root" type="Control" parent="HUD"]
layout_mode = 3
anchors_preset = 15
anchor_right = 1.0
anchor_bottom = 1.0
grow_horizontal = 2
grow_vertical = 2
mouse_filter = 2
script = ExtResource("2")

[node name="TopBar" type="PanelContainer" parent="HUD/Root"]
layout_mode = 1
anchors_preset = 10
anchor_right = 1.0
offset_bottom = 66.0

[node name="HBox" type="HBoxContainer" parent="HUD/Root/TopBar"]
layout_mode = 2
theme_override_constants/separation = 10

[node name="BrandVBox" type="VBoxContainer" parent="HUD/Root/TopBar/HBox"]
layout_mode = 2
alignment = 1
theme_override_constants/separation = 0

[node name="TitleLabel" type="Label" parent="HUD/Root/TopBar/HBox/BrandVBox"]
layout_mode = 2
theme_override_colors/font_color = Color(0.98, 0.78, 0.24, 1)
theme_override_font_sizes/font_size = 18
text = "${cfg.title.replace(/"/g, '').toUpperCase()}"

[node name="StatsLabel" type="Label" parent="HUD/Root/TopBar/HBox/BrandVBox"]
layout_mode = 2
theme_override_colors/font_color = Color(0.72, 0.80, 0.90, 1)
theme_override_font_sizes/font_size = 10
text = "DAY 1"

[node name="DirtyCard" type="PanelContainer" parent="HUD/Root/TopBar/HBox"]
layout_mode = 2

[node name="VBox" type="VBoxContainer" parent="HUD/Root/TopBar/HBox/DirtyCard"]
layout_mode = 2
theme_override_constants/separation = 0

[node name="Caption" type="Label" parent="HUD/Root/TopBar/HBox/DirtyCard/VBox"]
layout_mode = 2
theme_override_colors/font_color = Color(0.56, 0.88, 0.70, 1)
theme_override_font_sizes/font_size = 9
text = "DIRTY CASH"

[node name="ValueLabel" type="Label" parent="HUD/Root/TopBar/HBox/DirtyCard/VBox"]
layout_mode = 2
theme_override_colors/font_color = Color(0.32, 0.92, 0.56, 1)
theme_override_font_sizes/font_size = 16
text = "$0"

[node name="CleanCard" type="PanelContainer" parent="HUD/Root/TopBar/HBox"]
layout_mode = 2

[node name="VBox" type="VBoxContainer" parent="HUD/Root/TopBar/HBox/CleanCard"]
layout_mode = 2
theme_override_constants/separation = 0

[node name="Caption" type="Label" parent="HUD/Root/TopBar/HBox/CleanCard/VBox"]
layout_mode = 2
theme_override_colors/font_color = Color(0.92, 0.80, 0.48, 1)
theme_override_font_sizes/font_size = 9
text = "CLEAN CASH"

[node name="ValueLabel" type="Label" parent="HUD/Root/TopBar/HBox/CleanCard/VBox"]
layout_mode = 2
theme_override_colors/font_color = Color(0.99, 0.82, 0.28, 1)
theme_override_font_sizes/font_size = 16
text = "$0"

[node name="HeatCard" type="PanelContainer" parent="HUD/Root/TopBar/HBox"]
layout_mode = 2

[node name="VBox" type="VBoxContainer" parent="HUD/Root/TopBar/HBox/HeatCard"]
layout_mode = 2
theme_override_constants/separation = 3

[node name="HeatLabel" type="Label" parent="HUD/Root/TopBar/HBox/HeatCard/VBox"]
layout_mode = 2
theme_override_colors/font_color = Color(0.98, 0.54, 0.46, 1)
theme_override_font_sizes/font_size = 9
text = "HEAT LEVEL · 0%"

[node name="HeatBars" type="HBoxContainer" parent="HUD/Root/TopBar/HBox/HeatCard/VBox"]
layout_mode = 2
theme_override_constants/separation = 2

[node name="Spacer" type="Control" parent="HUD/Root/TopBar/HBox"]
layout_mode = 2
size_flags_horizontal = 3

[node name="NavHBox" type="HBoxContainer" parent="HUD/Root/TopBar/HBox"]
layout_mode = 2
theme_override_constants/separation = 4

[node name="PropertiesBtn" type="Button" parent="HUD/Root/TopBar/HBox/NavHBox"]
layout_mode = 2
tooltip_text = "Open or focus the Properties & Laundering tab."
text = "PROPERTIES"

[node name="RecruitsBtn" type="Button" parent="HUD/Root/TopBar/HBox/NavHBox"]
layout_mode = 2
tooltip_text = "Open or focus the Crew & Gear management tab."
text = "RECRUITS"

[node name="RoutesBtn" type="Button" parent="HUD/Root/TopBar/HBox/NavHBox"]
layout_mode = 2
tooltip_text = "Open or focus the Smuggling Routes & Stash tab."
text = "ROUTES"

[node name="TurfWarsBtn" type="Button" parent="HUD/Root/TopBar/HBox/NavHBox"]
layout_mode = 2
tooltip_text = "Open or focus the Turf Wars auto-battler tab."
text = "TURF WARS"

[node name="NextDayBtn" type="Button" parent="HUD/Root/TopBar/HBox"]
layout_mode = 2
tooltip_text = "Advances simulation by 1 day: laundering, production, wages, snitch timers, queued runs, market events, and rival hostility."
text = "ADVANCE DAY"

[node name="SaveBtn" type="Button" parent="HUD/Root/TopBar/HBox"]
layout_mode = 2
tooltip_text = "Saves your empire immediately to user://couch_to_cartel_save.json (also auto-saves on exit)."
text = "Save"

[node name="LoadBtn" type="Button" parent="HUD/Root/TopBar/HBox"]
layout_mode = 2
tooltip_text = "Reloads your latest saved empire state from disk."
text = "Load"

[node name="SfxBtn" type="Button" parent="HUD/Root/TopBar/HBox"]
layout_mode = 2
tooltip_text = "Toggle procedural sound effects (cash chimes, day ticks, arrest/raid alerts, and victory fanfare)."
text = "SFX: ON"

[node name="DebugBtn" type="Button" parent="HUD/Root/TopBar/HBox"]
layout_mode = 2
tooltip_text = "Opens the lightweight C2C testing menu (F12): give commands, stat sliders, God Mode, quest jumps, warps, and snapshots."
text = "Debug (F12)"

[node name="StageCallout" type="PanelContainer" parent="HUD/Root"]
layout_mode = 0
offset_left = 180.0
offset_top = 120.0
offset_right = 390.0
offset_bottom = 152.0
mouse_filter = 2

[node name="Label" type="Label" parent="HUD/Root/StageCallout"]
layout_mode = 2
theme_override_colors/font_color = Color(0.99, 0.88, 0.56, 1)
theme_override_font_sizes/font_size = 11
text = "STAGE 1: FRIEND'S COUCH"

[node name="ToastBanner" type="PanelContainer" parent="HUD/Root"]
visible = false
layout_mode = 1
anchors_preset = 7
anchor_left = 0.5
anchor_top = 1.0
anchor_right = 0.5
anchor_bottom = 1.0
offset_left = -210.0
offset_top = -158.0
offset_right = 210.0
offset_bottom = -118.0
mouse_filter = 2

[node name="Label" type="Label" parent="HUD/Root/ToastBanner"]
layout_mode = 2
horizontal_alignment = 1
theme_override_font_sizes/font_size = 13
text = ""

[node name="CrewPortraitBar" type="HBoxContainer" parent="HUD/Root"]
layout_mode = 1
anchors_preset = 2
anchor_top = 1.0
anchor_bottom = 1.0
offset_left = 12.0
offset_top = -194.0
offset_right = 680.0
offset_bottom = -114.0
theme_override_constants/separation = 8
mouse_filter = 2

[node name="RightPanel" type="PanelContainer" parent="HUD/Root"]
clip_contents = true
layout_mode = 1
anchors_preset = 11
anchor_left = 1.0
anchor_right = 1.0
anchor_bottom = 1.0
offset_left = -408.0
offset_top = 74.0
offset_right = -10.0
offset_bottom = -114.0

[node name="Margin" type="MarginContainer" parent="HUD/Root/RightPanel"]
layout_mode = 2
theme_override_constants/margin_left = 6
theme_override_constants/margin_top = 6
theme_override_constants/margin_right = 6
theme_override_constants/margin_bottom = 6

[node name="VBox" type="VBoxContainer" parent="HUD/Root/RightPanel/Margin"]
layout_mode = 2
size_flags_horizontal = 3
size_flags_vertical = 3

[node name="Tabs" type="TabContainer" parent="HUD/Root/RightPanel/Margin/VBox"]
layout_mode = 2
size_flags_horizontal = 3
size_flags_vertical = 3

[node name="Empire" type="ScrollContainer" parent="HUD/Root/RightPanel/Margin/VBox/Tabs"]
layout_mode = 2
horizontal_scroll_mode = 0

[node name="List" type="VBoxContainer" parent="HUD/Root/RightPanel/Margin/VBox/Tabs/Empire"]
layout_mode = 2
size_flags_horizontal = 3
theme_override_constants/separation = 5

[node name="Crew" type="ScrollContainer" parent="HUD/Root/RightPanel/Margin/VBox/Tabs"]
layout_mode = 2
horizontal_scroll_mode = 0

[node name="List" type="VBoxContainer" parent="HUD/Root/RightPanel/Margin/VBox/Tabs/Crew"]
layout_mode = 2
size_flags_horizontal = 3
theme_override_constants/separation = 6

[node name="Smuggle" type="ScrollContainer" parent="HUD/Root/RightPanel/Margin/VBox/Tabs"]
layout_mode = 2
horizontal_scroll_mode = 0

[node name="VBox" type="VBoxContainer" parent="HUD/Root/RightPanel/Margin/VBox/Tabs/Smuggle"]
layout_mode = 2
size_flags_horizontal = 3
theme_override_constants/separation = 5

[node name="RoutesList" type="VBoxContainer" parent="HUD/Root/RightPanel/Margin/VBox/Tabs/Smuggle/VBox"]
layout_mode = 2
size_flags_horizontal = 3
theme_override_constants/separation = 5

[node name="StatusLabel" type="Label" parent="HUD/Root/RightPanel/Margin/VBox/Tabs/Smuggle/VBox"]
layout_mode = 2
autowrap_mode = 2
theme_override_font_size = 11
text = "Ready to run local and international corridors."

[node name="TurfWar" type="VBoxContainer" parent="HUD/Root/RightPanel/Margin/VBox/Tabs"]
layout_mode = 2
size_flags_horizontal = 3
theme_override_constants/separation = 5

[node name="RivalList" type="VBoxContainer" parent="HUD/Root/RightPanel/Margin/VBox/Tabs/TurfWar"]
layout_mode = 2
size_flags_horizontal = 3
theme_override_constants/separation = 4

[node name="StartWarBtn" type="Button" parent="HUD/Root/RightPanel/Margin/VBox/Tabs/TurfWar"]
layout_mode = 2
clip_text = true
tooltip_text = "Starts an auto-battler turf war against the selected rival using all active recruits."
text = "Start Turf War"

[node name="WarTickBtn" type="Button" parent="HUD/Root/RightPanel/Margin/VBox/Tabs/TurfWar"]
layout_mode = 2
clip_text = true
tooltip_text = "Resolves one combat round based on squad muscle, weapon power, armor, and rival stats."
text = "Advance Battle Tick"

[node name="BribeBtn" type="Button" parent="HUD/Root/RightPanel/Margin/VBox/Tabs/TurfWar"]
layout_mode = 2
clip_text = true
tooltip_text = "Tactical call: spends $1200 Dirty Cash to deal 28 damage, stun rivals for 2 ticks, and add +6 heat."
text = "Call: Bribed Cop ($1200D)"

[node name="FlankBtn" type="Button" parent="HUD/Root/RightPanel/Margin/VBox/Tabs/TurfWar"]
layout_mode = 2
clip_text = true
tooltip_text = "Tactical call: boosts your squad damage to 1.65x for the next 2 battle ticks."
text = "Call: Flank Ambush"

[node name="RetreatBtn" type="Button" parent="HUD/Root/RightPanel/Margin/VBox/Tabs/TurfWar"]
layout_mode = 2
clip_text = true
tooltip_text = "Tactical call: extracts your squad safely from a losing fight (+4 district heat)."
text = "Call: Smoke & Retreat"

[node name="StatusLabel" type="Label" parent="HUD/Root/RightPanel/Margin/VBox/Tabs/TurfWar"]
layout_mode = 2
autowrap_mode = 2
theme_override_font_size = 11
text = "No active turf war."

[node name="BottomLog" type="PanelContainer" parent="HUD/Root"]
layout_mode = 1
anchors_preset = 12
anchor_top = 1.0
anchor_right = 1.0
anchor_bottom = 1.0
offset_top = -106.0

[node name="VBox" type="VBoxContainer" parent="HUD/Root/BottomLog"]
layout_mode = 2
theme_override_constants/separation = 3

[node name="Header" type="HBoxContainer" parent="HUD/Root/BottomLog/VBox"]
layout_mode = 2
theme_override_constants/separation = 10

[node name="Title" type="Label" parent="HUD/Root/BottomLog/VBox/Header"]
layout_mode = 2
theme_override_colors/font_color = Color(0.76, 0.84, 0.94, 1)
theme_override_font_sizes/font_size = 11
text = "LIVE FEED"

[node name="TickerLabel" type="Label" parent="HUD/Root/BottomLog/VBox/Header"]
layout_mode = 2
size_flags_horizontal = 3
clip_text = true
text_overrun_behavior = 3
theme_override_colors/font_color = Color(0.32, 0.92, 0.56, 1)
theme_override_font_sizes/font_size = 11
text = "Empire online. Drag RMB to orbit · Scroll to zoom · R to reset camera."

[node name="ToggleLogBtn" type="Button" parent="HUD/Root/BottomLog/VBox/Header"]
layout_mode = 2
tooltip_text = "Expand or compact the Live Action Feed."
text = "Expand Log"

[node name="ClearLogBtn" type="Button" parent="HUD/Root/BottomLog/VBox/Header"]
layout_mode = 2
tooltip_text = "Clear displayed incident log lines (does not undo simulation history)."
text = "Clear Log"

[node name="LogText" type="RichTextLabel" parent="HUD/Root/BottomLog/VBox"]
layout_mode = 2
size_flags_vertical = 3
bbcode_enabled = true
scroll_following = true

[connection signal="pressed" from="HUD/Root/TopBar/HBox/NavHBox/PropertiesBtn" to="HUD/Root" method="_on_nav_tab_pressed" binds= [0]]
[connection signal="pressed" from="HUD/Root/TopBar/HBox/NavHBox/RecruitsBtn" to="HUD/Root" method="_on_nav_tab_pressed" binds= [1]]
[connection signal="pressed" from="HUD/Root/TopBar/HBox/NavHBox/RoutesBtn" to="HUD/Root" method="_on_nav_tab_pressed" binds= [2]]
[connection signal="pressed" from="HUD/Root/TopBar/HBox/NavHBox/TurfWarsBtn" to="HUD/Root" method="_on_nav_tab_pressed" binds= [3]]
[connection signal="pressed" from="HUD/Root/TopBar/HBox/NextDayBtn" to="HUD/Root" method="_on_next_day_pressed"]
[connection signal="pressed" from="HUD/Root/TopBar/HBox/SaveBtn" to="HUD/Root" method="_on_save_pressed"]
[connection signal="pressed" from="HUD/Root/TopBar/HBox/LoadBtn" to="HUD/Root" method="_on_load_pressed"]
[connection signal="pressed" from="HUD/Root/TopBar/HBox/SfxBtn" to="HUD/Root" method="_on_sfx_toggle_pressed"]
[connection signal="pressed" from="HUD/Root/TopBar/HBox/DebugBtn" to="HUD/Root" method="_on_debug_toggle_pressed"]
[connection signal="pressed" from="HUD/Root/RightPanel/Margin/VBox/Tabs/TurfWar/StartWarBtn" to="HUD/Root" method="_on_start_war_pressed"]
[connection signal="pressed" from="HUD/Root/RightPanel/Margin/VBox/Tabs/TurfWar/WarTickBtn" to="HUD/Root" method="_on_war_tick_pressed"]
[connection signal="pressed" from="HUD/Root/RightPanel/Margin/VBox/Tabs/TurfWar/BribeBtn" to="HUD/Root" method="_on_tactical_bribe_pressed"]
[connection signal="pressed" from="HUD/Root/RightPanel/Margin/VBox/Tabs/TurfWar/FlankBtn" to="HUD/Root" method="_on_tactical_flank_pressed"]
[connection signal="pressed" from="HUD/Root/RightPanel/Margin/VBox/Tabs/TurfWar/RetreatBtn" to="HUD/Root" method="_on_tactical_retreat_pressed"]
[connection signal="pressed" from="HUD/Root/BottomLog/VBox/Header/ToggleLogBtn" to="HUD/Root" method="_on_toggle_log_pressed"]
[connection signal="pressed" from="HUD/Root/BottomLog/VBox/Header/ClearLogBtn" to="HUD/Root" method="_on_clear_log_pressed"]
`;

  const debugMenuGd = `extends PanelContainer

signal state_changed

var _syncing: bool = false
var _cmd_input: LineEdit
var _cmd_status: Label
var _dirty_slider: HSlider
var _dirty_label: Label
var _clean_slider: HSlider
var _clean_label: Label
var _rep_slider: HSlider
var _rep_label: Label
var _heat_slider: HSlider
var _heat_label: Label
var _god_toggle: CheckButton
var _ohk_toggle: CheckButton
var _autosave_toggle: CheckButton
var _quest_option: OptionButton
var _flags_box: VBoxContainer
var _snap_input: LineEdit
var _snap_list: VBoxContainer

func _ready() -> void:
\tanchor_left = 0.0
\tanchor_right = 0.0
\tanchor_top = 0.0
\tanchor_bottom = 1.0
\toffset_left = 12.0
\toffset_top = 52.0
\toffset_right = 376.0
\toffset_bottom = -160.0
\t_build_ui()
\trefresh()

func _build_ui() -> void:
\tvar margin: MarginContainer = MarginContainer.new()
\tmargin.add_theme_constant_override("margin_left", 8)
\tmargin.add_theme_constant_override("margin_top", 8)
\tmargin.add_theme_constant_override("margin_right", 8)
\tmargin.add_theme_constant_override("margin_bottom", 8)
\tadd_child(margin)

\tvar scroll: ScrollContainer = ScrollContainer.new()
\tscroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
\tscroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
\tmargin.add_child(scroll)

\tvar vbox: VBoxContainer = VBoxContainer.new()
\tvbox.size_flags_horizontal = Control.SIZE_EXPAND_FILL
\tvbox.add_theme_constant_override("separation", 6)
\tscroll.add_child(vbox)

\tvar header: HBoxContainer = HBoxContainer.new()
\tvar title: Label = Label.new()
\ttitle.text = "C2C DEBUG MENU (F12)"
\ttitle.size_flags_horizontal = Control.SIZE_EXPAND_FILL
\theader.add_child(title)
\tvar close_btn: Button = Button.new()
\tclose_btn.text = "X"
\tclose_btn.pressed.connect(func() -> void: visible = false)
\theader.add_child(close_btn)
\tvbox.add_child(header)

\t# 1. Command console
\tvbox.add_child(_make_hint("Command Console — type commands directly to skip grinding and jump straight to test cases."))
\tvar cmd_row: HBoxContainer = HBoxContainer.new()
\t_cmd_input = LineEdit.new()
\t_cmd_input.placeholder_text = "give dirty 10000 | warp ... | help"
\t_cmd_input.tooltip_text = "Supports: give <dirty|clean|rep|sp|product|boat|plane|item_id> <n>, flag <key> <on|off>, step <0-6>, warp <prop_id>, heat <0-100>, day <n>, god, ohk, help."
\t_cmd_input.size_flags_horizontal = Control.SIZE_EXPAND_FILL
\t_cmd_input.text_submitted.connect(_on_command_submitted)
\tcmd_row.add_child(_cmd_input)
\tvar run_btn: Button = Button.new()
\trun_btn.text = "Run"
\trun_btn.tooltip_text = "Execute the console command typed on the left."
\trun_btn.pressed.connect(func() -> void: _on_command_submitted(_cmd_input.text))
\tcmd_row.add_child(run_btn)
\tvbox.add_child(cmd_row)

\t_cmd_status = Label.new()
\t_cmd_status.text = "Ready. Type 'help' for commands."
\t_cmd_status.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
\tvbox.add_child(_cmd_status)

\t# 2. Quick economy buttons
\tvbox.add_child(HSeparator.new())
\tvbox.add_child(_make_hint("Core Economy & Stat Cheats — instant currency, stash, perks, and heat resets."))
\tvar econ_grid: GridContainer = GridContainer.new()
\tecon_grid.columns = 2
\tvar quick_cmds: Array[Array] = [
\t\t["+$10k Dirty", "give dirty 10000", "Add $10,000 Dirty Cash for buys, bribes, wages, and gear."],
\t\t["+$50k Clean", "give clean 50000", "Add $50,000 Clean Cash to test fronts, boat, plane, and mansion."],
\t\t["+25 Rep", "give rep 25", "Raise Reputation by 25 to unlock routes and trigger rival hostility."],
\t\t["+50 Pure Batch", "give product 50", "Spawn 50 units of 95% purity Cartel Reserve into stash."],
\t\t["+3 Boss SP", "give sp 3", "Grant 3 Boss Skill Points to unlock all Boss Perks immediately."],
\t\t["Zero Heat", "heat 0", "Reset police heat to 0 in every district."],
\t]
\tfor qc: Array in quick_cmds:
\t\tvar qb: Button = Button.new()
\t\tqb.text = str(qc[0])
\t\tqb.tooltip_text = str(qc[2])
\t\tvar cmd: String = str(qc[1])
\t\tqb.size_flags_horizontal = Control.SIZE_EXPAND_FILL
\t\tqb.pressed.connect(func() -> void: _on_command_submitted(cmd))
\t\tecon_grid.add_child(qb)
\tvbox.add_child(econ_grid)

\t# Direct stat sliders
\t_dirty_label = Label.new()
\tvbox.add_child(_dirty_label)
\t_dirty_slider = _make_slider(0.0, 250000.0, 500.0, func(v: float) -> void:
\t\tif _syncing: return
\t\tSimulationManager.cash_dirty = int(v)
\t\tEventBus.cash_changed.emit(SimulationManager.cash_dirty, SimulationManager.cash_clean)
\t\t_refresh_slider_labels())
\t_dirty_slider.tooltip_text = "Set Dirty Cash directly (used for black-market buys, gear, wages, and bribes)."
\tvbox.add_child(_dirty_slider)

\t_clean_label = Label.new()
\tvbox.add_child(_clean_label)
\t_clean_slider = _make_slider(0.0, 250000.0, 500.0, func(v: float) -> void:
\t\tif _syncing: return
\t\tSimulationManager.cash_clean = int(v)
\t\tEventBus.cash_changed.emit(SimulationManager.cash_dirty, SimulationManager.cash_clean)
\t\t_refresh_slider_labels())
\t_clean_slider.tooltip_text = "Set Clean Cash directly (used for fronts, properties, boat, and plane)."
\tvbox.add_child(_clean_slider)

\t_rep_label = Label.new()
\tvbox.add_child(_rep_label)
\t_rep_slider = _make_slider(0.0, 100.0, 1.0, func(v: float) -> void:
\t\tif _syncing: return
\t\tSimulationManager.reputation = int(v)
\t\tEventBus.reputation_changed.emit(SimulationManager.reputation)
\t\t_refresh_slider_labels())
\t_rep_slider.tooltip_text = "Set empire Reputation (gates corridors and escalates rival syndicate pressure)."
\tvbox.add_child(_rep_slider)

\t_heat_label = Label.new()
\tvbox.add_child(_heat_label)
\t_heat_slider = _make_slider(0.0, 100.0, 1.0, func(v: float) -> void:
\t\tif _syncing: return
\t\tfor c: CountryData in SimulationManager.countries.values():
\t\t\tc.active_heat = v
\t\t_refresh_slider_labels()
\t\tstate_changed.emit())
\t_heat_slider.tooltip_text = "Set police Heat across all districts (at 60+, diorama lighting pulses red)."
\tvbox.add_child(_heat_slider)

\t# God mode, OHK & autosave toggles
\t_god_toggle = CheckButton.new()
\t_god_toggle.text = "God Mode (no dmg / crit runs)"
\t_god_toggle.tooltip_text = "Prevents squad HP loss in turf wars and forces smuggling runs to CRITICAL_SUCCESS."
\t_god_toggle.toggled.connect(func(on: bool) -> void:
\t\tif not _syncing: SimulationManager.debug_god_mode = on)
\tvbox.add_child(_god_toggle)

\t_ohk_toggle = CheckButton.new()
\t_ohk_toggle.text = "One-Hit-Kill (Turf Wars)"
\t_ohk_toggle.tooltip_text = "Defeats rival squads in a single battle tick for fast victory testing."
\t_ohk_toggle.toggled.connect(func(on: bool) -> void:
\t\tif not _syncing: SimulationManager.debug_one_hit_kill = on)
\tvbox.add_child(_ohk_toggle)

\t_autosave_toggle = CheckButton.new()
\t_autosave_toggle.text = "Auto-Save Daily & On Exit"
\t_autosave_toggle.tooltip_text = "Automatically saves after every Advance Day tick and when closing the game window."
\t_autosave_toggle.toggled.connect(func(on: bool) -> void:
\t\tif not _syncing: SimulationManager.auto_save_daily = on)
\tvbox.add_child(_autosave_toggle)

\t# 3. Progression & warps
\tvbox.add_child(HSeparator.new())
\tvbox.add_child(_make_hint("State & Progression Jumps — jump quest milestones, toggle story flags, and warp between all 5 3D dioramas."))
\tvar q_lbl: Label = Label.new()
\tq_lbl.text = "Quest Step Jump:"
\tvbox.add_child(q_lbl)
\tvar q_row: HBoxContainer = HBoxContainer.new()
\t_quest_option = OptionButton.new()
\t_quest_option.tooltip_text = "Choose any Couch to Cartel milestone step to jump directly into."
\t_quest_option.size_flags_horizontal = Control.SIZE_EXPAND_FILL
\tfor i: int in range(SimulationManager.QUEST_STEPS.size()):
\t\t_quest_option.add_item(SimulationManager.QUEST_STEPS[i], i)
\tq_row.add_child(_quest_option)
\tvar q_btn: Button = Button.new()
\tq_btn.text = "Jump"
\tq_btn.tooltip_text = "Apply the selected quest progression step immediately."
\tq_btn.pressed.connect(func() -> void:
\t\tSimulationManager.set_quest_step(_quest_option.selected)
\t\t_cmd_status.text = "Quest -> %s" % SimulationManager.QUEST_STEPS[SimulationManager.quest_step]
\t\tstate_changed.emit())
\tq_row.add_child(q_btn)
\tvbox.add_child(q_row)

\tvar f_lbl: Label = Label.new()
\tf_lbl.text = "Story Flags:"
\tvbox.add_child(f_lbl)
\t_flags_box = VBoxContainer.new()
\tvbox.add_child(_flags_box)

\tvar w_lbl: Label = Label.new()
\tw_lbl.text = "Warp Diorama (auto-owns):"
\tvbox.add_child(w_lbl)
\tfor prop: PropertyData in SimulationManager.properties.values():
\t\tvar wb: Button = Button.new()
\t\tvar pid: String = prop.id
\t\twb.text = "Warp T%d: %s" % [prop.tier, prop.display_name]
\t\twb.tooltip_text = "Unlocks ownership (if needed) and immediately switches the 3D viewport to inspect this diorama."
\t\twb.pressed.connect(func() -> void:
\t\t\tSimulationManager.debug_warp_to_property(pid, true)
\t\t\t_cmd_status.text = "Warped to %s." % pid
\t\t\tstate_changed.emit())
\t\tvbox.add_child(wb)

\t# 4. Save states & snapshots
\tvbox.add_child(HSeparator.new())
\tvbox.add_child(_make_hint("Save States & Snapshots — bookmark your run before risky tests and restore or delete snapshots anytime."))
\tvar s_row: HBoxContainer = HBoxContainer.new()
\t_snap_input = LineEdit.new()
\t_snap_input.placeholder_text = "snapshot name..."
\t_snap_input.tooltip_text = "Enter a label (letters/numbers/-/_) to save a named state under user://c2c_snapshots/."
\t_snap_input.size_flags_horizontal = Control.SIZE_EXPAND_FILL
\ts_row.add_child(_snap_input)
\tvar s_btn: Button = Button.new()
\ts_btn.text = "Snap"
\ts_btn.tooltip_text = "Saves the full current game state as a named JSON snapshot."
\ts_btn.pressed.connect(func() -> void:
\t\tvar nm: String = SaveManager.save_snapshot(_snap_input.text)
\t\t_cmd_status.text = "Saved snapshot '%s'." % nm if not nm.is_empty() else "Snapshot failed."
\t\t_snap_input.text = ""
\t\t_refresh_snapshots())
\ts_row.add_child(s_btn)
\tvbox.add_child(s_row)

\tvar quick_snap: Button = Button.new()
\tquick_snap.text = "Quick Snapshot (Day %d)" % SimulationManager.current_day
\tquick_snap.tooltip_text = "One-click snapshot named quick_d<current_day>."
\tquick_snap.pressed.connect(func() -> void:
\t\tvar nm: String = SaveManager.save_snapshot("quick_d%d" % SimulationManager.current_day)
\t\t_cmd_status.text = "Saved snapshot '%s'." % nm
\t\t_refresh_snapshots())
\tvbox.add_child(quick_snap)

\t_snap_list = VBoxContainer.new()
\tvbox.add_child(_snap_list)

\tvar reset_btn: Button = Button.new()
\treset_btn.text = "Reset New Game (Clear Main Save)"
\treset_btn.tooltip_text = "Deletes the main save file and reloads a clean Day 1 empire from world_seed.json (snapshots are kept)."
\treset_btn.pressed.connect(func() -> void:
\t\tSaveManager.reset_new_game()
\t\t_cmd_status.text = "Fresh game started."
\t\trefresh()
\t\tstate_changed.emit())
\tvbox.add_child(reset_btn)

func _make_hint(text_value: String) -> Label:
\tvar lbl: Label = Label.new()
\tlbl.text = text_value
\tlbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
\tlbl.add_theme_color_override("font_color", Color(0.68, 0.76, 0.86))
\treturn lbl

func _make_slider(min_v: float, max_v: float, step_v: float, cb: Callable) -> HSlider:
\tvar sl: HSlider = HSlider.new()
\tsl.min_value = min_v
\tsl.max_value = max_v
\tsl.step = step_v
\tsl.value_changed.connect(cb)
\treturn sl

func _on_command_submitted(raw_cmd: String) -> void:
\t_cmd_status.text = SimulationManager.execute_debug_command(raw_cmd)
\t_cmd_input.text = ""
\trefresh()
\tstate_changed.emit()

func refresh() -> void:
\t_syncing = true
\t_dirty_slider.value = clampf(float(SimulationManager.cash_dirty), 0.0, _dirty_slider.max_value)
\t_clean_slider.value = clampf(float(SimulationManager.cash_clean), 0.0, _clean_slider.max_value)
\t_rep_slider.value = clampf(float(SimulationManager.reputation), 0.0, _rep_slider.max_value)
\tvar avg_heat: float = 0.0
\tif not SimulationManager.countries.is_empty():
\t\tvar c0: CountryData = SimulationManager.countries.values()[0]
\t\tavg_heat = c0.active_heat
\t_heat_slider.value = clampf(avg_heat, 0.0, 100.0)
\t_god_toggle.button_pressed = SimulationManager.debug_god_mode
\t_ohk_toggle.button_pressed = SimulationManager.debug_one_hit_kill
\t_autosave_toggle.button_pressed = SimulationManager.auto_save_daily
\t_quest_option.selected = clampi(SimulationManager.quest_step, 0, SimulationManager.QUEST_STEPS.size() - 1)
\t_syncing = false
\t_refresh_slider_labels()
\t_refresh_flags()
\t_refresh_snapshots()

func _refresh_slider_labels() -> void:
\t_dirty_label.text = "Dirty Cash: $%d" % SimulationManager.cash_dirty
\t_clean_label.text = "Clean Cash: $%d" % SimulationManager.cash_clean
\t_rep_label.text = "Reputation: %d" % SimulationManager.reputation
\tvar h: float = 0.0
\tif not SimulationManager.countries.is_empty():
\t\th = (SimulationManager.countries.values()[0] as CountryData).active_heat
\t_heat_label.text = "All District Heat: %.0f" % h

func _refresh_flags() -> void:
\tfor c: Node in _flags_box.get_children(): c.queue_free()
\tfor fk: String in SimulationManager.DEFAULT_STORY_FLAGS:
\t\tvar on: bool = SimulationManager.get_story_flag(fk)
\t\tvar fb: Button = Button.new()
\t\tfb.text = "[%s] %s" % ["ON" if on else "OFF", fk]
\t\tfb.tooltip_text = str(SimulationManager.STORY_FLAG_DESCRIPTIONS.get(fk, "Story progression flag."))
\t\tvar key: String = fk
\t\tfb.pressed.connect(func() -> void:
\t\t\tSimulationManager.set_story_flag(key, not SimulationManager.get_story_flag(key))
\t\t\t_refresh_flags())
\t\t_flags_box.add_child(fb)

func _refresh_snapshots() -> void:
\tfor c: Node in _snap_list.get_children(): c.queue_free()
\tfor nm: String in SaveManager.list_snapshots():
\t\tvar row: HBoxContainer = HBoxContainer.new()
\t\tvar lbl: Label = Label.new()
\t\tlbl.text = nm
\t\tlbl.size_flags_horizontal = Control.SIZE_EXPAND_FILL
\t\trow.add_child(lbl)
\t\tvar load_b: Button = Button.new()
\t\tload_b.text = "Load"
\t\tload_b.tooltip_text = "Restore this snapshot state immediately."
\t\tvar sname: String = nm
\t\tload_b.pressed.connect(func() -> void:
\t\t\tSaveManager.load_snapshot(sname)
\t\t\t_cmd_status.text = "Restored '%s'." % sname
\t\t\trefresh()
\t\t\tstate_changed.emit())
\t\trow.add_child(load_b)
\t\tvar del_b: Button = Button.new()
\t\tdel_b.text = "Del"
\t\tdel_b.tooltip_text = "Permanently delete this saved snapshot."
\t\tdel_b.pressed.connect(func() -> void:
\t\t\tSaveManager.delete_snapshot(sname)
\t\t\t_refresh_snapshots())
\t\trow.add_child(del_b)
\t\t_snap_list.add_child(row)
`;

  const sfxPlayerGd = `extends Node

var muted: bool = false
var _player: AudioStreamPlayer = null
var _playback: AudioStreamGeneratorPlayback = null
var _sample_rate: float = 22050.0

func _ready() -> void:
\t_player = AudioStreamPlayer.new()
\tvar gen: AudioStreamGenerator = AudioStreamGenerator.new()
\tgen.mix_rate = _sample_rate
\tgen.buffer_length = 0.5
\t_player.stream = gen
\t_player.volume_db = -10.0
\tadd_child(_player)

func toggle_mute() -> bool:
\tmuted = not muted
\treturn muted

func play_tone(freq_hz: float, duration_s: float = 0.08, gain: float = 0.25) -> void:
\tif muted or _player == null:
\t\treturn
\tif not _player.playing:
\t\t_player.play()
\t_playback = _player.get_stream_playback() as AudioStreamGeneratorPlayback
\tif _playback == null:
\t\treturn
\tvar frames: int = mini(_playback.get_frames_available(), int(_sample_rate * duration_s))
\tvar phase: float = 0.0
\tvar inc: float = freq_hz / _sample_rate
\tfor i: int in range(frames):
\t\tvar env: float = 1.0 - (float(i) / maxf(1.0, float(frames)))
\t\tvar sample: float = sin(phase * TAU) * gain * env
\t\t_playback.push_frame(Vector2(sample, sample))
\t\tphase = fmod(phase + inc, 1.0)

func play_click() -> void:
\tplay_tone(520.0, 0.045, 0.16)

func play_cash() -> void:
\tplay_tone(784.0, 0.08, 0.22)
\tplay_tone(1046.5, 0.11, 0.20)

func play_alert() -> void:
\tplay_tone(240.0, 0.12, 0.28)
\tplay_tone(185.0, 0.14, 0.26)

func play_victory() -> void:
\tplay_tone(523.25, 0.09, 0.22)
\tplay_tone(659.25, 0.09, 0.22)
\tplay_tone(783.99, 0.14, 0.24)

func play_busted() -> void:
\tplay_tone(160.0, 0.18, 0.30)
\tplay_tone(110.0, 0.22, 0.30)
`;

  return {
    'scripts/audio/sfx_player.gd': sfxPlayerGd,
    'scripts/ui/main_controller.gd': mainControllerGd,
    'scripts/ui/debug_menu.gd': debugMenuGd,
    'scenes/main/Main.tscn': mainTscn,
  };
}
