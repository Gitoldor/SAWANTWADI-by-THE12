(function () {
  "use strict";

  const API = "https://sawantwadi-read-api.onrender.com";
  const params = new URLSearchParams(location.search);
  let email = String(params.get("email") || "").trim().toLowerCase();
  const sharedName = String(params.get("name") || "").trim();

  // If this profile belongs to the currently signed-in Google account,
  // open the private account page instead of the public profile.
  function openOwnAccount() {
    const auth = window.Sho1re1Auth;
    const current = auth && auth.getUser ? auth.getUser() : null;
    const loginEmail = String(current && current.email || "").trim().toLowerCase();
    const loginName = String(current && (current.displayName || current.googleName) || "").trim();
    if ((email && loginEmail && email === loginEmail) || (sharedName && loginName && sharedName.toLocaleLowerCase() === loginName.toLocaleLowerCase())) {
      location.replace("./account.html");
      return true;
    }
    return false;
  }
  if (openOwnAccount()) return;
  if (window.Sho1re1Auth && window.Sho1re1Auth.onChange) {
    window.Sho1re1Auth.onChange(() => openOwnAccount());
  }
  const root = document.getElementById("profilePosts");
  const count = document.getElementById("profileCount");
  const nameNode = document.getElementById("profileName");
  const topNameNode = document.getElementById("profileTopUsername");
  const avatar = document.getElementById("profileAvatar");
  const fallback = document.getElementById("profileAvatarFallback");
  const postStatButton = document.getElementById("profilePostStat");
  const followersButton = document.getElementById("profileFollowers");
  const followingButton = document.getElementById("profileFollowing");
  const followButton = document.getElementById("profileFollowButton");
  const followModal = document.getElementById("followModal");
  const followModalTitle = document.getElementById("followModalTitle");
  const followList = document.getElementById("followList");
  const followModalClose = document.getElementById("followModalClose");
  const auth = window.Sho1re1Auth;
  let followStats = { followers: 0, following: 0, isFollowing: 0 };
  let followBusy = false;

  function sessionToken() {
    return auth && auth.getSessionToken ? String(auth.getSessionToken() || "") : "";
  }
  function paintFollowStats(stats) {
    followStats = stats || followStats;
    followersButton.querySelector("strong").textContent = Number(followStats.followers || 0).toLocaleString();
    followingButton.querySelector("strong").textContent = Number(followStats.following || 0).toLocaleString();
    const following = !!Number(followStats.isFollowing || 0);
    followButton.textContent = following ? "Following" : "Follow";
    followButton.classList.toggle("is-following", following);
  }
  async function followRequest(action, extra = {}) {
    const response = await fetch(API + "/follow", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ action, targetEmail: email, sessionToken: sessionToken(), ...extra })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success !== true) throw new Error(data.error || "Follow request failed");
    return data;
  }
  async function loadFollowStats() {
    if (!email) { followButton.disabled = true; followButton.textContent = "Unavailable"; return; }
    try {
      const data = await followRequest("status");
      paintFollowStats(data.stats);
      if (data.isOwnProfile) followButton.hidden = true;
    } catch (_) {
      followButton.disabled = true;
      followButton.textContent = "Unavailable";
    }
  }
  async function toggleFollow() {
    if (followBusy) return;
    const token = sessionToken();
    if (!token) {
      followButton.textContent = "Sign in first";
      setTimeout(() => { if (!followBusy) followButton.textContent = Number(followStats.isFollowing) ? "Following" : "Follow"; }, 1400);
      return;
    }
    followBusy = true;
    followButton.disabled = true;
    const action = Number(followStats.isFollowing || 0) ? "unfollow" : "follow";
    try {
      const data = await followRequest(action);
      paintFollowStats(data.stats);
    } catch (error) {
      followButton.textContent = error.message === "Sign in with Google to follow people" ? "Sign in first" : "Try again";
    } finally {
      followBusy = false;
      followButton.disabled = false;
    }
  }
  function closeFollowModal() { followModal.hidden = true; }
  async function openFollowList(type) {
    followModal.hidden = false;
    followModalTitle.textContent = type === "following" ? "Following" : "Followers";
    followList.replaceChildren();
    const loading = document.createElement("div");
    loading.className = "follow-empty";
    loading.textContent = "Loading…";
    followList.appendChild(loading);
    try {
      const data = await followRequest("list", { listType: type });
      followList.replaceChildren();
      if (!data.users.length) {
        const empty = document.createElement("div");
        empty.className = "follow-empty";
        empty.textContent = type === "following" ? "Not following anyone yet." : "No followers yet.";
        followList.appendChild(empty);
        return;
      }
      for (const person of data.users) {
        const row = document.createElement("div");
        row.className = "follow-person";
        const imageUrl = safeUrl(person.pfp);
        if (imageUrl && /^https:\/\//i.test(imageUrl)) {
          const image = document.createElement("img");
          image.alt = "";
          image.loading = "lazy";
          image.src = imageUrl;
          row.appendChild(image);
        } else {
          const fallbackPerson = document.createElement("div");
          fallbackPerson.className = "follow-person-fallback";
          fallbackPerson.textContent = String(person.name || "S").charAt(0).toUpperCase();
          row.appendChild(fallbackPerson);
        }
        const name = document.createElement("span");
        name.className = "follow-person-name";
        name.textContent = String(person.name || "Sawantwadi user");
        row.appendChild(name);
        followList.appendChild(row);
      }
    } catch (_) {
      followList.textContent = "Couldn't load this list. Try again.";
    }
  }
  const profileMenuButton = document.getElementById("profileMenuButton");
  const profileMenu = document.getElementById("profileMenu");
  const profileShareButton = document.getElementById("profileShareButton");
  const profileMenuStatus = document.getElementById("profileMenuStatus");

  function closeProfileMenu() {
    profileMenu.hidden = true;
    profileMenuButton.setAttribute("aria-expanded", "false");
  }
  profileMenuButton.addEventListener("click", () => {
    const opening = profileMenu.hidden;
    profileMenu.hidden = !opening;
    profileMenuButton.setAttribute("aria-expanded", String(opening));
  });
  document.addEventListener("click", event => {
    if (!profileMenu.hidden && !profileMenu.contains(event.target) && !profileMenuButton.contains(event.target)) closeProfileMenu();
  });
  profileShareButton.addEventListener("click", async () => {
    const shareUrl = new URL(location.href);
    shareUrl.search = "";
    shareUrl.searchParams.set("name", String(nameNode.textContent || "Sawantwadi user").trim());
    shareUrl.hash = "";
    const link = shareUrl.toString();
    profileMenuStatus.textContent = "";
    try {
      if (navigator.share) {
        await navigator.share({ title: (nameNode.textContent || "Sawantwadi") + " · Profile", url: link });
        closeProfileMenu();
        return;
      }
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(link);
      } else {
        const field = document.createElement("textarea");
        field.value = link;
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand("copy");
        field.remove();
        if (!copied) throw new Error("Copy unavailable");
      }
      profileMenuStatus.textContent = "Profile link copied";
      profileShareButton.querySelector("span").textContent = "Copied";
      setTimeout(() => { profileShareButton.querySelector("span").textContent = "Share profile"; profileMenuStatus.textContent = ""; }, 1800);
    } catch (error) {
      if (error && error.name === "AbortError") return;
      profileMenuStatus.textContent = "Couldn't copy link. Try again.";
    }
  });

  followButton.addEventListener("click", toggleFollow);
  postStatButton.addEventListener("click", () => {
    const section = document.querySelector(".published-section");
    if (section) section.scrollIntoView({ behavior: "smooth", block: "start" });
  });
  followersButton.addEventListener("click", () => openFollowList("followers"));
  followingButton.addEventListener("click", () => openFollowList("following"));
  followModalClose.addEventListener("click", closeFollowModal);
  followModal.addEventListener("click", event => { if (event.target === followModal) closeFollowModal(); });

  const BATCH_SIZE = 12;
  let posts = [];
  let nextIndex = 0;
  let batchObserver = null;
  let requestId = 0;

  function safeUrl(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    try {
      const url = new URL(raw, location.href);
      return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
    } catch (_) { return ""; }
  }

  function showState(message) {
    root.replaceChildren();
    const state = document.createElement("div");
    state.className = "profile-state";
    state.textContent = message;
    root.appendChild(state);
  }

  function showSkeletons() {
    root.replaceChildren();
    for (let i = 0; i < 9; i++) {
      const skeleton = document.createElement("div");
      skeleton.className = "profile-skeleton";
      root.appendChild(skeleton);
    }
  }

  function kindOf(post) {
    const value = String(post.content_kind || post.contentKind || post.kind || post.type || "").toLowerCase();
    if (value.includes("reel") || value.includes("short")) return "Reel";
    if (value.includes("long")) return "Long form";
    if (value.includes("place")) return "Place";
    return "Post";
  }

  function ratioClass(post) {
    const value = String(post.content_kind || post.contentKind || post.kind || post.type || "").toLowerCase();
    if (value.includes("reel") || value.includes("short")) return "post-card--reel";
    if (value.includes("long")) return "post-card--long-form";
    if (value.includes("place")) return "post-card--place";
    return "post-card--post";
  }

  function createCard(post) {
    const card = document.createElement("a");
    card.className = "post-card " + ratioClass(post);
    const target = safeUrl(post.link);
    card.href = target || "#";
    if (target) {
      card.target = "_blank";
      card.rel = "noopener noreferrer";
    } else {
      card.setAttribute("aria-disabled", "true");
      card.addEventListener("click", event => event.preventDefault());
    }

    const wrap = document.createElement("div");
    wrap.className = "post-image-wrap";
    const imageUrl = safeUrl(post.image);
    if (imageUrl) {
      wrap.classList.add("is-loading");
      const image = document.createElement("img");
      image.className = "post-image";
      image.loading = "lazy";
      image.decoding = "async";
      image.alt = String(post.title || "Post");
      image.onload = function () {
        image.classList.add("is-ready");
        wrap.classList.remove("is-loading");
      };
      image.onerror = function () {
        image.remove();
        wrap.classList.remove("is-loading");
      };
      image.src = imageUrl;
      if (image.complete && image.naturalWidth) {
        image.classList.add("is-ready");
        wrap.classList.remove("is-loading");
      }
      wrap.appendChild(image);
    }

    const kind = document.createElement("span");
    kind.className = "post-kind";
    kind.textContent = kindOf(post);
    wrap.appendChild(kind);

    const title = document.createElement("span");
    title.className = "post-title";
    title.textContent = String(post.title || "Untitled");
    const analytics = document.createElement("span");
    analytics.className = "post-analytics-summary";
    analytics.textContent = Number(post.views || 0).toLocaleString() + " views · " +
      Number(post.likes || 0).toLocaleString() + " likes · " +
      Number(post.shares || 0).toLocaleString() + " shares";
    card.append(wrap, title, analytics);
    return card;
  }

  function appendBatch() {
    if (nextIndex >= posts.length) return;
    if (batchObserver) batchObserver.disconnect();
    const sentinel = root.querySelector(".profile-batch-sentinel");
    if (sentinel) sentinel.remove();

    const end = Math.min(nextIndex + BATCH_SIZE, posts.length);
    const fragment = document.createDocumentFragment();
    for (; nextIndex < end; nextIndex++) fragment.appendChild(createCard(posts[nextIndex]));
    root.appendChild(fragment);

    if (nextIndex < posts.length) {
      const next = document.createElement("div");
      next.className = "profile-batch-sentinel";
      next.style.gridColumn = "1 / -1";
      next.style.height = "1px";
      root.appendChild(next);
      if ("IntersectionObserver" in window) {
        batchObserver = new IntersectionObserver(entries => {
          if (entries.some(entry => entry.isIntersecting)) appendBatch();
        }, { root: null, rootMargin: "500px 0px", threshold: 0 });
        batchObserver.observe(next);
      } else {
        const onScroll = () => {
          if (next.isConnected && next.getBoundingClientRect().top < window.innerHeight + 500) {
            window.removeEventListener("scroll", onScroll);
            appendBatch();
          }
        };
        window.addEventListener("scroll", onScroll, { passive: true });
        onScroll();
      }
    }
  }

  function setName(value) {
    const name = String(value || "").trim() || "Sawantwadi user";
    nameNode.textContent = name;
    if (topNameNode) topNameNode.textContent = name;
    fallback.textContent = name.charAt(0).toUpperCase() || "S";
    // Fit the full username in both the profile header and the page top title.
    for (const node of [nameNode, topNameNode]) {
      if (!node) continue;
      let size = 23;
      node.style.fontSize = size + "px";
      while (node.clientWidth > 0 && node.scrollWidth > node.clientWidth && size > 10) {
        size -= 0.5;
        node.style.fontSize = size + "px";
      }
    }
  }

  function setAvatar(value) {
    const picture = safeUrl(value);
    if (!picture || !/^https:\/\//i.test(picture)) {
      avatar.hidden = true;
      fallback.hidden = false;
      return;
    }
    avatar.onload = function () {
      avatar.hidden = false;
      fallback.hidden = true;
    };
    avatar.onerror = function () {
      avatar.hidden = true;
      fallback.hidden = false;
    };
    avatar.src = picture;
    if (avatar.complete && avatar.naturalWidth) {
      avatar.hidden = false;
      fallback.hidden = true;
    }
  }

  function render(rows, responseData) {
    posts = rows.filter(post =>
      String(post.email || post.author_email || post.authorEmail || post.user_email || post.userEmail || post.creator_email || post.creatorEmail || "").trim().toLowerCase() === email
    );
    posts.sort((a, b) => {
      const da = Date.parse(a.createdOn || a.created_at || a.createdAt || 0) || 0;
      const db = Date.parse(b.createdOn || b.created_at || b.createdAt || 0) || 0;
      return db - da;
    });
    const first = posts[0] || {};
    const profileData = responseData && typeof responseData === "object" ? responseData : {};
    const profileUser = profileData.user || profileData.profile || profileData.account || {};
    // This endpoint provides the post author's display name, not an account username.
    // Use that same author_name for both visible profile labels.
    const authorName = String(
      first.author_name || first.authorName ||
      first.creator_name || first.creatorName ||
      profileData.author_name || profileData.authorName || ""
    ).trim();
    const postPicture = safeUrl(
      profileUser.pfp || profileUser.picture || profileUser.avatar ||
      profileData.pfp || profileData.picture || profileData.avatar ||
      first.author_picture || first.authorPicture || first.creator_avatar || ""
    );
    if (authorName) setName(authorName);
    loadFollowStats();
    if (!params.get("picture") && postPicture) setAvatar(postPicture);
    count.textContent = posts.length.toLocaleString();
    postStatButton.querySelector("strong").textContent = posts.length.toLocaleString();
    root.replaceChildren();
    nextIndex = 0;
    if (batchObserver) batchObserver.disconnect();
    if (!posts.length) {
      showState("No posts yet.");
      return;
    }
    appendBatch();
  }

  async function load() {
    const thisRequest = ++requestId;
    showSkeletons();
    count.textContent = "";
    try {
      const endpoint = sharedName
        ? API + "/media"
        : API + "/posts-by-email?email=" + encodeURIComponent(email);
      const response = await fetch(endpoint, {
        method: "GET",
        headers: { "Accept": "application/json" },
        cache: "no-store"
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      const data = await response.json();
      if (thisRequest !== requestId) return;
      let rows = Array.isArray(data.posts) ? data.posts : Array.isArray(data.places) ? data.places : [];
      if (sharedName) {
        rows = rows.concat(Array.isArray(data.reels) ? data.reels : [], Array.isArray(data.long_forms) ? data.long_forms : []);
        const wanted = sharedName.replace(/\s+/g, " ").trim().toLocaleLowerCase();
        const match = rows.find(post => String(post.author_name || post.authorName || post.creator_name || post.creatorName || "").replace(/\s+/g, " ").trim().toLocaleLowerCase() === wanted);
        email = String(match && (match.email || match.author_email || match.authorEmail || match.user_email || match.userEmail || match.creator_email || match.creatorEmail) || "").trim().toLowerCase();
        if (!email) {
          setName(sharedName);
          count.textContent = "0";
          postStatButton.querySelector("strong").textContent = "0";
          showState("No public posts found for this profile yet.");
          followButton.disabled = true;
          followButton.textContent = "Unavailable";
          return;
        }
      }
      render(rows, data);
    } catch (_) {
      if (thisRequest !== requestId) return;
      count.textContent = "";
      showState("Couldn't load posts. Check your connection and try again.");
    }
  }

  document.getElementById("profileClose").addEventListener("click", function () {
    if (history.length > 1 && document.referrer && new URL(document.referrer).origin === location.origin) {
      history.back();
    } else {
      location.href = "./index.html";
    }
  });

  setName("Profile");
  const initialPicture = params.get("picture") || "";
  if (initialPicture) setAvatar(initialPicture);

  if (!sharedName && (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    showState("This profile link is not valid.");
    count.textContent = "";
    return;
  }
  load();
})();