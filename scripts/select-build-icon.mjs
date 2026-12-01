import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function selectBuildIcon(date, runnerOS) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Europe/Paris',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(date);
  const month = Number(parts.find((part) => part.type === 'month').value);
  const day = Number(parts.find((part) => part.type === 'day').value);
  const season =
    month === 12
      ? 'winter'
      : month === 10
        ? 'halloween'
        : month === 4
          ? 'easter'
          : month === 6 && day === 28
            ? 'birthday'
            : month === 2 && day === 14
              ? 'valentine'
              : 'normal';
  return {
    month,
    day,
    season,
    args:
      season !== 'normal' && runnerOS === 'Windows'
        ? `--config src-tauri/tauri.${season}.conf.json`
        : '',
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const selection = selectBuildIcon(new Date(), process.env.RUNNER_OS);
  appendFileSync(
    process.env.GITHUB_ENV,
    `LAUNCHED_BUILD_SEASON=${selection.season}\n`,
  );
  appendFileSync(process.env.GITHUB_OUTPUT, `args=${selection.args}\n`);
  console.log(
    `Build season (Europe/Paris ${selection.month}/${selection.day}): ${selection.season}; ${selection.args || 'default bundle icons'}`,
  );
}
