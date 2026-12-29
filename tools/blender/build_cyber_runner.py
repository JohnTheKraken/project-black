"""
Project Black — Blender 4.0 Asset Builder: Cyberpunk 2077 Edgerunner Player (cyber_runner.glb)

Builds an articulated stylized Cyberpunk 2077 mercenary wearing a high-collared
tactical samurai jacket with glowing cyber-collar, chrome cyberware implants,
armored boots, and a dual-weapon kit:
  - RightArm -> PistolNode: Compact Militech/Kang Tao smart Laser Pistol
  - RightArm -> BladeHandNode: Large Thermal Mono-Greatsword (visible during melee)
  - Torso    -> BladeBackNode: Same Large Blade slung diagonally across the back when holstered

Pivot hierarchy preserved for refined Three.js skeletal animation:
  Body -> Torso -> Head, LeftArm, RightArm (PistolNode, BladeHandNode), BladeBackNode
  Body -> LeftLeg, RightLeg
"""

import math
import os
import sys
import bmesh
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (
    build_lofted_tube,
    clear_scene,
    create_beveled_box,
    create_cylinder,
    create_empty,
    create_extruded_profile_yz,
    export_glb_and_blend,
    finish_mesh,
    make_pbr_material,
    render_studio_shot,
)


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    out_glb = "src/assets/models/cyber_runner.glb"
    out_blend = "tools/blender/output/cyber_runner.blend"
    render_path = ""
    i = 0
    while i < len(argv):
        if argv[i] == "--glb" and i + 1 < len(argv):
            out_glb = argv[i + 1]
            i += 2
        elif argv[i] == "--blend" and i + 1 < len(argv):
            out_blend = argv[i + 1]
            i += 2
        elif argv[i] == "--render" and i + 1 < len(argv):
            render_path = argv[i + 1]
            i += 2
        else:
            i += 1
    return out_glb, out_blend, render_path


def build_laser_pistol(parent, mats):
    """Angular Cyberpunk 2077 smart laser pistol with glowing charge strip and vented slide."""
    gunmetal = mats["gunmetal"]
    chrome = mats["chrome"]
    cyan = mats["cyan"]
    yellow = mats["yellow"]

    pistol = create_empty("PistolNode", location=(0.0, -0.17, -0.57), parent=parent)

    # Grip
    create_beveled_box(
        "Pistol_Grip",
        (0.044, 0.082, 0.135),
        gunmetal,
        pistol,
        location=(0.0, 0.015, -0.05),
        rotation=(math.radians(16), 0.0, 0.0),
        bevel=0.006,
    )
    # Main slide / receiver pointing -Y (forward)
    create_beveled_box(
        "Pistol_Slide",
        (0.058, 0.34, 0.082),
        gunmetal,
        pistol,
        location=(0.0, -0.13, 0.03),
        bevel=0.008,
        taper_front=0.84,
    )
    # Upper chrome vent rail
    create_beveled_box(
        "Pistol_TopRail",
        (0.034, 0.28, 0.024),
        chrome,
        pistol,
        location=(0.0, -0.13, 0.078),
        bevel=0.004,
    )
    # Glowing cyan energy cell capacitor strip on both sides
    create_beveled_box(
        "Pistol_ChargeStrip",
        (0.064, 0.17, 0.022),
        cyan,
        pistol,
        location=(0.0, -0.14, 0.032),
        bevel=0.003,
    )
    # Corporate yellow serial accent near breech
    create_beveled_box(
        "Pistol_Accent",
        (0.062, 0.045, 0.022),
        yellow,
        pistol,
        location=(0.0, 0.0, 0.032),
        bevel=0.003,
    )
    # Emitter muzzle ring
    create_cylinder(
        "Pistol_Muzzle",
        0.022,
        0.024,
        0.05,
        10,
        cyan,
        pistol,
        location=(0.0, -0.31, 0.03),
        rotation=(math.pi / 2, 0.0, 0.0),
    )
    return pistol


