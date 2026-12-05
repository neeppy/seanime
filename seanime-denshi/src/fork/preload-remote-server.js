// Fork-only. Tells the UI which remote Seanime server to use, if any.
// Read synchronously because the UI computes its server address on first use.
// Imported by src/preload.mjs (a `// fork:` hook). See src/main/fork/remote-server.ts.
const { contextBridge, ipcRenderer } = require("electron")

let remoteServerUrl = null
try {
    remoteServerUrl = ipcRenderer.sendSync("fork:remote-server:get-sync") || null
}
catch {
    remoteServerUrl = null
}

contextBridge.exposeInMainWorld("__forkRemoteServer__", { url: remoteServerUrl })
