/* Text-only sharing for the Shared activity inbox. */
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const openButton = $("composeButton");
  const overlay = $("composerOverlay");
  const messageInput = $("composeMessage");
  const counter = $("composeCounter");
  const shareButton = $("shareMessageButton");
  const cancelButton = $("cancelCompose");
  const linkResult = $("shareLinkResult");
  const linkOutput = $("shareLinkOutput");
  const copyButton = $("copyMessageLink");
  const status = $("composeStatus");

  if (!openButton || !overlay || !messageInput || !shareButton) return;

  function cleanMessage(value) {
    return String(value || "")
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 180);
  }

  function setStatus(value) {
    if (status) status.textContent = value;
  }

  function refreshComposer() {
    const message = cleanMessage(messageInput.value);
    if (counter) counter.textContent = message.length + " / 180";
    shareButton.disabled = !message;
    if (linkResult) linkResult.classList.add("hidden");
    setStatus("");
  }

  function closeComposer() {
    overlay.classList.add("hidden");
    document.body.classList.remove("composer-open");
    openButton.focus();
  }

  async function copyLink() {
    const link = String(linkOutput && linkOutput.value || "");
    if (!link) return false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(link);
      } else {
        linkOutput.focus();
        linkOutput.select();
        if (!document.execCommand("copy")) throw new Error("Copy unavailable");
      }
      setStatus("Link copied.");
      return true;
    } catch (_) {
      setStatus("Select the link above and copy it.");
      if (linkOutput) {
        linkOutput.focus();
        linkOutput.select();
      }
      return false;
    }
  }

  openButton.addEventListener("click", () => {
    overlay.classList.remove("hidden");
    document.body.classList.add("composer-open");
    messageInput.focus();
  });

  cancelButton && cancelButton.addEventListener("click", closeComposer);
  overlay.addEventListener("click", event => {
    if (event.target === overlay) closeComposer();
  });
  messageInput.addEventListener("input", refreshComposer);
  copyButton && copyButton.addEventListener("click", copyLink);

  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !overlay.classList.contains("hidden")) closeComposer();
  });

  shareButton.addEventListener("click", async () => {
    const message = cleanMessage(messageInput.value);
    if (!message) return;

    const identity = window.Sho1re1SharedBy;
    const name = identity && typeof identity.getName === "function"
      ? String(identity.getName() || "").trim().slice(0, 32)
      : "";
    const avatar = identity && typeof identity.getPicture === "function"
      ? String(identity.getPicture() || "")
      : "";

    if (!name) {
      setStatus("Your profile name isn't available. Sign in and try again.");
      return;
    }

    const url = new URL("./inbox.html", location.href);
    url.searchParams.set("by", name);
    if (avatar) url.searchParams.set("byAvatar", avatar);
    url.searchParams.set("message", message);

    linkOutput.value = url.href;
    linkResult.classList.remove("hidden");
    setStatus("Your message link is ready.");

    if (navigator.share) {
      try {
        await navigator.share({
          title: "A message from " + name,
          text: "A message from " + name,
          url: url.href
        });
        setStatus("Shared.");
      } catch (error) {
        if (error && error.name === "AbortError") {
          setStatus("Link ready. You can copy it below.");
        } else {
          await copyLink();
        }
      }
    } else {
      await copyLink();
    }
  });

  refreshComposer();
})();