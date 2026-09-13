import { readFile, readdir, stat } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(scriptDirectory, "..")
const siteUrl = "https://developfilm.app"

function assert(condition, message) {
    if (!condition) throw new Error(message)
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

async function getHtmlFiles(directory) {
    const files = []

    for (const entry of await readdir(directory, { withFileTypes: true })) {
        const entryPath = path.join(directory, entry.name)
        if (entry.name === ".git" || entry.name === "node_modules") continue
        if (entry.isDirectory()) files.push(...await getHtmlFiles(entryPath))
        if (entry.isFile() && entry.name.endsWith(".html")) files.push(entryPath)
    }

    return files
}

const data = JSON.parse(await readFile(path.join(projectRoot, "data", "devtimes.json"), "utf8"))
const expectedFilmPaths = []
let expectedRecipeRows = 0

for (const [producer, producerData] of Object.entries(data.producers ?? {})) {
    const uniqueFilmNames = new Map()

    for (const [filmName, filmData] of Object.entries(producerData.films ?? {})) {
        const key = filmName.trim().toLocaleLowerCase("en")
        uniqueFilmNames.set(key, uniqueFilmNames.get(key) ?? filmName)

        for (const speedData of Object.values(filmData.speeds ?? {})) {
            for (const developerData of Object.values(speedData.developers ?? {})) {
                expectedRecipeRows += Object.keys(developerData.dilutions ?? {}).length
            }
        }
    }

    for (const filmName of uniqueFilmNames.values()) {
        expectedFilmPaths.push(path.join("developing-times", slugify(producer), slugify(filmName), "index.html"))
    }
}

for (const relativePath of expectedFilmPaths) {
    assert((await stat(path.join(projectRoot, relativePath))).isFile(), `Missing generated page: ${relativePath}`)
}

const filmFiles = (await getHtmlFiles(path.join(projectRoot, "developing-times")))
    .filter((file) => file !== path.join(projectRoot, "developing-times", "index.html"))
assert(filmFiles.length === expectedFilmPaths.length, `Expected ${expectedFilmPaths.length} film pages, found ${filmFiles.length}`)

let generatedRecipeRows = 0
const expectedSitemapUrls = new Set([
    `${siteUrl}/`,
    `${siteUrl}/privacy.html`,
    `${siteUrl}/impressum.html`,
    `${siteUrl}/developing-times/`,
])

for (const file of filmFiles) {
    const html = await readFile(file, "utf8")
    const relativeDirectory = path.dirname(path.relative(projectRoot, file)).split(path.sep).join("/")
    const canonical = `${siteUrl}/${relativeDirectory}/`
    const title = html.match(/<title>(.*?)<\/title>/s)?.[1] ?? ""
    const description = html.match(/<meta name="description" content="(.*?)" \/>/s)?.[1] ?? ""
    const h1Count = [...html.matchAll(/<h1(?:\s|>)/g)].length
    const canonicalValue = html.match(/<link rel="canonical" href="(.*?)" \/>/s)?.[1]
    const jsonLdBlocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]

    assert(title.length > 0 && title.length <= 65, `Invalid title length in ${relativeDirectory}`)
    assert(description.length > 0 && description.length <= 160, `Invalid description length in ${relativeDirectory}`)
    assert(h1Count === 1, `Expected one H1 in ${relativeDirectory}, found ${h1Count}`)
    assert(canonicalValue === canonical, `Incorrect canonical in ${relativeDirectory}`)
    assert(jsonLdBlocks.length === 1, `Expected one JSON-LD block in ${relativeDirectory}`)
    JSON.parse(jsonLdBlocks[0][1])

    generatedRecipeRows += [...html.matchAll(/<tr>/g)].length - [...html.matchAll(/<thead>/g)].length
    expectedSitemapUrls.add(canonical)
}

assert(generatedRecipeRows === expectedRecipeRows, `Expected ${expectedRecipeRows} recipe rows, found ${generatedRecipeRows}`)

const sitemap = await readFile(path.join(projectRoot, "sitemap.xml"), "utf8")
const sitemapUrls = new Set([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]))
assert(sitemapUrls.size === expectedSitemapUrls.size, `Expected ${expectedSitemapUrls.size} sitemap URLs, found ${sitemapUrls.size}`)
for (const url of expectedSitemapUrls) assert(sitemapUrls.has(url), `Missing sitemap URL: ${url}`)

const allHtmlFiles = await getHtmlFiles(projectRoot)
for (const file of allHtmlFiles) {
    const html = await readFile(file, "utf8")
    for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
        const reference = match[1]
        if (/^(https?:|mailto:|#)/.test(reference)) continue

        const cleanReference = decodeURIComponent(reference.split("#")[0].split("?")[0])
        if (!cleanReference) continue
        const relativeTarget = cleanReference.replace(/^\.\//, "").replace(/^\//, "")
        const target = cleanReference.startsWith("/")
            ? path.join(projectRoot, relativeTarget)
            : path.join(path.dirname(file), relativeTarget)
        const resolvedTarget = cleanReference === "/"
            ? path.join(projectRoot, "index.html")
            : cleanReference.endsWith("/") ? path.join(target, "index.html") : target

        assert((await stat(resolvedTarget)).isFile(), `Broken local reference in ${path.relative(projectRoot, file)}: ${reference}`)
    }
}

console.log(`Validated ${filmFiles.length} film pages, ${generatedRecipeRows} recipe rows, and ${sitemapUrls.size} sitemap URLs.`)
