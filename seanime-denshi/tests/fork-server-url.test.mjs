// Fork-only. Runs against the compiled main process code: npm run build:main && npm run test:main
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { test } from "node:test"

const require = createRequire(import.meta.url)
const { normalizeServerUrl } = require("../dist/main/fork/server-url.js")

test("adds https when no scheme is given", () => {
    assert.equal(normalizeServerUrl("anime.neep.it"), "https://anime.neep.it")
})

test("keeps http, ports and sub-paths, drops trailing slash, query and hash", () => {
    assert.equal(normalizeServerUrl("http://192.168.1.10:43211/"), "http://192.168.1.10:43211")
    assert.equal(normalizeServerUrl(" https://example.com/seanime/?x=1#y "), "https://example.com/seanime")
})

test("rejects empty and non-http addresses", () => {
    assert.equal(normalizeServerUrl(""), null)
    assert.equal(normalizeServerUrl("   "), null)
    assert.equal(normalizeServerUrl("ftp://example.com"), null)
    assert.equal(normalizeServerUrl("file:///etc/passwd"), null)
    assert.equal(normalizeServerUrl("https://"), null)
})
