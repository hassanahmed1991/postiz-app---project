#!/usr/bin/env bash
set -euo pipefail

: "${OCODA_REVIEW_ORIGIN_KEY:?Set the review proxy key}"
: "${OCODA_REVIEW_ADMIN_PASSWORD:?Set the review administrator password}"
[[ "$OCODA_REVIEW_ORIGIN_KEY" =~ ^[a-f0-9]{64}$ ]]

node node_modules/prisma/build/index.js db push \
  --schema libraries/nestjs-libraries/src/database/prisma/schema.prisma \
  --skip-generate

node <<'NODE'
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');
const prisma = new PrismaClient();

async function provisionReviewAdmin() {
  const email = 'review-admin@ocoda.test';
  const providerName = 'LOCAL';
  const existing = await prisma.user.findUnique({
    where: { email_providerName: { email, providerName } },
  });
  if (existing) return;

  await prisma.user.create({
    data: {
      email,
      providerName,
      password: await bcrypt.hash(process.env.OCODA_REVIEW_ADMIN_PASSWORD, 10),
      isSuperAdmin: true,
      activated: true,
      timezone: 0,
      organizations: {
        create: {
          role: 'SUPERADMIN',
          organization: {
            create: { name: 'Ocoda Review', workspaceSlug: 'ocoda-review' },
          },
        },
      },
    },
  });
}

provisionReviewAdmin()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
NODE

mkdir -p /uploads
sed -i "/server_name _;/a\        set \$ocoda_review_access \"\$uri:\$http_x_ocoda_origin\";\n        if (\$ocoda_review_access !~ \"^(/api/:[^:]*|.*:${OCODA_REVIEW_ORIGIN_KEY})\$\") { return 403; }" /etc/nginx/nginx.conf
nginx -t
nginx
export PORT=3000
pnpm --filter ./apps/backend run pm2
pnpm --filter ./apps/frontend run pm2
pnpm --filter ./apps/orchestrator run pm2
exec pm2 logs --raw
