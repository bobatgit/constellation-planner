# Two stages: build the app, then run the service with production files only.
FROM node:22-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY packages/schema/package.json packages/schema/package.json
COPY packages/tables/package.json packages/tables/package.json
COPY packages/engine/package.json packages/engine/package.json
COPY packages/ai/package.json packages/ai/package.json
COPY packages/exporters/package.json packages/exporters/package.json
COPY services/relay/package.json services/relay/package.json
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM node:22-alpine AS runtime
WORKDIR /repo
ENV NODE_ENV=production
ENV PORT=8080
RUN corepack enable && addgroup -S app && adduser -S app -G app
COPY --from=build /repo ./
USER app
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["pnpm", "--filter", "@cp/relay", "start"]
