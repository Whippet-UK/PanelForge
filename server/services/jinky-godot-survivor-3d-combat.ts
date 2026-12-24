// Modular GDScript section 3/3 for 3D Nightfall Survivor (Godot 4.8):
// RPG stats, loot generator (4 rarities, 5 slots), chests, Magnet All, spells, FX, enemies & upgrades.

export function buildSurvivor3dCombatSection(): string {
  return `
func _apply_hero_preset(hero_id: String, preview_only: bool) -> void:
	var hdef: Dictionary = hero_defs[hero_id]
	selected_hero_id = hero_id
	_rebuild_hero_mesh(hero_id)
	if preview_only:
		return
	base_stats = {
		"max_hp": float(hdef["max_hp"]),
		"defense": float(hdef["defense"]),
		"strength": float(hdef["strength"]),
		"spell_power": float(hdef["spell_power"]),
		"speed": float(hdef["speed"]),
		"crit_chance": float(hdef["crit_chance"]),
		"cdr": float(hdef["cdr"]),
		"dodge": float(hdef["dodge"]),
		"hp_regen": float(hdef["hp_regen"]),
		"magnet": float(hdef["magnet"]),
		"thorns": float(hdef["thorns"]),
	}
	level_stats = {
		"max_hp": 0.0, "defense": 0.0, "strength": 0.0, "spell_power": 0.0,
		"speed": 0.0, "crit_chance": 0.0, "cdr": 0.0, "dodge": 0.0,
		"hp_regen": 0.0, "magnet": 0.0, "thorns": 0.0,
	}
	dash_charges_max = int(hdef["dash_charges"])
	dash_charges = dash_charges_max
	dash_cooldown_base = 2.4
	dash_distance_mult = float(hdef["dash_dist"])
	dash_damage_base = float(hdef["dash_dmg"])
	dash_nova_level = 0

	bolt_count = int(hdef["bolts"])
	bolt_damage = 18.0
	bolt_cooldown = 0.56
	bolt_pierce = 0
	orb_count = int(hdef["orbs"])
	orb_damage = 18.0
	nova_level = int(hdef["nova"])
	nova_cooldown = 4.2
	nova_radius = 5.6
	nova_damage = 32.0
	fireball_level = int(hdef["fire"])
	fireball_cd = 2.6
	ice_level = int(hdef["ice"])
	ice_cd = 2.4
	lightning_level = int(hdef["lightning"])
	lightning_cd = 2.9
	shield_level = int(hdef["shield"])
	meteor_level = int(hdef["meteor"])
	meteor_cd = 5.2
	turret_level = int(hdef["turret"])
	turret_cd = 9.0
	mod_split_level = 0
	mod_bounce_level = 0
	mod_giant_level = 0
	mod_parasite_level = 0
	poison_level = 0
	poison_cd = 2.8
	corpse_harvest_level = 0
	gravity_level = 0
	gravity_cd = 7.2
	chrono_level = 0
	chrono_cd = 11.5
	chrono_active_timer = 0.0
	doom_level = 0
	doom_cd = 6.0
	crit_dmg_mult = 1.85
	xp_mult = 1.0
	greed_risk_mult = 1.0
	loot_luck_bonus = 0.0
	level_reroll_count = 0

	_recompute_stats(true)
	if shield_level > 0:
		shield_hp = shield_max_hp

func _recompute_stats(full_heal: bool) -> void:
	bonus_stats = {
		"max_hp": 0.0, "defense": 0.0, "strength": 0.0, "spell_power": 0.0,
		"speed": 0.0, "crit_chance": 0.0, "cdr": 0.0, "dodge": 0.0,
		"hp_regen": 0.0, "magnet": 0.0, "thorns": 0.0,
	}
	for slot in gear_slots:
		if equipped_gear.has(slot):
			var item: Dictionary = equipped_gear[slot]
			var istats: Dictionary = item["stats"]
			for k in istats.keys():
				var ks: String = str(k)
				bonus_stats[ks] = float(bonus_stats[ks]) + float(istats[ks])

	var prev_max: float = player_max_hp
	for k in base_stats.keys():
		var ks: String = str(k)
		total_stats[ks] = float(base_stats[ks]) + float(level_stats[ks]) + float(bonus_stats[ks])

	player_max_hp = maxf(40.0, float(total_stats["max_hp"]))
	if full_heal:
		player_hp = player_max_hp
	elif player_max_hp > prev_max:
		player_hp = minf(player_max_hp, player_hp + (player_max_hp - prev_max))
	else:
		player_hp = minf(player_hp, player_max_hp)

	player_defense = maxf(0.0, float(total_stats["defense"]))
	player_strength = maxf(0.0, float(total_stats["strength"]))
	player_spell_power = maxf(0.0, float(total_stats["spell_power"]))
	player_speed = clampf(float(total_stats["speed"]), 5.0, 15.5)
	player_crit_chance = clampf(float(total_stats["crit_chance"]), 0.0, 75.0)
	player_cdr = clampf(float(total_stats["cdr"]), 0.0, 60.0)
	player_dodge = clampf(float(total_stats["dodge"]), 0.0, 45.0)
	player_hp_regen = maxf(0.0, float(total_stats["hp_regen"]))
	magnet_radius = clampf(float(total_stats["magnet"]), 3.5, 22.0)
	player_thorns = maxf(0.0, float(total_stats["thorns"]))

	if shield_level > 0:
		shield_max_hp = 38.0 + float(shield_level) * 26.0 + player_defense * 1.4 + player_spell_power * 0.6
		shield_thorns_dmg = 16.0 + float(shield_level) * 14.0 + player_defense * 0.8 + player_thorns * 0.9
		shield_hp = minf(shield_hp, shield_max_hp)
	else:
		shield_max_hp = 0.0
		shield_hp = 0.0

func _roll_crit_damage(base_dmg: float) -> Dictionary:
	var is_crit: bool = randf() * 100.0 < player_crit_chance
	return {"dmg": base_dmg * (crit_dmg_mult if is_crit else 1.0), "crit": is_crit}

func _find_nearest_enemy_idx(origin: Vector3, max_range: float) -> int:
	var best_idx: int = -1
	var best_d2: float = max_range * max_range
	for i in range(enemies.size()):
		var ep: Vector3 = enemies[i]["pos"]
		var d2: float = origin.distance_squared_to(ep)
		if d2 < best_d2:
			best_d2 = d2
			best_idx = i
	return best_idx

func _animate_atmosphere(delta: float) -> void:
	var t: float = Time.get_ticks_msec() * 0.001
	for b in brazier_lights:
		var light := b["light"] as OmniLight3D
		var flame := b["flame"] as MeshInstance3D
		var phase: float = float(b["phase"])
		var flicker: float = sin(t * 7.2 + phase) * 0.45 + sin(t * 13.7 + phase * 2.1) * 0.25
		light.light_energy = float(b["base_energy"]) + flicker
		flame.rotation.y += delta * 2.2
		flame.scale = Vector3(1.0 + flicker * 0.08, 1.0 + flicker * 0.16, 1.0 + flicker * 0.08)

	if level_pillar_life > 0.0:
		level_pillar_life = maxf(0.0, level_pillar_life - delta)
		level_pillar_node.position = Vector3(player_pos.x, 6.0, player_pos.z)
		level_pillar_node.rotation.y += delta * 3.0
		var sc: float = clampf(level_pillar_life / 0.9, 0.0, 1.0)
		level_pillar_node.scale = Vector3(sc, 1.0, sc)
		level_pillar_node.visible = level_pillar_life > 0.0

func _build_enemy_mesh(kind: String) -> Dictionary:
	var root := Node3D.new()
	var tint_meshes: Array[MeshInstance3D] = []
	var base_mats: Array[StandardMaterial3D] = []
	var wing_l: Node3D = null
	var wing_r: Node3D = null

	if kind == "boss":
		var body := MeshInstance3D.new()
		var bm := CapsuleMesh.new()
		bm.radius = 0.95
		bm.height = 3.0
		body.mesh = bm
		body.material_override = mat_boss_armor
		body.position = Vector3(0.0, 1.8, 0.0)
		root.add_child(body)
		tint_meshes.append(body)
		base_mats.append(mat_boss_armor)
		for hx in [-0.65, 0.65]:
			var horn := MeshInstance3D.new()
			var hm := PrismMesh.new()
			hm.size = Vector3(0.45, 1.15, 0.45)
			horn.mesh = hm
			horn.material_override = mat_brute_horn
			horn.position = Vector3(hx, 3.25, 0.0)
			horn.rotation_degrees = Vector3(0.0, 0.0, -24.0 if hx < 0.0 else 24.0)
			root.add_child(horn)
		for ex in [-0.28, 0.28]:
			var eye := MeshInstance3D.new()
			eye.mesh = mesh_spark
			eye.scale = Vector3(1.5, 0.8, 1.0)
			eye.material_override = mat_boss_glow
			eye.position = Vector3(ex, 2.7, -0.82)
			root.add_child(eye)
		var aura := MeshInstance3D.new()
		aura.mesh = mesh_nova_ring
		aura.material_override = mat_boss_glow
		aura.scale = Vector3(2.2, 0.35, 2.2)
		aura.position = Vector3(0.0, 0.16, 0.0)
		root.add_child(aura)
	elif kind == "brute":
		var body := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(1.35, 1.65, 0.95)
		body.mesh = bm
		body.material_override = mat_brute_armor
		body.position = Vector3(0.0, 1.0, 0.0)
		root.add_child(body)
		tint_meshes.append(body)
		base_mats.append(mat_brute_armor)
		for hx in [-0.45, 0.45]:
			var horn := MeshInstance3D.new()
			var hm := PrismMesh.new()
			hm.size = Vector3(0.28, 0.62, 0.28)
			horn.mesh = hm
			horn.material_override = mat_brute_horn
			horn.position = Vector3(hx, 2.05, 0.0)
			root.add_child(horn)
		for ex in [-0.22, 0.22]:
			var eye := MeshInstance3D.new()
			eye.mesh = mesh_spark
			eye.scale = Vector3(1.1, 0.65, 0.8)
			eye.material_override = mat_eye_rose
			eye.position = Vector3(ex, 1.48, -0.49)
			root.add_child(eye)
	elif kind == "wraith":
		var robe := MeshInstance3D.new()
		var rm := CylinderMesh.new()
		rm.top_radius = 0.28
		rm.bottom_radius = 0.7
		rm.height = 1.9
		robe.mesh = rm
		robe.material_override = mat_wraith_cloak
		robe.position = Vector3(0.0, 1.35, 0.0)
		root.add_child(robe)
		tint_meshes.append(robe)
		base_mats.append(mat_wraith_cloak)
		var core := MeshInstance3D.new()
		core.mesh = mesh_gem
		core.scale = Vector3(0.75, 0.75, 0.75)
		core.material_override = mat_spark_cyan
		core.position = Vector3(0.0, 1.85, -0.22)
		root.add_child(core)
	else:
		var body := MeshInstance3D.new()
		var bm := SphereMesh.new()
		bm.radius = 0.36
		bm.height = 0.72
		body.mesh = bm
		body.material_override = mat_bat_body
		body.position = Vector3(0.0, 1.25, 0.0)
		root.add_child(body)
		tint_meshes.append(body)
		base_mats.append(mat_bat_body)
		wing_l = Node3D.new()
		wing_l.position = Vector3(-0.28, 1.3, 0.0)
		root.add_child(wing_l)
		var wlm := MeshInstance3D.new()
		var wmesh := BoxMesh.new()
		wmesh.size = Vector3(0.95, 0.08, 0.45)
		wlm.mesh = wmesh
		wlm.material_override = mat_bat_wing
		wlm.position = Vector3(-0.42, 0.0, 0.0)
		wing_l.add_child(wlm)
		tint_meshes.append(wlm)
		base_mats.append(mat_bat_wing)
		wing_r = Node3D.new()
		wing_r.position = Vector3(0.28, 1.3, 0.0)
		root.add_child(wing_r)
		var wrm := MeshInstance3D.new()
		wrm.mesh = wmesh
		wrm.material_override = mat_bat_wing
		wrm.position = Vector3(0.42, 0.0, 0.0)
		wing_r.add_child(wrm)
		tint_meshes.append(wrm)
		base_mats.append(mat_bat_wing)
		for ex in [-0.13, 0.13]:
			var eye := MeshInstance3D.new()
			eye.mesh = mesh_spark
			eye.scale = Vector3(0.65, 0.5, 0.5)
			eye.material_override = mat_eye_yellow
			eye.position = Vector3(ex, 1.3, -0.32)
			root.add_child(eye)

	return {"root": root, "meshes": tint_meshes, "mats": base_mats, "wing_l": wing_l, "wing_r": wing_r}

func _spawn_enemy(is_boss: bool) -> void:
	var angle: float = randf() * TAU
	var dist: float = randf_range(19.0, 25.0)
	var spawn_pos := Vector3(
		clampf(player_pos.x + cos(angle) * dist, -ARENA_HALF + 2.0, ARENA_HALF - 2.0),
		0.0,
		clampf(player_pos.z + sin(angle) * dist, -ARENA_HALF + 2.0, ARENA_HALF - 2.0),
	)
	var kind: String = "bat"
	if is_boss:
		kind = "boss"
	elif elapsed_time >= 30.0 and randf() < 0.22:
		kind = "wraith"
	elif elapsed_time >= 14.0 and randf() < clampf(0.14 + elapsed_time / 500.0, 0.14, 0.42):
		kind = "brute"

	var built: Dictionary = _build_enemy_mesh(kind)
	var root := built["root"] as Node3D
	root.position = spawn_pos
	world_entities.add_child(root)

	var hp_mult: float = 1.0 + elapsed_time / 90.0
	var max_hp: float = (620.0 if kind == "boss" else 84.0 if kind == "brute" else 44.0 if kind == "wraith" else 25.0) * hp_mult
	var speed: float = (3.1 if kind == "boss" else 2.8 if kind == "brute" else 4.9 if kind == "wraith" else 4.4) * ENEMY_SPEED_SCALE * greed_risk_mult
	var radius: float = 1.45 if kind == "boss" else 0.92 if kind == "brute" else 0.72
	var damage: float = 30.0 if kind == "boss" else 18.0 if kind == "brute" else 12.0
	var xp_val: float = 18.0 if kind == "boss" else 4.0 if kind == "brute" else 2.5 if kind == "wraith" else 1.0

	enemies.append({
		"node": root, "meshes": built["meshes"], "mats": built["mats"],
		"wing_l": built["wing_l"], "wing_r": built["wing_r"], "ice_node": null, "doom_node": null,
		"kind": kind, "boss": is_boss, "pos": spawn_pos,
		"hp": max_hp, "max_hp": max_hp, "speed": speed, "damage": damage,
		"radius": radius, "xp": xp_val, "flash": 0.0, "hit_cd": 0.0,
		"burn_time": 0.0, "burn_tick": 0.0, "burn_dps": 0.0,
		"poison_time": 0.0, "poison_tick": 0.0, "doom_time": 0.0,
		"slow_time": 0.0, "freeze_time": 0.0, "stun_time": 0.0,
		"phase": randf() * TAU,
	})

# --- Abilities & Spells ---

func _apply_dash_damage() -> void:
	var dmg_val: float = dash_damage_base + player_strength * 0.9 + player_spell_power * 0.5
	var hit_r: float = 2.0 + float(dash_nova_level) * 0.25
	for i in range(enemies.size()):
		var e: Dictionary = enemies[i]
		var e_node := e["node"] as Node3D
		var eid: int = e_node.get_instance_id()
		if dash_hit_ids.has(eid):
			continue
		var ep: Vector3 = e["pos"]
		var dx: float = player_pos.x - ep.x
		var dz: float = player_pos.z - ep.z
		var rr: float = hit_r + float(e["radius"])
		if (dx * dx + dz * dz) < rr * rr:
			dash_hit_ids[eid] = true
			var rolled: Dictionary = _roll_crit_damage(dmg_val)
			_damage_enemy(e, float(rolled["dmg"]), dash_dir * 2.2, bool(rolled["crit"]), false)
			_spawn_burst(ep + Vector3(0.0, 1.1, 0.0), mat_spark_orange, 6, 5.2)

func _update_shield(delta: float, cd_scale: float) -> void:
	if shield_level <= 0:
		player_shield_node.visible = false
		player_shield_ring.visible = false
		shield_bar.visible = false
		return
	shield_bar.visible = true
	if shield_hp <= 0.0:
		shield_regen_cd -= delta / maxf(0.38, cd_scale)
		if shield_regen_cd <= 0.0:
			shield_hp = shield_max_hp
			_spawn_fx_ring(player_pos + Vector3(0.0, 0.8, 0.0), mat_shield_ring, 2.8, 0.36)
			_spawn_popup(player_pos + Vector3(0.0, 2.5, 0.0), "SHIELD UP", Color(0.45, 0.88, 1.0), false)
	else:
		shield_hp = minf(shield_max_hp, shield_hp + (1.2 + float(shield_level) * 0.8) * delta)
	var active: bool = shield_hp > 0.0
	player_shield_node.visible = active
	player_shield_ring.visible = active
	if active:
		player_shield_ring.rotation.y += delta * 2.4
		var pulse: float = 1.0 + sin(elapsed_time * 4.5) * 0.04
		player_shield_node.scale = Vector3(pulse, pulse, pulse)

	# Contact thorns when shield is active at higher levels
	if active and shield_level >= 2:
		for e in enemies:
			var ep: Vector3 = e["pos"]
			var diff: Vector3 = ep - player_pos
			diff.y = 0.0
			var rr: float = 1.85 + float(e["radius"])
			if float(e["hit_cd"]) <= 0.0 and diff.length_squared() < rr * rr:
				e["hit_cd"] = 0.55
				_damage_enemy(e, shield_thorns_dmg * 0.65, diff.normalized() * 1.6, false, false)

func _fire_bolts() -> void:
	var idx: int = _find_nearest_enemy_idx(player_pos, 40.0)
	if idx < 0:
		return
	var target_pos: Vector3 = enemies[idx]["pos"]
	var to_target: Vector3 = target_pos - player_pos
	to_target.y = 0.0
	var base_angle: float = atan2(to_target.x, to_target.z)
	var muzzle_pos := player_pos + Vector3(0.0, 1.25, 0.0) + Vector3(sin(base_angle), 0.0, cos(base_angle)) * 0.65
	_spawn_burst(muzzle_pos, mat_spark_cyan, 2, 2.2)
	var dmg: float = bolt_damage + player_strength * 0.85
	for i in range(bolt_count):
		var offset: float = (float(i) - float(bolt_count - 1) * 0.5) * 0.16
		var a: float = base_angle + offset
		var dir := Vector3(sin(a), 0.0, cos(a))
		var b_node := MeshInstance3D.new()
		b_node.mesh = mesh_bolt
		b_node.material_override = mat_bolt
		var gsc: float = 1.0 + float(mod_giant_level) * 0.22
		b_node.scale = Vector3(gsc, gsc, gsc)
		var start_pos := player_pos + Vector3(0.0, 1.25, 0.0)
		b_node.position = start_pos
		b_node.rotation = Vector3(PI * 0.5, a, 0.0)
		world_entities.add_child(b_node)
		projectiles.append({
			"node": b_node, "kind": "bolt", "pos": start_pos, "origin": start_pos, "vel": dir * bolt_speed,
			"life": 1.45, "damage": dmg, "pierce": bolt_pierce, "bounces": mod_bounce_level,
			"split_done": false, "last_hit_id": -1,
		})

func _fire_fireball() -> void:
	var idx: int = _find_nearest_enemy_idx(player_pos, 32.0)
	if idx < 0:
		return
	var to_target: Vector3 = (enemies[idx]["pos"] as Vector3) - player_pos
	to_target.y = 0.0
	var base_angle: float = atan2(to_target.x, to_target.z)
	var count: int = 1 + int(fireball_level / 3)
	var dmg: float = 28.0 + float(fireball_level) * 14.0 + player_spell_power * 1.45
	for i in range(count):
		var a: float = base_angle + (float(i) - float(count - 1) * 0.5) * 0.28
		var dir := Vector3(sin(a), 0.0, cos(a))
		var node := MeshInstance3D.new()
		node.mesh = mesh_sphere
		var gsc: float = 1.15 + float(mod_giant_level) * 0.24
		node.scale = Vector3(gsc, gsc, gsc)
		node.material_override = mat_fire
		var start_pos := player_pos + Vector3(0.0, 1.25, 0.0)
		node.position = start_pos
		world_entities.add_child(node)
		projectiles.append({
			"node": node, "kind": "fireball", "pos": start_pos, "origin": start_pos, "vel": dir * 18.0,
			"life": 2.0, "damage": dmg, "pierce": 0, "bounces": mod_bounce_level, "split_done": false, "last_hit_id": -1,
			"aoe": 3.4 + float(fireball_level) * 0.45 + float(mod_giant_level) * 0.55,
			"burn_dps": 8.0 + float(fireball_level) * 4.5 + player_spell_power * 0.45,
		})

func _fire_ice_shards() -> void:
	var idx: int = _find_nearest_enemy_idx(player_pos, 30.0)
	if idx < 0:
		return
	var to_target: Vector3 = (enemies[idx]["pos"] as Vector3) - player_pos
	to_target.y = 0.0
	var base_angle: float = atan2(to_target.x, to_target.z)
	var count: int = 1 + mini(4, ice_level)
	var dmg: float = 16.0 + float(ice_level) * 9.0 + player_spell_power * 1.05
	for i in range(count):
		var a: float = base_angle + (float(i) - float(count - 1) * 0.5) * 0.2
		var dir := Vector3(sin(a), 0.0, cos(a))
		var node := MeshInstance3D.new()
		node.mesh = mesh_ice_shard
		var gsc: float = 1.0 + float(mod_giant_level) * 0.22
		node.scale = Vector3(gsc, gsc, gsc)
		node.material_override = mat_ice
		var start_pos := player_pos + Vector3(0.0, 1.22, 0.0)
		node.position = start_pos
		node.rotation = Vector3(PI * 0.5, a, 0.0)
		world_entities.add_child(node)
		projectiles.append({
			"node": node, "kind": "ice", "pos": start_pos, "origin": start_pos, "vel": dir * 21.0,
			"life": 1.65, "damage": dmg, "pierce": 1 + int(ice_level / 2), "bounces": mod_bounce_level,
			"split_done": false, "last_hit_id": -1,
			"freeze_chance": clampf(0.28 + float(ice_level) * 0.1, 0.28, 0.72),
		})

func _cast_chain_lightning() -> void:
	var first_idx: int = _find_nearest_enemy_idx(player_pos, 22.0)
	if first_idx < 0:
		return
	var hit_ids: Dictionary = {}
	var prev_pos: Vector3 = player_pos + Vector3(0.0, 1.45, 0.0)
	var cur_idx: int = first_idx
	var jumps: int = 3 + lightning_level
	var dmg: float = 24.0 + float(lightning_level) * 12.0 + player_spell_power * 1.35

	for _j in range(jumps):
		if cur_idx < 0 or cur_idx >= enemies.size():
			break
		var e: Dictionary = enemies[cur_idx]
		var e_node := e["node"] as Node3D
		var eid: int = e_node.get_instance_id()
		hit_ids[eid] = true
		var ep: Vector3 = (e["pos"] as Vector3) + Vector3(0.0, 1.25, 0.0)
		_spawn_lightning_arc(prev_pos, ep)
		var rolled: Dictionary = _roll_crit_damage(dmg)
		_damage_enemy(e, float(rolled["dmg"]), Vector3.ZERO, bool(rolled["crit"]), false)
		_check_element_reaction(e, "lightning")
		e["stun_time"] = maxf(float(e["stun_time"]), 0.25)
		_spawn_burst(ep, mat_lightning, 4, 4.5)
		prev_pos = ep
		dmg *= 0.92
		var next_idx: int = -1
		var best_d2: float = 11.5 * 11.5
		for k in range(enemies.size()):
			var ke: Dictionary = enemies[k]
			var kid: int = (ke["node"] as Node3D).get_instance_id()
			if hit_ids.has(kid):
				continue
			var d2: float = prev_pos.distance_squared_to((ke["pos"] as Vector3) + Vector3(0.0, 1.25, 0.0))
			if d2 < best_d2:
				best_d2 = d2
				next_idx = k
		cur_idx = next_idx

func _cast_meteor() -> void:
	var idx: int = _find_nearest_enemy_idx(player_pos, 26.0)
	if idx < 0:
		return
	var count: int = 1 + int(meteor_level / 2)
	var dmg: float = 55.0 + float(meteor_level) * 28.0 + player_spell_power * 2.2
	for m_i in range(count):
		var target_pos: Vector3 = enemies[idx]["pos"]
		if m_i > 0:
			target_pos += Vector3(randf_range(-4.5, 4.5), 0.0, randf_range(-4.5, 4.5))
		var radius: float = 4.0 + float(meteor_level) * 0.5
		var rune := MeshInstance3D.new()
		rune.mesh = mesh_nova_ring
		rune.material_override = mat_rune_red
		rune.scale = Vector3(radius, 0.22, radius)
		rune.position = Vector3(target_pos.x, 0.14, target_pos.z)
		fx_layer.add_child(rune)
		var rock := MeshInstance3D.new()
		rock.mesh = mesh_sphere
		rock.scale = Vector3(1.85, 1.85, 1.85)
		rock.material_override = mat_meteor
		rock.position = Vector3(target_pos.x, 18.0, target_pos.z)
		fx_layer.add_child(rock)
		meteors.append({"rune": rune, "rock": rock, "pos": target_pos, "radius": radius, "damage": dmg, "timer": 0.65})

func _spawn_turret() -> void:
	if turrets.size() >= 3:
		return
	var root := Node3D.new()
	root.position = player_pos + Vector3(randf_range(-1.6, 1.6), 0.0, randf_range(-1.6, 1.6))
	var base := MeshInstance3D.new()
	var bm := CylinderMesh.new()
	bm.top_radius = 0.22
	bm.bottom_radius = 0.5
	bm.height = 1.4
	base.mesh = bm
	base.material_override = mat_metal
	base.position = Vector3(0.0, 0.7, 0.0)
	root.add_child(base)
	var crystal := MeshInstance3D.new()
	crystal.mesh = mesh_gem
	crystal.scale = Vector3(1.1, 1.3, 1.1)
	crystal.material_override = mat_turret
	crystal.position = Vector3(0.0, 1.85, 0.0)
	root.add_child(crystal)
	world_entities.add_child(root)
	turrets.append({"node": root, "crystal": crystal, "pos": root.position, "life": 8.0 + float(turret_level) * 1.5, "fire_cd": 0.3})

func _update_meteors(delta: float) -> void:
	for i in range(meteors.size() - 1, -1, -1):
		var m: Dictionary = meteors[i]
		var timer: float = float(m["timer"]) - delta
		m["timer"] = timer
		var rock := m["rock"] as MeshInstance3D
		var rune := m["rune"] as MeshInstance3D
		var pos: Vector3 = m["pos"]
		var prog: float = clampf(1.0 - timer / 0.65, 0.0, 1.0)
		rock.position = Vector3(pos.x, lerpf(18.0, 0.9, prog * prog), pos.z)
		rock.rotation += Vector3(4.0, 5.0, 2.0) * delta
		if timer <= 0.0:
			var r: float = float(m["radius"])
			camera_shake = maxf(camera_shake, 0.72)
			_spawn_fx_ring(pos + Vector3(0.0, 0.35, 0.0), mat_fire_ring, r, 0.45)
			_spawn_burst(pos + Vector3(0.0, 0.8, 0.0), mat_spark_orange, 16, 8.2)
			_radial_damage(pos, r, float(m["damage"]), true)
			rock.queue_free()
			rune.queue_free()
			meteors.remove_at(i)

func _update_turrets(delta: float) -> void:
	for i in range(turrets.size() - 1, -1, -1):
		var tu: Dictionary = turrets[i]
		var life: float = float(tu["life"]) - delta
		tu["life"] = life
		var crystal := tu["crystal"] as MeshInstance3D
		crystal.rotation.y += delta * 3.8
		var fcd: float = float(tu["fire_cd"]) - delta
		if fcd <= 0.0 and not enemies.is_empty():
			fcd = maxf(0.28, 0.62 - float(turret_level) * 0.05)
			var tp: Vector3 = tu["pos"]
			var tidx: int = _find_nearest_enemy_idx(tp, 18.0)
			if tidx >= 0:
				var diff: Vector3 = (enemies[tidx]["pos"] as Vector3) - tp
				diff.y = 0.0
				var a: float = atan2(diff.x, diff.z)
				var dir := Vector3(sin(a), 0.0, cos(a))
				var bn := MeshInstance3D.new()
				bn.mesh = mesh_bolt
				bn.scale = Vector3(0.8, 0.8, 0.8)
				bn.material_override = mat_turret
				var sp := tp + Vector3(0.0, 1.5, 0.0)
				bn.position = sp
				bn.rotation = Vector3(PI * 0.5, a, 0.0)
				world_entities.add_child(bn)
				projectiles.append({
					"node": bn, "kind": "bolt", "pos": sp, "vel": dir * 24.0,
					"life": 1.1, "damage": 14.0 + float(turret_level) * 8.0 + player_spell_power * 0.75,
					"pierce": 0, "last_hit_id": -1,
				})
		tu["fire_cd"] = fcd
		if life <= 0.0:
			(tu["node"] as Node3D).queue_free()
			turrets.remove_at(i)

func _sync_orb_nodes() -> void:
	while orb_nodes.size() < orb_count:
		var holder := Node3D.new()
		var blade := MeshInstance3D.new()
		blade.mesh = mesh_orb
		blade.material_override = mat_orb
		holder.add_child(blade)
		var halo := MeshInstance3D.new()
		halo.mesh = mesh_nova_ring
		halo.scale = Vector3(0.42, 0.2, 0.42)
		halo.material_override = mat_spark_cyan
		holder.add_child(halo)
		world_entities.add_child(holder)
		orb_nodes.append(holder)

func _update_orbs(delta: float) -> void:
	_sync_orb_nodes()
	var denom: float = float(maxi(orb_nodes.size(), 1))
	for i in range(orb_nodes.size()):
		var a: float = orb_angle + (TAU * float(i) / denom)
		var orb_pos := Vector3(player_pos.x + cos(a) * orb_radius, 1.15, player_pos.z + sin(a) * orb_radius)
		orb_nodes[i].position = orb_pos
		orb_nodes[i].rotation.y = -a + elapsed_time * 5.0
		for e_idx in range(enemies.size()):
			var e: Dictionary = enemies[e_idx]
			var e_pos: Vector3 = e["pos"]
			var dx: float = orb_pos.x - e_pos.x
			var dz: float = orb_pos.z - e_pos.z
			var hr: float = float(e["radius"]) + 0.65
			if float(e["hit_cd"]) <= 0.0 and (dx * dx + dz * dz) < hr * hr:
				var kb: Vector3 = (e_pos - player_pos).normalized() * 0.9
				kb.y = 0.0
				var rolled: Dictionary = _roll_crit_damage(orb_damage + player_strength * 0.85)
				_damage_enemy(e, float(rolled["dmg"]), kb, bool(rolled["crit"]), false)
				e["hit_cd"] = 0.28
	for e_idx in range(enemies.size()):
		var e: Dictionary = enemies[e_idx]
		var hcd: float = float(e["hit_cd"])
		if hcd > 0.0:
			e["hit_cd"] = maxf(0.0, hcd - delta)

func _trigger_nova() -> void:
	var dmg: float = nova_damage + player_spell_power * 1.55
	_spawn_fx_ring(player_pos + Vector3(0.0, 0.35, 0.0), mat_nova, nova_radius, 0.48)
	camera_shake = maxf(camera_shake, 0.42)
	_spawn_burst(player_pos + Vector3(0.0, 0.5, 0.0), mat_spark_gold, 14, 7.5)
	_radial_damage(player_pos, nova_radius, dmg, false)

func _radial_damage(center: Vector3, radius: float, base_dmg: float, apply_burn: bool) -> void:
	var r2: float = radius * radius
	for e in enemies:
		var ep: Vector3 = e["pos"]
		var diff: Vector3 = ep - center
		diff.y = 0.0
		if diff.length_squared() <= r2:
			var rolled: Dictionary = _roll_crit_damage(base_dmg)
			_damage_enemy(e, float(rolled["dmg"]), diff.normalized() * 1.85, bool(rolled["crit"]), false)
			if apply_burn:
				e["burn_time"] = maxf(float(e["burn_time"]), 3.0)
				e["burn_dps"] = maxf(float(e["burn_dps"]), 8.0 + player_spell_power * 0.45)

func _update_projectiles(delta: float) -> void:
	for i in range(projectiles.size() - 1, -1, -1):
		var p: Dictionary = projectiles[i]
		var life: float = float(p["life"]) - delta
		var pos: Vector3 = p["pos"]
		var origin: Vector3 = p.get("origin", pos)
		var vel: Vector3 = p["vel"]
		var dmg: float = float(p["damage"])
		var pierce_left: int = int(p["pierce"])
		var bounces_left: int = int(p.get("bounces", 0))
		var last_hit_id: int = int(p["last_hit_id"])
		var pkind: String = str(p["kind"])
		var node := p["node"] as MeshInstance3D

		pos = pos + vel * delta
		p["life"] = life
		p["pos"] = pos
		node.position = pos

		var remove_me: bool = false
		# Volatile Oil Barrels & Frost Crystals reaction check
		for h_idx in range(hazards.size() - 1, -1, -1):
			var hp: Vector3 = hazards[h_idx]["pos"]
			var hdx: float = pos.x - hp.x
			var hdz: float = pos.z - hp.z
			if (hdx * hdx + hdz * hdz) < 1.35 * 1.35:
				_detonate_hazard(h_idx)
				remove_me = true
				break

		if not remove_me:
			for e_idx in range(enemies.size()):
				var e: Dictionary = enemies[e_idx]
				var e_id: int = (e["node"] as Node3D).get_instance_id()
				if e_id == last_hit_id:
					continue
				var ep: Vector3 = e["pos"]
				var dx: float = pos.x - ep.x
				var dz: float = pos.z - ep.z
				var hr: float = float(e["radius"]) + (0.8 if pkind == "fireball" else 0.55)
				if (dx * dx + dz * dz) < hr * hr:
					var dist_scale: float = 1.0 + float(mod_giant_level) * minf(1.25, pos.distance_to(origin) * 0.055)
					var scaled_dmg: float = dmg * dist_scale
					if mod_split_level > 0 and not bool(p.get("split_done", false)):
						p["split_done"] = true
						_spawn_split_projectiles(pos, vel, scaled_dmg)
					if pkind == "fireball":
						var aoe: float = float(p["aoe"])
						_spawn_fx_ring(ep + Vector3(0.0, 0.4, 0.0), mat_fire_ring, aoe, 0.36)
						_spawn_burst(ep + Vector3(0.0, 1.0, 0.0), mat_spark_orange, 12, 6.5)
						_check_element_reaction(e, "fire")
						_radial_damage(ep, aoe, scaled_dmg, true)
						remove_me = true
						break
					var rolled: Dictionary = _roll_crit_damage(scaled_dmg)
					_damage_enemy(e, float(rolled["dmg"]), vel.normalized() * 0.65, bool(rolled["crit"]), false)
					if pkind == "ice":
						_check_element_reaction(e, "ice")
						e["slow_time"] = maxf(float(e["slow_time"]), 2.8)
						if randf() < float(p["freeze_chance"]):
							_freeze_enemy(e, 1.65)
					elif pkind == "poison":
						_check_element_reaction(e, "poison")
						e["poison_time"] = maxf(float(e["poison_time"]), 4.0)
					p["last_hit_id"] = e_id
					if pierce_left > 0:
						pierce_left -= 1
						p["pierce"] = pierce_left
					elif bounces_left > 0:
						bounces_left -= 1
						p["bounces"] = bounces_left
						var best_next: int = -1
						var best_d2: float = 12.0 * 12.0
						for k in range(enemies.size()):
							var ke: Dictionary = enemies[k]
							var kid: int = (ke["node"] as Node3D).get_instance_id()
							if kid == e_id:
								continue
							var d2: float = ep.distance_squared_to(ke["pos"])
							if d2 < best_d2:
								best_d2 = d2
								best_next = k
						if best_next >= 0:
							var ndir: Vector3 = ((enemies[best_next]["pos"] as Vector3) - ep).normalized()
							ndir.y = 0.0
							p["vel"] = ndir * maxf(18.0, vel.length())
							p["life"] = maxf(life, 0.75)
							node.rotation = Vector3(PI * 0.5, atan2(ndir.x, ndir.z), 0.0)
							break
						remove_me = true
						break
					else:
						remove_me = true
						break
		if remove_me or life <= 0.0:
			node.queue_free()
			projectiles.remove_at(i)

func _freeze_enemy(e: Dictionary, duration: float) -> void:
	e["freeze_time"] = maxf(float(e["freeze_time"]), duration)
	if e["ice_node"] == null:
		var cube := MeshInstance3D.new()
		cube.mesh = mesh_ice_cube
		cube.material_override = mat_ice_cube
		cube.position = Vector3(0.0, 1.15, 0.0)
		var sc: float = 1.6 if bool(e["boss"]) else 1.0
		cube.scale = Vector3(sc, sc, sc)
		(e["node"] as Node3D).add_child(cube)
		e["ice_node"] = cube
	(e["ice_node"] as MeshInstance3D).visible = true

func _damage_enemy(e: Dictionary, dmg: float, knockback: Vector3, is_crit: bool, is_dot: bool) -> void:
	var cur_hp: float = float(e["hp"])
	var cur_pos: Vector3 = e["pos"]
	var bonus_shatter: float = 1.25 if float(e["freeze_time"]) > 0.0 and not is_dot else 1.0
	var final_dmg: float = dmg * bonus_shatter
	var kb_mult: float = 0.2 if bool(e["boss"]) else 0.45 if str(e["kind"]) == "brute" else 1.0
	e["hp"] = cur_hp - final_dmg
	if not is_dot and knockback.length_squared() > 0.001:
		var new_pos: Vector3 = cur_pos + knockback * kb_mult
		new_pos.x = clampf(new_pos.x, -ARENA_HALF, ARENA_HALF)
		new_pos.z = clampf(new_pos.z, -ARENA_HALF, ARENA_HALF)
		e["pos"] = new_pos
	e["flash"] = 0.1 if not is_dot else float(e["flash"])
	if not is_dot:
		_spawn_burst(cur_pos + Vector3(0.0, 1.2, 0.0), mat_spark_gold if is_crit else mat_spark_cyan, 3, 4.0)
	var col: Color = Color(1.0, 0.56, 0.18) if is_dot else (Color(1.0, 0.86, 0.26) if is_crit else Color(0.95, 0.97, 1.0))
	_spawn_popup(cur_pos + Vector3(0.0, 2.25 if bool(e["boss"]) else 1.85, 0.0), str(int(roundf(final_dmg))), col, is_crit)

# --- FX Helpers ---

func _spawn_fx_ring(pos: Vector3, mat: StandardMaterial3D, target_radius: float, duration: float) -> void:
	var r := MeshInstance3D.new()
	r.mesh = mesh_nova_ring
	r.material_override = mat
	r.position = pos
	r.scale = Vector3(0.4, 0.35, 0.4)
	fx_layer.add_child(r)
	fx_rings.append({"node": r, "target_r": target_radius, "life": duration, "max_life": duration})

func _spawn_lightning_arc(a: Vector3, b: Vector3) -> void:
	var mid: Vector3 = (a + b) * 0.5 + Vector3(randf_range(-0.6, 0.6), randf_range(-0.25, 0.45), randf_range(-0.6, 0.6))
	for pair in [[a, mid], [mid, b]]:
		var p1: Vector3 = pair[0]
		var p2: Vector3 = pair[1]
		var dist: float = p1.distance_to(p2)
		if dist < 0.05:
			continue
		var seg := MeshInstance3D.new()
		seg.mesh = mesh_box
		seg.material_override = mat_lightning
		seg.scale = Vector3(0.11, 0.11, dist)
		seg.position = (p1 + p2) * 0.5
		fx_layer.add_child(seg)
		var dir_vec: Vector3 = (p2 - p1).normalized()
		if absf(dir_vec.dot(Vector3.UP)) < 0.98:
			seg.look_at(p2, Vector3.UP)
		fx_beams.append({"node": seg, "life": 0.18, "max_life": 0.18})

func _spawn_popup(pos: Vector3, text: String, col: Color, is_big: bool) -> void:
	if popups.size() > 42:
		return
	var lbl := Label3D.new()
	lbl.text = text
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.font_size = 42 if is_big else 29
	lbl.modulate = col
	lbl.outline_size = 6
	lbl.position = pos
	fx_layer.add_child(lbl)
	popups.append({"node": lbl, "life": 0.62, "vel_y": 2.3})

func _spawn_burst(pos: Vector3, mat: StandardMaterial3D, count: int, speed: float) -> void:
	if bursts.size() > 96:
		return
	for _i in range(count):
		var spark := MeshInstance3D.new()
		spark.mesh = mesh_spark
		spark.material_override = mat
		spark.position = pos
		fx_layer.add_child(spark)
		var a: float = randf() * TAU
		var elev: float = randf_range(0.25, 0.95)
		bursts.append({"node": spark, "vel": Vector3(cos(a) * speed, elev * speed, sin(a) * speed), "life": randf_range(0.22, 0.42)})

func _update_fx(delta: float) -> void:
	for i in range(popups.size() - 1, -1, -1):
		var pop: Dictionary = popups[i]
		var node := pop["node"] as Label3D
		var life: float = float(pop["life"]) - delta
		node.position.y += float(pop["vel_y"]) * delta
		node.modulate.a = clampf(life / 0.62, 0.0, 1.0)
		pop["life"] = life
		if life <= 0.0:
			node.queue_free()
			popups.remove_at(i)

	for i in range(bursts.size() - 1, -1, -1):
		var br: Dictionary = bursts[i]
		var node := br["node"] as MeshInstance3D
		var vel: Vector3 = br["vel"]
		var life: float = float(br["life"]) - delta
		vel.y -= 14.0 * delta
		node.position += vel * delta
		node.rotation += Vector3(5.0, 7.0, 4.0) * delta
		var sc: float = clampf(life / 0.35, 0.1, 1.0)
		node.scale = Vector3(sc, sc, sc)
		br["vel"] = vel
		br["life"] = life
		if life <= 0.0:
			node.queue_free()
			bursts.remove_at(i)

	for i in range(fx_rings.size() - 1, -1, -1):
		var rg: Dictionary = fx_rings[i]
		var node := rg["node"] as MeshInstance3D
		var life: float = float(rg["life"]) - delta
		var prog: float = 1.0 - clampf(life / float(rg["max_life"]), 0.0, 1.0)
		var r: float = maxf(0.4, prog * float(rg["target_r"]))
		node.scale = Vector3(r, 0.35 * (1.0 - prog * 0.5), r)
		rg["life"] = life
		if life <= 0.0:
			node.queue_free()
			fx_rings.remove_at(i)

	for i in range(fx_beams.size() - 1, -1, -1):
		var bm: Dictionary = fx_beams[i]
		var life: float = float(bm["life"]) - delta
		bm["life"] = life
		if life <= 0.0:
			(bm["node"] as MeshInstance3D).queue_free()
			fx_beams.remove_at(i)

# --- Enemies & Combat ---

func _update_enemies(delta: float) -> void:
	boss_active_hp = -1.0
	for i in range(enemies.size() - 1, -1, -1):
		var e: Dictionary = enemies[i]
		var node := e["node"] as Node3D
		var e_pos: Vector3 = e["pos"]

		# Burn DoT
		var bt: float = float(e["burn_time"])
		if bt > 0.0:
			e["burn_time"] = maxf(0.0, bt - delta)
			var btick: float = float(e["burn_tick"]) - delta
			if btick <= 0.0:
				btick = 0.65
				_damage_enemy(e, float(e["burn_dps"]) * 0.65, Vector3.ZERO, false, true)
				_spawn_burst(e_pos + Vector3(0.0, 1.1, 0.0), mat_spark_orange, 2, 2.5)
			e["burn_tick"] = btick

		# Poison DoT
		var pt: float = float(e["poison_time"])
		if pt > 0.0:
			e["poison_time"] = maxf(0.0, pt - delta)
			var ptick: float = float(e["poison_tick"]) - delta
			if ptick <= 0.0:
				ptick = 0.7
				_damage_enemy(e, 7.0 + float(poison_level) * 4.5 + player_spell_power * 0.4, Vector3.ZERO, false, true)
				_spawn_burst(e_pos + Vector3(0.0, 1.0, 0.0), mat_poison, 2, 2.2)
			e["poison_tick"] = ptick

		# Doom Mark temporal execute below 35% HP
		var dt: float = float(e["doom_time"])
		if dt > 0.0:
			e["doom_time"] = maxf(0.0, dt - delta)
			if e["doom_node"] != null:
				(e["doom_node"] as MeshInstance3D).rotation.y += delta * 5.0
			var cur_hp_d: float = float(e["hp"])
			if cur_hp_d > 0.0 and cur_hp_d <= float(e["max_hp"]) * 0.35:
				e["hp"] = 0.0
				_spawn_fx_ring(e_pos + Vector3(0.0, 0.45, 0.0), mat_doom_ring, 4.8, 0.4)
				_spawn_popup(e_pos + Vector3(0.0, 2.7, 0.0), "ERASED!", Color(1.0, 0.28, 0.38), true)
				xp += 4.0 * xp_mult
			elif float(e["doom_time"]) <= 0.0 and e["doom_node"] != null:
				(e["doom_node"] as MeshInstance3D).visible = false

		var e_hp: float = float(e["hp"])
		if e_hp <= 0.0:
			var is_boss: bool = bool(e["boss"])
			_spawn_burst(e_pos + Vector3(0.0, 1.1, 0.0), mat_spark_gold if is_boss else mat_spark_red, 18 if is_boss else 7, 6.5)
			_trigger_on_kill_synergies(e_pos)
			_drop_loot(e_pos, float(e["xp"]), is_boss)
			if is_boss:
				camera_shake = maxf(camera_shake, 0.72)
				_show_banner("DREAD LORD BANISHED — BOSS LOOT DROPPED!", 3.0)
			node.queue_free()
			enemies.remove_at(i)
			kills += 1
			continue

		if bool(e["boss"]):
			boss_active_hp = e_hp
			boss_active_max_hp = maxf(1.0, float(e["max_hp"]))

		var freeze_t: float = float(e["freeze_time"])
		var slow_t: float = float(e["slow_time"])
		var stun_t: float = float(e["stun_time"])
		if freeze_t > 0.0:
			e["freeze_time"] = maxf(0.0, freeze_t - delta)
			if float(e["freeze_time"]) <= 0.0 and e["ice_node"] != null:
				(e["ice_node"] as MeshInstance3D).visible = false
		if slow_t > 0.0:
			e["slow_time"] = maxf(0.0, slow_t - delta)
		if stun_t > 0.0:
			e["stun_time"] = maxf(0.0, stun_t - delta)

		var move_scale: float = 0.0 if (freeze_t > 0.0 or stun_t > 0.0) else (0.45 if slow_t > 0.0 else 1.0)
		if chrono_active_timer > 0.0:
			move_scale *= 0.3
		var to_player: Vector3 = player_pos - e_pos
		to_player.y = 0.0
		var dist: float = to_player.length()
		var kind: String = str(e["kind"])
		var phase: float = float(e["phase"])
		if dist > 0.15 and move_scale > 0.0:
			var dir: Vector3 = to_player / dist
			if kind == "wraith":
				dir = (dir + Vector3(-dir.z, 0.0, dir.x) * sin(elapsed_time * 3.8 + phase) * 0.45).normalized()
			e_pos += dir * float(e["speed"]) * move_scale * delta
			e["pos"] = e_pos
			node.rotation.y = atan2(-dir.x, -dir.z)

		var bob: float = 0.0 if freeze_t > 0.0 else (sin(elapsed_time * 6.5 + phase) * 0.18 if (kind == "bat" or kind == "wraith") else absf(sin(elapsed_time * 5.2 + phase)) * 0.12)
		node.position = Vector3(e_pos.x, bob, e_pos.z)
		if e["wing_l"] != null and e["wing_r"] != null and freeze_t <= 0.0:
			var flap: float = sin(elapsed_time * 16.0 + phase) * 0.65
			(e["wing_l"] as Node3D).rotation.z = flap
			(e["wing_r"] as Node3D).rotation.z = -flap

		var flash: float = float(e["flash"])
		var meshes: Array[MeshInstance3D] = e["meshes"]
		var mats: Array[StandardMaterial3D] = e["mats"]
		if flash > 0.0:
			e["flash"] = maxf(0.0, flash - delta)
			for m in meshes:
				m.material_override = mat_hit_flash
		elif freeze_t > 0.0:
			for m in meshes:
				m.material_override = mat_freeze_tint
		elif bt > 0.0:
			for m in meshes:
				m.material_override = mat_burn_flash
		else:
			for m_idx in range(meshes.size()):
				meshes[m_idx].material_override = mats[m_idx]

		if player_invuln <= 0.0 and freeze_t <= 0.0 and dist < (float(e["radius"]) + 0.62):
			_handle_player_hit(e, float(e["damage"]))
			if is_game_over:
				return

func _handle_player_hit(attacker: Dictionary, raw_dmg: float) -> void:
	if randf() * 100.0 < player_dodge:
		player_invuln = 0.32
		_spawn_popup(player_pos + Vector3(0.0, 2.4, 0.0), "DODGE", Color(0.95, 0.98, 1.0), false)
		return
	var ep: Vector3 = attacker["pos"]
	var away: Vector3 = (ep - player_pos).normalized()
	away.y = 0.0

	if shield_hp > 0.0:
		shield_hp -= raw_dmg
		player_invuln = 0.38
		_spawn_fx_ring(player_pos + Vector3(0.0, 0.8, 0.0), mat_shield_ring, 3.2, 0.32)
		if shield_thorns_dmg > 0.0:
			_radial_damage(player_pos, 3.4, shield_thorns_dmg, false)
		if shield_hp <= 0.0:
			shield_hp = 0.0
			shield_regen_cd = maxf(3.8, 8.0 - float(shield_level) * 0.7)
			_spawn_popup(player_pos + Vector3(0.0, 2.5, 0.0), "SHIELD BREAK", Color(0.42, 0.86, 1.0), true)
		return

	var mit: float = 100.0 / (100.0 + player_defense * 3.2)
	var dmg: float = maxf(2.0, raw_dmg * mit)
	player_hp -= dmg
	player_invuln = 0.55
	player_hit_flash = 0.16
	camera_shake = maxf(camera_shake, 0.52)
	if player_thorns > 0.0:
		_damage_enemy(attacker, player_thorns, away * 1.4, false, false)
	if player_hp <= 0.0:
		player_hp = 0.0
		_trigger_game_over()

# --- Loot Generator, Chests, Magnet All & Pickups ---

func _rarity_mat(rarity: String) -> StandardMaterial3D:
	if rarity == "golden":
		return mat_rarity_golden
	if rarity == "epic":
		return mat_rarity_epic
	if rarity == "blue":
		return mat_rarity_blue
	return mat_rarity_green

func _roll_rarity(guaranteed_high: bool) -> String:
	var r: float = randf()
	if guaranteed_high:
		return "golden" if r < 0.42 else "epic"
	var luck_shift: float = clampf(elapsed_time / 240.0 + loot_luck_bonus, 0.0, 0.4)
	if r < 0.06 + luck_shift * 0.5:
		return "golden"
	if r < 0.22 + luck_shift:
		return "epic"
	if r < 0.56 + luck_shift * 0.5:
		return "blue"
	return "green"

func _generate_loot_item(forced_rarity: String = "") -> Dictionary:
	var rarity: String = forced_rarity if forced_rarity != "" else _roll_rarity(false)
	var rdef: Dictionary = rarity_defs[rarity]
	var min_rolls: int = int(rdef["min_rolls"])
	var max_rolls: int = int(rdef["max_rolls"])
	var roll_count: int = randi_range(min_rolls, max_rolls)
	var scale_mult: float = float(rdef["scale"]) * (1.0 + elapsed_time / 320.0)
	var slot: String = gear_slots[randi() % gear_slots.size()]
	var bases: Array = gear_slot_bases[slot]
	var base_name: String = str(bases[randi() % bases.size()])
	var stats: Dictionary = {}

	for _r in range(roll_count):
		var sd: Dictionary = stat_pool[randi() % stat_pool.size()]
		var sid: String = str(sd["id"])
		var val: float = randf_range(float(sd["min"]), float(sd["max"])) * scale_mult
		val = roundf(val * 10.0) / 10.0
		stats[sid] = float(stats.get(sid, 0.0)) + val

	return {
		"slot": slot,
		"slot_name": str(gear_slot_names[slot]),
		"name": "%s %s" % [str(rdef["name"]), base_name],
		"rarity": rarity,
		"rarity_name": str(rdef["name"]),
		"roll_count": roll_count,
		"stats": stats,
	}

func _format_item_stats(item: Dictionary) -> String:
	var istats: Dictionary = item["stats"]
	var lines: Array[String] = []
	for sd in stat_pool:
		var sid: String = str(sd["id"])
		if istats.has(sid):
			var v: float = float(istats[sid])
			var suf: String = str(sd["suffix"])
			if v == roundf(v):
				lines.append("+%d%s %s" % [int(v), suf, str(sd["label"])])
			else:
				lines.append("+%.1f%s %s" % [v, suf, str(sd["label"])])
	return " · ".join(lines)

func _spawn_chest() -> void:
	var angle: float = randf() * TAU
	var dist: float = randf_range(9.0, 26.0)
	var pos := Vector3(
		clampf(player_pos.x + cos(angle) * dist, -ARENA_HALF + 3.0, ARENA_HALF - 3.0),
		0.0,
		clampf(player_pos.z + sin(angle) * dist, -ARENA_HALF + 3.0, ARENA_HALF - 3.0),
	)
	var root := Node3D.new()
	root.position = pos
	var base := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = Vector3(1.25, 0.72, 0.85)
	base.mesh = bm
	base.material_override = mat_wood
	base.position = Vector3(0.0, 0.36, 0.0)
	root.add_child(base)
	var lid := MeshInstance3D.new()
	var lm := BoxMesh.new()
	lm.size = Vector3(1.3, 0.34, 0.9)
	lid.mesh = lm
	lid.material_override = mat_gold_trim
	lid.position = Vector3(0.0, 0.84, 0.0)
	root.add_child(lid)
	var gem := MeshInstance3D.new()
	gem.mesh = mesh_gem
	gem.scale = Vector3(0.75, 0.9, 0.75)
	gem.material_override = mat_rarity_golden
	gem.position = Vector3(0.0, 1.85, 0.0)
	root.add_child(gem)
	var lbl := Label3D.new()
	lbl.text = "CHEST"
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.font_size = 28
	lbl.modulate = Color(1.0, 0.86, 0.28)
	lbl.position = Vector3(0.0, 2.55, 0.0)
	root.add_child(lbl)
	world_entities.add_child(root)
	chests.append({"node": root, "gem": gem, "pos": pos})

func _spawn_loot_drop(pos: Vector3, item: Dictionary) -> void:
	var rarity: String = str(item["rarity"])
	var rmat: StandardMaterial3D = _rarity_mat(rarity)
	var rdef: Dictionary = rarity_defs[rarity]
	var root := Node3D.new()
	root.position = Vector3(pos.x, 0.0, pos.z)
	var orb := MeshInstance3D.new()
	orb.mesh = mesh_sphere
	orb.scale = Vector3(0.8, 0.8, 0.8)
	orb.material_override = rmat
	orb.position = Vector3(0.0, 0.8, 0.0)
	root.add_child(orb)
	if rarity == "epic" or rarity == "golden":
		var beam := MeshInstance3D.new()
		beam.mesh = mesh_beam
		beam.scale = Vector3(0.7 if rarity == "golden" else 0.45, 1.0, 0.7 if rarity == "golden" else 0.45)
		beam.material_override = rmat
		beam.position = Vector3(0.0, 4.5, 0.0)
		root.add_child(beam)
	var lbl := Label3D.new()
	lbl.text = str(item["slot_name"]).to_upper()
	lbl.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	lbl.font_size = 26
	lbl.modulate = rdef["color"]
	lbl.position = Vector3(0.0, 1.9, 0.0)
	root.add_child(lbl)
	world_entities.add_child(root)
	loot_drops.append({"node": root, "orb": orb, "pos": pos, "item": item})

func _spawn_magnet_orb(pos: Vector3) -> void:
	var root := Node3D.new()
	root.position = Vector3(pos.x, 0.65, pos.z)
	var ring := MeshInstance3D.new()
	ring.mesh = mesh_nova_ring
	ring.scale = Vector3(0.65, 0.35, 0.65)
	ring.material_override = mat_magnet
	root.add_child(ring)
	var core := MeshInstance3D.new()
	core.mesh = mesh_gem
	core.scale = Vector3(0.7, 0.9, 0.7)
	core.material_override = mat_spark_gold
	root.add_child(core)
	world_entities.add_child(root)
	magnet_orbs.append({"node": root, "pos": pos})

func _drop_loot(pos: Vector3, xp_value: float, is_boss: bool) -> void:
	var count: int = 5 if is_boss else 1
	for _j in range(count):
		var gem_pos := pos + Vector3(randf_range(-1.1, 1.1) if is_boss else 0.0, 0.52, randf_range(-1.1, 1.1) if is_boss else 0.0)
		var gem := MeshInstance3D.new()
		gem.mesh = mesh_gem
		gem.material_override = mat_gem_big if xp_value >= 3.0 else mat_gem
		gem.position = gem_pos
		world_entities.add_child(gem)
		gems.append({"node": gem, "pos": gem_pos, "value": xp_value / float(count)})
	if is_boss:
		_spawn_loot_drop(pos + Vector3(1.2, 0.0, 0.4), _generate_loot_item(_roll_rarity(true)))
		_spawn_magnet_orb(pos + Vector3(-1.2, 0.0, -0.4))
		for _h in range(2):
			_spawn_heart(pos + Vector3(randf_range(-1.2, 1.2), 0.6, randf_range(-1.2, 1.2)))
	elif randf() < 0.025:
		_spawn_magnet_orb(pos + Vector3(0.5, 0.0, 0.5))
	elif randf() < 0.055:
		_spawn_heart(pos + Vector3(0.65, 0.6, -0.4))

func _spawn_heart(pos: Vector3) -> void:
	var ht := MeshInstance3D.new()
	ht.mesh = mesh_heart
	ht.material_override = mat_heart
	ht.position = pos
	world_entities.add_child(ht)
	hearts.append({"node": ht, "pos": pos})

func _open_loot_card(item: Dictionary) -> void:
	pending_loot = item
	is_loot_open = true
	var rdef: Dictionary = rarity_defs[str(item["rarity"])]
	loot_panel.add_theme_stylebox_override("panel", _make_card_style(rdef["color"]))
	loot_title_label.text = "%s (%d random stat rolls)" % [str(item["name"]).to_upper(), int(item["roll_count"])]
	loot_title_label.modulate = rdef["color"]
	var slot: String = str(item["slot"])
	var eq_text: String = "None equipped"
	if equipped_gear.has(slot):
		var old_item: Dictionary = equipped_gear[slot]
		eq_text = "%s (%s)" % [str(old_item["name"]), _format_item_stats(old_item)]
	loot_body_label.text = "Slot: %s\\nNEW: %s\\n\\nEquipped: %s" % [str(item["slot_name"]), _format_item_stats(item), eq_text]
	loot_panel.visible = true

func _equip_pending_loot() -> void:
	if pending_loot.is_empty():
		return
	var slot: String = str(pending_loot["slot"])
	equipped_gear[slot] = pending_loot
	_recompute_stats(false)
	_show_banner("EQUIPPED %s" % str(pending_loot["name"]).to_upper(), 2.0)
	pending_loot = {}
	is_loot_open = false
	loot_panel.visible = false
	_update_hud()

func _salvage_pending_loot() -> void:
	if pending_loot.is_empty():
		return
	var rar: String = str(pending_loot["rarity"])
	var bonus_xp: float = 24.0 if rar == "golden" else 16.0 if rar == "epic" else 10.0 if rar == "blue" else 6.0
	xp += bonus_xp
	player_hp = minf(player_max_hp, player_hp + 20.0)
	_spawn_popup(player_pos + Vector3(0.0, 2.3, 0.0), "+%d XP  +20 HP" % int(bonus_xp), Color(0.32, 0.96, 0.64), false)
	pending_loot = {}
	is_loot_open = false
	loot_panel.visible = false
	if xp >= xp_to_next:
		_open_level_up()
	_update_hud()

func _update_pickups(delta: float) -> void:
	var mag_sq: float = 99999.0 if magnet_all_timer > 0.0 else (magnet_radius * magnet_radius)
	var pull_speed: float = 28.0 if magnet_all_timer > 0.0 else 14.5
	for i in range(gems.size() - 1, -1, -1):
		var g: Dictionary = gems[i]
		var gp: Vector3 = g["pos"]
		var gn := g["node"] as MeshInstance3D
		gn.rotation.y += delta * 2.8
		var dx: float = player_pos.x - gp.x
		var dz: float = player_pos.z - gp.z
		var d2: float = dx * dx + dz * dz
		if d2 < mag_sq:
			var pull := Vector3(dx, 0.0, dz).normalized()
			gp += pull * pull_speed * delta
			g["pos"] = gp
			gn.position = Vector3(gp.x, 0.52 + sin(elapsed_time * 5.0 + float(i)) * 0.14, gp.z)
		if d2 < 1.2 * 1.2:
			xp += float(g["value"]) * xp_mult
			gn.queue_free()
			gems.remove_at(i)
			if xp >= xp_to_next:
				_open_level_up()
				return

	for i in range(hearts.size() - 1, -1, -1):
		var h: Dictionary = hearts[i]
		var hp: Vector3 = h["pos"]
		var hn := h["node"] as MeshInstance3D
		hn.rotation.y += delta * 2.0
		if player_pos.distance_squared_to(hp) < 1.65 * 1.65:
			player_hp = minf(player_max_hp, player_hp + 32.0)
			_spawn_burst(player_pos + Vector3(0.0, 1.2, 0.0), mat_heart, 8, 4.0)
			hn.queue_free()
			hearts.remove_at(i)

	for i in range(magnet_orbs.size() - 1, -1, -1):
		var m: Dictionary = magnet_orbs[i]
		var mp: Vector3 = m["pos"]
		var mn := m["node"] as Node3D
		mn.rotation.y += delta * 3.4
		var dx: float = player_pos.x - mp.x
		var dz: float = player_pos.z - mp.z
		if (dx * dx + dz * dz) < 1.8 * 1.8:
			magnet_all_timer = 2.8
			_spawn_fx_ring(player_pos + Vector3(0.0, 0.4, 0.0), mat_shield_ring, 14.0, 0.55)
			_show_banner("ARCANE MAGNET — ALL XP PULLED!", 2.4)
			mn.queue_free()
			magnet_orbs.remove_at(i)

	for i in range(chests.size() - 1, -1, -1):
		var c: Dictionary = chests[i]
		var cp: Vector3 = c["pos"]
		(c["gem"] as MeshInstance3D).rotation.y += delta * 2.6
		var dx: float = player_pos.x - cp.x
		var dz: float = player_pos.z - cp.z
		if (dx * dx + dz * dz) < 2.2 * 2.2:
			_spawn_burst(cp + Vector3(0.0, 1.1, 0.0), mat_spark_gold, 14, 6.0)
			(c["node"] as Node3D).queue_free()
			chests.remove_at(i)
			_open_loot_card(_generate_loot_item())
			return

	for i in range(loot_drops.size() - 1, -1, -1):
		var ld: Dictionary = loot_drops[i]
		var lp: Vector3 = ld["pos"]
		(ld["orb"] as MeshInstance3D).rotation.y += delta * 3.0
		var dx: float = player_pos.x - lp.x
		var dz: float = player_pos.z - lp.z
		if (dx * dx + dz * dz) < 1.9 * 1.9:
			var item: Dictionary = ld["item"]
			(ld["node"] as Node3D).queue_free()
			loot_drops.remove_at(i)
			_open_loot_card(item)
			return

# --- Level Up, Stats Panel & HUD ---

func _toggle_stats_panel() -> void:
	is_stats_open = not is_stats_open
	stats_panel.visible = is_stats_open
	if is_stats_open:
		_refresh_stats_panel()

func _refresh_stats_panel() -> void:
	var hdef: Dictionary = hero_defs[selected_hero_id]
	var mit_pct: float = (1.0 - 100.0 / (100.0 + player_defense * 3.2)) * 100.0
	stats_left_label.text = "HERO: %s (%s)\\nLevel: %d  |  Kills: %d\\n\\nMax HP: %d (Regen %.1f/s)\\nDefense: %d (%.0f%% DR)\\nStrength: %d\\nSpell Power: %d\\nCrit Chance: %.0f%%\\nCooldown Red.: %.0f%%\\nDodge: %.0f%%\\nMove Speed: %.1f\\nMagnet Radius: %.1fm\\nThorns: %d\\nDash: %d charges (%.0f DMG)" % [
		str(hdef["name"]), str(hdef["role"]), level, kills,
		int(player_max_hp), player_hp_regen, int(player_defense), mit_pct,
		int(player_strength), int(player_spell_power), player_crit_chance, player_cdr,
		player_dodge, player_speed, magnet_radius, int(player_thorns),
		dash_charges_max, dash_damage_base,
	]
	var gear_lines: Array[String] = ["EQUIPPED GEAR (5 slots):"]
	for slot in gear_slots:
		var sname: String = str(gear_slot_names[slot])
		if equipped_gear.has(slot):
			var it: Dictionary = equipped_gear[slot]
			gear_lines.append("\\n[%s] %s (%d rolls)\\n  %s" % [sname, str(it["name"]), int(it["roll_count"]), _format_item_stats(it)])
		else:
			gear_lines.append("\\n[%s] Empty" % sname)
	stats_right_label.text = "\\n".join(gear_lines)

func _open_level_up() -> void:
	xp -= xp_to_next
	level += 1
	xp_to_next = roundf(xp_to_next * 1.34 + 5.0)
	is_leveling_up = true
	level_pillar_life = 0.9
	level_pillar_node.visible = true
	var pool: Array = upgrade_pool.duplicate()
	pool.shuffle()
	current_choices.clear()
	for i in range(3):
		var u: Dictionary = pool[i]
		current_choices.append(u)
		level_buttons[i].text = "[%d] %s\\n%s" % [i + 1, str(u["title"]), str(u["desc"])]
	level_panel.visible = true

func _on_upgrade_selected(idx: int) -> void:
	if not is_leveling_up or idx < 0 or idx >= current_choices.size():
		return
	var id: String = str(current_choices[idx]["id"])
	match id:
		"multishot":
			bolt_count += 1
		"rapid":
			bolt_cooldown = maxf(0.14, bolt_cooldown * 0.85)
		"pierce":
			bolt_pierce += 1
		"orb":
			orb_count += 1
			_sync_orb_nodes()
		"nova":
			nova_level += 1
			nova_radius += 0.8
			nova_cooldown = maxf(2.0, nova_cooldown - 0.35)
			nova_damage += 16.0
			nova_timer = minf(nova_timer, 0.35)
		"fireball":
			fireball_level += 1
			fireball_cd = maxf(1.0, fireball_cd * 0.9)
			fireball_timer = minf(fireball_timer, 0.35)
		"ice":
			ice_level += 1
			ice_cd = maxf(0.95, ice_cd * 0.9)
			ice_timer = minf(ice_timer, 0.35)
		"lightning":
			lightning_level += 1
			lightning_cd = maxf(1.05, lightning_cd * 0.9)
			lightning_timer = minf(lightning_timer, 0.35)
		"shield":
			shield_level += 1
			_recompute_stats(false)
			shield_hp = shield_max_hp
			_spawn_fx_ring(player_pos + Vector3(0.0, 0.8, 0.0), mat_shield_ring, 3.0, 0.38)
		"meteor":
			meteor_level += 1
			meteor_cd = maxf(2.2, meteor_cd * 0.88)
			meteor_timer = minf(meteor_timer, 0.5)
		"turret":
			turret_level += 1
			turret_cd = maxf(4.5, turret_cd * 0.9)
			turret_timer = minf(turret_timer, 0.4)
		"mod_split":
			mod_split_level += 1
		"mod_bounce":
			mod_bounce_level += 1
		"mod_giant":
			mod_giant_level += 1
		"mod_parasite":
			mod_parasite_level += 1
		"poison":
			poison_level += 1
			poison_cd = maxf(1.2, poison_cd * 0.9)
			poison_timer = minf(poison_timer, 0.35)
		"gravity":
			gravity_level += 1
			gravity_cd = maxf(3.6, gravity_cd * 0.9)
			gravity_timer = minf(gravity_timer, 0.45)
		"chrono":
			chrono_level += 1
			chrono_cd = maxf(6.0, chrono_cd * 0.9)
			chrono_timer = minf(chrono_timer, 0.5)
		"doom":
			doom_level += 1
			doom_cd = maxf(2.6, doom_cd * 0.88)
			doom_timer = minf(doom_timer, 0.5)
		"corpse_harvest":
			corpse_harvest_level += 1
		"pact_blood":
			level_stats["strength"] = float(level_stats["strength"]) + 14.0
			level_stats["spell_power"] = float(level_stats["spell_power"]) + 14.0
			level_stats["max_hp"] = float(level_stats["max_hp"]) - maxf(12.0, player_max_hp * 0.18)
			_recompute_stats(false)
			player_hp = player_max_hp
			_show_banner("BLOOD TITHE SEALED — FULL HEAL & POWER!", 2.2)
		"pact_glass":
			crit_dmg_mult += 0.7
			bolt_count += 1
			level_stats["defense"] = float(level_stats["defense"]) - maxf(4.0, player_defense * 0.5)
			_show_banner("GLASS CANNON — MASSIVE CRITS!", 2.2)
		"pact_greed":
			xp_mult += 0.55
			loot_luck_bonus += 0.12
			greed_risk_mult += 0.2
			_show_banner("RECKLESS GREED — FASTER FOES, RICHER LOOT!", 2.2)
		"dash_dmg":
			dash_damage_base += 28.0
			dash_nova_level += 1
		"dash_charges":
			dash_charges_max = mini(5, dash_charges_max + 1)
			dash_charges = dash_charges_max
			dash_distance_mult = minf(1.6, dash_distance_mult + 0.12)
		"dash_cd":
			dash_cooldown_base = maxf(0.75, dash_cooldown_base * 0.8)
			dash_distance_mult = minf(1.6, dash_distance_mult + 0.14)
		"magnet":
			level_stats["magnet"] = float(level_stats["magnet"]) + 2.6
			magnet_all_timer = maxf(magnet_all_timer, 0.55)
		"stat_str":
			level_stats["strength"] = float(level_stats["strength"]) + 6.0
		"stat_int":
			level_stats["spell_power"] = float(level_stats["spell_power"]) + 7.0
		"stat_def":
			level_stats["defense"] = float(level_stats["defense"]) + 6.0
			level_stats["max_hp"] = float(level_stats["max_hp"]) + 25.0
			level_stats["thorns"] = float(level_stats["thorns"]) + 5.0
		"stat_crit":
			level_stats["crit_chance"] = float(level_stats["crit_chance"]) + 6.0
			level_stats["cdr"] = float(level_stats["cdr"]) + 4.0
		"stat_spd":
			level_stats["speed"] = float(level_stats["speed"]) + 0.9
			level_stats["dodge"] = float(level_stats["dodge"]) + 4.0

	_recompute_stats(false)
	is_leveling_up = false
	level_panel.visible = false
	_update_hud()

func _trigger_game_over() -> void:
	is_game_over = true
	var mins: int = floori(elapsed_time / 60.0)
	var secs: int = int(elapsed_time) % 60
	var hdef: Dictionary = hero_defs[selected_hero_id]
	gameover_label.text = "FALLEN IN THE NIGHT\\n%s  ·  Survived %02d:%02d\\nKills: %d  |  Level: %d  |  Gear: %d/5" % [str(hdef["name"]), mins, secs, kills, level, equipped_gear.size()]
	gameover_panel.visible = true

func _update_hud() -> void:
	var hdef: Dictionary = hero_defs[selected_hero_id]
	hp_bar.max_value = maxf(1.0, player_max_hp)
	hp_bar.value = player_hp
	if shield_level > 0:
		shield_bar.max_value = maxf(1.0, shield_max_hp)
		shield_bar.value = shield_hp
	var cd_scale: float = clampf(1.0 - player_cdr * 0.01, 0.38, 1.15)
	var eff_dash_cd: float = maxf(0.65, dash_cooldown_base * cd_scale)
	dash_bar.max_value = float(dash_charges_max)
	dash_bar.value = float(dash_charges) + (dash_regen_timer / eff_dash_cd if dash_charges < dash_charges_max else 0.0)
	xp_bar.max_value = maxf(1.0, xp_to_next)
	xp_bar.value = xp

	stats_label.text = "%s  HP %d/%d  LVL %d  Kills %d" % [str(hdef["name"]), int(player_hp), int(player_max_hp), level, kills]
	weapon_label.text = "STR %d | SP %d | DEF %d | CRIT %.0f%% | DASH %d/%d | MAG %.0fm" % [
		int(player_strength), int(player_spell_power), int(player_defense),
		player_crit_chance, dash_charges, dash_charges_max, magnet_radius,
	]

	var tags: Array[String] = []
	tags.append("BOLT x%d" % bolt_count)
	if orb_count > 0:
		tags.append("ORB x%d" % orb_count)
	if nova_level > 0:
		tags.append("NOVA %d" % nova_level)
	if fireball_level > 0:
		tags.append("FIRE %d" % fireball_level)
	if ice_level > 0:
		tags.append("ICE %d" % ice_level)
	if lightning_level > 0:
		tags.append("LTNG %d" % lightning_level)
	if shield_level > 0:
		tags.append("SHLD %d" % shield_level)
	if meteor_level > 0:
		tags.append("MTR %d" % meteor_level)
	if turret_level > 0:
		tags.append("TWR %d" % turret_level)
	if poison_level > 0:
		tags.append("PSN %d" % poison_level)
	if gravity_level > 0:
		tags.append("GRV %d" % gravity_level)
	if chrono_level > 0:
		tags.append("CHR %d" % chrono_level)
	if doom_level > 0:
		tags.append("DOOM %d" % doom_level)
	if mod_split_level > 0:
		tags.append("SPLIT")
	if mod_bounce_level > 0:
		tags.append("BNC %d" % mod_bounce_level)
	if mod_parasite_level > 0:
		tags.append("PRST")
	if dash_damage_base > 0.0:
		tags.append("DMG-DASH")
	ability_bar_label.text = "  |  ".join(tags)

	var mins: int = floori(elapsed_time / 60.0)
	var secs: int = int(elapsed_time) % 60
	timer_label.text = "%02d:%02d" % [mins, secs]
	if boss_active_hp >= 0.0:
		boss_panel.visible = true
		boss_bar.max_value = boss_active_max_hp
		boss_bar.value = boss_active_hp
	else:
		boss_panel.visible = false
`;
}
