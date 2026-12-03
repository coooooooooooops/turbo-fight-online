#!/bin/sh
# Builds the Turbo SNES core (snes9x2005 libretro) to WebAssembly using clang + wasi-libc.
#   apt-get install clang lld wasi-libc libclang-rt-18-dev-wasm32
set -e
cd "$(dirname "$0")"
S=snes9x2005
[ -d $S ] || git clone --depth 1 https://github.com/libretro/snes9x2005.git $S
SRC="c4.c c4emu.c cheats2.c cheats.c clip.c cpu.c cpuexec.c cpuops.c data.c dma.c dsp1.c fxemu.c fxinst.c gfx.c getset.c globals.c memmap.c obc1.c ppu.c sa1.c sa1cpu.c sdd1.c sdd1emu.c seta010.c seta011.c seta018.c seta.c spc7110.c spc7110dec.c srtc.c tile.c apu.c soundux.c spc700.c"
FILES=""
for f in $SRC; do FILES="$FILES $S/source/$f"; done
mkdir -p ../public/core
clang --target=wasm32-wasi --sysroot=/usr -O3 -flto \
  -DLOAD_FROM_MEMORY -DFRONTEND_SUPPORTS_RGB565 -D__LIBRETRO__ \
  -mexec-model=reactor -Wno-everything \
  -I$S/source -I$S -I$S/libretro-common/include \
  $FILES $S/libretro.c glue/turbo_glue.c \
  -Wl,--strip-all -Wl,-z,stack-size=1048576 \
  -o ../public/core/turbo-core.wasm
ls -la ../public/core/turbo-core.wasm
