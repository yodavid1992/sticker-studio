FROM node:24-bookworm-slim AS ffmpeg
ARG FFMPEG_VERSION=9.1
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl xz-utils gcc make libc6-dev pkg-config \
    libx264-dev libwebp-dev libopus-dev libmp3lame-dev libfreetype6-dev libharfbuzz-dev zlib1g-dev \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /compile
RUN curl --fail --silent --show-error --location "https://ffmpeg.org/releases/ffmpeg-${FFMPEG_VERSION}.tar.xz" -o ffmpeg.tar.xz \
    && tar --strip-components=1 -xf ffmpeg.tar.xz \
    && ./configure --prefix=/opt/media --disable-doc --disable-ffplay --disable-debug --disable-autodetect --disable-x86asm \
       --enable-gpl --enable-libx264 --enable-libwebp --enable-libopus --enable-libmp3lame --enable-libfreetype \
       --enable-libharfbuzz --enable-zlib \
    && make -j"$(nproc)" ffmpeg ffprobe \
    && install -D ffmpeg /opt/media/bin/ffmpeg \
    && install -D ffprobe /opt/media/bin/ffprobe

FROM node:24-bookworm-slim AS build
WORKDIR /studio
COPY package*.json tsconfig*.json ./
COPY apps ./apps
COPY packages ./packages
COPY src ./src
RUN npm ci && npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libx264-164 libwebp7 libwebpdemux2 libwebpmux3 \
    libopus0 libmp3lame0 libfreetype6 libharfbuzz0b zlib1g fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /studio
COPY --from=ffmpeg /opt/media/bin/ /usr/local/bin/
COPY --from=build /studio/package.json ./
COPY --from=build /studio/node_modules ./node_modules
COPY --from=build /studio/build ./build
COPY --from=build /studio/apps/web/dist ./apps/web/dist
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD ["node","-e","fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node","build/apps/api/src/server.js"]
