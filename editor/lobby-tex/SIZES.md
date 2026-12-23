# Lobby texture sizes: JPG vs KTX2 (Basis, etc1s; mipmaps included)

| map | px | jpg | ktx2 | jpg/ktx2 |
|---|---|---|---|---|
| deck_diff | 1024x1024 | 568492 | 137238 | 4.14x |
| deck_nor | 1024x1024 | 489773 | 103517 | 4.73x |
| deck_rough | 1024x1024 | 793854 | 150889 | 5.26x |
| floor_diff | 2048x2048 | 2836790 | 588512 | 4.82x |
| floor_nor | 2048x2048 | 2329386 | 465021 | 5.01x |
| floor_rough | 2048x2048 | 2250903 | 524488 | 4.29x |
| plate_diff | 1024x1024 | 692234 | 168567 | 4.11x |
| plate_nor | 1024x1024 | 770307 | 193946 | 3.97x |
| plate_rough | 1024x1024 | 775206 | 172289 | 4.50x |
| steel_diff | 1024x1024 | 455982 | 54947 | 8.30x |
| steel_nor | 1024x1024 | 331693 | 1366 | 242.82x |
| steel_rough | 1024x1024 | 295377 | 56968 | 5.18x |
| wall_diff | 1024x1024 | 793031 | 160754 | 4.93x |
| wall_nor | 1024x1024 | 409291 | 35376 | 11.57x |
| wall_rough | 1024x1024 | 626838 | 161318 | 3.89x |

Total jpg: 14419157 bytes, ktx2: 2975196 bytes (20.6% of jpg)

VRAM, uncompressed RGBA8 + mips: 128.0 MB
VRAM, GPU-compressed KTX2 (ETC2/BC1-class 4bpp, BC7 on devices that take it) + mips: 16.0 MB
