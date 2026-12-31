import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import type { BootstrapAssetItem } from '@hanton/shared-types';

export interface LocalSkillInfo {
  slug: string;
  name: string;
  description: string;
  dirPath: string;
  sourceLabel: string;
  fileCount: number;
  preview: string;
  isCloudManaged: boolean;
}

/** Built-in Chinese display names for common upstream DSH skills so `/` menu reads cleanly in Chinese */
export const BUILTIN_SKILL_ZH_LABELS: Record<string, string> = {
  'dsh-doc': '系统使用指南',
  'office-docx': 'Word 文档处理',
  'office-xlsx': 'Excel 表格处理',
  'office-pptx': 'PPT 演示文稿',
  'office-pdf': 'PDF 文档处理',
  docx: 'Word 文档处理',
  xlsx: 'Excel 表格处理',
  pptx: 'PPT 演示文稿',
  pdf: 'PDF 文档处理',
  'skill-creator': '技能创建助手',
  'hanton-media-studio': '生图与生视频助手',
  'hanton-workplace-guide': '汉顿团队工作流规范',
  'hanton-env-check-cli-guide': '汉顿终端自检 CLI 规范',
};

export function toValidSkillSlug(raw: string): string {
  const clean = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || `skill-${Date.now().toString(36).slice(-5)}`;
}

