"""
Project Black — Blender 4.0 Asset Builder: Forest Planet Environment Pack

Exports 4 Cyberpunk 2077 x Exoplanet Forest .glb assets (and optional studio renders):
  1. drop_pod.glb        — Heavy Militech/orbital landing drop pod with open ramp & thrusters
  2. cyber_pine.glb      — Stylized exoplanet conifer with glowing cyan sap veins & lush tiered canopy
  3. moss_rock.glb       — Faceted volcanic basalt boulder cluster with bioluminescent moss veins
  4. frontier_beacon.glb — Weathered corporate frontier survey relay pylon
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
    models_dir = "src/assets/models"
    blend_dir = "tools/blender/output"
    render_dir = ""
    i = 0
    while i < len(argv):
        if argv[i] == "--models-dir" and i + 1 < len(argv):
            models_dir = argv[i + 1]
            i += 2
        elif argv[i] == "--blend-dir" and i + 1 < len(argv):
            blend_dir = argv[i + 1]
            i += 2
        elif argv[i] == "--render-dir" and i + 1 < len(argv):
            render_dir = argv[i + 1]
            i += 2
        else:
            i += 1
    return models_dir, blend_dir, render_dir


def build_drop_pod(out_glb: str, out_blend: str, render_path: str):
    """Heavy Cyberpunk 2077 orbital insertion pod with open deployment ramp facing -Y (+Z in Three.js)."""
    clear_scene()

    hull = make_pbr_material("Mat_PodHull", (0.14, 0.17, 0.21), metallic=0.68, roughness=0.40)
    dark_steel = make_pbr_material("Mat_PodSteel", (0.07, 0.09, 0.12), metallic=0.84, roughness=0.34)
    yellow = make_pbr_material("Mat_PodYellow", (0.94, 0.78, 0.08), metallic=0.22, roughness=0.42)
    amber = make_pbr_material(
        "Mat_PodThruster",
        (1.0, 0.48, 0.08),
        metallic=0.1,
        roughness=0.22,
        emission_color=(1.0, 0.44, 0.06),
        emission_strength=3.2,
    )
    cyan = make_pbr_material(
        "Mat_PodBeacon",
        (0.0, 0.92, 1.0),
        metallic=0.1,
        roughness=0.2,
        emission_color=(0.0, 0.92, 1.0),
        emission_strength=3.6,
    )

    root = create_empty("DropPod_Root", (0.0, 0.0, 0.0))

    # Impact base heat-shield plinth
    create_cylinder("Pod_HeatShield", 1.55, 1.78, 0.36, 6, dark_steel, root, location=(0.0, 0.0, 0.18), smooth=False)

    # Main tapered hexagonal armored capsule body (tilted slightly from hard impact!)
    body = create_empty("Pod_HullTilt", location=(0.0, 0.0, 0.32), rotation=(math.radians(-6), math.radians(4), 0.0), parent=root)
    create_cylinder("Pod_MainCore", 1.08, 1.48, 2.35, 6, hull, body, location=(0.0, 0.0, 1.18), bevel=0.04, smooth=False)

    # Upper nose cone / retro-thruster cap
    create_cylinder("Pod_NoseCap", 0.56, 1.06, 0.62, 6, dark_steel, body, location=(0.0, 0.0, 2.65), bevel=0.03, smooth=False)

    # Corporate acid-yellow armored stripe plates on side facets
    for angle_deg in (60, 120, 240, 300):
        ang = math.radians(angle_deg)
        px = math.cos(ang) * 1.24
        py = math.sin(ang) * 1.24
        create_beveled_box(
            f"Pod_YellowPanel_{angle_deg}",
            (0.62, 0.12, 0.55),
            yellow,
            body,
            location=(px, py, 1.35),
            rotation=(math.radians(-8), 0.0, ang - math.pi / 2),
            bevel=0.015,
        )

    # 3 Heavy landing stabilizer legs / impact struts + glowing retro-thruster nozzles
    # Placed at 90° (back), 210° (front-left), 330° (front-right) so the -90° (-Y) ramp bay is completely clear
    for i, deg in enumerate((90, 210, 330)):
        ang = math.radians(deg)
        sx = math.cos(ang) * 1.55
        sy = math.sin(ang) * 1.55
        create_beveled_box(
            f"Pod_Strut_{i}",
            (0.26, 0.72, 0.24),
            dark_steel,
            root,
            location=(sx, sy, 0.38),
            rotation=(0.0, 0.0, ang - math.pi / 2),
            bevel=0.02,
        )
        create_beveled_box(
            f"Pod_FootPad_{i}",
            (0.46, 0.44, 0.12),
            hull,
            root,
            location=(math.cos(ang) * 1.98, math.sin(ang) * 1.98, 0.06),
            rotation=(0.0, 0.0, ang - math.pi / 2),
            bevel=0.015,
        )
        # Retro-thruster bell with glowing warm residual ember
        tx = math.cos(ang) * 1.28
        ty = math.sin(ang) * 1.28
        create_cylinder(
            f"Pod_Thruster_{i}",
            0.16,
            0.22,
            0.38,
            10,
            dark_steel,
            body,
            location=(tx, ty, 0.48),
            rotation=(0.0, 0.0, ang),
        )
        create_cylinder(
            f"Pod_ThrusterGlow_{i}",
            0.14,
            0.14,
            0.06,
            10,
            amber,
            body,
            location=(tx, ty, 0.28),
        )

    # Open front interior bay recess + deployed exit ramp facing -Y (+Z in Three.js)
    create_beveled_box(
        "Pod_DoorFrame",
        (1.06, 0.22, 1.72),
        dark_steel,
        body,
        location=(0.0, -1.20, 1.05),
        bevel=0.02,
    )
    # Glowing cyan interior cabin strip & console glow
    create_beveled_box(
        "Pod_CabinLight",
        (0.76, 0.08, 0.14),
        cyan,
        body,
        location=(0.0, -1.32, 1.72),
        bevel=0.008,
    )
    create_beveled_box(
        "Pod_CabinConsole",
        (0.72, 0.06, 0.92),
        amber,
        body,
        location=(0.0, -1.29, 0.92),
        bevel=0.006,
    )
    # Deployed armored exit ramp lying down onto forest floor
    create_beveled_box(
        "Pod_Ramp",
        (1.06, 1.68, 0.11),
        hull,
        root,
        location=(0.0, -2.05, 0.18),
        rotation=(math.radians(10), 0.0, 0.0),
        bevel=0.016,
    )
    for side in (-1, 1):
        create_beveled_box(
            f"Pod_RampGuide_{'L' if side > 0 else 'R'}",
            (0.06, 1.50, 0.045),
            yellow,
            root,
            location=(side * 0.46, -2.05, 0.25),
            rotation=(math.radians(10), 0.0, 0.0),
            bevel=0.005,
        )

    # Top telemetry antenna mast + pulsing cyan orbital distress beacon
    create_cylinder("Pod_Mast", 0.032, 0.048, 1.15, 8, dark_steel, body, location=(0.28, 0.22, 3.45))
    create_cylinder("Pod_BeaconLamp", 0.08, 0.08, 0.18, 10, cyan, body, location=(0.28, 0.22, 4.05))

    if render_path:
        render_studio_shot(
            render_path,
            cam_loc=(-4.2, -5.8, 3.3),
            cam_target=(0.0, -0.4, 1.4),
            lens=44.0,
            res=(768, 768),
            samples=20,
            plinth_radius=3.2,
        )

    export_glb_and_blend(out_glb, out_blend)


def build_cyber_pine(out_glb: str, out_blend: str, render_path: str):
    """Stylized exoplanet forest conifer with gnarled dark bark, glowing cyan bio-veins,
    and sweeping multi-tiered emerald-teal pine canopy."""
    clear_scene()

    bark = make_pbr_material("Mat_ExoBark", (0.11, 0.09, 0.08), metallic=0.06, roughness=0.84)
    foliage_deep = make_pbr_material("Mat_ExoFoliageDeep", (0.04, 0.16, 0.14), metallic=0.04, roughness=0.72)
    foliage_mid = make_pbr_material("Mat_ExoFoliageMid", (0.06, 0.24, 0.19), metallic=0.04, roughness=0.66)
    bio_vein = make_pbr_material(
        "Mat_TreeBioVein",
        (0.0, 0.90, 0.78),
        metallic=0.0,
        roughness=0.25,
        emission_color=(0.0, 0.92, 0.78),
        emission_strength=2.2,
    )

    root = create_empty("CyberPine_Root", (0.0, 0.0, 0.0))

    # Gnarled organic-faceted trunk
    trunk_pts = [
        Vector((0.0, 0.0, 0.0)),
        Vector((0.08, -0.04, 1.2)),
        Vector((-0.05, 0.07, 2.7)),
        Vector((0.04, -0.03, 4.4)),
        Vector((0.0, 0.0, 6.2)),
    ]
    bm_trunk = build_lofted_tube(trunk_pts, [0.46, 0.34, 0.25, 0.16, 0.06], sides=7)
    finish_mesh("Tree_Trunk", bm_trunk, bark, parent=root, smooth=False)

    # Flared buttress roots gripping the alien loam
    for i in range(4):
        ang = math.radians(i * 90 + 22)
        r_pts = [
            Vector((math.cos(ang) * 0.28, math.sin(ang) * 0.28, 0.72)),
            Vector((math.cos(ang) * 0.65, math.sin(ang) * 0.65, 0.26)),
            Vector((math.cos(ang) * 1.05, math.sin(ang) * 1.05, 0.02)),
        ]
        bm_root = build_lofted_tube(r_pts, [0.16, 0.11, 0.05], sides=6)
        finish_mesh(f"Tree_Root_{i}", bm_root, bark, parent=root, smooth=False)

    # Glowing bioluminescent sap vein running up the trunk
    vein_pts = [
        Vector((0.36, -0.14, 0.3)),
        Vector((0.28, -0.16, 1.4)),
        Vector((0.14, -0.18, 2.5)),
        Vector((0.12, -0.14, 3.6)),
    ]
    bm_vein = build_lofted_tube(vein_pts, [0.035, 0.028, 0.022, 0.015], sides=5)
    finish_mesh("Tree_BioVein", bm_vein, bio_vein, parent=root, smooth=True)

    # 4 tiered sculptural stylized foliage canopies (irregular flared boughs!)
    tiers = [
        (2.45, 2.25, 1.55, 7, 0.0, foliage_deep),
        (3.65, 1.85, 1.45, 7, 0.45, foliage_mid),
        (4.78, 1.38, 1.28, 7, 0.90, foliage_deep),
        (5.78, 0.86, 1.18, 6, 1.30, foliage_mid),
    ]
    for idx, (z_pos, radius, height, segs, rot_z, mat) in enumerate(tiers):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=radius, radius2=0.14, depth=height)
        for v in bm.verts:
            if v.co.z < 0:
                # Droop outer tips slightly for iconic evergreen silhouette
                ang = math.atan2(v.co.y, v.co.x)
                wobble = 1.0 + math.sin(ang * 3.0 + idx) * 0.14
                v.co.x *= wobble
                v.co.y *= wobble
                v.co.z -= 0.18 * (wobble - 0.85)
        finish_mesh(
            f"Tree_Canopy_{idx}",
            bm,
            mat,
            parent=root,
            location=(0.0, 0.0, z_pos + height * 0.42),
            rotation=(0.0, 0.0, rot_z),
            smooth=False,
        )

    # Glowing alien bioluminescent pod buds hanging beneath lower boughs
    for i in range(4):
        ang = math.radians(i * 90 + 45)
        bx = math.cos(ang) * 1.42
        by = math.sin(ang) * 1.42
        bm_bud = bmesh.new()
        bmesh.ops.create_icosphere(bm_bud, subdivisions=1, radius=0.09)
        for v in bm_bud.verts:
            v.co.z *= 1.45
        finish_mesh(f"Tree_BioPod_{i}", bm_bud, bio_vein, parent=root, location=(bx, by, 2.25), smooth=False)

    if render_path:
        render_studio_shot(
            render_path,
            cam_loc=(-5.8, -7.2, 4.4),
            cam_target=(0.0, 0.0, 3.1),
            lens=45.0,
            res=(640, 768),
            samples=18,
            plinth_radius=2.8,
        )

    export_glb_and_blend(out_glb, out_blend)


def build_moss_rock(out_glb: str, out_blend: str, render_path: str):
    """Sculpted faceted volcanic-basalt boulder cluster with glowing teal alien moss seams."""
    clear_scene()

    basalt = make_pbr_material("Mat_Basalt", (0.11, 0.13, 0.16), metallic=0.14, roughness=0.78)
    moss = make_pbr_material("Mat_ForestMoss", (0.05, 0.22, 0.16), metallic=0.04, roughness=0.82)
    crystal = make_pbr_material(
        "Mat_RockCrystal",
        (0.02, 0.88, 0.82),
        metallic=0.1,
        roughness=0.22,
        emission_color=(0.02, 0.88, 0.82),
        emission_strength=2.1,
    )

    root = create_empty("MossRock_Root", (0.0, 0.0, 0.0))

    def add_boulder(name, loc, radius, scale_xyz, seed_offset):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=radius)
        for v in bm.verts:
            p = v.co
            # Deterministic angular basalt faceting
            n = (
                math.sin(p.x * 4.3 + seed_offset) * 0.14
                + math.cos(p.y * 5.1 - seed_offset) * 0.12
                + math.sin(p.z * 3.7 + p.x * 2.1) * 0.10
            )
            v.co = Vector((p.x * scale_xyz[0] * (1 + n), p.y * scale_xyz[1] * (1 + n), p.z * scale_xyz[2] * (1 + n)))
            if v.co.z < -radius * scale_xyz[2] * 0.45:
                v.co.z = -radius * scale_xyz[2] * 0.45
        finish_mesh(name, bm, basalt, parent=root, location=loc, smooth=False)

    add_boulder("Rock_Main", (0.0, 0.0, 0.65), 1.15, (1.25, 1.05, 0.82), 1.2)
    add_boulder("Rock_SideA", (0.92, -0.42, 0.40), 0.72, (1.1, 0.95, 0.75), 3.7)
    add_boulder("Rock_SideB", (-0.84, 0.35, 0.32), 0.58, (1.0, 1.15, 0.68), 6.1)

    # Moss cap cushions nestled on top of rock faces
    bm_m = bmesh.new()
    bmesh.ops.create_icosphere(bm_m, subdivisions=2, radius=0.82)
    for v in bm_m.verts:
        v.co.x *= 1.12
        v.co.y *= 0.92
        v.co.z *= 0.28
    finish_mesh("Rock_MossCap", bm_m, moss, parent=root, location=(0.05, -0.05, 1.28), smooth=False)

    # 3 Glowing bioluminescent crystal shards protruding cleanly from basalt fissure
    shard_specs = [
        (0.42, -0.42, 1.38, 0.14, 0.62, (16, 20, 0)),
        (0.64, -0.34, 1.24, 0.11, 0.48, (26, 34, 12)),
        (-0.34, -0.52, 1.22, 0.10, 0.44, (22, -26, 0)),
    ]
    for idx, (sx, sy, sz, rad, h, rot) in enumerate(shard_specs):
        create_cylinder(
            f"Rock_Crystal_{idx}",
            rad * 0.18,
            rad,
            h,
            5,
            crystal,
            root,
            location=(sx, sy, sz),
            rotation=tuple(math.radians(a) for a in rot),
            smooth=False,
        )

    if render_path:
        render_studio_shot(
            render_path,
            cam_loc=(-3.2, -3.8, 2.3),
            cam_target=(0.0, 0.0, 0.65),
            lens=48.0,
            res=(640, 640),
            samples=16,
            plinth_radius=2.2,
        )

    export_glb_and_blend(out_glb, out_blend)


def build_frontier_beacon(out_glb: str, out_blend: str, render_path: str):
    """Weathered Cyberpunk 2077 corporate frontier survey relay pylon."""
    clear_scene()

    steel = make_pbr_material("Mat_BeaconSteel", (0.14, 0.17, 0.21), metallic=0.76, roughness=0.38)
    dark = make_pbr_material("Mat_BeaconDark", (0.07, 0.09, 0.12), metallic=0.82, roughness=0.42)
    yellow = make_pbr_material("Mat_BeaconYellow", (0.94, 0.80, 0.08), metallic=0.18, roughness=0.44)
    cyan = make_pbr_material(
        "Mat_BeaconCyan",
        (0.0, 0.90, 1.0),
        metallic=0.1,
        roughness=0.2,
        emission_color=(0.0, 0.90, 1.0),
        emission_strength=3.2,
    )
    amber = make_pbr_material(
        "Mat_BeaconAmber",
        (1.0, 0.56, 0.08),
        metallic=0.1,
        roughness=0.2,
        emission_color=(1.0, 0.54, 0.06),
        emission_strength=2.8,
    )

    root = create_empty("FrontierBeacon_Root", (0.0, 0.0, 0.0))

    # Anchored octagonal concrete/steel base
    create_cylinder("Beacon_Base", 0.58, 0.72, 0.28, 8, dark, root, location=(0.0, 0.0, 0.14), smooth=False)

    # Tapered angular corporate relay monolith
    create_beveled_box("Beacon_Shaft", (0.56, 0.48, 2.85), steel, root, location=(0.0, 0.0, 1.65), bevel=0.03, taper_top=0.72)

    # Caution yellow collar band
    create_beveled_box("Beacon_YellowBand", (0.60, 0.52, 0.26), yellow, root, location=(0.0, 0.0, 0.82), bevel=0.015)

    # Glowing vertical cyan telemetry strips front & back
    for sy in (-0.23, 0.23):
        create_beveled_box(
            f"Beacon_Strip_{'F' if sy < 0 else 'B'}",
            (0.075, 0.04, 1.55),
            cyan,
            root,
            location=(0.0, sy, 1.92),
            bevel=0.008,
        )

    # Top angled holo-transceiver head + amber warning strobe
    create_beveled_box("Beacon_Head", (0.64, 0.56, 0.44), dark, root, location=(0.0, 0.0, 3.22), bevel=0.025, taper_top=0.82)
    create_cylinder("Beacon_Strobe", 0.10, 0.12, 0.22, 10, amber, root, location=(0.0, 0.0, 3.55))
    create_cylinder("Beacon_Whip", 0.018, 0.026, 0.85, 6, steel, root, location=(0.18, 0.12, 3.82))

    if render_path:
        render_studio_shot(
            render_path,
            cam_loc=(-2.8, -3.6, 2.4),
            cam_target=(0.0, 0.0, 1.75),
            lens=48.0,
            res=(560, 768),
            samples=16,
            plinth_radius=1.5,
        )

    export_glb_and_blend(out_glb, out_blend)


def main():
    models_dir, blend_dir, render_dir = parse_args()
    r = lambda name: os.path.join(render_dir, name) if render_dir else ""

    build_drop_pod(
        os.path.join(models_dir, "drop_pod.glb"),
        os.path.join(blend_dir, "drop_pod.blend"),
        r("drop_pod_render.png"),
    )
    build_cyber_pine(
        os.path.join(models_dir, "cyber_pine.glb"),
        os.path.join(blend_dir, "cyber_pine.blend"),
        r("cyber_pine_render.png"),
    )
    build_moss_rock(
        os.path.join(models_dir, "moss_rock.glb"),
        os.path.join(blend_dir, "moss_rock.blend"),
        r("moss_rock_render.png"),
    )
    build_frontier_beacon(
        os.path.join(models_dir, "frontier_beacon.glb"),
        os.path.join(blend_dir, "frontier_beacon.blend"),
        r("frontier_beacon_render.png"),
    )


if __name__ == "__main__":
    main()
