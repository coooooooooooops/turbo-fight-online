/* Turbo - minimal libretro frontend exported to WebAssembly. */
#include <stdint.h>
#include <stdbool.h>
#include <stdlib.h>
#include <string.h>
#include <stdarg.h>
#include "libretro.h"

#define EXPORT(name) __attribute__((export_name(#name)))

static uint16_t pads[2];
static uint8_t  fb[256 * 239 * 4];
static unsigned fb_w = 256, fb_h = 224;
static int16_t  audio_buf[4096 * 2];
static unsigned audio_frames;
static uint8_t *state_buf;
static size_t   state_size;
static bool     render_video = true;

static void log_noop(enum retro_log_level l, const char *fmt, ...) { (void)l; (void)fmt; }

static bool env_cb(unsigned cmd, void *data)
{
   switch (cmd) {
   case RETRO_ENVIRONMENT_GET_LOG_INTERFACE:
      ((struct retro_log_callback *)data)->log = log_noop; return true;
   case RETRO_ENVIRONMENT_SET_PIXEL_FORMAT:
      return *(enum retro_pixel_format *)data == RETRO_PIXEL_FORMAT_RGB565;
   case RETRO_ENVIRONMENT_GET_INPUT_BITMASKS: return true;
   case RETRO_ENVIRONMENT_GET_AUDIO_VIDEO_ENABLE:
      *(int *)data = render_video ? 3 : 2; return true;
   case RETRO_ENVIRONMENT_GET_VARIABLE:
      ((struct retro_variable *)data)->value = NULL; return false;
   case RETRO_ENVIRONMENT_GET_VARIABLE_UPDATE:
      *(bool *)data = false; return true;
   default: return false;
   }
}

static void video_cb(const void *data, unsigned w, unsigned h, size_t pitch)
{
   if (!data) return;
   if (w > 256) w = 256; /* hi-res frames: keep left half (SF2T is 256 wide) */
   if (h > 239) h = 239;
   fb_w = w; fb_h = h;
   for (unsigned y = 0; y < h; y++) {
      const uint16_t *src = (const uint16_t *)((const uint8_t *)data + y * pitch);
      uint8_t *dst = fb + y * 256 * 4;
      for (unsigned x = 0; x < w; x++) {
         uint16_t c = src[x];
         uint8_t r = (c >> 11) & 31, g = (c >> 5) & 63, b = c & 31;
         dst[0] = (r << 3) | (r >> 2);
         dst[1] = (g << 2) | (g >> 4);
         dst[2] = (b << 3) | (b >> 2);
         dst[3] = 255;
         dst += 4;
      }
   }
}

static size_t audio_batch_cb(const int16_t *data, size_t frames)
{
   size_t room = 4096 - audio_frames;
   if (frames > room) frames = room;
   memcpy(audio_buf + audio_frames * 2, data, frames * 4);
   audio_frames += frames;
   return frames;
}
static void audio_cb(int16_t l, int16_t r) { int16_t s[2] = { l, r }; audio_batch_cb(s, 1); }
static void poll_cb(void) {}
static int16_t input_cb(unsigned port, unsigned device, unsigned index, unsigned id)
{
   (void)index;
   if (port > 1 || device != RETRO_DEVICE_JOYPAD) return 0;
   if (id == RETRO_DEVICE_ID_JOYPAD_MASK) return (int16_t)pads[port];
   return (pads[port] >> id) & 1;
}

EXPORT(turbo_alloc) void *turbo_alloc(size_t n) { return malloc(n); }
EXPORT(turbo_free) void turbo_free(void *p) { free(p); }

EXPORT(turbo_init) void turbo_init(void)
{
   retro_set_environment(env_cb);
   retro_set_video_refresh(video_cb);
   retro_set_audio_sample(audio_cb);
   retro_set_audio_sample_batch(audio_batch_cb);
   retro_set_input_poll(poll_cb);
   retro_set_input_state(input_cb);
   retro_init();
}

EXPORT(turbo_load) int turbo_load(const uint8_t *rom, size_t size)
{
   struct retro_game_info info = { 0 };
   info.data = rom; info.size = size; info.path = "rom.smc";
   if (!retro_load_game(&info)) return 0;
   state_size = retro_serialize_size();
   state_buf = malloc(state_size);
   return 1;
}

/* pads use the libretro bit layout: B=0 Y=1 SEL=2 START=3 UP=4 DOWN=5 LEFT=6 RIGHT=7 A=8 X=9 L=10 R=11 */
EXPORT(turbo_frame) void turbo_frame(unsigned p1, unsigned p2, int video)
{
   pads[0] = p1; pads[1] = p2;
   render_video = video != 0;
   audio_frames = 0;
   retro_run();
}

EXPORT(turbo_reset) void turbo_reset(void) { retro_reset(); }
EXPORT(turbo_fb) uint8_t *turbo_fb(void) { return fb; }
EXPORT(turbo_fb_h) unsigned turbo_fb_h(void) { return fb_h; }
EXPORT(turbo_audio) int16_t *turbo_audio(void) { return audio_buf; }
EXPORT(turbo_audio_frames) unsigned turbo_audio_frames(void) { return audio_frames; }
EXPORT(turbo_wram) uint8_t *turbo_wram(void) { return retro_get_memory_data(RETRO_MEMORY_SYSTEM_RAM); }
EXPORT(turbo_state_size) size_t turbo_state_size(void) { return state_size; }
EXPORT(turbo_state_buf) uint8_t *turbo_state_buf(void) { return state_buf; }
EXPORT(turbo_save) int turbo_save(void) { return retro_serialize(state_buf, state_size); }
EXPORT(turbo_restore) int turbo_restore(void) { return retro_unserialize(state_buf, state_size); }
