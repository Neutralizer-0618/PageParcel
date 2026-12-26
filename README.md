# PageParcel 2.0

**English** · [简体中文](README.zh-CN.md) · [Download PageParcel.html](https://github.com/Neutralizer-0618/PageParcel/raw/refs/heads/main/PageParcel.html) · [Send private feedback](https://docs.google.com/forms/d/e/1FAIpQLSdrw2TUuxfJl4pZ7hjx17J7G0UuLERHxyn4YRcWcM23tD3BMw/viewform?usp=pp_url&entry.116500054=PageParcel&hl=en)

Turn a saved web page or a long PDF into a collection you can read offline. PageParcel keeps each image linked to the text around it. When the same image appears three times, the ZIP stores one copy and remembers all three locations.

**One HTML file runs the entire tool.** Your browser handles document parsing, English and Simplified Chinese OCR, and ZIP creation locally.

## Try it in a minute

1. [Download the HTML file](https://github.com/Neutralizer-0618/PageParcel/raw/refs/heads/main/PageParcel.html) and open it in a recent desktop version of Chrome. No installation or server is needed. If you download the repository ZIP, extract it first.
2. Select **Try a web page**, leave **Illustrated** selected, and click **Split and download ZIP**. Use **Download again** if your browser missed the first download.
3. Click **Preview** beside the file to inspect the two fabric samples and their three references.
4. Extract the entire ZIP and open `READ.html`. Select a thumbnail to jump to its context. Click the image in the text to open it at full size.

The interface starts in English. Choose **中文** at the top right to switch to Simplified Chinese and **English** to switch back. Your file list, options, and last download stay available. The reader uses the interface language selected at export. The source text keeps its original language.

![PageParcel showing a file drop area, export modes, image filters, and OCR settings](docs/preview.png)

## Choose an export

| Mode | Input | Output |
| --- | --- | --- |
| Illustrated | HTML, PDF, TXT, MD, SRT, ASS | Numbered text files, Markdown with image references, embedded images where available, an offline reader, and an index |
| Text | Same formats | UTF-8 text files and a position index. Subtitles retain their dialogue and timing |
| PDF | PDF only | Copies of the original pages, 20 pages per file by default. Useful for comics, illustrations, and scans |

For text or illustrated exports, choose a limit of 1–1024 KiB per TXT file. The default is 12 KiB. Choose 960 KiB to keep longer works together. PageParcel looks for chapter headings, scene changes, paragraph breaks, and sentence endings before it splits a long passage at a character boundary. Short chapters can share a file. Image links and escaping can make Markdown larger than the corresponding TXT.

## Capture a web page

Expand the sections you want, scroll until the images load, and use [SingleFile](https://github.com/gildas-lormeau/SingleFile) to save a regular HTML file. Drop the file into PageParcel. HTML and plain text inputs must use UTF-8. Markdown is treated as text.

- **Missing a sidebar?** Turn off navigation cleanup if the sidebar contains content you need.
- **Missing a small illustration?** Choose **Keep all sizes**. The default filter removes images with a long edge below 96 px or a short edge below 8 px.
- **Missing an external image?** Only embedded images can be extracted. PageParcel does not fetch outside resources or run scripts from the saved page.
- Common embedded formats include PNG, JPEG, WebP, GIF, AVIF, and BMP. PageParcel retains supported image bytes, converts decodable SVG images to PNG, and merges byte-identical images within each document.
- Some `srcset` images, repeated SingleFile image variables, static backgrounds, and video posters are supported. Compressed archives, unloaded content, separate resource folders, inline SVG elements, canvases, embedded pages, pseudo-elements, and complex CSS may be missed. The missing-image list only covers references the parser found.

## Work with PDFs

**Auto OCR** checks pages that have little text, extraction errors, or signs of encoding problems. If a page mixes digital text with scanned captions, try **Run OCR on every page**. For clean digital PDFs, **Use existing text only** is faster.

PDF bitmaps are saved as PNGs and appear before the text of the corresponding page in the reader. Check the original for vector graphics, cropping, rotations, overlapping images, and precise placement. Documents containing only images can still produce an illustrated pack with empty text.

Check the reading order of columns and dialogue, OCR accuracy, and the boundaries between parts. Use PDF mode when you need the original layout. Bookmarks, forms, and signatures may be lost. Encrypted, damaged, or unusually encoded files may fail. Process very large files in smaller batches if memory runs low.

## Inside the ZIP

Every input gets a numbered folder, even if two files have the same name. Depending on the mode, look for these files.

| Path | Contents |
| --- | --- |
| `READ.html` | A script-free reader with links from thumbnails to text |
| `WITH_IMAGES/0001.md` | Markdown with relative paths into `IMAGES/`. Keep the folders together |
| `IMAGES/` | One file for each unique extracted image in that document |
| `TEXT/` or `REVIEW/` | The full numbered text sequence. OCR, blank or short pages, suspected encoding problems, and forced breaks can route it to `REVIEW/` |
| `PDF/0001_p1-20.pdf` | A PDF part with the source page range in its name |
| `index.json` | Source name, SHA-256 when available, page information, output parts, and relevant review and OCR details |

Concatenate the numbered text files in order without adding line breaks. PDF extraction already adds two line breaks between pages. PageParcel verifies that the parts reconstruct the extracted text. It also reopens split PDFs to check page counts.

### Using the index

Use `mode` to select the text directory. Offsets count Unicode code points from zero, with exclusive end positions. Apply them to the decoded TXT content. Markdown includes additional characters. PDF page numbers start at 1, including the cover. Longer parts can include suggested reading breaks about every 12 KiB.

| Illustrated index v2 | Meaning |
| --- | --- |
| `images[]` | Image IDs, paths, file types, dimensions, sizes, conversions, and hashes when available |
| `figures[]` | One record per occurrence with an image ID, part, absolute and relative offsets, and up to 80 nearby code points on each side |
| `attachment = html_position` | Position in the cleaned document, with available section, caption, alt text, and element information |
| `attachment = pdf_page` | Source page and associated parts. Context stays on that page |
| `parts[].figure_ids` | Occurrences in each part. A PDF image belongs to the part containing the page start |
| `missing_images[]` and `filtered_images` | References that failed and the number filtered by size |

For each reference, `offset = part.start + part_offset`. Match `figure.image_id` to `images[].id` or use `figure.file` relative to the document folder.

## Local files and privacy

The optional **Feedback** link opens Google Forms in a new tab. This requires an internet connection. Other visitors cannot see your responses. PageParcel sends no documents, file names, or extracted content to the form.

The tool runs without a network connection. ZIPs are unencrypted and may include file names, document text, and image metadata. Source URLs are omitted by default. If enabled, URL paths can contain personal information even after credentials, queries, and fragments are removed. Closing the page clears the current session. Downloaded files remain on your device.

## Build and test

Use Node.js 24 in the project folder. Dependency installation needs internet access. The resulting `PageParcel.html` works on its own.

```sh
npm ci --omit=optional --ignore-scripts
npm test
npm run build
```

The build combines `template.html` and `style.css` with the splitting engine (`engine.js`), browser workflow (`app.js`), HTML reader (`web-book.js`), image handlers (`pictures.js` and `pdf-pics.js`), and export logic (`illustrated.js`).

For the optional offline browser test, install Python 3 and Playwright. Set `CHROMIUM_PATH` to an existing Chromium executable to skip the browser installation.

```sh
python -m pip install playwright
python -m playwright install chromium
python browser_test.py
```

The browser test checks both languages, retained selections, ZIP contents, inert HTML, mixed inputs, and image anchors. For a manual check, try splitting the built-in PDF into three one-page files, then test a scan and a protected PDF separately.

Bundled libraries include PDF.js, pdf-lib, Tesseract.js, Tesseract.js Core, English and Simplified Chinese OCR data, and fflate. See `package-lock.json` for versions and **Open-source licenses** in the app for credits.
