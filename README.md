# Atelier — Virtual Supercar Showroom

An interactive 3D showroom for three hypercars — the Ferrari Enzo, McLaren P1 and Porsche 918 Spyder — built with
React and three.js. Orbit around each car, open its doors, engine cover and active aero, tap the hotspots for details,
or climb inside for the driver's view. It works with a mouse or touch, on desktops and phones.

**Live demo:** https://scary09.github.io/supercar-showroom/

![The Ferrari Enzo in the showroom, with the view bar and vehicle controls](docs/screenshots/showroom-wide.jpg)

<p>
  <img src="docs/screenshots/landing-mobile.jpg" alt="The landing page on a phone" width="240" />
  <img src="docs/screenshots/showroom-mobile.jpg" alt="The showroom on a phone" width="240" />
  <img src="docs/screenshots/interior-mobile.jpg" alt="The McLaren P1 cockpit on a phone" width="240" />
</p>

## Features

- **Three detailed cars**, each with its own camera framing, ride height and driver's eye point.
- **Camera views:** Hero, Profile, Rear and Interior, with smooth camera flights between them. In the free view you
  can orbit and zoom, and the camera is kept from passing through the bodywork.
- **Moving parts:** doors, engine cover and active aero animate open and closed. The doors open by themselves when you
  enter the interior.
- **Hotspots** pinned to the car. Selecting one flies the camera to it and opens the related part.
- **Studio lighting:** a softbox environment for reflections, a blurred mirror floor, contact shadows and a night sky.
- **Five colour themes** (Violet, Cyan, Emerald, Champagne, Crimson) that tint the studio lights and interface.
- **Graphics presets:** Quality, Balanced and Performance. Phones start on Balanced and computers on Quality, and the
  choice is remembered.
- **Responsive layout** for desktop, phones in portrait and phones turned sideways.

## Getting started

You need [Node.js](https://nodejs.org/) 20 or newer.

```bash
npm ci          # install the exact dependency versions from package-lock.json
npm run dev     # start the dev server at http://localhost:5173
```

| Command                | What it does                                     |
| ---------------------- | ------------------------------------------------ |
| `npm run dev`          | Dev server with hot reload                       |
| `npm run build`        | Production build into `dist/`                    |
| `npm run preview`      | Serve the production build locally               |
| `npm run lint`         | Check the code with ESLint                       |
| `npm run format`       | Format every file with Prettier                  |
| `npm run format:check` | Check formatting without changing files (for CI) |

The car models are stored with [Git LFS](https://git-lfs.com/). Install it before cloning, or run `git lfs pull`
afterwards, otherwise the `.gltf`, `.bin` and texture files will be small pointer files and the cars won't load.

## Tech stack

- [React 18](https://react.dev/) for the interface
- [three.js](https://threejs.org/) for the 3D scene (glTF loading, orbit controls, reflections, shadows)
- [Vite 5](https://vitejs.dev/) for the dev server and build
- [Tailwind CSS 3](https://tailwindcss.com/) for styling
- ESLint and Prettier for code quality; GitHub Actions for checks and deployment to GitHub Pages

## Project structure

```text
public/
  data/cars.json           Car specs, hotspots, model paths and model credits
  models/<car-id>/         glTF models, textures and each model's licence
src/
  App.jsx                  App state: selected car, view, theme, open parts, UI visibility
  themes.js                The five colour themes
  index.css                Tailwind layers, glass panels and UI animations
  components/
    CanvasScene.jsx        Creates the three.js scene, loads models, runs the render loop
    LandingMenu.jsx        The opening page with the three "volumes"
    Loader.jsx             Loading screen with download progress
    ViewControls.jsx       Hero / Profile / Rear / Interior bar
    VehicleControls.jsx    Doors / Engine bay / Active aero toggles
    SettingsMenu.jsx       Theme, graphics preset, orbit mode and model credit
    CarDrawer.jsx          Model picker
    HotspotOverlay.jsx     Hotspot pins and their info cards
    ThemePicker.jsx        Theme swatches
    CursorTrail.jsx        Pointer trail effect
  utils/
    cameraFraming.js       Camera presets, per-car settings, lens and framing for each screen shape
    cameraRig.js           Smooth camera flights between views
    cameraCollision.js     Keeps the orbit camera outside the car body
    interiorLook.js        Drag-to-look inside the cabin (mouse and touch)
    renderQuality.js       Light levels and the Quality / Balanced / Performance presets
    studioLights.js        The studio light rig
    studioEnvironment.js   The softbox room the car reflects
    showroomSky.js         The night-sky shader
    showroomFloor.js       Blurred mirror floor, light pool and contact shadow
    modelDownload.js       Model download with progress and stall detection
    modelRigging.js        Model clean-up, ground alignment and paint finishes
    movableParts.js        Which meshes make up each opening part, and how they move
    useSlidingIndicator.js Sliding highlight for segmented controls
```

## How it works

1. **Data.** `public/data/cars.json` describes each car: specs, the path to its glTF model, the model credit, and
   hotspots with their 3D positions and the part each one opens.
2. **Scene setup.** `CanvasScene` builds the renderer, sky, studio lights, environment map and floor once, and keeps
   them for the life of the page. Changing the theme or graphics preset updates them in place.
3. **Loading a car.** `modelDownload` fetches the model with progress reporting. `modelRigging` scales it to a common
   length (4.4 units, nose towards +z), sets it on the floor and applies paint finishes. `movableParts` finds the
   doors, covers and wings and sets up their hinges. `cameraCollision` builds a height map of the body so the camera
   can't enter it.
4. **Camera.** Every view is a target pose. `cameraRig` eases the camera towards it each frame. `cameraFraming`
   widens the lens and pulls the camera back on narrow screens so the whole car stays in frame. In the interior, the
   camera sits at the driver's eye point and `interiorLook` turns it as you drag.
5. **Interface.** React components sit over the canvas. They talk to the scene only through props: the selected car,
   view, hotspot, open parts, theme and graphics preset.

## Deployment

Every push to `main` runs `.github/workflows/deploy.yml`. It lints, checks formatting and builds the site, then
publishes `dist/` to GitHub Pages. Pull requests run the same checks without deploying.

## Credits

The 3D models come from the [vecarz.com](https://sketchfab.com/heynic) collection on Sketchfab. They are used under
Creative Commons licences and modified for this showroom (scaled, re-grounded, repainted, and with opening parts rigged):

- [Ferrari Enzo 2002](https://sketchfab.com/3d-models/ferrari-enzo-2002-wwwvecarzcom-c385d507a5d6480683a8d3cb424fc878)
  by Nic, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Modified versions of this model must be
  shared under the same licence.
- [McLaren P1](https://sketchfab.com/3d-models/mclaren-p1-wwwvecarzcom-adae2edc721e4ce7b31c1d06a581e30a) by vecarz,
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- [Porsche 918 Spyder 2015](https://sketchfab.com/3d-models/porsche-918-spyder-2015-wwwvecarzcom-9fb9a088d0704a06ba69a8a6de100f10)
  by vecarz, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

Each model's original licence file is kept next to it in `public/models/`.

## License

The source code is released under the [MIT License](LICENSE). The 3D models are not covered by it: they keep their own
Creative Commons licences, listed above.
