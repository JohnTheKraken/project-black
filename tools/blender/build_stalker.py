"""
Project Black — Blender 4.0 Asset Builder: Forest Stalker Monster (stalker.glb)

Location-native exoplanet forest predator fused with rogue corporate bio-cybernetics:
  - Hunched predatory dark-chitin & carbon carapace
  - Glowing bioluminescent emerald-teal dorsal spines & cyber-optics
  - Chrome cybernetic jaw mandibles & glowing venom-fangs
  - Articulated clawed forelimbs, digitigrade hind legs, and segmented barbed tail

Pivot hierarchy preserved for refined Three.js predatory animations:
  Body -> Head (-> Jaw), LeftArm, RightArm, LeftLeg, RightLeg, Tail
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
    export_glb_and_blend,
    finish_mesh,
    make_pbr_material,
    render_studio_shot,
)


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    out_glb = "src/assets/models/stalker.glb"
    out_blend = "tools/blender/output/stalker.blend"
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


def build_stalker_head(head_pivot, jaw_pivot, mats):
    chitin = mats["chitin"]
    flesh = mats["flesh"]
    chrome = mats["chrome"]
    bio = mats["bio"]
    amber = mats["amber"]

    # Swept predatory cranium pointing forward (-Y)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.19)
    for v in bm.verts:
        v.co.x *= 0.88
        v.co.y *= 1.38
        v.co.z *= 0.78
        if v.co.y < -0.05:
            # Taper into aggressive snout
            taper = max(0.52, 1.0 + v.co.y * 1.45)
            v.co.x *= taper
            v.co.z *= max(0.62, taper)
        if v.co.z > 0.04 and v.co.y > 0.0:
            # Swept-back crest ridge
            v.co.z += v.co.y * 0.25
    finish_mesh("Stalker_Skull", bm, chitin, parent=head_pivot, location=(0.0, -0.08, 0.06), smooth=True)

    # Cybernetic optic sensor array (4 bold predatory glowing eyes clearly outside skull!)
    eye_specs = [
        (0.082, -0.255, 0.072, 0.068, 0.032),
        (0.118, -0.185, 0.095, 0.048, 0.024),
    ]
    for side in (-1, 1):
        for idx, (ex, ey, ez, w, h) in enumerate(eye_specs):
            create_beveled_box(
                f"Stalker_Eye_{idx}_{'L' if side > 0 else 'R'}",
                (w, 0.028, h),
                amber,
                head_pivot,
                location=(side * ex, ey, ez),
                rotation=(0.0, math.radians(-side * 12), math.radians(side * 24)),
                bevel=0.004,
            )

    # Corporate neural inhibitor collar plate bolted to skull crest
    create_beveled_box(
        "Stalker_NeuralBand",
        (0.24, 0.14, 0.055),
        chrome,
        head_pivot,
        location=(0.0, 0.05, 0.13),
        rotation=(math.radians(-16), 0.0, 0.0),
        bevel=0.008,
    )
    create_beveled_box(
        "Stalker_BioCrest",
        (0.038, 0.18, 0.055),
        bio,
        head_pivot,
        location=(0.0, 0.02, 0.165),
        rotation=(math.radians(-18), 0.0, 0.0),
        bevel=0.005,
    )

    # Articulated Lower Jaw + Chrome Fangs
    create_beveled_box(
        "Stalker_LowerJaw",
        (0.17, 0.28, 0.06),
        flesh,
        jaw_pivot,
        location=(0.0, -0.13, -0.025),
        bevel=0.012,
        taper_front=0.62,
    )
    for side in (-1, 1):
        # Upper and lower cyber-fangs
        create_cylinder(
            f"Stalker_FangTop_{'L' if side > 0 else 'R'}",
            0.004,
            0.016,
            0.085,
            6,
            chrome,
            head_pivot,
            location=(side * 0.065, -0.27, -0.015),
            rotation=(math.radians(-12), 0.0, 0.0),
        )
        create_cylinder(
            f"Stalker_FangBot_{'L' if side > 0 else 'R'}",
            0.014,
            0.004,
            0.072,
            6,
            chrome,
            jaw_pivot,
            location=(side * 0.052, -0.24, 0.022),
            rotation=(math.radians(14), 0.0, 0.0),
        )


def build_stalker_body(body_pivot, tail_pivot, mats):
    chitin = mats["chitin"]
    flesh = mats["flesh"]
    chrome = mats["chrome"]
    bio = mats["bio"]

    # Muscular hunched predator torso spine loft (hips back +Y -> broad chest front -Y)
    torso_pts = [
        Vector((0.0, 0.28, 0.86)),
        Vector((0.0, 0.14, 0.98)),
        Vector((0.0, -0.06, 1.12)),
        Vector((0.0, -0.26, 1.24)),
        Vector((0.0, -0.40, 1.28)),
    ]
    bm_torso = build_lofted_tube(torso_pts, [0.16, 0.20, 0.27, 0.25, 0.14], sides=10, aspect_xy=(1.12, 0.88))
    finish_mesh("Stalker_Torso", bm_torso, flesh, parent=body_pivot, smooth=True)

    # Layered overlapping chitinous cyber-armor carapace plates along the back
    plate_specs = [
        (0.20, 1.07, 0.30, 0.22, -16),
        (0.02, 1.21, 0.42, 0.26, -12),
        (-0.18, 1.32, 0.46, 0.26, -4),
    ]
    for idx, (py, pz, pw, pd, pitch) in enumerate(plate_specs):
        create_beveled_box(
            f"Stalker_Carapace_{idx}",
            (pw, pd, 0.085),
            chitin,
            body_pivot,
            location=(0.0, py, pz),
            rotation=(math.radians(pitch), 0.0, 0.0),
            bevel=0.016,
            taper_top=0.82,
        )
        # Glowing bioluminescent dorsal spine fin
        create_beveled_box(
            f"Stalker_DorsalSpine_{idx}",
            (0.042, 0.12, 0.14 + idx * 0.025),
            bio,
            body_pivot,
            location=(0.0, py + 0.02, pz + 0.085),
            rotation=(math.radians(-30), 0.0, 0.0),
            bevel=0.006,
            taper_top=0.35,
        )

    # Corporate cyber-harness straps & ribs visible along flanks
    for side in (-1, 1):
        for r in range(3):
            create_beveled_box(
                f"Stalker_FlankPlate_{r}_{'L' if side > 0 else 'R'}",
                (0.055, 0.11, 0.22),
                chrome,
                body_pivot,
                location=(side * 0.25, -0.02 - r * 0.11, 1.06 + r * 0.04),
                rotation=(math.radians(15), math.radians(side * 14), 0.0),
                bevel=0.006,
            )

    # Segmented barbed predator tail curving behind (+Y)
    tail_pts = [
        Vector((0.0, 0.0, 0.0)),
        Vector((0.0, 0.24, 0.05)),
        Vector((0.0, 0.48, 0.14)),
        Vector((0.0, 0.72, 0.10)),
        Vector((0.0, 0.94, -0.02)),
    ]
    bm_tail = build_lofted_tube(tail_pts, [0.085, 0.068, 0.052, 0.036, 0.015], sides=8)
    finish_mesh("Stalker_Tail", bm_tail, chitin, parent=tail_pivot, smooth=True)

    # Bioluminescent tail stinger tip
    create_cylinder(
        "Stalker_TailStinger",
        0.005,
        0.032,
        0.16,
        6,
        bio,
        tail_pivot,
        location=(0.0, 1.00, -0.06),
        rotation=(math.radians(118), 0.0, 0.0),
    )


def build_stalker_arm(arm_pivot, side: int, mats):
    chitin = mats["chitin"]
    flesh = mats["flesh"]
    chrome = mats["chrome"]
    bio = mats["bio"]
    tag = "L" if side > 0 else "R"

    # Armored shoulder crest
    create_beveled_box(
        f"Stalker_Shoulder_{tag}",
        (0.16, 0.22, 0.16),
        chitin,
        arm_pivot,
        location=(side * 0.04, 0.0, 0.02),
        rotation=(0.0, math.radians(-side * 18), 0.0),
        bevel=0.016,
    )

    # Muscular predatory upper arm
    u_pts = [Vector((0, 0, 0)), Vector((side * 0.04, -0.04, -0.22)), Vector((side * 0.05, -0.06, -0.40))]
    bm_u = build_lofted_tube(u_pts, [0.082, 0.068, 0.054], sides=8)
    finish_mesh(f"Stalker_UpperArm_{tag}", bm_u, flesh, parent=arm_pivot, smooth=True)

    # Cybernetic elbow strut + long raking forearm angled forward (-Y)
    create_cylinder(
        f"Stalker_Elbow_{tag}",
        0.048,
        0.048,
        0.09,
        8,
        chrome,
        arm_pivot,
        location=(side * 0.05, -0.06, -0.41),
        rotation=(0.0, math.pi / 2, 0.0),
    )

    f_pts = [Vector((side * 0.05, -0.06, -0.41)), Vector((side * 0.04, -0.22, -0.62)), Vector((side * 0.02, -0.34, -0.78))]
    bm_f = build_lofted_tube(f_pts, [0.056, 0.052, 0.044], sides=8)
    finish_mesh(f"Stalker_Forearm_{tag}", bm_f, chitin, parent=arm_pivot, smooth=True)

    # 3 wicked glowing cyber-energy talons raking forward
    for c_idx in range(3):
        cx = side * 0.02 + (c_idx - 1) * 0.036
        create_cylinder(
            f"Stalker_Claw_{tag}_{c_idx}",
            0.004,
            0.018,
            0.24,
            6,
            bio if c_idx == 1 else chrome,
            arm_pivot,
            location=(cx, -0.44, -0.84),
            rotation=(math.radians(-62), 0.0, 0.0),
        )


def build_stalker_leg(leg_pivot, side: int, mats):
    chitin = mats["chitin"]
    flesh = mats["flesh"]
    chrome = mats["chrome"]
    tag = "L" if side > 0 else "R"

    # Rounded hip joint blending hind leg into pelvis
    bm_hip = bmesh.new()
    bmesh.ops.create_icosphere(bm_hip, subdivisions=2, radius=0.105)
    finish_mesh(f"Stalker_Hip_{tag}", bm_hip, chitin, parent=leg_pivot, location=(0.0, 0.0, 0.0), smooth=True)

    # Digitigrade predatory hind leg grounded cleanly at Z = 0 (pivot at Z = 0.84)
    leg_pts = [
        Vector((0.0, 0.0, 0.0)),       # hip
        Vector((0.0, -0.14, -0.34)),   # forward knee
        Vector((0.0, 0.08, -0.60)),    # rear-bent hock/ankle
        Vector((0.0, -0.08, -0.80)),   # metatarsal foot
    ]
    bm_leg = build_lofted_tube(leg_pts, [0.095, 0.072, 0.052, 0.048], sides=8)
    finish_mesh(f"Stalker_HindLeg_{tag}", bm_leg, flesh, parent=leg_pivot, smooth=True)

    # Chrome cyber-tendon hydraulic strut along shin
    create_cylinder(
        f"Stalker_LegPiston_{tag}",
        0.014,
        0.014,
        0.30,
        8,
        chrome,
        leg_pivot,
        location=(side * 0.045, 0.02, -0.48),
        rotation=(math.radians(-32), 0.0, 0.0),
    )

    # Armored foot + twin splayed talons grounded at local -0.84 (world Z = 0)
    create_beveled_box(
        f"Stalker_Foot_{tag}",
        (0.13, 0.22, 0.064),
        chitin,
        leg_pivot,
        location=(0.0, -0.11, -0.808),
        bevel=0.01,
        taper_front=0.78,
    )


def main():
    out_glb, out_blend, render_path = parse_args()
    clear_scene()

    mats = {
        "chitin": make_pbr_material("Mat_StalkerChitin", (0.10, 0.14, 0.16), metallic=0.45, roughness=0.34),
        "flesh": make_pbr_material("Mat_StalkerHide", (0.15, 0.20, 0.21), metallic=0.14, roughness=0.58),
        "chrome": make_pbr_material("Mat_StalkerChrome", (0.58, 0.66, 0.72), metallic=0.90, roughness=0.24),
        "bio": make_pbr_material(
            "Mat_BioTeal",
            (0.05, 0.96, 0.68),
            metallic=0.05,
            roughness=0.22,
            emission_color=(0.04, 0.98, 0.65),
            emission_strength=3.0,
        ),
        "amber": make_pbr_material(
            "Mat_PredatorAmber",
            (1.0, 0.68, 0.06),
            metallic=0.05,
            roughness=0.2,
            emission_color=(1.0, 0.62, 0.04),
            emission_strength=3.5,
        ),
    }

    body_pivot = create_empty("Body", (0.0, 0.0, 0.0))
    head_pivot = create_empty("Head", (0.0, -0.44, 1.30), parent=body_pivot)
    jaw_pivot = create_empty("Jaw", (0.0, -0.05, -0.03), parent=head_pivot)
    left_arm_pivot = create_empty("LeftArm", (0.31, -0.26, 1.24), parent=body_pivot)
    right_arm_pivot = create_empty("RightArm", (-0.31, -0.26, 1.24), parent=body_pivot)
    left_leg_pivot = create_empty("LeftLeg", (0.20, 0.22, 0.84), parent=body_pivot)
    right_leg_pivot = create_empty("RightLeg", (-0.20, 0.22, 0.84), parent=body_pivot)
    tail_pivot = create_empty("Tail", (0.0, 0.34, 0.88), parent=body_pivot)

    build_stalker_head(head_pivot, jaw_pivot, mats)
    build_stalker_body(body_pivot, tail_pivot, mats)
    build_stalker_arm(left_arm_pivot, +1, mats)
    build_stalker_arm(right_arm_pivot, -1, mats)
    build_stalker_leg(left_leg_pivot, +1, mats)
    build_stalker_leg(right_leg_pivot, -1, mats)

    if render_path:
        render_studio_shot(
            render_path,
            cam_loc=(-2.0, -2.6, 1.5),
            cam_target=(0.0, -0.05, 0.85),
            lens=50.0,
            res=(800, 800),
            samples=22,
            plinth_radius=1.55,
        )

    export_glb_and_blend(out_glb, out_blend)


if __name__ == "__main__":
    main()
