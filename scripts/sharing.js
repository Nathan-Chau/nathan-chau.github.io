(() => {
  const API = (window.SHARING_API || "").replace(/\/+$/, "");

  function getParams() {
    const params = new URLSearchParams(window.location.search);
    return {
      gameId: params.get("game"),
      deleteToken: params.get("delete"),
    };
  }

  function buildShareUrl(gameId) {
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("game", gameId);
    return url.toString();
  }

  function buildDeleteUrl(gameId, deleteToken) {
    const url = new URL(window.location.href);
    url.search = "";
    url.searchParams.set("game", gameId);
    url.searchParams.set("delete", deleteToken);
    return url.toString();
  }

  async function parseErrorMessage(res, fallbackPrefix) {
    const data = await res.json().catch(() => null);
    if (data && typeof data.error === "string" && data.error.trim()) {
      return data.error;
    }
    return `${fallbackPrefix} (${res.status})`;
  }

  async function saveShare(payload) {
    if (!API) throw new Error("SHARING_API is not configured.");
    const res = await fetch(`${API}/share`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, "Save failed"));
    }
    const { id, deleteToken } = await res.json();
    return {
      id,
      deleteToken,
      shareUrl: buildShareUrl(id),
      deleteUrl: buildDeleteUrl(id, deleteToken),
    };
  }

  async function loadShare(gameId) {
    if (!API) throw new Error("SHARING_API is not configured.");
    const res = await fetch(`${API}/share?id=${encodeURIComponent(gameId)}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(await parseErrorMessage(res, "Load failed"));
    return res.json();
  }

  async function deleteShare(gameId, deleteToken) {
    if (!API) throw new Error("SHARING_API is not configured.");
    const res = await fetch(`${API}/share?id=${encodeURIComponent(gameId)}`, {
      method: "DELETE",
      headers: { "X-Delete-Token": deleteToken },
    });
    if (!res.ok) throw new Error(await parseErrorMessage(res, "Delete failed"));
    return res.json();
  }

  async function initSharingUI() {
    const statusEl =
      document.getElementById("share-status") || document.getElementById("status");
    const resultEl = document.getElementById("share-result");
    const shareLinkInput = document.getElementById("share-link");
    const deleteLinkInput = document.getElementById("delete-link");
    const shareBtn =
      document.getElementById("share-btn") || document.getElementById("share-game");
    const deleteSharedBtn = document.getElementById("delete-shared");
    const sharedActions = document.getElementById("shared-actions");
    const expiryEl = document.getElementById("shared-expiry");

    const { gameId, deleteToken } = getParams();

    if (gameId && deleteToken) {
      try {
        await deleteShare(gameId, deleteToken);
        if (statusEl) statusEl.textContent = "分享已刪除。";
        if (expiryEl) {
          expiryEl.hidden = false;
          expiryEl.textContent = "此分享已被刪除。";
        }
      } catch (err) {
        if (statusEl) statusEl.textContent = err.message;
      }
      return;
    }

    if (gameId) {
      try {
        const data = await loadShare(gameId);
        window.dispatchEvent(
          new CustomEvent("shared-game-loaded", { detail: { gameId, data } })
        );
        if (sharedActions) sharedActions.hidden = false;
        if (deleteSharedBtn && deleteToken) deleteSharedBtn.hidden = false;
        if (!data && statusEl) statusEl.textContent = "找不到此分享或已過期。";
      } catch (err) {
        if (statusEl) statusEl.textContent = err.message;
      }
    }

    if (deleteSharedBtn && gameId && deleteToken) {
      deleteSharedBtn.addEventListener("click", async () => {
        try {
          deleteSharedBtn.disabled = true;
          await deleteShare(gameId, deleteToken);
          if (statusEl) statusEl.textContent = "分享已刪除。";
        } catch (err) {
          if (statusEl) statusEl.textContent = err.message;
        } finally {
          deleteSharedBtn.disabled = false;
        }
      });
    }

    if (shareBtn) {
      shareBtn.addEventListener("click", async () => {
        try {
          shareBtn.disabled = true;
          if (statusEl) statusEl.textContent = "正在上傳並生成鏈接...";

          const payload = window.getCustomSharePayload
            ? await window.getCustomSharePayload()
            : {
                title: document.getElementById("game-title")?.value || "自定義主題",
                levelCount: Number(
                  document.getElementById("level-count")?.value || 10
                ),
                createdAt: Date.now(),
              };

          const result = await saveShare(payload);

          if (shareLinkInput) shareLinkInput.value = result.shareUrl;
          if (deleteLinkInput) deleteLinkInput.value = result.deleteUrl;
          if (resultEl) resultEl.hidden = false;
          if (statusEl) statusEl.textContent = "已生成分享鏈接（14 天後自動刪除）。";
        } catch (err) {
          if (statusEl) statusEl.textContent = err.message;
        } finally {
          shareBtn.disabled = false;
        }
      });
    }

    document.getElementById("copy-share")?.addEventListener("click", async () => {
      if (shareLinkInput?.value) {
        await navigator.clipboard?.writeText(shareLinkInput.value);
      }
    });
    document.getElementById("copy-delete")?.addEventListener("click", async () => {
      if (deleteLinkInput?.value) {
        await navigator.clipboard?.writeText(deleteLinkInput.value);
      }
    });
  }

  window.SharingAPI = {
    saveShare,
    loadShare,
    deleteShare,
    buildShareUrl,
    buildDeleteUrl,
  };
  document.addEventListener("DOMContentLoaded", initSharingUI);
})();
