import { readFile, mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(scriptDirectory, "..")
const dataPath = path.join(projectRoot, "data", "devtimes.json")
const outputRoot = path.join(projectRoot, "developing-times")
const siteUrl = "https://developfilm.app"
const rawData = JSON.parse(await readFile(dataPath, "utf8"))
const filmReferences = JSON.parse(await readFile(path.join(projectRoot, "data", "film-references.json"), "utf8"))

function escapeHtml(value) {
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;")
}

function safeJson(value) {
    return JSON.stringify(value, null, 2).replaceAll("<", "\\u003c")
}

function slugify(value) {
    return value
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/&/g, " and ")
        .replace(/\+/g, " plus ")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
}

function sortNaturally(left, right) {
    return left.localeCompare(right, "en", { numeric: true, sensitivity: "base" })
}

function mergeFilmEntries(entries) {
    const mergedSpeeds = {}

    for (const entry of entries) {
        for (const [speed, speedData] of Object.entries(entry.data.speeds ?? {})) {
            mergedSpeeds[speed] ??= { developers: {} }

            for (const [developer, developerData] of Object.entries(speedData.developers ?? {})) {
                mergedSpeeds[speed].developers[developer] ??= { dilutions: {} }

                for (const [dilution, recipe] of Object.entries(developerData.dilutions ?? {})) {
                    mergedSpeeds[speed].developers[developer].dilutions[dilution] ??= recipe
                }
            }
        }
    }

    return mergedSpeeds
}

function getFilms() {
    const films = []

    for (const [producer, producerData] of Object.entries(rawData.producers ?? {})) {
        const groupedFilms = new Map()

        for (const [filmName, filmData] of Object.entries(producerData.films ?? {})) {
            const normalizedName = filmName.trim().toLocaleLowerCase("en")
            const existing = groupedFilms.get(normalizedName) ?? []
            existing.push({ name: filmName, data: filmData })
            groupedFilms.set(normalizedName, existing)
        }

        for (const entries of groupedFilms.values()) {
            const preferredName = entries
                .map((entry) => entry.name)
                .sort((left, right) => left.localeCompare(right))[0]

            films.push({
                producer,
                producerSlug: slugify(producer),
                name: preferredName,
                filmSlug: slugify(preferredName),
                speeds: mergeFilmEntries(entries),
            })
        }
    }

    return films.sort((left, right) =>
        sortNaturally(left.producer, right.producer) || sortNaturally(left.name, right.name)
    )
}

function getRecipeRows(film) {
    const rows = []

    for (const [speed, speedData] of Object.entries(film.speeds)) {
        for (const [developer, developerData] of Object.entries(speedData.developers ?? {})) {
            for (const [dilution, recipe] of Object.entries(developerData.dilutions ?? {})) {
                rows.push({ speed, developer, dilution, ...recipe })
            }
        }
    }

    return rows
}

function formatTime(minutes) {
    const totalSeconds = Math.round(Number(minutes) * 60)
    const wholeMinutes = Math.floor(totalSeconds / 60)
    const seconds = totalSeconds % 60
    return `${wholeMinutes}:${String(seconds).padStart(2, "0")}`
}