def build_large_blade(parent, prefix: str, mats):
    """Large Cyberpunk 2077 Thermal Mono-Greatsword / Heavy Cyber-Odachi (~1.55m)."""
    gunmetal = mats["gunmetal"]
    chrome = mats["chrome"]
    amber = mats["amber"]
    yellow = mats["yellow"]

    # Wrapped long two-handed tactical hilt
    create_cylinder(
        f"{prefix}_Hilt",
        0.024,
        0.026,
        0.34,
        8,
        gunmetal,
        parent,
        location=(0.0, 0.06, 0.0),
        rotation=(math.pi / 2, 0.0, 0.0),
    )
    create_beveled_box(
        f"{prefix}_Pommel",
        (0.054, 0.06, 0.064),
        chrome,
        parent,
        location=(0.0, 0.24, 0.0),
        bevel=0.006,
    )
    # Heavy angular cyber-tsuba / thermal capacitor guard
    create_beveled_box(
        f"{prefix}_Guard",
        (0.095, 0.11, 0.145),
        gunmetal,
        parent,
        location=(0.0, -0.13, 0.01),
        bevel=0.01,
    )
    create_beveled_box(
        f"{prefix}_GuardCell",
        (0.104, 0.048, 0.045),
        yellow,
        parent,
        location=(0.0, -0.14, 0.03),
        bevel=0.004,
    )

    # Large swept heavy thermal greatsword blade profile (pointing -Y forward)
    profile_yz = [
        (-0.18, 0.055),
        (-1.18, 0.072),
        (-1.46, 0.012),
        (-1.32, -0.062),
        (-0.42, -0.066),
        (-0.18, -0.048),
    ]
    create_extruded_profile_yz(
        f"{prefix}_BladeBody",
        profile_yz,
        thickness=0.026,
        material=gunmetal,
        parent=parent,
        bevel_width=0.004,
    )
    # Spine chrome reinforcement bar
    create_beveled_box(
        f"{prefix}_Spine",
        (0.038, 0.96, 0.03),
        chrome,
        parent,
        location=(0.0, -0.68, 0.065),
        bevel=0.004,
    )
    # Glowing superheated amber-orange thermal monomolecular edge
    edge_pts = [
        Vector((0.0, -0.19, -0.054)),
        Vector((0.0, -0.45, -0.072)),
        Vector((0.0, -1.32, -0.068)),
        Vector((0.0, -1.468, 0.010)),
    ]
    bm_edge = build_lofted_tube(edge_pts, [0.012, 0.015, 0.013, 0.007], sides=6, aspect_xy=(0.6, 1.15))
    finish_mesh(f"{prefix}_ThermalEdge", bm_edge, amber, parent=parent, smooth=True)


def build_player_leg(leg_pivot, side: int, mats):
    pants = mats["pants"]
    armor = mats["armor"]
    gunmetal = mats["gunmetal"]
    chrome = mats["chrome"]
    cyan = mats["cyan"]
    tag = "L" if side > 0 else "R"

    # Sculpted tactical thigh
    thigh_pts = [Vector((0, 0, 0.0)), Vector((0, 0, -0.22)), Vector((0, 0, -0.44))]
    bm_thigh = build_lofted_tube(thigh_pts, [0.105, 0.098, 0.078], sides=10, aspect_xy=(0.95, 1.08))
    finish_mesh(f"Thigh_{tag}", bm_thigh, pants, parent=leg_pivot, smooth=True)

    # Thigh cyber-holster / armor plate
    create_beveled_box(
        f"ThighPlate_{tag}",
        (0.045, 0.14, 0.22),
        armor,
        leg_pivot,
        location=(side * 0.09, -0.01, -0.22),
        bevel=0.008,
    )

    # Armored knee pad
    create_beveled_box(
        f"KneePad_{tag}",
        (0.11, 0.09, 0.12),
        gunmetal,
        leg_pivot,
        location=(0.0, -0.055, -0.44),
        bevel=0.012,
        taper_top=0.84,
    )

    # Lower shin + cyber-boot cuff
    shin_pts = [Vector((0, 0, -0.44)), Vector((0, 0, -0.66)), Vector((0, 0, -0.82))]
    bm_shin = build_lofted_tube(shin_pts, [0.076, 0.068, 0.072], sides=10, aspect_xy=(0.92, 1.05))
    finish_mesh(f"Shin_{tag}", bm_shin, armor, parent=leg_pivot, smooth=True)

    # Heavy tactical cyberpunk boot grounded at Z = 0 (local -0.88)
    create_beveled_box(
        f"Boot_Upper_{tag}",
        (0.135, 0.26, 0.10),
        gunmetal,
        leg_pivot,
        location=(0.0, -0.045, -0.825),
        bevel=0.012,
        taper_front=0.82,
    )
    create_beveled_box(
        f"Boot_Sole_{tag}",
        (0.145, 0.28, 0.036),
        chrome,
        leg_pivot,
        location=(0.0, -0.045, -0.862),
        bevel=0.005,
        taper_front=0.85,
    )
    # Subtle heel cyan accent strip
    create_beveled_box(
        f"Boot_Strip_{tag}",
        (0.08, 0.02, 0.022),
        cyan,
        leg_pivot,
        location=(0.0, 0.088, -0.835),
        bevel=0.003,
    )


