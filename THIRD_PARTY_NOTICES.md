# TERCIS CAD — third-party notices

This delivery uses the following unmodified open-source packages. Copyright and license texts are preserved in `docs/licenses/` and must accompany distributions of the CAD bundle.

| Package | Version | License | Use | License text |
| --- | --- | --- | --- | --- |
| [Babylon.js core](https://github.com/BabylonJS/Babylon.js) | 8.0.0 | Apache-2.0 | WebGL rendering, PBR, cameras, picking, native pointer drag, instanced geometry, selection | [License](docs/licenses/babylonjs-Apache-2.0.md), [upstream NOTICE](docs/licenses/babylonjs-NOTICE.md) |
| [RBush](https://github.com/mourner/rbush) | 4.0.1 | MIT | Mounting-surface spatial queries | [License](docs/licenses/rbush-MIT.txt) |
| [quickselect](https://github.com/mourner/quickselect) | 3.0.0 | ISC | Transitive RBush dependency | [License](docs/licenses/quickselect-ISC.txt) |
| [Zustand](https://github.com/pmndrs/zustand) | 5.1.0 | MIT | Per-workspace document/history store | [License](docs/licenses/zustand-MIT.txt) |
| [Three.js](https://github.com/mrdoob/three.js) | 0.170.0 | MIT | Existing lazy GLB/STEP conversion bridge | [License](docs/licenses/three-MIT.txt) |
| [occt-import-js](https://github.com/kovacsv/occt-import-js) | 0.0.23 | LGPL-2.1 | Existing local STEP WASM worker | [License](docs/licenses/occt-import-js-LGPL-2.1.md) |

Babylon.js copyright: The Babylon.js team. RBush/quickselect: Volodymyr/Vladimir Agafonkin. Zustand: Paul Henschel and contributors. See the unabridged files for the exact statements and conditions.

The upstream Babylon NOTICE also describes optional codecs and toolchains. This workspace does not fetch or enable external Draco, Basis, glslang or WebGPU toolchains.

Existing React, React DOM, Lucide and application dependencies remain governed by their package licenses. The dependency lockfile records their precise versions and transitive dependencies.

No FreeCAD, QElectroTech, manufacturer CAD model, glTF sample asset or third-party component artwork was copied into this delivery. Cabinet/profile geometry is original implementation; generic product faces reuse existing TERCIS artwork. Research references are documented in `docs/TERCIS-CAD-ENGINE-20261210.md`.

The existing STEP/GLB/glTF/STL/OBJ importer is lazy-loaded from the inspector for local previews and explicitly authorized private project models. The exact upstream wrapper source and rebuild instructions are at [occt-import-js 0.0.23](https://www.npmjs.com/package/occt-import-js/v/0.0.23); the npm lockfile pins the original unmodified package archive and integrity. OpenCascade is an upstream submodule with its own license and exception. The complete matching OCCT source revision, source/relinking delivery, and permitted model redistribution must be reviewed before commercial binary distribution. These notices do not grant rights to any manufacturer's model. No hosted deployment was performed in this delivery.

Development verification used Playwright Python 1.56.0 (Apache-2.0) and an already available PGlite 0.5.17 PostgreSQL WASM installation (Apache-2.0; PostgreSQL components under their own license). Neither is added to the application runtime bundle.
