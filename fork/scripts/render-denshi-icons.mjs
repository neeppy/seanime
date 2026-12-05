#!/usr/bin/env node
// Renders the fork's Denshi app icons (the "Anime" icon, shared with the Tenji
// fork) from seanime-denshi/assets/fork/icon-source.webp:
//   icon.png   1024x1024, used by electron-builder for Windows (converted to .ico) and Linux
//   icon.icns  macOS app icon (needs macOS: iconutil)
// Run on a Mac: node fork/scripts/render-denshi-icons.mjs
// sharp isn't a project dependency; it's installed into a temporary directory for the run.

import { execFileSync } from "node:child_process"
import { mkdtemp, mkdir, rm } from "node:fs/promises"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const dir = path.join(root, "seanime-denshi/assets/fork")
const source = path.join(dir, "icon-source.webp")

const tmp = await mkdtemp(path.join(tmpdir(), "render-denshi-icons-"))
try {
    execFileSync("npm", ["install", "--silent", "--prefix", tmp, "sharp@0.34.3"], { stdio: "inherit" })
    const sharp = createRequire(path.join(tmp, "package.json"))("sharp")

    // Trim transparent margins and pad to a square so the sticker stays centered (as in the Tenji fork).
    const trimmed = await sharp(source).ensureAlpha().trim({ threshold: 10 }).png().toBuffer()
    const { width, height } = await sharp(trimmed).metadata()
    const side = Math.max(width, height)
    const master = await sharp(trimmed)
        .extend({
            top: Math.floor((side - height) / 2), bottom: Math.ceil((side - height) / 2),
            left: Math.floor((side - width) / 2), right: Math.ceil((side - width) / 2),
            background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toBuffer()

    // The sticker fills ~88% of the canvas: close to macOS's icon grid, still large on Windows/Linux.
    const render = async (canvas, file) => {
        const inner = Math.round(canvas * 0.88)
        const resized = await sharp(master).resize(inner, inner).png().toBuffer()
        await sharp({ create: { width: canvas, height: canvas, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
            .composite([{ input: resized, gravity: "center" }])
            .png()
            .toFile(file)
    }

    await render(1024, path.join(dir, "icon.png"))

    if (process.platform === "darwin") {
        const iconset = path.join(tmp, "icon.iconset")
        await mkdir(iconset)
        for (const size of [16, 32, 128, 256, 512]) {
            await render(size, path.join(iconset, `icon_${size}x${size}.png`))
            await render(size * 2, path.join(iconset, `icon_${size}x${size}@2x.png`))
        }
        execFileSync("iconutil", ["-c", "icns", iconset, "-o", path.join(dir, "icon.icns")], { stdio: "inherit" })
    } else {
        console.warn("icon.icns not rendered: iconutil needs macOS")
    }

    console.log(`Rendered icons into ${path.relative(root, dir)}`)
}
finally {
    await rm(tmp, { recursive: true, force: true })
}
