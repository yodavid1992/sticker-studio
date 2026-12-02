# Third-party notices

The [GPL-3.0-only license](LICENSE) applies to Sticker Studio's original code. Each third-party component retains its upstream copyright, license and other notices. This inventory identifies components that need attention when preparing a release. The exact license files and notices must accompany each distribution as required by the applicable terms.

| Component | License and notice |
| --- | --- |
| Baileys 7.0.0-rc14 | MIT. Copyright © 2025 Rajeh Taher/WhiskeySockets. [Upstream license](https://github.com/WhiskeySockets/Baileys/blob/v7.0.0-rc14/LICENSE) |
| libsignal 6.0.0 | GPLv3. The dependency uses the historical SPDX identifier `GPL-3.0`. Preserve the copyright and license information in the installed package and its sources. [Upstream project](https://github.com/WhiskeySockets/libsignal-node) |
| zip.js 2.25.1 and WaveSurfer.js 7.12.12 | BSD-3-Clause. Copyright © 2023 Gildas Lormeau and © 2012–2023 katspaugh and contributors, respectively. Preserve the complete licenses shipped with both packages. |
| Lucide React 1.85.0 | ISC with MIT notices for portions derived from Feather. Preserve both notices from the package. [Upstream license](https://lucide.dev/license) |
| Manrope 5.3.0 via Fontsource | SIL OFL-1.1. Copyright © 2019 The Manrope Project Authors. Include the original notice and OFL text with redistributed font files. [Upstream license](https://github.com/sharanda/manrope/blob/master/OFL.txt) |
| Sharp 0.35.5, libvips and optional platform packages | Sharp declares Apache-2.0. Optional binary packages can include LGPL-3.0-or-later and MIT components. Preserve the exact notices for each platform build. [Sharp licensing](https://sharp.pixelplumbing.com/#licensing) |
| Busboy 1.6.0 and Streamsearch 1.1.0 | MIT in the installed `LICENSE` files. Copyright Brian White. |
| FFmpeg 9.1, FFprobe and libx264 in Docker | The current FFmpeg build uses GPL version 2 or later with `--enable-gpl` and `--enable-libx264`. Include the terms and notices for the exact binaries and linked libraries. [FFmpeg licensing](https://ffmpeg.org/legal.html) |
| Node.js, Debian packages and DejaVu fonts in Docker | Preserve Node.js's bundled license notices, Debian package copyright and license files, and the license notices accompanying DejaVu. Review the exact runtime image digest and its layers. [Node.js licensing](https://github.com/nodejs/node/blob/main/LICENSE) |

`package-lock.json` records the dependency versions and declared licenses. The upstream files distributed with each package provide the complete terms. The optional local `yt-dlp` executable is absent from the Docker build. Its license and bundled components depend on the distribution selected.

The landing illustration is an original generated asset for Sticker Studio. The demonstration chime is synthesized locally. The project logo and illustration are outside the code license declaration. Personal videos and PoC output files are excluded from the container build context.

[Compatibility review and outstanding distribution obligations](docs/LICENSE-AUDIT.md)
