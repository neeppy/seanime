// Fork-only. Upstream hard-codes Denshi's update feed to 5rahim/seanime releases
// (and seanime.app channels), so a fork build would replace itself with
// upstream's Denshi. Fork builds update from the fork's own GitHub Releases
// instead, where .github/workflows/fork-denshi.yml attaches the installers and
// the latest*.yml files electron-updater reads. UPDATES_URL still overrides it.
//
// Wired into upstream code by a `// fork:` hook, listed in fork/README.md.

export const FORK_UPDATE_FEED_URL = "https://github.com/neeppy/seanime/releases/latest/download"

type UpdateConfig = { url: string, allowPrerelease: boolean }

export function forkApplyUpdateFeed(config: UpdateConfig): void {
    config.url = FORK_UPDATE_FEED_URL
    config.allowPrerelease = false
}
