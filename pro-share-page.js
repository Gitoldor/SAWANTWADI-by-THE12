
    (function () {
      "use strict";
      const $ = (id) => document.getElementById(id);
      const params = new URLSearchParams(location.search);
      const encodedProfile = params.get("profile");
      let shareUrl = "";

      function encodeProfile(profile) {
        const bytes = new TextEncoder().encode(JSON.stringify(profile));
        let binary = "";
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
      }

      function decodeProfile(value) {
        const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
        const padded = base64 + "=".repeat((4 - base64.length % 4) % 4);
        const binary = atob(padded);
        const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
        return JSON.parse(new TextDecoder().decode(bytes));
      }

      function setProfile(profile) {
        $("profileCard").classList.remove("hidden");
        const name = String(profile.name || "Sho1re1 user").trim().slice(0, 48);
        const tierNames = {
          PRO_7D: "PRO",
          MAX_30D: "MAX",
          BUSINESS_PRO: "BUSINESS PRO",
          BUSINESS_MAX: "BUSINESS MAX",
        };
        const tier = tierNames[profile.planId] || "PRO";
        $("tierTitle").textContent = tier;
        $("claimTier").textContent = tier + " Sawantwadi user";
        $("pageEyebrow").textContent = "Share your " + tier + " page";
        $("displayName").textContent = name || "Sho1re1 user";
        $("claimName").textContent = name || "This user";
        $("email").textContent = String(profile.email || "");
        if (profile.email) loadUserPosts(String(profile.email), name);
        $("avatar").src = profile.picture || "data:image/svg+xml," + encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#292929"/><circle cx="100" cy="75" r="38" fill="#777"/><path d="M25 200c5-48 34-72 75-72s70 24 75 72" fill="#777"/></svg>'
        );
      }

      async function loadUserPosts(email, name) {
        const section = $("postsSection");
        const grid = $("postsGrid");
        section.classList.remove("hidden");
        $("postsHeading").textContent = "Posts by " + (name || email);
        grid.replaceChildren();
        const empty = document.createElement("p");
        empty.className = "posts-empty";
        empty.textContent = "Loading posts…";
        grid.appendChild(empty);
        try {
          const response = await fetch("https://sawantwadi-read-api.onrender.com/posts-by-email?email=" + encodeURIComponent(email), {
            method: "GET",
            headers: { "Accept": "application/json" },
            cache: "no-store"
          });
          if (!response.ok) throw new Error("Posts could not be loaded");
          const data = await response.json();
          const posts = Array.isArray(data.places) ? data.places : [];
          const matches = posts.filter(post =>
            String(post.email || "").trim().toLowerCase() === String(email).trim().toLowerCase()
          );
          grid.replaceChildren();
          if (!matches.length) {
            empty.textContent = "No posts linked to this email yet.";
            grid.appendChild(empty);
            return;
          }
          const visiblePosts = matches.slice(0, 5);
          visiblePosts.forEach(post => {
            const rawLink = String(post.link || "").trim();
            let target = "";
            try {
              const parsed = new URL(rawLink, location.href);
              if (parsed.protocol === "https:" || parsed.protocol === "http:") target = parsed.href;
            } catch (_) {}
            const card = document.createElement("a");
            card.className = "post-card";
            card.href = target || "#";
            if (target) {
              card.target = "_blank";
              card.rel = "noopener noreferrer";
            } else {
              card.addEventListener("click", event => event.preventDefault());
              card.setAttribute("aria-disabled", "true");
            }
            const image = document.createElement("img");
            image.loading = "lazy";
            image.decoding = "async";
            image.alt = String(post.title || "Post");
            image.src = String(post.image || "");
            const title = document.createElement("span");
            title.className = "post-title";
            title.textContent = String(post.title || "Untitled post");
            card.append(image, title);
            grid.appendChild(card);
          });

          // The sixth tile opens every email-linked post on the main map.
          const payload = {
            v: 1,
            title: "Posts by " + (name || email),
            ids: matches.map(post => String(post.id)).filter(Boolean)
          };
          const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))))
            .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
          const mapUrl = new URL("index.html", location.href);
          mapUrl.search = "";
          mapUrl.searchParams.set("collection", encoded);

          const mapCard = document.createElement("a");
          mapCard.className = "map-post-card";
          mapCard.href = mapUrl.href;
          mapCard.innerHTML = '<span class="map-post-icon" aria-hidden="true">⌖</span><span class="map-post-label">Open posts in map</span><span class="map-post-sub">See all ' + matches.length + ' posts on the main map</span>';
          grid.appendChild(mapCard);
        } catch (_) {
          grid.replaceChildren();
          empty.textContent = "Posts are temporarily unavailable.";
          grid.appendChild(empty);
        }
      }

      function setStatus(message) {
        $("status").textContent = message || "";
      }

      async function createOwnerPage() {
        let user = null;
        try { user = JSON.parse(localStorage.getItem("sho1re1_google_profile_v1") || "null"); } catch (_) {}
        if (!user || !user.email) {
          $("displayName").textContent = "Sign in required";
          $("claimName").textContent = "This profile";
          setStatus("Sign in to your Google account in Sho1re1, then reopen this page.");
          return;
        }
        let planId = "";
        try {
          const credential = window.Sho1re1Auth && window.Sho1re1Auth.getCredential();
          if (credential) {
            const response = await fetch("https://sho1re1-payments.onrender.com/api/subscription", {
              method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json" },
              body: JSON.stringify({ credential })
            });
            const data = await response.json();
            const personal = data && Array.isArray(data.subscriptions) ? data.subscriptions.filter(item => item.family === "PERSONAL") : [];
            if (response.ok && personal.length) {
              planId = personal.some(item => item.planId === "MAX_30D") ? "MAX_30D" : "PRO_7D";
            }
          }
        } catch (_) {
          // Fail closed: do not use an unauthenticated email-only status fallback.
        }
        if (!planId) {
          $("displayName").textContent = String(user.displayName || user.email);
          $("claimName").textContent = "This profile";
          setStatus("An active PRO or MAX membership is required to create a share page.");
          return;
        }
        const name = String(user.displayName || user.googleName || user.email.split("@")[0]).trim();
        const profile = { name: name || user.email.split("@")[0], email: String(user.email), picture: String(user.picture || ""), planId };
        setProfile(profile);
        $("ownerActions").classList.remove("hidden");
        const url = new URL("pro-share.html", location.href);
        url.search = "";
        url.searchParams.set("profile", encodeProfile(profile));
        shareUrl = url.href;
        $("shareButton").disabled = false;
        $("copyButton").disabled = false;
        setStatus("Your " + (planId === "MAX_30D" ? "MAX" : "PRO") + " share link is ready.");
      }

      async function prepareShareUrl() {
        if (!shareUrl) return "";
        const composer = window.Sho1re1ShareMessage;
        if (!composer) return shareUrl;
        const customMessage = await composer.ask();
        if (customMessage === null) return "";
        return composer.decorateUrl(shareUrl, customMessage);
      }

      async function copyLink(preparedUrl) {
        const outgoingUrl = preparedUrl || await prepareShareUrl();
        if (!outgoingUrl) return;
        try {
          await navigator.clipboard.writeText(outgoingUrl);
          setStatus("Link copied.");
        } catch (_) {
          const field = document.createElement("textarea");
          field.value = outgoingUrl;
          field.style.position = "fixed";
          field.style.opacity = "0";
          document.body.appendChild(field);
          field.select();
          try {
            document.execCommand("copy");
            setStatus("Link copied.");
          } catch (_) {
            setStatus("Copy isn't available here. Use Share instead.");
          }
          field.remove();
        }
      }

      $("copyButton").addEventListener("click", () => copyLink());
      $("shareButton").addEventListener("click", async function () {
        if (!shareUrl) return;
        const outgoingUrl = await prepareShareUrl();
        if (!outgoingUrl) return;
        if (navigator.share) {
          try {
            await navigator.share({
              title: "My Sho1re1 PRO profile",
              text: "I'm a PRO Sawantwadi user on Sho1re1.",
              url: outgoingUrl
            });
          } catch (error) {
            if (error && error.name !== "AbortError") {
              setStatus("Sharing wasn't available. You can copy the link instead.");
            }
          }
        } else {
          await copyLink(outgoingUrl);
        }
      });

      if (encodedProfile) {
        $("pageEyebrow").textContent = "Sho1re1 · Sawantwadi";
        $("ownerActions").classList.add("hidden");
        try {
          const profile = decodeProfile(encodedProfile);
          if (!profile || typeof profile.email !== "string" || typeof profile.name !== "string") {
            throw new Error("Invalid profile data");
          }
          setProfile(profile);
          setStatus("");
        } catch (_) {
          $("displayName").textContent = "Invalid profile link";
          $("claimName").textContent = "This profile";
          setStatus("The profile information in this link could not be read.");
        }
      } else {
        $("pageEyebrow").textContent = "Share your PRO page";
        createOwnerPage();
      }
    })();
  