def build_player_arm(arm_pivot, side: int, is_weapon_arm: bool, mats):
    jacket = mats["jacket"]
    armor = mats["armor"]
    gunmetal = mats["gunmetal"]
    chrome = mats["chrome"]
    cyan = mats["cyan"]
    tag = "L" if side > 0 else "R"

    # Layered cyberpunk shoulder pauldron
    create_beveled_box(
        f"Shoulder_{tag}",
        (0.17, 0.20, 0.14),
        armor,
        arm_pivot,
        location=(side * 0.02, 0.0, 0.01),
        rotation=(0.0, math.radians(-side * 16), 0.0),
        bevel=0.016,
        taper_top=0.82,
    )

    # Upper arm jacket sleeve
    u_pts = [Vector((0, 0, -0.02)), Vector((0, 0, -0.18)), Vector((0, 0, -0.32))]
    bm_u = build_lofted_tube(u_pts, [0.072, 0.066, 0.056], sides=10)
    finish_mesh(f"UpperArm_{tag}", bm_u, jacket, parent=arm_pivot, smooth=True)

    # Cyberware elbow actuator
    create_cylinder(
        f"Elbow_{tag}",
        0.048,
        0.048,
        0.095,
        10,
        chrome,
        arm_pivot,
        location=(0.0, 0.0, -0.33),
        rotation=(0.0, math.pi / 2, 0.0),
    )

    # Forward-angled cybernetic forearm (-Y forward via negative X angle)
    forearm_ang = math.radians(-26)
    f_pts = [Vector((0, 0, 0.0)), Vector((0, 0, -0.15)), Vector((0, 0, -0.27))]
    bm_f = build_lofted_tube(f_pts, [0.056, 0.052, 0.044], sides=10)
    finish_mesh(
        f"Forearm_{tag}",
        bm_f,
        gunmetal,
        parent=arm_pivot,
        location=(0.0, 0.0, -0.33),
        rotation=(forearm_ang, 0.0, 0.0),
        smooth=True,
    )

    # Forearm cyberdeck wrist screen on left arm / stabilizer on right arm
    create_beveled_box(
        f"WristDeck_{tag}",
        (0.068, 0.072, 0.13),
        armor,
        arm_pivot,
        location=(side * 0.015, -0.065, -0.455),
        rotation=(forearm_ang, 0.0, 0.0),
        bevel=0.008,
    )
    if not is_weapon_arm:
        create_beveled_box(
            "WristDeck_Screen",
            (0.048, 0.016, 0.075),
            cyan,
            arm_pivot,
            location=(side * 0.032, -0.095, -0.46),
            rotation=(forearm_ang, 0.0, math.radians(18)),
            bevel=0.003,
        )

    # Tactical gloved cyber-hand
    create_beveled_box(
        f"Hand_{tag}",
        (0.072, 0.088, 0.074),
        gunmetal,
        arm_pivot,
        location=(0.0, -0.135, -0.57),
        rotation=(math.radians(-18), 0.0, 0.0),
        bevel=0.01,
    )

    if is_weapon_arm:
        build_laser_pistol(arm_pivot, mats)
        blade_hand = create_empty("BladeHandNode", location=(0.0, -0.15, -0.575), parent=arm_pivot)
        build_large_blade(blade_hand, "HandBlade", mats)


