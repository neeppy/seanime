// Fork-only. Pure helpers for remote-server.ts, kept free of Electron so they can be tested
// (tests/fork-server-url.test.mjs).

/**
 * Turns what the user typed into a server base URL: adds https:// when no scheme
 * is given, keeps a sub-path (for reverse proxies), drops query, hash and the
 * trailing slash. Returns null for anything that isn't http(s).
 */
export function normalizeServerUrl(input: string): string | null {
    const trimmed = (input ?? "").trim()
    if (!trimmed) return null

    const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`

    let parsed: URL
    try {
        parsed = new URL(withScheme)
    }
    catch {
        return null
    }
    if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || !parsed.host) return null

    const pathname = parsed.pathname.replace(/\/+$/, "")
    return `${parsed.protocol}//${parsed.host}${pathname}`
}
