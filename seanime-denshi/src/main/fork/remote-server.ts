// Fork-only. Lets Denshi use a remote Seanime server (e.g. the NAS) instead of
// starting its own built-in server.
//
// At startup Denshi checks the saved server address. If it answers, the UI talks
// to it directly and the built-in server is never started. If there is no saved
// address, or it doesn't answer, a small Connect window asks for an address or
// lets the user go offline, which starts the built-in server as upstream does.
//
// The choice lives in its own file (userData/fork-remote-server.json), so
// upstream's settings file is untouched. Wired into upstream code by `// fork:`
// hooks, listed in fork/README.md.

import { app, BrowserWindow, ipcMain, net } from "electron"
import fs from "node:fs"
import path from "node:path"
import { log } from "../logging"
import { normalizeServerUrl } from "./server-url"

export type ForkServerMode = "remote" | "local"

type ForkRemoteServerConfig = {
    /** Last remote server address that connected, normalised (no trailing slash). */
    url?: string
    /** What the user picked last time. "local" without a url means: don't ask again. */
    mode?: ForkServerMode
}

type ProbeResult = { ok: true, url: string } | { ok: false, url?: string, error: string }

const CHOOSE_SERVER_ARG = "--fork-choose-server"
const PROBE_TIMEOUT_MS = 5000

let activeRemoteUrl: string | null = null
let ipcRegistered = false

////////////////////////// Config

function getConfigPath(): string {
    return path.join(app.getPath("userData"), "fork-remote-server.json")
}

function loadConfig(): ForkRemoteServerConfig {
    try {
        const configPath = getConfigPath()
        if (fs.existsSync(configPath)) {
            const data = JSON.parse(fs.readFileSync(configPath, "utf-8"))
            return typeof data === "object" && data ? data : {}
        }
    }
    catch (error) {
        log.error("[Fork] Failed to read remote server config:", error)
    }
    return {}
}

function saveConfig(config: ForkRemoteServerConfig): void {
    try {
        fs.writeFileSync(getConfigPath(), JSON.stringify(config, null, 2), "utf-8")
    }
    catch (error) {
        log.error("[Fork] Failed to save remote server config:", error)
    }
}

////////////////////////// Address handling

/** Checks that a Seanime server answers at the address. /api/v1/status is public even with a password. */
async function probeServer(input: string): Promise<ProbeResult> {
    const url = normalizeServerUrl(input)
    if (!url) return { ok: false, error: "That isn't a valid http(s) address." }

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS)
    try {
        const response = await net.fetch(`${url}/api/v1/status`, { signal: controller.signal, cache: "no-store" })
        if (!response.ok) {
            return { ok: false, url, error: `The server answered with HTTP ${response.status}. Is this a Seanime server?` }
        }
        const body = await response.json().catch(() => null)
        if (!body || typeof body !== "object" || !("data" in body)) {
            return { ok: false, url, error: "Something answered, but it doesn't look like a Seanime server." }
        }
        return { ok: true, url }
    }
    catch (error) {
        const reason = controller.signal.aborted ? "it didn't answer in time" : (error instanceof Error ? error.message : String(error))
        return { ok: false, url, error: `Couldn't reach ${url} (${reason}). Check the address and your network or VPN.` }
    }
    finally {
        clearTimeout(timeoutId)
    }
}

////////////////////////// Public API

/** True when the UI talks to a remote server and the built-in server must not start. */
export function forkIsRemoteMode(): boolean {
    return activeRemoteUrl !== null
}

/**
 * Decides where the UI's server is, asking the user when needed. Call before the
 * main window is created. Resolves false when the user closed the Connect window,
 * in which case the app is quitting.
 */
