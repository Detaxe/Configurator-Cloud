# 3D engine

`packages/three-engine` renders a `VisualScene`. It does not decide which components are included, which material a rule selects, or what the product costs.

`ConfiguratorViewport` mounts a React Three Fiber canvas with hemisphere, ambient, and two directional lights, a ground disc, and orbit controls. The camera is reset only when the numeric camera fields change, so a material change does not restart the orbit.

Each visible node is a group with the scene transform. A procedural node uses a rounded or simple mesh for the sofa parts and the generic box. The sofa meshes use `SOFA_METRICS` from the schema package, the same sizes the document declares as `span-x` and `span-z`, so a standard layout meets on a shared face. `RoundedBox` from drei bevels its width and height inward by the corner radius, so the procedural parts pass a size expanded by twice that radius. The visible box then matches the span. Leg variants are `tapered`, `metal`, and `plinth`. A corner footprint uses the same names with an `-l` suffix. Backrest variants are `low`, `standard`, and `high`. A GLB node clones the loaded scene, applies the resolved material, and disposes materials it created. A mesh error boundary reports a load failure without tearing down the rest of the canvas. On unmount, cached GLTFs for the scene URLs are cleared.

`onSelectNode` reports a click on a visible node. The viewport does not decide what that selection means. A selected node is drawn with an accent emissive so the click is visible.

Texture maps are loaded with `SRGBColorSpace` and disposed when the URL changes. The application passes `resolveAssetUrl`. The editor resolves private assets to blob URLs. The public runtime passes `/api/public/assets/:id/content`.

Rotation in a transform is radians. The procedural sofa is a stand-in until a manufacturer uploads a GLB. Replacing a component mesh with a GLB does not change the configuration or pricing engines.

The canvas is the large center region of the editor and of the public configurator. Business controls stay outside it.
