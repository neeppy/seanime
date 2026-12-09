// Fork-only. The "preset release" for an anime: a batch chosen up front that every
// episode streams from (torrent and debrid streaming), with no search. It is
// upstream's saved batch (torrentstream batch history), so the TV app and Denshi
// share it through the server. The fork adds one endpoint to set it
// (internal/handlers/fork_torrentstream_preset.go); clearing it uses upstream's
// delete endpoint.
//
// Wired into upstream code by `// fork:` hooks, listed in fork/README.md.

import { useServerMutation } from "@/api/client/requests"
import { SetTorrentstreamBatchHistory_Variables } from "@/api/generated/endpoint.types"
import { API_ENDPOINTS } from "@/api/generated/endpoints"
import { Anime_Entry, Anime_Episode, HibikeTorrent_AnimeTorrent } from "@/api/generated/types"
import { useDeleteTorrentstreamBatchHistory, useGetTorrentstreamBatchHistory } from "@/api/hooks/torrentstream.hooks"
import { useTorrentSearchSelectedStreamEpisode } from "@/app/(main)/entry/_containers/torrent-search/_lib/handle-torrent-selection"
import { __torrentSearch_selectedTorrentsAtom } from "@/app/(main)/entry/_containers/torrent-search/torrent-search-container"
import {
    __torrentSearch_selectionAtom,
    __torrentSearch_selectionEpisodeAtom,
} from "@/app/(main)/entry/_containers/torrent-search/torrent-search-drawer"
import { Button } from "@/components/ui/button"
import { cn } from "@/components/ui/core/styling"
import { useQueryClient } from "@tanstack/react-query"
import { useSetAtom } from "jotai/react"
import React from "react"
import { LuPin, LuPinOff } from "react-icons/lu"
import { toast } from "sonner"

/** Torrent search drawer mode that picks the preset release instead of streaming. */
export const FORK_PRESET_SELECT = "preset-select" as const

/** Saves a batch as the preset release (upstream's batch history) for a media. */
export function useForkSetPresetRelease() {
    const qc = useQueryClient()

    return useServerMutation<boolean, SetTorrentstreamBatchHistory_Variables>({
        endpoint: API_ENDPOINTS.FORK_TORRENTSTREAM_PRESET.SetTorrentstreamBatchHistory.endpoint,
        method: API_ENDPOINTS.FORK_TORRENTSTREAM_PRESET.SetTorrentstreamBatchHistory.methods[0],
        mutationKey: [API_ENDPOINTS.FORK_TORRENTSTREAM_PRESET.SetTorrentstreamBatchHistory.key],
        onSuccess: async () => {
            await qc.invalidateQueries({ queryKey: [API_ENDPOINTS.TORRENTSTREAM.GetTorrentstreamBatchHistory.key] })
            toast.success("Preset release saved")
        },
    })
}

/** The preset release for a media, or null. While set, every episode streams from it. */
export function useForkPresetRelease(mediaId: number | undefined) {
    const { data } = useGetTorrentstreamBatchHistory(mediaId, true)
    return (data?.torrent ?? null) as HibikeTorrent_AnimeTorrent | null
}

/** Episode used to run the search when choosing a preset: the next one to watch. */
export function useForkPresetSearchEpisode(episodes: Anime_Episode[] | undefined, progress: number | undefined) {
    return React.useMemo(() => {
        const list = episodes ?? []
        return list.find(e => e.progressNumber > (progress ?? 0)) ?? list[0]
    }, [episodes, progress])
}

/**
 * Handles a torrent picked in the search drawer's preset mode.
 * Returns a function that saves it and closes the drawer, and returns false for other modes.
 */
export function useForkPresetSelection(entry: Anime_Entry | undefined) {
    const { mutate: setPreset } = useForkSetPresetRelease()
    const setTorrentSearch = useSetAtom(__torrentSearch_selectionAtom)
    const setSelectedTorrents = useSetAtom(__torrentSearch_selectedTorrentsAtom)

    return React.useCallback((type: string | undefined, torrent: HibikeTorrent_AnimeTorrent | undefined) => {
        if (type !== FORK_PRESET_SELECT) return false
        if (torrent && entry) {
            setPreset({ mediaId: entry.mediaId, torrent })
            setTorrentSearch(undefined)
            React.startTransition(() => {
                setSelectedTorrents([])
            })
        }
        return true
    }, [entry, setPreset, setSelectedTorrents, setTorrentSearch])
}

type ForkPresetReleaseBarProps = {
    entry: Anime_Entry
    /** Episode used to run the search when choosing a preset (usually the next episode to watch). */
    searchEpisode: Anime_Episode | undefined
}

/** Shows the preset release and lets the user choose, change or clear it. */
export function ForkPresetReleaseBar({ entry, searchEpisode }: ForkPresetReleaseBarProps) {
    const presetTorrent = useForkPresetRelease(entry.mediaId)
    const { mutate: deleteBatchHistory, isPending: isDeleting } = useDeleteTorrentstreamBatchHistory()

    const setTorrentSearchSelection = useSetAtom(__torrentSearch_selectionAtom)
    const setTorrentSearchEpisode = useSetAtom(__torrentSearch_selectionEpisodeAtom)
    const { setTorrentSearchStreamEpisode } = useTorrentSearchSelectedStreamEpisode()

    function openPresetSearch() {
        if (searchEpisode) {
            setTorrentSearchStreamEpisode(searchEpisode)
            setTorrentSearchEpisode(searchEpisode.episodeNumber)
        }
        setTorrentSearchSelection(FORK_PRESET_SELECT)
    }

    return (
        <div
            data-fork-preset-release-bar
            className={cn(
                "w-full flex flex-col md:flex-row md:items-center gap-3 rounded-xl border px-4 py-3",
                presetTorrent ? "border-[--brand]/40 bg-[--brand]/10" : "border-[--border] bg-gray-900/40",
            )}
        >
            <div className="flex items-center gap-3 flex-1 min-w-0">
                <LuPin className={cn("text-xl flex-none", presetTorrent ? "text-[--brand]" : "text-[--muted]")} />
                <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-wide uppercase text-[--muted]">Preset release</p>
                    <p className="text-sm truncate" title={presetTorrent?.name}>
                        {presetTorrent
                            ? presetTorrent.name
                            : <span className="text-[--muted]">None. Each episode searches for a release</span>}
                    </p>
                </div>
            </div>

            <div className="flex items-center gap-2 flex-none">
                {presetTorrent ? (
                    <>
                        <Button size="sm" intent="gray-outline" onClick={openPresetSearch}>
                            Change
                        </Button>
                        <Button
                            size="sm"
                            intent="alert-subtle"
                            leftIcon={<LuPinOff />}
                            loading={isDeleting}
                            onClick={() => deleteBatchHistory({ mediaId: entry.mediaId })}
                        >
                            Clear preset
                        </Button>
                    </>
                ) : (
                    <Button size="sm" intent="white-subtle" leftIcon={<LuPin />} onClick={openPresetSearch}>
                        Choose release
                    </Button>
                )}
            </div>
        </div>
    )
}
