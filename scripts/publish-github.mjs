import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'));

const publishConfig = Array.isArray(pkg.build?.publish)
  ? pkg.build.publish.find((entry) => entry?.provider === 'github')
  : pkg.build?.publish;

if (!publishConfig?.owner || !publishConfig?.repo) {
  console.error('GitHub publish configuration missing in package.json.');
  process.exit(1);
}

const token =
  process.env.GH_TOKEN ||
  process.env.GITHUB_TOKEN ||
  process.env.GITHUB_RELEASE_TOKEN;

if (!token) {
  console.error('Missing GH_TOKEN/GITHUB_TOKEN for publishing release.');
  process.exit(1);
}

const owner = publishConfig.owner;
const repo = publishConfig.repo;
const version = pkg.version;
const tag = `v${version}`;
const targetCommitish = process.env.GITHUB_SHA || 'main';
const apiBase = `https://api.github.com/repos/${owner}/${repo}`;

async function ghRequest(path, options = {}) {
  const response = await fetch(`${apiBase}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'pontobase-release-publisher',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  if (response.status === 204) {
    return null;
  }

  const text = await response.text();
  if (!response.ok) {
    throw new Error(`GitHub API ${options.method || 'GET'} ${path} failed (${response.status}): ${text}`);
  }

  return text ? JSON.parse(text) : null;
}

async function prepareDraftRelease() {
  const releases = await ghRequest('/releases?per_page=30');
  const matching = releases.filter((r) => r.tag_name === tag || r.tag_name === version);

  const published = matching.find((r) => !r.draft);
  if (published) {
    console.log(`Published release ${tag} already exists (id=${published.id}).`);
    return { releaseId: published.id, ownsDraft: false };
  }

  for (const staleDraft of matching.filter((r) => r.draft)) {
    console.log(`Removing stale draft release ${staleDraft.id} for ${tag}...`);
    await ghRequest(`/releases/${staleDraft.id}`, { method: 'DELETE' });
  }

  console.log(`Creating atomic draft release ${tag} at ${targetCommitish}...`);
  const created = await ghRequest('/releases', {
    method: 'POST',
    body: JSON.stringify({
      tag_name: tag,
      target_commitish: targetCommitish,
      name: version,
      draft: true,
      prerelease: false,
    }),
  });

  console.log(`Draft release created (id=${created.id}).`);
  return { releaseId: created.id, ownsDraft: true };
}

async function cleanupDraft(releaseId) {
  try {
    await ghRequest(`/releases/${releaseId}`, { method: 'DELETE' });
    console.log(`Cleaned up incomplete draft release ${releaseId}.`);
  } catch (err) {
    console.error(`Failed to clean up draft release ${releaseId}:`, err.message);
  }
}

async function finalizeRelease(releaseId) {
  const assets = await ghRequest(`/releases/${releaseId}/assets?per_page=50`);
  const uploadedNames = assets
    .filter((asset) => asset.state === 'uploaded')
    .map((asset) => asset.name);

  console.log(`Uploaded assets on ${tag}: ${uploadedNames.join(', ')}`);

  if (!uploadedNames.includes('latest.yml')) {
    throw new Error(`Missing required asset latest.yml on draft release ${releaseId}.`);
  }

  const hasInstaller = uploadedNames.some((name) => /Setup-.*\.exe$/i.test(name));
  if (!hasInstaller) {
    throw new Error(`Missing Setup installer .exe on draft release ${releaseId}.`);
  }

  await ghRequest(`/releases/${releaseId}`, {
    method: 'PATCH',
    body: JSON.stringify({
      draft: false,
      tag_name: tag,
      target_commitish: targetCommitish,
    }),
  });

  console.log(`Release ${tag} published atomically with all update metadata.`);
}

async function main() {
  const { releaseId, ownsDraft } = await prepareDraftRelease();

  const cliPath = resolve(rootDir, 'node_modules/electron-builder/cli.js');
  const result = spawnSync(process.execPath, [cliPath, '--win', '--publish', 'always'], {
    cwd: rootDir,
    stdio: 'inherit',
    env: process.env,
  });

  if (result.status !== 0) {
    if (ownsDraft) {
      await cleanupDraft(releaseId);
    }
    process.exit(result.status ?? 1);
  }

  if (ownsDraft) {
    try {
      await finalizeRelease(releaseId);
    } catch (err) {
      console.error(err.message);
      await cleanupDraft(releaseId);
      process.exit(1);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
