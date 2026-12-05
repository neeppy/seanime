package directstream

// Fork-only. Upstream picks the built-in player (VideoCore or mpv) with one
// server-wide setting, which is fine when Denshi runs its own server. On a shared
// server (the NAS) that setting has to stay on VideoCore for browsers, so Denshi
// would never get its embedded mpv. When this server is not Denshi's own built-in
// server, streams started by a Denshi client use mpv; every other client keeps the
// server-wide setting.
//
// Wired into upstream code by `// fork:` hooks, listed in fork/README.md.

import (
	"strings"
	"sync/atomic"
)

const forkDenshiClientPlatform = "denshi" // handlers.ClientPlatformDenshi

// forkRemoteDenshiUsesMpvCore is set once at startup: true unless this server is Denshi's built-in server.
var forkRemoteDenshiUsesMpvCore atomic.Bool

// ForkSetRemoteDenshiUsesMpvCore enables mpv for Denshi clients. Pass false when the
// server runs as Denshi's built-in server, so upstream's setting decides there.
func ForkSetRemoteDenshiUsesMpvCore(enabled bool) {
	forkRemoteDenshiUsesMpvCore.Store(enabled)
}

// forkPlaybackTargetForClient returns the player a new stream for this client should use.
func (m *Manager) forkPlaybackTargetForClient(clientId string) PlaybackTarget {
	return forkResolvePlaybackTarget(m.GetPlaybackTarget(), forkRemoteDenshiUsesMpvCore.Load(), m.forkClientPlatform(clientId))
}

func (m *Manager) forkClientPlatform(clientId string) string {
	if m == nil || m.wsEventManager == nil || clientId == "" {
		return ""
	}
	return m.wsEventManager.GetClientPlatform(clientId)
}

func forkResolvePlaybackTarget(serverDefault PlaybackTarget, remoteDenshiUsesMpvCore bool, clientPlatform string) PlaybackTarget {
	if remoteDenshiUsesMpvCore && strings.EqualFold(strings.TrimSpace(clientPlatform), forkDenshiClientPlatform) {
		return PlaybackTargetMpvCore
	}
	return serverDefault
}
