# Media providers

Local imports verify signatures and inspect streams with FFprobe. The editor supports images, video, GIF, supported WebP animations and common audio streams. Maximum defaults are 100 MiB, 300 source seconds and 10 output seconds. The browser's own playback codec support can differ from FFmpeg.

YouTube and TikTok link resolution is optional. Enabled adapters request metadata only. They require HTTPS and known hosts, pin public DNS answers for each request, bound the response, decline oEmbed redirects and bound short-link resolution to TikTok hosts. The browser does not render returned HTML. Manual upload is available when an authorized download is unavailable. YouTube restricts download, caching and component separation under its API terms. [YouTube developer policies](https://developers.google.com/youtube/terms/developer-policies) · [TikTok embed documentation](https://developers.tiktok.com/doc/embed-videos/)

The optional yt-dlp capability probe reports the version of a configured external executable without fetching a video. A network sandbox and a permitted download route are prerequisites to turning on remote binary import. Import progress and cancellation for yt-dlp downloads remain pending. The distribution does not bundle yt-dlp, collect cookies, remove watermarks or modify media obtained from third-party websites.
