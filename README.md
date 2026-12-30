# Bases Thumbnails

Smoother scrolling in the Bases card view when your vault contains large images.

By default, card covers load the original image files. This plugin replaces those covers with small, temporary thumbnails.

## What it does

- Creates a 480 px wide thumbnail for local PNG, JPG, WebP and AVIF covers of 200 KB or more.
- Generates thumbnails one at a time.
- Keeps them in memory only, until Obsidian is closed or the plugin is disabled.
- Creates a new thumbnail when an image has changed.

## What it does not do

- It never modifies your images and writes no files to your vault.
- It makes no network requests and collects no data.
- It leaves GIF, SVG, small images and web images as they are.

## Usage

Enable the plugin and open a Base with a card view. There are no settings.

The first time, covers appear one after another while the thumbnails are generated. They are generated again after restarting Obsidian.

## Limitations

The plugin relies on the page structure of the Bases card view, which is not a public API. An Obsidian update may break it. Disabling the plugin restores the original behaviour.

## AI disclosure

The code and documentation of this plugin were generated with Claude, an AI model by Anthropic. Reviewed and tested by the author.

## License

MIT. See [LICENSE](LICENSE).