function pageShell({ title, description, canonical, body, structuredData }) {
    const structuredDataMarkup = structuredData
        ? `\n  <script type="application/ld+json">${safeJson(structuredData)}</script>`
        : ""

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="robots" content="index, follow" />
  <link rel="canonical" href="${escapeHtml(canonical)}" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(canonical)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="DevelopFilm" />
  <meta name="twitter:card" content="summary" />
  <link rel="icon" type="image/png" href="/assets/logo/logoColor.png" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Ubuntu:wght@300;400;500;700&amp;display=swap" />
  <link rel="stylesheet" href="/css/tailwind-build.css" />
  <link rel="stylesheet" href="/css/index.css" />${structuredDataMarkup}
</head>
<body class="development-page">
  <header class="development-header">
    <a class="development-brand" href="/" aria-label="DevelopFilm home">
      <img src="/assets/logo/logo%20black2.svg" alt="" width="44" height="44" />
      <span>DevelopFilm</span>
    </a>
    <nav aria-label="Primary navigation">
      <a href="/">Home</a>
      <a href="/developing-times/">Development times</a>
      <a href="https://apps.apple.com/us/app/developfilm-darkroom-lab/id6749870154">Download</a>
    </nav>
  </header>
${body}
  <footer class="development-footer">
    <a href="/">DevelopFilm</a>
    <nav aria-label="Legal">
      <a href="/privacy.html">Privacy</a>
      <a href="/impressum.html">Impressum</a>
    </nav>
  </footer>
</body>
</html>
`
}

function breadcrumbStructuredData(items) {
    return {
        "@type": "BreadcrumbList",
        itemListElement: items.map((item, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: item.name,
            item: item.url,
        })),
    }
}

function renderFilmPage(film, allFilms) {
    const rows = getRecipeRows(film)
    const developers = new Set(rows.map((row) => row.developer))
    const speedKeys = Object.keys(film.speeds).sort(sortNaturally)
    const canonical = `${siteUrl}/developing-times/${film.producerSlug}/${film.filmSlug}/`
    const reference = filmReferences[`${film.producerSlug}/${film.filmSlug}`]
    const filmLabel = `${film.producer} ${reference?.displayName ?? film.name}`
    const title = `${filmLabel} Development Times | DevelopFilm`
    const description = `Darkroom development chart for ${filmLabel}. Compare developers, dilutions and times for exposure ${speedKeys.length === 1 ? "index" : "indices"} ${speedKeys.join(", ")}.`
    const speedLinks = speedKeys.length > 1
        ? `<nav class="development-jump-links" aria-label="Jump to an exposure index">${speedKeys
            .map((speed) => `<a href="#speed-${escapeHtml(speed)}">EI ${escapeHtml(speed)}</a>`).join("")}</nav>`
        : ""
    const referenceMarkup = reference
        ? `<p>${escapeHtml(reference.context)} <a href="${escapeHtml(reference.url)}">${escapeHtml(reference.label)}</a>.</p>`
        : ""
    const relatedFilms = allFilms
        .filter((candidate) => candidate.producer === film.producer && candidate.filmSlug !== film.filmSlug)
        .slice(0, 6)
    const speedSections = speedKeys.map((speed) => {
        const speedRows = rows
            .filter((row) => row.speed === speed)
            .sort((left, right) =>
                sortNaturally(left.developer, right.developer) || sortNaturally(left.dilution, right.dilution)
            )
        const rowMarkup = speedRows.map((row) => {
            const totalSeconds = Math.round(Number(row.time) * 60)
            return `
              <tr>
                <th scope="row">${escapeHtml(row.developer)}</th>
                <td>${escapeHtml(row.dilution)}</td>
                <td><time datetime="PT${totalSeconds}S">${formatTime(row.time)}</time></td>
                <td>${row.notes ? escapeHtml(row.notes) : '<span class="muted-value">—</span>'}</td>
                <td>${row.source === "official" ? "Official" : escapeHtml(row.source ?? "—")}</td>
              </tr>`
        }).join("")

        return `
        <section class="development-speed" aria-labelledby="speed-${escapeHtml(speed)}">
          <h2 id="speed-${escapeHtml(speed)}">EI ${escapeHtml(speed)}</h2>
          <div class="development-table-scroll">
            <table>
              <caption>${escapeHtml(filmLabel)} development times at exposure index ${escapeHtml(speed)}</caption>
              <thead>
                <tr>
                  <th scope="col">Developer</th>
                  <th scope="col">Dilution</th>
                  <th scope="col">Time (min:sec)</th>
                  <th scope="col">Notes</th>
                  <th scope="col">Source</th>
                </tr>
              </thead>
              <tbody>${rowMarkup}
              </tbody>
            </table>
          </div>
        </section>`
    }).join("")
    const relatedMarkup = relatedFilms.length
        ? `
        <section class="development-related">
          <h2>More ${escapeHtml(film.producer)} films</h2>
          <ul>${relatedFilms.map((related) => `
            <li><a href="/developing-times/${related.producerSlug}/${related.filmSlug}/">${escapeHtml(related.name)} development times</a></li>`).join("")}
          </ul>
        </section>`
        : ""
    const body = `  <main class="development-main">
    <nav class="breadcrumbs" aria-label="Breadcrumb">
      <ol>
        <li><a href="/">Home</a></li>
        <li><a href="/developing-times/">Development times</a></li>
        <li><a href="/developing-times/#${film.producerSlug}">${escapeHtml(film.producer)}</a></li>
        <li aria-current="page">${escapeHtml(filmLabel)}</li>
      </ol>
    </nav>
    <article>
      <header class="development-intro">
        <p class="development-kicker">${escapeHtml(film.producer)} black and white film</p>
        <h1>${escapeHtml(filmLabel)} development times</h1>
        <p>Find the developer and dilution for the exposure index (EI) you shot at. The tables include ${rows.length} development ${rows.length === 1 ? "combination" : "combinations"}.</p>
        <dl class="development-stats">
          <div><dt>Exposure indices</dt><dd>${speedKeys.length}</dd></div>
          <div><dt>Developers</dt><dd>${developers.size}</dd></div>
          <div><dt>Combinations</dt><dd>${rows.length}</dd></div>
        </dl>${speedLinks ? `\n        ${speedLinks}` : ""}
      </header>
      <aside class="development-note">
        <strong>Use these times as a starting point.</strong>
        Results vary with temperature, agitation and equipment. “Official” is the label in the DevelopFilm app dataset. Check the film or developer datasheet for the processing conditions of your combination.${referenceMarkup ? `\n        ${referenceMarkup}` : ""}
      </aside>${speedSections}${relatedMarkup}
    </article>
  </main>`
    const structuredData = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "WebPage",
                "@id": `${canonical}#webpage`,
                url: canonical,
                name: title,
                description,
                inLanguage: "en",
                isPartOf: { "@id": `${siteUrl}/#website` },
            },
            breadcrumbStructuredData([
                { name: "Home", url: `${siteUrl}/` },
                { name: "Development times", url: `${siteUrl}/developing-times/` },
                { name: filmLabel, url: canonical },
            ]),
        ],
    }

    return pageShell({ title, description, canonical, body, structuredData })
}

