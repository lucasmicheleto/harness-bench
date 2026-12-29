import fs from 'node:fs/promises';
import path from 'node:path';
import { readJson, exists } from './util.js';
import { COMPONENTS } from './config.js';

export async function loadProfiles(profilesDir) {
  if (!profilesDir) return [];
  let files = [];
  try {
    files = await fs.readdir(profilesDir);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  const profileFiles = files.filter((f) => f.endsWith('.json')).sort();
  const rootDir = path.dirname(path.resolve(profilesDir));
  const profiles = [];
  const usedIds = new Set();
  for (const file of profileFiles) {
    const filePath = path.join(profilesDir, file);
    let raw;
    try {
      raw = await readJson(filePath);
    } catch (e) {
      throw new Error(`Invalid profile ${file}: ${e.message}`);
    }
    const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : file.replace(/\.json$/, '');
    if (usedIds.has(id)) throw new Error(`Duplicate ID: ${id}`);
    usedIds.add(id);
    const rawComponents = raw.components === undefined ? [] : raw.components;
    if (!Array.isArray(rawComponents)) throw new Error(`The "components" field must be an array in ${file}`);
    const components = [...new Set(rawComponents)];
    for (const comp of components) {
      if (!COMPONENTS.includes(comp)) throw new Error(`Invalid component "${comp}" in ${file}. Valid components: ${COMPONENTS.join(', ')}`);
    }
    let overlayDir = null;
    if (raw.overlayDir !== undefined && raw.overlayDir !== null) {
      if (typeof raw.overlayDir !== 'string' || !raw.overlayDir.trim()) throw new Error(`Profile ${id}: overlayDir must be a string.`);
      overlayDir = path.resolve(rootDir, raw.overlayDir);
      if (!(await exists(overlayDir))) throw new Error(`Profile ${id}: overlayDir not found: ${overlayDir}`);
    }
    let agent = null;
    if (raw.agent !== undefined && raw.agent !== null) {
      if (typeof raw.agent !== 'string' || !raw.agent.trim()) throw new Error(`Profile ${id}: agent must be a string.`);
      agent = raw.agent.trim();
    }
    profiles.push({
      id,
      name: raw.name || id,
      description: raw.description || '',
      components,
      overlayDir,
      agent,
      file: filePath,
    });
  }
  return profiles;
}

export function selectProfiles(profiles, selectors) {
  if (!selectors) return profiles;
  if (selectors === 'all' || (Array.isArray(selectors) && selectors.length === 0)) return profiles;
  const selectedIds = Array.isArray(selectors) ? selectors : String(selectors).split(',').map((s) => s.trim()).filter(Boolean);
  if (selectedIds.includes('all')) return profiles;
  const availableIds = profiles.map((p) => p.id).join(', ');
  for (const id of selectedIds) {
    if (!profiles.some((p) => p.id === id)) throw new Error(`Unknown profile: ${id}. Available: ${availableIds}`);
  }
  return selectedIds.map((id) => profiles.find((p) => p.id === id)).filter(Boolean);
}