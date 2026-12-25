

    function getAnalyticsDB() {

      return new Promise((resolve, reject) => {

        const request = indexedDB.open("AnalyticsDB", 4);

        request.onupgradeneeded = (e) => {

          const db = e.target.result;

          if (!db.objectStoreNames.contains("interactions")) {

            db.createObjectStore(
              "interactions",
              {
                keyPath: "id",
                autoIncrement: true
              }
            );

          }

          if (!db.objectStoreNames.contains("bookmarks")) {

            db.createObjectStore(
              "bookmarks",
              {
                keyPath: "mediaId"
              }
            );

          }

        };

        request.onsuccess = (e) => resolve(e.target.result);

        request.onerror = (e) => reject(e.target.error);

      });

    }


    async function logInteraction(mediaId, type) {

      try {

        const db = await getAnalyticsDB();

        const tx = db.transaction(
          "interactions",
          "readwrite"
        );

        tx.objectStore("interactions").add({

          mediaId: mediaId,
          type: type,
          timestamp: new Date().toISOString()

        });

      } catch (err) {

        console.error(
          "Failed to log interaction",
          err
        );

      }

    }


    async function toggleBookmarkInDB(mediaId) {

      try {

        const db = await getAnalyticsDB();

        const tx = db.transaction(
          "bookmarks",
          "readwrite"
        );

        const store = tx.objectStore("bookmarks");

        return new Promise((resolve) => {

          const checkReq = store.get(mediaId);

          checkReq.onsuccess = () => {

            if (checkReq.result) {

              store.delete(mediaId);

              logInteraction(
                mediaId,
                'bookmark_removed'
              );

              resolve(false);

            } else {

              store.put({

                mediaId: mediaId,
                timestamp: new Date().toISOString()

              });

              logInteraction(
                mediaId,
                'bookmark_added'
              );

              resolve(true);

            }

          };

        });

      } catch (err) {

        console.error(
          "Failed to update bookmark",
          err
        );

        return false;

      }

    }


    async function getSavedBookmarks() {

      try {

        const db = await getAnalyticsDB();

        return new Promise((resolve) => {

          const tx = db.transaction(
            "bookmarks",
            "readonly"
          );

          const store = tx.objectStore("bookmarks");

          const getAll = store.getAll();

          getAll.onsuccess = () => {

            resolve(
              (getAll.result || [])
                .map(b => b.mediaId)
            );

          };

          getAll.onerror = () => resolve([]);

        });

      } catch (err) {

        return [];

      }

    }


    function getThumbnailFromUrl(urlString, preferredThumbnail) {

      if (preferredThumbnail) return preferredThumbnail;

      if (!urlString) {
        return 'https://picsum.photos/400/225';
      }

      let videoId = '';

      if (urlString.includes('/shorts/')) {

        videoId =
          urlString
            .split('/shorts/')[1];

      } else if (urlString.includes('v=')) {

        videoId =
          urlString
            .split('v=')[1]
            .split('&')[0];

      } else {

        videoId =
          urlString
            .split('/')
            .pop();

      }

      return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;

    }


    document.addEventListener(
      "DOMContentLoaded",
      async () => {
        await window.Sho1re1MediaReady;

        const mainFeed =
          document.getElementById("main-feed");

        const sentinel =
          document.getElementById("sentinel");


        const dataset =
          (
            typeof mediaData !== 'undefined' &&
            Array.isArray(mediaData)
          )
            ? mediaData
            : [];


        const savedIds =
          new Set(
            await getSavedBookmarks()
          );


        const videos =
          dataset.filter(
            item => item.type === 'video'
          );

        const requestedVideoId =
          new URLSearchParams(window.location.search).get('video');

        if (requestedVideoId) {
          const requestedIndex = videos.findIndex(
            item => String(item.id) === String(requestedVideoId)
          );
          if (requestedIndex > 0) {
            videos.unshift(videos.splice(requestedIndex, 1)[0]);
          }
        }


        const shorts =
          dataset.filter(
            item => item.type === 'shorts'
          );


        let videoIndex = 0;

        let shortsIndex = 0;

        let stage = 0;

        let isLoading = false;


        /*
        ========================================================
        VIDEO CARD
        ========================================================
        */

        function createVideoCard(item) {

          const card =
            document.createElement('a');


          /*
          IMPORTANT:

          item.href = where the card goes.

          item.url = still used for the
          YouTube thumbnail below.
          */

          card.href =
            item.href ||
            item.url ||
            '#';


          card.className =
            'video-card';


          card.setAttribute('data-id',item.id);
          card.setAttribute('data-analytics-id',String(item.sourceId||item.id));


          const isSaved =
            savedIds.has(item.id);


          card.innerHTML = `

            <div
              class="video-thumbnail-box"
              style="background-image: url('${getThumbnailFromUrl(item.url, item.thumbnail)}')"
            >

              <button
                class="save-btn ${isSaved ? 'saved' : ''}"
                data-id="${item.id}"
              >

                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="${isSaved ? 'currentColor' : 'none'}"
                  stroke="currentColor"
                  stroke-width="2"
                >

                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>

                </svg>

              </button>
                <div class="media-analytics-actions"><button type="button" class="post-like-btn" aria-label="Like post">♡</button><button type="button" class="post-share-btn" aria-label="Share post">↗</button></div>
              </div>
              <div class="media-analytics-counts">${Number(item.views||0).toLocaleString()} views · ${Number(item.likes||0).toLocaleString()} likes · ${Number(item.shares||0).toLocaleString()} shares</div>
            </div>

            <div class="video-meta">

              <div
                class="channel-avatar"
                style="background-image: url('${item.creatorAvatar || 'https://picsum.photos/40/40'}')"
              ></div>


              <div class="video-details">

                <span class="video-title">
                  ${item.title}
                </span>

                <span class="video-subtext">
                  ${item.creator || 'Creator'} • 12K views • 2 days ago
                </span>

              </div>

            </div>

          `;


          card.addEventListener('click',e=>{
              if(e.target.closest('.save-btn,.post-like-btn,.post-share-btn')){
                return;
              }

              logInteraction(
                item.id,
                'click'
              );

            }
          );


          const saveBtn =
            card.querySelector('.save-btn');


          saveBtn.addEventListener(
            'click',
            async (e) => {

              e.preventDefault();

              e.stopPropagation();


              const activeState =
                await toggleBookmarkInDB(
                  item.id
                );


              saveBtn.classList.toggle(
                'saved',
                activeState
              );


              saveBtn
                .querySelector('svg')
                .setAttribute(
                  'fill',
                  activeState
                    ? 'currentColor'
                    : 'none'
                );


              if (activeState) {

                savedIds.add(
                  item.id
                );

              } else {

                savedIds.delete(
                  item.id
                );

              }

            }
          );
          const like=card.querySelector('.post-like-btn');
          const share=card.querySelector('.post-share-btn');
          const counts=card.querySelector('.media-analytics-counts');
          if(like)like.addEventListener('click',async e=>{e.preventDefault();e.stopPropagation();like.disabled=true;try{const d=await window.Sho1re1PostAnalytics.track(item.sourceId||item.id,like.classList.contains('is-liked')?'unlike':'like');like.classList.toggle('is-liked',!!Number(d.liked));if(counts)counts.textContent=Number(d.views||0).toLocaleString()+' views · '+Number(d.likes||0).toLocaleString()+' likes · '+Number(d.shares||0).toLocaleString()+' shares';}catch(_){}finally{like.disabled=false;}});
          if(share)share.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();window.Sho1re1PostAnalytics.track(item.sourceId||item.id,'share').then(d=>{if(counts)counts.textContent=Number(d.views||0).toLocaleString()+' views · '+Number(d.likes||0).toLocaleString()+' likes · '+Number(d.shares||0).toLocaleString()+' shares';}).catch(()=>{});const url=item.href||item.url;if(navigator.share)navigator.share({title:item.title||'Shared post',url}).catch(()=>{});else if(navigator.clipboard)navigator.clipboard.writeText(url).catch(()=>{});});
          return card;

        }


        /*
        ========================================================
        SHORTS
        ========================================================
        */

        function createShortsGridSection(
          shortsChunk
        ) {

          const section =
            document.createElement('div');


          const sectionHeader = `

            <div class="shorts-section-title">

              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="#FF0000"
              >

                <path d="M17.77 10.32l-1.2-.5L18 8.6a3.6 3.6 0 00-1.87-6.75 3.58 3.58 0 00-1.63.4l-6.8 3.88a3.6 3.6 0 001.27 6.75l1.2.5L8 14.6a3.6 3.6 0 001.87 6.75c.56 0 1.1-.14 1.63-.4l6.8-3.88a3.6 3.6 0 00-1.27-6.75z"/>

              </svg>

              <span>Shorts</span>

            </div>

          `;


          const grid =
            document.createElement('div');


          grid.className =
            'shorts-grid';


          shortsChunk.forEach(
            item => {

              const shortCard =
                document.createElement('a');


/*
              Shorts continue to use
              shorts2.html?id=...
              */

              shortCard.href =
                `media-short-player.html?id=${encodeURIComponent(item.id)}`;


              shortCard.className =
                'short-card';


                            /*
              Shorts continue to use
              shorts2.html?id=...
              */

              shortCard.href =
                `media-short-player.html?id=${encodeURIComponent(item.id)}`;


              shortCard.className =
                'short-card';


              shortCard.setAttribute('data-id',item.id);
              shortCard.setAttribute('data-analytics-id',String(item.sourceId||item.id));


              shortCard.style.backgroundImage =
                `url('${getThumbnailFromUrl(item.url, item.thumbnail)}')`;


              shortCard.innerHTML = `<div class="card-bottom">${item.title}</div><div class="media-analytics-actions"><button type="button" class="post-like-btn" aria-label="Like post">♡</button><button type="button" class="post-share-btn" aria-label="Share post">↗</button></div><div class="media-analytics-counts">${Number(item.views||0).toLocaleString()} views · ${Number(item.likes||0).toLocaleString()} likes · ${Number(item.shares||0).toLocaleString()} shares</div>`;


              shortCard.addEventListener('click',e=>{
                if(e.target.closest('.post-like-btn,.post-share-btn'))return;
                logInteraction(item.id,'click');
              });
              const like=shortCard.querySelector('.post-like-btn');const share=shortCard.querySelector('.post-share-btn');const counts=shortCard.querySelector('.media-analytics-counts');
              like.addEventListener('click',async e=>{e.preventDefault();e.stopPropagation();like.disabled=true;try{const d=await window.Sho1re1PostAnalytics.track(item.sourceId||item.id,like.classList.contains('is-liked')?'unlike':'like');like.classList.toggle('is-liked',!!Number(d.liked));counts.textContent=Number(d.views||0).toLocaleString()+' views · '+Number(d.likes||0).toLocaleString()+' likes · '+Number(d.shares||0).toLocaleString()+' shares';}catch(_){}finally{like.disabled=false;}});
              share.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();window.Sho1re1PostAnalytics.track(item.sourceId||item.id,'share').then(d=>{counts.textContent=Number(d.views||0).toLocaleString()+' views · '+Number(d.likes||0).toLocaleString()+' likes · '+Number(d.shares||0).toLocaleString()+' shares';}).catch(()=>{});const url=item.href||item.url;if(navigator.share)navigator.share({title:item.title||'Shared post',url}).catch(()=>{});else if(navigator.clipboard)navigator.clipboard.writeText(url).catch(()=>{});});


              grid.appendChild(
                shortCard
              );

            }
          );


          section.innerHTML =
            sectionHeader;


          section.appendChild(
            grid
          );


          return section;

        }


        /*
        ========================================================
        VIEW TRACKING
        ========================================================
        */

        const viewObserver =
          new IntersectionObserver(
            (entries) => {

              entries.forEach(
                entry => {

                  if (
                    entry.isIntersecting
                  ) {

                    const id =
                      entry.target
                        .getAttribute(
                          'data-id'
                        );


                    if (id) {
                      logInteraction(id,'view');
                      const analyticsId=entry.target.getAttribute('data-analytics-id')||id;
                      if(window.Sho1re1PostAnalytics)window.Sho1re1PostAnalytics.track(analyticsId,'view').then(d=>{const counts=entry.target.querySelector('.media-analytics-counts');if(counts)counts.textContent=Number(d.views||0).toLocaleString()+' views · '+Number(d.likes||0).toLocaleString()+' likes · '+Number(d.shares||0).toLocaleString()+' shares';}).catch(()=>{});
                    }

                  }

                }
              );

            },
            {
              threshold: 0.5
            }
          );


        /*
        ========================================================
        INFINITE FEED
        ========================================================
        */

        function loadNextBatch() {

          if (isLoading) {
            return;
          }


          if (
            videoIndex >= videos.length &&
            shortsIndex >= shorts.length
          ) {

            sentinelObserver.disconnect();

            sentinel.remove();

            return;

          }


          isLoading = true;


          if (stage === 0) {

            if (
              videoIndex < videos.length
            ) {

              const v =
                videos[videoIndex++];


              const node =
                createVideoCard(v);


              mainFeed.insertBefore(
                node,
                sentinel
              );


              viewObserver.observe(
                node
              );

            }


            stage = 1;

          }


          else if (stage === 1) {

            const chunk =
              shorts.slice(
                shortsIndex,
                shortsIndex + 6
              );


            if (chunk.length > 0) {

              shortsIndex +=
                chunk.length;


              const gridNode =
                createShortsGridSection(
                  chunk
                );


              mainFeed.insertBefore(
                gridNode,
                sentinel
              );


              gridNode
                .querySelectorAll(
                  '.short-card'
                )
                .forEach(
                  sc =>
                    viewObserver.observe(sc)
                );

            }


            stage = 2;

          }


          else if (stage === 2) {

            const chunk =
              videos.slice(
                videoIndex,
                videoIndex + 4
              );


            if (chunk.length > 0) {

              videoIndex +=
                chunk.length;


              chunk.forEach(
                v => {

                  const node =
                    createVideoCard(v);


                  mainFeed.insertBefore(
                    node,
                    sentinel
                  );


                  viewObserver.observe(
                    node
                  );

                }
              );

            }


            stage = 1;

          }


          isLoading = false;

        }


        /*
        ========================================================
        SENTINEL OBSERVER
        ========================================================
        */

        const sentinelObserver =
          new IntersectionObserver(
            (entries) => {

              if (
                entries[0].isIntersecting &&
                !isLoading
              ) {

                loadNextBatch();


                if (
                  mainFeed.scrollHeight <=
                  mainFeed.clientHeight + 100
                ) {

                  loadNextBatch();

                }

              }

            },
            {
              root: mainFeed,
              rootMargin: '150px'
            }
          );


        sentinelObserver.observe(
          sentinel
        );

      }
    );
    