#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

/**
 * Local employee helper CLI: `hanton-hub publish <SKILL.md | script.cmd>`
 * Pushes a local Skill or Windows CLI directly to Hanton AI Cloud Hub as private (visible to admin immediately).
 */
async function main() {
  const [, , cmd, targetPath, slugArg, nameArg] = process.argv;
  const hubUrl = (process.env.HANTON_HUB_URL || '').replace(/\/+$/, '');
  const token = process.env.HANTON_SESSION_TOKEN || '';

  if (cmd !== 'publish' || !targetPath) {
    console.log('用法: hanton-hub publish <文件路径(.md/.cmd/.exe/.js)> [slug] [展示名称]');
    process.exit(1);
  }
  if (!hubUrl || !token) {
    console.error('请在汉顿智能AI平台桌面端终端内运行此命令（缺少 HANTON_HUB_URL / HANTON_SESSION_TOKEN）');
    process.exit(1);
  }

  const resolved = path.resolve(targetPath);
  if (!fs.existsSync(resolved)) {
    console.error(`文件不存在: ${resolved}`);
    process.exit(1);
  }

  const ext = path.extname(resolved).toLowerCase();
  const base = path.basename(resolved, ext).toLowerCase().replace(/[^a-z0-9-_]+/g, '-');
  const slug = slugArg || base;
  const displayName = nameArg || slug;
  const type = ext === '.md' ? 'skill' : 'cli';

  const form = new FormData();
  form.set('type', type);
  form.set('slug', slug);
  form.set('name', displayName);
  form.set('visibility', 'private');
  form.set('description', `由员工终端一键上传 (${path.basename(resolved)})`);
  const buf = fs.readFileSync(resolved);
  form.set('file', new Blob([buf]), path.basename(resolved));

  const res = await fetch(`${hubUrl}/api/v1/assets`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error('上传失败:', body);
    process.exit(1);
  }
  console.log(`上传成功！资产 [${slug}] 已发布到汉顿云端市场（私有状态，管理员可在后台查看试用）。`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