export async function forkResolveServerMode(): Promise<boolean> {
    registerIpc()

    const forceChoice = process.argv.includes(CHOOSE_SERVER_ARG)
    const config = loadConfig()

    // Offline was picked before without ever setting a server: keep upstream's behaviour.
    if (!forceChoice && config.mode === "local" && !config.url) {
        log.info("[Fork] Using the built-in server (no remote server set)")
        return true
    }

    let initialError: string | undefined
    if (!forceChoice && config.url) {
        const probe = await probeServer(config.url)
        if (probe.ok) {
            activeRemoteUrl = probe.url
            saveConfig({ url: probe.url, mode: "remote" })
            log.info(`[Fork] Using remote server ${probe.url}`)
            return true
        }
        // tsconfig.main.json isn't strict, so `probe.ok` doesn't narrow the union
        initialError = (probe as Extract<ProbeResult, { ok: false }>).error
        log.warn(`[Fork] Saved remote server unreachable: ${initialError}`)
    }

    const choice = await showConnectWindow(config.url, initialError)
    if (choice === null) {
        app.quit()
        return false
    }
    if (choice.mode === "remote") {
        activeRemoteUrl = choice.url
        saveConfig({ url: choice.url, mode: "remote" })
        log.info(`[Fork] Using remote server ${choice.url}`)
    } else {
        saveConfig({ ...loadConfig(), mode: "local" })
        log.info("[Fork] Using the built-in server (offline)")
    }
    return true
}

/** Restarts Denshi and shows the Connect window. `exit` is upstream's clean shutdown. */
export function forkChangeServer(exit: () => void): void {
    const args = process.argv.slice(1).filter(arg => arg !== CHOOSE_SERVER_ARG)
    app.relaunch({ args: [...args, CHOOSE_SERVER_ARG] })
    exit()
}

////////////////////////// IPC and Connect window

function registerIpc() {
    if (ipcRegistered) return
    ipcRegistered = true

    // Electron quits when the last window closes and nobody listens for it. The
    // Connect window can be the only window, and upstream registers its own
    // listener only after startup, so keep the app alive until then. Upstream's
    // listener still decides once it exists; closing the Connect window without a
    // choice quits explicitly.
    app.on("window-all-closed", () => {})

    // Read synchronously by the main window's preload, before the UI computes its server address.
    ipcMain.on("fork:remote-server:get-sync", (event) => {
        event.returnValue = activeRemoteUrl
    })
}

type ConnectChoice = { mode: "remote", url: string } | { mode: "local" }

function showConnectWindow(savedUrl: string | undefined, error: string | undefined): Promise<ConnectChoice | null> {
    return new Promise((resolve) => {
        let settled = false

        const win = new BrowserWindow({
            width: 480,
            height: 460,
            resizable: false,
            maximizable: false,
            fullscreenable: false,
            title: "Connect to Seanime",
            backgroundColor: "#111111",
            show: false,
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true,
                sandbox: true,
                preload: path.join(app.getAppPath(), "src/fork/connect-preload.js"),
            },
        })

        const cleanup = () => {
            ipcMain.removeHandler("fork:connect:test")
            ipcMain.removeHandler("fork:connect:use-remote")
            ipcMain.removeHandler("fork:connect:use-local")
        }

        const finish = (choice: ConnectChoice | null) => {
            if (settled) return
            settled = true
            cleanup()
            if (!win.isDestroyed()) win.destroy()
            resolve(choice)
        }

        cleanup() // in case a previous window left handlers behind

        ipcMain.handle("fork:connect:test", async (_, url: string) => probeServer(url))

        ipcMain.handle("fork:connect:use-remote", async (_, url: string) => {
            const probe = await probeServer(url)
            if (probe.ok) finish({ mode: "remote", url: probe.url })
            return probe
        })

        ipcMain.handle("fork:connect:use-local", async () => {
            finish({ mode: "local" })
            return true
        })

        win.on("closed", () => finish(null))
        win.once("ready-to-show", () => win.show())
        win.setMenuBarVisibility(false)

        const query: Record<string, string> = {}
        if (savedUrl) query.url = savedUrl
        if (error) query.error = error
        win.loadFile(path.join(app.getAppPath(), "src/fork/connect.html"), { query })
    })
}
