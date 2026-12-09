package handlers

// Fork-only. The "preset release" for an anime is its saved batch (upstream's
// torrentstream batch history). Upstream only writes that history when a batch
// streams; this lets a client choose the batch up front, so every episode uses it.
//
// Wired into upstream code by `// fork:` hooks, listed in fork/README.md.

import (
	"errors"
	"seanime/internal/database/db_bridge"
	"seanime/internal/events"
	hibiketorrent "seanime/internal/extension/hibike/torrent"

	"github.com/labstack/echo/v4"
)

// HandleSetTorrentstreamBatchHistory
//
//	@summary sets the saved batch selection.
//	@desc This saves a batch as the previous selection for a media entry, so it is re-used for every episode.
//	@returns bool
//	@route /api/v1/torrentstream/batch-history/set [POST]
func (h *Handler) HandleSetTorrentstreamBatchHistory(c echo.Context) error {
	type body struct {
		MediaID int                         `json:"mediaId"`
		Torrent *hibiketorrent.AnimeTorrent `json:"torrent"`
	}
	var b body
	if err := c.Bind(&b); err != nil {
		return h.RespondWithError(c, err)
	}

	if b.MediaID == 0 || b.Torrent == nil {
		return h.RespondWithError(c, errors.New("mediaId and torrent are required"))
	}

	if err := db_bridge.InsertTorrentstreamHistory(h.App.Database, b.MediaID, b.Torrent, nil); err != nil {
		return h.RespondWithError(c, err)
	}

	h.App.WSEventManager.SendEvent(events.InvalidateQueries, []string{events.GetTorrentstreamBatchHistoryEndpoint})

	return h.RespondWithData(c, true)
}
