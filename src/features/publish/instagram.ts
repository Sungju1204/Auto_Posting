// Instagram API with Instagram Login (graph.instagram.com). 토큰은 헤더로만 보내고 어디에도 출력하지 않는다.
import { redact, requireEnv, UserError } from '../../lib/core.ts';

export const IG_API = 'https://graph.instagram.com/v27.0';

export type ContainerStatus = 'IN_PROGRESS' | 'FINISHED' | 'ERROR' | 'EXPIRED' | 'PUBLISHED';
export type RecentMedia = { id: string; caption?: string; permalink?: string };

/** 게시 로직이 쓰는 인스타그램 기능. 테스트에서는 목으로 바꿔 끼운다. */
export interface IgClient {
  createReel(videoUrl: string, caption: string): Promise<string>;
  status(containerId: string): Promise<{ code: ContainerStatus; detail?: string }>;
  publish(containerId: string): Promise<string>;
  permalink(mediaId: string): Promise<string>;
  recentMedia(): Promise<RecentMedia[]>;
}

type Json = Record<string, unknown>;

export class InstagramClient implements IgClient {
  private userId: string | undefined;

  constructor(private readonly token = requireEnv('IG_ACCESS_TOKEN')) {}

  private async call(method: 'GET' | 'POST', pathname: string, body?: Json): Promise<Json> {
    const res = await fetch(`${IG_API}${pathname}`, {
      method,
      headers: { Authorization: `Bearer ${this.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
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

  /** 계정 ID 는 /me 로 조회한다. 문서의 응답이 data 배열로 감싸진 경우도 받는다. */
  async me(): Promise<{ userId: string; username: string }> {
    const data = await this.call('GET', '/me?fields=user_id,username');
    const row = (Array.isArray(data.data) ? (data.data[0] as Json) : data) ?? {};
    const userId = String(row.user_id ?? row.id ?? '');
    if (!userId) throw new UserError('인스타그램 /me 응답에 user_id 가 없습니다.');
    return { userId, username: String(row.username ?? '') };
  }

  private async igId(): Promise<string> {
    this.userId ??= (await this.me()).userId;
    return this.userId;
  }

  async createReel(videoUrl: string, caption: string): Promise<string> {
    const data = await this.call('POST', `/${await this.igId()}/media`, {
      media_type: 'REELS',
      video_url: videoUrl,
      caption,
      share_to_feed: true,
      is_ai_generated: true,
    });
    return String(data.id);
  }

  async status(containerId: string): Promise<{ code: ContainerStatus; detail?: string }> {
    const data = await this.call('GET', `/${containerId}?fields=status_code,status`);
    return { code: data.status_code as ContainerStatus, detail: data.status as string | undefined };
  }

  async publish(containerId: string): Promise<string> {
    const data = await this.call('POST', `/${await this.igId()}/media_publish`, { creation_id: containerId });
    return String(data.id);
  }

  async permalink(mediaId: string): Promise<string> {
    const data = await this.call('GET', `/${mediaId}?fields=permalink`);
    return String(data.permalink ?? '');
  }

  async recentMedia(): Promise<RecentMedia[]> {
    const data = await this.call('GET', `/${await this.igId()}/media?fields=id,caption,permalink&limit=20`);
    return (data.data as RecentMedia[] | undefined) ?? [];
  }
}
