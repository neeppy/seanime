import { afterEach, describe, expect, it, vi } from "vitest"
import { forkDenshiOnRemoteServer, forkGetRemoteServerUrl, forkKeepSidebarItem, forkMountMpvCoreToo, forkMpvPlaybackSource, forkUseSecureWebsocket } from "./remote-server"

// These tests run as Denshi; the helpers only act there.
vi.mock("@/types/constants", () => ({ __isElectronDesktop__: true }))

function setRemote(url: string | null | undefined) {
    ;(globalThis as any).window = url === undefined ? {} : { __forkRemoteServer__: { url } }
}

afterEach(() => {
    delete (globalThis as any).window
})

describe("forkGetRemoteServerUrl", () => {
    it("is null outside Denshi or without a remote server", () => {
        setRemote(undefined)
        expect(forkGetRemoteServerUrl()).toBeNull()
        setRemote(null)
        expect(forkGetRemoteServerUrl()).toBeNull()
        setRemote("")
        expect(forkGetRemoteServerUrl()).toBeNull()
    })

    it("returns the remote server", () => {
        setRemote("https://anime.example.com")
        expect(forkGetRemoteServerUrl()).toBe("https://anime.example.com")
    })
})

describe("forkUseSecureWebsocket", () => {
    it("follows the page without a remote server", () => {
        setRemote(null)
        expect(forkUseSecureWebsocket(false)).toBe(false)
        expect(forkUseSecureWebsocket(true)).toBe(true)
    })

    it("follows the remote server's scheme", () => {
        setRemote("https://anime.example.com")
        expect(forkUseSecureWebsocket(false)).toBe(true)
        setRemote("http://192.168.1.10:43211")
        expect(forkUseSecureWebsocket(true)).toBe(false)
    })
})

describe("forkDenshiOnRemoteServer", () => {
    it("is true only with a remote server", () => {
        setRemote("https://anime.example.com")
        expect(forkDenshiOnRemoteServer()).toBe(true)
        setRemote(null)
        expect(forkDenshiOnRemoteServer()).toBe(false)
    })
})

describe("forkKeepSidebarItem", () => {
    it("hides Offline only on a remote server", () => {
        setRemote("https://anime.example.com")
        expect(forkKeepSidebarItem({ href: "/sync" })).toBe(false)
        expect(forkKeepSidebarItem({ href: "/settings" })).toBe(true)
        expect(forkKeepSidebarItem({})).toBe(true)
        setRemote(null)
        expect(forkKeepSidebarItem({ href: "/sync" })).toBe(true)
    })
})

describe("forkMountMpvCoreToo", () => {
    it("mounts mpv next to VideoCore when Denshi uses a remote server on VideoCore", () => {
        setRemote("https://anime.example.com")
        expect(forkMountMpvCoreToo(false)).toBe(true)
    })

    it("does nothing when the server already uses mpv (upstream mounts it)", () => {
        setRemote("https://anime.example.com")
        expect(forkMountMpvCoreToo(true)).toBe(false)
    })

    it("does nothing on Denshi's own server", () => {
        setRemote(null)
        expect(forkMountMpvCoreToo(false)).toBe(false)
    })
})

describe("forkMpvPlaybackSource", () => {
    const stream = "{{SERVER_URL}}/api/v1/directstream/stream?id=abc&token=t"

    it("keeps upstream's source without a remote server", () => {
        setRemote(null)
        expect(forkMpvPlaybackSource({ playbackUri: "/media/anime/ep1.mkv", streamUrl: stream })).toBe("/media/anime/ep1.mkv")
    })

    it("swaps a server-side file path for the HTTP stream with a remote server", () => {
        setRemote("https://anime.example.com")
        expect(forkMpvPlaybackSource({ playbackUri: "/media/anime/ep1.mkv", streamUrl: stream })).toBe(stream)
        expect(forkMpvPlaybackSource({ playbackUri: "C:\\Anime\\ep1.mkv", streamUrl: stream })).toBe(stream)
    })

    it("keeps sources that are already URLs", () => {
        setRemote("https://anime.example.com")
        expect(forkMpvPlaybackSource({ playbackUri: stream, streamUrl: stream })).toBe(stream)
        expect(forkMpvPlaybackSource({ playbackUri: "https://debrid.example/file.mkv", streamUrl: stream }))
            .toBe("https://debrid.example/file.mkv")
    })
})
