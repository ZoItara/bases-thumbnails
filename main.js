const obsidian = require("obsidian");

const THUMB_WIDTH = 480;
const THUMB_MIN_BYTES = 200 * 1024;
const COVER = ".bases-cards-cover";
const EMPTY =
    "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

module.exports = class BasesThumbnails extends obsidian.Plugin {
    async onload() {
        this.thumbnails = new Map(); // path|mtime -> blob URL
        this.changed = new Set();    // modified elements
        this.lookup = null;          // resource URL -> file
        this.queue = Promise.resolve();
        this.observers = [];
        this.active = true;

        this.app.workspace.onLayoutReady(() => {
            for (const event of ["create", "delete", "rename", "modify"]) {
                this.registerEvent(
                    this.app.vault.on(event, () => (this.lookup = null))
                );
            }
            this.watch(this.app.workspace.containerEl.ownerDocument);
            this.app.workspace.iterateAllLeaves(leaf =>
                this.watch(leaf.view.containerEl.ownerDocument)
            );
            this.registerEvent(
                this.app.workspace.on("window-open", win => this.watch(win.doc))
            );
        });
    }

    onunload() {
        this.active = false;
        for (const { observer } of this.observers) observer.disconnect();
        for (const element of this.changed) this.restore(element);
        for (const url of this.thumbnails.values()) URL.revokeObjectURL(url);
    }

    watch(doc) {
        if (this.observers.some(item => item.doc === doc)) return;

        const observer = new doc.defaultView.MutationObserver(mutations => {
            for (const mutation of mutations) {
                if (mutation.type === "attributes") {
                    this.check(mutation.target);
                    continue;
                }
                for (const node of mutation.addedNodes) {
                    if (node.nodeType !== 1) continue;
                    this.check(node);
                    node.querySelectorAll(`${COVER}, ${COVER} img`)
                        .forEach(element => this.check(element));
                }
            }
        });

        observer.observe(doc.body, {
            subtree: true,
            childList: true,
            attributes: true,
            attributeFilter: ["src", "style"]
        });
        this.observers.push({ doc, observer });
        doc.querySelectorAll(`${COVER}, ${COVER} img`)
            .forEach(element => this.check(element));
    }

    // A cover is an <img> or an element with a background image.
    getUrl(element) {
        if (element.tagName === "IMG") return element.getAttribute("src");
        const match = element.style.backgroundImage.match(/^url\(["']?(.*?)["']?\)$/);
        return match?.[1];
    }

    setUrl(element, url) {
        if (element.tagName === "IMG") {
            element.setAttribute("src", url ?? EMPTY);
        } else {
            element.style.backgroundImage = url ? `url("${url}")` : "none";
        }
    }

    findFile(url) {
        if (!this.lookup) {
            this.lookup = new Map(this.app.vault.getFiles().map(file => [
                this.app.vault.getResourcePath(file).split("?")[0], file
            ]));
        }
        return this.lookup.get(url.split("?")[0]);
    }

    restore(element) {
        const original = element.dataset.thumbOriginal;
        const current = this.getUrl(element);
        // Don't overwrite if Bases has already set something else.
        const ours = !current || current === EMPTY || current.startsWith("blob:");
        if (original && ours) this.setUrl(element, original);
        delete element.dataset.thumbOriginal;
        this.changed.delete(element);
    }

    check(element) {
        if (!element.matches(`${COVER}, ${COVER} img`)) return;

        const url = this.getUrl(element);
        if (!url || url === EMPTY || url.startsWith("blob:")) return;

        const file = this.findFile(url);
        if (!file || file.stat.size < THUMB_MIN_BYTES) return;
        // Keep GIF (animation) and SVG originals.
        if (!/^(png|jpe?g|webp|avif)$/i.test(file.extension)) return;

        // Forget elements that are no longer on the page.
        for (const old of this.changed) {
            if (!old.isConnected) this.restore(old);
        }

        const key = `${file.path}|${file.stat.mtime}`;
        element.dataset.thumbOriginal = url;
        this.changed.add(element);

        if (this.thumbnails.has(key)) {
            this.setUrl(element, this.thumbnails.get(key));
            return;
        }

        this.setUrl(element, null); // don't load the original

        this.queue = this.queue.then(async () => {
            const stillWanted = () =>
                this.active &&
                element.isConnected &&
                element.dataset.thumbOriginal === url;
            if (!stillWanted()) return;

            try {
                if (!this.thumbnails.has(key)) {
                    this.thumbnails.set(key, await this.createThumbnail(file));
                }
                if (stillWanted()) {
                    this.setUrl(element, this.thumbnails.get(key));
                }
            } catch (error) {
                console.warn("Thumbnail failed:", file.path, error);
                // Remove from lookup so the original isn't replaced again.
                this.lookup?.delete(url.split("?")[0]);
                if (stillWanted()) this.restore(element);
            }
        });
    }

    async createThumbnail(file) {
        const data = await this.app.vault.readBinary(file);
        const bitmap = await createImageBitmap(new Blob([data]), {
            resizeWidth: THUMB_WIDTH,
            resizeQuality: "medium"
        });
        const canvas = activeDocument.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        canvas.getContext("2d").drawImage(bitmap, 0, 0);
        bitmap.close();

        const blob = await new Promise(done =>
            canvas.toBlob(done, "image/webp", 0.8)
        );
        if (!blob) throw new Error("No thumbnail created");
        return URL.createObjectURL(blob);
    }
};
