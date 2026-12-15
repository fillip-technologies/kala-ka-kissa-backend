// Separate real-source coverage from synthetic mock modules. A mocked module must
// never overwrite the coverage record for the real model/service with the same URL.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url)),
  base = 'tests/';
const core = fs
  .readdirSync(path.join(root, base))
  .filter((name) => name.endsWith('.test.js'))
  .map((name) => base + name);
const units = fs
  .readdirSync(path.join(root, base, 'unit'))
  .filter((name) => name.endsWith('.test.js'))
  .map((name) => base + 'unit/' + name);
const scopes = {
  contract: { include: ['shared/apiEndpoints.js'], tests: [base + 'unit/endpointContract.test.js', base + 'unit/apiConfig.test.js'] },
  controllers: { include: ['controllers/*.js'], tests: [...core, ...units] },
  models: {
    include: ['models/*.js'],
    tests: [base + 'unit/models.test.js', base + 'unit/modelFilesystem.test.js', base + 'unit/userRequestModels.test.js'],
  },
  gateways: {
    include: ['payments/*.js'],
    exclude: ['payments/service.js'],
    tests: [
      base + 'paymentAdapters.test.js',
      base + 'commercePricing.test.js',
      base + 'unit/gatewayTransport.test.js',
    ],
  },
  paymentService: {
    include: ['payments/service.js'],
    tests: [base + 'unit/paymentService.test.js'],
  },
  middleware: {
    include: ['middleware/*.js'],
    tests: [
      base + 'unit/security.test.js',
      base + 'unit/authValidation.test.js',
      base + 'unit/uploadMiddleware.test.js',
    ],
  },
  utilities: {
    include: ['utils/*.js'],
    tests: [
      ...core,
      base + 'unit/uploads.test.js',
      base + 'unit/validators.test.js',
      base + 'unit/presentation.test.js',
    ],
  },
};
const directory = path.join(root, 'outputs/tests/coverage-all');
fs.mkdirSync(directory, { recursive: true });
const files = [],
  groups = {};
function totals(rows) {
  return Object.fromEntries(
    ['lines', 'branches', 'functions'].map((metric) => {
      const total = rows.reduce((sum, row) => sum + row[metric].total, 0),
        covered = rows.reduce((sum, row) => sum + row[metric].covered, 0);
      return [
        metric,
        {
          total,
          covered,
          percent: total ? Number(((covered / total) * 100).toFixed(2)) : 100,
        },
      ];
    }),
  );
}
for (const [name, scope] of Object.entries(scopes)) {
  console.log('\n=== Real-source coverage: ' + name + ' ===');
  const output = 'outputs/tests/coverage-all/' + name + '.info';
  const args = [
    '--experimental-test-module-mocks',
    '--experimental-test-coverage',
    '--test',
    ...scope.include.map((file) => '--test-coverage-include=' + file),
    ...(scope.exclude || []).map(
      (file) => '--test-coverage-exclude=' + file,
    ),
    '--test-reporter=spec',
    '--test-reporter-destination=stdout',
    '--test-reporter=lcov',
    '--test-reporter-destination=' + output,
    ...scope.tests,
  ];
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    stdio: 'inherit',
    env: {
      ...process.env,
      DATABASE_URL: 'mysql://unit:unused@127.0.0.1:9/kkk_unit_no_database',
      JWT_SECRET: 'unit-only-jwt-secret-at-least-32-characters',
      COMMERCE_SECRET_KEY: 'unit-only-secret-at-least-32-characters',
    },
  });
  if (result.status !== 0) {
    process.exitCode = 1;
    throw new Error('Coverage scope failed: ' + name);
  }
  const records = fs
    .readFileSync(path.join(root, output), 'utf8')
    .split('end_of_record')
    .filter((row) => row.includes('SF:'))
    .map((record) => {
      const value = Object.fromEntries(
        record
          .trim()
          .split(/\r?\n/)
          .filter((line) => /^(SF|LF|LH|FNF|FNH|BRF|BRH):/.test(line))
          .map((line) => [
            line.slice(0, line.indexOf(':')),
            line.slice(line.indexOf(':') + 1),
          ]),
      );
      return {
        file: value.SF,
        scope: name,
        lines: { total: Number(value.LF), covered: Number(value.LH) },
        functions: { total: Number(value.FNF), covered: Number(value.FNH) },
        branches: { total: Number(value.BRF), covered: Number(value.BRH) },
      };
    });
  files.push(...records);
  groups[name] = { fileCount: records.length, ...totals(records) };
}
if (new Set(files.map((row) => row.file)).size !== files.length)
  throw new Error('Overlapping coverage scopes would double-count source files');
// Inventory guard: a new backend source cannot silently disappear from the denominator.
const expectedFiles = ['controllers', 'models', 'payments', 'middleware', 'utils'].flatMap(
  (folder) =>
    fs
      .readdirSync(path.join(root, folder))
      .filter((name) => name.endsWith('.js'))
      .map((name) => path.resolve(root, folder, name)),
);
const measuredFiles = new Set(files.map((row) => path.resolve(row.file)));
const missingFiles = expectedFiles.filter((file) => !measuredFiles.has(file));
if (missingFiles.length)
  throw new Error('Backend coverage is missing real source files: ' + missingFiles.join(', '));
const summary = {
  generatedAt: new Date().toISOString(),
  scope:
    'Real models/controllers/gateway/service/auth middleware/utilities, measured in isolated unit runs; no live provider/browser coverage',
  sourceFileCount: files.length,
  groups,
  ...totals(files),
  files,
};
fs.writeFileSync(
  path.join(directory, 'summary.json'),
  JSON.stringify(summary, null, 2) + '\n',
);
console.log(
  '\nBackend measured coverage:',
  JSON.stringify({ ...totals(files), groups }, null, 2),
);