function parseSkillMetadata(mdContent: string, fallbackSlug: string): { slug: string; title: string; description: string } {
  let slug = toValidSkillSlug(fallbackSlug);
  let title = '';
  let description = '';

  const trimmed = mdContent.trimStart();
  let body = mdContent;
  if (trimmed.startsWith('---')) {
    const end = trimmed.indexOf('\n---', 3);
    if (end !== -1) {
      const fm = trimmed.slice(3, end);
      body = trimmed.slice(end + 4);
      const nameM = fm.match(/^\s*name\s*:\s*(.+)$/m);
      const titleM = fm.match(/^\s*(?:title|displayName|label)\s*:\s*(.+)$/m);
      const descM = fm.match(/^\s*description\s*:\s*(.+)$/m);
      if (nameM) slug = toValidSkillSlug(nameM[1].trim().replace(/^["']|["']$/g, ''));
      if (titleM) title = titleM[1].trim().replace(/^["']|["']$/g, '');
      if (descM) description = descM[1].trim().replace(/^["']|["']$/g, '');
    }
  }

  // Prefer first markdown H1 heading if it looks like a human-readable title (especially Chinese!)
  if (!title) {
    const h1 = body.match(/^\s*#\s+(.+)$/m);
    if (h1) title = h1[1].trim().replace(/[*`#]/g, '');
  }
  if (!title) title = BUILTIN_SKILL_ZH_LABELS[slug] || slug;
  if (!description) {
    const firstPara = body
      .split(/\r?\n/)
      .map((l) => l.trim())
      .find((l) => l && !l.startsWith('#') && !l.startsWith('```'));
    description = (firstPara || '本地安装的 Skill 技能').slice(0, 140);
  }
  return { slug, title, description };
}

function countFilesRecursive(dir: string): number {
  let count = 0;
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) count += countFilesRecursive(p);
      else count++;
    }
  } catch {
    // ignore
  }
  return count;
}

/**
 * Scans all standard Skill installation locations on the employee's PC:
 * - $DSH_HOME/skills (Hanton default)
 * - ~/.dsh/skills
 * - ~/.agents/skills
 * - ~/.claude/skills
 * Returns every locally installed Skill (including AI-generated or downloaded ones),
 * marking which ones are already managed by Cloud Hub.
 */
export function scanLocalInstalledSkills(hantonHome: string, cloudAssets: BootstrapAssetItem[]): LocalSkillInfo[] {
  const cloudSkillSlugs = new Set(cloudAssets.filter((a) => a.type === 'skill').map((a) => a.slug));
  const cloudSkillNames = new Map(cloudAssets.filter((a) => a.type === 'skill').map((a) => [a.slug, a.name]));

  const home = os.homedir();
  const roots: Array<{ dir: string; label: string }> = [
    { dir: path.join(hantonHome, 'skills'), label: '汉顿工作区' },
    { dir: path.join(home, '.dsh', 'skills'), label: '本地 .dsh' },
    { dir: path.join(home, '.agents', 'skills'), label: 'AI 工具 (.agents)' },
    { dir: path.join(home, '.claude', 'skills'), label: 'Claude/AI 技能库' },
  ];

  const seen = new Set<string>();
  const results: LocalSkillInfo[] = [];

  for (const r of roots) {
    if (!fs.existsSync(r.dir)) continue;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(r.dir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const skillDir = path.join(r.dir, entry.name);
      const skillMd = path.join(skillDir, 'SKILL.md');
      if (!fs.existsSync(skillMd)) continue;

      let content = '';
      try {
        content = fs.readFileSync(skillMd, 'utf8');
      } catch {
        continue;
      }

      const meta = parseSkillMetadata(content, entry.name);
      if (seen.has(meta.slug)) continue;
      seen.add(meta.slug);

      const isCloudManaged =
        meta.slug === 'hanton-media-studio' ||
        cloudSkillSlugs.has(meta.slug) ||
        cloudSkillSlugs.has(entry.name);
      results.push({
        slug: meta.slug,
        name: cloudSkillNames.get(meta.slug) || cloudSkillNames.get(entry.name) || meta.title,
        description: meta.description,
        dirPath: skillDir,
        sourceLabel: isCloudManaged ? '云端自动同步' : r.label,
        fileCount: countFilesRecursive(skillDir),
        preview: content.slice(0, 1500),
        isCloudManaged,
      });
    }
  }

  return results;
}

/**
 * Builds the slug -> Chinese display title dictionary injected into the DSH `/` trigger menu.
 */
export function buildSkillLabelMap(hantonHome: string, cloudAssets: BootstrapAssetItem[]): Record<string, string> {
  const map: Record<string, string> = { ...BUILTIN_SKILL_ZH_LABELS };
  const locals = scanLocalInstalledSkills(hantonHome, cloudAssets);
  for (const s of locals) {
    if (s.name && s.name !== s.slug) {
      map[s.slug] = s.name;
    }
  }
  for (const a of cloudAssets) {
    if (a.type === 'skill' && a.name) {
      map[a.slug] = a.name;
      map[toValidSkillSlug(a.slug)] = a.name;
    }
  }
  return map;
}

/**
 * Imports a user-selected local .md file, .zip bundle, or folder into $DSH_HOME/skills/<slug>/
 * so it immediately becomes usable in `/` AND ready to upload to Cloud Hub!
 */
export function importLocalSkillFromPath(selectedPath: string, hantonHome: string): LocalSkillInfo {
  const skillsRoot = path.join(hantonHome, 'skills');
  fs.mkdirSync(skillsRoot, { recursive: true });
  const stat = fs.statSync(selectedPath);

  if (stat.isDirectory()) {
    const baseName = path.basename(selectedPath);
    const slug = toValidSkillSlug(baseName);
    const targetDir = path.join(skillsRoot, slug);
    if (path.resolve(selectedPath) !== path.resolve(targetDir)) {
      fs.rmSync(targetDir, { recursive: true, force: true });
      fs.cpSync(selectedPath, targetDir, { recursive: true });
    }
    const skillMd = path.join(targetDir, 'SKILL.md');
    if (!fs.existsSync(skillMd)) {
      const anyMd = fs.readdirSync(targetDir).find((f) => f.toLowerCase().endsWith('.md'));
      if (!anyMd) throw new Error('所选文件夹内未找到 SKILL.md 文件');
      fs.copyFileSync(path.join(targetDir, anyMd), skillMd);
    }
    const content = fs.readFileSync(skillMd, 'utf8');
    const meta = parseSkillMetadata(content, slug);
    ensureNormalizedSkillMd(skillMd, meta.slug, meta.title, meta.description);
    return {
      slug: meta.slug,
      name: meta.title,
      description: meta.description,
      dirPath: targetDir,
      sourceLabel: '本地导入',
      fileCount: countFilesRecursive(targetDir),
      preview: fs.readFileSync(skillMd, 'utf8').slice(0, 1500),
      isCloudManaged: false,
    };
  }

  const ext = path.extname(selectedPath).toLowerCase();
  const base = path.basename(selectedPath, ext);
  const slug = toValidSkillSlug(base === 'SKILL' ? path.basename(path.dirname(selectedPath)) : base);
  const targetDir = path.join(skillsRoot, slug);

  if (ext === '.zip') {
    const tmpDir = path.join(skillsRoot, `.__import_${Date.now()}`);
    fs.mkdirSync(tmpDir, { recursive: true });
    try {
      execFileSync('tar', ['-xf', selectedPath, '-C', tmpDir], { stdio: 'ignore', windowsHide: true });
      const entries = fs.readdirSync(tmpDir).filter((e) => e !== '__MACOSX' && !e.startsWith('.DS_Store'));
      const src = entries.length === 1 && fs.statSync(path.join(tmpDir, entries[0])).isDirectory()
        ? path.join(tmpDir, entries[0])
        : tmpDir;
      fs.rmSync(targetDir, { recursive: true, force: true });
      fs.cpSync(src, targetDir, { recursive: true });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
    const skillMd = path.join(targetDir, 'SKILL.md');
    if (!fs.existsSync(skillMd)) {
      const anyMd = fs.readdirSync(targetDir).find((f) => f.toLowerCase().endsWith('.md'));
      if (!anyMd) throw new Error('压缩包内未找到 SKILL.md');
      fs.copyFileSync(path.join(targetDir, anyMd), skillMd);
    }
    const meta = parseSkillMetadata(fs.readFileSync(skillMd, 'utf8'), slug);
    ensureNormalizedSkillMd(skillMd, meta.slug, meta.title, meta.description);
    return {
      slug: meta.slug,
      name: meta.title,
      description: meta.description,
      dirPath: targetDir,
      sourceLabel: '本地导入',
      fileCount: countFilesRecursive(targetDir),
      preview: fs.readFileSync(skillMd, 'utf8').slice(0, 1500),
      isCloudManaged: false,
    };
  }

  // Single .md / .txt skill file
  const raw = fs.readFileSync(selectedPath, 'utf8');
  const meta = parseSkillMetadata(raw, slug);
  const finalDir = path.join(skillsRoot, meta.slug);
  fs.mkdirSync(finalDir, { recursive: true });
  const skillMd = path.join(finalDir, 'SKILL.md');
  fs.writeFileSync(skillMd, raw, 'utf8');
  ensureNormalizedSkillMd(skillMd, meta.slug, meta.title, meta.description);
  return {
    slug: meta.slug,
    name: meta.title,
    description: meta.description,
    dirPath: finalDir,
    sourceLabel: '本地导入',
    fileCount: 1,
    preview: fs.readFileSync(skillMd, 'utf8').slice(0, 1500),
    isCloudManaged: false,
  };
}

function ensureNormalizedSkillMd(skillMdPath: string, slug: string, title: string, desc: string): void {
  const raw = fs.readFileSync(skillMdPath, 'utf8');
  const trimmed = raw.trimStart();
  const safeDesc = (desc || title || slug).replace(/[\r\n]+/g, ' ').replace(/"/g, '\\"');
  if (trimmed.startsWith('---')) {
    const end = trimmed.indexOf('\n---', 3);
    if (end !== -1) {
      let fm = trimmed.slice(3, end);
      if (!/^\s*name\s*:/m.test(fm)) fm = `${fm.trimEnd()}\nname: ${slug}\n`;
      else fm = fm.replace(/^\s*name\s*:\s*.+$/m, `name: ${slug}`);
      if (!/^\s*description\s*:/m.test(fm)) fm = `${fm.trimEnd()}\ndescription: "${safeDesc}"\n`;
      fs.writeFileSync(skillMdPath, `---\n${fm.trim()}\n---${trimmed.slice(end + 4)}`, 'utf8');
      return;
    }
  }
  fs.writeFileSync(skillMdPath, `---\nname: ${slug}\ndescription: "${safeDesc}"\n---\n\n${raw}`, 'utf8');
}

/**
 * Packages a local Skill directory for uploading to Cloud Hub:
 * - Single SKILL.md -> uploads clean UTF-8 .md file
 * - Multi-file Skill (with scripts/references) -> packs into a .zip archive via bsdtar
 */
export function packLocalSkillForUpload(
  dirPath: string,
  slug: string,
  title: string,
  description: string,
): { filename: string; mimeType: string; buffer: Buffer } {
  const fileCount = countFilesRecursive(dirPath);
  const skillMdPath = path.join(dirPath, 'SKILL.md');
  if (fileCount <= 1 && fs.existsSync(skillMdPath)) {
    const raw = fs.readFileSync(skillMdPath, 'utf8');
    const safeDesc = (description || title || slug).replace(/[\r\n]+/g, ' ').replace(/"/g, '\\"');
    const trimmed = raw.trimStart();
    let finalMd = raw;
    if (trimmed.startsWith('---')) {
      const end = trimmed.indexOf('\n---', 3);
      if (end !== -1) {
        let fm = trimmed.slice(3, end);
        fm = /^\s*name\s*:/m.test(fm) ? fm.replace(/^\s*name\s*:\s*.+$/m, `name: ${slug}`) : `${fm.trimEnd()}\nname: ${slug}`;
        fm = /^\s*description\s*:/m.test(fm)
          ? fm.replace(/^\s*description\s*:\s*.+$/m, `description: "${safeDesc}"`)
          : `${fm.trimEnd()}\ndescription: "${safeDesc}"`;
        finalMd = `---\n${fm.trim()}\n---${trimmed.slice(end + 4)}`;
      }
    } else {
      finalMd = `---\nname: ${slug}\ndescription: "${safeDesc}"\n---\n\n${raw}`;
    }
    return {
      filename: 'SKILL.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from(finalMd, 'utf8'),
    };
  }

  const tmpZip = path.join(os.tmpdir(), `hanton-skill-${slug}-${Date.now()}.zip`);
  try {
    execFileSync('tar', ['-a', '-cf', tmpZip, '-C', dirPath, '.'], { stdio: 'ignore', windowsHide: true });
    const buffer = fs.readFileSync(tmpZip);
    return {
      filename: `${slug}.zip`,
      mimeType: 'application/zip',
      buffer,
    };
  } finally {
    fs.rmSync(tmpZip, { force: true });
  }
}
