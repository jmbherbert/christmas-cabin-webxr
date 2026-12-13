# 🎄 Christmas Log Cabin — From AI Concept Art to Blender 3D, Quest 3 WebXR & Mobile AR

![Christmas Log Cabin — Final 3D Exterior with Two-Way Glowing Interior](./images/02_blender_exterior.jpg)

An end-to-end creative & technical experiment built with **Google Antigravity**, **Nano Banana 3**, **Blender 5.2 LTS**, **Three.js WebXR**, and **`<model-viewer>`**—taking a cozy winter Christmas cabin from multi-angle AI concept art all the way to a **full-scale 1:1 walk-in Meta Quest 3 VR & Mobile AR experience** hosted on GitHub Pages.

> **Live Experience:** Open **`https://jmbherbert.github.io/christmas-cabin-webxr/`** on a **Meta Quest 3** (full-size WebXR walk-around), an **iPhone / Android phone** (instant `<model-viewer>` AR), or a **desktop browser** (WASD + Mouse-Look 3D).

---

## 🎨 Stage 1 — Multi-Angle Consistent Concept Art (Nano Banana 3)

Before modeling a single vertex, we used **Nano Banana 3** to design a complete, spatially consistent reference sheet for both the **exterior clearing** and the **1:1 interior**:

1. **5 Consistent Exterior Views:** Starting from a single twilight hero concept (log cabin, snow-covered cedar shake roof, recessed front gable dormer, river-stone chimney on the East wall, arched wooden footbridge over a reflecting brook, 6 m outdoor Christmas tree on the West, snowman & red gift-laden sleigh on the East), each subsequent angle (aerial overview, bridge close-up, rear-east woodshed, and west tree view) was generated using the hero render as visual reference so every window count, dormer position, and landmark stayed locked across 360°.
2. **4 Consistent 1:1 Interior Views Constrained to the Real Cabin Shell:** After measuring the exact interior dimensions of our modeled exterior (`8.10 m` wide × `5.30 m` deep, wide-plank floor at `Z = 0.62 m`, eave at `Z = 3.10 m`, cathedral ridge at `Z = 5.88 m`), we prompted Nano Banana 3 with an explicit architectural blueprint locking every interior window, door, East river-stone fireplace, and Front-Center Dormer alcove to its real exterior coordinate.

| Exterior Concept (Nano Banana 3) | Final 3D Model (Blender 5.2 LTS) |
| :---: | :---: |
| ![Nano Banana 3 Exterior Concept](./images/01_concept_exterior.jpg) | ![Final Blender 5.2 Exterior](./images/02_blender_exterior.jpg) |

---

## 🧱 Stage 2 — Procedural 3D Modeling & Critic ↔ Modeler Loop (Blender 5.2 LTS)

Rather than hand-sculpting a one-off static mesh, the entire world was built via **modular Python `bmesh` scripts** connected live to **Blender 5.2 LTS (`BLENDER_EEVEE`)** through MCP:

- **Iterative Critic ↔ Modeler Refinement:** Across multiple automated visual-critique loops, a dedicated critic agent compared rendered Blender camera angles side-by-side against the Nano Banana reference sheets—scoring proportions, lighting contrast, snow cover, rooflines, and props—and feeding concrete geometry & shader fixes back to the modeler.
- **Botanical Spruce Foliage Overhaul:** Replaced primitive cone trees with custom **1024×1024 RGBA procedural Norway spruce needle-frond sprites** (`DITHERED` alpha-cutout) mapped onto curved, V-troughed 3D frond sprays layered radially around tapered trunks, crowned with sculpted snow pillows and warm micro-lights.
- **True Two-Way 1:1 Interior Shell:** Removed opaque interior cores and fake glowing window boxes, cutting real framed openings for all 8 windows, two-sided Front Green & Rear Z-braced doors, and the vaulted **Front-Center Dormer** so snowy winter spruce trees are visible from inside and the real 3D table lamp & indoor Christmas tree glow out through the windows from outside.

| Nano Banana 3 Interior Concept | Final 1:1 Blender 5.2 Interior |
| :---: | :---: |
| ![Nano Banana Hearth Concept](./images/03_concept_interior_hearth.jpg) | ![Final Blender Hearth Interior](./images/04_blender_interior_hearth.jpg) |
| ![Nano Banana West Dining & Loft Concept](./images/05_concept_interior_west.jpg) | ![Final Blender West Dining & Loft](./images/06_blender_interior_west.jpg) |

---

## 🎬 Stage 3 — Animated Walkthrough Showcase

