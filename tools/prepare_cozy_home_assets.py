"""Prepare licensed Cozy sources and Aiko-owned small props outside Git.

Run with Blender --background --python this_file -- --audit DIR --output DIR.
The audit is the preserved original prefab/GLB inventory, not an asset download.
"""

import argparse
import hashlib
import json
import math
import re
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector


parser = argparse.ArgumentParser()
parser.add_argument('--audit', type=Path, required=True)
parser.add_argument('--output', type=Path, required=True)
args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
args.output.mkdir(parents=True, exist_ok=True)
(args.output / 'items').mkdir(exist_ok=True)
assets = json.loads((args.audit / 'inventar_724.json').read_text(encoding='utf-8'))
prefabs = json.loads((args.audit / 'unity_prefab_strukturen.json').read_text(encoding='utf-8'))
byname = {Path(a['file']).stem.strip(): a for a in assets}
byprefab = {Path(p['prefab']).stem.strip(): p for p in prefabs}
source_hashes = {}
scene = bpy.context.scene
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)


def empty(name, parent=None):
    obj = bpy.data.objects.new(name, None)
    scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def source(stem, parent=None):
    """Rebuild closed prefab with original hinge/drawer origins intact."""
    root = empty(stem, parent)
    prefab = byprefab.get(stem)
    transforms = prefab['transforms'] if prefab else [{
        'id': '1', 'parentId': '0', 'name': stem,
        'positionUnity': dict(x=0, y=0, z=0),
        'rotationUnity': dict(w=1, x=0, y=0, z=0),
        'scale': dict(x=1, y=1, z=1),
    }]
    holders = {}
    axis = Quaternion((1, 0, 0), math.pi / 2)
    for item in transforms:
        node = empty(item['name'] + '_pivot')
        holders[item['id']] = node
        p = item['positionUnity']
        node.location = (-p['x'], -p['z'], p['y'])
        r = item['rotationUnity']
        node.rotation_mode = 'QUATERNION'
        node.rotation_quaternion = axis @ Quaternion((r['w'], r['x'], -r['y'], -r['z'])) @ axis.inverted()
        s = item['scale']
        node.scale = (s['x'], s['z'], s['y'])
        name = Path(item.get('meshAssetPath', item['name'])).stem.strip()
        asset = byname.get(name) or byname.get(item['name'].strip())
        if asset:
            path = Path(asset['path'])
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            if digest != asset['sha256']:
                raise ValueError('Changed purchased source: ' + str(path))
            source_hashes[str(path)] = digest
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=str(path))
            objects = set(bpy.data.objects) - before
            for obj in objects:
                if obj.parent not in objects:
                    obj.parent = node
    for item in transforms:
        holders[item['id']].parent = holders.get(item['parentId'], root)
    return root


def bounds(root):
    bpy.context.view_layer.update()
    points = [o.matrix_world @ Vector(v) for o in root.children_recursive if o.type == 'MESH' for v in o.bound_box]
    if root.type == 'MESH':
        points += [root.matrix_world @ Vector(v) for v in root.bound_box]
    return Vector(tuple(min(v[i] for v in points) for i in range(3))), Vector(tuple(max(v[i] for v in points) for i in range(3)))


def normalize(root, scale=1.0, dimensions=None):
    """Whole assembly is floor-centred; individual part origins never reset."""
    lo, hi = bounds(root)
    size = hi - lo
    s = Vector((scale,) * 3)
    if dimensions:
        # Authored table/cabinet dimensions resize their geometry before export,
        # rather than letting the renderer crush furniture to arbitrary boxes.
        s = Vector((dimensions[0]/size.x, dimensions[2]/size.y, dimensions[1]/size.z))
    container = empty('normalised')
    root.parent = container
    root.location = Vector((-(lo.x+hi.x)/2, -(lo.y+hi.y)/2, -lo.z))
    container.scale = s
    return container


def material(name, color, roughness=.82, metallic=0):
    found = bpy.data.materials.get(name)
    if found:
        return found
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*color, 1)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metallic
    return mat


