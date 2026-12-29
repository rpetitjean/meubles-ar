# Meubles · AR furniture viewer

[Open Solitaire on GitHub Pages](https://rpetitjean.github.io/meubles-ar/?code=solitaire) on your phone and tap **View in AR**. GitHub Pages publishes updates from the root of `main`.

Run `node server.mjs` in this folder and open [the local viewer](http://127.0.0.1:5173/). No install or build step is needed. Stop the server with Ctrl+C.

Solitaire appears by default. Type `solitaire` and press Enter or the arrow to load it again. Drag vertically to move from above to underneath, pinch or scroll to zoom, and use the thumbnails for perspective, front, top and bottom views.

Enter `plan` or [open the frame directly](https://rpetitjean.github.io/meubles-ar/?code=plan) to view the metal structure. Use the eye beside its dimensions to toggle the measurement lines. The two diameters and overall height are calculated from the GLB and rounded to the nearest millimeter. The height line disappears when viewed straight down or up. At high zoom, annotations outside the available space are hidden.

For [Solitaire Extension](https://rpetitjean.github.io/meubles-ar/?code=solitaireExtension), enter the case-sensitive password directly in the model field. You can also enter `solitaireExtension` to see the password prompt. Share the password separately. Links and QR codes carry only the model identifier.

The browser decrypts the extension files locally. The public files can be downloaded, so use a strong password for confidential models. To replace the assets or change the password, run `node tools/protect.mjs private/SolitaireExtension.glb private/SolitaireExtension.usdz` with valid, matching exports and enter the password at the prompt. Commit only the two resulting `.enc` files. The original Blender export had an empty texture slot for the mahogany normal map. The published copy uses the matching wood-smooth-10x normal texture from the Blender material.

## View in AR

- **Android** — Open the viewer on an AR-capable phone with Chrome. Choose **View in AR**, grant camera and AR access, then move the phone slowly and aim the ring at a clear floor. Tap **Place here** or the screen. Choose **Reposition** to move the table. On devices without a DOM overlay, tap to place and use the system Back control to exit.
- **iPhone and iPad** — Open the viewer in Safari and choose **View in AR**. [Apple Quick Look](https://developer.apple.com/augmented-reality/quick-look/) opens the included USDZ. The native viewer controls lighting and placement.
- **Desktop** — On a hosted HTTPS page, **View in AR** shows a QR code pointing to the selected model. The local preview offers the USDZ file for transfer to an Apple device.

For phone access, publish the static files at the repository root and the `vendor/` folder to an HTTPS host. Keep the directory structure and serve `.glb` as `model/gltf-binary` and `.usdz` as `model/vnd.usdz+zip`. The viewer loads all libraries and assets from the same host.

To test Android without hosting, use [Chrome USB port forwarding](https://developer.chrome.com/docs/devtools/remote-debugging/local-server) to forward port 5173 on the phone to `127.0.0.1:5173` on this computer. Open `http://localhost:5173/` on the phone. For an existing trusted local HTTPS setup, the Node server also accepts `HOST`, `PORT`, `TLS_CERT` and `TLS_KEY` environment variables. Keep certificate and key files outside the public directory.

## Models and reflections

The supplied GLB stays unchanged. Dimensions are measured from the geometry in meters and rounded to centimeters. The viewer centers the model on the floor and keeps its original scale. Solitaire's glass pane has an opaque default in the export, so the viewer gives it a transparent reflective material. The USDZ was generated separately from this model with the Three.js USDZ exporter.

The preview uses a local studio environment, soft contact shadows and direct lighting. During WebXR placement, a light probe supplies the room's lighting and reflection cube when available. The studio map remains in use if the device provides no reflection data. Floor detection uses [WebXR hit testing](https://developer.mozilla.org/en-US/docs/Web/API/XRSession/requestHitTestSource). Any detected horizontal surface can accept the table, so aim at the floor.

For another product, place its meter-scale GLB and optional USDZ beside the current files, then add a lowercase key to the `catalog` map in `viewer.js`. For example, an entry could be `['stool', { code: 'stool', name: 'Stool', category: 'Seating', file: 'Stool.glb', quickLook: 'Stool.usdz', round: true }]`. Leave out `round` for width, depth and height measurements. Rebuild the deployment archive after changing files.

The viewer uses A-Frame 1.8.0, Roboto and QR Code Generator 2.0.4. Licenses are in `vendor`.
