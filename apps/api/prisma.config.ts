import 'dotenv/config';
import { definePrismaConfig } from 'prisma/config';
import { defineConfig as ormConfig } from '@prisma/orm-sqlite/config';

const connection =
  process.env.DATABASE_URL?.replace(/^file:/, '') ?? './prisma/dev.db';

export default definePrismaConfig({
  orm: ormConfig({
    contract: './src/prisma/contract.prisma',
    db: {
      // SQLite file path (not a prisma:// URL)
      connection,
    },
    migrations: {
      dir: 'migrations',
    },
  }),
});