To bring the cabin to life before exporting to real-time WebGL, we rigged live animations directly inside Blender—a **hinged Front Green Door & holly wreath** (`Front_Door_Hinge`), **vertically tiled outdoor snowfall** (culled strictly outside the cabin volume), **billowing chimney woodsmoke**, and **flickering hearth flames & dancing firelight**—and rendered a 24 fps HD continuous exterior-to-interior walk-in video:

![Animated Christmas Cabin Showcase Storyboard](./images/07_video_storyboard.jpg)

---

## 🥽 Stage 4 — Turning the Blender Scene into Quest 3 WebXR & Mobile AR

Raw Blender scenes (`~964,000` polygons, `628` objects, and procedural shader nodes) can't run smoothly at 72/90 Hz stereo on a standalone headset or load quickly in mobile AR. We built a dedicated automated export pipeline (`generate_webxr_textures.py` + `08_export_webxr_glb.py`) to bridge Blender → WebXR/AR:

1. **Procedural-to-PBR Texture Baking:** Generated **15 tileable 512×512 PBR JPEG textures** (honey-cedar logs, wide-plank floorboards, cathedral ceiling planks, multi-tone river stone, cedar roof shakes, buffalo plaid, tartan tweed, bordered burgundy/forest cabin rug, cognac leather, snow, and brook water) and preserved our **2 RGBA alpha-masked spruce frond PNGs** (`alphaMode: "MASK"`).
2. **Quest 3 Draw-Call & Geometry Optimization:**
   - Trimmed the snow clearing to a scenic `19.5 m` winter diorama (great for tabletop AR, seamlessly extended in Three.js VR with a twilight sky dome, twinkling stars, crescent moon, alpine horizon ring, and fog).
   - Decimated high-density stone/snow meshes and merged `628` static objects by material down to **`71` draw calls**.
   - Preserved **`Front_Door_Hinge`**, **`Fireplace_Flames`**, and **`Chimney_Woodsmoke`** as named interactive/animated nodes.
   - Compressed with **Draco** to a single **`4.36 MB` `.glb`** file that loads in ~1 second on Quest 3 and mobile networks.
3. **Adaptive Zero-Build Web App (`Three.js 0.170.0` + `@google/model-viewer 4.0.0`):**
   - **Meta Quest 3 / WebXR Headsets:** Detects `navigator.xr.isSessionSupported('immersive-vr')`, enables Quest 3 fixed foveated rendering (`setFoveation(0.5)`), and runs full 1:1 locomotion with automatic height-following over the arched bridge, porch steps, cabin floor, and sleeping loft.
   - **Phones (iOS & Android):** Automatically switches to **`<model-viewer>`** with native **iOS AR Quick Look** and **Android Scene Viewer / WebXR AR**, plus one-tap **Tabletop AR (Pinch Scale)** vs. **Full 1:1 Size (Fixed)** toggles.

![Mobile AR <model-viewer> Verified Preview](./images/08_webxr_ar_model_viewer.jpg)

---

## 🎮 Controls Guide

| Platform | Controls |
| :--- | :--- |
| **🥽 Meta Quest 3 (WebXR)** | **Left Stick:** Smooth 1:1 walking (auto-climbs bridge & porch steps) • **Right Stick:** 30° comfort snap-turn • **Right Trigger (hold & release):** Golden parabolic teleport arc (including up to the Sleeping Loft!) • **Approach Front Door / Left Trigger:** Open or close the green front door • **Left X / Y Button:** Quick-jump between Yard, Hearth & Loft |
| **📱 iPhone / Android Phone** | Opens in **`<model-viewer>` AR** automatically • Tap **View Cabin in Your Space (AR)** • Toggle **Tabletop AR** vs **Full 1:1 Size** • Or tap **3D & Quest 3 VR** in the top bar to walk around on screen |
| **💻 Desktop Browser** | **Click + Drag:** Look 360° • **WASD / Arrow Keys (`Shift` = faster):** Walk across yard, bridge, porch & inside cabin • **E Key / Door Button:** Open/close green front door • **Bottom Chips:** Jump directly to Yard, Porch, Hearth, Kitchen, or Loft • **URL Flags:** `?mode=ar` or `?mode=vr` |

---

## 📁 Site Files

```text
index.html                  # Adaptive UI shell (Quest 3 WebXR + Mobile <model-viewer> AR)
styles.css                  # Frosted alpine twilight HUD styling
app.js                      # Device detection, Quest 3 locomotion/teleport, animations & sky
assets/christmas_cabin.glb  # Optimized 4.36 MB Draco-compressed PBR scene
images/                     # Concept art, Blender 3D renders, storyboard & AR previews
```

### Run Locally
```bash
python3 -m http.server 8080
```
Then open `http://localhost:8080` *(WebXR on Quest 3 and AR on phones require HTTPS, such as GitHub Pages)*.