def box(name, size, pos, mat, parent, bevel=.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    obj.parent = parent
    if bevel:
        modifier = obj.modifiers.new('soft_edges', 'BEVEL')
        modifier.width = bevel
        modifier.segments = 2
        obj.modifiers.new('weighted_normals', 'WEIGHTED_NORMAL')
    return obj


def sphere(name, radius, pos, mat, parent, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=radius, location=pos)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    obj.data.materials.append(mat)
    obj.parent = parent
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def cylinder(name, radius, depth, pos, mat, parent, vertices=20):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=pos)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    obj.parent = parent
    return obj


def cone(name, r1, r2, depth, pos, mat, parent):
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=r1, radius2=r2, depth=depth, location=pos)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    obj.parent = parent
    return obj


def torus(name, major, minor, pos, mat, parent):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=24, minor_segments=8, location=pos)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    obj.parent = parent
    for poly in obj.data.polygons:
        poly.use_smooth = True
    return obj


def surface_line(name, points, radius, mat, parent):
    """Thin scoring follows the food surface instead of floating rigid bars."""
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = radius
    curve.bevel_resolution = 0
    spline = curve.splines.new('POLY')
    spline.points.add(len(points)-1)
    for vertex, point in zip(spline.points, points):
        vertex.co = (*point, 1)
    obj = bpy.data.objects.new(name, curve)
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.parent = parent
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target='MESH')
    return obj


def label(text, pos, size, mat, parent, rotation=(math.pi/2, 0, 0)):
    curve = bpy.data.curves.new(text, 'FONT')
    curve.body = text
    curve.size = size
    curve.align_x = 'CENTER'
    curve.extrude = .0002
    obj = bpy.data.objects.new(text, curve)
    scene.collection.objects.link(obj)
    obj.location = pos
    obj.rotation_euler = rotation
    obj.data.materials.append(mat)
    obj.parent = parent
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    obj.select_set(False)
    return obj


def export(path, roots):
    bpy.ops.object.select_all(action='DESELECT')
    for root in roots:
        root.select_set(True)
        for child in root.children_recursive:
            child.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
        export_animations=False, export_extras=True, export_yup=True)


def dimension(root):
    lo, hi = bounds(root)
    size = hi - lo
    return [round(size.x, 6), round(size.z, 6), round(size.y, 6)]


furniture = {}


def freeze_group(root):
    matrix = Matrix.Diagonal((*root.scale, 1))
    for child in root.children:
        child.matrix_basis = matrix @ child.matrix_basis
    root.scale = (1, 1, 1)
    bpy.context.view_layer.update()


def furniture_model(key, stem, scale=1., dimensions=None):
    group = normalize(source(stem), scale, dimensions)
    freeze_group(group)
    group.name = key
    group['aikoFurnitureId'] = key
    group['sourcePack'] = 'JustCreate3D Low Poly Cozy Interiors 1.0'
    furniture[key] = group
    return group


# Compose the source kitchen from complete cabinet prefabs, preserving fronts.
kitchen_source = empty('Kitchen source modules')
for stem, x in [('SM_KitchenFurniture_01S', -.5), ('SM_KitchenFurniture_02', .25), ('SM_KitchenFurniture_03', .75)]:
    part = normalize(source(stem))
    part.parent = kitchen_source
    part.location.x = x
