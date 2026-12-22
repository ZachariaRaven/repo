#!/bin/sh
# Build ../toy-car-test-lab.html (one file, no network necessary).
# Use: npm i three@0.180.0 esbuild in any folder, then: NODE_DIR=<that folder> sh build.sh
set -e
cd "$(dirname "$0")"; : "${NODE_DIR:?Set NODE_DIR to the folder that has node_modules}"
T=$(mktemp -d); cat > "$NODE_DIR/three-entry.js" <<'JS'
export { WebGLRenderer, Scene, Color, PMREMGenerator, PerspectiveCamera, DirectionalLight, CanvasTexture, Mesh, Group, PlaneGeometry, BoxGeometry, SphereGeometry, CylinderGeometry, MeshBasicMaterial, MeshStandardMaterial, MeshPhysicalMaterial, ShadowMaterial, LineSegments, LineBasicMaterial, BufferGeometry, BufferAttribute, Vector2, Vector3, Box3, Sphere, Plane, Raycaster, Fog, PCFSoftShadowMap, NeutralToneMapping, SRGBColorSpace, RepeatWrapping, DoubleSide, DynamicDrawUsage } from 'three';
export { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
export { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
JS
(cd "$NODE_DIR" && npx esbuild three-entry.js --bundle --minify --format=iife --global-name=THREE --legal-comments=inline --outfile="$T/three.js" --log-level=warning)
python3 - "$T/three.js" <<'PY'
import sys
r=lambda p:open(p,encoding='utf-8').read()
tag=lambda s:'<script>\n'+s.replace('</script','<\\/script')+'\n</script>'
js='\n'.join(tag(s) for s in ['/* three.js r180, MIT licence, https://threejs.org */\n'+r(sys.argv[1]),r('engine.js'),r('skin.js'),r('main.js')])
open('../toy-car-test-lab.html','w',encoding='utf-8').write(r('page.html').replace('<!--SCRIPTS-->',js))
PY
rm -r "$T"; ls -l ../toy-car-test-lab.html
