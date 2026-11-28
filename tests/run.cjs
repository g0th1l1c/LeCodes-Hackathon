const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const { execFileSync } = require('node:child_process')
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'echoform-test-'))
try {
  execFileSync(
    process.execPath,
    [
      require.resolve('typescript/bin/tsc'),
      '--target',
      'ES2020',
      '--module',
      'commonjs',
      '--lib',
      'ES2020',
      '--skipLibCheck',
      '--outDir',
      out,
      'genome.ts',
      'surface.ts',
      'audio.ts',
      require.resolve('lecodes-sdk/global.d.ts'),
      require.resolve('lecodes-sdk/host.d.ts'),
    ],
    { stdio: 'inherit' },
  )
  for (const file of ['core', 'capture'])
    execFileSync(process.execPath, [path.join(__dirname, file + '.cjs'), out], {
      stdio: 'inherit',
    })
} finally {
  fs.rmSync(out, { recursive: true, force: true })
}
