# Outside `nix develop`, run tools through the flake's dev shell.
dev := if env("IN_NIX_SHELL", "") == "" { "nix develop --command" } else { "" }
url := "http://localhost:7777"

# List recipes
default:
    @just --list

# Install dependencies (once after cloning)
install:
    {{ dev }} pnpm install --frozen-lockfile

# Develop with hot reload on http://localhost:5173 (run `just server` too for online races)
dev:
    {{ dev }} pnpm dev

# Build the site into build/
build:
    {{ dev }} pnpm build

# Build, then serve the game and run the game server, both on port 7777
serve *args: build
    {{ dev }} pnpm server {{ args }}

# Only run the server, e.g. `just server --port=8080 --autostart=2 --laps=3 --bots=6`
server *args:
    {{ dev }} pnpm server {{ args }}

# Type check, formatting and unit tests
check:
    {{ dev }} pnpm check
    {{ dev }} pnpm exec prettier --check .
    {{ dev }} pnpm test

# Format everything
fmt:
    {{ dev }} pnpm format

# A whole online session in headless browsers (needs `just serve` running, with nobody on it)
e2e:
    {{ dev }} node e2e/online.ts {{ url }}

# Nothing on screen may move by itself: menu, settings, lobby and HUD (needs `just serve` running, empty)
layout:
    {{ dev }} node e2e/layout.ts {{ url }}

# Phones in landscape: rotate gate, menu fit, touch controls and item tap (needs `just serve`)
mobile:
    {{ dev }} node e2e/mobile.ts {{ url }}

# Screenshots of the menu and every track in e2e/out/ (needs `just serve` running)
shots:
    {{ dev }} node e2e/shots.ts {{ url }}

# Uncapped frame rates per track (needs `just serve` running)
perf:
    {{ dev }} node e2e/perf.ts {{ url }}

# Deploy: move the release branch up to main, which must be pushed. Render deploys it once CI passes
release:
    git fetch origin
    git push origin origin/main:refs/heads/release

# Regenerate the synthesized sound effects in static/sfx
sfx:
    {{ dev }} python3 tools/gen_sfx.py static/sfx

# Repaint the tileable ground textures in static/textures
textures:
    {{ dev }} python3 tools/gen_textures.py static/textures

# Redraw the home-screen icons in static/
icons:
    {{ dev }} python3 tools/gen_icons.py static

# Rebuild the car, props and tracks with Baku (`ba` must be on PATH)
models:
    ba --session pitlane script --root . --module_paths tools/baku --params '{"root": "{{ justfile_directory() }}"}' tools/baku/build.js
