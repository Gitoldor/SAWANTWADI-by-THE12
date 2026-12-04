


/* =====================================================
   CONFIG
===================================================== */

const CONFIG = {

    BATCH_SIZE:8,

    SEARCH_DELAY:180

};


/* =====================================================
   ELEMENTS
===================================================== */

const feed =

document.getElementById("feed");


const searchInput =

document.getElementById("searchInput");


const searchButton =

document.getElementById("searchButton");


const viewButton =

document.getElementById("viewButton");


const viewIcon =

document.getElementById("viewIcon");


/* =====================================================
   DATA
===================================================== */

const allData =

Array.isArray(

    window.exploreData

)

? window.exploreData

: [];

/* =====================================================
   FEATURED CAROUSEL
===================================================== */
const featuredCarousel =
document.getElementById("featuredCarousel");

function renderFeatured(){
    if(!featuredCarousel) return;
    featuredCarousel.replaceChildren();

    allData.slice(0,4).forEach((item,index)=>{
        const card=document.createElement("article");
        card.className="featured-card";
        card.dataset.id=item.id||"";

        const image=document.createElement("img");
        image.loading=index===0?"eager":"lazy";
        image.decoding="async";
        image.alt=item.title||"";
        image.src=item.image||"";

        const title=document.createElement("div");
        title.className="featured-title";
        title.textContent=item.title||"Explore";

        card.append(image,title);
        featuredCarousel.appendChild(card);
    });
}

featuredCarousel.addEventListener("click",event=>{
    const card=event.target.closest(".featured-card");
    if(!card)return;
    console.log("Open:",card.dataset.id);
});


renderFeatured();

/* =====================================================
   FEATURED CAROUSEL AUTO-ADVANCE
   Manual interaction pauses autoplay for 10 seconds.
===================================================== */
const FEATURED_AUTOPLAY_DELAY = 3600;
const FEATURED_RESUME_DELAY = 10000;
let featuredAutoTimer = null;
let featuredResumeTimer = null;
let featuredAutoMoving = false;

function stopFeaturedAuto(){
    clearTimeout(featuredAutoTimer);
    featuredAutoTimer = null;
}

function scheduleFeaturedAuto(delay=FEATURED_AUTOPLAY_DELAY){
    stopFeaturedAuto();
    if(!featuredCarousel || featuredCarousel.children.length < 2) return;
    featuredAutoTimer = setTimeout(advanceFeatured, delay);
}

function pauseFeaturedForManualUse(){
    stopFeaturedAuto();
    clearTimeout(featuredResumeTimer);
    featuredResumeTimer = setTimeout(()=>{
        scheduleFeaturedAuto(900);
    }, FEATURED_RESUME_DELAY);
}

function advanceFeatured(){
    const cards = Array.from(featuredCarousel.children);
    if(cards.length < 2) return;

    const currentLeft = featuredCarousel.scrollLeft;
    let next = cards.find(card => card.offsetLeft > currentLeft + 8);

    if(!next) next = cards[0];

    featuredAutoMoving = true;
    featuredCarousel.scrollTo({
        left: next.offsetLeft - featuredCarousel.offsetLeft,
        behavior: "smooth"
    });

    setTimeout(()=>{
        featuredAutoMoving = false;
        scheduleFeaturedAuto();
    }, 850);
}

["touchstart","pointerdown","wheel","keydown"].forEach(type=>{
    featuredCarousel.addEventListener(type, pauseFeaturedForManualUse, {passive:true});
});

featuredCarousel.addEventListener("scroll",()=>{
    if(featuredAutoMoving) return;
    pauseFeaturedForManualUse();
},{passive:true});

scheduleFeaturedAuto(2200);



let filteredData =

allData;


let renderedCount = 0;


let currentView =

localStorage.getItem(

    "explore-layout"

)

|| "grid";


let isSearching = false;


/* =====================================================
   CREATE CARD
===================================================== */

function createCard(item,index){


    const card =

    document.createElement("article");


    card.className =

    "card enter";


    card.dataset.id =

    item.id || "";


    card.style.animationDelay =

    Math.min(

        index * 35,

        180

    )

    + "ms";


    const imageBox =

    document.createElement("div");


    imageBox.className =

    "card-image";


    const image =

    document.createElement("img");


    image.loading = "lazy";


    image.decoding = "async";


    image.alt =

    item.title || "";


    image.src =

    item.image || "";


    imageBox.appendChild(image);


    const title =

    document.createElement("div");


    title.className =

    "card-title";


    title.textContent =

    item.title || "Untitled";


    card.appendChild(imageBox);


    card.appendChild(title);


    return card;

}


