# neeppy/seanime fork notes

A personal fork of [5rahim/seanime](https://github.com/5rahim/seanime), run as
a Docker image on a home NAS and used by the Tenji Android client.

## How the fork is organised

The aim is that upstream merges stay clean.

- Upstream's shared code stays untouched wherever possible.
- Fork features live in fork-only files, packages and prefixed database tables
  (`fork_*`), wired into upstream code with small, clearly marked hooks.
- Upstream screens the fork changes are replaced by fork-owned copies instead
  of edited in place.
- Upstream features are ported by hand when wanted.

Mark every hook in upstream code with a `// fork:` comment (`{/* fork: */}` in
JSX) and list it below, so a merge can re-apply it.

## Fork-owned files

These always keep the fork's version in a merge:

- `fork/**`
- `seanime-web/src/fork/**` (fork UI code; it has to live under the web app's `src`)
- `seanime-denshi/src/fork/**` and `seanime-denshi/src/main/fork/**` (fork Denshi code: windows and preloads, and main-process TypeScript, which has to live under `src/main` to compile)
- `seanime-denshi/tests/fork-*.test.mjs`
- `seanime-denshi/assets/fork/**` (the fork's app icons)
- `.github/workflows/fork-*.yml`

Upstream's `.gitignore` ignores `.github/*` and `*.sh`, so add new files there
with `git add -f` (once tracked, the ignore rules no longer apply).

## Hooks into upstream code

<!-- One line per hook: `path/to/file.ext` - what it does and why. -->

### Built-in player in the browser

`seanime-web/src/fork/browser-native-player.tsx` lets a plain browser play
torrent and debrid streams in the built-in player (VideoCore, the
`nativeplayer` playback type), which upstream offers only in Seanime Denshi.
It's a per-device setting (localStorage `fork-browser-native-player`), off by
default; Denshi keeps its own setting. No server change.

- `seanime-web/src/app/(main)/entry/_containers/torrent-stream/_lib/handle-torrent-stream.ts`
  and `.../debrid-stream/_lib/handle-debrid-stream.ts` - `getPlaybackType`
  asks `useForkStreamsUseNativePlayer()` instead of `__isElectronDesktop__ &&
  electronPlaybackMethod === NativePlayer` (import, hook call, condition, deps).
- `seanime-web/src/app/(main)/_features/layout/main-layout.tsx` - mounts
  `<ForkBrowserNativePlayer />`, which loads the player in a browser when enabled.
- `seanime-web/src/app/(main)/settings/_components/playback-settings.tsx` -
  shows `<ForkBrowserNativePlayerSettings />` above "Downloaded Media".
- `seanime-web/src/app/(main)/_features/playlists/_containers/global-playlist-manager.tsx` -
  tells the server the playlist's streams use the native player, so it doesn't
  tear the player down between episodes.

`isUsingNativePlayer` (the "play externally" menu items) is left as upstream
has it: in a browser those would launch the player on the server machine.

### Premiere year on later-season files

Sonarr/Plex-style names carry the series' premiere year on every season
(`Show (2022) - S02E01`), while AniList lists the sequel with its own, later
start date, so the right entry took the -10 year-mismatch penalty and fell
under the match threshold. Server-only.

- `internal/library/scanner/matcher.go` - `calculateYearScore` takes the
  file's season and returns 0 (neutral) when the season is 2+ and the file's
  year is older than the entry's start year. Every other case is unchanged.
  Tests: `internal/library/scanner/fork_year_score_test.go`.

### Denshi on a remote server

Denshi can use a remote Seanime server (the NAS) instead of starting its own
built-in one. At startup it checks the saved address
(`userData/fork-remote-server.json`, not upstream's settings file). If it
answers, the UI talks to it directly and the built-in server never starts. If
there is no address, or it doesn't answer, a Connect window asks for one or
offers "Go offline", which starts the built-in server as upstream does. The
tray's "Change Server…" restarts Denshi into the Connect window. The server's
password is asked by the UI's own login page. No server or database change:
upstream's CORS rules already trust Denshi's `app://-` origin, and allow any
origin when the server has a password.

Fork code: `seanime-denshi/src/main/fork/remote-server.ts` (startup and
Connect window), `server-url.ts` (address normalising, tested in
`seanime-denshi/tests/fork-server-url.test.mjs`), `seanime-denshi/src/fork/`
(Connect window and preloads) and `seanime-web/src/fork/remote-server.ts`
(tested in `remote-server.test.ts`).

- `seanime-denshi/src/main/index.ts` - imports the fork module; in
  `app.whenReady` calls `forkResolveServerMode()` before the windows are
  created; `launchSeanimeServer` skips the built-in server when
  `forkIsRemoteMode()` (added to the `-no-binary` check, which does the same);
  the tray menu gets "Change Server…".
- `seanime-denshi/src/preload.mjs` - imports `./fork/preload-remote-server.js`,
  which exposes the address as `window.__forkRemoteServer__`.
- `seanime-web/src/api/client/server-url.ts` - `getServerBaseUrl` returns the
  remote address in Denshi when there is one, instead of `127.0.0.1:43211`.
- `seanime-web/src/app/websocket-provider.tsx` - picks `wss` from the remote
  address (`forkUseSecureWebsocket`), not from the `app://` page.
- `seanime-web/src/app/(main)/_features/mpv-core/mpv-core-player-inner.tsx` -
  loads `forkMpvPlaybackSource(info)`: for library files the server sends a path
  on its own disk, so with a remote server mpv loads the HTTP stream instead.
- `seanime-web/src/app/(main)/_features/navigation/main-sidebar.tsx` - the item
  list ends in `.filter(forkKeepSidebarItem)`, which hides "Offline" (`/sync`)
  on a remote server. That page manages the server's own offline mode; on the NAS
  its switch would take the NAS offline for every client and its "sync AniList"
  would push the NAS's offline copy to AniList. Denshi's offline viewing will get
  its own page with the cache layer. The route itself is left as upstream has it.

### Denshi gets mpv on a shared server

Upstream picks the built-in player (VideoCore or mpv) with one server-wide
setting (`mediaPlayer.mpvPrismEnabled`), which works when Denshi runs its own
server. The NAS keeps it on VideoCore for browsers, so Denshi never got its
embedded mpv. When the server is not Denshi's built-in server, streams started
by a Denshi client (platform `denshi`, from its websocket identity) now use mpv;
every other client keeps the server-wide setting. Denshi's own server is
unchanged. Fork code: `internal/directstream/fork_client_target.go` (tests in
`fork_client_target_test.go`).

- `internal/directstream/stream.go` - `BeginOpen` passes
  `m.forkPlaybackTargetForClient(clientId)` instead of `m.GetPlaybackTarget()`
  to upstream's `BeginOpenWithTarget`.
- `internal/core/modules.go` - after `SetPlaybackTarget`, calls
  `directstream.ForkSetRemoteDenshiUsesMpvCore(!a.IsDesktopSidecar)`.
- `seanime-web/src/app/(main)/_features/layout/main-layout.tsx` - Denshi on a
  remote server whose setting is VideoCore also mounts the mpv player
  (`forkMountMpvCoreToo`). Each player stays hidden until the server addresses
  it, so a server without this change keeps working with VideoCore.

- `seanime-web/src/app/(main)/settings/_components/playback-settings.tsx` - on
  a remote server, Denshi hides the "Built-in player engine" picker (it edits the
  server-wide setting, which would change browsers too) and shows
  `<ForkRemoteServerEngineNote />` (`seanime-web/src/fork/remote-server-settings.tsx`)
  instead; `usingMpvPlayer` also counts a remote server, so the mpv options
  (logging, custom `mpv.conf`) stay visible. Hooks: two imports, the
  `usingMpvPlayer` line, the note, and a `{!forkDenshiOnRemoteServer() && <>…</>}`
  wrapper around the picker.

### Preset release

Each anime can have a preset release: a batch chosen up front that every episode
streams from (torrent and debrid streaming), with no search. Pressing play just
starts it. It is upstream's saved batch (`TorrentstreamHistory`, the "previous
batch"), so the Tenji TV app and Denshi share it through the server, and
streaming another batch replaces it. No database change. Upstream trims that
table to the 40 most recently used shows once it passes 50, so a preset can drop
off for a show not opened in a long time.

Fork code: `internal/handlers/fork_torrentstream_preset.go` (the
`/torrentstream/batch-history/set` endpoint; clearing uses upstream's delete) and
`seanime-web/src/fork/preset-release.tsx` (the bar, hooks and drawer handling).

- `internal/handlers/routes.go` - registers the set endpoint.
- `seanime-web/src/app/(main)/entry/_containers/debrid-stream/debrid-stream-page.tsx`
  and `.../torrent-stream/torrent-stream-page.tsx` - show `<ForkPresetReleaseBar />`,
  hide the auto-select switches while a preset is set, and stream an episode from
  the preset before checking auto-select.
- `seanime-web/src/app/(main)/entry/_containers/torrent-search/torrent-search-drawer.tsx` -
  adds the `"preset-select"` drawer mode.
- `.../torrent-search/_lib/handle-torrent-selection.ts` and
  `.../torrent-search/torrent-search-container.tsx` - in that mode, picking a
  release (or the previous selection) saves it as the preset instead of
  streaming; the search looks for batches.
- `.../torrent-search/torrent-download-modal.tsx` - the confirm button reads
  "Use for every episode".
- `.../torrent-search/_components/torrent-table.tsx` and `torrent-preview-list.tsx` -
  show the debrid "cached" badge in that mode.

## Building and shipping

- `fork/scripts/build.sh` builds the web UI and the Go server, like the image does.
- `fork/docker/Dockerfile` (target `hwaccel`) is the server image: Alpine,
  Jellyfin-FFmpeg and the Intel VAAPI/QSV drivers, user `seanime` (uid 1000) with
  its config in `/home/seanime/.config/Seanime`. Keep that user and path: the
  NAS mounts the existing config there.
- `.github/workflows/fork-upstream-sync.yml` merges upstream's latest release
  every Monday. A clean merge that builds goes straight to `main` and is
  released. Otherwise Claude resolves it and opens a PR labelled
  `ai-resolved` for review (merging it releases),
  or opens an issue labelled `upstream-sync` if it can't. Either way a Telegram
  message follows.

## Versions and releases

The fork's versions are its own and calendar-based: `vYEAR.MONTH.N`, the Nth
release of that month in UTC (`v2026.11.1`, `v2026.11.2`, `v2026.12.1`). No
leading zeros, so they are valid semver and sort correctly, and they never
share a name with upstream's tags (`v0.x` to `v3.x`). The app itself still
reports upstream's version (`internal/constants`, never edited here). A
version says nothing about what changed; breaking changes (e.g. one that
needs a new Tenji release) go in the release note.

- Release with `fork/scripts/release.sh ["note"]`: it tags HEAD with the next
  version and pushes it. Upstream merges release themselves.
- A version tag makes `.github/workflows/fork-image.yml` push
  `ghcr.io/neeppy/seanime:<version>` and `:latest` and create a GitHub
  Release. Pushes to `main` only update `:edge`, which nothing deploys.
- Dependabot on the homelab repo opens a PR for each new version; merging it
  deploys to the NAS.
- The same tag makes `.github/workflows/fork-denshi.yml` build Seanime Denshi
  for macOS (Apple silicon), Windows and Linux and attach the installers and
  `latest*.yml` to that Release (it waits for `fork-image.yml` to create it).
  Release builds take the fork's version (`v2026.12.1` -> `2026.12.1`), so an
  installed fork build sees the next fork release as an update. A manual run
  (Actions > Fork Denshi) only produces artifacts and keeps upstream's version.
  Builds aren't signed by Apple: after installing on macOS run
  `xattr -dr com.apple.quarantine "/Applications/Anime.app"`.
- Fork builds are branded "Anime" (app ID `app.neeppy.anime`) with the Tenji
  fork's icon, so they install next to upstream's Seanime Denshi with their own
  data folder. This is done only with electron-builder overrides in
  `fork-denshi.yml` (`productName`, `extraMetadata.productName`, `appId`, the
  icons, `nsis.shortcutName`); upstream's `package.json` and icons are
  untouched. The icons live in `seanime-denshi/assets/fork/` (`icon.icns` for
  macOS, `icon.png` for Windows and Linux), rendered from `icon-source.webp` by
  `fork/scripts/render-denshi-icons.mjs` (run it on a Mac). In-app text and the
  tray icon still say Seanime.
  Upstream's `electron-build.yml` is only called by the disabled release
  workflow; port changes to its build steps by hand.
- `seanime-denshi/src/main/index.ts` - calls `forkApplyUpdateFeed(updateConfig)`
  (`seanime-denshi/src/main/fork/update-feed.ts`) so Denshi updates from the
  fork's Releases instead of upstream's; `UPDATES_URL` still overrides it.
- Upstream's own release workflow (`release-draft-new.yml`) triggers on `v*`
  tags, so it is disabled in this repo (`gh workflow disable`, a setting, not
  a file change). Local clones that fetched upstream hold upstream's tags:
  never `git push --tags` from them.
