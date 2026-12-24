// 영상을 Cloudinary 에 올려 인스타그램이 받아 갈 공개 주소를 만든다.
import { v2 as cloudinary } from 'cloudinary';
import { redact, requireEnv, UserError } from '../../lib/core.ts';

const FOLDER = 'auto-posting';

function configure(): void {
  const url = requireEnv('CLOUDINARY_URL');
  const m = /^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/.exec(url);
  if (!m) throw new UserError('CLOUDINARY_URL 형식이 cloudinary://<api_key>:<api_secret>@<cloud_name> 이 아닙니다.');
  cloudinary.config({ api_key: m[1], api_secret: m[2], cloud_name: m[3], secure: true });
}

/**
 * public_id 는 영문 id + 영상 해시 앞 12자라서 주소에 한글이 없고, 내용이 다르면 주소도 다르다.
 * 덮어쓰지 않으므로 승인·예약한 주소에서 다른 영상이 나갈 수 없다.
 */
export async function uploadVideo(file: string, id: string, hash: string): Promise<string> {
  configure();
  try {
    const res = await cloudinary.uploader.upload(file, {
      resource_type: 'video',
      folder: FOLDER,
      public_id: `${id}-${hash.slice(0, 12)}`,
      overwrite: false,
      unique_filename: false,
    });
    return res.secure_url;
  } catch (err) {
    const message = err instanceof Error ? err.message : JSON.stringify(err);
    throw new UserError(`Cloudinary 업로드 실패: ${redact(message)}`);
  }
}
