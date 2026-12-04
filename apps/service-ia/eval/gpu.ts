// La garde thermique des campagnes (phase 22, D22-8e), partagée par eval/lancer.ts (agent)
// et eval/vision/ (phase 23). La machine s'est éteinte en surchauffe le 03/12/2026.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const executer = promisify(execFile);

export async function temperatureGpu(): Promise<number | null> {
  try {
    const { stdout } = await executer('nvidia-smi', ['--query-gpu=temperature.gpu', '--format=csv,noheader,nounits']);
    const t = Number(stdout.trim().split('\n')[0]);
    return Number.isFinite(t) ? t : null;
  } catch {
    return null; // pas de GPU NVIDIA : pas de surveillance (la pause fixe reste)
  }
}

export const dormir = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/** Au-dessus de tempMax, attendre que le GPU redescende à tempMax − 15 °C. */
export async function laisserRefroidir(tempMax: number): Promise<void> {
  let t = await temperatureGpu();
  if (t === null || t < tempMax) return;
  process.stdout.write(`   🌡  GPU à ${t} °C (≥ ${tempMax}) : pause jusqu'à ${tempMax - 15} °C`);
  while (t !== null && t > tempMax - 15) {
    await dormir(10_000);
    t = await temperatureGpu();
    process.stdout.write('.');
  }
  process.stdout.write(` ${t} °C\n`);
}
