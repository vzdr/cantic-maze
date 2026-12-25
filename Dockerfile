# Cantic Maze in front of a website in any language:
#
#   docker run -d -p 8080:8080 ghcr.io/vzdr/cantic-maze cs_<your website's number> app:3000
#
# All of it lies in one folder, /maze, and needs nothing around it. So it can also be put into a website's own image, whatever that one is made from:
#
#   COPY --from=ghcr.io/vzdr/cantic-maze /maze /maze
#   CMD ["/maze/cantic-maze", "cs_<your website's number>", "--", "gunicorn", "-b", "0.0.0.0:8000", "app:app"]

FROM --platform=$BUILDPLATFORM node:24-alpine AS code
WORKDIR /code
COPY package.json package-lock.json tsconfig.json tsconfig.build.json tsconfig.cjs.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY scripts scripts
COPY src src
RUN npm run build && rm -rf dist/cjs && find dist -name '*.d.ts' -delete

# The first program of it: one file that needs nothing around it.
FROM --platform=$BUILDPLATFORM golang:1.27-alpine AS launcher
ARG TARGETOS TARGETARCH
COPY launcher/main.go /launcher/main.go
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -trimpath -ldflags '-s -w' -o /launcher/cantic-maze /launcher/main.go

# Node as it is for the machine that the image is for.
FROM node:24-alpine AS node

FROM --platform=$BUILDPLATFORM alpine:3.22 AS folder
RUN apk add --no-cache patchelf
COPY --from=node /usr/local/bin/node /maze/node
COPY --from=node /usr/lib/libstdc++.so.6 /usr/lib/libgcc_s.so.1 /lib/ld-musl-*.so.1 /maze/lib/
ADD --chmod=644 https://raw.githubusercontent.com/nodejs/node/v24.x/LICENSE /maze/licenses/node
COPY --from=launcher /usr/local/go/LICENSE /maze/licenses/go
COPY launcher/licenses /maze/licenses/
COPY --from=node /lib/apk/db/installed /from/installed
COPY --from=launcher /launcher/cantic-maze /maze/cantic-maze
COPY --from=code /code/dist /maze/dist
COPY package.json LICENSE README.md /maze/
# Everything that Node needs is taken from beside it, so what else there is on the machine does not matter. What is set there is taken aside (launcher/main.go).
RUN mv /maze/lib/ld-musl-*.so.1 /maze/lib/ld-musl.so.1 \
    && patchelf --set-interpreter /maze/lib/ld-musl.so.1 --set-rpath /maze/lib /maze/node \
    && awk -F: '/^P:/{name=$2} /^V:/ && name ~ /^(musl|libgcc|libstdc[+][+])$/ {print name, $2}' /from/installed > /tmp/its \
    && test "$(wc -l < /tmp/its)" = 3 \
    && { echo "The libraries in /maze/lib are those of Alpine Linux, unchanged:"; cat /tmp/its; echo "What they are made from: https://gitlab.alpinelinux.org/alpine/aports. Their licences lie here: musl, gcc with gcc-runtime-exception."; } > /maze/licenses/README \
    && chmod 644 /maze/licenses/* \
    && chmod 755 /maze/licenses \
    && mkdir -m 1777 -p /top/tmp

FROM scratch
COPY --from=folder /top /
COPY --from=folder /maze /maze
ENV HOME=/tmp MAZE_IN_IMAGE=1
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/maze/cantic-maze"]
