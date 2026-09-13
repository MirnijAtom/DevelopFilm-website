// initialization

const RESPONSIVE_WIDTH = 1024

let isHeaderCollapsed = window.innerWidth < RESPONSIVE_WIDTH
const collapseBtn = document.getElementById("collapse-btn")
const collapseHeaderItems = document.getElementById("collapsed-header-items")



function onHeaderClickOutside(e) {

    if (!collapseHeaderItems.contains(e.target)) {
        toggleHeader()
    }

}


function toggleHeader() {
    if (isHeaderCollapsed) {
        collapseHeaderItems.classList.add("opacity-100",)
        collapseHeaderItems.style.width = "60vw"
        collapseBtn.classList.remove("bi-list")
        collapseBtn.classList.add("bi-x", "max-lg:tw-fixed", "tw-text-white")
        collapseBtn.setAttribute("aria-expanded", "true")
        isHeaderCollapsed = false

        setTimeout(() => window.addEventListener("click", onHeaderClickOutside), 1)

    } else {
        collapseHeaderItems.classList.remove("opacity-100")
        collapseHeaderItems.style.width = "0vw"
        collapseBtn.classList.remove("bi-x", "max-lg:tw-fixed", "tw-text-white")
        collapseBtn.classList.add("bi-list")
        collapseBtn.setAttribute("aria-expanded", "false")
        isHeaderCollapsed = true
        window.removeEventListener("click", onHeaderClickOutside)

    }
}

function responsive() {
    if (window.innerWidth > RESPONSIVE_WIDTH) {
        collapseHeaderItems.style.width = ""
        collapseHeaderItems.classList.remove("opacity-100")
        collapseBtn.classList.remove("bi-x", "max-lg:tw-fixed", "tw-text-white")
        collapseBtn.classList.add("bi-list")
        collapseBtn.setAttribute("aria-expanded", "false")
        isHeaderCollapsed = false

    } else {
        collapseHeaderItems.style.width = "0vw"
        collapseHeaderItems.classList.remove("opacity-100")
        collapseBtn.classList.remove("bi-x", "max-lg:tw-fixed", "tw-text-white")
        collapseBtn.classList.add("bi-list")
        collapseBtn.setAttribute("aria-expanded", "false")
        isHeaderCollapsed = true
    }
}

window.addEventListener("resize", responsive)


const countriesContainer = document.querySelector(".countries-container")
const placeContainer = document.querySelector(".places-container")

function duplicateItems(container, copies) {
    const originalItems = Array.from(container.children)

    for (let copy = 1; copy < copies; copy += 1) {
        originalItems.forEach((item) => container.appendChild(item.cloneNode(true)))
    }
}

duplicateItems(countriesContainer, 2)
duplicateItems(placeContainer, 3)



const faqAccordion = document.querySelectorAll('.faq-accordion')

faqAccordion.forEach(function (btn) {
    btn.addEventListener('click', function () {
        this.classList.toggle('active')
        const isExpanded = this.getAttribute('aria-expanded') === 'true'
        this.setAttribute('aria-expanded', String(!isExpanded))

        const content = document.getElementById(this.getAttribute('aria-controls'))

        if (content.style.maxHeight === '200px') {
            content.style.maxHeight = '0px'
            content.style.padding = '0px 18px'

        } else {
            content.style.maxHeight = '200px'
            content.style.padding = '20px 18px'
        }
    })
})



// ------------- reveal section animations ---------------

if (typeof gsap !== "undefined" && typeof ScrollTrigger !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    gsap.registerPlugin(ScrollTrigger)

    gsap.to(".reveal-up", {
        opacity: 0,
        y: "100%",
    })

    gsap.fromTo(".slide-in", {
        y: "100%"
    }, {
        y: "0%",
        duration: 1,
    })

    const sections = gsap.utils.toArray("section")

    sections.forEach((sec) => {
        const revealUptimeline = gsap.timeline({paused: true,
                                                scrollTrigger: {
                                                                trigger: sec,
                                                                start: "10% 80%",
                                                                end: "20% 90%",
                                                            }})

        revealUptimeline.to(sec.querySelectorAll(".reveal-up"), {
            opacity: 1,
            duration: 0.8,
            y: "0%",
            stagger: 0.2,
        })
    })
}
