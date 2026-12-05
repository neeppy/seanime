// Fork-only. Bridge for the Connect window (src/fork/connect.html).
const { contextBridge, ipcRenderer } = require("electron")

contextBridge.exposeInMainWorld("forkConnect", {
    test: (url) => ipcRenderer.invoke("fork:connect:test", url),
    useRemote: (url) => ipcRenderer.invoke("fork:connect:use-remote", url),
    useLocal: () => ipcRenderer.invoke("fork:connect:use-local"),
})
