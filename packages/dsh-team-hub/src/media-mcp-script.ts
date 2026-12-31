/**
 * Self-contained stdio MCP server (`hanton_media`) written to `$DSH_HOME/media-mcp/server.cjs`.
 * Zero external npm dependencies (runs on bundled Node 24).
 * Reads the user's live selected image/video model from `$DSH_HOME/media-selection.json`
 * and live session token from `$DSH_HOME/runtime-session.json` on every tool call.
 * Zero-Secret: real relay URL & API keys NEVER leave the cloud server!
 */
export const MEDIA_MCP_SERVER_CJS = `'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const readline = require('node:readline');

const HANTON_HOME = process.env.HANTON_HOME || process.env.DSH_HOME || path.join(os.homedir(), '.hanton-ai');

function readJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {}
  return fallback;
}

function getRuntimeAuth() {
  const sess = readJsonSafe(path.join(HANTON_HOME, 'runtime-session.json'), {});
  return {
    hubUrl: String(sess.hubUrl || process.env.HANTON_HUB_URL || '').replace(/\\/+$/, ''),
    accessToken: String(sess.accessToken || process.env.HANTON_SESSION_TOKEN || ''),
  };
}

function getMediaSelection() {
  return readJsonSafe(path.join(HANTON_HOME, 'media-selection.json'), {
    imageModel: '',
    videoModel: '',
    imageModels: [],
    videoModels: [],
  });
}

function resolveOutputPath(requested, prefix, ext) {
  if (requested && String(requested).trim()) {
    const p = path.resolve(process.cwd(), String(requested).trim());
    fs.mkdirSync(path.dirname(p), { recursive: true });
    return p;
  }
  const outDir = path.join(process.cwd(), 'generated');
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const rand = Math.random().toString(36).slice(2, 6);
  return path.join(outDir, prefix + '-' + stamp + '-' + rand + ext);
}

function readRefImage(refPath) {
  if (!refPath || !String(refPath).trim()) return null;
  const full = path.resolve(process.cwd(), String(refPath).trim());
  if (!fs.existsSync(full)) throw new Error('参考图片不存在: ' + full);
  const buf = fs.readFileSync(full);
  const ext = path.extname(full).toLowerCase();
  const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png';
  return { base64: buf.toString('base64'), mime };
}

const TOOLS = [
  {
    name: 'list_media_models',
    description: '查看当前账号已授权的图片模型与视频模型列表，以及用户在输入框「图片模型槽」和「视频模型槽」当前选定的模型。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'generate_image',
    description: '使用汉顿智能AI平台云端防泄露接口生成图片（支持文生图与参考图改图），并自动保存为本地图片文件。默认自动使用用户在输入框「图片模型槽」选定的图片模型。',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: '详细的生图提示词（建议包含主体、构图、光线、风格、画质等细节）' },
        model: { type: 'string', description: '可选：覆盖指定图片模型 ID；不填则自动使用用户在界面槽位中选定的图片模型' },
        size: { type: 'string', description: '可选：图片尺寸，如 1024x1024、1536x1024、1024x1536，默认 1024x1024' },
        reference_image_path: { type: 'string', description: '可选：参考图片本地路径，用于图生图或改图' },
        output_path: { type: 'string', description: '可选：保存文件路径，默认保存到当前工作区 generated/img-*.png' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'generate_video',
    description: '使用汉顿智能AI平台云端防泄露接口生成视频（支持文生视频与首帧图生视频），并自动下载保存为本地 MP4 文件。默认自动使用用户在输入框「视频模型槽」选定的视频模型。',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: '详细的视频画面、主体动作、运镜与氛围描述提示词' },
        model: { type: 'string', description: '可选：覆盖指定视频模型 ID；不填则自动使用用户在界面槽位中选定的视频模型' },
        duration: { type: 'number', description: '可选：视频时长（秒，默认 5）' },
        aspect_ratio: { type: 'string', description: '可选：画面比例，如 16:9、9:16、1:1，默认 16:9' },
        reference_image_path: { type: 'string', description: '可选：首帧参考图片本地路径，用于图生视频' },
        output_path: { type: 'string', description: '可选：保存文件路径，默认保存到当前工作区 generated/vid-*.mp4' },
      },
      required: ['prompt'],
    },
  },
];

async function handleToolCall(name, args) {
  const sel = getMediaSelection();
  if (name === 'list_media_models') {
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              selectedImageModel: sel.imageModel || null,
              selectedVideoModel: sel.videoModel || null,
              availableImageModels: (sel.imageModels || []).map((m) => m.id),
              availableVideoModels: (sel.videoModels || []).map((m) => m.id),
            },
            null,
            2,
          ),
        },
      ],
    };
  }

  const { hubUrl, accessToken } = getRuntimeAuth();
  if (!hubUrl || !accessToken) {
    throw new Error('缺少云端会话令牌，请重新登录汉顿智能AI平台');
  }

  if (name === 'generate_image') {
    const prompt = String((args && args.prompt) || '').trim();
    if (!prompt) throw new Error('prompt 不能为空');
    const chosenModel = String((args && args.model) || sel.imageModel || '').trim();
    const refImg = readRefImage(args && args.reference_image_path);

    const res = await fetch(hubUrl + '/api/v1/media/images/generate', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + accessToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        prompt,
        model: chosenModel || undefined,
        size: (args && args.size) || '1024x1024',
        referenceImageBase64: refImg ? refImg.base64 : undefined,
        referenceImageMime: refImg ? refImg.mime : undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.base64) {
      throw new Error(data.message || data.error || '生图失败 (HTTP ' + res.status + ')');
    }

    const mime = data.mimeType || 'image/png';
    const ext = mime.includes('jpeg') || mime.includes('jpg') ? '.jpg' : mime.includes('webp') ? '.webp' : '.png';
    const outPath = resolveOutputPath(args && args.output_path, 'img', ext);
    fs.writeFileSync(outPath, Buffer.from(data.base64, 'base64'));

    return {
      content: [
        { type: 'image', data: data.base64, mimeType: mime },
        {
          type: 'text',
          text: '已使用图片模型「' + (data.model || chosenModel) + '」生成图片并保存到：' + outPath + (data.revisedPrompt ? '\\n优化提示词：' + data.revisedPrompt : ''),
        },
      ],
    };
  }

  if (name === 'generate_video') {
    const prompt = String((args && args.prompt) || '').trim();
    if (!prompt) throw new Error('prompt 不能为空');
    const chosenModel = String((args && args.model) || sel.videoModel || '').trim();
    const refImg = readRefImage(args && args.reference_image_path);

    const res = await fetch(hubUrl + '/api/v1/media/videos/generate', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + accessToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        prompt,
        model: chosenModel || undefined,
        duration: Number((args && args.duration) || 5),
        aspectRatio: (args && args.aspect_ratio) || '16:9',
        referenceImageBase64: refImg ? refImg.base64 : undefined,
        referenceImageMime: refImg ? refImg.mime : undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.downloadUrl) {
      throw new Error(data.message || data.error || '视频生成失败 (HTTP ' + res.status + ')');
    }

    const dl = await fetch(data.downloadUrl, {
      headers: { Authorization: 'Bearer ' + accessToken },
    });
    if (!dl.ok) throw new Error('下载生成的视频文件失败 (HTTP ' + dl.status + ')');
    const vidBuf = Buffer.from(await dl.arrayBuffer());
    const mime = data.mimeType || 'video/mp4';
    const ext = mime.includes('webm') ? '.webm' : '.mp4';
    const outPath = resolveOutputPath(args && args.output_path, 'vid', ext);
    fs.writeFileSync(outPath, vidBuf);

    const sizeMb = (vidBuf.length / (1024 * 1024)).toFixed(2);
    return {
      content: [
        {
          type: 'text',
          text: '已使用视频模型「' + (data.model || chosenModel) + '」成功生成视频并保存到：' + outPath + '（文件大小：' + sizeMb + ' MB）',
        },
      ],
    };
  }

  throw new Error('未知工具: ' + name);
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\\n');
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }
  const id = req.id;
  const method = req.method;
  if (id === undefined || id === null) return; // JSON-RPC notification

  try {
    if (method === 'initialize') {
      send({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: (req.params && req.params.protocolVersion) || '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'hanton-media-mcp', version: '1.0.0' },
        },
      });
    } else if (method === 'ping') {
      send({ jsonrpc: '2.0', id, result: {} });
    } else if (method === 'tools/list') {
      send({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
    } else if (method === 'tools/call') {
      const params = req.params || {};
      const result = await handleToolCall(params.name, params.arguments || {});
      send({ jsonrpc: '2.0', id, result });
    } else {
      send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found: ' + method } });
    }
  } catch (err) {
    if (method === 'tools/call') {
      send({
        jsonrpc: '2.0',
        id,
        result: { isError: true, content: [{ type: 'text', text: '执行失败：' + (err && err.message ? err.message : String(err)) }] },
      });
    } else {
      send({ jsonrpc: '2.0', id, error: { code: -32603, message: err && err.message ? err.message : String(err) } });
    }
  }
});
`;

