// Instagram API with Unified Login (graph.facebook.com). 토큰은 헤더로만 보내고 어디에도 출력하지 않는다.
// 새 앱은 예전 Instagram Login 을 못 쓴다. 토큰은 EAA 로 시작하고, 갱신(ig_refresh_token)은 쓰지 않는다.
import { redact, requireEnv, UserError } from '../../lib/core.ts';

export const IG_API = 'https://graph.facebook.com/v26.0';

/** 게시에 꼭 필요한 권한 */
export const REQUIRED_PERMISSIONS = ['instagram_basic', 'instagram_content_publish'] as const;

/** GET /me/permissions 응답에서 빠진 필수 권한 이름 */
export function missingPermissions(rows: { permission?: string; status?: string }[]): string[] {
  const granted = new Set(rows.filter((r) => r.status === 'granted').map((r) => r.permission));
  return REQUIRED_PERMISSIONS.filter((p) => !granted.has(p));
}

export type ContainerStatus = 'IN_PROGRESS' | 'FINISHED' | 'ERROR' | 'EXPIRED' | 'PUBLISHED';
export type RecentMedia = { id: string; caption?: string; permalink?: string };

/** 게시 로직이 쓰는 인스타그램 기능. 테스트에서는 목으로 바꿔 끼운다. */
export interface IgClient {
  /** coverMs: 프로필 표지로 쓸 장면(밀리초). 없으면 첫 프레임 */
  createReel(videoUrl: string, caption: string, coverMs?: number): Promise<string>;
  status(containerId: string): Promise<{ code: ContainerStatus; detail?: string }>;
  publish(containerId: string): Promise<string>;
  permalink(mediaId: string): Promise<string>;
  recentMedia(): Promise<RecentMedia[]>;
}

type Json = Record<string, unknown>;

export class InstagramClient implements IgClient {
  private checked = false;


  private async call(method: 'GET' | 'POST', pathname: string, body?: Json): Promise<Json> {
    const res = await fetch(`${IG_API}${pathname}`, {
      method,
      headers: { Authorization: `Bearer ${requireEnv('IG_ACCESS_TOKEN')}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data: Json;
    try {
      data = JSON.parse(text) as Json;
    } catch {
      throw new UserError(`인스타그램 응답을 읽지 못했습니다 (HTTP ${res.status}): ${redact(text.slice(0, 300))}`);
    }
    const error = data.error as { message?: string; code?: number; error_subcode?: number } | undefined;
    if (!res.ok || error) {
      const hint = error?.code === 190 ? '\n토큰이 만료됐거나 틀렸습니다. 앱 대시보드에서 새로 발급해 .env 와 GitHub Secrets 의 IG_ACCESS_TOKEN 을 바꾸세요.' : '';
      throw new UserError(
        `인스타그램 API 실패 (${method} ${pathname.split('?')[0]}, HTTP ${res.status}, code ${error?.code ?? '-'}/${error?.error_subcode ?? '-'}): ${redact(error?.message ?? text.slice(0, 300))}${hint}`,
      );
    }
    return data;
  }

  /** 계정 ID 는 .env 의 IG_USER_ID (GET /me/assigned_instagram_accounts 의 id). /me 는 인스타그램 계정을 돌려주지 않는다. */
  private igId(): string {
    const id = requireEnv('IG_USER_ID').trim();
    if (!/^\d+$/.test(id)) throw new UserError('IG_USER_ID 는 숫자여야 합니다 (17841 로 시작하는 인스타그램 계정 ID).');
    return id;
  }

  /** 토큰에 게시 권한이 있는지 한 번만 본다. 없으면 이름을 적어 멈춘다. */
  async assertPermissions(): Promise<void> {
    if (this.checked) return;
    const data = await this.call('GET', '/me/permissions');
    const missing = missingPermissions((data.data as { permission?: string; status?: string }[] | undefined) ?? []);
    if (missing.length) throw new UserError(`인스타그램 토큰에 권한이 없습니다: ${missing.join(', ')}. 앱 대시보드에서 권한을 허용하고 토큰을 다시 받으세요.`);
    this.checked = true;
  }

  async createReel(videoUrl: string, caption: string, coverMs?: number): Promise<string> {
    await this.assertPermissions();
    const data = await this.call('POST', `/${this.igId()}/media`, {
      media_type: 'REELS',
      video_url: videoUrl,
      caption,
      share_to_feed: true,
      is_ai_generated: true,
      ...(coverMs === undefined ? {} : { thumb_offset: coverMs }),
    });
    return String(data.id);
  }

  async status(containerId: string): Promise<{ code: ContainerStatus; detail?: string }> {
    const data = await this.call('GET', `/${containerId}?fields=status_code,status`);
    return { code: data.status_code as ContainerStatus, detail: data.status as string | undefined };
  }

  async publish(containerId: string): Promise<string> {
    await this.assertPermissions();
    const data = await this.call('POST', `/${this.igId()}/media_publish`, { creation_id: containerId });
    return String(data.id);
  }

  async permalink(mediaId: string): Promise<string> {
    const data = await this.call('GET', `/${mediaId}?fields=permalink`);
    return String(data.permalink ?? '');
  }

  async recentMedia(): Promise<RecentMedia[]> {
    const data = await this.call('GET', `/${this.igId()}/media?fields=id,caption,permalink&limit=20`);
    return (data.data as RecentMedia[] | undefined) ?? [];
  }
}