stove = normalize(source('SM_KitchenFurniture_43'), dimensions=(.46, .065, .45))
stove.parent = kitchen_source
stove.location = (.25, 0, 1.0)
kitchen = normalize(kitchen_source, .9)
freeze_group(kitchen)
kitchen.name = 'kitchen'
furniture['kitchen'] = kitchen
furniture_model('fridge', 'SM_KitchenFurniture_39', .8)
furniture_model('dining', 'SM_KitchenFurniture_33', dimensions=(1.30, .75, .80))
furniture_model('dining-seat-west', 'SM_KitchenFurniture_37', .85)
furniture_model('dining-seat-east', 'SM_KitchenFurniture_37', .85)
furniture_model('sofa', 'SM_Furniture_06', .9)
furniture_model('armchair', 'SM_Furniture_16', .85)
furniture_model('coffee_table', 'SM_Furniture_20', dimensions=(.98, .48, .98))
furniture_model('books', 'SM_Furniture_59', .9)
furniture_model('plant', 'SM_Plants_Plant_25')
furniture_model('bed', 'SM_Furniture_28', .9)
furniture_model('nightstand', 'SM_Furniture_50', .85)
furniture_model('wardrobe', 'SM_Furniture_35', .9)
furniture_model('desk', 'SM_Furniture_54', dimensions=(1.80, .75, .70))
furniture_model('desk_chair', 'SM_Furniture_56', .75)
furniture_model('bath_shower', 'SM_Bathroom_Shower_01', .85)
furniture_model('bath_toilet', 'SM_Bathroom_Toilet_01', .9)
sink = furniture_model('bath_sink', 'SM_Bathroom_Furniture_01', dimensions=(.65, 1.145, .50))
mirror = normalize(source('SM_Bathroom_Furniture_05'), .65)
mirror.parent = sink
mirror.name = 'Aiko_Bathroom_Mirror'
mirror['wallAttachment'] = 'east'
# Blender -Y is the imported models' front, +Y the wall behind them.
mirror.location = (0, .24, 1.27)


def placed_prop(parent, stem, location, maxsize=None, scale=1):
    prop = source(stem)
    if maxsize:
        lo, hi = bounds(prop)
        scale = maxsize/max(hi-lo)
    norm = normalize(prop, scale)
    norm.parent = parent
    norm.location = location
    return norm


# Existing desk and shelf details are new bought meshes, not their old drawings.
placed_prop(furniture['desk'], 'SM_Props_Laptop_01', (.25, 0, .75), maxsize=.36)
placed_prop(furniture['desk'], 'SM_Light_18', (-.64, .12, .75), maxsize=.36)
placed_prop(furniture['desk'], 'SM_Props_Notebook_01', (-.30, -.10, .75), maxsize=.22)
placed_prop(furniture['desk'], 'SM_Food_Dishes_12', (-.57, -.14, .75), maxsize=.12)
for i in range(3):
    placed_prop(furniture['desk'], 'SM_Props_Pen_01', (-.57+i*.012, -.14, .78), maxsize=.13)
placed_prop(furniture['nightstand'], 'SM_Light_18', (.03, 0, .54), maxsize=.29)
placed_prop(furniture['nightstand'], 'SM_Props_Book_06', (-.12, -.08, .54), maxsize=.16)
for i in range(7):
    placed_prop(furniture['books'], 'SM_Props_Book_10', (-.35+i*.10, -.03, .43), maxsize=.30)
for i in range(4):
    placed_prop(furniture['books'], 'SM_Props_Book_06', (-.30+i*.15, 0, 1.05), maxsize=.16)
# These two original decorative props are absent from the purchased pack.
# Small owned meshes preserve the kitchen's existing role without a purchase.
kitchen_white = material('Aiko rice cooker porcelain', (.91, .93, .88))
kitchen_mint = material('Aiko rice cooker mint', (.35, .62, .57))
kitchen_dark = material('Aiko rice cooker controls', (.07, .10, .12))
kitchen_wood = material('Aiko chopsticks wood', (.55, .31, .13))
cooker = empty('Aiko rice cooker', furniture['kitchen'])
cooker.location = (.60, 0, .8724264)
cylinder('rice_cooker_base', .112, .028, (0, 0, .014), kitchen_dark, cooker)
sphere('rice_cooker_body', .12, (0, 0, .108), kitchen_white, cooker, (1, .86, .76))
sphere('rice_cooker_lid', .116, (0, 0, .174), kitchen_mint, cooker, (1, .87, .30))
box('rice_cooker_handle', (.085, .023, .021), (0, 0, .216), kitchen_dark, cooker, .008)
box('rice_cooker_control_panel', (.067, .014, .031), (0, -.104, .090), kitchen_dark, cooker, .004)
button = cylinder('rice_cooker_button', .008, .004, (.020, -.114, .090), kitchen_mint, cooker)
button.rotation_euler.x = math.pi/2
for x in [.788, .807]:
    stick = cylinder('wood_chopstick', .003, .27, (x, 0, .8754264), kitchen_wood, furniture['kitchen'], 8)
    stick.rotation_euler.x = math.pi/2
