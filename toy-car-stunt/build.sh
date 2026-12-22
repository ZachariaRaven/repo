#!/bin/sh
# Build ../toy-car-stunt-game.html (one file, no network necessary).
# Use: npm i three@0.180.0 esbuild in any folder, then: NODE_DIR=<that folder> sh build.sh   (clang with wasm32 is also necessary)
set -e
cd "$(dirname "$0")"; : "${NODE_DIR:?Set NODE_DIR to the folder that has node_modules}"
T=$(mktemp -d); clang --target=wasm32 -O3 -ffast-math -nostdlib -Wl,--no-entry -Wl,--import-memory -Wl,-z,stack-size=4096 -o "$T/springs.wasm" springs.c
sed -n "/^export/p" ../toy-car-lab/build.sh | sed 's/InstancedMesh, //; s/ BoxGeometry,/ BoxGeometry, HemisphereLight, InstancedMesh, Matrix4,/' > "$NODE_DIR/stunt-entry.js"
(cd "$NODE_DIR" && npx esbuild stunt-entry.js --bundle --minify --format=iife --global-name=THREE --legal-comments=inline --outfile="$T/three.js" --log-level=warning)
python3 - "$T" <<'PY'
import sys,base64
r=lambda p:open(p,encoding='utf-8').read(); T=sys.argv[1]
tag=lambda s:'<script>\n'+s.replace('</script','<\\/script')+'\n</script>'
w=base64.b64encode(open(T+'/springs.wasm','rb').read()).decode()
L='../toy-car-lab/'
js='\n'.join(tag(s) for s in ['/* three.js r180, MIT licence, https://threejs.org */\n'+r(T+'/three.js'),r(L+'engine.js'),r(L+'skin.js'),r('turbo.js'),'/* springs.c, compiled */\nwindow.STUNT_WASM="'+w+'";',r('drive.js'),r('game.js')])
open('../toy-car-stunt-game.html','w',encoding='utf-8').write(r('game.html').replace('<!--SCRIPTS-->',js))
PY
rm -r "$T"; ls -l ../toy-car-stunt-game.html
