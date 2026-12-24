// Modular GDScript section 1/3 for 3D Nightfall Survivor (Godot 4.8):
// Constants, hero presets, loot tables, upgrade pool, state vars, textures, materials, environment & arena.

export interface Survivor3dPalette {
  skyTop: string;
  skyHorizon: string;
  groundBottom: string;
  moonColor: string;
  moonEnergy: string;
  fogColor: string;
  fogDensity: string;
  ambientColor: string;
  ambientEnergy: string;
  brazierColor: string;
  clearColor: string;
  label: string;
}

export function buildSurvivor3dDataSection(
  title: string,
  spawnInterval: number,
  enemySpeedScale: number,
  pal: Survivor3dPalette,
): string {
  return `extends Node3D

# ${title} — 3D PBR Gothic Action-RPG Survivor (Godot 4.8)
# Atmosphere: ${pal.label}
# Controls: WASD Move · Q/E or Right-Drag Rotate · Scroll Zoom · Space/Shift Dash · I/Tab Stats & Gear · 1/2/3 Choices · Esc/P Pause.

const BASE_SPAWN_INTERVAL: float = ${spawnInterval.toFixed(2)}
const ENEMY_SPEED_SCALE: float = ${enemySpeedScale.toFixed(2)}
const MAX_ENEMIES: int = 115
const ARENA_HALF: float = 38.0
const CAMERA_DIST_DEFAULT: float = 14.5
const CAMERA_DIST_MIN: float = 8.5
const CAMERA_DIST_MAX: float = 24.0
const CAMERA_LOOK_HEIGHT: float = 1.0
const MAX_CHESTS: int = 5
const CHEST_SPAWN_INTERVAL: float = 26.0

# Loaded procedural PBR textures
var tex_cobble_albedo: Texture2D
var tex_cobble_normal: Texture2D
var tex_cobble_rough: Texture2D
var tex_wall_albedo: Texture2D
var tex_wall_normal: Texture2D
var tex_metal_albedo: Texture2D

# Shared materials & meshes
var mat_bolt: StandardMaterial3D
var mat_orb: StandardMaterial3D
var mat_fire: StandardMaterial3D
var mat_fire_ring: StandardMaterial3D
var mat_ice: StandardMaterial3D
var mat_ice_cube: StandardMaterial3D
var mat_lightning: StandardMaterial3D
var mat_shield: StandardMaterial3D
var mat_shield_ring: StandardMaterial3D
var mat_meteor: StandardMaterial3D
var mat_rune_red: StandardMaterial3D
var mat_turret: StandardMaterial3D
var mat_magnet: StandardMaterial3D
var mat_poison: StandardMaterial3D
var mat_poison_ring: StandardMaterial3D
var mat_gravity: StandardMaterial3D
var mat_chrono_ring: StandardMaterial3D
var mat_doom_ring: StandardMaterial3D
var mat_barrel: StandardMaterial3D
var mat_crystal: StandardMaterial3D
var mat_gem: StandardMaterial3D
var mat_gem_big: StandardMaterial3D
var mat_heart: StandardMaterial3D
var mat_nova: StandardMaterial3D
var mat_spark_gold: StandardMaterial3D
var mat_spark_red: StandardMaterial3D
var mat_spark_cyan: StandardMaterial3D
var mat_spark_orange: StandardMaterial3D
var mat_spark_purple: StandardMaterial3D
var mat_bat_body: StandardMaterial3D
var mat_bat_wing: StandardMaterial3D
var mat_brute_armor: StandardMaterial3D
var mat_brute_horn: StandardMaterial3D
var mat_wraith_cloak: StandardMaterial3D
var mat_boss_armor: StandardMaterial3D
var mat_boss_glow: StandardMaterial3D
var mat_eye_yellow: StandardMaterial3D
var mat_eye_rose: StandardMaterial3D
var mat_hit_flash: StandardMaterial3D
var mat_burn_flash: StandardMaterial3D
var mat_freeze_tint: StandardMaterial3D
var mat_stone: StandardMaterial3D
var mat_metal: StandardMaterial3D
var mat_wood: StandardMaterial3D
var mat_gold_trim: StandardMaterial3D
var mat_flame: StandardMaterial3D
var mat_rarity_green: StandardMaterial3D
var mat_rarity_blue: StandardMaterial3D
var mat_rarity_epic: StandardMaterial3D
var mat_rarity_golden: StandardMaterial3D

var mesh_bolt: CylinderMesh
var mesh_orb: BoxMesh
var mesh_sphere: SphereMesh
var mesh_ice_shard: PrismMesh
var mesh_ice_cube: BoxMesh
var mesh_gem: PrismMesh
var mesh_heart: SphereMesh
var mesh_spark: BoxMesh
var mesh_nova_ring: TorusMesh
var mesh_beam: CylinderMesh
var mesh_box: BoxMesh

# World & player nodes
var world_entities: Node3D
var fx_layer: Node3D
var player: Node3D
var player_body: Node3D
var player_cape: MeshInstance3D
var player_leg_l: MeshInstance3D
var player_leg_r: MeshInstance3D
var player_ring: MeshInstance3D
var player_ring_mat: StandardMaterial3D
var player_shield_node: MeshInstance3D
var player_shield_ring: MeshInstance3D
var player_lantern: OmniLight3D
var camera: Camera3D
var camera_base_pos: Vector3 = Vector3(0.0, 13.34, 14.5)
var camera_yaw: float = 0.0
var camera_distance: float = CAMERA_DIST_DEFAULT
var camera_dragging: bool = false
var dust_particles: CPUParticles3D
var brazier_lights: Array[Dictionary] = []
var level_pillar_node: MeshInstance3D
var level_pillar_life: float = 0.0

# HUD nodes
var hud_layer: CanvasLayer
var hud_root: Control
var hp_bar: ProgressBar
var shield_bar: ProgressBar
var dash_bar: ProgressBar
var xp_bar: ProgressBar
var stats_label: Label
var timer_label: Label
var weapon_label: Label
var ability_bar_label: Label
var controls_hint_label: Label
var boss_panel: PanelContainer
var boss_bar: ProgressBar
var boss_label: Label
var banner_label: Label
var banner_life: float = 0.0
var radar_control: Control
var hero_select_panel: PanelContainer
var hero_preview_label: Label
var level_panel: PanelContainer
var level_buttons: Array[Button] = []
var level_reroll_btn: Button
var loot_panel: PanelContainer
var loot_title_label: Label
var loot_body_label: Label
var loot_equip_btn: Button
var loot_salvage_btn: Button
var stats_panel: PanelContainer
var stats_left_label: Label
var stats_right_label: Label
var pause_panel: PanelContainer
var gameover_panel: PanelContainer
var gameover_label: Label

# Hero presets: advantage & disadvantage baked into starter stats & abilities
var hero_order: Array[String] = ["wizard", "robot", "knight", "rogue"]
var hero_defs: Dictionary = {
	"wizard": {
		"name": "Wizard",
		"role": "Arcane Caster",
		"color": Color(0.62, 0.36, 1.0),
		"pros": "High Spell Power · Fast CDs · Starts Fireball & Frost",
		"cons": "Low HP & Low Defense",
		"max_hp": 85.0, "defense": 4.0, "strength": 8.0, "spell_power": 24.0,
		"speed": 8.4, "crit_chance": 14.0, "cdr": 14.0, "dodge": 4.0,
		"hp_regen": 0.4, "magnet": 5.6, "thorns": 0.0,
		"dash_charges": 1, "dash_dmg": 0.0, "dash_dist": 1.0,
		"bolts": 1, "orbs": 0, "nova": 0, "fire": 1, "ice": 1,
		"lightning": 0, "shield": 0, "meteor": 0, "turret": 0,
	},
	"robot": {
		"name": "Titan Robot",
		"role": "Armored Tank",
		"color": Color(0.28, 0.82, 0.92),
		"pros": "Huge HP · High Defense · Shield & Thorns",
		"cons": "Lower Base Damage · Slower Move",
		"max_hp": 195.0, "defense": 24.0, "strength": 10.0, "spell_power": 9.0,
		"speed": 7.1, "crit_chance": 6.0, "cdr": 0.0, "dodge": 2.0,
		"hp_regen": 1.4, "magnet": 4.8, "thorns": 14.0,
		"dash_charges": 1, "dash_dmg": 12.0, "dash_dist": 0.92,
		"bolts": 1, "orbs": 1, "nova": 0, "fire": 0, "ice": 0,
		"lightning": 0, "shield": 1, "meteor": 0, "turret": 1,
	},
	"knight": {
		"name": "Knight",
		"role": "Vanguard Bruiser",
		"color": Color(0.32, 0.62, 0.98),
		"pros": "High Strength · Twin Blades · Nova & Good HP",
		"cons": "Moderate CDs · Lower Spell Power",
		"max_hp": 145.0, "defense": 14.0, "strength": 22.0, "spell_power": 11.0,
		"speed": 8.0, "crit_chance": 12.0, "cdr": 4.0, "dodge": 5.0,
		"hp_regen": 0.9, "magnet": 4.9, "thorns": 5.0,
		"dash_charges": 1, "dash_dmg": 10.0, "dash_dist": 1.0,
		"bolts": 1, "orbs": 2, "nova": 1, "fire": 0, "ice": 0,
		"lightning": 0, "shield": 0, "meteor": 0, "turret": 0,
	},
	"rogue": {
		"name": "Rogue",
		"role": "Shadow Striker",
		"color": Color(0.24, 0.92, 0.56),
		"pros": "Highest Speed & Crit · 2x Dash w/ DMG · Lightning",
		"cons": "Fragile HP & Low Defense",
		"max_hp": 96.0, "defense": 6.0, "strength": 16.0, "spell_power": 12.0,
		"speed": 9.9, "crit_chance": 26.0, "cdr": 10.0, "dodge": 14.0,
		"hp_regen": 0.4, "magnet": 5.8, "thorns": 0.0,
		"dash_charges": 2, "dash_dmg": 28.0, "dash_dist": 1.18,
		"bolts": 2, "orbs": 0, "nova": 0, "fire": 0, "ice": 0,
		"lightning": 1, "shield": 0, "meteor": 0, "turret": 0,
	},
}

# Loot definitions: 5 slots, 4 rarities (exact stat roll counts requested)
var gear_slots: Array[String] = ["chest", "boots", "weapon", "gauntlets", "legs"]
var gear_slot_names: Dictionary = {
	"chest": "Chest Armour",
	"boots": "Boots",
	"weapon": "Weapon",
	"gauntlets": "Gauntlets",
	"legs": "Leg Armour",
}
var gear_slot_bases: Dictionary = {
	"chest": ["Cuirass", "Brigandine", "Aegis Plate", "Mantle"],
	"boots": ["Greaves", "Striders", "Treads", "Sabatons"],
	"weapon": ["Blade", "Halberd", "Scepter", "Fang"],
	"gauntlets": ["Grips", "Vambraces", "Claws", "Fists"],
	"legs": ["Legplates", "Chausses", "Tassets", "Kilt"],
}
var rarity_defs: Dictionary = {
	"green": {"name": "Uncommon", "color": Color(0.26, 0.92, 0.44), "min_rolls": 1, "max_rolls": 2, "scale": 1.0},
	"blue": {"name": "Rare", "color": Color(0.32, 0.68, 1.0), "min_rolls": 3, "max_rolls": 5, "scale": 1.18},
	"epic": {"name": "Epic", "color": Color(0.76, 0.36, 1.0), "min_rolls": 6, "max_rolls": 8, "scale": 1.38},
	"golden": {"name": "Golden", "color": Color(1.0, 0.82, 0.24), "min_rolls": 9, "max_rolls": 15, "scale": 1.62},
}
var stat_pool: Array[Dictionary] = [
	{"id": "max_hp", "label": "Max HP", "min": 10.0, "max": 24.0, "suffix": ""},
	{"id": "defense", "label": "Defense", "min": 2.0, "max": 5.0, "suffix": ""},
	{"id": "strength", "label": "Strength", "min": 2.0, "max": 6.0, "suffix": ""},
	{"id": "spell_power", "label": "Spell Power", "min": 2.0, "max": 6.0, "suffix": ""},
	{"id": "speed", "label": "Move Speed", "min": 0.2, "max": 0.55, "suffix": ""},
	{"id": "crit_chance", "label": "Crit Chance", "min": 1.5, "max": 3.5, "suffix": "%"},
	{"id": "cdr", "label": "Cooldown Red.", "min": 1.5, "max": 3.5, "suffix": "%"},
	{"id": "dodge", "label": "Dodge", "min": 1.0, "max": 3.0, "suffix": "%"},
	{"id": "hp_regen", "label": "HP Regen", "min": 0.25, "max": 0.75, "suffix": "/s"},
	{"id": "magnet", "label": "Magnet", "min": 0.4, "max": 1.1, "suffix": "m"},
	{"id": "thorns", "label": "Thorns", "min": 3.0, "max": 8.0, "suffix": ""},
]

var equipped_gear: Dictionary = {}
var pending_loot: Dictionary = {}

# Active hero & computed stats
var selected_hero_id: String = "knight"
var base_stats: Dictionary = {}
var bonus_stats: Dictionary = {}
var total_stats: Dictionary = {}
var level_stats: Dictionary = {}

# Player runtime state
var player_pos: Vector3 = Vector3.ZERO
var player_facing: float = 0.0
var player_hp: float = 145.0
var player_max_hp: float = 145.0
var player_speed: float = 8.0
var player_defense: float = 14.0
var player_strength: float = 22.0
var player_spell_power: float = 11.0
var player_crit_chance: float = 12.0
var player_cdr: float = 4.0
var player_dodge: float = 5.0
var player_hp_regen: float = 0.9
var player_thorns: float = 5.0
var magnet_radius: float = 4.9
var player_invuln: float = 0.0
var player_hit_flash: float = 0.0
var walk_phase: float = 0.0
var camera_shake: float = 0.0

# Dash state & upgrades
var dash_charges_max: int = 1
var dash_charges: int = 1
var dash_regen_timer: float = 0.0
var dash_cooldown_base: float = 2.4
var dash_timer: float = 0.0
var dash_dir: Vector3 = Vector3.FORWARD
var dash_distance_mult: float = 1.0
var dash_damage_base: float = 0.0
var dash_nova_level: int = 0
var dash_hit_ids: Dictionary = {}

# Shield state
var shield_level: int = 0
var shield_hp: float = 0.0
var shield_max_hp: float = 0.0
var shield_regen_cd: float = 0.0
var shield_thorns_dmg: float = 0.0

# Mode & progression state
var level: int = 1
var xp: float = 0.0
var xp_to_next: float = 10.0
var kills: int = 0
var elapsed_time: float = 0.0
var spawn_timer: float = 0.4
var chest_timer: float = 24.0
var next_boss_time: float = 52.0
var boss_active_hp: float = -1.0
var boss_active_max_hp: float = 1.0
var magnet_all_timer: float = 0.0

var is_hero_select: bool = true
var is_leveling_up: bool = false
var is_loot_open: bool = false
var is_stats_open: bool = false
var is_paused: bool = false
var is_game_over: bool = false
var current_choices: Array[Dictionary] = []

# Multi-ability levels & independent cooldown timers
var bolt_count: int = 1
var bolt_damage: float = 20.0
var bolt_cooldown: float = 0.56
var bolt_speed: float = 26.0
var bolt_pierce: int = 0
var fire_timer: float = 0.25

var orb_count: int = 1
var orb_angle: float = 0.0
var orb_radius: float = 2.75
var orb_damage: float = 22.0

var nova_level: int = 0
var nova_cooldown: float = 4.2
var nova_radius: float = 5.6
var nova_damage: float = 40.0
var nova_timer: float = 2.5

var fireball_level: int = 0
var fireball_cd: float = 2.6
var fireball_timer: float = 1.2

var ice_level: int = 0
var ice_cd: float = 2.4
var ice_timer: float = 1.5

var lightning_level: int = 0
var lightning_cd: float = 2.9
var lightning_timer: float = 1.8

var meteor_level: int = 0
var meteor_cd: float = 5.2
var meteor_timer: float = 3.2

var turret_level: int = 0
var turret_cd: float = 9.0
var turret_timer: float = 2.0

# Modular spellcrafting, elemental reactions, pacts & time/space engines
var mod_split_level: int = 0
var mod_bounce_level: int = 0
var mod_giant_level: int = 0
var mod_parasite_level: int = 0
var poison_level: int = 0
var poison_cd: float = 2.8
var poison_timer: float = 1.6
var corpse_harvest_level: int = 0
var gravity_level: int = 0
var gravity_cd: float = 7.2
var gravity_timer: float = 3.0
var chrono_level: int = 0
var chrono_cd: float = 11.5
var chrono_timer: float = 4.0
var chrono_active_timer: float = 0.0
var doom_level: int = 0
var doom_cd: float = 6.0
var doom_timer: float = 2.6
var crit_dmg_mult: float = 1.85
var xp_mult: float = 1.0
var greed_risk_mult: float = 1.0
var loot_luck_bonus: float = 0.0
var level_reroll_count: int = 0
var hazard_timer: float = 12.0

# Entity pools
var enemies: Array[Dictionary] = []
var projectiles: Array[Dictionary] = []
var gems: Array[Dictionary] = []
var hearts: Array[Dictionary] = []
var magnet_orbs: Array[Dictionary] = []
var chests: Array[Dictionary] = []
var loot_drops: Array[Dictionary] = []
var turrets: Array[Dictionary] = []
var meteors: Array[Dictionary] = []
var wells: Array[Dictionary] = []
var hazards: Array[Dictionary] = []
var orb_nodes: Array[Node3D] = []
var popups: Array[Dictionary] = []
var bursts: Array[Dictionary] = []
var fx_rings: Array[Dictionary] = []
var fx_beams: Array[Dictionary] = []
var player_tint_meshes: Array[MeshInstance3D] = []
var player_base_mats: Array[StandardMaterial3D] = []

var upgrade_pool: Array[Dictionary] = [
	{"id": "multishot", "title": "Silver Volley (+1 Bolt)", "desc": "Fire an extra auto-aimed lance (scales w/ Strength)."},
	{"id": "rapid", "title": "Quickdraw (-15% Bolt CD)", "desc": "Fire silver bolts significantly faster."},
	{"id": "pierce", "title": "Piercing Steel (+1 Pierce)", "desc": "Bolts pierce through another enemy."},
	{"id": "mod_split", "title": "MOD: Prism Splitter", "desc": "Projectiles split into perpendicular side shots on hit!"},
	{"id": "mod_bounce", "title": "MOD: Ricochet Sigil", "desc": "Projectiles bounce to nearby enemies (+1 bounce)."},
	{"id": "mod_giant", "title": "MOD: Horizon Lance", "desc": "Larger shots deal massive bonus DMG by distance traveled."},
	{"id": "mod_parasite", "title": "MOD: On-Kill Parasite", "desc": "Slain foes spawn seeking venom shards & corpse blasts!"},
	{"id": "orb", "title": "Lantern Blade (+1 Orb)", "desc": "Add a spinning blade around your hero."},
	{"id": "nova", "title": "Consecrated Nova (+1 LVL)", "desc": "Expanding golden shockwave (Spell Power)."},
	{"id": "fireball", "title": "Fireball Spell (+1 LVL)", "desc": "Explosive magma + Burn (combos: Ice=MELT, Poison=IGNITE!)."},
	{"id": "ice", "title": "Glacial Shard (+1 LVL)", "desc": "Piercing ice SLOW/FREEZE (combos: Fire=MELT, Ltng=CONDUCT!)."},
	{"id": "lightning", "title": "Chain Lightning (+1 LVL)", "desc": "Arcing bolts stun foes (combos: Ice=SUPERCONDUCT!)."},
	{"id": "poison", "title": "Blight Cloud (+1 LVL)", "desc": "Toxic bolts & puddles (combos: Fire=IGNITION BLAST!)."},
	{"id": "shield", "title": "Aegis Shield (+1 LVL)", "desc": "Orbiting barrier absorbs hits & reflects DMG."},
	{"id": "meteor", "title": "Meteor Strike (+1 LVL)", "desc": "Call down flaming sky rocks on enemy packs."},
	{"id": "turret", "title": "Arcane Turret (+1 LVL)", "desc": "Deploy glowing pylon that fires bolts for 8s."},
	{"id": "gravity", "title": "SPACE: Gravity Well", "desc": "Swirling vortex pulls hordes into tight AoE kill zones!"},
	{"id": "chrono", "title": "TIME: Chrono Warp", "desc": "Slow all enemies 70% & speed up your cooldowns 40%!"},
	{"id": "doom", "title": "TIME: Doom Mark", "desc": "Marks foes: execute below 35% HP to ERASE from time!"},
	{"id": "corpse_harvest", "title": "TRAIT: Corpse Harvest", "desc": "Near deaths heal +1.5 HP & burst bone shards at foes."},
	{"id": "dash_dmg", "title": "Blazing Dash (+DMG & Nova)", "desc": "Dashing damages & shocks enemies along your path."},
	{"id": "dash_charges", "title": "Fleet Dash (+1 Charge)", "desc": "Store an extra dash charge & travel further."},
	{"id": "dash_cd", "title": "Swift Dash (-20% CD & +Dist)", "desc": "Recharge dashes faster & reach further."},
	{"id": "magnet", "title": "Arcane Magnet (+2.6m Pull)", "desc": "Greatly expand XP gem & pickup magnet radius."},
	{"id": "pact_blood", "title": "PACT: Blood Tithe [RISK]", "desc": "FULL HEAL + +14 STR & +14 SP | COST: -18% Max HP!"},
	{"id": "pact_glass", "title": "PACT: Glass Cannon [RISK]", "desc": "+70% Crit DMG & +1 Bolt | COST: -50% Defense!"},
	{"id": "pact_greed", "title": "PACT: Reckless Greed [RISK]", "desc": "+55% XP & Higher Loot Odds | COST: Foes +20% Faster!"},
	{"id": "stat_str", "title": "Titan Strength (+6 STR)", "desc": "Boost physical bolts, blades & dash damage."},
	{"id": "stat_int", "title": "Arcane Might (+7 Spell)", "desc": "Boost fire, ice, lightning, poison, nova & meteor."},
	{"id": "stat_def", "title": "Iron Bastion (+6 DEF, +25 HP)", "desc": "Tougher armor, higher HP & +5 Thorns."},
	{"id": "stat_crit", "title": "Razor Focus (+6% Crit, +4% CDR)", "desc": "Higher crits & faster ability cooldowns."},
	{"id": "stat_spd", "title": "Windwalker (+10% SPD, +4% Dodge)", "desc": "Move faster and evade incoming hits."},
]

func _ready() -> void:
	randomize()
	RenderingServer.set_default_clear_color(${pal.clearColor})
	_load_textures()
	_build_materials()
	_build_environment()
	_build_arena()
	_build_player()
	_build_fx_helpers()
	_build_hud()
	_apply_hero_preset(selected_hero_id, true)
	_open_hero_select()

func _load_texture(res_path: String, fallback_color: Color) -> Texture2D:
	if ResourceLoader.exists(res_path):
		var loaded := load(res_path) as Texture2D
		if loaded != null:
			return loaded
	var abs_path: String = ProjectSettings.globalize_path(res_path)
	if FileAccess.file_exists(abs_path):
		var img := Image.load_from_file(abs_path)
		if img != null and not img.is_empty():
			return ImageTexture.create_from_image(img)
	var fallback := Image.create_empty(16, 16, false, Image.FORMAT_RGBA8)
	fallback.fill(fallback_color)
	return ImageTexture.create_from_image(fallback)

func _load_textures() -> void:
	tex_cobble_albedo = _load_texture("res://assets/cobble_albedo.png", Color(0.19, 0.22, 0.27))
	tex_cobble_normal = _load_texture("res://assets/cobble_normal.png", Color(0.5, 0.5, 1.0))
	tex_cobble_rough = _load_texture("res://assets/cobble_roughness.png", Color(0.75, 0.75, 0.75))
	tex_wall_albedo = _load_texture("res://assets/stone_wall_albedo.png", Color(0.28, 0.30, 0.35))
	tex_wall_normal = _load_texture("res://assets/stone_wall_normal.png", Color(0.5, 0.5, 1.0))
	tex_metal_albedo = _load_texture("res://assets/metal_albedo.png", Color(0.32, 0.34, 0.38))

func _make_emissive_mat(albedo: Color, emission: Color, energy: float, rough: float = 0.25, metal: float = 0.1) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = albedo
	m.emission_enabled = true
	m.emission = emission
	m.emission_energy_multiplier = energy
	m.roughness = rough
	m.metallic = metal
	return m

func _make_alpha_emissive_mat(albedo: Color, emission: Color, energy: float) -> StandardMaterial3D:
	var m := _make_emissive_mat(albedo, emission, energy, 0.2, 0.1)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	return m

func _build_materials() -> void:
	mat_stone = StandardMaterial3D.new()
	mat_stone.albedo_texture = tex_wall_albedo
	mat_stone.normal_enabled = true
	mat_stone.normal_texture = tex_wall_normal
	mat_stone.normal_scale = 1.15
	mat_stone.roughness = 0.85
	mat_stone.uv1_scale = Vector3(1.5, 2.2, 1.5)

	mat_metal = StandardMaterial3D.new()
	mat_metal.albedo_texture = tex_metal_albedo
	mat_metal.metallic = 0.82
	mat_metal.roughness = 0.34

	mat_wood = StandardMaterial3D.new()
	mat_wood.albedo_color = Color(0.34, 0.2, 0.11)
	mat_wood.roughness = 0.82

	mat_gold_trim = StandardMaterial3D.new()
	mat_gold_trim.albedo_color = Color(0.95, 0.76, 0.24)
	mat_gold_trim.metallic = 0.88
	mat_gold_trim.roughness = 0.22
	mat_gold_trim.emission_enabled = true
	mat_gold_trim.emission = Color(0.65, 0.45, 0.1)
	mat_gold_trim.emission_energy_multiplier = 0.4

	mat_flame = _make_emissive_mat(Color(1.0, 0.78, 0.32), ${pal.brazierColor}, 3.6, 0.2, 0.0)
	mat_bolt = _make_emissive_mat(Color(0.95, 0.98, 1.0), Color(0.45, 0.86, 1.0), 3.4, 0.15, 0.4)
	mat_orb = _make_emissive_mat(Color(0.75, 0.95, 1.0), Color(0.22, 0.78, 1.0), 2.9, 0.18, 0.6)
	mat_fire = _make_emissive_mat(Color(1.0, 0.56, 0.16), Color(1.0, 0.36, 0.08), 3.8, 0.2, 0.0)
	mat_fire_ring = _make_alpha_emissive_mat(Color(1.0, 0.44, 0.1, 0.75), Color(1.0, 0.34, 0.06), 3.4)
	mat_ice = _make_emissive_mat(Color(0.68, 0.95, 1.0), Color(0.22, 0.78, 1.0), 3.2, 0.1, 0.3)
	mat_ice_cube = _make_alpha_emissive_mat(Color(0.5, 0.9, 1.0, 0.46), Color(0.25, 0.82, 1.0), 1.8)
	mat_lightning = _make_emissive_mat(Color(0.9, 0.98, 1.0), Color(0.42, 0.88, 1.0), 4.6, 0.1, 0.0)
	mat_shield = _make_alpha_emissive_mat(Color(0.32, 0.82, 1.0, 0.18), Color(0.28, 0.82, 1.0), 2.1)
	mat_shield_ring = _make_alpha_emissive_mat(Color(0.42, 0.92, 1.0, 0.78), Color(0.36, 0.88, 1.0), 2.8)
	mat_meteor = _make_emissive_mat(Color(0.42, 0.16, 0.12), Color(1.0, 0.32, 0.06), 3.6, 0.65, 0.1)
	mat_rune_red = _make_alpha_emissive_mat(Color(1.0, 0.18, 0.14, 0.68), Color(1.0, 0.14, 0.1), 2.8)
	mat_turret = _make_emissive_mat(Color(0.38, 0.72, 1.0), Color(0.26, 0.66, 1.0), 2.8, 0.2, 0.5)
	mat_magnet = _make_emissive_mat(Color(0.32, 0.96, 1.0), Color(0.28, 0.95, 1.0), 3.8, 0.1, 0.4)
	mat_poison = _make_emissive_mat(Color(0.36, 0.96, 0.24), Color(0.22, 0.88, 0.14), 3.2, 0.2, 0.0)
	mat_poison_ring = _make_alpha_emissive_mat(Color(0.3, 0.92, 0.22, 0.72), Color(0.22, 0.85, 0.16), 2.6)
	mat_gravity = _make_alpha_emissive_mat(Color(0.56, 0.18, 0.96, 0.76), Color(0.48, 0.1, 0.92), 3.4)
	mat_chrono_ring = _make_alpha_emissive_mat(Color(0.96, 0.84, 0.34, 0.55), Color(0.92, 0.76, 0.22), 2.6)
	mat_doom_ring = _make_alpha_emissive_mat(Color(1.0, 0.2, 0.34, 0.85), Color(1.0, 0.12, 0.28), 3.2)
	mat_barrel = _make_emissive_mat(Color(0.68, 0.16, 0.12), Color(0.45, 0.08, 0.04), 0.7, 0.6, 0.1)
	mat_crystal = _make_alpha_emissive_mat(Color(0.48, 0.92, 1.0, 0.82), Color(0.26, 0.82, 1.0), 2.2)
	mat_gem = _make_emissive_mat(Color(0.24, 0.96, 0.64), Color(0.16, 0.92, 0.56), 2.4, 0.15, 0.2)
	mat_gem_big = _make_emissive_mat(Color(0.38, 0.84, 1.0), Color(0.28, 0.76, 1.0), 3.0, 0.12, 0.3)
	mat_heart = _make_emissive_mat(Color(0.98, 0.22, 0.28), Color(0.98, 0.18, 0.24), 2.6, 0.2, 0.1)
	mat_nova = _make_alpha_emissive_mat(Color(0.98, 0.86, 0.42, 0.78), Color(1.0, 0.78, 0.28), 3.2)

	mat_spark_gold = _make_emissive_mat(Color(1.0, 0.9, 0.4), Color(1.0, 0.78, 0.22), 3.2)
	mat_spark_red = _make_emissive_mat(Color(1.0, 0.34, 0.28), Color(0.96, 0.2, 0.18), 2.8)
	mat_spark_cyan = _make_emissive_mat(Color(0.42, 0.92, 1.0), Color(0.26, 0.84, 1.0), 3.0)
	mat_spark_orange = _make_emissive_mat(Color(1.0, 0.58, 0.18), Color(1.0, 0.4, 0.08), 3.4)
	mat_spark_purple = _make_emissive_mat(Color(0.84, 0.44, 1.0), Color(0.72, 0.26, 1.0), 3.2)

	mat_rarity_green = _make_alpha_emissive_mat(Color(0.26, 0.92, 0.44, 0.72), Color(0.2, 0.9, 0.38), 2.6)
	mat_rarity_blue = _make_alpha_emissive_mat(Color(0.32, 0.68, 1.0, 0.72), Color(0.22, 0.62, 1.0), 2.8)
	mat_rarity_epic = _make_alpha_emissive_mat(Color(0.76, 0.36, 1.0, 0.75), Color(0.68, 0.24, 1.0), 3.1)
	mat_rarity_golden = _make_alpha_emissive_mat(Color(1.0, 0.82, 0.24, 0.82), Color(1.0, 0.74, 0.12), 3.8)

	mat_bat_body = StandardMaterial3D.new()
	mat_bat_body.albedo_color = Color(0.28, 0.08, 0.12)
	mat_bat_body.roughness = 0.55

	mat_bat_wing = StandardMaterial3D.new()
	mat_bat_wing.albedo_color = Color(0.56, 0.11, 0.16)
	mat_bat_wing.roughness = 0.65

	mat_brute_armor = StandardMaterial3D.new()
	mat_brute_armor.albedo_color = Color(0.28, 0.16, 0.38)
	mat_brute_armor.metallic = 0.55
	mat_brute_armor.roughness = 0.42

	mat_brute_horn = StandardMaterial3D.new()
	mat_brute_horn.albedo_color = Color(0.86, 0.84, 0.76)
	mat_brute_horn.roughness = 0.45

	mat_wraith_cloak = _make_alpha_emissive_mat(Color(0.18, 0.58, 0.68, 0.72), Color(0.16, 0.68, 0.82), 1.4)

	mat_boss_armor = StandardMaterial3D.new()
	mat_boss_armor.albedo_color = Color(0.16, 0.07, 0.12)
	mat_boss_armor.metallic = 0.78
	mat_boss_armor.roughness = 0.28

	mat_boss_glow = _make_emissive_mat(Color(1.0, 0.18, 0.24), Color(1.0, 0.14, 0.2), 3.5)
	mat_eye_yellow = _make_emissive_mat(Color(1.0, 0.94, 0.36), Color(1.0, 0.86, 0.2), 3.4)
	mat_eye_rose = _make_emissive_mat(Color(1.0, 0.34, 0.48), Color(1.0, 0.22, 0.38), 3.4)
	mat_hit_flash = _make_emissive_mat(Color(1.0, 0.95, 0.95), Color(1.0, 0.95, 0.95), 3.0)
	mat_burn_flash = _make_emissive_mat(Color(1.0, 0.48, 0.14), Color(1.0, 0.32, 0.04), 2.8)
	mat_freeze_tint = _make_emissive_mat(Color(0.42, 0.88, 1.0), Color(0.24, 0.78, 1.0), 2.2)

	mesh_bolt = CylinderMesh.new()
	mesh_bolt.top_radius = 0.06
	mesh_bolt.bottom_radius = 0.15
	mesh_bolt.height = 1.45
	mesh_bolt.radial_segments = 8

	mesh_orb = BoxMesh.new()
	mesh_orb.size = Vector3(0.24, 0.76, 0.12)

	mesh_sphere = SphereMesh.new()
	mesh_sphere.radius = 0.42
	mesh_sphere.height = 0.84

	mesh_ice_shard = PrismMesh.new()
	mesh_ice_shard.size = Vector3(0.32, 1.45, 0.28)

	mesh_ice_cube = BoxMesh.new()
	mesh_ice_cube.size = Vector3(1.25, 2.0, 1.25)

	mesh_gem = PrismMesh.new()
	mesh_gem.size = Vector3(0.42, 0.56, 0.42)

	mesh_heart = SphereMesh.new()
	mesh_heart.radius = 0.32
	mesh_heart.height = 0.64

	mesh_spark = BoxMesh.new()
	mesh_spark.size = Vector3(0.14, 0.14, 0.14)

	mesh_nova_ring = TorusMesh.new()
	mesh_nova_ring.inner_radius = 0.86
	mesh_nova_ring.outer_radius = 1.0
	mesh_nova_ring.rings = 32
	mesh_nova_ring.ring_segments = 10

	mesh_beam = CylinderMesh.new()
	mesh_beam.top_radius = 0.14
	mesh_beam.bottom_radius = 0.42
	mesh_beam.height = 9.0
	mesh_beam.radial_segments = 12

	mesh_box = BoxMesh.new()
	mesh_box.size = Vector3(1.0, 1.0, 1.0)

func _build_environment() -> void:
	var sky_mat := ProceduralSkyMaterial.new()
	sky_mat.sky_top_color = ${pal.skyTop}
	sky_mat.sky_horizon_color = ${pal.skyHorizon}
	sky_mat.ground_bottom_color = ${pal.groundBottom}
	sky_mat.ground_horizon_color = ${pal.skyHorizon}
	sky_mat.sun_angle_max = 18.0

	var sky := Sky.new()
	sky.sky_material = sky_mat

	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = ${pal.ambientColor}
	env.ambient_light_energy = ${pal.ambientEnergy}
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 1.12
	env.fog_enabled = true
	env.fog_light_color = ${pal.fogColor}
	env.fog_density = ${pal.fogDensity}
	env.fog_sky_affect = 0.42
	env.glow_enabled = true
	env.glow_intensity = 0.72
	env.glow_strength = 0.92
	env.glow_bloom = 0.24

	var world_env := WorldEnvironment.new()
	world_env.environment = env
	add_child(world_env)

	var moon := DirectionalLight3D.new()
	moon.light_color = ${pal.moonColor}
	moon.light_energy = ${pal.moonEnergy}
	moon.rotation_degrees = Vector3(-48.0, -34.0, 0.0)
	moon.shadow_enabled = true
	moon.shadow_blur = 1.6
	moon.directional_shadow_max_distance = 58.0
	add_child(moon)

	var rim := DirectionalLight3D.new()
	rim.light_color = Color(0.45, 0.62, 0.92)
	rim.light_energy = 0.36
	rim.rotation_degrees = Vector3(-22.0, 142.0, 0.0)
	rim.shadow_enabled = false
	add_child(rim)

func _build_arena() -> void:
	var floor_mesh := PlaneMesh.new()
	floor_mesh.size = Vector2(96.0, 96.0)
	var floor_mat := StandardMaterial3D.new()
	floor_mat.albedo_texture = tex_cobble_albedo
	floor_mat.normal_enabled = true
	floor_mat.normal_texture = tex_cobble_normal
	floor_mat.normal_scale = 1.35
	floor_mat.roughness_texture = tex_cobble_rough
	floor_mat.roughness = 0.92
	floor_mat.metallic = 0.08
	floor_mat.uv1_scale = Vector3(16.0, 16.0, 1.0)
	floor_mat.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS

	var floor_node := MeshInstance3D.new()
	floor_node.mesh = floor_mesh
	floor_node.material_override = floor_mat
	add_child(floor_node)

	var medallion := MeshInstance3D.new()
	var med_mesh := CylinderMesh.new()
	med_mesh.top_radius = 6.2
	med_mesh.bottom_radius = 6.6
	med_mesh.height = 0.08
	med_mesh.radial_segments = 24
	medallion.mesh = med_mesh
	medallion.material_override = mat_stone
	medallion.position = Vector3(0.0, 0.02, 0.0)
	add_child(medallion)

	var wall_dist: float = ARENA_HALF + 1.4
	for i in range(9):
		var t: float = lerpf(-wall_dist, wall_dist, float(i) / 8.0)
		_spawn_pillar(Vector3(t, 0.0, -wall_dist), 4.6)
		_spawn_pillar(Vector3(t, 0.0, wall_dist), 4.6)
		if i > 0 and i < 8:
			_spawn_pillar(Vector3(-wall_dist, 0.0, t), 4.6)
			_spawn_pillar(Vector3(wall_dist, 0.0, t), 4.6)

	var rail_mesh := BoxMesh.new()
	rail_mesh.size = Vector3(wall_dist * 2.0, 0.16, 0.16)
	for side in [-1.0, 1.0]:
		var rail_z := MeshInstance3D.new()
		rail_z.mesh = rail_mesh
		rail_z.material_override = mat_metal
		rail_z.position = Vector3(0.0, 1.75, side * wall_dist)
		add_child(rail_z)
		var rail_x := MeshInstance3D.new()
		rail_x.mesh = rail_mesh
		rail_x.material_override = mat_metal
		rail_x.rotation_degrees = Vector3(0.0, 90.0, 0.0)
		rail_x.position = Vector3(side * wall_dist, 1.75, 0.0)
		add_child(rail_x)

	for b in range(8):
		var angle: float = TAU * float(b) / 8.0 + 0.39
		var radius: float = 15.5 if b % 2 == 0 else 28.0
		_spawn_brazier(Vector3(cos(angle) * radius, 0.0, sin(angle) * radius), float(b) * 1.7)

	var ruin_positions: Array[Vector3] = [
		Vector3(-19.0, 0.0, -14.0), Vector3(19.0, 0.0, -15.0),
		Vector3(-21.0, 0.0, 17.0), Vector3(20.0, 0.0, 16.0),
	]
	for rp in ruin_positions:
		_spawn_pillar(rp, randf_range(3.2, 5.8))

	for g in range(18):
		var ang: float = randf() * TAU
		var dist: float = randf_range(10.0, 34.0)
		_spawn_gravestone(Vector3(cos(ang) * dist, 0.0, sin(ang) * dist))

	world_entities = Node3D.new()
	add_child(world_entities)
	fx_layer = Node3D.new()
	add_child(fx_layer)

func _spawn_pillar(pos: Vector3, height: float) -> void:
	var root := Node3D.new()
	root.position = pos
	add_child(root)
	var base := MeshInstance3D.new()
	var base_mesh := BoxMesh.new()
	base_mesh.size = Vector3(1.85, 0.45, 1.85)
	base.mesh = base_mesh
	base.material_override = mat_stone
	base.position = Vector3(0.0, 0.22, 0.0)
	root.add_child(base)
	var shaft := MeshInstance3D.new()
	var shaft_mesh := BoxMesh.new()
	shaft_mesh.size = Vector3(1.3, height, 1.3)
	shaft.mesh = shaft_mesh
	shaft.material_override = mat_stone
	shaft.position = Vector3(0.0, height * 0.5 + 0.35, 0.0)
	root.add_child(shaft)
	var cap := MeshInstance3D.new()
	var cap_mesh := BoxMesh.new()
	cap_mesh.size = Vector3(1.75, 0.36, 1.75)
	cap.mesh = cap_mesh
	cap.material_override = mat_stone
	cap.position = Vector3(0.0, height + 0.48, 0.0)
	root.add_child(cap)

func _spawn_gravestone(pos: Vector3) -> void:
	var stone := MeshInstance3D.new()
	var gm := BoxMesh.new()
	gm.size = Vector3(0.75, randf_range(0.95, 1.55), 0.22)
	stone.mesh = gm
	stone.material_override = mat_stone
	stone.position = Vector3(pos.x, gm.size.y * 0.45, pos.z)
	stone.rotation_degrees = Vector3(randf_range(-8.0, 8.0), randf() * 360.0, randf_range(-10.0, 10.0))
	add_child(stone)

func _spawn_brazier(pos: Vector3, phase: float) -> void:
	var root := Node3D.new()
	root.position = pos
	add_child(root)
	var stand := MeshInstance3D.new()
	var stand_mesh := CylinderMesh.new()
	stand_mesh.top_radius = 0.65
	stand_mesh.bottom_radius = 0.45
	stand_mesh.height = 1.45
	stand.mesh = stand_mesh
	stand.material_override = mat_metal
	stand.position = Vector3(0.0, 0.72, 0.0)
	root.add_child(stand)
	var flame := MeshInstance3D.new()
	var flame_mesh := PrismMesh.new()
	flame_mesh.size = Vector3(0.7, 0.95, 0.7)
	flame.mesh = flame_mesh
	flame.material_override = mat_flame
	flame.position = Vector3(0.0, 1.75, 0.0)
	root.add_child(flame)
	var light := OmniLight3D.new()
	light.light_color = ${pal.brazierColor}
	light.light_energy = 4.2
	light.omni_range = 12.5
	light.omni_attenuation = 1.4
	light.position = Vector3(0.0, 2.25, 0.0)
	root.add_child(light)
	var embers := CPUParticles3D.new()
	embers.position = Vector3(0.0, 1.75, 0.0)
	embers.amount = 14
	embers.lifetime = 1.6
	embers.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	embers.emission_sphere_radius = 0.32
	embers.direction = Vector3(0.0, 1.0, 0.0)
	embers.spread = 22.0
	embers.gravity = Vector3(0.0, 0.6, 0.0)
	embers.initial_velocity_min = 0.9
	embers.initial_velocity_max = 1.9
	embers.scale_amount_min = 0.6
	embers.scale_amount_max = 1.3
	embers.mesh = mesh_spark
	embers.material_override = mat_flame
	root.add_child(embers)
	brazier_lights.append({"light": light, "flame": flame, "phase": phase, "base_energy": 4.2})
`;
}