clock = normalize(source('SM_Props_Clock_02'), dimensions=(.32, .32, .06))
clock.name = 'wall_clock'
furniture['wall_clock'] = clock

# Merge identical embedded palette images and materials before GLB export.
images = {}
for image in list(bpy.data.images):
    if image.packed_file:
        key = hashlib.sha256(image.packed_file.data).hexdigest()
        if key in images:
            for mat in bpy.data.materials:
                if mat.use_nodes:
                    for node in mat.node_tree.nodes:
                        if node.type == 'TEX_IMAGE' and node.image == image:
                            node.image = images[key]
        else:
            images[key] = image
materials = {}
for mat in list(bpy.data.materials):
    key = re.sub(r'\.\d{3}$', '', mat.name)
    if key in materials:
        for obj in bpy.data.objects:
            if obj.type == 'MESH':
                for slot in obj.material_slots:
                    if slot.material == mat:
                        slot.material = materials[key]
    else:
        materials[key] = mat
dimensions = {key: dimension(root) for key, root in furniture.items()}
export(args.output/'furniture.glb', list(furniture.values()))

cream = material('Aiko rice cream', (.93, .87, .68))
rice = material('Aiko rice white', (.96, .96, .88))
bread = material('Aiko bread gold', (.67, .36, .12))
waffle = material('Aiko waffle brown', (.42, .20, .06))
chocolate = material('Aiko chocolate', (.15, .055, .025))
red = material('Aiko strawberry pink', (.85, .24, .38))
green = material('Aiko matcha green', (.33, .57, .22))
nori = material('Aiko nori', (.035, .07, .035))
yellow = material('Aiko egg cheese', (.95, .74, .19))
tomato = material('Aiko tomato', (.78, .12, .08))
purple = material('Aiko enchanted violet book', (.26, .12, .45))
gold = material('Aiko book gold', (.85, .64, .17), metallic=.25)
silver = material('Aiko aluminium', (.55, .61, .65), roughness=.3, metallic=.7)
teal = material('Aiko energy teal', (.03, .35, .40))


def triangle(name, width, height, depth, pos, mat, parent):
    x,y,z=pos
    verts=[(-width/2,-depth/2,0),(width/2,-depth/2,0),(0,-depth/2,height),(-width/2,depth/2,0),(width/2,depth/2,0),(0,depth/2,height)]
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],[(0,2,1),(3,4,5),(0,1,4,3),(1,2,5,4),(2,0,3,5)])
    mesh.materials.append(mat)
    obj=bpy.data.objects.new(name,mesh);scene.collection.objects.link(obj);obj.parent=parent;obj.location=(x,y,z)
    bevel=obj.modifiers.new('soft_food_edges','BEVEL');bevel.width=.004;bevel.segments=2
    obj.modifiers.new('weighted_normals','WEIGHTED_NORMAL')
    return obj


item_roots={}
for key in ['onigiri','taiyaki','apple','dango','sandwich','energy_drink','donut','cookie','melonpan','cupcake','dorayaki','c4-red']:
    item_roots[key]=empty('item_'+key)
root=item_roots['onigiri']
triangle('rice_triangle',.12,.115,.055,(0,0,.004),rice,root)
box('seaweed_wrap',(.045,.058,.043),(0,-.002,.024),nori,root,.004)
root=item_roots['taiyaki']
sphere('fish_waffle_body',.06,(0,0,.025),bread,root,(1.2,.55,.48))
tail = triangle('fish_tail',.047,.040,.012,(-.066,0,.018),bread,root)
tail.rotation_euler = (math.pi/2, -math.pi/2, 0)
sphere('fish_eye',.004,(.045,-.031,.034),chocolate,root)
for x in [-.034,-.017,0,.017,.034]:
    points=[]
    for i in range(13):
        y=-.023+i*.046/12
        z=.025+.0288*math.sqrt(max(0,1-(x/.072)**2-(y/.033)**2))
        points.append((x,y,z+.0005))
    surface_line('waffle_grid',points,.001,waffle,root)
