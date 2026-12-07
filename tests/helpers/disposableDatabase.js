// Integration-only: creates a new database; never migrates or resets the configured app DB.
import 'dotenv/config';
import mysql from 'mysql2/promise';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const projectRoot = fileURLToPath(new URL('../../', import.meta.url));

export async function disposableDatabase(label) {
  if (!/^[a-z]+$/.test(label)) throw new Error('Invalid test database label');
  if (!process.env.DATABASE_URL)
    throw new Error('Set DATABASE_URL in root .env for local integration tests');
  const source = new URL(process.env.DATABASE_URL);
  if (
    source.protocol !== 'mysql:' ||
    !['localhost', '127.0.0.1', '[::1]'].includes(source.hostname)
  )
    throw new Error(
      'Integration tests require a local MySQL server. Remote database URLs are refused.',
    );
  const name = 'kkk_test_' + label + '_' + Date.now() + '_' + randomBytes(4).toString('hex');
  const connection = await mysql.createConnection({
    host: source.hostname,
    port: Number(source.port || 3306),
    user: decodeURIComponent(source.username),
    password: decodeURIComponent(source.password),
  });
  function assertOwned() {
    if (!/^kkk_test_[a-z]+_\d+_[a-f0-9]{8}$/.test(name) || source.pathname.slice(1) === name)
      throw new Error('Refusing to modify a non-test database');
  }
  let created = false;
  const target = new URL(source);
  target.pathname = '/' + name;
  const env = {
    ...process.env,
    DATABASE_URL: target.href,
    JWT_SECRET: randomBytes(32).toString('hex'),
    COMMERCE_SECRET_KEY: randomBytes(32).toString('hex'),
  };
  async function close() {
    try {
      if (created) {
        assertOwned();
        await connection.query('DROP DATABASE `' + name + '`');
        created = false;
        console.log('Removed owned test database:', name);
      }
    } finally {
      await connection.end();
    }
  }
  try {
    assertOwned();
    await connection.query('CREATE DATABASE `' + name + '` CHARACTER SET utf8mb4');
    created = true;
    execFileSync(
      process.execPath,
      [path.join(projectRoot, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'],
      { cwd: projectRoot, env, stdio: 'pipe' },
    );
    return { name, env, close };
  } catch (error) {
    await close();
    throw error;
  }
}
