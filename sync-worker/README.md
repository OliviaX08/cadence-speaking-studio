# Optional private sync for Cadence

The static studio works immediately without this service. Use this directory to add automatic cross-device sync with Cloudflare Workers, D1 for practice entries, and R2 for recordings. The studio sends a bearer key only to the service the visitor chooses. The Worker stores a hash of each valid key and associates it with a workspace label. Each label has its own events and audio.

## Set up a service

1. Keep this directory alongside the website’s `src/` directory. Install Node.js 22 or newer, open a terminal in `sync-worker/`, and run `npm ci`. Run `npx wrangler login` for the Cloudflare account that will host the service. Enable D1 and R2 in that account if needed.
2. Run `npx wrangler d1 create cadence-studio` and copy the database ID from the output. Run `npx wrangler r2 bucket create cadence-audio`. Adjust names if you already use them for another service.
3. Copy `wrangler.example.jsonc` to `wrangler.jsonc`. Choose a unique Worker name and enter your actual database ID and resource names. Set `ALLOWED_ORIGINS` to the exact origin of your Pages site, such as `https://YOUR-ACCOUNT.github.io`. A Pages project path belongs in the website URL, outside the origin. Separate additional origins with commas.
4. Run `npx wrangler d1 migrations apply cadence-studio --remote`, using your selected database name. Run `npm run deploy` and copy the HTTPS Worker origin reported by Wrangler.
5. Run `npm run new-key -- my-studio`. It prints a private device key and a separate hash entry for the Worker. Save the device key privately. Run `npx wrangler secret put SYNC_KEY_HASHES` and paste only the hash entry at the prompt. For multiple people, generate distinct labels and keys. Set the secret to the complete list of hash entries, one per line, when changing it.
6. On the website, open **Studio settings → Data & backup → Set up optional sync**. Enter the Worker origin and the private device key, then choose **Connect & sync**. Use the same origin and key on a second device. **Synced to your workspace** confirms that the pending records and recordings have uploaded.

Using separate learner keys keeps practice histories separate on a shared public site. Using the same key on two devices deliberately shares one history. Disconnecting pauses sync and keeps the current device copy. A second workspace opens its own local store. The first connection merges practice already saved in the initial device-only workspace.

## Operation

The database migration creates an empty table and indexes. Uploads are retried with immutable event IDs. The service pages through records and serves a recording on demand by its ID. Remote audio sync accepts clips up to 90 MiB each. Larger clips can still be kept locally and moved using an audio-inclusive JSON backup.

Keep the device key and generated secrets out of the repository. Use a separate trusted origin for the studio if you host unrelated scripts you do not control on the same GitHub Pages origin. Browser origin rules apply across paths on that origin.

To rotate a key while retaining a workspace’s records, generate a new key with the same label and replace that label’s hash in the Worker secret. Connect each device with the new key. A service address change creates a separate device cache. Export an audio-inclusive backup before changing service addresses.

[Cloudflare D1 setup](https://developers.cloudflare.com/d1/get-started/) · [D1 migrations](https://developers.cloudflare.com/d1/reference/migrations/) · [R2 Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/) · [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