root=item_roots['apple']
apple=normalize(source('SM_Food_18'))
apple.parent=root
root=item_roots['dango']
stick=cylinder('dango_stick',.003,.19,(0,0,.035),bread,root,10);stick.rotation_euler.y=math.pi/2
for x,mat in [(-.045,green),(0,rice),(.045,red)]:sphere('dango_ball',.024,(x,0,.027),mat,root)
root=item_roots['sandwich']
triangle('bread_left',.13,.11,.018,(0,-.027,.003),cream,root)
triangle('bread_right',.13,.11,.018,(0,.027,.003),cream,root)
triangle('lettuce',.125,.105,.012,(0,-.009,.006),green,root)
triangle('tomato',.123,.102,.012,(0,.005,.007),tomato,root)
root=item_roots['energy_drink']
cylinder('can',.029,.125,(0,0,.0625),teal,root)
cylinder('can_top',.0293,.004,(0,0,.125),silver,root)
cylinder('can_base',.0293,.004,(0,0,.003),silver,root)
torus('pull_tab',.007,.0018,(0,0,.129),silver,root)
label('AIKO',(0,-.0294,.075),.012,rice,root)
label('ENERGY',(0,-.0295,.054),.008,gold,root)
for key in ['donut','cookie','melonpan','cupcake','dorayaki']:
    root=item_roots[key]
    if key=='donut':
        torus('donut_bread',.039,.016,(0,0,.018),bread,root)
        torus('pink_icing',.039,.013,(0,0,.027),red,root)
        for i in range(12):
            angle=i*math.tau/12
            sprinkle=box('sprinkle',(.008,.002,.002),(.039*math.cos(angle),.039*math.sin(angle),.040),rice if i%2 else yellow,root)
            sprinkle.rotation_euler.z=angle+.4
    elif key=='cookie':
        cylinder('cookie',.052,.012,(0,0,.007),bread,root)
        for i in range(8):
            angle=i*math.tau/8
            sphere('chocolate_chip',.005,(.035*math.cos(angle),.035*math.sin(angle),.014),chocolate,root,(1,1,.5))
    elif key=='melonpan':
        sphere('melon_bread',.058,(0,0,.025),cream,root,(1,1,.65))
        for angle in [-.65,.65]:
            for offset in [-.036,-.018,0,.018,.036]:
                extent=math.sqrt(.054**2-offset**2)
                points=[]
                for i in range(17):
                    t=-extent+2*extent*i/16
                    x=offset*math.cos(angle)-t*math.sin(angle)
                    y=offset*math.sin(angle)+t*math.cos(angle)
                    z=.025+.0377*math.sqrt(max(0,1-(x*x+y*y)/.058**2))
                    points.append((x,y,z+.0004))
                surface_line('melonpan_score',points,.0009,bread,root)
    elif key=='cupcake':
        cone('paper_cup',.026,.034,.055,(0,0,.028),purple,root)
        sphere('cake_top',.036,(0,0,.056),bread,root,(1,1,.45))
        cone('cream_swirl',.031,.002,.045,(0,0,.084),rice,root)
        sphere('berry',.009,(0,0,.111),red,root)
    else:
        sphere('lower_pancake',.053,(0,0,.012),bread,root,(1,1,.23))
        cylinder('red_bean_filling',.046,.012,(0,0,.024),chocolate,root)
        sphere('upper_pancake',.053,(0,0,.038),bread,root,(1,1,.23))
root=item_roots['c4-red']
cylinder('red_game_chip',.035,.010,(0,0,.006),tomato,root,28)
torus('chip_rim',.027,.002,(0,0,.012),red,root)


