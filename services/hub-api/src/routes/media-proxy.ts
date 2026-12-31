import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import type { AllowedModelSpec } from '@hanton/shared-types';
import type { HubConfig } from '../config.js';
import type { DbPool } from '../db.js';
import { getAuth, requireAuth } from '../auth-middleware.js';
import { decryptSecret, randomId } from '../security.js';
import { writeAudit } from '../db.js';
import { classifyModelModality, fetchModelsFromRelay } from './admin.js';

interface MediaTempEntry {
  filePath: string;
  mimeType: string;
  userId: string;
  createdAt: number;
}

const tempMediaRegistry = new Map<string, MediaTempEntry>();

function cleanupExpiredTempMedia() {
  const cutoff = Date.now() - 30 * 60 * 1000;
  for (const [id, entry] of tempMediaRegistry.entries()) {
    if (entry.createdAt < cutoff) {
      fs.rmSync(entry.filePath, { force: true });
      tempMediaRegistry.delete(id);
    }
  }
}

async function resolveUserMediaRelay(
  pool: DbPool,
  config: HubConfig,
  userId: string,
  kind: 'image' | 'video',
  requestedModel?: string,
): Promise<{ baseUrl: string; apiKey: string; model: string }> {
  const res = await pool.query<{
    relay_base_url: string;
    relay_key_encrypted: string;
    allowed_image_models: AllowedModelSpec[];
    allowed_video_models: AllowedModelSpec[];
  }>(
    'SELECT relay_base_url, relay_key_encrypted, allowed_image_models, allowed_video_models FROM user_relay_bindings WHERE user_id = $1',
    [userId],
  );
  const binding = res.rows[0];
  if (!binding || !binding.relay_base_url || !binding.relay_key_encrypted) {
    throw new Error('当前账号尚未绑定中转站 API Key，请联系管理员在后台配置');
  }
  const baseUrl = binding.relay_base_url.trim().replace(/\/+$/, '');
  const apiKey = decryptSecret(binding.relay_key_encrypted, config.masterKey);

  const configured = kind === 'image' ? binding.allowed_image_models || [] : binding.allowed_video_models || [];
  let allowed = configured;
  if (allowed.length === 0) {
    try {
      const allLive = await fetchModelsFromRelay(baseUrl, apiKey);
      allowed = allLive.filter((m) => (m.modality || classifyModelModality(m.id)) === kind);
    } catch {
      allowed = [];
    }
  }

  const cleanReq = String(requestedModel || '').trim();
  if (cleanReq) {
    if (configured.length > 0 && !configured.some((m) => m.id === cleanReq)) {
      throw new Error(`模型 "${cleanReq}" 未在管理员授权的${kind === 'image' ? '图片' : '视频'}模型列表中`);
    }
    return { baseUrl, apiKey, model: cleanReq };
  }

  if (allowed.length > 0) {
    return { baseUrl, apiKey, model: allowed[0].id };
  }
  throw new Error(`当前账号未配置可用的${kind === 'image' ? '图片' : '视频'}模型，请在管理后台配置中转站${kind === 'image' ? '图片' : '视频'}模型`);
}

