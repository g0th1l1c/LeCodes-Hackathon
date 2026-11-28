import { networkInterfaces } from 'node:os'
import { fileURLToPath } from 'node:url'

// On Windows a host-only Ethernet adapter can outrank the phone's actual Wi-Fi network.
const args = process.argv.slice(2)
if (!args.some(arg => arg === '--host' || arg.startsWith('--host='))) {
  const wifi = Object.entries(networkInterfaces())
    .filter(([name]) => /wi-?fi|wireless|wlan|беспровод/i.test(name))
    .flatMap(([, addresses]) => addresses ?? [])
    .find(ip => ip.family === 'IPv4' && !ip.internal && !ip.address.startsWith('169.254.'))
  if (wifi) args.push('--host', wifi.address)
}
const cli = new URL('../node_modules/lecodes-cli/dist/index.js', import.meta.url)
process.argv = [process.execPath, fileURLToPath(cli), 'dev', ...args]
await import(cli.href)