def book(key, angle):
    root=empty('item_'+key)
    # The cover motif is real geometry: no perspective drawing pasted as a face.
    spine=box('violet_spine',(.015,.215,.035),(-.077,0,.019),purple,root,.002)
    box('page_block',(.145,.205,.025),(0,0,.020),rice,root,.002)
    box('lower_cover',(.165,.22,.006),(0,0,.004),purple,root,.002)
    cover=empty('hinged_upper_cover',root)
    cover.location=(-.0825,0,.035)
    panel=box('upper_cover',(.165,.22,.006),(.0825,0,0),purple,cover,.002)
    crescent=torus('gold_moon',.027,.003,(.0825,0,.005),gold,cover)
    sphere('moon_star',.006,(.108,.027,.005),gold,cover,(1,1,.30))
    for i in range(4):
        sphere('cover_star',.0025,(.045+i*.018,.065,.005),gold,cover,(1,1,.25))
    cover.rotation_euler.y=-angle
    if angle>.2:
        for i in range(8):
            box('personal_page_line',(.09-(i%3)*.012,.001,.0004),(.008,-.07+i*.019,.034),purple,root)
    return root


bookroots={
    'carry_closed':book('horoscope_book',0),
    'half_open':book('horoscope_book_half_open',math.radians(65)),
    'open_reading':book('horoscope_book_open',math.radians(155)),
}
item_manifest={}
for key,root in item_roots.items():
    # All items rest at z=0 in authoring coordinates, y=0 in glTF.
    lo,hi=bounds(root)
    root.location.z-=lo.z
    file='items/'+key+'.glb'
    export(args.output/file,[root])
    size=dimension(root)
    item_manifest[key]={'model':file,'grip':[0,round(size[1]*.5,6),0]}
    if key != 'c4-red':
        lo, hi = bounds(root)
        # glTF XYZ = Blender X,Z,-Y. Consumption contacts the upper rear rim;
        # including the can's rear rim so its volume stays in front of the lips.
        fraction = .65 if key == 'apple' else .75
        item_manifest[key]['usePoint'] = [
            round((lo.x+hi.x)*.5,6),
            round(hi.z if key == 'energy_drink' else lo.z+(hi.z-lo.z)*fraction,6),
            round(-hi.y,6),
        ]
for state,root in bookroots.items():
    file='items/horoscope_book_'+state+'.glb'
    export(args.output/file,[root])
item_manifest['horoscope_book']={'model':'items/horoscope_book_carry_closed.glb','grip':[0,.02,.08],
    'states':{state:'items/horoscope_book_'+state+'.glb' for state in bookroots}}
item_manifest['mm-donut']=dict(item_manifest['donut'])
# Inverse of Aiko's measured right-hand basis in the neutral hold clip.
# Applied only by the held-object runtime; world models keep their authored pose.
for entry in item_manifest.values():
    entry['gripRotation']=[.075985626, -.159078755, -.785433962, .593307381]
lo, hi = bounds(bookroots['carry_closed'])
item_manifest['horoscope_book']['actionGrips'] = {'read': {
    'hand': 'both', 'grip': [0, round((lo.z+hi.z)*.5,6), 0],
    'gripRotation': item_manifest['horoscope_book']['gripRotation'],
}}

files={str(p.relative_to(args.output)).replace('\\','/'):hashlib.sha256(p.read_bytes()).hexdigest()
    for p in sorted(args.output.rglob('*.glb'))}
result={'version':1,'furniture':'furniture.glb','items':item_manifest,
    'furnitureDimensionsXYZ':dimensions,'files':files,'sourceHashes':source_hashes,
    'provenance':{'purchased':'JustCreate3D Low Poly Cozy Interiors 1.0; original archives retained privately.',
        'authored':'Aiko-owned geometric snack/drink/game/book props plus the missing decorative rice cooker and chopsticks; no provider calls, generated images or additional purchases.'}}
(args.output/'manifest.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
print('COZY_HOME_READY',len(furniture),len(item_manifest),len(files),str(args.output),flush=True)