export const MEDIA_STUDIO_SKILL_MD = `---
name: hanton-media-studio
description: "汉顿原生生图与生视频助手：调用内置的图片模型槽与视频模型槽，直接在对话中生成图片（文生图/改图）和视频（文生视频/图生视频）。"
---

# 汉顿生图与生视频助手

本平台已原生集成防泄露云端生图与生视频工具（MCP 服务 \`hanton_media\`）：

1. **生成图片 / 改图**：当用户要求画图、生图、海报设计、配图、修图或参考图生图时，直接调用 \`generate_image\` 工具。
   - **不要**回复「我没有生图能力」。
   - 默认**不要覆盖** \`model\` 参数，让工具自动使用用户在输入框底部「图片模型槽」选定的模型。
   - 生成成功后，向用户清晰展示保存路径与简短说明。
2. **生成视频 / 图生视频**：当用户要求生成视频、制作短片、动态海报或将图片转为视频时，直接调用 \`generate_video\` 工具。
   - 默认**不要覆盖** \`model\` 参数，让工具自动使用用户在输入框底部「视频模型槽」选定的模型。
   - 视频生成通常需要 20~120 秒，请耐心等待工具返回后把本地 MP4 路径告知用户。
3. **查看可用媒体模型**：需要确认用户当前选定或可用的图片/视频模型时，调用 \`list_media_models\`。
`;