function extractDataUriOrUrl(text: string): { b64?: string; mime?: string; url?: string } {
  const dataUri = text.match(/data:((?:image|video)\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\r\n]+)/);
  if (dataUri) {
    return { mime: dataUri[1], b64: dataUri[2].replace(/\s+/g, '') };
  }
  const mdImg = text.match(/!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/);
  if (mdImg) return { url: mdImg[1] };
  const rawUrl = text.match(/https?:\/\/[^\s"'<>)]+(?:\.(?:png|jpg|jpeg|webp|gif|mp4|webm|mov)(?:\?[^\s"'<>)]*)?)/i);
  if (rawUrl) return { url: rawUrl[0] };
  const anyUrl = text.match(/https?:\/\/[^\s"'<>)]+/);
  if (anyUrl) return { url: anyUrl[0] };
  return {};
}

async function downloadBinary(url: string, apiKey?: string): Promise<{ buffer: Buffer; mimeType: string }> {
  const headers: Record<string, string> = {};
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  let res = await fetch(url, { headers });
  if (!res.ok && apiKey) {
    // Public CDN URLs (e.g. OSS/S3/R2 signed links) may reject extra Authorization header
    res = await fetch(url);
  }
  if (!res.ok) throw new Error(`下载生成结果失败 (HTTP ${res.status})`);
  const mimeType = (res.headers.get('content-type') || 'application/octet-stream').split(';')[0].trim();
  const buffer = Buffer.from(await res.arrayBuffer());
  return { buffer, mimeType };
}

/**
 * Zero-Secret Cloud Image & Video Generation Proxy:
 * Real relay URL and relay API key never leave the server.
 * Supports multi-protocol commercial relay stations (OpenAI /images/generations, /videos,
 * /video/generations, and chat-completions multimodal image/video models like Nano-Banana/Gemini/Sora/Veo/Kling).
 */
export function registerMediaProxyRoutes(app: FastifyInstance, pool: DbPool, config: HubConfig): void {
  const mediaTmpDir = path.join(config.dataDir, 'media-tmp');
  fs.mkdirSync(mediaTmpDir, { recursive: true });

  const resolvePublicUrl = (hostHeader?: string): string => {
    if (process.env.HANTON_PUBLIC_URL) return config.publicUrl;
    if (hostHeader) return `http://${hostHeader}`;
    return config.publicUrl;
  };

  // ---- 1. Image Generation ----
  app.post<{
    Body: {
      prompt: string;
      model?: string;
      size?: string;
      aspectRatio?: string;
      n?: number;
      referenceImageBase64?: string;
      referenceImageMime?: string;
    };
  }>('/api/v1/media/images/generate', { preHandler: requireAuth(pool, config) }, async (req, reply) => {
    const auth = getAuth(req);
    const start = Date.now();
    const body = req.body || {};
    const prompt = String(body.prompt || '').trim();
    if (!prompt) return reply.code(400).send({ error: 'MISSING_PROMPT', message: '请提供生图提示词 prompt' });

    try {
      const { baseUrl, apiKey, model } = await resolveUserMediaRelay(pool, config, auth.user.id, 'image', body.model);
      const size = String(body.size || '1024x1024');
      let imgBuffer: Buffer | null = null;
      let mimeType = 'image/png';
      let revisedPrompt = '';
      let lastErr = '';

      const isChatStyleImageModel = /gemini|nano-banana|gpt-4o|claude/i.test(model);

      // Strategy A: Standard OpenAI /images/generations (unless explicitly chat-multimodal model or reference image edit)
      if (!isChatStyleImageModel && !body.referenceImageBase64) {
        const tryImagesGen = async (includeResponseFormat: boolean) => {
          const payload: Record<string, unknown> = {
            model,
            prompt,
            n: Math.min(4, Math.max(1, Number(body.n || 1))),
            size,
          };
          if (includeResponseFormat) payload.response_format = 'b64_json';
          return fetch(`${baseUrl}/images/generations`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${apiKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
          });
        };

        try {
          // gpt-image-* models reject response_format in OpenAI spec; omit it for gpt-image models first
          const preferNoRespFmt = /^gpt-image/i.test(model);
          let r = await tryImagesGen(!preferNoRespFmt);
          if (!r.ok && r.status === 400) {
            r = await tryImagesGen(preferNoRespFmt);
          }
          if (r.ok) {
            const j = (await r.json()) as {
              data?: Array<{ b64_json?: string; url?: string; revised_prompt?: string }>;
            };
            const first = j.data?.[0];
            if (first?.b64_json) {
              imgBuffer = Buffer.from(first.b64_json, 'base64');
              revisedPrompt = first.revised_prompt || '';
            } else if (first?.url) {
              const dl = await downloadBinary(first.url, apiKey);
              imgBuffer = dl.buffer;
              mimeType = dl.mimeType.startsWith('image/') ? dl.mimeType : 'image/png';
              revisedPrompt = first.revised_prompt || '';
            }
          } else {
            lastErr = `images/generations HTTP ${r.status}: ${(await r.text()).slice(0, 260)}`;
          }
        } catch (err) {
          lastErr = (err as Error).message;
        }
      }

      // Strategy B: Fallback (or primary for Gemini/Nano-Banana/Image-Edit) via /chat/completions
      if (!imgBuffer) {
        const userContent: unknown = body.referenceImageBase64
          ? [
              { type: 'text', text: prompt },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${body.referenceImageMime || 'image/png'};base64,${body.referenceImageBase64}`,
                },
              },
            ]
          : prompt;

        const r = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: userContent }],
            modalities: ['text', 'image'],
            stream: false,
          }),
        });

        if (!r.ok) {
          const txt = (await r.text()).slice(0, 300);
          throw new Error(`生图请求失败 (${lastErr ? `${lastErr} | ` : ''}chat/completions HTTP ${r.status}: ${txt})`);
        }

        const j = (await r.json()) as {
          choices?: Array<{
            message?: {
              content?: string | Array<{ type?: string; text?: string; image_url?: { url?: string } }>;
              images?: Array<{ image_url?: { url?: string }; b64_json?: string }>;
            };
          }>;
        };
        const msg = j.choices?.[0]?.message;

        // Check OpenRouter/New-API `message.images` array
        const firstImgObj = msg?.images?.[0];
        if (firstImgObj?.b64_json) {
          imgBuffer = Buffer.from(firstImgObj.b64_json, 'base64');
        } else if (firstImgObj?.image_url?.url) {
          const parsed = extractDataUriOrUrl(firstImgObj.image_url.url);
          if (parsed.b64) {
            imgBuffer = Buffer.from(parsed.b64, 'base64');
            mimeType = parsed.mime || 'image/png';
          } else if (parsed.url) {
            const dl = await downloadBinary(parsed.url, apiKey);
            imgBuffer = dl.buffer;
            mimeType = dl.mimeType.startsWith('image/') ? dl.mimeType : 'image/png';
          }
        }

        // Check structured content parts or markdown text
        if (!imgBuffer && Array.isArray(msg?.content)) {
          for (const part of msg.content) {
            if (part.image_url?.url) {
              const parsed = extractDataUriOrUrl(part.image_url.url);
              if (parsed.b64) {
                imgBuffer = Buffer.from(parsed.b64, 'base64');
                mimeType = parsed.mime || 'image/png';
                break;
              } else if (parsed.url) {
                const dl = await downloadBinary(parsed.url, apiKey);
                imgBuffer = dl.buffer;
                mimeType = dl.mimeType.startsWith('image/') ? dl.mimeType : 'image/png';
                break;
              }
            }
            if (part.text) revisedPrompt += part.text;
          }
        }
        if (!imgBuffer && typeof msg?.content === 'string') {
          const parsed = extractDataUriOrUrl(msg.content);
          if (parsed.b64) {
            imgBuffer = Buffer.from(parsed.b64, 'base64');
            mimeType = parsed.mime || 'image/png';
          } else if (parsed.url) {
            const dl = await downloadBinary(parsed.url, apiKey);
            imgBuffer = dl.buffer;
            mimeType = dl.mimeType.startsWith('image/') ? dl.mimeType : 'image/png';
          } else {
            revisedPrompt = msg.content.slice(0, 300);
          }
        }
      }

      if (!imgBuffer) {
        throw new Error(`模型 "${model}" 未返回有效图片数据${revisedPrompt ? `（模型回复：${revisedPrompt.slice(0, 160)}）` : ''}`);
      }

      await writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        eventType: 'media_image',
        status: 'ok',
        latencyMs: Date.now() - start,
        costEstUsd: 0.04,
        meta: { model, size, bytes: imgBuffer.length },
      });

      return reply.send({
        ok: true,
        model,
        mimeType,
        base64: imgBuffer.toString('base64'),
        sizeBytes: imgBuffer.length,
        revisedPrompt,
      });
    } catch (err) {
      await writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        eventType: 'media_image',
        status: 'error',
        latencyMs: Date.now() - start,
        meta: { model: body.model, error: (err as Error).message },
      });
      return reply.code(502).send({ error: 'IMAGE_GEN_FAILED', message: (err as Error).message });
    }
  });

  // ---- 2. Video Generation ----
  app.post<{
    Body: {
      prompt: string;
      model?: string;
      duration?: number;
      aspectRatio?: string;
      size?: string;
      referenceImageBase64?: string;
      referenceImageMime?: string;
    };
  }>('/api/v1/media/videos/generate', { preHandler: requireAuth(pool, config) }, async (req, reply) => {
    const auth = getAuth(req);
    const start = Date.now();
    const body = req.body || {};
    const prompt = String(body.prompt || '').trim();
    if (!prompt) return reply.code(400).send({ error: 'MISSING_PROMPT', message: '请提供生视频提示词 prompt' });

    cleanupExpiredTempMedia();

    try {
      const { baseUrl, apiKey, model } = await resolveUserMediaRelay(pool, config, auth.user.id, 'video', body.model);
      const duration = Math.min(15, Math.max(2, Number(body.duration || 5)));
      const aspectRatio = String(body.aspectRatio || '16:9');
      const size = String(body.size || (aspectRatio === '9:16' ? '720x1280' : '1280x720'));

      let videoBuffer: Buffer | null = null;
      let mimeType = 'video/mp4';
      const errors: string[] = [];

      const extractVideoFields = (obj: Record<string, unknown>) => {
        const nested = (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
          ? (obj.data as Record<string, unknown>)
          : obj.output && typeof obj.output === 'object'
            ? (obj.output as Record<string, unknown>)
            : {}) as Record<string, unknown>;
        const status = String(
          obj.status || obj.task_status || obj.state || nested.status || nested.task_status || nested.state || '',
        ).toLowerCase();
        const taskId = String(obj.id || obj.task_id || nested.id || nested.task_id || '');
        const directUrl =
          (typeof obj.url === 'string' && obj.url) ||
          (typeof obj.video_url === 'string' && obj.video_url) ||
          (typeof nested.url === 'string' && nested.url) ||
          (typeof nested.video_url === 'string' && nested.video_url) ||
          (Array.isArray(obj.video_result) && typeof (obj.video_result[0] as { url?: string })?.url === 'string'
            ? (obj.video_result[0] as { url?: string }).url
            : '') ||
          (Array.isArray(obj.data) && typeof (obj.data[0] as { url?: string })?.url === 'string'
            ? (obj.data[0] as { url?: string }).url
            : '') ||
          '';
        return { status, taskId, directUrl };
      };

      const pollVideoTask = async (pollUrls: string[], contentUrls: string[]): Promise<Buffer | null> => {
        const deadline = Date.now() + 240_000; // up to 4 minutes
        while (Date.now() < deadline) {
          await new Promise((r) => setTimeout(r, 4000));
          for (const pu of pollUrls) {
            const pr = await fetch(pu, { headers: { Authorization: `Bearer ${apiKey}` } });
            if (!pr.ok) continue;
            const pj = (await pr.json().catch(() => ({}))) as Record<string, unknown>;
            const { status: st, directUrl } = extractVideoFields(pj);

            if (directUrl) {
              const dl = await downloadBinary(directUrl, apiKey);
              if (dl.mimeType.startsWith('video/')) mimeType = dl.mimeType;
              return dl.buffer;
            }
            if (st === 'completed' || st === 'succeeded' || st === 'success' || st === 'finished') {
              for (const cu of contentUrls) {
                try {
                  const dl = await downloadBinary(cu, apiKey);
                  if (dl.buffer.length > 1000) {
                    if (dl.mimeType.startsWith('video/')) mimeType = dl.mimeType;
                    return dl.buffer;
                  }
                } catch {
                  // try next content URL
                }
              }
            }
            if (st === 'failed' || st === 'error' || st === 'cancelled') {
              throw new Error(`视频生成任务失败: ${JSON.stringify(pj.error || pj.message || st)}`);
            }
          }
        }
        throw new Error('视频生成超时（超过 4 分钟），请缩短时长或稍后重试');
      };

      // Strategy A: OpenAI Sora / New-API POST /videos
      try {
        const payload: Record<string, unknown> = {
          model,
          prompt,
          seconds: String(duration),
          duration,
          size,
          aspect_ratio: aspectRatio,
        };
        if (body.referenceImageBase64) {
          payload.image = `data:${body.referenceImageMime || 'image/png'};base64,${body.referenceImageBase64}`;
        }
        const r = await fetch(`${baseUrl}/videos`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (r.ok) {
          const ct = r.headers.get('content-type') || '';
          if (ct.startsWith('video/')) {
            videoBuffer = Buffer.from(await r.arrayBuffer());
            mimeType = ct.split(';')[0].trim();
          } else {
            const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
            const { taskId, directUrl } = extractVideoFields(j);
            if (directUrl) {
              const dl = await downloadBinary(directUrl, apiKey);
              videoBuffer = dl.buffer;
            } else if (taskId) {
              videoBuffer = await pollVideoTask(
                [`${baseUrl}/videos/${encodeURIComponent(taskId)}`, `${baseUrl}/video/generations/${encodeURIComponent(taskId)}`],
                [`${baseUrl}/videos/${encodeURIComponent(taskId)}/content`],
              );
            }
          }
        } else {
          errors.push(`/videos HTTP ${r.status}`);
        }
      } catch (err) {
        errors.push(`/videos: ${(err as Error).message}`);
      }

      // Strategy B: /video/generations (New-API / MiniMax / Zhipu / Kling / Wan compatible)
      if (!videoBuffer) {
        try {
          const payload: Record<string, unknown> = {
            model,
            prompt,
            duration,
            aspect_ratio: aspectRatio,
            size,
          };
          if (body.referenceImageBase64) {
            payload.image_url = `data:${body.referenceImageMime || 'image/png'};base64,${body.referenceImageBase64}`;
          }
          const r = await fetch(`${baseUrl}/video/generations`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          if (r.ok) {
            const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
            const { taskId, directUrl } = extractVideoFields(j);
            if (directUrl) {
              const dl = await downloadBinary(directUrl, apiKey);
              videoBuffer = dl.buffer;
            } else if (taskId) {
              videoBuffer = await pollVideoTask(
                [
                  `${baseUrl}/video/generations/${encodeURIComponent(taskId)}`,
                  `${baseUrl}/videos/${encodeURIComponent(taskId)}`,
                  `${baseUrl}/async-result/${encodeURIComponent(taskId)}`,
                ],
                [`${baseUrl}/video/generations/${encodeURIComponent(taskId)}/content`, `${baseUrl}/videos/${encodeURIComponent(taskId)}/content`],
              );
            }
          } else {
            errors.push(`/video/generations HTTP ${r.status}`);
          }
        } catch (err) {
          errors.push(`/video/generations: ${(err as Error).message}`);
        }
      }

      // Strategy C: /chat/completions fallback (some relays wrap Sora/Veo/Kling via chat completions returning MP4 link)
      if (!videoBuffer) {
        const r = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            messages: [{ role: 'user', content: prompt }],
            stream: false,
          }),
        });
        if (r.ok) {
          const j = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
          const txt = String(j.choices?.[0]?.message?.content || '');
          const parsed = extractDataUriOrUrl(txt);
          if (parsed.b64) {
            videoBuffer = Buffer.from(parsed.b64, 'base64');
            mimeType = parsed.mime || 'video/mp4';
          } else if (parsed.url) {
            const dl = await downloadBinary(parsed.url, apiKey);
            videoBuffer = dl.buffer;
            if (dl.mimeType.startsWith('video/')) mimeType = dl.mimeType;
          } else {
            errors.push(`/chat/completions 未返回视频链接: ${txt.slice(0, 140)}`);
          }
        } else {
          errors.push(`/chat/completions HTTP ${r.status}`);
        }
      }

      if (!videoBuffer) {
        throw new Error(`视频生成失败 (${errors.join(' | ')})`);
      }

      const fileId = randomId('vid');
      const ext = mimeType.includes('webm') ? '.webm' : '.mp4';
      const filePath = path.join(mediaTmpDir, `${fileId}${ext}`);
      fs.writeFileSync(filePath, videoBuffer);
      tempMediaRegistry.set(fileId, {
        filePath,
        mimeType,
        userId: auth.user.id,
        createdAt: Date.now(),
      });

      const publicUrl = resolvePublicUrl(req.headers.host);
      await writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        eventType: 'media_video',
        status: 'ok',
        latencyMs: Date.now() - start,
        costEstUsd: 0.2,
        meta: { model, duration, aspectRatio, bytes: videoBuffer.length },
      });

      return reply.send({
        ok: true,
        model,
        mimeType,
        fileId,
        downloadUrl: `${publicUrl}/api/v1/media/download/${fileId}`,
        sizeBytes: videoBuffer.length,
      });
    } catch (err) {
      await writeAudit(pool, {
        userId: auth.user.id,
        username: auth.user.username,
        eventType: 'media_video',
        status: 'error',
        latencyMs: Date.now() - start,
        meta: { model: body.model, error: (err as Error).message },
      });
      return reply.code(502).send({ error: 'VIDEO_GEN_FAILED', message: (err as Error).message });
    }
  });

  // ---- 3. Secure Temporary Media Download (owner-scoped) ----
  app.get<{ Params: { id: string } }>(
    '/api/v1/media/download/:id',
    { preHandler: requireAuth(pool, config) },
    async (req, reply) => {
      const auth = getAuth(req);
      const entry = tempMediaRegistry.get(req.params.id);
      if (!entry || !fs.existsSync(entry.filePath)) {
        return reply.code(404).send({ error: 'NOT_FOUND', message: '媒体文件不存在或已过期' });
      }
      if (entry.userId !== auth.user.id && auth.user.role !== 'admin') {
        return reply.code(403).send({ error: 'FORBIDDEN' });
      }
      reply.header('Content-Type', entry.mimeType);
      return reply.send(fs.createReadStream(entry.filePath));
    },
  );
}
