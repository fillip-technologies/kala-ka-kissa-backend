// Run the existing content/API regression suite in its own migrated MySQL database.
import { execFileSync } from 'node:child_process';
import { disposableDatabase, projectRoot } from './helpers/disposableDatabase.js';
const database = await disposableDatabase('content');
try {
  // The legacy suite needs an ID-1 admin. Passwords are fixture-only, never real accounts.
  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      "import {PrismaClient} from '@prisma/client'; import bcrypt from 'bcryptjs'; const db=new PrismaClient(); try {await db.admin.create({data:{id:1,username:'test-superadmin',email:'superadmin@example.test',password:await bcrypt.hash('TestOnlyAdmin123!',4)}});} finally {await db.$disconnect();}",
    ],
    { cwd: projectRoot, env: database.env, stdio: 'inherit' },
  );
  execFileSync(process.execPath, ['tests/site-api.integration.js'], {
    cwd: projectRoot,
    env: database.env,
    stdio: 'inherit',
  });
} finally {
  await database.close();
}
