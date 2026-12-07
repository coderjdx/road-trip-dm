# Road Trip DM — Hands-Free D&D 5.5e Voice Dungeon Master

Road Trip DM is a hands-free D&D 5.5e (2024 Revised Core Rules) Dungeon Master designed for car rides, featuring a **Web App**, a **shared Node backend (SQLite locally or Supabase Postgres via `DATABASE_URL`)**, and a **native Android + Android Auto** companion.

## Key Features
1. **Hands-Free Voice Loop**: Once DM mode starts, the DM speaks via TTS and automatically opens the mic to listen. Supports **Conversational mode** (`"Pause DM"` / `"Hey DM"` / `"End Turn"` / `"Recap"` / `"Repeat"`) and **Strict Wake-Word mode** so car side-chatter is ignored.
2. **D&D 5.5e Combat & Turn Economy Discipline**:
   - Never assumes player actions; rolls Initiative (including 2024 Surprise Disadvantage).
   - Tracks **Action**, **Bonus Action**, **Movement**, and **Reaction** per turn.
   - Follows up when a player ends an Action with an unused Bonus Action (suggesting actual sheet options like *Second Wind*, *Cunning Action*, *Healing Word*, *Potion of Healing*) or remaining Movement.
   - Pauses to prompt players for **Reactions** (*Shield*, *Absorb Elements*, *Opportunity Attack*) before resolving incoming hits or retreats.
   - Applies 2024 **Weapon Masteries** (*Sap*, *Vex*, *Slow*, *Push*, *Graze*, *Nick*, *Topple*, *Cleave*) and **Bloodied** status.
3. **App-Managed Dice by Default**: Deterministic server-side dice (`crypto.randomInt`) with optional **Manual Roll Override** in Settings.
4. **Pre-Made & Custom 5.5e Characters + D&D Beyond Importer**: Includes 5 level-3 pre-made heroes, a custom character builder, and a public `dndbeyond.com` sheet importer (URL, numeric ID, or raw JSON).
5. **Multi-Drive Save & Resume**: Persists campaigns in SQLite and generates a spoken `"Previously on..."` recap when resuming.

---

## Quick Start (Local Web + Backend)

Requires **Node.js 22+** (uses built-in `node:sqlite`).

```bash
cd /Users/michdeleon/.gemini/antigravity/scratch/road-trip-dm
npm install
npm run dev
```

- Web App: `http://localhost:5173`
- Backend API: `http://localhost:3001`

Production single-process build (serves React `web/dist` directly from Express):

```bash
npm run build
npm start
```

---

## AI Providers (Demo, Gemini, OpenAI)

Open **Settings** in the Web or Android app:
- **Offline Demo DM (Default)**: Works immediately with zero API keys—runs starter adventures, combat initiative, real sheet weapons/spells, Bonus Action follow-ups, and Reactions locally.
- **Google Gemini (Recommended)** or **OpenAI**: Enter your API key in Settings (or set `GEMINI_API_KEY` / `OPENAI_API_KEY` environment variables on the server).

---

## Importing Public Characters from D&DBeyond.com

1. On D&D Beyond, open your character sheet -> **Character Settings -> Character Privacy -> Public**.
2. Copy the character URL (e.g., `https://www.dndbeyond.com/characters/123456789`) or numeric ID.
3. In Road Trip DM -> **Characters**, paste the URL/ID and click **Import** (or use **Paste Raw JSON Instead** if needed).

---

## Deploying to Render (Free Tier) & Supabase Persistence

1. Push this directory to a GitHub repository.
2. *(Recommended)* Create a free Supabase project and copy the IPv4-compatible **Session pooler** PostgreSQL URI (`postgresql://...`).
3. In Render, create a **Blueprint** or **Web Service** pointing to the repo (`render.yaml` is included).
4. Set `DATABASE_URL` to your Supabase Pooler URI for permanent cloud saves, plus optional `GEMINI_API_KEY` or `OPENAI_API_KEY` env vars.
5. Without `DATABASE_URL`, the server uses local SQLite (ephemeral on Render's free tier; use **Export / Import Backup** in Settings if running without Supabase).

---

## Building & Using the Native Android + Android Auto App

Build the debug APK:

```bash
cd /Users/michdeleon/.gemini/antigravity/scratch/road-trip-dm/android
./build_apk.sh
```

Output APK: `android/app/build/outputs/apk/debug/app-debug.apk`

### Connecting Android to Your Backend
- **Android Emulator**: Default `http://10.0.2.2:3001` connects directly to your Mac's `localhost:3001`.
- **Physical Phone on Same Wi-Fi**: Set Server URL in Android Settings to `http://<YOUR_MAC_LAN_IP>:3001`.
- **Driving Anywhere**: Set Server URL to your `https://<app>.onrender.com` Render URL.

### Testing Android Auto
1. On your Android phone, open **Android Auto** settings, tap **Version** 10 times to enable **Developer mode**, then open the 3-dot menu -> **Developer settings** -> enable **Unknown sources**.
2. Connect your phone to your car (wired or wireless) or run Google's **Desktop Head Unit (DHU)** (`desktop-head-unit`) over `adb forward tcp:5277 tcp:5277`.
