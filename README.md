# Cadence Speaking Studio

Cadence is an English speaking and real-life conversation practice studio. Start Speaking opens an independent attempt before showing a reference. Your first answer, retries, feedback, recordings, and expression reviews are saved as separate entries.

## Publish on GitHub Pages

1. Extract the ZIP. Copy the contents into the root of the GitHub repository you want to use. The publishing folder must directly contain `index.html`, `styles.css`, `.nojekyll`, and the asset folders.
2. Commit those files to your publishing branch.
3. Open the repository’s **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, select that branch and **/(root)**, and save.
4. Open the URL shown by GitHub when deployment finishes. A project site works at `https://YOUR-ACCOUNT.github.io/YOUR-REPOSITORY/`. The same files also work at a domain root.

The production JavaScript is already built. Normal practice runs without a ChatGPT account or API key. The studio uses relative asset URLs and hash navigation, so revisiting a practice screen works on a static host. Microphone capture needs HTTPS or localhost.

[GitHub Pages publishing instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Run the included build locally

1. Open a terminal in the extracted folder.
2. With Node.js 22 or newer, run `npm start` and open `http://127.0.0.1:4173/`. This preview command uses only Node’s standard library. Alternatively, run `python3 -m http.server 8000 --bind 127.0.0.1` and open `http://127.0.0.1:8000/`.

Use an HTTP server for the local preview. Browsers restrict JavaScript modules and microphone access on double-clicked HTML files.

## Edit and rebuild

1. Run `npm ci` in the root folder to install the locked build dependencies.
2. Edit the React components or browser modules in `src/`, the stylesheet in `styles.css`, or the entry page in `index.html`.
3. Run `npm run build`. This rebuilds `assets/cadence.js` from `src/main.jsx`. Commit the rebuilt bundle with your source changes.

The artwork, icons, font, and browser inference library ship with the website. The compiled bundle uses React and Lucide. Their notices are in `licenses/`. The editable app contains no dependency on the original hosted Site.

## Practice, voice and feedback

Daily Challenge cycles through nine communication scenarios on the studio’s Toronto calendar. Start Speaking supports a timer, recording, optional dictation and manual transcript entry. Conversation Mode saves feedback for the end. Coaching Mode lets you revise a turn before the partner replies.

Improve My Expression preserves the original and shows sentence-level suggestions. Tone feedback identifies the words that led to each possible reading. Shadowing & Retelling supports adjustable playback, repeated listening, and independent retelling. Expression Bank, Review & Recall, Practice History and Progress Dashboard use the visitor’s own saved activity.

Recording, transcription, and spoken playback are detected independently. A browser may send audio to its own speech-recognition service if live transcription is enabled. The timer and manual entry work when microphone access or dictation is unavailable. Device voice quality and speech availability vary.

Guided checks run immediately. On supported hardware, **Studio settings → Voice & coach** can use Chrome’s available built-in model or opt into a WebGPU download for Qwen 2.5. Qwen’s first model download is about 880 MB and needs access to its external model hosts. Model weights are downloaded on request. ChatGPT coach briefs and imported partner replies remain optional, explicit actions.

## Personal records and sync

A new installation starts with empty practice history. It saves each visitor’s future records in that browser’s IndexedDB. The ZIP contains the application’s built-in practice prompts and teaching examples. It contains no personal transcripts, recordings, saved expressions, account credentials, or database exports.

**Studio settings → Data & backup → Export backup** downloads a private JSON file. Leave **Include recording files in export** checked to move the audio with the text. Restore that file on another device to merge records without duplicating them. The format supports version 1 backups from the original Cadence studio. Keep personal backup files out of the publishing repository.

Automatic cross-device sync needs an optional service. The full Worker source, empty database migration, configuration example, and setup instructions are in [sync-worker/README.md](sync-worker/README.md). Each learner can use a separate workspace key. The browser contacts a sync service only after a visitor connects one. Clearing site data removes the local copy, so use a backup or configured sync to retain it.

## Source layout

| Location | Contents |
| --- | --- |
| `index.html`, `styles.css` | Editable page shell and responsive layout |
| `src/main.jsx`, `src/Studio.jsx`, `src/ui.jsx` | Application entry point, navigation, and dashboard home |
| `src/practice.jsx`, `src/voice.jsx`, `src/feedback.jsx` | Solo practice, conversation, recording, playback, and feedback |
| `src/coach.mjs`, `src/data.mjs` | Language checks, model integration, prompts, record validation, and progress calculations |
| `src/learning.jsx`, `src/history.jsx` | Expression bank, recall, shadowing, history, and progress dashboard |
| `src/settings.jsx`, `src/storage.mjs` | Device capabilities, local storage, backup, restore, and optional sync |
| `assets/`, `fonts/`, `media/`, `engine/` | Ready-to-serve browser bundle and supporting assets |
| `scripts/`, `package.json`, `package-lock.json` | Reproducible build and local preview |
| `sync-worker/` | Optional cross-device service |
