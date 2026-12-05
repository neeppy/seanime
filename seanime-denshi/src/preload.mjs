import { exposeMpvPrismPreload } from "@mpv-prism/electron/preload"
import "./preload.js"
import "./fork/preload-remote-server.js" // fork: remote server address for the UI

exposeMpvPrismPreload()
