# Lobby texture sizes: JPG vs KTX2

| map | px | jpg | ktx2 | jpg/ktx2 |
|---|---|---|---|---|
| deck_diff | 1024x1024 | 568492 | 137238 | 4.14x |
| deck_nor | 1024x1024 | 489773 | 913303 | 0.54x |
| deck_rough | 1024x1024 | 793854 | 150889 | 5.26x |
| floor_diff | 2048x2048 | 2836790 | 588512 | 4.82x |
| floor_nor | 2048x2048 | 2329386 | 4329515 | 0.54x |
| floor_rough | 2048x2048 | 2250903 | 524488 | 4.29x |
| plate_diff | 1024x1024 | 692234 | 168567 | 4.11x |
| plate_nor | 1024x1024 | 770307 | 1195883 | 0.64x |
| plate_rough | 1024x1024 | 775206 | 172289 | 4.50x |
| steel_diff | 1024x1024 | 455982 | 54947 | 8.30x |
| steel_nor | 1024x1024 | 331693 | 330689 | 1.00x |
| steel_rough | 1024x1024 | 295377 | 56968 | 5.18x |
| wall_diff | 1024x1024 | 793031 | 160754 | 4.93x |
| wall_nor | 1024x1024 | 409291 | 918612 | 0.45x |
| wall_rough | 1024x1024 | 626838 | 161318 | 3.89x |

Total jpg: 14419157 bytes, ktx2: 9863972 bytes (68.4% of jpg)

VRAM, uncompressed RGBA8 + mips: 128.0 MB
VRAM, GPU-compressed (KTX2 transcode to BC7/ASTC/ETC2) + mips: 32.0 MB
