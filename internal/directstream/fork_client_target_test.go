package directstream

import "testing"

func TestForkResolvePlaybackTarget(t *testing.T) {
	tests := []struct {
		name          string
		serverDefault PlaybackTarget
		enabled       bool
		platform      string
		want          PlaybackTarget
	}{
		{"denshi on a shared server gets mpv", PlaybackTargetVideoCore, true, "denshi", PlaybackTargetMpvCore},
		{"platform match ignores case and spaces", PlaybackTargetVideoCore, true, " Denshi ", PlaybackTargetMpvCore},
		{"browsers keep the server setting", PlaybackTargetVideoCore, true, "web", PlaybackTargetVideoCore},
		{"mobile keeps the server setting", PlaybackTargetVideoCore, true, "mobile", PlaybackTargetVideoCore},
		{"unknown client keeps the server setting", PlaybackTargetVideoCore, true, "", PlaybackTargetVideoCore},
		{"denshi's own server keeps upstream behaviour", PlaybackTargetVideoCore, false, "denshi", PlaybackTargetVideoCore},
		{"server already on mpv stays on mpv", PlaybackTargetMpvCore, true, "web", PlaybackTargetMpvCore},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := forkResolvePlaybackTarget(tt.serverDefault, tt.enabled, tt.platform); got != tt.want {
				t.Fatalf("got %q, want %q", got, tt.want)
			}
		})
	}
}

func TestForkPlaybackTargetForClientWithoutWebsocketManager(t *testing.T) {
	m := &Manager{defaultPlaybackTarget: PlaybackTargetVideoCore}
	ForkSetRemoteDenshiUsesMpvCore(true)
	defer ForkSetRemoteDenshiUsesMpvCore(false)
	if got := m.forkPlaybackTargetForClient("some-client"); got != PlaybackTargetVideoCore {
		t.Fatalf("got %q, want the server default", got)
	}
}
