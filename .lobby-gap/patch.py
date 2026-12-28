#!/usr/bin/env python3
"""Build 125 lobby missing wall: the graffiti backdrop wall left behind the
shortened bay. Moves and enlarges the board so it fills the opening again."""
import sys, os

root = sys.argv[1] if len(sys.argv) > 1 else '.'
p = os.path.join(root, 'editor/builds/125-finished-game-v15-audio/lobby-scene.js')
s = open(p, encoding='utf-8').read()

old = "    board(1, 1, 0, 0, 12.4, 9.26, 0.0, 3.05, -14.0);\n"
new = """    // Fares 28 Dec: "there's literally a missing wall in the lobby". The 24 Dec
    // room-shortening moved the far wall from z -9 to -4 and raised the bay
    // opening to 6.75 m, but the graffiti backdrop wall stayed at z -14, so
    // through the opening it no longer fills it: a 2-3 m band of flat background
    // showed above and beside the sheet (worst on a portrait phone, where the
    // bay fills the screen). The wall now stands just behind the bay (z -4.9,
    // clear of the wall at -4.5 and the apron boxes from -4.825 outward),
    // 13.2 x 9.86 m on the same 1200x896 sheet aspect, so the whole opening from
    // every menu and zoom camera (landscape 16:9, portrait 0.4-0.56, yaw drift,
    // car/badge/pet/gun zooms) lands inside the concrete sheet.
    board(1, 1, 0, 0, 13.2, 9.86, 0.0, 3.50, -4.9);
"""
c = s.count(old)
assert c == 1, 'lobby-scene.js: expected 1 board call, got %d' % c
s = s.replace(old, new, 1)
open(p, 'w', encoding='utf-8').write(s)
print('patched lobby-scene.js')
