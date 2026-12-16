# Shared Jerry

DataSwamp, GrandTheftData, JerryassicPark and MissingHours load `Jerry_Game_Rev7.glb` through `jerry.js`. The editable source is `Jerry_Character_Rev7.blend`, with packed textures. Revisions 5 and 6 remain available for comparison.

[Front](review/revision7_front.png) · [Three-quarter](review/revision7_three_quarter.png) · [Profile](review/revision7_side.png) · [Previous front](review/revision6_front.png)

Revision 7 reshapes the cheeks, brows, eyelids, beak, nostrils and smile. The swept red frames follow the new eye sockets. The GLB contains 117,598 triangles, 24 bones, four embedded images and the `Jerry_Idle` clip. The browser downloads the 26.4 MB GLB. The editable file is 30.8 MB.

## Game controls

`createJerry()` returns synchronous controls and a `ready` promise. Call `update()` after adjusting controls, before rendering. The adapter maps the leg, arm, jaw, head, tail and propeller controls to bone rotations relative to the rest pose. The idle clip is available separately. Each instance gets its own skeleton. Height defaults to 3.6 game units, with soles at Y=0 and Jerry facing +X.

Vite packages the shared GLB into each standalone build. Build from the game's directory with `npm ci` and `npm run build`, then preview with `npm run preview`.

## Editing and rebuilding

For manual changes, edit the Revision 7 Blender file and export the visible Jerry meshes and armature to the matching GLB. Preserve bone names, skinning, embedded textures and iris vertex colors. Exclude studio objects and hidden geometry.

To recreate the revision from Revision 6, run Blender 5.2 from this directory. The first command writes draft renders only. The second writes the Blender file, GLB, validation report and three portraits. It requires unused Revision 7 output filenames, so use a separate working copy containing the script and Revision 6 source.

```sh
blender -b Jerry_Character_Rev6.blend --python-exit-code 1 -P face_revision7.py -- preview
blender -b Jerry_Character_Rev6.blend --python-exit-code 1 -P face_revision7.py -- publish portraits
```

[Validation results](review/validation7.json) cover glasses clearance at idle frames 1, 23, 45, 68 and 90. The script also checks the beak, smile, mouth lining and frame rims for self-intersections at frame 1. Gameplay poses can extend beyond the sampled motion.
