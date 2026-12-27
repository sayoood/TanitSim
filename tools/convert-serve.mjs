// Starts the camera converter alone:   node tools/convert-serve.mjs [port]      then open http://127.0.0.1:4180/camera.html
// Needed until server.mjs knows the page (docs/coordination/camera-converter.md). Only this computer can reach it.
import {serveLab} from './convert-lab.mjs'
const port=+(process.argv[2]??4180);await serveLab(port);console.log(`http://127.0.0.1:${port}/camera.html`)
