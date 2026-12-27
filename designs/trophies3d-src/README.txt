models.js holds the eight trophies, viewer.js turns them. ../trophies3d.js is built from both together with Three.js (MIT licence, threejs.org).
To rebuild, in an empty folder: npm i three@0.188.0 esbuild
Then: npx esbuild <this folder>/viewer.js --bundle --minify --format=iife --outfile=<designs>/trophies3d.js   (with NODE_PATH set to that folder's node_modules)
