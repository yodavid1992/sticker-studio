# Media engine

The API validates upload signatures and uses FFprobe to identify streams. Editing settings are declarative and bounded. FFmpeg receives an argument array and local random paths. User captions go into a text file with drawtext expansion disabled. Built-in symbols depend on the installed TTF selected for rendering.

The renderer applies temporal trim and visual transforms, text and effects, and encodes WebP. The adaptive ladder decreases quality and FPS when needed. Static output targets 100,000 bytes. Animated or sound output targets 500,000 bytes. Sound output uses an independent 48 kHz mono Ogg Opus resource at 32 kbps. These limits are application profiles, informed by prior experiments.

Generated WebP and PNG previews use the rendered assets. Source preview approximates the transforms in the browser. Alternate encodings are generated on demand. Seeking and thumbnails depend on the browser decoding the source. The WebP and audio exports are separate files. MP4 provides audiovisual preview and sharing as video.

The queue bounds active work and allows cancellation through an AbortSignal. Temporary files are deleted on cancellation, expiry or normal process shutdown. A crash can leave scratch files in the system temporary directory.
