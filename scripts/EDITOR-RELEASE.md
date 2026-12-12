# Editor releases

Edit `editor/src/` and test the candidate. Before publishing a new editor release, run `python3 scripts/stamp-editor-build.py` once, commit the numbered `editor/builds/` directory it creates and `editor/index.html`, and verify the public editor shows the new Build number under START and below the FPS readout.

Do not edit or delete a published numbered directory. If a numbered release needs a correction, publish the next number. Keep large assets outside the numbered code directory; give changed game assets new URLs so old cached files remain useful on the build that references them. The shared vendor scripts should likewise get new URLs if their code changes.
