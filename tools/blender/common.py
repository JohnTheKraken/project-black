"""
Shared Blender 4.0 procedural hard-surface & stylized modeling utilities
for Project Black (Cyberpunk 2077 x Path of Exile aesthetic).

Coordinate convention (Blender Z-up -> glTF/Three.js Y-up with export_yup=True):
  - Blender -Y  => Three.js +Z (forward)
  - Blender +Z  => Three.js +Y (up, ground plane at Z = 0)
  - Blender +X  => Three.js +X (left)
  - Blender -X  => Three.js -X (right)
"""

import math
import os
import bpy
import bmesh
from mathutils import Vector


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
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission_color is not None and emission_strength > 0.0:
        bsdf.inputs["Emission Color"].default_value = (*emission_color, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def create_empty(name: str, location=(0.0, 0.0, 0.0), rotation=(0.0, 0.0, 0.0), parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = Vector(location)
    obj.rotation_euler = rotation
    if parent is not None:
        obj.parent = parent
    return obj


def generate_box_uvs(bm: bmesh.types.BMesh, uv_scale: float = 1.15):
    """Generates clean, distortion-free triplanar box-projected UVs per face."""
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * uv_scale, co.y * uv_scale
            elif ax >= ay and ax >= az:
                u, v = co.y * uv_scale, co.z * uv_scale
            else:
                u, v = co.x * uv_scale, co.z * uv_scale
            loop[uv_layer].uv = (u, v)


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
    generate_box_uvs(bm)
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

        # Refresh box UVs after bevel adds chamfer faces so edge seams stay crisp
        bm_post = bmesh.new()
        bm_post.from_mesh(obj.data)
        generate_box_uvs(bm_post)
        bm_post.to_mesh(obj.data)
        bm_post.free()

    return obj


def build_lofted_tube(
    points,
    radii,
    sides: int = 10,
    cap_ends: bool = True,
    aspect_xy=(1.0, 1.0),
):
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


def create_beveled_box(
    name: str,
    size,
    material,
    parent=None,
    location=(0.0, 0.0, 0.0),
    rotation=(0.0, 0.0, 0.0),
    bevel: float = 0.012,
    taper_top: float = 1.0,
    taper_front: float = 1.0,
    taper_bottom: float = 1.0,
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
        elif v.co.z < 0:
            x *= taper_bottom
            y *= taper_bottom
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
    parent=None,
    location=(0.0, 0.0, 0.0),
    rotation=(0.0, 0.0, 0.0),
    bevel: float = 0.0,
    smooth: bool = True,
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
        smooth=smooth,
    )


def create_extruded_profile_yz(
    name: str,
    profile_yz,
    thickness: float,
    material,
    parent=None,
    location=(0.0, 0.0, 0.0),
    rotation=(0.0, 0.0, 0.0),
    bevel_width: float = 0.004,
):
    bm = bmesh.new()
    half_t = thickness * 0.5
    left_verts = [bm.verts.new(Vector((half_t, y, z))) for y, z in profile_yz]
    right_verts = [bm.verts.new(Vector((-half_t, y, z))) for y, z in profile_yz]
    bm.faces.new(left_verts)
    bm.faces.new(list(reversed(right_verts)))
    count = len(profile_yz)
    for i in range(count):
        j = (i + 1) % count
        bm.faces.new((left_verts[i], right_verts[i], right_verts[j], left_verts[j]))
    return finish_mesh(
        name,
        bm,
        material,
        parent=parent,
        location=location,
        rotation=rotation,
        bevel_width=bevel_width,
        bevel_segments=1,
        smooth=False,
    )


def export_glb_and_blend(out_glb: str, out_blend: str = ""):
    for p in (out_glb, out_blend):
        if p:
            parent_dir = os.path.dirname(os.path.abspath(p))
            if parent_dir:
                os.makedirs(parent_dir, exist_ok=True)

    if out_blend:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out_blend))

    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(out_glb),
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_materials="EXPORT",
    )
    print(f"EXPORTED_GLB={os.path.abspath(out_glb)}")


def render_studio_shot(
    render_path: str,
    cam_loc=(2.2, -3.2, 1.8),
    cam_target=(0.0, 0.0, 1.0),
    lens: float = 50.0,
    res=(768, 768),
    samples: int = 20,
    plinth_radius: float = 1.6,
):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.render.resolution_x = res[0]
    scene.render.resolution_y = res[1]
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = os.path.abspath(render_path)

    parent_dir = os.path.dirname(os.path.abspath(render_path))
    if parent_dir:
        os.makedirs(parent_dir, exist_ok=True)

    world = bpy.data.worlds.new("_StudioWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.015, 0.022, 0.032, 1.0)
    bg.inputs["Strength"].default_value = 0.9

    floor_mat = make_pbr_material("_StudioFloor", (0.045, 0.06, 0.075), metallic=0.25, roughness=0.48)
    bm_f = bmesh.new()
    bmesh.ops.create_cone(bm_f, cap_ends=True, segments=32, radius1=plinth_radius, radius2=plinth_radius * 0.92, depth=0.06)
    floor_obj = finish_mesh("_StudioPlinth", bm_f, floor_mat, location=(0.0, 0.0, -0.03))

    def add_light(name, loc, target, energy, color, size):
        ldata = bpy.data.lights.new(name=name, type="AREA")
        ldata.energy = energy
        ldata.color = color
        ldata.size = size
        lobj = bpy.data.objects.new(name, ldata)
        scene.collection.objects.link(lobj)
        lobj.location = Vector(loc)
        lobj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        return lobj

    scale_dist = max(1.0, plinth_radius / 1.6)
    l1 = add_light("_Key", (2.8 * scale_dist, -3.0 * scale_dist, 3.6 * scale_dist), cam_target, 180 * scale_dist * scale_dist, (0.95, 0.97, 1.0), 2.0 * scale_dist)
    l2 = add_light("_CyanRim", (-3.0 * scale_dist, 2.6 * scale_dist, 2.6 * scale_dist), cam_target, 150 * scale_dist * scale_dist, (0.05, 0.9, 1.0), 1.8 * scale_dist)
    l3 = add_light("_AmberFill", (-2.4 * scale_dist, -1.8 * scale_dist, 1.4 * scale_dist), cam_target, 60 * scale_dist * scale_dist, (1.0, 0.65, 0.15), 1.5 * scale_dist)

    cam_data = bpy.data.cameras.new("_PreviewCam")
    cam_data.lens = lens
    cam_obj = bpy.data.objects.new("_PreviewCam", cam_data)
    scene.collection.objects.link(cam_obj)
    cam_obj.location = Vector(cam_loc)
    cam_obj.rotation_euler = (Vector(cam_target) - Vector(cam_loc)).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    bpy.ops.render.render(write_still=True)

    for temp in (floor_obj, l1, l2, l3, cam_obj):
        bpy.data.objects.remove(temp, do_unlink=True)
