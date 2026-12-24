// Modular GDScript section 4/4 for 3D Nightfall Survivor (Godot 4.8):
// Emergent spellcrafting triggers, elemental reactions, gravity wells, chrono warp, doom mark, volatile hazards & cursed reroll.

export function buildSurvivor3dCombosSection(): string {
  return `
# --- Emergent Spellcrafting, Elemental Reactions & Environmental Hazards ---

func _fire_poison_volley() -> void:
	var idx: int = _find_nearest_enemy_idx(player_pos, 28.0)
	if idx < 0:
		return
	var to_target: Vector3 = (enemies[idx]["pos"] as Vector3) - player_pos
	to_target.y = 0.0
	var base_angle: float = atan2(to_target.x, to_target.z)
	var count: int = 1 + mini(3, int((poison_level + 1) / 2))
	var dmg: float = 14.0 + float(poison_level) * 8.0 + player_spell_power * 0.95
	for i in range(count):
		var a: float = base_angle + (float(i) - float(count - 1) * 0.5) * 0.24
		var dir := Vector3(sin(a), 0.0, cos(a))
		var node := MeshInstance3D.new()
		node.mesh = mesh_sphere
		var sc: float = 0.72 + float(mod_giant_level) * 0.14
		node.scale = Vector3(sc, sc, sc)
		node.material_override = mat_poison
		var sp := player_pos + Vector3(0.0, 1.2, 0.0)
		node.position = sp
		world_entities.add_child(node)
		projectiles.append({
			"node": node, "kind": "poison", "pos": sp, "origin": sp, "vel": dir * 19.0,
			"life": 1.9, "damage": dmg, "pierce": 1, "bounces": mod_bounce_level,
			"split_done": false, "last_hit_id": -1,
		})

func _spawn_split_projectiles(origin: Vector3, base_vel: Vector3, dmg: float) -> void:
	var horiz := Vector3(base_vel.x, 0.0, base_vel.z).normalized()
	if horiz.length_squared() < 0.01:
		return
	var perp := Vector3(-horiz.z, 0.0, horiz.x)
	var speed: float = maxf(18.0, base_vel.length() * 0.9)
	for side in [-1.0, 1.0]:
		var dir: Vector3 = perp * side
		var bn := MeshInstance3D.new()
		bn.mesh = mesh_bolt
		bn.scale = Vector3(0.75, 0.75, 0.75)
		bn.material_override = mat_spark_purple
		bn.position = origin
		bn.rotation = Vector3(PI * 0.5, atan2(dir.x, dir.z), 0.0)
		world_entities.add_child(bn)
		projectiles.append({
			"node": bn, "kind": "bolt", "pos": origin, "origin": origin, "vel": dir * speed,
			"life": 0.95, "damage": dmg * (0.58 + float(mod_split_level) * 0.12),
			"pierce": 0, "bounces": 0, "split_done": true, "last_hit_id": -1,
		})

func _cast_gravity_well() -> void:
	var idx: int = _find_nearest_enemy_idx(player_pos, 26.0)
	if idx < 0:
		return
	var pos: Vector3 = enemies[idx]["pos"]
	var core := MeshInstance3D.new()
	core.mesh = mesh_sphere
	core.scale = Vector3(1.15, 0.35, 1.15)
	core.material_override = mat_gravity
	core.position = Vector3(pos.x, 0.3, pos.z)
	fx_layer.add_child(core)
	var ring := MeshInstance3D.new()
	ring.mesh = mesh_nova_ring
	ring.scale = Vector3(5.5, 0.25, 5.5)
	ring.material_override = mat_gravity
	ring.position = Vector3(pos.x, 0.22, pos.z)
	fx_layer.add_child(ring)
	wells.append({"core": core, "ring": ring, "pos": pos, "life": 4.0 + float(gravity_level) * 0.6, "radius": 6.5 + float(gravity_level) * 0.8, "tick": 0.0})

func _update_wells(delta: float) -> void:
	for i in range(wells.size() - 1, -1, -1):
		var w: Dictionary = wells[i]
		var life: float = float(w["life"]) - delta
		w["life"] = life
		var wp: Vector3 = w["pos"]
		var r: float = float(w["radius"])
		var r2: float = r * r
		(w["ring"] as MeshInstance3D).rotation.y += delta * 5.2
		var tick: float = float(w["tick"]) - delta
		var do_dmg: bool = tick <= 0.0
		if do_dmg:
			tick = 0.55
		w["tick"] = tick
		for e in enemies:
			var ep: Vector3 = e["pos"]
			var diff: Vector3 = wp - ep
			diff.y = 0.0
			var d2: float = diff.length_squared()
			if d2 < r2 and d2 > 0.25:
				var pull_str: float = 5.4 if not bool(e["boss"]) else 1.8
				ep += diff.normalized() * pull_str * delta
				e["pos"] = ep
				if do_dmg:
					_damage_enemy(e, 6.0 + float(gravity_level) * 4.5 + player_spell_power * 0.4, Vector3.ZERO, false, true)
		if life <= 0.0:
			(w["core"] as MeshInstance3D).queue_free()
			(w["ring"] as MeshInstance3D).queue_free()
			wells.remove_at(i)

func _cast_chrono_warp() -> void:
	chrono_active_timer = 3.2 + float(chrono_level) * 0.7
	_spawn_fx_ring(player_pos + Vector3(0.0, 0.45, 0.0), mat_chrono_ring, 18.0, 0.75)
	_show_banner("CHRONO WARP — ENEMIES -70% SPD · CASTS +42%!", 2.2)

func _cast_doom_mark() -> void:
	var best_idx: int = -1
	var best_hp: float = -1.0
	for i in range(enemies.size()):
		var e: Dictionary = enemies[i]
		if float(e["doom_time"]) > 0.0:
			continue
		var eh: float = float(e["hp"])
		if eh > best_hp and player_pos.distance_squared_to(e["pos"]) < 26.0 * 26.0:
			best_hp = eh
			best_idx = i
	if best_idx < 0:
		return
	var target: Dictionary = enemies[best_idx]
	target["doom_time"] = 5.0
	if target["doom_node"] == null:
		var ring := MeshInstance3D.new()
		ring.mesh = mesh_nova_ring
		ring.scale = Vector3(1.15, 0.25, 1.15)
		ring.material_override = mat_doom_ring
		ring.position = Vector3(0.0, 2.35 if bool(target["boss"]) else 1.95, 0.0)
		(target["node"] as Node3D).add_child(ring)
		target["doom_node"] = ring
	(target["doom_node"] as MeshInstance3D).visible = true
	_spawn_popup((target["pos"] as Vector3) + Vector3(0.0, 2.6, 0.0), "DOOMED", Color(1.0, 0.28, 0.36), false)

func _spawn_hazard() -> void:
	var angle: float = randf() * TAU
	var dist: float = randf_range(8.0, 24.0)
	var pos := Vector3(
		clampf(player_pos.x + cos(angle) * dist, -ARENA_HALF + 3.0, ARENA_HALF - 3.0),
		0.0,
		clampf(player_pos.z + sin(angle) * dist, -ARENA_HALF + 3.0, ARENA_HALF - 3.0),
	)
	var hkind: String = "barrel" if randf() < 0.55 else "crystal"
	var node := MeshInstance3D.new()
	if hkind == "barrel":
		var bm := CylinderMesh.new()
		bm.top_radius = 0.52
		bm.bottom_radius = 0.56
		bm.height = 1.25
		node.mesh = bm
		node.material_override = mat_barrel
		node.position = Vector3(pos.x, 0.62, pos.z)
	else:
		node.mesh = mesh_gem
		node.scale = Vector3(1.65, 2.1, 1.65)
		node.material_override = mat_crystal
		node.position = Vector3(pos.x, 0.95, pos.z)
	world_entities.add_child(node)
	hazards.append({"node": node, "kind": hkind, "pos": pos})

func _detonate_hazard(idx: int) -> void:
	if idx < 0 or idx >= hazards.size():
		return
	var h: Dictionary = hazards[idx]
	var hp: Vector3 = h["pos"]
	var hkind: String = str(h["kind"])
	(h["node"] as MeshInstance3D).queue_free()
	hazards.remove_at(idx)
	if hkind == "barrel":
		camera_shake = maxf(camera_shake, 0.6)
		_spawn_fx_ring(hp + Vector3(0.0, 0.4, 0.0), mat_fire_ring, 6.2, 0.45)
		_spawn_burst(hp + Vector3(0.0, 1.0, 0.0), mat_spark_orange, 16, 8.0)
		_spawn_popup(hp + Vector3(0.0, 2.2, 0.0), "BOOM!", Color(1.0, 0.58, 0.16), true)
		_radial_damage(hp, 6.2, 58.0 + player_spell_power * 1.6, true)
	else:
		_spawn_fx_ring(hp + Vector3(0.0, 0.4, 0.0), mat_shield_ring, 6.4, 0.45)
		_spawn_burst(hp + Vector3(0.0, 1.0, 0.0), mat_ice, 14, 7.0)
		_spawn_popup(hp + Vector3(0.0, 2.2, 0.0), "SHATTER!", Color(0.52, 0.94, 1.0), true)
		var r2: float = 6.4 * 6.4
		for e in enemies:
			var ep: Vector3 = e["pos"]
			if hp.distance_squared_to(ep) <= r2:
				_freeze_enemy(e, 2.4)
				_damage_enemy(e, 34.0 + player_spell_power * 1.1, Vector3.ZERO, false, false)

func _check_element_reaction(e: Dictionary, elem: String) -> void:
	var ep: Vector3 = e["pos"]
	if elem == "fire":
		if float(e["freeze_time"]) > 0.0 or float(e["slow_time"]) > 0.0:
			e["freeze_time"] = 0.0
			if e["ice_node"] != null:
				(e["ice_node"] as MeshInstance3D).visible = false
			_spawn_fx_ring(ep + Vector3(0.0, 0.4, 0.0), mat_fire_ring, 3.8, 0.32)
			_spawn_popup(ep + Vector3(0.0, 2.5, 0.0), "MELT!", Color(1.0, 0.72, 0.25), true)
			_radial_damage(ep, 3.8, 28.0 + player_spell_power * 1.2, false)
		elif float(e["poison_time"]) > 0.0:
			e["poison_time"] = 0.0
			_spawn_fx_ring(ep + Vector3(0.0, 0.4, 0.0), mat_fire_ring, 4.6, 0.36)
			_spawn_popup(ep + Vector3(0.0, 2.5, 0.0), "IGNITE!", Color(0.65, 1.0, 0.28), true)
			_radial_damage(ep, 4.6, 36.0 + player_spell_power * 1.35, true)
	elif elem == "ice":
		if float(e["burn_time"]) > 0.0:
			e["burn_time"] = 0.0
			_spawn_fx_ring(ep + Vector3(0.0, 0.4, 0.0), mat_shield_ring, 3.8, 0.32)
			_spawn_popup(ep + Vector3(0.0, 2.5, 0.0), "THERMAL SHOCK!", Color(0.62, 0.92, 1.0), true)
			_radial_damage(ep, 3.8, 28.0 + player_spell_power * 1.2, false)
	elif elem == "lightning":
		if float(e["freeze_time"]) > 0.0 or float(e["slow_time"]) > 0.0:
			_spawn_popup(ep + Vector3(0.0, 2.5, 0.0), "SUPERCONDUCT!", Color(0.55, 0.92, 1.0), true)
			_radial_damage(ep, 4.5, 24.0 + player_spell_power * 1.1, false)
	elif elem == "poison":
		if float(e["burn_time"]) > 0.0:
			e["burn_time"] = 0.0
			_spawn_fx_ring(ep + Vector3(0.0, 0.4, 0.0), mat_poison_ring, 4.6, 0.36)
			_spawn_popup(ep + Vector3(0.0, 2.5, 0.0), "IGNITE!", Color(0.65, 1.0, 0.28), true)
			_radial_damage(ep, 4.6, 36.0 + player_spell_power * 1.35, true)

func _trigger_on_kill_synergies(e_pos: Vector3) -> void:
	if corpse_harvest_level > 0 and player_pos.distance_squared_to(e_pos) < 12.0 * 12.0:
		player_hp = minf(player_max_hp, player_hp + 1.5 * float(corpse_harvest_level))
	if mod_parasite_level > 0:
		_spawn_fx_ring(e_pos + Vector3(0.0, 0.35, 0.0), mat_poison_ring, 2.6 + float(mod_parasite_level) * 0.45, 0.3)
		var count: int = mini(3, mod_parasite_level)
		for _p in range(count):
			var a: float = randf() * TAU
			var dir := Vector3(cos(a), 0.0, sin(a))
			var bn := MeshInstance3D.new()
			bn.mesh = mesh_bolt
			bn.scale = Vector3(0.68, 0.68, 0.68)
			bn.material_override = mat_poison
			var sp := e_pos + Vector3(0.0, 1.1, 0.0)
			bn.position = sp
			bn.rotation = Vector3(PI * 0.5, atan2(dir.x, dir.z), 0.0)
			world_entities.add_child(bn)
			projectiles.append({
				"node": bn, "kind": "poison", "pos": sp, "origin": sp, "vel": dir * 20.0,
				"life": 1.1, "damage": 14.0 + float(mod_parasite_level) * 7.0 + player_spell_power * 0.65,
				"pierce": 0, "bounces": 0, "split_done": true, "last_hit_id": -1,
			})

func _reroll_level_choices() -> void:
	if not is_leveling_up:
		return
	var cost: float = maxf(6.0, player_hp * 0.1)
	if player_hp <= cost + 4.0:
		level_reroll_btn.text = "Not enough HP to reroll!"
		return
	player_hp -= cost
	level_reroll_count += 1
	var pool: Array = upgrade_pool.duplicate()
	pool.shuffle()
	current_choices.clear()
	for i in range(3):
		var u: Dictionary = pool[i]
		current_choices.append(u)
		level_buttons[i].text = "[%d] %s\\n%s" % [i + 1, str(u["title"]), str(u["desc"])]
	_update_hud()
`;
}
