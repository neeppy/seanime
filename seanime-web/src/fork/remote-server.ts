// Fork-only. Seanime Denshi can use a remote Seanime server (e.g. the NAS)
// instead of its own built-in one. Denshi picks the server at startup and its
// preload exposes the address as `window.__forkRemoteServer__` (see
// seanime-denshi/src/main/fork/remote-server.ts). Everywhere else this is a
// no-op: plain browsers and Denshi in offline mode keep upstream's behaviour.
//
// Wired into upstream code by `// fork:` hooks, listed in fork/README.md.

import type { Player_PlaybackInfo } from "@/api/generated/types"
import { __isElectronDesktop__ } from "@/types/constants"

declare global {
    interface Window {
        __forkRemoteServer__?: { url: string | null }
    }
}

/** The remote server's base URL (no trailing slash) when Denshi uses one, otherwise null. */
export function forkGetRemoteServerUrl(): string | null {
    if (typeof window === "undefined") return null
    const url = window.__forkRemoteServer__?.url
    return typeof url === "string" && url.length > 0 ? url : null
}

/** True in Denshi when it uses a remote server rather than its own built-in one. */
export function forkDenshiOnRemoteServer(): boolean {
    return __isElectronDesktop__ && forkGetRemoteServerUrl() !== null
}

/**
 * Filter for the main sidebar. On a remote server Denshi hides "Offline" (/sync):
 * that page manages the server's own offline mode, which on the NAS would act on
 * the NAS for every client. Denshi's offline viewing gets its own page later.
 */
export function forkKeepSidebarItem(item: { href?: string } | null | undefined | false): boolean {
    if (!item) return true
    return !(forkDenshiOnRemoteServer() && item.href === "/sync")
}

/**
 * Whether Denshi should mount its embedded mpv player next to the VideoCore one.
 * A shared server keeps its server-wide player on VideoCore for browsers, and the
 * fork's server sends Denshi clients to mpv instead (internal/directstream/
 * fork_client_target.go). Mounting both keeps older servers working too: each
 * player stays hidden until the server addresses it.
 */
export function forkMountMpvCoreToo(serverUsesMpvCore: boolean): boolean {
    return !serverUsesMpvCore && forkDenshiOnRemoteServer()
}

/**
 * Whether the events websocket should use wss. Upstream derives it from the
 * page's own protocol, which is Denshi's app:// scheme, not the server's.
 */
export function forkUseSecureWebsocket(pageIsHttps: boolean): boolean {
    const remote = forkGetRemoteServerUrl()
    return remote ? remote.startsWith("https://") : pageIsHttps
}

/**
 * The source Denshi's embedded mpv should load. For library files the server
 * sends a path on its own disk, which only works when the server runs on this
 * computer. With a remote server, use the HTTP stream it also sends.
 */
export function forkMpvPlaybackSource(info: Pick<Player_PlaybackInfo, "playbackUri" | "streamUrl">): string | undefined {
    const uri = info.playbackUri
    if (!forkGetRemoteServerUrl() || !info.streamUrl) return uri
    if (uri && (uri.includes("{{SERVER_URL}}") || /^[a-z][a-z0-9+.-]*:\/\//i.test(uri))) return uri
    return info.streamUrl
}