def build_torso_and_head(torso_pivot, head_pivot, mats):
    jacket = mats["jacket"]
    armor = mats["armor"]
    gunmetal = mats["gunmetal"]
    chrome = mats["chrome"]
    cyan = mats["cyan"]
    yellow = mats["yellow"]

    # Tactical belt / waist
    create_beveled_box(
        "Waist_Belt",
        (0.38, 0.24, 0.11),
        gunmetal,
        torso_pivot,
        location=(0.0, 0.0, 0.05),
        bevel=0.014,
    )
    create_beveled_box(
        "Waist_Buckle",
        (0.11, 0.04, 0.065),
        yellow,
        torso_pivot,
        location=(0.0, -0.125, 0.05),
        bevel=0.006,
    )

    # Flared Cyberpunk 2077 samurai-jacket lower coat skirt
    bm_coat = bmesh.new()
    bmesh.ops.create_cone(bm_coat, cap_ends=True, segments=8, radius1=0.33, radius2=0.22, depth=0.34)
    for v in bm_coat.verts:
        v.co.x *= 1.04
        v.co.y *= 0.78
        # Open front slit look
        if v.co.y < -0.14 and v.co.z < 0:
            v.co.y += 0.06
    finish_mesh("Jacket_Tail", bm_coat, jacket, parent=torso_pivot, location=(0.0, 0.02, -0.14), smooth=True)

    # Sculpted armored jacket torso
    create_beveled_box(
        "Torso_Chest",
        (0.48, 0.28, 0.50),
        jacket,
        torso_pivot,
        location=(0.0, 0.0, 0.34),
        bevel=0.026,
        taper_bottom=0.80,
    )
    # Layered ballistic chest rig front plate
    create_beveled_box(
        "Chest_Rig",
        (0.36, 0.09, 0.32),
        armor,
        torso_pivot,
        location=(0.0, -0.13, 0.37),
        bevel=0.014,
        taper_bottom=0.84,
    )
    # Subtle yellow corporate patch & cyan telemetry dot
    create_beveled_box(
        "Chest_Badge",
        (0.08, 0.02, 0.028),
        yellow,
        torso_pivot,
        location=(0.095, -0.175, 0.44),
        bevel=0.003,
    )

    # Iconic Cyberpunk 2077 High Glowing Samurai Collar
    collar_pts = [
        Vector((-0.19, -0.09, 0.59)),
        Vector((-0.20, 0.04, 0.65)),
        Vector((-0.12, 0.16, 0.70)),
        Vector((0.0, 0.19, 0.72)),
        Vector((0.12, 0.16, 0.70)),
        Vector((0.20, 0.04, 0.65)),
        Vector((0.19, -0.09, 0.59)),
    ]
    bm_col = build_lofted_tube(collar_pts, [0.036, 0.042, 0.048, 0.050, 0.048, 0.042, 0.036], sides=8, aspect_xy=(0.75, 1.45))
    finish_mesh("Jacket_HighCollar", bm_col, armor, parent=torso_pivot, smooth=True)

    # Inner cyan luminous collar strip (classic V / Samurai jacket glow!)
    inner_pts = [Vector((p.x * 0.88, p.y * 0.88 - 0.01, p.z + 0.012)) for p in collar_pts]
    bm_glow = build_lofted_tube(inner_pts, [0.012] * len(inner_pts), sides=6)
    finish_mesh("Jacket_CollarGlow", bm_glow, cyan, parent=torso_pivot, smooth=True)

    # Dorsal cyber-spine neural spine link (Sandevistan-inspired metallic vertebrae!)
    for idx in range(5):
        z = 0.16 + idx * 0.09
        create_beveled_box(
            f"Sandevistan_Node_{idx}",
            (0.085, 0.052, 0.058),
            chrome,
            torso_pivot,
            location=(0.0, 0.155, z),
            bevel=0.008,
        )
        create_beveled_box(
            f"Sandevistan_Glow_{idx}",
            (0.032, 0.022, 0.026),
            cyan,
            torso_pivot,
            location=(0.0, 0.182, z),
            bevel=0.003,
        )

    # Holstered Large Blade slung diagonally across the back
    blade_back = create_empty(
        "BladeBackNode",
        location=(0.06, 0.21, 0.56),
        rotation=(math.radians(92), math.radians(-38), math.radians(12)),
        parent=torso_pivot,
    )
    build_large_blade(blade_back, "BackBlade", mats)

    # Neck
    create_cylinder("Head_Neck", 0.062, 0.072, 0.14, 10, gunmetal, head_pivot, location=(0.0, 0.0, 0.02))

    # Sleek Stylized Cyberpunk Tactical Helmet + Wrap-Around Cyan Optic Visor
    bm_helm = bmesh.new()
    bmesh.ops.create_icosphere(bm_helm, subdivisions=3, radius=0.17)
    for v in bm_helm.verts:
        v.co.x *= 0.88
        v.co.y *= 1.06
        v.co.z *= 1.04
        if v.co.z < -0.05:
            v.co.x *= 0.84
        if v.co.y < -0.06 and abs(v.co.z) < 0.05:
            # Slight angular flattening across front visor zone
            v.co.y *= 0.94
    finish_mesh("Helmet_Shell", bm_helm, armor, parent=head_pivot, location=(0.0, 0.0, 0.20), smooth=True)

    # Angular helmet cheek/jaw respirator mask
    create_beveled_box(
        "Helmet_Mask",
        (0.21, 0.14, 0.105),
        gunmetal,
        head_pivot,
        location=(0.0, -0.09, 0.125),
        rotation=(math.radians(8), 0.0, 0.0),
        bevel=0.014,
        taper_front=0.72,
    )

    # Glowing wrap-around cyan combat visor
    visor_pts = [
        Vector((-0.135, -0.06, 0.205)),
        Vector((-0.105, -0.145, 0.202)),
        Vector((0.0, -0.175, 0.198)),
        Vector((0.105, -0.145, 0.202)),
        Vector((0.135, -0.06, 0.205)),
    ]
    bm_visor = build_lofted_tube(visor_pts, [0.016, 0.022, 0.024, 0.022, 0.016], sides=6, aspect_xy=(0.55, 1.35))
    finish_mesh("Helmet_Visor", bm_visor, cyan, parent=head_pivot, smooth=True)

    # Tactical ear comms + tiny yellow status LED
    for side in (-1, 1):
        create_cylinder(
            f"Helmet_Comm_{'L' if side > 0 else 'R'}",
            0.042,
            0.046,
            0.04,
            10,
            chrome,
            head_pivot,
            location=(side * 0.15, 0.0, 0.19),
            rotation=(0.0, math.pi / 2, 0.0),
        )


