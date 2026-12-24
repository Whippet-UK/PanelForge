// Modular GDScript section 2/3 for 3D Nightfall Survivor (Godot 4.8):
// 4 hero 3D models, camera orbit/turntable, responsive HUD/modals, radar, reset, input & main loop.

export function buildSurvivor3dWorldSection(atmosphereLabel: string): string {
  return `
func _build_player() -> void:
	player = Node3D.new()
	add_child(player)

	player_body = Node3D.new()
	player_body.scale = Vector3(1.18, 1.18, 1.18)
	player.add_child(player_body)

	# Glowing ground halo ring (color matches active hero)
	player_ring = MeshInstance3D.new()
	var ring_mesh := TorusMesh.new()
	ring_mesh.inner_radius = 0.86
	ring_mesh.outer_radius = 1.0
	ring_mesh.rings = 32
	ring_mesh.ring_segments = 10
	player_ring.mesh = ring_mesh
	player_ring_mat = _make_alpha_emissive_mat(Color(0.4, 0.88, 1.0, 0.68), Color(0.32, 0.84, 1.0), 2.2)
	player_ring.material_override = player_ring_mat
	player_ring.scale = Vector3(1.0, 0.25, 1.0)
	player_ring.position = Vector3(0.0, 0.08, 0.0)
	player.add_child(player_ring)

	# Aegis Shield barrier (visible when shield ability is unlocked & active)
	player_shield_node = MeshInstance3D.new()
	var sh_mesh := SphereMesh.new()
	sh_mesh.radius = 1.65
	sh_mesh.height = 3.0
	sh_mesh.radial_segments = 24
	sh_mesh.rings = 14
	player_shield_node.mesh = sh_mesh
	player_shield_node.material_override = mat_shield
	player_shield_node.position = Vector3(0.0, 1.32, 0.0)
	player_shield_node.visible = false
	player.add_child(player_shield_node)

	player_shield_ring = MeshInstance3D.new()
	player_shield_ring.mesh = mesh_nova_ring
	player_shield_ring.material_override = mat_shield_ring
	player_shield_ring.scale = Vector3(1.72, 0.22, 1.72)
	player_shield_ring.position = Vector3(0.0, 1.15, 0.0)
	player_shield_ring.visible = false
	player.add_child(player_shield_ring)

	player_lantern = OmniLight3D.new()
	player_lantern.light_color = Color(0.58, 0.88, 1.0)
	player_lantern.light_energy = 3.8
	player_lantern.omni_range = 12.5
	player_lantern.omni_attenuation = 1.25
	player_lantern.position = Vector3(-0.42, 1.85, 0.0)
	player.add_child(player_lantern)

	# Angled tactical 3D camera — add_child MUST precede look_at()
	camera = Camera3D.new()
	camera.fov = 50.0
	camera.near = 0.2
	camera.far = 180.0
	add_child(camera)
	camera.current = true
	_snap_camera()

	dust_particles = CPUParticles3D.new()
	dust_particles.amount = 65
	dust_particles.lifetime = 5.5
	dust_particles.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	dust_particles.emission_box_extents = Vector3(18.0, 5.5, 18.0)
	dust_particles.position = Vector3(0.0, 3.2, 0.0)
	dust_particles.gravity = Vector3(0.15, -0.18, 0.08)
	dust_particles.initial_velocity_min = 0.25
	dust_particles.initial_velocity_max = 0.65
	dust_particles.scale_amount_min = 0.3
	dust_particles.scale_amount_max = 0.65
	dust_particles.mesh = mesh_spark
	dust_particles.material_override = mat_spark_cyan
	add_child(dust_particles)

func _rebuild_hero_mesh(hero_id: String) -> void:
	for c in player_body.get_children():
		player_body.remove_child(c)
		c.queue_free()
	player_tint_meshes.clear()
	player_base_mats.clear()

	var hdef: Dictionary = hero_defs[hero_id]
	var accent: Color = hdef["color"]
	player_ring_mat.albedo_color = Color(accent.r, accent.g, accent.b, 0.72)
	player_ring_mat.emission = accent
	player_lantern.light_color = accent.lerp(Color(1.0, 1.0, 1.0), 0.35)

	var mat_primary := StandardMaterial3D.new()
	var mat_secondary := StandardMaterial3D.new()
	var mat_accent := StandardMaterial3D.new()
	var mat_boots := StandardMaterial3D.new()
	var mat_eye := _make_emissive_mat(accent.lerp(Color.WHITE, 0.4), accent, 3.4)

	if hero_id == "wizard":
		mat_primary.albedo_color = Color(0.28, 0.14, 0.52)
		mat_primary.roughness = 0.65
		mat_primary.emission_enabled = true
		mat_primary.emission = Color(0.18, 0.06, 0.36)
		mat_primary.emission_energy_multiplier = 0.6
		mat_secondary.albedo_color = Color(0.42, 0.2, 0.72)
		mat_secondary.roughness = 0.55
		mat_accent.albedo_color = Color(0.95, 0.78, 0.28)
		mat_accent.metallic = 0.85
		mat_accent.roughness = 0.25
		mat_boots.albedo_color = Color(0.16, 0.1, 0.28)
	elif hero_id == "robot":
		mat_primary.albedo_color = Color(0.38, 0.46, 0.54)
		mat_primary.metallic = 0.82
		mat_primary.roughness = 0.3
		mat_secondary.albedo_color = Color(0.24, 0.32, 0.4)
		mat_secondary.metallic = 0.78
		mat_secondary.roughness = 0.36
		mat_accent.albedo_color = Color(0.98, 0.68, 0.18)
		mat_accent.metallic = 0.6
		mat_accent.roughness = 0.25
		mat_accent.emission_enabled = true
		mat_accent.emission = Color(0.95, 0.58, 0.12)
		mat_accent.emission_energy_multiplier = 0.9
		mat_boots.albedo_color = Color(0.2, 0.24, 0.3)
		mat_boots.metallic = 0.7
	elif hero_id == "rogue":
		mat_primary.albedo_color = Color(0.16, 0.22, 0.2)
		mat_primary.roughness = 0.62
		mat_secondary.albedo_color = Color(0.14, 0.46, 0.32)
		mat_secondary.roughness = 0.58
		mat_secondary.emission_enabled = true
		mat_secondary.emission = Color(0.06, 0.28, 0.18)
		mat_secondary.emission_energy_multiplier = 0.5
		mat_accent.albedo_color = Color(0.68, 0.88, 0.78)
		mat_accent.metallic = 0.8
		mat_accent.roughness = 0.24
		mat_boots.albedo_color = Color(0.12, 0.15, 0.14)
	else:
		mat_primary.albedo_color = Color(0.32, 0.48, 0.74)
		mat_primary.metallic = 0.68
		mat_primary.roughness = 0.28
		mat_primary.emission_enabled = true
		mat_primary.emission = Color(0.1, 0.22, 0.4)
		mat_primary.emission_energy_multiplier = 0.55
		mat_secondary.albedo_color = Color(0.2, 0.38, 0.68)
		mat_secondary.roughness = 0.62
		mat_accent.albedo_color = Color(0.96, 0.78, 0.28)
		mat_accent.metallic = 0.88
		mat_accent.roughness = 0.22
		mat_boots.albedo_color = Color(0.18, 0.22, 0.3)

	# Articulated boots / legs
	var leg_mesh := BoxMesh.new()
	leg_mesh.size = Vector3(0.28 if hero_id == "robot" else 0.23, 0.62, 0.3 if hero_id == "robot" else 0.27)
	player_leg_l = MeshInstance3D.new()
	player_leg_l.mesh = leg_mesh
	player_leg_l.material_override = mat_boots
	player_leg_l.position = Vector3(-0.22 if hero_id == "robot" else -0.18, 0.34, 0.0)
	player_body.add_child(player_leg_l)
	player_tint_meshes.append(player_leg_l)
	player_base_mats.append(mat_boots)

	player_leg_r = MeshInstance3D.new()
	player_leg_r.mesh = leg_mesh
	player_leg_r.material_override = mat_boots
	player_leg_r.position = Vector3(0.22 if hero_id == "robot" else 0.18, 0.34, 0.0)
	player_body.add_child(player_leg_r)
	player_tint_meshes.append(player_leg_r)
	player_base_mats.append(mat_boots)

	# Torso silhouette tailored to hero
	var torso := MeshInstance3D.new()
	if hero_id == "robot":
		var tm_box := BoxMesh.new()
		tm_box.size = Vector3(1.12, 1.15, 0.76)
		torso.mesh = tm_box
		torso.position = Vector3(0.0, 1.18, 0.0)
	elif hero_id == "wizard":
		var tm_robe := CylinderMesh.new()
		tm_robe.top_radius = 0.34
		tm_robe.bottom_radius = 0.62
		tm_robe.height = 1.48
		torso.mesh = tm_robe
		torso.position = Vector3(0.0, 0.96, 0.0)
	else:
		var tm_cap := CapsuleMesh.new()
		tm_cap.radius = 0.36 if hero_id == "rogue" else 0.43
		tm_cap.height = 1.24
		torso.mesh = tm_cap
		torso.position = Vector3(0.0, 1.12, 0.0)
	torso.material_override = mat_primary
	player_body.add_child(torso)
	player_tint_meshes.append(torso)
	player_base_mats.append(mat_primary)

	# Shoulders
	for sx in [-0.52, 0.52]:
		var p := MeshInstance3D.new()
		if hero_id == "robot":
			var pm_box := BoxMesh.new()
			pm_box.size = Vector3(0.42, 0.42, 0.46)
			p.mesh = pm_box
			p.position = Vector3(sx * 1.15, 1.56, 0.0)
		else:
			var pm := SphereMesh.new()
			pm.radius = 0.2 if hero_id == "rogue" else 0.26
			pm.height = 0.36 if hero_id == "rogue" else 0.42
			p.mesh = pm
			p.position = Vector3(sx * (0.85 if hero_id == "rogue" else 0.95), 1.54, 0.0)
		p.material_override = mat_accent
		player_body.add_child(p)
		player_tint_meshes.append(p)
		player_base_mats.append(mat_accent)

	# Head / Helm / Hat
	var head := MeshInstance3D.new()
	if hero_id == "robot":
		var hm_box := BoxMesh.new()
		hm_box.size = Vector3(0.68, 0.48, 0.54)
		head.mesh = hm_box
		head.position = Vector3(0.0, 2.02, 0.0)
	else:
		var hm := SphereMesh.new()
		hm.radius = 0.31
		hm.height = 0.62
		head.mesh = hm
		head.position = Vector3(0.0, 1.98, 0.0)
	head.material_override = mat_secondary
	player_body.add_child(head)
	player_tint_meshes.append(head)
	player_base_mats.append(mat_secondary)

	if hero_id == "wizard":
		var brim := MeshInstance3D.new()
		var bm := CylinderMesh.new()
		bm.top_radius = 0.58
		bm.bottom_radius = 0.62
		bm.height = 0.08
		brim.mesh = bm
		brim.material_override = mat_primary
		brim.position = Vector3(0.0, 2.18, 0.0)
		player_body.add_child(brim)
		var cone := MeshInstance3D.new()
		var cm := CylinderMesh.new()
		cm.top_radius = 0.04
		cm.bottom_radius = 0.38
		cm.height = 0.92
		cone.mesh = cm
		cone.material_override = mat_primary
		cone.position = Vector3(0.0, 2.62, 0.06)
		cone.rotation_degrees = Vector3(-12.0, 0.0, 0.0)
		player_body.add_child(cone)
	elif hero_id == "knight":
		var crest := MeshInstance3D.new()
		var cr := BoxMesh.new()
		cr.size = Vector3(0.08, 0.3, 0.52)
		crest.mesh = cr
		crest.material_override = mat_accent
		crest.position = Vector3(0.0, 2.3, 0.05)
		player_body.add_child(crest)

	# Glowing visor / eyes (facing -Z)
	if hero_id == "robot":
		var visor := MeshInstance3D.new()
		var vm := BoxMesh.new()
		vm.size = Vector3(0.48, 0.12, 0.08)
		visor.mesh = vm
		visor.material_override = mat_eye
		visor.position = Vector3(0.0, 2.02, -0.28)
		player_body.add_child(visor)
	else:
		for ex in [-0.11, 0.11]:
			var eye := MeshInstance3D.new()
			var em := BoxMesh.new()
			em.size = Vector3(0.09, 0.05, 0.06)
			eye.mesh = em
			eye.material_override = mat_eye
			eye.position = Vector3(ex, 2.0, -0.28)
			player_body.add_child(eye)

	# Flowing cape / scarf / reactor pack
	player_cape = MeshInstance3D.new()
	var cape_mesh := BoxMesh.new()
	if hero_id == "robot":
		cape_mesh.size = Vector3(0.72, 0.88, 0.34)
		player_cape.position = Vector3(0.0, 1.28, 0.5)
	elif hero_id == "rogue":
		cape_mesh.size = Vector3(0.44, 1.25, 0.08)
		player_cape.position = Vector3(0.0, 1.18, 0.4)
	else:
		cape_mesh.size = Vector3(0.84, 1.32, 0.1)
		player_cape.position = Vector3(0.0, 1.12, 0.44)
	player_cape.mesh = cape_mesh
	player_cape.material_override = mat_secondary
	player_cape.rotation_degrees = Vector3(16.0 if hero_id != "robot" else 0.0, 0.0, 0.0)
	player_body.add_child(player_cape)
	player_tint_meshes.append(player_cape)
	player_base_mats.append(mat_secondary)

	# Hero weapon silhouettes
	if hero_id == "wizard":
		var staff := MeshInstance3D.new()
		var sm := CylinderMesh.new()
		sm.top_radius = 0.04
		sm.bottom_radius = 0.05
		sm.height = 2.0
		staff.mesh = sm
		staff.material_override = mat_gold_trim
		staff.position = Vector3(0.56, 1.3, -0.35)
		staff.rotation_degrees = Vector3(28.0, 0.0, 0.0)
		player_body.add_child(staff)
		var orb := MeshInstance3D.new()
		orb.mesh = mesh_sphere
		orb.scale = Vector3(0.46, 0.46, 0.46)
		orb.material_override = mat_spark_purple
		orb.position = Vector3(0.56, 2.2, -0.82)
		player_body.add_child(orb)
	elif hero_id == "rogue":
		for dx in [-0.52, 0.52]:
			var blade := MeshInstance3D.new()
			var bm := BoxMesh.new()
			bm.size = Vector3(0.08, 0.12, 0.92)
			blade.mesh = bm
			blade.material_override = mat_eye
			blade.position = Vector3(dx, 1.14, -0.58)
			player_body.add_child(blade)
	elif hero_id == "robot":
		var cannon := MeshInstance3D.new()
		var cm := CylinderMesh.new()
		cm.top_radius = 0.11
		cm.bottom_radius = 0.15
		cm.height = 1.25
		cannon.mesh = cm
		cannon.material_override = mat_metal
		cannon.position = Vector3(0.7, 1.32, -0.52)
		cannon.rotation_degrees = Vector3(90.0, 0.0, 0.0)
		player_body.add_child(cannon)
	else:
		var sword := MeshInstance3D.new()
		var sw := BoxMesh.new()
		sw.size = Vector3(0.14, 0.08, 1.68)
		sword.mesh = sw
		sword.material_override = mat_bolt
		sword.position = Vector3(0.58, 1.26, -0.78)
		player_body.add_child(sword)
		var guard := MeshInstance3D.new()
		var gd_m := BoxMesh.new()
		gd_m.size = Vector3(0.52, 0.12, 0.12)
		guard.mesh = gd_m
		guard.material_override = mat_gold_trim
		guard.position = Vector3(0.58, 1.26, -0.1)
		player_body.add_child(guard)

func _build_fx_helpers() -> void:
	level_pillar_node = MeshInstance3D.new()
	var p_mesh := CylinderMesh.new()
	p_mesh.top_radius = 1.9
	p_mesh.bottom_radius = 2.4
	p_mesh.height = 12.0
	level_pillar_node.mesh = p_mesh
	level_pillar_node.material_override = _make_alpha_emissive_mat(Color(0.95, 0.85, 0.4, 0.32), Color(1.0, 0.82, 0.25), 2.8)
	level_pillar_node.visible = false
	add_child(level_pillar_node)

func _make_card_style(border_color: Color, bg_alpha: float = 0.92) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = Color(0.05, 0.07, 0.11, bg_alpha)
	s.border_color = border_color
	s.set_border_width_all(2)
	s.set_corner_radius_all(8)
	s.set_content_margin_all(12)
	return s

func _get_camera_offset() -> Vector3:
	var height: float = camera_distance * (0.58 if is_hero_select else 0.92)
	var dist: float = 7.8 if is_hero_select else camera_distance
	return Vector3(sin(camera_yaw) * dist, height, cos(camera_yaw) * dist)

func _snap_camera() -> void:
	if camera == null:
		return
	camera_base_pos = player_pos + _get_camera_offset()
	camera.position = camera_base_pos
	var look_y: float = 1.35 if is_hero_select else CAMERA_LOOK_HEIGHT
	camera.look_at(player_pos + Vector3(0.0, look_y, 0.0), Vector3.UP)

func _wrap_centered(panel: Control) -> CenterContainer:
	var center := CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud_root.add_child(center)
	center.add_child(panel)
	return center

func _build_hud() -> void:
	hud_layer = CanvasLayer.new()
	add_child(hud_layer)
	hud_root = Control.new()
	hud_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	hud_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud_layer.add_child(hud_root)

	# Top-left stats card
	var top_card := PanelContainer.new()
	top_card.set_anchors_preset(Control.PRESET_TOP_LEFT)
	top_card.offset_left = 18.0
	top_card.offset_top = 16.0
	top_card.custom_minimum_size = Vector2(360, 0)
	top_card.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top_card.add_theme_stylebox_override("panel", _make_card_style(Color(0.28, 0.42, 0.64, 0.72)))
	hud_root.add_child(top_card)

	var top_box := VBoxContainer.new()
	top_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top_box.add_theme_constant_override("separation", 5)
	top_card.add_child(top_box)

	stats_label = Label.new()
	stats_label.add_theme_font_size_override("font_size", 16)
	stats_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top_box.add_child(stats_label)

	hp_bar = ProgressBar.new()
	hp_bar.custom_minimum_size = Vector2(320, 15)
	hp_bar.show_percentage = false
	hp_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var hp_fill := StyleBoxFlat.new()
	hp_fill.bg_color = Color(0.92, 0.2, 0.28)
	hp_fill.set_corner_radius_all(4)
	hp_bar.add_theme_stylebox_override("fill", hp_fill)
	top_box.add_child(hp_bar)

	shield_bar = ProgressBar.new()
	shield_bar.custom_minimum_size = Vector2(320, 8)
	shield_bar.show_percentage = false
	shield_bar.visible = false
	shield_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var sh_fill := StyleBoxFlat.new()
	sh_fill.bg_color = Color(0.36, 0.78, 1.0)
	sh_fill.set_corner_radius_all(3)
	shield_bar.add_theme_stylebox_override("fill", sh_fill)
	top_box.add_child(shield_bar)

	dash_bar = ProgressBar.new()
	dash_bar.custom_minimum_size = Vector2(320, 8)
	dash_bar.show_percentage = false
	dash_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var dash_fill := StyleBoxFlat.new()
	dash_fill.bg_color = Color(0.28, 0.92, 0.86)
	dash_fill.set_corner_radius_all(3)
	dash_bar.add_theme_stylebox_override("fill", dash_fill)
	top_box.add_child(dash_bar)

	xp_bar = ProgressBar.new()
	xp_bar.custom_minimum_size = Vector2(320, 9)
	xp_bar.show_percentage = false
	xp_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var xp_fill := StyleBoxFlat.new()
	xp_fill.bg_color = Color(0.2, 0.9, 0.56)
	xp_fill.set_corner_radius_all(3)
	xp_bar.add_theme_stylebox_override("fill", xp_fill)
	top_box.add_child(xp_bar)

	weapon_label = Label.new()
	weapon_label.add_theme_font_size_override("font_size", 11)
	weapon_label.modulate = Color(0.75, 0.86, 0.98)
	weapon_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	top_box.add_child(weapon_label)

	# Center-top survival timer
	timer_label = Label.new()
	timer_label.set_anchors_preset(Control.PRESET_CENTER_TOP)
	timer_label.offset_left = -90.0
	timer_label.offset_right = 90.0
	timer_label.offset_top = 14.0
	timer_label.offset_bottom = 58.0
	timer_label.grow_horizontal = Control.GROW_DIRECTION_BOTH
	timer_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	timer_label.add_theme_font_size_override("font_size", 32)
	timer_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud_root.add_child(timer_label)

	# Boss health bar
	boss_panel = PanelContainer.new()
	boss_panel.set_anchors_preset(Control.PRESET_CENTER_TOP)
	boss_panel.offset_left = -260.0
	boss_panel.offset_right = 260.0
	boss_panel.offset_top = 62.0
	boss_panel.grow_horizontal = Control.GROW_DIRECTION_BOTH
	boss_panel.custom_minimum_size = Vector2(520, 0)
	boss_panel.visible = false
	boss_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	boss_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.95, 0.2, 0.28, 0.9)))
	hud_root.add_child(boss_panel)
	var boss_box := VBoxContainer.new()
	boss_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	boss_panel.add_child(boss_box)
	boss_label = Label.new()
	boss_label.text = "DREAD LORD"
	boss_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	boss_label.add_theme_font_size_override("font_size", 15)
	boss_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	boss_box.add_child(boss_label)
	boss_bar = ProgressBar.new()
	boss_bar.custom_minimum_size = Vector2(490, 14)
	boss_bar.show_percentage = false
	boss_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var b_fill := StyleBoxFlat.new()
	b_fill.bg_color = Color(0.98, 0.16, 0.22)
	boss_bar.add_theme_stylebox_override("fill", b_fill)
	boss_box.add_child(boss_bar)

	# Center-top event banner
	banner_label = Label.new()
	banner_label.set_anchors_preset(Control.PRESET_CENTER_TOP)
	banner_label.offset_left = -400.0
	banner_label.offset_right = 400.0
	banner_label.offset_top = 128.0
	banner_label.offset_bottom = 172.0
	banner_label.grow_horizontal = Control.GROW_DIRECTION_BOTH
	banner_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	banner_label.add_theme_font_size_override("font_size", 26)
	banner_label.modulate = Color(1.0, 0.82, 0.34, 0.0)
	banner_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud_root.add_child(banner_label)

	# Live mini-radar (top-right)
	radar_control = Control.new()
	radar_control.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	radar_control.offset_left = -164.0
	radar_control.offset_right = -20.0
	radar_control.offset_top = 16.0
	radar_control.offset_bottom = 160.0
	radar_control.custom_minimum_size = Vector2(144, 144)
	radar_control.mouse_filter = Control.MOUSE_FILTER_IGNORE
	radar_control.draw.connect(_draw_radar)
	hud_root.add_child(radar_control)

	# Bottom-center active ability bar + controls hint
	ability_bar_label = Label.new()
	ability_bar_label.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	ability_bar_label.offset_left = -520.0
	ability_bar_label.offset_right = 520.0
	ability_bar_label.offset_top = -60.0
	ability_bar_label.offset_bottom = -34.0
	ability_bar_label.grow_horizontal = Control.GROW_DIRECTION_BOTH
	ability_bar_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	ability_bar_label.add_theme_font_size_override("font_size", 13)
	ability_bar_label.modulate = Color(0.95, 0.9, 0.68, 0.95)
	ability_bar_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud_root.add_child(ability_bar_label)

	controls_hint_label = Label.new()
	controls_hint_label.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	controls_hint_label.offset_left = -480.0
	controls_hint_label.offset_right = 480.0
	controls_hint_label.offset_top = -30.0
	controls_hint_label.offset_bottom = -8.0
	controls_hint_label.grow_horizontal = Control.GROW_DIRECTION_BOTH
	controls_hint_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	controls_hint_label.add_theme_font_size_override("font_size", 12)
	controls_hint_label.modulate = Color(0.8, 0.88, 1.0, 0.78)
	controls_hint_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	controls_hint_label.text = "WASD Move · Q/E or Right-Drag Rotate · Scroll Zoom · Space Dash · I/Tab Stats & Gear · Esc Pause"
	hud_root.add_child(controls_hint_label)

	# Hero Select Overlay (anchored bottom-center so the live 3D turntable hero shines above!)
	hero_select_panel = PanelContainer.new()
	hero_select_panel.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	hero_select_panel.offset_left = -460.0
	hero_select_panel.offset_right = 460.0
	hero_select_panel.offset_top = -252.0
	hero_select_panel.offset_bottom = -22.0
	hero_select_panel.grow_horizontal = Control.GROW_DIRECTION_BOTH
	hero_select_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.38, 0.62, 0.96, 0.92), 0.9))
	hero_select_panel.visible = false
	hud_root.add_child(hero_select_panel)

	var hs_vbox := VBoxContainer.new()
	hs_vbox.add_theme_constant_override("separation", 8)
	hero_select_panel.add_child(hs_vbox)
	var hs_title := Label.new()
	hs_title.text = "CHOOSE YOUR HERO — Press 1 / 2 / 3 / 4 or Click (Left/Right to preview)"
	hs_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hs_title.add_theme_font_size_override("font_size", 19)
	hs_vbox.add_child(hs_title)

	var hs_grid := GridContainer.new()
	hs_grid.columns = 4
	hs_grid.add_theme_constant_override("h_separation", 10)
	hs_vbox.add_child(hs_grid)

	for i in range(hero_order.size()):
		var hid: String = hero_order[i]
		var hdef: Dictionary = hero_defs[hid]
		var hbtn := Button.new()
		hbtn.custom_minimum_size = Vector2(214, 146)
		hbtn.text = "[%d] %s\\n%s\\nHP %d · DEF %d · STR %d · SP %d\\n+%s\\n- %s" % [
			i + 1,
			str(hdef["name"]).to_upper(),
			str(hdef["role"]),
			int(hdef["max_hp"]),
			int(hdef["defense"]),
			int(hdef["strength"]),
			int(hdef["spell_power"]),
			str(hdef["pros"]),
			str(hdef["cons"]),
		]
		hbtn.pressed.connect(_start_with_hero.bind(hid))
		hbtn.mouse_entered.connect(_preview_hero.bind(hid))
		hs_grid.add_child(hbtn)

	hero_preview_label = Label.new()
	hero_preview_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hero_preview_label.add_theme_font_size_override("font_size", 13)
	hero_preview_label.modulate = Color(0.84, 0.92, 1.0)
	hs_vbox.add_child(hero_preview_label)

	# Level-up overlay
	level_panel = PanelContainer.new()
	level_panel.custom_minimum_size = Vector2(600, 330)
	level_panel.visible = false
	level_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.28, 0.8, 1.0, 0.92)))
	_wrap_centered(level_panel)
	var lv_vbox := VBoxContainer.new()
	lv_vbox.add_theme_constant_override("separation", 12)
	level_panel.add_child(lv_vbox)
	var lv_title := Label.new()
	lv_title.text = "LEVEL UP — Choose an upgrade (1 / 2 / 3)"
	lv_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lv_title.add_theme_font_size_override("font_size", 22)
	lv_vbox.add_child(lv_title)
	for i in range(3):
		var btn := Button.new()
		btn.custom_minimum_size = Vector2(550, 68)
		btn.pressed.connect(_on_upgrade_selected.bind(i))
		lv_vbox.add_child(btn)
		level_buttons.append(btn)
	level_reroll_btn = Button.new()
	level_reroll_btn.text = "[R] Cursed Reroll (-10% Current HP)"
	level_reroll_btn.custom_minimum_size = Vector2(300, 36)
	level_reroll_btn.pressed.connect(_reroll_level_choices)
	lv_vbox.add_child(level_reroll_btn)

	# Loot comparison card
	loot_panel = PanelContainer.new()
	loot_panel.custom_minimum_size = Vector2(580, 290)
	loot_panel.visible = false
	loot_panel.add_theme_stylebox_override("panel", _make_card_style(Color(1.0, 0.82, 0.24, 0.95)))
	_wrap_centered(loot_panel)
	var lt_vbox := VBoxContainer.new()
	lt_vbox.add_theme_constant_override("separation", 10)
	loot_panel.add_child(lt_vbox)
	loot_title_label = Label.new()
	loot_title_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	loot_title_label.add_theme_font_size_override("font_size", 22)
	lt_vbox.add_child(loot_title_label)
	loot_body_label = Label.new()
	loot_body_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	loot_body_label.add_theme_font_size_override("font_size", 15)
	lt_vbox.add_child(loot_body_label)
	var lt_row := HBoxContainer.new()
	lt_row.alignment = BoxContainer.ALIGNMENT_CENTER
	lt_row.add_theme_constant_override("separation", 16)
	lt_vbox.add_child(lt_row)
	loot_equip_btn = Button.new()
	loot_equip_btn.text = "[1] Equip Gear"
	loot_equip_btn.custom_minimum_size = Vector2(220, 44)
	loot_equip_btn.pressed.connect(_equip_pending_loot)
	lt_row.add_child(loot_equip_btn)
	loot_salvage_btn = Button.new()
	loot_salvage_btn.text = "[2] Salvage (+XP & +HP)"
	loot_salvage_btn.custom_minimum_size = Vector2(240, 44)
	loot_salvage_btn.pressed.connect(_salvage_pending_loot)
	lt_row.add_child(loot_salvage_btn)

	# Stats & Gear Inspector (I / Tab)
	stats_panel = PanelContainer.new()
	stats_panel.custom_minimum_size = Vector2(740, 380)
	stats_panel.visible = false
	stats_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.42, 0.72, 1.0, 0.92)))
	_wrap_centered(stats_panel)
	var st_vbox := VBoxContainer.new()
	st_vbox.add_theme_constant_override("separation", 12)
	stats_panel.add_child(st_vbox)
	var st_title := Label.new()
	st_title.text = "HERO STATS & EQUIPPED GEAR (Press I / Tab / Esc to close)"
	st_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	st_title.add_theme_font_size_override("font_size", 20)
	st_vbox.add_child(st_title)
	var st_cols := HBoxContainer.new()
	st_cols.add_theme_constant_override("separation", 28)
	st_vbox.add_child(st_cols)
	stats_left_label = Label.new()
	stats_left_label.custom_minimum_size = Vector2(320, 260)
	stats_left_label.add_theme_font_size_override("font_size", 15)
	st_cols.add_child(stats_left_label)
	stats_right_label = Label.new()
	stats_right_label.custom_minimum_size = Vector2(350, 260)
	stats_right_label.add_theme_font_size_override("font_size", 14)
	st_cols.add_child(stats_right_label)

	# Pause panel
	pause_panel = PanelContainer.new()
	pause_panel.custom_minimum_size = Vector2(380, 140)
	pause_panel.visible = false
	pause_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.6, 0.72, 0.9, 0.8)))
	_wrap_centered(pause_panel)
	var p_lbl := Label.new()
	p_lbl.text = "PAUSED\\nPress Esc / P to resume"
	p_lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	p_lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	p_lbl.add_theme_font_size_override("font_size", 24)
	pause_panel.add_child(p_lbl)

	# Game over panel
	gameover_panel = PanelContainer.new()
	gameover_panel.custom_minimum_size = Vector2(540, 210)
	gameover_panel.visible = false
	gameover_panel.add_theme_stylebox_override("panel", _make_card_style(Color(0.95, 0.25, 0.3, 0.92)))
	_wrap_centered(gameover_panel)
	var go_vbox := VBoxContainer.new()
	go_vbox.add_theme_constant_override("separation", 14)
	gameover_panel.add_child(go_vbox)
	gameover_label = Label.new()
	gameover_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	gameover_label.add_theme_font_size_override("font_size", 20)
	go_vbox.add_child(gameover_label)
	var go_btns := HBoxContainer.new()
	go_btns.alignment = BoxContainer.ALIGNMENT_CENTER
	go_btns.add_theme_constant_override("separation", 14)
	go_vbox.add_child(go_btns)
	var retry_btn := Button.new()
	retry_btn.text = "Play Again (Enter)"
	retry_btn.custom_minimum_size = Vector2(220, 44)
	retry_btn.pressed.connect(_reset_game)
	go_btns.add_child(retry_btn)
	var hero_btn := Button.new()
	hero_btn.text = "Change Hero (H)"
	hero_btn.custom_minimum_size = Vector2(200, 44)
	hero_btn.pressed.connect(_open_hero_select)
	go_btns.add_child(hero_btn)

func _draw_radar() -> void:
	var center := Vector2(72.0, 72.0)
	var radius: float = 68.0
	var radar_range: float = 28.0
	radar_control.draw_circle(center, radius, Color(0.04, 0.06, 0.1, 0.78))
	radar_control.draw_arc(center, radius, 0.0, TAU, 48, Color(0.32, 0.56, 0.85, 0.72), 2.0)
	radar_control.draw_arc(center, radius * 0.5, 0.0, TAU, 36, Color(0.24, 0.38, 0.58, 0.35), 1.0)

	for g in gems:
		var gp: Vector3 = g["pos"]
		var rel: Vector2 = Vector2(gp.x - player_pos.x, gp.z - player_pos.z).rotated(camera_yaw) / radar_range * (radius - 6.0)
		if rel.length() < radius - 5.0:
			radar_control.draw_circle(center + rel, 1.8, Color(0.24, 0.94, 0.62, 0.85))

	for c in chests:
		var cp: Vector3 = c["pos"]
		var rel: Vector2 = Vector2(cp.x - player_pos.x, cp.z - player_pos.z).rotated(camera_yaw) / radar_range * (radius - 6.0)
		if rel.length() < radius - 5.0:
			var pt := center + rel
			radar_control.draw_rect(Rect2(pt - Vector2(3.5, 3.5), Vector2(7.0, 7.0)), Color(1.0, 0.82, 0.24))

	for ld in loot_drops:
		var lp: Vector3 = ld["pos"]
		var rel: Vector2 = Vector2(lp.x - player_pos.x, lp.z - player_pos.z).rotated(camera_yaw) / radar_range * (radius - 6.0)
		if rel.length() < radius - 5.0:
			var item: Dictionary = ld["item"]
			var rdef: Dictionary = rarity_defs[str(item["rarity"])]
			radar_control.draw_circle(center + rel, 4.2, rdef["color"])

	for m in magnet_orbs:
		var mp: Vector3 = m["pos"]
		var rel: Vector2 = Vector2(mp.x - player_pos.x, mp.z - player_pos.z).rotated(camera_yaw) / radar_range * (radius - 6.0)
		if rel.length() < radius - 5.0:
			radar_control.draw_arc(center + rel, 4.5, 0.0, TAU, 16, Color(0.32, 0.95, 1.0), 1.6)

	for tu in turrets:
		var tp: Vector3 = tu["pos"]
		var rel: Vector2 = Vector2(tp.x - player_pos.x, tp.z - player_pos.z).rotated(camera_yaw) / radar_range * (radius - 6.0)
		if rel.length() < radius - 5.0:
			radar_control.draw_circle(center + rel, 3.0, Color(0.4, 0.72, 1.0))

	for e in enemies:
		var ep: Vector3 = e["pos"]
		var rel: Vector2 = Vector2(ep.x - player_pos.x, ep.z - player_pos.z).rotated(camera_yaw) / radar_range * (radius - 6.0)
		if rel.length() < radius - 4.0:
			var is_boss: bool = bool(e["boss"])
			var dot_col: Color = Color(1.0, 0.2, 0.28) if is_boss else Color(0.95, 0.42, 0.34, 0.9)
			radar_control.draw_circle(center + rel, 5.2 if is_boss else 2.5, dot_col)

	radar_control.draw_circle(center, 4.0, Color(0.45, 0.88, 1.0))

func _open_hero_select() -> void:
	is_hero_select = true
	is_game_over = false
	is_paused = false
	is_leveling_up = false
	is_loot_open = false
	is_stats_open = false
	hero_select_panel.visible = true
	gameover_panel.visible = false
	pause_panel.visible = false
	level_panel.visible = false
	loot_panel.visible = false
	stats_panel.visible = false
	boss_panel.visible = false
	_clear_world()
	player_pos = Vector3.ZERO
	player.position = player_pos
	player_body.position.y = 0.0
	player_facing = 0.0
	player_body.rotation.y = 0.0
	camera_yaw = 0.25
	_preview_hero(selected_hero_id)
	_snap_camera()

func _preview_hero(hero_id: String) -> void:
	selected_hero_id = hero_id
	_rebuild_hero_mesh(hero_id)
	var hdef: Dictionary = hero_defs[hero_id]
	hero_preview_label.text = "Previewing: %s (%s) — %s" % [str(hdef["name"]), str(hdef["role"]), str(hdef["pros"])]

func _start_with_hero(hero_id: String) -> void:
	selected_hero_id = hero_id
	is_hero_select = false
	hero_select_panel.visible = false
	_reset_game()

func _clear_world() -> void:
	for child in world_entities.get_children():
		child.queue_free()
	for child in fx_layer.get_children():
		child.queue_free()
	enemies.clear()
	projectiles.clear()
	gems.clear()
	hearts.clear()
	magnet_orbs.clear()
	chests.clear()
	loot_drops.clear()
	turrets.clear()
	meteors.clear()
	wells.clear()
	hazards.clear()
	orb_nodes.clear()
	popups.clear()
	bursts.clear()
	fx_rings.clear()
	fx_beams.clear()
	dash_hit_ids.clear()

func _reset_game() -> void:
	_clear_world()
	equipped_gear.clear()
	pending_loot.clear()
	_apply_hero_preset(selected_hero_id, false)

	player_pos = Vector3.ZERO
	player.position = player_pos
	player_facing = 0.0
	player_body.rotation.y = 0.0
	player_body.position.y = 0.0
	player_leg_l.rotation.x = 0.0
	player_leg_r.rotation.x = 0.0
	player_invuln = 0.0
	player_hit_flash = 0.0
	dash_timer = 0.0
	dash_regen_timer = 0.0
	camera_yaw = 0.0
	camera_distance = CAMERA_DIST_DEFAULT
	camera_dragging = false
	camera_shake = 0.0
	_snap_camera()

	level = 1
	xp = 0.0
	xp_to_next = 10.0
	kills = 0
	elapsed_time = 0.0
	spawn_timer = 0.4
	chest_timer = 18.0
	next_boss_time = 52.0
	boss_active_hp = -1.0
	boss_active_max_hp = 1.0
	magnet_all_timer = 0.0
	fire_timer = 0.25
	nova_timer = 2.4
	fireball_timer = 1.0
	ice_timer = 1.3
	lightning_timer = 1.6
	meteor_timer = 3.0
	turret_timer = 1.5
	poison_timer = 1.4
	gravity_timer = 2.8
	chrono_timer = 3.5
	chrono_active_timer = 0.0
	doom_timer = 2.2
	hazard_timer = 12.0

	is_hero_select = false
	is_leveling_up = false
	is_loot_open = false
	is_stats_open = false
	is_paused = false
	is_game_over = false
	hero_select_panel.visible = false
	level_panel.visible = false
	loot_panel.visible = false
	stats_panel.visible = false
	pause_panel.visible = false
	gameover_panel.visible = false
	boss_panel.visible = false
	level_pillar_node.visible = false

	_sync_orb_nodes()
	# Spawn 3 starter loot chests + 5 volatile Oil Barrels & Frost Crystals!
	for _c in range(3):
		_spawn_chest()
	for _h in range(5):
		_spawn_hazard()
	var hdef: Dictionary = hero_defs[selected_hero_id]
	_show_banner("%s — ${atmosphereLabel.toUpperCase()}" % str(hdef["name"]).to_upper(), 2.4)
	_update_hud()

func _show_banner(text: String, duration: float) -> void:
	banner_label.text = text
	banner_life = duration

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		var mb := event as InputEventMouseButton
		if mb.button_index == MOUSE_BUTTON_RIGHT or mb.button_index == MOUSE_BUTTON_MIDDLE:
			camera_dragging = mb.pressed
			return
		if mb.pressed and mb.button_index == MOUSE_BUTTON_WHEEL_UP:
			camera_distance = clampf(camera_distance - 1.4, CAMERA_DIST_MIN, CAMERA_DIST_MAX)
			return
		if mb.pressed and mb.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			camera_distance = clampf(camera_distance + 1.4, CAMERA_DIST_MIN, CAMERA_DIST_MAX)
			return
	if event is InputEventMouseMotion and camera_dragging:
		var mm := event as InputEventMouseMotion
		camera_yaw = wrapf(camera_yaw - mm.relative.x * 0.0065, -PI, PI)
		return

	if event is InputEventKey:
		var kev := event as InputEventKey
		if not kev.pressed or kev.echo:
			return
		var kc: int = kev.keycode
		var pc: int = kev.physical_keycode
		if is_hero_select:
			if kc == KEY_1 or pc == KEY_1:
				_start_with_hero(hero_order[0])
			elif kc == KEY_2 or pc == KEY_2:
				_start_with_hero(hero_order[1])
			elif kc == KEY_3 or pc == KEY_3:
				_start_with_hero(hero_order[2])
			elif kc == KEY_4 or pc == KEY_4:
				_start_with_hero(hero_order[3])
			elif kc == KEY_LEFT or pc == KEY_LEFT:
				var idx: int = (hero_order.find(selected_hero_id) - 1 + hero_order.size()) % hero_order.size()
				_preview_hero(hero_order[idx])
			elif kc == KEY_RIGHT or pc == KEY_RIGHT:
				var idx: int = (hero_order.find(selected_hero_id) + 1) % hero_order.size()
				_preview_hero(hero_order[idx])
			elif kc == KEY_ENTER or kc == KEY_KP_ENTER:
				_start_with_hero(selected_hero_id)
			return
		if is_loot_open:
			if kc == KEY_1 or pc == KEY_1 or kc == KEY_ENTER or kc == KEY_KP_ENTER:
				_equip_pending_loot()
			elif kc == KEY_2 or pc == KEY_2 or kc == KEY_ESCAPE:
				_salvage_pending_loot()
			return
		if is_leveling_up:
			if kc == KEY_1 or pc == KEY_1:
				_on_upgrade_selected(0)
			elif kc == KEY_2 or pc == KEY_2:
				_on_upgrade_selected(1)
			elif kc == KEY_3 or pc == KEY_3:
				_on_upgrade_selected(2)
			elif kc == KEY_R or pc == KEY_R:
				_reroll_level_choices()
			return
		if is_game_over:
			if kc == KEY_ENTER or kc == KEY_KP_ENTER or kc == KEY_R:
				_reset_game()
			elif kc == KEY_H or pc == KEY_H:
				_open_hero_select()
			return
		if kc == KEY_I or pc == KEY_I or kc == KEY_TAB or pc == KEY_TAB:
			_toggle_stats_panel()
			return
		if kc == KEY_ESCAPE and is_stats_open:
			_toggle_stats_panel()
			return

	if event.is_action_pressed("pause") and not is_hero_select and not is_leveling_up and not is_loot_open and not is_stats_open and not is_game_over:
		is_paused = not is_paused
		pause_panel.visible = is_paused

func _update_camera(delta: float, apply_shake: bool) -> void:
	if camera == null:
		return
	if is_hero_select:
		camera_yaw = wrapf(camera_yaw + delta * 0.42, -PI, PI)
	else:
		var turn_input: float = Input.get_axis("turn_left", "turn_right")
		if absf(turn_input) > 0.01:
			camera_yaw = wrapf(camera_yaw + turn_input * 1.9 * delta, -PI, PI)
	var target_fov: float = 46.0 if is_hero_select else (55.0 if (apply_shake and dash_timer > 0.0) else 50.0)
	camera.fov = lerpf(camera.fov, target_fov, minf(1.0, delta * 10.0))
	var desired_pos: Vector3 = player_pos + _get_camera_offset()
	camera_base_pos = camera_base_pos.lerp(desired_pos, minf(1.0, delta * 8.0))
	var shake_vec := Vector3.ZERO
	if apply_shake:
		camera_shake = maxf(0.0, camera_shake - delta * 2.6)
		if camera_shake > 0.001:
			shake_vec = Vector3(
				(randf() - 0.5) * camera_shake * 0.65,
				(randf() - 0.5) * camera_shake * 0.35,
				(randf() - 0.5) * camera_shake * 0.65
			)
	camera.position = camera_base_pos + shake_vec
	var look_y: float = 1.35 if is_hero_select else CAMERA_LOOK_HEIGHT
	camera.look_at(player_pos + Vector3(0.0, look_y, 0.0), Vector3.UP)
	dust_particles.position = Vector3(player_pos.x, 3.2, player_pos.z)

func _process(delta: float) -> void:
	_animate_atmosphere(delta)
	if is_hero_select:
		player_ring.rotation.y += delta * 1.6
		player_body.rotation.y = sin(Time.get_ticks_msec() * 0.0012) * 0.28
		_update_camera(delta, false)
		return
	if is_game_over or is_leveling_up or is_loot_open or is_stats_open or is_paused:
		_update_camera(delta, false)
		return

	elapsed_time += delta
	var cd_scale: float = clampf(1.0 - player_cdr * 0.01, 0.38, 1.15)
	if chrono_active_timer > 0.0:
		chrono_active_timer = maxf(0.0, chrono_active_timer - delta)
	var abil_delta: float = delta * (1.42 if chrono_active_timer > 0.0 else 1.0)

	if banner_life > 0.0:
		banner_life = maxf(0.0, banner_life - delta)
		banner_label.modulate.a = clampf(banner_life, 0.0, 1.0)
	if player_hp_regen > 0.0 and player_hp < player_max_hp:
		player_hp = minf(player_max_hp, player_hp + player_hp_regen * delta)
	if magnet_all_timer > 0.0:
		magnet_all_timer = maxf(0.0, magnet_all_timer - delta)

	# 1. Camera-relative movement & multi-charge damaging Arcane Dash
	var move_2d: Vector2 = Input.get_vector("move_left", "move_right", "move_up", "move_down")
	var cam_forward := Vector3(-sin(camera_yaw), 0.0, -cos(camera_yaw))
	var cam_right := Vector3(cos(camera_yaw), 0.0, -sin(camera_yaw))
	var move_dir: Vector3 = cam_right * move_2d.x - cam_forward * move_2d.y
	if move_dir.length_squared() > 1.0:
		move_dir = move_dir.normalized()

	var eff_dash_cd: float = maxf(0.65, dash_cooldown_base * cd_scale)
	if dash_charges < dash_charges_max:
		dash_regen_timer += delta
		if dash_regen_timer >= eff_dash_cd:
			dash_regen_timer = 0.0
			dash_charges += 1
	else:
		dash_regen_timer = 0.0

	if Input.is_action_just_pressed("dash") and dash_charges > 0 and dash_timer <= 0.0:
		dash_charges -= 1
		dash_timer = 0.22 * dash_distance_mult
		dash_hit_ids.clear()
		dash_dir = move_dir.normalized() if move_dir.length_squared() > 0.01 else Vector3(-sin(player_facing), 0.0, -cos(player_facing))
		player_invuln = maxf(player_invuln, dash_timer + 0.14)
		_spawn_burst(player_pos + Vector3(0.0, 0.7, 0.0), mat_spark_orange if dash_damage_base > 0.0 else mat_spark_cyan, 12, 6.2)

	var speed_mult: float = 1.0
	var step_vec: Vector3 = move_dir
	if dash_timer > 0.0:
		dash_timer = maxf(0.0, dash_timer - delta)
		step_vec = dash_dir
		speed_mult = 2.95 * clampf(dash_distance_mult, 0.9, 1.55)
		if dash_damage_base > 0.0:
			_apply_dash_damage()
		if dash_timer <= 0.0 and dash_nova_level > 0:
			_spawn_fx_ring(player_pos + Vector3(0.0, 0.35, 0.0), mat_fire_ring, 3.6 + float(dash_nova_level) * 0.7, 0.34)
			_radial_damage(player_pos, 3.6 + float(dash_nova_level) * 0.7, dash_damage_base + player_strength * 0.7 + player_spell_power * 0.6, true)

	player_pos += step_vec * player_speed * speed_mult * delta
	player_pos.x = clampf(player_pos.x, -ARENA_HALF, ARENA_HALF)
	player_pos.z = clampf(player_pos.z, -ARENA_HALF, ARENA_HALF)
	player.position = player_pos

	if step_vec.length_squared() > 0.01:
		player_facing = lerp_angle(player_facing, atan2(-step_vec.x, -step_vec.z), minf(1.0, delta * 14.0))
		walk_phase += delta * (15.0 if dash_timer > 0.0 else 10.5)
		player_body.position.y = absf(sin(walk_phase)) * 0.14
		player_leg_l.rotation.x = sin(walk_phase) * 0.55
		player_leg_r.rotation.x = -sin(walk_phase) * 0.55
		player_cape.rotation_degrees.x = 24.0 + sin(walk_phase * 2.0) * 6.0 + (18.0 if dash_timer > 0.0 else 0.0)
	else:
		player_body.position.y = lerpf(player_body.position.y, 0.0, minf(1.0, delta * 10.0))
		player_leg_l.rotation.x = lerpf(player_leg_l.rotation.x, 0.0, minf(1.0, delta * 10.0))
		player_leg_r.rotation.x = lerpf(player_leg_r.rotation.x, 0.0, minf(1.0, delta * 10.0))
		player_cape.rotation_degrees.x = lerpf(player_cape.rotation_degrees.x, 12.0 + sin(elapsed_time * 2.5) * 3.0, minf(1.0, delta * 6.0))
		var aim_idx: int = _find_nearest_enemy_idx(player_pos, 999.0)
		if aim_idx >= 0:
			var aim_dir: Vector3 = (enemies[aim_idx]["pos"] as Vector3) - player_pos
			aim_dir.y = 0.0
			if aim_dir.length_squared() > 0.01:
				player_facing = lerp_angle(player_facing, atan2(-aim_dir.x, -aim_dir.z), minf(1.0, delta * 10.0))
	player_body.rotation.y = player_facing
	player_ring.rotation.y += delta * 1.4
	_update_camera(delta, true)

	# Player hit-flash & shield visual/regen
	if player_invuln > 0.0:
		player_invuln = maxf(0.0, player_invuln - delta)
	if player_hit_flash > 0.0:
		player_hit_flash = maxf(0.0, player_hit_flash - delta)
		for m in player_tint_meshes:
			m.material_override = mat_hit_flash
	else:
		for i in range(player_tint_meshes.size()):
			player_tint_meshes[i].material_override = player_base_mats[i]
	_update_shield(delta, cd_scale)

	# 2. Spawners: enemies, mini-bosses, loot chests & volatile hazards
	spawn_timer -= delta
	if spawn_timer <= 0.0:
		var ramp: float = clampf(1.0 - elapsed_time / 240.0, 0.3, 1.0)
		spawn_timer = (BASE_SPAWN_INTERVAL * ramp) / maxf(1.0, greed_risk_mult)
		var burst: int = 1 + int(elapsed_time / 36.0)
		for _b in range(mini(burst, 4)):
			if enemies.size() < MAX_ENEMIES:
				_spawn_enemy(false)

	chest_timer -= delta
	if chest_timer <= 0.0 and chests.size() < MAX_CHESTS:
		chest_timer = CHEST_SPAWN_INTERVAL
		_spawn_chest()

	hazard_timer -= delta
	if hazard_timer <= 0.0 and hazards.size() < 6:
		hazard_timer = 14.0
		_spawn_hazard()

	if elapsed_time >= next_boss_time:
		next_boss_time += 60.0
		_spawn_enemy(true)
		camera_shake = maxf(camera_shake, 0.75)
		_show_banner("DREAD LORD APPROACHES!", 2.8)

	# 3. Multi-ability firing loops (accelerated during Chrono Warp!)
	fire_timer -= abil_delta
	if fire_timer <= 0.0 and not enemies.is_empty():
		fire_timer = maxf(0.14, bolt_cooldown * cd_scale)
		_fire_bolts()
	if orb_count > 0:
		orb_angle += 2.9 * abil_delta
		_update_orbs(abil_delta)
	if nova_level > 0:
		nova_timer -= abil_delta
		if nova_timer <= 0.0:
			nova_timer = maxf(1.4, nova_cooldown * cd_scale)
			_trigger_nova()
	if fireball_level > 0:
		fireball_timer -= abil_delta
		if fireball_timer <= 0.0 and not enemies.is_empty():
			fireball_timer = maxf(0.85, fireball_cd * cd_scale)
			_fire_fireball()
	if ice_level > 0:
		ice_timer -= abil_delta
		if ice_timer <= 0.0 and not enemies.is_empty():
			ice_timer = maxf(0.75, ice_cd * cd_scale)
			_fire_ice_shards()
	if lightning_level > 0:
		lightning_timer -= abil_delta
		if lightning_timer <= 0.0 and not enemies.is_empty():
			lightning_timer = maxf(0.9, lightning_cd * cd_scale)
			_cast_chain_lightning()
	if poison_level > 0:
		poison_timer -= abil_delta
		if poison_timer <= 0.0 and not enemies.is_empty():
			poison_timer = maxf(1.1, poison_cd * cd_scale)
			_fire_poison_volley()
	if gravity_level > 0:
		gravity_timer -= abil_delta
		if gravity_timer <= 0.0 and not enemies.is_empty():
			gravity_timer = maxf(3.2, gravity_cd * cd_scale)
			_cast_gravity_well()
	if chrono_level > 0:
		chrono_timer -= delta
		if chrono_timer <= 0.0:
			chrono_timer = maxf(5.5, chrono_cd * cd_scale)
			_cast_chrono_warp()
	if doom_level > 0:
		doom_timer -= abil_delta
		if doom_timer <= 0.0 and not enemies.is_empty():
			doom_timer = maxf(2.4, doom_cd * cd_scale)
			_cast_doom_mark()
	if meteor_level > 0:
		meteor_timer -= abil_delta
		if meteor_timer <= 0.0 and not enemies.is_empty():
			meteor_timer = maxf(1.6, meteor_cd * cd_scale)
			_cast_meteor()
	if turret_level > 0:
		turret_timer -= abil_delta
		if turret_timer <= 0.0:
			turret_timer = maxf(3.8, turret_cd * cd_scale)
			_spawn_turret()

	_update_projectiles(delta)
	_update_meteors(delta)
	_update_wells(delta)
	_update_turrets(delta)
	_update_enemies(delta)
	_update_pickups(delta)
	_update_fx(delta)
	_update_hud()
	radar_control.queue_redraw()
`;
}
