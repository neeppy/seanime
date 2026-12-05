// Fork-only. Playback settings for Denshi on a remote server. The engine choice
// (VideoCore or mpv) is a server-wide setting; on the NAS it has to stay on
// VideoCore for browsers, and the fork's server gives Denshi mpv anyway
// (internal/directstream/fork_client_target.go). So Denshi hides the picker there
// and says what it uses instead.
//
// Wired into upstream code by `// fork:` hooks, listed in fork/README.md.

import { forkDenshiOnRemoteServer } from "@/fork/remote-server"
import React from "react"
import { SiMpv } from "react-icons/si"

/** Shown instead of the engine picker when Denshi uses a remote server. */
export function ForkRemoteServerEngineNote() {
    if (!forkDenshiOnRemoteServer()) return null
    return (
        <div className="flex items-start gap-3 rounded-lg border border-[--border] bg-[--subtle] p-3">
            <SiMpv className="text-xl mt-0.5 text-[--muted] shrink-0" />
            <div className="text-sm">
                <p className="font-semibold">Built-in player engine: MpvCore</p>
                <p className="text-[--muted]">
                    Denshi always uses its mpv player with a remote server. The engine setting belongs to the server and stays as
                    it is for browsers.
                </p>
            </div>
        </div>
    )
}