def main():
    out_glb, out_blend, render_path = parse_args()
    clear_scene()

    mats = {
        "jacket": make_pbr_material("Mat_RunnerJacket", (0.11, 0.14, 0.19), metallic=0.22, roughness=0.58),
        "armor": make_pbr_material("Mat_RunnerArmor", (0.19, 0.24, 0.32), metallic=0.58, roughness=0.38),
        "pants": make_pbr_material("Mat_RunnerPants", (0.08, 0.10, 0.13), metallic=0.12, roughness=0.72),
        "gunmetal": make_pbr_material("Mat_Gunmetal", (0.12, 0.14, 0.18), metallic=0.82, roughness=0.34),
        "chrome": make_pbr_material("Mat_Chrome", (0.64, 0.72, 0.80), metallic=0.92, roughness=0.20),
        "cyan": make_pbr_material(
            "Mat_CyberCyan",
            (0.0, 0.90, 1.0),
            metallic=0.1,
            roughness=0.2,
            emission_color=(0.0, 0.88, 1.0),
            emission_strength=3.0,
        ),
        "yellow": make_pbr_material(
            "Mat_CyberYellow",
            (0.98, 0.92, 0.06),
            metallic=0.15,
            roughness=0.3,
            emission_color=(0.98, 0.88, 0.04),
            emission_strength=1.4,
        ),
        "amber": make_pbr_material(
            "Mat_ThermalAmber",
            (1.0, 0.42, 0.06),
            metallic=0.1,
            roughness=0.2,
            emission_color=(1.0, 0.36, 0.04),
            emission_strength=3.2,
        ),
    }

    body_pivot = create_empty("Body", (0.0, 0.0, 0.0))
    torso_pivot = create_empty("Torso", (0.0, 0.0, 0.90), parent=body_pivot)
    head_pivot = create_empty("Head", (0.0, 0.0, 0.62), parent=torso_pivot)
    left_arm_pivot = create_empty("LeftArm", (0.31, 0.0, 0.54), parent=torso_pivot)
    right_arm_pivot = create_empty("RightArm", (-0.31, 0.0, 0.54), parent=torso_pivot)
    left_leg_pivot = create_empty("LeftLeg", (0.145, 0.0, 0.88), parent=body_pivot)
    right_leg_pivot = create_empty("RightLeg", (-0.145, 0.0, 0.88), parent=body_pivot)

    build_torso_and_head(torso_pivot, head_pivot, mats)
    build_player_leg(left_leg_pivot, +1, mats)
    build_player_leg(right_leg_pivot, -1, mats)
    build_player_arm(left_arm_pivot, +1, is_weapon_arm=False, mats=mats)
    build_player_arm(right_arm_pivot, -1, is_weapon_arm=True, mats=mats)

    if render_path:
        render_studio_shot(
            render_path,
            cam_loc=(-1.95, -2.75, 1.55),
            cam_target=(-0.08, -0.15, 0.98),
            lens=50.0,
            res=(800, 800),
            samples=22,
            plinth_radius=1.45,
        )

    export_glb_and_blend(out_glb, out_blend)


if __name__ == "__main__":
    main()