/* =====================================================
   CLICK DELEGATION
===================================================== */

feed.addEventListener(

    "click",

    event => {


        const card =

        event.target.closest(".card");


        if(!card) return;


        const id =

        card.dataset.id;


        console.log(

            "Open:",

            id

        );


    },

    {passive:true}

);


/* =====================================================
   RENDER
===================================================== */

function render(reset=false){


    if(reset){


        feed.replaceChildren();


        renderedCount = 0;


    }


    if(

        filteredData.length === 0

    ){


        const empty =

        document.createElement("div");


        empty.className = "empty";


        empty.textContent =

        "Nothing found";


        feed.appendChild(empty);


        return;

    }


    const end =

    Math.min(

        renderedCount +

        CONFIG.BATCH_SIZE,

        filteredData.length

    );


    const fragment =

    document.createDocumentFragment();


    for(

        let i = renderedCount;

        i < end;

        i++

    ){


        fragment.appendChild(

            createCard(

                filteredData[i],

                i - renderedCount

            )

        );

    }


    feed.appendChild(fragment);


    renderedCount = end;

}


/* =====================================================
   LOAD MORE
===================================================== */

let scrollPending = false;


window.addEventListener(

    "scroll",

    () => {


        if(scrollPending) return;


        scrollPending = true;


        requestAnimationFrame(

            () => {


                const bottom =

                window.scrollY +

                window.innerHeight;


                const pageHeight =

                document.documentElement

                .scrollHeight;


                if(

                    bottom >=

                    pageHeight - 500

                    &&

                    renderedCount <

                    filteredData.length

                ){


                    render();

                }


                scrollPending = false;

            }

        );

    },

    {passive:true}

);


/* =====================================================
   SEARCH
===================================================== */

let searchTimer;


searchInput.addEventListener(

    "input",

    () => {


        clearTimeout(searchTimer);


        searchTimer =

        setTimeout(

            () => {


                const query =

                searchInput.value

                .trim()

                .toLowerCase();


                if(!query){


                    filteredData =

                    allData;

                }


                else{


                    filteredData =

                    allData.filter(

                        item =>

                        (

                            item.title || ""

                        )

                        .toLowerCase()

                        .includes(query)

                    );

                }


                render(true);

            },

            CONFIG.SEARCH_DELAY

        );

    }

);


/* =====================================================
   SEARCH TOGGLE
===================================================== */

function toggleSearch(){


    isSearching =

    !isSearching;


    document.body.classList.toggle(

        "searching",

        isSearching

    );


    if(isSearching){


        requestAnimationFrame(

            () => {


                searchInput.focus();

            }

        );

    }


    else{


        searchInput.value = "";


        filteredData =

        allData;


        render(true);

    }

}


searchButton.addEventListener(

    "click",

    toggleSearch

);


/* =====================================================
   VIEW SWITCH
===================================================== */

function setView(view){


    currentView = view;


    localStorage.setItem(

        "explore-layout",

        view

    );


    feed.animate(

        [

            {

                opacity:.7,

                transform:"scale(.985)"

            },

            {

                opacity:1,

                transform:"scale(1)"

            }

        ],

        {

            duration:350,

            easing:

            "cubic-bezier(.16,1.35,.3,1)"

        }

    );


    feed.classList.toggle(

        "list",

        view === "list"

    );


    updateViewIcon();

}


function updateViewIcon(){


    if(

        currentView === "grid"

    ){


        viewIcon.innerHTML = `

            <path d="M6 7H19"/>
            <path d="M6 12H19"/>
            <path d="M6 17H19"/>

            <path d="M3 7H3.01"/>
            <path d="M3 12H3.01"/>
            <path d="M3 17H3.01"/>

        `;

    }


    else{


        viewIcon.innerHTML = `

            <rect
            x="4"
            y="4"
            width="6"
            height="6"
            rx="1"/>

            <rect
            x="14"
            y="4"
            width="6"
            height="6"
            rx="1"/>

            <rect
            x="4"
            y="14"
            width="6"
            height="6"
            rx="1"/>

            <rect
            x="14"
            y="14"
            width="6"
            height="6"
            rx="1"/>

        `;

    }

}


viewButton.addEventListener(

    "click",

    () => {


        setView(

            currentView === "grid"

            ? "list"

            : "grid"

        );

    }

);


/* =====================================================
   ESCAPE
===================================================== */

document.addEventListener(

    "keydown",

    event => {


        if(

            event.key === "Escape"

            &&

            isSearching

        ){


            toggleSearch();

        }

    }

);


/* =====================================================
   START
===================================================== */

setView(

    currentView

);


render();


