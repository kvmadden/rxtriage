import { tmpdir } from "node:os";
import { realpathSync } from "node:fs";
import { basename, dirname, isAbsolute, relative, resolve, sep } from "node:path";

function resolveExistingPath(path) {
  let candidate = resolve(path);
  const remaining = [];

  while (true) {
    try {
      return resolve(realpathSync.native(candidate), ...remaining.reverse());
    } catch (error) {
      if (error.code !== "ENOENT" && error.code !== "ENOTDIR") throw error;
      const parent = dirname(candidate);
      if (parent === candidate) throw error;
      remaining.push(basename(candidate));
      candidate = parent;
    }
  }
}

export function resolveShotsDirectory(requested, repoRoot, systemTemp = tmpdir(), workingDirectory = process.cwd()) {
  if (!requested) return resolve(systemTemp, "triage-demo-shots");

  const destination = resolve(workingDirectory, requested);
  const realRepoRoot = resolveExistingPath(repoRoot);
  const realDestination = resolveExistingPath(destination);
  const fromRepo = relative(realRepoRoot, realDestination);
  const isInsideRepo = fromRepo === "" || (
    !isAbsolute(fromRepo) && fromRepo !== ".." && !fromRepo.startsWith(`..${sep}`)
  );
  if (isInsideRepo) throw new Error(`CATALYST_SHOTS_DIR must resolve outside the repo: ${destination}`);
  return destination;
}
