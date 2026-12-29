"""
Project Black — Blender 4.0 Procedural Asset Builder: Chrome Skeleton (SKEL-01)

Generates a stylized, silhouette-forward cyberpunk Chrome Skeleton mesh hierarchy
designed for timeless isometric ARPG readability, exports:
  - src/assets/models/chrome_skeleton.glb   (runtime glTF 2.0 binary)
  - tools/blender/output/chrome_skeleton.blend (editable Blender source)
  - optional studio turntable PNG render via --render <path>

Coordinate convention (Blender Z-up -> glTF/Three.js Y-up with export_yup=True):
  - Blender -Y  => Three.js +Z (forward)
  - Blender +Z  => Three.js +Y (up, feet grounded at Z = 0)
  - Blender +X  => Three.js +X (left)
  - Blender -X  => Three.js -X (right)

Pivot node names preserved for Three.js animation binding:
  Body, Head, LeftArm, RightArm, LeftLeg, RightLeg
"""

import math
import os
import sys
import bpy
import bmesh
from mathutils import Matrix, Vector


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []

    out_glb = "src/assets/models/chrome_skeleton.glb"
    out_blend = "tools/blender/output/chrome_skeleton.blend"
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


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_pbr_material(
    name: str,
    base_color,
    metallic: float = 0.0,
    roughness: float = 0.45,
    emission_color=None,
    emission_strength: float = 0.0,
):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    bsdf = nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission_color is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (*emission_color, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_empty(name: str, location=(0.0, 0.0, 0.0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = Vector(location)
    if parent is not None:
        obj.parent = parent
    return obj


def finish_mesh(
    name: str,
    bm: bmesh.types.BMesh,
    material,
    parent=None,
    location=(0.0, 0.0, 0.0),
    rotation=(0.0, 0.0, 0.0),
    bevel_width: float = 0.0,
    bevel_segments: int = 2,
    smooth: bool = True,
):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()

    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = Vector(location)
    obj.rotation_euler = rotation
    if material is not None:
        obj.data.materials.append(material)
    if parent is not None:
        obj.parent = parent

    if bevel_width > 0.0:
        mod = obj.modifiers.new(name="Bevel", type="BEVEL")
        mod.width = bevel_width
        mod.segments = bevel_segments
        mod.limit_method = "ANGLE"
        mod.angle_limit = math.radians(32)
        mod.harden_normals = False
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)

    return obj


def build_lofted_tube(
    points,
    radii,
    sides: int = 10,
    cap_ends: bool = True,
    aspect_xy=(1.0, 1.0),
):
    """Builds a smooth swept 3D mesh along a list of Vector points with per-ring radii."""
    bm = bmesh.new()
    rings = []
    n = len(points)

    for idx, pt in enumerate(points):
        if idx == 0:
            tangent = (points[1] - points[0]).normalized()
        elif idx == n - 1:
            tangent = (points[-1] - points[-2]).normalized()
        else:
            tangent = (points[idx + 1] - points[idx - 1]).normalized()

        ref = Vector((0.0, 0.0, 1.0)) if abs(tangent.z) < 0.92 else Vector((1.0, 0.0, 0.0))
        normal = tangent.cross(ref).normalized()
        binormal = tangent.cross(normal).normalized()

        rx = radii[idx] * aspect_xy[0]
        ry = radii[idx] * aspect_xy[1]

        ring = []
        for s in range(sides):
            theta = (s / sides) * math.tau
            offset = normal * (math.cos(theta) * rx) + binormal * (math.sin(theta) * ry)
            ring.append(bm.verts.new(pt + offset))
        rings.append(ring)

    for idx in range(n - 1):
        r0 = rings[idx]
        r1 = rings[idx + 1]
        for s in range(sides):
            s_next = (s + 1) % sides
            bm.faces.new((r0[s], r0[s_next], r1[s_next], r1[s]))

    if cap_ends:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

    return bm


def create_tapered_bone(
    name: str,
    length: float,
    shaft_r: float,
    end_r: float,
    material,
    parent,
    location=(0.0, 0.0, 0.0),
    rotation=(0.0, 0.0, 0.0),
):
    """Sculpted anatomical long bone (flared condyles at ends, slender beveled shaft)."""
    pts = [
        Vector((0.0, 0.0, 0.0)),
        Vector((0.0, 0.0, -length * 0.08)),
        Vector((0.0, 0.0, -length * 0.22)),
        Vector((0.0, 0.0, -length * 0.50)),
        Vector((0.0, 0.0, -length * 0.78)),
        Vector((0.0, 0.0, -length * 0.92)),
        Vector((0.0, 0.0, -length)),
    ]
    rads = [
        end_r * 0.72,
        end_r * 1.05,
        shaft_r * 1.08,
        shaft_r * 0.92,
        shaft_r * 1.05,
        end_r * 1.02,
        end_r * 0.68,
    ]
    bm = build_lofted_tube(pts, rads, sides=8, cap_ends=True, aspect_xy=(1.08, 0.92))
    return finish_mesh(name, bm, material, parent=parent, location=location, rotation=rotation, smooth=True)


def create_beveled_box(
    name: str,
    size,
    material,
    parent,
    location=(0.0, 0.0, 0.0),
    rotation=(0.0, 0.0, 0.0),
    bevel: float = 0.012,
    taper_top: float = 1.0,
    taper_front: float = 1.0,
):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    for v in bm.verts:
        x = v.co.x * sx
        y = v.co.y * sy
        z = v.co.z * sz
        if v.co.z > 0:
            x *= taper_top
            y *= taper_top
        if v.co.y < 0:
            x *= taper_front
        v.co = Vector((x, y, z))
    return finish_mesh(
        name,
        bm,
        material,
        parent=parent,
        location=location,
        rotation=rotation,
        bevel_width=bevel,
        bevel_segments=2,
        smooth=False,
    )


def create_cylinder(
    name: str,
    radius_top: float,
    radius_bottom: float,
    depth: float,
    segments: int,
    material,
    parent,
    location=(0.0, 0.0, 0.0),
    rotation=(0.0, 0.0, 0.0),
    bevel: float = 0.0,
):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius_bottom,
        radius2=radius_top,
        depth=depth,
    )
    return finish_mesh(
        name,
        bm,
        material,
        parent=parent,
        location=location,
        rotation=rotation,
        bevel_width=bevel,
        bevel_segments=1,
        smooth=True,
    )


def build_skull(head_pivot, mats):
    """Sculpted stylized cyber-skull: faceted cranium, brow ridge, zygomatic plates,
    recessed dark visor cavity, glowing crimson optic lenses, mechanical jaw, rear neural port."""
    bone = mats["bone"]
    chassis = mats["chassis"]
    chrome = mats["chrome"]
    crimson = mats["crimson"]

    # Cranial dome (subdivided icosphere sculpted anatomically)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.162)
    for v in bm.verts:
        x, y, z = v.co.x, v.co.y, v.co.z
        # Elongate slightly front-to-back, narrow temples, taper lower face cleanly
        x *= 0.85
        y *= 1.07
        z *= 1.02
        if z < -0.02:
            factor = max(0.54, 1.0 + z * 2.1)
            x *= factor
            if y < 0:
                y *= 0.88
        if y < -0.07 and abs(x) > 0.055 and abs(z) < 0.045:
            x *= 0.86
        if z > 0.06:
            z += (0.14 - abs(x)) * 0.06
        v.co = Vector((x, y, z))
    finish_mesh("Skull_Cranium", bm, bone, parent=head_pivot, location=(0.0, 0.012, 0.205), smooth=True)

    # Integrated angled brow armor ridge (menacing scowl)
    create_beveled_box(
        "Skull_BrowRidge",
        (0.215, 0.095, 0.042),
        bone,
        head_pivot,
        location=(0.0, -0.105, 0.228),
        rotation=(math.radians(14), 0.0, 0.0),
        bevel=0.014,
        taper_front=0.80,
    )

    # Tucked angular cheekbones (left & right)
    for side in (-1, 1):
        create_beveled_box(
            f"Skull_Cheek_{'L' if side > 0 else 'R'}",
            (0.068, 0.105, 0.064),
            bone,
            head_pivot,
            location=(side * 0.078, -0.098, 0.138),
            rotation=(math.radians(-6), math.radians(side * 16), math.radians(-side * 22)),
            bevel=0.012,
        )
        # Mechanical temple hinge bolt + chrome jaw strut
        create_cylinder(
            f"Skull_Hinge_{'L' if side > 0 else 'R'}",
            0.024,
            0.024,
            0.036,
            10,
            chrome,
            head_pivot,
            location=(side * 0.128, -0.018, 0.135),
            rotation=(0.0, math.pi / 2, 0.0),
        )
        create_cylinder(
            f"Skull_JawStrut_{'L' if side > 0 else 'R'}",
            0.010,
            0.010,
            0.11,
            8,
            chrome,
            head_pivot,
            location=(side * 0.098, -0.052, 0.088),
            rotation=(math.radians(-32), math.radians(-side * 18), 0.0),
        )

    # Recessed dark ocular cavity plate (high contrast behind glowing eyes)
    create_beveled_box(
        "Skull_EyeCavity",
        (0.195, 0.072, 0.068),
        chassis,
        head_pivot,
        location=(0.0, -0.124, 0.184),
        bevel=0.008,
        taper_front=0.84,
    )

    # Sharper glowing crimson cyber-optic slits
    for side in (-1, 1):
        create_beveled_box(
            f"Skull_Optic_{'L' if side > 0 else 'R'}",
            (0.054, 0.026, 0.022),
            crimson,
            head_pivot,
            location=(side * 0.048, -0.156, 0.185),
            rotation=(0.0, math.radians(-side * 12), math.radians(side * 12)),
            bevel=0.004,
        )

    # Nasal aperture & bridge
    create_beveled_box(
        "Skull_NasalBridge",
        (0.026, 0.042, 0.062),
        bone,
        head_pivot,
        location=(0.0, -0.152, 0.154),
        rotation=(math.radians(-14), 0.0, 0.0),
        bevel=0.005,
    )
    create_beveled_box(
        "Skull_NasalCavity",
        (0.028, 0.026, 0.042),
        chassis,
        head_pivot,
        location=(0.0, -0.148, 0.122),
        bevel=0.003,
        taper_top=0.52,
    )

    # Maxilla & cyber-grille teeth
    create_beveled_box(
        "Skull_Maxilla",
        (0.124, 0.092, 0.048),
        bone,
        head_pivot,
        location=(0.0, -0.108, 0.096),
        bevel=0.008,
        taper_front=0.80,
    )
    create_beveled_box(
        "Skull_TeethGrille",
        (0.102, 0.036, 0.028),
        chrome,
        head_pivot,
        location=(0.0, -0.142, 0.076),
        bevel=0.004,
    )

    # Sleeker angular lower mandible / cyber-jaw
    create_beveled_box(
        "Skull_Mandible",
        (0.132, 0.135, 0.044),
        bone,
        head_pivot,
        location=(0.0, -0.086, 0.042),
        rotation=(math.radians(6), 0.0, 0.0),
        bevel=0.009,
        taper_front=0.68,
    )

    # Rear cybernetic neural jack + spine cable housing
    create_beveled_box(
        "Skull_NeuralPort",
        (0.11, 0.08, 0.11),
        chassis,
        head_pivot,
        location=(0.0, 0.145, 0.145),
        bevel=0.01,
    )
    create_cylinder(
        "Skull_PortRing",
        0.024,
        0.024,
        0.03,
        10,
        crimson,
        head_pivot,
        location=(0.0, 0.185, 0.145),
        rotation=(math.pi / 2, 0.0, 0.0),
    )

    # Cervical spine neck column + hydraulic twin struts
    create_cylinder(
        "Neck_Column",
        0.042,
        0.052,
        0.13,
        10,
        chassis,
        head_pivot,
        location=(0.0, 0.02, -0.01),
    )
    for side in (-1, 1):
        create_cylinder(
            f"Neck_Piston_{'L' if side > 0 else 'R'}",
            0.014,
            0.014,
            0.13,
            8,
            chrome,
            head_pivot,
            location=(side * 0.055, -0.02, 0.0),
            rotation=(math.radians(12), math.radians(-side * 12), 0.0),
        )


def build_torso(body_pivot, mats):
    """Articulated spine, 4 pairs of swept curved anatomical ribs, glowing crimson
    core reactor, beveled sternum & clavicles, cyberpunk shoulder armor, and pelvis."""
    bone = mats["bone"]
    chassis = mats["chassis"]
    chrome = mats["chrome"]
    crimson = mats["crimson"]
    amber = mats["amber"]

    # 1. Segmented S-curve spine + central titanium spine rod
    spine_pts = [
        Vector((0.0, 0.02, 0.88)),
        Vector((0.0, 0.05, 1.04)),
        Vector((0.0, 0.075, 1.22)),
        Vector((0.0, 0.07, 1.38)),
        Vector((0.0, 0.04, 1.52)),
    ]
    bm_rod = build_lofted_tube(spine_pts, [0.034, 0.032, 0.034, 0.034, 0.032], sides=8)
    finish_mesh("Spine_Rod", bm_rod, chassis, parent=body_pivot, smooth=True)

    for idx in range(6):
        t = idx / 5.0
        z = 0.92 + t * 0.56
        y = 0.03 + math.sin(t * math.pi) * 0.045
        create_beveled_box(
            f"Spine_Vertebra_{idx}",
            (0.095 - t * 0.01, 0.085, 0.052),
            bone,
            body_pivot,
            location=(0.0, y, z),
            bevel=0.008,
        )
        # Dorsal spine fin
        create_beveled_box(
            f"Spine_Fin_{idx}",
            (0.026, 0.055, 0.036),
            chrome,
            body_pivot,
            location=(0.0, y + 0.052, z - 0.005),
            rotation=(math.radians(-18), 0.0, 0.0),
            bevel=0.004,
        )

    # 2. Glowing Faceted Crimson Reactor Core inside ribcage
    bm_core = bmesh.new()
    bmesh.ops.create_icosphere(bm_core, subdivisions=1, radius=0.115)
    for v in bm_core.verts:
        v.co.z *= 1.32
        v.co.y *= 0.85
    finish_mesh("Chest_ReactorCore", bm_core, crimson, parent=body_pivot, location=(0.0, -0.02, 1.27), smooth=False)

    # Containment rings around reactor core
    for z_off in (-0.07, 0.07):
        create_cylinder(
            f"Reactor_Cap_{'Top' if z_off > 0 else 'Bot'}",
            0.095,
            0.095,
            0.026,
            8,
            chassis,
            body_pivot,
            location=(0.0, -0.02, 1.27 + z_off),
        )

    # 3. Four pairs of swept anatomical curved ribs
    rib_specs = [
        (1.42, 0.235, 0.145, 0.022, True),
        (1.33, 0.255, 0.155, 0.021, True),
        (1.24, 0.235, 0.142, 0.020, True),
        (1.15, 0.195, 0.118, 0.018, False),  # lower floating rib
    ]
    for r_idx, (z_base, rx, ry, thick, connects_front) in enumerate(rib_specs):
        for side in (-1, 1):
            pts = []
            rads = []
            steps = 9
            max_angle = math.pi * (0.91 if connects_front else 0.72)
            for s in range(steps):
                u = s / (steps - 1)
                ang = u * max_angle  # 0 at back spine (+Y), pi at front sternum (-Y)
                x = side * math.sin(ang) * rx
                y = math.cos(ang) * ry - 0.01
                # Natural slight downward slope toward front
                z = z_base - u * 0.045 + math.sin(u * math.pi) * 0.015
                pts.append(Vector((x, y, z)))
                taper = 1.0 - 0.28 * u
                rads.append(thick * taper)
            bm_rib = build_lofted_tube(pts, rads, sides=7, cap_ends=True, aspect_xy=(0.7, 1.25))
            finish_mesh(
                f"Rib_{r_idx}_{'L' if side > 0 else 'R'}",
                bm_rib,
                bone,
                parent=body_pivot,
                smooth=True,
            )

    # 4. Sculpted Angular Sternum Plate
    create_beveled_box(
        "Torso_Sternum",
        (0.115, 0.048, 0.27),
        bone,
        body_pivot,
        location=(0.0, -0.152, 1.32),
        rotation=(math.radians(7), 0.0, 0.0),
        bevel=0.01,
        taper_top=1.18,
    )
    create_beveled_box(
        "Torso_SternumTrim",
        (0.045, 0.025, 0.16),
        chassis,
        body_pivot,
        location=(0.0, -0.172, 1.32),
        rotation=(math.radians(7), 0.0, 0.0),
        bevel=0.004,
    )

    # 5. Sweeping Clavicles + Layered Cyberpunk Shoulder Pauldrons
    for side in (-1, 1):
        clav_pts = [
            Vector((side * 0.04, -0.13, 1.46)),
            Vector((side * 0.18, -0.11, 1.49)),
            Vector((side * 0.34, -0.02, 1.50)),
        ]
        bm_clav = build_lofted_tube(clav_pts, [0.028, 0.024, 0.032], sides=8)
        finish_mesh(f"Clavicle_{'L' if side > 0 else 'R'}", bm_clav, bone, parent=body_pivot, smooth=True)

        # Angular dark-titanium cyber pauldron cap
        create_beveled_box(
            f"Pauldron_Main_{'L' if side > 0 else 'R'}",
            (0.22, 0.24, 0.085),
            chassis,
            body_pivot,
            location=(side * 0.38, -0.01, 1.54),
            rotation=(0.0, math.radians(-side * 18), math.radians(side * 6)),
            bevel=0.014,
            taper_top=0.82,
        )
        # Subtle amber telemetry bar on shoulder guard
        create_beveled_box(
            f"Pauldron_Accent_{'L' if side > 0 else 'R'}",
            (0.11, 0.022, 0.022),
            amber,
            body_pivot,
            location=(side * 0.41, -0.118, 1.545),
            rotation=(0.0, math.radians(-side * 18), math.radians(side * 6)),
            bevel=0.003,
        )

    # 6. Anatomical Pelvis / Hip Assembly
    create_beveled_box(
        "Pelvis_Core",
        (0.32, 0.19, 0.14),
        bone,
        body_pivot,
        location=(0.0, 0.0, 0.87),
        bevel=0.018,
        taper_top=1.18,
    )
    create_beveled_box(
        "Pelvis_BeltChassis",
        (0.35, 0.22, 0.065),
        chassis,
        body_pivot,
        location=(0.0, 0.0, 0.92),
        bevel=0.01,
    )
    create_beveled_box(
        "Pelvis_BuckleCore",
        (0.08, 0.04, 0.055),
        chrome,
        body_pivot,
        location=(0.0, -0.11, 0.92),
        bevel=0.006,
    )

    # Abdomen hydraulic piston struts connecting ribcage to pelvis
    for side in (-1, 1):
        create_cylinder(
            f"Abdomen_Piston_{'L' if side > 0 else 'R'}",
            0.018,
            0.018,
            0.25,
            8,
            chrome,
            body_pivot,
            location=(side * 0.11, -0.02, 1.03),
            rotation=(math.radians(-6), math.radians(side * 10), 0.0),
        )


def build_leg(leg_pivot, side: int, mats):
    """Articulated skeletal cyber-leg grounded cleanly at Z = 0 from hip pivot at Z = 0.86."""
    bone = mats["bone"]
    chassis = mats["chassis"]
    chrome = mats["chrome"]
    tag = "L" if side > 0 else "R"

    # Hip ball joint
    bm_hip = bmesh.new()
    bmesh.ops.create_icosphere(bm_hip, subdivisions=2, radius=0.068)
    finish_mesh(f"Hip_Joint_{tag}", bm_hip, chassis, parent=leg_pivot, location=(0.0, 0.0, 0.0))

    # Tapered Femur
    create_tapered_bone(
        f"Femur_{tag}",
        length=0.39,
        shaft_r=0.044,
        end_r=0.062,
        material=bone,
        parent=leg_pivot,
        location=(0.0, 0.0, -0.02),
    )
    # Lateral chrome piston on thigh
    create_cylinder(
        f"Thigh_Piston_{tag}",
        0.014,
        0.014,
        0.32,
        8,
        chrome,
        leg_pivot,
        location=(side * 0.056, 0.01, -0.21),
    )

    # Mechanical Knee Housing + Armored Patella Plate
    create_cylinder(
        f"Knee_Drum_{tag}",
        0.052,
        0.052,
        0.11,
        10,
        chassis,
        leg_pivot,
        location=(0.0, 0.0, -0.42),
        rotation=(0.0, math.pi / 2, 0.0),
    )
    create_beveled_box(
        f"Knee_Guard_{tag}",
        (0.092, 0.058, 0.11),
        bone,
        leg_pivot,
        location=(0.0, -0.052, -0.42),
        bevel=0.01,
        taper_top=0.86,
    )

    # Tapered Tibia + Posterior Hydraulic Strut
    create_tapered_bone(
        f"Tibia_{tag}",
        length=0.36,
        shaft_r=0.036,
        end_r=0.054,
        material=bone,
        parent=leg_pivot,
        location=(0.0, 0.0, -0.44),
    )
    create_cylinder(
        f"Shin_Piston_{tag}",
        0.013,
        0.013,
        0.31,
        8,
        chrome,
        leg_pivot,
        location=(0.0, 0.048, -0.62),
        rotation=(math.radians(-5), 0.0, 0.0),
    )

    # Cybernetic Claw-Boot Foot (bottom sits cleanly at world Z = 0.0, i.e. local -0.86)
    create_beveled_box(
        f"Foot_Main_{tag}",
        (0.125, 0.24, 0.068),
        chassis,
        leg_pivot,
        location=(0.0, -0.05, -0.826),
        bevel=0.01,
        taper_front=0.82,
    )
    create_beveled_box(
        f"Foot_ToePlate_{tag}",
        (0.11, 0.10, 0.042),
        bone,
        leg_pivot,
        location=(0.0, -0.155, -0.838),
        rotation=(math.radians(-10), 0.0, 0.0),
        bevel=0.008,
        taper_front=0.72,
    )


def build_vibro_cleaver(arm_pivot, mats):
    """Wicked cyberpunk serrated Mono-Bone Vibro-Cleaver attached to RightArm,
    pointing forward (-Y in Blender -> +Z in Three.js)."""
    chassis = mats["chassis"]
    chrome = mats["chrome"]
    crimson = mats["crimson"]
    amber = mats["amber"]

    weapon_root = create_empty("Weapon_VibroCleaver", location=(0.0, -0.165, -0.605), parent=arm_pivot)

    # Tactical wrapped grip centered squarely inside cyber-hand
    create_cylinder(
        "Cleaver_Grip",
        0.024,
        0.026,
        0.30,
        8,
        chassis,
        weapon_root,
        location=(0.0, -0.03, 0.0),
        rotation=(math.pi / 2, 0.0, 0.0),
    )
    # Weighted pommel cap
    create_beveled_box(
        "Cleaver_Pommel",
        (0.052, 0.056, 0.064),
        chrome,
        weapon_root,
        location=(0.0, 0.13, 0.0),
        bevel=0.007,
    )

    # Mechanical crossguard & thermal emitter housing
    create_beveled_box(
        "Cleaver_Guard",
        (0.078, 0.095, 0.13),
        chassis,
        weapon_root,
        location=(0.0, -0.19, 0.015),
        bevel=0.01,
    )
    create_beveled_box(
        "Cleaver_EmitterCell",
        (0.086, 0.04, 0.038),
        amber,
        weapon_root,
        location=(0.0, -0.20, 0.045),
        bevel=0.004,
    )

    # Sleeker swept cyber-cleaver blade profile in Y-Z plane
    profile_yz = [
        (-0.22, 0.058),   # spine heel
        (-0.96, 0.088),   # elevated cleaver spine
        (-1.26, 0.018),   # aggressive clipped tanto point
        (-1.14, -0.068),  # belly tip
        (-0.56, -0.086),  # chopping belly
        (-0.22, -0.056),  # blade heel
    ]
    bm = bmesh.new()
    half_t = 0.015
    left_verts = [bm.verts.new(Vector((half_t, y, z))) for y, z in profile_yz]
    right_verts = [bm.verts.new(Vector((-half_t, y, z))) for y, z in profile_yz]
    bm.faces.new(left_verts)
    bm.faces.new(list(reversed(right_verts)))
    count = len(profile_yz)
    for i in range(count):
        j = (i + 1) % count
        bm.faces.new((left_verts[i], right_verts[i], right_verts[j], left_verts[j]))
    finish_mesh("Cleaver_BladeBody", bm, chassis, parent=weapon_root, bevel_width=0.004, bevel_segments=1, smooth=False)

    # Spine chrome reinforcement ridge + serrated cyber teeth
    create_beveled_box(
        "Cleaver_SpineRail",
        (0.040, 0.72, 0.034),
        chrome,
        weapon_root,
        location=(0.0, -0.59, 0.078),
        bevel=0.005,
    )
    for i in range(4):
        create_beveled_box(
            f"Cleaver_Tooth_{i}",
            (0.024, 0.048, 0.032),
            chrome,
            weapon_root,
            location=(0.0, -0.43 - i * 0.14, 0.102),
            rotation=(math.radians(24), 0.0, 0.0),
            bevel=0.003,
        )

    # Recessed blade fuller tech-slots for hard-surface silhouette polish
    for i in range(2):
        create_beveled_box(
            f"Cleaver_Fuller_{i}",
            (0.034, 0.18, 0.022),
            chrome,
            weapon_root,
            location=(0.0, -0.48 - i * 0.28, 0.01),
            bevel=0.003,
        )

    # Glowing heated crimson monomolecular cutting edge along the lower belly
    edge_pts = [
        Vector((0.0, -0.23, -0.062)),
        Vector((0.0, -0.56, -0.092)),
        Vector((0.0, -1.14, -0.073)),
        Vector((0.0, -1.265, 0.015)),
    ]
    bm_edge = build_lofted_tube(edge_pts, [0.012, 0.015, 0.013, 0.008], sides=6, cap_ends=True, aspect_xy=(0.65, 1.1))
    finish_mesh("Cleaver_HeatedEdge", bm_edge, crimson, parent=weapon_root, smooth=True)


def build_arm(arm_pivot, side: int, with_weapon: bool, mats):
    """Articulated skeletal cyber-arm with shoulder joint, humerus, elbow housing,
    forward-angled forearm, aligned bracer, cyber-claw hand, and optional Vibro-Cleaver."""
    bone = mats["bone"]
    chassis = mats["chassis"]
    chrome = mats["chrome"]
    tag = "L" if side > 0 else "R"

    # Shoulder socket sphere
    bm_sh = bmesh.new()
    bmesh.ops.create_icosphere(bm_sh, subdivisions=2, radius=0.068)
    finish_mesh(f"Shoulder_Joint_{tag}", bm_sh, chassis, parent=arm_pivot, location=(0.0, 0.0, 0.0))

    # Tapered Humerus
    create_tapered_bone(
        f"Humerus_{tag}",
        length=0.31,
        shaft_r=0.034,
        end_r=0.050,
        material=bone,
        parent=arm_pivot,
        location=(0.0, 0.0, -0.03),
    )

    # Elbow mechanical joint drum
    create_cylinder(
        f"Elbow_Drum_{tag}",
        0.044,
        0.044,
        0.092,
        10,
        chassis,
        arm_pivot,
        location=(0.0, 0.0, -0.35),
        rotation=(0.0, math.pi / 2, 0.0),
    )

    # Forearm angled FORWARD (-Y) via negative X rotation so it connects straight into wrist & hand
    forearm_angle = math.radians(-30)
    create_tapered_bone(
        f"Forearm_{tag}",
        length=0.29,
        shaft_r=0.030,
        end_r=0.044,
        material=bone,
        parent=arm_pivot,
        location=(0.0, 0.0, -0.35),
        rotation=(forearm_angle, 0.0, 0.0),
    )
    # Bracer / forearm hydraulic plate aligned along the forearm axis
    create_beveled_box(
        f"Forearm_Bracer_{tag}",
        (0.072, 0.078, 0.16),
        chassis,
        arm_pivot,
        location=(side * 0.015, -0.078, -0.485),
        rotation=(forearm_angle, 0.0, 0.0),
        bevel=0.008,
    )
    # Wrist mechanical collar
    create_cylinder(
        f"Wrist_Collar_{tag}",
        0.036,
        0.036,
        0.042,
        10,
        chrome,
        arm_pivot,
        location=(0.0, -0.14, -0.588),
        rotation=(forearm_angle, 0.0, 0.0),
    )

    # Cyber-skeletal hand + articulated claw/grip fingers
    create_beveled_box(
        f"Hand_Palm_{tag}",
        (0.068, 0.082, 0.068),
        chassis,
        arm_pivot,
        location=(0.0, -0.162, -0.608),
        rotation=(math.radians(-20), 0.0, 0.0),
        bevel=0.008,
    )
    for f_idx in range(3):
        fx = (f_idx - 1) * 0.022
        create_beveled_box(
            f"Hand_Finger_{tag}_{f_idx}",
            (0.016, 0.055, 0.018),
            chrome,
            arm_pivot,
            location=(fx, -0.205, -0.625),
            rotation=(math.radians(-42 if with_weapon else -18), 0.0, 0.0),
            bevel=0.003,
        )

    if with_weapon:
        build_vibro_cleaver(arm_pivot, mats)


def render_turntable_preview(render_path: str):
    """Renders a crisp hero 3/4 studio preview of the Chrome Skeleton directly in Blender."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 28
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 960
    scene.render.resolution_y = 960
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = os.path.abspath(render_path)

    # Dark cyber-noir studio world
    world = bpy.data.worlds.new("StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.018, 0.024, 0.036, 1.0)
    bg.inputs["Strength"].default_value = 0.9

    # Subtle studio plinth floor
    floor_mat = make_pbr_material("StudioFloor", (0.04, 0.055, 0.08), metallic=0.35, roughness=0.42)
    bm_f = bmesh.new()
    bmesh.ops.create_cone(bm_f, cap_ends=True, segments=32, radius1=1.4, radius2=1.25, depth=0.06)
    floor_obj = finish_mesh("_StudioPlinth", bm_f, floor_mat, location=(0.0, 0.0, -0.03))

    # 3-Point cyberpunk studio lights (key warm-white, cyan rim, crimson fill)
    def add_area_light(name, loc, target, energy, color, size):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.color = color
        ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        scene.collection.objects.link(lobj)
        lobj.location = Vector(loc)
        direction = Vector(target) - Vector(loc)
        lobj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return lobj

    l1 = add_area_light("_KeyLight", (2.4, -2.6, 3.0), (0, 0, 1.05), 140, (0.95, 0.97, 1.0), 1.8)
    l2 = add_area_light("_CyanRim", (-2.6, 2.0, 2.4), (0, 0, 1.15), 130, (0.05, 0.85, 1.0), 1.6)
    l3 = add_area_light("_CrimsonFill", (-2.2, -1.6, 1.2), (0, 0, 0.95), 45, (1.0, 0.22, 0.35), 1.4)

    # Hero 3/4 camera framing full silhouette + Vibro-Cleaver
    cam_data = bpy.data.cameras.new("_PreviewCam")
    cam_data.lens = 52
    cam_obj = bpy.data.objects.new("_PreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_loc = Vector((-1.95, -2.85, 1.62))
    cam_target = Vector((-0.12, -0.18, 1.02))
    cam_obj.location = cam_loc
    cam_obj.rotation_euler = (cam_target - cam_loc).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    bpy.ops.render.render(write_still=True)

    # Remove temporary studio objects before clean GLB/blend export
    for temp in (floor_obj, l1, l2, l3, cam_obj):
        bpy.data.objects.remove(temp, do_unlink=True)


def main():
    out_glb, out_blend, render_path = parse_args()
    clear_scene()

    mats = {
        "bone": make_pbr_material("Mat_BoneCeramic", (0.83, 0.86, 0.91), metallic=0.18, roughness=0.34),
        "chassis": make_pbr_material("Mat_DarkChassis", (0.10, 0.13, 0.18), metallic=0.82, roughness=0.36),
        "chrome": make_pbr_material("Mat_ChromeAccent", (0.58, 0.66, 0.75), metallic=0.92, roughness=0.22),
        "crimson": make_pbr_material(
            "Mat_CrimsonCore",
            (0.95, 0.03, 0.10),
            metallic=0.1,
            roughness=0.22,
            emission_color=(1.0, 0.02, 0.08),
            emission_strength=2.6,
        ),
        "amber": make_pbr_material(
            "Mat_AmberTrim",
            (1.0, 0.72, 0.12),
            metallic=0.2,
            roughness=0.25,
            emission_color=(1.0, 0.68, 0.1),
            emission_strength=2.2,
        ),
    }

    body_pivot = create_empty("Body", (0.0, 0.0, 0.0))
    head_pivot = create_empty("Head", (0.0, 0.0, 1.56), parent=body_pivot)
    left_arm_pivot = create_empty("LeftArm", (0.41, 0.0, 1.48), parent=body_pivot)
    right_arm_pivot = create_empty("RightArm", (-0.41, 0.0, 1.48), parent=body_pivot)
    left_leg_pivot = create_empty("LeftLeg", (0.17, 0.0, 0.86), parent=body_pivot)
    right_leg_pivot = create_empty("RightLeg", (-0.17, 0.0, 0.86), parent=body_pivot)

    build_skull(head_pivot, mats)
    build_torso(body_pivot, mats)
    build_leg(left_leg_pivot, +1, mats)
    build_leg(right_leg_pivot, -1, mats)
    build_arm(left_arm_pivot, +1, with_weapon=False, mats=mats)
    build_arm(right_arm_pivot, -1, with_weapon=True, mats=mats)

    # Ensure output directories exist
    for target in (out_glb, out_blend, render_path):
        if target:
            parent_dir = os.path.dirname(os.path.abspath(target))
            if parent_dir:
                os.makedirs(parent_dir, exist_ok=True)

    # Optional studio render before exporting clean GLB
    if render_path:
        render_turntable_preview(render_path)

    # Save editable .blend source file
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out_blend))

    # Export clean glTF 2.0 binary (.glb) with Y-up conversion for Three.js
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(out_glb),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )

    print(f"EXPORTED_GLB={os.path.abspath(out_glb)}")
    print(f"EXPORTED_BLEND={os.path.abspath(out_blend)}")


if __name__ == "__main__":
    main()
