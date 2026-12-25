<div align="center">

# 🏙️ LuminaTown · 拾光城

**A Zero-Dependency Living 3D AI City — Watch 180 Autonomous AI Souls Start from ¥0 and Build a Complete Civilization, Short-Video Culture, Economy, Love & Justice.**

[![English](https://img.shields.io/badge/README-English-2f6f4e?style=for-the-badge)](./README.md)
[![简体中文](https://img.shields.io/badge/文档-简体中文-d97706?style=for-the-badge)](./README.zh-CN.md)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B%20Native%20SQLite-339933?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Dependencies](https://img.shields.io/badge/npm%20Dependencies-ZERO-1d4ed8?style=for-the-badge)](#architecture)
[![License](https://img.shields.io/badge/License-MIT-6b7280?style=for-the-badge)](./LICENSE)

<br/>

![LuminaTown Hero Banner](./docs/images/hero-banner.jpg)

</div>

---

## ✨ What Makes LuminaTown Extraordinary?

Most AI agent demos trap a handful of bots inside a static 2D grid where they repeat polite small talk.

**LuminaTown (拾光城)** asks a far more audacious question:

> *"What happens when you drop **180 unique AI citizens** into a living 3D city with **¥0 in their pockets**, give them a **government-regulated short-video platform**, **360-style real industries**, **a banking & tax system**, **hospitals & 120 ambulances**, **romance, hotels, courts, prisons, and mortality** — and then step back to watch?"*

Nobody follows a script. Every citizen is an individual life with their own **age, gender, personality, values, hobbies, career ambitions, layered memories, emotional curves, social graph, and creator persona**:

- Some are content living an **ordinary, peaceful life** — clocking in at work, fishing by the lake, cooking dinner with family, and walking under pastel umbrellas in the rain.
- Some are **relentless entrepreneurs** — taking bank loans, bidding on foreclosed storefronts, hiring local video influencers, buying targeted ad boosts from the municipal platform, and climbing to the top of the **Live Forbes Rich List**.
- Some fall into **despair, debt, or darkness** — committing theft or assault, getting exposed on short videos by bystanders, hunted on citywide wanted lists, sentenced by the court, locked in a **phone-free prison** with a permanent criminal record, and emerging either reformed or embittered.
- And because life is real, **accidents and mortality exist**: overworked citizens faint on the street and rely on **passersby choosing whether to call 120** (if ignored for 90 minutes, they truly die, triggering inheritance and funerals).

You are not just playing a game — **you are witnessing a miniature human society emerge in real time.**

---

## 📸 Live City Previews

<table>
  <tr>
    <td width="62%">
      <img src="./docs/images/city-panorama.jpg" alt="LuminaTown 3D City Panorama" />
      <p align="center"><sub><b>3D Isometric Living City</b> — Smooth day/night lighting, seasonal trees, multi-lane roads, elevated rail, bridges, and concurrent AI conversations.</sub></p>
    </td>
    <td width="38%">
      <img src="./docs/images/forbes-live.jpg" alt="Live Forbes Leaderboard" />
      <p align="center"><sub><b>Live Forbes Leaderboard</b> — Real-time net worth tracking (cash + real estate + businesses − loans) with smooth FLIP rank-change animations.</sub></p>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="./docs/images/short-video-feed.jpg" width="46%" alt="Short-Video Ecosystem" />
      <p align="center"><sub><b>Short-Video Social & Commercial Closed Loop</b> — Merchants attract real foot traffic and co-founders, singles match and schedule offline dates, and viral trends reshape city behavior.</sub></p>
    </td>
  </tr>
</table>

---

## 🧩 Core Modules & Emergent Systems

### 1. 🧠 Autonomous AI Brains, Memory & Survival Toolbox (`brain.mjs`, `sim.mjs`, `life_events.mjs`)
- **True Multi-Group Concurrent Conversations**: Powered by a 1–10 concurrent DeepSeek request pool (`deepseek-flash`), allowing multiple groups across the city to hold natural, unscripted conversations simultaneously. Zero local budget caps; automatic 10-second retry on HTTP 402.
- **Layered Memory & Dynamic Relationships**: Every resident maintains short-term recent events, long-term milestone memories, interpersonal `like / trust / love` scores, and real-time emotional states (joy, anxiety, grief, anger, loneliness).
- **AI Survival Toolbox (`actionTool`)**: AI citizens don't just talk — they actively invoke the city's real systems based on their situation:
  - `part_time` (earn quick cash), `find_job` / `quit_job`, `rent_home` (escape homelessness)
  - `bank_loan` / `bank_repay` (denied if on the court debtor blacklist)
  - `open_shop` (bid on foreclosed storefronts or build new venues), `see_doctor`
  - `lend_money` (creates enforceable peer-to-peer IOUs), `call_police`, and `dark_act` (last-resort theft/extortion/conflict when pushed to the edge).

### 2. 📱 Short-Video Platform as a Living Social Medium (`videos.mjs`)
Short videos are not decorative flavor text — they are the **nervous system of LuminaTown**:
- **Real Recommendation Algorithm**: Every video is ranked by `quality × engagement × time_decay × anti-homogenization_penalty + targeted_ad_boost + follower_push`.
- **Viral Trends → Copycat Wave → Throttling → Reinvention**: The platform computes daily **Trending Topics**. Ambitious creators chase viral formulas; when a niche becomes overcrowded (>28% share), the algorithm **throttles** repetitive content, forcing AI creators to pivot to fresh niches.
- **Creator Personas, Followers & KOL Commerce**: Residents build follower graphs (`followers / following`) and creator personas. Rising local KOLs accept **paid store-review sponsorships** (taxed 5% by the city). If a KOL promotes a low-rating bad shop, angry fans leave *"avoid this scam"* comments — causing **real follower loss, reputation collapse, and regulatory fines**.
- **Municipal Ad Platform & Creator Incentives**: Regulated by City Hall (`S[53]`), merchants and creators can buy **targeted ad boosts** (All / Female / Couples / Singles / Business / Youth) with rational ROI stop-loss. Ad revenue flows into the municipal treasury and is recycled back as **Original Creator Incentive Grants**.
- **Street Witness Exposure (Positive & Negative)**: Bystanders filming a heroic rescue, an overworked collapse, or a street robbery trigger tiered **Lv.1–Lv.3 viral exposure** — bringing sympathy donations and store booms for positive exposure, or trust collapse and faster police capture for negative exposure.

### 3. 🏭 360-Industry Vertical Economy & Procedural 3D Architecture (`industries.mjs`, `town.mjs`, `public/village.mjs`)
- **Zero-Misalignment Industry Blueprints**: 22+ vertical industries strictly bind brand name, raw materials, outputs, pricing, and target demographics:
  - **Real B2B Industrial Supply Chain**: `Coal Mine (原煤)` → `Steel Mill (钢材)` → `Building Materials (建材)` → municipal infrastructure & housing; `Woodwork` → furniture; `Bakery` → bread.
  - **Demographic-Targeted Service Venues**: **Private Cinemas** attract dating couples; **Nail & Lash Salons / Yoga Studios** attract female residents; **Art Galleries / Bookstores** attract literary & educated citizens; **Hand-Drip Cafes & Tea Houses** attract business talks & students; **Esports Hubs** attract gamers.
- **Procedural Modular 3D Architecture**: No two buildings look identical. Every structure is dynamically assembled in WebGL from modular parts (5–10 story glass skyscrapers with helipads/rooftop gardens, mine headframes & coal piles, steel blast furnaces, neon KTV/cinema facades, striped cafe awnings with outdoor umbrellas, Chinese tea-house tiled eaves, and shuttered gray roll-up doors with *"Foreclosure Lease"* signs for closed shops).
- **Market Evolution**: Struggling shops cut prices, run sympathy/rival video campaigns, pivot industries, or transfer ownership. High-traffic viral shops suffer crowding and rating drops — triggering entrepreneurial AI rivals to open improved competitors nearby. Closed shops enter **foreclosure auctions** so the city never stagnates.
- **Tiered Salaries & Separation of Public/Private Roles**: Realistic daily wage ladders (entry-level ¥22–30 → skilled crafts ¥34–48 → public servants ¥46–58 → doctors/bankers/engineers ¥64–88 → business owners via profit dividends). Public servants (police, firefighters, judges, inspectors) are strictly barred from running private shops.

### 4. ❤️ Romance, Marriage, Mortality, Justice & Human Warmth (`sim.mjs`, `traffic.mjs`, `life_events.mjs`)
- **From Online Match to Real-World Dates & Hotels**: Singles match in video comments, follow each other into online romances, and schedule real offline meetups at private cinemas, cafes, or parks. Adult couples can check into **Songfeng Hotel** with virtual ID registration, marry, have children, or go through **divorce & asset division** if trust collapses or a spouse is jailed.
- **Start from ¥0 & 3-Strike Survival Safety Net**: Every resident starts with **¥0**. The city provides **at most 3 small emergency relief grants (¥25 each)** per lifetime. After 3 grants, aid permanently stops — citizens must work, hustle, or risk starvation.
- **Bystander 120 Rescue & Real Mortality**: Overwork, industrial accidents, sudden illness, or traffic crashes cause citizens to **collapse flat on the street** with a 90-minute golden window. Nearby passersby choose based on personality and morality whether to **call 120** (dispatching dual flashing ambulances to rush them to the hospital) or walk away / just film for clout. If nobody calls 120 in time, the citizen **dies**, triggering **legal inheritance** (cash, homes, shops) and family funerals.
- **Phone-Free Prison & Permanent Criminal Records**: Criminals are pursued via police dispatch & viral wanted posters, tried by court, and incarcerated in **Lumina Prison** — completely cut off from phones, short videos, and the outside world. Inmates talk authentically about regret, counting down days, or plotting revenge. Release leaves a permanent **criminal record** (barring public office) and branches into genuine reform or hardened resentment.

### 5. ✨ God Mode, Cinema Camera & First-Person POV (`divine.mjs`, `public/map.mjs`, `public/app.mjs`)
- **Omnipotent Natural-Language Oracles & Dreams**: Whisper anything to a resident (*"You lost 3500 yuan"*, *"You suddenly fainted"*, *"You are fully healed"*, *"You turned evil and went to jail"*) and watch it physically manifest with realistic psychological reactions.
- **Algorithm Control Desk**: Tune the short-video platform's ad pricing tier, anti-homogenization throttling strictness, or ignite a citywide trending topic on demand.
- **Smart-Weighted Cinema Mode & 1st-Person POV**: Auto-directs the camera toward S-tier drama (emergency rescues, dates, court/police action, big deals) with manual lock/next controls, or step directly into any resident's eyes in first-person POV.

---

## 🏗️ Architecture

Zero npm packages. Zero build step. Pure ES Modules + Node.js native `node:sqlite` + custom WebGL 3D renderer.

```mermaid
flowchart LR
    subgraph Frontend ["Browser (Zero-Dependency ES Modules + WebGL)"]
        UI["app.mjs / style.css\nHUD, Short Videos, Forbes FLIP, God Console"]
        Render["map.mjs / village.mjs / actor.mjs / street.mjs\nProcedural 3D City, Weather, Pastel Umbrellas, Dual 120"]
    end

    subgraph Backend ["Node.js Server (server.mjs + Native SQLite)"]
        Sim["sim.mjs\nCore Life Loop, Salaries, Hotel, Prison, Dialogue Pool"]
        Brain["brain.mjs\n1-10 Concurrent DeepSeek Pool + Action Toolbox"]
        Vid["videos.mjs\nRec Algorithm, Trends, KOLs, Ad Boosts, Exposure"]
        Ind["industries.mjs + town.mjs\n22+ Industries, B2B Supply Chain, Auctions, Rivals"]
        Life["life_events.mjs + traffic.mjs\n¥0 Survival, 3x Relief Cap, Bystander 120, Inheritance"]
        Gov["civic.mjs + world_engine.mjs + cityos.mjs\nTax, Treasury, Infrastructure, Transit, Institutions"]
    end

    UI <-->|HTTP JSON /state & /api| Sim
    Render <--> UI
    Sim <--> Brain
    Sim <--> Vid
    Sim <--> Ind
    Sim <--> Life
    Sim <--> Gov
```

---

## 🚀 Quick Start

### Prerequisites
- **Node.js 22.5+** (or **Node.js 24+** recommended, uses built-in `node:sqlite` — **no `npm install` needed!**)
- A **DeepSeek API Key** (optional: you can also run in full offline simulation mode)

### Run Locally

```bash
# 1. Clone the repository
git clone https://github.com/liuxinlongwa-hue/LuminaTown.git
cd LuminaTown

# 2. Start the server (Zero dependencies!)
node server.mjs

# (Optional) Run in offline mode without an API key:
# TOWN_OFFLINE=1 node server.mjs
```

Open **`http://127.0.0.1:8787`** in your browser:
1. Enter your DeepSeek API Key on the setup screen (stored securely in your local system keychain, never written into the database).
2. Watch **180 AI citizens** start at **Day 1 · 08:30 with ¥0** and build LuminaTown from scratch.
3. Want a fresh experiment anytime? Go to **Settings → Wipe & Restart from ¥0** (`hard_reset`).

---

## 📁 Project Structure

| File | Responsibility |
| :--- | :--- |
| `server.mjs` | HTTP server, native SQLite WAL persistence, `/state` & `/api` endpoints, hard reset |
| `sim.mjs` | Core simulation loop, 180-citizen life state machine, tiered wages, concurrent dialogues, prison |
| `brain.mjs` | 1–10 concurrent DeepSeek LLM pool, layered memory prompt builder, HTTP 402 auto-retry |
| `videos.mjs` | Short-video recommendation engine, anti-homogenization throttling, KOLs, ad boosts, exposure |
| `industries.mjs` | 22+ vertical industry blueprints, B2B supply chain definitions, demographic customer matching |
| `town.mjs` | Road/plot expansion, industry P&L settlement, shop pivots/transfers, multi-officer police dispatch |
| `life_events.mjs` | AI survival toolbox executor, 3-strike relief cap, foreclosure auctions, bystander 120, inheritance, divorce |
| `traffic.mjs` | Vehicle traffic, collisions, dual 120 ambulances (`call120` / `dispatch120`), funerals |
| `divine.mjs` | Natural-language God Mode oracle & dream parser + personality-driven psychological responses |
| `public/village.mjs` | Procedural modular 3D building assembler (skyscrapers, mines, steel mills, cafes, neon venues) |
| `public/map.mjs` | WebGL 3D / 2D hybrid renderer, smooth weather/daylight, Cinema Mode camera, POV mode |
| `public/actor.mjs` | Articulated 3D character poses, 10-color pastel umbrellas, ground shadows |
| `public/app.mjs` | Interactive drawer UI, Short-Video hub, Live Forbes FLIP leaderboard, God Mode console |

---

## 📄 License

Released under the [MIT License](./LICENSE). Feel free to fork, experiment, add new industries or social rules, and watch what your AI civilization invents!
