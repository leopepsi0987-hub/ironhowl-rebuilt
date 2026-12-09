# Ironhowl — Frostline Arena (Rebuilt)

A rebuilt, playable version of Ironhowl: Frostline Arena, using the original recovered
3D models, animations and sounds (maps, operatives, weapons, dances).

## What's better than the original
- **Phone controls**: floating left stick (push far to sprint), drag right side to aim, big FIRE / ADS / JUMP / CRCH / RLD / WALL buttons.
- **Shooting that hits**: hip-fire spread tightened ~30%, touch aim assist (toggle in menu), recoil that recovers, hitmarkers + hit sounds, headshot bonus kept from the original damage tables.
- **Smoother physics**: acceleration-based movement, coyote time, jump buffering, step-up, wall slide, no sticking on geometry.
- **Music & sounds**: lobby theme, per-weapon gunshots, kill/death/jump/land/reload sounds from the original game.

## Mode
Fang Duel 2v2 (you + a bot teammate vs 2 bot enemies) on the Frostline (ice4v4) map:
first to 5 rounds, 90s rounds, no respawn within a round, frost-wall ability (E / WALL button),
shrinking storm. Weapon stats (damage, falloff, fire rates, magazines, zoom) are taken from the
original game's own files.

## Run it
It's a static site — serve the folder and open it:
```
python3 -m http.server 8080
# open http://localhost:8080
```
Or import this repo into Lovable / any static host and publish.

Desktop: WASD + Shift + Space + C + R + E, click to lock mouse, RMB aim.
Mobile: dual virtual sticks + buttons.

## Recovered assets
Maps (ice4v4 + collision), 6 operatives, 46 animations + 7 dances, 12 weapons, frost wall,
carrot pet, and all gun/UI sounds were recovered from the original deployment.
