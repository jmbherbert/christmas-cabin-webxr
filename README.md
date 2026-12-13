# 🎄 Christmas Log Cabin — Quest 3 WebXR & Mobile AR Experience

An interactive, full-scale **1:1 winter log cabin**—complete with a snowy alpine yard, arched wooden footbridge, twinkling spruce trees, snowman, gift-laden sleigh, and a fully modeled walk-in interior with a roaring river-stone fireplace, indoor Christmas tree, rustic dining nook, kitchenette, and timber sleeping loft.

**Live Demo (GitHub Pages):** `https://jmbherbert.github.io/christmas-cabin-webxr/`

---

## ✨ How the Experience Works

The web app automatically detects your device and adapts to deliver the best experience on **VR headsets**, **smartphones**, and **desktop browsers**—with a top-bar switcher so you can preview either mode on any device.

### 🥽 Meta Quest 3 (Full-Size 1:1 WebXR)
Open the site in **Meta Quest Browser** and tap **Enter Full-Size VR (Quest 3)**:
- **Smooth Walking (`Left Thumbstick`):** Head-oriented full-scale locomotion (`1:1` meters) with automatic elevation tracking—walk seamlessly across the snow clearing, up and over the **arched wooden footbridge**, up the **4 front porch steps**, and straight inside the cabin.
- **Comfort Snap-Turn (`Right Thumbstick`):** Crisp `30°` snap turning.
- **Parabolic Teleport (`Right Trigger`):** Hold to aim a glowing golden teleport arc and release to jump anywhere across the yard, porch, living room, or up onto the **West Sleeping Loft**.
- **Auto-Opening Front Door (`Approach` or `Left Trigger`):** The green paneled front door (complete with its holly wreath) swings smoothly inward as you approach the porch so you can step straight into the glowing great room.
- **Quick-Jump (`Left X / Y Button`):** Instantly cycle between the **Snowy Yard**, **Cozy Hearth**, and **Sleeping Loft**.
- **Quest 3 Tuning:** Fixed foveated rendering (`setFoveation(0.5)`), ACES Filmic tone mapping, lightweight practical lighting, live flickering hearth firelight, billowing chimney smoke, and GPU-driven outdoor snowfall that never falls indoors.

### 📱 iPhone & Android Phones (`<model-viewer>` AR)
Opening the same URL on a mobile phone automatically switches to Google's **`<model-viewer>`**:
- Tap **View Cabin in Your Space (AR)** to launch native **iOS AR Quick Look** or **Android Scene Viewer / WebXR AR**.
- Switch between **Tabletop AR (Pinch Scale)** (inspect the snowy cabin diorama right on your coffee table) and **Full 1:1 Size (Fixed)**.
- Tap **3D & Quest 3 VR** in the top header anytime to walk around inside on screen.

### 💻 Desktop Browser (Interactive 3D Walk-Around)
- **Look Around:** Click and drag anywhere on the scene.
- **Walk:** `W A S D` or Arrow Keys (`Shift` to move faster).
- **Door Toggle:** Press `E` or click **Door: Open / Closed**.
- **Instant Bookmarks:** Jump directly to **❄️ Yard**, **🚪 Porch**, **🔥 Hearth**, **🍽️ Kitchen**, or **🛏️ Loft**.
- **URL Shortcuts:** Append `?mode=ar` to open directly in `<model-viewer>`, or `?mode=vr` for the Three.js 3D/WebXR engine.

---

## 🛠️ How It Was Built

This project went end-to-end from AI-generated multi-angle concept art to a real-time WebXR & AR scene:

1. **Consistent Multi-Angle Concept Art (Nano Banana 3):**
   - Generated 5 consistent exterior views (hero twilight, aerial, bridge close-up, rear-east woodshed, and west tree view) followed by 4 consistent 1:1 interior views constrained to the exact interior shell dimensions (`8.10 m × 5.30 m` floor, `5.88 m` cathedral ridge).
2. **Procedural 3D Modeling & Critic ↔ Modeler Refinement (Blender 5.2 LTS):**
   - Built the entire exterior landscape, log cabin structure, porch props, and walk-in interior via modular Python `bmesh` scripts.
   - Replaced blocky foliage with custom **1024×1024 RGBA botanical Norway spruce needle-frond sprites** mapped onto curved 3D V-troughed branch sprays.
   - Cut real two-way window openings, two-sided paneled/Z-braced doors, and an open vaulted **Front-Center Dormer alcove** so the interior and exterior align 1:1 from both sides.
3. **Quest 3 & Mobile AR Optimization (`4.36 MB` GLB):**
   - Converted procedural Blender shaders into **15 tileable 512×512 PBR JPEG textures** (honey-cedar logs, wide-plank floors, cathedral ceiling boards, river stone masonry, cedar shakes, buffalo plaid, tartan tweed, bordered burgundy cabin rug, cognac leather, snow, and brook water) plus the **2 RGBA alpha-masked spruce frond PNGs**.
   - Decimated high-density stone/terrain meshes, trimmed the snow terrain into a clean `19.5 m` winter clearing, merged `628` static Blender objects into **`71` draw calls**, preserved **`Front_Door_Hinge`**, **`Fireplace_Flames`**, and **`Chimney_Woodsmoke`** as named interactive/animated nodes, and compressed with **Draco** down to **`4.36 MB`**.
4. **Zero-Build Static Web App (GitHub Pages):**
   - Built with pure ES Modules (`Three.js 0.170.0` + `DRACOLoader` + `XRControllerModelFactory`) and `@google/model-viewer 4.0.0`—no bundler or build pipeline required.

---

## 📁 Site Structure

```text
index.html                  # Adaptive UI shell (Three.js WebXR + <model-viewer> AR)
styles.css                  # Frosted alpine twilight glassmorphic HUD
app.js                      # Device detection, Quest 3 locomotion/teleport, animations & environment
assets/christmas_cabin.glb  # Optimized 4.36 MB Draco-compressed PBR scene (exterior + 1:1 interior)
```

---

## 🚀 Run Locally

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` in your browser *(note: WebXR on Quest 3 and AR on phones require HTTPS, such as GitHub Pages)*.