function renderIndexPage(films) {
    const producerGroups = new Map()

    for (const film of films) {
        const group = producerGroups.get(film.producer) ?? []
        group.push(film)
        producerGroups.set(film.producer, group)
    }

    const sections = [...producerGroups.entries()].map(([producer, producerFilms]) => `
      <section class="development-producer" id="${slugify(producer)}">
        <h2>${escapeHtml(producer)}</h2>
        <ul class="development-film-list">${producerFilms.map((film) => {
            const recipeCount = getRecipeRows(film).length
            return `
          <li>
            <a href="/developing-times/${film.producerSlug}/${film.filmSlug}/">
              <strong>${escapeHtml(film.name)}</strong>
              <span>${recipeCount} ${recipeCount === 1 ? "combination" : "combinations"}</span>
            </a>
          </li>`
        }).join("")}
        </ul>
      </section>`).join("")
    const canonical = `${siteUrl}/developing-times/`
    const title = "Black & White Film Development Times | DevelopFilm"
    const description = `Browse ${films.length} black and white films and their official development-time combinations, grouped by manufacturer.`
    const body = `  <main class="development-main">
    <nav class="breadcrumbs" aria-label="Breadcrumb">
      <ol>
        <li><a href="/">Home</a></li>
        <li aria-current="page">Development times</li>
      </ol>
    </nav>
    <header class="development-intro development-index-intro">
      <p class="development-kicker">Black and white film reference</p>
      <h1>Film development times</h1>
      <p>Choose your film to compare exposure indices, developers, dilutions and development times.</p>
      <nav class="development-jump-links" aria-label="Jump to a film manufacturer">
        ${[...producerGroups.keys()].map((producer) => `<a href="#${slugify(producer)}">${escapeHtml(producer)}</a>`).join("")}
      </nav>
    </header>
    <div class="development-producers">${sections}
    </div>
  </main>`
    const structuredData = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": `${canonical}#webpage`,
                url: canonical,
                name: title,
                description,
                inLanguage: "en",
                isPartOf: { "@id": `${siteUrl}/#website` },
            },
            breadcrumbStructuredData([
                { name: "Home", url: `${siteUrl}/` },
                { name: "Development times", url: canonical },
            ]),
        ],
    }

    return pageShell({ title, description, canonical, body, structuredData })
}

function renderSitemap(films) {
    const urls = [
        `${siteUrl}/`,
        `${siteUrl}/privacy.html`,
        `${siteUrl}/impressum.html`,
        `${siteUrl}/developing-times/`,
        ...films.map((film) => `${siteUrl}/developing-times/${film.producerSlug}/${film.filmSlug}/`),
    ]

    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url>\n    <loc>${escapeHtml(url)}</loc>\n  </url>`).join("\n")}
</urlset>
`
}

const allFilms = getFilms()

await mkdir(outputRoot, { recursive: true })
await writeFile(path.join(outputRoot, "index.html"), renderIndexPage(allFilms))

for (const film of allFilms) {
    const filmDirectory = path.join(outputRoot, film.producerSlug, film.filmSlug)
    await mkdir(filmDirectory, { recursive: true })
    await writeFile(path.join(filmDirectory, "index.html"), renderFilmPage(film, allFilms))
}

await writeFile(path.join(projectRoot, "sitemap.xml"), renderSitemap(allFilms))

console.log(`Generated ${allFilms.length} film pages and the development-times index.`)
