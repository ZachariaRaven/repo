#!/bin/sh
# Build ../toy-car-derby-pc.html and ../toy-car-derby-phone.html (each is one file, no network necessary).
# Use: npm i three@0.180.0 esbuild binaryen @fontsource/dela-gothic-one @fontsource/courier-prime @fontsource/archivo-narrow in any folder,
# then: NODE_DIR=<that folder> sh build.sh   (clang with wasm32 is also necessary)
set -e
cd "$(dirname "$0")"; : "${NODE_DIR:?Set NODE_DIR to the folder that has node_modules}"
T=$(mktemp -d); clang --target=wasm32 -O3 -ffast-math -nostdlib -Wl,--no-entry -Wl,--export-dynamic -fvisibility=hidden -Wl,-z,stack-size=65536 -o "$T/derby.wasm" physics.c
"$NODE_DIR/node_modules/.bin/wasm2js" -O2 -ocimfs 0 -fimfs 0 "$T/derby.wasm" -o "$T/derby.mjs"
C="ACESFilmicToneMapping, AdditiveBlending, BackSide, Box3, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DataTexture, DirectionalLight, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, FloatType, Fog, Group, HemisphereLight, IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshDepthMaterial, MeshLambertMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NormalBlending, Object3D, PCFSoftShadowMap, PMREMGenerator, PerspectiveCamera, PlaneGeometry, PointLight, Points, Quaternion, RGBADepthPacking, RGBAFormat, RepeatWrapping, SRGBColorSpace, Scene, ShaderMaterial, Sphere, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, TubeGeometry, CatmullRomCurve3, LatheGeometry, Vector2, Vector3, WebGLRenderer"
echo "export { $C } from 'three';" > "$NODE_DIR/derby-phone.js"
{ echo "export { $C, HalfFloatType, WebGLRenderTarget } from 'three';"; for p in EffectComposer RenderPass UnrealBloomPass OutputPass; do echo "export { $p } from 'three/examples/jsm/postprocessing/$p.js';"; done; } > "$NODE_DIR/derby-pc.js"
for v in pc phone; do (cd "$NODE_DIR" && npx esbuild derby-$v.js --bundle --minify --format=iife --global-name=THREE --legal-comments=inline --outfile="$T/three-$v.js" --log-level=warning) & done; (cd "$T" && "$NODE_DIR/node_modules/.bin/esbuild" derby.mjs --minify --format=iife --global-name=DERBY_MOD --outfile="$T/derby.js" --log-level=warning); wait
python3 - "$T" "$NODE_DIR" <<'PY'
import sys,base64,re
r=lambda p:open(p,encoding='utf-8').read(); T,N=sys.argv[1:3]; L='../toy-car-lab/'
b=lambda p:base64.b64encode(open(p,'rb').read()).decode()
tag=lambda s:'<script>\n'+s.replace('</script','<\\/script')+'\n</script>'
F=''.join("@font-face{font-family:'%s';font-weight:%d;src:url(data:font/woff2;base64,%s) format('woff2')}\n"%(n,w,b(N+'/node_modules/@fontsource/%s/files/%s-latin-%d-normal.woff2'%(d,d,w))) for n,d,w in [('Dela Gothic One','dela-gothic-one',400),('Courier Prime','courier-prime',700),('Archivo Narrow','archivo-narrow',500),('Archivo Narrow','archivo-narrow',700)])
js=r(T+'/derby.js'); goose=r('goose.svg').strip()
desc='A 3D demolition derby with five soft-body cars that dent, lose parts and burn. The last car that still works wins. Presses, a wrecking ball, a steel weight, fire, a pit and fuel barrels are in the arena. The game is an insurance form that you sign. Goose Mutual insures you and regrets it. Also: car crash game, last car standing, physics destruction. '
for v,title,extra,cls in [('pc','Total Loss for PC','For a computer: keyboard or gamepad.',''),('phone','Total Loss for phone','For a phone: touch controls.','phone')]:
    parts=['/* three.js r180, MIT licence, https://threejs.org */\n'+r(T+'/three-%s.js'%v),r(L+'engine.js'),r(L+'skin.js'),'/* physics.c, compiled, and the same code as JavaScript for browsers that block WebAssembly */\nwindow.DERBY_PHONE=%s;window.DERBY_WASM="%s";'%('true' if v=='phone' else 'false',b(T+'/derby.wasm')),'window.DERBY_JS=function(){'+js+'\nreturn DERBY_MOD;};',r('world.js'),r('match.js'),r('words.js'),r('scene.js'),r('game.js')]
    h=r('game.html').replace('<!--TITLE-->',title).replace('<!--DESC-->',desc+extra).replace('<!--FONTS-->',F+'/* Fonts: SIL Open Font License 1.1 */').replace('<!--CLASS-->',cls).replace('<!--GOOSE-->',goose).replace('<!--SCRIPTS-->','\n'.join(map(tag,parts)))
    open('../toy-car-derby-%s.html'%v,'w',encoding='utf-8').write(h)
PY
rm -r "$T"; ls -l ../toy-car-derby-*.html
